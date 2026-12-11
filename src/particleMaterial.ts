import { AdditiveBlending, Color, InstancedBufferAttribute, PointsNodeMaterial } from 'three/webgpu';
import type { Node } from 'three/webgpu';
import {
  cameraPosition,
  distance,
  float,
  instancedBufferAttribute,
  length,
  mix,
  positionWorld,
  pow,
  saturate,
  smoothstep,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import type { FlowStudyConfig } from './config';
import type { ParticleData } from './particleData';
import type { ParticleSimulation } from './particleSimulation';

export interface ParticleMaterialHandle {
  material: PointsNodeMaterial;
  dispose(): void;
}

/**
 * Soft circular additive sprites. Brightness follows speed slightly, and
 * distant particles fade and shift toward a deep blue, which gives the cloud
 * atmospheric depth without any extra geometry.
 */
export function createParticleMaterial(
  simulation: ParticleSimulation,
  data: ParticleData,
  visual: FlowStudyConfig['visual'],
  maxSpeed: number,
): ParticleMaterialHandle {
  const colorAttribute = new InstancedBufferAttribute(data.colors, 4);
  const lookAttribute = new InstancedBufferAttribute(data.look, 4);

  const color = instancedBufferAttribute(colorAttribute, 'vec4') as Node<'vec4'>;
  const look = instancedBufferAttribute(lookAttribute, 'vec4') as Node<'vec4'>;

  // Circular, soft-edged sprite.
  const radial = length(uv().sub(0.5)).mul(2);
  const shape = pow(float(1).sub(smoothstep(0.1, 1.0, radial)), 1.4);

  // Depth: fade and tint with distance from the camera.
  const fade = visual.depthFade;
  const cameraDistance = distance(cameraPosition, positionWorld);
  const depth = smoothstep(fade.near, fade.far, cameraDistance);
  const depthFactor = mix(float(1), float(fade.minimum), depth);

  const speed = length(simulation.velocityNode.xyz);
  const speedBoost = mix(float(0.8), float(1.25), saturate(speed.div(maxSpeed * 0.5)));

  const far = new Color(visual.palette.farTint);
  const farTint = vec3(far.r, far.g, far.b);
  const tinted = mix(color.rgb, farTint, depth.mul(fade.tint));

  const material = new PointsNodeMaterial({
    positionNode: simulation.positionNode.xyz,
    sizeNode: look.x.mul(visual.sizeScale),
    sizeAttenuation: true,
    colorNode: vec4(tinted.mul(look.z).mul(speedBoost).mul(depthFactor).mul(visual.intensity), 1),
    opacityNode: shape.mul(look.y),
  });
  material.transparent = true;
  material.blending = AdditiveBlending;
  material.depthWrite = false;
  material.depthTest = false;

  return {
    material,
    dispose() {
      material.dispose();
      colorAttribute.dispose?.();
      lookAttribute.dispose?.();
    },
  };
}
