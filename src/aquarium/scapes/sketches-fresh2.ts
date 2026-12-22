import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import { PI, cos, hill, max, noise, sin, step } from '../nature/field';
import type { Habit } from '../nature/fronds';
import type { Stone } from '../nature/stone';
import type { Limb, Ring } from '../nature/wood';
import type { Kit, Scape } from './kit';
import { land, lit, looks, path, waters } from './places';
import type { RGB } from './water';

const film: [RGB, number] = [[0.06, 0.13, 0.025], 0.42];
/** x, z, size, leaves: each clump stands on whatever is there. */
function clumps(kit: Kit, habit: Habit, key: number, spots: [number, number, number, number][], dye?: RGB) {
  kit.herbs((f) => spots.forEach(([x, z, size, n], i) => f.rosette(habit, key + i, [x, kit.height(x, z), z, size, n], dye)));
}

const gate = path((z) => 1.15 + 0.3 * sin(z), 0.35, 1.7);
const domon: Scape = {
  id: 'domon', name: 'Domon', kind: 'fresh', water: lit(waters.white, [1.2, -0.6, 1.3, 1.3, [0.25, 0.25, 0.2]]),
  bed: land([[-3.2, -0.6, 0.55, 2.3, 1.8], [4.7, -0.6, 0.4, 1.6, 1.6]], { edge: gate }), floor: { edge: gate },
  lawn: { grass: (x, z) => step(0, 0.4, gate(x, z)) * step(-1.4, 0.2, z), length: 0.75, coin: () => 0.2 },
  people: { rasbora: 26, kuhli: 5 },
  build(kit) {
    const rock = kit.rock({ ...looks.dragon, film: [film[0], 0.36] }, (r) => {
      r.sweep([[-3.9, -2.6, -0.7, 1.75], [-3.4, -0.9, -0.8, 1.5], [-2.7, 0.7, -0.8, 1.2], [-1.3, 1.55, -0.7, 0.8], [0.5, 1.35, -0.6, 0.5], [1.9, 1.0, -0.55, 0.44], [2.95, 0.1, -0.5, 0.52], [3.05, -1.0, -0.45, 0.42], [3.5, -2.6, -0.4, 0.95]], { flat: 0.8, rough: 1.7, lumps: 1.7 });
      r.shards([[-4.9, -0.2, 1.5, 0.8, 0.7, 0.3, 0.1, -0.1], [-3.3, 0.6, 0.85, 0.6, 0.5, 0.25, 0.1, -0.1], [-2.0, 0.55, 0.5, 0.42, 0.36, 0.2, 0.1, -0.1], [4.5, -0.1, 1.0, 0.6, 0.5, -0.3, -0.1, 0.1], [3.7, 0.7, 0.42, 0.36, 0.3, -0.2, 0, 0.1]]);
    });
    kit.moss({ rock }, { moss: 0.55, liverwort: 0.7, top: 2.1, back: -1.5 });
    clumps(kit, 'trident', 330, [[-2.7, 0.35, 0.8, 18], [-4.2, 0.5, 0.95, 20], [4.0, 0.4, 0.7, 16], [5.2, 0.2, 0.8, 16]]);
    clumps(kit, 'nana', 350, [[-1.9, 0.95, 0.32, 18], [-3.7, 1.0, 0.36, 20], [4.4, 1.0, 0.32, 18]]);
  },
};

