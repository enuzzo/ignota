import { unitAt } from '../../../genome/hash';
import { PI, cos, noise, sin } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';
import type { Ring } from '../rock';

/** Trees of stone: foot x and z, top, half width of the crown, lean. Narrow below and wide above, with shade between the trunks. */
const trees: [number, number, number, number, number][] = [[-3.35, -0.55, 0.55, 1.35, -0.25], [-1.15, -1.3, -0.35, 0.95, 0.15], [2.55, -0.7, 1.05, 1.6, 0.3], [4.75, 0.1, -0.35, 0.85, 0.2], [-5.0, 0.55, -0.65, 0.75, -0.2], [0.75, 0.35, -1.15, 0.6, 0.1]];
const base: [string, string][] = [['#7d5a86', '#f0dcff'], ['#3f7f86', '#c6fff2'], ['#b0632f', '#ffe9b8'], ['#3f5f9c', '#cfe4ff'], ['#c0465f', '#ffd9d6'], ['#6f8a3a', '#eaffb0'], ['#8c4aa8', '#f3d0ff'], ['#c98a3a', '#fff2cf']];

export const scape: Scape = {
  id: 'nemus', name: 'Nemus', kind: 'sea', water: lit(seas.reef, [0.4, 0.4, 3.6, 2.2, [0.015, 0.2, 0.36]]),
  bed: land([], { rise: 0.22 }), floor: { ...sand, tint: [0.95, 1.0, 1.05] },
  people: { chromis: 110, sixline: 6 },
  build(kit) {
    kit.rock(looks.reef, (r) => {
      for (const [x, z, top, w, lean] of trees) {
        const y = kit.bed(x, z) - 0.15, h = top - 0.22 - y;
        r.sweep(Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [x + lean * t * t, y + h * t, z, w * (0.34 - 0.12 * sin(PI * t) + 0.2 * t ** 3) + 0.04 * noise(i, x)] as Ring; }), { rough: 1.1, lumps: 1.8 });
        // The crown is a few shelves, not a lid: light falls between them.
        r.blobs(Array.from({ length: 5 }, (_, i) => { const a = i * 2.4 + x, d = i ? w * 0.52 : 0; return [x + lean + d * cos(a), top - 0.2 - 0.09 * i, z + 0.62 * d * sin(a), w * (i ? 0.44 : 0.52), 0.17, w * (i ? 0.36 : 0.42)] as [number, number, number, number, number, number]; }), 1.2);
      }
    });
    // A forest of tables and thickets, each crown a mixed one, and nothing on the sand but shade.
    kit.coral(({ hard }, { acropora, plates }) => {
      let k = 0;
      for (const [x, z, top, w, lean] of trees) {
        const n = w > 1.2 ? 9 : w > 0.8 ? 6 : 4;
        for (let i = 0; i < n; i++) {
          const q = (j: number) => unitAt(5800 + k, j), a = i * 2.4 + x * 1.7, d = w * 0.86 * Math.sqrt((i + 0.2) / n), u = x + lean + d * cos(a), v = z + 0.6 * d * sin(a), table = i % 3 === 0, [dark, pale] = base[(k * 3 + (k >> 2)) % base.length];
          hard.vivid = 1.12;
          if (i === n - 1 && w > 0.8) plates(hard, u, v, w * 0.42, dark, pale);
          else acropora(hard, u, v, w * (table ? 0.46 : 0.32) * (0.85 + 0.4 * q(0)), top + (table ? 0.22 : 0.42) * (0.8 + 0.5 * q(1)) + 0.25 * (1 - d / w), dark, pale, 5800 + k, table ? 24 : 18, table ? 'table' : q(2) < 0.35 ? 'horn' : 'brush');
          k++;
        }
      }
      hard.vivid = 0.86;
    });
  },
};
