import { CatmullRomCurve3, Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import { denCode, type Den } from '../../motion/den';
import { round, skinPart, sweep, type SkinSpec, type Sweep } from '../anatomy';
import { basis, newPaint, newSample, type Paint, type Part, type SurfaceSample } from '../parts';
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
  /** Radius and height at (u, a), world units, and if wanted a turn (radians) that moves the point round its ring. */
  ring(u: number, a: number, out: number[]): void;
  thick?: number;
}): Part {
  const y = o.axis.clone().normalize();
  const ref = o.dorsal ?? (Math.abs(y.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0));
  const x = ref.clone().addScaledVector(y, -ref.dot(y)).normalize(), z = new Vector3().crossVectors(y, x);
  const q = [0, 0, 0], b = o.base, balls: number[] = [];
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
      const w = a + q[2], c = Math.cos(w) * q[0], s = Math.sin(w) * q[0], h = q[1];
      out[0] = b.x + x.x * c + z.x * s + y.x * h; out[1] = b.y + x.y * c + z.y * s + y.y * h; out[2] = b.z + x.z * c + z.z * s + y.z * h;
    },
    core: (u, _a, out) => { o.ring(u, 0, q); const h = q[1]; out[0] = b.x + y.x * h; out[1] = b.y + y.y * h; out[2] = b.z + y.z * h; },
  });
}