const mori: Scape = {
  id: 'mori', name: 'Mori', kind: 'fresh', water: lit(waters.mist, [-1.9, 0.3, 1.5, 2.6, [0.3, 0.33, 0.28]]),
  bed: land([[2.8, -0.9, 0.55, 2.8, 1.8], [-4.8, -0.8, 0.45, 1.7, 1.7], [-1.8, 0.4, -0.18, 1.1, 2.2]], { rise: 1.25 }),
  lawn: { grass: () => 0.96, length: 0.62, coin: (x, z) => 0.5 * step(0.2, 0.7, noise(x, z) + 0.4) },
  people: { ember: 60 },
  build(kit) {
    // Trunks thin out and pale with distance, and leave one clearing at two fifths.
    const limbs: Limb[] = [], spots: [number, number, number][] = [[1.15, 0.7, 0.2], [3.35, 0.95, 0.24], [-3.55, 0.75, 0.22], [2.3, -0.15, 0.17], [4.75, 0.1, 0.19], [-4.85, -0.1, 0.2], [0.35, -0.7, 0.13], [-3.0, -0.75, 0.13], [3.6, -0.95, 0.14], [1.55, -1.3, 0.11], [-4.0, -1.45, 0.11], [5.4, -1.2, 0.13], [2.75, -1.75, 0.09], [-0.35, -1.75, 0.08], [-2.75, -1.85, 0.08], [4.4, -1.8, 0.09], [-5.4, -1.6, 0.1]];
    spots.forEach(([x, z, w], i) => {
      const r = (k: number) => unitAt(1700 + i, k), y = kit.bed(x, z), lean = 0.35 * (r(0) - 0.5), bow = 0.35 * (r(1) - 0.5);
      limbs.push(Array.from({ length: 7 }, (_, k) => { const t = k / 6; return [x + lean * t * 2 + bow * sin(PI * t), y - 0.2 + (3.0 - y) * t, z + 0.1 * sin(5 * t + i), w * (1.7 * (1 - t) ** 6 + 1 - 0.35 * t)] as Ring; }));
      for (let k = 0; k < (z > -0.8 ? 4 : 2); k++) {
        const a = k * 1.7 + 6 * r(2), l = w * (3 + 2.5 * r(3 + k));
        limbs.push([[x, y + 0.34, z, w * 0.75], [x + cos(a) * l * 0.4, y + 0.16, z + sin(a) * l * 0.4, w * 0.5], [x + cos(a) * l, kit.bed(x + cos(a) * l, z + sin(a) * l) - 0.05, z + sin(a) * l, w * 0.16]]);
      }
    });
    const wood = kit.wood({ limbs, twigs: 0, key: 1431, tone: [0.75, 0.72, 0.68] });
    kit.moss({ wood }, { moss: 0.55, top: 0.3, back: -1.9 });
    clumps(kit, 'trident', 380, [[0.75, 0.85, 0.42, 14], [2.9, 1.1, 0.5, 16], [-3.95, 0.95, 0.46, 16], [4.4, 0.35, 0.5, 14], [2.0, 0.1, 0.4, 12], [-4.5, 0.2, 0.5, 14]]);
  },
};

