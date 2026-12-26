import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { Body, newSample, type Paint, type Part, type SurfaceSample } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, bare, blooms, bump, clamp01, curve, dyed, ease, flank, grafted, lerp, limb, nearest, ruffle, spot, sprung, thicket, trails, turned, turnTo, type Dye, type Place, type Seat, type Stem } from './kit';
import { TAU, V } from './shared';
import type { Plan } from './types';

/**
 * Medusae (docs/FAUNA-NOTES.md, part 7): crown jellies, sea nettles, box jellies, crystal and
 * moon jellies, fried-egg jellies, dinner-plate jellies, flower hats and upside-down jellies.
 * The apex sits at the origin and the margin one bell height from it, as the stroke expects
 * (motion/sway.ts, bodyPoint); that height is the genome's, and each form sets its own breadth.
 */
type Form = 'crown' | 'nettle' | 'box' | 'crystal' | 'moon' | 'egg' | 'plate' | 'hat' | 'upside';
const FORMS: Form[] = ['crown', 'nettle', 'box', 'crystal', 'moon', 'egg', 'plate', 'hat', 'upside'];
const DYES: Record<Form, Dye[]> = {
  crown: [
    [[0.5, 0.2, 22], [0.3, 0.15, 20], [0.86, 0.09, 30], [0.72, 0.2, 35], [0.55, 0.22, 25]],
    [[0.55, 0.15, 350], [0.32, 0.13, 330], [0.9, 0.05, 350], [0.8, 0.13, 20], [0.55, 0.18, 0]],
    [[0.6, 0.1, 265], [0.36, 0.15, 285], [0.92, 0.04, 260], [0.66, 0.22, 25], [0.55, 0.16, 290]],
  ],
  nettle: [
    [[0.85, 0.09, 75], [0.5, 0.15, 40], [0.96, 0.03, 80], [0.66, 0.18, 35], [0.75, 0.14, 60]],
    [[0.9, 0.03, 60], [0.45, 0.17, 25], [0.98, 0.01, 60], [0.6, 0.2, 25], [0.8, 0.1, 40]],
    [[0.82, 0.07, 320], [0.42, 0.17, 320], [0.96, 0.02, 330], [0.75, 0.15, 350], [0.65, 0.16, 330]],
    [[0.78, 0.13, 65], [0.62, 0.17, 45], [0.95, 0.05, 80], [0.8, 0.16, 65], [0.75, 0.17, 55]],
  ],
  box: [
    [[0.88, 0.035, 230], [0.62, 0.1, 245], [0.98, 0.01, 220], [0.8, 0.12, 60], [0.75, 0.12, 60]],
    [[0.88, 0.05, 80], [0.58, 0.15, 45], [0.98, 0.02, 90], [0.72, 0.18, 40], [0.76, 0.15, 50]],
    [[0.86, 0.05, 310], [0.55, 0.16, 330], [0.98, 0.01, 320], [0.82, 0.14, 350], [0.7, 0.17, 340]],
  ],
  crystal: [
    [[0.88, 0.035, 220], [0.62, 0.11, 240], [0.98, 0.01, 210], [0.87, 0.17, 165], [0.78, 0.1, 210]],
    [[0.86, 0.06, 300], [0.6, 0.15, 310], [0.97, 0.02, 300], [0.84, 0.13, 200], [0.7, 0.15, 320]],
    [[0.9, 0.04, 160], [0.62, 0.11, 170], [0.98, 0.01, 150], [0.9, 0.17, 130], [0.78, 0.12, 150]],
  ],
  moon: [
    [[0.87, 0.04, 255], [0.66, 0.1, 300], [0.98, 0.01, 260], [0.72, 0.17, 340], [0.75, 0.12, 330]],
    [[0.88, 0.03, 80], [0.68, 0.09, 50], [0.98, 0.01, 90], [0.78, 0.15, 55], [0.8, 0.1, 60]],
    [[0.8, 0.09, 330], [0.55, 0.17, 335], [0.97, 0.02, 340], [0.62, 0.22, 350], [0.68, 0.18, 345]],
    [[0.86, 0.07, 160], [0.62, 0.13, 175], [0.98, 0.02, 150], [0.8, 0.17, 110], [0.74, 0.16, 150]],
    [[0.7, 0.13, 25], [0.5, 0.17, 20], [0.96, 0.03, 40], [0.92, 0.06, 80], [0.62, 0.2, 25]],
    [[0.62, 0.12, 275], [0.42, 0.16, 280], [0.95, 0.03, 250], [0.8, 0.13, 205], [0.6, 0.18, 290]],
  ],
  egg: [
    [[0.88, 0.07, 95], [0.7, 0.13, 75], [0.97, 0.03, 100], [0.74, 0.18, 55], [0.8, 0.14, 75]],
    [[0.62, 0.12, 285], [0.42, 0.15, 290], [0.95, 0.03, 280], [0.62, 0.22, 330], [0.55, 0.17, 295]],
    [[0.75, 0.09, 230], [0.5, 0.13, 250], [0.97, 0.02, 220], [0.86, 0.15, 95], [0.6, 0.14, 240]],
  ],
  plate: [
    [[0.88, 0.03, 200], [0.7, 0.07, 220], [0.98, 0.01, 200], [0.9, 0.1, 190], [0.8, 0.08, 200]],
    [[0.84, 0.1, 100], [0.64, 0.14, 80], [0.98, 0.04, 105], [0.9, 0.16, 105], [0.82, 0.16, 95]],
    [[0.78, 0.12, 20], [0.52, 0.18, 25], [0.96, 0.04, 40], [0.78, 0.18, 45], [0.66, 0.2, 30]],
  ],
  hat: [
    [[0.88, 0.05, 330], [0.3, 0.08, 330], [0.97, 0.02, 340], [0.72, 0.26, 345], [0.72, 0.18, 340]],
    [[0.88, 0.06, 95], [0.38, 0.09, 60], [0.97, 0.03, 100], [0.82, 0.24, 140], [0.78, 0.16, 100]],
    [[0.86, 0.05, 230], [0.34, 0.1, 260], [0.97, 0.02, 220], [0.68, 0.2, 290], [0.68, 0.15, 260]],
  ],
  upside: [
    [[0.72, 0.08, 100], [0.5, 0.09, 80], [0.97, 0.02, 100], [0.72, 0.14, 160], [0.66, 0.13, 120]],
    [[0.7, 0.09, 250], [0.45, 0.13, 265], [0.96, 0.02, 230], [0.62, 0.2, 265], [0.58, 0.15, 250]],
    [[0.74, 0.08, 60], [0.5, 0.1, 45], [0.97, 0.02, 80], [0.74, 0.15, 330], [0.65, 0.13, 40]],
  ],
};

interface Make { P: Genome['plan']; U(i: number, j?: number): number; parts: Part[]; H: number }
interface Made { R: number; tissue: Omit<TissueSpec, 'dye'>; flip?: boolean }

/** The umbrella: one skin over the dome, round the lip and back up inside it. t runs from apex (0) to margin (1). */
function umbrella(o: {
  R: number; H: number; full?: number; hollow?: number; wall?: number; up?: boolean; rows?: number; sides: number; /** How much the rings gather towards the margin (1 not at all). */ gather?: number;
  /** Factor on the radius, and a rise along the axis (world units, towards the margin). */
  wide?(t: number, a: number): number; low?(t: number, a: number, inside: boolean): number; lobes?: Lappets;
  paint(t: number, a: number, inside: boolean, p: Paint): void;
}): Part {
  const tm = (o.full ?? 0.98) * (Math.PI / 2), sm = Math.sin(tm), cm = 1 - Math.cos(tm), hollow = o.hollow ?? 0.3, wall = o.wall ?? 0.05, roll = o.R * wall * 0.5;
  const place = (u: number): [number, number] => u < 0.56 ? [u / 0.56, 0] : u < 0.6 ? [1, (u - 0.56) / 0.04] : [1 - (u - 0.6) / 0.4, 1];
  const part = turned({
    base: V(0, 0, 0), axis: V(0, o.up ? 1 : -1, 0), dorsal: V(1, 0, 0), rows: o.rows ?? 46, sides: o.sides, thick: o.R * 0.3,
    ring: (u, a, q) => {
      const [t, i] = place(u), th = t * tm, h = (o.H * (1 - Math.cos(th))) / cm, b = i * Math.PI, w = 0.5 - 0.5 * Math.cos(b);
      // The edge of a bell is a roll as thick as its wall, not a cut.
      q[0] = ((o.R * Math.sin(th)) / sm) * (1 - wall * w) * (o.wide?.(t, a) ?? 1); q[1] = lerp(h, hollow * o.H + h * (1 - hollow), w) + (o.low?.(t, a, i > 0.5) ?? 0) + roll * Math.sin(b);
      q[2] = o.lobes ? o.lobes.turn(a) * ease(0.5, 1, t) : 0;
    },
    paint: (u, a, _s, p) => { const [t, i] = place(u); p.thin = 0.95; p.grow = Math.max(u < 0.58 ? t : 2 - t, 2e-4); o.paint(t, a, i > 0.5, p); },
  });
  // The rings gather towards the margin, where the outline turns, and eleven of them go round the lip.
  const near = o.gather ?? 1.5;
  part.rowU = (i, R) => { const n = Math.round((R - 11) / 2), m = R - 11 - n; return i <= n ? 0.56 * (1 - (1 - i / n) ** near) : i <= n + 11 ? 0.56 + (0.04 * (i - n)) / 11 : 0.6 + 0.4 * ((i - n - 11) / m) ** near; };
  // A clear shell, not a solid: it casts no shade on what hangs inside it.
  part.sd = () => 1e3;
  return part;
}

