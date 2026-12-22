import { unitAt } from '../../../genome/hash';
import { hill, sin, step } from '../../nature/field';
import type { Stone } from '../../nature/stone';
import type { Scape } from '../kit';
import { land, lit, looks, path, waters } from '../places';
import { film } from '../plant';
import type { RGB } from '../water';

const scree = path((z) => 1.9 + 0.7 * sin(z * 1.1) - 0.25 * z, 0.1, 0.62);
export const scape: Scape = {
  id: 'yamanami', name: 'Yamanami', kind: 'fresh', water: lit(waters.mist, [0.9, 0.2, 3.4, 0.9, [0.3, 0.27, 0.2]]),
  bed: land([[-2.5, -1.2, 0.7, 2.7, 1.2], [4.0, -1.3, 0.5, 2.0, 1.1], [0.8, 0.8, -0.12, 1.2, 1.4]], { rise: 1.25 }),
  // A dry stream bed of scree comes down from the pass on the right.
  floor: { edge: scree, tint: [0.8, 0.82, 0.8] },
  lawn: { grass: (x, z) => 0.97 * step(-0.1, 0.35, scree(x, z)), length: 0.5 },
  people: { galaxy: 40 },
  build(kit) {
    // Three chains, each lower, bluer and further away; the summit stands at two fifths.
    const chain = (n: number, z: number, peak: number, at: number, spread: number, key: number): Stone[] => Array.from({ length: n }, (_, i) => {
      const r = (k: number) => unitAt(key + i, k), x = -5.7 + (11.4 * (i + 0.6 * r(0))) / n;
      const h = peak * (0.3 + 0.7 * hill(x, 0, at, 0, spread, 1) + 0.28 * hill(x, 0, at + 6.1, 0, 1.3, 1)) * (0.75 + 0.45 * r(1));
      return [x, z + 0.4 * (r(2) - 0.5), h, 0.36 + 0.13 * h, 0.34 + 0.06 * h, (0.3 + 0.16 * r(3)) * h, 0.16, -0.16];
    });
    const far = { dark: [0.2, 0.27, 0.3] as RGB, pale: [0.36, 0.44, 0.47] as RGB, scale: 0.6, bump: 1.6 };
    kit.rock(far, (r) => r.shards(chain(17, -2.0, 3.45, -0.6, 1.5, 2000)), false, 7000);
    kit.rock({ ...looks.slate, dark: [0.09, 0.115, 0.12], pale: [0.26, 0.3, 0.31], film: [film[0], 0.3] }, (r) => r.shards(chain(15, -1.0, 2.75, -2.0, 1.1, 2050)), false, 7100);
    const near = kit.rock({ ...looks.slate, film }, (r) => r.shards([[-4.7, 0.2, 1.35, 0.7, 0.5, 0.3, 0.1, -0.1], [-3.6, 0.55, 0.8, 0.5, 0.4, 0.2, 0.1, -0.1], [-5.5, 0.8, 0.7, 0.5, 0.4, 0.2, 0.1, -0.1], [4.6, 0.1, 0.85, 0.55, 0.4, 0.2, 0.1, -0.1], [3.7, 0.6, 0.42, 0.36, 0.3, 0.1, 0.1, -0.1], [-2.6, 0.9, 0.32, 0.3, 0.25, 0.1, 0.1, -0.1]]), false, 7200);
    kit.rock({ dark: [0.13, 0.145, 0.15], pale: [0.4, 0.44, 0.45], scale: 0.4, bump: 1.2 }, (r) => r.pebbles(Array.from({ length: 70 }, (_, i) => {
      const q = (k: number) => unitAt(7300 + i, k), z = -1.0 + 3.1 * q(0), w = 0.05 + 0.13 * q(1) ** 2.4;
      return [1.9 + 0.7 * sin(z * 1.1) - 0.25 * z + (q(2) - 0.5) * (0.5 + 0.35 * (z + 1)), z, w, w * 0.55, w * 0.85, 0.25 * q(3), 0.05] as [number, number, number, number, number, number, number];
    })), false, 7300);
    kit.moss({ rock: near }, { moss: 0.4, liverwort: 0.7, top: 0 });
  },
};