const matsu: Scape = {
  id: 'matsu', name: 'Matsu', kind: 'fresh', water: waters.white,
  bed: land([[1.9, -0.4, 1.05, 2.4, 1.6], [-4.4, -1, 0.25, 2, 1.5]], { rise: 0.9 }),
  lawn: { grass: () => 0.98, length: 0.6 },
  people: { galaxy: 34 },
  build(kit) {
    const y = kit.bed(2, -0.3);
    const limbs: Limb[] = [
      [[2.15, y - 0.3, -0.3, 0.5], [2.0, y + 0.35, -0.3, 0.36], [1.45, y + 0.95, -0.3, 0.3], [1.5, y + 1.6, -0.35, 0.25], [2.2, y + 2.15, -0.4, 0.2], [2.35, y + 2.75, -0.45, 0.13], [2.0, y + 3.15, -0.45, 0.06]],
      [[1.5, y + 1.0, -0.3, 0.2], [0.4, y + 1.2, -0.1, 0.14], [-0.9, y + 1.0, 0.1, 0.1], [-2.0, y + 1.15, 0.15, 0.05]],
      [[1.8, y + 1.85, -0.35, 0.15], [0.9, y + 2.2, -0.5, 0.1], [0.0, y + 2.25, -0.55, 0.05]],
      [[2.2, y + 2.1, -0.4, 0.15], [3.1, y + 2.0, -0.2, 0.11], [4.0, y + 2.2, -0.1, 0.05]],
      [[1.5, y + 1.4, -0.3, 0.14], [2.4, y + 1.25, 0.1, 0.1], [3.3, y + 1.35, 0.3, 0.05]],
    ];
    const roots: Limb[] = [0.2, 1.3, 2.5, 3.5, 4.6, 5.6].map((a, i) => [[2.15, y + 0.2, -0.3, 0.26], [2.15 + 0.6 * cos(a), y + 0.02, -0.3 + 0.5 * sin(a), 0.15], [2.15 + (1.2 + 0.2 * i % 0.6) * cos(a), kit.bed(2.15 + 1.2 * cos(a), -0.3 + sin(a)) - 0.06, -0.3 + sin(a), 0.05]] as Limb);
    kit.wood({ limbs, roots, twigs: 0, key: 2207 });
    // The crowns: flat clouds of moss, each on its own branch.
    const pads: [number, number, number, number, number][] = [[-1.75, y + 1.28, 0.15, 0.95, 0.24], [-0.35, y + 1.25, 0.05, 0.6, 0.18], [0.15, y + 2.42, -0.55, 0.85, 0.24], [2.0, y + 3.3, -0.45, 0.95, 0.3], [3.85, y + 2.38, -0.1, 0.8, 0.22], [3.15, y + 1.5, 0.3, 0.62, 0.17]];
    const crown = kit.rock({ dark: [0.03, 0.075, 0.012], pale: [0.09, 0.19, 0.03], relief: 'scallop', scale: 2.2, bump: 2 }, (r) => r.blobs(pads.flatMap(([x, h, z, w, t], i) => Array.from({ length: 7 }, (_, k) => { const q = (j: number) => unitAt(6150 + 9 * i + k, j), a = k * 2.4, d = k ? 0.62 : 0; return [x + w * d * cos(a), h + 0.1 * (q(0) - 0.3), z + 0.6 * w * d * sin(a), w * (0.42 + 0.2 * q(1)), t * (0.8 + 0.5 * q(2)), w * 0.4] as [number, number, number, number, number, number]; })), 1.5), true, 6100);
    kit.moss({ rock: crown }, { moss: 2.1, liverwort: 0, top: 3, back: -2, length: 0.9 });
    const stone = kit.rock({ ...looks.slate, film }, (r) => r.shards([[0.75, 0.35, 0.75, 0.55, 0.42, 0.5, 0.2, -0.2], [3.35, 0.15, 0.5, 0.42, 0.36, -0.2, -0.1, 0.1], [-0.2, 0.75, 0.32, 0.34, 0.26, 0.3, 0.1, -0.1], [-3.9, -0.3, 0.55, 0.48, 0.36, 0.4, 0.2, -0.2]]));
    kit.moss({ rock: stone }, { moss: 0.4, liverwort: 0.6, top: 0.5 });
  },
};

const uzu: Scape = {
  id: 'uzu', name: 'Uzu', kind: 'fresh', water: lit(waters.green, [-1.25, 0.15, 1.0, 1.0, [0.55, 0.6, 0.4]]),
  bed: land([[3.6, -0.5, 0.6, 2.2, 1.8], [-4.7, -0.6, 0.6, 1.6, 1.8]]),
  lawn: { grass: (_x, z) => 0.95 * step(-1, 0.3, z), length: 0.7, coin: () => 0.3 },
  people: { rummy: 40, kuhli: 4 },
  build(kit) {
    // Every branch is an arc of one whirl round an eye left of the middle.
    const limbs: Limb[] = [], eye = [-1.25, 0.15];
    for (let i = 0; i < 13; i++) {
      const r = (k: number) => unitAt(1900 + i, k), from = 0.55 + i * 0.52, outer = 4.9 + 2 * r(0), inner = 1.25 + 0.75 * r(1), sweep = 1.35 + 0.6 * r(2), z0 = 0.9 - 2.4 * r(3), w = 0.2 + 0.2 * r(4);
      const arc = Array.from({ length: 15 }, (_, k) => {
        const t = k / 14, a = from + sweep * t, q = outer + (inner - outer) * t ** 0.72;
        return [eye[0] + 1.18 * q * cos(a), max(-2.75, eye[1] + 0.8 * q * sin(a)), z0 - 1.2 * t * (z0 + 0.6), w * (1 - t) ** 0.8 + 0.012] as Ring;
      }).filter(([x, y]) => Math.abs(x) < 5.75 && y < 2.62);
      if (arc.length > 4) limbs.push(arc);
    }
    const wood = kit.wood({ limbs, twigs: 0.8, key: 1931 });
    kit.moss({ wood }, { moss: 0.65, top: 1.9, back: -1.7 });
    clumps(kit, 'trident', 420, [[3.1, 0.3, 1.0, 20], [4.5, 0.2, 1.1, 22], [-4.6, 0.3, 1.0, 20], [2.0, 0.6, 0.6, 16]]);
    clumps(kit, 'nana', 440, [[2.5, 1.0, 0.4, 20], [3.9, 1.0, 0.42, 20], [-3.9, 0.9, 0.42, 20]]);
  },
};

