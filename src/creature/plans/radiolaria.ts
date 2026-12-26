import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { Body, type Paint, type Part } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, bare, bump, clamp01, dyed, ease, lerp, limb, ODD, thicket, trails, turned, woven, type Dye, type Stem } from './kit';
import { sphereDir, TAU, V, type Oddity } from './shared';
import type { Plan } from './types';

/**
 * Radiolaria (docs/FAUNA-NOTES.md, part 7, after Haeckel's plates): glass houses of single
 * cells. Lattice balls one inside the other, jointed towers, crystal stars, a geodesic of hollow
 * needles, three-armed discs, a ring round a ball, a shrub of forked spines.
 */
type Form = 'nest' | 'tower' | 'star' | 'geodesic' | 'arms' | 'ring' | 'shrub';
const FORMS: Form[] = ['nest', 'tower', 'star', 'geodesic', 'arms', 'ring', 'shrub'];
const DYES: Dye[] = [
  [[0.92, 0.015, 220], [0.7, 0.06, 230], [0.99, 0.005, 210], [0.78, 0.17, 45], [0.78, 0.16, 50]],
  [[0.9, 0.04, 85], [0.7, 0.1, 65], [0.99, 0.01, 90], [0.62, 0.2, 20], [0.7, 0.2, 30]],
  [[0.86, 0.06, 300], [0.6, 0.13, 300], [0.98, 0.01, 300], [0.84, 0.16, 90], [0.75, 0.17, 330]],
  [[0.88, 0.06, 180], [0.6, 0.1, 200], [0.98, 0.01, 180], [0.78, 0.19, 350], [0.7, 0.18, 345]],
  [[0.84, 0.1, 50], [0.6, 0.15, 35], [0.97, 0.03, 70], [0.78, 0.13, 200], [0.72, 0.17, 60]],
  [[0.82, 0.09, 250], [0.55, 0.14, 262], [0.97, 0.02, 240], [0.82, 0.18, 130], [0.7, 0.16, 150]],
];

interface Make { P: Genome['plan']; U(i: number, j?: number): number; parts: Part[] }
type Made = Omit<TissueSpec, 'dye'>;

/** Nodes and bars of a cage of hexagons and twelve pentagons: the dual of an icosahedron split `level` times. */
function cage(level: 0 | 1 | 2): { nodes: Vector3[]; bars: [number, number][] } {
  const g = (1 + Math.sqrt(5)) / 2;
  const verts = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(([x, y, z]) => V(x, y, z).normalize());
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let l = 0; l < level; l++) {
    const seen = new Map<number, number>(), mid = (a: number, b: number) => { const key = Math.min(a, b) * 4096 + Math.max(a, b); let i = seen.get(key); if (i === undefined) { i = verts.length; verts.push(verts[a].clone().add(verts[b]).normalize()); seen.set(key, i); } return i; };
    faces = faces.flatMap(([a, b, c]) => { const p = mid(a, b), q = mid(b, c), r = mid(c, a); return [[a, p, r], [b, q, p], [c, r, q], [p, q, r]]; });
  }
  const nodes = faces.map(([a, b, c]) => verts[a].clone().add(verts[b]).add(verts[c]).normalize()), owner = new Map<number, number>(), bars: [number, number][] = [];
  faces.forEach((f, i) => { for (let e = 0; e < 3; e++) { const a = f[e], b = f[(e + 1) % 3], key = Math.min(a, b) * 4096 + Math.max(a, b), j = owner.get(key); if (j === undefined) owner.set(key, i); else bars.push([j, i]); } });
  return { nodes, bars };
}

const glass = (p: Paint, pale = 0.5) => { p.shell = 1; p.pale = pale; };
/** The knots of a cage a little out of their places, so that no two pores are alike: glass that grew, not a net of wire. */
const loosened = (m: Make, c: { nodes: Vector3[]; bars: [number, number][] }, id: number, by = 0.16) => {
  const edge = c.nodes[c.bars[0][0]].distanceTo(c.nodes[c.bars[0][1]]);
  c.nodes.forEach((d, j) => { const w = V(m.U(70 + id, j * 3) - 0.5, m.U(70 + id, j * 3 + 1) - 0.5, m.U(70 + id, j * 3 + 2) - 0.5); d.addScaledVector(w.addScaledVector(d, -w.dot(d)), 2 * by * edge).normalize(); });
  return c;
};
/**
 * The bars of a shell, grown into one: at every knot the glass flows from bar to bar over one soft surface (`woven`), so a pore is
 * round and a knot has no elbow, whatever the angle. `soft` is how far it flows, in girths of a bar. Each has a girth of its own.
 */