/** The lappets of a margin: how far each hangs down (0 in a cleft, about 1 at a tip), and how the sides move to give them unlike widths. */
interface Lappets { low(a: number): number; turn(a: number): number }
/** `n` round lappets with a narrow cleft between them, no two alike. A bell takes a whole number of sides for each, so that every cleft is on one. */
function lappets(n: number): Lappets {
  const odd = (k: number, j: number) => unitAt(0x1a99, 900 + (((k % n) + n) % n), j) - 0.5, at = (a: number): [number, number] => { const x = (a * n) / TAU, k = Math.floor(x + 1e-6); return [k, x - k]; };
  return {
    low: (a) => { const [k, f] = at(a); return (1 + 0.36 * odd(k, 1)) * Math.max(0, 1 - Math.abs(2 * f - 1) ** 2.4) ** 0.6; },
    turn: (a) => { const [k, f] = at(a); return ((0.34 * TAU) / n) * lerp(odd(k, 2), odd(k + 1, 2), f); },
  };
}
const line = (n: number, a: number, w: number) => ease(1 - w, 1, Math.cos(n * a));
const out = (a: number) => V(Math.cos(a), 0, Math.sin(a));

/** Places on a bell: its outside at t (0 the apex, 1 the margin), the edge of the lip, the inner wall. */
const top = (bell: Part, t: number, a: number): Place => ({ host: bell, u: 0.56 * t, a });
const lip = (bell: Part, a: number): Place => ({ host: bell, u: 0.575, a });
const wall = (bell: Part, t: number, a: number) => spot(bell, 0.6 + 0.4 * (1 - t), a);
/** What the mouth arms hang from: a short throat out of the middle of the inner wall, as many corners as there are arms. */
const throat = (from: number, to: number, r: number, corners: number, at: number, paint: (u: number, p: Paint) => void): Part => turned({
  base: V(0, from, 0), axis: V(0, -1, 0), dorsal: V(1, 0, 0), rows: 18, sides: corners * 10,
  ring: (u, a, q) => { const k = Math.min(u / 0.86, 1), i = clamp01((u - 0.86) / 0.14); q[0] = r * (1.5 - 0.62 * ease(0, 0.45, k) + 0.2 * k * k) * (1 + (0.08 + 0.2 * k) * Math.cos(corners * (a - at))) * (1 - 0.75 * i); q[1] = Math.abs(to - from) * (k - 0.25 * i); },
  paint: (u, _a, _s, p) => paint(u, p),
});

function crown({ P, U, parts, H }: Make): Made {
  // Atolla, flat, with a deep ring groove and one tentacle far longer than the rest; Periphylla,
  // a tall helmet that carries its twelve stout tentacles arched over its back.
  const helmet = U(1) < 0.45, R = H / (helmet ? 1.25 + 0.4 * U(2) : 0.5 + 0.12 * U(2)), n = helmet ? 12 : 16 + 2 * Math.floor(4 * P.count), g = helmet ? 0.66 : 0.58;
  const flaps = lappets(2 * n), bell = umbrella({
    R, H, rows: 56, gather: 1.1, sides: n * 12, lobes: flaps, full: helmet ? 0.86 : 0.98, hollow: 0.4,
    wide: (t, a) => 1 - 0.1 * bump(t - g, 0.06) + 0.05 * ease(g, g + 0.14, t) * (1 - ease(0.93, 1, t)) * Math.cos(n * a),
    low: (t, a) => H * (helmet ? 0.12 : 0.2) * ease(0.86, 1, t) * flaps.low(a) + (helmet ? -H * 0.1 * bump(t, 0.12) : 0),
    paint: (t, a, i, p) => { p.hollow = 0.16 * bump(t - g, 0.05); p.mark = (i ? 0.9 * (1 - 0.75 * bump(t - g, 0.09)) : 0.35 * (1 - ease(0, 0.5, t)) * (helmet ? 0.6 : 1)); p.pale = 0.45 * ease(0.9, 1, t); p.tip = 0.35 * ease(g, 0.8, t) * line(n, a, 0.5); },
  });
  // Stomach, throat and lips are one skin: the sack narrows into the throat in one slow curve, the throat opens in four lips that hang unevenly and turn back in.
  const deep = 1.12 - 0.05, sack = R * (helmet ? 0.55 : 0.52);
  parts.push(turned({ base: V(0, -H * 0.05, 0), axis: V(0, -1, 0), rows: 56, sides: 72, ring: (u, a, q) => {
    const k = Math.min(u / 0.9, 1), i = clamp01((u - 0.9) / 0.1), th = Math.min(k / 0.26, 1) * (Math.PI / 2), s = k < 0.26 ? 0.27 * (1 - Math.cos(th)) : lerp(0.27, 1, (k - 0.26) / 0.74);
    const down = 0.5 - 0.5 * Math.cos(Math.PI * clamp01((s - 0.2) / 0.62)), open = ease(0.76, 1, s), four = Math.cos(4 * a + 0.4);
    q[0] = (lerp(sack, R * 0.16, down) * Math.sin(th) + R * 0.2 * open * open) * (1 + 0.09 * down * (1 - open) * Math.cos(4 * a + 0.4) + (0.24 * four + 0.08 * Math.sin(3 * a) + 0.06 * Math.sin(9 * a + 1)) * open) * (1 - 0.35 * i); q[1] = H * (deep * s + 0.06 * open * four - 0.12 * i);
  }, paint: (u, a, _s, p) => { const k = Math.min(u / 0.9, 1); p.mark = 0.95 - 0.55 * ease(0.6, 1, k); p.deep = 0.3 * (0.5 + 0.5 * Math.sin(8 * a)) * bump(k - 0.5, 0.22); p.tip = 0.5 * ease(0.72, 0.98, k); p.hollow = 0.5 * ease(0.93, 1, u); p.glow = 0.12 * bump(k - 0.5, 0.2); p.thin = 0.3; } }));
  const stems: Stem[] = [], giant = Math.floor(U(3) * n);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * TAU, o = out(a), big = !helmet && k === giant, L = R * (helmet ? 1.6 + 0.9 * P.reach : big ? 3.6 : 0.9 + 0.8 * P.reach) * (0.85 + 0.3 * U(20, k)), b = o.clone().multiplyScalar(R * 0.88).setY(-H * (helmet ? 0.8 : 0.72));
    const on = top(bell, helmet ? 0.8 : 0.7, a);
    stems.push(helmet ? { on, from: b, via: b.clone().addScaledVector(o, L * 0.62).add(V(0, L * 0.12, 0)), to: b.clone().addScaledVector(o, L * 0.42).add(V(0, L * 0.85, 0)), r: R * 0.05 }
      : { on, from: b, via: b.clone().addScaledVector(o, L * 0.5).add(V(0, big ? 0 : 0.1 * L, 0)), to: b.clone().addScaledVector(o, L * (big ? 0.55 : 0.72)).add(V(0, big ? -L * 0.75 : -L * (0.5 - 0.7 * U(21, k)), 0)), r: R * (big ? 0.05 : 0.026) });
  }
  parts.push(trails(stems, { rows: 22, sides: 12, foot: { rings: 4, flare: 1, rise: 2, blend: 0.24, deep: 3, sink: 0.02 }, waves: 0.8, swing: 0.07, r: (q) => (1.15 - 0.85 * q) * (1 + 0.4 * (1 - ease(0, 0.12, q))), paint: (q, _a, _k, p) => { p.mark = 0.6 * (1 - q); p.tip = 0.5 * q; p.thin = 0.3; } }));
  parts.push(bell);
  return { R, tissue: { soft: 'jelly', scale: 0.6, print: 0.06, stain: 0.15, clear: 0.92, relief: 0.7, rate: 1 } };
}

