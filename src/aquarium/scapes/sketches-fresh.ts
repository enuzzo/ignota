import { Vector3 } from 'three/webgpu';
import { cos, noise, sin, step } from '../nature/field';
import type { Stone } from '../nature/stone';
import type { Limb } from '../nature/wood';
import type { Kit, Scape } from './kit';
import { land, lit, looks, path, waters } from './places';

const moss: [[number, number, number], number] = [[0.06, 0.13, 0.025], 0.42];
/** A row of clumps standing on whatever is there. */
const on = (kit: Kit, spots: [number, number, number, number][]) => spots.map(([x, z, size, count]) => [x, kit.height(x, z), z, size, count] as [number, number, number, number, number]);

const gorge = path((z) => 1.45 + 0.35 * sin(z * 1.2) - 0.1 * z, 0.16, 1.35);
const keikoku: Scape = {
  id: 'keikoku', name: 'Keikoku', kind: 'fresh', water: lit(waters.mist, [1.6, 0.9, 1.1, 2.6, [0.5, 0.52, 0.45]]),
  bed: land([[-3.4, -0.6, 0.9, 2.6, 2], [4.5, -0.7, 0.7, 1.8, 2]], { edge: gorge }), floor: { edge: gorge },
  lawn: { grass: (x, z) => step(0.05, 0.4, gorge(x, z)) * step(-1, 0.4, z), length: 0.7, coin: () => 0.35 },
  people: { danio: 22, honey: 6 },
  build(kit) {
    const left: Stone[] = [[-4.9, -1.1, 3.55, 1.25, 0.9, 0.5, 0.12, -0.1], [-3.3, -0.8, 3.15, 1.05, 0.85, 0.55, 0.16, -0.12], [-2.0, -0.5, 2.35, 0.8, 0.75, 0.5, 0.1, -0.1], [-1.0, -0.1, 1.75, 0.62, 0.6, 0.4, 0.14, -0.14], [-3.9, 0.5, 1.5, 0.75, 0.5, 0.45, 0.1, -0.1], [-0.25, 0.45, 0.7, 0.42, 0.4, 0.2, 0.2, -0.1], [-2.3, 0.8, 0.8, 0.5, 0.4, 0.3, 0.1, -0.1]];
    const right: Stone[] = [[5.1, -1.1, 3.45, 1.1, 0.9, -0.42, -0.12, 0.1], [3.85, -0.7, 2.7, 0.85, 0.8, -0.4, -0.16, 0.12], [3.0, -0.1, 1.6, 0.52, 0.55, -0.3, -0.12, 0.12], [4.6, 0.6, 1.3, 0.62, 0.5, -0.3, -0.1, 0.1], [2.75, 0.7, 0.55, 0.36, 0.34, -0.2, -0.2, 0.1]];
    const rock = kit.rock({ ...looks.slate, film: moss }, (r) => r.shards([...left, ...right]));
    kit.moss({ rock }, { moss: 0.7, liverwort: 0.8, top: 1.2, back: -1.6 });
    kit.herbs((f) => {
      on(kit, [[-1.55, 0.3, 0.75, 16], [-2.75, 0.55, 0.9, 18], [3.45, 0.45, 0.8, 16], [-4.6, 0.75, 0.8, 16]]).forEach((c, i) => f.rosette('trident', 30 + i, c));
      on(kit, [[-0.65, 0.65, 0.32, 16], [-3.1, 1.05, 0.36, 18], [3.2, 0.95, 0.3, 16], [4.2, 1.1, 0.36, 18]]).forEach((c, i) => f.rosette('nana', 60 + i, c));
    });
  },
};