/** An eye set on a bulb of its own. The ring that draws it (a bead of tone 4) goes in `rings`. */
export function eye(rings: Ring[], index: number, at: Vector3, out: Vector3, r: number, o: { g?: number; lid?: number; stalk?: number; /** The body it sits on: it draws in with that. */ on?: Part; paint?: PaintFn } = {}): Part {
  const n = out.clone().normalize(), stalk = o.stalk ?? 1;
  // A cuff of skin rises to a thick round lid and turns in under the eyeball. The rim is a roll, a little uneven, whose
  // inner side goes well into the globe: the line where they meet is a clean curve and not a row of teeth.
  const high = 0.5 + 0.55 * stalk, C = 0.45, was = (u: number) => (u < C ? (0.6 * u) / C : u < 0.9 ? 0.6 + (0.6 * (u - C)) / 0.9 : 0.9 + (u - 0.9));
  const part = turned({
    base: at.clone().addScaledVector(n, -r * 0.5), axis: n, rows: 16, sides: 32, g: o.g, thick: r,
    ring: (u, a, q) => {
      const roll = 0.105 * (1 + 0.16 * Math.cos(a + 0.4) + 0.07 * Math.cos(3 * a + 1)), top = high + 0.02 * Math.cos(2 * a + 0.7) - roll, t = Math.min(u / C, 1), b = clamp01((u - C) / (0.9 - C)) * Math.PI * 1.12, under = clamp01((u - 0.9) / 0.1);
      q[0] = r * (1 + roll * Math.cos(b) + 0.21 * (1 - t) ** 2 - 0.3 * under);
      q[1] = r * (top * (1 - (1 - t) ** 1.7) + roll * Math.sin(b) - 0.24 * under);
    },
    paint: (u, a, s, p) => { const w = was(u); o.paint?.(w, a, s, p); p.deep = Math.max(p.deep, 0.7 * ease(0.62, 0.95, w)); p.hollow = ease(0.86, 1, w); },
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
  if (o.on) { const s = newSample(), at0 = nearest(o.on, at); o.on.site!(at0.u, at0.a, s); drawn(part, new Vector3(s.cx, s.cy, s.cz)); }
  return part;
}

/** Point, outward normal, direction along u and direction round, at a place of a part. */
export function spot(part: Part, u: number, a: number) {
  const s = part.sample(u, a, newSample());
  return { p: new Vector3(s.px, s.py, s.pz), n: new Vector3(s.nx, s.ny, s.nz), t: new Vector3(s.tx, s.ty, s.tz), a: new Vector3(s.ax, s.ay, s.az), on: { host: part, u, a } as Place };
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
  if (s.n) bow(s, q, point, tangent);
  else if (v) { point.copy(a).multiplyScalar(w * w).addScaledVector(v, 2 * q * w).addScaledVector(b, q * q); tangent.subVectors(v, a).multiplyScalar(w).addScaledVector(b, q).addScaledVector(v, -q).normalize(); }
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

/** The line of a stem that is born from a skin: it leaves along the skin's normal, then goes its way. */
function bow(s: Stem, q: number, point: Vector3, tangent: Vector3): void {
  const w = 1 - q, { from: a, to: b } = s, n = s.n!, c = s.lift!, vx = s.via?.x ?? (a.x + b.x) / 2, vy = s.via?.y ?? (a.y + b.y) / 2, vz = s.via?.z ?? (a.z + b.z) / 2;
  const x = a.x + n.x * c, y = a.y + n.y * c, z = a.z + n.z * c, k0 = w * w * w, k1 = 3 * w * w * q, k2 = 3 * w * q * q, k3 = q * q * q, d0 = w * w, d1 = 2 * w * q, d2 = q * q;
  point.set(a.x * k0 + x * k1 + vx * k2 + b.x * k3, a.y * k0 + y * k1 + vy * k2 + b.y * k3, a.z * k0 + z * k1 + vz * k2 + b.z * k3);
  tangent.set((x - a.x) * d0 + (vx - x) * d1 + (b.x - vx) * d2, (y - a.y) * d0 + (vy - y) * d1 + (b.y - vy) * d2, (z - a.z) * d0 + (vz - z) * d1 + (b.z - vz) * d2).normalize();
}

// ---------------------------------------------------------------------------------------
// Birth: how one part grows out of another

/** A place on the skin of a part, where another part is born. */
export interface Place { host: Part; u: number; a: number }

/** The net of points of a skin where `nearest` begins; many stems ask the same host. */
const nets = new WeakMap<Part, { at: Part['at']; p: Float32Array }>();

/** The place on a part's skin nearest to a point. */
export function nearest(host: Part, p: Vector3): Place {
  const q = [0, 0, 0], far = (u: number, a: number) => { host.at!(u, a, q); return (q[0] - p.x) ** 2 + (q[1] - p.y) ** 2 + (q[2] - p.z) ** 2; };
  let u = 0.5, a = 0, d = Infinity, du = 1 / 48, da = TAU / 16, net = nets.get(host);
  if (net?.at !== host.at) {
    net = { at: host.at, p: new Float32Array(47 * 16 * 3) }; nets.set(host, net);
    for (let i = 1; i < 48; i++) for (let j = 0; j < 16; j++) { host.at!(i * du, j * da, q); net.p.set(q, ((i - 1) * 16 + j) * 3); }
  }
  for (let i = 0, n = net!.p; i < n.length; i += 3) { const e = (n[i] - p.x) ** 2 + (n[i + 1] - p.y) ** 2 + (n[i + 2] - p.z) ** 2; if (e < d) { d = e; u = (Math.floor(i / 48) + 1) * du; a = ((i / 3) % 16) * da; } }
  for (let k = 0; k < 7; k++) { const u0 = u, a0 = a; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) { const v = clamp01(u0 + x * du), b = a0 + y * da, e = far(v, b); if (e < d) { d = e; u = v; a = b; } } du *= 0.55; da *= 0.55; }
  return { host, u, a };
}

/**
 * The skin round a place, as whatever is born there needs it: where a step sideways from the place lands on the
 * mesh that will be drawn (its flat faces, not the round form behind them, or the foot of a small organ hangs over
 * a corner), and what the flesh is there. The host is read as it is now, before the animal is turned or set down.
 */
function socket({ host, u, a }: Place) {
  const at = host.at!, site = host.site!, paint = host.paint, sample = host.sample, s = sample(u, a, newSample());
  const o = new Vector3(s.px, s.py, s.pz), n = new Vector3(s.nx, s.ny, s.nz), T = new Vector3(s.tx, s.ty, s.tz).multiplyScalar(s.lu), A = new Vector3(s.ax, s.ay, s.az).multiplyScalar(s.la);
  const tt = T.dot(T), aa = A.dot(A), ta = T.dot(A), det = tt * aa - ta * ta || 1e-12, x = [0, 0, 0], here = newSample(), R0 = host.rows, k0 = host.run ? Math.floor(Math.round(u * R0) / host.run) : 0;
  const low = host.run ? (k0 * host.run + 1) / R0 : 0, high = host.run ? ((k0 + 1) * host.run - 2) / R0 : 1;
  site(u, a, here);
  return {
    o, n, thick: s.r, placed: !!host.ownG,
    /**
     * From the root to the middle of the host. A skin draws towards the middle of its body when the animal is touched or
     * beats: what stands on it is carried along whole, or it would be left standing in the water while its root goes.
     */
    haul: [here.cx - o.x, here.cy - o.y, here.cz - o.z],
    /** Where a step along the skin ends, as (u, a). A step longer than a quarter turn stops there: a wide foot clasps a thin host, it does not run round it. */
    step(ex: number, ey: number, ez: number, to: number[]) {
      const d1 = ex * T.x + ey * T.y + ez * T.z, d2 = ex * A.x + ey * A.y + ez * A.z, dv = (d1 * aa - d2 * ta) / det, da = (d2 * tt - d1 * ta) / det;
      to[0] = Math.min(Math.max(u + dv, low), high); to[1] = a + Math.min(Math.max(da, -1.35), 1.35);
    },
    skin(v: number, b: number, out: number[]) {
      const R = host.rows, S = host.sides, rowU = host.rowU;
      let f = v * R;
      if (rowU) { let lo = 0, hi = R; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rowU(m, R) <= v) lo = m; else hi = m; } const e = rowU(lo, R); f = lo + clamp01((v - e) / Math.max(rowU(hi, R) - e, 1e-9)); }
      const i = Math.min(Math.floor(f), R - 1), y = f - i, g = (((b / TAU) % 1) + 1) % 1 * S, j = Math.floor(g) % S, w = g - Math.floor(g), up = y + w > 1;
      const u0 = rowU ? rowU(i, R) : i / R, u1 = rowU ? rowU(i + 1, R) : (i + 1) / R, a0 = (j / S) * TAU, a1 = (((j + 1) % S) / S) * TAU;
      // The two triangles of a square, split as `tissueMesh` splits them.
      const k00 = up ? 0 : 1 - y - w, k01 = up ? 1 - y : w, k10 = up ? 1 - w : y, k11 = up ? y + w - 1 : 0;
      out[0] = out[1] = out[2] = 0;
      const add = (p: number, q: number, k: number) => { if (k > 1e-9) { at(p, q, x); out[0] += x[0] * k; out[1] += x[1] * k; out[2] += x[2] * k; } };
      add(u0, a0, k00); add(u0, a1, k01); add(u1, a0, k10); add(u1, a1, k11);
    },
    site(v: number, b: number, out: SurfaceSample) { site(v, b, out); },
    /** The pigments and the movement of the host at a place. */
    flesh(v: number, b: number): Paint { const p = newPaint(); if (paint) { sample(v, b, here); paint(v, b, here, p); } return p; },
  };
}
type Socket = ReturnType<typeof socket>;
const PIGMENT = ['mark', 'deep', 'pale', 'tip', 'thin', 'shell', 'hollow', 'glow'] as const;

/** The flesh of the host passes into the part's own: `k` is the host's share. It also moves as the host does there. */
function inherit(host: Paint, k: number, p: Paint): void {
  for (const key of PIGMENT) p[key] = lerp(p[key], host[key], k);
  if (Math.hypot(host.fx, host.fy, host.fz) * k > Math.hypot(p.fx, p.fy, p.fz) * (1 - k)) p.phase = host.phase;
  p.fx = lerp(p.fx, host.fx, k); p.fy = lerp(p.fy, host.fy, k); p.fz = lerp(p.fz, host.fz, k);
}

