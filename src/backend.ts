/** Which backend the user asked for. */
export type BackendRequest = 'auto' | 'webgl2';

/** Which backend the renderer is actually running on. */
export type ActiveBackend = 'webgpu' | 'webgl2';

/**
 * Development-only switch: open the page with `?backend=webgl2` to force the
 * WebGL 2 backend. In production builds this always returns `'auto'`, and the
 * bundler removes the query-string branch entirely.
 */
export function getRequestedBackend(): BackendRequest {
  if (!import.meta.env.DEV) return 'auto';
  const value = new URLSearchParams(window.location.search).get('backend');
  return value === 'webgl2' ? 'webgl2' : 'auto';
}
