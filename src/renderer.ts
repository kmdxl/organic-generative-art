import { WebGPURenderer } from 'three/webgpu';
import type { ActiveBackend, BackendRequest } from './backend';

export interface RendererHandle {
  renderer: WebGPURenderer;
  backend: ActiveBackend;
}

/**
 * Creates and asynchronously initializes the renderer.
 *
 * With `request === 'auto'` the renderer picks WebGPU and falls back to its
 * built-in WebGL 2 backend when WebGPU is unavailable. With `'webgl2'` the
 * WebGL 2 backend is forced via `forceWebGL`.
 *
 * The canvas is attached to `container` only after initialization succeeds.
 */
export async function createRenderer(
  container: HTMLElement,
  request: BackendRequest,
): Promise<RendererHandle> {
  const renderer = new WebGPURenderer({
    antialias: true,
    forceWebGL: request === 'webgl2',
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);

  try {
    await renderer.init();
  } catch (error) {
    try {
      renderer.dispose();
    } catch {
      // Initialization failed part-way; there may be nothing to dispose.
    }
    throw error;
  }

  container.appendChild(renderer.domElement);
  return { renderer, backend: detectBackend(renderer) };
}

/** Reads which backend was selected after `init()` (WebGPU or WebGL 2 fallback). */
function detectBackend(renderer: WebGPURenderer): ActiveBackend {
  return 'isWebGPUBackend' in renderer.backend ? 'webgpu' : 'webgl2';
}
