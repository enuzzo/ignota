import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../../genome/hash';
import { max, noise, sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, lit, looks, seas } from '../places';
import { sand } from '../plant';

/** The slope of corals: how high it stands at a place. Two buttresses, a gully between them that keeps the dark. */
const slope = (x: number, z: number) => {
  const back = step(1.6, -1.9, z), gully = Math.exp(-(((x - 0.9 - 0.25 * z) / 0.55) ** 2));
  return -2.35 + back * (3.9 + 0.55 * sin(x * 0.75 + 1.1) + 0.35 * noise(x * 0.9, 3)) * (1 - 0.62 * gully);
};
const colours: [string, string][] = [['#b8506a', '#ffd9dc'], ['#5a4a9c', '#dcd2ff'], ['#2f7f78', '#c2ffe8'], ['#b8732c', '#ffeab8'], ['#8a3f8c', '#f6cfff'], ['#5f8a35', '#e6ffa8'], ['#3560a8', '#cae2ff'], ['#a8443a', '#ffd2b8']];

export const scape: Scape = {
  id: 'copia', name: 'Copia', kind: 'sea', water: lit(seas.reef, [0.9, 1.9, 3.0, 1.4, [0.02, 0.22, 0.4]]),
  bed: land([], { rise: 0.15 }), floor: { ...sand, tint: [1.5, 1.55, 1.6] },
  people: { threadfin: 46, anthias: 40, bartlett: 24, yellow: 11, leopard: 2, powder: 1, regal: 1, cleaner: 4 },
  build(kit) {
    kit.coral(({ hard, maze }) => { hard.crisp = maze.crisp = true; });
    kit.rock(looks.overgrown, (r) => {
      for (let row = 0; row < 4; row++) r.blobs(Array.from({ length: 9 }, (_, i) => { const q = (k: number) => unitAt(6000 + row * 12 + i, k), x = -5.4 + i * 1.36 + 0.4 * (q(0) - 0.5) + (row % 2) * 0.5, z = 0.85 - row * 0.92, top = slope(x, z), h = max(0.25, (top + 2.7) / 2); return [x, top - h, z - 0.15, 0.78 + 0.2 * q(1), h, 0.6] as [number, number, number, number, number, number]; }), 1.1);
    });
    // Colonies stand shoulder to shoulder, small by the glass and large above, one species to a patch.
    kit.coral(({ hard, soft, maze: ribs }, { thicket, shelves, maze, tuft }) => {
      hard.vivid = 1.12;
      for (let row = 0; row < 6; row++) for (let i = 0; i < 9 + (row % 2); i++) {
        const k = row * 12 + i, q = (j: number) => unitAt(6060 + k, j), z = 1.2 - row * 0.56 + 0.2 * (q(0) - 0.5), x = -5.35 + i * 1.32 - (row % 2) * 0.45 + 0.4 * (q(1) - 0.5);
        if (Math.abs(x - 0.9 - 0.25 * z) < 0.5 || Math.abs(x) > 5.15) continue;
        const patch = Math.floor((noise(x * 0.55 + 3, z * 0.9 + 8) * 0.5 + 0.5) * 7.99), [dark, pale] = colours[(patch + (row < 2 ? Math.floor(q(7) * 8) : k % 4 === 0 ? 3 : 0)) % 8], top = kit.height(x, z), size = 0.5 + 0.09 * row + 0.16 * q(2);
        if (row === 0 && q(3) < 0.3) maze(ribs, x, z, 0.34 + 0.12 * q(4), '#a08a4a', '#f0ffb0');
        else if (row === 0 && q(3) < 0.62) tuft(soft, x, z, 0.42, '#234c52', '#66d2b2', k);
        else if (q(3) > 0.86) shelves(hard, Math.max(-4.7, Math.min(4.7, x)), z, size * 1.1, dark, pale);
        else thicket(hard, x, z, size, Math.min(2.3, top + 0.4 + 0.1 * row + 0.3 * q(5)), dark, pale, 6060 + k, 15, row > 1 && q(6) < 0.42 ? 'table' : q(6) > 0.8 ? 'horn' : 'brush');
      }
      hard.vivid = 0.86;
    });
    kit.recruits(48, 6800, colours, 0.27, (x, y) => Math.abs(x - 0.9) < 0.45 && y > -1.4);
    // Three fans break the slope where it is darkest.
    kit.polyps({ form: 'star', tissue: '#6a2a7c', polyp: '#a45cc0', tip: '#ecc4ff' }, 6150, (c, rock) => {
      for (const [x, y, h] of [[0.35, -1.0, 1.35], [1.65, -0.3, 1.2], [-3.1, 0.3, 1.1]]) { const at = rock.at(x, y); if (at) c.fan(at.p.addScaledVector(at.n, -0.06), new Vector3(0.1, 1, 0.25), h, 0.2, { spread: 0.65 }); }
    });
  },
};