/**
 * What one line of a fillet hangs on, from the neck down to the skin: the point of the neck ring (L), the point of
 * the skin straight below it (C), the outer edge of the foot (S), the place of S on the host, and the flesh there.
 */
interface Rib { L: number[]; C: number[]; S: number[]; at: number[]; core: SurfaceSample; flesh?: Paint }
function rib(at: Socket, L: number[], K: number[], flare: number, sink = 0.12): Rib {
  const { n } = at, C = [0, 0, 0], S = [0, 0, 0], place = [0, 0], core = newSample();
  let x = L[0] - K[0], y = L[1] - K[1], z = L[2] - K[2];
  const d = x * n.x + y * n.y + z * n.z; x -= n.x * d; y -= n.y * d; z -= n.z * d;
  const l = Math.hypot(x, y, z) || 1e-9, m = (l + flare) / l;
  at.step(x, y, z, place); at.skin(place[0], place[1], C);
  at.step(x * m, y * m, z * m, place); at.skin(place[0], place[1], S);
  // The outermost ring goes a hair under the skin: it must never show an edge of its own.
  S[0] -= n.x * sink * flare; S[1] -= n.y * sink * flare; S[2] -= n.z * sink * flare;
  at.site(place[0], place[1], core);
  return { L: [L[0], L[1], L[2]], C, S, at: place, core };
}
/** A point of a rib, `s` of the way up: the curve leaves along the skin and arrives along the neck, so neither end shows an edge. */
function onRib({ L, C, S }: Rib, s: number, out: number[]): void {
  const w = 1 - s;
  for (let j = 0; j < 3; j++) out[j] = S[j] * w * w + 2 * w * s * C[j] + s * s * L[j];
}
/** How often meshes were made coarser: a rib worked out before that lies on faces that are no longer drawn. */
let cuts = 0;
/** The ribs of a foot, worked out once for every column of the mesh: every ring of the fillet asks for the same ones. */
function ribs(make: (k: number, a: number) => Rib, sides: () => number) {
  const kept = new Map<number, Rib>(); let then = cuts;
  return (k: number, a: number): Rib => {
    if (then !== cuts) { kept.clear(); then = cuts; }
    const j = (a / TAU) * sides(), i = Math.round(j);
    if (Math.abs(j - i) > 1e-6) return make(k, a);
    const key = k * 4096 + i; let q = kept.get(key);
    if (!q) kept.set(key, (q = make(k, a)));
    return q;
  };
}

/** Stem born at a place of a skin, going to `to` by way of `via`. */
export const born = (on: Place, r: number, to: (o: Vector3, n: Vector3) => [via: Vector3, to: Vector3], rest: Partial<Stem> = {}): Stem => {
  const { p, n } = spot(on.host, on.u, on.a), [via, end] = to(p, n);
  return { from: p, via, to: end, r, on, ...rest };
};

/** The place on the skin of a limb, `u` along its own line (its foot, if it has one, comes before that), on the side that looks along `d`. */
export const flank = (host: Sweep, u: number, d: Vector3): Place => { const f = host.frame(u); return { host, u: host.grown?.(u) ?? u, a: Math.atan2(d.dot(f.side), d.dot(f.dorsal)) }; };

/** Stems drawn near a skin are born from it, each at the place nearest to its root. */
export const planted = (host: Part, stems: Stem[]): Stem[] => { for (const s of stems) s.on ??= nearest(host, s.from); return stems; };

/** A part that stands on another all along its foot (a sail, a comb) draws in with it, towards the same point, or its foot would slide. */
export function drawn<P extends Part>(part: P, to: Vector3): P {
  const site = part.site!, sample = part.sample, tie = (s: SurfaceSample) => { s.cx = to.x; s.cy = to.y; s.cz = to.z; };
  part.site = (u, a, s) => { site(u, a, s); tie(s); };
  part.sample = (u, a, s) => { sample(u, a, s); tie(s); return s; };
  return part;
}

/** What sits on the end of a part that stands on a body (a scale on its stalk, bristles on a paddle) goes along whole when that part is drawn in: `on` is the place that carries it. */
export function carried<P extends Part>(part: P, on: Place): P {
  const site = part.site!, sample = part.sample, at = spot(on.host, on.u, on.a).p, here = newSample();
  on.host.site!(on.u, on.a, here);
  const x = here.cx - at.x, y = here.cy - at.y, z = here.cz - at.z, pull = (s: SurfaceSample) => { s.cx += x; s.cy += y; s.cz += z; };
  part.site = (u, a, s) => { site(u, a, s); pull(s); };
  part.sample = (u, a, s) => { sample(u, a, s); pull(s); return s; };
  return part;
}

/** What lies along a body (a crest, a comb of plates, a veil) draws in with the flesh under it, at every station towards the middle of the body there. */
export function laid<P extends Part>(part: P, host: Part): P {
  const site = part.site!, sample = part.sample, kept = new Map<number, number[]>(), here = newSample();
  const tie = (u: number, s: SurfaceSample) => {
    let c = kept.get(u);
    if (!c) { site(u, 0, here); const on = nearest(host, new Vector3(here.cx, here.cy, here.cz)); host.site!(on.u, on.a, here); kept.set(u, (c = [here.cx, here.cy, here.cz])); }
    s.cx = c[0]; s.cy = c[1]; s.cz = c[2];
  };
  part.site = (u, a, s) => { site(u, a, s); tie(u, s); };
  part.sample = (u, a, s) => { sample(u, a, s); tie(u, s); return s; };
  return part;
}

/** `sink`: how far the edge of the fillet goes under the skin, as a share of its width; more where the skin bends as it moves.
 * `deep`: how far the root runs on inside, in radii of the neck. In clear flesh it is seen: a flat end there reads as a sawn pipe. */