function nettle({ P, U, parts, H }: Make): Made {
  // Chrysaora: sixteen chevrons on the bell, tentacles in threes, four mouth arms like lace.
  const R = H / (0.62 + 0.25 * U(1)), plain = U(2) < 0.25, n = 24, arms: Vector3[][] = [], long = R * (2.1 + 1.5 * P.reach);
  const flaps = lappets(32), bell = umbrella({
    R, H, sides: 256, lobes: flaps, full: 1.02, hollow: 0.28, wide: (t, a) => 1 + 0.014 * Math.cos(16 * a) * ease(0.4, 1, t),
    low: (t, a) => H * 0.1 * ease(0.86, 1, t) * flaps.low(a),
    paint: (t, a, i, p) => {
      const d = Math.abs(turnTo((((a % (TAU / 16)) + TAU / 16) % (TAU / 16)) * 16, Math.PI)) / Math.PI, v = bump(d - 1.25 * (t - 0.28), 0.17) * ease(0.24, 0.36, t) * (1 - ease(0.9, 1, t));
      p.mark = plain ? 0.35 * ease(0.5, 1, t) : 1.2 * v + 0.75 * bump(t, 0.1); p.tip = (0.5 * ease(0.93, 1, t)); p.pale = 0.25 * (i ? 0 : 1) * (0.5 + 0.5 * Math.sin(40 * t + 9 * Math.sin(7 * a))) ** 6; p.thin = 0.85 * (1 - (plain ? 0 : Math.min(1, v)));
    },
  });
  for (let k = 0; k < 4; k++) { const o = out((k / 4) * TAU + 0.5), p = [0, 0.25, 0.5, 0.75, 1].map((t, i) => o.clone().multiplyScalar(R * (0.1 + 0.03 * ease(0, 0.25, t) + 0.16 * Math.sin(t * 4 + k * 1.9) * t)).add(V(R * 0.2 * Math.sin(t * 3 + k) * t, -H * 0.42 - long * t, R * 0.2 * Math.cos(i + k) * t))); arms.push(curve(p, 50)); }
  arms.forEach((points, k) => parts.push(ruffle({ points, width: (u) => R * (0.12 + 0.3 * Math.sin(Math.PI * clamp01(0.08 + 0.8 * u)) * (0.6 + 0.6 * P.fringe)) * (1 - 0.75 * u) * lerp(0.4, 1, ease(0, 0.1, u)), folds: 9 + 5 * P.fringe, deep: 0.55, phase: k * 1.6, rows: 130, sway: R * 0.16, paint: (u, e, p) => { p.pale = 0.75 * (1 - e * 0.5); p.tip = 0.55 * ease(0.75, 1, e); p.mark = 0.25 * u; p.thin = 0.5; } })));
  parts.push(throat(-H * 0.24, -H * 0.5, R * 0.15, 4, 0.5, (_u, p) => { p.pale = 0.6; p.thin = 0.5; }));
  const stems: Stem[] = [];
  for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * TAU, o = out(a), L = R * (2.4 + 1.8 * P.reach) * (0.6 + 0.6 * U(20, k)), b = o.clone().multiplyScalar(R * 0.96).setY(-H * 0.98); stems.push({ on: lip(bell, a), from: b, via: b.clone().addScaledVector(o, 0.18 * L).add(V(0, -L * 0.45, 0)), to: b.clone().addScaledVector(o, (U(21, k) - 0.35) * 0.3 * L).add(V(0, -L, 0)), r: R * 0.017 }); }
  parts.push(trails(stems, { rows: 34, sides: 5, waves: 2, swing: 0.045, paint: (q, _a, _k, p) => { p.mark = 0.85; p.tip = 0.4 * q; p.thin = 0.3; } }));
  parts.push(bell);
  return { R, tissue: { soft: 'jelly', scale: 0.5, print: 0.05, stain: 0.2, clear: 1.15, relief: 0.8, rate: 1.1 } };
}

function box({ P, U, parts, H }: Make): Made {
  // Cubozoa: a cube of glass, a blade at each corner that carries the tentacles, and a cluster of
  // eyes in a niche on every side.
  const R = H / (1.05 + 0.5 * U(1)), many = U(2) < 0.5 ? 1 : 3 + 2 * Math.floor(2 * P.count), stems: Stem[] = [], square = (a: number, k = 5) => (Math.abs(Math.cos(a)) ** k + Math.abs(Math.sin(a)) ** k) ** (-1 / k);
  const bell = umbrella({
    R, H, sides: 112, full: 0.9, hollow: 0.16, wide: (t, a) => lerp(1, square(a) * (1 - 0.06 * bump(turnTo((((4 * a) % TAU) + TAU) % TAU, 0), 0.7) * ease(0.5, 0.8, t)), ease(0.1, 0.55, t)) * (1 - 0.2 * ease(0.9, 1, t)),
    paint: (t, a, _i, p) => { const corner = ease(0.55, 0.95, -Math.cos(4 * a)); p.pale = 0.5 * corner * ease(0.3, 0.6, t) + 0.55 * ease(0.95, 1, t); const w = Math.sin(31 * a) * Math.sin(38 * t); p.mark = 0.5 * ease(0.8, 0.95, w); p.thin = 0.97; },
  });
  parts.push(turned({ base: V(0, -H * 0.13, 0), axis: V(0, -1, 0), rows: 26, sides: 40, ring: (u, a, q) => { q[0] = R * (0.42 * Math.sin(Math.PI * clamp01(0.04 + 0.9 * u)) ** 0.7 * (1 + 0.32 * Math.cos(4 * a + Math.PI) * u)) ; q[1] = H * 0.42 * u; }, paint: (u, a, _s, p) => { p.pale = 0.8; p.tip = 0.6 * ease(0.2, 0.9, Math.cos(4 * a + Math.PI)) * u; } }));
  // Leaves of the gonads, hung along the four corners inside.
  for (let k = 0; k < 4; k++) { const at = (k + 0.5) * TAU / 4, o = out(at); parts.push(ruffle({ points: [0.3, 0.48, 0.64, 0.8].map((t) => { const s = wall(bell, t, at); return s.p.addScaledVector(s.n, R * 0.004); }), width: (u) => R * 0.2 * Math.sin(Math.PI * clamp01(u)) ** 0.6, folds: 4, deep: 0.16, dorsal: o, rows: 40, sway: 0, paint: (_u, e, p) => { p.tip = 0.65; p.pale = 0.4 * e; } })); }
  for (let k = 0; k < 4; k++) {
    const o = out((k + 0.5) * TAU / 4), root = o.clone().multiplyScalar(R * 1.12).setY(-H * 0.95), tip = root.clone().addScaledVector(o, R * 0.42).add(V(0, -H * 0.34, 0)), side = V(-o.z, 0, o.x);
    const blade = limb({ points: curve([root, root.clone().addScaledVector(o, R * 0.26).add(V(0, -H * 0.08, 0)), tip]), dorsal: o, rows: 30, sides: 16, oval: [1.35, 0.5], r: (u) => R * (0.13 + 0.06 * Math.sin(Math.PI * u)) * (1 - 0.35 * u), paint: (u, a, _s, p) => { p.thin = 0.85; p.pale = 0.5 * bump(Math.sin(a), 0.3); p.mark = 0.5 * u; } });
    parts.push(grafted(blade, top(bell, 0.93, (k + 0.5) * TAU / 4), { flare: 0.5, blend: 0.35, from: 0.06 }));
    for (let j = 0; j < many; j++) { const f = many === 1 ? 1 : 0.35 + (0.65 * j) / (many - 1), b = root.clone().lerp(tip, f).addScaledVector(side, many > 1 ? (j % 2 ? 1 : -1) * R * 0.05 : 0), L = R * (2.2 + 2.2 * P.reach) * (0.75 + 0.4 * U(20 + k, j)), on = flank(blade, f, many === 1 ? V(0, -1, 0) : side.clone().multiplyScalar(j % 2 ? 1 : -1)); on.u = blade.grown!(Math.min(f, 0.97)); stems.push({ on, from: b, via: b.clone().addScaledVector(o, L * 0.2).add(V(0, -L * 0.4, 0)), to: b.clone().addScaledVector(o, L * 0.12 * (U(30 + k, j) - 0.2)).add(V(0, -L, 0)), r: R * (many === 1 ? 0.042 : 0.026) }); }
    // The niche: a stalked knob with one large lens and small ones about it.
    const tm = 0.9 * (Math.PI / 2), eye = top(bell, Math.acos(1 - 0.76 * (1 - Math.cos(tm))) / tm, (k / 4) * TAU), { p: c, n: f } = spot(bell, eye.u, eye.a);
    parts.push(grafted(turned({ base: c.clone().addScaledVector(f, -R * 0.04), axis: f, rows: 14, sides: 16, ring: (u, _a, q) => { q[0] = R * 0.1 * Math.sin(Math.PI * clamp01(u)) ** 0.7; q[1] = R * 0.17 * u; }, paint: (u, a, _s, p) => { p.pale = 0.9 * (1 - ease(0.6, 0.7, u)); p.deep = Math.max(ease(0.62, 0.74, u), bump(turnTo(a, 1.5), 0.4) * bump(u - 0.5, 0.12)); p.shell = ease(0.6, 0.8, u); } }), eye, { flare: 0.5, blend: 0.3, from: 0.4 }));
  }
  parts.push(trails(stems, { rows: 62, sides: 6, waves: 1.6, swing: 0.05, r: (q) => (1.1 - 0.75 * q) * (0.8 + 0.3 * Math.abs(Math.sin(q * 70))), paint: (q, _a, _k, p) => { const b = Math.abs(Math.sin(q * 70)); p.pale = 0.7 * b; p.tip = 0.55 * (1 - b); p.thin = 0.3; } }));
  parts.push(bell);
  return { R, tissue: { soft: 'jelly', scale: 0.6, print: 0, stain: 0.05, clear: 1.45, relief: 0.35, rate: 1.2 } };
}

