import type { Node } from 'three/webgpu';

/**
 * Common interface of the two simulations. The renderer-facing material only
 * needs the position and velocity nodes; how they are produced (GPU compute
 * or CPU loop) is an implementation detail.
 */
export interface ParticleSimulation {
  readonly kind: 'gpu' | 'cpu';
  readonly count: number;
  /** vec4: xyz position, w progress along the stream. */
  readonly positionNode: Node<'vec4'>;
  /** vec4: xyz velocity. */
  readonly velocityNode: Node<'vec4'>;
  /** Advances the simulation. `dt` is already clamped by the caller. */
  update(dt: number, elapsed: number): void;
  /**
   * Optional self-check run once after a few frames. Resolves to `false`
   * when the simulation state is invalid (NaN, escaped, or never updated).
   */
  verify?(): Promise<boolean>;
  dispose(): void;
}
