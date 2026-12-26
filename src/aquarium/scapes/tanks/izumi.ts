import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../../genome/hash';
import { PI, cos, max, min, noise, sin, step } from '../../nature/field';
import type { Limb } from '../../nature/wood';
import { across, rubble, sown } from '../joints';
import type { Scape } from '../kit';
import { land, lit, looks, path, waters } from '../places';
import { film, on } from '../plant';

const basin = path((z) => 1.7 + 0.35 * z, 1.9, 3.5);
/** The roof of the cavern: how far forward its lip stands, and how high its ceiling is there. */
const lip = (x: number) => -2.45 + 3.0 * step(1.3, -4.6, x) + 0.55 * noise(x * 0.95, 3) + 0.22 * noise(x * 2.7, 9);
const ceiling = (x: number) => 1.42 + 0.45 * step(-3.6, 0.6, x) + 0.34 * noise(x * 1.15, 21) + 0.13 * noise(x * 3.1, 5);
/** The underside of the vault at a point. It hangs lower towards the wall. */
const roof = (x: number, z: number) => ceiling(x) - 0.5 * (1 - min(1, max(0, (z + 2.05) / (max(-2.7, lip(x)) + 1.93)))) ** 1.6;
/** The tree that stood over the hole came down across it, and lies between the lip of the vault and the bank. */
const trunk: Limb = [[-1.35, 2.42, -1.75, 0.33], [-0.3, 2.3, -1.5, 0.33], [0.75, 2.14, -1.2, 0.31], [1.6, 2.08, -1.05, 0.29], [2.8, 2.16, -1.05, 0.23], [3.9, 2.3, -1.2, 0.18], [4.9, 2.42, -1.4, 0.14], [5.95, 2.5, -1.6, 0.1]];
const chalk = { ...looks.limestone, dark: [0.25, 0.235, 0.19] as [number, number, number], pale: [0.68, 0.64, 0.53] as [number, number, number] };