function crystal({ P, U, parts, H }: Make): Made {
  // Aequorea: a lens with scores of ribs that run from a wide mouth to a margin that lights up.
  const R = H / (0.36 + 0.14 * U(1)), n = 28 + 4 * Math.round(8 * P.ribs), m = Math.round(n * (0.6 + 0.7 * P.fringe)), stems: Stem[] = [], curls: Stem[] = [];
  const bell = umbrella({
    R, H, sides: n * 5, rows: 48, full: 0.98, hollow: 0.5, wide: (t, a) => 1 + 0.004 * Math.cos(n * a) * ease(0.4, 0.8, t),
    paint: (t, a, i, p) => { const l = line(n, a, 0.42) * ease(0.36, 0.42, t) * (1 - ease(0.96, 1, t)); p.pale = 0.25 * l; p.mark = i ? 0.1 : 0.2 * bump(t - 0.39, 0.03); p.tip = 0.6 * ease(0.965, 1, t); p.glow = 0.4 * ease(0.97, 1, t) * line(m, a, 1.2); p.thin = 1; },
  });
  parts.push(turned({ base: V(0, -H * 0.42, 0), axis: V(0, -1, 0), rows: 26, sides: 96, ring: (u, a, q) => { q[0] = R * (0.42 - 0.14 * ease(0, 0.6, u) + 0.05 * ease(0.6, 1, u) * (1 + Math.cos(24 * a))); q[1] = H * (0.12 + 0.42 * u); }, paint: (u, _a, _s, p) => { p.pale = 0.6; p.tip = 0.35 * u; p.thin = 0.8; } }));
  for (let k = 0; k < m; k++) { const a = (k / m) * TAU, o = out(a), short = k % 3 !== 0, L = R * (short ? 0.35 : 1.3 + 1.1 * P.reach) * (0.6 + 0.6 * U(20, k)), b = o.clone().multiplyScalar(R * 0.985).setY(-H); (short ? curls : stems).push({ on: lip(bell, a), from: b, via: b.clone().addScaledVector(o, L * 0.16).add(V(0, -L * 0.5, 0)), to: b.clone().addScaledVector(o, -L * 0.12).add(V(0, -L, 0)), r: R * 0.009 }); }
  const dye = (q: number, _a: number, _k: number, p: Paint) => { p.pale = 0.8; p.tip = 0.6 * (1 - ease(0, 0.12, q)); p.glow = 0.55 * (1 - ease(0, 0.08, q)); p.thin = 0.6; }, bulb = (q: number) => 1.1 - 0.75 * q + 1.7 * bump(q, 0.05);
  parts.push(trails(stems, { rows: 30, waves: 1.8, swing: 0.04, r: bulb, paint: dye }), trails(curls, { rows: 9, sides: 4, foot: { rings: 2 }, waves: 0.8, swing: 0.1, r: bulb, paint: dye }));
  parts.push(bell);
  return { R, tissue: { soft: 'jelly', scale: 0.8, print: 0, stain: 0.04, clear: 1.6, relief: 0.2, rate: 1, turns: 5, canals: [n, 2, 2, 0.0036] } };
}

