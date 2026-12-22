import { sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, looks, path, waters } from '../places';
import { clumps, film } from '../plant';
import type { RGB } from '../water';

const glade = path((z) => 1.0 + 0.5 * sin(z * 1.15 + 0.3) - 0.12 * z, 0.14, 1.5);
export const scape: Scape = {
  id: 'momiji', name: 'Momiji', kind: 'fresh', water: lit(waters.white, [1.2, 0.2, 1.5, 1.8, [0.2, 0.2, 0.16]]),
  bed: land([[-3.6, -0.8, 0.45, 2.4, 1.7], [4.5, -0.8, 0.35, 1.7, 1.6]], { edge: glade }), floor: { edge: glade },
  lawn: { grass: (x, z) => step(0, 0.35, glade(x, z)) * step(-2.3, -1.2, z), length: 0.65 },
  people: { cardinal: 30, rummy: 16, ram: 4 },
  build(kit) {
    const gold: [RGB, RGB] = [[0.16, 0.22, 0.03], [0.62, 0.42, 0.06]], red: [RGB, RGB] = [[0.17, 0.11, 0.03], [0.6, 0.085, 0.05]], rose: [RGB, RGB] = [[0.14, 0.16, 0.04], [0.58, 0.2, 0.13]], leaf: [RGB, RGB] = [[0.07, 0.19, 0.03], [0.26, 0.42, 0.07]], wine: [RGB, RGB] = [[0.12, 0.05, 0.04], [0.36, 0.035, 0.06]];
    const beds: [number, number, number, number, number, [RGB, RGB]][] = [
      [-5.1, -1.6, 4.1, 0.95, 80, leaf], [-4.0, -1.5, 3.75, 0.85, 80, red], [-3.0, -1.6, 3.15, 0.75, 70, gold], [-2.1, -1.5, 2.45, 0.65, 60, rose], [-1.3, -1.5, 1.75, 0.55, 50, leaf],
      [-4.9, -0.5, 2.0, 0.75, 60, gold], [-3.8, -0.4, 1.7, 0.7, 56, wine], [-2.7, -0.4, 1.3, 0.6, 50, leaf], [-1.75, -0.4, 0.9, 0.5, 44, gold],
      [2.6, -1.6, 1.25, 0.5, 44, leaf], [3.4, -1.6, 1.95, 0.65, 60, gold], [4.4, -1.6, 2.6, 0.8, 74, red], [5.3, -1.5, 2.9, 0.7, 60, leaf], [3.6, -0.5, 0.95, 0.5, 44, rose], [4.7, -0.4, 1.35, 0.65, 54, gold],
    ];
    kit.herbs((f) => beds.forEach(([x, z, h, w, n, dye], i) => f.rotala(2300 + i * 17, kit.bed, x, z, h, w, n, false, dye, 1.35)));
    const rock = kit.rock({ ...looks.dragon, film: [film[0], 0.25] }, (r) => r.shards([[-0.75, -0.2, 0.55, 0.6, 0.42, 0.3, 0.1, -0.1], [-1.2, 0.35, 0.45, 0.42, 0.33, 0.2, 0.1, -0.1], [2.65, -0.3, 0.34, 0.5, 0.36, -0.2, -0.1, 0.1], [3.05, 0.4, 0.2, 0.28, 0.22, -0.2, -0.1, 0.1], [-2.1, 0.75, 0.34, 0.36, 0.28, 0.2, 0, -0.1]]));
    kit.moss({ rock }, { moss: 0.4, liverwort: 0.6, top: 0 });
    clumps(kit, 'wendtii', 560, [[-2.35, 0.1, 0.85, 18], [-4.0, 0.25, 0.95, 20], [3.3, 0.05, 0.75, 16], [5.2, 0.2, 0.85, 18]]);
    clumps(kit, 'trident', 580, [[-1.5, 0.15, 0.6, 14], [2.75, 0.2, 0.55, 14]]);
    clumps(kit, 'nana', 520, [[-3.0, 0.45, 0.4, 20], [-4.4, 0.6, 0.44, 22], [3.9, 0.45, 0.4, 20], [5.0, 0.6, 0.4, 20]]);
  },
};
