import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getRequestedBackend } from './backend';
import { createArtisticScene } from './artisticScene';
import { createDiagnosticScene } from './diagnosticScene';
import { createRenderer } from './renderer';
import { FLOW_STUDY_01 } from './config';
import { getRequestedScene } from './sceneSelect';
import type { SceneInstance } from './sceneInstance';
import { showDevBadge, updateDevBadge } from './ui';

export interface App {
  dispose(): void;
}

/** Longest simulation step accepted per frame (e.g. after a tab was hidden). */
const MAX_FRAME_DELTA = FLOW_STUDY_01.simulation.maxDelta;

/** Boots the renderer, scene, camera controls, resize handling and render loop. */
export async function startApp(container: HTMLElement): Promise<App> {
  const request = getRequestedBackend();
  const sceneName = getRequestedScene();
  const { renderer, backend } = await createRenderer(container, request);

  const aspect = container.clientWidth / Math.max(container.clientHeight, 1);
  let instance: SceneInstance;
  try {
    instance =
      sceneName === 'diagnostic'
        ? createDiagnosticScene(aspect)
        : createArtisticScene(renderer, backend, aspect);
  } catch (error) {
    renderer.dispose();
    renderer.domElement.remove();
    throw error;
  }
  const { scene, camera } = instance;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = instance.controls?.minDistance ?? 4;
  controls.maxDistance = instance.controls?.maxDistance ?? 60;
  if (instance.controls) {
    controls.target.copy(instance.controls.target);
    controls.autoRotate = instance.controls.autoRotateSpeed !== 0;
    controls.autoRotateSpeed = instance.controls.autoRotateSpeed;
  }
  controls.update();

  const badge = showDevBadge(container, backend, request, sceneName);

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

  let lastTime: number | null = null;
  let elapsed = 0;
  let lastDetail = '';

  // setAnimationLoop also guarantees the renderer is initialized before the first frame.
  void renderer.setAnimationLoop((time: number) => {
    const delta = lastTime === null ? 0 : (time - lastTime) / 1000;
    lastTime = time;
    // Clamp so a long pause never produces one huge, unstable simulation step.
    const dt = Math.min(Math.max(delta, 0), MAX_FRAME_DELTA);
    elapsed += dt;

    controls.update();
    instance.update?.(dt, elapsed);

    if (instance.render) instance.render();
    else renderer.render(scene, camera);

    const detail = instance.describe?.() ?? '';
    if (detail !== lastDetail) {
      lastDetail = detail;
      updateDevBadge(badge, detail);
    }
  });

  return {
    dispose() {
      void renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      controls.dispose();
      instance.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      badge?.remove();
    },
  };
}