function moon({ P, U, parts, H }: Make): Made {
  // Aurelia: horseshoes of gonads seen through a saucer, canals that fork on their way out, a
  // short fringe. Four horseshoes as a rule, five or six in one animal of five.
  const R = H / (0.3 + 0.5 * U(1) ** 1.5), odd = U(2), g = odd < 0.8 ? 4 : odd < 0.92 ? 5 : 6, fringe: Stem[] = [], filaments: Stem[] = [], notch = (a: number) => 1 - 0.034 * line(8, a + 0.2, 0.34);
  const bell = umbrella({
    R, H, sides: 184, full: 0.98, hollow: 0.42, wide: (t, a) => lerp(1, notch(a), ease(0.75, 1, t)), low: (t, a) => H * 0.03 * Math.cos(8 * a) * ease(0.85, 1, t),
    paint: (t, _a, _i, p) => { p.mark = 0.12 * ease(0.86, 1, t); p.thin = 1; },
  });
  for (let k = 0; k < g; k++) {
    const a = (k / g) * TAU + 0.4, o = out(a), s = V(-o.z, 0, o.x), c = o.clone().multiplyScalar(R * 0.34), w = R * (0.8 / g + 0.02), pts: Vector3[] = [];
    for (let i = 0; i <= 24; i++) { const b = lerp(-2.35, 2.35, i / 24); pts.push(c.clone().addScaledVector(o, w * Math.cos(b)).addScaledVector(s, w * Math.sin(b)).setY(-H * (0.36 + 0.05 * Math.cos(b)))); }
    const shoe = limb({ points: pts, dorsal: V(0, 1, 0), rows: 64, sides: 12, oval: [0.8, 1], r: () => R * 0.05, form: (u, q) => 1 + 0.25 * Math.sin(u * 60 + 2 * Math.sin(q)), paint: (u, _a, _s, p) => { p.tip = 0.95; p.pale = 0.35 * Math.max(0, Math.sin(u * 60)); p.glow = 0.05; p.thin = 0.3; } });
    parts.push(shoe);
    // Along the inner edge of each horseshoe a row of gastric filaments reaches into the pouch.
    for (let i = 0; i < 34; i++) { const b = lerp(-2.2, 2.2, i / 33), n = o.clone().multiplyScalar(Math.cos(b)).addScaledVector(s, Math.sin(b)), q = c.clone().addScaledVector(n, w - R * 0.035).setY(-H * (0.37 + 0.05 * Math.cos(b))), l = R * 0.05 * (0.6 + 0.8 * U(40 + k, i)); filaments.push({ on: flank(shoe, (b + 2.35) / 4.7, n.clone().negate()), from: q, via: q.clone().addScaledVector(n, -l * 0.6).add(V(0, -l * 0.1, 0)), to: q.clone().addScaledVector(n, -l).addScaledVector(s, l * 0.3 * (U(50 + k, i) - 0.5)).add(V(0, -l * 0.3, 0)), r: R * 0.0042, phase: i * 0.7 }); }
    // Four corners of the mouth, four arms: gutters with their keels to the middle and two frilled edges
    // each. An arm keeps to its own quarter, so the wider it is the further out it hangs.
    const b = a + Math.PI / g, d = out(b), L = R * (0.35 + 1.1 * P.reach), open = Math.tan(Math.PI / g), wide = (u: number) => R * (0.045 + 0.13 * Math.sin(Math.PI * clamp01(0.08 + 0.8 * u))) * (1 - 0.45 * u) * Math.sqrt(1 - 0.97 * ease(0.62, 1, u)) * lerp(0.3, 1, ease(0, 0.16, u));
    const path: Vector3[] = []; for (let i = 0; i <= 40; i++) { const u = i / 40; path.push(d.clone().multiplyScalar(lerp(R * 0.055, (1.18 * wide(u)) / open, ease(0, 0.12, u)) + R * (0.015 + 0.16 * U(3) * u * u + 0.05 * u * (1 + Math.sin(u * 5 + k * 1.9)))).setY(-H * 0.62 - u * (H * 0.38 + L * (0.7 + 0.5 * U(4))))); }
    parts.push(ruffle({ points: path, width: wide, dorsal: d, folds: 19 + 9 * P.reach, deep: 0.21, fold: 0.6, loose: 0.4, phase: k * 2, rows: 340, sway: R * 0.03, paint: (u, e, p) => { p.pale = 0.1 + 0.5 * bump(e, 0.12) + 0.5 * ease(0.86, 1, e); p.tip = 0.35 * ease(0.8, 1, e) + 0.25 * bump(e, 0.1); p.thin = 0.94 - 0.12 * bump(e, 0.2) - 0.1 * (1 - u); } }));
  }
  parts.push(throat(-H * 0.37, -H * 0.72, R * 0.085, g, 0.4 + Math.PI / g, (u, p) => { p.pale = 0.12 + 0.2 * u; p.thin = 0.92; }));
  // A fringe of hairs, no two alike: they come in tufts, most short, a few that trail.
  const n = 320, full = R * (0.09 + 0.46 * P.fringe ** 1.3);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.7 * (U(22, k) - 0.5)) / n) * TAU, o = out(a), s = V(-o.z, 0, o.x), tuft = 0.65 + 0.35 * Math.sin(9 * a + 2 * Math.sin(4 * a)), L = full * tuft * (0.35 + 1.25 * U(20, k) ** 2.2), lean = (U(21, k) - 0.5) * 0.5 * L;
    // Rooted on the scalloped margin itself, in at the notches and down at the lobes.
    const b = o.clone().multiplyScalar(R * 0.985 * notch(a)).setY(-H * (0.995 + 0.03 * Math.cos(8 * a)));
    fringe.push({ on: { host: bell, u: 0.57 + 0.02 * U(26, k), a }, from: b, via: b.clone().addScaledVector(o, L * (0.1 + 0.3 * U(23, k))).addScaledVector(s, -lean).add(V(0, -L * 0.5, 0)), to: b.clone().addScaledVector(o, L * 0.12).addScaledVector(s, lean).add(V(0, -L, 0)), r: R * (0.0026 + 0.0022 * U(24, k)), phase: a * 5 + U(25, k) });
  }
  parts.push(thicket(filaments, { rows: 4, sides: 4, foot: { rings: 1 }, r: (q) => 1.2 - 0.7 * q, paint: (_q, _a, _k, p) => { p.pale = 0.8; p.tip = 0.35; p.thin = 0.4; } }));
  // In every notch of the margin a sense organ: a little club with a grain of lime at its end, between two flaps.
  const clubs: Stem[] = [], flaps: Stem[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU - 0.2, o = out(a), s = V(-o.z, 0, o.x), b = o.clone().multiplyScalar(R * 0.945).setY(-H * 0.98); clubs.push({ on: top(bell, 0.985, a), from: b, to: b.clone().addScaledVector(o, R * 0.036).add(V(0, -R * 0.012, 0)), r: R * 0.0085 });
    for (const z of [-1, 1]) { const q = b.clone().addScaledVector(s, z * R * 0.022); flaps.push({ on: top(bell, 0.985, a + z * 0.023), from: q, to: q.clone().addScaledVector(o, R * 0.045).addScaledVector(s, -z * R * 0.006).add(V(0, -R * 0.006, 0)), r: R * 0.012, dorsal: V(0, 1, 0) }); }
  }
  parts.push(thicket(clubs, { rows: 8, sides: 8, foot: { rings: 2 }, r: (q) => (0.55 + 0.75 * ease(0.35, 0.7, q)) * Math.sqrt(1 - ease(0.72, 1, q) ** 2 * 0.98), paint: (q, _a, _k, p) => { p.tip = 0.7 * (1 - ease(0.5, 0.65, q)); p.pale = ease(0.5, 0.7, q); p.shell = ease(0.55, 0.75, q); p.glow = 0.22 * ease(0.55, 0.75, q); } }));
  parts.push(thicket(flaps, { rows: 9, sides: 14, oval: [0.32, 1], foot: { rings: 2, flare: 0.4, rise: 0.4 }, r: (q) => 0.86 + 0.2 * Math.sin(Math.PI * q), paint: (_q, _a, _k, p) => { p.thin = 0.9; p.pale = 0.35; } }));
  parts.push(trails(fringe, { rows: 10, sides: 3, foot: { rings: 1 }, waves: 0.8, swing: 0.1, r: (q) => 1.5 - 1.1 * q, paint: (q, _a, _k, p) => { p.pale = 0.75; p.tip = 0.3 * (1 - q); p.thin = 0.6; } }));
  parts.push(bell);
  return { R, tissue: { soft: 'jelly', scale: 0.7, print: 0, stain: 0.06, clear: 1.6, relief: 0.35, rate: 1, turns: 5, canals: [16, 0.5, 0.74, 0.0032] } };
}

/** Buttons on stalks hang side by side: ends that would touch are pushed apart, then the bends of the stalks. */
function apart(stems: Stem[], ends: number, bends: number): void {
  const d = V(0, 0, 0), far = stems.map((s) => s.to.distanceTo(s.from)), start = stems.map((s) => s.to.clone());
  const part = (at: (s: Stem) => Vector3, gap: number, tie?: () => void) => {
    for (let turn = 0, moved = 1; turn < 60 && moved; turn++) {
      moved = 0;
      for (let i = 0; i < stems.length; i++) for (let j = 0; j < i; j++) {
        const a = at(stems[i]), b = at(stems[j]); d.subVectors(a, b); const l = d.length(); if (l >= gap) continue;
        if (l < 1e-5) d.set(1, 0, 0); d.setLength((gap - l) * 0.5); a.add(d); b.sub(d); moved++;
      }
      tie?.();
    }
  };
  // No stalk grows: what goes aside also rises.
  part((s) => s.to, ends, () => stems.forEach((s, i) => { d.subVectors(s.to, s.from); const l = d.length(); if (l > far[i] * 1.15) s.to.copy(s.from).addScaledVector(d, (far[i] * 1.15) / l); }));
  stems.forEach((s, i) => s.via!.addScaledVector(d.subVectors(s.to, start[i]), 0.35));
  part((s) => s.via!, bends);
}

