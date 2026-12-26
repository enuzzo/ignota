import { mix, smoothstep, vec3 } from 'three/tsl';
import { Vector3 } from 'three/webgpu';
import { PI, cos, hill, max, noise, sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { visit, type Moment } from '../moment';
import { dusk, ring, type Pulse } from '../pulse';
import type { Look } from '../rock';
import { limb, ink, ridge, sparks } from '../silhouettes';

const way = path((z) => 1.9 - 0.35 * z + 0.35 * Math.sin(z * 1.5), 0.1, 1.1);
const pulse: Pulse = { from: [1.9, 2.6], length: 2.6, speed: -0.36, rest: 0.16, edge: 2.5 };
// The ledge comes out of the left corner of the rear wall and thins to a lip in open water.
const reach = (x: number) => step(1.9, -4.6, x);
const roof = (x: number) => 2.3 - 0.95 * hill(x, 0, -2.7, 0, 1.5, 1) - 1.5 * hill(x, 0, -6.2, 0, 1.5, 1) + 0.1 * noise(x * 1.7, 3);
const spur = (x: number) => 2.2 - 0.5 * hill(x, 0, 6, 0, 1.4, 1);

/** The garden drops its seed, and the flowers of the floor open under it. */
const moment: Moment = { from: [-2.6, 0.2], every: 84, first: 20, speed: 0.45, gain: 1.3 };

export const scape: Scape = {
  id: 'antheia', name: 'Antheia', kind: 'ignota',
  water: world([0.06, 0.034, 0.042], [0.13, 0.36, 0.35], [0.3, 0.62, 0.52], [0.015, 0.06, 0.09], [0.78, 1.0, 0.96], [0.12, 0.28, 0.27], {
    sun: [1.9, -2.6, 3.4, 1.7, [1.0, 1.2, 0.72]], shafts: 0.6,
    far: {
      // Other hanging gardens, one behind the other: roots and trunks that grow down out of the dark.
      paint(c, plane, r) {
        ink(c, 0.95);
        const o = 20 * plane;
        ridge(c, (x) => 2.6 - (plane ? 0.6 : 0.85) * Math.abs(noise(x * 0.55 + o, 5)) - 0.2 * noise(x * 2.1 + o, 1) - 0.6 * hill(x, 0, plane === 1 ? 6 : -8, 0, 2.4, 1), true);
        for (let i = 0; i < 9 - plane; i++) { const x = -10.5 + (21 * (i + 0.7 * r(i))) / (9 - plane); if (plane === 0 && Math.abs(x - 2) < 1.8) continue; limb(c, x, 2.4, -PI / 2 + 0.3 * (r(i, 1) - 0.5), (plane ? 0.95 : 1.25) + 0.7 * r(i, 2), 0.42 - 0.1 * plane, 4, r, i * 11 + 3, 0.42); }
        ink(c, 0.55);
        ridge(c, (x) => -2.25 + 0.3 * noise(x * 0.7 + o, 8) + 0.1 * plane);
      },
      lights: (c, r) => sparks(c, 130, r, (i) => [-11 + 22 * r(i), 2.3 - 3.4 * r(i, 1) ** 1.6], 0.02),
      tone: [[0.012, 0.085, 0.105], [0.04, 0.18, 0.2], [0.11, 0.33, 0.33]], cover: [0.92, 0.82, 0.6], glow: [0.5, 0.95, 0.7], sway: 0.03,
    },
  }),
  bed: land([[-3.4, -0.9, 0.42, 2.3, 1.4], [5.2, -0.8, 0.4, 1.5, 1.4]], { rise: 0.6, edge: way, dip: 0.16 }),
  floor: {
    edge: way, tint: [2.3, 2.45, 1.95], soil: [[0.035, 0.09, 0.075], [0.13, 0.26, 0.2]],
    // The light of this place rises from its sand.
    light: (at, planted) => mix(vec3(0.42, 0.55, 0.3), vec3(0.03, 0.16, 0.11), smoothstep(0, 0.6, planted)).mul(ring(at, pulse).mul(0.7).add(0.3).add(visit(at, moment))).mul(dusk(0.45)),
  },
  look: -2.1,
  build(kit) {
    const stone: Look = { dark: [0.05, 0.06, 0.07], pale: [0.2, 0.22, 0.23], relief: 'scallop', scale: 0.6, bump: 3, crust: [[0.26, 0.09, 0.2], 0.4] };
    kit.rock(stone, (r) => {
      // In its corner the ledge breaks the surface: what grows under it began up there.
      r.lid = 3.05;
      r.blobs([[-5.25, 2.6, -1.5, 0.7, 0.42, 0.8], [-4.1, 2.62, -1.7, 0.75, 0.3, 0.6], [-2.95, 2.58, -1.3, 0.6, 0.26, 0.6], [5.7, 2.6, -1.4, 0.45, 0.3, 0.7]], 1.2);
      // The root of it: a buttress up the corner, then the ledge, deep at the wall and thin at its lip.
      r.blobs([[-5.5, 0.3, -1.9, 0.75, 1.5, 0.8], [-5.75, -0.9, -2.1, 0.45, 1.0, 0.55], [-4.7, 1.25, -2.0, 1.1, 0.95, 0.75], [-3.4, 1.7, -2.1, 1.1, 0.7, 0.6], [-1.8, 2.0, -2.2, 1.1, 0.5, 0.5], [5.8, 1.7, -1.7, 0.6, 0.9, 0.95]], 0.9);
      r.blobs(Array.from({ length: 11 }, (_, i) => { const x = -5.7 + i * 0.7, y = roof(x), k = reach(x); return [x, (y + 2.8) / 2, -1.25 + 0.95 * k + 0.35 * noise(i, 4.5), 0.78, (2.8 - y) / 2 + 0.16, 0.6 + 0.75 * k] as [number, number, number, number, number, number]; }), 1);
      r.blobs([[5.5, 2.35, -0.9, 0.75, 0.42, 1.15], [4.75, 2.5, -1.2, 0.6, 0.26, 0.85]], 1);
      // Roots of stone run down the wall and hold the whole.
      for (const [x, y, dx, len, w] of [[-4.6, 0.6, 0.25, 2.3, 0.2], [-3.6, 1.1, 0.35, 2.6, 0.15], [-2.4, 1.6, 0.3, 1.9, 0.12], [-5.2, -0.6, 0.35, 1.5, 0.17], [5.7, 1.0, -0.3, 2.0, 0.15]]) r.sweep(Array.from({ length: 7 }, (_, k) => { const t = k / 6; return [x + dx * t * len * 0.6 + 0.14 * noise(x * 3 + k, 2), y - len * t, -2.28 + 0.05 * noise(k, x), w * (1 - 0.78 * t)] as [number, number, number, number]; }), { rough: 0.8, density: 14, sides: 12 });
    }, true, 8300);
    ([[1003097, -2.65, -0.05, 2.9], [1000710, -4.25, 0.1, 2.0], [1001076, -1.1, -0.35, 2.0], [1000190, -3.55, 0.6, 1.05], [1000024, 0.05, -0.6, 1.25], [1000275, 0.6, -0.75, 0.95, 0.3], [1000343, -1.8, 0.5, 0.75], [1000223, -5.0, 0.75, 0.7]] as number[][]).forEach(([seed, x, z, size, drop = 0.12], i) => kit.settlers.push({ seed, x, z, y: roof(x) - drop, size, up: [0.12 * sin(i * 2), -1, 0.12], turn: i * 1.3, glow: 0.75 }));
    ([[1000710, 5.35, -0.4, 1.7], [1000343, 4.7, -0.7, 0.6]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, y: spur(x) - 0.2, size, up: [-0.25, -1, 0.15], turn: i + 0.6, glow: 0.75 }));
    // Out of the wall itself, where it is broad enough for a whole colony.
    ([[1000343, -5.25, 0.1, 0.55, -1.25], [1000185, -4.55, 0.85, 0.45, -1.35], [1000343, 5.6, 1.3, 0.5, -0.9]] as number[][]).forEach(([seed, x, y, size, z], i) => kit.settlers.push({ seed, x, y, z, size, up: [0.1, 0.25, 1], turn: i * 2, glow: 0.8 }));
    // Beards of thread from the lip of the ledge, each from the stone that is over it.
    kit.blades((b) => {
      for (let i = 0; i < 70; i++) { const q = (k: number) => b.random(i, k), x = -5.6 + 6.9 * q(0), z = -1.6 + 1.9 * q(1) * reach(x), y = (kit.hold.above(new Vector3(x, roof(x) - 0.75, z), 1.9) ?? 9) + 0.14, l = 0.45 + 1.15 * q(2) ** 2, from = new Vector3(x, y, z); if (y < 3) b.cord(Array.from({ length: 24 }, (_, k) => new Vector3(x + 0.05 * sin(k * 0.38 + i), y - (l * k) / 23, z + 0.05 * cos(k * 0.33 + i))), (t) => (0.012 * (1 - 0.5 * t) + 0.013 * step(0.8, 0.9, t)) * Math.sqrt(max(0, 1 - max(0, (t - 0.88) / 0.12) ** 2)), (t) => [0.12 + 0.5 * t, 0.42 + 0.3 * t, 0.36], 0.16, 5, from, 0); }
    });
    const planted = (x: number, z: number) => step(0.02, 0.3, way(x, z)), wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.8 + 11, z);
    // What falls from the garden takes root below: open cups that wait for it, and feathers.
    kit.sward({ habit: 'cup', count: 11000, where: (x, z) => planted(x, z) * (0.25 + 0.75 * step(0.3, 0.6, wide(x, z))), height: (x, z) => 0.1 + 0.15 * wide(x, z) ** 1.5, width: 0.42, low: [0.008, 0.05, 0.045], high: [0.3, 0.68, 0.5], other: [0.78, 0.42, 0.62], patch: (x, z) => step(0.55, 0.8, wide(x * 1.3 + 6, z * 1.4)), glow: [0.4, 1.15, 0.72], day: 0.45, pulse, moment, lean: 0.35, soft: 0.5 });
    kit.sward({ habit: 'plume', count: 2600, key: 9321, where: (x, z) => planted(x, z) * step(0.3, -1.3, z) * step(0.4, 0.62, wide(x * 1.2, z + 3)), height: (x, z) => 0.35 + 0.5 * max(0, noise(x, 6)) + 0.18 * step(-0.6, -2, z), width: 0.34, low: [0.02, 0.11, 0.1], high: [0.2, 0.6, 0.5], glow: [0.35, 1.1, 0.75], day: 0.3, pulse, moment, lean: 0.6 });
    kit.sward({ habit: 'bract', count: 13000, key: 9323, where: (x, z) => planted(x, z) * step(0.75, 0.35, wide(x, z)), height: (x, z) => 0.04 + 0.04 * wide(x * 3, z * 3), width: 1.25, low: [0.01, 0.045, 0.04], high: [0.12, 0.36, 0.27], other: [0.36, 0.22, 0.34], patch: (x, z) => step(0.5, 0.72, wide(x * 2 + 8, z * 2)), glow: [0.08, 0.5, 0.3], day: 0.3, pulse, moment, soft: 0.05, lean: 0.35 });
    kit.sward({ habit: 'bell', count: 420, key: 9324, where: (x, z) => planted(x, z) * step(0.62, 0.72, wide(x * 1.5 + 12, z * 1.6)), height: (x, z) => 0.26 + 0.16 * wide(x * 3, z), width: 0.32, low: [0.05, 0.08, 0.07], high: [0.92, 0.5, 0.66], other: [0.98, 0.8, 0.36], patch: (x, z) => step(0.5, 0.6, wide(x * 3, z * 3 + 4)), glow: [1.5, 0.45, 0.7], day: 0.4, pulse, moment, soft: 0.7, lean: 0.5 });
    // Embers of magenta among the green cups.
    kit.sward({ habit: 'star', count: 240, key: 9322, where: (x, z) => 0.8 * planted(x, z) * step(0.5, 0.62, wide(x * 1.6 + 3, z * 1.5)), height: () => 0.2, width: 0.6, low: [0.12, 0.01, 0.06], high: [0.95, 0.22, 0.5], glow: [1.7, 0.1, 0.75], day: 0.5, soft: 0.4, moment, opens: true });
    // What the garden lets fall is the seed of the floor: it glows on its way down.
    kit.spores({ count: 380, from: (_i, q) => { const x = -5.2 + 6.4 * q(0), z = -1.4 + 2 * q(1); return [x, roof(x) - 0.25 - 1.3 * q(2) ** 2, z]; }, size: 0.012, colour: [2.2, 0.5, 1.3], other: [0.9, 2.1, 1.1], rise: -0.075, stray: 0.5, life: 40, over: 18, moment, day: 0.55 });
    kit.surface((s) => {
      const violet: [number, number, number] = [0.3, 0.2, 0.62], rose: [number, number, number] = [0.92, 0.45, 0.6], blue: [number, number, number] = [0.1, 0.4, 0.75], pale: [number, number, number] = [0.75, 0.9, 0.86];
      s.float({ x: 2.35, z: 0.4, radius: 0.62, hang: 1.15, threads: 54, sail: 0.36, disc: blue, rim: pale, thread: [0.05, 0.24, 0.62] });
      s.float({ x: 3.55, z: -0.6, radius: 0.42, hang: 0.8, threads: 40, sail: 0.27, disc: violet, rim: rose, thread: [0.3, 0.12, 0.5] });
      s.float({ x: 1.35, z: -1.0, radius: 0.36, hang: 0.7, threads: 34, disc: blue, rim: pale, thread: [0.05, 0.28, 0.55] });
      s.float({ x: 1.6, z: 1.5, radius: 0.24, hang: 0.45, threads: 26, sail: 0.18, disc: violet, rim: rose, thread: [0.3, 0.12, 0.5] });
      s.foam(4.35, 0.9, 0.62, 30, 0.12, [0.2, 0.42, 0.45], [0.75, 0.92, 0.9]);
      s.float({ x: 4.35, z: 0.9, radius: 0.3, hang: 0.95, threads: 26, disc: rose, rim: pale, thread: [0.6, 0.2, 0.36] });
    });
    kit.swimmers.push([1000198, 'feather', 1.15, 1.7, -0.7, 0.2, 0.7], [1000224, 'bell', 0.5, 3.2, -1.2, 0.4, 0.7], [1000224, 'bell', 0.36, 0.5, -1.5, -0.3, 0.7], [1000224, 'bell', 0.3, -1.5, -1.5, 0.6, 0.7], [1030535, 'slug', 0.85, 2.6, 0, 0.9, 0.25]);
  },
};
