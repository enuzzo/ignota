import { unitAt } from '../../../genome/hash';
import { PI, cos, hill, max, noise, sin, step } from '../../nature/field';
import type { Limb, Ring } from '../../nature/wood';
import { root } from '../joints';
import type { Scape } from '../kit';
import { land, lit, waters } from '../places';
import { clumps } from '../plant';
import { ink, ridge } from '../silhouettes';

export const scape: Scape = {
  id: 'mori', name: 'Mori', kind: 'fresh',
  water: {
    ...lit(waters.mist, [-1.9, 0.3, 1.5, 2.6, [0.3, 0.33, 0.28]]), loss: [0.062, 0.043, 0.039],
    // The wood goes on until the mist has taken it. Every trunk leaves the clearing free.
    far: {
      paint(c, plane, r) {
        ink(c, 1);
        ridge(c, (x) => -1.75 + 0.42 * plane + 0.13 * noise(x * 0.7 + plane * 9, 3) + 0.04 * noise(x * 3.1, plane));
        const thick = [0.3, 0.26, 0.2][plane], n = [7, 11, 15][plane];
        for (let i = 0; i < n; i++) {
          const x = -11 + (22 * (i + 0.8 * r(i))) / n, w = thick * (0.6 + 0.7 * r(i, 1)), lean = 0.9 * (r(i, 2) - 0.5), foot = -1.8 + 0.42 * plane;
          if (Math.abs(x + 1.9) < 1.1 + 0.25 * plane) continue;
          c.beginPath();
          const side = (s: number, y: number) => x + (lean * (y - foot)) / 5 + 0.05 * noise(y * 1.1 + i, 4) + s * w * (0.42 + 0.75 * Math.exp(-(y - foot) * 3));
          for (let y = foot - 0.3; y <= 4; y += 0.1) c.lineTo(side(-1, y), y);
          for (let y = 4; y >= foot - 0.3; y -= 0.1) c.lineTo(side(1, y), y);
          c.fill();
        }
      },
      tone: [[0.17, 0.235, 0.22], [0.33, 0.45, 0.45], [0.5, 0.67, 0.69]], cover: [0.5, 0.42, 0.34],
    },
  },
  bed: land([[2.8, -0.9, 0.55, 2.8, 1.8], [-4.8, -0.8, 0.45, 1.7, 1.7], [-1.8, 0.4, -0.18, 1.1, 2.2], [-0.9, 1.7, -0.1, 1.5, 0.6], [4.0, 0.9, 0.16, 1.1, 0.7], [-3.4, 0.9, 0.14, 1.0, 0.6]], { rise: 1.25 }),
  people: { ember: 60 },
  build(kit) {
    // Trunks thin out and pale with distance, and leave one clearing at two fifths.
    const limbs: Limb[] = [], roots: Limb[] = [], spots: [number, number, number][] = [[1.15, 0.7, 0.2], [3.35, 0.95, 0.24], [-3.55, 0.75, 0.22], [2.3, -0.15, 0.17], [4.75, 0.1, 0.19], [-4.85, -0.1, 0.2], [0.35, -0.7, 0.13], [-3.0, -0.75, 0.13], [3.6, -0.95, 0.14], [1.55, -1.3, 0.11], [-4.0, -1.45, 0.11], [5.4, -1.2, 0.13], [2.75, -1.75, 0.09], [-0.35, -1.75, 0.08], [-2.75, -1.85, 0.08], [4.4, -1.8, 0.09], [-5.4, -1.6, 0.1]];
    spots.forEach(([x, z, w], i) => {
      const r = (k: number) => unitAt(1700 + i, k), y = kit.bed(x, z), lean = ({ 2: -0.22, 6: 0.34, 8: -0.3, 11: -0.12 } as Record<number, number>)[i] ?? 0.35 * (r(0) - 0.5), bow = 0.5 * (r(1) - 0.5);
      limbs.push(Array.from({ length: 7 }, (_, k) => { const t = k / 6; return [x + lean * t * 2 + bow * sin(PI * t), y - 0.2 + (3.0 - y) * t, z + 0.1 * sin(5 * t + i), w * ((0.9 + 1.5 * r(9)) * (1 - t) ** 6 + 1 - 0.35 * t)] as Ring; }));
      // The near ones hold the ground with roots that come down, run over it and go under.
      if (z > -0.3) {
        const n = z > 0.5 ? 6 : 5;
        for (let k = 0; k < n; k++) roots.push(root(kit.bed, 1760 + i * 9 + k, [x + w * 0.5 * cos((k * 2 * PI) / n + 6 * r(2)), y + 0.16 + 0.24 * r(20 + k), z + w * 0.5 * sin((k * 2 * PI) / n + 6 * r(2))], (k * 2 * PI) / n + 6 * r(2), (0.75 + 1.15 * r(30 + k) ** 1.6) * (0.6 + 2 * w), w * (0.42 + 0.26 * r(40 + k)), k % 3 === 1 ? 0.1 : 0));
      } else for (let k = 0; k < (z > -0.8 ? 4 : 2); k++) {
        const a = k * 1.7 + 6 * r(2), l = w * (2.2 + 5.5 * r(3 + k) ** 2);
        limbs.push([[x, y + 0.34, z, w * 0.75], [x + cos(a) * l * 0.4, y + 0.16, z + sin(a) * l * 0.4, w * 0.5], [x + cos(a) * l, kit.bed(x + cos(a) * l, z + sin(a) * l) - 0.05, z + sin(a) * l, w * 0.16]]);
      }
    });
    // One fell across the edge of the clearing long ago.
    limbs.push(([[-3.0, 0.55, 0.34, 0.3], [-2.1, 0.75, 0.3, 0.25], [-1.2, 0.85, 0.27, 0.2], [-0.35, 1.05, 0.2, 0.14], [0.35, 1.3, 0.08, 0.05]] as Ring[]).map(([x, z, up, w]) => [x, kit.bed(x, z) + up, z, w] as Ring));
    const wood = kit.wood({ limbs, roots, twigs: 0, bark: 1, key: 1431, tone: [0.75, 0.72, 0.68] });
    kit.moss({ wood }, { moss: 0.62, top: -0.75, back: -1.6, thick: 3, length: 0.88 });
    // Ferns are few and low: each sits where a root has caught some earth.
    clumps(kit, 'trident', 380, [[0.72, 0.98, 0.3, 12], [1.62, 0.95, 0.22, 9], [2.86, 1.12, 0.34, 13], [3.72, 1.32, 0.2, 8], [-3.98, 1.02, 0.32, 12], [-3.2, 1.12, 0.2, 9], [4.4, 0.35, 0.4, 13], [2.0, 0.1, 0.32, 11], [-4.5, 0.2, 0.42, 13], [-0.55, 0.98, 0.18, 8]]);
    // Nothing grows on the roots' own ground. Past it the lawn thickens, sinks into the clearing and climbs the far bank.
    const near = kit.seam(0.42), far = kit.seam(1.1), glade = (x: number, z: number) => hill(x, z, -1.3 + 0.25 * z, 0.6, 1.0, 2.6);
    kit.lawn = {
      grass: (x, z) => 0.96 * (1 - 0.85 * near(x, z)) * (0.35 + 0.65 * step(-0.35, 0.15, noise(x * 1.7 + 5, z * 2.1) + 0.55 * glade(x, z))),
      length: (x, z) => 0.42 + 0.5 * step(-0.2, 0.5, noise(x * 1.2 + 3, z * 1.6)) + 0.3 * step(0.2, -1.2, z) - 0.16 * glade(x, z),
      coin: (x, z) => 0.25 + 0.65 * max(glade(x, z), step(0.1, 0.6, noise(x * 0.9, z) + 0.2)),
    };
    // What the trees let fall collects between the roots.
    kit.blades((b) => {
      const drift = (x: number, z: number) => (0.75 * near(x, z) + 0.32 * far(x, z)) * (0.45 + 0.55 * step(-0.3, 0.3, noise(x * 1.6, z * 2))) + 0.02;
      const lay = (from: number, count: number, size: number, tones: [number, number, number][]) => b.litter(count, (i) => { const x = -5.7 + 11.4 * b.random(i + from, 60), z = -1.2 + 3.45 * b.random(i + from, 61); return b.random(i + from, 62) < drift(x, z) ? [x, z] : undefined; }, size, tones);
      lay(0, 5200, 0.13, [[0.1, 0.05, 0.02], [0.17, 0.09, 0.035], [0.07, 0.036, 0.016]]);
      lay(9000, 1500, 0.26, [[0.21, 0.1, 0.035], [0.3, 0.16, 0.05], [0.15, 0.065, 0.025]]);
      lay(18000, 90, 0.3, [[0.5, 0.3, 0.07], [0.42, 0.18, 0.05]]);
    }, 8820);
  },
};
