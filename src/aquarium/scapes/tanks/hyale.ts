import { mix, smoothstep, vec3 } from 'three/tsl';
import { hill, max, noise, sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { visit, type Moment } from '../moment';
import { dusk, ring, type Pulse } from '../pulse';
import { ink, ridge, sparks } from '../silhouettes';
import { rubble } from '../joints';
import type { Brush } from '../horizon';

// The clearing: snow that nobody has crossed, up to where the light stands.
const way = path((z) => -1.45 + 0.1 * z + 0.42 * Math.sin(z * 1.1 - 0.6), 0.12, 1.05);
const pulse: Pulse = { from: [-1.5, -2.4], length: 3.2, speed: 0.38, rest: 0.2, edge: 3 };
const ground = land([[2.7, -0.8, 0.5, 2.6, 1.6], [-4.7, -0.8, 0.36, 1.5, 1.5]], { rise: 1, edge: way, dip: 0.2 });

/** A tower of woven glass, far off: ribs up, hoops across, a crown. */
function tower(c: Brush, x: number, base: number, h: number, w: number, solid: number) {
  const half = (t: number) => w * (0.62 + 0.3 * t + 0.26 * step(0.86, 1, t) - 0.12 * sin(t * 5));
  ink(c, solid * 0.4);
  c.beginPath(); c.moveTo(x - half(0), base - 1);
  for (let i = 0; i <= 12; i++) c.lineTo(x - half(i / 12), base + (h * i) / 12);
  for (let i = 12; i >= 0; i--) c.lineTo(x + half(i / 12), base + (h * i) / 12);
  c.lineTo(x + half(0), base - 1); c.fill();
  ink(c, solid);
  c.lineWidth = 0.022;
  for (let k = 0; k <= 8; k++) { const s = -Math.cos((k / 8) * Math.PI); c.beginPath(); for (let i = 0; i <= 12; i++) c.lineTo(x + s * half(i / 12), base + (h * i) / 12); c.stroke(); }
  for (let y = 0; y <= h; y += w * 0.42) { const q = half(y / h); c.beginPath(); c.ellipse(x, base + y, q, q * 0.13, 0, 0, 2 * Math.PI); c.stroke(); }
}

/** The frost comes into flower from the clearing outward, stays open, and closes again. */
const moment: Moment = { from: [-1.2, 1.4], every: 96, first: 18, speed: 0.62, wide: 1.5, gain: 1.9, day: 0.55, flush: 0.9, stay: 46, rest: 0.28 };

export const scape: Scape = {
  id: 'hyale', name: 'Hyale', kind: 'ignota',
  water: world([0.04, 0.026, 0.02], [0.44, 0.62, 0.72], [0.3, 0.48, 0.6], [0.5, 0.7, 0.8], [1.05, 1.08, 1.12], [0.16, 0.26, 0.33], {
    sun: [-1.6, 0.4, 1.9, 2.6, [0.36, 0.36, 0.3]], shafts: 0.7,
    far: {
      // The wood goes on, tower behind tower, and thins only over the way.
      paint(c, plane) {
        const base = -2.0 + 0.22 * plane;
        [[[-7.2, 3.6, 0.55], [-5.9, 2.4, 0.4], [5.9, 3.3, 0.5], [7.6, 4, 0.6], [1.3, 2.0, 0.34], [-0.2, 1.1, 0.24]], [[-9.6, 3.4, 0.45], [-6.6, 3.0, 0.38], [-4.2, 2.2, 0.32], [0.9, 2.7, 0.36], [2.6, 3.3, 0.42], [5.0, 2.4, 0.34], [9.4, 3.6, 0.46]], [[-8.2, 2.9, 0.32], [-5.4, 3.3, 0.34], [-3.7, 2.3, 0.26], [0.1, 2.0, 0.24], [1.9, 2.9, 0.3], [3.8, 2.4, 0.28], [6.2, 3.1, 0.34], [8.2, 2.5, 0.3], [10.6, 3.2, 0.34]]][plane].forEach(([x, h, w]) => tower(c, x, base, h, w, 1));
        ink(c, 0.9);
        ridge(c, (x) => base + 0.05 + 0.2 * noise(x * 0.5 + plane * 11, 3) - 0.2 * hill(x, 0, -1.6, 0, 1.6, 1));
      },
      lights: (c, r) => sparks(c, 120, r, (i) => [-11 + 22 * r(i), -1.9 + 4.2 * r(i, 1)], 0.016),
      tone: [[0.06, 0.15, 0.26], [0.12, 0.25, 0.38], [0.21, 0.38, 0.51]], cover: [0.94, 0.9, 0.85], glow: [0.5, 0.75, 0.8],
    },
  }),
  bed: ground,
  floor: {
    edge: way, tint: [2.5, 2.65, 2.8], soil: [[0.24, 0.32, 0.38], [0.6, 0.72, 0.8]],
    light: (at, planted) => mix(vec3(0.02, 0.05, 0.07), vec3(0.01, 0.13, 0.22), smoothstep(0.1, 0.8, planted)).mul(ring(at, pulse)).mul(dusk(0.1)).add(mix(vec3(0, 0.16, 0.3), vec3(0, 0.1, 0.22), planted).mul(visit(at, moment)).mul(dusk(0.7))),
  },
  look: 1.0,
  build(kit) {
    // A wood of glass towers with one clearing, where the light falls.
    ([[1.35, 0.45, 3.9, 1006939], [3.2, 0.1, 4.2, 1000144], [-3.6, 0.3, 3.4, 1000206], [2.35, -0.7, 3.4, 1000251], [4.6, -0.5, 3.5, 1006939], [-4.9, -0.5, 2.9, 1000144], [0.35, -1.1, 2.4, 1000206], [3.75, -1.6, 2.7, 1000251], [-2.95, -1.2, 2.3, 1006939], [5.2, 0.6, 1.7, 1000206], [2.2, 0.95, 1.2, 1000144], [-4.4, 0.95, 1.1, 1000251], [-2.95, 0.75, 0.7, 1000206], [0.4, 1.05, 0.6, 1000251], [-0.4, -1.9, 1.7, 1000144], [-3.8, -1.9, 1.9, 1000251]] as number[][]).forEach(([x, z, size, seed], i) => kit.settlers.push({ seed, x, z, size, turn: i * 1.1, sink: 0.12, glow: 0.35, up: [[3, 6, 9].includes(i) ? 0.24 * (i === 6 ? -1 : 1) : 0.08 * sin(i * 3), 1, 0] }));
    kit.rock({ dark: [0.2, 0.23, 0.27], pale: [0.55, 0.6, 0.64], relief: 'scallop', scale: 0.6, bump: 2 }, (r) => r.blobs([[1.75, -2.2, 0.95, 0.45, 0.24, 0.35], [-3.6, -2.2, 0.95, 0.5, 0.26, 0.36], [4.1, -2.1, 0.7, 0.55, 0.3, 0.4]]));
    // Splinters of the towers, washed round, along the snow and at every foot.
    const foot = kit.seam(0.5);
    kit.rock({ dark: [0.28, 0.36, 0.42], pale: [0.72, 0.82, 0.88], relief: 'scallop', scale: 0.8, bump: 1.4 }, (r) => r.pebbles(rubble(90, 8290, (x, z) => 0.7 * foot(x, z) + 0.35 * step(0.02, 0.1, way(x, z)) * step(0.35, 0.1, way(x, z)), 0.1)), false, 8280);
    const planted = (x: number, z: number) => step(0.02, 0.26, way(x, z)), wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.75 + 61, z * 0.95);
    // Frost in flower. Among the white, a few that are not white at all.
    const rare = (x: number, z: number) => step(0.7, 0.76, wide(x * 2.1 + 5, z * 2));
    kit.sward({ habit: 'star', count: 21000, climb: true, where: (x, z) => planted(x, z) * (0.35 + 0.65 * step(0.32, 0.6, wide(x * 1.4, z * 1.3))), height: (x, z) => 0.075 + 0.09 * wide(x * 1.4, z * 1.3), width: 0.72, low: [0.08, 0.16, 0.22], high: [0.72, 0.88, 0.96], other: [1.0, 0.7, 0.06], patch: rare, glow: [0.12, 0.95, 1.5], day: 0.06, pulse, moment, soft: 0.25, opens: true });
    kit.sward({ habit: 'plume', count: 3000, key: 9381, where: (x, z) => planted(x, z) * step(0.44, 0.64, wide(x * 1.2 + 9, z * 1.2)) * step(1.4, 0.2, z), height: (x, z) => 0.28 + 0.4 * wide(x * 1.5, z) + 0.2 * step(-0.6, -2, z), width: 0.34, low: [0.1, 0.22, 0.32], high: [0.62, 0.86, 0.98], glow: [0.15, 0.8, 1.5], day: 0.06, pulse, moment, lean: 0.6, soft: 0.7 });
    kit.sward({ habit: 'bead', count: 5200, key: 9382, where: (x, z) => planted(x, z) * step(0.5, 0.34, wide(x * 1.4, z * 1.3)), height: (x) => 0.08 + 0.05 * max(0, noise(x * 3, 1)), width: 0.42, low: [0.12, 0.24, 0.34], high: [0.35, 0.75, 0.95], glow: [0.1, 1.3, 1.5], day: 0.15, pulse, moment, soft: 0.3 });
    // Bubbles of glass that the towers blew, and thin grass along the sand.
    kit.sward({ habit: 'globe', count: 190, key: 9383, where: (x, z) => planted(x, z) * step(0.54, 0.68, wide(x * 1.7 + 3, z * 1.6)), height: (x, z) => 0.2 + 0.2 * wide(x * 3, z * 2), width: 0.4, low: [0.12, 0.22, 0.3], high: [0.7, 0.86, 1.0], other: [0.8, 0.62, 0.95], patch: (x, z) => step(0.5, 0.6, wide(x * 3 + 5, z * 3)), glow: [0.2, 1.1, 1.7], day: 0.15, pulse, moment, soft: 0.6, lean: 0.35 });
    kit.sward({ habit: 'lash', count: 2400, key: 9384, where: (x, z) => step(0.01, 0.07, way(x, z)) * step(0.4, 0.14, way(x, z)) * step(0.4, 0.58, wide(x * 2 + 4, z * 2.2)), height: (x) => 0.12 + 0.08 * wide(x * 4, 1), width: 0.1, low: [0.1, 0.2, 0.26], high: [0.6, 0.8, 0.86], glow: [0.1, 1.2, 1.5], day: 0.15, pulse, moment, lean: 0.6 });
    kit.swimmers.push([1000811, 'feather', 0.95, -1.35, 0.65, 0.1, 0.8], [1000101, 'oar', 0.42, -0.9, 1.55, 0.3, 0.9], [1000101, 'oar', 0.34, -2.0, -0.35, 0.4, 0.9], [1000101, 'oar', 0.3, -0.5, -0.4, -0.7, 0.9], [1000972, 'bell', 1.15, -1.9, 1.2, 0.7, 0.8], [1122998, 'feather', 0.5, -0.6, -0.95, 1.3, 1], [1030535, 'slug', 0.85, -1.0, 0, 1.75, 0.25, 0.9]);
  },
};
