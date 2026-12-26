import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { basis, Body, type Paint, type Part } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, bare, bump, clamp01, dyed, ease, inlaid, lerp, nearest, ODD, spot, thicket, turned, type Dye, type Stem } from './kit';
import { TAU, V } from './shared';
import type { Plan } from './types';

/**
 * Echinus: a test of plates in fives, and what grows on it (docs/FAUNA-NOTES.md, part 7). The
 * test is the same idea in all seven: five bands of tube feet between five broad fields, a disc
 * of plates on top. What differs is its shape and its armour, from pencils to velvet to tiles.
 */
type Form = 'pencil' | 'needle' | 'dollar' | 'heart' | 'shingle' | 'flower' | 'fire';
const FORMS: Form[] = ['pencil', 'needle', 'flower', 'dollar', 'fire', 'shingle', 'heart'];

const DYES: Record<Form, Dye[]> = {
  // Eucidaris and Heterocentrotus: red and cream, olive, violet with white rings.
  pencil: [
    [[0.5, 0.13, 25], [0.4, 0.14, 25], [0.92, 0.04, 80], [0.68, 0.16, 35], [0.55, 0.15, 25]],
    [[0.5, 0.05, 110], [0.36, 0.05, 70], [0.9, 0.05, 95], [0.7, 0.1, 130], [0.5, 0.09, 60]],
    [[0.42, 0.08, 320], [0.32, 0.1, 325], [0.93, 0.02, 330], [0.72, 0.12, 20], [0.5, 0.12, 350]],
  ],
  needle: [
    [[0.22, 0.04, 285], [0.16, 0.03, 290], [0.93, 0.02, 220], [0.68, 0.16, 245], [0.35, 0.1, 330]],
    [[0.4, 0.13, 20], [0.28, 0.1, 15], [0.94, 0.02, 60], [0.72, 0.15, 235], [0.5, 0.15, 25]],
    [[0.5, 0.08, 90], [0.3, 0.05, 70], [0.95, 0.03, 95], [0.7, 0.16, 50], [0.5, 0.1, 60]],
  ],
  dollar: [
    [[0.5, 0.11, 325], [0.34, 0.1, 320], [0.88, 0.04, 340], [0.68, 0.12, 350], [0.5, 0.14, 340]],
    [[0.7, 0.07, 65], [0.46, 0.08, 45], [0.94, 0.03, 85], [0.78, 0.1, 75], [0.6, 0.1, 40]],
    [[0.55, 0.06, 165], [0.36, 0.06, 175], [0.9, 0.04, 140], [0.75, 0.1, 110], [0.5, 0.08, 120]],
  ],
  heart: [
    [[0.8, 0.06, 80], [0.55, 0.09, 55], [0.95, 0.02, 90], [0.85, 0.09, 85], [0.65, 0.12, 40]],
    [[0.55, 0.12, 20], [0.36, 0.11, 15], [0.92, 0.04, 40], [0.8, 0.1, 50], [0.55, 0.16, 20]],
    [[0.65, 0.07, 310], [0.42, 0.09, 305], [0.94, 0.02, 320], [0.83, 0.08, 340], [0.6, 0.12, 330]],
  ],
  shingle: [
    [[0.42, 0.1, 315], [0.28, 0.08, 310], [0.82, 0.05, 330], [0.62, 0.12, 335], [0.45, 0.12, 330]],
    [[0.45, 0.09, 30], [0.3, 0.08, 25], [0.86, 0.05, 60], [0.68, 0.12, 45], [0.5, 0.13, 25]],
    [[0.48, 0.06, 215], [0.3, 0.06, 235], [0.88, 0.03, 200], [0.72, 0.09, 190], [0.45, 0.08, 280]],
  ],
  flower: [
    [[0.72, 0.1, 15], [0.52, 0.15, 5], [0.96, 0.02, 60], [0.84, 0.08, 20], [0.62, 0.15, 10]],
    [[0.75, 0.07, 150], [0.48, 0.13, 340], [0.96, 0.03, 110], [0.85, 0.09, 330], [0.6, 0.12, 0]],
    [[0.7, 0.08, 290], [0.45, 0.13, 300], [0.95, 0.02, 280], [0.85, 0.09, 80], [0.58, 0.14, 330]],
  ],
  fire: [
    [[0.5, 0.15, 30], [0.36, 0.13, 22], [0.93, 0.05, 85], [0.72, 0.15, 235], [0.56, 0.18, 30]],
    [[0.68, 0.12, 60], [0.42, 0.13, 30], [0.95, 0.03, 90], [0.62, 0.17, 260], [0.6, 0.16, 40]],
    [[0.42, 0.1, 340], [0.26, 0.08, 330], [0.92, 0.04, 20], [0.8, 0.13, 180], [0.52, 0.16, 10]],
  ],
};

const five = (a: number) => { const s = (((a / TAU) * 5) % 1 + 1) % 1; return Math.min(s, 1 - s) * 2; }; // 0 on a band of feet, 1 in the middle of a field

interface Make { P: Genome['plan']; U(i: number, j?: number): number; axis: Vector3; parts: Part[] }

