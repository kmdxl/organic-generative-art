import type { ActiveBackend, BackendRequest } from './backend';

/** Replaces the container's content with a readable error message. */
export function showFatalError(container: HTMLElement, error: unknown): void {
  console.error(error);

  const detail = error instanceof Error ? error.message : String(error);

  const box = document.createElement('div');
  box.className = 'fatal-error';
  box.setAttribute('role', 'alert');

  const title = document.createElement('h1');
  title.textContent = 'Unable to start the renderer';

  const hint = document.createElement('p');
  hint.textContent =
    'This page needs a browser with WebGPU or WebGL 2 enabled. ' +
    'Try updating your browser or enabling hardware acceleration.';

  const code = document.createElement('code');
  code.textContent = detail;

  box.append(title, hint, code);
  container.replaceChildren(box);
}

/** Appends extra detail (simulation kind, particle count) to the dev badge. */
export function updateDevBadge(badge: HTMLElement | null, detail: string): void {
  if (!badge) return;
  const base = badge.textContent?.split(' | ')[0] ?? '';
  badge.textContent = `${base} | ${detail}`;
  badge.dataset['detail'] = detail;
}

/**
 * Small label showing the active backend. Development builds only, so a
 * forced-WebGL 2 run can be told apart from an automatic one at a glance.
 */
export function showDevBadge(
  container: HTMLElement,
  active: ActiveBackend,
  request: BackendRequest,
  scene: string,
): HTMLElement | null {
  if (!import.meta.env.DEV) return null;

  const badge = document.createElement('div');
  badge.className = 'dev-badge';
  badge.dataset['backend'] = active;
  badge.dataset['scene'] = scene;
  badge.textContent =
    (request === 'webgl2' ? `backend: ${active} (forced)` : `backend: ${active} (auto)`) +
    ` · scene: ${scene}`;
  container.appendChild(badge);
  return badge;
}
