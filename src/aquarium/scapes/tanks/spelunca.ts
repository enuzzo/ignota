import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../../genome/hash';
import { PI, cos, noise, sin } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';

export const scape: Scape = {
  id: 'spelunca', name: 'Spelunca', kind: 'sea', water: lit(seas.cave, [1.5, 0.75, 1.7, 1.6, [0.05, 0.62, 1.05]]),
  bed: land([[-4.4, 0, 0.5, 1.8, 2], [5.3, 0, 0.45, 1.4, 2]], { rise: 0.6 }), floor: { ...sand, tint: [0.9, 0.95, 1] },
  people: { anthias: 26, cleaner: 3, fire: 4 },
  look: 1.4,
  build(kit) {
    const eye = [1.45, 0.35];
    // The mouth of the cave: rings of rock, the nearer the wider, so that the walls recede to the door.
    const door = (z: number, w: number, h: number, r: number, key: number) => kit.rock({ dark: [0.03, 0.022, 0.028], pale: [0.14, 0.095, 0.1], relief: 'scallop', scale: 1.05, bump: 3, torch: 1.5, crust: [[0.12, 0.035, 0.06], 0.3] }, (rock) => rock.sweep(Array.from({ length: 15 }, (_, i) => { const a = (i / 15) * 2 * PI, q = 1 + 0.16 * noise(key + 1.3 * cos(a), 1.3 * sin(a)); return [eye[0] + w * q * cos(a) - 0.25 * (z + 2), eye[1] + h * q * sin(a), z, r * (1 + 0.3 * unitAt(key, i))] as [number, number, number, number]; }), { closed: true, rough: 0.9, flat: 0.9, density: 24, sides: 60 }), true, key);
    door(-1.75, 3.1, 2.35, 0.95, 5300);
    door(-0.7, 4.35, 2.9, 1.15, 5320);
    door(0.3, 5.75, 3.2, 1.4, 5340);
    kit.rock({ dark: [0.02, 0.016, 0.022], pale: [0.1, 0.07, 0.08], relief: 'scallop', scale: 1.05, bump: 3, torch: 1.5 }, (r) => r.blobs([[-5.4, -1.9, 0.5, 1.2, 1.0, 1.05], [-5.6, 1.6, 0.4, 0.9, 1.2, 1.1], [5.7, -1.8, 0.5, 0.9, 1.1, 1.05], [5.8, 1.6, 0.4, 0.7, 1.2, 1.1]]), true, 5360);
    kit.rock({ ...looks.reef, dark: [0.05, 0.04, 0.045], pale: [0.2, 0.15, 0.15], torch: 1.2 }, (r) => r.blobs([[-3.4, -2.2, 0.3, 0.95, 0.5, 0.7], [-2.1, -2.38, 0.8, 0.5, 0.26, 0.4], [4.7, -2.25, 0.5, 0.75, 0.42, 0.6], [3.35, -0.55, -1.7, 1.0, 0.34, 0.55], [2.75, -0.75, -1.65, 0.62, 0.22, 0.4]]));
    // Sun corals on the shaded lips. They need no light: they open in the dark, and burn against the blue.
    kit.polyps({ form: 'cup', tissue: '#8a2c06', polyp: '#f27a0c', tip: '#ffc23a', fill: 0.34 }, 5400, (c) => {
      for (let i = 0; i < 30; i++) {
        const q = (k: number) => unitAt(5400 + i, k), a = 1.35 + 3.3 * q(0), far = q(1) < 0.4, w = (far ? 2.3 : 3.3) + 0.5 * q(5), h = (far ? 1.55 : 1.95) + 0.3 * q(6);
        c.patch(eye[0] + w * cos(a), eye[1] + h * sin(a), 0.2 + 0.3 * q(2) ** 2, 0.1 + 0.03 * q(3), { count: 42, dome: 0.55 });
      }
    });
    kit.polyps({ form: 'cup', tissue: '#a88a10', polyp: '#e8c81c', tip: '#fff08a', fill: 0.3 }, 5450, (c) => {
      for (const [x, y, r] of [[-2.75, 1.25, 0.4], [-2.95, -0.7, 0.34], [4.75, 0.9, 0.36], [-1.7, -1.85, 0.3], [0.2, 2.15, 0.3]]) c.patch(x, y, r, 0.075, { count: 80, dome: 0.15 });
    });
    // Two gorgonians cross the door as black lace: the only things that enter the light.
    kit.polyps({ form: 'star', tissue: '#5a0e22', polyp: '#a82440', tip: '#ec7288', fill: 0.16 }, 5470, (c, rock) => {
      for (const [x, y, h, sx, sy, turn] of [[4.35, -1.35, 1.75, -0.45, 0.9, 0.3], [-1.35, 1.95, 1.3, 0.5, -0.85, -0.2], [3.85, 1.95, 0.9, -0.35, -0.9, 0.4]]) {
        const at = rock.at(x, y);
        if (at) c.fan(at.p.addScaledVector(at.n, -0.05), new Vector3(sx, sy, 0.2), h, turn);
      }
    });
  },
};
