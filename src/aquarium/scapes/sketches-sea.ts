import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import { PI, cos, hill, max, noise, sin, step } from '../nature/field';
import type { Kit, Scape } from './kit';
import { land, lit, looks, seas } from './places';
import type { RGB } from './water';

const sand = { edge: () => -1, tint: [1.35, 1.32, 1.22] as RGB };
/** Gorgonians that grow out of a face: x, y, z, height, tilt to the open water, ochre. */
function fans(kit: Kit, side: number, list: [number, number, number, number, number, boolean?][]) {
  list.forEach(([x, y, z, h, rise, ochre], i) => kit.coral((b, f) => f.fan(b.branches, 0, 0, h, 480 + i * 13, ochre), { x, y, z, up: [side, rise, 0.25] }));
}

const laminaria: Scape = {
  id: 'laminaria', name: 'Laminaria', kind: 'sea', water: lit(seas.kelp, [1.3, 1.7, 2.2, 2.2, [0.6, 0.62, 0.2]]),
  bed: land([[-3.8, -0.8, 0.4, 2.2, 1.7]], { rise: 0.8 }), floor: { ...sand, tint: [0.85, 0.82, 0.62] },
  people: { chromis: 22 },
  build(kit) {
    kit.rock({ dark: [0.07, 0.065, 0.05], pale: [0.24, 0.21, 0.16], relief: 'scallop', scale: 0.6, bump: 2.6, crust: [[0.33, 0.1, 0.17], 0.55] }, (r) => r.blobs([[-3.6, -2.0, -0.6, 1.25, 0.75, 0.9], [-4.9, -2.1, 0.0, 0.8, 0.5, 0.7], [-2.2, -2.3, 0.1, 0.7, 0.42, 0.6], [4.3, -2.25, -0.5, 0.95, 0.45, 0.75], [5.3, -2.3, 0.4, 0.5, 0.3, 0.4], [0.4, -2.42, 0.6, 0.35, 0.18, 0.3]]));
    kit.blades((b) => {
      // Columns thick and near to the left, thin and far to the right: a nave with its light off the axis.
      ([[-4.5, 0.2, 0.2, 2.2, 1.15], [-3.3, -0.4, 0.05, 2.4, 1.1], [-2.3, -1.0, 0.3, 2.0, 0.95], [-5.2, -1.2, 0.1, 2.0, 1], [-1.45, -1.7, 0.1, 1.5, 0.7], [3.9, -0.4, 2.9, 2.0, 1.0], [4.95, -0.9, 3.0, 1.8, 0.95], [3.05, -1.7, 3.1, 1.2, 0.66], [5.4, 0.5, 2.8, 1.6, 1.0]] as number[][]).forEach(([x, z, way, raft, size]) => b.kelp(x, z, way, { raft, size, lean: 0.12 + 0.1 * b.random(Math.round(x * 10) + 90, 3) }));
      for (let i = 0; i < 90; i++) {
        const r = (k: number) => b.random(3000 + i, k), x = r(0) < 0.62 ? -5.4 + 4.0 * r(1) : 3.4 + 2.3 * r(1), z = -1.6 + 2.7 * r(2), y = kit.height(x, z), l = 0.35 + 0.6 * r(3);
        b.ribbon(new Vector3(x, y - 0.03, z), { length: l, width: 0.05 + 0.04 * r(4), heading: 6.28 * r(5), bow: 0.8 + 0.6 * r(6), ruffle: 0.6, low: [0.12, 0.025, 0.02], high: r(7) < 0.5 ? [0.36, 0.06, 0.05] : [0.3, 0.2, 0.04] });
      }
    });
  },
};

