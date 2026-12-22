import { Vector3 } from 'three/webgpu';
import { cos, noise, sin } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, looks, path, waters } from '../places';
import { on } from '../plant';

const basin = path((z) => 0.9 + 0.2 * z, 2.6, 4.4);
export const scape: Scape = {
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
