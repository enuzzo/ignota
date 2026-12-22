import { sin, step } from '../../nature/field';
import type { Stone } from '../../nature/stone';
import type { Scape } from '../kit';
import { land, lit, looks, path, waters } from '../places';
import { film, on } from '../plant';

const gorge = path((z) => 1.45 + 0.35 * sin(z * 1.2) - 0.1 * z, 0.16, 1.35);
export const scape: Scape = {
  id: 'keikoku', name: 'Keikoku', kind: 'fresh', water: lit(waters.mist, [1.6, 0.9, 1.1, 2.6, [0.5, 0.52, 0.45]]),
  bed: land([[-3.4, -0.6, 0.9, 2.6, 2], [4.5, -0.7, 0.7, 1.8, 2]], { edge: gorge }), floor: { edge: gorge },
  lawn: { grass: (x, z) => step(0.05, 0.4, gorge(x, z)) * step(-2.3, -1.3, z), length: 0.7, coin: () => 0.35 },
  people: { danio: 22, honey: 6 },
  build(kit) {
    const left: Stone[] = [[-4.9, -1.1, 3.55, 1.25, 0.9, 0.5, 0.12, -0.1], [-3.3, -0.8, 3.15, 1.05, 0.85, 0.55, 0.16, -0.12], [-2.0, -0.5, 2.35, 0.8, 0.75, 0.5, 0.1, -0.1], [-1.0, -0.1, 1.75, 0.62, 0.6, 0.4, 0.14, -0.14], [-3.9, 0.5, 1.5, 0.75, 0.5, 0.45, 0.1, -0.1], [-0.25, 0.45, 0.7, 0.42, 0.4, 0.2, 0.2, -0.1], [-2.3, 0.8, 0.8, 0.5, 0.4, 0.3, 0.1, -0.1]];
    const right: Stone[] = [[5.1, -1.1, 2.75, 1.1, 0.9, -0.42, -0.12, 0.1], [3.85, -0.7, 2.05, 0.85, 0.8, -0.4, -0.16, 0.12], [3.0, -0.1, 1.3, 0.52, 0.55, -0.3, -0.12, 0.12], [4.6, 0.6, 1.3, 0.62, 0.5, -0.3, -0.1, 0.1], [2.75, 0.7, 0.55, 0.36, 0.34, -0.2, -0.2, 0.1]];
    const rock = kit.rock({ ...looks.slate, film: [film[0], 0.33] }, (r) => r.shards([...left, ...right]));
    kit.moss({ rock }, { moss: 0.7, liverwort: 0.8, top: 1.2, back: -1.6 });
    kit.herbs((f) => {
      on(kit, [[-1.55, 0.3, 0.75, 16], [-2.75, 0.55, 0.9, 18], [3.45, 0.45, 0.8, 16], [-4.6, 0.75, 0.8, 16]]).forEach((c, i) => f.rosette('trident', 30 + i, c));
      on(kit, [[-0.65, 0.65, 0.32, 16], [-3.1, 1.05, 0.36, 18], [3.2, 0.95, 0.3, 16], [4.2, 1.1, 0.36, 18]]).forEach((c, i) => f.rosette('nana', 60 + i, c));
    });
  },
};
