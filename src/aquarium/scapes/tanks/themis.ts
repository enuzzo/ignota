import { mix, smoothstep, vec3 } from 'three/tsl';
import { unitAt } from '../../../genome/hash';
import { PI, cos, max, min, noise, sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { visit, type Moment } from '../moment';
import { dusk, ring, type Pulse } from '../pulse';
import { ink, ridge, sparks } from '../silhouettes';
import { rubble } from '../joints';
import type { Brush } from '../horizon';

const court = [1.6, -0.35] as const, wideness = 2.75, depth = 1.5;
const from = (x: number, z: number) => Math.hypot((x - court[0]) / wideness, (z - court[1]) / depth);
const outside = path((z) => 0.9 + 0.32 * Math.sin(z * 1.6), 0.6, 0.95);
/** Three hedges round the middle, each open on another side, and lanes of sand between them. */
const lanes = (x: number, z: number) => {
  const d = from(x, z), a = Math.atan2(z - court[1], x - court[0]);
  if (d > 1.02) return d < 1.2 ? 0.25 : 1;
  const k = d * 3.4, i = Math.floor(k), hedge = 0.27 - Math.abs(k - i - 0.62), gap = Math.abs(((a - [0, 1.6, -1.9, 1.35][i] + 3 * PI) % (2 * PI)) - PI);
  return min(hedge, (gap * d * wideness - 0.32) * 0.8) * 0.9;
};
const way = (x: number, z: number) => { const d = from(x, z), out = z > court[1] ? outside(x, z) : 1; return d > 1.02 ? out : min(lanes(x, z), d > 0.85 && z > 0.3 ? outside(x, z) : 1); };
/** The court climbs to its middle, one step for each hedge: that is how a ring is read from the side. */
const terrace = (d: number) => [0.182, 0.476, 0.77].reduce((y, c) => y + 0.17 * step(c + 0.085, c - 0.05, d), 0);
const plain = land([[1.2, -0.3, 0.12, 2.6, 1.5], [-4.6, -0.9, 0.34, 1.8, 1.4]], { rise: 0.85, edge: way, dip: 0.12 });
const pulse: Pulse = { from: [court[0], court[1]], length: 2.2, speed: -0.3, rest: 0.22, edge: 4 };

/** Stones that stand in a ring, seen from far. */
function henge(c: Brush, x: number, base: number, r: number, h: number, n: number, key: number) {
  for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI + 0.3, u = x + r * cos(a), v = base + 0.12 * r * sin(a), t = h * (0.7 + 0.6 * unitAt(key, i)), w = 0.11 * h + 0.05 * unitAt(key, i, 1); ink(c, sin(a) > 0 ? 0.7 : 1); c.beginPath(); c.moveTo(u - w, v - 0.4); c.lineTo(u - w * 0.85, v + t * 0.6); c.lineTo(u - w * 0.2, v + t); c.lineTo(u + w * 0.35, v + t * 0.93); c.lineTo(u + w * 0.9, v + t * 0.45); c.lineTo(u + w, v - 0.4); c.fill(); }
}

/** The hedges light from the outer ring to the inner one, and the crown of the court last. */
const moment: Moment = { from: [court[0], court[1]], inward: 5.2, every: 74, first: 18, speed: 0.5, wide: 2.3, gain: 2.1, day: 0.3, flush: 0.95, tint: [1, 0.33, 0.13] };

