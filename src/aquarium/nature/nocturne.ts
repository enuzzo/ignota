import { positionWorld, smoothstep, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import type { Fresh } from '../catalog';
import { seconds } from '../light';

// Each tank builds its materials once. Daylight tanks compile no emission graph.
export let night: Fresh | undefined;
export function nocturne(layout?: Fresh) {
  night = layout;
}

export function lumen(): N {
  return night === 'sanzon' ? vec3(0.54, 0.23, 1.63)
    : night === 'iwagumi' ? vec3(0.082, 1.19, 0.73) : vec3(0.046, 0.76, 1.47);
}

// Colonies share a slow travelling excitation, with shaded gaps between them.
export function colonyLight(mask: N, colour: N = lumen()): N {
  const p: N = positionWorld;
  const t: N = seconds;
  const phase = p.x.mul(2.71).add(p.z.mul(3.81)).add(p.y.mul(4.17));
  const drift = phase.add(t.mul(0.56)).sin().mul(0.22).add(0.83);
  const field = phase.sin().add(p.z.mul(6.2).sub(p.x.mul(1.83)).sin().mul(0.74));
  return colour.mul(mask).mul(smoothstep(0.24, 1.56, field).mul(0.95).add(0.05)).mul(drift);
}