const rhizophora: Scape = {
  id: 'rhizophora', name: 'Rhizophora', kind: 'sea', water: lit(seas.mangrove, [-2.9, 1.5, 2.2, 1.7, [0.5, 0.55, 0.3]]),
  bed: land([[2.6, -0.6, 0.35, 2.6, 1.7]], { rise: 0.7 }), floor: { ...sand, tint: [0.9, 0.82, 0.6] },
  people: { banggai: 14, copper: 2, mandarin: 3 },
  build(kit) {
    kit.blades((b) => {
      // Prop roots arch down from three trunks above the water. Many stop short of the mud.
      const trunks: [number, number, number, number][] = [[2.5, -0.4, 34, 1.15], [4.95, -1.1, 22, 0.95], [-4.7, -1.5, 14, 0.7]];
      trunks.forEach(([tx, tz, n, scale], j) => {
        for (let i = 0; i < n; i++) {
          const r = (k: number) => b.random(4000 + 60 * j + i, k), a = i * 2.4 + r(0), reach = scale * (0.35 + 2.1 * r(1)), deep = r(2) < 0.62;
          const x1 = max(-5.7, tx + reach * cos(a)), z1 = max(-2.2, tz + 0.75 * reach * sin(a)), floor = deep ? kit.bed(x1, z1) - 0.08 : kit.bed(x1, z1) + 0.5 + 1.9 * r(3), w = scale * (0.035 + 0.08 * r(4) ** 1.6);
          const points = Array.from({ length: 23 }, (_, k) => { const t = k / 22, out = sin((t * PI) / 2) ** 0.8; return new Vector3(tx + (x1 - tx) * out + 0.05 * noise(i * 3.1, t * 6), 2.66 + (floor - 2.66) * t ** 1.25, z1 * out + tz * (1 - out) + 0.05 * noise(t * 6, i * 2.3)); });
          const orange = r(5) < 0.3;
          b.cord(points, (t) => w * (1 - 0.35 * t) * (deep || t < 0.96 ? 1 : 0.4) * (1 + 0.22 * noise(t * 9, i) + 0.5 * step(0.3, 0.6, t) * max(0, noise(t * 17, i * 1.7))), (t, q) => {
            const g = 0.5 + 0.5 * noise(t * 9 + i, q * 1.4);
            return t > 0.5 && orange && g > 0.5 ? [0.42, 0.12, 0.03] : t > 0.35 && g > 0.7 ? [0.2, 0.1, 0.13] : [0.075 + 0.085 * g, 0.05 + 0.055 * g, 0.03 + 0.02 * g];
          }, 0, 9);
          if (deep && r(6) < 0.6) b.cord(Array.from({ length: 9 }, (_, k) => { const t = k / 8, at = points[11]; return new Vector3(at.x + 0.55 * cos(a + 1.1) * sin((t * PI) / 2), at.y + (kit.bed(at.x, at.z) - 0.05 - at.y) * t ** 1.3, at.z + 0.4 * sin(a + 1.1) * sin((t * PI) / 2)); }), (t) => w * 0.55 * (1 - 0.4 * t), () => [0.22, 0.14, 0.08], 0, 6);
        }
      });
      b.litter(170, (i) => { const x = -5.7 + 11.4 * b.random(i, 60), z = -2.2 + 4.2 * b.random(i, 61); return b.random(i, 62) < 0.2 + 0.8 * hill(x, z, 2.7, 0, 2.4, 1.6) ? [x, z] : undefined; }, 0.32, [[0.34, 0.2, 0.05], [0.24, 0.12, 0.04], [0.42, 0.33, 0.09]]);
      for (let i = 0; i < 60; i++) { const r = (k: number) => b.random(4400 + i, k), x = -4.9 + 3.4 * r(0), z = -1.4 + 2.4 * r(1); b.ribbon(new Vector3(x, kit.bed(x, z) - 0.03, z), { length: 0.35 + 0.5 * r(2), width: 0.025, heading: 6.28 * r(3), bow: 0.8, strap: true, low: [0.08, 0.14, 0.03], high: [0.2, 0.32, 0.07] }); }
    });
  },
};

