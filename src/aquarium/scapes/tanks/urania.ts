import { mix, smoothstep, vec3 } from 'three/tsl';
import { unitAt } from '../../../genome/hash';
import { PI, cos, max, noise, sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { visit, type Moment } from '../moment';
import { dusk, ring, type Pulse } from '../pulse';
import { disc, ink, ridge, sparks } from '../silhouettes';
import type { Brush } from '../horizon';

// The way leaves the glass under the great sphere and goes to where the sun stands.
const way = path((z) => -2.05 + 1.25 * z + 0.5 * Math.sin(z * 1.3 + 0.5), 0.08, 0.8);
// Light comes over this ground from the sun, as a dawn does.
const pulse: Pulse = { from: [-7.5, -2.6], length: 4.6, speed: 0.5, rest: 0.2, edge: 3 };
/** Small round worlds, half risen out of the dust: x, z, radius, height. */
const worlds = [[3.35, -0.55, 1.15, 0.62], [0.55, -1.5, 0.85, 0.5], [-4.7, 0.55, 0.95, 0.42], [4.85, 0.95, 0.6, 0.34], [1.6, 0.75, 0.55, 0.28], [-2.75, -1.75, 0.6, 0.3], [-4.9, -1.5, 0.7, 0.42]];
const round = (x: number, z: number) => { let y = 0; for (const [u, v, r, h] of worlds) y = max(y, h * Math.sqrt(max(0, 1 - ((x - u) ** 2 + (z - v) ** 2) / (r * r)))); return y; };
const ground = land([[-2.8, -1.2, 0.2, 3, 1.4]], { rise: 0.75, edge: way, dip: 0.1 });

/** A sphere of glass thread, far away. */
const cage = (c: Brush, x: number, y: number, r: number, solid: number, turn: number) => {
  ink(c, solid * 0.22);
  disc(c, x, y, r * 0.99);
  ink(c, solid);
  c.lineWidth = r * 0.035;
  for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(x, y, r, r * Math.abs(cos(turn + (i * PI) / 6)), turn, 0, 2 * PI); c.stroke(); c.beginPath(); c.ellipse(x, y, r * Math.abs(sin(turn + (i * PI) / 6)), r, turn, 0, 2 * PI); c.stroke(); }
  disc(c, x, y, r * 0.24);
  c.lineWidth = r * 0.02;
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 2 * PI + turn, l = r * (1.12 + 0.14 * (i % 3)); c.beginPath(); c.moveTo(x + r * cos(a), y + r * sin(a)); c.lineTo(x + l * cos(a), y + l * sin(a)); c.stroke(); }
};

/** It comes with the sun, from the left. */
const moment: Moment = { from: [-4.4, 0], every: 78, first: 18, speed: 0.75, gain: 1.4 };

