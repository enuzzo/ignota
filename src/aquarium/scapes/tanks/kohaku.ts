import { Vector3 } from 'three/webgpu';
import { cos, hill, max, noise, sin, step } from '../../nature/field';
import type { Limb } from '../../nature/wood';
import { across, root, rubble, sown, spray } from '../joints';
import type { Scape } from '../kit';
import { land, lit, waters } from '../places';
import { ink, ridge } from '../silhouettes';

/** Where the current keeps the sand clean: it comes past the fallen crown and turns to the front pane. */
const run = (x: number, z: number) => hill(x, z, 1.2 + 0.55 * z, 0.9, 1.35, 2.6);
export const scape: Scape = {
  id: 'kohaku', name: 'Kohaku', kind: 'fresh',
  water: {
    ...lit(waters.amber, [2.0, 1.5, 2.3, 1.7, [0.75, 0.4, 0.1]]),
    // The drowned forest goes on behind the pane, one brown after the other.
    far: {
      paint(c, plane, r) {
        const grow = [0.5, 0.34, 0.22][plane], foot = [-1.7, -1.35, -1][plane];
        ink(c, 1);
        ridge(c, (x) => foot - 0.75 + 0.12 * noise(x * 0.7 + plane * 9, 3));
        for (const [i, x] of [[-1.55, 8.4], [-7.6, 0.55, 4.9, 10.2], [-10.4, -8.8, -4.9, -2.9, 2.2, 3.3, 6.6, 8.9]][plane].entries()) {
          // A trunk stands straight out of the flood and opens into roots at its foot.
          const w = grow * (0.7 + 0.6 * r(i)), lean = 0.5 * (r(i, 1) - 0.5), side = (s: number, y: number) => x + lean * (y - foot) * 0.2 + s * w * (0.5 + 1.1 * Math.exp(-(y - foot + 0.7) * 1.5)) + 0.05 * noise(y * 1.7 + i, 5 + s);
          c.beginPath();
          for (let y = foot - 1; y <= 4; y += 0.1) c.lineTo(side(-1, y), y);
          for (let y = 4; y >= foot - 1; y -= 0.1) c.lineTo(side(1, y), y);
          c.fill();
          for (let k = 0; k < 5; k++) { const s = k % 2 ? 1 : -1, y = foot + 0.1 + 0.7 * r(i, k + 5), l = 0.9 + 1.3 * r(i, k + 12); c.lineWidth = w * (0.16 + 0.14 * r(i, k + 20)); c.beginPath(); c.moveTo(side(s * 0.8, y), y); c.quadraticCurveTo(x + s * l * 0.3, foot - 0.45, x + s * l, foot - 0.85); c.stroke(); }
        }
      },
      tone: [[0.06, 0.019, 0.003], [0.15, 0.057, 0.011], [0.27, 0.115, 0.026]], cover: [0.72, 0.55, 0.4],
    },
  },
  bed: land([[-3.7, -0.7, 0.55, 2.3, 1.7], [4.7, -1.5, 0.3, 1.6, 1.1]], { edge: () => -1, rise: 0.8 }), floor: { edge: () => -1, tint: [0.78, 0.55, 0.34] },
  people: { discus: 6, cardinal: 46, angel: 2 },
  build(kit) {
    const y = (x: number, z: number) => kit.bed(x, z), brown: [number, number, number] = [0.62, 0.47, 0.37];
    // The tree stands in the flood to its knees, and its roots hold the drift together.
    kit.wood({ twigs: 0, bark: 0.75, key: 3011, tone: brown, limbs: [
      [[-4.75, 2.95, -1.15, 0.5], [-4.5, 1.6, -1.0, 0.5], [-4.2, 0.2, -0.85, 0.56], [-4.0, -0.9, -0.75, 0.74], [-3.95, -2.1, -0.7, 1.05]],
    ], roots: [
      root(kit.bed, 3021, [-3.75, -0.95, -0.35], 0.35, 3.9, 0.3, 0.15), root(kit.bed, 3022, [-3.95, -1.0, -0.2], 1.15, 2.6, 0.27),
      root(kit.bed, 3023, [-4.3, -1.05, -0.25], 2.1, 1.9, 0.24, 0.1), root(kit.bed, 3024, [-3.6, -0.9, -0.8], -0.2, 3.2, 0.22, 0.32), root(kit.bed, 3025, [-4.4, -0.9, -0.5], 2.8, 1.7, 0.25),
      root(kit.bed, 3026, [-3.7, -1.2, -0.3], 0.8, 3.0, 0.17, 0.2),
    ] });
    // A crown came down across it. Everything in it points the way the water went.
    const bough: Limb = [[-2.95, y(-2.95, 1.05) + 0.02, 1.05, 0.21], [-1.9, -2.02, 0.75, 0.21], [-0.7, -1.62, 0.35, 0.18], [0.45, -1.0, -0.05, 0.14], [1.45, -0.2, -0.3, 0.095], [2.3, 0.45, -0.4, 0.05], [2.95, 0.95, -0.35, 0.012]];
    const low: Limb = [[-0.75, -1.62, 0.36, 0.14], [0.2, -1.5, 0.75, 0.105], [1.15, -1.18, 0.95, 0.07], [2.1, -1.02, 1.0, 0.04], [2.85, -0.68, 0.95, 0.01]];
    const high: Limb = [[0.4, -1.03, -0.04, 0.115], [0.55, -0.25, -0.45, 0.09], [0.95, 0.55, -0.8, 0.06], [1.05, 1.3, -1.0, 0.032], [1.3, 1.85, -1.05, 0.01]];
    const far: Limb = [[1.3, -0.32, -0.27, 0.08], [2.2, -0.45, -0.75, 0.06], [3.1, -0.2, -1.15, 0.036], [3.9, -0.28, -1.3, 0.01]];
    const stump: Limb = [[5.0, -1.72, -1.22, 0.12], [4.55, -1.2, -1.35, 0.09], [4.35, -0.55, -1.5, 0.05], [3.95, -0.1, -1.55, 0.012]];
    kit.wood({ twigs: 0, key: 3040, tone: [0.7, 0.52, 0.4], limbs: [
      bough, low, high, far, ...spray(bough, 3100, 2, 7), ...spray(low, 3200, 2, 5), ...spray(high, 3300, 2, 6), ...spray(far, 3400, 2, 4),
      // An old one, long under water, sunk on the other side.
      [[5.85, y(5.85, -1.5) + 0.1, -1.5, 0.2], [4.9, -1.72, -1.2, 0.17], [4.0, -1.86, -0.75, 0.12], [3.25, y(3.25, -0.3) + 0.05, -0.3, 0.07], [2.7, y(2.7, 0) - 0.05, 0, 0.03]],
      stump, ...spray(stump, 3500, 1, 4),
    ] });
    // A tree of the bank leans over the water, where the light comes in: its bough dips under, comes out again, and lets its roots down.
    const lean: Limb = [[5.58, 2.98, -1.72, 0.26], [5.5, 2.72, -1.67, 0.255], [5.28, 2.46, -1.58, 0.25], [4.75, 2.2, -1.4, 0.22], [4.1, 2.12, -1.25, 0.17], [3.5, 2.22, -1.1, 0.11], [3.05, 2.46, -1.0, 0.06], [2.8, 2.7, -0.95, 0.03]];
    kit.wood({ twigs: 0, bark: 0.6, hanging: true, key: 3600, tone: brown, limbs: [lean] });
    kit.blades((b) => {
      for (let i = 0; i < 26; i++) {
        const q = (k: number) => b.random(700 + i, k), [x, top, z] = across(lean, 3.7 + 2.1 * q(0) ** 0.8).map((v, k, all) => (k === 1 ? v - 0.4 * all[3] : k === 2 ? v + all[3] * (1.3 * q(1) - 0.75) : v)), long = (0.9 + 2.6 * q(2) ** 1.6) * step(3.2, 5, x + 0.5), phase = 6.3 * q(3);
        const line = Array.from({ length: 19 }, (_, k) => { const t = k / 18; return new Vector3(x - 0.35 * t * t + 0.07 * sin(phase + t * 7) * t + 0.06 * noise(t * 5, phase), top - long * t, z + 0.08 * cos(phase + t * 6) * t); });
        b.cord(line, (t) => (0.012 + 0.026 * q(4) ** 2) * (1 - 0.7 * t), () => [0.1, 0.05, 0.022], 0.12, 6);
        for (let k = 0; k < 5; k++) { const j = 6 + Math.floor(12 * q(10 + k)), from = line[j]; b.cord(b.line(from, 0.2 + 0.3 * q(20 + k), 6.3 * q(30 + k), 0.7, 9, 7, -0.6), (t) => 0.007 * (1 - 0.6 * t), () => [0.13, 0.07, 0.03], 0.2, 4, line[0]); }
      }
    }, 8810);
    const foot = kit.seam(0.95), open = (x: number, z: number) => 1 - 0.97 * step(0.25, 0.8, run(x, z));
    const drift = (x: number, z: number) => max(0.9 * foot(x, z), 0.95 * hill(x, z, -3.4, 0.6, 2.2, 1.3), 0.7 * hill(x, z, 4.6, -0.7, 1.5, 1.0)) * (0.55 + 0.45 * step(-0.2, 0.25, noise(x * 1.3, z * 1.7))) * open(x, z) + 0.03;
    // What the forest drops, old and broken below, this season's on top.
    kit.blades((b) => {
      const lay = (from: number, count: number, size: number, tones: [number, number, number][]) => b.litter(count, (i) => { const x = -5.8 + 11.6 * b.random(i + from, 60), z = -2.35 + 4.65 * b.random(i + from, 61); return b.random(i + from, 62) < drift(x, z) ? [x, z] : undefined; }, size, tones);
      lay(0, 9000, 0.17, [[0.1, 0.045, 0.017], [0.16, 0.075, 0.028], [0.07, 0.032, 0.014]]);
      lay(9000, 3000, 0.44, [[0.17, 0.068, 0.022], [0.24, 0.1, 0.03], [0.12, 0.05, 0.02], [0.3, 0.15, 0.05]]);
      lay(18000, 260, 0.58, [[0.5, 0.24, 0.055], [0.42, 0.15, 0.04], [0.55, 0.34, 0.1]]);
      // Twigs, all but a few lying with the current.
      for (const [x, z, a, l, c] of sown(60, 3090, (u, w) => 0.06 + 0.6 * drift(u, w))) {
        const way = 0.5 + 1.5 * (a - 0.5) ** 3 * 8, long = 0.3 + 0.9 * l * l, r = 0.008 + 0.014 * c;
        const line = Array.from({ length: 9 }, (_, k) => { const t = k / 8 - 0.5, u = x + long * t * cos(way), w = z + long * t * sin(way) + 0.05 * sin(t * 6 + c * 9); return new Vector3(u, kit.height(u, w) + r, w); });
        if (max(...line.map((p) => p.y)) + max(...line.map((p) => -p.y)) < 0.16 && line.every((p) => Math.abs(p.x) < 5.8 && p.z < 2.3 && p.z > -2.3)) b.cord(line, (t) => r * (1 - 0.5 * t), () => [0.13, 0.07, 0.035], 0, 5);
      }
    });
    // Seeds and a little gravel, where the drift thins out into sand.
    kit.rock({ dark: [0.05, 0.022, 0.01], pale: [0.2, 0.095, 0.04], relief: 'scallop', scale: 0.9, bump: 1.2 }, (r) => r.pebbles(rubble(46, 3060, (x, z) => 0.5 * foot(x, z) * open(x, z) + 0.02, 0.1)), false, 4300);
  },
};
