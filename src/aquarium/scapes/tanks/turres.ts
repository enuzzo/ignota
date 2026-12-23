import { unitAt } from '../../../genome/hash';
import { cos, noise, sin } from '../../nature/field';
import { clam } from '../clam';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';
import type { Ring } from '../rock';

/** Towers that share nothing but the sand: foot, height, half width, lean. The tallest at two fifths, the lowest by the glass. */
const towers: [number, number, number, number, number][] = [[-1.75, -0.6, 4.05, 0.68, 0.25], [-3.95, -0.95, 2.6, 0.6, -0.2], [2.1, -1.15, 3.1, 0.58, 0.2], [4.55, -0.2, 1.75, 0.6, -0.15], [0.55, 0.65, 0.95, 0.45, 0.1], [-3.2, 0.85, 0.8, 0.42, 0.1]];
const colours: [string, string][] = [['#3f63b8', '#d2e4ff'], ['#9a52a8', '#f6d8ff'], ['#c86a34', '#ffe6bc'], ['#3a8f6a', '#cfffe0'], ['#c64a6a', '#ffdbe2'], ['#b99a3a', '#fff6c8']];

export const scape: Scape = {
  id: 'turres', name: 'Turres', kind: 'sea', water: lit(seas.reef, [0.4, 1.3, 4.2, 2.2, [0.03, 0.26, 0.42]]),
  bed: land([], { rise: 0.2 }), floor: { ...sand, tint: [2.3, 2.25, 2.05] },
  people: { redbar: 36, anthias: 8, femina: 2, regal: 1, sixline: 3, cleaner: 2 },
  look: -1.3,
  build(kit) {
    kit.coral(({ hard, maze }) => { hard.crisp = maze.crisp = true; });
    kit.rock(looks.overgrown, (r) => {
      r.scree([[-1.7, -0.5, 1.15, 14], [-3.9, -0.8, 0.95, 10], [2.1, -1.0, 1.0, 11], [4.55, -0.1, 0.85, 8]]);
      for (const [x, z, h, w, lean] of towers) { const y = kit.bed(x, z) - 0.2; r.sweep(Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [x + lean * t * t + 0.1 * noise(i * 0.9, x), y + (h - 0.35) * t, z + 0.06 * noise(x, i), w * (1.0 - 0.5 * t + 0.2 * noise(i * 1.3, z * 5))] as Ring; }), { rough: 1.3, lumps: 2.0 }); }
    });
    // Coral climbs each tower in a spiral, so that no side of it is bare, and staghorn stands on its head.
    let k = 0;
    towers.forEach(([x, z, h, w, lean], tower) => {
      const y0 = kit.bed(x, z), turns = Math.round(h * 6.5);
      for (let i = 0; i < turns; i++) {
        const q = (j: number) => unitAt(6200 + k, j), t = (i + 0.6) / turns, a = i * 2.4 + tower, r = w * (0.95 - 0.45 * t), at = { x: x + lean * t * t + r * cos(a), y: y0 + (h - 0.3) * t, z: z + r * sin(a), up: [cos(a) * 1.05, 0.9, sin(a) * 1.05 + 0.15] as [number, number, number] };
        k++;
        if (sin(a) < -0.55) continue;
        const shelf = t < 0.35 && q(1) < 0.45;
        // A leaf grows level out of the wall, a thicket straight away from it.
        if (shelf) at.up = [cos(a) * 0.4, 1, sin(a) * 0.4];
        const [dark, pale] = colours[(tower + (q(0) < 0.3 ? 2 : 0) + (i % 5 === 4 ? 1 : 0)) % 6], low = t < 0.35;
        kit.coral(({ hard }, { thicket, shelves }) => {
          hard.vivid = 1.12;
          if (shelf) shelves(hard, 0, 0, 0.42 + 0.2 * q(2), dark, pale);
          else thicket(hard, 0, 0, 0.34 + 0.16 * q(3), 0.5 + 0.3 * q(4), dark, pale, 6200 + k, 10, low ? 'table' : 'horn');
          hard.vivid = 0.86;
        }, at);
      }
      kit.coral(({ hard }, { thicket }) => { const [dark, pale] = colours[tower]; hard.vivid = 1.12; thicket(hard, x + lean, z, w * 0.95, Math.min(2.2, kit.height(x + lean, z) + 0.72), dark, pale, 6290 + tower, 20, 'horn'); hard.vivid = 0.86; });
    });
    clam(kit, 1.55, 1.4, 0.8, 0.3, '#123c8c', '#27c0b4', 6310);
    clam(kit, -0.95, 1.3, 0.6, -0.6, '#3c1a5c', '#8a6cf0', 6320);
    clam(kit, 3.35, 1.2, 0.65, 0.9, '#5a3a12', '#c9a24a', 6330);
  },
};
