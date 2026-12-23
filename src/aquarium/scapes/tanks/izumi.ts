import { Vector3 } from 'three/webgpu';
import { cos, noise, sin, sqrt, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, looks, path, waters } from '../places';
import { on } from '../plant';

const basin = path((z) => 0.9 + 0.2 * z, 2.6, 4.4);
/** The slabs that make the roof: centre and half sizes. */
type Slab = [number, number, number, number, number, number];
const roof: Slab[] = [[-4.3, 1.92, -1.15, 1.75, 0.42, 1.1], [-2.35, 2.05, -1.35, 1.25, 0.28, 0.9], [5.25, 1.95, -1.4, 1.0, 0.42, 0.9]];
/** The nearest place where a root can come out of the roof: well inside the edge of a slab, never in open water. */
function rooted(x: number, z: number): [number, number] {
  const reach = ([X, , Z, w, , d]: Slab) => sqrt(((x - X) / w) ** 2 + ((z - Z) / d) ** 2);
  const slab = roof.reduce((a, b) => (reach(b) < reach(a) ? b : a)), k = 0.66 / Math.max(0.66, reach(slab));
  return [slab[0] + (x - slab[0]) * k, slab[2] + (z - slab[2]) * k];
}
export const scape: Scape = {
  id: 'izumi', name: 'Izumi', kind: 'fresh', water: lit(waters.spring, [1.5, 1.6, 1.9, 2.2, [0.35, 0.6, 0.55]]),
  bed: land([[-5.2, -0.8, 0.7, 1.7, 2], [5.6, -1.2, 0.5, 1.2, 1.6]], { edge: basin, rise: 0.7 }), floor: { edge: basin, tint: [1.5, 1.6, 1.62] },
  lawn: { grass: (x, z) => 0.92 * step(0.1, 0.5, basin(x, z)) * step(-1.9, -0.6, z), length: 0.62, coin: () => 0.45 },
  people: { sword: 9, platy: 12, molly: 7 },
  look: -2.2,
  build(kit) {
    kit.rock({ ...looks.limestone, film: [[0.12, 0.2, 0.06], 0.3] }, (r) => {
      r.shards([[-5.0, -1.0, 3.6, 1.3, 1.1, 0.25, 0.1, -0.1], [-3.6, -0.7, 2.1, 0.95, 0.8, 0.3, 0.16, -0.14], [-4.3, 0.5, 1.3, 0.85, 0.6, 0.2, 0.1, -0.1], [-2.5, -0.1, 0.95, 0.62, 0.5, 0.22, 0.1, -0.1], [5.4, -1.3, 2.7, 0.95, 0.8, -0.25, -0.1, 0.1], [4.5, -0.5, 0.7, 0.55, 0.45, -0.2, -0.1, 0.1], [-1.6, 0.4, 0.36, 0.34, 0.3, 0.1, 0, 0]]);
    });
    kit.rock({ ...looks.limestone, film: [[0.12, 0.2, 0.06], 0.2] }, (r) => r.blobs([...roof, [5.7, 1.1, -1.7, 0.62, 1.25, 0.7]], 0.7), true, 5200);
    kit.blades((b) => {
      // Roots come down from the roof in skeins, longest over the open pool, and fray at the end.
      for (let k = 0; k < 24; k++) {
        const r = (n: number) => b.random(900 + k, n), right = k > 20, [x, z] = rooted(right ? 4.6 + 1.0 * r(0) : -5.3 + 4.7 * r(0), -1.8 + 2.0 * r(1)), length = (0.7 + 2.9 * r(2) ** 1.5) * (right ? 0.6 : 1.12 - 0.12 * (x + 5)), strands = 4 + Math.floor(5 * r(3));
        for (let i = 0; i < strands; i++) {
          const q = (n: number) => b.random(2000 + k * 16 + i, n), a = 6.283 * q(0), own = 0.05 + 0.1 * q(1), l = length * (0.55 + 0.45 * q(2)), from = new Vector3(x + own * cos(a), 1.98, z + own * sin(a));
          const points = Array.from({ length: 37 }, (_, j) => { const t = j / 36, y = l * t, loose = own * (1 - 0.5 * sin(3 * t) + 0.9 * t * t); return new Vector3(x + 0.34 * t * noise(y * 0.9 + k * 7, k) + loose * cos(a + 1.6 * t) + 0.05 * noise(y * 3.1 + i * 5, k + i), 1.98 - y, z + 0.26 * t * noise(k, y * 0.9 + k * 3) + loose * sin(a + 1.6 * t) + 0.05 * noise(i + k, y * 3.3 + i * 9)); });
          const tone = q(3), colour: [number, number, number] = [0.2 + 0.12 * tone, 0.1 + 0.08 * tone, 0.045 + 0.05 * tone];
          b.cord(points, (t) => (0.008 + 0.016 * q(4) ** 2) * (1 - 0.72 * t), () => colour, 0.25 * l * 0.4, 5, from);
          for (let j = 0; j < 9; j++) {
            const at = points[Math.floor(8 + 28 * b.random(k * 99 + i * 9 + j, 40))], way = 6.283 * b.random(k * 99 + i * 9 + j, 41), h = 0.07 + 0.16 * b.random(k * 99 + i * 9 + j, 42);
            b.cord(Array.from({ length: 6 }, (_, n) => new Vector3(at.x + cos(way) * h * 0.6 * sin(n * 0.3), at.y - h * (n / 5) ** 1.4, at.z + sin(way) * h * 0.6 * sin(n * 0.3))), (t) => 0.0042 * (1 - 0.6 * t), () => [0.42, 0.27, 0.15], 0.1, 3, at);
          }
        }
      }
    });
    kit.herbs((f) => on(kit, [[-3.2, 0.55, 0.85, 14], [-4.9, 1.0, 0.95, 16], [5.0, 0.2, 0.7, 12], [-2.1, 0.75, 0.5, 11]]).forEach((c, i) => f.rosette('sword', 230 + i, c)));
  },
};