const lattice = (stems: Stem[], soft = 1, sides = 6, rows = 5): Part => {
  let ratio = 0, mean = 0;
  const own = stems.map((s, k) => {
    const r = s.r * (0.87 + 0.26 * unitAt(ODD, 71, k)), t = s.to.clone().sub(s.from), l = t.length(); t.divideScalar(l); ratio += l / r / stems.length; mean += r / stems.length;
    const x = (s.dorsal ?? (Math.abs(t.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0))).clone(); x.addScaledVector(t, -x.dot(t)).normalize();
    // The line runs on to the round end of the bar, inside the knot.
    return { r, dorsal: x, across: new Vector3().crossVectors(t, x), ends: [s.from, s.to], from: s.from.clone().addScaledVector(t, -0.5 * r), to: s.to.clone().addScaledVector(t, 0.5 * r) };
  });
  const knit = woven(own.map((s) => ({ points: s.ends, girth: [s.r, s.r] })), soft * mean, 2.6), kept = new Map<number, number[]>(), p = new Vector3(), m = rows + 3;
  // The rings: at the ends, and closer where the bar comes out of the knot.
  const seat = Array.from({ length: rows + 1 }, (_v, i) => { const n = Math.min(i, rows - i), q = 2 * n === rows ? 0.5 : Math.min((n * 1.75 + (n ? 0.5 : 0)) / (ratio + 1), (0.8 * n) / rows); return 2 * i > rows ? 1 - q : q; });
  const skin = (k: number, row: number, a: number): number[] => {
    const key = (k * 16 + row) * 4096 + Math.round((((a / TAU) % 1) + 1) % 1 * 4095); let had = kept.get(key);
    if (!had) { const s = own[k], c = Math.cos(a), n = Math.sin(a); kept.set(key, (had = [0, 0, 0, 0, 0])); p.copy(s.from).lerp(s.to, seat[row]); knit(k, 0, p, s.dorsal.x * c + s.across.x * n, s.dorsal.y * c + s.across.y * n, s.dorsal.z * c + s.across.z * n, s.r * (row % rows ? 1 : 0.87), had); }
    return had;
  };
  const part = thicket(own, { rows, sides, tip: 0.4, spread: (q) => seat[Math.round(q * rows)], r: () => 1, form: (q, a, k) => skin(k, seat.indexOf(q), a)[0] / own[k].r, paint: (q, _a, _k, w) => { glass(w, 0.25 + 0.6 * Math.abs(2 * q - 1)); w.mark = 0.2 * (1 - Math.abs(2 * q - 1)); } });
  part.face = (u, a, o) => { const i = Math.round(u * part.rows), row = (i % m) - 1; o[3] = 0; if (row < 0 || row > rows) return; const had = skin(Math.floor(i / m), row, a); o[0] = had[2]; o[1] = had[3]; o[2] = had[4]; o[3] = ease(0.02, 0.3, had[1]); };
  return part;
};
const needles = (stems: Stem[], sides = 6, blade = 0, foot = 0.8): Part => thicket(stems, { rows: 9, sides, r: (q) => (1.15 - 1.05 * q) * (1 + foot * bump(q, 0.07)), form: blade ? (_q, a) => 1 - blade + blade * Math.abs(Math.cos(1.5 * a)) : undefined, paint: (q, _a, _k, p) => { glass(p, 0.7 * q + 0.15); p.mark = 0.5 * (1 - q); } });
/** The living cell inside: a coloured capsule crowded with grains. */
const cell = (parts: Part[], r: number, at = V(0, 0, 0), tall = 1): void => { parts.push(turned({ base: at.clone().add(V(0, -r * tall, 0)), axis: V(0, 1, 0), rows: 40, sides: 48, ring: (u, a, q) => { const y = u * Math.PI, g = 1 + 0.045 * Math.sin(11 * a + 5 * Math.sin(y * 3)) * Math.sin(13 * y); q[0] = r * Math.sin(y) * g; q[1] = r * tall * (1 - Math.cos(y) * g); }, paint: (u, a, _s, p) => { const n = Math.sin(11 * a + 5 * Math.sin(u * 9.4)) * Math.sin(41 * u); p.tip = 0.75; p.deep = 0.45 * ease(0, -0.8, n); p.pale = 0.5 * ease(0.5, 0.9, n); p.glow = 0.22; } })); };
/** Where a beam goes through a lattice, short bars tie it to the three nearest knots: through a bare pore it would touch nothing. */
const webs = (at: Vector3[], knots: Vector3[], r: number): Stem[] => at.flatMap((p) => knots.map((k) => ({ k, d: k.distanceToSquared(p) })).sort((a, b) => a.d - b.d).slice(0, 3).map(({ k }) => ({ from: p, to: k, r })));
/** Strands of flesh that hold the cell in the middle of its shell, each to a knot of the lattice. */
function slings(m: Make, knots: Vector3[], n: number, r: number, at = V(0, 0, 0)): void {
  const s = Array.from({ length: Math.min(n, knots.length) }, (_v, i): Stem => { const k = knots[Math.floor(((i + 0.5) / Math.min(n, knots.length)) * knots.length)], d = k.clone().sub(at).normalize(); return { from: at.clone().addScaledVector(d, r * 0.8), to: k, r: 0.014 * (0.8 + 0.5 * m.U(95, i)) }; });
  m.parts.push(thicket(s, { rows: 10, sides: 6, r: (q) => 0.75 + 1.7 * (1 - q) ** 5 + 0.7 * q ** 6, paint: (q, _a, _k, p) => { p.tip = 0.6 * (1 - q); p.pale = 0.3 + 0.4 * q; p.thin = 0.5; p.glow = 0.1 * (1 - q); } }));
}
/** Fine living threads that leave the shell on all sides. */
function rays(m: Make, at: (d: Vector3) => Vector3, n: number, long: number, r = 0.006): void {
  const s: Stem[] = []; for (let i = 0; i < n; i++) { const d = sphereDir((i + 0.5) / n, (i * 0.618034) % 1), b = at(d), l = long * (0.5 + 0.8 * m.U(90, i)); s.push({ from: b, to: b.clone().addScaledVector(d, l), r, haul: V(-b.x, 0, -b.z) }); }
  m.parts.push(trails(s, { rows: 6, sides: 5, waves: 0.5, swing: 0.05, paint: (q, _a, _k, p) => { p.pale = 0.8; p.tip = 0.3 * q; p.thin = 0.6; } }));
}