const spelunca: Scape = {
  id: 'spelunca', name: 'Spelunca', kind: 'sea', water: lit(seas.cave, [1.5, 0.75, 1.7, 1.6, [0.05, 0.62, 1.05]]),
  bed: land([[-4.4, 0, 0.5, 1.8, 2], [5.3, 0, 0.45, 1.4, 2]], { rise: 0.6 }), floor: { ...sand, tint: [0.9, 0.95, 1] },
  people: { anthias: 26, cleaner: 3, fire: 4 },
  build(kit) {
    const eye = [1.45, 0.35];
    // The mouth of the cave: rings of rock, the nearer the wider, so that the walls recede to the door.
    const door = (z: number, w: number, h: number, r: number, key: number) => kit.rock({ dark: [0.03, 0.022, 0.028], pale: [0.14, 0.095, 0.1], relief: 'scallop', scale: 0.55, bump: 3, crust: [[0.12, 0.035, 0.06], 0.32] }, (rock) => rock.sweep(Array.from({ length: 15 }, (_, i) => { const a = (i / 15) * 2 * PI, q = 1 + 0.16 * noise(key + 1.3 * cos(a), 1.3 * sin(a)); return [eye[0] + w * q * cos(a) - 0.25 * (z + 2), eye[1] + h * q * sin(a), z, r * (1 + 0.3 * unitAt(key, i))] as [number, number, number, number]; }), { closed: true, rough: 0.9, flat: 0.9, density: 11, sides: 44 }), true, key);
    door(-1.75, 3.1, 2.35, 0.95, 5300);
    door(-0.7, 4.35, 2.9, 1.15, 5320);
    door(0.5, 5.75, 3.2, 1.5, 5340);
    kit.rock({ dark: [0.02, 0.016, 0.022], pale: [0.1, 0.07, 0.08], relief: 'scallop', scale: 0.55, bump: 3 }, (r) => r.blobs([[-5.4, -1.9, 0.6, 1.2, 1.0, 1.4], [-5.6, 1.6, 0.4, 0.9, 1.2, 1.5], [5.7, -1.8, 0.6, 0.9, 1.1, 1.4], [5.8, 1.6, 0.4, 0.7, 1.2, 1.5]]), true, 5360);
    kit.rock({ ...looks.reef, dark: [0.05, 0.04, 0.045], pale: [0.2, 0.15, 0.15] }, (r) => r.blobs([[-3.4, -2.2, 0.3, 0.95, 0.5, 0.7], [-2.1, -2.38, 0.8, 0.5, 0.26, 0.4], [4.7, -2.25, 0.5, 0.75, 0.42, 0.6]]));
    // Orange cups on the shaded lips; they need no light.
    for (let i = 0; i < 26; i++) {
      const q = (k: number) => unitAt(5400 + i, k), a = 1.25 + 3.4 * q(0), far = q(1) < 0.45, w = far ? 2.45 : 3.5, h = far ? 1.7 : 2.0;
      const x = eye[0] + w * cos(a), y = eye[1] + h * sin(a), z = far ? -1.35 : -0.25;
      kit.coral((b, f) => { b.soft.vivid = 1.5; f.tuft(b.soft, 0, 0, 0.3 + 0.26 * q(2), '#7e2205', q(3) < 0.7 ? '#ff8a1c' : '#ffc02e', 40 + i); }, { x, y, z, up: [-cos(a) * 0.8, -sin(a) * 0.8, 0.8] });
    }
    fans(kit, -0.35, [[4.5, -0.9, -0.2, 1.5, 0.75], [-2.0, 1.75, -0.6, 1.1, -0.8]]);
  },
};

