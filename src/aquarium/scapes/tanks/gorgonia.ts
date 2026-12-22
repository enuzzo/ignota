import { unitAt } from '../../../genome/hash';
import { max } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, seas } from '../places';
import { sand } from '../plant';

export const scape: Scape = {
  id: 'gorgonia', name: 'Gorgonia', kind: 'sea', water: lit(seas.cliff, [-3.7, 1.9, 2.4, 1.8, [0.02, 0.2, 0.42]]),
  bed: land([], { rise: 0.4 }), floor: { ...sand, tint: [0.7, 0.75, 0.85] },
  people: { anthias: 34 },
  build(kit) {
    // A cliff falls from the upper right corner to the lower left: one diagonal, red fans all along it.
    const edge = (t: number) => [4.4 - 8.6 * t, 1.9 - 4.3 * t ** 0.85] as const;
    kit.rock({ dark: [0.045, 0.045, 0.055], pale: [0.2, 0.18, 0.17], relief: 'crag', scale: 0.7, bump: 3, crust: [[0.3, 0.1, 0.06], 0.4] }, (r) => {
      r.shards(Array.from({ length: 13 }, (_, i) => { const t = i / 12, [x, y] = edge(t), q = (k: number) => unitAt(5600 + i, k); return [x + 0.5, -0.75 + 0.5 * (q(0) - 0.5), max(0.35, (y + 2.4) * (i < 3 ? 0.86 + 0.03 * i : 1.04)), 0.95 + 0.3 * q(1), 0.75 + 0.25 * q(2), -0.55, 0.2, -0.1]; }));
      r.shards([[5.2, 0.1, 2.6, 1.0, 0.7, -0.5, 0.1, -0.1], [3.4, 0.3, 1.7, 0.8, 0.6, -0.5, 0.1, -0.1], [1.7, 0.45, 1.0, 0.65, 0.5, -0.4, 0.1, -0.1], [0.1, 0.5, 0.55, 0.5, 0.4, -0.3, 0.1, -0.1]]);
    });
    for (let i = 0; i < 13; i++) {
      const q = (k: number) => unitAt(5650 + i, k), t = 0.03 + (0.86 * (i + 0.5 * q(0))) / 13, [x] = edge(t), z = -0.55 + 0.75 * q(1), h = (1.75 - 0.95 * t) * (0.75 + 0.45 * q(2));
      kit.coral((b, f) => { b.branches.vivid = 1.35; f.fan(b.branches, 0, 0, h, 700 + i * 7, false); }, { x: x - 0.1, y: kit.height(x - 0.1, z) - 0.08, z, up: [-0.6 - 0.2 * q(3), 0.85, 0.15] });
    }
    for (let i = 0; i < 9; i++) { const q = (k: number) => unitAt(5700 + i, k), x = -2.4 + 7.4 * q(0), z = 0.35 + 0.35 * q(1); kit.coral((b, f) => { b.soft.vivid = 1.3; f.tuft(b.soft, 0, 0, 0.32 + 0.2 * q(2), '#a05a08', '#ffd23c', 120 + i); }, { x, y: kit.height(x, z) - 0.05, z, up: [-0.2, 0.7, 0.7] }); }
  },
};