function nest(m: Make): Made {
  // Actinomma, Hexacontium: two or three balls held apart by beams that go on as main spines.
  const { P, U, parts } = m, shells = 2 + Math.floor(2 * U(1)), six = U(2) < 0.55, open = 0.012 + 0.012 * U(3), R = 1, mains = six ? [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1)] : cage(0).nodes.filter((_, i) => i % 2 === 0), beams: Stem[] = [], small: Stem[] = [], ways: Vector3[] = [], hubs: Vector3[][] = [];
  const radii = shells === 3 ? [R, 0.6 * R, 0.32 * R] : [R, 0.52 * R];
  const tilt = V(0.3, 1, 0.2).normalize(), turn = 0.7, long = 0.5 + 1 * P.reach;
  for (const d of mains) ways.push(d.clone().applyAxisAngle(tilt, turn).normalize());
  radii.forEach((r, i) => { const c = loosened(m, cage(i === 0 ? 2 : i === 1 ? 1 : 0), i); hubs.push(c.nodes.map((d) => d.clone().multiplyScalar(r))); const w = open * (i ? 1.3 : 1) * (0.7 + 0.5 * r); parts.push(lattice([...c.bars.map(([a, b]) => ({ from: c.nodes[a].clone().multiplyScalar(r), to: c.nodes[b].clone().multiplyScalar(r), dorsal: c.nodes[a], r: w })), ...webs(ways.map((d) => d.clone().multiplyScalar(r)), hubs[i], w)])); if (!i) c.nodes.forEach((d, j) => { if (U(20, j) < 0.35 + 0.4 * P.fringe) small.push({ from: d.clone().multiplyScalar(r), to: d.clone().multiplyScalar(r * (1.1 + 0.16 * U(21, j))), r: 0.012 }); }); });
  for (const [k, d] of ways.entries()) { const l = long * (0.85 + 0.3 * U(22, k)); beams.push({ from: d.clone().multiplyScalar(R * 0.97), to: d.clone().multiplyScalar(R + l), r: six ? 0.085 : 0.05 }); parts.push(thicket([{ from: d.clone().multiplyScalar(radii[radii.length - 1] * 0.7), to: d.clone().multiplyScalar(R * 1.02), r: 0.018 }], { rows: 3, sides: 6, r: () => 1, paint: (_q, _a, _k, p) => glass(p) })); }
  parts.push(needles(beams, 18, 0.55), needles(small, 5)); cell(parts, radii[radii.length - 1] * 0.82);
  return { soft: 'jelly', hard: 'nacre', scale: 0.4, hardScale: 0.3, print: 0, stain: 0.1, relief: 0.5, nacre: 0.35, rate: 0.8 };
}

