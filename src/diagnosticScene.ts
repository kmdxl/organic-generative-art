import {
  Color,
  InstancedBufferAttribute,
  PerspectiveCamera,
  PointsNodeMaterial,
  SRGBColorSpace,
  Scene,
  Sprite,
} from 'three/webgpu';
import { float, instancedBufferAttribute, shapeCircle } from 'three/tsl';

const POINT_COUNT = 6000;
const CLOUD_RADIUS = 6;
const POINT_SIZE = 0.12;
const BACKGROUND = 0x05060a;

export interface DiagnosticScene {
  scene: Scene;
  camera: PerspectiveCamera;
  dispose(): void;
}

/** Small deterministic PRNG so the diagnostic cloud looks the same on every run. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Renderer-verification scene: a static cloud of points filling a sphere.
 *
 * WebGPU only draws 1 px point primitives, so the points are rendered as
 * instanced camera-facing sprites (`Sprite` + `PointsNodeMaterial`), which
 * works the same on both backends.
 */
export function createDiagnosticScene(aspect: number): DiagnosticScene {
  const scene = new Scene();
  scene.background = new Color(BACKGROUND);

  const camera = new PerspectiveCamera(50, aspect, 0.1, 200);
  camera.position.set(0, 2, 16);

  const random = mulberry32(20260101);
  const positions = new Float32Array(POINT_COUNT * 3);
  const colors = new Float32Array(POINT_COUNT * 3);
  const color = new Color();

  for (let i = 0; i < POINT_COUNT; i++) {
    // Uniform distribution inside a sphere.
    const radius = CLOUD_RADIUS * Math.cbrt(random());
    const cosTheta = 2 * random() - 1;
    const sinTheta = Math.sqrt(1 - cosTheta * cosTheta);
    const phi = 2 * Math.PI * random();

    const x = radius * sinTheta * Math.cos(phi);
    const y = radius * cosTheta;
    const z = radius * sinTheta * Math.sin(phi);

    positions.set([x, y, z], i * 3);

    // Hue follows height, lightness follows distance from the center, so depth
    // and orientation are readable while orbiting.
    const h = 0.55 + 0.2 * (y / CLOUD_RADIUS);
    const l = 0.45 + 0.25 * (radius / CLOUD_RADIUS);
    color.setHSL(h, 0.8, l, SRGBColorSpace);
    colors.set([color.r, color.g, color.b], i * 3);
  }

  const positionAttribute = new InstancedBufferAttribute(positions, 3);
  const colorAttribute = new InstancedBufferAttribute(colors, 3);

  const material = new PointsNodeMaterial({
    positionNode: instancedBufferAttribute(positionAttribute, 'vec3'),
    colorNode: instancedBufferAttribute(colorAttribute, 'vec3'),
    opacityNode: shapeCircle(),
    sizeNode: float(POINT_SIZE),
    sizeAttenuation: true,
    alphaToCoverage: true,
  });

  const points = new Sprite(material);
  points.count = POINT_COUNT;
  // The sprite's own bounds do not cover the instanced positions.
  points.frustumCulled = false;
  scene.add(points);

  return {
    scene,
    camera,
    dispose() {
      material.dispose();
    },
  };
}
