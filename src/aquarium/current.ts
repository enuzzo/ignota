import { Data3DTexture, LinearFilter } from 'three/webgpu';
import { sin, texture3D, vec3 } from 'three/tsl';
import { type Obstacle, type Wake, circulation, nx, ny, nz } from './circulation';
import { inlet, outlet } from './interface';
import { seconds } from './light';
import type { N } from '../tsl';

const volume = new Data3DTexture(new Uint8Array(8 * nx * ny * nz), nx, nz, ny * 2);
volume.minFilter = volume.magFilter = LinearFilter;
volume.needsUpdate = true;

// The first half of the texture is instantaneous water velocity. The
// second is a damped response to it. Stiff stipes and long leaves sample
// the latter. Roots, nodes and buds use the same world-space coordinate.
export function current(p: N, slow = true): N {
  const y = p.y
    .mul(1 / 11)
    .clamp(-0.2385, 0.2385)
    .add(slow ? 0.75 : 0.25);
  const at = vec3(p.x.mul(1 / 12).add(0.5), p.z.mul(0.2).add(0.5), y);
  return (texture3D as N)(volume, at)
    .level(0)
    .rgb.sub(128 / 255)
    .mul(0.52 / 0.49);
}

// A small local flexural mode travels up the blade. Length, insertion
// and twist are individual. Its excitation scales with the actual flow.
export function vibration(velocity: N, phase: N, height: N, frequency: number, lag: number): N {
  const t = (seconds as N).mul(frequency).add(phase).sub(height.mul(lag));
  return sin(t)
    .add(sin(t.mul(1.732).add(phase)).mul(0.37))
    .mul(velocity.length().min(0.36));
}

export function pump(habitat: Obstacle, marine: boolean) {
  const flow = circulation(habitat, marine, outlet, inlet);
  volume.image.data = flow.pixels;
  volume.needsUpdate = true;
  return {
    at: flow.at,
    errors: flow.errors,
    update(dt: number, t: number, animals: Wake[]) {
      flow.update(dt, t, animals);
      volume.needsUpdate = true;
    },
  };
}

export function sproutMotion(anchor: N, deflection: N, phase: N, moss: boolean): N {
  const flow = current(anchor, false);
  const flex = vibration(flow, phase, deflection, moss ? 3.681 : 2.85, 4.2);
  const lean = flow.mul(moss ? 0.57 : 0.918).add(vec3(0.192, 0.337, 0.261).mul(flex));
  return lean.mul(deflection);
}
