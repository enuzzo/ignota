import { mix, normalWorld, sin as wave, smoothstep, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { lamp, seconds } from '../light';
import type { Fresh } from '../catalog';
import type { Far } from '../scapes/horizon';
import { disc, ink, limb, ridge } from '../scapes/silhouettes';
import { PI, cos, noise, sin } from './field';
import { night } from './nocturne';

type RGB = [number, number, number];
/** The evening of a planted Ignota tank: what stands behind it, and the one warm light in it. */
export interface Nightfall {
  /** Rear pane at the foot and under the surface. */
  wall: [RGB, RGB];
  /** Colour the water itself sends to the lens. */
  tint: RGB;
  /** An afterglow on the pane: centre, half width, half height, colour. */
  sun?: [number, number, number, number, RGB];
  far?: Far;
  /** Where the lamp falls along the tank, and how much is left beside it. */
  focus: number;
  shade: number;
  /** What the great lantern lights round it: its heart, its colour, how far it reaches. */
  hearth?: { at: [number, number, number]; colour: RGB; reach: number };
}

const evenings: Record<Fresh, Nightfall> = {
  iwagumi: { wall: [[0.009, 0.053, 0.113], [0.009, 0.053, 0.113]], tint: [0.024, 0.126, 0.236], focus: 0, shade: 0.94 },
  // A valley after sunset: other whorls stand in the haze behind this one.
  sanzon: {
    wall: [[0.03, 0.02, 0.062], [0.006, 0.026, 0.085]], tint: [0.05, 0.075, 0.2], focus: 2.2, shade: 0.5,
    sun: [2.3, -1.5, 4.2, 1.35, [0.95, 0.15, 0.12]],
    far: {
      paint(c, plane, r) {
        ink(c, 1);
        ridge(c, (x) => -1.95 + 0.5 * plane + 0.26 * noise(x * 0.45 + plane * 9, 3) + 0.05 * noise(x * 2.1, plane));
        c.lineCap = 'butt';
        for (const [x, size, way] of ([[[-3.6, 1.05, 1]], [[5.6, 1.3, -1], [-8.4, 1.5, 1]], [[-0.7, 2.0, -1], [8.6, 1.7, 1]]] as [number, number, number][][])[plane]) {
          // Each a horn that closes on itself, broad at the root and gone at the tip.
          const foot = -2.2 + 0.5 * plane, n = 46;
          for (let i = 0; i < n; i++) {
            const at = (t: number) => { const a = PI * (1.02 - 1.55 * t), q = size * (1 - 0.35 * t); return [x + way * q * cos(a), foot + size * 0.75 + q * sin(a) - (1 - t) ** 6 * size * 0.9] as const; };
            const [a, b] = at(i / n), [u, v] = at((i + 1.6) / n);
            c.lineWidth = size * (0.5 * (1 - i / n) ** 0.8 + 0.02 + 0.03 * r(i, plane));
            c.beginPath(); c.moveTo(a, b); c.lineTo(u, v); c.stroke();
          }
        }
      },
      tone: [[0.03, 0.014, 0.06], [0.13, 0.036, 0.11], [0.3, 0.07, 0.13]], cover: [0.85, 0.75, 0.62],
    },
    hearth: { at: [2.1, -0.24, -0.55], colour: [1.5, 0.42, 0.13], reach: 0.95 },
  },
  // A clearing: green dusk between the boughs, and a grove that goes on into it.
  ryuboku: {
    wall: [[0.012, 0.07, 0.075], [0.006, 0.03, 0.09]], tint: [0.02, 0.115, 0.15], focus: 1.2, shade: 0.52,
    sun: [1.35, -0.75, 2.5, 1.7, [0.1, 0.27, 0.15]],
    far: {
      paint(c, plane, r) {
        ink(c, 1);
        ridge(c, (x) => -1.8 + 0.42 * plane + 0.22 * noise(x * 0.6 + plane * 7, 5) + 0.06 * noise(x * 2.7, plane));
        // Drowned boughs that fork and fork again, each bowing to the clearing.
        [[-7.4, 7.6], [-3.4, 4.6, 9.4], [-9.2, -0.5, 2.7, 6.4]][plane].forEach((x, i) => {
          limb(c, x, -2.7 + 0.4 * plane, PI / 2 + (x < 1.5 ? -0.34 : 0.34), 2.1 + 0.5 * r(i, 3), [0.5, 0.42, 0.34][plane], 3, r, i + 1 + plane * 7, 0.62);
          disc(c, x, -2.55 + 0.42 * plane, 0.62, 0.42);
        });
      },
      tone: [[0.005, 0.02, 0.032], [0.012, 0.052, 0.064], [0.03, 0.12, 0.11]], cover: [0.9, 0.78, 0.6],
    },
    hearth: { at: [1.12, -0.62, -0.42], colour: [1.55, 0.5, 0.12], reach: 1.0 },
  },
};
export const evening = () => (night ? evenings[night] : undefined);

/** It breathes slowly, and gives more when the lamp goes down. */
export const ember = (): N => wave((seconds as N).mul(0.42)).mul(0.13).add(0.87).mul(mix(1.35, 0.85, smoothstep(0.16, 0.8, (lamp as N).g))) as N;
/** Light of the lantern on a skin of this colour at p. Matte: it wraps a little round what it touches. */
export function hearthlight(p: N, colour: N): N {
  const hearth = evening()?.hearth;
  if (!hearth) return vec3(0) as N;
  const way = vec3(...hearth.at).sub(p).toVar() as N, d2 = way.dot(way).div(hearth.reach ** 2) as N;
  const facing = (normalWorld as N).dot(way.normalize()).mul(0.6).add(0.4).max(0) as N;
  // What it lights has its own colour, and some of the grey that every skin has.
  return colour.add(colour.dot(vec3(0.3, 0.5, 0.2)).mul(0.8)).mul(vec3(...hearth.colour)).mul(facing).mul(d2.add(0.16).reciprocal()).mul(d2.mul(-0.32).exp()).mul(ember().mul(0.55)) as N;
}
