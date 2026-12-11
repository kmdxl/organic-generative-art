/**
 * Flow Study 01 — all artistic and simulation parameters live here.
 *
 * World units: the composition spans roughly ±8 units. Angles are in turns
 * (1 = a full loop along a stream), speeds in turns per second.
 */

export type Vec3 = readonly [number, number, number];

/**
 * One Fourier harmonic of a stream's centerline:
 * `a·cos(2πk·u + ω·t) + b·sin(2πk·u + ω·t)`. A small `omega` makes the loop
 * slowly morph over time.
 */
export interface HarmonicConfig {
  a: Vec3;
  b: Vec3;
  omega: number;
}

export interface StreamConfig {
  name: string;
  /** Relative share of the particle budget. */
  weight: number;
  center: Vec3;
  /** Turns per second along the loop; the sign sets the direction. */
  speed: number;
  /** 0..1: particles slow down in some segments, which creates dense knots. */
  speedVariation: number;
  harmonics: readonly [HarmonicConfig, HarmonicConfig, HarmonicConfig];
  /** Tube radius (standard deviation of the particle offset). */
  thickness: number;
  /** 0..0.8: how much the radius swells and narrows along the loop. */
  thicknessVariation: number;
  /** Multiplier for the curl-noise force acting on this stream. */
  turbulence: number;
  /** Multiplier for the spring that pulls particles to the stream. */
  stiffness: number;
  /** Phase offset shared by speed/thickness modulation (0..1). */
  phase: number;
  /** Particle size range in world-ish units (see ParticleMaterial). */
  size: readonly [number, number];
  alpha: readonly [number, number];
  brightness: readonly [number, number];
  colors: { from: string; to: string };
  /** Probability of a violet accent particle. */
  accent: number;
  /** Probability of a soft white highlight particle. */
  highlight: number;
}

export interface FlowStudyConfig {
  seed: number;
  particles: { gpu: number; cpu: number };
  streams: readonly StreamConfig[];
  simulation: {
    /** Largest simulation step in seconds; longer frames are clamped. */
    maxDelta: number;
    spring: number;
    dampingRatio: number;
    maxSpeed: number;
    /** Hard limit on |x|,|y|,|z| so nothing can ever escape. */
    bounds: number;
    curl: {
      frequency: number;
      /** Finite-difference step in noise space. */
      epsilon: number;
      strength: number;
      /** Second, finer octave. */
      detailFrequency: number;
      detailAmplitude: number;
      /** How fast the noise field drifts through space (units/s, noise space). */
      drift: Vec3;
    };
  };
  visual: {
    background: string;
    palette: { accent: string; highlight: string; farTint: string };
    /** Camera distance range over which particles fade and tint. */
    depthFade: { near: number; far: number; minimum: number; tint: number };
    /** Overall size multiplier. */
    sizeScale: number;
    /** Overall brightness multiplier applied before bloom. */
    intensity: number;
    /** The CPU fallback has ~4x fewer particles; these keep its presence. */
    cpuCompensation: { size: number; intensity: number };
    bloom: { strength: number; radius: number; threshold: number };
    toneMapping: 'neutral' | 'aces' | 'agx' | 'none';
    exposure: number;
  };
  camera: {
    fov: number;
    position: Vec3;
    target: Vec3;
    autoRotateSpeed: number;
    minDistance: number;
    maxDistance: number;
  };
}

