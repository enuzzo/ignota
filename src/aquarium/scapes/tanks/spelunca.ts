import { unitAt } from '../../../genome/hash';
import { PI, cos, noise, sin } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { fans, sand } from '../plant';

export const scape: Scape = {
  id: 'spelunca', name: 'Spelunca', kind: 'sea', water: lit(seas.cave, [1.5, 0.75, 1.7, 1.6, [0.05, 0.62, 1.05]]),
  bed: land([[-4.4, 0, 0.5, 1.8, 2], [5.3, 0, 0.45, 1.4, 2]], { rise: 0.6 }), floor: { ...sand, tint: [0.9, 0.95, 1] },
  people: { anthias: 26, cleaner: 3, fire: 4 },
  build(kit) {
    const eye = [1.45, 0.35];
    // The mouth of the cave: rings of rock, the nearer the wider, so that the walls recede to the door.
    const door = (z: number, w: number, h: number, r: number, key: number) => kit.rock({ dark: [0.03, 0.022, 0.028], pale: [0.14, 0.095, 0.1], relief: 'scallop', scale: 0.55, bump: 3, crust: [[0.12, 0.035, 0.06], 0.32] }, (rock) => rock.sweep(Array.from({ length: 15 }, (_, i) => { const a = (i / 15) * 2 * PI, q = 1 + 0.16 * noise(key + 1.3 * cos(a), 1.3 * sin(a)); return [eye[0] + w * q * cos(a) - 0.25 * (z + 2), eye[1] + h * q * sin(a), z, r * (1 + 0.3 * unitAt(key, i))] as [number, number, number, number]; }), { closed: true, rough: 0.9, flat: 0.9, density: 11, sides: 44 }), true, key);
    door(-1.75, 3.1, 2.35, 0.95, 5300);
    door(-0.7, 4.35, 2.9, 1.15, 5320);
    door(0.5, 5.75, 3.2, 1.5, 5340);
    kit.rock({ dark: [0.02, 0.016, 0.022], pale: [0.1, 0.07, 0.08], relief: 'scallop', scale: 0.55, bump: 3 }, (r) => r.blobs([[-5.4, -1.9, 0.6, 1.2, 1.0, 1.4], [-5.6, 1.6, 0.4, 0.9, 1.2, 1.5], [5.7, -1.8, 0.6, 0.9, 1.1, 1.4], [5.8, 1.6, 0.4, 0.7, 1.2, 1.5]]), true, 5360);
    kit.rock({ ...looks.reef, dark: [0.05, 0.04, 0.045], pale: [0.2, 0.15, 0.15] }, (r) => r.blobs([[-3.4, -2.2, 0.3, 0.95, 0.5, 0.7], [-2.1, -2.38, 0.8, 0.5, 0.26, 0.4], [4.7, -2.25, 0.5, 0.75, 0.42, 0.6]]));
    // Orange cups on the shaded lips; they need no light.
    for (let i = 0; i < 26; i++) {
      const q = (k: number) => unitAt(5400 + i, k), a = 1.25 + 3.4 * q(0), far = q(1) < 0.45, w = far ? 2.45 : 3.5, h = far ? 1.7 : 2.0;
      const x = eye[0] + w * cos(a), y = eye[1] + h * sin(a), z = far ? -1.35 : -0.25;
      kit.coral((b, f) => { b.soft.vivid = 1.5; f.tuft(b.soft, 0, 0, 0.3 + 0.26 * q(2), '#7e2205', q(3) < 0.7 ? '#ff8a1c' : '#ffc02e', 40 + i); }, { x, y, z, up: [-cos(a) * 0.8, -sin(a) * 0.8, 0.8] });
    }
    fans(kit, -0.35, [[4.5, -0.9, -0.2, 1.5, 0.75], [-2.0, 1.75, -0.6, 1.1, -0.8]]);
  },
};