const yamanami: Scape = {
  id: 'yamanami', name: 'Yamanami', kind: 'fresh', water: lit(waters.mist, [0.9, 0.2, 3.4, 0.9, [0.3, 0.27, 0.2]]),
  bed: land([[-2.5, -1.2, 0.7, 2.7, 1.2], [4.0, -1.3, 0.5, 2.0, 1.1], [0.8, 0.8, -0.12, 1.2, 1.4]], { rise: 1.25 }),
  lawn: { grass: () => 0.97, length: 0.5 },
  people: { galaxy: 40 },
  build(kit) {
    // Three chains, each lower, bluer and further away; the summit stands at two fifths.
    const chain = (n: number, z: number, peak: number, at: number, spread: number, key: number): Stone[] => Array.from({ length: n }, (_, i) => {
      const r = (k: number) => unitAt(key + i, k), x = -5.7 + (11.4 * (i + 0.6 * r(0))) / n;
      const h = peak * (0.3 + 0.7 * hill(x, 0, at, 0, spread, 1) + 0.28 * hill(x, 0, at + 6.1, 0, 1.3, 1)) * (0.75 + 0.45 * r(1));
      return [x, z + 0.4 * (r(2) - 0.5), h, 0.36 + 0.13 * h, 0.34 + 0.06 * h, (0.3 + 0.16 * r(3)) * h, 0.16, -0.16];
    });
    const far = { dark: [0.2, 0.27, 0.3] as RGB, pale: [0.36, 0.44, 0.47] as RGB, scale: 0.6, bump: 1.6 };
    kit.rock(far, (r) => r.shards(chain(17, -2.0, 4.0, -0.6, 1.5, 2000)), false, 7000);
    kit.rock({ ...looks.slate, dark: [0.09, 0.115, 0.12], pale: [0.26, 0.3, 0.31], film: [film[0], 0.3] }, (r) => r.shards(chain(15, -1.0, 3.1, -2.0, 1.1, 2050)), false, 7100);
    const near = kit.rock({ ...looks.slate, film }, (r) => r.shards([[-4.7, 0.2, 1.35, 0.7, 0.5, 0.3, 0.1, -0.1], [-3.6, 0.55, 0.8, 0.5, 0.4, 0.2, 0.1, -0.1], [-5.5, 0.8, 0.7, 0.5, 0.4, 0.2, 0.1, -0.1], [4.6, 0.1, 0.85, 0.55, 0.4, 0.2, 0.1, -0.1], [3.7, 0.6, 0.42, 0.36, 0.3, 0.1, 0.1, -0.1], [-2.6, 0.9, 0.32, 0.3, 0.25, 0.1, 0.1, -0.1]]), false, 7200);
    kit.moss({ rock: near }, { moss: 0.4, liverwort: 0.7, top: 0 });
  },
};

