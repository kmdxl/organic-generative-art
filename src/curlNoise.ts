import { mulberry32 } from './random';

const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

function lerp(t: number, a: number, b: number): number {
  return a + t * (b - a);
}

function grad(hash: number, x: number, y: number, z: number): number {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

/** Improved Perlin noise (CPU), used by the WebGL 2 fallback simulation. */
export class PerlinNoise {
  private readonly perm = new Uint8Array(512);

  constructor(seed: number) {
    const random = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const tmp = p[i] as number;
      p[i] = p[j] as number;
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255] as number;
  }

  /** Scalar noise in roughly [-1, 1]. */
  noise(x: number, y: number, z: number): number {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const fz = Math.floor(z);
    const X = fx & 255;
    const Y = fy & 255;
    const Z = fz & 255;
    x -= fx;
    y -= fy;
    z -= fz;
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    const P = this.perm;
    const A = (P[X] as number) + Y;
    const AA = (P[A] as number) + Z;
    const AB = (P[A + 1] as number) + Z;
    const B = (P[X + 1] as number) + Y;
    const BA = (P[B] as number) + Z;
    const BB = (P[B + 1] as number) + Z;
    return lerp(
      w,
      lerp(
        v,
        lerp(u, grad(P[AA] as number, x, y, z), grad(P[BA] as number, x - 1, y, z)),
        lerp(u, grad(P[AB] as number, x, y - 1, z), grad(P[BB] as number, x - 1, y - 1, z)),
      ),
      lerp(
        v,
        lerp(
          u,
          grad(P[AA + 1] as number, x, y, z - 1),
          grad(P[BA + 1] as number, x - 1, y, z - 1),
        ),
        lerp(
          u,
          grad(P[AB + 1] as number, x, y - 1, z - 1),
          grad(P[BB + 1] as number, x - 1, y - 1, z - 1),
        ),
      ),
    );
  }
}

// Offsets that decorrelate the three components of the vector potential.
const OX1 = 31.4;
const OY1 = 17.7;
const OZ1 = -9.3;
const OX2 = -12.9;
const OY2 = 43.1;
const OZ2 = 27.7;

/**
 * Divergence-free flow field: the curl of a smooth vector potential built
 * from three decorrelated noise fields. Forward differences keep the CPU
 * cost at nine noise evaluations per sample.
 */
export class CurlNoise {
  private readonly noiseSource: PerlinNoise;

  constructor(seed: number) {
    this.noiseSource = new PerlinNoise(seed);
  }

  /** Writes the curl at (x, y, z) into `out[outIndex..outIndex+2]`. */
  sample(
    x: number,
    y: number,
    z: number,
    h: number,
    out: Float32Array,
    outIndex: number,
  ): void {
    const n = this.noiseSource;
    const ax = n.noise(x, y, z);
    const ay = n.noise(x + OX1, y + OY1, z + OZ1);
    const az = n.noise(x + OX2, y + OY2, z + OZ2);

    const azDy = n.noise(x + OX2, y + h + OY2, z + OZ2) - az;
    const ayDz = n.noise(x + OX1, y + OY1, z + h + OZ1) - ay;
    const axDz = n.noise(x, y, z + h) - ax;
    const azDx = n.noise(x + h + OX2, y + OY2, z + OZ2) - az;
    const ayDx = n.noise(x + h + OX1, y + OY1, z + OZ1) - ay;
    const axDy = n.noise(x, y + h, z) - ax;

    const inv = 1 / h;
    out[outIndex] = (azDy - ayDz) * inv;
    out[outIndex + 1] = (axDz - azDx) * inv;
    out[outIndex + 2] = (ayDx - axDy) * inv;
  }
}
