import { unitAt } from '../../../genome/hash';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { fans, sand } from '../plant';

export const scape: Scape = {
  id: 'praeceps', name: 'Praeceps', kind: 'sea', water: lit(seas.reef, [2.7, 1.6, 2.6, 2.4, [0.02, 0.24, 0.42]]),
  bed: land([], { rise: 0.25 }), floor: { ...sand, tint: [0.75, 0.82, 0.9] },
  people: { anthias: 40, regal: 3, flame: 2, fire: 3, cleaner: 2 },
  build(kit) {
    // One wall on the left, all the way up, with two ledges. The right side is blue and nothing else.
    kit.rock(looks.reef, (r) => {
      r.blobs([[-5.3, 1.5, -0.9, 1.9, 1.35, 1.4], [-4.6, 0.1, -0.8, 2.0, 1.2, 1.4], [-5.0, -1.4, -0.6, 2.3, 1.3, 1.5], [-3.3, 1.15, -1.0, 1.25, 0.5, 0.95], [-2.75, -0.55, -0.7, 1.15, 0.42, 0.95], [-3.4, -2.1, -0.2, 1.3, 0.65, 1.0], [-1.9, -2.45, 0.2, 0.6, 0.3, 0.5]], 1.15);
    });
    fans(kit, 1, [[-2.45, 1.0, -0.75, 1.9, 0.35], [-2.75, 0.35, -0.3, 1.45, 0.05, true], [-1.95, -0.6, -0.4, 1.8, 0.45], [-2.5, -1.35, 0.1, 1.35, 0.1], [-3.2, 1.75, -0.4, 1.3, 0.8, true]]);
    const spots: [number, number, number, [number, number, number], string, string][] = [[-3.9, 1.7, 0.1, [0.4, 0.7, 0.6], '#8a2f55', '#ff9fc0'], [-4.6, 0.8, 0.5, [0.3, 0.3, 0.9], '#a14a12', '#ffb648'], [-3.7, 0.4, 0.4, [0.5, 0.3, 0.8], '#5a2a6d', '#d59cff'], [-3.0, -0.2, 0.15, [0.4, 0.8, 0.4], '#93271c', '#ff8d5f'], [-4.3, -0.5, 0.7, [0.3, 0.2, 0.9], '#8a2f55', '#ffc0d4'], [-3.5, -1.1, 0.6, [0.5, 0.4, 0.7], '#a86a10', '#ffd45c'], [-4.9, -1.3, 0.9, [0.1, 0.2, 0.95], '#5a2a6d', '#c795ff'], [-2.7, -1.75, 0.6, [0.4, 0.6, 0.6], '#93271c', '#ff9a7a'], [-5.1, 0.1, 0.65, [0.1, 0.2, 0.95], '#1e5a63', '#6ce6d8'], [-5.2, 1.6, 0.5, [0.1, 0.4, 0.9], '#a14a12', '#ffa24a']];
    spots.forEach(([x, y, z, up, base, top], i) => kit.coral((b, f) => { b.soft.vivid = 1.25; f.tuft(b.soft, 0, 0, 0.34 + 0.52 * unitAt(5503, i) ** 2, base, top, 70 + i, i % 3 === 0); }, { x, y, z, up }));
  },
};
