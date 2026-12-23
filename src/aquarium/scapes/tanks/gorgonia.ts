import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../../genome/hash';
import { max } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, seas } from '../places';
import { sand } from '../plant';

export const scape: Scape = {
  id: 'gorgonia', name: 'Gorgonia', kind: 'sea', water: lit(seas.cliff, [-3.7, 1.9, 2.4, 1.8, [0.02, 0.2, 0.42]]),
  bed: land([], { rise: 0.4 }), floor: { ...sand, tint: [0.7, 0.75, 0.85] },
  people: { barbier: 22, castagnola: 26, julis: 4 },
  build(kit) {
    // A cliff falls from the upper right corner to the lower left: one diagonal, red fans all along it.
    const edge = (t: number) => [4.4 - 8.6 * t, 1.9 - 4.3 * t ** 0.85] as const;
    kit.rock({ dark: [0.045, 0.045, 0.055], pale: [0.2, 0.18, 0.17], relief: 'crag', scale: 0.7, bump: 3, crust: [[0.3, 0.1, 0.06], 0.4] }, (r) => {
      r.shards(Array.from({ length: 13 }, (_, i) => { const t = i / 12, [x, y] = edge(t), q = (k: number) => unitAt(5600 + i, k); return [x + 0.5, -0.75 + 0.5 * (q(0) - 0.5), max(0.35, (y + 2.4) * (i < 3 ? 0.86 + 0.03 * i : 1.04)), 0.95 + 0.3 * q(1), 0.75 + 0.25 * q(2), -0.55, 0.2, -0.1]; }));
      r.shards([[5.2, 0.1, 2.6, 1.0, 0.7, -0.5, 0.1, -0.1], [3.4, 0.3, 1.7, 0.8, 0.6, -0.5, 0.1, -0.1], [1.7, 0.45, 1.0, 0.65, 0.5, -0.4, 0.1, -0.1], [0.1, 0.5, 0.55, 0.5, 0.4, -0.3, 0.1, -0.1]]);
    });
    kit.polyps({ form: 'star', tissue: '#8e0f22', polyp: '#c2203a', tip: '#e8566a' }, 5650, (c, rock) => {
      for (let i = 0; i < 13; i++) {
        const q = (k: number) => unitAt(5650 + i, k), g = i < 6 ? 0 : i < 10 ? 1 : 2, t = [0.03, 0.4, 0.74][g] + [0.24, 0.17, 0.12][g] * q(0), [x, y] = edge(t), h = (1.75 - 0.95 * t) * (0.75 + 0.45 * q(2));
        const at = rock.at(x, y - 0.35 - 0.7 * q(1));
        if (at) c.fan(at.p.addScaledVector(at.n, -0.05), new Vector3(-0.55 - 0.25 * q(3), 0.85, 0.3), h, 0.9 * (q(4) - 0.5));
      }
    });
    kit.polyps({ form: 'cup', tissue: '#b8780c', polyp: '#e8a512', tip: '#ffd84a' }, 5700, (c) => {
      for (let i = 0; i < 16; i++) { const q = (k: number) => unitAt(5700 + i, k); const g = i < 9 ? 0 : i < 13 ? 1 : 2; c.patch([1.2, 3.9, -1.3][g] + [2.0, 1.5, 0.7][g] * (q(0) - 0.5), [-1.75, -0.35, -2.15][g] + [0.9, 1.0, 0.3][g] * (q(1) - 0.5), 0.22 + 0.26 * q(2), 0.075, { count: 70, dome: 0.12 }); }
    });
  },
};
