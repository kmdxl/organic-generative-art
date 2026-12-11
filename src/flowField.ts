import type { StreamConfig, Vec3 } from './config';

/** Number of vec4 slots that describe one stream in the packed buffer. */
export const STREAM_STRIDE = 8;
export const TAU = Math.PI * 2;

/** Time rate of the thickness "breathing" (radians per second). */
export const THICKNESS_RATE = 0.17;

/**
 * Packed per-stream layout (all vec4):
 *  0 center.xyz, speed
 *  1 harmonic1.a, omega1      2 harmonic1.b, thickness
 *  3 harmonic2.a, omega2      4 harmonic2.b, thicknessVariation
 *  5 harmonic3.a, omega3      6 harmonic3.b, turbulence
 *  7 stiffness, speedVariation, phase, 0
 *
 * The same buffer feeds the GPU compute shader and the CPU simulation, so
 * both implementations describe exactly the same streams.
 */
export function packStreamParams(streams: readonly StreamConfig[]): Float32Array {
  const data = new Float32Array(streams.length * STREAM_STRIDE * 4);
  streams.forEach((stream, index) => {
    const base = index * STREAM_STRIDE * 4;
    const put = (slot: number, v: Vec3, w: number): void => {
      const k = base + slot * 4;
      data[k] = v[0];
      data[k + 1] = v[1];
      data[k + 2] = v[2];
      data[k + 3] = w;
    };
    const [h1, h2, h3] = stream.harmonics;
    put(0, stream.center, stream.speed);
    put(1, h1.a, h1.omega);
    put(2, h1.b, stream.thickness);
    put(3, h2.a, h2.omega);
    put(4, h2.b, stream.thicknessVariation);
    put(5, h3.a, h3.omega);
    put(6, h3.b, stream.turbulence);
    put(7, [stream.stiffness, stream.speedVariation, stream.phase], 0);
  });
  return data;
}

/**
 * Writes the stream centerline at parameter `u` (turns) and time `t` into
 * `out[outIndex..outIndex+2]`. The curve is closed for every `t`.
 */
export function evaluateCenterline(
  s: Float32Array,
  streamIndex: number,
  u: number,
  t: number,
  out: Float32Array,
  outIndex: number,
): void {
  const b = streamIndex * STREAM_STRIDE * 4;
  const a1 = TAU * u + (s[b + 7] as number) * t;
  const a2 = TAU * 2 * u + (s[b + 15] as number) * t;
  const a3 = TAU * 3 * u + (s[b + 23] as number) * t;
  const c1 = Math.cos(a1);
  const s1 = Math.sin(a1);
  const c2 = Math.cos(a2);
  const s2 = Math.sin(a2);
  const c3 = Math.cos(a3);
  const s3 = Math.sin(a3);
  for (let axis = 0; axis < 3; axis++) {
    out[outIndex + axis] =
      (s[b + axis] as number) +
      (s[b + 4 + axis] as number) * c1 +
      (s[b + 8 + axis] as number) * s1 +
      (s[b + 12 + axis] as number) * c2 +
      (s[b + 16 + axis] as number) * s2 +
      (s[b + 20 + axis] as number) * c3 +
      (s[b + 24 + axis] as number) * s3;
  }
}

/** Tube radius at `u`; swells and narrows along the stream and over time. */
export function evaluateThickness(
  s: Float32Array,
  streamIndex: number,
  u: number,
  t: number,
): number {
  const b = streamIndex * STREAM_STRIDE * 4;
  const phase = s[b + 30] as number;
  return (
    (s[b + 11] as number) *
    (1 + (s[b + 19] as number) * Math.sin(TAU * (2 * u + phase) + THICKNESS_RATE * t))
  );
}

/** Relative speed along the loop; slow segments become dense. */
export function evaluateSpeedFactor(s: Float32Array, streamIndex: number, u: number): number {
  const b = streamIndex * STREAM_STRIDE * 4;
  const variation = s[b + 29] as number;
  const phase = s[b + 30] as number;
  return 1 + variation * Math.sin(TAU * (u + phase * 0.37));
}