/** The test: height and radius by latitude, with the seams of its plates cut in. */
function shell(m: Make, o: { R: number; H: number; low?: number; rows?: number; sides?: number; plates: number; shape?(u: number, a: number, q: number[]): void; bulge?: number; paint(u: number, a: number, seam: number, p: Paint): void }) {
  const R = o.R, low = o.low ?? 0.7;
  const seam = (u: number, a: number) => {
    const f = ((a / TAU) * 10) % 1, side = Math.floor((a / TAU) * 10), v = u * o.plates + 0.5 * (side % 2);
    return Math.max(bump(Math.min(f, 1 - f), 0.05), bump(((v % 1) + 1) % 1 - 0.5, 0.09)) * Math.sin(Math.PI * u) ** 0.5;
  };
  return turned({
    base: V(0, 0, 0), axis: m.axis, dorsal: V(0.35, 0.1, 1), rows: o.rows ?? 84, sides: o.sides ?? 120, thick: R * 0.6,
    ring: (u, a, q) => {
      const th = u * Math.PI, y = -Math.cos(th);
      q[0] = R * Math.sin(th) ** 0.86 * (1 + (o.bulge ?? 0.03) * (five(a) - 0.5)) * (1 - 0.008 * seam(u, a)); q[1] = o.H * (y > 0 ? y : y * low);
      o.shape?.(u, a, q);
    },
    paint: (u, a, _s, p) => { const s = seam(u, a); p.shell = 1; p.hollow = 0.5 * s; o.paint(u, a, s, p); },
  });
}

/** Places for spines on the fields of the test: two columns in each of five, row by row. */
function seats(rows: number, from: number, to: number, columns: number[], jitter: (i: number, j: number) => number) {
  const out: { u: number; a: number; row: number }[] = [];
  for (let r = 0; r < rows; r++) for (let f = 0; f < 5; f++) columns.forEach((c, k) => {
    out.push({ u: lerp(from, to, (r + (k % 2) * 0.5) / rows), a: ((f + 0.5 + c) / 5) * TAU + (jitter(r, f * 9 + k) - 0.5) * 0.05, row: r });
  });
  return out;
}
/** Even places all over a surface: a spiral of equal steps, thinned by `keep`. */
function spiralSeats(n: number, from: number, to: number) {
  return Array.from({ length: n }, (_, i) => { const y = lerp(-Math.cos(from * Math.PI), -Math.cos(to * Math.PI), (i + 0.5) / n); return { u: Math.acos(-y) / Math.PI, a: (i * 2.399963) % TAU, row: i }; });
}

/** Tube feet: thin soft threads with a sucker, out of the five bands, longer than the spines between them. */
function feet(m: Make, test: Part, n: number, long: number) {
  const stems: Stem[] = [];
  for (let i = 0; i < n; i++) {
    const s = spot(test, 0.18 + 0.68 * m.U(300, i), ((i % 5) / 5) * TAU + (m.U(301, i) - 0.5) * 0.14), l = long * (0.55 + 0.7 * m.U(302, i));
    const bend = V(m.U(303, i) - 0.5, m.U(304, i) - 0.65, m.U(305, i) - 0.5).multiplyScalar(l * 0.7);
    stems.push({ on: s.on, from: s.p.clone().addScaledVector(s.n, -0.02), via: s.p.clone().addScaledVector(s.n, l * 0.6), to: s.p.clone().addScaledVector(s.n, l).add(bend), r: 0.011, phase: i });
  }
  m.parts.push(thicket(stems, { rows: 7, sides: 6, sway: 0.16, tip: 0.15, foot: { rings: 2 }, r: (q) => 1.1 - 0.45 * q + 1.5 * ease(0.9, 0.97, q), paint: (q, _a, _k, p) => { p.pale = 0.5 * (1 - q); p.tip = 0.8 * ease(0.85, 0.95, q); p.thin = 0.5; } }));
}

type Made = Omit<TissueSpec, 'dye'>;

