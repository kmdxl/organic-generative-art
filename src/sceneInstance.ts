import type { PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';

/** What `app.ts` needs from any scene (diagnostic or artistic). */
export interface SceneInstance {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Optional camera-control defaults for this scene. */
  controls?: {
    target: Vector3;
    autoRotateSpeed: number;
    minDistance: number;
    maxDistance: number;
  };
  /** Short text for the development badge. */
  describe?(): string;
  /** Advance simulation; `dt` is already clamped. */
  update?(dt: number, elapsed: number): void;
  /** Custom render path (post-processing). Defaults to `renderer.render`. */
  render?(): void;
  dispose(): void;
}
