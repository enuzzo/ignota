import { CatmullRomCurve3, Vector3 } from 'three/webgpu';
import { round, skinPart, sweep, type SkinSpec, type Sweep } from '../anatomy';
import type { Paint, Part, SurfaceSample } from '../parts';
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
