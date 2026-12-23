import { mix, smoothstep, vec3 } from 'three/tsl';
import { max, noise, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { dusk, ring, type Pulse } from '../pulse';
import { visit, type Moment } from '../moment';
import { ink, ridge, sparks, whorl } from '../silhouettes';

const at: [number, number] = [1.55, -0.45];
const way = path((z) => -1.9 + 0.45 * z + 0.4 * Math.sin(z * 1.2 + 1), 0.06, 0.95);
const pulse: Pulse = { from: at, length: 3.4, speed: 0.34, rest: 0.14, edge: 3 };

/** A light walks the spiral from its heart to its mouth, and then the ground takes it on. */
const spiral: Moment = { from: at, every: 84, first: 20, speed: 1.15 };

const moment: Moment = { ...spiral, first: 37, speed: 0.7 };

export const scape: Scape = {
  id: 'amalthea', name: 'Amalthea', kind: 'ignota',
  water: world([0.04, 0.055, 0.08], [0.46, 0.3, 0.14], [0.1, 0.05, 0.02], [0.5, 0.31, 0.13], [1.15, 1, 0.78], [0.18, 0.12, 0.07], {
    sun: [-2.6, 1.4, 2.4, 1.8, [0.45, 0.32, 0.14]],
    far: {
      // Its elders, sunk to the lip in the same sand, as far as the light goes.
      paint(c, plane, r) {
        if (plane === 0) { whorl(c, -5.6, -1.15, 2.35, 0.9, 1, 0.62, -1); whorl(c, 8.2, -1.3, 2.6, 2.2, 1, 0.62); }
        if (plane === 1) { whorl(c, -2.5, -1.15, 1.45, 2.5, 1, 0.6); whorl(c, -9.4, -0.7, 2.4, 1.4, 1, 0.6, -1); whorl(c, 5.5, -0.6, 1.5, 0.6, 1, 0.6); }
        if (plane === 2) { whorl(c, -4.3, -0.4, 2.2, 2.1, 1, 0.7); whorl(c, 2.2, -1.2, 1.6, 1.1, 1, 0.6, -1); whorl(c, 9.8, -0.6, 2.6, 2.7, 1, 0.6); }
        ink(c, 1);
        ridge(c, (x) => -2.05 + 0.24 * plane + 0.26 * noise(x * 0.6 + plane * 17, 4) + 0.05 * noise(x * 5, 4));
        for (let i = 0; i < 90; i++) { const x = -11.5 + 23 * r(i), h = (0.3 + 0.7 * r(i, 1)) * (0.9 - 0.22 * plane), y = -2.1 + 0.24 * plane; c.lineWidth = 0.035; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 0.1 * h, y + h, x + 0.35 * h * (r(i, 2) > 0.5 ? 1 : -1), y + h * 1.02); c.stroke(); }
      },
      lights: (c, r) => sparks(c, 80, r, (i) => [-11 + 22 * r(i), -1.9 + 3.2 * r(i, 1) ** 1.5], 0.022),
      tone: [[0.06, 0.024, 0.007], [0.15, 0.07, 0.022], [0.27, 0.14, 0.048]], cover: [0.95, 0.9, 0.75], glow: [1.0, 0.62, 0.2], sway: 0.02,
    },
  }),
  bed: land([[1.6, -0.5, 0.35, 2.6, 1.5], [-4.6, -1, 0.42, 1.9, 1.4]], { rise: 0.8, edge: way, dip: 0.16 }),
  floor: {
    edge: way, tint: [1.15, 0.92, 0.62], soil: [[0.11, 0.05, 0.022], [0.32, 0.18, 0.08]],
    light: (p, planted) => mix(vec3(0.02, 0.012, 0), vec3(0.28, 0.11, 0.015), smoothstep(0.1, 0.8, planted)).mul(ring(p, pulse).add(visit(p, moment).mul(1.4))).mul(dusk(0.3)),
  },
  look: 0.3,
  build(kit) {
    // One shell, taller than a man would believe, half sunk in its sand.
    kit.shell({ at: [at[0], at[1], -0.55], start: 0.157, growth: 0.1435, first: -11, last: 19.4, turn: 2.35, ribs: 21, dark: [0.12, 0.055, 0.03], pale: [0.68, 0.48, 0.31], band: [0.5, 0.17, 0.075], glow: [1.9, 0.85, 0.22], moment: spiral });
    kit.rock({ dark: [0.12, 0.08, 0.05], pale: [0.42, 0.3, 0.19], relief: 'scallop', scale: 0.7, bump: 2.6 }, (r) => r.blobs([[-2.75, -2.1, 0.25, 0.6, 0.35, 0.5], [3.95, -2.1, 0.45, 0.7, 0.4, 0.5], [-4.4, -2.05, -0.2, 0.65, 0.4, 0.5]]), false, 8200);
    const planted = (x: number, z: number) => step(0.02, 0.26, way(x, z)), wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.75 + 2, z * 0.9 + 7);
    // Everything here curls as the shell does.
    kit.sward({ habit: 'crozier', count: 1500, where: (x, z) => planted(x, z) * step(0.4, 0.62, wide(x, z)) * (0.4 + 0.6 * step(0.6, -0.8, z)), height: (x, z) => 0.3 + 0.3 * wide(x, z) + 0.4 * step(-0.6, -2, z), width: 0.4, low: [0.15, 0.07, 0.022], high: [0.92, 0.5, 0.15], other: [0.55, 0.13, 0.08], patch: (x, z) => step(0.5, 0.75, wide(x + 9, z * 1.3)), glow: [1.9, 0.72, 0.13], day: 0.22, pulse, moment, lean: 0.25 });
    kit.sward({ habit: 'bract', count: 24000, key: 9331, where: (x, z) => planted(x, z) * 0.95, height: (x, z) => 0.06 + 0.05 * wide(x * 2, z * 2), width: 0.95, low: [0.05, 0.022, 0.01], high: [0.52, 0.3, 0.12], other: [0.5, 0.12, 0.06], patch: (x, z) => step(0.45, 0.7, wide(x * 1.6, z * 1.5 + 3)), glow: [0.62, 0.24, 0.05], day: 0.15, pulse, moment, soft: 0.15, lean: 0.4 });
    kit.sward({ habit: 'tube', count: 1500, key: 9332, where: (x, z) => planted(x, z) * step(0.6, 0.75, wide(x * 1.8 + 4, z * 1.7)), height: (x) => 0.17 + 0.18 * max(0, noise(x * 2, 5)), width: 0.3, low: [0.3, 0.12, 0.05], high: [0.95, 0.72, 0.4], glow: [1.4, 0.75, 0.25], day: 0.3, pulse, moment, soft: 0.2, lean: 0.2 });
    // Drops of a cold green in all this copper, few enough to count.
    kit.sward({ habit: 'bead', count: 260, key: 9333, where: (x, z) => 0.8 * planted(x, z) * step(0.5, 0.62, wide(x * 1.5 + 11, z * 1.4)), height: (x) => 0.17 + 0.1 * max(0, noise(x * 3, 1)), width: 0.34, low: [0.02, 0.07, 0.05], high: [0.2, 0.75, 0.55], glow: [0.05, 1.7, 1.0], day: 0.5, soft: 0.5 });
    ([[1002148, -2.75, 0.3, 0.95], [1000118, 3.8, 0.5, 1.1], [1000151, 4.4, 0.15, 0.75], [1000185, -3.35, 0.9, 0.42], [1000190, 0.6, 1.05, 0.7], [1000118, -4.5, -0.15, 0.85], [1000343, 2.6, 1.05, 0.45]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: i, glow: 0.7 }));
    kit.swimmers.push([1000036, 'shell', 0.75, -2.9, 0.9, 0.3, 0.6], [1000088, 'shell', 0.55, -3.9, 0.2, -0.4, 0.6], [1002043, 'shell', 0.5, -1.9, 1.7, -0.5, 0.6], [1000016, 'shell', 0.42, -4.4, 1.5, 0.2, 0.6], [1000105, 'shell', 0.36, -2.6, -0.6, 0.8, 0.6], [1030535, 'slug', 0.8, -1.4, 0, 1.2, 0.25]);
  },
};