export const scape: Scape = {
  id: 'themis', name: 'Themis', kind: 'ignota',
  water: world([0.05, 0.05, 0.03], [0.5, 0.4, 0.64], [0.34, 0.25, 0.46], [0.56, 0.45, 0.66], [1.05, 0.95, 1.1], [0.2, 0.15, 0.3], {
    sun: [1.3, -0.4, 2.8, 1.7, [0.46, 0.32, 0.26]], shafts: 0.9,
    far: {
      paint(c, plane) {
        const base = -1.95 + 0.27 * plane;
        if (plane === 0) { henge(c, -5.2, base, 1.7, 1.5, 9, 7801); henge(c, 8.3, base, 1.6, 1.7, 9, 7802); }
        if (plane === 1) { henge(c, -1.4, base, 1.5, 1.05, 11, 7803); henge(c, -9, base, 1.5, 1.4, 9, 7804); henge(c, 5.2, base, 1.4, 1.2, 10, 7805); }
        if (plane === 2) { henge(c, 1.6, base, 1.9, 1.5, 13, 7806); henge(c, -5.2, base, 1.4, 0.9, 11, 7807); henge(c, 8.6, base, 1.3, 0.9, 11, 7808); }
        ink(c, 1);
        ridge(c, (x) => base - 0.06 + 0.2 * noise(x * 0.4 + plane * 7, 5));
      },
      lights: (c, r) => sparks(c, 80, r, (i) => [-11 + 22 * r(i), -1.7 + 1.7 * r(i, 1) ** 2], 0.016),
      tone: [[0.09, 0.055, 0.16], [0.2, 0.13, 0.3], [0.34, 0.24, 0.45]], cover: [0.9, 0.85, 0.75], glow: [0.9, 0.5, 0.9],
    },
  }),
  bed: (x, z) => plain(x, z) + terrace(from(x, z)),
  floor: {
    edge: way, tint: [2.0, 1.75, 2.15], soil: [[0.09, 0.055, 0.13], [0.26, 0.18, 0.34]],
    light: (at, planted) => mix(vec3(0.22, 0.1, 0.26), vec3(0.06, 0.02, 0.12), smoothstep(0, 0.6, planted)).mul(ring(at, pulse)).mul(dusk(0.18)).add(mix(vec3(0.42, 0.16, 0.08), vec3(0.26, 0.08, 0.05), planted).mul(visit(at, moment)).mul(dusk(0.65))),
  },
  look: 1.1,
  build(kit) {
    // Standing stones round a court, seen from its open side. The tallest is behind, right of the axis.
    kit.rock({ dark: [0.05, 0.045, 0.07], pale: [0.22, 0.19, 0.27], scale: 0.8, bump: 2.6, vein: [0.34, 0.24, 0.3], film: [[0.15, 0.22, 0.23], 0.36] }, (r) => {
      // Three behind, the tallest among them, two at the right end that lean to them, and the ones that have come down.
      r.shards([[2.0, -2.0, 3.85, 0.5, 0.36, 0.17, 0.1, 0.05], [2.85, -2.15, 2.45, 0.36, 0.3, -0.05, 0.1, -0.03], [1.0, -1.72, 2.05, 0.42, 0.32, 0.26, 0.1, 0.06], [4.15, -1.65, 2.75, 0.42, 0.32, -0.15, 0.1, -0.05], [4.75, -1.0, 1.55, 0.36, 0.28, -0.24, 0.1, 0.04], [-1.45, -0.6, 1.1, 0.38, 0.28, 0.22, 0.1, 0.05], [4.75, 0.55, 0.66, 0.34, 0.26, -0.2, 0.1, 0], [3.8, 1.35, 0.3, 0.28, 0.22, -0.1, 0.2, 0], [-1.15, 1.0, 0.34, 0.3, 0.24, 0.1, 0, 0]]);
      r.shards([[-4.5, 0.2, 0.9, 0.95, 0.32, 0.6, 0.1, -0.1], [-3.5, 0.8, 0.35, 0.6, 0.26, 0.2, 0, 0], [-3.1, -1.95, 1.35, 0.3, 0.25, 0.12, 0.1, 0]]);
      r.scree([[-0.3, -1.0, 0.8, 9], [-4.1, 0.6, 0.9, 10], [4.6, -0.2, 0.7, 7]], 8060);
    });
    const foot = kit.seam(0.45);
    kit.rock({ dark: [0.07, 0.06, 0.095], pale: [0.33, 0.28, 0.38], scale: 0.8, bump: 1.6 }, (r) => r.pebbles(rubble(110, 8090, (x, z) => 0.75 * foot(x, z) + 0.3 * step(0.05, -0.02, Math.abs(way(x, z) - 0.02)), 0.1)), false, 8080);
    // Jewel anemones on the hedges of the court: low in front, the crown in the middle.
    kit.settlers.push({ seed: 1000343, x: court[0], z: court[1], size: 1.35, turn: 0.4, glow: 0.9 });
    for (let i = 0; i < 13; i++) { const q = (k: number) => unitAt(8020 + i, k), inner = i < 5, a = inner ? 0.7 + i * 1.257 : 0.25 + ((i - 5) / 8) * 2 * PI, d = inner ? 0.48 : 0.77; if (!inner && Math.abs(a - PI / 2) < 0.45) continue; kit.settlers.push({ seed: [1000012, 1000185, 1000211, 1000343][i % 4], x: court[0] + wideness * d * cos(a), z: court[1] + depth * d * sin(a), size: (inner ? 0.95 : 0.62) + 0.2 * q(0), turn: 6 * q(1), glow: 0.9 }); }
    const planted = (x: number, z: number) => step(-0.02, 0.07, way(x, z)), within = (x: number, z: number) => step(1.06, 0.98, from(x, z)), wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.8 + 71, z);
    // Clipped inside the court, wild outside it.
    kit.sward({ habit: 'cup', count: 15000, where: (x, z) => planted(x, z) * within(x, z), height: () => 0.13, width: 0.42, sink: 0.12, airy: 0.6, low: [0.13, 0.09, 0.2], high: [0.42, 0.62, 0.72], other: [0.95, 0.36, 0.5], patch: (x, z) => (Math.floor(from(x, z) * 3.4) % 2 ? 1 : 0), glow: [0.2, 1.1, 1.35], day: 0.18, pulse, moment, soft: 0.2, lean: 0.1 });
    kit.sward({ habit: 'bell', count: 6500, key: 9391, where: (x, z) => planted(x, z) * (1 - within(x, z)) * (0.25 + 0.75 * step(0.35, 0.6, wide(x, z))), height: (x, z) => 0.22 + 0.3 * wide(x, z) + 0.2 * step(-0.6, -2, z), width: 0.26, low: [0.06, 0.05, 0.12], high: [0.62, 0.34, 0.9], other: [0.95, 0.72, 0.95], patch: (x, z) => step(0.55, 0.75, wide(x * 1.5 + 4, z * 1.4)), glow: [1.0, 0.25, 1.6], day: 0.15, pulse, moment, soft: 0.7, lean: 0.5 });
    kit.sward({ habit: 'needles', count: 9000, key: 9392, climb: true, where: (x, z) => planted(x, z) * (1 - within(x, z)) * 0.9, height: (x) => 0.09 + 0.04 * max(0, noise(x * 2, 6)), width: 0.95, low: [0.05, 0.035, 0.1], high: [0.36, 0.26, 0.55], glow: [0.35, 0.12, 0.7], day: 0.1, pulse, moment, soft: 0.2 });
    // Outside, where nobody clips anything: tall umbrellas at the back, and a border that seeded itself in the lanes.
    kit.sward({ habit: 'parasol', count: 300, key: 9393, where: (x, z) => planted(x, z) * (1 - within(x, z)) * step(-0.4, -1.4, z) * step(0.4, 0.58, wide(x * 1.5 + 8, z)), height: (x) => 0.45 + 0.5 * wide(x * 2, 4), width: 0.26, low: [0.07, 0.05, 0.12], high: [0.75, 0.5, 0.85], other: [0.45, 0.62, 0.9], patch: (x) => step(0.4, 0.6, wide(x * 3, 2)), glow: [0.9, 0.5, 1.6], day: 0.2, pulse, moment, soft: 0.6 });
    kit.sward({ habit: 'star', count: 900, key: 9394, where: (x, z) => (1 - within(x, z)) * step(0.0, 0.06, way(x, z)) * step(0.5, 0.2, way(x, z)) * step(0.45, 0.6, wide(x * 2 + 1, z * 2)), height: () => 0.12, width: 0.7, low: [0.08, 0.06, 0.03], high: [0.98, 0.84, 0.4], glow: [1.3, 0.9, 0.2], day: 0.3, moment, soft: 0.3, opens: true });
    // The stones wear plates of lichen on every shelf.
    kit.sward({ habit: 'bract', count: 2600, key: 9396, climb: true, where: (x, z) => step(0.25, 0.5, kit.relief.top(x, z) - kit.bed(x, z)) * step(0.35, 0.6, wide(x * 2 + 40, z * 2)), height: () => 0.07, width: 1.1, low: [0.05, 0.07, 0.07], high: [0.3, 0.55, 0.45], other: [0.75, 0.6, 0.4], patch: (x) => step(0.5, 0.7, wide(x * 3 + 7, 5)), glow: [0.2, 0.7, 0.5], day: 0.15, pulse, moment, soft: 0 });
    kit.swimmers.push([1001482, 'feather', 1.5, 0.75, 1.15, -0.1, 0.9], [1000101, 'oar', 0.45, -2.6, 0.9, 0.2, 0.8], [1000101, 'oar', 0.38, -3.4, 0.2, -0.4, 0.8], [1000101, 'oar', 0.34, -1.9, 1.5, -0.6, 0.8], [1000101, 'oar', 0.32, -4.2, 1.3, 0.1, 0.8], [1000036, 'shell', 0.95, -3.4, 0.35, 0.3, 0.5], [1122998, 'feather', 0.6, 4.4, 1.5, 0.4, 0.9]);
  },
};
