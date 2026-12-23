import { mix, smoothstep, vec3 } from 'three/tsl';
import { unitAt } from '../../../genome/hash';
import { hill, noise, sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { visit, type Moment } from '../moment';
import { dusk, ring, type Pulse } from '../pulse';
import { ink, ridge, sparks } from '../silhouettes';
import type { Brush } from '../horizon';

// Along the feet of the pipes and out through the last of them, to the right.
const way = path((z) => 3.05 - 0.66 * z + 0.3 * Math.sin(z * 1.5), 0.1, 1.0);
const pulse: Pulse = { from: [-4.6, -0.6], length: 1.9, speed: 0.62, rest: 0.2, edge: 4 };
/** Sand under a sounding plate gathers in lines: so does everything that lives on this floor. */
const figure = (x: number, z: number) => 0.5 + 0.5 * sin(2.6 * x + 0.8 * noise(x * 0.5, z)) * sin(3.4 * z + 0.7 * noise(z, x * 0.5));

/** Pipes far off. They lean together out of one root, as cooling lava leaves them, and the tallest is in the middle. */
function organ(c: Brush, x: number, height: number, r: number, n: number, bend: number, key: number) {
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * 2 - 1, foot = x + t * n * r * 0.8, tall = height * (1 - 0.72 * Math.abs(t) ** 1.6) + 0.45 * (unitAt(key, i) - 0.5), lean = bend * t + 0.06 * (unitAt(key, i, 1) - 0.5), top = foot + lean * tall;
    for (const [w, off, v] of [[1, 0, 0.7 + 0.3 * unitAt(key, i, 2)], [0.22, 0.62, 0.5]]) { ink(c, v); c.beginPath(); c.moveTo(foot + r * (off - w), -3.2); c.lineTo(top + r * (off - w), -2 + tall - 0.03); c.lineTo(top + r * (off + w), -2 + tall + 0.05); c.lineTo(foot + r * (off + w), -3.2); c.fill(); }
  }
}

/** One long note, from the tallest pipes to the last. */
const moment: Moment = { from: [-4.6, -0.6], every: 72, first: 18, speed: 0.9, gain: 1.6 };

