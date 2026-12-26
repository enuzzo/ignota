import { Vector3, type BufferGeometry } from 'three/webgpu';
import { PI, abs, cos, max, min, sin, sqrt, step } from '../nature/field';
import { Form, type Dot, type Mark } from './form';

/** The small life that covers a floor. Each habit is a form of its own, never a colour of another one. */
export type Habit = 'lash' | 'bead' | 'cup' | 'parasol' | 'club' | 'plume' | 'crozier' | 'needles' | 'bract' | 'tube' | 'globe' | 'flute' | 'star' | 'bell' | 'coil';
/** Seen from the room, from a hand away, under the lens. */
export type Detail = 0 | 1 | 2;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The mouth leans over above `from`, so it is seen from the side as well. */
const lean = (slope: number, from: number) => (at: Dot) => { const k = step(from, 1, at.y), x = at.x; at.x += k * slope * (at.y - from) * 0.8; at.y -= k * x * slope; };

interface Petals { from: [number, number]; reach: number; count: number; wide: number; lift: number; curl: number; turn?: number; cols: number; rows: number; light?: number; close?: number }
/** A whorl of petals: each a thin cupped plate with a midrib, its lip rolled outward. */
function whorl(f: Form, { from: [r0, y0], reach, count, wide, lift, curl, turn = 0, cols, rows, light = 1, close = 1.35 }: Petals) {
  for (let k = 0; k < count; k++) {
    const a = turn + ((k + 0.12 * sin(k * 5.1)) / count) * 2 * PI, c = cos(a), d = sin(a), long = reach * (0.92 + 0.14 * sin(k * 3.7 + 1)), up = lift + 0.12 * sin(k * 2.3);
    const lay = (at: Vector3, s: number, v: number, angle: number, bow: number) => {
      const half = 1.75 * wide * reach * s ** 0.72 * max(0, 1 - s) ** 0.62, w = v * half * (1 + 0.05 * sin(s * 17 + k)), cup = v * v * half * 0.55 * (1 - 0.8 * s);
      const run = long * (s * cos(angle) + bow * s ** 3 * sin(angle)), rise = long * (s * sin(angle) - bow * s ** 3 * cos(angle)) + cup + 0.05 * half * sin(s * 11 + v * 3);
      at.set((r0 + run) * c - w * d, y0 + rise, (r0 + run) * d + w * c);
    };
    f.sheet(cols, rows, (u, s, at) => {
      const v = u * 2 - 1;
      lay(at, s, v, up, curl);
      lay(at.shut, s, v * 0.8, close, -0.1);
      at.matter(light * (0.3 + 0.7 * step(0.4, 1, max(s, abs(v) * s * 1.1))), 0.55 + 0.45 * s, 0.95 - 0.35 * (1 - abs(v)) * (1 - s), 0.78 + 0.22 * s);
      if (rows > 2) at.rib = v * 3.5 * (1 - 0.35 * s) + 0.5;
    });
  }
}
/** A stalk with a slight bow of its own, up to `top`. */
const stalk = (f: Form, d: Detail, foot: number, neck: number, top: number, bow = 0.03, tip = 0.4) =>
  f.limb([3, 6, 12][d], [2, 5, 10][d], (t, at) => at.set(bow * sin(PI * t), top * t, bow * 0.6 * sin(2 * PI * t)), (t, at) => { at.matter(0.05 * t, tip * t, 0.5, 0.45 + 0.55 * t); return mix(foot, neck, t ** 0.6) * (1 + (d ? 0.08 * sin(t * 40) * (1 - t) : 0)); });

