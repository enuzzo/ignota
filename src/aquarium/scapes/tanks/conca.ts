import { unitAt } from '../../../genome/hash';
import { PI, cos, sin } from '../../nature/field';
import { clam } from '../clam';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';

/** A horseshoe open to the glass. `t` runs from the left horn, behind, to the right horn. */
const shoe = (t: number, out = 1): [number, number] => { const a = PI * (1.06 - 1.12 * t); return [0.3 + 4.5 * out * cos(a), 1.15 - 2.75 * out * Math.abs(sin(a)) ** 0.8]; };
const colours: [string, string][] = [['#8a5fb0', '#f0dcff'], ['#2f8a7c', '#c8ffe6'], ['#c46a2a', '#ffe7b0'], ['#3c62b4', '#cfe4ff'], ['#c23f63', '#ffd6dc'], ['#7f9a34', '#f0ffb4'], ['#d08a3c', '#fff0c8']];

export const scape: Scape = {
  id: 'conca', name: 'Conca', kind: 'sea', water: lit(seas.lagoon, [0.3, 0.6, 3.4, 2, [0.05, 0.3, 0.34]]),
  bed: land([], { rise: 0.3 }), floor: { ...sand, tint: [2.3, 2.25, 2.05] },
  people: { bartlett: 18, anthias: 12, femina: 2, goldflake: 2, leopard: 2, powder: 1, yellow: 2, cleaner: 2 },
  build(kit) {
    kit.coral(({ hard, maze }) => { hard.crisp = maze.crisp = true; });
    kit.rock(looks.overgrown, (r) => {
      r.blobs(Array.from({ length: 15 }, (_, i) => { const t = i / 14, q = (k: number) => unitAt(5900 + i, k), [x, z] = shoe(t, 1 + 0.08 * (q(0) - 0.5)), h = 0.45 + 0.75 * sin(PI * Math.min(1, Math.max(0, 1.15 * Math.abs(t - 0.5) * 2 ))) * 0.6 + 0.75 * Math.abs(t - 0.5) + 0.3 * q(1); return [x, -2.35 + h * 0.7, Math.min(z, 1.1), 0.72 + 0.2 * q(2), h, 0.62 + 0.15 * q(3)] as [number, number, number, number, number, number]; }), 1.15);
    });
    // The one animal the whole ring is built round. It lies in the open, on sand, and nothing stands before it.
    clam(kit, 0.35, 0.1, 3.0, 0.14, '#123c8c', '#27c0b4');
    clam(kit, -2.45, 1.35, 0.95, -0.5, '#5a3a12', '#c9a24a', 6110);
    clam(kit, 2.95, 1.45, 0.75, 0.7, '#0e4a5c', '#58e0c8', 6120);
    kit.coral(({ hard, maze: ribs, soft }, { thicket, shelves, maze, fingers, tuft }) => {
      hard.vivid = 1.1;
      for (let i = 0; i < 26; i++) {
        const t = (i + 0.5) / 26, q = (k: number) => unitAt(5930 + i, k), [x, z] = shoe(t, 0.93 + 0.2 * (i % 2) + 0.08 * q(0)), horn = Math.abs(t - 0.5) * 2, [dark, pale] = colours[(i * 3) % 7];
        const u = Math.min(5, x), v = Math.max(-1.75, Math.min(1.2, z)), top = kit.height(u, v), size = 0.5 + 0.28 * q(1) + 0.16 * horn;
        // The horns of the shoe reach for the surface, its middle stays low: open water stands over the clam.
        if (i % 9 === 4) shelves(hard, u, v, size * 1.15, dark, pale);
        else thicket(hard, u, v, size, Math.min(2.35, top + 0.55 + (0.35 + 1.5 * horn ** 1.6) * (0.55 + 0.6 * q(2))), dark, pale, 5930 + i, 20, i % 5 === 2 ? 'table' : q(3) < 0.4 ? 'horn' : 'brush');
      }
      // A second row lower down, on the side of the glass, until the rock is all but gone.
      for (let i = 0; i < 16; i++) { const t = (i + 0.5) / 16, q = (k: number) => unitAt(5965 + i, k), [x, z] = shoe(t, 0.78 + 0.1 * q(0)), v = Math.max(-1.3, Math.min(1.45, z + 0.35)), [dark, pale] = colours[(i * 2 + 1) % 7]; if (Math.abs(x - 0.35) < 1.75 && v > -0.9) continue; if (i % 4 === 1) shelves(hard, x, v, 0.5, dark, pale); else thicket(hard, x, v, 0.4 + 0.15 * q(1), kit.height(x, v) + 0.4 + 0.25 * q(2), dark, pale, 5965 + i, 14, q(3) < 0.4 ? 'table' : 'brush'); }
      for (const [x, z, r, a, b] of [[-3.4, 1.25, 0.5, '#a08a4a', '#f0ffb0'], [4.15, 1.3, 0.42, '#b0708a', '#ffd6e0'], [1.95, -0.75, 0.4, '#7aa050', '#e0ff9a']] as [number, number, number, string, string][]) maze(ribs, x, z, r, a, b);
      for (const [x, z, s] of [[-1.75, -0.6, 0.5], [2.6, 0.55, 0.42]]) fingers(hard, x, z, s, 0.5, '#6e633a', '#e8d798', 5990 + Math.round(x));
      for (const [x, z, s, a, b] of [[-4.6, 1.5, 0.55, '#1c5a3a', '#6cf0a0'], [3.55, 1.7, 0.36, '#1c5a3a', '#6cf0a0'], [-1.3, 1.65, 0.3, '#234c52', '#66d2b2']] as [number, number, number, string, string][]) tuft(soft, x, z, s, a, b, Math.round(9 + x));
      hard.vivid = 0.86;
    });
    kit.recruits(34, 6700, colours, 0.27, (x, y) => Math.abs(x - 0.35) < 1.9 && y < -0.7);
  },
};