function pencil(m: Make): Made {
  // Cidarids and the slate pencil urchin: few great spines, each with a ring of small guards.
  const { P, U, parts } = m, R = 0.62 + 0.12 * P.size, rows = 6 + Math.round(2 * P.count), kind = Math.floor(U(1) * 4), long = 0.62 + 0.75 * P.reach;
  const test = shell(m, { R, H: R * 0.78, plates: rows, paint: (_u, a, _s, p) => { const f = five(a); p.mark = 0.7 * (1 - ease(0.1, 0.3, f)); p.deep = 0.5 * bump(f - 0.13, 0.06); p.pale = 0.4 * ease(0.4, 0.8, f); } });
  parts.push(test);
  const S = seats(rows, 0.16, 0.93, [-0.18, 0.18], U), stems: Stem[] = [], guards: Stem[] = [], fat = 0.055 + 0.035 * U(2);
  S.forEach((s, i) => {
    const q = spot(test, s.u, s.a), mid = Math.sin(Math.PI * clamp01(s.u * 0.95)) ** 0.8, l = long * (0.35 + 0.8 * mid) * (0.85 + 0.3 * U(20, i)), lean = V(U(21, i) - 0.5, U(22, i) - 0.5, U(23, i) - 0.5).multiplyScalar(0.35);
    const d = q.n.clone().add(lean).normalize();
    stems.push({ on: q.on, from: q.p.clone().addScaledVector(q.n, -0.01), via: q.p.clone().addScaledVector(d, l * 0.5).add(V(U(41, i) - 0.5, U(42, i) - 0.5, U(43, i) - 0.5).multiplyScalar(0.12 * l)), to: q.p.clone().addScaledVector(d, l), r: fat * (0.6 + 0.5 * mid) * (0.86 + 0.28 * U(44, i)), phase: i * 1.9 });
    for (let k = 0; k < 7; k++) { const b = (k / 7) * TAU, o = q.t.clone().multiplyScalar(Math.cos(b)).addScaledVector(q.a, Math.sin(b)), f = q.p.clone().addScaledVector(o, fat * 1.75); guards.push({ on: nearest(test, f), from: f.clone().addScaledVector(q.n, -0.02), via: f.clone().addScaledVector(q.n, 0.05), to: f.clone().addScaledVector(q.n, 0.13).addScaledVector(o, k % 2 ? -0.02 : 0.05).addScaledVector(q.n, 0.03 * U(26 + k, i)), r: 0.024 * (0.85 + 0.3 * U(33 + k, i)), dorsal: o }); }
  });
  const bands = 3 + Math.floor(U(3) * 5), ridges = kind === 0 ? 3 : 5;
  parts.push(thicket(guards, { rows: 2, sides: 6, foot: { rings: 1, flare: 0.4, rise: 0.4, blend: 0.2 }, oval: [0.4, 1], r: (q) => 1.1 - 0.8 * q * q, paint: (q, _a, k, p) => { p.shell = 1; p.pale = 0.65 * q; p.mark = k % 2 ? 0.5 : 0.2; } }));
  parts.push(thicket(stems, {
    rows: 20, sides: 16, solid: true, sway: 0.035, foot: { rings: 3, flare: 1.1, rise: 0.75, blend: 0.05 }, tip: kind === 2 ? 0.25 : 0.7,
    // The rings gather at the joint and where the end turns over.
    spread: (q) => q - 0.11 * Math.sin(TAU * q) / 2 - (0.03 * Math.sin(2 * TAU * q)) / 2,
    r: (q, k) => {
      // The ball joint, the milled ring, the neck; then a shaft of one of four fashions, worn and overgrown in its own way.
      const own = 1 + ease(0.1, 0.3, q) * (0.09 * Math.sin(q * (5 + 5 * unitAt(ODD, 81, k)) + TAU * unitAt(ODD, 82, k)) + 0.03 * Math.sin(q * 23 + k));
      const foot = 0.75 * bump(q - 0.03, 0.03) + 0.55, on = ease(0.05, 0.16, q);
      const shaft = kind === 0 ? 1.25 - 0.45 * q ** 3 : kind === 1 ? 0.75 + 0.95 * Math.sin(Math.PI * clamp01(q * 0.85)) ** 1.5 : kind === 2 ? 1.05 - 0.35 * q + (0.35 + 0.5 * unitAt(ODD, 83, k)) * ease(0.68, 0.97, q) : 1.15 * (1 - 0.72 * q);
      return lerp(foot, shaft * own, on) * (kind === 2 ? 0.45 + 0.55 * Math.sqrt(1 - clamp01((q - 0.9) / 0.1) ** 2 * 0.96) : Math.sqrt(1 - 0.8 * clamp01((q - 0.86) / 0.14) ** 2));
    },
    form: (q, a, k) => 1 + ease(0.12, 0.25, q) * (kind === 0 ? 0.14 * Math.cos(3 * a) : 0.06 * Math.cos(ridges * a + k) + 0.05 * Math.cos(2 * a + 5 * q + k)),
    paint: (q, a, _k, p) => {
      const w = Math.sin(q * TAU * bands) > 0.15 ? 1 : 0; p.shell = 1;
      p.mark = q > 0.13 ? 0.85 * w : 0; p.pale = q > 0.13 ? 0.85 * (1 - w) : 0.8 * bump(q - 0.03, 0.03); p.tip = 0.7 * ease(0.93, 1, q); p.hollow = 0.4 * bump(q - 0.09, 0.03) + 0.2 * (0.5 - 0.5 * Math.cos(ridges * a));
    },
  }));
  feet(m, test, 60, 0.36);
  return { soft: 'mantle', hard: 'stereom', scale: 0.3, hardScale: 0.34, print: 0.1, stain: 0.55, relief: 1.1 };
}