export const scape: Scape = {
  id: 'euterpe', name: 'Euterpe', kind: 'ignota',
  water: world([0.07, 0.034, 0.03], [0.09, 0.42, 0.45], [0.05, 0.26, 0.3], [0.1, 0.46, 0.5], [1.1, 1.05, 0.95], [0.07, 0.24, 0.27], {
    sun: [3.4, 0.9, 2.6, 2.1, [0.34, 0.46, 0.36]],
    far: {
      paint(c, plane) {
        if (plane === 0) { organ(c, 6.9, 3.0, 0.2, 13, 0.3, 7701); organ(c, 3.9, 0.95, 0.15, 9, 0.35, 7702); }
        if (plane === 1) { organ(c, 0.9, 2.1, 0.15, 15, 0.42, 7703); organ(c, 9.8, 3.4, 0.17, 13, 0.3, 7704); organ(c, -6, 3.6, 0.17, 15, 0.3, 7705); }
        if (plane === 2) { organ(c, 3.7, 3.0, 0.13, 19, 0.4, 7706); organ(c, -1.6, 2.4, 0.13, 17, 0.4, 7707); organ(c, 8.4, 2.2, 0.13, 15, 0.4, 7708); }
        ink(c, 1);
        ridge(c, (x) => -2.1 + 0.24 * plane + 0.2 * noise(x * 0.6 + plane * 9, 2));
      },
      lights: (c, r) => sparks(c, 90, r, (i) => [-11 + 22 * r(i), -2 + 2.7 * r(i, 1) ** 1.7], 0.018),
      tone: [[0.01, 0.075, 0.09], [0.035, 0.17, 0.195], [0.085, 0.32, 0.35]], cover: [0.8, 0.7, 0.6], glow: [1.0, 0.55, 0.25],
    },
  }),
  bed: land([[-3, -1, 0.3, 3, 1.5]], { rise: 0.6, edge: way, dip: 0.15 }),
  floor: {
    edge: way, tint: [1.5, 1.5, 1.35], soil: [[0.02, 0.055, 0.06], [0.08, 0.18, 0.18]],
    light: (at, planted) => mix(vec3(0.02, 0.03, 0.02), vec3(0.01, 0.16, 0.15), smoothstep(0.1, 0.8, planted)).mul(ring(at, pulse).add(visit(at, moment).mul(1.4))).mul(dusk(0.35)),
  },
  build(kit) {
    // Basalt pipes that descend from left to right, and an animal in the mouth of the best of them.
    const pipes: [number, number, number, number][] = [], r0 = 0.33;
    for (let row = 0; row < 7; row++) for (let i = 0; i < 17; i++) {
      const q = (k: number) => unitAt(8400 + row * 20 + i, k), x = -5.55 + i * r0 * 1.76 + (row % 2) * r0 * 0.88, z = 0.75 - row * r0 * 1.53;
      const h = 4.1 * Math.exp(-(((x + 4.3) / 3.6) ** 2)) * (0.55 + 0.11 * row) + 0.55 * (q(0) - 0.35) + 0.35 * hill(x, z, 2.7, 0, 1.0, 1.0);
      if (h > 0.12 && x < 3.8 - 0.25 * row && way(x, z) > 0.2) pipes.push([x, z, Math.min(4.3, h), r0]);
    }
    kit.rock({ dark: [0.018, 0.02, 0.025], pale: [0.105, 0.11, 0.12], scale: 0.7, bump: 1.6, film: [[0.14, 0.24, 0.2], 0.34], vein: [0.2, 0.1, 0.05], crust: [[0.2, 0.09, 0.2], 0.34] }, (r) => r.columns(pipes));
    const best = pipes.filter(([x, z, h], i) => z > -0.9 && h < 3.9 && unitAt(8450, i) < 0.3 && x > -5.3).slice(0, 13);
    best.forEach(([x, z], i) => kit.settlers.push({ seed: [1000037, 1000059, 1000295, 1000130][i % 4], x, z, size: 0.62 + 0.5 * unitAt(8451, i), turn: i * 1.9, sink: 0.05, glow: 0.8 }));
    ([[1000037, 4.75, 0.35, 0.85], [1000295, 0.35, 1.35, 0.6], [1000343, 4.95, 1.2, 0.45]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: i, glow: 0.8 }));
    const planted = (x: number, z: number) => step(0.02, 0.26, way(x, z)), wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.8 + 41, z);
    // Small pipes on the lines of the figure, and a low sward between them.
    kit.sward({ habit: 'flute', count: 5200, where: (x, z) => planted(x, z) * step(0.55, 0.74, figure(x, z)), height: (x, z) => 0.14 + 0.24 * figure(x, z) ** 2 + 0.2 * step(-0.6, -2, z), width: 0.36, low: [0.05, 0.05, 0.06], high: [0.95, 0.42, 0.2], other: [0.2, 0.62, 0.72], patch: (x, z) => step(0.5, 0.72, wide(x * 1.3, z * 1.2)), glow: [2.0, 0.6, 0.14], day: 0.35, pulse, moment, soft: 0.12, lean: 0.12 });
    kit.sward({ habit: 'star', count: 15000, key: 9361, climb: true, where: (x, z) => planted(x, z) * step(0.62, 0.42, figure(x, z)), height: (x, z) => 0.07 + 0.05 * wide(x * 2, z * 2), width: 0.85, low: [0.01, 0.06, 0.06], high: [0.2, 0.62, 0.52], other: [0.62, 0.82, 0.4], patch: (x, z) => step(0.6, 0.8, wide(x * 1.7 + 8, z * 1.5)), glow: [0.1, 1.2, 0.95], day: 0.2, pulse, moment, soft: 0.3 });
    kit.sward({ habit: 'plume', count: 900, key: 9362, where: (x, z) => planted(x, z) * step(-0.2, -1.4, z) * step(0.42, 0.6, wide(x * 1.6 + 3, z)), height: (x, z) => 0.4 + 0.4 * wide(x * 2, z), width: 0.34, low: [0.02, 0.03, 0.08], high: [0.4, 0.22, 0.62], other: [0.12, 0.42, 0.5], patch: (x) => step(0.4, 0.6, wide(x * 2 + 6, 1)), glow: [0.8, 0.3, 1.5], day: 0.3, pulse, moment, soft: 0.8, lean: 0.6 });
    kit.sward({ habit: 'bead', count: 1700, key: 9363, where: (x, z) => step(0.01, 0.07, way(x, z)) * step(0.4, 0.14, way(x, z)) * step(0.45, 0.62, wide(x * 2.2 + 2, z * 2)), height: () => 0.075, width: 0.5, low: [0.05, 0.05, 0.02], high: [0.95, 0.82, 0.2], glow: [1.4, 1.1, 0.12], day: 0.4, pulse, moment, soft: 0.2 });
    // Fringes hang from the lips of the basalt, a lamp at the end of each thread, and ferns keep the old joints.
    kit.sward({ habit: 'lash', count: 5200, key: 9364, hangs: true, where: (x, z) => step(0.3, 0.62, wide(x * 1.7 + 11, z * 2.2)), height: (x, z) => 0.3 + 0.75 * wide(x * 2.3 + 5, z * 3) ** 2, width: 0.075, low: [0.06, 0.2, 0.17], high: [0.34, 0.85, 0.6], other: [0.95, 0.62, 0.25], patch: (x, z) => step(0.55, 0.75, wide(x * 1.2 + 21, z)), glow: [0.3, 2.0, 1.5], day: 0.4, pulse, moment, soft: 0.5, lean: 0.05 });
    kit.sward({ habit: 'plume', count: 1500, key: 9365, hangs: true, where: (x, z) => step(0.55, 0.78, wide(x * 1.9 + 31, z * 2)), height: () => 0.42, width: 0.3, low: [0.02, 0.05, 0.06], high: [0.24, 0.5, 0.3], other: [0.5, 0.3, 0.62], patch: (x) => step(0.4, 0.6, wide(x * 2 + 9, 3)), glow: [0.3, 0.9, 0.6], day: 0.2, pulse, moment, soft: 0.5, lean: 0.1 });
    // Every pipe breathes out as the note gets to it.
    kit.spores({ count: 420, from: (_i, q) => { for (let k = 0; k < 14; k++) { const x = -5.6 + 11.2 * q(k * 2 + 30), z = -2 + 4 * q(k * 2 + 31); if (planted(x, z) * step(0.6, 0.78, figure(x, z)) > 0.5 && kit.height(x, z) < kit.bed(x, z) + 0.05) return [x, kit.bed(x, z) + 0.3, z]; } return undefined; }, size: 0.0115, colour: [2.6, 0.95, 0.25], other: [0.25, 1.9, 1.8], rise: 0.17, stray: 0.3, life: 20, over: 3, after: (x, _y, z) => Math.hypot(x + 4.6, z + 0.6) / 0.9, moment, day: 0.5 });
    kit.swimmers.push([1004440, 'feather', 1.35, 2.3, 0.95, -0.2, 0.9], [1000496, 'oar', 0.7, 0.6, 1.6, 0.2, 0.7], [1000496, 'oar', 0.5, 4.3, 0.1, 0.3, 0.7], [1122998, 'feather', 0.75, 4.4, 1.75, -0.4, 0.9], [1122998, 'feather', 0.45, 1.5, -0.75, 1.1, 0.9], [1002043, 'shell', 0.8, 3.7, -0.5, -0.4, 0.5]);
  },
};