function tower(m: Make): Made {
  // Nassellaria: chambers stacked under a horn, each wider than the last, feet or a skirt below.
  const { P, U, parts } = m, n = 3 + Math.floor(4 * P.count), H = 1.7 + 0.9 * P.tall, flare = 0.55 + 0.55 * P.flare, close = U(1) < 0.4, across = 16 + 2 * Math.floor(4 * U(2)), rows = Math.round(H * 9), bars: Stem[] = [], frame: Stem[] = [], feet: Stem[] = [];
  const r = (t: number) => (0.12 + flare * 0.62 * t ** 0.75 * (close ? 1 - 0.55 * ease(0.7, 1, t) : 1)) * (1 - 0.17 * bump((((t * n) % 1) + 1) % 1 > 0.5 ? ((t * n) % 1) - 1 : (t * n) % 1, 0.16) * (t > 0.04 && t < 0.97 ? 1 : 0)), at = (i: number, j: number) => { const k = ((j % across) + across) % across, loose = i > 0 && i < rows ? 1 : 0, t = (i + 0.34 * loose * (U(70, i * 64 + k) - 0.5)) / rows, a = ((j + (i % 2) / 2 + 0.34 * loose * (U(71, i * 64 + k) - 0.5)) / across) * TAU; return V(r(t) * Math.cos(a), H * (0.5 - t), r(t) * Math.sin(a)); };
  for (let i = 0; i <= rows; i++) for (let j = 0; j < across; j++) { const w = 0.011 + 0.008 * (i / rows), here = at(i, j), dorsal = here.clone().setY(0).normalize(); if (i < rows) { bars.push({ from: here, to: at(i + 1, i % 2 ? j + 1 : j), r: w, dorsal }, { from: here, to: at(i + 1, i % 2 ? j : j - 1), r: w, dorsal }); } if (i === rows || Math.abs(((i / rows) * n) % 1) < n / rows) frame.push({ from: here, to: at(i, j + 1), dorsal, r: w * (i === rows ? 2.2 : 1.7) }); }
  parts.push(lattice([...bars, ...frame], 0.75, 6, 4));
  // The solid cap and its horn.
  parts.push(turned({ base: V(0, H * 0.5 - 0.03, 0), axis: V(0, 1, 0), rows: 26, sides: 24, ring: (u, a, q) => { const h = u < 0.35 ? u / 0.35 : 1, k = clamp01((u - 0.35) / 0.65); q[0] = u < 0.35 ? 0.135 * Math.cos(h * 1.15) + 0.01 * Math.sin(8 * a) * (1 - h) : 0.055 * (1 - k) * (1 + 0.25 * Math.cos(3 * a)); q[1] = 0.17 * Math.sin(h * 1.4) + k * (0.35 + 0.6 * P.reach); }, paint: (u, _a, _s, p) => { glass(p, 0.4 + 0.4 * u); p.mark = 0.35 * (1 - u); } }));
  const f = [3, 6, 9, 12][Math.floor(U(3) * 4)]; for (let k = 0; k < f; k++) { const b = at(rows, Math.round(((k / f) + 0.3 / TAU) * across)), o = b.clone().setY(0).normalize(), l = (0.35 + 0.8 * P.reach) * (f > 6 ? 0.6 : 1); const via = b.clone().addScaledVector(o, l * 0.55).add(V(0, -l * 0.3, 0)); feet.push({ from: b.clone().lerp(via, -0.012 / (l * 0.63)), via, to: b.clone().addScaledVector(o, l * (close ? 0.2 : 0.65)).add(V(0, -l, 0)), r: f > 6 ? 0.03 : 0.05 }); }
  parts.push(needles(feet, 12, 0.45, 0.25)); cell(parts, r(0.45) * 0.62, V(0, H * 0.08, 0), 1.5);
  slings(m, [0.3, 0.45, 0.6].flatMap((t) => { const i = Math.round(t * rows); return Array.from({ length: 4 }, (_v, k) => at(i, Math.floor((k + i / 5) * across / 4) % across)); }), 12, r(0.45) * 0.62, V(0, H * 0.08, 0));
  return { soft: 'jelly', hard: 'nacre', scale: 0.4, hardScale: 0.3, print: 0, stain: 0.1, relief: 0.5, nacre: 0.35, rate: 0.8 };
}

