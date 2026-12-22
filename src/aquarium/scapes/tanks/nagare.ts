import { Vector3 } from 'three/webgpu';
import { noise, sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, looks, waters } from '../places';

/** Negative over the sand on the right. */
const bank = (x: number, z: number) => -1.7 + 0.42 * z - x + 0.4 * sin(z * 2);
export const scape: Scape = {
  id: 'nagare', name: 'Nagare', kind: 'fresh', water: lit(waters.spring, [3.4, 1.2, 2.2, 1.8, [0.3, 0.42, 0.3]]),
  bed: land([[-3.4, -0.8, 0.3, 2.6, 1.6]], { edge: bank, rise: 0.7, dip: 0.2 }),
  floor: { edge: bank, tint: [1.25, 1.25, 1.12] },
  lawn: { grass: (x, z) => 0.95 * step(-0.35, 0.5, bank(x, z) + 0.45 * noise(x * 2.3, z * 2.3)) * step(-2, -0.8, z), length: 0.7, coin: () => 0.15 },
  people: { boesemani: 13 },
  build(kit) {
    // One current, one gesture: every ribbon leaves the bed on the left and lies down to the right.
    kit.blades((b) => {
      for (let i = 0; i < 520; i++) {
        const r = (k: number) => b.random(i, k), tuft = Math.floor(i / 9), t = (k: number) => b.random(4000 + tuft, k), back = t(0), z = 1.1 - 3.3 * back + 0.3 * (r(0) - 0.5), x = -5.6 + 4.3 * t(1) ** 1.15 + 0.2 * z + 1.9 * t(8) ** 7 + 0.36 * (r(1) - 0.5);
        const l = (1.2 + 3.4 * t(2) + 0.9 * r(2)) * (0.45 + 0.55 * step(-0.1, 0.55, back)), y = kit.bed(x, z);
        b.ribbon(new Vector3(x, y - 0.04, z), { length: l, width: 0.03 + 0.017 * r(3), heading: -0.12 + 0.5 * (t(4) - 0.5) + 0.35 * (r(4) - 0.5), bow: 1.0 + 0.45 * t(5) + 0.35 * r(5), twist: 0.6, ruffle: 0.12, low: [0.05, 0.13, 0.025], high: r(6) < 0.12 ? [0.3, 0.17, 0.06] : [0.17, 0.36, 0.06], ceiling: 2.45, strap: true });
      }
    });
    kit.rock({ ...looks.cobble }, (r) => r.pebbles([[1.7, -0.3, 0.75, 0.46, 0.6, 0.1, 0.06], [2.7, 0.35, 0.42, 0.26, 0.36, 0.05, 0.05], [0.9, 0.5, 0.3, 0.19, 0.26, 0, 0.05], [2.35, 0.95, 0.17, 0.11, 0.15, 0, 0], [3.4, -0.3, 0.24, 0.15, 0.2, 0, 0]]));
  },
};
