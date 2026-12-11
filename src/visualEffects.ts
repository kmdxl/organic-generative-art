import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  NeutralToneMapping,
  NoToneMapping,
  RenderPipeline,
} from 'three/webgpu';
import type { PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { FlowStudyConfig } from './config';

const TONE_MAPPING = {
  neutral: NeutralToneMapping,
  aces: ACESFilmicToneMapping,
  agx: AgXToneMapping,
  none: NoToneMapping,
} as const;

export interface VisualEffects {
  render(): void;
  dispose(): void;
}

/**
 * Scene pass + subtle bloom, composed in linear HDR and tone-mapped /
 * color-converted once at the end by the render pipeline. Works on both the
 * WebGPU and the WebGL 2 backend.
 */
export function createVisualEffects(
  renderer: WebGPURenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  visual: FlowStudyConfig['visual'],
): VisualEffects {
  const previousToneMapping = renderer.toneMapping;
  const previousExposure = renderer.toneMappingExposure;
  renderer.toneMapping = TONE_MAPPING[visual.toneMapping];
  renderer.toneMappingExposure = visual.exposure;

  const scenePass = pass(scene, camera);
  const sceneColor = scenePass.getTextureNode('output');
  const glow = bloom(sceneColor, visual.bloom.strength, visual.bloom.radius, visual.bloom.threshold);

  const pipeline = new RenderPipeline(renderer);
  pipeline.outputNode = sceneColor.add(glow);

  return {
    render() {
      pipeline.render();
    },
    dispose() {
      pipeline.dispose();
      glow.dispose();
      scenePass.dispose();
      renderer.toneMapping = previousToneMapping;
      renderer.toneMappingExposure = previousExposure;
    },
  };
}