function egg({ P, U, parts, H }: Make): Made {
  // Cotylorhiza and Cephea: a yolk or a crown of warts on top, no tentacles at the margin, and
  // under it eight arms that branch like cauliflower, with clubs that end in coloured buttons.
  const R = H / (0.44 + 0.16 * U(1)), warts = U(2) < 0.5, seats: Seat[] = [], clubs: Stem[] = [], arms = 8;
  const lift = H * (warts ? 0.22 : 0.42);
  const flaps = lappets(32), dome = (x: number) => { const k = Math.max(0, 1 - x * x); return k * (1.55 - 0.55 * k); };
  const bell = umbrella({
    R, H, rows: 56, gather: 1.1, sides: 224, lobes: flaps, full: 1, hollow: 0.4, wide: (t, a) => 1 + 0.02 * Math.cos(16 * a) * ease(0.6, 1, t),
    low: (t, a, i) => (i ? 0 : -lift * dome(t / (warts ? 0.36 : 0.32))) + H * 0.16 * ease(0.86, 1, t) * flaps.low(a) + (i ? 0 : H * 0.05 * bump(t - 0.4, 0.05)),
    paint: (t, a, i, p) => { const yolk = 1 - ease(0.24, 0.36, t); p.tip = i ? 0 : 0.9 * yolk * (warts ? 0.5 : 1); p.thin = 0.8 * (1 - yolk); p.mark = 0.45 * line(32, a, 0.8) * ease(0.6, 0.9, t) + 0.35 * bump(t - 0.4, 0.04); p.pale = 0.8 * ease(0.95, 1, t) + 0.55 * ease(0.8, 0.95, Math.sin(23 * a + 4 * t) * Math.sin(29 * t)) * (1 - yolk); },
  });
  for (let k = 0; k < arms; k++) {
    const a = (k / arms) * TAU, o = out(a), s = V(-o.z, 0, o.x), L = R * (0.55 + 0.3 * P.reach), b = o.clone().multiplyScalar(R * 0.24).setY(-H * 0.55), mid = o.clone().multiplyScalar(R * 0.42).setY(-H * 0.8 - L * 0.3), e = o.clone().multiplyScalar(R * 0.52).setY(-H * 0.8 - L), root = o.clone().multiplyScalar(R * 0.19).setY(-H * 0.34);
    // Out of the roof of the bell, not from under it.
    const part = limb({ points: curve([root, b, mid, e]), rows: 30, sides: 18, r: (u) => R * (0.12 - 0.05 * u), paint: (u, _a, _s, p) => { p.pale = 0.5; p.mark = 0.4 * u; } }); parts.push(sprung(part, bell, { most: 0.35 }));
    for (let i = 0; i < 22; i++) { const u = 0.4 + 0.6 * U(20 + k, i), b2 = U(30 + k, i) * TAU, f = part.frame(u), n = f.dorsal.clone().multiplyScalar(Math.cos(b2)).addScaledVector(f.side, Math.sin(b2)).addScaledVector(f.tangent, 0.4).normalize(); seats.push({ on: flank(part, u, n), p: f.point.clone().addScaledVector(n, R * 0.075), n, r: R * (0.07 + 0.05 * U(40 + k, i)), phase: k + i * 0.3 }); }
    const nc = 5 + Math.round(7 * P.fringe); for (let i = 0; i < nc; i++) { const v = Math.min(0.4 + 0.6 * U(50 + k, i), 0.96), f = part.frame(v), l = R * (0.3 + 0.75 * U(60 + k, i) ** 2), d = o.clone().multiplyScalar(0.35).addScaledVector(s, (U(70 + k, i) - 0.5) * 1.1).add(V(0, -0.8, 0)).normalize(); clubs.push({ on: flank(part, v, d), from: f.point, via: f.point.clone().addScaledVector(d, l * 0.5).addScaledVector(o, l * 0.18), to: f.point.clone().addScaledVector(d, l), r: R * 0.02, phase: k + i }); }
  }
  parts.push(blooms(seats, { plump: true, lobes: 4, sides: 20, lift: 1, cut: 0.18, deep: 0, paint: (row, _a, _k, p) => { p.pale = row > 3 ? 0.6 : 0.3; p.tip = row > 2 ? 0.6 : 0.3; p.glow = row > 2 ? 0.14 : 0.04; } }));
  // The crowded heads are lit from all sides through one another.
  parts[parts.length - 1].sd = () => 1e3;
  apart(clubs, R * 0.16, R * 0.11);
  parts.push(trails(clubs, { rows: 26, sides: 9, waves: 0.6, swing: 0.06, r: (q) => 0.6 + 2.8 * Math.sqrt(Math.max(0, 1 - ((q - 0.91) / 0.09) ** 2)) * (q > 0.82 ? 1 : 0) - 0.45 * ease(0.97, 1, q), paint: (q, _a, _k, p) => { p.thin = 0.4; p.pale = 0.6 * (1 - ease(0.8, 0.88, q)); p.tip = ease(0.86, 0.93, q); p.deep = 0.25 * ease(0.9, 1, q); } }));
  const knobs: Stem[] = [];
  if (warts) for (let i = 0; i < 26; i++) { const k = Math.sqrt((i + 0.4) / 26), a = i * 2.4, b = out(a).multiplyScalar(R * 0.36 * k).setY(lift * (1 - k * k) - H * 0.03), n = out(a).multiplyScalar(k * 0.9).add(V(0, 1, 0)).normalize(); knobs.push({ on: nearest(bell, b), from: b, to: b.clone().addScaledVector(n, R * (0.12 + 0.13 * (1 - k)) * (0.7 + 0.6 * U(80, i))), r: R * 0.042 }); }
  if (knobs.length) parts.push(thicket(knobs, { rows: 9, sides: 10, r: (q) => (1.15 - 0.55 * q) * Math.sqrt(1 - ease(0.7, 1, q) ** 3), paint: (q, _a, _k, p) => { p.mark = 0.65 * (1 - q); p.tip = 0.8 * ease(0.3, 1, q); } }));
  parts.push(bell);
  return { R, tissue: { soft: 'mantle', scale: 0.4, print: 0.05, stain: 0.3, clear: 0.7, relief: 0.8, rate: 1 } };
}

function plate({ P, U, parts, H }: Make): Made {
  // Solmissus, Aegina: the tentacles spring from half way up the bell and are held forward.
  const few = U(1) < 0.4, n = few ? 4 + Math.floor(3 * U(2)) : 12 + Math.floor(14 * P.fringe), R = H / (few ? 0.75 + 0.2 * U(3) : 0.36 + 0.12 * U(3)), t0 = few ? 0.42 : 0.6, stems: Stem[] = [], tm = 0.98 * (Math.PI / 2);
  const bell = umbrella({
    R, H, sides: n * (few ? 24 : 10), full: few ? 1 : 0.98, hollow: 0.5, wide: (t, a) => 1 - 0.09 * line(n, a, 0.3) * ease(t0, t0 + 0.12, t),
    low: (t, a) => H * 0.14 * (0.5 - 0.5 * Math.cos(n * a)) * ease(0.75, 1, t),
    paint: (t, a, _i, p) => { p.pale = 0.6 * line(n, a, 0.12) * ease(t0, t0 + 0.1, t) + 0.5 * ease(0.96, 1, t); p.mark = 0.12; p.thin = 1; },
  });
  // The stomach lies in the ceiling of the bell and follows its curve: a pouch goes out to the root of every tentacle, which runs in to meet it through the clear jelly, a short mouth hangs from the middle.
  const roof = (r: number) => { const th = Math.asin(clamp01((r / (0.95 * R)) * Math.sin(few ? Math.PI / 2 : tm))); return H * (0.5 + 0.5 * (1 - Math.cos(th)) / (1 - Math.cos(few ? Math.PI / 2 : tm))); };
  const pouch = (a: number) => (0.5 + 0.5 * Math.cos(n * a)) ** 0.6, reach = R * (few ? 0.58 : 0.74);
  parts.push(turned({ base: V(0, 0, 0), axis: V(0, -1, 0), rows: 34, sides: n * (few ? 14 : 8), ring: (u, a, q) => {
    const k = u < 0.4 ? u / 0.4 : u < 0.82 ? 1 - (u - 0.4) / 0.42 * 0.86 : 0.14, r = Math.sin((k * Math.PI) / 2) ** 0.85, m = clamp01((u - 0.82) / 0.18), c = pouch(a);
    q[0] = reach * r * lerp(1, 0.66 + 0.34 * c, ease(0.25, 1, r)) * (m > 0 ? 1 - 0.42 * m + 0.5 * m ** 3 * (1 + 0.3 * Math.cos(4 * a)) : 1);
    q[1] = roof(q[0]) + H * (u < 0.4 ? -0.17 * (1 - r * r) - 0.02 * r : 0.13 * Math.sqrt(Math.max(0, 1 - r ** 2.4)) * (0.8 + 0.2 * c) - 0.02 * r) + H * 0.24 * (m - 0.15 * m * m);
  }, paint: (u, a, _s, p) => { const c = pouch(a); p.pale = 0.75 * (1 - c); p.tip = 0.5 * c * ease(0, 0.4, u) + 0.35 * ease(0.8, 1, u); p.mark = 0.35 * ease(0.8, 1, u); p.thin = 0.3; } }));
  for (let k = 0; k < n; k++) { const a = (k / n) * TAU, o = out(a), L = R * (few ? 2.1 : 1.15) * (0.75 + 0.5 * P.reach) * (0.85 + 0.3 * U(20, k)), b = o.clone().multiplyScalar(R * Math.sin(t0 * tm) * 0.97).setY(-H * (1 - Math.cos(t0 * tm))), up = 0.35 + 0.75 * P.lean; stems.push({ on: top(bell, t0, a), from: b.clone().addScaledVector(o, -R * 0.12), via: b.clone().addScaledVector(o, L * 0.55).add(V(0, L * up * 0.5, 0)), to: b.clone().addScaledVector(o, L * 0.85).add(V(0, L * (up * 0.5 - 0.35 + 0.35 * U(21, k)), 0)), r: R * (few ? 0.042 : 0.024) }); }
  parts.push(trails(stems, { rows: 27, sides: few ? 14 : 9, foot: { rings: 5, flare: 1.1, rise: 2.2, blend: 0.24, deep: few ? 5 : 3, sink: 0.02 }, waves: 0.7, swing: 0.06, r: (q) => (1.2 - 0.95 * q) * (1 + 0.45 * (1 - ease(0, 0.12, q))), paint: (q, _a, _k, p) => { p.pale = 0.6 * (1 - q); p.tip = 0.75 * q; p.thin = 0.4; } }));
  parts.push(bell);
  return { R, tissue: { soft: 'jelly', scale: 0.8, print: 0, stain: 0.04, clear: 1.6, relief: 0.25, rate: 1, turns: 5, canals: [n, 2, 2, 0.005] } };
}

