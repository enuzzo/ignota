import { max, sin, step } from '../../nature/field';
import type { Stone } from '../../nature/stone';
import { rubble, sown } from '../joints';
import type { Scape } from '../kit';
import { land, lit, looks, path, waters } from '../places';
import { film, on } from '../plant';

const gorge = path((z) => 1.45 + 0.35 * sin(z * 1.2) - 0.1 * z, 0.16, 1.35);
export const scape: Scape = {
  id: 'keikoku', name: 'Keikoku', kind: 'fresh', water: lit(waters.mist, [1.6, 0.9, 1.1, 2.6, [0.5, 0.52, 0.45]]),
  bed: land([[-3.4, -0.6, 0.9, 2.6, 2], [4.5, -0.7, 0.7, 1.8, 2]], { edge: gorge }), floor: { edge: gorge },
  people: { danio: 22, honey: 6 },
  build(kit) {
    const left: Stone[] = [[-4.9, -1.1, 3.55, 1.25, 0.9, 0.5, 0.12, -0.1], [-3.3, -0.8, 3.15, 1.05, 0.85, 0.55, 0.16, -0.12], [-2.0, -0.5, 2.35, 0.8, 0.75, 0.5, 0.1, -0.1], [-1.0, -0.1, 1.75, 0.62, 0.6, 0.4, 0.14, -0.14], [-3.9, 0.5, 1.5, 0.75, 0.5, 0.45, 0.1, -0.1], [-0.25, 0.45, 0.7, 0.42, 0.4, 0.2, 0.2, -0.1], [-2.3, 0.8, 0.8, 0.5, 0.4, 0.3, 0.1, -0.1]];
    const right: Stone[] = [[5.1, -1.1, 2.75, 1.1, 0.9, -0.42, -0.12, 0.1], [3.85, -0.7, 2.05, 0.85, 0.8, -0.4, -0.16, 0.12], [3.0, -0.1, 1.3, 0.52, 0.55, -0.3, -0.12, 0.12], [4.6, 0.6, 1.3, 0.62, 0.5, -0.3, -0.1, 0.1], [2.75, 0.7, 0.55, 0.36, 0.34, -0.2, -0.2, 0.1]];
    // What split off the walls stands at their feet with the same lean, each piece a half of the one behind it.
    const fallen: Stone[] = [[-1.35, 0.75, 0.62, 0.34, 0.3, 0.42, 0.14, -0.12], [-0.7, 0.05, 1.05, 0.4, 0.38, 0.45, 0.14, -0.14], [-2.95, 1.35, 0.62, 0.42, 0.32, 0.4, 0.1, -0.1], [-1.85, 1.3, 0.3, 0.24, 0.2, 0.35, 0.2, -0.1], [-0.2, 0.95, 0.26, 0.2, 0.18, 0.3, 0.2, 0], [-5.2, 0.55, 1.35, 0.6, 0.45, 0.42, 0.1, -0.1], [-4.75, 1.45, 0.5, 0.4, 0.3, 0.36, 0.1, 0],
      [2.3, 0.2, 0.62, 0.3, 0.28, -0.34, -0.12, 0.1], [3.55, 1.05, 0.6, 0.36, 0.3, -0.36, -0.12, 0.1], [2.35, 1.15, 0.24, 0.2, 0.17, -0.3, -0.2, 0], [5.35, 0.95, 0.85, 0.5, 0.36, -0.34, -0.1, 0.1], [4.35, 1.6, 0.3, 0.26, 0.2, -0.3, -0.2, 0],
      // Far up the gorge the walls go on, small.
      [0.55, -1.9, 1.35, 0.36, 0.34, 0.34, 0.12, -0.1], [1.0, -2.2, 0.8, 0.24, 0.24, 0.3, 0.12, -0.1], [2.35, -1.95, 1.1, 0.32, 0.32, -0.32, -0.12, 0.1], [1.95, -2.25, 0.6, 0.2, 0.2, -0.3, -0.12, 0.1]];
    const slate = { ...looks.slate, film: [film[0], 0.33] as typeof film }, rock = kit.rock(slate, (r) => r.shards([...left, ...right, ...fallen]));
    kit.moss({ rock }, { moss: 0.7, liverwort: 0.8, top: 1.2, back: -1.6 });
    const foot = kit.seam(0.55), close = kit.seam(0.25), sandy = (x: number, z: number) => step(0.3, -0.1, gorge(x, z));
    // Chips of the same slate line the way, thick under the walls and gone in the middle of it.
    kit.rock(looks.slate, (r) => {
      r.scree([[-0.75, 0.6, 0.8, 12], [3.1, 0.75, 1.0, 7], [1.0, -1.7, 0.8, 8]], 7100);
      r.pebbles(rubble(210, 7130, (x, z) => 0.85 * foot(x, z) * (0.25 + 0.75 * sandy(x, z)) + 0.05 * sandy(x, z) * step(-0.9, -0.2, gorge(x, z)), 0.13));
    }, false, 7120);
    kit.herbs((f) => {
      on(kit, [[-1.55, 0.3, 0.75, 16], [-2.75, 0.55, 0.9, 18], [3.45, 0.45, 0.8, 16], [-4.6, 0.75, 0.8, 16]]).forEach((c, i) => f.rosette('trident', 30 + i, c));
      sown(24, 7150, (x, z) => close(x, z) * (1 - 0.7 * sandy(x, z)) * step(-1.4, 0.2, z)).forEach(([x, z, a, b], i) => f.rosette(b < 0.3 ? 'trident' : 'nana', 60 + i, [x, kit.bed(x, z), z, (b < 0.3 ? 0.34 : 0.2) + 0.18 * a, 14]));
    });
    kit.lawn = { grass: (x, z) => max(step(0.05, 0.4, gorge(x, z)), 0.6 * close(x, z)) * step(-2.3, -1.3, z), length: 0.7, coin: (x, z) => 0.35 + 0.4 * foot(x, z) };
  },
};
