import { Vector3 } from 'three/webgpu';
import { noise, step } from '../../nature/field';
import { cushions, rubble } from '../joints';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';

export const scape: Scape = {
  id: 'praeceps', name: 'Praeceps', kind: 'sea', water: lit(seas.reef, [2.7, 1.6, 2.6, 2.4, [0.02, 0.24, 0.42]]),
  bed: land([], { rise: 0.25 }), floor: { ...sand, tint: [0.75, 0.82, 0.9] },
  people: { anthias: 40, regal: 3, flame: 2, fire: 3, cleaner: 2 },
  build(kit) {
    // One wall on the left, all the way up, with two ledges. The right side is blue and nothing else.
    kit.rock({ ...looks.reef, dark: [0.07, 0.05, 0.06], pale: [0.3, 0.22, 0.22], mantle: [[0.36, 0.11, 0.2], [0.09, 0.15, 0.12], [0.38, 0.2, 0.08]] }, (r) => {
      r.blobs([[-5.3, 1.5, -0.9, 1.9, 1.35, 1.4], [-4.6, 0.1, -0.8, 2.0, 1.2, 1.4], [-5.0, -1.4, -0.6, 2.3, 1.3, 1.5], [-3.3, 1.15, -1.0, 1.25, 0.5, 0.95], [-2.75, -0.55, -0.7, 1.15, 0.42, 0.95], [-3.4, -2.1, -0.2, 1.3, 0.65, 1.0], [-1.9, -2.45, 0.2, 0.6, 0.3, 0.5]], 1.15);
      // The wall sheds. Its pieces make a slope that dies out in the sand, and the sand has the rest.
      r.scree([[-2.2, 0.6, 1.5, 24], [-4.2, 1.2, 1.2, 14], [-0.6, 0.2, 1.2, 8]], 5595);
    });
    const foot = kit.seam(0.7);
    kit.rock({ dark: [0.16, 0.11, 0.12], pale: [0.52, 0.42, 0.4], relief: 'scallop', scale: 0.6, bump: 2, crust: [[0.4, 0.13, 0.22], 0.4] }, (r) => r.pebbles(rubble(110, 5590, (x, z) => 0.85 * foot(x, z) + 0.008 * step(2.5, -1, x), 0.12)), false, 5596);
    const bare = (x: number, y: number) => (0.2 + 0.8 * step(0, 0.3, noise(x * 1.6 + 5, y * 1.6))) * step(-1, -2.2, x + 0.4 * y);
    kit.rock({ dark: [0.36, 0.16, 0.03], pale: [0.8, 0.48, 0.12], relief: 'scallop', scale: 1.7, bump: 1.3 }, (r) => r.blobs(cushions(kit.facade, 26, 5597, bare, 0.13), 0.8), true, 5597);
    kit.rock({ dark: [0.2, 0.06, 0.2], pale: [0.52, 0.24, 0.5], relief: 'scallop', scale: 1.7, bump: 1.3 }, (r) => r.blobs(cushions(kit.facade, 20, 5599, bare, 0.11), 0.8), true, 5599);
    // Sea fans lean out of the wall into the current, one above the other, the largest at two fifths of the height.
    kit.polyps({ form: 'star', tissue: '#7a1636', polyp: '#b8325c', tip: '#f08aa4' }, 5510, (c, rock) => {
      for (const [x, y, h, rise, turn] of [[-2.35, -0.45, 1.95, 0.5, 0.25], [-2.3, 1.05, 1.5, 0.35, -0.3], [-2.6, -1.95, 1.05, 0.7, 0.4]]) {
        const at = rock.at(x, y);
        if (at) c.fan(at.p.addScaledVector(at.n, -0.06), new Vector3(1, rise, 0.25), h, turn, { spread: 0.7 });
      }
    });
    kit.polyps({ form: 'star', tissue: '#9a4d0c', polyp: '#d98a1e', tip: '#ffd98a' }, 5520, (c, rock) => {
      for (const [x, y, h, rise, turn] of [[-2.75, 0.35, 1.25, 0.1, 0.5], [-3.5, 1.75, 0.95, 0.9, -0.2]]) {
        const at = rock.at(x, y);
        if (at) c.fan(at.p.addScaledVector(at.n, -0.06), new Vector3(1, rise, 0.35), h, turn, { spread: 0.75 });
      }
    });
    // Soft corals hang from the ledges, swollen with water.
    const bunches: [string, string, string, [number, number, number, number, number][]][] = [
      ['#e9b9c4', '#d8315f', '#ff8fae', [[-3.55, 0.72, 0.95, 0.5, -0.75], [-4.75, 0.55, 0.8, 0.1, -0.3], [-3.1, -0.95, 0.8, 0.6, -0.6], [-4.4, -1.25, 1.0, 0.2, 0.5]]],
      ['#ead2b0', '#e2641a', '#ffb066', [[-4.2, 1.45, 0.75, 0.4, 0.2], [-3.9, -0.25, 0.7, 0.5, 0.2], [-5.35, -0.6, 0.85, 0.1, 0.3], [-3.3, -1.85, 0.7, 0.5, 0.6]]],
      ['#d9c6e6', '#7c3fb4', '#c79bf0', [[-5.2, 1.5, 0.8, 0.1, -0.2], [-4.95, -2.0, 0.8, 0.1, 0.7]]],
    ];
    bunches.forEach(([tissue, polyp, tip, list], k) => kit.polyps({ form: 'star', tissue, polyp, tip, fill: 0.1 }, 5530 + 10 * k, (c, rock) => {
      for (const [x, y, h, out, rise] of list) { const at = rock.at(x, y); if (at) c.soft(at.p.addScaledVector(at.n, -0.04), at.n.add(new Vector3(out, rise, 0.3)).normalize(), h, 0.055); }
    }));
    kit.polyps({ form: 'cup', tissue: '#9c3a08', polyp: '#f08a12', tip: '#ffcf4a' }, 5570, (c) => {
      for (const [x, y, r] of [[-3.75, 1.2, 0.34], [-4.6, 0.05, 0.42], [-2.75, -0.8, 0.26], [-3.75, -1.45, 0.36], [-5.3, 0.75, 0.3], [-2.5, 0.75, 0.2]]) c.patch(x, y, r, 0.11, { count: 44, dome: 0.6 });
    });
  },
};