export interface Foot { rings?: number; flare?: number; rise?: number; blend?: number; sink?: number; deep?: number }
/** One stem of a thicket: a bent line from its root to its tip. */
export interface Stem {
  /** The skin it grows from. Its root is then that place, it leaves along the normal there, and its first rings are the fillet. */
  on?: Place;
  /** Set for a stem with `on`: the normal at its root, and how far it keeps to it. */
  n?: Vector3; lift?: number;
  /** Without a skin of its own to grow from, but in the flesh of something that moves: from its root to the middle that flesh draws towards. */
  haul?: Vector3;
  from: Vector3; via?: Vector3; to: Vector3; r: number; g?: number; phase?: number; dorsal?: Vector3; /** A line of its own instead of the plain bow. */ path?(q: number, point: Vector3, tangent: Vector3): void }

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
  /** Outlines that turn back on themselves (a cup with a pouch): place along the stem and radius (as `r`), for t = 0..1 over the rows. `r` and `spread` are not asked. */
  profile?(t: number, k: number, out: number[]): void;
  /** How far a point is pushed along the stem, in radii of the stem: a slanted mouth, a lip that waves. */
  shift?(q: number, a: number, k: number): number;
  /** For stems born from a skin: rings of the fillet (default 3), its width and height in radii of the neck, and the share of the stem over which the host's colour fades. */
  foot?: Foot;
}): Part {
  const B = stems.some((s) => s.on) ? o.foot?.rings ?? 3 : 0, flare = o.foot?.flare ?? 0.9, rise = o.foot?.rise ?? 1.3, blend = o.foot?.blend ?? 0.3, sockets = stems.map((s) => s.on && socket(s.on));
  const m = o.rows + 3 + B, neck = B + 1, R = stems.length * m - 1, dome = o.tip ?? 0.7, F: number[] = [], Q: number[] = [], T: number[] = [], run: number[] = [], share: number[] = [], [ox, oy] = o.oval ?? [1, 1], balls: number[] = [], z = [0, 0];
  const p = new Vector3(), t = new Vector3(), y = new Vector3();
  const seat = o.spread || o.profile || o.rows < 4 ? undefined : rings(o.rows, (q) => o.r(q, 0));
  const place = (j: number) => { const q = clamp01((j - 1) / o.rows); return o.profile ? q : o.spread ? o.spread(q) : seat ? seat[Math.round(q * o.rows)] : q; };
  stems.forEach((s, k) => {
    let far = 0, q0 = 0;
    const via = s.via ?? s.from.clone().lerp(s.to, 0.5), root = sockets[k];
    const girth = (q: number) => { if (o.profile) { o.profile(q, k, z); return z[1]; } return o.r(q, k); };
    if (root) {
      // The neck stands on its fillet: the stem proper begins there.
      const high = rise * s.r * girth(0), reach = s.from.distanceTo(s.to);
      s.from = root.o.clone(); s.n = root.n; s.lift = s.lift ?? Math.max(0.34 * via.distanceTo(root.o), Math.min(high, reach * 0.4));
      do { q0 += 0.01; along(s, q0, p, t); } while (q0 < 0.4 && p.distanceTo(root.o) < high);
    }
    const x = s.dorsal ? s.dorsal.clone() : basis(root ? root.n : t.subVectors(via, s.from).normalize())[0].clone();
    for (let i = 0; i < m; i++) {
      const j = Math.max(i - B, 0), q = place(j), w = 1 - q, foot = i <= B;
      if (root) { let l = q; if (o.profile) { o.profile(q, k, z); l = z[0]; } T.push(i === 0 ? 0 : q0 + (1 - q0) * l); along(s, i === 0 ? 0 : q0 + (1 - q0) * l, p, t); if (i === 0) p.addScaledVector(root.n, -(o.foot?.deep ?? 0.2) * s.r * girth(0)); }
      else {
        let l = q, v = w; if (o.profile) { o.profile(q, k, z); l = z[0]; v = 1 - l; }
        T.push(l);
        p.copy(s.from).multiplyScalar(v * v).addScaledVector(via, 2 * l * v).addScaledVector(s.to, l * l);
        t.subVectors(via, s.from).multiplyScalar(v).addScaledVector(s.to, l).addScaledVector(via, -l).normalize();
        s.path?.(l, p, t);
      }
      if (i === m - 1) p.addScaledVector(t, dome * s.r * girth(q));
      x.addScaledVector(t, -x.dot(t)).normalize(); y.crossVectors(t, x);
      Q.push(q);
      if (i > 0) far += Math.hypot(p.x - F[F.length - 10], p.y - F[F.length - 9], p.z - F[F.length - 8]);
      run.push(far);
      // The rings of the fillet are drawn from the neck and the skin (`at`); a stem without a skin has none.
      F.push(p.x, p.y, p.z, x.x, x.y, x.z, y.x, y.y, y.z, (foot && !(root && i > 0)) || i === m - 1 ? 0 : s.r * girth(q));
      if (o.solid && j > 1 && j % 2 === 0 && i < m - 1) balls.push(p.x, p.y, p.z, s.r * girth(q));
    }
    const first = run.length - m, end = run[first + m - 1] || 1, reach = blend * end + run[first + neck];
    for (let i = 0; i < m; i++) share.push(root && !(i === 0 && o.foot?.deep) ? 1 - ease(0, reach, i <= B ? run[first + neck] * (Math.max(i - 1, 0) / Math.max(B, 1)) ** 2 : run[first + i]) : 0);
  });
  const row = (u: number) => Math.min(Math.max(Math.round(u * R), 0), R);
  const len = stems.map((s) => s.from.distanceTo(s.to)), side = stems.map((s) => basis(t.subVectors(s.to, s.from).normalize())[0].clone());
  /** A point of ring `i`, that of the stem proper. */
  const ring = (i: number, k: number, a: number, out: number[]) => {
    const f = i * 10, w = F[f + 9] * (o.form && F[f + 9] > 0 ? o.form(Q[i], a, k) : 1), c = Math.cos(a) * w * ox, s = Math.sin(a) * w * oy;
    for (let j = 0; j < 3; j++) out[j] = F[f + j] + F[f + 3 + j] * c + F[f + 6 + j] * s;
    if (o.shift && F[f + 9] > 0) { const h = o.shift(Q[i], a, k) * stems[k].r, [x0, x1, x2, y0, y1, y2] = [F[f + 3], F[f + 4], F[f + 5], F[f + 6], F[f + 7], F[f + 8]]; out[0] += (x1 * y2 - x2 * y1) * h; out[1] += (x2 * y0 - x0 * y2) * h; out[2] += (x0 * y1 - x1 * y0) * h; }
  };
  const L = [0, 0, 0], K = [0, 0, 0], roots: Paint[] = [];
  const foot = ribs((k, a) => {
    const i = k * m + neck, f = i * 10;
    ring(i, k, a, L); K[0] = F[f]; K[1] = F[f + 1]; K[2] = F[f + 2];
    // No root is a circle drawn with a compass.
    return rib(sockets[k]!, L, K, F[f + 9] * flare * (1 + 0.2 * Math.sin(2 * a + k * 1.7) + 0.12 * Math.sin(3 * a + k)), o.foot?.sink);
  }, () => part.sides);
  const part: Part = skinPart({
    rows: R, sides: o.sides, balls, g: stems[0]?.g === undefined ? undefined : (u) => stems[Math.floor(row(u) / m)].g!,
    at: (u, a, out) => {
      const i = row(u), k = Math.floor(i / m), j = i % m;
      if (j > 0 && j <= B && sockets[k]) onRib(foot(k, a), (j - 1) / B, out); else ring(i, k, a, out);
    },
    core: (u, a, out) => {
      const i = row(u), f = i * 10, k = Math.floor(i / m), j = i % m;
      const h = sockets[k]?.haul, w = stems[k].haul;
      out[0] = F[f]; out[1] = F[f + 1]; out[2] = F[f + 2];
      if (h) { out[0] += h[0]; out[1] += h[1]; out[2] += h[2]; } else if (w) { out[0] += w.x; out[1] += w.y; out[2] += w.z; }
      // The fillet draws towards the middle of the host, as the skin it lies on does.
      if (j > 0 && j <= B && sockets[k]) { const there = foot(k, a).core, s = (j - 1) / B; out[0] = lerp(there.cx, out[0], s); out[1] = lerp(there.cy, out[1], s); out[2] = lerp(there.cz, out[2], s); }
    },
    thick: (u) => { const i = row(u), k = Math.floor(i / m); return share[i] ? lerp(stems[k].r, sockets[k]!.thick, share[i]) : stems[k].r; },
    paint: (u, a, _s, out) => {
      const i = row(u), k = Math.floor(i / m), q = Q[i];
      if (o.sway) { const n = side[k], h = o.sway * len[k] * q * q; out.fx = n.x * h; out.fy = n.y * h; out.fz = n.z * h; out.phase = stems[k].phase ?? k * 2.4; }
      o.paint?.(q, a, k, out);
      if (share[i] > 0.002) {
        const at = sockets[k]!, on = stems[k].on!, r = i % m > B ? undefined : foot(k, a);
        inherit(r ? (r.flesh ??= at.flesh(r.at[0], r.at[1])) : (roots[k] ??= at.flesh(on.u, on.a)), share[i], out);
      }
    },
  });
  // Strokes run along a body by the place `g` of each point: the foot lies at that of the skin under it.
  const own = part.site!;
  if (B && part.ownG) part.site = (u, a, s) => {
    own(u, a, s);
    const i = row(u), k = Math.floor(i / m), j = i % m;
    if (j > 0 && j <= B && sockets[k]?.placed) s.g = lerp(foot(k, a).core.g, s.g, (j - 1) / B);
  };
  RUNS.add(part);
  part.run = m; part.born = B > 0;
  /** The rings before and after a place on stem `k`, and the share of the second. */
  const between = (k: number, q: number): [number, number, number] => {
    let i = k * m + (sockets[k] ? 0 : neck); const last = k * m + m - 2; let next = sockets[k] ? k * m + neck : i + 1;
    while (next < last && T[next] < q) { i = next; next++; }
    return [i, next, clamp01((q - T[i]) / Math.max(T[next] - T[i], 1e-6))];
  };
  part.line = (k, q, out) => { const [i, j, w] = between(k, q); return out.set(lerp(F[i * 10], F[j * 10], w), lerp(F[i * 10 + 1], F[j * 10 + 1], w), lerp(F[i * 10 + 2], F[j * 10 + 2], w)); };
  part.far = (k, q) => { const [i, j, w] = between(k, q); return lerp(run[i], run[j], w); };
  part.along = (k, q) => { let j = 1; while (j <= o.rows && place(j) < q) j++; return (k * m + B + j) / R; };
  part.hold = (u, out) => { const i = row(u), s = stems[Math.floor(i / m)].from; out[0] = s.x; out[1] = s.y; out[2] = s.z; out[3] = run[i]; out[4] = Math.floor(i / m); };
  if (B) part.root = (u) => { const i = row(u), on = stems[Math.floor(i / m)].on; return on && { on, w: 1 - clamp01(((i % m) - 1) / B) }; };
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

/**
 * A finished part (a turned bell, a limb) born from the skin of another: its first ring, at `from`, becomes the neck
 * of a fillet. `u` of the result runs over the fillet first: places on it are not those of the part it was.
 */
export function grafted(part: Part, on: Place, o: { rings?: number; flare?: number; blend?: number; from?: number } = {}): Part {
  const B = o.rings ?? 4, from = o.from ?? 0, blend = o.blend ?? 0.25, c = 0.04, root = socket(on), { at, site, sample, paint, rowU, rows } = part;
  const own = (u: number) => from + (1 - from) * clamp01((u - c) / (1 - c)), L = [0, 0, 0], K = [0, 0, 0], s0 = newSample();
  let flesh: Paint | undefined;
  let neck = 0;
  for (let j = 0; j < 8; j++) { at!(from, (j / 8) * TAU, L); site!(from, 0, s0); neck += Math.hypot(L[0] - s0.cx, L[1] - s0.cy, L[2] - s0.cz) / 8; }
  const foot = ribs((_k, a) => { at!(from, a, L); site!(from, a, s0); K[0] = s0.cx; K[1] = s0.cy; K[2] = s0.cz; return rib(root, L, K, neck * (o.flare ?? 0.9) * (1 + 0.14 * Math.sin(2 * a + 1))); }, () => part.sides);
  const share = (u: number) => 1 - ease(0, c + blend, u < c ? c * (u / c) ** 2 : u);
  part.rows = rows + B; part.grown = (q) => c + (1 - c) * clamp01((q - from) / (1 - from)); part.was = (u) => (u < c ? 0 : own(u)); part.root = (u) => ({ on, w: 1 - clamp01(u / c) });
  part.rowU = (i, R) => (i < B ? (c * i) / B : c + (1 - c) * (((rowU ? rowU(i - B, R - B) : (i - B) / (R - B)))));
  part.at = (u, a, out) => { if (u < c) onRib(foot(0, a), u / c, out); else at!(own(u), a, out); };
  part.site = (u, a, s) => {
    site!(own(u), a, s);
    s.cx += root.haul[0]; s.cy += root.haul[1]; s.cz += root.haul[2];
    const k = share(u); if (k < 0.002) return;
    if (u < c) { const there = foot(0, a).core, w = 1 - u / c; s.cx = lerp(s.cx, there.cx, w); s.cy = lerp(s.cy, there.cy, w); s.cz = lerp(s.cz, there.cz, w); if (part.ownG && root.placed) s.g = lerp(s.g, there.g, w); }
    s.r = lerp(s.r, root.thick, k);
  };
  part.sample = (u, a, s) => { sample(own(u), a, s); part.at!(u, a, L); s.px = L[0]; s.py = L[1]; s.pz = L[2]; return s; };
  part.paint = (u, a, s, p) => { paint?.(own(u), a, s, p); const k = share(u); if (k < 0.002) return; const r = u < c ? foot(0, a) : undefined; inherit(r ? (r.flesh ??= root.flesh(r.at[0], r.at[1])) : (flesh ??= root.flesh(on.u, on.a)), k, p); };
  return part;
}

/**
 * A limb drawn from inside a body, born where its line comes out of the skin. One that never leaves it (a crest that
 * lies along a back) stays as it was drawn.
 */
export function sprung<S extends Sweep>(part: S, host: Part, o: { rings?: number; flare?: number; blend?: number; most?: number } = {}): S {
  const q = [0, 0, 0], reach = (u: number, a: number, c: Vector3) => { part.at!(u, a, q); return Math.hypot(q[0] - c.x, q[1] - c.y, q[2] - c.z); };
  const girth = (u: number) => { const c = part.frame(u).point; let r = 0; for (let j = 0; j < 4; j++) r += reach(u, (j * TAU) / 4 + 0.4, c) / 4; return r; };
  for (let u = 0; u <= (o.most ?? 0.45); u += 0.02) {
    const { point } = part.frame(u), on = nearest(host, point), s = spot(host, on.u, on.a), r = reach(u, 0, point);
    if (point.sub(s.p).dot(s.n) <= 0.6 * r) continue;
    // A limb closes in a round tip at both ends. Its neck is where it has its full girth: on the tip it would stand on a needle.
    let from = u; while (from < 0.5 && girth(from + 0.02) > girth(from) * 1.05) from += 0.02;
    grafted(part, on, { rings: o.rings ?? 3, flare: o.flare ?? 0.6, blend: o.blend, from }); break;
  }
  return part;
}

/** A round stem as its neighbours feel it: a line, the girth at each of its points, and whether it closes in a ring. */
export interface Strand { points: Vector3[]; girth: number[]; ring?: boolean }

/**
 * Stems that grow into each other as flesh does. Where two come near, the skin of each is drawn out to the one soft
 * surface that wraps them all: at a knot every skin lies on that same surface, and no seam or crease shows where they
 * meet. `soft` is the reach of the softness (a fillet about 2.4 times as wide). The answer, for stem `own` at place `x`
 * along its points and the direction (dx, dy, dz): how far from its line the skin stands, how much of it is the others'
 * flesh, and which way the common surface looks there. It never stands further out than `most` of its own girths.
 */
export function woven(strands: Strand[], soft: number, most = 1.7) {
  const BLOCK = 4, far = 5 * soft, blocks: { of: number; from: number; to: number; x: number; y: number; z: number; r: number; near: number[] }[] = [], first: number[] = [];
  strands.forEach(({ points, girth }, of) => {
    first.push(blocks.length);
    for (let from = 0; from < points.length - 1; from += BLOCK) {
      const to = Math.min(from + BLOCK, points.length - 1), a = points[from], b = points[to], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2;
      let r = 0; for (let i = from; i <= to; i++) r = Math.max(r, Math.hypot(points[i].x - x, points[i].y - y, points[i].z - z) + most * girth[i]);
      blocks.push({ of, from, to, x, y, z, r, near: [] });
    }
  });
  blocks.forEach((a, i) => { for (let j = 0; j < i; j++) {
    const b = blocks[j], reach = a.r + b.r + far;
    if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 > reach * reach) continue;
    // A stem does not feel its own flesh, unless it comes round to itself.
    if (a.of === b.of) { const s = strands[a.of], n = Math.ceil((s.points.length - 1) / BLOCK), d = i - j; if (Math.min(d, s.ring ? n - d : d) < 3) continue; }
    a.near.push(j); b.near.push(i);
  } });
  for (const b of blocks) b.near.sort((x, y) => x - y);
  // Every stretch of every line, eleven numbers in a row: where it starts, where it goes, its length squared, the girth, how it changes and its most, the stem.
  const lines = new Float64Array(blocks.reduce((n, b) => n + b.to - b.from, 0) * 11), start: number[] = []; let N = 0;
  for (const b of blocks) {
    start.push(N); const { points, girth } = strands[b.of];
    for (let i = b.from; i < b.to; i++) {
      const a = points[i], ex = points[i + 1].x - a.x, ey = points[i + 1].y - a.y, ez = points[i + 1].z - a.z;
      lines.set([a.x, a.y, a.z, ex, ey, ez, Math.max(ex * ex + ey * ey + ez * ez, 1e-12), girth[i], girth[i + 1] - girth[i], Math.max(girth[i], girth[i + 1]), b.of], N); N += 11;
    }
  }
  start.push(N);
  // The points of a ring are asked for one after the other: what is too far from its middle is left out for them all.
  const close: number[] = [], mid = new Vector3(NaN), out3 = [0, 0, 0]; let room = 0, asked = -1;
  const gather = (near: number[], p: Vector3): void => {
    close.length = 0; mid.copy(p);
    for (const b of near) for (let o = start[b]; o < start[b + 1]; o += 11) {
      const px = p.x - lines[o], py = p.y - lines[o + 1], pz = p.z - lines[o + 2], ex = lines[o + 3], ey = lines[o + 4], ez = lines[o + 5], t = clamp01((px * ex + py * ey + pz * ez) / lines[o + 6]);
      const qx = px - ex * t, qy = py - ey * t, qz = pz - ez * t, most = room + far + lines[o + 9]; if (qx * qx + qy * qy + qz * qz < most * most) close.push(o);
    }
  };
  /** The sum over the neighbours of exp(-gap / soft) at a point, and the way out of them. */
  const pull = (x: number, y: number, z: number): number => {
    let sum = 0; out3[0] = out3[1] = out3[2] = 0;
    for (let k = 0; k < close.length;) {
      const of = lines[close[k] + 10]; let least = far, ox = 0, oy = 0, oz = 0;
      for (; k < close.length && lines[close[k] + 10] === of; k++) {
        const o = close[k], px = x - lines[o], py = y - lines[o + 1], pz = z - lines[o + 2], ex = lines[o + 3], ey = lines[o + 4], ez = lines[o + 5], t = clamp01((px * ex + py * ey + pz * ez) / lines[o + 6]);
        const qx = px - ex * t, qy = py - ey * t, qz = pz - ez * t, l = Math.sqrt(qx * qx + qy * qy + qz * qz), d = l - lines[o + 7] - lines[o + 8] * t; if (d < least) { least = d; ox = qx / l; oy = qy / l; oz = qz / l; }
      }
      if (least < far) { const e = Math.exp(-least / soft) - Math.exp(-far / soft); sum += e; out3[0] += ox * e; out3[1] += oy * e; out3[2] += oz * e; }
    }
    return sum;
  };
  return (own: number, x: number, p: Vector3, dx: number, dy: number, dz: number, r: number, out: number[]): void => {
    const near = blocks[first[own] + Math.min(Math.floor(x / BLOCK), Math.ceil((strands[own].points.length - 1) / BLOCK) - 1)].near, end = most * r;
    out[0] = r; out[1] = 0; out[2] = dx; out[3] = dy; out[4] = dz; if (!near.length) return;
    if (asked !== own || end > room || p.x !== mid.x || p.y !== mid.y || p.z !== mid.z) { asked = own; room = 1.1 * end; gather(near, p); }
    if (!close.length) return;
    for (let k = 0, t = r; k < 8; k++) {
      const others = pull(p.x + dx * t, p.y + dy * t, p.z + dz * t), sum = Math.exp((r - t) / soft) + others;
      if (k === 0) out[1] = others / sum;
      const own1 = sum - others, nx = out3[0] + dx * own1, ny = out3[1] + dy * own1, nz = out3[2] + dz * own1, l = Math.hypot(nx, ny, nz) || 1; out[2] = nx / l; out[3] = ny / l; out[4] = nz / l;
      // Halfway down the fillet the skin goes a hair under the neighbour's, which goes on from there.
      const step = soft * Math.log(sum) - 0.16 * r * ease(0.45, 0.85, others / sum);
      if (step < 0.01 * r) break;
      t = out[0] = Math.min(t + 1.1 * step, end); if (t === end) break;
    }
  };
}