function star(m: Make): Made {
  // Acantharia: twenty spicules set by Mueller's law in five rings of four, a capsule with golden
  // algae, and a clear coat drawn up each spicule like a tent.
  const { P, U, parts } = m, spicules: Stem[] = [], dirs: Vector3[] = [], blade = U(1), uneven = U(2) < 0.4, turn = U(3) * TAU;
  for (const [lat, off] of [[0, 0], [0.52, 45], [-0.52, 45], [1.05, 0], [-1.05, 0]]) for (let k = 0; k < 4; k++) { const a = turn + ((off + 90 * k) * Math.PI) / 180, d = V(Math.cos(lat) * Math.cos(a), Math.sin(lat), Math.cos(lat) * Math.sin(a)), l = (1.1 + 0.9 * P.reach) * (uneven && lat === 0 && k % 2 === 0 ? 1.7 : uneven ? 0.75 : 1); dirs.push(d); spicules.push({ from: d.clone().multiplyScalar(0.1), to: d.clone().multiplyScalar(l + 0.3), r: 0.045 + 0.05 * P.size }); }
  parts.push(thicket(spicules, { rows: 22, sides: 16, r: (q) => (blade < 0.33 ? 1.1 - 1.05 * q : blade < 0.66 ? 0.5 + 0.9 * bump(q - 0.62, 0.2) - 0.45 * q : 0.55 + 0.35 * Math.abs(Math.sin(q * 20)) - 0.5 * q), form: (_q, a) => 0.35 + 0.65 * Math.abs(Math.cos(2 * a)) ** 1.5, paint: (q, a, _k, p) => { glass(p, 0.25 + 0.6 * Math.abs(Math.cos(2 * a))); p.mark = 0.4 * (1 - q); } }));
  // The algae live in the skin of the capsule, of every size: loose round it they were beads in mid-water.
  cell(parts, 0.36); const algae: Stem[] = []; for (let i = 0; i < 46; i++) { const d = sphereDir((i + 0.5) / 46, (i * 0.618) % 1), g = 0.75 + 0.5 * U(22, i), b = d.clone().addScaledVector(V(U(23, i) - 0.5, U(24, i) - 0.5, U(25, i) - 0.5), 0.3).setLength(0.355 + 0.03 * U(20, i)); algae.push({ from: b.clone().addScaledVector(d, -0.05 * g), to: b.clone().addScaledVector(d, 0.05 * g), r: 0.048 * g }); }
  parts.push(thicket(algae, { rows: 7, sides: 9, r: (q) => Math.sqrt(Math.max(0, 1 - (2 * q - 1) ** 2)), paint: (_q, _a, k, p) => { p.tip = k % 3 ? 0.4 : 0.9; p.mark = k % 3 ? 0.6 : 0; p.fx = 0.01; p.phase = k; } }));
  const coat = 0.72 + 0.2 * P.gap, near = V(0, 0, 0); // The living threads come out of the capsule too, through the coat.
  rays(m, (d) => d.clone().multiplyScalar(0.33), 130, 0.5 + 0.8 * coat - 0.27);
  parts.push(turned({ base: V(0, 0, 0), axis: V(0, 1, 0), rows: 90, sides: 120, thick: 0.5, ring: (u, a, q) => { const y = u * Math.PI; near.set(Math.sin(y) * Math.cos(a), -Math.cos(y), -Math.sin(y) * Math.sin(a)); let pull = 0; for (const d of dirs) pull = Math.max(pull, bump(Math.acos(Math.min(1, near.dot(d))), 0.17)); const r = coat * (1 + 0.42 * pull); q[0] = r * Math.sin(y); q[1] = -r * Math.cos(y); }, paint: (u, _a, s, p) => { p.thin = 1; p.pale = 0.45 * ease(coat * 1.12, coat * 1.4, Math.hypot(s.px, s.py, s.pz)) + 0.05 * Math.sin(u * 9) ** 2; } }));
  parts[parts.length - 1].sd = () => 1e3;
  return { soft: 'jelly', hard: 'nacre', scale: 0.5, hardScale: 0.3, print: 0, stain: 0.05, relief: 0.35, nacre: 0.5, clear: 1.5, rate: 0.9 };
}

function geodesic(m: Make): Made {
  // Aulosphaera: hollow needles meet in sixes in a triangular net; a long spine with a crown of
  // barbs stands on every knot.
  const { P, U, parts } = m, bars: Stem[] = [], spines: Stem[] = [], barbs: Stem[] = [], cells = loosened(m, cage(1), 0, 0.12), long = 0.3 + 0.7 * P.reach, squash = 0.72 + 0.4 * U(2);
  const put = (d: Vector3, k = 1) => V(d.x * k, d.y * k * squash, d.z * k), crown = 3 + Math.floor(4 * P.fringe);
  for (const [a, b] of cells.bars) bars.push({ from: put(cells.nodes[a]), to: put(cells.nodes[b]), dorsal: cells.nodes[a], r: 0.017 });
  cells.nodes.forEach((d, i) => { const b = put(d), l = long * (0.8 + 0.4 * U(20, i)), e = put(d, 1).addScaledVector(d, l), s = V(-d.z, 0.01, d.x).normalize(), t = new Vector3().crossVectors(d, s); spines.push({ from: b, to: e, r: 0.02 * (0.85 + 0.3 * U(72, i)) }); for (const q of [0.62, 1]) for (let k = 0; k < crown; k++) { const a = (k / crown) * TAU, o = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a)), f = b.clone().lerp(e, q); barbs.push({ from: f, to: f.clone().addScaledVector(o, 0.075 * (1.3 - 0.4 * q)).addScaledVector(d, q === 1 ? 0.05 : -0.04), r: 0.008 }); } });
  parts.push(lattice(bars), thicket(spines, { rows: 6, sides: 6, r: (q) => 1 - 0.45 * q, paint: (q, _a, _k, p) => { glass(p, 0.4 + 0.4 * q); } }), thicket(barbs, { rows: 2, sides: 4, r: (q) => 1.2 - 0.9 * q, paint: (_q, _a, _k, p) => { glass(p, 0.4); p.tip = 0.6; } }));
  cell(parts, 0.34, V(0, 0, 0), squash); slings(m, cells.nodes.map((d) => put(d)), 20, 0.3 * Math.min(squash, 1)); rays(m, (d) => put(d, 0.3), 90, 0.8, 0.005);
  return { soft: 'jelly', hard: 'nacre', scale: 0.4, hardScale: 0.3, print: 0, stain: 0.08, relief: 0.4, nacre: 0.4, rate: 0.8 };
}

