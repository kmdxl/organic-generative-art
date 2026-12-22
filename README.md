# Organic Generative Art

<p>
  <a href="https://github.com/kmdxl/organic-generative-art/actions/workflows/ci.yml"><img src="https://github.com/kmdxl/organic-generative-art/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status" /></a>
  <img src="https://img.shields.io/badge/TypeScript-7.0.2-3178C6?logo=typescript&logoColor=white" alt="TypeScript 7" />
  <img src="https://img.shields.io/badge/Three.js-WebGPU%20%2B%20WebGL2-black?logo=threedotjs&logoColor=white" alt="Three.js WebGPU and WebGL 2" />
</p>

Browser-based engine for organic, continuously evolving 3D particle scenes.

- **Phase 01** — foundation and renderer verification (diagnostic point cloud).
- **Phase 02** — particle engine and the first artwork, **Flow Study 01**.

## Stack

TypeScript · Three.js (`three/webgpu`, `WebGPURenderer`, TSL) · WebGPU with its
built-in WebGL 2 fallback · Vite · npm

## Requirements

- Node.js `^20.19.0` or `>=22.12.0` (Vite 8). Node.js 26 LTS is recommended.
- A browser with WebGPU or WebGL 2.

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm run build      # typecheck + production build into dist/
npm run preview
```

## Scenes and test switches

| URL | Result |
| --- | --- |
| `/` | Flow Study 01 (default) |
| `/?scene=diagnostic` | Phase 01 diagnostic point cloud (available in all builds) |
| `/?backend=webgl2` | Forces the WebGL 2 backend (**development only**) |
| `/?scene=diagnostic&backend=webgl2` | Both |

In development a small label shows the active backend, scene, simulation kind
and particle count. Production builds contain no label and ignore `?backend=`.

Camera: drag to orbit, wheel/pinch to zoom, right-drag to pan. A very slow
auto-rotation runs by default (`camera.autoRotateSpeed` in the config).

## Flow Study 01 — how it works

Every particle belongs to one of six hand-authored **streams** (closed loops
described by three Fourier harmonics whose phases drift slowly, so the loops
morph). Each frame a particle:

1. advances along its stream (slow segments become dense, fast ones sparse);
2. is pulled to its moving place on the stream by a damped spring;
3. is pushed by a two-octave **curl-noise** flow field (divergence-free, so
   it swirls instead of clumping).

Integration is semi-implicit Euler with a clamped step (`maxDelta`), a speed
limit and hard bounds, so the state cannot explode. Initialization is fully
deterministic (`seed` in the config).

| Backend | Simulation | Particles |
| --- | --- | --- |
| WebGPU | TSL compute shader, state in storage buffers, one dispatch per frame, no per-frame CPU→GPU copies | 28,500 |
| WebGL 2 | CPU loop (`CpuParticleSimulation`), no GPU compute | 6,500 |

Both implement `ParticleSimulation`. After 24 frames the GPU path does a
one-time read-back self-check; if the state is invalid it switches to the CPU
simulation automatically.

Rendering uses soft circular additive sprites, depth fading/tinting, and a
subtle bloom (`RenderPipeline` + `BloomNode`), with neutral tone mapping.

## Tuning

Everything artistic lives in `src/config.ts`: stream shapes, thickness,
speeds, palette, particle counts, curl strength, bloom, camera.

## Structure

```
src/
  main.ts, app.ts          entry, render loop, controls, resize
  backend.ts, renderer.ts  backend request/detection, async renderer init
  sceneSelect.ts           ?scene= routing
  sceneInstance.ts         common scene interface
  diagnosticScene.ts       Phase 01 point cloud
  artisticScene.ts         Flow Study 01 (picks GPU or CPU simulation)
  config.ts                all parameters
  flowField.ts             stream curves (shared layout + CPU math)
  curlNoise.ts             CPU Perlin + curl noise
  curlNoiseNodes.ts        TSL curl noise
  particleData.ts          deterministic initial state and look
  particleSimulation.ts    simulation interface
  gpuParticleSimulation.ts WebGPU compute simulation
  cpuParticleSimulation.ts WebGL 2 CPU simulation
  particleMaterial.ts      sprite material
  visualEffects.ts         render pipeline, bloom, tone mapping
  ui.ts, style.css         error overlay, dev label
```

## Notes

- WebGPU draws 1 px points only, so particles are instanced sprites
  (`Sprite` + `PointsNodeMaterial`) on both backends.
- The bundle is about 880 kB (238 kB gzip), mostly Three.js; Vite warns about
  chunk size. Code splitting is left for a later phase.