function needle(m: Make): Made {
  // Diadema: hollow needles longer than the body, bands on the young, blue lines, an orange-ringed cone.
  const { P, U, parts } = m, R = 0.42 + 0.08 * P.size, young = U(1) < 0.45, long = 1 + 0.55 * P.reach;
  const test = shell(m, {
    R, H: R * 0.72, plates: 13, rows: 64, sides: 100, bulge: -0.05,
    paint: (u, a, _s, p) => { const f = five(a); p.deep = 0.35; p.tip = 0.95 * ease(0.45, 0.6, u) * bump(f - 0.62, 0.035); p.glow = 0.5 * p.tip; p.pale = 0.95 * bump(u - 0.8, 0.02) * bump(f - 1, 0.13); },
  });
  parts.push(test);
  const k = 1.1 + 0.5 * U(2);
  parts.push(turned({ base: m.axis.clone().multiplyScalar(R * 0.66), axis: m.axis, rows: 26, sides: 26, ring: (u, a, q) => { const t = Math.min(u / 0.85, 1); q[0] = R * 0.26 * k * (0.5 + 0.6 * Math.sin(Math.PI * clamp01(0.18 + 0.62 * t))) * (u > 0.85 ? 1 - (u - 0.85) * 5 : 1) * (1 + 0.05 * Math.cos(5 * a)); q[1] = R * 0.42 * k * t - (u > 0.85 ? (u - 0.85) * 0.3 : 0); }, paint: (u, _a, _s, p) => { p.thin = 0.4; p.deep = u > 0.92 ? 0.9 : 0; p.pale = 0.3 * bump(u - 0.4, 0.2); p.mark = 0.4; if (u > 0.7 && u < 0.9) { p.pale = 0.2; p.tip = 0.95; } } }));
  const stems: Stem[] = [], fine: Stem[] = [], bands = 6 + Math.floor(U(3) * 6);
  spiralSeats(430, 0.12, 0.88).forEach((s, i) => {
    if (five(s.a) < 0.12) return;
    const q = spot(test, s.u, s.a), l = long * (0.5 + 0.65 * Math.sin(Math.PI * s.u)) * (0.6 + 0.55 * U(20, i)), d = q.n.clone().addScaledVector(m.axis, 0.25).add(V(U(21, i) - 0.5, U(22, i) - 0.5, U(23, i) - 0.5).multiplyScalar(0.4)).normalize();
    stems.push({ on: q.on, from: q.p.clone(), to: q.p.clone().addScaledVector(d, l), r: 0.0135, phase: s.a * 2 + s.u * 5 });
  });
  spiralSeats(340, 0.2, 0.85).forEach((s, i) => { const q = spot(test, s.u, s.a), l = 0.3 * (0.6 + 0.6 * U(24, i)); fine.push({ on: q.on, from: q.p.clone(), to: q.p.clone().addScaledVector(q.n, l), r: 0.008, phase: i }); });
  parts.push(thicket(stems, { rows: 9, sides: 5, sway: 0.07, foot: { rings: 1, flare: 1, rise: 1.4, blend: 0.05 }, r: (q) => 1.25 * (1 - 0.86 * q) + 0.8 * bump(q, 0.03), paint: (q, _a, i, p) => { const w = young || i % 7 === 0 ? ease(-0.1, 0.1, Math.sin(q * TAU * bands)) : 0; p.shell = 1; p.pale = 0.85 * w * (1 - 0.4 * q); p.deep = 0.45 * (1 - w) * (1 - q); p.mark = 0.35 * (1 - w); p.thin = 0.5 * q; } }));
  parts.push(thicket(fine, { rows: 3, sides: 4, sway: 0.12, foot: { rings: 1, rise: 1.4, blend: 0.1 }, r: (q) => 1.2 - q, paint: (q, _a, _k, p) => { p.shell = 1; p.mark = 0.5; p.tip = 0.3 * q; } }));
  return { soft: 'leather', hard: 'carapace', scale: 0.3, hardScale: 0.3, print: 0, stain: 0.35, nacre: 0.5, rate: 1.5 };
}

