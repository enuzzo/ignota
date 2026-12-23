import { mix, smoothstep, vec3 } from 'three/tsl';
import { PI, max, noise, step } from '../../nature/field';
import { grain } from '../../nature/daylight';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { dusk, ring, type Pulse } from '../pulse';
import type { Look, Ring } from '../rock';
import { ink, ridge, sparks } from '../silhouettes';
import type { Brush } from '../horizon';

// Ash between the great chimney and the small ones.
const way = path((z) => 1.95 + 0.12 * z + 0.45 * Math.sin(z * 1.2 + 0.4), 0.08, 0.85);
const pulse: Pulse = { from: [-1.9, -0.7], length: 3.6, speed: 0.3, rest: 0.4, edge: 2 };
const ground = land([[-1.8, -0.7, 0.6, 2.6, 1.5], [4.4, -0.8, 0.35, 1.6, 1.4]], { rise: 0.7, edge: way, dip: 0.16 });

/** A chimney far off, with the smoke it gives. */
function stack(c: Brush, x: number, base: number, h: number, w: number, solid: number, key: number) {
  ink(c, solid);
  c.beginPath(); c.moveTo(x - w * 1.5, base - 1);
  for (const side of [-1, 1]) for (let i = 0; i <= 12; i++) { const t = side < 0 ? i / 12 : 1 - i / 12; c.lineTo(x + side * w * (1.5 - 0.95 * t + 0.28 * noise(t * 5 + key, side)) + 0.12 * t * t, base + h * t); }
  c.fill();
  for (let i = 0; i < 44; i++) { const t = i / 44, q = w * (0.35 + 2.4 * t ** 1.2); c.globalAlpha = 0.17 * (1 - t); ink(c, solid * 0.75); c.beginPath(); c.ellipse(x + 0.12 + 0.9 * t * t + 0.3 * t * noise(i * 0.35 + key, 5), base + h + 2.3 * t, q, q * 0.8, 0, 0, 2 * PI); c.fill(); }
  c.globalAlpha = 1;
}