const nagare: Scape = {
  id: 'nagare', name: 'Nagare', kind: 'fresh', water: lit(waters.spring, [3.4, 1.2, 2.2, 1.8, [0.3, 0.42, 0.3]]),
  bed: land([[-3.4, -0.8, 0.3, 2.6, 1.6]], { edge: (x, z) => -1.7 + 0.42 * z - x + 0.4 * sin(z * 2), rise: 0.7, dip: 0.2 }),
  floor: { edge: (x, z) => -1.7 + 0.42 * z - x + 0.4 * sin(z * 2), tint: [1.25, 1.25, 1.12] },
  people: { boesemani: 13 },
  build(kit) {
    // One current, one gesture: every ribbon leaves the bed on the left and lies down to the right.
    kit.blades((b) => {
      for (let i = 0; i < 520; i++) {
        const r = (k: number) => b.random(i, k), back = r(0), z = 1.1 - 3.3 * back, x = -5.6 + 4.3 * r(1) ** 1.15 + 0.4 * z * 0.5 + 0.5 * r(8) ** 3;
        const l = (1.6 + 3.7 * r(2)) * (0.45 + 0.55 * step(-0.1, 0.55, back)), y = kit.bed(x, z);
        b.ribbon(new Vector3(x, y - 0.04, z), { length: l, width: 0.03 + 0.017 * r(3), heading: -0.12 + 0.3 * (r(4) - 0.5), bow: 1.15 + 0.45 * r(5), twist: 0.6, ruffle: 0.12, low: [0.05, 0.13, 0.025], high: r(6) < 0.12 ? [0.3, 0.17, 0.06] : [0.17, 0.36, 0.06], ceiling: 2.45, strap: true });
      }
    });
    kit.rock({ ...looks.cobble }, (r) => r.pebbles([[1.7, -0.3, 0.75, 0.46, 0.6, 0.1, 0.06], [2.7, 0.35, 0.42, 0.26, 0.36, 0.05, 0.05], [0.9, 0.5, 0.3, 0.19, 0.26, 0, 0.05], [2.35, 0.95, 0.17, 0.11, 0.15, 0, 0], [3.4, -0.3, 0.24, 0.15, 0.2, 0, 0]]));
  },
};

const glade = path((z) => 1.0 + 0.5 * sin(z * 1.15 + 0.3) - 0.12 * z, 0.14, 1.5);
const momiji: Scape = {
  id: 'momiji', name: 'Momiji', kind: 'fresh', water: lit(waters.white, [1.2, 0.2, 1.5, 1.8, [0.2, 0.2, 0.16]]),
  bed: land([[-3.6, -0.8, 0.45, 2.4, 1.7], [4.5, -0.8, 0.35, 1.7, 1.6]], { edge: glade }), floor: { edge: glade },
  lawn: { grass: (x, z) => step(0, 0.35, glade(x, z)) * step(0.0, 0.8, z), length: 0.65 },
  people: { cardinal: 30, rummy: 16, ram: 4 },
  build(kit) {
    const gold: [RGB, RGB] = [[0.16, 0.22, 0.03], [0.62, 0.42, 0.06]], red: [RGB, RGB] = [[0.17, 0.11, 0.03], [0.6, 0.085, 0.05]], rose: [RGB, RGB] = [[0.14, 0.16, 0.04], [0.58, 0.2, 0.13]], leaf: [RGB, RGB] = [[0.07, 0.19, 0.03], [0.26, 0.42, 0.07]], wine: [RGB, RGB] = [[0.12, 0.05, 0.04], [0.36, 0.035, 0.06]];
    const beds: [number, number, number, number, number, [RGB, RGB]][] = [
      [-5.1, -1.6, 4.1, 0.95, 80, leaf], [-4.0, -1.5, 3.75, 0.85, 80, red], [-3.0, -1.6, 3.15, 0.75, 70, gold], [-2.1, -1.5, 2.45, 0.65, 60, rose], [-1.3, -1.5, 1.75, 0.55, 50, leaf],
      [-4.9, -0.5, 2.0, 0.75, 60, gold], [-3.8, -0.4, 1.7, 0.7, 56, wine], [-2.7, -0.4, 1.3, 0.6, 50, leaf], [-1.75, -0.4, 0.9, 0.5, 44, gold],
      [2.6, -1.6, 1.25, 0.5, 44, leaf], [3.4, -1.6, 1.95, 0.65, 60, gold], [4.4, -1.6, 2.6, 0.8, 74, red], [5.3, -1.5, 2.9, 0.7, 60, leaf], [3.6, -0.5, 0.95, 0.5, 44, rose], [4.7, -0.4, 1.35, 0.65, 54, gold],
    ];
    kit.herbs((f) => beds.forEach(([x, z, h, w, n, dye], i) => f.rotala(2300 + i * 17, kit.bed, x, z, h, w, n, false, dye, 1.35)));
    const rock = kit.rock({ ...looks.dragon, film: [film[0], 0.25] }, (r) => r.shards([[-0.75, -0.2, 0.62, 0.45, 0.36, 0.3, 0.1, -0.1], [-1.2, 0.35, 0.45, 0.42, 0.33, 0.2, 0.1, -0.1], [2.65, -0.3, 0.5, 0.4, 0.33, -0.2, -0.1, 0.1], [2.95, 0.35, 0.36, 0.33, 0.27, -0.2, -0.1, 0.1], [-2.1, 0.75, 0.34, 0.36, 0.28, 0.2, 0, -0.1]]));
    kit.moss({ rock }, { moss: 0.4, liverwort: 0.6, top: 0 });
    clumps(kit, 'nana', 520, [[-3.0, 0.45, 0.4, 20], [-4.4, 0.6, 0.44, 22], [3.9, 0.45, 0.4, 20], [5.0, 0.6, 0.4, 20]]);
  },
};

