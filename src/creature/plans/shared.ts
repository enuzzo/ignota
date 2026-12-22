import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import { ELEMENTS, type ElementKind } from '../elements';
import { oklch } from '../palette';
import { type Part, type SurfaceSample, newSample } from '../parts';

/** The kind at `unit` in a pool, skipping ones already used. */
export function choose(pool: ElementKind[], unit: number, used: ElementKind[] = []): ElementKind {
  let i = Math.floor(Math.min(Math.max(unit, 0), 0.9999) * pool.length);
  for (let n = 0; n < pool.length && used.includes(pool[i]); n++) i = (i + 1) % pool.length;
  used.push(pool[i]);
  return pool[i];
}

export const TAU = Math.PI * 2;
export const UP: [number, number, number] = [0, 1, 0];
export const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
// ---------------------------------------------------------------------------------------
// Shared helpers

/** A unit direction from two units (uniform on the sphere). */
export function sphereDir(a: number, b: number): Vector3 {
  const z = 2 * a - 1, t = b * TAU, r = Math.sqrt(Math.max(0, 1 - z * z));
  return V(r * Math.cos(t), z, r * Math.sin(t));
}

/** `d` turned at random by up to about `amount` radians (units a, b). */
export function jitterDir(d: Vector3, amount: number, a: number, b: number): Vector3 {
  return d.clone().addScaledVector(sphereDir(a, b), amount).normalize();
}

/** Radius share that rounds a tube's far end over its last `r` of length `L`. */
export const roundEnd = (u: number, L: number, r: number) => {
  const q = Math.min(Math.max(1 - ((1 - u) * L) / Math.max(r, 1e-4), 0), 1);
  return Math.sqrt(1 - q * q);
};

/** Directions for buds round a core, spread apart and away from `avoid` (keyed draws). */
export function budDirs(count: number, pk: number, salt: number, avoid: Vector3 | null, spread: number): Vector3[] {
  const out: Vector3[] = [];
  for (let b = 0; b < count; b++) {
    let best: Vector3 | null = null, bestScore = -Infinity;
    for (let t = 0; t < 24; t++) {
      const d = sphereDir(unitAt(pk, salt + b * 64 + t, 0), unitAt(pk, salt + b * 64 + t, 1));
      let score = -(avoid ? Math.max(d.dot(avoid) + 0.2, 0) * 3 : 0);
      for (const o of out) score -= Math.max(d.dot(o) - spread, 0) * 4;
      if (score > bestScore) { bestScore = score; best = d; }
      if (score >= 0) break;
    }
    out.push(best!);
  }
  return out;
}

/** Ring length for a kind: round things keep their proportion, others are clamped to a sane range. */
export function ringLength(kind: ElementKind, width: number, want: number): number {
  const def = ELEMENTS[kind];
  if (!def.stretch) return width * def.variants[want / width > 4 ? def.variants.length - 1 : 0];
  const most = Math.max(def.stretch[1], def.variants[def.variants.length - 1]) * 1.15;
  return Math.min(Math.max(want, width * def.stretch[0]), width * most);
}

/** The horizontal outward direction at a sample (radial about the y axis). */
export const radial = (at: SurfaceSample, out: [number, number, number]) => {
  const l = Math.hypot(at.px, at.pz) || 1;
  out[0] = at.px / l; out[1] = 0; out[2] = at.pz / l;
  return out;
};
export const unitVec = (out: [number, number, number]) => {
  const l = Math.hypot(out[0], out[1], out[2]) || 1;
  out[0] /= l; out[1] /= l; out[2] /= l;
};

/**
 * Turns an organ's axis, in place, from where it points towards the surface normal at its root
 * until a rod of length `len` and radius `r` from the root stays clear of every part: a tight
 * coil or a knot can bring the body's own wall across the path of an organ set by the tangent.
 */
export function clearAxis(parts: Part[], at: SurfaceSample, out: [number, number, number], len: number, r: number) {
  const want = [out[0], out[1], out[2]];
  for (let k = 0; k <= 8; k++) {
    const w = k / 8;
    out[0] = want[0] * (1 - w) + at.nx * w; out[1] = want[1] * (1 - w) + at.ny * w; out[2] = want[2] * (1 - w) + at.nz * w;
    unitVec(out);
    let clear = true;
    for (let i = 3; i <= 6 && clear; i++) {
      const d = (len * i) / 6, x = at.px + out[0] * d, y = at.py + out[1] * d, z = at.pz + out[2] * d;
      for (const part of parts) if (part.sd(x, y, z) < r * 0.9) { clear = false; break; }
    }
    if (clear) return;
  }
}

/** Ways a family is bent into the impossible, on `plan.oddity`. Frozen; 'true' keeps it real. */
export type Oddity = 'true' | 'fused' | 'doubled' | 'mixed' | 'inverted' | 'branching' | 'twin' | 'reversed' | 'coiled';
export function readTable<T>(table: readonly [number, T][], unit: number): T {
  for (const [bound, kind] of table) if (unit < bound) return kind;
  return table[table.length - 1][1];
}
/** The u of a fractional profile index (uOf takes whole indices). */
export const uAt = (part: { uOf(i: number): number }, i: number) => {
  const a = Math.floor(i), f = i - a;
  return part.uOf(a) * (1 - f) + part.uOf(a + 1) * f;
};
/** A tube along points from a start, curving by `turn(i, d)` each step; returns its points. */
export function walk(start: Vector3, dir: Vector3, L: number, steps: number, turn: (i: number, d: Vector3) => void): Vector3[] {
  const pts: Vector3[] = [start.clone()];
  const d = dir.clone().normalize(), p = start.clone();
  for (let i = 1; i <= steps; i++) {
    turn(i, d);
    d.normalize();
    p.addScaledVector(d, L / steps);
    pts.push(p.clone());
  }
  return pts;
}
/** A light colour in linear RGB, from perceptual lightness, chroma and hue, times `gain`. */
export const light = (l: number, c: number, hue: number, gain: number): [number, number, number] => {
  const col = oklch(l, c, hue);
  return [col.r * gain, col.g * gain, col.b * gain];
};
/** The angle round a part, at `u`, whose outward normal leans most along `want`. */
export function aroundToward(part: Part, u: number, want: Vector3): number {
  const s = newSample();
  let best = 0, score = -Infinity;
  for (let k = 0; k < 96; k++) {
    const a = (k / 96) * TAU;
    part.sample(u, a, s);
    const sc = s.nx * want.x + s.ny * want.y + s.nz * want.z;
    if (sc > score) { score = sc; best = a; }
  }
  return best;
}