function arms({ P, U, parts }: Make): Made {
  // Euchitonia, Dictyastrum: a flat disc of nested rings that grows out in chambered arms, a
  // clear webbing stretched between them.
  const n = [3, 3, 3, 4, 5][Math.floor(U(1) * 5)], L = 1.05 + 0.5 * P.reach, w = 0.17 + 0.09 * P.flare, club = U(2), bend = (U(3) - 0.5) * 0.7, flat = 0.13, tilt = V(1, 0, 0.2).normalize(), lean = 0.95, bars: Stem[] = [], hoops: Stem[] = [], spines: Stem[] = [], ends: Stem[] = [], pt = (x: number, y: number, z: number) => V(x, y, z).applyAxisAngle(tilt, lean), up = pt(0, 1, 0);
  // The knots of the net: where the rule puts them, and a little aside. Each chamber is its own.
  const knot = (y: number, ring: number, k: number) => { const s = 8 * ring, i = ((k % s) + s) % s, id = 200 + ring * 32 + i, a = ((i + 0.5 * (U(70, id) - 0.5)) / s) * TAU, r = 0.12 * (ring + 0.4 * (U(71, id) - 0.5)); return pt(r * Math.cos(a), y * flat * (1.1 - 0.12 * ring), r * Math.sin(a)); };
  for (const y of [-1, 1]) for (let ring = 1; ring <= 3; ring++) for (let k = 0; k < 8 * ring; k++) { const from = knot(y, ring, k); hoops.push({ from, to: knot(y, ring, k + 1), dorsal: up, r: 0.018 }); if (ring < 3) bars.push({ from, dorsal: up, to: knot(y, ring + 1, Math.round((k * (ring + 1)) / ring)), r: 0.014 }); }
  const wide = (t: number) => w * (0.75 + 0.35 * t + (club < 0.5 ? 0.9 : 0.25) * bump(t - 0.85, 0.2)) * Math.sqrt(1 - ease(0.88, 1.02, t));
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * TAU, place = (t: number, x: number, y: number) => { const a = a0 + bend * t, r = 0.34 + (L - 0.34) * t; return pt(r * Math.cos(a) - x * Math.sin(a), y, r * Math.sin(a) + x * Math.cos(a)); }, cells = 10, node = (i: number, j: number, y: number) => { const edge = Math.abs(j) === 4, id = k * 128 + i * 10 + j + 5, t = clamp01((i + (edge || i === 0 || i === cells ? 0 : 0.4 * (U(72, id) - 0.5))) / cells), x = (j + (edge ? 0 : 0.36 * (U(73, id) - 0.5))) / 4; return place(t, x * wide(t), y * flat * Math.sqrt(1 - 0.85 * x * x)); };
    for (let i = 0; i <= cells; i++) { const t = i / cells, m = 4; for (const y of [-1, 1]) for (let j = -m; j <= m; j++) { const x = (j / m) * wide(t), p = node(i, j, y); if (j < m) hoops.push({ from: p, to: node(i, j + 1, y), dorsal: up, r: j === -m || j === m - 1 ? 0.029 : 0.017 }); if (i < cells) { const z = j + ((i + j) % 2 ? 0 : j < m ? 1 : 0); const last = i === cells - 1, bar: Stem = { from: p, to: node(i + 1, z, y), dorsal: last ? undefined : up, r: last || Math.abs(j) === m || Math.abs(z) === m ? 0.018 : 0.0125 }; bars.push(bar); } if (Math.abs(j) === m && y > 0 && i > 1) spines.push({ from: p.clone().lerp(place(t, 0, 0), 0.05), to: place(t + 0.02, x * (1 + (0.35 + 0.5 * P.fringe) * (0.6 + 0.6 * U(20 + k, i * 2 + (j > 0 ? 1 : 0)))), 0), r: 0.012 }); } }
    // A bead of glass from lid to lid closes the end of the arm, and the last spine stands on it.
    ends.push({ from: place(1, 0, -flat * 1.2), to: place(1, 0, flat * 1.2), r: 0.075 }); spines.push({ from: place(1, 0, 0), to: place(1.3 + 0.2 * P.fringe, 0, 0), r: 0.029 });
  }
  parts.push(lattice([...hoops, ...bars], 0.5, 5, 4), thicket(ends, { rows: 10, sides: 14, tip: 0, spread: (q) => 0.5 - 0.5 * Math.cos(Math.PI * q), r: (q) => 1.12 * Math.sqrt(Math.max(0, 1 - (2 * q - 1) ** 2)), paint: (q, _a, _k, p) => { glass(p, 0.4); p.mark = 0.2 * Math.sin(Math.PI * q); } }), needles(spines, 6, 0, 0.35)); cell(parts, 0.13);
  // The web between the arms.
  parts.push(turned({ base: V(0, 0, 0), axis: pt(0, 1, 0), dorsal: pt(1, 0, 0), rows: 36, sides: 96, thick: 0.1, ring: (u, a, q) => { const t = u < 0.5 ? u * 2 : 2 - 2 * u, k = lerp(0.62, 0.94, ease(-0.7, 1, Math.cos(n * a + bend * t * 3))); q[0] = L * k * t; q[1] = (u < 0.5 ? -1 : 1) * 0.05 * (1 - t * t) + 0.02 * Math.sin(5 * a) * t; }, paint: (u, a, _s, p) => { const t = u < 0.5 ? u * 2 : 2 - 2 * u; p.thin = 0.95; p.pale = 0.4 * ease(0.9, 1, t) + 0.3 * ease(0.9, 1, Math.cos(60 * a)) * t; p.tip = 0.3 * (1 - t); } }));
  return { soft: 'jelly', hard: 'nacre', scale: 0.4, hardScale: 0.3, print: 0, stain: 0.08, relief: 0.4, nacre: 0.4, clear: 1.2, rate: 0.7 };
}

