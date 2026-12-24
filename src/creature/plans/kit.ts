import { CatmullRomCurve3, Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import { denCode, type Den } from '../../motion/den';
import { round, skinPart, sweep, type SkinSpec, type Sweep } from '../anatomy';
import { basis, newSample, type Paint, type Part, type SurfaceSample } from '../parts';
import { oklch, type Palette } from '../palette';
import type { Ring, Zone } from './types';

/** Organs shared by the modelled animals (anatomy.ts): limbs, turned forms, plates, eyes, dyes. */

const TAU = Math.PI * 2;
export const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
export const ease = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** A soft bump of width `w` round 0. */
export const bump = (x: number, w: number) => Math.exp(-(x * x) / (w * w));
/** Signed distance between two angles. */
export const turnTo = (a: number, b: number) => { const d = (((a - b) % TAU) + TAU * 1.5) % TAU - Math.PI; return d; };

/** A smooth line through a few points. */
export const curve = (points: Vector3[], n = 24): Vector3[] => new CatmullRomCurve3(points, false, 'centripetal').getPoints(n);

export type PaintFn = (u: number, a: number, at: SurfaceSample, out: Paint) => void;

export interface LimbSpec extends Omit<SkinSpec, 'at' | 'core' | 'thick' | 'balls' | 'rows' | 'sides'> {
  points: Vector3[];
  /** Radius at u, before the ends are rounded. */
  r(u: number): number;
  /** Swelling, ridges, folds: a factor on the radius. */
  form?(u: number, a: number): number;
  /** Half height along the dorsal side and half width across, as factors of r. */
  oval?: [number, number];
  dorsal?: Vector3 | ((i: number, tangent: Vector3) => Vector3);
  rows?: number;
  sides?: number;
  /** Which ends close in a round tip (default both). */
  close?: 'both' | 'start' | 'end' | 'none';
  balls?: number;
}

/** A limb, a body, a finger: a line with a thickness and soft round ends. */
export function limb(o: LimbSpec): Sweep {
  const close = o.close ?? 'both', [ox, oy] = o.oval ?? [1, 1];
  let L = 0;
  for (let i = 1; i < o.points.length; i++) L += o.points[i].distanceTo(o.points[i - 1]);
  const r0 = o.r(0), r1 = o.r(1);
  const r = (u: number) => o.r(u) * (close === 'both' || close === 'start' ? round(u, L, r0) : 1) * (close === 'both' || close === 'end' ? round(1 - u, L, r1) : 1);
  return sweep({
    ...o, rows: o.rows ?? 28, sides: o.sides ?? 12, spread: o.spread ?? (close === 'none' ? 'even' : 'ends'), radius: o.r,
    section: (u, a, w) => { const q = r(u) * (o.form ? o.form(u, a) : 1); w[0] = q * ox * Math.cos(a); w[1] = q * oy * Math.sin(a); },
  });
}

/** A form turned about a straight axis: rings (radius, height) at u, each point of a ring free to move. */
export function turned(o: Omit<SkinSpec, 'at' | 'core' | 'thick' | 'balls'> & {
  base: Vector3; axis: Vector3; dorsal?: Vector3;
  /** Radius and height at (u, a), world units. */
  ring(u: number, a: number, out: number[]): void;
  thick?: number;
}): Part {
  const y = o.axis.clone().normalize();
  const ref = o.dorsal ?? (Math.abs(y.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0));
  const x = ref.clone().addScaledVector(y, -ref.dot(y)).normalize(), z = new Vector3().crossVectors(y, x);
  const q = [0, 0], b = o.base, balls: number[] = [];
  let thick = 0;
  for (let i = 0; i <= 10; i++) {
    let r = 0, h = 0;
    for (let j = 0; j < 4; j++) { o.ring(i / 10, (j / 4) * TAU, q); r += q[0] / 4; h += q[1] / 4; }
    thick = Math.max(thick, r);
    const R = r * 0.9;
    // A flat ring is filled by a rosette of balls, not by one big one.
    balls.push(b.x + y.x * h, b.y + y.y * h, b.z + y.z * h, R);
  }
  return skinPart({
    ...o, balls, thick: () => o.thick ?? thick,
    at: (u, a, out) => {
      o.ring(u, a, q);
      const c = Math.cos(a) * q[0], s = Math.sin(a) * q[0], h = q[1];
      out[0] = b.x + x.x * c + z.x * s + y.x * h; out[1] = b.y + x.y * c + z.y * s + y.y * h; out[2] = b.z + x.z * c + z.z * s + y.z * h;
    },
    core: (u, _a, out) => { o.ring(u, 0, q); const h = q[1]; out[0] = b.x + y.x * h; out[1] = b.y + y.y * h; out[2] = b.z + y.z * h; },
  });
}

/** An eye set on a bulb of its own. The ring that draws it (a bead of tone 4) goes in `rings`. */
export function eye(rings: Ring[], index: number, at: Vector3, out: Vector3, r: number, o: { g?: number; lid?: number; stalk?: number; paint?: PaintFn } = {}): Part {
  const n = out.clone().normalize(), stalk = o.stalk ?? 1;
  const part = turned({
    base: at.clone().addScaledVector(n, -r * 0.5), axis: n, rows: 14, sides: 16, g: o.g, thick: r,
    ring: (u, _a, q) => {
      // A cuff of skin that rises to a thick round lid and turns in under the eyeball.
      const t = u * 1.15;
      q[0] = r * (t < 1 ? lerp(1.32, 1.08, ease(0, 1, t)) - 0.12 * ease(0.8, 1, t) : lerp(0.96, 0.5, (t - 1) / 0.15));
      q[1] = r * (t < 1 ? (0.5 + 0.55 * stalk) * Math.sin((t * Math.PI) / 2) : (0.5 + 0.55 * stalk) - 0.35 * ((t - 1) / 0.15));
    },
    paint: (u, a, s, p) => { o.paint?.(u, a, s, p); p.deep = Math.max(p.deep, 0.7 * ease(0.62, 0.95, u)); p.hollow = ease(0.86, 1, u); },
  });
  const wide = r * 1.9;
  rings.push({ part: index, u: 1, count: 1, phase: 0, kind: 'bead', width: wide, length: wide, ragged: 0, slot: 0, tone: 4, axis: (_s, d) => { d[0] = n.x; d[1] = n.y; d[2] = n.z; } });
  const own = part.sample;
  // The eyeball's middle sits a third of a radius below the lid, so the lid holds it all round.
  const seat = at.clone().addScaledVector(n, r * (0.55 * stalk - 0.22));
  part.sample = (u, a, s) => {
    own(u, a, s);
    if (u === 1) { s.px = seat.x; s.py = seat.y; s.pz = seat.z; s.nx = n.x; s.ny = n.y; s.nz = n.z; }
    return s;
  };
  return part;
}

/** Point, outward normal, direction along u and direction round, at a place of a part. */
export function spot(part: Part, u: number, a: number) {
  const s = part.sample(u, a, newSample());
  return { p: new Vector3(s.px, s.py, s.pz), n: new Vector3(s.nx, s.ny, s.nz), t: new Vector3(s.tx, s.ty, s.tz), a: new Vector3(s.ax, s.ay, s.az) };
}

/** Ties a whole part to a bone (motion/rig.ts). */
export function tied<T extends Part>(part: T, bone: number): T {
  part.joint = (_u, _a, out) => { out[0] = out[1] = bone; out[2] = 0; };
  return part;
}

/** One piece of a jointed limb, from one joint to the next: thickness at both, and the bone it moves with. */
export interface Podomere { a: Vector3; b: Vector3; r0: number; r1: number; bone: number }
/** Rings of a piece: narrow in the socket of the one before it, a shaft that widens, a lip, and the way back in under it. */
const RINGS = 9;

/**
 * A limb of an animal with its skeleton outside: hard pieces, each held in the flared end of the
 * one before it, so that a joint may fold and still read as a socket. `across` is the axis all its
 * joints turn about. The last piece is a claw, bowed by `claw` of its length towards the inside.
 */
export function jointed(o: { pieces: Podomere[]; across: Vector3; sides?: number; oval?: [number, number]; claw?: number; g?: number; paint(piece: number, s: number, a: number, out: Paint): void }): Part {
  const { pieces } = o, m = pieces.length, [ox, oy] = o.oval ?? [0.86, 1.08], F: number[] = [], S: number[] = [], balls: number[] = [];
  const y = new Vector3(), d = new Vector3(), p = new Vector3(), x = o.across;
  pieces.forEach(({ a, b, r0, r1 }, k) => {
    const l = d.subVectors(b, a).length(), last = k === m - 1;
    d.normalize(); y.crossVectors(d, x).normalize();
    const rings: [number, number][] = last
      ? [[-0.3 * r0, 0.5 * r0], [0.3 * r0, 0.78 * r0], [l * 0.18, 0.9 * r0], [l * 0.36, 0.8 * r0], [l * 0.54, 0.62 * r0], [l * 0.7, 0.44 * r0], [l * 0.84, 0.27 * r0], [l * 0.95, 0.11 * r0], [l, 0]]
      : [[-0.3 * r0, k ? 0.5 * r0 : 0], [0.3 * r0, 0.76 * r0], [l * 0.2, 0.86 * r0], [l * 0.5, lerp(r0, r1, 0.5)], [l * 0.78, lerp(r0, r1, 0.85)], [l - 0.55 * r1, 1.08 * r1], [l - 0.08 * r1, 1.17 * r1], [l + 0.04 * r1, 1.08 * r1], [l - 0.12 * r1, 0.6 * r1]];
    for (const [s, r] of rings) {
      const q = clamp01(s / l), bow = last ? (o.claw ?? 0) * l * q * q : 0;
      p.copy(a).addScaledVector(d, s).addScaledVector(y, bow);
      F.push(p.x, p.y, p.z, x.x, x.y, x.z, y.x, y.y, y.z, r); S.push(q);
    }
    for (let i = 0; i < 3; i++) { p.copy(a).addScaledVector(d, (l * (i + 0.5)) / 3); balls.push(p.x, p.y, p.z, lerp(r0, r1, (i + 0.5) / 3) * (last ? 1 - 0.3 * i : 1)); }
  });
  const R = m * RINGS - 1, row = (u: number) => Math.min(Math.max(Math.round(u * R), 0), R);
  const part = skinPart({
    rows: R, sides: o.sides ?? 9, balls, g: o.g,
    at: (u, a, out) => { const f = row(u) * 10, c = Math.cos(a) * F[f + 9] * ox, s = Math.sin(a) * F[f + 9] * oy; for (let j = 0; j < 3; j++) out[j] = F[f + j] + F[f + 3 + j] * c + F[f + 6 + j] * s; },
    core: (u, _a, out) => { const f = row(u) * 10; out[0] = F[f]; out[1] = F[f + 1]; out[2] = F[f + 2]; },
    thick: (u) => pieces[Math.floor(row(u) / RINGS)].r0,
    paint: (u, a, _s, out) => {
      const i = row(u), k = Math.floor(i / RINGS), n = i % RINGS;
      out.shell = 1;
      if (k < m - 1) { out.hollow = n === 8 ? 1 : 0; out.pale = n === 6 || n === 7 ? 0.8 : 0; }
      if (n < 2 && k > 0) { out.hollow = 0.9 - 0.4 * n; out.shell = n; }
      o.paint(k, S[i], a, out);
    },
  });
  part.joint = (u, _a, out) => { out[0] = out[1] = pieces[Math.floor(row(u) / RINGS)].bone; out[2] = 0; };
  RUNS.add(part);
  return part;
}

/** Key of the small differences between one stem and the next: the same for every seed, so it draws nothing from a genome. */
export const ODD = 0x51ab7e;
/** A slack line instead of a straw: stem `k`, of length `l`, wanders a little from its bow, most past the middle. */
export function waver(k: number, l: number, much = 1): NonNullable<Stem['path']> {
  const a = TAU * unitAt(ODD, k, 7), w = 3.2 + 2.6 * unitAt(ODD, k, 8), h = l * much * (0.02 + 0.035 * unitAt(ODD, k, 9)), x = new Vector3(Math.cos(a), 0, Math.sin(a));
  return (q, p, t) => { const s = h * q * Math.sin(w * q + a), c = h * (Math.sin(w * q + a) + q * w * Math.cos(w * q + a)); p.addScaledVector(x, s); t.multiplyScalar(l).addScaledVector(x, c).normalize(); };
}

/** Place and direction (unit) at q along the line of a stem, as `thicket` draws it. */
export function along(s: Stem, q: number, point: Vector3, tangent: Vector3): void {
  const w = 1 - q, v = s.via, a = s.from, b = s.to;
  if (v) { point.copy(a).multiplyScalar(w * w).addScaledVector(v, 2 * q * w).addScaledVector(b, q * q); tangent.subVectors(v, a).multiplyScalar(w).addScaledVector(b, q).addScaledVector(v, -q).normalize(); }
  else { point.lerpVectors(a, b, q); tangent.subVectors(b, a).normalize(); }
  s.path?.(q, point, tangent);
}

/**
 * Where the rings of a stem go: close together where its outline turns, wide apart where it runs straight. Evenly
 * spread, a bead at the end of a thread got one ring or two and came out as a cut gem.
 */
function rings(rows: number, r: (q: number) => number): number[] {
  const N = 240, y = Array.from({ length: N + 1 }, (_, i) => r(i / N)), mean = y.reduce((a, b) => a + b, 0) / (N + 1) || 1, sum = [0];
  for (let i = 0; i < N; i++) {
    const c = Math.min(Math.max(i, 1), N - 1), turn = Math.sqrt(Math.abs(y[c + 1] - 2 * y[c] + y[c - 1]) * N * N / mean);
    sum.push(sum[i] + 1 + 0.3 * Math.min(turn, 40));
  }
  let i = 0;
  return Array.from({ length: rows + 1 }, (_, j) => { const s = (j / rows) * sum[N]; while (i < N - 1 && sum[i + 1] < s) i++; return Math.min((i + (s - sum[i]) / (sum[i + 1] - sum[i])) / N, 1); });
}

/** One stem of a thicket: a bent line from its root to its tip. */
export interface Stem { from: Vector3; via?: Vector3; to: Vector3; r: number; g?: number; phase?: number; dorsal?: Vector3; /** A line of its own instead of the plain bow. */ path?(q: number, point: Vector3, tangent: Vector3): void }

/**
 * Many small stems (spines, bristles, polyps, scales) in one part. Each is a run of rings that
 * begins and ends in a point, so the strip from one to the next has no area.
 */
export function thicket(stems: Stem[], o: {
  rows: number; sides: number;
  /** Radius at q along stem k, as a factor of its own r. */
  r(q: number, k: number): number;
  form?(q: number, a: number, k: number): number;
  oval?: [number, number];
  /** Where the rings sit along the stem (default even). */
  spread?(q: number): number;
  paint?(q: number, a: number, k: number, out: Paint): void;
  /** Swing of the tips, as a share of each stem's length. */
  sway?: number;
  /** Let the stems shade the parts near them: worth it for a few dozen thick ones. */
  solid?: boolean;
  /**
   * How far the end stands out past the last ring, in radii of that ring: living ends are round (default 0.7).
   * 0 cuts it flat, as a sucker or a worn tile is; below 0 it is the bottom of an open mouth.
   */
  tip?: number;
}): Part {
  const m = o.rows + 3, R = stems.length * m - 1, dome = o.tip ?? 0.7, F: number[] = [], run: number[] = [], [ox, oy] = o.oval ?? [1, 1], balls: number[] = [];
  const p = new Vector3(), t = new Vector3(), y = new Vector3();
  const seat = o.spread || o.rows < 4 ? undefined : rings(o.rows, (q) => o.r(q, 0));
  const place = (j: number) => { const q = clamp01((j - 1) / o.rows); return o.spread ? o.spread(q) : seat ? seat[Math.round(q * o.rows)] : q; };
  stems.forEach((s, k) => {
    let far = 0;
    const via = s.via ?? s.from.clone().lerp(s.to, 0.5), x = s.dorsal ? s.dorsal.clone() : basis(t.subVectors(via, s.from).normalize())[0].clone();
    for (let j = 0; j < m; j++) {
      const q = place(j), w = 1 - q;
      p.copy(s.from).multiplyScalar(w * w).addScaledVector(via, 2 * q * w).addScaledVector(s.to, q * q);
      t.subVectors(via, s.from).multiplyScalar(w).addScaledVector(s.to, q).addScaledVector(via, -q).normalize();
      s.path?.(q, p, t);
      if (j === m - 1) p.addScaledVector(t, dome * s.r * o.r(q, k));
      x.addScaledVector(t, -x.dot(t)).normalize(); y.crossVectors(t, x);
      if (j > 0) far += Math.hypot(p.x - F[F.length - 10], p.y - F[F.length - 9], p.z - F[F.length - 8]);
      run.push(far);
      F.push(p.x, p.y, p.z, x.x, x.y, x.z, y.x, y.y, y.z, j === 0 || j === m - 1 ? 0 : s.r * o.r(q, k));
      if (o.solid && j > 1 && j % 2 === 0 && j < m - 1) balls.push(p.x, p.y, p.z, s.r * o.r(q, k));
    }
  });
  const row = (u: number) => Math.min(Math.max(Math.round(u * R), 0), R);
  const len = stems.map((s) => s.from.distanceTo(s.to)), side = stems.map((s) => basis(t.subVectors(s.to, s.from).normalize())[0].clone());
  const part = skinPart({
    rows: R, sides: o.sides, balls, g: stems[0]?.g === undefined ? undefined : (u) => stems[Math.floor(row(u) / m)].g!,
    at: (u, a, out) => {
      const i = row(u), k = Math.floor(i / m), f = i * 10, w = F[f + 9] * (o.form && F[f + 9] > 0 ? o.form(place(i % m), a, k) : 1), c = Math.cos(a) * w * ox, s = Math.sin(a) * w * oy;
      for (let j = 0; j < 3; j++) out[j] = F[f + j] + F[f + 3 + j] * c + F[f + 6 + j] * s;
    },
    core: (u, _a, out) => { const f = row(u) * 10; out[0] = F[f]; out[1] = F[f + 1]; out[2] = F[f + 2]; },
    thick: (u) => stems[Math.floor(row(u) / m)].r,
    paint: (u, a, _s, out) => {
      const i = row(u), k = Math.floor(i / m), q = place(i % m);
      if (o.sway) { const n = side[k], h = o.sway * len[k] * q * q; out.fx = n.x * h; out.fy = n.y * h; out.fz = n.z * h; out.phase = stems[k].phase ?? k * 2.4; }
      o.paint?.(q, a, k, out);
    },
  });
  RUNS.add(part);
  part.hold = (u, out) => { const i = row(u), s = stems[Math.floor(i / m)].from; out[0] = s.x; out[1] = s.y; out[2] = s.z; out[3] = run[i]; out[4] = Math.floor(i / m); };
  return part;
}

/** A hair of a fringe: its root, the way to its tip, which stem it stands on and how far along it (0..1). */
export interface Hair { at: Vector3; to: Vector3; k: number; q: number }
/**
 * The finest organs (tube feet, barbs, bristles) in one part: each hair is a single sliver, three points seen
 * from both sides. A ring cannot draw them: it webs every tooth to the next one, and costs three times as much.
 * `w` is half the width at the root. The light sees them round.
 */
export function slivers(hairs: Hair[], o: { w: number; across(hair: Hair, out: Vector3): void; run?(hair: Hair): number; paint(hair: Hair, tip: number, p: Paint): void }): Part {
  const n = hairs.length, side = new Vector3(), c = [0, 0, 0], hair = (u: number) => hairs[Math.min(Math.max(Math.round(u * (n - 1)), 0), n - 1)];
  for (const h of hairs) { c[0] += h.at.x / n; c[1] += h.at.y / n; c[2] += h.at.z / n; }
  let far = 0;
  for (const h of hairs) far = Math.max(far, Math.hypot(h.at.x - c[0], h.at.y - c[1], h.at.z - c[2]) + h.to.length());
  const part: Part = {
    role: 'body', sliver: true, rows: n - 1, sides: 2, sd: () => Infinity, bound: { x: c[0], y: c[1], z: c[2], r: far },
    // Round the row: left of the root, the tip, right of the root.
    sample: (u, a, s) => {
      const h = hair(u), j = a < 1 ? -1 : a > 4 ? 1 : 0, l = h.to.length() || 1e-6;
      o.across(h, side); side.addScaledVector(h.to, -side.dot(h.to) / (l * l)).normalize();
      const nx = (h.to.y * side.z - h.to.z * side.y) / l, ny = (h.to.z * side.x - h.to.x * side.z) / l, nz = (h.to.x * side.y - h.to.y * side.x) / l;
      s.px = h.at.x + (j ? side.x * o.w * j : h.to.x); s.py = h.at.y + (j ? side.y * o.w * j : h.to.y); s.pz = h.at.z + (j ? side.z * o.w * j : h.to.z);
      s.nx = nx * 0.72 + side.x * 0.69 * j; s.ny = ny * 0.72 + side.y * 0.69 * j; s.nz = nz * 0.72 + side.z * 0.69 * j;
      if (!j) { s.nx = nx * 0.8 + (h.to.x / l) * 0.6; s.ny = ny * 0.8 + (h.to.y / l) * 0.6; s.nz = nz * 0.8 + (h.to.z / l) * 0.6; }
      s.cx = h.at.x; s.cy = h.at.y; s.cz = h.at.z; s.tx = h.to.x / l; s.ty = h.to.y / l; s.tz = h.to.z / l; s.ax = side.x; s.ay = side.y; s.az = side.z;
      s.r = o.w; s.lu = l; s.la = o.w; s.f = 1; s.k = 0;
      return s;
    },
    site: (u, _a, s) => { const h = hair(u); s.cx = h.at.x; s.cy = h.at.y; s.cz = h.at.z; s.r = o.w; s.f = 1; s.k = 0; },
    paint: (u, a, _s, p) => o.paint(hair(u), a > 1 && a < 4 ? 1 : 0, p),
    hold: (u, out) => { const h = hair(u); out[0] = h.at.x; out[1] = h.at.y; out[2] = h.at.z; out[3] = o.run?.(h) ?? h.q; out[4] = h.k; },
  };
  RUNS.add(part);
  return part;
}
/** Parts whose rows are stations of many stems: their number is not a matter of taste. */
const RUNS = new WeakSet<Part>();

/** Fewer rows and sides for animals that stand small in the picture. What is round enough to show corners (a bead has 8 sides or more) keeps 8. */
export function coarse(parts: Part[], k: number): void {
  for (const p of parts) { if (!RUNS.has(p)) p.rows = Math.max(Math.round(p.rows * k), Math.min(p.rows, 8)); p.sides = Math.max(Math.round(p.sides * k), Math.min(p.sides, RUNS.has(p) ? (p.sides > 7 ? 8 : 4) : 7)); }
}

/** Sets finished parts down elsewhere: a place, three axes at right angles, a size. */
export function placed(parts: Part[], o: { p: Vector3; x: Vector3; y: Vector3; z: Vector3; s: number }): void {
  const { p: c, x: X, y: Y, z: Z, s: k } = o, w = [0, 0, 0];
  const turn = (x: number, y: number, z: number, m: number) => { w[0] = (X.x * x + Y.x * y + Z.x * z) * m; w[1] = (X.y * x + Y.y * y + Z.y * z) * m; w[2] = (X.z * x + Y.z * y + Z.z * z) * m; };
  for (const part of parts) {
    const { at, site, sample, sd, paint, furl, den, bound: b } = part, size = (s: SurfaceSample) => { turn(s.cx, s.cy, s.cz, k); s.cx = w[0] + c.x; s.cy = w[1] + c.y; s.cz = w[2] + c.z; s.r *= k; };
    if (at) part.at = (u, a, out) => { at(u, a, out); turn(out[0], out[1], out[2], k); out[0] = w[0] + c.x; out[1] = w[1] + c.y; out[2] = w[2] + c.z; };
    if (site) part.site = (u, a, s) => { site(u, a, s); size(s); };
    part.sample = (u, a, s) => {
      sample(u, a, s); size(s); s.lu *= k; s.la *= k;
      turn(s.px, s.py, s.pz, k); s.px = w[0] + c.x; s.py = w[1] + c.y; s.pz = w[2] + c.z;
      turn(s.nx, s.ny, s.nz, 1); s.nx = w[0]; s.ny = w[1]; s.nz = w[2];
      turn(s.tx, s.ty, s.tz, 1); s.tx = w[0]; s.ty = w[1]; s.tz = w[2];
      turn(s.ax, s.ay, s.az, 1); s.ax = w[0]; s.ay = w[1]; s.az = w[2];
      return s;
    };
    part.sd = (x, y, z) => { const dx = x - c.x, dy = y - c.y, dz = z - c.z; return k * sd((dx * X.x + dy * X.y + dz * X.z) / k, (dx * Y.x + dy * Y.y + dz * Y.z) / k, (dx * Z.x + dy * Z.y + dz * Z.z) / k); };
    if (paint) part.paint = (u, a, s, p) => { paint(u, a, s, p); if (p.fx || p.fy || p.fz) { turn(p.fx, p.fy, p.fz, k); p.fx = w[0]; p.fy = w[1]; p.fz = w[2]; } };
    if (den) { const moved = new Map<Den, Den>(); part.den = (u) => { const d = den(u); let m = moved.get(d); if (!m) { turn(d.at.x, d.at.y, d.at.z, k); m = { ...d, at: new Vector3(w[0] + c.x, w[1] + c.y, w[2] + c.z), dir: new Vector3(), bore: d.bore * k, deep: d.deep * k }; turn(d.dir.x, d.dir.y, d.dir.z, 1); m.dir.fromArray(w); moved.set(d, m); } return m; }; }
    if (furl) part.furl = (u, a, o) => { furl(u, a, o); for (const [i, m] of [[0, k], [4, k], [9, 1]]) { turn(o[i], o[i + 1], o[i + 2], m); o[i] = w[0]; o[i + 1] = w[1]; o[i + 2] = w[2]; } o[0] += c.x; o[1] += c.y; o[2] += c.z; };
    turn(b.x, b.y, b.z, k); part.bound = { x: w[0] + c.x, y: w[1] + c.y, z: w[2] + c.z, r: b.r * k };
  }
}

/** No sown coat: the whole animal is modelled. */
export const BARE: Zone[] = [{ kind: null, slot: 0, carpet: false }];
export const bare = (_at: SurfaceSample, _u: number, _a: number, out: number[]) => { out[0] = 1; };

// ---------------------------------------------------------------------------------------
// Dyes: colours of real animals

type Lch = [number, number, number];
/** Skin, pattern, pale pigment, accent, light through the flesh (OKLCH). */
export type Dye = [skin: Lch, mark: Lch, pale: Lch, tip: Lch, inner: Lch];

/**
 * A scheme of the family's own, turned a little by the seed's genes so that two animals of one
 * scheme still differ. Some animals of the deep keep the abyssal look (`keep`, a share).
 */
export function dyed(dyes: Dye[], pick: number, near: [number, number], keep = 0.25): (p: Palette) => void {
  return (p) => {
    if (p.abyss && near[1] < keep) return;
    p.abyss = false;
    const d = dyes[Math.min(Math.floor(pick * dyes.length), dyes.length - 1)];
    const turn = (near[0] - 0.5) * 22, lift = (near[1] - 0.5) * 0.09;
    const to = ([l, c, h]: Lch, k = 1) => oklch(Math.min(Math.max(l + lift * k, 0.08), 0.97), c, (h + turn + 360) % 360);
    p.skin.copy(to(d[0])); p.mark.copy(to(d[1])); p.pale.copy(to(d[2], 0.3)); p.tip.copy(to(d[3], 0.5)); p.inner.copy(to(d[4], 0.5));
  };
}

// ---------------------------------------------------------------------------------------
// Rooted animals

export interface Seat { p: Vector3; n: Vector3; r: number; phase?: number }

/**
 * Open polyps or cups, one a seat: a stalk, a flare of `lobes` tentacles, a mouth. `lift` is the
 * height of the flare over its width. All in one part.
 */
export function blooms(seats: Seat[], o: { lobes?: number; sides?: number; lift?: number; deep?: number; cut?: number; curl?: number; sway?: number; fold?: Vector3; paint(row: number, a: number, k: number, p: Paint): void; move?(k: number, p: Paint): void }): Part {
  const lift = o.lift ?? 1, lobes = o.lobes ?? 8, cut = o.cut ?? 0.55, curl = o.curl ?? 0;
  // Rows: foot, neck, cup, rim, petals, back in over the lip to the mouth.
  const R = [0.34, 0.26, 0.5, 1, 0.92, 0.4, 0.14], H = [-0.15, 0.45, 0.72, 0.98 + curl, 1.03 + curl, 0.86, 0.86 - (o.deep ?? 0.25)];
  const stems = seats.map((s): Stem => ({ from: s.p, to: s.p.clone().addScaledVector(s.n, s.r * lift), r: s.r, phase: s.phase }));
  const m = R.length - 1, rowOf = (q: number) => { let b = 0; for (let i = 1; i <= m; i++) if (Math.abs(clamp01(H[i]) + i * 1e-4 - q) < Math.abs(clamp01(H[b]) + b * 1e-4 - q)) b = i; return b; };
  return thicket(stems, {
    rows: m, sides: Math.max(o.sides ?? lobes * 2, cut ? 0 : 12), sway: o.sway ?? 0, tip: 0, spread: (q) => { const i = Math.round(q * m); return clamp01(H[i]) + i * 1e-4; },
    r: (q) => R[rowOf(q)], form: (q, a, k) => { const i = rowOf(q); return i === 3 || i === 4 ? 1 - cut * (0.5 - 0.5 * Math.cos(lobes * a + k)) : 1; },
    paint: (q, a, k, p) => { o.move?.(k, p); o.paint(rowOf(q), a, k, p); },
  });
}

/** Freedom by height: everything at one height moves together, so nothing parts at a joint. */
export function rooted(parts: Part[], from: number, height: number, most = 1): void {
  for (const part of parts) {
    const free = (y: number) => most * clamp01((y - from) / height) ** 0.8, site = part.site!, sample = part.sample;
    part.site = (u, a, s) => { site(u, a, s); s.f = free(s.cy); };
    part.sample = (u, a, s) => { sample(u, a, s); s.f = free(s.cy); return s; };
  }
}

/** Freedom by distance from the heart of a floating animal: the tips give to the water, the middle holds. */
export function loose(parts: Part[], heart: Vector3, from: number, reach: number, most = 1): void {
  for (const part of parts) {
    const free = (s: SurfaceSample) => most * clamp01((Math.hypot(s.cx - heart.x, s.cy - heart.y, s.cz - heart.z) - from) / reach) ** 0.8, site = part.site!, sample = part.sample;
    part.site = (u, a, s) => { site(u, a, s); s.f = free(s); };
    part.sample = (u, a, s) => { sample(u, a, s); s.f = free(s); return s; };
  }
}

/** What shoots into a tube at a touch: `den` is one tube for all of it, or the tube of each stem. */
export function denned(parts: Part[], den: Den | Den[]): void {
  const q = [0, 0, 0, 0, 0];
  for (const part of parts) part.den = Array.isArray(den) ? (u) => { part.hold!(u, q); return den[q[4]]; } : () => den;
}
/** Every vertex of a crown knows the mouth of its tube and the way out of it. Last of all, once the animals stand in their places. */
export function housed(parts: Part[]): void {
  const codes = new Map<Den, number>();
  for (const part of parts) {
    const { den, site, sample } = part; if (!den) continue;
    const tie = (u: number, s: SurfaceSample) => { const d = den(u); let c = codes.get(d); if (c === undefined) codes.set(d, (c = denCode(d))); s.cx = d.at.x; s.cy = d.at.y; s.cz = d.at.z; s.g = c; };
    part.ownG = true;
    part.site = (u, a, s) => { site!(u, a, s); tie(u, s); };
    part.sample = (u, a, s) => { sample(u, a, s); tie(u, s); return s; };
  }
}

/** Long threads with waves that travel down them: tentacles that trail in the water. */
export function trails(stems: Stem[], o: { rows?: number; sides?: number; oval?: [number, number]; waves?: number; swing?: number; r?(q: number, k: number): number; paint(q: number, a: number, k: number, p: Paint): void }): Part {
  const side = stems.map((s, k) => { const [x, y] = basis(new Vector3().subVectors(s.to, s.from).normalize()); return x.clone().multiplyScalar(Math.cos(k * 2.4)).addScaledVector(y, Math.sin(k * 2.4)).multiplyScalar((o.swing ?? 0.05) * s.from.distanceTo(s.to)); });
  return thicket(stems, {
    rows: o.rows ?? 22, sides: o.sides ?? 5, oval: o.oval, r: o.r ?? ((q) => 1.15 - 0.85 * q),
    paint: (q, a, k, p) => { const w = q ** 0.8; p.fx = side[k].x * w; p.fy = side[k].y * w; p.fz = side[k].z * w; p.phase = (stems[k].phase ?? k * 1.7) - q * (o.waves ?? 1.3) * TAU; o.paint(q, a, k, p); },
  });
}

/** A frilled band: two wings that ripple more towards their edges (an oral arm, a curtain of gonads). */
export function ruffle(o: { points: Vector3[]; width(u: number): number; folds: number; deep?: number; fold?: number; dorsal?: Vector3; phase?: number; rows?: number; sway?: number; /** How uneven the folds are: 0 a regular pleat. */ loose?: number; paint(u: number, edge: number, p: Paint): void }): Sweep {
  const ph = o.phase ?? 0, deep = o.deep ?? 0.5, V = o.fold ?? 0.35;
  const band = sweep({
    points: o.points, rows: o.rows ?? 96, sides: 18, dorsal: o.dorsal, spread: 'even', balls: 8, radius: (u) => o.width(u) * 0.4 + 1e-3,
    section: (u, a, w) => {
      const W = o.width(u) * ease(0, 0.02, u) * ease(1, 0.97, u), x = Math.cos(a), e = Math.abs(x), k = deep * e ** 1.6 * W, f = o.folds * TAU * u + ph + (x > 0 ? 0 : 1.9) + (o.loose ?? 0) * (1.6 * Math.sin(u * 13 + ph + x) + 1.1 * Math.sin(u * 29 - ph * 1.7 + 2 * x));
      // Folds on folds, the finer ones only at the very edge, as cloth that grew too long for its hem.
      const hem = e ** 5 * W * deep * 0.3 * Math.sin(f * 2.3 + 1.3 * Math.sin(f * 0.6));
      w[1] = W * x * (1 + 0.14 * Math.sin(f * 1.7) + 0.04 * Math.sin(f * 2.9)); w[0] = W * (V * e + 0.1 * Math.sin(a) * (1 - 0.6 * e)) + k * Math.sin(f) + hem; w[2] = 0.6 * k * Math.cos(f * 0.9);
    },
    paint: (u, a, _s, p) => { const s = (o.sway ?? 0.06) * u; p.thin = 0.75; p.fx = s * Math.cos(ph); p.fz = s * Math.sin(ph); p.phase = ph - u * 6; o.paint(u, Math.abs(Math.cos(a)), p); },
  });
  const from = o.points[0];
  band.hold = (u, out) => { out[0] = from.x; out[1] = from.y; out[2] = from.z; out[3] = u * band.length; };
  return band;
}

/** Turns finished parts together about a horizontal axis, to show a flat animal's face. */
export function tilted(parts: Part[], angle: number, axis = new Vector3(1, 0, 0)): void {
  const v = new Vector3(), turnBy = (s: SurfaceSample, keys: [keyof SurfaceSample, keyof SurfaceSample, keyof SurfaceSample][]) => {
    for (const [x, y, z] of keys) { v.set(s[x] as number, s[y] as number, s[z] as number).applyAxisAngle(axis, angle); (s[x] as number) = v.x; (s[y] as number) = v.y; (s[z] as number) = v.z; }
  };
  for (const part of parts) {
    const { at, site, sample, sd } = part;
    part.at = at && ((u, a, out) => { at(u, a, out); v.fromArray(out).applyAxisAngle(axis, angle).toArray(out); });
    part.site = site && ((u, a, s) => { site(u, a, s); turnBy(s, [['cx', 'cy', 'cz']]); });
    part.sample = (u, a, s) => { sample(u, a, s); turnBy(s, [['px', 'py', 'pz'], ['nx', 'ny', 'nz'], ['cx', 'cy', 'cz'], ['tx', 'ty', 'tz'], ['ax', 'ay', 'az']]); return s; };
    part.sd = (x, y, z) => { v.set(x, y, z).applyAxisAngle(axis, -angle); return sd(v.x, v.y, v.z); };
    const b = part.bound; if (b) { v.set(b.x, b.y, b.z).applyAxisAngle(axis, angle); part.bound = { x: v.x, y: v.y, z: v.z, r: b.r }; }
  }
}

/** Where the arm at u of a part is joined (x, y, z), and its set (1, 2, 3) plus the place along it. */
export type Grip = (u: number, out: number[]) => void;
export const held = (from: Vector3, set: number, t: number, out: number[]) => { out[0] = from.x; out[1] = from.y; out[2] = from.z; out[3] = set + 0.98 * clamp01(t); };

/** Tells the mesh which arm every point belongs to, for motion/arms.ts. Parts without a grip are the body. */
export function oared(parts: Part[], grips: Map<Part, Grip>): void {
  const q = [0, 0, 0, 0];
  for (const part of parts) {
    const { site, sample } = part, hold = grips.get(part);
    const tie = (u: number, s: SurfaceSample) => { s.g = 0; if (hold) { hold(u, q); s.cx = q[0]; s.cy = q[1]; s.cz = q[2]; s.g = q[3]; } };
    part.ownG = true;
    part.site = (u, a, s) => { site!(u, a, s); tie(u, s); };
    part.sample = (u, a, s) => { sample(u, a, s); tie(u, s); return s; };
  }
}
