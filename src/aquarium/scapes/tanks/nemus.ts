import { unitAt } from '../../../genome/hash';
import { PI, cos, noise, sin } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';
import type { Ring } from '../rock';

/** Trees of stone: foot x and z, top, half width of the crown, lean. Narrow below and wide above, with shade between the trunks. */
const trees: [number, number, number, number, number][] = [[-3.2, -0.55, 0.55, 1.35, -0.6], [-1.35, -1.3, -0.3, 0.95, 0.5], [2.3, -0.7, 1.05, 1.6, 0.6], [4.75, 0.1, -0.35, 0.85, 0.2], [-5.0, 0.55, -0.65, 0.75, -0.2], [0.75, 0.35, -1.15, 0.6, 0.1]];
const base: [string, string][] = [['#7d5a86', '#f0dcff'], ['#3f7f86', '#c6fff2'], ['#b0632f', '#ffe9b8'], ['#3f5f9c', '#cfe4ff'], ['#c0465f', '#ffd9d6'], ['#6f8a3a', '#eaffb0'], ['#8c4aa8', '#f3d0ff'], ['#c98a3a', '#fff2cf']];

export const scape: Scape = {
  id: 'nemus', name: 'Nemus', kind: 'sea', water: lit(seas.reef, [0.4, 0.4, 3.6, 2.2, [0.015, 0.2, 0.36]]),
  bed: land([], { rise: 0.22 }), floor: { ...sand, tint: [1.7, 1.72, 1.7] },
  people: { chromis: 104, sixline: 5, gem: 2, conspic: 3, daedalma: 2 },
  look: 2.2,
  build(kit) {
    kit.coral(({ hard, maze }) => { hard.crisp = maze.crisp = true; });
    // The trunks are lit from in front, so they may be a paler stone than a wall of reef.
    kit.rock({ ...looks.overgrown, dark: [0.09, 0.08, 0.09], pale: [0.36, 0.3, 0.3], mantle: [[0.42, 0.12, 0.27], [0.08, 0.27, 0.22], [0.42, 0.2, 0.08]] }, (r) => {
      // The wood stands on what earlier trees left: low rubble that ties the trunks together, and clean sand on the right.
      r.scree([[-3.2, -0.4, 1.3, 16], [2.35, -0.6, 1.25, 15], [-1.35, -1.2, 0.9, 9], [0.75, 0.35, 0.6, 6], [4.75, 0.1, 0.7, 7]]);
      for (const [x, z, top, w, lean] of trees) {
        const y = kit.bed(x, z) - 0.15, h = top - 0.22 - y;
        r.sweep(Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [x + lean * t * t, y + h * t, z, w * (0.4 - 0.14 * sin(PI * t) + 0.3 * t ** 3) + 0.04 * noise(i, x)] as Ring; }), { rough: 1.1, lumps: 1.8 });
        // The crown is a few shelves, not a lid: light falls between them.
        r.blobs(Array.from({ length: 5 }, (_, i) => { const a = i * 2.4 + x, d = i ? w * 0.52 : 0; return [x + lean + d * cos(a), top - 0.2 - 0.09 * i, z + 0.62 * d * sin(a), w * (i ? 0.44 : 0.52), 0.17, w * (i ? 0.36 : 0.42)] as [number, number, number, number, number, number]; }), 1.2);
      }
    });
    // A forest of tables and thickets, each crown a mixed one, and nothing on the sand but shade.
    kit.coral(({ hard }, { thicket, shelves }) => {
      let k = 0;
      for (const [x, z, top, w, lean] of trees) {
        const n = w > 1.2 ? 14 : w > 0.8 ? 9 : 6, on = (u: number, v: number) => kit.height(u, v) > top - 0.75;
        for (let i = 0; i < n; i++) {
          const q = (j: number) => unitAt(5800 + k, j), a = i * 2.4 + x * 1.7, reach = w * 0.98 * Math.sqrt((i + 0.2) / n), at = (s: number) => [x + lean + s * cos(a), z + 0.6 * s * sin(a)] as const;
          // Whoever would stand on nothing moves in until there is rock under its foot.
          let d = reach;
          while (d > 0.05 && !on(...at(d))) d -= 0.06;
          const [u0, v] = at(d), u = Math.max(-5.35, Math.min(5.3, u0)), table = i % 3 === 0, [dark, pale] = base[(k * 3 + (k >> 2)) % base.length];
          hard.vivid = 1.12;
          if (i % 6 === 5) shelves(hard, Math.max(-5.1, Math.min(5.1, u)), v, w * 0.42, dark, pale);
          else thicket(hard, u, v, w * (table ? 0.5 : 0.36) * (0.85 + 0.4 * q(0)), top + (table ? 0.22 : 0.42) * (0.8 + 0.5 * q(1)) + 0.25 * (1 - d / w), dark, pale, 5800 + k, table ? 20 : 14, table ? 'table' : q(2) < 0.35 ? 'horn' : 'brush');
          k++;
        }
      }
      hard.vivid = 0.86;
    });
    // Whatever settles in half light keeps to the trunks: small heads and leaves that grow straight out of the bark.
    trees.forEach(([x, z, top, w, lean], k) => {
      const y = kit.bed(x, z), h = top - 0.5 - y, n = Math.round(3 + 2.6 * h * w);
      for (let i = 0; i < n; i++) {
        const q = (j: number) => unitAt(6000 + k * 20 + i, j), t = 0.12 + (0.78 * (i + q(0))) / n, a = PI * (0.5 + 0.92 * (((i * 0.618) % 1) - 0.5)), r = w * (0.4 - 0.14 * sin(PI * t) + 0.3 * t ** 3) * 0.92;
        const at = { x: x + lean * t * t + r * cos(a), y: y + h * t, z: z + 0.85 * r * sin(a), up: (i % 7 === 3 ? [0.4 * cos(a), 1, 0.4 * sin(a)] : [cos(a), 0.35, sin(a)]) as [number, number, number] }, [dark, pale] = base[(i * 5 + k) % base.length], s = 0.17 + 0.12 * q(1);
        kit.coral(({ hard, maze: ribs }, { bush, shelves, maze }) => {
          if (i % 7 === 3) shelves(hard, 0, 0, s, dark, pale, i + k, 4);
          else if (i % 5 === 4) maze(ribs, 0, 0, s * 0.8, dark, pale, i + k);
          else bush(hard, 0, 0, s, s * 1.05, dark, pale, 6000 + k * 20 + i, 'dome', 0.1);
        }, at);
      }
    });
  },
};