const brook = path((z) => -1.75 + 0.55 * sin(z * 1.3 + 0.4) + 0.15 * z, 0.18, 1.6);
const nebari: Scape = {
  id: 'nebari', name: 'Nebari', kind: 'fresh', water: lit(waters.green, [-2.2, 0.5, 1.5, 2.2, [0.3, 0.36, 0.16]]),
  bed: land([[2.6, -0.7, 0.75, 2.6, 1.9], [-4.9, -0.9, 0.5, 1.6, 1.7]], { edge: brook }), floor: { edge: brook, tint: [1.02, 0.95, 0.8] },
  lawn: { grass: (x, z) => 0.8 * step(0.05, 0.5, brook(x, z)) * step(-0.8, 0.5, z), length: 0.8, coin: () => 0.5 },
  people: { cardinal: 34, angel: 3, hatchet: 9, bristle: 3 },
  build(kit) {
    const y = (x: number, z: number) => kit.bed(x, z) - 0.12;
    const limbs: Limb[] = [
      [[2.25, -1.5, -0.8, 1.35], [2.3, -0.6, -0.9, 0.98], [2.4, 0.5, -1, 0.74], [2.6, 1.6, -1.05, 0.66], [2.65, 2.75, -1.1, 0.72]],
      [[2.0, 0.5, -0.5, 0.5], [0.9, -0.3, -0.25, 0.42], [-0.3, -1.1, 0.0, 0.3], [-1.6, -1.55, 0.25, 0.2], [-2.9, -1.9, 0.5, 0.12], [-3.9, y(-3.9, 0.7), 0.7, 0.05]],
      [[2.0, -0.4, -0.3, 0.45], [1.1, -1.1, 0.3, 0.34], [0.1, -1.75, 0.8, 0.22], [-0.7, y(-0.7, 1.2), 1.2, 0.08]],
      [[2.8, 0.2, -0.5, 0.48], [3.7, -0.6, -0.1, 0.38], [4.6, -1.3, 0.3, 0.26], [5.5, y(5.5, 0.6), 0.6, 0.12]],
      [[2.5, -0.5, -0.2, 0.42], [2.9, -1.2, 0.5, 0.3], [3.2, -1.7, 1.1, 0.2], [3.5, y(3.5, 1.6), 1.6, 0.08]],
      [[1.9, 1.2, -1.0, 0.4], [0.4, 0.75, -1.2, 0.3], [-1.4, 0.35, -1.4, 0.22], [-3.2, -0.35, -1.5, 0.17], [-4.7, y(-4.7, -1.4), -1.4, 0.12]],
    ];
    const wood = kit.wood({ limbs, twigs: 0.35, key: 911 });
    kit.moss({ wood }, { moss: 0.8, top: 1.4, back: -1.6 });
    kit.rock({ ...looks.cobble, film: moss }, (r) => r.pebbles([[-0.5, 0.95, 0.3, 0.2, 0.26, 0, 0.05], [0.2, 1.4, 0.2, 0.13, 0.18, 0, 0], [-3.9, 0.95, 0.34, 0.22, 0.28, 0, 0.05], [-3.4, 1.3, 0.18, 0.12, 0.15, 0, 0], [4.3, 1.1, 0.3, 0.2, 0.25, 0, 0]]));
    kit.herbs((f) => {
      on(kit, [[1.4, 0.35, 0.95, 20], [3.3, 0.35, 1.05, 22], [0.35, 0.2, 0.7, 16], [4.4, 0.55, 0.85, 18]]).forEach((c, i) => f.rosette('trident', 130 + i, c));
      on(kit, [[1.0, 1.05, 0.4, 20], [2.3, 1.0, 0.46, 22], [4.9, 1.0, 0.42, 20], [-4.6, 0.5, 0.42, 20]]).forEach((c, i) => f.rosette('nana', 160 + i, c));
      on(kit, [[-5.1, 0.1, 0.9, 18], [5.4, 0.2, 0.9, 18]]).forEach((c, i) => f.rosette('wendtii', 190 + i, c));
    });
  },
};

const basin = path((z) => 0.9 + 0.2 * z, 2.6, 4.4);
const izumi: Scape = {
  id: 'izumi', name: 'Izumi', kind: 'fresh', water: lit(waters.spring, [1.5, 1.6, 1.9, 2.2, [0.35, 0.6, 0.55]]),
  bed: land([[-5.2, -0.8, 0.7, 1.7, 2], [5.6, -1.2, 0.5, 1.2, 1.6]], { edge: basin, rise: 0.7 }), floor: { edge: basin, tint: [1.5, 1.6, 1.62] },
  people: { sword: 9, platy: 12, molly: 7 },
  build(kit) {
    kit.rock({ ...looks.limestone, film: [[0.12, 0.2, 0.06], 0.3] }, (r) => {
      r.shards([[-5.0, -1.0, 3.6, 1.3, 1.1, 0.25, 0.1, -0.1], [-3.6, -0.7, 2.1, 0.95, 0.8, 0.3, 0.16, -0.14], [-4.3, 0.5, 1.3, 0.85, 0.6, 0.2, 0.1, -0.1], [-2.5, -0.1, 0.95, 0.62, 0.5, 0.22, 0.1, -0.1], [5.4, -1.2, 1.5, 0.9, 0.8, -0.25, -0.1, 0.1], [4.5, -0.5, 0.7, 0.55, 0.45, -0.2, -0.1, 0.1], [-1.6, 0.4, 0.36, 0.34, 0.3, 0.1, 0, 0]]);
    });
    kit.rock({ ...looks.limestone, film: [[0.12, 0.2, 0.06], 0.2] }, (r) => r.blobs([[-4.3, 1.92, -1.15, 1.75, 0.42, 1.1], [-2.35, 2.05, -1.35, 1.25, 0.28, 0.9], [5.15, 2.05, -1.4, 0.85, 0.3, 0.85]], 0.7), true, 5200);
    kit.blades((b) => {
      for (let i = 0; i < 46; i++) {
        const r = (k: number) => b.random(900 + i, k), x = -5.4 + 5.2 * r(0) ** 1.4 + (i > 40 ? 9.7 : 0), z = -1.7 + 1.9 * r(1), length = (0.9 + 2.7 * r(2) ** 1.6) * (x > 2 ? 0.6 : 1.1 - 0.12 * (x + 5));
        const from = new Vector3(x, 1.95, z), points = Array.from({ length: 19 }, (_, j) => new Vector3(x + 0.16 * noise(j * 0.31 + i * 7, i) * (j / 5), 1.95 - (length * j) / 18, z + 0.12 * noise(i, j * 0.3 + i * 3) * (j / 5)));
        b.cord(points, (t) => 0.03 * (1 - 0.75 * t) * (0.6 + r(3)), () => [0.26, 0.15, 0.07], 0.25, 5, from);
        // Fine rootlets make each root a brush at its end.
        for (let j = 0; j < 7; j++) {
          const at = points[8 + j], a = 6.28 * b.random(i * 9 + j, 40), l = 0.2 + 0.3 * b.random(i * 9 + j, 41);
          b.cord(Array.from({ length: 6 }, (_, k) => new Vector3(at.x + cos(a) * l * 0.4 * (k / 5) ** 0.6, at.y - (l * k) / 5, at.z + sin(a) * l * 0.4 * (k / 5) ** 0.6)), (t) => 0.008 * (1 - 0.6 * t), () => [0.38, 0.24, 0.12], 0.35, 3, from);
        }
      }
    });
    kit.herbs((f) => on(kit, [[-3.2, 0.55, 0.85, 14], [-4.9, 1.0, 0.95, 16], [5.0, 0.2, 0.7, 12], [-2.1, 0.75, 0.5, 11]]).forEach((c, i) => f.rosette('sword', 230 + i, c)));
  },
};