const kohaku: Scape = {
  id: 'kohaku', name: 'Kohaku', kind: 'fresh', water: lit(waters.amber, [2.0, 1.5, 2.3, 1.7, [0.75, 0.4, 0.1]]),
  bed: land([[-3.5, -0.8, 0.4, 2.4, 1.7]], { edge: () => -1, rise: 0.8 }), floor: { edge: () => -1, tint: [0.62, 0.42, 0.24] },
  people: { discus: 6, cardinal: 46, angel: 2 },
  build(kit) {
    kit.wood({ twigs: 1.1, key: 3011, tone: [0.75, 0.55, 0.4], limbs: [
      [[-6.2, 2.9, -0.9, 0.62], [-4.7, 1.5, -0.7, 0.52], [-3.2, 0.25, -0.5, 0.42], [-1.6, -0.85, -0.2, 0.3], [0.2, -1.65, 0.1, 0.19], [1.9, -2.15, 0.4, 0.08]],
      [[-4.0, 0.9, -0.6, 0.34], [-2.5, 0.75, -0.9, 0.25], [-0.8, 0.2, -1.2, 0.17], [0.9, -0.1, -1.4, 0.1], [2.5, -0.75, -1.4, 0.03]],
      [[-2.9, 0.0, -0.4, 0.32], [-3.0, -1.0, 0.1, 0.24], [-2.7, -1.8, 0.6, 0.17], [-2.2, -2.4, 0.9, 0.09]],
      [[-4.9, 1.6, -0.7, 0.36], [-4.8, 0.2, -0.3, 0.27], [-5.0, -1.2, 0.1, 0.2], [-4.6, -2.3, 0.4, 0.12]],
      [[6.2, -0.2, -1.5, 0.3], [5.0, -0.95, -1.3, 0.22], [3.9, -1.6, -1.1, 0.13], [2.9, -2.1, -0.9, 0.04]],
    ] });
    kit.blades((b) => b.litter(620, (i) => { const x = -5.8 + 11.6 * b.random(i, 60), z = -2.3 + 4.4 * b.random(i, 61); return b.random(i, 62) < 0.35 + 0.65 * hill(x, z, -2.2, 0.2, 3.3, 1.7) ? [x, z] : undefined; }, 0.42, [[0.3, 0.12, 0.035], [0.42, 0.2, 0.06], [0.2, 0.075, 0.025], [0.5, 0.29, 0.1]]));
  },
};

