import { mix, smoothstep, vec3 } from 'three/tsl';
import { unitAt } from '../../../genome/hash';
import { PI, hill, max, noise, sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { visit, type Moment } from '../moment';
import { dusk, ring, type Pulse } from '../pulse';
import type { Look } from '../rock';
import { disc, ink, limb, ridge, sparks } from '../silhouettes';

// The way starts wide at the glass, passes the tree on its right and is lost under the pale disc.
const way = path((z) => 1.15 + 0.5 * Math.sin(z * 1.1 + 0.4) - 0.52 * z, 0.05, 0.85);
const pulse: Pulse = { from: [-1.6, -0.35], length: 3.1, speed: 0.42, rest: 0.34, edge: 3 };
/** The lawn stands in rings round the tree, as sand is raked round a stone. */
const rake = (x: number, z: number) => 0.5 + 0.5 * sin(Math.hypot(x + 1.6, (z + 0.35) * 1.25) * 2 * PI / 0.78 + 0.7 * noise(x * 0.7, z * 0.8) - 1.2);
const crater = (x: number, z: number, u: number, v: number, r: number) => { const d = Math.hypot(x - u, (z - v) * 1.1) / r; return 0.16 * Math.exp(-(((d - 1) / 0.28) ** 2)) - 0.2 * step(1, 0.2, d); };
const moon = [4.7, 0.75, 2.5] as const;
const slope = (x: number, plane: number) => plane === 2 ? -1.2 + 0.4 * noise(x * 0.5, 7) + 0.18 * noise(x * 1.7, 2) : (plane ? -1.45 : -1.75) + (plane ? 0.55 : 0.42) * Math.abs(noise(x * 0.7 + (plane ? 31 : 53), 3)) + 0.1 * noise(x * 3 + plane, 9) - 0.4 * hill(x, 0, 1.7, 0, 1.6, 1);
/** The others: where they stand on each slope, and how tall. */
const trees = [[[-7.6, 1.7], [-4.7, 1.15], [3.1, 0.95], [8.6, 1.6]], [[-9.4, 1.3], [-6.1, 1.0], [-3.2, 0.8], [0.9, 0.75], [6.6, 0.9]]];
const ground = land([[-1.6, -0.4, 0.75, 1.9, 1.2], [4.6, -1.1, 0.5, 1.7, 1.3], [-5, -1.2, 0.35, 1.5, 1.2]], { rise: 0.8, edge: way, dip: 0.2 });

/** The tree wakes, and the light goes out from its roots. */
const moment: Moment = { from: [-1.55, -0.35], every: 82, first: 20, speed: 0.62, gain: 1.3 };

export const scape: Scape = {
  id: 'leuke', name: 'Leuke', kind: 'ignota',
  water: world([0.032, 0.026, 0.02], [0.03, 0.05, 0.09], [0.02, 0.03, 0.055], [0.006, 0.009, 0.02], [1.06, 1.05, 1.08], [0.05, 0.07, 0.11], {
    shafts: 0.35,
    far: {
      // A dead world hangs low behind the hills, lit from one side, and the slopes under it carry others of the same tree.
      paint(c, plane, r) {
        if (plane === 2) {
          const [x, y, R] = moon;
          ink(c, 0.075);
          disc(c, x, y, R);
          c.save();
          c.beginPath(); c.ellipse(x, y, R, R, 0, 0, 2 * PI); c.clip();
          const g = c.createRadialGradient(x + 1.05, y - 0.95, 1.9, x + 1.05, y - 0.95, 4.2);
          g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, 'rgba(255,255,255,0.1)'); g.addColorStop(0.62, 'rgba(255,255,255,0.55)'); g.addColorStop(1, '#fff');
          c.fillStyle = g;
          disc(c, x, y, R);
          // Seas first, then pits: many small, few large, each lit on the wall that faces the light.
          for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(0,0,0,0.13)'; disc(c, x - 1.9 + 2.6 * r(i, 1), y - 0.9 + 2.9 * r(i, 2), 0.35 + 0.6 * r(i, 3), 0.25 + 0.4 * r(i, 4), 3 * r(i, 5)); }
          for (let i = 0; i < 120; i++) { const q = 0.035 + 0.3 * r(i, 6) ** 5, a = 2 * PI * r(i, 7), d = R * 0.97 * Math.sqrt(r(i, 8)), u = x + d * Math.cos(a), w = y + d * Math.sin(a); c.fillStyle = 'rgba(0,0,0,0.34)'; disc(c, u, w, q); c.fillStyle = 'rgba(255,255,255,0.2)'; c.globalCompositeOperation = 'overlay'; disc(c, u + q * 0.3, w - q * 0.3, q * 0.8); c.globalCompositeOperation = 'source-over'; }
          c.restore();
          ink(c, 0.12);
          ridge(c, (u) => slope(u, 2));
        } else {
          ink(c, plane ? 0.85 : 1);
          ridge(c, (u) => slope(u, plane));
          for (const [u, l] of trees[plane]) limb(c, u, slope(u, plane) - 0.05, PI / 2 + 0.1 * Math.sin(u), l * 0.42, l * 0.13, 4, r, Math.round(u * 10) + 200, 0.4);
        }
      },
      lights(c, r) {
        sparks(c, 110, r, (i) => { const x = -11 + 22 * r(i), y = -0.8 + 4.1 * r(i, 1); return Math.hypot(x - moon[0], y - moon[1]) > moon[2] + 0.2 ? [x, y] : undefined; }, 0.013);
        // The crowns of the far trees keep a light of their own.
        trees[0].forEach(([u, l], k) => sparks(c, 46, r, (i) => { const a = 2 * PI * r(i + 50 * k, 3), d = Math.sqrt(r(i + 50 * k, 4)) * l * 0.42; return [u + d * Math.cos(a), slope(u, 0) + l * 0.98 + d * 0.8 * Math.sin(a)]; }, 0.017));
      },
      tone: [[0.022, 0.034, 0.058], [0.05, 0.072, 0.115], [0.6, 0.66, 0.74]], cover: [0.97, 0.94, 0.75], glow: [0.62, 0.62, 1.05],
    },
  }),
  bed: (x, z) => ground(x, z) + crater(x, z, 3.7, 0.9, 0.55) + crater(x, z, 4.9, 0.1, 0.34) + crater(x, z, -4.6, 0.95, 0.42),
  floor: {
    edge: way, tint: [1.25, 1.62, 2.35], soil: [[0.05, 0.06, 0.075], [0.16, 0.19, 0.22]],
    light: (at, planted) => mix(vec3(0), vec3(0.004, 0.1, 0.14), smoothstep(0.2, 0.9, planted)).mul(ring(at, pulse).add(visit(at, moment).mul(1.4))).mul(dusk(0.5)),
  },
  look: -1.2,
  build(kit) {
    const white: Look = { dark: [0.2, 0.225, 0.27], pale: [0.6, 0.66, 0.74], relief: 'scallop', scale: 0.45, bump: 2.6 };
    kit.rock(white, (r) => r.shards([[-2.75, -0.35, 1.2, 0.62, 0.5, 0.4, 0.1, -0.1], [-3.45, 0.2, 0.62, 0.5, 0.4, 0.25, 0.1, -0.1], [-0.55, 0.15, 0.5, 0.42, 0.36, -0.2, -0.1, 0.1], [4.3, -1.5, 0.85, 0.5, 0.36, -0.35, -0.1, 0.1], [2.95, 0.45, 0.32, 0.34, 0.26, 0.2, 0, 0]]));
    const planted = (x: number, z: number) => step(0.02, 0.24, way(x, z)), wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.9 + 4, z * 1.1);
    // The lawn: threads of glass, each with a drop of light, long on the crest of a ring and short between two.
    kit.sward({ habit: 'lash', count: 42000, where: (x, z) => planted(x, z) * (0.7 + 0.3 * rake(x, z)), height: (x, z) => 0.055 + 0.265 * rake(x, z) ** 1.6 + 0.07 * step(-1, -2.2, z), width: 0.075, low: [0.015, 0.03, 0.045], high: [0.3, 0.46, 0.5], glow: [0.14, 2.5, 2.7], day: 1.15, pulse, moment, lean: 0.45 });
    kit.sward({ habit: 'bead', count: 9000, key: 9311, where: (x, z) => planted(x, z) * step(0.32, 0.05, rake(x, z)) * step(0.3, 0.6, wide(x + 3, z)), height: () => 0.1, width: 0.36, low: [0.1, 0.13, 0.17], high: [0.7, 0.8, 0.92], glow: [0.7, 1.0, 2.4], day: 0.7, pulse, moment, soft: 0.3 });
    // A skin of pale lichen closes the hollows, and small chalices stand along the sand.
    kit.sward({ habit: 'bract', count: 15000, key: 9315, where: (x, z) => planted(x, z) * step(0.5, 0.12, rake(x, z)), height: (x, z) => 0.035 + 0.03 * wide(x * 3, z * 3), width: 1.3, low: [0.015, 0.03, 0.04], high: [0.13, 0.24, 0.28], other: [0.3, 0.33, 0.42], patch: (x, z) => step(0.5, 0.7, wide(x * 2.2 + 9, z * 2)), glow: [0.04, 0.5, 0.65], day: 0.4, pulse, moment, soft: 0.05, lean: 0.3 });
    kit.sward({ habit: 'cup', count: 2600, key: 9316, where: (x, z) => step(0.01, 0.07, way(x, z)) * step(0.4, 0.14, way(x, z)) * step(0.42, 0.6, wide(x * 2.4 + 2, z * 2.2)), height: () => 0.075, width: 0.7, low: [0.05, 0.08, 0.1], high: [0.55, 0.66, 0.74], glow: [0.1, 1.7, 1.8], day: 0.6, pulse, moment, soft: 0.2, lean: 0.35 });
    // Lamps stand far back, few, where the ground climbs.
    kit.sward({ habit: 'parasol', count: 520, key: 9312, where: (x, z) => 0.6 * step(-0.9, -1.7, z) * step(0.3, 0.6, way(x, z)) * step(0.42, 0.62, wide(x * 1.4, z)), height: (x) => 0.5 + 0.8 * max(0, noise(x * 1.2, 8)), width: 0.17, low: [0.06, 0.08, 0.11], high: [0.42, 0.5, 0.62], glow: [0.3, 1.1, 1.5], day: 0.6, pulse, moment, soft: 0.6 });
    kit.sward({ habit: 'needles', count: 2600, key: 9313, climb: true, where: (x, z) => 0.5 * step(0.5, 0.72, wide(x * 1.7, z * 1.6 + 5)) * step(-0.05, 0.1, way(x, z)), height: () => 0.13, width: 0.95, low: [0.3, 0.32, 0.36], high: [0.9, 0.93, 0.97], soft: 0 });
    // A few flowers keep a colour the rest of this pale place does not have.
    kit.sward({ habit: 'star', count: 210, key: 9314, where: (x, z) => 0.8 * step(0.05, 0.16, way(x, z)) * step(0.5, 0.28, way(x, z)) * step(0.45, 0.6, wide(x * 1.3 + 7, z)), height: () => 0.17, width: 0.62, low: [0.12, 0.05, 0.01], high: [0.95, 0.5, 0.1], other: [0.8, 0.12, 0.45], patch: (x, z) => step(0.52, 0.56, wide(x * 3 + 1, z * 3)), glow: [1.5, 0.5, 0.12], day: 0.5, soft: 0.4 });
    ([[1003097, -1.55, -0.35, 3.75, 0.3], [1000710, -2.8, 0.35, 0.95, 0.5], [1000343, -0.95, 1.05, 0.5, 0.7], [1000185, -3.5, 0.55, 0.4, 0.6], [1000343, 2.85, 0.45, 0.36, 0.6], [1000130, -0.1, 0.1, 0.6, 0.5]] as number[][]).forEach(([seed, x, z, size, glow], i) => kit.settlers.push({ seed, x, z, size, turn: i * 1.4, glow }));
    // Once in a while the crown lets go of its spores, and the lawn answers from the foot of the tree outward.
    kit.spores({ count: 460, from: (_i, q) => { const a = 2 * PI * q(0), b = 2 * q(1) - 1, r = 0.72 + 0.3 * q(2), c = Math.sqrt(1 - b * b); return [-1.4 + 1.25 * r * c * Math.cos(a), 0.95 + 1.0 * r * b, -0.35 + 0.8 * r * c * Math.sin(a)]; }, size: 0.0125, colour: [1.5, 0.9, 2.6], other: [0.3, 1.9, 2.3], rise: 0.05, stray: 0.55, life: 38, over: 16, moment, day: 0.35 });
    // Three of a middle size, slow and soft: a bell before the moon, one over the far slope, one by the crown.
    kit.swimmers.push([1000836, 'bell', 1.7, 2.35, 0.45, 0.35, 0.9], [1009591, 'oar', 1.35, 4.2, -0.5, -0.3, 0.7], [2000000011, 'feather', 1.15, -4.35, 0.35, 0.35, 0.8]);
    // Something golden crosses the sand, in no hurry.
    kit.swimmers.push([1030535, 'slug', 0.85, 1.5, 0, 1.1, 0.25]);
    kit.swimmers.push(...Array.from({ length: 11 }, (_, i) => { const q = (k: number) => unitAt(8900 + i, k); return [i % 3 ? 1000101 : 1000493, 'oar', 0.26 + 0.2 * q(0), 0.8 + 4.2 * q(1), -0.6 + 2.2 * q(2), -1 + 1.8 * q(3), 0.5] as [number, 'oar', number, number, number, number, number]; }));
  },
};
