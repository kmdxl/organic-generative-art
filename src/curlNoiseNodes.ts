import { float, mx_noise_vec3, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

/**
 * TSL version of the curl-noise flow field (runs inside the compute shader).
 *
 * The vector potential is MaterialX Perlin noise (`mx_noise_vec3`); the curl
 * is taken with central differences, which keeps the field divergence-free
 * to first order and therefore free of sinks and sources.
 */
export function curlNoiseNode(p: Node<'vec3'>, epsilon: number): Node<'vec3'> {
  const ex = vec3(epsilon, 0, 0);
  const ey = vec3(0, epsilon, 0);
  const ez = vec3(0, 0, epsilon);

  const dAdx = mx_noise_vec3(p.add(ex)).sub(mx_noise_vec3(p.sub(ex)));
  const dAdy = mx_noise_vec3(p.add(ey)).sub(mx_noise_vec3(p.sub(ey)));
  const dAdz = mx_noise_vec3(p.add(ez)).sub(mx_noise_vec3(p.sub(ez)));

  return vec3(
    dAdy.z.sub(dAdz.y),
    dAdz.x.sub(dAdx.z),
    dAdx.y.sub(dAdy.x),
  ).div(float(2 * epsilon));
}
