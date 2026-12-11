import { Color, PerspectiveCamera, Scene, Sprite, Vector3 } from 'three/webgpu';
import type { WebGPURenderer } from 'three/webgpu';
import type { ActiveBackend } from './backend';
import { CpuParticleSimulation } from './cpuParticleSimulation';
import { FLOW_STUDY_01 } from './config';
import type { FlowStudyConfig } from './config';
import { GpuParticleSimulation } from './gpuParticleSimulation';
import { createParticleData } from './particleData';
import { createParticleMaterial } from './particleMaterial';
import type { ParticleMaterialHandle } from './particleMaterial';
import type { ParticleSimulation } from './particleSimulation';
import type { SceneInstance } from './sceneInstance';
import { createVisualEffects } from './visualEffects';

/** Frame at which the GPU simulation proves it works (one read-back). */
const GPU_VERIFY_FRAME = 24;

interface ParticleSystem {
  simulation: ParticleSimulation;
  material: ParticleMaterialHandle;
  sprite: Sprite;
}

/**
 * Flow Study 01 — the first artwork.
 *
 * WebGPU backend: GPU compute simulation (~28k particles).
 * WebGL 2 backend: CPU simulation with a reduced particle count (~6.5k).
 */
export function createArtisticScene(
  renderer: WebGPURenderer,
  backend: ActiveBackend,
  aspect: number,
  config: FlowStudyConfig = FLOW_STUDY_01,
): SceneInstance {
  const scene = new Scene();
  scene.background = new Color(config.visual.background);

  const cam = config.camera;
  const camera = new PerspectiveCamera(cam.fov, aspect, 0.1, 300);
  camera.position.set(...cam.position);

  function buildParticleSystem(kind: 'gpu' | 'cpu'): ParticleSystem {
    const sim = config.simulation;
    const data = createParticleData(
      kind === 'gpu' ? config.particles.gpu : config.particles.cpu,
      config,
      kind === 'gpu' ? 0 : 1,
    );
    const simulation: ParticleSimulation =
      kind === 'gpu'
        ? new GpuParticleSimulation(renderer, data, sim)
        : new CpuParticleSimulation(data, sim, config.seed);
    const visual =
      kind === 'cpu'
        ? {
            ...config.visual,
            sizeScale: config.visual.sizeScale * config.visual.cpuCompensation.size,
            intensity: config.visual.intensity * config.visual.cpuCompensation.intensity,
          }
        : config.visual;
    const material = createParticleMaterial(simulation, data, visual, sim.maxSpeed);

    const sprite = new Sprite(material.material);
    sprite.count = data.count;
    sprite.frustumCulled = false; // instanced positions are outside the sprite's own bounds
    scene.add(sprite);
    return { simulation, material, sprite };
  }

  function disposeParticleSystem(system: ParticleSystem): void {
    scene.remove(system.sprite);
    system.simulation.dispose();
    system.material.dispose();
  }

  let particles: ParticleSystem;
  if (backend === 'webgpu') {
    try {
      particles = buildParticleSystem('gpu');
    } catch (error) {
      console.warn('GPU simulation could not be created, using the CPU simulation.', error);
      particles = buildParticleSystem('cpu');
    }
  } else {
    // WebGL 2 does not run the WebGPU compute simulation.
    particles = buildParticleSystem('cpu');
  }

  const effects = createVisualEffects(renderer, scene, camera, config.visual);

  let frame = 0;
  let verifying = false;
  let disposed = false;

  function fallBackToCpu(reason: string): void {
    console.warn(`GPU simulation disabled (${reason}); switching to the CPU simulation.`);
    disposeParticleSystem(particles);
    particles = buildParticleSystem('cpu');
  }

  return {
    scene,
    camera,
    controls: {
      target: new Vector3(...cam.target),
      autoRotateSpeed: cam.autoRotateSpeed,
      minDistance: cam.minDistance,
      maxDistance: cam.maxDistance,
    },
    describe: () => `${particles.simulation.kind} sim · ${particles.simulation.count} particles`,
    update(dt, elapsed) {
      frame++;
      particles.simulation.update(dt, elapsed);

      const { simulation } = particles;
      if (simulation.kind === 'gpu' && simulation.verify && !verifying && frame === GPU_VERIFY_FRAME) {
        verifying = true;
        simulation
          .verify()
          .then((ok) => {
            if (!ok && !disposed) fallBackToCpu('state check failed');
          })
          .catch((error: unknown) => {
            console.warn('GPU simulation check could not run.', error);
            if (!disposed) fallBackToCpu('state check errored');
          });
      }
    },
    render() {
      effects.render();
    },
    dispose() {
      disposed = true;
      effects.dispose();
      disposeParticleSystem(particles);
    },
  };
}