const draw: Record<Habit, (f: Form, d: Detail, w: number) => void> = {
  /** A thread of glass that bows under the drop at its end. */
  lash(f, d, w) {
    const line = (t: number, at: Vector3) => at.set(0.1 * w * sin(t * 5), 0.96 * sin(t * 1.86) / sin(1.86), 3.1 * w * t ** 2.6);
    const skin = (t: number, at: Dot) => { at.matter(0.3 * step(0.2, 0.75, t) + 0.6 * step(0.8, 0.95, t), t, 0.75, 0.35 + 0.65 * t); return w * (0.045 + 0.34 * (1 - t) ** 1.2 + 0.27 * sqrt(max(0, 1 - ((t - 0.93) / 0.072) ** 2))); };
    if (d) { f.limb([0, 5, 12][d], [0, 14, 30][d], (t, at) => line(t < 0.55 ? t : 0.55 + 0.45 * (1 - (1 - (t - 0.55) / 0.45) ** 1.5), at), (t, at) => skin(t < 0.55 ? t : 0.55 + 0.45 * (1 - (1 - (t - 0.55) / 0.45) ** 1.5), at)); return; }
    const at0 = [0, 0.4, 0.72, 0.9, 0.95, 1];
    f.sheet(1, 5, (u, v, at) => { const t = at0[Math.round(v * 5)]; line(t, at); at.x += (u * 2 - 1) * skin(t, at); });
  },
  /** Drops on stalks, one grown, the others on their way. */
  bead(f, d, w) {
    const one = (r: number, tall: number) => {
      const first = f.count;
      if (d) f.limb([0, 5, 10][d], [0, 4, 8][d], (t, at) => at.set(0.1 * r * sin(3 * t), tall * t, 0), (t, at) => { at.matter(0.05, 0.25 * t, 0.5, 0.4 + 0.5 * t); return r * (0.13 + 0.16 * (1 - t) ** 2 + 0.2 * step(0.75, 1, t)); });
      else f.sheet(1, 1, (u, v, at) => at.set((u - 0.5) * 0.36 * r, tall * v, 0).matter(0, 0.2 * v));
      f.sheet([7, 14, 30][d], [3, 8, 16][d], (u, v, at) => {
        const a = u * 2 * PI, b = (v - 0.5) * PI, c = cos(b) ** 0.94;
        at.set(r * cos(a) * c, tall + r * 0.86 * (sin(b) + 0.86), r * sin(a) * c).matter(0.35 + 0.65 * v, 0.45 + 0.55 * v, 0.95, 0.55 + 0.45 * v);
      });
      return first;
    };
    const size = w * 0.84;
    one(size, 1 - size * 1.6);
    if (d) for (const [x, z, k] of [[0.95, 0.35, 0.5], [-0.75, 0.75, 0.36], [0.05, -1.05, 0.42]]) { const first = one(size * 0.95, 0.75); f.place(first, x * w, 0, z * w, k, x * 4, 0.2 * k); }
  },
  /** A goblet with a rolled lip, a film of light inside. */
  cup(f, d, w) {
    const wall: Mark[] = d ? [[0.2, 0, 0, 0, 0.2, 0.4], [0.13, 0.12, 0, 0.05, 0.3, 0.6], [0.14, 0.3, 0.02, 0.12, 0.4, 0.8], [0.44, 0.47, 0.05, 0.28, 0.6], [0.74, 0.66, 0.1, 0.45, 0.75], [0.87, 0.86, 0.3, 0.7, 0.85], [0.98, 0.985, 0.95, 0.95, 0.8], [1.03, 1, 1, 1, 0.8], [0.99, 1.01, 0.9, 0.95, 0.8], [0.88, 0.94, 0.5, 0.6, 0.8, 0.85], [0.68, 0.72, 0.14, 0.16, 0.6, 0.55], [0.4, 0.56, 0.2, 0.05, 0.5, 0.4], [0, 0.52, 0.5, 0, 0.5, 0.35]]
      : [[0.17, 0, 0, 0], [0.13, 0.3, 0.03, 0.12], [0.78, 0.68, 0.12, 0.48, 0.75], [1.02, 1, 1, 1, 0.8], [0.62, 0.7, 0.14, 0.1, 0.5, 0.5], [0, 0.54, 0.4, 0, 0.5, 0.35]];
    const tilt = lean(0.4, 0.25), ribs = 18;
    f.lathe(wall.map(([r, ...m]) => [r * w, ...m] as Mark), [9, 18, 40][d], [1, 1, 2][d], (at, a, t) => {
      const k = step(0.4, 1, at.y), k2 = 1 + k * (0.035 * cos(a * 5 + 1) + 0.03 * cos(a * 3)) * (d ? 1 : 0.6);
      at.x *= k2; at.z *= k2; at.y += k * 0.03 * cos(a * 4 + 2);
      tilt(at);
      if (d && t < 0.6) at.rib = (a / (2 * PI)) * ribs + 0.5;
    });
    // What it lives on: a few grains that settled in the cup.
    if (d === 2) for (let i = 0; i < 5; i++) { const a = i * 2.4, r = 0.34 * w * sqrt(i / 5 + 0.1); f.ball(r * cos(a) + 0.07, 0.565 - 0.1 * r, r * sin(a), w * (0.09 + 0.03 * sin(i * 5)), 9, 1, 0.6, 0.9); }
  },
  /** A bell on a thread, light coming down between its gills. */
  parasol(f, d, w) {
    const wave = (a: number, k: number) => k * (0.045 * cos(a * 7 + 0.6) + 0.03 * cos(a * 3));
    stalk(f, d, 0.17 * w, 0.075 * w, 0.84, 0.16 * w, 0.45);
    const gills = [0, 14, 26][d], cols = [10, 28, 52][d], outer: Mark[] = [[0, 1.0, 0.08, 1, 0.35], [0.3, 0.985, 0.1, 0.98, 0.45], [0.62, 0.93, 0.16, 0.92, 0.65], [0.86, 0.84, 0.4, 0.8, 0.85], [0.99, 0.745, 0.95, 0.65, 0.95], [1.0, 0.725, 1, 0.55, 0.95], [0.95, 0.73, 0.9, 0.4, 0.9, 0.8]];
    f.lathe((d ? outer : [outer[0], outer[2], outer[4], outer[6]]).map(([r, ...m]) => [r * w, ...m] as Mark), cols, [1, 1, 2][d], (at, a, t) => {
      const k = 1 + wave(a, t * t);
      at.x *= k; at.z *= k; at.y += 0.12 * w * wave(a * 1 + 2, t * t) * 4;
      if (d) at.rib = (a / (2 * PI)) * gills;
    });
    f.sheet(d ? gills * 2 : cols, [1, 3, 4][d], (u, t, at) => {
      const a = u * 2 * PI, r = mix(0.95, 0.09, t), low = d ? Math.round(u * gills * 2) % 2 : 0, k = 1 + wave(a, r * r), roof = 0.73 + 0.17 * (1 - r) ** 0.8;
      at.set(r * w * k * cos(a), roof - low * 0.085 * sin(PI * min(1, (1 - r) * 1.15 + 0.12)) ** 0.7 + 0.12 * w * wave(a + 2, r * r) * 4, r * w * k * sin(a)).matter(low ? 0.75 : 0.35, 0.35, 0.9, low ? 0.85 : 0.35);
    });
  },
  /** A soft finger with pores, its tip still growing. */
  club(f, d, w) {
    f.lathe(([[0.5, 0, 0, 0, 0.2, 0.4], [0.42, 0.14, 0.02, 0.12, 0.3, 0.7], [0.56, 0.38, 0.06, 0.34, 0.4], [0.86, 0.66, 0.2, 0.62, 0.55], [0.92, 0.82, 0.45, 0.82, 0.7], [0.68, 0.945, 0.85, 0.95, 0.85], [0.3, 0.992, 1, 1, 0.9], [0, 1, 1, 1, 0.9]] as Mark[]).filter((_, i) => d || i % 2 === 0 || i === 7).map(([r, ...m]) => [r * w, ...m] as Mark), [7, 14, 30][d], [1, 2, 4][d], (at, a, t) => {
      const bow = 0.5 * w * sin(at.y * 2.6), k = 1 + 0.07 * cos(a * 3 + at.y * 5) * t;
      at.x = at.x * k + bow; at.z *= k;
      if (d) { const pore = max(0, cos(a * 7 + Math.floor(at.y * 11) * 1.3) * cos(at.y * 11 * PI)) * step(0.3, 0.6, at.y) * step(1, 0.93, at.y); at.x -= pore * 0.07 * w * cos(a); at.z -= pore * 0.07 * w * sin(a); at.open *= 1 - 0.5 * pore; at.light += 0.35 * pore; }
    });
  },
  /** A feather that bows: a rachis, and barbs that close towards its tip. */
  plume(f, d, w) {
    const line = (t: number, at: Vector3) => at.set(0, t * (1 - 0.13 * t * t), 0.55 * w * t * t);
    if (d) f.limb([0, 4, 9][d], [0, 8, 18][d], line, (t, at) => { at.matter(0.1, 0.5 * t, 0.4, 0.5 + 0.5 * t); return 0.05 * w * (1.15 - t); });
    else f.sheet(1, 2, (u, t, at) => { line(t, at); at.x = (u * 2 - 1) * 0.055 * w * (1.1 - t); at.matter(0.1, 0.5 * t); });
    const n = [8, 12, 17][d], cols = [1, 2, 4][d], rows = [1, 4, 8][d];
    for (let i = 1; i <= n; i++) for (const side of [-1, 1]) {
      const t = 0.1 + 0.89 * ((i + (side > 0 ? 0.3 : 0)) / (n + 0.4)), long = w * 1.02 * sin(PI * (0.1 + 0.88 * t)) ** 0.75, half = (0.4 / n) * (0.8 + 0.5 * (1 - t));
      const y0 = t * (1 - 0.13 * t * t), z0 = 0.55 * w * t * t;
      f.sheet(cols, rows, (u, s, at) => {
        const v = u * 2 - 1, h = half * (d ? 1.7 * (s + 0.06) ** 0.45 * max(0, 1.02 - s) ** 0.8 : s > 0.5 ? 0.06 : 1);
        at.set(side * long * (s - 0.12 * s ** 3), y0 + long * (0.42 * s ** 1.4) * (0.5 + 0.7 * t) + v * h, z0 + long * (0.34 * s * s) + 0.35 * h * v * v).matter(step(0.35, 1, s) * 0.9 + 0.1, 0.25 + 0.75 * s, 0.9, 0.55 + 0.45 * s);
      });
    }
  },
  /** A fern that has not made up its mind: a tapering spiral, its leaflets still folded along the back. */
  crozier(f, d, w) {
    const wide = min(0.24, w * 0.62), turns = 1.85, split = 0.42;
    const spot = (t: number, at: Vector3) => {
      if (t < split) { const s = t / split; at.set(0.05 * w * sin(s * 5), s * (1 - wide), 0.32 * w * sin(s * PI) * -0.6); return at; }
      const u = (t - split) / (1 - split), a = u * turns * 2 * PI, r = wide * (1 - 0.86 * u ** 0.85);
      return at.set(0.05 * w * u, 1 - wide + r * sin(a), wide - r * cos(a));
    };
    const girth = (t: number) => { const u = max(0, (t - split) / (1 - split)); return w * (0.16 - 0.055 * min(1, t / split) - 0.07 * u ** 0.7) + 0.05 * w * step(0.94, 1, u) * (1 - step(0.985, 1, u) * 0.8); };
    // From the room the stalk needs few rings and the coil many, or it turns with corners.
    const pace = (t: number) => (d ? t : t < 0.2 ? (t / 0.2) * split : split + ((t - 0.2) / 0.8) * (1 - split));
    f.limb([4, 8, 14][d], [30, 44, 84][d], (t, at) => spot(pace(t), at), (own, at, a) => { const t = pace(own); { const u = max(0, (t - split) / (1 - split)); at.matter(0.95 * u ** 1.4, 0.35 + 0.65 * u, 0.4 + 0.4 * u, 0.6 + 0.4 * min(1, t * 2)); if (d) at.rib = (a / (2 * PI)) * 6; return girth(t) * (d && t > split ? 1 + 0.06 * sin(t * 260) : 1); } });
    if (!d) return;
    const at0 = new Vector3(), n = [0, 19, 34][d];
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const t = split + 0.02 + (0.8 * (1 - split) * i) / n, u = (t - split) / (1 - split), a = u * turns * 2 * PI, r = girth(t), long = w * 0.14 * (1 - 0.5 * u);
      spot(t, at0);
      const { x, y, z } = at0, oy = sin(a), oz = -cos(a);
      f.sheet(2, [0, 2, 4][d], (q, s, at) => { const v = (q * 2 - 1) * long * 0.3 * sin(PI * min(1, 0.2 + s * 0.8)) ** 0.8 * (s > 0.99 ? 0.1 : 1), out = r * 0.8 + long * sin(s * 1.5) * 0.7, across = side * (r * 0.5 + long * s * (1 - 0.4 * s)); at.set(x + across, y + oy * out + oz * v, z + oz * out - oy * v).matter(0.3 + 0.6 * s, 0.45 + 0.5 * u, 0.9, 0.7 + 0.3 * s); });
    }
  },
  /** A tuft of spines, each a cone that knows where it came from. */
  needles(f, d, w) {
    const n = [8, 13, 19][d];
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, tilt = 0.14 + 1.08 * sqrt(i / n), l = (1 - 0.38 * (i / n)) * (0.86 + 0.14 * sin(i * 7)), c = cos(a) * sin(tilt), e = sin(a) * sin(tilt), y = cos(tilt), r = 0.036;
      if (!d) { f.sheet(1, 1, (u, v, at) => at.set((c * l * v - sin(a) * r * (u * 2 - 1) * (1 - v)) * w, y * l * v, (e * l * v + cos(a) * r * (u * 2 - 1) * (1 - v)) * w).matter(v, 0.1 + 0.9 * v, 0.8, 0.5 + 0.5 * v)); continue; }
      f.limb([0, 3, 7][d], [0, 3, 6][d], (t, at) => at.set(c * l * t * w, (y * l * t) + 0.09 * l * t * t, e * l * t * w), (t, at) => { at.matter(t, 0.1 + 0.9 * t, 0.85, 0.4 + 0.6 * t); return r * w * 1.05 * (1 - t) ** 0.8 + 0.002; });
    }
    if (d) f.sheet([0, 8, 16][d], [0, 3, 6][d], (u, v, at) => { const b = v * PI * 0.5, a = u * 2 * PI; at.set(0.17 * w * cos(a) * cos(b), 0.1 * sin(b), 0.17 * w * sin(a) * cos(b)).matter(0.15, 0.2, 0.4, 0.5); });
  },
  /** A plate that grew in waves, as a lichen does: thin at the lip, half open. */
  bract(f, d, w) {
    const plate = (phase: number, open: number, cols: number, rows: number) => f.sheet(cols, rows, (u, s, at) => {
      const a = (u - 0.5) * open, t = s ** 0.8, edge = t ** 1.8, lobes = 1 + edge * (0.13 * sin(a * 3.1 + phase) + (d ? 0.055 * sin(a * 8.3 + phase * 2) : 0)), ruffle = edge * (0.16 * sin(a * 4.3 + phase * 1.7) + (d ? 0.07 * sin(a * 9.7 + phase) : 0));
      const r = t * lobes * (1 - 0.12 * step(0.86, 1, s));
      at.set(w * r * sin(a), 0.07 + 0.8 * t ** 1.45 * (0.66 + 0.34 * cos(a)) + ruffle + 0.05 * step(0.82, 0.93, s) - 0.05 * step(0.93, 1, s), w * r * cos(a) * 0.86).matter(step(0.62, 1, s), t, 0.5 + 0.45 * t, 0.35 + 0.65 * t);
      if (d) at.rib = s * 7 + 0.35 * sin(a * 3 + phase);
    });
    if (!d) { plate(0.4, 4.7, 8, 2); return; }
    const first = f.count;
    plate(0.4, 4.7, [0, 16, 34][d], [0, 6, 14][d]);
    f.place(first, 0, 0, -0.1 * w, 0.95);
    for (const [turn, size, phase] of d === 2 ? [[2.4, 0.62, 2.1], [-2.0, 0.5, 4.4]] : [[2.4, 0.62, 2.1]]) { const next = f.count; plate(phase, 3.6, [0, 10, 22][d], [0, 4, 10][d]); f.place(next, -0.2 * w * sin(turn), 0, 0.2 * w * cos(turn), size, turn); }
  },
  /** A skin bag with one mouth, breathing. */
  tube(f, d, w) {
    const wall: Mark[] = d ? [[0.62, 0, 0, 0, 0.2, 0.4], [0.52, 0.06, 0, 0.05, 0.3, 0.7], [0.66, 0.3, 0.04, 0.25, 0.5], [0.6, 0.55, 0.06, 0.42, 0.6], [0.44, 0.76, 0.12, 0.6, 0.7], [0.5, 0.9, 0.35, 0.8, 0.8], [0.72, 0.985, 0.95, 1, 0.75], [0.76, 1.005, 1, 1, 0.75], [0.68, 1.005, 0.9, 0.9, 0.75], [0.48, 0.94, 0.45, 0.35, 0.6, 0.7], [0.34, 0.82, 0.2, 0.1, 0.5, 0.4], [0.3, 0.62, 0.25, 0, 0.4, 0.25], [0, 0.55, 0.3, 0, 0.4, 0.2]]
      : [[0.52, 0, 0, 0], [0.64, 0.32, 0.04, 0.25, 0.5], [0.43, 0.74, 0.1, 0.55, 0.6], [0.76, 1, 1, 1, 0.75], [0.44, 0.93, 0.35, 0.25, 0.6, 0.6], [0, 0.7, 0.2, 0, 0.4, 0.25]];
    const tilt = lean(0.55, 0.4), ribs = 9;
    f.lathe(wall.map(([r, ...m]) => [r * w, ...m] as Mark), [9, 18, 36][d], [1, 1, 3][d], (at, a, t) => {
      const swell = 1 + 0.06 * cos(a * 2 + at.y * 4) + (d ? 0.035 * cos(a * ribs) * (t < 0.6 ? 1 : 0.4) : 0);
      at.x = at.x * swell + 0.3 * w * sin(at.y * 3.4); at.z *= swell;
      tilt(at);
      if (d) at.rib = (a / (2 * PI)) * ribs;
    });
  },
  /** A cage of glass thread on a thread, with something alive in the middle. */
  globe(f, d, w) {
    const y0 = 0.74, r = 0.26, wide = max(w, 0.24), n = [5, 7, 9][d], thick = 0.02 * w;
    stalk(f, d, 0.05 * w, 0.03 * w, y0 - r, 0.12 * w, 0.4);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * PI, c = cos(a), e = sin(a);
      const loop = (t: number, at: Vector3) => { const b = t * 2 * PI, q = 1 + 0.045 * sin(2 * b + 2.3 * k) * sin(b); return at.set(c * sin(b) * wide * q, y0 - r * cos(b) * q, e * sin(b) * wide * q); };
      if (d) f.limb([0, 4, 6][d], [0, 24, 48][d], loop, (_, at) => { at.matter(0.6, 1, 0.95, 0.9); return thick * 0.8; });
      else f.sheet(1, 26, (u, t, at) => { loop(t, at); const v = (u * 2 - 1) * thick * 1.35; at.x -= e * v; at.z += c * v; at.matter(0.6, 1, 0.9); });
    }
    if (d) for (const h of d === 2 ? [-0.62, -0.22, 0.22, 0.62] : [-0.42, 0.42]) { const q = sqrt(1 - h * h); f.limb([0, 3, 5][d], [0, 24, 48][d], (t, at) => at.set(cos(t * 2 * PI) * q * wide, y0 + h * r, sin(t * 2 * PI) * q * wide), (_, at) => { at.matter(0.5, 1, 0.95, 0.9); return thick * 0.55; }); }
    // The animal: a drop with arms that reach for the glass.
    f.ball(0, y0, 0, 0.3 * wide, [6, 12, 24][d], 1, 0.75, 1, 1.25);
    if (d) for (let i = 0; i < 6; i++) { const a = i * 1.05, b = 0.9 * sin(i * 2.1), c = cos(a) * cos(b), e = sin(a) * cos(b); f.limb([0, 3, 6][d], [0, 4, 10][d], (t, at) => at.set(c * wide * (0.2 + 0.7 * t), y0 + sin(b) * r * (0.2 + 0.7 * t) + 0.05 * sin(t * 5 + i), e * wide * (0.2 + 0.7 * t)), (t, at) => { at.matter(1 - 0.5 * t, 0.7, 1); return thick * (1.3 - t); }); }
  },
  /** Pipes of an organ that somebody cut to length, each at a slant. */
  flute(f, d, w) {
    const pipes = [[0, 0, 1], [0.62, 0.2, 0.74], [-0.5, 0.42, 0.86], [0.12, -0.6, 0.6], [-0.62, -0.28, 0.46]];
    for (const [i, [x, z, tall]] of (d ? pipes : pipes.slice(0, 4)).entries()) {
      const first = f.count, r = 0.33 * w / tall, slant = 0.45 + 0.2 * sin(i * 3), turn = i * 1.9 + 0.6;
      const wall: Mark[] = d ? [[0.74, 0, 0, 0, 0.2, 0.35], [0.74, 0.25, 0.02, 0.18, 0.3, 0.7], [0.8, 0.55, 0.06, 0.42, 0.4], [0.87, 0.82, 0.18, 0.7, 0.6], [0.98, 0.97, 0.7, 0.95, 0.8], [1.02, 0.995, 1, 1, 0.8], [0.95, 1, 0.95, 0.95, 0.8], [0.82, 0.96, 0.55, 0.4, 0.6, 0.7], [0.7, 0.8, 0.3, 0.12, 0.5, 0.35], [0.6, 0.6, 0.3, 0, 0.4, 0.2], [0, 0.55, 0.3, 0, 0.4, 0.2]]
        : [[0.72, 0, 0, 0], [0.8, 0.55, 0.06, 0.4, 0.4], [1, 1, 1, 1, 0.8], [0.72, 0.93, 0.4, 0.2, 0.5, 0.5], [0, 0.72, 0.2, 0, 0.4, 0.2]];
      f.lathe(wall.map(([q, ...m]) => [q * r, ...m] as Mark), [7, 16, 32][d], [1, 1, 3][d], (at, _, t) => {
        const cut = step(0.45, 1, at.y);
        at.y -= cut * slant * (at.x * cos(turn) + at.z * sin(turn)) * 1.1;
        if (d) { const ring = 1 + 0.03 * sin(at.y * 46 * tall) * (t < 0.55 ? 1 : 0); at.x *= ring; at.z *= ring; at.rib = at.y * 11 * tall; }
      });
      f.place(first, x * w, 0, z * w, tall, 0, -0.06 * x);
    }
  },
  /** An open flower, its face to the light. It closes when it is asked to. */
  star(f, d, w) {
    const heart: [number, number] = [0.05 * w, 0.66];
    stalk(f, d, 0.06 * w, 0.05 * w, 0.67, 0.05 * w, 0.3);
    const first = f.count, face = () => void f.place(first, 0, 0, 0, 1, 0.7, 0.42);
    whorl(f, { from: heart, reach: w, count: [6, 7, 8][d], wide: 0.36, lift: 0.62, curl: 0.26, cols: [2, 4, 8][d], rows: [2, 5, 12][d] });
    if (!d) return face();
    whorl(f, { from: heart, reach: w * 0.62, count: [0, 6, 8][d], wide: 0.33, lift: 0.86, curl: 0.24, turn: 0.4, cols: [0, 3, 6][d], rows: [0, 4, 9][d] });
    for (let i = 0; i < [0, 5, 13][d]; i++) { const a = i * 2.4, r = 0.13 * w * sqrt(i / 13 + 0.03), h = 0.2 * w * (1 - 0.35 * (i / 13)); f.limb([0, 3, 6][d], [0, 2, 6][d], (t, at) => at.set((r + 0.5 * r * t) * cos(a), 0.67 + h * t * 1.25, (r + 0.5 * r * t) * sin(a)), (t, at) => { at.matter(t, 0.2 + 0.6 * t, 0.9); return w * (0.012 + 0.028 * step(0.7, 0.95, t) * (1 - 0.7 * step(0.95, 1, t))); }); }
    face();
  },
  /** A stem that bows under its own bells. */
  bell(f, d, w) {
    const arc = (t: number, at: Vector3) => at.set(0, sin(t * 2.1) * 0.98, 1.9 * w * t ** 2.4);
    if (d) f.limb([0, 5, 9][d], [0, 12, 24][d], arc, (t, at) => { at.matter(0, 0.2 + 0.2 * t, 0.5, 0.4 + 0.6 * t); return 0.06 * w * (1.1 - 0.7 * t); });
    else f.sheet(1, 5, (u, t, at) => { arc(t, at); at.x = (u * 2 - 1) * 0.05 * w * (1 - 0.6 * t); at.matter(0, 0.2 + 0.2 * t); });
    const n = [4, 6, 7][d], tip = new Vector3();
    for (let k = 0; k < n; k++) {
      const t = 0.4 + (0.59 * k) / (n - 1), first = f.count, q = w * (0.4 - 0.13 * (k / n)), hang = q * 1.25;
      arc(t, tip);
      f.lathe((d ? [[0, 0, 0.05, 0.5, 0.4], [0.24, -0.05, 0.1, 0.6, 0.5], [0.5, -0.24, 0.16, 0.72, 0.75], [0.6, -0.55, 0.3, 0.84, 0.9], [0.8, -0.86, 0.8, 0.95, 0.95], [1, -1, 1, 1, 0.95], [0.96, -1, 0.9, 0.9, 0.9, 0.9], [0.52, -0.62, 0.5, 0.45, 0.8, 0.5], [0, -0.3, 0.4, 0.3, 0.6, 0.3]] : [[0.06, 0, 0.1, 0.6, 0.5], [0.56, -0.34, 0.25, 0.8, 0.85], [1, -1, 1, 1, 0.95]] as Mark[]).map(([r, y, ...m]) => [(r as number) * q, (y as number) * hang, ...m] as Mark), [6, 15, 30][d], [1, 1, 3][d], (at, a, s) => {
        const lobe = s ** 3 * (d ? 0.09 : 0.05) * cos(a * 5); at.x *= 1 + lobe; at.z *= 1 + lobe; at.y -= lobe * hang * 0.6;
        if (d) at.rib = (a / (2 * PI)) * 10;
      });
      if (d) f.ball(0, -hang * 0.92, 0, q * 0.15, [0, 7, 14][d], 1, 0.3, 0.9, 1.5);
      f.place(first, tip.x + 0.3 * w * (k % 2 ? 1 : -1), tip.y - (d ? 0.03 : 0), tip.z, 1, k * 1.3, 0.18 * (k % 2 ? 1 : -1));
    }
  },
  /** An arm that thinks: tapering, turning on itself, a lamp at its end. */
  coil(f, d, w) {
    const line = (t: number, at: Vector3) => at.set(0.7 * w * sin(t * 4.6) * t, t * (1 - 0.13 * t * t), 1.5 * w * t * sin(t * 6.6));
    f.limb([4, 9, 18][d], [12, 26, 56][d], line, (t, at, a) => {
      const sucker = d ? max(0, cos(a)) ** 3 * (0.5 + 0.5 * sin(t * 62)) * step(0.97, 0.8, t) : 0;
      at.matter(0.12 * t + 0.88 * step(0.62, 0.97, t) + 0.5 * sucker * step(0.2, 0.6, t), t, 0.45 + 0.45 * t, 0.45 + 0.55 * min(1, t * 1.8));
      return w * (0.34 * (1 - t) ** 0.75 + 0.05 + 0.075 * sqrt(max(0, 1 - ((t - 0.945) / 0.056) ** 2))) * (1 + 0.16 * sucker);
    });
  },
};

export function form(habit: Habit, detail: Detail, width: number): BufferGeometry {
  const f = new Form();
  draw[habit](f, detail, width);
  return f.geometry(width);
}