export const FLOW_STUDY_01: FlowStudyConfig = {
  seed: 20260612,
  particles: { gpu: 28500, cpu: 6500 },

  streams: [
    {
      // The dominant, dense arc that carries the composition to the left.
      name: 'spine',
      weight: 9000,
      center: [-1.4, 0.3, 0],
      speed: 0.045,
      speedVariation: 0.4,
      harmonics: [
        { a: [5.8, 1.4, -1.2], b: [-1.1, 3.0, 3.2], omega: 0.06 },
        { a: [0.9, -1.2, 1.4], b: [1.6, 0.8, -1.1], omega: -0.045 },
        { a: [0.35, 0.5, -0.4], b: [-0.3, 0.25, 0.4], omega: 0.08 },
      ],
      thickness: 0.27,
      thicknessVariation: 0.6,
      turbulence: 0.55,
      stiffness: 1,
      phase: 0.12,
      size: [0.07, 0.15],
      alpha: [0.3, 0.8],
      brightness: [0.55, 1.0],
      colors: { from: '#12c9e6', to: '#2fe0c4' },
      accent: 0.05,
      highlight: 0.02,
    },
    {
      // A counter-current that crosses the spine and ties the knot together.
      name: 'counter-current',
      weight: 6500,
      center: [0.9, -0.6, 0.6],
      speed: -0.06,
      speedVariation: 0.35,
      harmonics: [
        { a: [-3.9, 2.3, 1.6], b: [1.2, 3.1, -3.6], omega: -0.05 },
        { a: [1.4, 0.4, -1.9], b: [-0.8, 1.5, 0.7], omega: 0.07 },
        { a: [-0.4, 0.3, 0.5], b: [0.5, -0.35, 0.2], omega: -0.09 },
      ],
      thickness: 0.26,
      thicknessVariation: 0.55,
      turbulence: 0.5,
      stiffness: 1,
      phase: 0.58,
      size: [0.06, 0.13],
      alpha: [0.25, 0.7],
      brightness: [0.5, 0.95],
      colors: { from: '#2f6bff', to: '#19c4ee' },
      accent: 0.07,
      highlight: 0.015,
    },
    {
      // A thin, fast filament that coils around the dense core.
      name: 'filament',
      weight: 3500,
      center: [-2.4, 1.0, -0.8],
      speed: 0.11,
      speedVariation: 0.25,
      harmonics: [
        { a: [3.0, 0.6, 0.8], b: [-0.6, 1.9, 2.2], omega: 0.08 },
        { a: [0.5, -0.9, 0.3], b: [0.7, 0.3, -0.8], omega: -0.1 },
        { a: [0.75, 0.35, -0.55], b: [-0.3, 0.8, 0.5], omega: 0.12 },
      ],
      thickness: 0.09,
      thicknessVariation: 0.5,
      turbulence: 0.25,
      stiffness: 1.25,
      phase: 0.33,
      size: [0.05, 0.1],
      alpha: [0.35, 0.85],
      brightness: [0.65, 1.0],
      colors: { from: '#35e8d0', to: '#8fe9ff' },
      accent: 0.03,
      highlight: 0.04,
    },
    {
      // A sparse trailing arm that leaves the composition to the lower right.
      name: 'trailing-arm',
      weight: 4000,
      center: [4.2, -1.8, -1.0],
      speed: 0.035,
      speedVariation: 0.5,
      harmonics: [
        { a: [3.4, -1.0, 1.2], b: [0.4, 1.5, 2.2], omega: 0.05 },
        { a: [-1.0, 0.7, 0.4], b: [0.6, -0.5, 0.9], omega: -0.06 },
        { a: [0.3, 0.4, -0.3], b: [-0.2, 0.3, 0.35], omega: 0.07 },
      ],
      thickness: 0.2,
      thicknessVariation: 0.7,
      turbulence: 0.7,
      stiffness: 0.85,
      phase: 0.81,
      size: [0.06, 0.12],
      alpha: [0.2, 0.6],
      brightness: [0.45, 0.85],
      colors: { from: '#1b8fe8', to: '#2dd4bf' },
      accent: 0.08,
      highlight: 0.01,
    },
    {
      // A small, tight, bright knot on the left.
      name: 'knot',
      weight: 3000,
      center: [-3.6, -1.4, 1.8],
      speed: 0.09,
      speedVariation: 0.3,
      harmonics: [
        { a: [1.6, 0.8, 0.3], b: [-0.5, 1.2, 1.4], omega: 0.1 },
        { a: [0.5, -0.3, 0.7], b: [0.4, 0.6, -0.5], omega: -0.12 },
        { a: [0.35, 0.3, -0.25], b: [-0.2, 0.4, 0.3], omega: 0.15 },
      ],
      thickness: 0.12,
      thicknessVariation: 0.5,
      turbulence: 0.3,
      stiffness: 1.15,
      phase: 0.45,
      size: [0.05, 0.11],
      alpha: [0.4, 0.9],
      brightness: [0.65, 1.0],
      colors: { from: '#22d3ee', to: '#5b8cff' },
      accent: 0.1,
      highlight: 0.03,
    },
    {
      // A wide, faint veil that adds depth behind everything else.
      name: 'veil',
      weight: 2500,
      center: [1.5, 2.4, -2.4],
      speed: 0.02,
      speedVariation: 0.2,
      harmonics: [
        { a: [6.0, 0.6, -1.0], b: [-0.8, 2.8, 2.4], omega: 0.03 },
        { a: [1.1, -0.5, 0.9], b: [0.5, 0.9, -0.7], omega: -0.04 },
        { a: [0.4, 0.3, 0.3], b: [-0.3, 0.2, 0.5], omega: 0.05 },
      ],
      thickness: 0.85,
      thicknessVariation: 0.4,
      turbulence: 1.0,
      stiffness: 0.6,
      phase: 0.2,
      size: [0.06, 0.12],
      alpha: [0.1, 0.32],
      brightness: [0.35, 0.7],
      colors: { from: '#3b6df0', to: '#7c5cf0' },
      accent: 0.12,
      highlight: 0,
    },
  ],

  simulation: {
    maxDelta: 1 / 30,
    spring: 5,
    dampingRatio: 0.85,
    maxSpeed: 6,
    bounds: 14,
    curl: {
      frequency: 0.28,
      epsilon: 0.08,
      strength: 2.4,
      detailFrequency: 0.75,
      detailAmplitude: 0.35,
      drift: [0.06, -0.035, 0.045],
    },
  },

  visual: {
    background: '#010204',
    palette: { accent: '#8b5cf6', highlight: '#e4fbff', farTint: '#1a4fd0' },
    depthFade: { near: 15, far: 34, minimum: 0.4, tint: 0.4 },
    sizeScale: 1.25,
    intensity: 2.3,
    cpuCompensation: { size: 1.3, intensity: 1.15 },
    bloom: { strength: 0.6, radius: 0.5, threshold: 0.55 },
    toneMapping: 'neutral',
    exposure: 1,
  },

  camera: {
    fov: 42,
    position: [3.4, 1.4, 20.5],
    target: [-0.4, -1.0, 0],
    autoRotateSpeed: 0.35,
    minDistance: 5,
    maxDistance: 45,
  },
};