export const scape: Scape = {
  id: 'izumi', name: 'Izumi', kind: 'fresh', water: lit(waters.spring, [1.7, 1.6, 1.9, 2.2, [0.42, 0.7, 0.64]]),
  bed: land([[-4.6, -1.0, 0.75, 2.2, 1.9], [-1.4, -1.3, 0.5, 1.5, 1.2], [5.6, -1.2, 0.6, 1.3, 1.6]], { edge: basin, rise: 0.7 }), floor: { edge: basin, tint: [1.42, 1.5, 1.5] },
  people: { sword: 9, platy: 12, molly: 7 },
  look: -2.2,
  build(kit) {
    // One vault, undercut from the left wall to where the roof fell in. Its wall, its ceiling and its lip are the same rock.
    kit.rock({ ...chalk, film: [[0.1, 0.17, 0.06], 0.26] }, (r) => {
      r.sheet(200, 122, (s, t, at) => {
        const y0 = -2.62 + 5.2 * t, end = -0.1 + 0.1 * step(0.6, 2.4, y0) + 0.75 * step(-1.0, -2.5, y0) + 0.4 * noise(y0 * 1.1, 14), x = -6 + (6 + end) * s;
        const z = max(-2.7, lip(x)), top = ceiling(x), rear = -2.05 + 0.3 * noise(x * 0.8, 31) - 0.3 * s ** 4;
        // Up the wall, out along the ceiling, round the lip, up to the light, and back under the bank.
        if (t < 0.4) { const k = t / 0.4; at.set(x, -2.62 + (top - 0.5 + 2.62) * k, rear + 0.5 * (1 - k) ** 3 * (1 - s)); }
        else if (t < 0.72) { const k = (t - 0.4) / 0.32; at.set(x, top - 0.5 * (1 - k) ** 2, rear + (z - 0.12 - rear) * (1 - (1 - k) ** 1.25)); }
        else if (t < 0.9) { const a = ((t - 0.72) / 0.18) * PI * 0.5; at.set(x, top + (2.75 - top) * (1 - cos(a)) ** 0.8, z - 0.12 + 0.3 * sin(a) - 0.25 * (1 - cos(a))); }
        else at.set(x, 2.75, z - 0.07 - (z + 2.55) * ((t - 0.9) / 0.1) ** 1.5);
      }, 0.17);
      // Stone that dripped from the ceiling while the cave was dry.
      for (let i = 0; i < 22; i++) {
        const q = (k: number) => unitAt(5230 + i, k), x = -5.4 + 5.3 * q(0), z = -1.9 + (lip(x) + 1.4) * q(1);
        if (z < -2.1) continue;
        const long = 0.22 + 0.85 * q(2) ** 2.4, r0 = 0.07 + 0.13 * long, y = ceiling(x) + 0.12;
        r.sweep([[x, y + 0.4, z, r0 * 1.9], [x, y, z, r0 * 1.7], [x + 0.02, y - 0.3 * long, z, r0], [x, y - 0.7 * long, z + 0.02, r0 * 0.6], [x + 0.03, y - long, z, r0 * 0.16]], { sides: 12, density: 15, rough: 0.5, flat: 1 });
      }
    }, true, 5200);
    kit.rock({ ...chalk, film: [[0.1, 0.17, 0.06], 0.34] }, (r) => {
      // What fell in: the largest pieces lie where they landed, the rest rolled towards the pool.
      r.shards([[-5.35, 0.15, 2.5, 1.1, 1.0, 0.2, 0.1, -0.1], [-4.4, 1.1, 0.85, 0.7, 0.55, 0.3, 0.3, -0.2], [-1.75, -0.75, 1.55, 0.95, 0.75, 0.55, 0.24, -0.24], [-2.75, -0.15, 0.95, 0.72, 0.6, -0.3, -0.2, 0.14], [-0.75, -0.2, 0.72, 0.6, 0.5, 0.5, 0.1, -0.2], [-1.6, 0.5, 0.42, 0.42, 0.34, 0.3, 0.4, 0.1], [0.15, -0.85, 0.5, 0.45, 0.4, 0.4, 0, -0.1],
        [5.55, -1.45, 3.1, 0.95, 0.8, -0.35, -0.1, 0.1], [4.7, -0.75, 1.0, 0.62, 0.5, -0.4, -0.1, 0.1], [4.25, -0.05, 0.4, 0.36, 0.3, -0.3, 0.3, 0.1]]);
      r.scree([[-1.2, 0.1, 1.5, 22], [-3.2, 0.7, 1.0, 9], [4.7, -0.3, 0.9, 12]], 5290);
    }, false, 5260);
    const foot = kit.seam(0.75), close = kit.seam(0.3);
    kit.rock({ ...chalk, film }, (r) => r.pebbles(rubble(120, 5310, (x, z) => 0.85 * close(x, z) + 0.22 * foot(x, z), 0.15)), false, 5320);

    // Whatever hangs in this tank hangs from something: the vault, or this trunk.
    kit.wood({ twigs: 0, bark: 0.6, hanging: true, key: 5400, tone: [0.6, 0.5, 0.4], limbs: [trunk,
      [[1.75, 2.06, -1.0, 0.13], [2.05, 1.86, -0.62, 0.1], [2.5, 1.72, -0.3, 0.06], [2.85, 1.7, -0.12, 0.015]],
      [[3.3, 2.2, -1.1, 0.1], [3.65, 2.0, -1.45, 0.075], [4.2, 1.78, -1.7, 0.045], [4.6, 1.74, -1.8, 0.012]]] });
    kit.blades((b) => {
      const skein = (x: number, y: number, z: number, length: number, strands: number, thick: number, key: number, spread = 1, way = 0.34) => {
        for (let i = 0; i < strands; i++) {
          const q = (n: number) => b.random(key * 16 + i, n), a = 6.283 * q(0), own = (0.03 + 0.07 * q(1)) * spread, l = length * (spread < 1 ? 1 : 0.55 + 0.45 * q(2)), from = new Vector3(x + own * cos(a), y, z + own * sin(a));
          const points = Array.from({ length: 41 }, (_, j) => {
            const t = j / 40, down = l * t, loose = own * (1 - 0.4 * sin(3 * t) + (spread < 1 ? 0 : 0.9 * t * t)), turn = a + (spread < 1 ? 5 : 1.6) * t;
            // A root that found the ground spreads over it.
            const land = spread < 1 ? step(0.9, 1, t) * 0.34 : 0;
            return new Vector3(x + way * t * noise(down * 0.9 + key * 7, key) + (loose + land) * cos(turn) + 0.045 * noise(down * 3.1 + i * 5, key + i), y - down, z + 0.22 * t * noise(key, down * 0.9 + key * 3) + (loose + land) * sin(turn) + 0.045 * noise(i + key, down * 3.3 + i * 9));
          });
          const tone = q(3), colour: [number, number, number] = [0.17 + 0.1 * tone, 0.095 + 0.07 * tone, 0.045 + 0.045 * tone], r0 = thick * (0.45 + 0.9 * q(4) ** 2);
          b.cord(points, (t) => r0 * (1 - (spread < 1 ? 0.3 : 0.72) * t), () => colour, spread < 1 ? 0.02 : 0.1 * l, thick > 0.03 ? 7 : 5, from);
          for (let j = 0; j < 8; j++) {
            const f = (n: number) => b.random(key * 99 + i * 9 + j, n), at = points[Math.floor(8 + 30 * f(40))], w = 6.283 * f(41), h = 0.07 + 0.18 * f(42);
            b.cord(Array.from({ length: 6 }, (_, n) => new Vector3(at.x + cos(w) * h * 0.6 * sin(n * 0.3), max(at.y - h * (n / 5) ** 1.4, kit.height(at.x, at.z)), at.z + sin(w) * h * 0.6 * sin(n * 0.3))), (t) => 0.0045 * (1 - 0.6 * t), () => [0.42, 0.27, 0.15], 0.08, 3, at);
          }
        }
      };
      // It still drinks: one root reached the floor, the others are on their way.
      const [rx, ry, rz] = across(trunk, 1.35);
      skein(rx, ry, rz, ry + 0.02 - kit.bed(rx, rz), 7, 0.062, 41, 0.9, 0.5);
      skein(rx + 0.18, ry, rz - 0.1, 2.3, 5, 0.03, 42);
      for (let k = 0; k < 9; k++) {
        const r = (n: number) => b.random(960 + k, n), [x, y, z, girth] = across(trunk, 0.2 + 4.9 * ((k + 0.8 * r(0)) / 9));
        skein(x, y - 0.4 * girth, z + 0.5 * girth * (r(1) - 0.3), 0.35 + 1.5 * r(2) ** 2, 2 + Math.floor(3 * r(3)), 0.017, 70 + k);
      }
      for (let k = 0; k < 17; k++) {
        const r = (n: number) => b.random(900 + k, n), x = -5.2 + 4.5 * ((k + 0.7 * r(0)) / 17) ** 0.85;
        // Where the vault is over it: behind the lip the stone does not follow its plan to the finger.
        let z = max(-2.2, lip(x) - 0.17 - 0.5 * r(1)), top = kit.hold.above(new Vector3(x, roof(x, z) - 0.6, z), 1.7);
        while (top === undefined && z > -2.1) (z -= 0.12), (top = kit.hold.above(new Vector3(x, roof(x, z) - 0.6, z), 1.7));
        if (top === undefined) continue;
        skein(x, top + 0.13, z, (0.5 + 2.3 * r(2) ** 2) * step(-6.5, -1, x) + 0.25, 3 + Math.floor(4 * r(3)), 0.02, k + 1);
      }
      // What the wind drops through the hole lies under it.
      b.litter(420, (i) => { const x = -5.6 + 11.2 * b.random(i, 60), z = -2.2 + 4.3 * b.random(i, 61); return b.random(i, 62) < 0.5 * foot(x, z) + 0.02 ? [x, z] : undefined; }, 0.2, [[0.24, 0.13, 0.05], [0.36, 0.22, 0.08], [0.14, 0.075, 0.03]]);
    });
    kit.herbs((f) => {
      on(kit, [[-3.35, 0.95, 0.95, 15], [-4.95, 1.55, 0.7, 13], [-0.35, 0.35, 0.72, 13], [3.85, -0.35, 0.66, 12], [5.2, 0.15, 0.85, 14]]).forEach((c, i) => f.rosette('sword', 230 + i, c));
      sown(13, 5340, (x, z) => 0.9 * close(x, z) * step(1.5, 0.6, z)).forEach(([x, z, a], i) => f.rosette('nana', 260 + i, [x, kit.bed(x, z), z, 0.2 + 0.16 * a, 12]));
    });
    kit.lawn = { grass: (x, z) => max(0.95 * step(0.25, 0.75, foot(x, z)), 0.9 * step(0.12, 0.6, basin(x, z))) * step(-2.0, -1.0, z), length: 0.6, coin: () => 0.4 };
  },
};