const toboku: Scape = {
  id: 'toboku', name: 'Toboku', kind: 'fresh', water: lit(waters.green, [2.8, 1.0, 2.2, 1.8, [0.3, 0.38, 0.22]]),
  bed: land([[-3.7, -0.5, 0.5, 2.2, 1.7], [4.3, -0.6, 0.25, 1.8, 1.6]]),
  lawn: { grass: (_x, z) => 0.9 * step(-0.9, 0.3, z), length: 0.75, coin: () => 0.45 },
  people: { rasbora: 24, kuhli: 5, loach: 3, pearl: 4 },
  build(kit) {
    // The plate of roots stands up at a third; the trunk falls away from it to the right.
    const limbs: Limb[] = [[[-4.15, -0.4, -0.5, 0.8], [-3.3, -0.55, -0.48, 0.9], [-2.2, -0.75, -0.4, 0.74], [-0.3, -1.05, -0.2, 0.62], [1.8, -1.4, 0.05, 0.5], [3.7, -1.72, 0.3, 0.38], [5.3, -1.95, 0.5, 0.26]], [[1.4, -1.2, 0.0, 0.26], [2.0, -0.4, -0.25, 0.17], [2.9, 0.15, -0.4, 0.1], [3.6, 0.3, -0.5, 0.03]]];
    const roots: Limb[] = Array.from({ length: 13 }, (_, i) => {
      const r = (k: number) => unitAt(2500 + i, k), a = (i / 13) * 2 * PI + 0.3 * r(0), l = (1.3 + 1.35 * r(1)) * (sin(a) > 0 ? 1.2 : 0.85), dx = -0.55 - 0.5 * r(2);
      const at = (t: number, w: number): Ring => [-3.7 + dx * t * 1.3, max(-2.6, -0.45 + l * t * sin(a) + 0.15 * sin(7 * t + i)), -0.5 + 0.62 * l * t * cos(a), w];
      return [at(0.05, 0.42), at(0.35, 0.25), at(0.65, 0.13), at(1, 0.02)];
    });
    const wood = kit.wood({ limbs, roots, twigs: 0.5, key: 2551 });
    kit.moss({ wood }, { moss: 1.15, top: 0.4, back: -1.5 });
    clumps(kit, 'trident', 560, [[-1.4, 0.1, 0.8, 20], [0.7, 0.2, 0.7, 18], [2.3, 0.35, 0.62, 16], [-2.4, 0.4, 0.95, 20], [-4.8, 0.4, 0.8, 18], [3.9, 0.7, 0.5, 14]]);
    clumps(kit, 'nana', 580, [[-0.6, 0.75, 0.4, 20], [1.6, 0.9, 0.38, 20], [-3.4, 0.9, 0.46, 22]]);
    clumps(kit, 'wendtii', 600, [[5.0, 0.0, 0.8, 16], [-5.3, 0.6, 0.8, 16]]);
  },
};

const stairs: [number, number, number][] = [[1.75, 0.45, 0], [0.95, 0.55, 1], [0.1, 0.6, 2], [-0.75, 0.65, 3], [-1.55, 0.65, 4]];
/** The lip of each terrace at x: they step up to the left and to the rear. */
const lip = (x: number, k: number) => stairs[k][0] + 0.32 * sin(x * 0.9 + k * 1.3) - 0.5 * step(-1, 5.5, x) * k * 0.55 - 0.03 * x;
const paddy = (x: number, z: number) => {
  let y = -2.4;
  for (let k = 0; k < stairs.length; k++) y += stairs[k][1] * (1 - 0.55 * step(-2.5, 5.5, x)) * step(lip(x, k) + 0.05, lip(x, k) - 0.05, z);
  return y + 0.03 * noise(x * 3, z * 3);
};
const tanada: Scape = {
  id: 'tanada', name: 'Tanada', kind: 'fresh', water: lit(waters.mist, [2.9, 0.6, 2.4, 1.6, [0.32, 0.3, 0.22]]),
  bed: paddy, lawn: { grass: () => 0.97, length: 0.62, coin: (x) => 0.12 + 0.1 * sin(x) },
  people: { honey: 7, danio: 14, galaxy: 18 },
  build(kit) {
    // Dry stone walls hold each step.
    const rock = kit.rock({ ...looks.slate, dark: [0.11, 0.105, 0.09], pale: [0.34, 0.32, 0.27], film: [film[0], 0.34] }, (r) => {
      for (let k = 0; k < stairs.length; k++) for (let i = 0; i < 40; i++) {
        const q = (j: number) => unitAt(2700 + k * 50 + i, j), x = -5.9 + (11.8 * (i + 0.5 * q(0))) / 40, z = lip(x, k), h = stairs[k][1] * (1 - 0.55 * step(-2.5, 5.5, x));
        if (z < -2.4 || z > 2.3) continue;
        for (let j = 0; j < 2; j++) r.shards([[x + 0.13 * j, z + 0.06, h * 0.42, 0.2 + 0.07 * q(2 + j), 0.13, 0.03 * (q(4) - 0.5), 0.1 * (q(5) - 0.5), 0.08 * (q(6) - 0.5)]], paddy(x, z + 0.16) + h * (0.42 * j) - 0.06);
      }
    }, false, 2700);
    kit.moss({ rock }, { moss: 0.35, liverwort: 0.4, top: 1.4, back: -2 });
    kit.herbs((f) => { f.rotala(2801, kit.bed, -5.0, -1.9, 1.5, 0.7, 50, false); f.rotala(2831, kit.bed, -3.9, -2.0, 1.0, 0.6, 40, false); });
    clumps(kit, 'nana', 640, [[-3.6, 1.3, 0.34, 18], [1.6, 0.9, 0.3, 16], [3.9, 1.6, 0.34, 18]]);
  },
};

