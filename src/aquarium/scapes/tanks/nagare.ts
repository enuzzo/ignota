import { Vector3 } from 'three/webgpu';
import { exp, hill, max, noise, sin, step } from '../../nature/field';
import { rubble, sown } from '../joints';
import type { Scape } from '../kit';
import { land, lit, looks, waters } from '../places';
import { film, on } from '../plant';

/** Negative over the sand on the right. */
const bank = (x: number, z: number) => -1.7 + 0.42 * z - x + 0.4 * sin(z * 2);
const shore = land([[-3.4, -0.8, 0.3, 2.6, 1.6], [5.2, -1.7, 0.28, 1.6, 0.9]], { edge: bank, rise: 0.7, dip: 0.2 });
/** Sand the river has combed: crests across the current, steep on the side it leaves by, and none in the lee of the stones. */
const bed = (x: number, z: number) => {
  const u = ((((x + 0.22 * noise(z * 1.1, 4) + 0.1 * noise(x * 1.7, z * 2.3)) / 0.34) % 1) + 1) % 1, crest = u < 0.7 ? step(0, 0.7, u) : 1 - step(0.7, 1, u);
  return shore(x, z) + 0.034 * (crest - 0.5) * step(-0.25, -0.8, bank(x, z)) * (1 - 0.9 * hill(x, z, 2.3, 0.1, 1.5, 1.1)) * step(2.4, 1.9, z) * (0.6 + 0.4 * noise(x * 0.8, z * 1.3));
};
/** The tail of gravel and weed that a stone keeps behind it. */
const lee = (x: number, z: number) => exp(-(((z - 0.15) / 0.55) ** 2)) * step(1.6, 2.6, x) * step(4.9, 3.0, x);