function dollar(m: Make): Made {
  // Sand dollars: a coin with a five-petalled flower, notched like Rotula or pierced at the edge
  // like Encope, under a velvet of tiny spines that passes sand along in waves.
  const { P, U, parts } = m, R = 1.02 + 0.2 * P.size, kind = Math.floor(U(1) * 3), dome = 0.13 + 0.12 * P.tall, n = 5 + 2 * Math.floor(U(2) * 4), cut = 0.16 + 0.2 * P.flare;
  m.axis.set(0.18 - 0.36 * U(3), 0.52, 0.84).normalize();
  const notch = (a: number) => kind === 0 ? cut * Math.max(0, Math.cos(a * 0.5)) ** 0.7 * (0.5 - 0.5 * Math.cos(a * n * 2)) ** 3 : kind === 1 ? cut * bump(1 - five(a), 0.16) * 1.4 : 0.05 * (0.5 - 0.5 * Math.cos(5 * a));
  const petal = (r: number, a: number) => { // signed: 1 on the rim of a petal, -1 far
    const s = ((((a / TAU) * 5) % 1) + 1.5) % 1 - 0.5, L = 0.6, t = r / L, w = 0.2 * Math.sin(Math.PI * clamp01(t)) ** 0.7, d = Math.abs(s) * r * 1.25; return t < 1.02 ? { edge: bump(d - w, 0.028), in: d < w ? 1 : 0, rung: 0.5 + 0.5 * Math.sin(r * 130) } : { edge: 0, in: 0, rung: 0 };
  };
  const top = (u: number) => clamp01((1 - u) / 0.52);
  const test = turned({
    base: V(0, 0, 0), axis: m.axis, dorsal: V(0, -1, 0.2), rows: 84, sides: 168, thick: 0.12,
    ring: (u, a, q) => {
      const t = u < 0.48 ? u / 0.48 : top(u), rr = Math.sin((Math.min(t, 1) * Math.PI) / 2) ** 0.8, edge = 1 - notch(a) * ease(0.35, 1, rr);
      q[0] = R * rr * edge; q[1] = u < 0.48 ? -0.02 * (1 - rr) : dome * (1 - rr ** 2.2) + 0.075 * Math.sqrt(Math.max(0, 1 - rr ** 6));
      if (u >= 0.48) { const e = petal(rr, a); q[1] += 0.014 * e.edge - 0.01 * e.in * e.rung - 0.012 * bump(five(a) - 1, 0.03) * ease(0.1, 0.3, rr); }
    },
    paint: (u, a, _s, p) => { const rr = Math.sin((top(u) * Math.PI) / 2) ** 0.8, e = petal(rr, a); p.shell = 1; if (u < 0.48) { p.pale = 0.5; return; } p.mark = 0.9 * e.edge * (0.5 + 0.5 * e.rung); p.pale = 0.75 * e.in * (1 - e.edge) + 0.7 * bump(rr, 0.05); p.deep = 0.5 * e.edge * (1 - e.rung) + 0.4 * bump(five(a) - 1, 0.03) * ease(0.1, 0.3, rr); p.hollow = 0.4 * (1 - e.rung) * e.in; },
  });
  parts.push(test);
  const stems: Stem[] = [], fringe: Stem[] = [];
  for (let i = 0; i < 1250; i++) {
    const rr = Math.sqrt((i + 0.5) / 1250), a = i * 2.399963, e = petal(rr, a); if (e.in || e.edge > 0.5) continue;
    const u = 1 - 0.52 * (Math.asin(Math.min(rr ** (1 / 0.8), 1)) / (Math.PI / 2)), q = spot(test, Math.max(u, 0.483), a % TAU), l = 0.05 + 0.03 * U(20, i);
    stems.push({ on: q.on, from: q.p, to: q.p.clone().addScaledVector(q.n, l).addScaledVector(q.t, -l * 0.55), r: 0.011, phase: rr * 14 + 3 * Math.cos(a) });
  }
  for (let i = 0; i < 420; i++) { const a = (i / 420) * TAU, q = spot(test, 0.485, a), d = q.p.clone().normalize(), l = 0.085 + 0.05 * U(21, i); fringe.push({ on: q.on, from: q.p.clone().addScaledVector(d, -0.02), to: q.p.clone().addScaledVector(d, l).addScaledVector(m.axis, (U(22, i) - 0.5) * 0.05), r: 0.011, phase: a * 9 }); }
  parts.push(thicket(stems, { rows: 2, sides: 4, sway: 0.4, foot: { rings: 1, flare: 0.6, rise: 0.8, blend: 0.2 }, r: (q) => 0.8 + 0.5 * Math.sin(q * 3), paint: (q, _a, _k, p) => { p.shell = 1; p.tip = 0.6 * q; p.pale = 0.3 * q; p.hollow = 0.6 * (1 - q); } }));
  parts.push(thicket(fringe, { rows: 3, sides: 5, sway: 0.25, foot: { rings: 1, flare: 0.6, rise: 0.8, blend: 0.2 }, r: (q) => 1.1 - 0.75 * q, paint: (q, _a, _k, p) => { p.shell = 1; p.pale = 0.5 * q; p.tip = 0.5 * q; } }));
  return { soft: 'mantle', hard: 'stereom', scale: 0.35, hardScale: 0.4, print: 0.15, stain: 0.5, relief: 0.9, rate: 2.2 };
}

function heart(m: Make): Made {
  // Echinocardium, Lovenia: an egg with a front groove, sunk petals, and hair combed backwards.
  const { P, U, parts } = m, R = 0.78 + 0.14 * P.size, tall = 0.6 + 0.3 * P.tall, spear = U(1) < 0.5, groove = 0.1 + 0.12 * U(2);
  m.axis.set(0.12, 0.82, 0.55).normalize();
  const petal = (u: number, a: number) => { const s = ((((a / TAU) * 5) % 1) + 1.5) % 1 - 0.5, r = Math.sin(u * Math.PI); return u > 0.5 && r < 0.72 ? bump(Math.abs(s) * r, 0.045) * ease(0.03, 0.15, r) * (1 - ease(0.55, 0.72, r)) : 0; };
  const test = turned({
    base: V(0, 0, 0), axis: m.axis, dorsal: V(1, 0, 0), rows: 80, sides: 110, thick: R * 0.5,
    ring: (u, a, q) => { const th = u * Math.PI, front = bump(((a + Math.PI) % TAU) - Math.PI, 0.4), y = -Math.cos(th); q[0] = R * Math.sin(th) ** 0.8 * (1 + 0.14 * Math.cos(a) + 0.03 * Math.cos(2 * a) - groove * front * 1.5) * (1 - 0.05 * petal(u, a)); q[1] = R * tall * (y > 0 ? y * (1 - 0.13 * Math.cos(a) * Math.sin(th)) : y * 0.62) - 0.05 * petal(u, a); },
    paint: (u, a, _s, p) => { const e = petal(u, a); p.shell = 1; p.pale = 0.85 * e; p.mark = 0.8 * e * (0.5 + 0.5 * Math.sin(u * 170)); p.hollow = 0.35 * (1 - e); },
  });
  parts.push(test);
  const fur: Stem[] = [], long: Stem[] = [], back = V(-1, 0, 0);
  spiralSeats(1350, 0.05, 0.95).forEach((s, i) => {
    const q = spot(test, s.u, s.a); if (petal(s.u, s.a) > 0.35) return;
    const flow = back.clone().addScaledVector(m.axis, 0.25 * Math.sin(3 * q.p.x + 2 * q.p.z)).addScaledVector(q.n, -back.dot(q.n)).normalize(), l = 0.17 * (0.7 + 0.6 * U(20, i)) * (0.8 + 0.5 * bump(s.u - 0.35, 0.2));
    fur.push({ on: q.on, from: q.p, via: q.p.clone().addScaledVector(q.n, l * 0.42).addScaledVector(flow, l * 0.3), to: q.p.clone().addScaledVector(q.n, l * 0.42).addScaledVector(flow, l), r: 0.0115, phase: q.p.x * 6 + q.p.z * 2 });
  });
  if (spear) spiralSeats(150, 0.5, 0.9).forEach((s, i) => { const q = spot(test, s.u, s.a); if (petal(s.u, s.a) > 0.2 || five(s.a) < 0.3) return; const l = 0.6 * (0.6 + 0.6 * U(21, i)) * (0.6 + 0.6 * P.reach); long.push({ on: q.on, from: q.p, via: q.p.clone().addScaledVector(q.n, l * 0.45), to: q.p.clone().addScaledVector(q.n, l * 0.5).addScaledVector(back, l * 0.9), r: 0.014, phase: i }); });
  parts.push(thicket(fur, { rows: 4, sides: 4, sway: 0.16, foot: { rings: 1, flare: 0.7, rise: 1, blend: 0.15 }, r: (q) => 1.15 - 0.85 * q, paint: (q, _a, k, p) => { p.shell = 1; p.hollow = 0.6 * (1 - q); p.pale = 0.5 * q * (0.6 + 0.4 * Math.sin(k)); p.tip = 0.45 * q; p.mark = 0.35 * (1 - q); } }));
  if (long.length) parts.push(thicket(long, { rows: 10, sides: 5, sway: 0.1, foot: { rings: 2, flare: 0.8, rise: 1.2, blend: 0.08 }, r: (q) => 1.2 - q, paint: (q, _a, _k, p) => { p.shell = 1; p.pale = 0.7 * ease(-0.2, 0.2, Math.sin(q * 30)); p.mark = 0.6 * (1 - p.pale); } }));
  return { soft: 'mantle', hard: 'stereom', scale: 0.35, hardScale: 0.35, print: 0.1, stain: 0.35, relief: 0.8, rate: 1.3 };
}

