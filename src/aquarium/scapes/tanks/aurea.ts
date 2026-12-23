import { unitAt } from '../../../genome/hash';
import { cos, hill, sin } from '../../nature/field';
import type { Kit, Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';
import { Color, Vector3 } from 'three/webgpu';

const p = new Vector3(), tint = new Color();
/** One scroll of yellow coral: a cup rolled out of a sheet, its edge thrown in waves. */
function scroll(kit: Kit, x: number, z: number, span: number, tall: number, turn: number, key: number, lift = 0) {
  const y = kit.height(x, z) - 0.08 + lift, dark = new Color('#7a5a0c'), pale = new Color('#ffd62e'), white = new Color('#fff6b8');
  kit.coral(({ hard }) => {
    hard.vivid = 1.02;
    hard.rings(15, 84, (row, a, u) => {
      const t = row / 15, wave = sin(a * 4 + key) + 0.6 * sin(a * 7 + key * 1.7) + 0.35 * sin(a * 13 + key), open = 0.12 + 0.88 * t ** 0.75;
      const r = span * open * (1 + 0.13 * wave * t), up = tall * (t ** 1.5) * (0.75 + 0.3 * cos(a - turn)) + 0.12 * span * wave * t * t;
      p.set(x + r * cos(a), y + up, z + 0.85 * r * sin(a));
      tint.copy(dark).lerp(pale, 0.35 + 0.6 * t).lerp(white, t > 0.96 ? 0.6 : 0);
      hard.vertex(p, tint, 0.42 + 0.62 * t + 0.08 * wave * t, u * 14, t * 4, 1.35);
    });
    hard.vivid = 0.86;
  });
}
const colours: [string, string][] = [['#3a57b0', '#bcd6ff'], ['#4a6fc8', '#dcebff'], ['#7d4aa0', '#ecd2ff'], ['#2f7f78', '#c2ffe8'], ['#a8506a', '#ffd9dc']];

export const scape: Scape = {
  id: 'aurea', name: 'Aurea', kind: 'sea', water: lit(seas.reef, [0.4, 0.6, 2.2, 3.2, [0.02, 0.24, 0.46]]),
  bed: land([[-3.4, -0.8, 0.4, 2.4, 1.6], [3.6, -0.7, 0.3, 1.8, 1.5]], { rise: 0.25 }), floor: { ...sand, tint: [1.9, 1.95, 1.9] },
  people: { anthias: 72, regal: 6, purple: 5, clown: 4, yellow: 5, snapper: 3 },
  look: 2.7,
  build(kit) {
    kit.coral(({ hard }) => { hard.sparse = true; });
    const left = (x: number, z: number) => -2.5 + 3.35 * hill(x, z, -3.7, -0.9, 2.5, 1.9);
    kit.rock(looks.overgrown, (r) => {
      r.blobs(Array.from({ length: 14 }, (_, i) => { const q = (k: number) => unitAt(6400 + i, k), a = i * 2.4, d = Math.sqrt(i / 14), x = -3.7 + 1.9 * d * cos(a), z = -0.8 + 1.35 * d * sin(a), h = Math.max(0.3, (left(x, z) + 2.75) / 2); return [x, left(x, z) - h, z, 0.75 + 0.2 * q(0), h, 0.62] as [number, number, number, number, number, number]; }), 1.1);
      // The pyramid under the scrolls, in three steps.
      r.blobs([[3.6, -1.95, -0.7, 1.75, 0.65, 1.1], [3.65, -1.25, -0.9, 1.15, 0.65, 0.8], [3.7, -0.45, -1.05, 0.6, 0.6, 0.5], [1.25, -2.35, 0.55, 0.6, 0.3, 0.45]], 0.9);
    });
    // One animal, very old, in many sheets: wide at the foot and narrow at the top.
    for (const [x, z, s, h] of [[2.35, 0.1, 0.72, 0.5], [3.35, 0.4, 0.85, 0.5], [4.5, 0.2, 0.8, 0.52], [5.05, -0.7, 0.62, 0.55], [2.3, -0.9, 0.62, 0.6], [2.95, -0.45, 0.78, 0.6], [4.0, -0.35, 0.82, 0.6], [4.6, -1.05, 0.6, 0.65], [3.3, -1.1, 0.62, 0.7], [3.75, -0.95, 0.68, 0.72]]) scroll(kit, x, z, s, h, x * 2.1, x * 7 + z);
    // The hill across the water: a thicket of blue tips, with other colours only at its edges.
    kit.coral(({ hard, soft, maze }, { acropora, tuft, brain }) => {
      hard.vivid = 1.15;
      for (let i = 0; i < 34; i++) { const q = (k: number) => unitAt(6430 + i, k), a = i * 2.4 + 0.6, d = Math.sqrt((i + 0.4) / 34), x = -3.7 + 2.05 * d * cos(a), z = Math.max(-2, -0.7 + 1.55 * d * sin(a)); if (x < -5.7) continue; const [dark, pale] = colours[d > 0.8 && q(0) < 0.65 ? 2 + (i % 3) : i % 2], top = kit.height(x, z); acropora(hard, x, z, 0.42 + 0.16 * q(1), Math.min(2.1, top + 0.55 + 0.35 * q(2)), dark, pale, 6430 + i, 15, d > 0.8 && q(3) < 0.4 ? 'brush' : 'horn'); }
      // Its face towards the glass is a mixed bed, small and low, down to the sand.
      for (let i = 0; i < 30; i++) { const q = (k: number) => unitAt(6470 + i, k), row = i % 5, x = -5.2 + (i / 29) * 3.8 + 0.3 * (q(0) - 0.5), z = -0.25 + 0.28 * row + 0.1 * q(1), [dark, pale] = [['#a8506a', '#ffd9dc'], ['#7d4aa0', '#ecd2ff'], ['#2f7f78', '#c2ffe8'], ['#b8732c', '#ffeab8']][(i * 3 + row) % 4] as [string, string]; acropora(hard, x, z, 0.42 + 0.14 * q(2), kit.height(x, z) + 0.36 + 0.2 * q(3), dark, pale, 6470 + i, 12, q(4) < 0.45 ? 'table' : 'brush'); }
      tuft(soft, 1.25, 0.55, 0.8, '#5a4a3a', '#f0dcb0', 21, true);
      for (const [x, z, r] of [[-1.5, 1.05, 0.36], [0.35, 1.3, 0.26], [-5.0, 1.35, 0.34]]) brain(maze, x, z, r, '#a08a4a', '#f0ffb0');
      hard.vivid = 0.86;
    });
  },
};