function hat({ P, U, parts, H }: Make): Made {
  // Olindias: pinstripes, a dark cross inside, short bright-tipped tentacles all over the bell
  // and long ones that wind up like springs at its margin.
  const R = H / (0.56 + 0.2 * U(1)), n = 40 + 8 * Math.round(4 * P.ribs), short: Stem[] = [], long: Stem[] = [], tm = Math.PI / 2;
  const bell = umbrella({ R, H, sides: n * 4, full: 1, hollow: 0.35, paint: (t, a, i, p) => { const s = line(n, a, 0.34) * ease(0.3, 0.42, t) * (1 - ease(0.93, 0.98, t)); p.mark = i ? 0.15 : 0.9 * s; p.pale = 0.5 * line(n, a + Math.PI / n, 0.3) * ease(0.5, 0.7, t); p.tip = 0.6 * ease(0.95, 1, t); p.thin = 0.95; } });
  for (let k = 0; k < 4; k++) { const at = (k / 4) * TAU + 0.6; parts.push(ruffle({ points: Array.from({ length: 15 }, (_v, i) => { const s = wall(bell, 0.05 + 0.53 * (i / 14), at); return s.p.addScaledVector(s.n, -R * 0.004); }), width: (u) => R * 0.16 * Math.sin(Math.PI * clamp01(0.1 + 0.85 * u)), folds: 5, deep: 0.5, dorsal: V(0, -1, 0), rows: 60, sway: 0.01, paint: (_u, e, p) => { p.mark = 0.85; p.tip = 0.35 * e; } })); }
  parts.push(limb({ points: [V(0, -H * 0.3, 0), V(0.02, -H * 0.75, 0), V(0, -H * 1.12, 0.03)], rows: 24, sides: 16, r: (u) => R * (0.09 + 0.05 * u), form: (u, a) => 1 + 0.25 * u * Math.cos(4 * a), paint: (u, _a, _s, p) => { p.pale = 0.6; p.tip = 0.6 * u; } }));
  const m = 46 + Math.round(40 * P.count); for (let i = 0; i < m; i++) { const t = 0.35 + 0.6 * Math.sqrt(U(20, i)), a = i * 2.399, o = out(a), b = o.clone().multiplyScalar(R * Math.sin(t * tm)).setY(-H * (1 - Math.cos(t * tm))), N = o.clone().multiplyScalar(Math.sin(t * tm)).add(V(0, Math.cos(t * tm), 0)).normalize(), L = R * (0.16 + 0.3 * P.reach) * (0.6 + 0.7 * U(21, i)); short.push({ on: top(bell, t, a), from: b.clone().addScaledVector(N, -0.02), via: b.clone().addScaledVector(N, L * 0.7), to: b.clone().addScaledVector(N, L * 0.85).addScaledVector(V(0, 1, 0), L * 0.35 * (U(22, i) - 0.2)).addScaledVector(V(-o.z, 0, o.x), (U(23, i) - 0.5) * L), r: R * 0.016 }); }
  parts.push(trails(short, { rows: 12, sides: 7, waves: 0.4, swing: 0.1, r: (q) => (0.9 - 0.25 * q + 1 * bump(q - 0.93, 0.07)) * (1 - 0.8 * ease(0.97, 1, q)), paint: (q, _a, _k, p) => { p.pale = 0.6 * (1 - q); p.tip = ease(0.8, 0.9, q); p.glow = 0.4 * ease(0.85, 0.95, q); p.mark = 0.6 * bump(q - 0.8, 0.05); } }));
  const c = 22 + Math.round(16 * P.fringe); for (let k = 0; k < c; k++) { const a = (k / c) * TAU, o = out(a), L = R * (0.5 + 1.1 * U(24, k)), b = o.clone().multiplyScalar(R * 0.98).setY(-H * 0.98); long.push({ on: lip(bell, a), from: b, via: b.clone().addScaledVector(o, L * 0.35).add(V(0, -L * 0.4, 0)), to: b.clone().addScaledVector(o, L * 0.05).add(V(0, -L, 0)), r: R * 0.012 }); }
  parts.push(trails(long, { rows: 34, waves: 4.5, swing: 0.045, r: (q) => 1.1 - 0.4 * q, paint: (q, _a, _k, p) => { const b = ease(0, 0.6, Math.sin(q * 60)); p.mark = 0.75 * b; p.tip = 0.6 * (1 - b); } }));
  parts.push(bell);
  return { R, tissue: { soft: 'jelly', scale: 0.6, print: 0, stain: 0.08, clear: 1.45, relief: 0.35, rate: 1.3 } };
}