const isle = (x: number, z: number) => 1 - ((x + 1.35) / 3.1) ** 2 - ((z + 0.2) / 1.75) ** 2 + 0.16 * noise(x * 1.7, z * 1.7);
const shima: Scape = {
  id: 'shima', name: 'Shima', kind: 'fresh', water: lit(waters.white, [-1.4, 0.4, 3, 2, [0.12, 0.14, 0.12]]),
  bed: land([[-1.6, -0.5, 1.0, 1.9, 1.1]], { edge: isle, rise: 0.6, dip: 0.35 }), floor: { edge: isle, tint: [1.12, 1.1, 1.02] },
  lawn: { grass: (x, z) => step(0.02, 0.3, isle(x, z)) * step(-0.3, 0.7, z), length: 0.65, coin: () => 0.3 },
  people: { cardinal: 36, hatchet: 8, ram: 4 },
  build(kit) {
    const g: [RGB, RGB] = [[0.07, 0.2, 0.03], [0.24, 0.44, 0.07]], l: [RGB, RGB] = [[0.1, 0.22, 0.03], [0.4, 0.46, 0.08]], r: [RGB, RGB] = [[0.14, 0.13, 0.04], [0.52, 0.15, 0.08]];
    kit.herbs((f) => ([[-1.7, -0.95, 2.9, 0.75, 80, g], [-2.6, -0.9, 2.25, 0.65, 64, l], [-0.75, -0.9, 2.2, 0.65, 64, r], [-3.35, -0.75, 1.35, 0.5, 46, g], [0.15, -0.75, 1.3, 0.55, 48, g], [-1.9, -0.2, 1.35, 0.6, 50, l], [-0.9, -0.15, 1.0, 0.5, 44, g], [0.8, -0.5, 0.75, 0.4, 34, l]] as [number, number, number, number, number, [RGB, RGB]][]).forEach(([x, z, h, w, n, dye], i) => f.rotala(2900 + 17 * i, kit.bed, x, z, h, w, n, false, dye, 1.2)));
    kit.rock({ ...looks.cobble, film }, (s) => s.pebbles([[1.55, 0.35, 0.45, 0.3, 0.36, 0.05, 0.05], [2.15, 0.8, 0.22, 0.14, 0.19, 0, 0], [-3.7, 0.75, 0.38, 0.25, 0.3, 0, -0.05], [-4.35, 0.5, 0.2, 0.13, 0.17, 0, 0], [0.7, 1.05, 0.26, 0.17, 0.22, 0, 0], [3.5, 0.2, 0.15, 0.1, 0.13, 0, 0]]));
    clumps(kit, 'trident', 660, [[-0.2, 0.35, 0.6, 16], [-2.7, 0.35, 0.65, 18]]);
    clumps(kit, 'nana', 670, [[-1.4, 0.7, 0.38, 20], [0.9, 0.55, 0.32, 18], [-3.3, 0.65, 0.34, 18]]);
  },
};

export const more: Scape[] = [domon, mori, matsu, uzu, yamanami, nagare, momiji, kohaku, toboku, tanada, shima];
