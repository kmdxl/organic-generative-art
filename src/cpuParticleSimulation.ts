import { InstancedBufferAttribute } from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { instancedBufferAttribute } from 'three/tsl';
import type { FlowStudyConfig } from './config';
import { CurlNoise } from './curlNoise';
import {
  STREAM_STRIDE,
  evaluateCenterline,
  evaluateSpeedFactor,
  evaluateThickness,
} from './flowField';
import type { ParticleData } from './particleData';
import type { ParticleSimulation } from './particleSimulation';

/**
 * Lightweight CPU simulation for the WebGL 2 backend (no GPU compute).
 *
 * It integrates the same model as the GPU version: each particle is pulled
 * toward its moving place on a stream by a damped spring and pushed by a
 * curl-noise flow field. Positions are re-uploaded each frame, which is fine
 * for the reduced particle count. No allocations happen inside `update`.
 */
export class CpuParticleSimulation implements ParticleSimulation {
  readonly kind = 'cpu' as const;
  readonly count: number;
  readonly positionNode: Node<'vec4'>;
  readonly velocityNode: Node<'vec4'>;

  private readonly positionAttribute: InstancedBufferAttribute;
  private readonly velocityAttribute: InstancedBufferAttribute;
  private readonly data: ParticleData;
  private readonly config: FlowStudyConfig['simulation'];
  private readonly curl: CurlNoise;
  private readonly target = new Float32Array(3);
  private readonly curlA = new Float32Array(3);
  private readonly curlB = new Float32Array(3);
  /** Last curl vector per particle; half of them are refreshed each frame. */
  private readonly curlCache: Float32Array;
  private frame = 0;

  constructor(data: ParticleData, config: FlowStudyConfig['simulation'], seed: number) {
    this.data = data;
    this.config = config;
    this.count = data.count;
    this.curl = new CurlNoise(seed);
    this.curlCache = new Float32Array(data.count * 3);

    this.positionAttribute = new InstancedBufferAttribute(data.positions.slice(), 4);
    this.velocityAttribute = new InstancedBufferAttribute(data.velocities.slice(), 4);
    this.positionNode = instancedBufferAttribute(this.positionAttribute, 'vec4') as Node<'vec4'>;
    this.velocityNode = instancedBufferAttribute(this.velocityAttribute, 'vec4') as Node<'vec4'>;
  }

  update(dt: number, elapsed: number): void {
    if (dt <= 0) return;

    const { meta, offsets, streamParams: s } = this.data;
    const P = this.positionAttribute.array as Float32Array;
    const V = this.velocityAttribute.array as Float32Array;
    const cfg = this.config;
    const curlCfg = cfg.curl;
    const target = this.target;
    const curlA = this.curlA;
    const curlB = this.curlB;

    const driftX = curlCfg.drift[0] * elapsed;
    const driftY = curlCfg.drift[1] * elapsed;
    const driftZ = curlCfg.drift[2] * elapsed;
    const f1 = curlCfg.frequency;
    const f2 = curlCfg.detailFrequency;
    const bound = cfg.bounds;
    const maxSpeed = cfg.maxSpeed;
    const damping = 2 * cfg.dampingRatio;
    const cache = this.curlCache;
    const parity = this.frame++ & 1;
    // The field is smooth in time, so refreshing half of the particles per
    // frame halves the noise cost with no visible difference.
    const detail = curlCfg.detailAmplitude;

    for (let i = 0; i < this.count; i++) {
      const o = i * 4;
      const stream = meta[o] as number;
      const sb = stream * STREAM_STRIDE * 4;

      // Advance along the stream (wraps; the curves are closed).
      let u = P[o + 3] as number;
      u += (s[sb + 3] as number) * evaluateSpeedFactor(s, stream, u) * (1 + (meta[o + 1] as number)) * dt;
      u -= Math.floor(u);

      // Where this particle wants to be.
      evaluateCenterline(s, stream, u, elapsed, target, 0);
      const thickness = evaluateThickness(s, stream, u, elapsed);
      const tx = (target[0] as number) + (offsets[o] as number) * thickness;
      const ty = (target[1] as number) + (offsets[o + 1] as number) * thickness;
      const tz = (target[2] as number) + (offsets[o + 2] as number) * thickness;

      let x = P[o] as number;
      let y = P[o + 1] as number;
      let z = P[o + 2] as number;
      let vx = V[o] as number;
      let vy = V[o + 1] as number;
      let vz = V[o + 2] as number;

      // Two octaves of curl noise (cached on the frames a particle is skipped).
      const c3 = i * 3;
      if ((i & 1) === parity) {
        this.curl.sample(x * f1 + driftX, y * f1 + driftY, z * f1 + driftZ, curlCfg.epsilon, curlA, 0);
        this.curl.sample(
          x * f2 - driftX * 1.7 + 17.3,
          y * f2 - driftY * 1.7 - 4.1,
          z * f2 - driftZ * 1.7 + 9.7,
          curlCfg.epsilon,
          curlB,
          0,
        );
        cache[c3] = (curlA[0] as number) + (curlB[0] as number) * detail;
        cache[c3 + 1] = (curlA[1] as number) + (curlB[1] as number) * detail;
        cache[c3 + 2] = (curlA[2] as number) + (curlB[2] as number) * detail;
      }
      const gain = curlCfg.strength * (s[sb + 27] as number);
      const cx = (cache[c3] as number) * gain;
      const cy = (cache[c3 + 1] as number) * gain;
      const cz = (cache[c3 + 2] as number) * gain;

      // Damped spring toward the target plus the flow-field force.
      const k = cfg.spring * (s[sb + 28] as number) * (1 + (meta[o + 2] as number));
      const c = Math.sqrt(k) * damping;
      vx += ((tx - x) * k - vx * c + cx) * dt;
      vy += ((ty - y) * k - vy * c + cy) * dt;
      vz += ((tz - z) * k - vz * c + cz) * dt;

      const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (speed > maxSpeed) {
        const scale = maxSpeed / speed;
        vx *= scale;
        vy *= scale;
        vz *= scale;
      }

      x += vx * dt;
      y += vy * dt;
      z += vz * dt;
      x = x < -bound ? -bound : x > bound ? bound : x;
      y = y < -bound ? -bound : y > bound ? bound : y;
      z = z < -bound ? -bound : z > bound ? bound : z;

      P[o] = x;
      P[o + 1] = y;
      P[o + 2] = z;
      P[o + 3] = u;
      V[o] = vx;
      V[o + 1] = vy;
      V[o + 2] = vz;
    }

    this.positionAttribute.needsUpdate = true;
    this.velocityAttribute.needsUpdate = true;
  }

  dispose(): void {
    // Typed arrays are garbage collected; GPU copies are released with the renderer.
    this.positionAttribute.dispose?.();
    this.velocityAttribute.dispose?.();
  }
}