function ring(m: Make): Made {
  // Saturnalis: a small lattice ball slung by its poles inside a flat ring set with blades.
  const { P, U, parts } = m, n = 10 + 2 * Math.round(5 * P.count), wx = 1.35 + 0.35 * P.flare, wy = 1.05 + 0.2 * U(1), four = U(2) < 0.4, r = 0.42 + 0.12 * P.size, c = loosened(m, cage(1), 0), T = (v: Vector3) => v.applyAxisAngle(V(0, 1, 0), 0.5).applyAxisAngle(V(1, 0, 0), 0.35), at = (a: number, k = 1) => T(V(wx * k * Math.cos(a) * (1 - (four ? 0.12 : 0.06) * Math.cos(four ? 4 * a : 2 * a)), wy * k * Math.sin(a), 0));
  const hoop: Vector3[] = []; for (let i = 0; i <= 120; i++) hoop.push(at((i / 120) * TAU)); const flat = T(V(0, 0, 1)), blades: Stem[] = [], inner: Stem[] = [], shaft: Stem[] = [];
  // One hoop, a little thicker where a blade stands on it. It closes on itself: the two ends meet inside one another.
  parts.push(limb({ points: [...hoop, ...hoop.slice(1, 4)], dorsal: flat, rows: 184, sides: 14, oval: [0.5, 1], r: (u) => { const x = ((u * 123) / 120) * n; return 0.075 * (0.93 + 0.2 * bump(x - Math.floor(x) - 0.5, 0.2)); }, form: (_u, a) => 1 + 0.12 * Math.cos(4 * a), paint: (_u, a, _s, p) => { glass(p, 0.35 + 0.4 * Math.abs(Math.cos(a))); p.mark = 0.35 * Math.abs(Math.sin(a)); } }));
  for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * TAU, b = at(a), o = at(a, 1.3).sub(b).normalize(), l = (0.25 + 0.4 * P.reach) * (0.75 + 0.5 * U(20, k)), fork = U(3) < 0.35; { const s = new Vector3().crossVectors(o, flat), e = b.clone().addScaledVector(o, l); blades.push({ from: b, via: b.clone().lerp(e, 0.5).addScaledVector(s, 0.16 * l * (U(72, k) - 0.5)), to: e, r: 0.085, dorsal: flat }); } if (fork) { const s = new Vector3().crossVectors(o, flat), e = b.clone().addScaledVector(o, l * 0.6).addScaledVector(s, 0.077 * l * (U(72, k) - 0.5)); for (const z of [-1, 1]) blades.push({ from: e, via: e.clone().addScaledVector(o, l * 0.25).addScaledVector(s, z * l * 0.08), to: b.clone().addScaledVector(o, l * 1.1).addScaledVector(s, z * l * 0.35), r: 0.027, dorsal: flat }); } if (U(4) < 0.5) inner.push({ from: b, to: at(a, 0.86), r: 0.04, dorsal: flat }); }
  // The ball hangs from the hoop by two beams, flat as the hoop is.
  for (const z of [-1, 1]) inner.push({ from: at(Math.PI / 2 * z), to: T(V(0, r * z * 0.55, 0)), r: 0.055, dorsal: flat });
  parts.push(thicket([...blades, ...inner], { rows: 8, sides: 10, oval: [0.45, 1], r: (q) => 0.98 - 0.93 * q + 0.5 * (1 - ease(0, 0.42, q)), paint: (q, _a, _k, p) => { glass(p, 0.3 + 0.6 * q); p.mark = 0.4 * (1 - q); } }));
  parts.push(lattice([...c.bars.map(([a, b]) => ({ from: T(c.nodes[a].clone().multiplyScalar(r)), to: T(c.nodes[b].clone().multiplyScalar(r)), dorsal: T(c.nodes[a].clone()), r: 0.022 })), ...webs([-1, 1].map((z) => T(V(0, r * z, 0))), c.nodes.map((d) => T(d.clone().multiplyScalar(r))), 0.026)])); c.nodes.forEach((d) => { const v = T(d.clone()); shaft.push({ from: v.clone().multiplyScalar(r), to: v.clone().multiplyScalar(r * 1.32), r: 0.02 }); });
  parts.push(needles(shaft, 6)); cell(parts, r * 0.68); rays(m, (d) => d.clone().multiplyScalar(r * 0.62), 110, 0.75, 0.005);
  return { soft: 'jelly', hard: 'nacre', scale: 0.4, hardScale: 0.3, print: 0, stain: 0.08, relief: 0.5, nacre: 0.45, rate: 0.8 };
}

