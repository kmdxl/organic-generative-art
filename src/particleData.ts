import { Color } from 'three/webgpu';
import type { FlowStudyConfig } from './config';
import {
  TAU,
  evaluateCenterline,
  evaluateSpeedFactor,
  evaluateThickness,
  packStreamParams,
} from './flowField';
import { gaussian, mulberry32 } from './random';

/**
 * Deterministic initial state and static per-particle attributes.
 * Every vec4 array is laid out as consecutive (x, y, z, w) groups.
 */
export interface ParticleData {
  count: number;
  /** xyz position, w = progress along the stream in turns [0, 1). */
  positions: Float32Array;
  /** xyz velocity, w unused. */
  velocities: Float32Array;
  /** x stream index, y speed jitter, z stiffness jitter, w seed. */
  meta: Float32Array;
  /** xyz gaussian offset inside the stream tube, w unused. */
  offsets: Float32Array;
  /** Linear RGB color, w = 1. */
  colors: Float32Array;
  /** x size, y alpha, z brightness, w seed. */
  look: Float32Array;
  /** Packed stream description, see flowField.ts. */
  streamParams: Float32Array;
}

/** Splits `total` particles across streams by weight (largest remainder). */
function allocateCounts(weights: readonly number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((w) => (w / sum) * total);
  const counts = exact.map(Math.floor);
  let remaining = total - counts.reduce((a, b) => a + b, 0);
  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const { index } of order) {
    if (remaining <= 0) break;
    counts[index] = (counts[index] as number) + 1;
    remaining--;
  }
  return counts;
}

export function createParticleData(
  count: number,
  config: FlowStudyConfig,
  variant: number,
): ParticleData {
  const random = mulberry32(config.seed + variant * 7919);
  const streamParams = packStreamParams(config.streams);
  const counts = allocateCounts(
    config.streams.map((s) => s.weight),
    count,
  );

  const positions = new Float32Array(count * 4);
  const velocities = new Float32Array(count * 4);
  const meta = new Float32Array(count * 4);
  const offsets = new Float32Array(count * 4);
  const colors = new Float32Array(count * 4);
  const look = new Float32Array(count * 4);

  const accent = new Color(config.visual.palette.accent);
  const highlight = new Color(config.visual.palette.highlight);
  const from = new Color();
  const to = new Color();
  const color = new Color();

  const p0 = new Float32Array(3);
  const p1 = new Float32Array(3);

  let cursor = 0;
  config.streams.forEach((stream, streamIndex) => {
    from.set(stream.colors.from);
    to.set(stream.colors.to);

    for (let n = 0; n < (counts[streamIndex] as number); n++, cursor++) {
      const o = cursor * 4;

      // Sample u with density ∝ 1 / speed, so the starting distribution is
      // already the steady state of the simulation (dense where it is slow).
      let u = random();
      const maxInverse = 1 / (1 - stream.speedVariation);
      for (let attempt = 0; attempt < 16; attempt++) {
        u = random();
        const inverse = 1 / evaluateSpeedFactor(streamParams, streamIndex, u);
        if (random() * maxInverse <= inverse) break;
      }

      const ox = gaussian(random);
      const oy = gaussian(random);
      const oz = gaussian(random);
      const thickness = evaluateThickness(streamParams, streamIndex, u, 0);

      evaluateCenterline(streamParams, streamIndex, u, 0, p0, 0);
      positions[o] = (p0[0] as number) + ox * thickness;
      positions[o + 1] = (p0[1] as number) + oy * thickness;
      positions[o + 2] = (p0[2] as number) + oz * thickness;
      positions[o + 3] = u;

      // Preserve the same random sequence while matching each particle's initial speed.
      const du = 1e-3;
      evaluateCenterline(streamParams, streamIndex, (u + du) % 1, 0, p1, 0);
      const speedJitter = (random() - 0.5) * 0.3;
      const stiffnessJitter = (random() - 0.5) * 0.6;
      const particleSeed = random();
      const scale =
        (stream.speed * evaluateSpeedFactor(streamParams, streamIndex, u) * (1 + speedJitter)) / du;
      velocities[o] = ((p1[0] as number) - (p0[0] as number)) * scale;
      velocities[o + 1] = ((p1[1] as number) - (p0[1] as number)) * scale;
      velocities[o + 2] = ((p1[2] as number) - (p0[2] as number)) * scale;

      meta[o] = streamIndex;
      meta[o + 1] = speedJitter;
      meta[o + 2] = stiffnessJitter;
      meta[o + 3] = particleSeed;

      offsets[o] = ox;
      offsets[o + 1] = oy;
      offsets[o + 2] = oz;

      // Color drifts smoothly along the stream, with rare violet accents and
      // soft white highlights.
      const mixAmount = 0.5 + 0.5 * Math.cos(TAU * (u + stream.phase) + gaussian(random) * 0.35);
      color.lerpColors(from, to, Math.min(Math.max(mixAmount, 0), 1));
      const roll = random();
      let sizeBoost = 1;
      let brightBoost = 1;
      if (roll < stream.highlight) {
        color.lerp(highlight, 0.75);
        sizeBoost = 1.35;
        brightBoost = 1.25;
      } else if (roll < stream.highlight + stream.accent) {
        color.lerp(accent, 0.45 + 0.4 * random());
      }
      colors[o] = color.r;
      colors[o + 1] = color.g;
      colors[o + 2] = color.b;
      colors[o + 3] = 1;

      const sizeT = Math.pow(random(), 1.8);
      look[o] = (stream.size[0] + (stream.size[1] - stream.size[0]) * sizeT) * sizeBoost;
      look[o + 1] = stream.alpha[0] + (stream.alpha[1] - stream.alpha[0]) * random();
      look[o + 2] =
        (stream.brightness[0] + (stream.brightness[1] - stream.brightness[0]) * random()) *
        brightBoost;
      look[o + 3] = random();
    }
  });

  return { count, positions, velocities, meta, offsets, colors, look, streamParams };
}
