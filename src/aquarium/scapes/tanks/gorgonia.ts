import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../../genome/hash';
import { max, noise, step } from '../../nature/field';
import { cushions, rubble } from '../joints';
import type { Scape } from '../kit';
import { land, lit, seas } from '../places';
import { sand } from '../plant';

/** A cliff falls from the upper right corner to the lower left: one diagonal, red fans all along it. */
const edge = (t: number) => [4.4 - 8.6 * t, 1.9 - 4.3 * t ** 0.85] as const;
/** How far a point of the picture lies below that line. */
const below = (x: number, y: number) => { const t = Math.min(1, max(0, (4.4 - x) / 8.6)); return edge(t)[1] - y; };

export const scape: Scape = {
  id: 'gorgonia', name: 'Gorgonia', kind: 'sea', water: lit(seas.cliff, [-3.7, 1.9, 2.4, 1.8, [0.02, 0.2, 0.42]]),
  bed: land([[0.5, -1.2, 0.35, 3.4, 1.4]], { rise: 0.4 }), floor: { ...sand, tint: [0.7, 0.75, 0.85] },
  people: { barbier: 22, castagnola: 26, julis: 4 },
  build(kit) {
    // No bare stone: rose algae in plates, dark red ones in the shade of them, ochre sponge between.
    kit.rock({ dark: [0.05, 0.04, 0.05], pale: [0.21, 0.165, 0.17], relief: 'crag', scale: 0.7, bump: 3, mantle: [[0.3, 0.085, 0.13], [0.17, 0.035, 0.04], [0.32, 0.17, 0.045]] }, (r) => {
      r.shards(Array.from({ length: 13 }, (_, i) => { const t = i / 12, [x, y] = edge(t), q = (k: number) => unitAt(5600 + i, k); return [x + 0.5, -0.75 + 0.5 * (q(0) - 0.5), max(0.35, (y + 2.4) * (i < 3 ? 0.86 + 0.03 * i : 1.04)), 0.95 + 0.3 * q(1), 0.75 + 0.25 * q(2), -0.55, 0.2, -0.1]; }));
      r.shards([[5.2, 0.1, 2.6, 1.0, 0.7, -0.5, 0.1, -0.1], [3.4, 0.3, 1.7, 0.8, 0.6, -0.5, 0.1, -0.1], [1.7, 0.45, 1.0, 0.65, 0.5, -0.4, 0.1, -0.1], [0.1, 0.5, 0.55, 0.5, 0.4, -0.3, 0.1, -0.1], [4.5, 1.0, 0.8, 0.7, 0.5, -0.5, 0.2, -0.1], [-2.6, 0.2, 0.4, 0.5, 0.4, -0.5, 0.1, -0.1], [-4.6, -0.7, 0.34, 0.5, 0.4, -0.4, 0.2, -0.1]]);
      // What the cliff has shed runs out over the sand, smaller the further it rolled.
      r.scree([[2.6, 1.0, 1.7, 26], [-0.6, 0.9, 1.4, 18], [-3.4, 0.1, 1.5, 14]], 5630);
    });
    const foot = kit.seam(0.7);
    kit.rock({ dark: [0.12, 0.08, 0.09], pale: [0.4, 0.3, 0.3], relief: 'scallop', scale: 0.6, bump: 2, crust: [[0.34, 0.1, 0.15], 0.45] }, (r) => r.pebbles(rubble(130, 5640, (x, z) => 0.85 * foot(x, z) + 0.012, 0.12)), false, 5645);
    const shaded = (x: number, y: number) => step(-0.1, 0.4, below(x, y)) * (0.25 + 0.75 * step(0, 0.3, noise(x * 1.5 + 3, y * 1.9)));
    kit.rock({ dark: [0.34, 0.1, 0.02], pale: [0.8, 0.34, 0.07], relief: 'scallop', scale: 1.7, bump: 1.3 }, (r) => r.blobs(cushions(kit.facade, 34, 5660, shaded, 0.13), 0.8), true, 5660);
    kit.polyps({ form: 'star', tissue: '#8e0f22', polyp: '#c2203a', tip: '#e8566a' }, 5650, (c, rock) => {
      for (let i = 0; i < 13; i++) {
        const q = (k: number) => unitAt(5650 + i, k), g = i < 6 ? 0 : i < 10 ? 1 : 2, t = [0.03, 0.4, 0.74][g] + [0.24, 0.17, 0.12][g] * q(0), [x, y] = edge(t), h = (1.75 - 0.95 * t) * (0.75 + 0.45 * q(2));
        const at = rock.at(x, y - 0.35 - 0.7 * q(1));
        if (at) c.fan(at.p.addScaledVector(at.n, -0.05), new Vector3(-0.55 - 0.25 * q(3), 0.85, 0.3), h, 0.9 * (q(4) - 0.5));
      }
      for (const [x, y, h, turn] of [[3.35, -0.55, 1.0, 0.3], [4.75, 0.35, 1.15, -0.2], [2.1, -1.05, 0.8, -0.4]]) { const at = rock.at(x, y); if (at) c.fan(at.p.addScaledVector(at.n, -0.05), new Vector3(-0.6, 0.8, 0.5), h, turn); }
      // Their young stand lower down, in the lee of the old ones.
      for (let i = 0; i < 16; i++) {
        const q = (k: number) => unitAt(5680 + i, k), t = 0.05 + 0.9 * ((i + q(0)) / 16), [x, y] = edge(t), at = rock.at(x + 0.6 * q(1), max(-2.3, y - 0.9 - 1.3 * q(2) * (1 - t)));
        if (at) c.fan(at.p.addScaledVector(at.n, -0.04), new Vector3(-0.7 - 0.3 * q(3), 0.7, 0.45), 0.28 + 0.5 * q(4) ** 1.5 * (1.2 - t), 1.1 * (q(5) - 0.5), { mesh: 0.05 });
      }
    });
    kit.polyps({ form: 'cup', tissue: '#b8780c', polyp: '#e8a512', tip: '#ffd84a' }, 5700, (c) => {
      // Yellow carpets keep to the undersides, in drifts that follow the ledges down.
      for (let i = 0; i < 34; i++) {
        const q = (k: number) => unitAt(5700 + i, k), g = i % 5, t = [0.08, 0.24, 0.42, 0.6, 0.82][g], [x, y] = edge(t), run = 1.5 * (q(0) - 0.5);
        c.patch(x + run + 0.3, max(-2.3, y - [1.5, 1.35, 1.05, 0.75, 0.4][g] + 0.5 * run + 0.25 * (q(1) - 0.5)), 0.13 + 0.2 * q(2) ** 2, 0.06 + 0.03 * q(3), { count: 46, dome: 0.3 });
      }
    });
  },
};
