# Organic Generative Art — Phase 01: Project Foundation

Browser-based engine for organic, continuously evolving 3D particle scenes.
Phase 01 contains only the technical foundation: a renderer-verification scene
(a static point cloud), not the final artwork.

## Stack

TypeScript · Three.js (`three/webgpu`, `WebGPURenderer`, TSL) · WebGPU with its
built-in WebGL 2 fallback · Vite · npm

## Requirements

- Node.js `^20.19.0` or `>=22.12.0` (required by Vite 8). Node.js 26 LTS is recommended.
- A browser with WebGPU or WebGL 2.

## Getting started

```bash
npm install
npm run dev        # development server (http://localhost:5173)
npm run typecheck  # TypeScript check only
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build locally
```

## Backend testing

| Mode | How | Expected label (dev only) |
| --- | --- | --- |
| Automatic (WebGPU, falls back to WebGL 2) | `http://localhost:5173/` | `backend: webgpu (auto)` or `backend: webgl2 (auto)` |
| Forced WebGL 2 (`forceWebGL: true`) | `http://localhost:5173/?backend=webgl2` | `backend: webgl2 (forced)` |

The `?backend=webgl2` switch and the backend label exist **only in development**
(`import.meta.env.DEV`); production builds contain neither. GPU compute shaders
are not assumed to be available on the WebGL 2 backend.

To confirm the automatic fallback, open the page in a browser or profile where
WebGPU is disabled (for example `chrome://flags` → *Unsafe WebGPU Support*
off) and check that the label reads `webgl2 (auto)`.

## Controls

Mouse / touch orbit camera: drag to rotate, wheel or pinch to zoom, right-drag to pan.

## Structure

```
index.html
src/
  main.ts            entry point, fatal-error handling, HMR cleanup
  app.ts             wires renderer, scene, controls, resize and render loop
  backend.ts         backend types and the dev-only backend switch
  renderer.ts        async WebGPURenderer creation and backend detection
  diagnosticScene.ts static 3D point cloud (instanced sprites)
  ui.ts              error overlay and dev-only backend label
  style.css          full-viewport canvas styles
```

## Notes

- WebGPU draws point primitives at 1 px only, so the cloud is rendered as
  instanced camera-facing sprites (`Sprite` + `PointsNodeMaterial`), which
  behaves the same on both backends.
- The production bundle is about 840 kB (226 kB gzip), mostly Three.js; Vite
  prints a chunk-size warning. Code splitting is left for a later phase.