function shingle(m: Make): Made {
  // Colobocentrotus: spines worn down to a mosaic of tiles, and a skirt of paddles that hugs the rock.
  const { P, U, parts } = m, R = 0.88 + 0.12 * P.size, H = R * (0.55 + 0.35 * P.tall);
  const test = shell(m, { R, H, low: 0.12, plates: 9, rows: 40, sides: 60, paint: (_u, _a, _s, p) => { p.deep = 0.8; } });
  parts.push(test);
  const tiles: Stem[] = [], n = 230 + Math.round(190 * P.count), step = Math.sqrt((2 * Math.PI * R * R * 1.15) / n);
  spiralSeats(n, 0.56, 0.995).forEach((s, i) => { const q = spot(test, s.u, s.a), h = 0.05 + 0.025 * U(20, i); tiles.push({ on: q.on, from: q.p.clone().addScaledVector(q.n, -0.02), to: q.p.clone().addScaledVector(q.n, h), r: step * 0.56, dorsal: q.a, phase: i }); });
  parts.push(thicket(tiles, {
    rows: 5, sides: 12, sway: 0, tip: 0.1, foot: { rings: 1, flare: 0.1, rise: 0.2, blend: 0.3 }, spread: (q) => 1 - (1 - q) ** 1.6,
    r: (q) => q < 0.3 ? 0.55 + 0.4 * ease(0, 0.3, q) : q < 0.86 ? 0.98 + 0.03 * Math.sin(q * 5) : lerp(0.92, 0.35, (q - 0.86) / 0.14),
    form: (_q, a, k) => 1 + 0.06 * Math.cos(6 * a + k) + 0.03 * Math.cos(5 * a + k * 1.7), paint: (q, _a, k, p) => { const tone = U(30, k); p.shell = 1; p.hollow = 0.9 * (1 - ease(0.15, 0.6, q)); p.mark = 0.75 * ease(0.55, 1, tone); p.pale = 0.5 * bump(q - 0.88, 0.06) + 0.3 * (tone < 0.25 ? 1 : 0); p.tip = 0.35 * ease(0.9, 1, q) * tone; },
  }));
  const skirt = (count: number, u: number, l: number, drop: number, w: number, id: number) => {
    const stems: Stem[] = [];
    for (let i = 0; i < count; i++) { const a = ((i + 0.5 * id) / count) * TAU, q = spot(test, u, a), out = q.p.clone().addScaledVector(m.axis, -q.p.dot(m.axis)).normalize(), L = l * (0.88 + 0.24 * U(40 + id, i)); stems.push({ on: q.on, from: q.p.clone().addScaledVector(out, -0.03), via: q.p.clone().addScaledVector(out, L * 0.6).addScaledVector(m.axis, -drop * 0.2), to: q.p.clone().addScaledVector(out, L).addScaledVector(m.axis, -drop), r: w, dorsal: m.axis, phase: a * 3 }); }
    parts.push(thicket(stems, { rows: 7, sides: 10, oval: [0.32, 1], sway: 0.03, solid: true, foot: { rings: 2, flare: 0.35, rise: 0.4, blend: 0.15 }, r: (q) => 0.5 + 0.55 * ease(0, 0.6, q) - 0.45 * ease(0.86, 1, q), paint: (q, a, _k, p) => { p.shell = 1; p.mark = 0.6 * (1 - ease(0.2, 0.7, q)); p.pale = 0.55 * bump(q - 0.9, 0.09); p.tip = 0.5 * ease(0.5, 0.85, q); p.hollow = 0.35 * bump(q, 0.15) + 0.2 * Math.abs(Math.sin(a)); } }));
  };
  const c = 38 + Math.round(18 * U(4)), w = ((TAU * R * 1.12) / c) * 0.5, l = 0.3 + 0.3 * P.reach;
  skirt(c, 0.5, l * 0.75, 0.06, w, 1); skirt(c, 0.44, l * 1.15, 0.12, w * 1.15, 0);
  return { soft: 'mantle', hard: 'stereom', scale: 0.35, hardScale: 0.3, print: 0.12, stain: 0.6, relief: 1.1 };
}