const suiren: Scape = {
  id: 'suiren', name: 'Suiren', kind: 'fresh', water: lit(waters.green, [-0.9, 1.9, 2.8, 1.5, [0.34, 0.42, 0.24]]),
  bed: land([[2.7, -0.5, 0.5, 2.2, 1.7], [-3.9, -0.7, 0.35, 1.9, 1.7]], { rise: 0.9 }),
  lawn: { grass: (_x, z) => 0.9 * step(-1.2, 0.2, z), length: 0.75, coin: (x) => 0.25 + 0.3 * step(0, 3, x) },
  people: { honey: 8, danio: 16, galaxy: 18 },
  build(kit) {
    kit.blades((b) => {
      const red: [number, number, number] = [0.33, 0.045, 0.04], rust: [number, number, number] = [0.5, 0.15, 0.07], leaf: [number, number, number] = [0.13, 0.27, 0.05], pale: [number, number, number] = [0.32, 0.46, 0.12];
      // The green lily climbs to the surface, off centre to the right.
      for (let i = 0; i < 15; i++) {
        const r = (k: number) => b.random(300 + i, k), foot = new Vector3(2.5 + 0.3 * (r(0) - 0.5), kit.bed(2.5, -0.5), -0.5 + 0.3 * (r(1) - 0.5)), a = i * 2.4;
        const to = new Vector3(2.4 + (0.6 + 2.6 * r(2)) * cos(a), i < 9 ? 2.4 - 0.25 * r(3) : 0.2 + 1.5 * r(3), -0.4 + 1.6 * r(4) * sin(a));
        b.pad(foot, to, 0.42 + 0.3 * r(5), i < 9 ? 0.5 : 0.75, 0.5 * (r(6) - 0.5), leaf, pale, [0.2, 0.2, 0.07]);
      }
      // The red lotus stays low: the focal point.
      for (let i = 0; i < 17; i++) {
        const r = (k: number) => b.random(400 + i, k), foot = new Vector3(-2.3, kit.bed(-2.3, 0), 0), a = i * 2.4, h = 0.35 + 1.55 * r(2);
        b.pad(foot, new Vector3(-2.3 + (0.35 + 1.15 * r(3)) * cos(a), foot.y + h, 0.1 + 0.9 * r(3) * sin(a)), 0.26 + 0.2 * r(5), 0.85, 0.7 * (r(6) - 0.5), red, rust, [0.3, 0.08, 0.05]);
      }
    });
    kit.herbs((f) => {
      on(kit, [[-0.6, 0.7, 0.4, 18], [3.9, 0.7, 0.45, 20], [1.5, 0.9, 0.36, 18]]).forEach((c, i) => f.rosette('nana', 260 + i, c));
      on(kit, [[4.9, 0.1, 0.95, 18], [-4.9, 0.0, 0.95, 18], [-4.1, 0.6, 0.6, 14]]).forEach((c, i) => f.rosette('wendtii', 280 + i, c));
    });
  },
};

export const fresh: Scape[] = [keikoku, nebari, izumi, suiren];