export const scape: Scape = {
  id: 'urania', name: 'Urania', kind: 'ignota',
  water: world([0.03, 0.035, 0.03], [0.025, 0.03, 0.07], [0.012, 0.01, 0.024], [0.008, 0.01, 0.032], [1.35, 1.08, 0.82], [0.04, 0.045, 0.1], {
    sun: [-5.6, -0.7, 2.7, 1.9, [0.75, 0.33, 0.08]], shafts: 0.4,
    far: {
      paint(c, plane) {
        if (plane === 0) cage(c, -2.55, 1.55, 0.62, 0.8, 0.5);
        if (plane === 1) { cage(c, 5.35, 1.1, 1.35, 0.8, 1.1); cage(c, -9, 1.7, 1.1, 0.7, 0.2); }
        if (plane === 2) {
          // The dust of all of them together: a pale road across the sky.
          for (let i = 0; i < 260; i++) { const t = i / 260, x = -12 + 24 * t, y = 2.6 - 3.1 * t + 0.5 * noise(i * 0.31, 2); ink(c, 0.12 + 0.1 * noise(i, 4)); c.globalAlpha = 0.35; disc(c, x, y, 0.55 + 0.35 * noise(i * 1.7, 9), 0.22 + 0.1 * noise(i, 3), -0.13); }
          c.globalAlpha = 1;
          cage(c, 0.35, 1.9, 0.85, 0.7, 0.8);
        }
        ink(c, 1);
        const o = plane * 19;
        ridge(c, (x) => { let y = -2.15 + 0.32 * plane + 0.1 * noise(x * 0.8 + o, 3); for (let i = 0; i < 9; i++) { const u = -11 + i * 2.7 + 1.1 * noise(i * 3.1 + o, 1), r = 0.7 + 0.55 * noise(i * 2.3 + o, 7); if (Math.abs(x - u) < r) y = max(y, -2.25 + 0.32 * plane + Math.sqrt(r * r - (x - u) ** 2) * 0.85); } return y; });
      },
      lights(c, r) {
        sparks(c, 230, r, (i) => [-11.5 + 23 * r(i), -1.3 + 4.6 * r(i, 1)], 0.012);
        sparks(c, 150, r, (i) => { const x = -11.5 + 23 * r(i, 2), t = (x + 12) / 24; return [x, 2.6 - 3.1 * t + 0.8 * (r(i, 3) - 0.5) * (r(i, 4) + 0.3)]; }, 0.016);
      },
      tone: [[0.03, 0.028, 0.055], [0.075, 0.07, 0.155], [0.13, 0.12, 0.27]], cover: [0.95, 0.85, 0.7], glow: [1.0, 0.86, 0.72],
    },
  }),
  bed: (x, z) => ground(x, z) + round(x, z) * step(2.5, 2.1, z),
  floor: {
    edge: way, tint: [1.35, 1.2, 1.5], soil: [[0.035, 0.032, 0.055], [0.13, 0.12, 0.19]],
    light: (at, planted) => mix(vec3(0.05, 0.025, 0.008), mix(vec3(0.3, 0.1, 0.012), vec3(0.06, 0.05, 0.36), smoothstep(-4, 2.5, at.x)), smoothstep(0.1, 0.8, planted)).mul(ring(at, pulse).add(visit(at, moment).mul(1.4))).mul(dusk(0.4)),
  },
  look: 1.7,
  build(kit) {
    const planted = (x: number, z: number) => step(0.02, 0.22, way(x, z)), wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.8 + 21, z * 1.1), crown = (x: number, z: number) => step(0.02, 0.3, round(x, z));
    // The worlds wear a fur of glass, gold on the side of the sun and violet away from it.
    const cool = (x: number) => step(-3.4, 1.6, x);
    kit.sward({ habit: 'needles', count: 17000, where: (x, z) => planted(x, z) * (0.12 + 0.88 * crown(x, z)), height: (x, z) => 0.075 + 0.08 * crown(x, z), width: 0.9, low: [0.05, 0.035, 0.05], high: [0.95, 0.62, 0.32], other: [0.5, 0.46, 0.95], patch: cool, glow: [1.6, 0.75, 1.3], day: 0.55, pulse, moment, soft: 0.1, lean: 0.3 });
    kit.sward({ habit: 'bead', count: 9000, key: 9341, where: (x, z) => planted(x, z) * step(0.12, 0.02, round(x, z)) * step(0.42, 0.7, wide(x * 1.6, z * 1.5)), height: () => 0.075, width: 0.42, low: [0.05, 0.04, 0.08], high: [0.8, 0.5, 0.3], other: [0.3, 0.36, 0.95], patch: cool, glow: [2.0, 0.85, 1.45], day: 0.5, pulse, moment, soft: 0.2 });
    // Under the fur they are crusted, as anything is that has been out there for long.
    kit.sward({ habit: 'bract', count: 16000, key: 9343, where: (x, z) => planted(x, z) * (0.25 + 0.75 * crown(x, z)), height: (x, z) => 0.04 + 0.035 * wide(x * 3, z * 3), width: 1.3, low: [0.03, 0.02, 0.035], high: [0.36, 0.2, 0.12], other: [0.17, 0.13, 0.36], patch: cool, glow: [0.7, 0.3, 0.6], day: 0.4, pulse, moment, soft: 0.05, lean: 0.35 });
    kit.sward({ habit: 'cup', count: 1500, key: 9344, where: (x, z) => step(0.01, 0.07, way(x, z)) * step(0.4, 0.14, way(x, z)) * step(0.45, 0.62, wide(x * 2 + 2, z * 2)), height: () => 0.08, width: 0.75, low: [0.05, 0.03, 0.05], high: [0.85, 0.5, 0.22], other: [0.35, 0.4, 0.9], patch: cool, glow: [1.8, 0.8, 1.3], day: 0.5, pulse, moment, soft: 0.2 });
    // The young of the great ones stand on threads until they let go.
    kit.sward({ habit: 'globe', count: 420, key: 9342, where: (x, z) => planted(x, z) * step(0.5, 0.68, wide(x * 1.1 + 5, z * 1.3)) * step(1.5, 0.6, z), height: (x, z) => 0.2 + 0.26 * wide(x * 2, z) + 0.14 * step(-0.6, -2, z), width: 0.26, low: [0.08, 0.055, 0.07], high: [0.62, 0.4, 0.24], other: [0.34, 0.4, 0.78], patch: cool, glow: [2.1, 1.0, 1.5], day: 0.4, pulse, moment, soft: 0.8, lean: 0.35 });
    ([[1000343, 2.35, 1.15, 0.42], [1000185, -3.85, 1.15, 0.4], [1000343, 4.25, -0.35, 0.4]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: i, glow: 1 }));
    // The dust of the small worlds lifts off them, one after another, and goes to be stars.
    kit.spores({ count: 420, from: (_i, q) => { for (let k = 0; k < 12; k++) { const x = -5.5 + 11 * q(k * 2 + 30), z = -2.2 + 4 * q(k * 2 + 31); if (round(x, z) > 0.12 && q(k + 60) < crown(x, z)) return [x, ground(x, z) + round(x, z) + 0.12, z]; } return undefined; }, size: 0.0105, colour: [2.3, 1.15, 0.5], other: [0.75, 0.7, 2.6], rise: 0.13, stray: 0.4, life: 34, over: 9, after: (x, _y, z) => Math.hypot(x + 4.4, z) / 0.75, moment, day: 0.6 });
    // Spheres of glass thread at rest in the dark, each lit on the side of one sun.
    kit.swimmers.push(
      [1000043, 'feather', 3.1, 1.75, 0.35, -0.6, 0.45], [1000031, 'feather', 1.35, -2.35, 0.75, 0.1, 0.6], [1000141, 'feather', 0.95, -4.3, -0.35, 0.5, 0.7],
      [1000076, 'feather', 0.7, 4.75, 1.5, 0.3, 0.6], [1000183, 'feather', 0.5, -0.75, -1.05, 0.9, 1], [1000265, 'feather', 0.42, -0.95, 1.9, -0.8, 0.7], [1000274, 'feather', 0.5, 4.5, -0.85, 0.7, 0.8],
      ...Array.from({ length: 10 }, (_, i) => { const q = (k: number) => unitAt(8100 + i, k); return [1002213, 'feather', 0.1 + 0.1 * q(0), -5.2 + 10.4 * q(1), -1.2 + 3.3 * q(2), -1.8 + 3.2 * q(3), 1.2] as [number, 'feather', number, number, number, number, number]; }));
  },
};
