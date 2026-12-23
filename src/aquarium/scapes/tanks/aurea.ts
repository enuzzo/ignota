import { unitAt } from '../../../genome/hash';
import { PI, cos, hill, max, min, sin } from '../../nature/field';
import type { Kit, Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';
import { Color, Vector3 } from 'three/webgpu';

const p = new Vector3(), tint = new Color(), back = new Color('#8f6416'), dark = new Color('#4a3206'), mid = new Color('#c08a1c'), pale = new Color('#f2c53a'), rim = new Color('#fff2b4');
/** One scroll of yellow coral: a sheet that stands up and curls towards `turn`, its pale edge thrown in tight folds. */
function scroll(kit: Kit, x: number, y: number, z: number, span: number, tall: number, turn: number, key: number) {
  kit.coral(({ hard }) => {
    hard.vivid = 1.05;
    // Down the outside, over the edge, and in again: what faces the glass is the outside.
    hard.rings(15, 84, (row, a, u) => {
      const outer = row < 9, t = outer ? row / 8.5 : row === 9 ? 1 : 1 - (row - 9) / 6.5, lean = 0.5 + 0.5 * cos(a - turn);
      const fold = sin(a * 4 + key) + 0.8 * sin(a * 9 + key * 1.7) + 0.5 * sin(a * 15 + key * 0.6), r = span * (0.12 + 0.88 * t ** 1.15) * (0.52 + 0.48 * lean) * (1 + 0.15 * fold * t * t) - (outer ? 0 : 0.03);
      const up = tall * t ** 0.85 * (1.1 - 0.42 * lean) + 0.1 * span * sin(a * 9 + key * 1.7 + 1) * t * t;
      p.set(x + r * cos(a), y + up, z + 0.85 * r * sin(a));
      if (outer) tint.copy(back).lerp(mid, t).lerp(rim, t > 0.93 ? 0.85 : 0);
      else tint.copy(dark).lerp(mid, min(1, 1.5 * t)).lerp(pale, max(0, 2.4 * t - 1.4)).lerp(rim, row === 9 ? 0.85 : 0);
      hard.vertex(p, tint, (outer ? 0.42 + 0.5 * t : 0.26 + 0.76 * t) * (1 + 0.1 * fold * t), u * 30 * span, t * 5 * span, 1.35);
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
    kit.coral(({ hard, maze }) => { hard.crisp = maze.crisp = true; });
    const left = (x: number, z: number) => -2.5 + 3.35 * hill(x, z, -3.7, -0.9, 2.5, 1.9);
    kit.rock(looks.overgrown, (r) => {
      r.blobs(Array.from({ length: 14 }, (_, i) => { const q = (k: number) => unitAt(6400 + i, k), a = i * 2.4, d = Math.sqrt(i / 14), x = -3.7 + 1.9 * d * cos(a), z = -0.8 + 1.35 * d * sin(a), h = Math.max(0.3, (left(x, z) + 2.75) / 2); return [x, left(x, z) - h, z, 0.75 + 0.2 * q(0), h, 0.62] as [number, number, number, number, number, number]; }), 1.1);
      // The pyramid under the scrolls, in three steps.
      r.blobs([[3.6, -1.95, -0.7, 1.75, 0.65, 1.1], [3.65, -1.25, -0.9, 1.15, 0.65, 0.8], [3.7, -0.45, -1.05, 0.6, 0.6, 0.5], [1.25, -2.35, 0.55, 0.6, 0.3, 0.45]], 0.9);
    });
    // One animal, very old, in many sheets that overlap like tiles: wide at the foot, narrow at the top, dark between them.
    const storeys = [15, 13, 11, 9, 7, 4];
    storeys.forEach((n, f) => {
      const h = f / 5;
      for (let i = 0; i < n; i++) {
        const q = (k: number) => unitAt(6440 + f * 20 + i, k), a = PI * (-0.08 + (1.16 * (i + 0.5 + 0.5 * (q(0) - 0.5))) / n), s = (0.5 - 0.09 * h) * (0.8 + 0.45 * q(2));
        const x = 3.6 + (1.6 - 1.32 * h) * cos(a) + 0.1 * (q(1) - 0.5), z = -0.72 - 0.25 * h + (1.12 - 0.85 * h) * sin(a) * (0.92 + 0.16 * q(4));
        scroll(kit, min(5.2, x), -2.28 + 2.2 * h + 0.22 * (q(3) - 0.5), z, s, s * (0.85 + 0.3 * q(5)), PI / 2 + 0.55 * (a - PI / 2) + 0.9 * (q(6) - 0.5), i * 2.3 + f);
      }
    });
    // The hill across the water: a thicket of blue tips, with other colours only at its edges.
    kit.coral(({ hard, soft, maze: ribs }, { thicket, tuft, maze }) => {
      hard.vivid = 1.15;
      for (let i = 0; i < 34; i++) { const q = (k: number) => unitAt(6430 + i, k), a = i * 2.4 + 0.6, d = Math.sqrt((i + 0.4) / 34), x = -3.7 + 2.05 * d * cos(a), z = Math.max(-2, -0.7 + 1.55 * d * sin(a)); if (x < -5.7) continue; const [dark, pale] = colours[d > 0.8 && q(0) < 0.65 ? 2 + (i % 3) : i % 2], top = kit.height(x, z); thicket(hard, x, z, 0.42 + 0.16 * q(1), Math.min(2.1, top + 0.55 + 0.35 * q(2)), dark, pale, 6430 + i, 15, d > 0.8 && q(3) < 0.4 ? 'brush' : 'horn'); }
      // Its face towards the glass is a mixed bed, small and low, down to the sand.
      for (let i = 0; i < 30; i++) { const q = (k: number) => unitAt(6470 + i, k), row = i % 5, x = -5.2 + (i / 29) * 3.8 + 0.3 * (q(0) - 0.5), z = -0.25 + 0.28 * row + 0.1 * q(1), [dark, pale] = [['#a8506a', '#ffd9dc'], ['#7d4aa0', '#ecd2ff'], ['#2f7f78', '#c2ffe8'], ['#b8732c', '#ffeab8']][(i * 3 + row) % 4] as [string, string]; thicket(hard, x, z, 0.42 + 0.14 * q(2), kit.height(x, z) + 0.36 + 0.2 * q(3), dark, pale, 6470 + i, 12, q(4) < 0.45 ? 'table' : 'brush'); }
      tuft(soft, 1.25, 0.55, 0.8, '#7a3a0c', '#ffa03a', 21, true);
      for (const [x, z, r] of [[-1.5, 1.05, 0.36], [0.35, 1.3, 0.26], [-5.0, 1.35, 0.34]]) maze(ribs, x, z, r, '#a08a4a', '#f0ffb0');
      hard.vivid = 0.86;
    });
    kit.recruits(20, 6900, colours, 0.25, (x) => x > -0.6);
  },
};
