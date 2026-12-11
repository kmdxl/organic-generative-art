export type SceneName = 'organic' | 'diagnostic';

/**
 * `?scene=diagnostic` opens the Phase 01 renderer-verification scene.
 * Anything else (including no parameter) opens the organic artwork.
 */
export function getRequestedScene(): SceneName {
  const value = new URLSearchParams(window.location.search).get('scene');
  return value === 'diagnostic' ? 'diagnostic' : 'organic';
}