export const scape: Scape = {
  id: 'hestia', name: 'Hestia', kind: 'ignota',
  water: world([0.055, 0.08, 0.095], [0.16, 0.055, 0.025], [0.24, 0.06, 0.014], [0.018, 0.009, 0.014], [1.3, 0.88, 0.7], [0.21, 0.08, 0.04], {
    sun: [-1.2, -1.9, 4.4, 1.5, [0.9, 0.24, 0.03]], shafts: 0.5,
    far: {
      paint(c, plane, r) {
        const base = -2.1 + 0.25 * plane, solid = 1;
        const rows = [[[-6.9, 2.5, 0.42], [-5.6, 1.3, 0.3], [2.7, 1.1, 0.26], [8.3, 2.7, 0.42]], [[-8.8, 1.9, 0.3], [0.9, 1.7, 0.26], [1.8, 1.0, 0.2], [6.2, 2.1, 0.3]], [[-4.6, 1.6, 0.26], [-3.6, 1.0, 0.18], [2.6, 1.9, 0.28], [4.1, 1.1, 0.2], [9.7, 1.6, 0.26]]][plane];
        rows.forEach(([x, h, w], i) => stack(c, x, base, h, w, solid, i * 7 + plane * 31));
        ink(c, solid);
        ridge(c, (x) => base + 0.32 * Math.abs(noise(x * 0.6 + plane * 23, 4)) + 0.07 * noise(x * 4, plane) + 0.03 * r(plane));
      },
      // Sparks go up over the far cracks.
      lights: (c, r) => sparks(c, 190, r, (i) => { const u = [-6.9, 0.9, 2.7, 6.2, -4.6][i % 5], t = r(i, 1) ** 1.6; return [u + (r(i) - 0.5) * (1.4 + 2.6 * t), -2 + 4.6 * t]; }, 0.013),
      tone: [[0.014, 0.006, 0.007], [0.055, 0.016, 0.01], [0.15, 0.04, 0.014]], cover: [0.97, 0.85, 0.65], glow: [2.0, 0.62, 0.1],
    },
  }),
  bed: ground,
  floor: {
    edge: way, tint: [1.0, 0.82, 0.74], soil: [[0.028, 0.016, 0.015], [0.1, 0.058, 0.046]],
    // The crust is broken, and what is under it shines through. It breathes; it never goes out.
    light(at, planted) {
      const a = grain(at.mul(0.075)).g, b = grain(at.mul(0.19)).g, bend = a.add(b.sub(0.5).mul(0.22));
      const crack = smoothstep(0.0, 0.022, bend.sub(0.5).abs()).oneMinus(), warm = smoothstep(0.0, 0.11, bend.sub(0.5).abs()).oneMinus();
      return mix(vec3(0), vec3(1.7, 0.42, 0.04).mul(crack).add(vec3(0.24, 0.035, 0.004).mul(warm)), smoothstep(0.35, 0.9, planted)).mul(ring(at, pulse)).mul(dusk(0.8));
    },
  },
  build(kit) {
    // Chimneys over a crack that glows. The highest stands at a third and smokes.
    const look: Look = { dark: [0.022, 0.014, 0.012], pale: [0.17, 0.1, 0.072], relief: 'scallop', scale: 0.8, bump: 3.4, seam: [3.4, 0.62, 0.06] };
    const chimney = (x: number, z: number, h: number, w: number, lean: number): Ring[] => { const y = kit.bed(x, z) - 0.2; return Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [x + lean * t * t + 0.08 * noise(i, x * 3), y + (h + 0.2) * t, z, w * (1.35 - 0.75 * t + 0.16 * noise(i * 1.7, x * 5) + (i === 6 ? 0.1 : 0))] as Ring; }); };
    kit.rock(look, (r) => ([[-1.9, -0.7, 3.7, 0.62, 0.25], [-3.05, -0.4, 2.5, 0.5, -0.2], [-0.85, -0.3, 2.0, 0.42, 0.25], [-3.95, 0.1, 1.35, 0.36, -0.15], [0.1, 0.1, 1.05, 0.32, 0.15], [4.3, -0.7, 1.75, 0.42, -0.2], [5.1, -0.2, 0.95, 0.32, 0.1], [-2.4, 0.4, 0.8, 0.34, 0.1]] as number[][]).forEach(([x, z, h, w, lean]) => r.sweep(chimney(x, z, h, w, lean), { rough: 1.35, lumps: 2.1, flat: 0.95 })));
    kit.rock({ ...look, seam: [4.6, 0.95, 0.1] }, (r) => r.blobs([[-1.6, -2.1, 0.35, 0.7, 0.34, 0.45], [-3.2, -2.1, 0.6, 0.55, 0.28, 0.4], [3.6, -2.25, 0.3, 0.55, 0.26, 0.4]]), false, 8500);
    ([[1000275, -1.15, 0.5, 1.25], [1000683, -3.5, 0.75, 0.95], [1000215, 0.75, 0.5, 0.8], [1000516, -2.5, 0.75, 0.6], [1000275, 3.7, 0.35, 0.8], [1000516, 4.7, 0.2, 0.5], [1001402, -0.35, 0.75, 0.7]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: i * 2, glow: 0.8 }));
    const planted = (x: number, z: number) => step(0.02, 0.24, way(x, z)), wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.9 + 51, z * 1.1);
    const warm = (x: number, z: number) => Math.exp(-(((x + 1.9) / 2.7) ** 2) - ((z + 0.2) / 1.7) ** 2) + 0.9 * Math.exp(-(((x - 4.5) / 1.2) ** 2) - ((z + 0.2) / 1.4) ** 2);
    // White tubes with red mouths crowd where it is warm. Sulphur flowers where it is not.
    kit.sward({ habit: 'tube', count: 7500, climb: true, where: (x, z) => planted(x, z) * step(0.38, 0.75, warm(x, z) * (0.55 + 0.9 * wide(x * 1.4, z * 1.3))), height: (x, z) => 0.12 + 0.34 * warm(x, z) * wide(x * 1.8, z) ** 0.7, width: 0.17, low: [0.62, 0.46, 0.36], high: [1.0, 0.1, 0.035], glow: [2.0, 0.24, 0.05], day: 0.25, pulse, soft: 0.35, lean: 0.45 });
    kit.sward({ habit: 'needles', count: 6500, key: 9371, climb: true, where: (x, z) => planted(x, z) * step(0.5, 0.72, wide(x * 1.5 + 8, z * 1.4)) * step(0.75, 0.3, warm(x, z)), height: (x) => 0.09 + 0.08 * max(0, noise(x * 2, 3)), width: 0.95, low: [0.22, 0.13, 0.02], high: [1.0, 0.78, 0.13], glow: [1.0, 0.62, 0.05], day: 0.2, pulse, soft: 0 });
    kit.sward({ habit: 'coil', count: 1700, key: 9372, where: (x, z) => planted(x, z) * step(0.2, -1.2, z) * step(0.42, 0.65, wide(x * 1.3 + 3, z)), height: (x) => 0.32 + 0.4 * wide(x * 1.6, 2), width: 0.11, low: [0.05, 0.02, 0.018], high: [0.75, 0.3, 0.1], glow: [2.4, 0.75, 0.1], day: 0.35, pulse, soft: 0.9, lean: 0.35 });
    kit.swimmers.push([1000074, 'oar', 0.8, 1.7, 0.75, 0.3, 0.9], [1000092, 'oar', 0.55, 3.1, 1.45, -0.3, 0.9], [1000052, 'oar', 0.42, 2.4, -0.75, 0.6, 0.9], [2000000011, 'feather', 1.3, 3.3, 0.2, 0.2, 0.9], [1000224, 'bell', 0.3, 0.6, 1.8, -0.8, 1], [1000224, 'bell', 0.24, 4.8, 1.2, 0.4, 1]);
  },
};
