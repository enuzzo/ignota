import { sin, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { seconds } from '../light';
import { dusk } from '../scapes/pulse';

/**
 * Living light, one law for every Ignota tank. An accent, never a wash: the mask says where,
 * and most of an animal or of the ground should answer zero. Add the result to a `colorNode`.
 * It costs no pass and nothing on the CPU.
 * How it grows as the lamp goes down is `dusk`, shared with the living floors of the collection.
 */
export type Hue = readonly [number, number, number];

/** Linear colours that stay saturated under the neutral tone curve. */
export const hues = {
  magenta: [1.35, 0.05, 0.62],
  coral: [1.5, 0.2, 0.09],
  amber: [1.4, 0.52, 0.03],
  lime: [0.46, 1.25, 0.05],
  jade: [0.03, 1.2, 0.52],
  cyan: [0.03, 0.92, 1.3],
  violet: [0.5, 0.12, 1.5],
} as const satisfies Record<string, Hue>;

/** `phase` in radians: neighbours with different phases breathe apart. `day` is what is left of the light at noon. */
export function neon(mask: N, colour: N | Hue, phase: N, day = 0.55): N {
  const tint = Array.isArray(colour) ? vec3(...(colour as unknown as [number, number, number])) : (colour as N);
  const breath = sin((seconds as N).mul(0.63).add(phase)).mul(0.24).add(0.76);
  return tint.mul(mask).mul(breath).mul(dusk(day)).mul(0.85) as N;
}