function flower(m: Make): Made {
  // Toxopneustes: the test hides under open jaws on stalks, each like a small round flower.
  const { P, U, parts } = m, R = 0.8 + 0.14 * P.size, n = 210 + Math.round(120 * P.count), size = 0.088 + 0.03 * P.flare;
  const test = shell(m, { R, H: R * 0.8, plates: 12, rows: 60, sides: 90, paint: (_u, a, _s, p) => { const f = five(a); p.mark = 0.6 * (1 - ease(0.2, 0.4, f)); p.pale = 0.5 * ease(0.4, 0.8, f); } });
  parts.push(test);
  const stems: Stem[] = [], spines: Stem[] = [], open: number[] = [];
  spiralSeats(n, 0.1, 0.985).forEach((s, i) => { const q = spot(test, s.u, s.a), l = 0.17 + 0.13 * U(20, i), d = q.n.clone().add(V(U(21, i) - 0.5, U(22, i) - 0.5, U(23, i) - 0.5).multiplyScalar(0.45)).normalize(); stems.push({ on: q.on, from: q.p.clone().addScaledVector(q.n, -0.01), via: q.p.clone().addScaledVector(q.n, l * 0.5), to: q.p.clone().addScaledVector(d, l), r: size * (0.65 + 0.6 * U(24, i)), phase: i * 2.4 }); open.push(0.55 + 0.45 * U(25, i)); });
  spiralSeats(330, 0.08, 0.97).forEach((s, i) => { const q = spot(test, s.u, s.a + 0.1); let l = 0.16 + 0.16 * U(26, i);
    // A spine under an open face stops short of it.
    for (const f of stems) { const d = f.to.clone().sub(q.p), h = d.dot(q.n); if (h > 0 && h < l + 0.03 && d.addScaledVector(q.n, -h).length() < f.r * 1.05) l = Math.max(0.06, Math.min(l, h - 0.05)); }
    spines.push({ on: q.on, from: q.p, to: q.p.clone().addScaledVector(q.n, l), r: 0.016, phase: i }); });
  parts.push(thicket(spines, { rows: 3, sides: 5, sway: 0.06, foot: { rings: 1, flare: 0.8, rise: 1, blend: 0.12 }, r: (q) => 1.1 - 0.5 * q, paint: (q, _a, _k, p) => { p.shell = 1; p.mark = 0.7 * ease(-0.2, 0.2, Math.sin(q * 14)); p.pale = 0.6 * (1 - p.mark); } }));
  // The open faces: a disc with a pale rim, a coloured field, three grooves, a deep centre.
  const faces: Stem[] = stems.map((s) => { const d = s.to.clone().sub(s.via!).normalize(); return { from: s.to.clone().addScaledVector(d, -0.012), to: s.to.clone().addScaledVector(d, 0.012), r: s.r, phase: s.phase }; });
  const stalks = thicket(stems, { rows: 5, sides: 8, sway: 0.1, tip: 0, foot: { rings: 2, flare: 2, rise: 2.4 }, r: (q) => 0.17 + 0.5 * ease(0.72, 1, q), paint: (q, _a, _k, p) => { p.thin = 0.4; p.pale = 0.6 * q; } }); parts.push(stalks);
  // The way its stalk swings (`sway` of a thicket).
  const swing = stems.map((s) => basis(s.to.clone().sub(s.from).normalize())[0].multiplyScalar(0.1 * s.to.distanceTo(s.from)));
  parts.push(inlaid(discs(faces, open, swing, stems), stems.map((_s, k) => ({ host: stalks, u: stalks.along!(k, 1), a: 0 }))));
  return { soft: 'mantle', hard: 'stereom', scale: 0.28, hardScale: 0.3, print: 0.1, stain: 0.25, relief: 0.7, rate: 0.8 };
}

