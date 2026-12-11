import { Vector3 } from 'three/webgpu';
import type { ComputeNode, Node, WebGPURenderer } from 'three/webgpu';
import {
  Fn,
  float,
  fract,
  instanceIndex,
  instancedArray,
  length,
  min,
  cos,
  sin,
  sqrt,
  uniform,
  vec3,
  vec4,
} from 'three/tsl';
import type { FlowStudyConfig } from './config';
import { curlNoiseNode } from './curlNoiseNodes';
import { STREAM_STRIDE, TAU, THICKNESS_RATE } from './flowField';
import type { ParticleData } from './particleData';
import type { ParticleSimulation } from './particleSimulation';

/**
 * GPU particle simulation: one compute dispatch per frame, all particle state
 * lives in storage buffers and never returns to the CPU during normal frames.
 *
 * Each thread reads and writes only its own particle, so a single in-place
 * buffer is race-free and no ping-pong buffers are needed. Static data
 * (stream description, per-particle offsets) is uploaded once.
 *
 * The model mirrors `CpuParticleSimulation`; see flowField.ts for the layout
 * of the packed stream buffer.
 */
export class GpuParticleSimulation implements ParticleSimulation {
  readonly kind = 'gpu' as const;
  readonly count: number;
  readonly positionNode: Node<'vec4'>;
  readonly velocityNode: Node<'vec4'>;

  private readonly renderer: WebGPURenderer;
  private readonly computeNode: ComputeNode;
  private readonly positionBuffer;
  private readonly timeUniform = uniform(0);
  private readonly deltaUniform = uniform(1 / 60);
  private readonly initialPositions: Float32Array;

  constructor(renderer: WebGPURenderer, data: ParticleData, config: FlowStudyConfig['simulation']) {
    this.renderer = renderer;
    this.count = data.count;
    this.initialPositions = data.positions;

    const positionBuffer = instancedArray(data.positions.slice(), 'vec4');
    const velocityBuffer = instancedArray(data.velocities.slice(), 'vec4');
    const metaBuffer = instancedArray(data.meta, 'vec4');
    const offsetBuffer = instancedArray(data.offsets, 'vec4');
    const streamBuffer = instancedArray(data.streamParams, 'vec4');
    this.positionBuffer = positionBuffer;

    this.positionNode = positionBuffer.toAttribute() as Node<'vec4'>;
    this.velocityNode = velocityBuffer.toAttribute() as Node<'vec4'>;

    const time = this.timeUniform;
    const dt = this.deltaUniform;
    const curlCfg = config.curl;
    const drift = uniform(new Vector3(...curlCfg.drift));

    const update = Fn(() => {
      const i = instanceIndex;
      const positionRef = positionBuffer.element(i);
      const velocityRef = velocityBuffer.element(i);

      const position4 = positionRef.toVar();
      const velocity4 = velocityRef.toVar();
      const meta = metaBuffer.element(i).toVar();
      const offset = offsetBuffer.element(i).toVar();

      // Stream description (8 vec4 per stream).
      const base = meta.x.mul(float(STREAM_STRIDE)).toInt();
      const s0 = streamBuffer.element(base).toVar();
      const s1 = streamBuffer.element(base.add(1)).toVar();
      const s2 = streamBuffer.element(base.add(2)).toVar();
      const s3 = streamBuffer.element(base.add(3)).toVar();
      const s4 = streamBuffer.element(base.add(4)).toVar();
      const s5 = streamBuffer.element(base.add(5)).toVar();
      const s6 = streamBuffer.element(base.add(6)).toVar();
      const s7 = streamBuffer.element(base.add(7)).toVar();

      const position = position4.xyz.toVar();
      const velocity = velocity4.xyz.toVar();

      // Advance along the stream; slow segments become dense.
      const speedFactor = float(1).add(
        s7.y.mul(sin(position4.w.mul(TAU).add(s7.z.mul(TAU * 0.37)))),
      );
      const u = fract(
        position4.w.add(s0.w.mul(speedFactor).mul(float(1).add(meta.y)).mul(dt)),
      ).toVar();

      // Target: moving point on the closed stream curve plus the particle's
      // own offset scaled by the local tube radius.
      const a1 = u.mul(TAU).add(s1.w.mul(time));
      const a2 = u.mul(TAU * 2).add(s3.w.mul(time));
      const a3 = u.mul(TAU * 3).add(s5.w.mul(time));
      const centerline = s0.xyz
        .add(s1.xyz.mul(cos(a1)))
        .add(s2.xyz.mul(sin(a1)))
        .add(s3.xyz.mul(cos(a2)))
        .add(s4.xyz.mul(sin(a2)))
        .add(s5.xyz.mul(cos(a3)))
        .add(s6.xyz.mul(sin(a3)));
      const thickness = s2.w.mul(
        float(1).add(
          s4.w.mul(sin(u.mul(2 * TAU).add(s7.z.mul(TAU)).add(time.mul(THICKNESS_RATE)))),
        ),
      );
      const target = centerline.add(offset.xyz.mul(thickness));

      // Two octaves of curl noise drifting slowly through space.
      const driftOffset = drift.mul(time);
      const q1 = position.mul(curlCfg.frequency).add(driftOffset);
      const q2 = position
        .mul(curlCfg.detailFrequency)
        .sub(driftOffset.mul(1.7))
        .add(vec3(17.3, -4.1, 9.7));
      const curl = curlNoiseNode(q1, curlCfg.epsilon)
        .add(curlNoiseNode(q2, curlCfg.epsilon).mul(curlCfg.detailAmplitude))
        .mul(curlCfg.strength)
        .mul(s6.w);

      // Semi-implicit Euler with a critically-ish damped spring.
      const stiffness = float(config.spring).mul(s7.x).mul(float(1).add(meta.z));
      const damping = sqrt(stiffness).mul(2 * config.dampingRatio);
      const acceleration = target.sub(position).mul(stiffness).sub(velocity.mul(damping)).add(curl);

      velocity.addAssign(acceleration.mul(dt));
      const speed = length(velocity);
      velocity.mulAssign(min(float(1), float(config.maxSpeed).div(speed.max(1e-5))));

      position.addAssign(velocity.mul(dt));
      position.assign(position.clamp(-config.bounds, config.bounds));

      positionRef.assign(vec4(position, u));
      velocityRef.assign(vec4(velocity, 0));
    });

    this.computeNode = update().compute(data.count);
    this.computeNode.name = 'Flow Study 01: particle update';
  }

  update(dt: number, elapsed: number): void {
    this.deltaUniform.value = dt;
    this.timeUniform.value = elapsed;
    this.renderer.compute(this.computeNode);
  }

  /**
   * One-time read-back (a few hundred KB) that proves the compute pass runs
   * and the state is numerically sane. Never called per frame.
   */
  async verify(): Promise<boolean> {
    const buffer = await this.renderer.getArrayBufferAsync(this.positionBuffer.value);
    const current = new Float32Array(buffer);
    const initial = this.initialPositions;
    let moved = 0;
    for (let i = 0; i < current.length; i++) {
      const value = current[i] as number;
      if (!Number.isFinite(value) || Math.abs(value) > 1000) return false;
      if (Math.abs(value - (initial[i] as number)) > 1e-4) moved++;
    }
    return moved > current.length * 0.5;
  }

  dispose(): void {
    this.computeNode.dispose();
  }
}