function shrub(m: Make): Made {
  // Coelodendrum: hollow trunks that fork and fork again, every last twig an anchor, and a shell
  // of two half cups in the middle.
  const { P, U, parts } = m, trunks = 8 + Math.floor(7 * P.count), gens = 4, wood: Stem[] = [], hooks: Stem[] = [], spread = 0.36 + 0.3 * P.flare, long = 0.36 + 0.16 * P.reach, level: number[] = [], stems: Vector3[] = [];
  const grow = (b: Vector3, d: Vector3, l: number, r: number, g: number, id: number, was = d) => {
    const e = b.clone().addScaledVector(d, l), a = U(20 + g, id) * TAU, s = new Vector3().crossVectors(d, V(Math.sin(id), 1, Math.cos(id * 2))).normalize().applyAxisAngle(d, a); wood.push({ from: b, via: b.clone().addScaledVector(was, l * 0.42).lerp(b.clone().lerp(e, 0.5), 0.25), to: e, r }); level.push(g);
    if (g === gens) { for (let k = 0; k < 3; k++) { const o = s.clone().applyAxisAngle(d, (k / 3) * TAU); hooks.push({ from: e, via: e.clone().addScaledVector(d, 0.03).addScaledVector(o, 0.045), to: e.clone().addScaledVector(d, -0.02).addScaledVector(o, 0.08), r: 0.008 }); } return; }
    for (const z of [-1, 1]) grow(e, d.clone().addScaledVector(s, z * spread).normalize(), l * (0.72 + 0.2 * U(30 + g, id * 2 + (z > 0 ? 1 : 0))), r * 0.72, g + 1, id * 2 + (z > 0 ? 1 : 0), d);
  };
  for (let k = 0; k < trunks; k++) { const d = sphereDir((k + 0.5) / trunks, (k * 0.618034 + U(1)) % 1); stems.push(d); grow(d.clone().multiplyScalar(0.24), d, long, 0.05, 1, k * 32 + 1); }
  parts.push(thicket(wood, { rows: 5, sides: 7, r: (q) => 1.08 - 0.26 * q - 0.12 * Math.sin(Math.PI * q), paint: (q, _a, k, p) => { glass(p, 0.3 + 0.13 * level[k]); p.mark = 0.45 * (1 - (level[k] - 1 + q) / gens); } }), thicket(hooks, { rows: 3, sides: 4, r: (q) => 1.2 - 0.8 * q, paint: (_q, _a, _k, p) => { glass(p, 0.3); p.tip = 0.8; } }));
  const c = loosened(m, cage(1), 0), half = c.nodes.map((d) => d.clone().multiplyScalar(0.4)); parts.push(lattice([...c.bars.filter(([a, b]) => Math.abs(c.nodes[a].y + c.nodes[b].y) > 0.12).map(([a, b]) => ({ from: half[a], to: half[b], r: 0.022 })), ...webs(stems.map((d) => d.clone().multiplyScalar(0.4)), half, 0.02)])); cell(parts, 0.3); slings(m, [1, -1].flatMap((z) => half.filter((h) => h.y * z > 0.06)), 14, 0.3); rays(m, (d) => d.clone().multiplyScalar(0.26), 80, 1.05, 0.005);
  return { soft: 'jelly', hard: 'nacre', scale: 0.4, hardScale: 0.3, print: 0, stain: 0.08, relief: 0.4, nacre: 0.4, rate: 0.8 };
}

const MAKE: Record<Form, (m: Make) => Made> = { nest, tower, star, geodesic, arms, ring, shrub };

export function radiolarian(genome: Genome, pk: number, _oddity: Oddity): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 1800 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)], parts: Part[] = [];
  const made = MAKE[form]({ P: genome.plan, U: (i, j) => U(10 + i, j), parts });
  return {
    kind: 'drifter', mode: 'drift', body: new Body(parts, { origin: V(0, 1.2, 0), dir: V(0, -1, 0), length: 2.4 }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false,
    family: `radiolarian ${form}`, oddity: form, tissue: { ...made, dye: dyed(DYES, U(1), [U(2), U(3)], 0.15) },
  };
}
