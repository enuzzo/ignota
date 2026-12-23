import { mix, smoothstep, vec3 } from 'three/tsl';
import { unitAt } from '../../../genome/hash';
import { PI, max, noise, sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { visit, type Moment } from '../moment';
import { dusk, ring, type Pulse } from '../pulse';
import { ink, ridge, sparks } from '../silhouettes';
import type { Brush } from '../horizon';

// Everything goes to where the animal hangs.
const way = path((z) => 0.55 - 0.72 * z + 0.4 * Math.sin(z * 1.2), 0.1, 0.9);
const pulse: Pulse = { from: [1.35, -0.4], length: 2.8, speed: 0.48, rest: 0.18, edge: 3.5 };

/** One of the others, very far: a bell and what it trails. */
function bell(c: Brush, x: number, y: number, r: number, solid: number, key: number) {
  c.lineWidth = r * 0.03;
  for (let i = 0; i < 17; i++) { const s = i / 8 - 1, l = r * (2.2 + 1.5 * unitAt(key, i)); ink(c, solid * 0.5); c.beginPath(); c.moveTo(x + s * r * 0.9, y); for (let k = 1; k <= 9; k++) { const t = k / 9; c.lineTo(x + s * r * (0.9 + 0.25 * t) + 0.16 * r * sin(t * 5 + i) * t - 0.7 * r * t * t, y - l * t); } c.stroke(); }
  ink(c, solid * 0.75);
  c.beginPath(); c.ellipse(x - 0.15 * r, y - 0.7 * r, 0.24 * r, 1.1 * r, -0.2, 0, 2 * PI); c.fill();
  ink(c, solid);
  c.beginPath(); c.ellipse(x, y, r, r * 0.92, 0, 0, PI); c.fill();
  c.beginPath(); c.ellipse(x, y, r, r * 0.18, 0, 0, 2 * PI); c.fill();
}

/** The great one calls, and the ground lifts its arms in a ring that goes out from under her. */
const moment: Moment = { from: [1.35, -0.4], every: 78, first: 20, speed: 0.6, gain: 1.5 };

export const scape: Scape = {
  id: 'gorgo', name: 'Gorgo', kind: 'ignota',
  water: world([0.055, 0.06, 0.04], [0.26, 0.09, 0.2], [0.1, 0.025, 0.085], [0.3, 0.1, 0.2], [1.1, 0.87, 0.97], [0.16, 0.06, 0.14], {
    sun: [-2.6, 1.4, 3.0, 1.5, [0.42, 0.15, 0.16]],
    far: {
      paint(c, plane) {
        if (plane === 0) bell(c, -4.4, 1.35, 0.62, 0.7, 7901);
        if (plane === 1) { bell(c, -1.9, 1.75, 0.55, 0.85, 7902); bell(c, 7.7, 0.9, 0.95, 0.85, 7903); }
        if (plane === 2) { bell(c, -5.6, 1.6, 0.6, 1, 7904); bell(c, -3.1, 0.55, 0.34, 1, 7905); bell(c, 4.1, 1.35, 0.45, 1, 7906); bell(c, 0.1, 0.9, 0.28, 1, 7907); }
        // Arms of the ground reach up for them.
        ink(c, 1);
        const base = -2.1 + 0.25 * plane;
        ridge(c, (x) => base + 0.22 * noise(x * 0.5 + plane * 17, 3));
        for (let i = 0; i < 34; i++) { const x = -11.5 + 23 * unitAt(7910 + plane, i), h = (0.5 + 0.9 * unitAt(7910 + plane, i, 1)) * (1 - 0.18 * plane); for (let k = 0; k < 12; k++) { const t = k / 12, u = (k + 1) / 12, at = (s: number): [number, number] => [x + 0.22 * h * s * sin(s * 6 + i), base + h * s]; c.lineWidth = 0.1 * (1 - 0.8 * t) * (0.6 + 0.4 * h); c.beginPath(); c.moveTo(...at(t)); c.lineTo(...at(u)); c.stroke(); } }
      },
      lights: (c, r) => sparks(c, 130, r, (i) => [-11 + 22 * r(i), -1.8 + 4 * r(i, 1) ** 1.4], 0.015),
      tone: [[0.2, 0.045, 0.17], [0.27, 0.07, 0.22], [0.34, 0.11, 0.27]], cover: [0.85, 0.8, 0.75], glow: [1.3, 0.5, 0.75], sway: 0.05,
    },
  }),
  bed: land([[-4, -0.8, 0.45, 2, 1.5], [4.6, -0.8, 0.35, 1.5, 1.4]], { rise: 0.75, edge: way, dip: 0.18 }),
  floor: {
    edge: way, tint: [1.9, 1.25, 1.5], soil: [[0.08, 0.02, 0.055], [0.26, 0.09, 0.17]],
    light: (at, planted) => mix(vec3(0.05, 0.015, 0.03), vec3(0.2, 0.02, 0.12), smoothstep(0.1, 0.8, planted)).mul(ring(at, pulse).add(visit(at, moment).mul(1.4))).mul(dusk(0.35)),
  },
  look: 2.1,
  build(kit) {
    // One animal is the sky. Everything else lives under it.
    kit.swimmers.push([1000717, 'bell', 4.2, 1.35, -0.7, -0.4, 0.8]);
    kit.rock({ dark: [0.045, 0.02, 0.04], pale: [0.24, 0.12, 0.18], relief: 'scallop', scale: 0.6, bump: 3, crust: [[0.3, 0.06, 0.14], 0.4] }, (r) => r.blobs([[-4.3, -1.9, -0.3, 0.95, 0.55, 0.7], [-5.2, -2.0, 0.4, 0.6, 0.35, 0.5], [-3.3, -2.2, 0.4, 0.5, 0.28, 0.4], [4.6, -2.05, 0.1, 0.65, 0.38, 0.5]]));
    ([[1000258, -4.35, -0.3, 1.5], [1000406, -5.1, 0.3, 0.95], [1000343, -3.35, 0.45, 0.5], [1000258, 4.6, 0.1, 0.9], [1000190, -4.0, 0.35, 0.6]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: 0.4 * i, glow: 0.8 }));
    const planted = (x: number, z: number) => step(0.02, 0.26, way(x, z)), wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.8 + 81, z * 1.1), bare = (x: number, z: number) => step(0.24, 0.36, wide(x * 0.9 + 14, z * 1.2));
    // The ground has arms as she has, and lifts them.
    kit.sward({ habit: 'coil', count: 11000, climb: true, where: (x, z) => planted(x, z) * bare(x, z) * (0.3 + 0.7 * step(0.34, 0.58, wide(x, z))), height: (x, z) => 0.16 + 0.3 * wide(x, z) ** 1.4 + 0.2 * step(-0.8, -2.2, z), width: 0.13, low: [0.09, 0.018, 0.06], high: [0.8, 0.3, 0.56], other: [0.36, 0.3, 0.95], patch: (x, z) => step(0.48, 0.72, wide(x * 1.4 + 6, z * 1.3)), glow: [2.1, 0.22, 0.95], day: 0.35, pulse, moment, soft: 1.3, lean: 0.4 });
    kit.sward({ habit: 'bead', count: 12000, key: 9401, where: (x, z) => planted(x, z) * bare(x, z) * step(0.62, 0.4, wide(x, z)), height: (x) => 0.07 + 0.03 * max(0, noise(x * 3, 2)), width: 0.5, low: [0.07, 0.015, 0.05], high: [0.62, 0.16, 0.34], other: [1.0, 0.55, 0.12], patch: (x, z) => step(0.7, 0.78, wide(x * 2.2 + 3, z * 2)), glow: [1.3, 0.12, 0.5], day: 0.3, pulse, moment, soft: 0.2 });
    // Amber chimneys in families, and a rim of cups where the sand begins.
    kit.sward({ habit: 'tube', count: 1300, key: 9402, where: (x, z) => planted(x, z) * step(0.6, 0.72, wide(x * 1.8 + 7, z * 1.8)), height: (x, z) => 0.16 + 0.16 * wide(x * 4, z * 3), width: 0.32, low: [0.2, 0.05, 0.04], high: [1.0, 0.56, 0.18], glow: [2.0, 0.7, 0.14], day: 0.35, pulse, moment, soft: 0.2, lean: 0.35 });
    kit.sward({ habit: 'cup', count: 2000, key: 9403, where: (x, z) => step(0.01, 0.07, way(x, z)) * step(0.4, 0.14, way(x, z)) * step(0.4, 0.6, wide(x * 2 + 3, z * 2.2)), height: () => 0.08, width: 0.7, low: [0.05, 0.02, 0.08], high: [0.5, 0.34, 0.9], glow: [0.7, 0.3, 1.7], day: 0.35, pulse, moment, soft: 0.2 });
    // She lets go of her young: gold, very small, slow to fall.
    kit.spores({ count: 380, from: (_i, q) => { const a = 6.283 * q(0), r = 0.25 + 0.5 * Math.sqrt(q(1)); return [1.35 + r * Math.cos(a), -0.35 + 1.1 * q(2), -0.35 + r * Math.sin(a)]; }, size: 0.0125, colour: [2.9, 1.35, 0.3], other: [2.4, 0.4, 1.3], rise: -0.04, stray: 0.85, life: 36, over: 14, moment, day: 0.6 });
    kit.swimmers.push([1030535, 'slug', 0.8, -1.5, 0, 1.35, 0.25, 0.9], ...Array.from({ length: 9 }, (_, i) => { const q = (k: number) => unitAt(8800 + i, k); return [1000224, 'bell', 0.2 + 0.2 * q(0), -3.8 + 7.4 * q(1), -1.2 + 2.2 * q(2), -0.2 + 1.8 * q(3), 1] as [number, 'bell', number, number, number, number, number]; }), [1122998, 'feather', 0.55, -2.9, 1.35, 0.4, 1]);
  },
};
