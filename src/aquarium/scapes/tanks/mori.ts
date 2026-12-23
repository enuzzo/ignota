import { unitAt } from '../../../genome/hash';
import { PI, cos, noise, sin, step } from '../../nature/field';
import type { Limb, Ring } from '../../nature/wood';
import type { Scape } from '../kit';
import { land, lit, waters } from '../places';
import { clumps } from '../plant';

export const scape: Scape = {
  id: 'mori', name: 'Mori', kind: 'fresh', water: lit(waters.mist, [-1.9, 0.3, 1.5, 2.6, [0.3, 0.33, 0.28]]),
  bed: land([[2.8, -0.9, 0.55, 2.8, 1.8], [-4.8, -0.8, 0.45, 1.7, 1.7], [-1.8, 0.4, -0.18, 1.1, 2.2]], { rise: 1.25 }),
  lawn: { grass: () => 0.96, length: 0.62, coin: (x, z) => 0.5 * step(0.2, 0.7, noise(x, z) + 0.4) },
  people: { ember: 60 },
  build(kit) {
    // Trunks thin out and pale with distance, and leave one clearing at two fifths.
    const limbs: Limb[] = [], spots: [number, number, number][] = [[1.15, 0.7, 0.2], [3.35, 0.95, 0.24], [-3.55, 0.75, 0.22], [2.3, -0.15, 0.17], [4.75, 0.1, 0.19], [-4.85, -0.1, 0.2], [0.35, -0.7, 0.13], [-3.0, -0.75, 0.13], [3.6, -0.95, 0.14], [1.55, -1.3, 0.11], [-4.0, -1.45, 0.11], [5.4, -1.2, 0.13], [2.75, -1.75, 0.09], [-0.35, -1.75, 0.08], [-2.75, -1.85, 0.08], [4.4, -1.8, 0.09], [-5.4, -1.6, 0.1]];
    spots.forEach(([x, z, w], i) => {
      const r = (k: number) => unitAt(1700 + i, k), y = kit.bed(x, z), lean = ({ 2: -0.22, 6: 0.34, 8: -0.3, 11: -0.12 } as Record<number, number>)[i] ?? 0.35 * (r(0) - 0.5), bow = 0.5 * (r(1) - 0.5);
      limbs.push(Array.from({ length: 7 }, (_, k) => { const t = k / 6; return [x + lean * t * 2 + bow * sin(PI * t), y - 0.2 + (3.0 - y) * t, z + 0.1 * sin(5 * t + i), w * ((0.9 + 1.5 * r(9)) * (1 - t) ** 6 + 1 - 0.35 * t)] as Ring; }));
      for (let k = 0; k < (z > -0.8 ? 4 : 2); k++) {
        const a = k * 1.7 + 6 * r(2), l = w * (2.2 + 5.5 * r(3 + k) ** 2);
        limbs.push([[x, y + 0.34, z, w * 0.75], [x + cos(a) * l * 0.4, y + 0.16, z + sin(a) * l * 0.4, w * 0.5], [x + cos(a) * l, kit.bed(x + cos(a) * l, z + sin(a) * l) - 0.05, z + sin(a) * l, w * 0.16]]);
      }
    });
    // One fell across the edge of the clearing long ago.
    limbs.push(([[-3.0, 0.55, 0.34, 0.3], [-2.1, 0.75, 0.3, 0.25], [-1.2, 0.85, 0.27, 0.2], [-0.35, 1.05, 0.2, 0.14], [0.35, 1.3, 0.08, 0.05]] as Ring[]).map(([x, z, up, w]) => [x, kit.bed(x, z) + up, z, w] as Ring));
    const wood = kit.wood({ limbs, twigs: 0, bark: 1, key: 1431, tone: [0.75, 0.72, 0.68] });
    kit.moss({ wood }, { moss: 0.85, top: -0.75, back: -1.9, thick: 4, length: 0.8 });
    clumps(kit, 'trident', 380, [[0.75, 0.85, 0.42, 14], [2.9, 1.1, 0.5, 16], [-3.95, 0.95, 0.46, 16], [4.4, 0.35, 0.5, 14], [2.0, 0.1, 0.4, 12], [-4.5, 0.2, 0.5, 14]]);
  },
};