export const scape: Scape = {
  id: 'nagare', name: 'Nagare', kind: 'fresh', water: lit(waters.spring, [3.4, 1.2, 2.2, 1.8, [0.3, 0.42, 0.3]]),
  bed,
  floor: { edge: bank, tint: [1.25, 1.25, 1.12] },
  people: { boesemani: 13 },
  build(kit) {
    // The stones first: one large, and what the river could still move lying behind it, each smaller than the last.
    const stones = kit.rock({ ...looks.cobble, film: [film[0], 0.3] }, (r) => r.pebbles([[1.75, -0.35, 1.0, 0.68, 0.72, 0.18, 0.1], [2.85, 0.3, 0.52, 0.33, 0.44, 0.08, 0.06], [1.05, 0.55, 0.34, 0.22, 0.28, 0, 0.05], [3.6, 0.0, 0.3, 0.18, 0.25, 0.04, 0], [2.4, 0.95, 0.2, 0.13, 0.18, 0, 0], [-1.35, 0.95, 0.42, 0.26, 0.34, 0.06, 0.05], [-0.7, 0.55, 0.2, 0.13, 0.17, 0, 0], [-3.5, 1.45, 0.36, 0.23, 0.3, 0, 0.05], [5.1, -1.2, 0.5, 0.3, 0.4, 0.05, 0]]));
    kit.moss({ rock: stones }, { moss: 0.4, top: 0.4, back: -1.4, thick: 2 });
    const foot = kit.seam(0.5), margin = (x: number, z: number) => exp(-(((bank(x, z) + 0.15) / 0.3) ** 2));
    kit.rock(looks.cobble, (r) => r.pebbles(rubble(190, 4720, (x, z) => max(0.8 * foot(x, z), 0.55 * margin(x, z), 0.35 * lee(x, z)) + 0.008, 0.12)), false, 4700);
    // One current, one gesture: every ribbon leaves the bed on the left and lies down to the right.
    kit.blades((b) => {
      const reed = (i: number, x: number, z: number, length: number, heading: number, bow: number, width: number, pale = 0) => {
        const r = (k: number) => b.random(i, k), aged = r(6) < 0.12;
        b.ribbon(new Vector3(x, kit.height(x, z) - 0.04, z), { length, width, heading: heading + 0.35 * (r(4) - 0.5), bow: bow + 0.35 * r(5), twist: 0.6, ruffle: 0.12, low: [0.05 + 0.03 * pale, 0.13 + 0.04 * pale, 0.025 + 0.02 * pale], high: aged ? [0.3, 0.17, 0.06] : [0.17 + 0.07 * pale, 0.36 + 0.06 * pale, 0.06 + 0.05 * pale], ceiling: 2.45, strap: true });
      };
      for (let i = 0; i < 520; i++) {
        const r = (k: number) => b.random(i, k), tuft = Math.floor(i / 9), t = (k: number) => b.random(4000 + tuft, k), back = t(0), z = 1.1 - 3.3 * back + 0.3 * (r(0) - 0.5), x = -5.6 + 4.3 * t(1) ** 1.15 + 0.2 * z + 1.9 * t(8) ** 7 + 0.36 * (r(1) - 0.5);
        reed(i, x, z, (1.2 + 3.4 * t(2) + 0.9 * r(2)) * (0.45 + 0.55 * step(-0.1, 0.55, back)), -0.12 + 0.5 * (t(4) - 0.5), 1.0 + 0.45 * t(5), 0.03 + 0.017 * r(3));
      }
      // The same bed further down the river, across the open water: fewer, paler, all but lying.
      for (let i = 0; i < 90; i++) {
        const r = (k: number) => b.random(9000 + i, k), t = (k: number) => b.random(9400 + Math.floor(i / 9), k);
        reed(9000 + i, 3.7 + 1.5 * t(0) + 0.3 * (r(0) - 0.5), -2.15 + 0.7 * t(1) + 0.25 * (r(1) - 0.5), (0.9 + 1.5 * t(2)) * (0.7 + 0.5 * r(2)), -0.1, 1.15 + 0.3 * t(5), 0.024 + 0.012 * r(3), 1);
      }
      // It walks out over the sand on runners: each plant younger and shorter than the one that sent it.
      sown(46, 9600, (x, z) => 0.8 * exp(-(((bank(x, z) + 0.1) / 0.5) ** 2)) * step(-2, -0.9, z) + 0.7 * lee(x, z) * foot(x, z)).forEach(([x, z, a], i) => {
        const young = 0.28 + 0.55 * a * step(-0.9, 0.5, bank(x, z));
        for (let k = 0; k < 7; k++) reed(9700 + i * 7 + k, x + 0.05 * sin(k * 2.4), z + 0.05 * Math.cos(k * 2.4), young * (0.6 + 0.6 * b.random(i * 7 + k, 90)), 0.9 * sin(k * 2.4) * 0.6, 0.8, 0.02);
      });
      b.litter(260, (i) => { const x = -5 + 10.8 * b.random(i, 60), z = -2 + 4.2 * b.random(i, 61); return b.random(i, 62) < 0.4 * foot(x, z) + 0.3 * margin(x, z) ? [x, z] : undefined; }, 0.17, [[0.26, 0.15, 0.05], [0.4, 0.27, 0.08], [0.16, 0.09, 0.035]]);
    });
    kit.herbs((f) => {
      sown(12, 4760, (x, z) => 0.9 * foot(x, z) * step(0.2, 1.4, x + 0.6) * step(1.6, 0.8, z)).forEach(([x, z, a], i) => f.rosette('nana', 470 + i, [x, kit.bed(x, z), z, 0.2 + 0.18 * a, 13]));
      on(kit, [[2.1, -1.2, 0.62, 16], [1.0, -1.05, 0.5, 14], [3.3, -0.75, 0.45, 13]]).forEach((c, i) => f.rosette('trident', 490 + i, c));
    });
    kit.lawn = { grass: (x, z) => max(0.95 * step(-0.35, 0.5, bank(x, z) + 0.45 * noise(x * 2.3, z * 2.3)), 0.75 * foot(x, z) * step(0.2, 0.9, x)) * step(-2, -0.8, z), length: 0.7, coin: () => 0.15 };
  },
};
