import { Quaternion, Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { skinPart } from '../anatomy';
import { basis, type Paint, type Part } from '../parts';
import { coverAt, lattice, noise, type Crust } from './stonecover';
import { blooms, bump, clamp01, coarse, ease, lerp, placed, thicket, type Seat, type Stem } from './kit';
import { TAU, V } from './shared';

/**
 * Where colonies live: a boulder, a low bank, a shelf, a wall or a roof of reef limestone, drawn
 * from the seed, and the animals that settled on it. A stone is a rounded box whose skin is
 * pushed in and out by its bedding, its cracks and its pores. The same function gives the mesh,
 * the distance to it and the ground under a foot, so what grows on it really follows it.
 *
 * Builders of animals know nothing of the stone: they grow one individual at the origin, foot on
 * y = 0 (`Grow`), and `colony` sets many of them down, each of its own age, posture and share of
 * the vertices. An aquarium can call a builder alone, or bring a ground of its own.
 */
export interface Grow {
  P: Genome['plan'];
  /** Keyed draws: rows below 10 belong to the species, the others to the individual. */
  U(i: number, j?: number): number;
  parts: Part[];
  /** Share of the full number of small organs (pinnules, tentacles) this one can afford. */
  D: number;
  /** Height of the ground at (x, z), in the animal's own space. `off`: how far that place still is from the stone; past an edge there is none to find. */
  ground: ((x: number, z: number) => number) & { off?(x: number, z: number): number };
}
/** One animal on a flat floor. */
export const alone = (P: Genome['plan'], U: Grow['U'], parts: Part[], D = 1): Grow => ({ P, U, parts, D, ground: () => 0 });

/** What all the animals of a colony may spend. */
const VERTICES = 78000;

export type Habit = 'boulder' | 'bank' | 'ledge' | 'wall' | 'roof';
/** Rows and sides of stone `i`: the first is the large one. */
const grid = (i: number) => (i ? [50, 68] : [96, 132]);
const HABITS: Habit[] = ['boulder', 'bank', 'ledge', 'wall', 'roof'];

interface Rock { bed: Vector3; layers: number; step: number; pits: number; seed: number }
interface Stone { c: Vector3; r: Vector3; q: Quaternion; p: number; id: number }

/** How far the skin of a stone stands out at a point of its plain form. Coarse: no pores, for shade. */
function relief(x: number, y: number, z: number, k: Rock, s: number, fine: boolean): number {
  const warp = noise(x * 1.7, y * 1.7, z * 1.7, s) - 0.5;
  let h = 0.36 * (noise(x * 1.15 + 9, y * 1.15, z * 1.15, s) - 0.5) + 0.2 * warp;
  // Bedding: the layers weather back at different rates and leave steps.
  const t = (x * k.bed.x + y * k.bed.y + z * k.bed.z) * k.layers + 1.5 * warp, f = t - Math.floor(t);
  h += k.step * (ease(0, 0.16, f) - ease(0.45, 1, f)) * (0.4 + 0.9 * lattice(Math.floor(t), 1, 1, s));
  const knob = noise(x * 3.4, y * 3.4 + 5, z * 3.4, s), crack = Math.abs(noise(x * 2.1 + 3, y * 2.1, z * 2.1 + 7, s) - 0.5);
  h += 0.13 * (knob - 0.5) - 0.1 * (1 - ease(0, 0.045, crack));
  if (!fine) return h;
  const pore = noise(x * 7.3, y * 7.3, z * 7.3 + 2, s);
  return h - k.pits * ease(0.44, 0.2, pore) + 0.045 * (noise(x * 14, y * 14, z * 14, s) - 0.5);
}

/**
 * How far the mesh of a stone reaches along a direction, from how far its form does (`e` is where the form reads its
 * direction). The mesh is flat between its points: over a crack it hangs high, beside one it lies low, and what
 * settles on a stone settles on what is drawn.
 */
function faceted(rows: number, sides: number, e: Vector3, reach: () => number): (d: Vector3) => number {
  const kept = new Float32Array((rows + 1) * sides);
  const corner = (i: number, j: number) => { const k = i * sides + (j % sides); if (!kept[k]) { const th = (i / rows) * Math.PI, w = Math.sin(th), a = ((j % sides) / sides) * TAU; e.set(-Math.cos(th), -w * Math.sin(a), w * Math.cos(a)); kept[k] = reach(); } return kept[k]; };
  return (d) => {
    const x = (Math.acos(Math.min(Math.max(-d.x, -1), 1)) / Math.PI) * rows, y = ((Math.atan2(-d.y, d.z) / TAU + 1) % 1) * sides, i = Math.min(Math.floor(x), rows - 1), j = Math.min(Math.floor(y), sides - 1);
    return lerp(lerp(corner(i, j), corner(i, j + 1), y - j), lerp(corner(i + 1, j), corner(i + 1, j + 1), y - j), x - i);
  };
}

export interface Reef {
  habit: Habit; parts: Part[];
  /** Distance to the nearest stone, fine relief included. */
  sd(p: Vector3): number;
  /** The same to the stones as they are drawn. */
  drawn(p: Vector3): number;
  normal(p: Vector3): Vector3;
  /** The way the settled side looks. */
  face: Vector3;
  /** A point of the skin of stone `i`, seen from its middle along `d`. */
  skin(i: number, d: Vector3): Vector3;
  stones: number;
  /** The small life of the stone, where `open` leaves room for it. */
  life(open: (p: Vector3) => boolean): Part[];
}

function stand(habit: Habit, U: Grow['U'], S: number): Omit<Stone, 'q' | 'p' | 'id'>[] {
  const j = (k: number, a: number, b: number) => lerp(a, b, U(4, k)), side = U(4, 0) < 0.5 ? -1 : 1, v = (x: number, y: number, z: number) => V(x * side, y, z).multiplyScalar(S), r = (x: number, y: number, z: number) => V(x, y, z).multiplyScalar(S);
  switch (habit) {
    case 'boulder': return [{ c: v(0, 0, 0), r: r(j(1, 0.95, 1.2), j(2, 0.55, 0.85), 0.85) }, { c: v(j(3, 0.8, 1.05), -0.3, 0.3), r: r(j(4, 0.38, 0.6), 0.36, 0.42) }, { c: v(-0.85, j(5, -0.4, -0.2), -0.1), r: r(0.45, j(6, 0.25, 0.45), 0.5) }];
    case 'bank': return [{ c: v(0, 0, 0), r: r(j(1, 1.4, 1.7), 0.32, 0.85) }, { c: v(j(2, 0.4, 0.8), 0.12, -0.25), r: r(0.6, j(3, 0.3, 0.5), 0.5) }, { c: v(j(4, -0.9, -0.6), 0.08, 0.1), r: r(0.5, 0.3, 0.48) }];
    case 'ledge': return [{ c: v(0, 0, 0.1), r: r(j(1, 1.15, 1.45), j(2, 0.2, 0.3), 0.72) }, { c: v(j(3, -0.35, 0.35), -0.3, -0.52), r: r(1.1, j(4, 0.75, 1), 0.36) }, { c: v(j(5, 0.35, 0.75), j(6, -0.72, -0.6), -0.05), r: r(0.62, 0.17, 0.5) }];
    case 'wall': return [{ c: v(0, 0, 0), r: r(j(1, 0.95, 1.2), j(2, 1.15, 1.4), 0.42) }, { c: v(j(3, 0.4, 0.7), j(4, -0.9, -0.5), 0.2), r: r(0.52, 0.42, 0.36) }, { c: v(j(5, -0.8, -0.5), j(6, 0.5, 0.9), 0.1), r: r(0.45, 0.4, 0.34) }];
    default: return [{ c: v(0, 0, 0), r: r(j(1, 1.25, 1.5), j(2, 0.3, 0.42), 0.72) }, { c: v(j(3, -1.25, -1.05), -0.75, -0.12), r: r(j(4, 0.3, 0.42), 0.95, 0.42) }, { c: v(j(5, 0.4, 0.8), 0.3, -0.05), r: r(0.6, 0.34, 0.5) }];
  }
}

/** The stone alone. `S` is its size; `only` limits where a species lives. */
export function reef(U: Grow['U'], S: number, only: Habit[] = HABITS): Reef {
  const habit = only[Math.floor(U(5) * only.length)], seed = Math.floor(U(6) * 1e6), dip = (U(6, 1) - 0.5) * 0.9;
  const rock: Rock = { bed: V(Math.sin(dip), Math.cos(dip), (U(6, 2) - 0.5) * 0.5).normalize(), layers: 2 + 3.5 * U(6, 3), step: 0.03 + 0.1 * U(6, 4) ** 2, pits: 0.05 + 0.17 * U(6, 5), seed };
  const stones: Stone[] = stand(habit, U, S).map((s, i) => ({ ...s, id: seed + i * 31, p: 2.3 + 1.3 * U(6, 10 + i), q: new Quaternion().setFromAxisAngle(V(U(6, 20 + i) - 0.5, (U(6, 30 + i) - 0.5) * 2, U(6, 40 + i) - 0.5).normalize(), 0.12 + 0.2 * U(6, 50 + i)) }));
  const inv = stones.map((s) => s.q.clone().invert()), e = new Vector3(), b = new Vector3(), g = new Vector3();
  /** The plain form of stone `s` along direction `e`: its point `b` and the cosine of its normal there. */
  const plain = (s: Stone, d: Vector3) => {
    const x = Math.abs(d.x / s.r.x), y = Math.abs(d.y / s.r.y), z = Math.abs(d.z / s.r.z), k = (x ** s.p + y ** s.p + z ** s.p) ** (-1 / s.p);
    b.copy(d).multiplyScalar(k);
    g.set(Math.sign(d.x) * (x * k) ** (s.p - 1) / s.r.x, Math.sign(d.y) * (y * k) ** (s.p - 1) / s.r.y, Math.sign(d.z) * (z * k) ** (s.p - 1) / s.r.z).normalize();
    return Math.max(g.dot(b) / b.length(), 0.4);
  };
  const reach = (s: Stone, fine: boolean) => { const cos = plain(s, e), l = b.length(); return l + relief(b.x, b.y, b.z, rock, s.id, fine) / cos; };
  const one = (i: number, x: number, y: number, z: number, fine: boolean) => {
    const s = stones[i]; e.set(x, y, z).sub(s.c).applyQuaternion(inv[i]); const l = e.length() || 1e-6; e.divideScalar(l);
    const cos = plain(s, e), far = l - b.length(); if (far * cos > 0.6) return far * cos - 0.3;
    return far * cos - relief(b.x, b.y, b.z, rock, s.id, fine);
  };
  const sd = (p: Vector3) => { let d = 9; for (let i = 0; i < stones.length; i++) d = Math.min(d, one(i, p.x, p.y, p.z, true)); return d; };
  const skin = (i: number, d: Vector3) => { const s = stones[i]; e.copy(d).applyQuaternion(inv[i]).normalize(); const l = reach(s, true); return e.clone().multiplyScalar(l).applyQuaternion(s.q).add(s.c); };
  const grids = stones.map((s, i) => { const [rows, sides] = grid(i); return faceted(rows, sides, e, () => reach(s, true)); }), way = new Vector3();
  const drawn = (p: Vector3) => {
    let d = 9;
    stones.forEach((s, i) => { way.copy(p).sub(s.c).applyQuaternion(inv[i]); const l = way.length() || 1e-6, far = grids[i](way.divideScalar(l)); e.copy(way); d = Math.min(d, (l - far) * plain(s, e)); });
    return d;
  };
  const pink = U(7), turf = U(7, 1), rust = U(7, 2), dark = U(7, 3), face = habit === 'wall' ? V(0, 0.25, 1) : habit === 'roof' ? V(0, -0.75, 0.65) : V(0, 1, 0.25); face.normalize();
  const crust: Crust = { seed, pink, turf, rust, dark, roof: habit === 'roof', fine: 1 };
  const parts = stones.map((s, i): Part => {
    const at = (u: number, a: number, out: number[]) => { const th = u * Math.PI, r = Math.sin(th); e.set(-Math.cos(th), -r * Math.sin(a), r * Math.cos(a)); const l = reach(s, true); e.multiplyScalar(l).applyQuaternion(s.q).add(s.c); out[0] = e.x; out[1] = e.y; out[2] = e.z; };
    const part = skinPart({
      rows: grid(i)[0], sides: grid(i)[1], g: 1, free: 0, balls: [s.c.x, s.c.y, s.c.z, Math.max(s.r.x, s.r.y, s.r.z) * 1.15], thick: () => s.r.y, at, core: (_u, _a, out) => { out[0] = s.c.x; out[1] = s.c.y; out[2] = s.c.z; },
      paint: crusts(crust, (x, y, z) => noise((x - s.c.x) * 7.3, (y - s.c.y) * 7.3, (z - s.c.z) * 7.3 + 2, s.id)),
    });
    part.sd = (x, y, z) => one(i, x, y, z, false);
    return part;
  });
  const normal = (p: Vector3) => { const h = 0.07, q = p.clone(), f = (x: number, y: number, z: number) => { q.set(p.x + x, p.y + y, p.z + z); return sd(q); }; return V(f(h, 0, 0) - f(-h, 0, 0), f(0, h, 0) - f(0, -h, 0), f(0, 0, h) - f(0, 0, -h)).normalize(); };
  parts[0].habit = habit;
  parts[0].crust = crust;
  const out: Reef = {
    habit, parts, sd, drawn, normal, face, skin, stones: stones.length,
    life: (open) => [...lodgers(out, U, turf, open), ...settlers((i, j = 0) => lattice(i, j, 11, seed), 58, 0.5 * S, (i) => { const p = skin(i % stones.length, dirOf(lattice(20, i, 11, seed), lattice(21, i, 11, seed))); return sd(p) < -0.02 || !open(p) ? null : { p, n: normal(p) }; }, drawn)],
  };
  return out;
}

type Draw = (i: number, j?: number) => number;
/** Paint of a stone, and the numbers of it for whoever carries its cover on (render/reefShape.ts). */
const crusts = (crust: Crust, pore: (x: number, y: number, z: number) => number) => (_u: number, _a: number, m: { px: number; py: number; pz: number; ny: number; nz: number }, p: Paint) => {
  coverAt(crust, m.px, m.py, m.pz, m.ny, m.nz, pore(m.px, m.py, m.pz), 0, p);
  p.grow = -1 - 0.9 * crust.dark;
};

/** The small stone a single animal stands on, foot at the origin, with what lives on it. */
export function perch(r: number, seed: number, flat = 0.55): Part[] {
  const id = 7919 + seed * 131, U: Draw = (i, j = 0) => lattice(i, j, 5, id), e = new Vector3(), b = new Vector3();
  const rock: Rock = { bed: V((U(1) - 0.5) * 0.6, 1, (U(2) - 0.5) * 0.6).normalize(), layers: 1.6 + 1.6 * U(3), step: 0.05 + 0.06 * U(4), pits: 0.06 + 0.12 * U(5), seed: id };
  const wide = 0.95 + 0.25 * U(6), deep = 0.85 + 0.2 * U(7);
  const reach = (fine: boolean) => {
    const k = ((Math.abs(e.x) / wide) ** 2.5 + (Math.abs(e.y) / flat) ** 2.5 + (Math.abs(e.z) / deep) ** 2.5) ** (-1 / 2.5);
    b.copy(e).multiplyScalar(k);
    // The foot of the animal sits on the crown: the relief stays low there.
    return k + relief(b.x + 3, b.y, b.z, rock, id, fine) * 0.8 * (1 - 0.8 * ease(0.8, 0.98, e.y));
  };
  const crust: Crust = { seed: id, pink: U(8), turf: U(9), rust: U(10), dark: U(11) * 0.7, roof: false, fine: 0.8 / r };
  const [rows, sides] = [64, 88], far = faceted(rows, sides, e, () => reach(true));
  const stone = skinPart({
    rows, sides, g: 1, free: 0, balls: [0, 0, 0, r * 1.15], thick: () => r * flat, core: (_u, _a, out) => { out[0] = out[1] = out[2] = 0; },
    at: (u, a, out) => { const th = u * Math.PI, w = Math.sin(th); e.set(-Math.cos(th), -w * Math.sin(a), w * Math.cos(a)); const l = reach(true) * r; out[0] = e.x * l; out[1] = e.y * l; out[2] = e.z * l; },
    paint: crusts(crust, (x, y, z) => noise((x / r) * 7.3, (y / r) * 7.3, (z / r) * 7.3 + 2, id)),
  });
  stone.crust = crust;
  stone.sd = (x, y, z) => { const l = Math.hypot(x, y, z) || 1e-6; e.set(x / l, y / l, z / l); return (l - reach(false) * r) * 0.8; };
  const at = (d: Vector3) => { e.copy(d); return d.clone().multiplyScalar(reach(true) * r); };
  const normal = (p: Vector3) => { const h = 0.05 * r, g = (x: number, y: number, z: number) => stone.sd(p.x + x, p.y + y, p.z + z); return V(g(h, 0, 0) - g(-h, 0, 0), g(0, h, 0) - g(0, -h, 0), g(0, 0, h) - g(0, 0, -h)).normalize(); };
  const life = settlers(U, 26, r * 0.62, (i) => { const d = dirOf(U(20, i), U(21, i)); if (d.y > 0.72) return null; const p = at(d); return { p, n: normal(p) }; }, (p) => { const l = p.length() || 1e-6; return l - far(p.clone().divideScalar(l)) * r; });
  return [stone, ...life];
}

/**
 * Small life on bare stone: cup corals in clusters, white worm tubes that creep and lift their
 * mouths, blades of weed on what faces up. `s` is the size of the stone, `seat` a place on it, `sd`
 * the distance to its skin.
 */
function settlers(U: Draw, many: number, s: number, seat: (i: number) => { p: Vector3; n: Vector3 } | null, sd: (p: Vector3) => number): Part[] {
  const cups: Seat[] = [], tubes: Stem[] = [], blades: Stem[] = [], x = new Vector3(), y = new Vector3();
  for (let i = 0; i < many; i++) {
    const at = seat(i); if (!at || at.n.z < -0.35) continue;
    const { p, n } = at, pick = U(30, i), size = s * (0.6 + 0.8 * U(31, i)); [x, y].forEach((v, k) => v.copy(basis(n)[k]));
    const aside = (a: number, l: number, r: number) => bed(p.clone().addScaledVector(x, Math.cos(a) * l).addScaledVector(y, Math.sin(a) * l), n, r, sd);
    if (pick < 0.36) {
      const m = 2 + Math.floor(5 * U(32, i));
      for (let k = 0; k < m; k++) { const a = k * 2.4 + pick * 40, l = k ? size * 0.2 * Math.sqrt(k) : 0, r = size * 0.12 * (0.65 + 0.6 * U(33, i * 8 + k)); const q = aside(a, l, 0.4 * r); if (!q) continue;
        // It leans, so its foot goes in until the high side is under too.
        const up = n.clone().addScaledVector(x, 0.35 * Math.cos(a) * (k ? 1 : 0)).addScaledVector(y, 0.35 * Math.sin(a) * (k ? 1 : 0)).normalize(), [e, f] = basis(up), c = new Vector3(); q.copy(into(q, n, 0.16 * r, 0.4 * r, sd) ?? q);
        let high = -9; for (let j = 0; j < 6; j++) high = Math.max(high, sd(c.copy(q).addScaledVector(e, 0.4 * r * Math.cos(j * 1.047)).addScaledVector(f, 0.4 * r * Math.sin(j * 1.047))));
        const p = into(q, up, Math.min(Math.max(high + 0.003, 0.05 * r), 0.45 * r), 0.36 * r, sd); if (p && sd(c.copy(p).addScaledVector(up, -0.3 * r)) < -0.12 * r) cups.push({ p, n: up, r, phase: i + k }); }
    } else if (pick < 0.62) {
      const m = 1 + Math.floor(3 * U(34, i));
      for (let k = 0; k < m; k++) { const a = U(35, i * 4 + k) * TAU, l = size * (0.22 + 0.24 * U(36, i * 4 + k)); const t = size * 0.032, from = aside(a, -l, t), via = aside(a + 0.7, l * 0.45, t), to = p.clone().addScaledVector(x, Math.cos(a) * l * 0.5).addScaledVector(y, Math.sin(a) * l * 0.5).addScaledVector(n, l * 0.55); const foot = from && into(from, n, 1.3 * t, 0.75 * t, sd); if (foot && via) tubes.push({ from: foot, via: via.addScaledVector(n, 2 * t), to, r: t }); }
    } else if (n.y > 0) {
      for (let k = 0; k < 6; k++) { const a = k * 2.4, l = size * (0.2 + 0.26 * U(37, i * 8 + k)), t = n.clone().multiplyScalar(0.8).add(V(0, 0.5, 0)).addScaledVector(x, 0.6 * Math.cos(a)).addScaledVector(y, 0.6 * Math.sin(a)).normalize(); const root = aside(a, 0.02 * s, 0.02 * size), foot = root && into(root, n, 0.075 * size, 0.04 * size, sd); if (root && foot) blades.push({ from: foot, via: root.clone().addScaledVector(t, l * 0.6), to: root.clone().addScaledVector(t, l).add(V(0, -0.2 * l, 0)), r: size * 0.045 }); }
    }
  }
  const out: Part[] = [];
  if (cups.length) out.push(blooms(cups, { lobes: 7, sides: 12, cut: 0.4, lift: 1.5, deep: 0.3, paint: (row, a, _k, p) => { p.thin = row > 2 ? 0.5 : 0.1; p.tip = row >= 3 && row < 6 ? 0.85 : 0.15; p.pale = row < 2 ? 0.5 : row === 3 ? 0.35 * (0.5 + 0.5 * Math.cos(7 * a)) : 0; p.hollow = row === 6 ? 1 : row < 1 ? 0.5 : 0; } }));
  if (tubes.length) out.push(thicket(tubes, { rows: 8, sides: 7, tip: -0.8, r: (q) => (q > 0.97 ? 0.7 : 0.75 + 0.35 * q), form: (q) => 1 + 0.08 * Math.sin(q * 60), paint: (q, _a, _k, p) => { p.grow = -1; p.pale = 1; p.hollow = q > 0.97 ? 1 : 0.25 * (1 - q); } }));
  if (blades.length) out.push(thicket(blades, { rows: 5, sides: 6, oval: [1, 0.16], r: (q) => 0.35 + 1.1 * Math.sin(Math.PI * Math.min(0.12 + 0.86 * q, 1)) ** 0.8, paint: (q, _a, k, p) => { p.grow = -1; p.tip = k % 5 ? 0.9 : 0; p.mark = k % 5 ? 0 : 0.9; p.pale = 0.12 * q; p.fx = 0.015 * s * q * q; p.phase = k; } }));
  for (const p of out) { p.lodger = true; const site = p.site!; p.site = (u, a, q) => { site(u, a, q); q.f = 0; }; }
  return out;
}

/**
 * Sets a foot of radius `r` down on the stones along `n`, and into them until its whole ring is below the skin. Nothing
 * where it does not come to rest: a cluster is wider than the flat it was given, and past an edge there is only water.
 */
export function bed(p: Vector3, n: Vector3, r: number, sd: (p: Vector3) => number): Vector3 | null {
  for (let i = 0; i < 6; i++) { const d = sd(p); if (Math.abs(d) < 0.004) break; p.addScaledVector(n, -0.8 * d); }
  if (Math.abs(sd(p)) > 0.012) return null;
  const [x, y] = basis(n), q = new Vector3();
  for (let sunk = 0; sunk < 1.3 * r + 0.012;) {
    let high = -9; for (let j = 0; j < 6; j++) high = Math.max(high, sd(q.copy(p).addScaledVector(x, r * Math.cos(j * TAU / 6)).addScaledVector(y, r * Math.sin(j * TAU / 6))));
    if (high < -0.004) return p;
    const step = Math.max(high + 0.006, 0.15 * r); p.addScaledVector(n, -step); sunk += step;
  }
  return null;
}

/** A foot of radius `r` further in by `d` along `n`; less where the stone is thin or cracked and it would come out again, nothing where it never gets in. */
function into(p: Vector3, n: Vector3, d: number, r: number, sd: (p: Vector3) => number): Vector3 | null {
  const [x, y] = basis(n), q = new Vector3(), c = new Vector3();
  for (let k = 1; k > 0.1; k -= 0.2) {
    q.copy(p).addScaledVector(n, -d * k); let high = sd(q);
    for (let j = 0; j < 6; j++) high = Math.max(high, sd(c.copy(q).addScaledVector(x, r * Math.cos(j * TAU / 6)).addScaledVector(y, r * Math.sin(j * TAU / 6))));
    if (high < -0.002) return q;
  }
  return null;
}

/** What settles first: tufts of red and green turf in the cracks, and small volcanoes of lime. */
function lodgers(r: Reef, U: Grow['U'], turf: number, open: (p: Vector3) => boolean): Part[] {
  const tufts: Stem[] = [], cones: Stem[] = [], many = Math.round(30 + 60 * turf);
  for (let i = 0; i < many; i++) {
    const p = r.skin(i % r.stones, dirOf(U(8, i * 3), U(8, i * 3 + 1))), n = r.normal(p); if (n.z < -0.3 || r.sd(p) < -0.05 || !open(p)) continue;
    if (i % 5 === 0) for (let k = 0; k < 4; k++) { const q = p.clone().add(V(U(9, i * 8 + k) - 0.5, U(9, i * 8 + k + 4) - 0.5, U(9, i * 8 + k + 2) - 0.5).multiplyScalar(0.22)); const s = 0.018 + 0.02 * U(9, i + k * 91); if (bed(q, n, s, r.drawn)) cones.push({ from: q.clone().addScaledVector(n, -0.4 * s), to: q.clone().addScaledVector(n, 1.7 * s), r: s }); }
    else { const root = bed(p.clone(), n, 0.012, r.drawn); for (let k = 0; k < 7; k++) { const a = k * 2.4, l = 0.05 + 0.07 * U(9, i * 8 + k), t = V(Math.cos(a), 0.4, Math.sin(a)).addScaledVector(n, 1.1).normalize(); if (root) tufts.push({ from: root.clone().addScaledVector(t, -0.008), via: p.clone().addScaledVector(t, l * 0.6), to: p.clone().addScaledVector(t, l * 0.8).addScaledVector(V(Math.cos(a), -0.2, Math.sin(a)), l * 0.4), r: 0.009 }); } }
  }
  const out: Part[] = [];
  if (tufts.length) out.push(thicket(tufts, { rows: 3, sides: 4, r: (q) => 1.1 - 0.7 * q, paint: (q, _a, k, p) => { p.grow = -1; p.tip = k % 4 ? 0.6 : 0; p.mark = k % 4 ? 0 : 0.9; p.pale = 0.3 * q; p.fx = 0.01 * q; p.phase = k; } }));
  if (cones.length) out.push(thicket(cones, { rows: 5, sides: 12, tip: -1, r: (q) => (q < 0.85 ? 1 - 0.65 * q : 0.22), form: (q, a, k) => 1 + 0.09 * (1 - q) * (Math.cos(3 * a + k) + 0.5 * Math.cos(2 * a - 2 * k)), paint: (q, _a, _k, p) => { p.grow = -1; p.pale = 0.95; p.hollow = q > 0.85 ? 1 : 0; } }));
  for (const p of out) { const site = p.site!; p.site = (u, a, s) => { site(u, a, s); s.f = 0; }; }
  return out;
}
const dirOf = (a: number, b: number) => { const y = 1 - 2 * a, r = Math.sqrt(1 - y * y); return V(r * Math.cos(b * TAU), y, r * Math.sin(b * TAU)); };

export interface Settle {
  /** How many, fewest and most. */
  n: [number, number];
  /** Radius an animal needs round its foot, and radius of the foot itself, both at full size. */
  room: number; foot: number;
  /** Size of the largest, and of the smallest as a share of it. */
  size?: number; young?: number;
  /** Total of the detail shares. */
  budget?: number;
  habits?: Habit[];
  /** How much they turn from the slope of the stone towards the light (or hang, under a roof). */
  rise?: number;
  /** The base spreads over the stone as a crust, painted so. */
  crust?(u: number, a: number, p: Paint): void;
}

/** Where the stone falls away under a member of the bunch it stands further in. A broad foot (`r`) stands on the lowest ground under it. */
export const standing = (ground: Grow['ground']) => (x: number, z: number, r = 0) => {
  const at = (x: number, z: number) => (ground.off && ground.off(x, z) > Math.max(0.3 * r, 0.02) ? -9 : ground(x, z));
  const low = () => { let h = at(x, z); if (r) for (let k = 0; k < 8; k++) h = Math.min(h, at(x + r * Math.cos(k * 0.785), z + r * Math.sin(k * 0.785))); return h; };
  let h = low(); for (let i = 0; i < 12 && h < (r ? -0.5 : -0.25); i++) { x *= 0.8; z *= 0.8; h = low(); } return V(x, Math.max(h, -0.7), z);
};

export function colony<T>(P: Genome['plan'], U: Grow['U'], parts: Part[], o: Settle, grow: (g: Grow) => T): { made: T; reef: Reef } {
  const n = Math.round(lerp(o.n[0], o.n[1], U(3, 1))), big = o.size ?? 0.8, young = o.young ?? 0.4;
  // Many young, few old, one eldest.
  const ages = Array.from({ length: n }, (_v, k) => (k ? lerp(young, 0.88, U(3, 10 + k) ** 1.4) : 1)).sort((a, b) => b - a), sum = ages.reduce((s, a) => s + a ** 1.3, 0);
  const area = Math.sqrt(ages.reduce((s, a) => s + (a * big * o.room) ** 2, 0)), R = reef(U, Math.min(Math.max(0.86 * area, 0.55), 1.2), o.habits), roof = R.habit === 'roof', wall = R.habit === 'wall';
  // Places on the settled side: open, facing out, with room between the neighbours.
  const spots: { p: Vector3; n: Vector3; flat: number }[] = [], ring = new Vector3(), foot = Math.max(o.foot, 0.2) * big * 0.8;
  for (let i = 0; i < 420; i++) { const p = R.skin(i % 5 < 3 ? 0 : (i % 5) - 2, dirOf(U(12, i), U(13, i))); if (R.sd(p) < -0.02) continue; const v = R.normal(p); if (v.dot(R.face) < 0.66 || (roof && v.y > -0.1)) continue;
    // How well the ground there carries a foot: an edge or a crack does not.
    const [x, y] = basis(v); let off = 0; for (let k = 0; k < 6; k++) off += Math.abs(R.sd(ring.copy(p).addScaledVector(x, Math.cos(k * 1.047) * foot).addScaledVector(y, Math.sin(k * 1.047) * foot))) / 6; spots.push({ p, n: v.clone(), flat: off / foot }); }
  const taken: { p: Vector3; r: number; foot: number }[] = [];
  let made: T | undefined;
  ages.forEach((age, k) => {
    const s = age * big, r = o.room * s;
    let best = -1, top = -9;
    spots.forEach((c, i) => {
      let gap = 9, near = 9; for (const t of taken) { const d = t.p.distanceTo(c.p); gap = Math.min(gap, d / (t.r + r)); near = Math.min(near, d - t.r - r); }
      // The eldest near the middle and behind, the young in front and at the edges; all close together.
      const mid = Math.abs(c.p.x) * (k ? 0.12 : 0.9), depth = (wall || roof ? 0 : (k ? 0.25 + 0.4 * (k / n) : -0.4)) * c.p.z * 0.9;
      const q = (gap < 0.85 ? 4 * (gap - 0.85) : 0) - 0.35 * Math.max(Math.min(near, 9), 0) * (k ? 1 : 0) - mid + depth + c.n.dot(R.face) * 0.6 - 1.6 * c.flat + 0.5 * U(14, i * 16 + k);
      if (q > top) { top = q; best = i; }
    });
    if (best < 0 || (k > 1 && top < -1.6)) return;
    const seat = spots[best]; taken.push({ p: seat.p, r, foot: o.foot * s });
    const pull = roof ? V(0, -0.8, 0.45) : V(0, 1, 0.12), y = seat.n.clone().lerp(pull.normalize(), o.rise ?? 0.45).add(V(U(15, k) - 0.5, 0, U(16, k) - 0.5).multiplyScalar(0.35)).normalize();
    // The front of an animal looks at the lens; where it grows towards the lens, its front looks up.
    const front = V(0, y.z ** 2, 1 - y.z ** 2 * 0.9).applyAxisAngle(V(0, 1, 0), (U(17, k) - 0.5) * 1.5), z = front.addScaledVector(y, -front.dot(y)).normalize(), x = new Vector3().crossVectors(y, z);
    const turn = { p: seat.p.clone(), x, y, z, s }, w = new Vector3();
    let roofed = 0.5;
    const ground: Grow['ground'] = (gx: number, gz: number) => {
      let h = roofed; for (let i = 0; i < 9; i++) { w.copy(seat.p).addScaledVector(x, gx * s).addScaledVector(z, gz * s).addScaledVector(y, h * s); h -= (0.85 * R.drawn(w)) / s; if (h < -0.7) return -0.7; } return h;
    };
    ground.off = (gx, gz) => { const h = ground(gx, gz); return Math.abs(R.drawn(w.copy(seat.p).addScaledVector(x, gx * s).addScaledVector(z, gz * s).addScaledVector(y, h * s))) / s; };
    // Under a ledge the search must start below the ledge, or the animal stands on that, or on nothing.
    const astray = () => Math.max(Math.abs(ground(0, 0)) - 0.12, 0) + Math.max(ground.off!(0, 0) - 0.03, 0);
    if (astray()) { let best = roofed, least = astray(); for (const t of [0.35, 0.24, 0.16, 0.1, 0.05]) { roofed = t; const e = astray(); if (e < least) { least = e; best = t; } if (!e) break; } roofed = best; }
    const holds = (gx: number, gz: number, h: number) => R.drawn(w.copy(seat.p).addScaledVector(x, gx * s).addScaledVector(z, gz * s).addScaledVector(y, h * s)) < 0.02 * s;
    const own: Part[] = [], D = Math.min((o.budget ?? 1.3) * (age ** 1.3 / sum), 0.95), i0 = k * 4096;
    const vary = (key: 'tall' | 'flare' | 'reach' | 'size', at: number) => clamp01(P[key] * lerp(0.6, 1.2, U(at, k)) * lerp(0.75, 1, age));
    made = grow({ P: { ...P, tall: vary('tall', 18), flare: vary('flare', 19), reach: vary('reach', 20) }, U: (i, j = 0) => U(i < 10 ? 100 + i : 120 + i, i < 10 ? j : j + i0), parts: own, D, ground }) ?? made;
    if (o.crust) {
      const f = o.foot, lobes = 3 + Math.floor(4 * U(21, k)), ph = U(22, k) * TAU, wish = (a: number) => f * (1.15 + 0.22 * Math.sin(lobes * a + ph) + 0.12 * Math.sin((2 * lobes + 1) * a - ph));
      // It creeps outwards from the foot in small steps and stops where the stone rises or falls too steeply to follow, breaks off, or is not there:
      // flesh spreads, it does not hang from a crest like a torn sheet.
      const SPOKES = 36, RINGS = 12, middle = ground(0, 0), rim = Array.from({ length: SPOKES }, (_v, i) => {
        const a = (i / SPOKES) * TAU, far = wish(a), step = 0.07 * f; let e = 0.05 * f, last = middle;
        for (let d = step; d <= far; d += step) { const gx = Math.cos(a) * d, gz = -Math.sin(a) * d, h = ground(gx, gz); if (Math.abs(h - last) > 1.1 * step || h < -0.6 * f || !holds(gx, gz, h - 0.05 * f)) break; e = d; last = h; }
        return e;
      });
      // A round outline: no spoke stands out from its neighbours.
      const even = () => {
        for (let pass = 0; pass < 6; pass++) for (let i = 0; i < SPOKES; i++) rim[i] = Math.min(rim[i], (rim[(i + SPOKES - 1) % SPOKES] + rim[(i + 1) % SPOKES]) / 2 + 0.035 * f);
        for (let pass = 0; pass < 5; pass++) { const was = Array.from(rim); for (let i = 0; i < SPOKES; i++) rim[i] = 0.5 * was[i] + 0.25 * (was[(i + SPOKES - 1) % SPOKES] + was[(i + 1) % SPOKES]); }
      };
      // It is one saucer, the slope and the one bend that fit the stone best, and never steeper than flesh can lie: a crack or a crest does not fold it.
      const fit = new Float64Array(6), drop = new Float64Array(SPOKES), arc = TAU / SPOKES;
      const shape = (k: number, x: number, z: number) => (k === 0 ? 1 : k === 1 ? x : k === 2 ? z : k === 3 ? x * x + z * z : k === 4 ? x * x - z * z : 2 * x * z);
      const flesh = (x: number, z: number) => { let h = 0; for (let k = 0; k < 6; k++) h += fit[k] * shape(k, x, z); return h; };
      const settle = () => {
        const at: [number, number, number][] = [], wide = Math.max(...rim);
        for (let j = 0; j <= 5; j++) for (let i = 0; i < (j ? SPOKES : 1); i += 2) { const e = (rim[i] * j) / 5, x = Math.cos(i * arc) * e, z = -Math.sin(i * arc) * e; at.push([x, z, ground(x, z)]); }
        fit.fill(0); fit[0] = middle;
        for (let pass = 0; pass < 12; pass++) {
          for (let k = 0; k < 6; k++) { let a = 0, b = 1e-9; for (const [x, z, h] of at) { const v = shape(k, x, z); a += (h - flesh(x, z)) * v; b += v * v; } fit[k] += a / b; }
          fit[0] = Math.min(Math.max(fit[0], middle - 0.15 * f), middle + 0.1 * f);
          const tilt = Math.hypot(fit[1], fit[2]), bend = 2 * wide * (Math.abs(fit[3]) + Math.hypot(fit[4], fit[5]));
          if (tilt > 0.7) { fit[1] *= 0.7 / tilt; fit[2] *= 0.7 / tilt; }
          if (bend > 0.5) for (let k = 3; k < 6; k++) fit[k] *= 0.5 / bend;
        }
        // How far the stone lies under the margin. The margin goes down to it, and with it its neighbours, gently.
        for (let i = 0; i < SPOKES; i++) { const a = i * arc, x = Math.cos(a), z = -Math.sin(a); drop[i] = Math.max(0, flesh(x * rim[i], z * rim[i]) - Math.min(ground(x * rim[i], z * rim[i]), ground(x * rim[i] * 1.12, z * rim[i] * 1.12))); }
        for (let pass = 0; pass < 2; pass++) for (let q = 0; q < 2 * SPOKES; q++) { const i = q % SPOKES, k = (i + SPOKES - 1) % SPOKES, w = SPOKES - 1 - i, n = (w + 1) % SPOKES; drop[i] = Math.max(drop[i], drop[k] - 0.7 * arc * rim[i]); drop[w] = Math.max(drop[w], drop[n] - 0.7 * arc * rim[w]); }
      };
      even(); settle();
      // Where it would have to hang far it stays closer to the foot.
      for (let pass = 0; pass < 5; pass++) { let far = false; for (let i = 0; i < SPOKES; i++) if (drop[i] > 0.45 * rim[i] && rim[i] > 0.1 * f) { rim[i] *= 0.84; far = true; } if (!far) break; even(); settle(); }
      const round = (row: ArrayLike<number>, a: number) => { const q = (((a / TAU) % 1) + 1) % 1 * SPOKES, i = Math.floor(q); return lerp(row[i % SPOKES], row[(i + 1) % SPOKES], q - i); };
      own.push(skinPart({ rows: RINGS, sides: SPOKES, free: 0, balls: [0, 0, 0, f * 0.7], thick: () => f * 0.3, core: (_u, _a, q) => { q[0] = 0; q[1] = -0.1; q[2] = 0; }, at: (u, a, q) => {
        // The margin is a rolled lip that dives into the stone.
        const e = round(rim, a) * (1 - u);
        q[0] = Math.cos(a) * e; q[2] = -Math.sin(a) * e; q[1] = flesh(q[0], q[2]) - round(drop, a) * (1 - ease(0, 0.42, u)) + f * (0.42 * ease(0.1, 1, u) ** 2 + 0.2 * ease(0, 0.2, u) - 0.14);
      }, paint: (u, a, _s, p) => { o.crust!(u, a, p); p.hollow = Math.max(p.hollow, 0.5 * bump(u, 0.12)); } }));
    }
    // Its share of the vertices of the picture, whatever the builder spent.
    const v = own.reduce((t, q) => t + (q.rows + 1) * (q.sides + 1), 0), share = (VERTICES * age ** 1.3) / sum;
    coarse(own, Math.min(lerp(0.5, 1, Math.sqrt(D)), Math.max(share / v, 0.35) ** 0.75));
    placed(own, turn); for (const q of own) q.who = k; parts.push(...own);
  });
  // No weed under a foot: it would come out through the flesh.
  parts.unshift(...R.parts, ...R.life((p) => taken.every((t) => t.p.distanceTo(p) > 1.25 * t.foot + 0.04)));
  return { made: made!, reef: R };
}