function upside({ P, U, parts, H }: Make): Made {
  // Cassiopea: lies on its back in the shallows and farms algae in eight branched arms.
  const R = H / (0.34 + 0.16 * U(1)), seats: Seat[] = [], leaves: Stem[] = [], arms = 8, rise = H * 0.55;
  for (let k = 0; k < arms; k++) {
    const a = ((k + 0.5) / arms) * TAU, o = V(Math.cos(a), 0, Math.sin(a)), s = V(-o.z, 0, o.x), L = R * (0.62 + 0.3 * P.reach);
    const run = (from: Vector3, dir: Vector3, l: number, r: number, deep: number, id: number, on?: Place) => {
      const end = from.clone().addScaledVector(dir, l).add(V(0, l * 0.22, 0)), part = limb({ points: curve([from, from.clone().addScaledVector(dir, l * 0.5).add(V(0, l * 0.3, 0)), end]), rows: 16, sides: 14, r: (u) => r * (1 - 0.45 * u), paint: (_u, _a, _s, p) => { p.pale = 0.45; p.mark = 0.4; } }); if (on) grafted(part, on, { rings: 3, flare: 0.5, blend: 0.3, from: clamp01(r / part.length) }); parts.push(part);
      const own = (u: number) => part.grown?.(u) ?? u;
      const n = deep ? 9 : 12; for (let i = 0; i < n; i++) { const v = 0.25 + (0.75 * (i + 0.5)) / n, f = part.frame(v), q = (U(20 + deep, id * 16 + i) - 0.5) * 2.4, N = V(0, 1, 0).multiplyScalar(Math.cos(q)).addScaledVector(f.side, Math.sin(q)).normalize(); seats.push({ on: { ...flank(part, v, N), u: own(v) }, p: f.point.clone().addScaledVector(N, r * 0.8), n: N, r: R * (0.045 + 0.035 * U(24, id * 16 + i)), phase: id }); }
      if (deep < 1) for (const z of [-1, 1]) run(part.frame(0.5 + 0.12 * z).point, dir.clone().addScaledVector(s, 0.85 * z).normalize(), l * 0.55, r * 0.7, deep + 1, id * 2 + (z > 0 ? 1 : 0) + 8, flank(part, 0.5 + 0.12 * z, dir.clone().addScaledVector(s, 0.85 * z)));
      if (U(26, id) < 0.7) leaves.push({ on: { ...flank(part, 0.95, V(0, 1, 0)), u: own(0.95) }, from: end.clone(), via: end.clone().add(V(0, l * 0.35, 0)), to: end.clone().addScaledVector(dir, l * 0.3).add(V(0, l * (0.3 + 0.4 * P.flare), 0)), r: R * 0.042, dorsal: s });
    };
    run(o.clone().multiplyScalar(R * 0.12).setY(rise), o, L, R * 0.075, 0, k);
  }
  parts.push(blooms(seats, { plump: true, lobes: 4, sides: 20, lift: 1, cut: 0.18, deep: 0, move: (k, p) => { p.fx = 0.02 * Math.cos(k); p.fz = 0.02 * Math.sin(k); p.phase = k; }, paint: (row, _a, _k, p) => { p.tip = row > 2 ? 0.75 : 0.3; p.pale = row > 4 ? 0.8 : 0.2; } }));
  parts[parts.length - 1].sd = () => 1e3;
  parts.push(trails(leaves, { rows: 10, sides: 10, waves: 0.3, swing: 0.08, oval: [0.34, 1.25], r: (q) => (0.45 + 0.75 * Math.sin(Math.PI * 0.5 * clamp01(q * 1.25))) * (1 + 0.1 * Math.sin(q * 40)) * Math.sqrt(1 - 0.97 * ease(0.86, 1, q) ** 2), paint: (q, a, _k, p) => { p.tip = 0.75; p.pale = 0.65 * ease(0.8, 1, q) + 0.35 * bump(Math.cos(a), 0.2); p.thin = 0.6; } }));
  const flaps = lappets(32);
  parts.push(umbrella({ R, H, up: true, sides: 224, lobes: flaps, full: 1, hollow: 0.55, wide: (t, a) => 1 + 0.03 * (flaps.low(a) - 0.6) * ease(0.75, 1, t), low: (t, a) => H * 0.2 * ease(0.86, 1, t) * (flaps.low(a) - 0.6), paint: (t, a, i, p) => { const spoke = line(16, a, 0.35) * ease(0.55, 0.65, t); p.pale = 0.9 * Math.max(spoke * (1 - ease(0.93, 1, t)), bump(t - 0.55, 0.03) * 0.7); p.mark = 0.55 * (i ? 0.6 : 1) * (1 - spoke) * ease(0.35, 0.7, t); p.thin = 0.3; } }));
  return { R, flip: true, tissue: { soft: 'mantle', scale: 0.35, print: 0.1, stain: 0.45, clear: 0.35, relief: 1, rate: 0.9 } };
}

/**
 * How each kind swims (motion/bell.ts): diameter of the living animal (cm), the shelf inside the
 * lip that hydromedusae and box jellies have, how limp its threads are, and whether its arms hang
 * from the middle of the bell. Rowing or jetting follows from the build itself.
 */
const SWIM: Record<Form, { cm: number; velum?: number; limp: number; hub?: boolean }> = {
  crown: { cm: 12, limp: 0.6 }, nettle: { cm: 15, limp: 1 }, box: { cm: 8, velum: 1, limp: 0.9 },
  crystal: { cm: 7, velum: 0.6, limp: 0.9 }, moon: { cm: 14, limp: 0.9 }, egg: { cm: 18, limp: 0.45, hub: true },
  plate: { cm: 8, velum: 0.5, limp: 0.4 }, hat: { cm: 7, velum: 0.6, limp: 0.7 }, upside: { cm: 14, limp: 0.5, hub: true },
};

/**
 * Tells the mesh where on the bell every point hangs from (`centre`) and how far along its organ it
 * is, in bell radii (`g`). The umbrella, the last part, and what lies inside it hang from themselves;
 * the edge of its inner wall is the velum.
 */
function moor(parts: Part[], R: number, H: number, hub = false): void {
  const up = Math.sign(H), tall = Math.abs(H), q = [0, 0, 0, 0], p = [0, 0, 0], e = [0, 0, 0], there = newSample();
  /** What hangs from itself: the umbrella and what lies in it. */
  const still = new Set<Part>();
  // The place of the bell nearest to a point outside it; arms of a rhizostome all go to the middle.
  const seat = (x: number, y: number, z: number, s: SurfaceSample, far: number) => {
    const r = Math.hypot(x, z), most = (hub ? 0.2 : 1) * R, k = r > most ? most / r : 1, low = (hub ? 0.55 : 1) * tall;
    s.cx = x * k; s.cz = z * k; s.cy = -up * Math.min(Math.max(-y * up, -0.1 * tall), low);
    s.g = (Math.hypot(x - s.cx, y - s.cy, z - s.cz) + far) / R;
  };
  parts.forEach((part, i) => {
    const { site, sample } = part;
    part.at!(1, 0, p);
    const outside = Math.abs(p[1]) > tall * 1.02 || Math.hypot(p[0], p[2]) > R * 1.02;
    const skin = i === parts.length - 1;
    const thread = part.hold && (outside || !('frame' in part)), limb = !skin && !part.hold && 'frame' in part;
    if (!thread && !limb) still.add(part);
    const tie = (u: number, a: number, s: SurfaceSample) => {
      const root = part.root?.(u);
      // An organ with a host hangs where its host does, and its foot goes over from the skin of that to the organ.
      if (root) { root.on.host.site!(root.on.u, root.on.a, there); }
      if (thread) { part.hold!(u, q); if (root) { s.cx = there.cx; s.cy = there.cy; s.cz = there.cz; s.g = Math.max(there.g, 0) + q[3] / R; } else seat(q[0], q[1], q[2], s, q[3]); }
      else if (limb) { part.at!(u, 0, p); part.at!(u, Math.PI, e); seat((p[0] + e[0]) / 2, (p[1] + e[1]) / 2, (p[2] + e[2]) / 2, s, 0); }
      else { part.at!(u, a, p); s.cx = p[0]; s.cy = p[1]; s.cz = p[2]; s.g = skin && u > 0.6 ? -bump((u - 0.6) / 0.4 - 0.08, 0.07) * ease(0.6, 0.615, u) : 0; }
      if (root && root.w > 0) {
        const self = still.has(root.on.host); if (self) part.at!(u, a, p); else { p[0] = there.cx; p[1] = there.cy; p[2] = there.cz; }
        s.cx = lerp(s.cx, p[0], root.w); s.cy = lerp(s.cy, p[1], root.w); s.cz = lerp(s.cz, p[2], root.w); s.g = lerp(s.g, there.g, root.w);
      }
    };
    part.ownG = true;
    part.site = (u, a, s) => { site!(u, a, s); tie(u, a, s); };
    part.sample = (u, a, s) => { sample(u, a, s); tie(u, a, s); return s; };
  });
}

const MAKE: Record<Form, (m: Make) => Made> = { crown, nettle, box, crystal, moon, egg, plate, hat, upside };

export function medusa(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 1400 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)], parts: Part[] = [], P = genome.plan;
  const H = (1 + 0.5 * P.size) * (0.5 + 0.5 * P.tall), made = MAKE[form]({ P, U: (i, j) => U(10 + i, j), parts, H }), flip = made.flip ? -1 : 1, { cm, velum, limp, hub } = SWIM[form];
  moor(parts, made.R, H * flip, hub);
  // The name of a seed still follows the draw that once told smooth bells from coated ones.
  const named = unitAt(pk, 5, 0) < 0.4 ? 'medusa (smooth)' : 'medusa';
  return {
    kind: 'bell', mode: made.flip ? 'drift' : 'jet', body: new Body(parts, { origin: V(0, 0, 0), dir: V(0, -flip, 0), length: H * 2 }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false,
    // Young and grown animals of a kind: the small ones beat faster.
    motion: { bell: { radius: made.R, height: H * flip, cm: cm * (0.6 + 0.8 * P.size), velum, limp, swims: !made.flip, seed: pk } },
    family: `${named} ${form}`, oddity: form, tissue: { ...made.tissue, dye: dyed(DYES[form], U(1), [U(2), U(3)], 0.2) },
  };
}
