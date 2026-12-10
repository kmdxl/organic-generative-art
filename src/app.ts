import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getRequestedBackend } from './backend';
import { createDiagnosticScene } from './diagnosticScene';
import { createRenderer } from './renderer';
import { showDevBadge } from './ui';

export interface App {
  dispose(): void;
}

/** Boots the renderer, scene, camera controls, resize handling and render loop. */
export async function startApp(container: HTMLElement): Promise<App> {
  const request = getRequestedBackend();
  const { renderer, backend } = await createRenderer(container, request);

  const aspect = container.clientWidth / Math.max(container.clientHeight, 1);
  const diagnostic = createDiagnosticScene(aspect);
  const { scene, camera } = diagnostic;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 4;
  controls.maxDistance = 60;

  const badge = showDevBadge(container, backend, request);

  const resize = (): void => {
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  };

  // The container always fills the viewport, so observing it covers window
  // resizes, mobile rotation and browser zoom.
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);

  // setAnimationLoop also guarantees the renderer is initialized before the first frame.
  void renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    dispose() {
      void renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      controls.dispose();
      diagnostic.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      badge?.remove();
    },
  };
}