function fire(m: Make): Made {
  // Asthenosoma: a soft test like a cushion, bunches of spines whose tips wear beads of venom.
  const { P, U, parts } = m, R = 0.8 + 0.16 * P.size, sacs = 1 + Math.floor(U(1) * 3), long = 0.42 + 0.4 * P.reach;
  const test = shell(m, {
    R, H: R * (0.42 + 0.2 * P.tall), plates: 15, bulge: 0.16, sides: 140,
    shape: (u, a, q) => { q[0] *= 1 + 0.03 * Math.sin(u * 60) * five(a); q[1] += 0.06 * R * five(a) * Math.sin(Math.PI * u); },
    paint: (u, a, s, p) => { const f = five(a); p.shell = 0; p.hollow = 0.45 * s + 0.4 * bump(f, 0.1); p.pale = 0.85 * bump(f - 0.36, 0.07) + 0.4 * s; p.mark = 0.75 * ease(0.45, 0.8, f) * (0.6 + 0.4 * Math.sin(u * 47)); p.deep = 0.5 * bump(f, 0.12); p.tip = 0.6 * bump(f - 1, 0.06); },
  });
  parts.push(test);
  const stems: Stem[] = [], skirt: Stem[] = [];
  seats(13, 0.2, 0.95, [-0.3, -0.18, -0.07, 0.07, 0.18, 0.3], U).forEach((s, i) => { if (U(19, i) < 0.12) return; const q = spot(test, s.u, s.a), l = long * (0.5 + 0.7 * U(20, i)) * (0.6 + 0.5 * Math.sin(Math.PI * s.u)), d = q.n.clone().add(V(U(21, i) - 0.5, U(22, i) - 0.5, U(23, i) - 0.5).multiplyScalar(0.6)).normalize(); stems.push({ on: q.on, from: q.p, to: q.p.clone().addScaledVector(d, l), r: 0.017, phase: s.a * 3 + U(24, i) }); });
  for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU, q = spot(test, 0.4, a), l = long * 0.8; skirt.push({ on: q.on, from: q.p, to: q.p.clone().addScaledVector(q.n, l * (0.8 + 0.4 * U(26, i))), r: 0.017, phase: i }); }
  parts.push(thicket([...stems, ...skirt], {
    rows: 11 + 2 * sacs, sides: 11, sway: 0.09, foot: { rings: 2, flare: 0.9, rise: 1.3, blend: 0.08 }, r: (q) => { let v = 0.95 - 0.35 * q; for (let k = 0; k < sacs; k++) v = Math.max(v, 2.7 * (1 - 0.18 * k) * Math.sqrt(Math.max(0, 1 - ((q - 0.9 + k * 0.17) / 0.085) ** 2))); return q > 0.985 ? 0.4 : v; },
    paint: (q, _a, _k, p) => { let on = 0; for (let k = 0; k < sacs; k++) on = Math.max(on, bump(q - 0.9 + k * 0.17, 0.07)); p.shell = on > 0.4 ? 0 : 1; p.tip = 0.95 * on; p.thin = 0.6 * on; p.glow = 0.12 * on; p.mark = (1 - on) * 0.6 * ease(-0.2, 0.2, Math.sin(q * 26)); p.pale = (1 - on) * 0.7 * (1 - p.mark); },
  }));
  feet(m, test, 50, 0.4);
  return { soft: 'leather', hard: 'stereom', scale: 0.4, hardScale: 0.3, print: 0.15, stain: 0.4, relief: 0.9, rate: 1.1 };
}

/** The open jaws of a flower urchin: rim, field, three grooves, dark centre. */
function discs(faces: Stem[], open: number[], swing: Vector3[], stems: Stem[]): Part {
  const R = [0.5, 0.88, 1, 0.9, 0.56, 0.2], H = [-0.3, -0.14, 0.03, 0.15, 0, -0.2];
  return thicket(faces.map((f, k) => { const d = f.to.clone().sub(f.from).normalize(), c = f.from.clone().lerp(f.to, 0.5); return { ...f, from: c.clone().addScaledVector(d, -0.5 * f.r), to: c.clone().addScaledVector(d, 0.5 * f.r), r: f.r * open[k] }; }), {
    rows: 5, sides: 18, spread: (q) => 0.5 + H[Math.round(q * 5)], r: (q) => R[H.reduce((b, h, i) => (Math.abs(h + 0.5 - q) < Math.abs(H[b] + 0.5 - q) ? i : b), 0)],
    form: (_q, a, k) => 1 - 0.14 * (0.5 + 0.5 * Math.cos(3 * a + k)) ** 3 + 0.05 * Math.cos(a + 2.4 * k),
    paint: (q, a, k, p) => {
      const i = H.reduce((b, h, j) => (Math.abs(h + 0.5 - q) < Math.abs(H[b] + 0.5 - q) ? j : b), 0), slit = Math.max(0, Math.cos(3 * a + k)) ** 14, d = swing[k];
      p.pale = i === 1 || i === 2 ? 0.95 : i === 3 ? 0.35 : 0; p.tip = i === 3 || i === 4 ? 0.6 : 0; p.mark = i >= 4 ? 0.85 : 0; p.deep = i === 5 ? 0.6 : 0.5 * slit; p.thin = i < 3 ? 0.6 : 0.25; p.hollow = i === 5 ? 0.6 : 0;
      p.fx = d.x; p.fy = d.y; p.fz = d.z; p.phase = stems[k].phase!;
    },
  });
}

const MAKE: Record<Form, (m: Make) => Made> = { pencil, needle, dollar, heart, shingle, flower, fire };

export function urchin(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 600 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)];
  const axis = V((U(1) - 0.5) * 0.7, 0.9, 0.25 + 0.5 * U(2)).normalize(), parts: Part[] = [];
  const made = MAKE[form]({ P: genome.plan, U: (i, j) => U(10 + i, j), axis, parts });
  return {
    kind: 'urchin', mode: 'drift', body: new Body(parts, { origin: V(0, 0.9, 0), dir: V(0, -1, 0), length: 1.8 }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false,
    family: `urchin ${form}`, oddity: form, tissue: { ...made, dye: dyed(DYES[form], U(3), [U(4), U(5)], 0.15) },
  };
}
