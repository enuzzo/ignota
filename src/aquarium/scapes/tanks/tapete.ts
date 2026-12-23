import { unitAt } from '../../../genome/hash';
import { hill, noise } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';

/** A valley between two green heads. */
const rise = (x: number, z: number) => -2.45 + (0.55 + 1.5 * hill(x, 0, -4.3, 0, 1.7, 1) + 1.35 * hill(x, 0, 4.2, 0, 1.6, 1) + 0.1 * noise(x * 1.3, 4)) * Math.min(1, Math.max(0, (1.15 - z) / 1.9)) + 0.35 * Math.max(0, -z - 0.4);
const [green, blue, pink, peach, violet, cream]: [string, string][] = [['#45703a', '#cdeba0'], ['#2f4fb4', '#b8d2ff'], ['#c24a72', '#ffd2e0'], ['#d0744a', '#ffe2cc'], ['#7a48a8', '#ead0ff'], ['#b08a4a', '#fff4d4']];

export const scape: Scape = {
  id: 'tapete', name: 'Tapete', kind: 'sea', water: lit(seas.reef, [0, 0.3, 4.6, 1.8, [0.03, 0.26, 0.5]]),
  bed: land([], { rise: 0.12 }), floor: { ...sand, tint: [2.5, 2.48, 2.35] },
  people: { anthias: 34, chromis: 30, clown: 2, purple: 2, flame: 2, yellow: 3, sixline: 2 },
  look: -2.6,
  build(kit) {
    kit.coral(({ hard, maze }) => { hard.crisp = maze.crisp = true; });
    kit.rock(looks.overgrown, (r) => {
      for (let row = 0; row < 3; row++) r.blobs(Array.from({ length: 10 }, (_, i) => { const q = (k: number) => unitAt(6500 + row * 12 + i, k), x = -5.4 + i * 1.2 + 0.3 * (q(0) - 0.5), z = 0.55 - row * 0.95, top = rise(x, z), h = Math.max(0.2, (top + 2.7) / 2); return [x, top - h, z, 0.7 + 0.15 * q(1), h, 0.58] as [number, number, number, number, number, number]; }), 1);
    });
    kit.coral(({ hard, soft, maze: ribs }, { thicket, shelves, maze, tuft }) => {
      hard.vivid = 1.25;
      // The two that close the picture. Everything between them stays under their shoulders.
      thicket(hard, -4.35, -0.35, 1.35, 1.25, ...green, 6540, 46, 'brush');
      thicket(hard, 4.5, -0.45, 1.0, 0.45, ...green, 6541, 36, 'brush');
      // Behind, a hedge of blue staghorn.
      for (let i = 0; i < 8; i++) { const q = (k: number) => unitAt(6550 + i, k), x = -2.75 + i * 0.68 + (i > 4 ? 1.15 : 0) + 0.25 * (q(0) - 0.5); thicket(hard, x, -1.55 + 0.2 * q(1), 0.52, 0.75 * q(2) + 0.1 * Math.max(0, -x) - 0.1, ...(i % 4 === 2 ? violet : blue), 6550 + i, 16, 'horn'); }
      // In front of it cushions of pink and peach, each colour in a run of its own, as in a border of flowers.
      for (let i = 0; i < 22; i++) { const q = (k: number) => unitAt(6570 + i, k), row = i % 2, x = -3.0 + (i / 21) * 6.0 + 0.15 * (q(0) - 0.5), z = row ? 0.55 : -0.45, tone = [pink, pink, peach, cream, peach, pink, violet][Math.max(0, Math.min(6, Math.floor(((x + 3) / 6) * 7)))]; if (i % 7 === 5) shelves(hard, x, z, 0.5, ...tone); else thicket(hard, x, z, 0.36 + 0.12 * q(1), kit.height(x, z) + 0.36 + 0.22 * q(2) + (row ? 0 : 0.2), ...tone, 6570 + i, 15, q(3) < 0.3 ? 'table' : 'brush'); }
      // The two shoulders are planted as well, violet and cream under the green, thinner towards the sides.
      for (let i = 0; i < 24; i++) { const q = (k: number) => unitAt(6600 + i, k), side = i % 2 ? 1 : -1, j = i >> 1, x = side * (3.2 + 0.55 * (j % 4) + 0.25 * q(0)), z = 0.15 + 0.42 * (j % 3) + 0.12 * q(1), tone = [violet, cream, blue, pink, peach][(j * 2 + (side > 0 ? 1 : 0)) % 5]; if (j % 5 === 3) shelves(hard, side * Math.min(4.9, Math.abs(x)), z, 0.46, ...tone); else thicket(hard, x, z, 0.4 + 0.12 * q(2), kit.height(x, z) + 0.36 + 0.2 * q(3), ...tone, 6600 + i, 12, q(4) < 0.35 ? 'table' : 'brush'); }
      // Round and flat things at the edge of the sand, one of each.
      for (const [x, z, r, a, b] of [[-2.2, 1.2, 0.27, '#8c1f2c', '#ff7a5c'], [0.4, 1.3, 0.22, '#1c5a3a', '#6cf0a0'], [2.6, 1.2, 0.28, '#7a2a5c', '#ff9ad0'], [4.9, 1.0, 0.3, '#a08a4a', '#f0ffb0']] as [number, number, number, string, string][]) maze(ribs, x, z, r, a, b);
      for (const [x, z, s, a, b] of [[-1.0, 1.25, 0.32, '#283950', '#62aae8'], [1.6, 1.25, 0.3, '#1b5663', '#55e0ca'], [-5.1, 1.1, 0.4, '#70402e', '#ffb78c']] as [number, number, number, string, string][]) tuft(soft, x, z, s, a, b, Math.round(20 + x));
      hard.vivid = 0.86;
    });
    kit.recruits(26, 6960, [violet, cream, pink, peach, blue], 0.23);
  },
};