/** The line of a limb as it is drawn, from ring to ring: where it bends hard, what stands on the true curve stands beside it. */
export function drawnLine(part: Sweep): (u: number, out: Vector3) => Vector3 {
  const at = Array.from({ length: part.rows + 1 }, (_v, i) => { const w = part.rowU ? part.rowU(i, part.rows) : i / part.rows, u = part.was?.(w) ?? w; return { u, p: part.frame(u).point.clone() }; });
  return (u, out) => { let i = 1; while (i < at.length - 1 && at[i].u < u) i++; const a = at[i - 1], b = at[i]; return out.lerpVectors(a.p, b.p, clamp01((u - a.u) / Math.max(b.u - a.u, 1e-6))); };
}
/** Fewer rows and sides for animals that stand small in the picture. What is round enough to show corners (a bead has 8 sides or more) keeps 8. */
export function coarse(parts: Part[], k: number): void {
  cuts++;
  for (const p of parts) { if (!RUNS.has(p)) p.rows = Math.max(Math.round(p.rows * k), Math.min(p.rows, 8)); p.sides = Math.max(Math.round(p.sides * k), Math.min(p.sides, RUNS.has(p) ? (p.sides > 7 ? 8 : p.least ?? 4) : 7)); }
}

/** Sets finished parts down elsewhere: a place, three axes at right angles, a size. */
export function placed(parts: Part[], o: { p: Vector3; x: Vector3; y: Vector3; z: Vector3; s: number }): void {
  const { p: c, x: X, y: Y, z: Z, s: k } = o, w = [0, 0, 0];
  const turn = (x: number, y: number, z: number, m: number) => { w[0] = (X.x * x + Y.x * y + Z.x * z) * m; w[1] = (X.y * x + Y.y * y + Z.y * z) * m; w[2] = (X.z * x + Y.z * y + Z.z * z) * m; };
  for (const part of parts) {
    const { at, site, sample, sd, paint, furl, face, den, bound: b } = part, size = (s: SurfaceSample) => { turn(s.cx, s.cy, s.cz, k); s.cx = w[0] + c.x; s.cy = w[1] + c.y; s.cz = w[2] + c.z; s.r *= k; };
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
    if (face) part.face = (u, a, o) => { face(u, a, o); turn(o[0], o[1], o[2], 1); o[0] = w[0]; o[1] = w[1]; o[2] = w[2]; };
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

export interface Seat { p: Vector3; n: Vector3; r: number; phase?: number; /** The skin it is born from. */ on?: Place }

/**
 * Open polyps or cups, one a seat: a stalk, a flare of `lobes` tentacles, a mouth. `lift` is the
 * height of the flare over its width. All in one part.
 */
export function blooms(seats: Seat[], o: { /** A thick cushion with a dimple, not a saucer with a thin edge. */ plump?: boolean; /** Rings of the fillet of a polyp that has a skin to be born from. */ fillet?: number; lobes?: number; sides?: number; lift?: number; deep?: number; cut?: number; curl?: number; sway?: number; fold?: Vector3; paint(row: number, a: number, k: number, p: Paint): void; move?(k: number, p: Paint): void }): Part {
  const lift = o.lift ?? 1, lobes = o.lobes ?? 8, cut = o.cut ?? 0.55, curl = o.curl ?? 0;
  // Rows: foot, neck, cup, rim, petals, back in over the lip to the mouth.
  const top = 0.86 - (o.deep ?? 0.25), R = o.plump ? [0.34, 0.36, 0.78, 1, 0.84, 0.46, 0.14] : [0.34, 0.27, 0.64, 1, 0.9, 0.44, 0.14], H = o.plump ? [-0.15, 0.3, 0.46, 0.74, 0.99, 0.99, top] : [-0.15, 0.42, 0.72, 0.95 + curl, 1.03 + curl, 0.89, top];
  const stems = seats.map((s): Stem => ({ on: s.on, from: s.p, to: s.p.clone().addScaledVector(s.n, s.r * lift), r: s.r, phase: s.phase }));
  const m = R.length - 1, rowOf = (q: number) => { let b = 0; for (let i = 1; i <= m; i++) if (Math.abs(clamp01(H[i]) + i * 1e-4 - q) < Math.abs(clamp01(H[b]) + b * 1e-4 - q)) b = i; return b; };
  return thicket(stems, {
    rows: m, sides: Math.max(o.sides ?? lobes * 2, cut ? 0 : 12), sway: o.sway ?? 0, tip: 0, foot: { rings: o.fillet ?? 2, flare: 0.9, rise: 0.8, blend: 0.3 }, spread: (q) => { const i = Math.round(q * m); return clamp01(H[i]) + i * 1e-4; },
    r: (q) => R[rowOf(q)], form: (q, a, k) => { const i = rowOf(q); return i === 3 || i === 4 || (o.plump && i === 2) ? 1 - cut * (0.7 + 0.6 * unitAt(ODD, 61, k)) * (0.5 - 0.5 * Math.cos(lobes * a + k)) + 0.05 * Math.cos(a + 2.4 * k) : 1; },
    // The cup nods, its foot stays where it is set.
    paint: (q, a, k, p) => { const row = rowOf(q); if (o.move) { o.move(k, p); const w = ease(0.5, 3, row); p.fx *= w; p.fy *= w; p.fz *= w; } o.paint(row, a, k, p); },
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
export function trails(stems: Stem[], o: { foot?: Foot; tip?: number; rows?: number; sides?: number; oval?: [number, number]; waves?: number; swing?: number; r?(q: number, k: number): number; paint(q: number, a: number, k: number, p: Paint): void }): Part {
  const side = stems.map((s, k) => { const [x, y] = basis(new Vector3().subVectors(s.to, s.from).normalize()); return x.clone().multiplyScalar(Math.cos(k * 2.4)).addScaledVector(y, Math.sin(k * 2.4)).multiplyScalar((o.swing ?? 0.05) * s.from.distanceTo(s.to)); });
  return thicket(stems, {
    foot: o.foot, tip: o.tip, rows: o.rows ?? 22, sides: o.sides ?? 5, oval: o.oval, r: o.r ?? ((q) => 1.15 - 0.85 * q),
    paint: (q, a, k, p) => { const w = q ** 0.8; p.fx = side[k].x * w; p.fy = side[k].y * w; p.fz = side[k].z * w; p.phase = (stems[k].phase ?? k * 1.7) - q * (o.waves ?? 1.3) * TAU; o.paint(q, a, k, p); },
  });
}

/** What lies in a skin and not on it (the spicules of a soft coral): it goes where the flesh round it goes. */
export function inlaid(part: Part, beds: Place[]): Part {
  const { site, sample } = part, m = part.run!, mid = beds.map((b) => { const s = newSample(); b.host.site!(b.u, b.a, s); return s; });
  const lay = (u: number, s: SurfaceSample) => { const c = mid[Math.floor(Math.round(u * part.rows) / m)]; s.cx = c.cx; s.cy = c.cy; s.cz = c.cz; s.r = c.r; return s; };
  part.site = (u, a, s) => { site!(u, a, s); lay(u, s); };
  part.sample = (u, a, s) => lay(u, sample(u, a, s));
  return part;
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
    const { at, site, sample, sd, face } = part;
    part.at = at && ((u, a, out) => { at(u, a, out); v.fromArray(out).applyAxisAngle(axis, angle).toArray(out); });
    part.face = face && ((u, a, out) => { face(u, a, out); v.fromArray(out).applyAxisAngle(axis, angle).toArray(out); });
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