const praeceps: Scape = {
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

const gorgonia: Scape = {
  id: 'gorgonia', name: 'Gorgonia', kind: 'sea', water: lit(seas.cliff, [-3.7, 1.9, 2.4, 1.8, [0.02, 0.2, 0.42]]),
  bed: land([], { rise: 0.4 }), floor: { ...sand, tint: [0.7, 0.75, 0.85] },
  people: { anthias: 34 },
  build(kit) {
    // A cliff falls from the upper right corner to the lower left: one diagonal, red fans all along it.
    const edge = (t: number) => [4.4 - 8.6 * t, 1.9 - 4.3 * t ** 0.85] as const;
    kit.rock({ dark: [0.045, 0.045, 0.055], pale: [0.2, 0.18, 0.17], relief: 'crag', scale: 0.7, bump: 3, crust: [[0.3, 0.1, 0.06], 0.4] }, (r) => {
      r.shards(Array.from({ length: 13 }, (_, i) => { const t = i / 12, [x, y] = edge(t), q = (k: number) => unitAt(5600 + i, k); return [x + 0.5, -0.75 + 0.5 * (q(0) - 0.5), max(0.35, (y + 2.4) * (i < 3 ? 0.86 + 0.03 * i : 1.04)), 0.95 + 0.3 * q(1), 0.75 + 0.25 * q(2), -0.55, 0.2, -0.1]; }));
      r.shards([[5.2, 0.1, 2.6, 1.0, 0.7, -0.5, 0.1, -0.1], [3.4, 0.3, 1.7, 0.8, 0.6, -0.5, 0.1, -0.1], [1.7, 0.45, 1.0, 0.65, 0.5, -0.4, 0.1, -0.1], [0.1, 0.5, 0.55, 0.5, 0.4, -0.3, 0.1, -0.1]]);
    });
    for (let i = 0; i < 13; i++) {
      const q = (k: number) => unitAt(5650 + i, k), t = 0.03 + (0.86 * (i + 0.5 * q(0))) / 13, [x] = edge(t), z = -0.55 + 0.75 * q(1), h = (1.75 - 0.95 * t) * (0.75 + 0.45 * q(2));
      kit.coral((b, f) => { b.branches.vivid = 1.35; f.fan(b.branches, 0, 0, h, 700 + i * 7, false); }, { x: x - 0.1, y: kit.height(x - 0.1, z) - 0.08, z, up: [-0.6 - 0.2 * q(3), 0.85, 0.15] });
    }
    for (let i = 0; i < 9; i++) { const q = (k: number) => unitAt(5700 + i, k), x = -2.4 + 7.4 * q(0), z = 0.35 + 0.35 * q(1); kit.coral((b, f) => { b.soft.vivid = 1.3; f.tuft(b.soft, 0, 0, 0.32 + 0.2 * q(2), '#a05a08', '#ffd23c', 120 + i); }, { x, y: kit.height(x, z) - 0.05, z, up: [-0.2, 0.7, 0.7] }); }
  },
};

const laguna: Scape = {
  id: 'laguna', name: 'Laguna', kind: 'sea', water: lit(seas.lagoon, [-2.4, 1.8, 3.2, 1.6, [0.3, 0.42, 0.36]]),
  bed: land([[1.9, -0.4, 0.22, 2.0, 1.4]], { rise: 0.75 }), floor: { ...sand, tint: [1.75, 1.75, 1.62] },
  people: { chromis: 26, damsel: 8, clown: 4, fairy: 4, goby: 3 },
  build(kit) {
    // One coral head on a waist of rock, wider above than below, and a bare floor all round.
    kit.rock(looks.reef, (r) => r.blobs([[1.85, -1.75, -0.5, 0.85, 0.75, 0.75], [2.0, -0.95, -0.5, 1.25, 0.55, 0.95], [1.75, -0.35, -0.55, 1.75, 0.42, 1.15], [0.95, -2.3, 0.35, 0.5, 0.25, 0.4], [3.1, -2.35, 0.1, 0.45, 0.24, 0.4], [-3.4, -2.3, 0.3, 0.34, 0.17, 0.28]], 1.1));
    kit.coral((b, f) => {
      b.hard.vivid = 1.15; b.soft.vivid = 1.15; b.maze.vivid = 1.1;
      f.acropora(b.hard, 1.45, -0.75, 1.35, 1.0, '#a5672c', '#fff0b8', 811, 52, 'table');
      f.acropora(b.hard, 2.95, -0.7, 0.8, 0.75, '#3f63a8', '#bfe0ff', 353, 34, 'horn');
      f.acropora(b.hard, 0.35, -0.55, 0.62, 0.5, '#d5577a', '#ffdbe2', 189, 30, 'brush');
      f.fingers(b.hard, 2.3, -0.05, 0.6, 0.5, '#7a5a2c', '#f4e2a0', 63);
      f.brain(b.maze, 1.25, 0.2, 0.42, '#5a7a3c', '#c8ec72');
      f.tuft(b.soft, 0.55, 0.1, 0.55, '#6c3a52', '#ffc4b8', 1, true);
      f.plates(b.hard, 3.05, 0.05, 0.6, '#9a5f7a', '#ffd9d2');
      f.tuft(b.soft, 1.8, 0.35, 0.42, '#1f5a66', '#6ae8d6', 3);
      f.fingers(b.hard, -3.4, 0.3, 0.3, 0.4, '#8a4a2c', '#ffcfa0', 65);
    });
  },
};

const hortus: Scape = {
  id: 'hortus', name: 'Hortus', kind: 'sea', water: lit(seas.reef, [-3.2, 1.9, 2.8, 1.8, [0.04, 0.3, 0.46]]),
  bed: land([[4.6, -1.2, 1.5, 4.6, 2.6]], { rise: 0.9 }), floor: { ...sand, tint: [1.2, 1.25, 1.25] },
  people: { fairy: 8, regal: 2, goby: 4 },
  build(kit) {
    // A bare slope climbing to the right, and a colony of eels all facing one current.
    kit.blades((b) => {
      for (let i = 0; i < 74; i++) {
        const r = (k: number) => b.random(i, k), x = -3.6 + 8.9 * r(0) ** 0.8, z = -1.9 + 3.4 * r(1), y = kit.bed(x, z), l = (0.45 + 0.95 * r(2)) * (0.6 + 0.5 * step(-3, 3, x)) * (1 - 0.3 * step(0.4, 1.6, z));
        const points = Array.from({ length: 19 }, (_, k) => { const t = k / 18, hook = step(0.62, 1, t); return new Vector3(x - 0.24 * l * sin(t * 2.4) * (0.6 + r(3)) - 0.24 * hook * (0.7 + 0.3 * l), y - 0.05 + l * (t - 0.17 * hook * t), z + 0.05 * sin(t * 4 + i)); });
        b.cord(points, (t) => (0.03 + 0.012 * r(4)) * (t > 0.93 ? 1.05 - 6 * (t - 0.93) : 0.78 + 0.35 * step(0.6, 0.9, t)), (t, a) => { const spot = noise(t * 26 + i, a * 1.6); return t > 0.955 ? [0.05, 0.04, 0.04] : spot > 0.18 ? [0.05, 0.04, 0.036] : [0.36, 0.31, 0.2]; }, 0.25, 8);
      }
    });
    kit.rock(looks.reef, (r) => r.blobs([[-4.6, -2.3, -0.3, 0.7, 0.35, 0.55], [-3.75, -2.42, 0.3, 0.35, 0.18, 0.3]]));
    kit.coral((b, f) => { f.fingers(b.hard, -4.7, -0.3, 0.55, 0.62, '#8a4a2c', '#ffcfa0', 61); f.tuft(b.soft, -4.1, -0.1, 0.36, '#702e48', '#ffb7ac', 9); });
  },
};

export const sea: Scape[] = [laminaria, rhizophora, spelunca, praeceps, gorgonia, laguna, hortus];
