import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../../genome/hash';
import { PI, cos, noise, sin, step } from '../../nature/field';
import { cushions, rubble } from '../joints';
import type { Look } from '../rock';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';

const eye = [1.45, 0.35] as const;
/** The three rings of the cave: half width, half height and girth of each. */
const rings = [[-1.75, 3.1, 2.35, 0.95], [-0.7, 4.35, 2.9, 1.15], [0.3, 5.75, 3.2, 1.4]] as const;
/** How far out of the door a point of the picture lies: 1 at the lip of the first ring. */
const away = (x: number, y: number) => Math.hypot((x - eye[0]) / 2.3, (y - eye[1]) / 1.6);

export const scape: Scape = {
  id: 'spelunca', name: 'Spelunca', kind: 'sea', water: lit(seas.cave, [1.5, 0.75, 1.7, 1.6, [0.05, 0.62, 1.05]]),
  bed: land([[-4.4, 0, 0.5, 1.8, 2], [5.3, 0, 0.45, 1.4, 2]], { rise: 0.6 }), floor: { ...sand, tint: [0.9, 0.95, 1] },
  people: { anthias: 26, cleaner: 3, fire: 4 },
  look: 1.4,
  build(kit) {
    // Life thins out with the light: the lips by the door are covered, the walls after them half, and what is nearest to us is bare black stone.
    const skins: Look[] = [
      { dark: [0.05, 0.03, 0.035], pale: [0.2, 0.13, 0.12], relief: 'scallop', scale: 0.72, bump: 3, torch: 1.3, mantle: [[0.4, 0.1, 0.035], [0.42, 0.27, 0.1], [0.26, 0.05, 0.1]] },
      { dark: [0.03, 0.021, 0.027], pale: [0.12, 0.08, 0.085], relief: 'scallop', scale: 0.66, bump: 3.1, torch: 1.4, mantle: [[0.2, 0.055, 0.035], [0.13, 0.095, 0.07], [0.12, 0.028, 0.055]] },
      { dark: [0.018, 0.017, 0.024], pale: [0.05, 0.043, 0.053], relief: 'scallop', scale: 0.6, bump: 3.4, torch: 1.45 },
    ];
    rings.forEach(([z, w, h, r], k) => kit.rock(skins[k], (rock) => rock.sweep(Array.from({ length: 19 }, (_, i) => {
      const a = (i / 19) * 2 * PI, key = 5300 + 20 * k, q = 1 + 0.2 * noise(key + 1.7 * cos(a), 1.7 * sin(a));
      // Overhead an arch, underfoot nothing: the sand runs from us to the door.
      return [eye[0] + w * q * cos(a) - 0.25 * (z + 2), eye[1] + h * q * sin(a) * (sin(a) < 0 ? [1.42, 1.5, 1.5][k] : 1), z, r * (0.86 + 0.42 * unitAt(key, i))] as [number, number, number, number];
    }), { closed: true, rough: 0.95, flat: 0.9, density: 24, sides: 64 }), true, 5300 + 20 * k));
    kit.rock(skins[2], (r) => r.blobs([[-5.4, -1.9, 0.5, 1.2, 1.0, 1.05], [-5.6, 1.6, 0.4, 0.9, 1.2, 1.1], [5.7, -1.8, 0.5, 0.9, 1.1, 1.05], [5.8, 1.6, 0.4, 0.7, 1.2, 1.1]]), true, 5360);
    // The roof has been coming down for a long time. Its pieces lead from our feet to the door.
    kit.rock({ ...looks.reef, dark: [0.045, 0.037, 0.042], pale: [0.19, 0.145, 0.145], torch: 1.2, crust: [[0.26, 0.08, 0.1], 0.35] }, (r) => {
      r.blobs([[-3.35, -2.15, 0.35, 1.05, 0.62, 0.8], [-2.1, -2.34, 0.95, 0.52, 0.32, 0.42], [-1.35, -2.36, 0.1, 0.42, 0.26, 0.36], [4.55, -2.15, 0.45, 0.85, 0.6, 0.7], [3.5, -2.36, 0.9, 0.42, 0.26, 0.36], [3.35, -0.55, -1.7, 1.0, 0.34, 0.55], [2.75, -0.75, -1.65, 0.62, 0.22, 0.4], [0.1, -2.3, -0.9, 0.36, 0.2, 0.3]]);
      r.scree([[-2.4, 0.7, 1.5, 20], [3.9, 0.7, 1.2, 14], [0.4, -0.8, 1.3, 9]], 5380);
    });
    const foot = kit.seam(0.6);
    kit.rock({ ...looks.reef, dark: [0.07, 0.06, 0.065], pale: [0.3, 0.25, 0.24], crust: [[0.3, 0.1, 0.13], 0.3] }, (r) => r.pebbles(rubble(110, 5390, (x, z) => 0.8 * foot(x, z) + 0.015, 0.13)), false, 5395);
    // Sponges fill what the corals leave free on the lips.
    const lips = (x: number, y: number) => step(2.05, 1.05, away(x, y)) * step(-0.3, 0.5, y + 1.7) * (0.35 + 0.65 * step(-0.1, 0.25, noise(x * 1.4, y * 1.4)));
    kit.rock({ dark: [0.3, 0.12, 0.03], pale: [0.72, 0.4, 0.12], relief: 'scallop', scale: 1.6, bump: 1.3, torch: 0.9 }, (r) => r.blobs(cushions(kit.facade, 34, 5410, lips, 0.13), 0.8), true, 5410);
    kit.rock({ dark: [0.26, 0.2, 0.17], pale: [0.66, 0.56, 0.47], relief: 'scallop', scale: 1.8, bump: 1.2, torch: 0.9 }, (r) => r.blobs(cushions(kit.facade, 24, 5430, lips, 0.1), 0.8), true, 5430);
    // Sun corals on the shaded lips. They need no light: they open in the dark, and burn against the blue.
    kit.polyps({ form: 'cup', tissue: '#8a2c06', polyp: '#f27a0c', tip: '#ffc23a', fill: 0.34 }, 5400, (c) => {
      // In crowds, thickest under the roof, where nothing settles on them.
      const crowds = [[0.75, 0.24, 9, 0], [1.3, 0.24, 12, 0], [1.95, 0.22, 11, 0], [2.55, 0.26, 10, 0], [3.3, 0.24, 7, 0], [1.6, 0.4, 8, 1], [2.6, 0.24, 7, 1], [0.35, 0.16, 4, 1], [3.75, 0.2, 4, 0]];
      crowds.forEach(([mid, wide, n, ring], g) => {
        for (let i = 0; i < n; i++) {
          const q = (k: number) => unitAt(5400 + g * 20 + i, k), a = mid + wide * (q(0) + q(1) - 1) * 1.5, out = q(5) ** 1.6;
          c.patch(eye[0] + ([2.2, 3.3][ring] + 0.75 * out) * cos(a), eye[1] + ([1.45, 1.85][ring] + 0.5 * out) * sin(a), (0.17 + 0.25 * q(2) ** 2) * (1.1 - 0.4 * out), 0.085 + 0.045 * q(3), { count: 38, dome: 0.55 });
        }
      });
    });
    kit.polyps({ form: 'cup', tissue: '#a88a10', polyp: '#e8c81c', tip: '#fff08a', fill: 0.3 }, 5450, (c) => {
      for (const [x, y, r] of [[-1.15, 0.7, 0.32], [-1.3, 0.2, 0.26], [-2.75, 1.05, 0.34], [-2.2, 1.45, 0.26], [4.55, 0.95, 0.32], [4.35, 1.4, 0.24], [0.2, 2.15, 0.3], [0.85, 2.2, 0.22]]) c.patch(x, y, r, 0.066, { count: 90, dome: 0.12 });
    });
    // Gorgonians cross the door as black lace, one great one and her young: the only things that enter the light.
    kit.polyps({ form: 'star', tissue: '#5a0e22', polyp: '#a82440', tip: '#ec7288', fill: 0.16 }, 5470, (c, rock) => {
      for (const [x, y, h, sx, sy, turn] of [[3.95, -1.05, 2.15, -0.5, 0.9, 0.25], [4.4, -0.2, 1.1, -0.7, 0.6, 0.5], [2.95, -1.5, 0.75, -0.2, 1, -0.3], [-1.05, 1.9, 1.35, 0.5, -0.85, -0.2], [-0.45, 2.1, 0.75, 0.25, -0.95, 0.3], [3.85, 1.95, 0.9, -0.35, -0.9, 0.4], [-1.35, -0.85, 0.7, 0.75, 0.6, -0.4]]) {
        const at = rock.at(x, y);
        if (at) c.fan(at.p.addScaledVector(at.n, -0.05), new Vector3(sx, sy, 0.2), h, turn);
      }
    });
  },
};
