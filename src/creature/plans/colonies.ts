import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { JET } from '../../motion/organ';
import { sweep } from '../anatomy';
import { Body, type Paint, type Part, type SurfaceSample } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, bare, born, bump, clamp01, curve, drawn, dyed, ease, lerp, limb, nearest, ODD, planted, spot, thicket, tilted, trails, turned, type Dye, type Stem } from './kit';
import { TAU, V, type Oddity } from './shared';
import type { MotionMode, Plan } from './types';

/**
 * Siphonophores and the blue drifters of the surface (docs/FAUNA-NOTES.md, part 7): colonies in
 * which every body has one trade. A man o' war under its crest, a by-the-wind sailor, a blue
 * button, a hula skirt, a red rocket, a glass pine cone, a pair of great bells, a long spiral.
 */
type Form = 'war' | 'sailor' | 'button' | 'skirt' | 'rocket' | 'cone' | 'twin' | 'spiral';
const FORMS: Form[] = ['war', 'sailor', 'button', 'skirt', 'rocket', 'cone', 'twin', 'spiral'];
const GLASS: Dye[] = [
  [[0.9, 0.025, 220], [0.72, 0.19, 40], [0.98, 0.01, 210], [0.68, 0.22, 25], [0.8, 0.14, 45]],
  [[0.9, 0.03, 80], [0.7, 0.18, 350], [0.98, 0.01, 90], [0.84, 0.17, 80], [0.8, 0.14, 350]],
  [[0.86, 0.06, 265], [0.55, 0.18, 290], [0.98, 0.02, 250], [0.82, 0.13, 200], [0.7, 0.16, 285]],
  [[0.9, 0.03, 200], [0.6, 0.12, 215], [0.98, 0.01, 200], [0.86, 0.17, 95], [0.74, 0.12, 210]],
  [[0.84, 0.09, 45], [0.52, 0.19, 28], [0.97, 0.03, 60], [0.9, 0.05, 80], [0.66, 0.2, 30]],
  [[0.84, 0.08, 345], [0.5, 0.18, 345], [0.97, 0.02, 350], [0.8, 0.14, 175], [0.66, 0.19, 350]],
  [[0.9, 0.04, 150], [0.68, 0.14, 155], [0.98, 0.02, 140], [0.78, 0.18, 55], [0.78, 0.13, 145]],
];
const DYES: Record<Form, Dye[]> = {
  war: [
    [[0.7, 0.12, 265], [0.42, 0.19, 275], [0.92, 0.05, 250], [0.68, 0.22, 340], [0.6, 0.19, 300]],
    [[0.76, 0.11, 320], [0.42, 0.17, 285], [0.94, 0.04, 330], [0.68, 0.22, 350], [0.65, 0.2, 335]],
    [[0.78, 0.09, 205], [0.42, 0.14, 245], [0.95, 0.03, 190], [0.6, 0.19, 290], [0.65, 0.14, 215]],
  ],
  sailor: [
    [[0.55, 0.17, 260], [0.34, 0.16, 270], [0.94, 0.03, 220], [0.76, 0.12, 210], [0.55, 0.18, 255]],
    [[0.6, 0.13, 225], [0.36, 0.13, 250], [0.95, 0.03, 100], [0.84, 0.11, 175], [0.6, 0.14, 215]],
    [[0.52, 0.17, 300], [0.32, 0.15, 290], [0.94, 0.03, 310], [0.78, 0.14, 345], [0.55, 0.19, 310]],
    [[0.66, 0.12, 195], [0.4, 0.11, 215], [0.96, 0.03, 180], [0.84, 0.16, 90], [0.62, 0.13, 195]],
    [[0.66, 0.18, 10], [0.4, 0.16, 350], [0.95, 0.04, 40], [0.8, 0.15, 50], [0.62, 0.2, 10]],
  ],
  button: [
    [[0.62, 0.15, 245], [0.36, 0.16, 262], [0.95, 0.05, 95], [0.82, 0.13, 195], [0.6, 0.17, 240]],
    [[0.7, 0.11, 200], [0.4, 0.12, 225], [0.95, 0.06, 90], [0.84, 0.15, 85], [0.66, 0.13, 195]],
    [[0.62, 0.14, 310], [0.36, 0.16, 295], [0.95, 0.04, 70], [0.82, 0.13, 350], [0.6, 0.18, 320]],
    [[0.7, 0.16, 30], [0.42, 0.17, 22], [0.95, 0.05, 80], [0.86, 0.12, 70], [0.66, 0.2, 35]],
    [[0.5, 0.17, 268], [0.28, 0.15, 272], [0.9, 0.05, 220], [0.93, 0.03, 230], [0.5, 0.19, 265]],
  ],
  skirt: GLASS, rocket: GLASS, cone: GLASS, twin: GLASS, spiral: GLASS,
};

interface Make { P: Genome['plan']; U(i: number, j?: number): number; parts: Part[]; twigs: boolean }
interface Made { tissue: Omit<TissueSpec, 'dye'>; mode: MotionMode }
const out = (a: number) => V(Math.cos(a), 0, Math.sin(a));

interface Bell { at: Vector3; dir: Vector3; up: Vector3; r: number; long: number; phase: number; angled: number }
/**
 * The swimming bells of a colony: glass kegs, each with four red canals round a muscular sac. They are as
 * full as the pack allows: where two would meet, both lie flat against the plane between their axes, in
 * proportion to their girth, as the wedge-shaped bells of a real one do. So none can cut into another, and
 * no beat brings them closer, because a beat only narrows. At each beat the sac closes on its water and the
 * rim draws in to a nozzle that bulges with the jet, while the outer wall, which is stiff jelly, gives far
 * less. `phase` is a bell's turn, in radians of the round. Organs go to `inner`.
 * Each hangs from `stem` by a short stalk, through which its canals are fed: it crosses the jelly and opens on
 * the top of the sac. No two are cast in one mould: each bulges to a side of its own and its mouth is cut aslant.
 */
/** Share of the rows of a bell that is its outer wall; the rest is the roll of the mouth and the veil. */
const WALL = 0.64;
/** Where the roll of the mouth takes over from the wall, which by then leans in: the one runs on into the other without an edge. */
const TURN = 0.95;
/** How firmly two bells flatten where they meet: a high number folds an edge there, a low one leaves a cushion. */
const PRESS = 4.5;
function bells(inner: Part[], outer: Part[], pack: Bell[], stem: Part): void {
  const c = V(0, 0, 0), e = V(0, 0, 0), d = V(0, 0, 0), v = V(0, 0, 0);
  for (const b of pack) b.dir.normalize();
  inner.push(thicket(pack.map((b, i) => born(nearest(stem, b.at.clone().addScaledVector(b.dir, b.long * 0.04)), b.r * 0.085, (o, n) => {
    const top = b.at.clone().addScaledVector(b.dir, b.long * 0.27), l = top.distanceTo(o);
    return [top.clone().addScaledVector(b.dir, -l * 0.45).addScaledVector(n, l * 0.1), top];
  }, { phase: i })), {
    rows: 9, sides: 10, tip: 0.2, foot: { flare: 1.3, rise: 1.4, blend: 0.55 }, r: (q) => 0.85 + 0.45 * ease(0.55, 1, q),
    paint: (q, _a, _k, p) => { p.mark = 0.65 - 0.4 * q; p.pale = 0.2 + 0.2 * q; p.thin = 0.45 + 0.5 * q; },
  }));
  for (const [i, b] of pack.entries()) {
    const bulge = TAU * unitAt(ODD, i, 30), much = 0.05 + 0.07 * unitAt(ODD, i, 31), slant = TAU * unitAt(ODD, i, 32), cut = 0.03 + 0.045 * unitAt(ODD, i, 33), twist = 0.5 * unitAt(ODD, i, 34);
    /** What makes this bell itself: a share of its girth, by angle and height. */
    const odd = (a: number, t: number) => 1 + much * Math.cos(a - bulge) * Math.sin(Math.PI * clamp01(t)) + 0.5 * much * Math.cos(2 * a + slant) * t;
    const lip = (a: number, t: number) => cut * Math.cos(a - slant) * ease(0.45, 1, t) + 0.012 * Math.cos(3 * a + bulge) * ease(0.8, 1, t);
    const { at, dir, r, long } = b, x = b.up.clone().addScaledVector(dir, -b.up.dot(dir)).normalize(), z = V(0, 0, 0).crossVectors(dir, x);
    const near = pack.filter((o) => o !== b && o.at.distanceTo(at) < long + o.long + r + o.r);
    /** The girth `g` at a height and an angle, as far as the neighbours leave room for it. */
    const pressed = (g: number, h: number, a: number): number => {
      c.copy(at).addScaledVector(dir, h); e.copy(x).multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a));
      let tight = g ** -PRESS;
      for (const o of near) {
        d.copy(c).sub(o.at); const t = Math.min(Math.max(d.dot(o.dir), 0), o.long * 0.86);
        d.copy(o.at).addScaledVector(o.dir, t).sub(c); const l = d.length(), cos = d.dot(e) / Math.max(l, 1e-6);
        if (cos > 0.05) tight += ((0.97 * l * r) / ((r + o.r) * cos)) ** -PRESS;
      }
      return tight ** (-1 / PRESS);
    };
    const beat = (s: SurfaceSample, p: Paint, narrow: number, shift: number) => {
      v.set(s.px, s.py, s.pz).sub(at); const h = v.dot(dir);
      v.addScaledVector(dir, -h).multiplyScalar(-narrow).addScaledVector(dir, shift * long); p.fx = v.x; p.fy = v.y; p.fz = v.z; p.phase = JET + b.phase / TAU;
    };
    const sac = turned({
      base: at.clone().addScaledVector(dir, long * 0.24), axis: dir, dorsal: b.up, rows: 16, sides: 20,
      ring: (u, a, q) => { q[1] = long * 0.68 * (u + lip(a, u)); q[0] = 0.72 * pressed((r / 0.72) * (0.1 + 0.64 * Math.sin(Math.PI * 0.5 * clamp01(u * 1.3)) ** 0.7) * (1 - 0.24 * ease(0.62, 1, u)) * odd(a, u), long * 0.24 + q[1], a); },
      paint: (u, a, s, p) => { p.mark = 0.9 * Math.max(ease(0.93, 0.99, Math.cos(4 * a)), bump(u - 0.95, 0.06)); p.thin = 0.9; p.pale = 0.12; beat(s, p, 0.12 + 0.3 * Math.sin(Math.PI * clamp01(0.12 + 0.62 * u)), -0.06 * u); },
    });
    const glass = turned({
      base: at, axis: dir, dorsal: b.up, rows: r > 0.35 ? 48 : 30, sides: r > 0.35 ? 56 : 28,
      ring: (u, a, q) => {
        // The wall closes in towards the mouth, turns over in a soft roll and goes back inside as the veil, a thin shelf with a small hole.
        const t = Math.min(u / WALL, 1), k = clamp01((u - WALL) / (1 - WALL)), roll = lerp(TURN, Math.PI, clamp01(k / 0.64)), veil = clamp01((k - 0.64) / 0.36); q[1] = long * (0.96 * t + lip(a, t) - 0.07 * veil) + 0.2 * r * (Math.sin(roll) - Math.sin(TURN));
        // Ridges of jelly, not corners: low, and lost before the mouth. The shoulder closes in a round dome.
        q[0] = pressed(r * (0.3 + 0.75 * Math.sin(Math.PI * clamp01(0.04 + 0.87 * t ** 0.92)) ** 0.8) * (1 + 0.6 * b.angled * Math.cos(4 * a + twist) * (1 - t) ** 0.7 * t ** 0.3) * odd(a, t), long * t, a) * Math.sqrt(1 - (1 - clamp01((t + 0.004) / 0.2)) ** 2) - 0.13 * r * (Math.cos(TURN) - Math.cos(roll)) - 0.11 * r * veil;
      },
      paint: (u, a, s, p) => { const t = clamp01(u / WALL), k = clamp01((u - WALL) / (1 - WALL)); p.thin = 1; p.pale = 0.5 * bump(k - 0.2, 0.3) + 0.25 * b.angled * 5 * ease(0.8, 1, Math.cos(4 * a + twist)) * ease(1, 0.5, t); beat(s, p, 0.05 + 0.15 * t + 0.32 * k, 0.1 * k - 0.05 * t); },
    });
    sac.glass = glass.glass = true; inner.push(sac); outer.push(glass);
  }
}

function war({ P, U, parts }: Make): Made {
  // Physalia: a gas bladder with a pleated crest, blue bodies crowded below it, and a few fishing
  // threads strung with batteries like beads.
  const L = 1.5 + 0.6 * P.size, h = L * (0.24 + 0.1 * P.tall), lean = U(1) < 0.5 ? 1 : -1, sag = 0.3 + 0.4 * U(2), polyps: Stem[] = [], mouths: Stem[] = [], gape: number[] = [], lines: Stem[] = [];
  const spine = curve([V(-L * 0.62, 0.05, 0), V(-L * 0.25, h * 0.35, 0.05 * lean), V(L * 0.2, h * 0.42, 0), V(L * 0.5, h * sag, 0.1 * lean), V(L * 0.72, h * 0.72, 0.16 * lean)], 40);
  const fat = (u: number) => h * (0.28 + 0.95 * Math.sin(Math.PI * clamp01(0.08 + 0.8 * u)) ** 1.1);
  const float = limb({
    points: spine, dorsal: V(0, 1, 0), rows: 90, sides: 60, r: fat,
    // The crest: the top line of the bladder drawn up into a thin pleated wall.
    form: (u, a) => 1 + (0.75 + 0.45 * P.flare) * bump(((a + Math.PI) % TAU) - Math.PI, 0.2) * ease(0.14, 0.34, u) * ease(0.96, 0.74, u) * (0.88 + 0.12 * Math.cos(u * 74)) - 0.05 * bump(((a + Math.PI) % TAU) - Math.PI - 0.55, 0.3),
    paint: (u, a, _s, p) => { const c = Math.cos(a), top = ease(0.75, 1, c) * ease(0.14, 0.34, u) * ease(0.96, 0.74, u); p.thin = 0.85; p.tip = 0.85 * ease(0.9, 1, c) * ease(0.14, 0.34, u) * ease(0.96, 0.74, u) * (0.6 + 0.4 * Math.cos(u * 74)); p.mark = 0.65 * ease(-0.2, -0.95, c) + 0.3 * top * ease(0.3, 1, Math.sin(u * 74)); p.pale = 0.3 * top; },
  });
  const n = 90 + Math.round(60 * P.count);
  for (let i = 0; i < n; i++) {
    const u = 0.12 + 0.55 * U(20, i), s = spot(float, u, Math.PI + (U(21, i) - 0.5) * 1.5), l = h * (0.45 + 0.9 * U(22, i)) * (0.6 + 0.6 * Math.sin(Math.PI * clamp01((u - 0.1) / 0.58))), d = s.n.clone().multiplyScalar(0.6).add(V((U(23, i) - 0.5) * 0.7, -0.8, (U(24, i) - 0.5) * 0.7)).normalize(), b = s.p.clone().addScaledVector(s.n, -0.02), e = b.clone().addScaledVector(d, l); const mouth = i % 4 === 0, r = h * (0.05 + 0.05 * U(25, i));
    // Every fourth feeds: it hangs from the bladder like the others and opens a mouth at its end.
    (mouth ? mouths : polyps).push({ from: b, via: b.clone().addScaledVector(d, l * 0.6).add(V(0, l * 0.12, 0)), to: e, r: mouth ? h * lerp(0.075, 0.105, U(25, i)) : r, phase: i }); if (mouth) gape.push(clamp01(1.6 * U(26, i) - 0.3));
  }
  parts.push(trails(planted(float, polyps), { rows: 9, sides: 8, waves: 0.4, swing: 0.07, tip: 0.5, foot: { rings: 2, flare: 0.8 }, r: (q) => 0.55 + 0.75 * Math.sin(Math.PI * clamp01(0.1 + 0.85 * q)), paint: (q, _a, k, p) => { p.mark = k % 3 ? 0.8 * (1 - 0.5 * q) : 0; p.tip = k % 3 ? 0 : 0.8; p.pale = 0.35 * ease(0.8, 1, q); p.thin = 0.25; } }));
  parts.push(stomach(planted(float, mouths), gape, gape.map((g) => 0.4 + 0.6 * g), 16));
  const t = 7 + Math.round(8 * P.fringe);
  for (let i = 0; i < t; i++) { const s = spot(float, 0.15 + 0.5 * ((i + 0.5) / t), Math.PI + (U(30, i) - 0.5) * 0.8), l = L * (1.1 + 1.5 * P.reach) * (0.5 + 0.7 * U(31, i)), dx = (U(32, i) - 0.5) * 0.5 * l, dz = (U(33, i) - 0.5) * 0.4 * l; lines.push({ from: s.p, via: s.p.clone().add(V(dx, -l * 0.45, dz)), to: s.p.clone().add(V(dx * 0.3, -l, dz * 0.4)), r: h * 0.055 }); }
  parts.push(trails(planted(float, lines), { rows: 136, sides: 8, waves: 3, swing: 0.035, foot: { flare: 1.2, rise: 1.6, blend: 0.03 }, r: (q) => (0.3 + 1.05 * Math.max(0, Math.sin(q * 34 * Math.PI)) ** 0.8) * (1 - 0.5 * q), paint: (q, _a, _k, p) => { p.mark = 0.9; p.tip = 0.25 * Math.abs(Math.sin(q * 34 * Math.PI)); } }));
  parts.push(float);
  return { mode: 'drift', tissue: { soft: 'jelly', scale: 0.6, print: 0, stain: 0.1, clear: 1.05, relief: 0.35, nacre: 0.3, rate: 0.9 } };
}

function sailor({ P, U, parts }: Make): Made {
  // Velella: an oval raft of nested air rings with a stiff sail set across it on the slant.
  const L = 1 + 0.3 * P.size, W = L * (0.55 + 0.2 * P.flare), hem1 = TAU * U(30), hand = U(1) < 0.5 ? 1 : -1, high = L * (0.7 + 0.5 * P.tall), rings = 9 + Math.floor(7 * P.ribs), fringe: Stem[] = [], under: Stem[] = [], mouth: Stem[] = [], ax = V(Math.cos(0.5 * hand), 0, Math.sin(0.5 * hand)), e = (a: number) => (L * W) / Math.hypot(W * Math.cos(a), L * Math.sin(a));
  /** How near a point of the raft is to the foot of the sail: there the skin rises to meet it and the air rings end. */
  const foot = (x: number, z: number) => { const along = (x * ax.x + z * ax.z) / L, aside = (z * ax.x - x * ax.z) / L - 0.12 * hand * (1 - (along / 0.8) ** 2); return Math.exp(-((aside / 0.085) ** 2)) * ease(0.9, 0.74, Math.abs(along)); };
  parts.push(turned({
    base: V(0, 0, 0), axis: V(0, 1, 0), dorsal: V(1, 0, 0), rows: 110, sides: 96, thick: 0.1,
    ring: (u, a, q) => { const top = u > 0.5, t = top ? 2 - 2 * u : 2 * u, k = Math.sin((t * Math.PI) / 2); // The hem is soft skin: it hangs over the edge of the raft and ripples, no two waves alike.
      const hem = ease(0.84, 1, k), wave = Math.sin(7 * a + hem1) + 0.7 * Math.sin(11 * a + 2 * Math.sin(2 * a + hem1));
      q[0] = e(a) * k * (1 + 0.02 * hem * wave + 0.025 * k * Math.cos(3 * a + hem1)); q[1] = (top ? 0.13 : -0.07) * L * Math.sqrt(Math.max(0, 1 - k * k)) + (top ? lerp(0.009 * Math.cos(k * rings * TAU) * ease(0.93, 0.78, k), 0.035 * L, foot(Math.cos(a) * q[0], -Math.sin(a) * q[0])) : 0) + 0.05 * L * k * k * Math.cos(2 * a) - L * hem * (0.05 + 0.014 * wave); },
    paint: (u, a, _s, p) => { const t = u > 0.5 ? 2 - 2 * u : 2 * u, k = Math.sin((t * Math.PI) / 2), ridge = 0.5 + 0.5 * Math.cos(k * rings * TAU); if (u > 0.5) { const inside = ease(0.86, 0.78, k); p.pale = 0.75 * inside * ridge; p.shell = 0.5 * inside; p.mark = 0.75 * (1 - inside) * ease(0.99, 0.9, k) + 0.3 * inside * (1 - ridge); p.tip = 0.6 * ease(0.95, 1, k) + 0.25 * inside * ease(0.9, 1, Math.cos(24 * a + k * 5)); } else p.mark = 0.6; },
  }));
  const peak = 0.44 * (U(31) - 0.5), steep = 1.25 + 0.7 * U(32), full = 0.62 + 0.4 * U(33), bend = (0.07 + 0.08 * U(34)) * (U(35) < 0.5 ? 1 : -1), hem2 = TAU * U(36);
  // The outline of the sail: a peak of its own, a slope on each side, a soft margin that is never quite even.
  const cloth = (u: number) => { const x = 2 * u - 1, v = Math.min(Math.abs(x < peak ? (x - peak) / (1 + peak) : (x - peak) / (1 - peak)), 1); return Math.max(0, 1 - v ** steep) ** full * (0.1 + 0.9 * ease(0, 0.24, 1 - v)) * (1 + (0.035 * Math.sin(u * 19 + hem2) + 0.025 * Math.sin(u * 31 + 2 * hem2)) * (1 - v)); };
  // The sail grows out of the raft all along its foot: the line of the foot lies in the dome, not across it.
  const keel = Array.from({ length: 13 }, (_, i) => { const x = (i / 6 - 1) * 0.8, q = ax.clone().multiplyScalar(L * x).addScaledVector(V(-ax.z, 0, ax.x), 0.12 * L * hand * (1 - (x / 0.8) ** 2)), a = Math.atan2(q.z, q.x), k = Math.min(Math.hypot(q.x, q.z) / e(a), 1); return q.setY(0.13 * L * Math.sqrt(1 - k * k * 0.98) + 0.05 * L * k * k * Math.cos(2 * a) - 0.012 - 0.008 * L); });
  parts.push(drawn(sweep({
    points: curve(keel), dorsal: V(0, 1, 0), rows: 90, sides: 40, balls: 4, radius: () => 0.02 * L,
    // A thin sheet that thickens into its foot, bellied by the wind one way ahead and the other way behind.
    section: (u, a, w) => {
      const c = Math.cos(a), s = Math.sin(a), y = Math.max(c, 0) ** 1.7, h = high * cloth(u), foot = Math.exp(-(h * y) / (0.075 * L)) * Math.min(1, 6 * cloth(u));
      w[0] = c > 0 ? h * y : 0.02 * L * c;
      w[1] = L * (0.013 * Math.tanh(2.6 * s) + 0.075 * s * foot ** 1.4 + 0.02 * s * (1 - y) ** 3) * Math.min(1, 0.25 + 6 * cloth(u)) + (h / high) * L * y * y * (bend * Math.sin(5 * u - 1 + hem2 * 0.2) + 0.02 * Math.sin(u * 17 + hem2) * y);
    },
    paint: (u, _a, s, p) => { const y = clamp01((s.py - 0.13 * L) / high), edge = cloth(u); p.thin = 0.95; p.pale = 0.5 * ease(0.8, 0.98, Math.cos(34 * (u - 0.5 - 0.25 * peak) * (1.25 - y) * 2 + 0.6 * Math.sin(y * 9 + hem2))) + 0.25 * ease(0.75, 1, Math.cos(y * 48 + 2 * Math.sin(u * 7))); p.mark = 0.75 * ease(0.12, 0.02, edge - y) * ease(0.02, 0.1, y); p.tip = 0.4 * p.mark; p.fz = 0.03 * y * y; const root = Math.exp(-Math.max(s.py - 0.12 * L, 0) / (0.09 * L)); p.thin = 0.95 - 0.6 * root; p.pale = lerp(p.pale, 0.62, root); p.shell = 0.45 * root; },
  }), V(0, 0, 0)));
  parts[0].sd = () => 1e3;
  for (let i = 0; i < 120; i++) { const a = (i / 120) * TAU, o = out(a).multiplyScalar(e(a) * (0.86 + 0.09 * U(37, i))), d = out(a), l = L * (0.22 + 0.25 * P.reach) * (0.7 + 0.5 * U(20, i)); fringe.push({ from: o.clone().setY(0.04 * L * Math.cos(2 * a) - 0.09 * L), via: o.clone().addScaledVector(d, l * 0.32).setY(-0.09 * L - l * 0.25), to: o.clone().addScaledVector(d, l * (0.35 + 0.3 * U(38, i))).setY(-0.06 * L - l), r: 0.022 * L * (0.8 + 0.4 * U(39, i)) }); }
  // One great stomach in the middle, small ones round it.
  for (let i = 4; i < 150; i++) { const a = i * 2.4, k = 0.85 * Math.sqrt((i + 0.5) / 150), o = out(a).multiplyScalar(i > 4 ? e(a) * k : 0).setY(-0.05 * L), l = L * (0.12 + 0.18 * U(21, i)) * (i > 4 ? 1 : 2.4); (i > 4 ? under : mouth).push({ from: o, to: o.clone().add(V((U(22, i) - 0.5) * l * 0.6, -l, (U(23, i) - 0.5) * l * 0.6)), r: L * (i > 4 ? 0.024 : 0.075) }); }
  const raft = parts[0]; planted(raft, fringe); planted(raft, under); planted(raft, mouth);
  parts.push(stomach(mouth, [0.6], [0.5], 24), trails(fringe, { rows: 9, sides: 6, waves: 0.6, swing: 0.1, foot: { rings: 2 }, paint: (q, _a, _k, p) => { p.mark = 0.75 * (1 - q); p.tip = 0.6 * q; } }), trails(under, { rows: 6, sides: 6, waves: 0.4, swing: 0.08, tip: 0.4, foot: { rings: 2, flare: 0.7 }, r: (q) => 0.6 + 0.7 * q - 0.7 * ease(0.8, 1, q), paint: (q, _a, _k, p) => { p.mark = 0.4; p.pale = 0.5 * q; } }));
  return { mode: 'drift', tissue: { soft: 'jelly', hard: 'nacre', scale: 0.5, print: 0, stain: 0.15, clear: 1.05, relief: 0.6, nacre: 0.4, rate: 1 } };
}

function button({ P, U, parts }: Make): Made {
  // Porpita: a coin of chitin ringed by rays; each ray carries stalked knobs on both sides.
  const R = 0.42 + 0.45 * U(4), n = 24 + 3 * Math.round(12 * U(3)), rays: Stem[] = [], knobs: Stem[] = [], under: Stem[] = [], host: [ray: number, q: number, a: number][] = [], ribs = 24 + 4 * Math.round(6 * P.ribs), long = 0.35 + 0.95 * P.reach, dome = 0.1 + 0.4 * U(5) ** 2;
  parts.push(turned({
    base: V(0, 0, 0), axis: V(0, 1, 0), rows: 80, sides: ribs * 4, thick: 0.1,
    ring: (u, a, q) => { const top = u > 0.5, t = top ? 2 - 2 * u : 2 * u, k = Math.sin((t * Math.PI) / 2); q[0] = R * k; q[1] = R * (top ? dome : -0.14) * Math.sqrt(1 - k * k * 0.98) * (1 + (top ? 0.12 * Math.cos(ribs * a) * k + 0.08 * Math.cos(k * 40) : 0)); },
    paint: (u, a, _s, p) => { const t = u > 0.5 ? 2 - 2 * u : 2 * u, k = Math.sin((t * Math.PI) / 2); if (u > 0.5) { const inside = ease(0.9, 0.82, k); p.pale = inside * (0.45 + 0.4 * ease(0.2, 0.8, Math.cos(ribs * a)) + 0.2 * Math.cos(k * 40)); p.shell = 0.8 * inside; p.mark = 0.85 * bump(k - 0.93, 0.05) + 0.3 * bump(k, 0.12); p.tip = 0.35 * bump(k - 0.4, 0.05); } else p.mark = 0.55; },
  }));
  for (let i = 0; i < n; i++) {
    const layer = i % 3, a = (i / n) * TAU, o = out(a), s = V(-o.z, 0, o.x), l = long * (1 - 0.22 * layer) * (0.85 + 0.25 * U(20, i)), b = o.clone().multiplyScalar(R * 0.93).setY(-0.02 * layer), lift = (0.25 - 0.32 * layer) * l + 0.2 * l * (U(21, i) - 0.5);
    const r: Stem = { from: b, via: b.clone().addScaledVector(o, l * 0.55).add(V(0, lift, 0)), to: b.clone().addScaledVector(o, l * 0.97).add(V(0, lift * 0.6, 0)), r: R * 0.032, phase: i * 0.9, dorsal: s }; rays.push(r);
    for (let j = 0; j < 8; j++) for (const z of [-1, 0, 1]) host.push([i, 0.3 + 0.7 * (j / 7), Math.atan2(z ? -0.25 : -1, z) + TAU]);
  }
  const move = (i: number, q: number, p: Paint) => { p.fy = 0.07 * long * q * q; p.phase = i * 0.55 - q * 1.5; };
  const spokes = thicket(planted(parts[0], rays), { rows: 14, sides: 8, tip: 0.4, spread: (q) => q, foot: { rings: 2, flare: 1.4, rise: 1.6, blend: 0.2 }, r: (q) => 1.1 - 0.6 * q, paint: (q, _a, i, p) => { p.mark = 0.8 * (1 - 0.6 * q); p.tip = 0.35 * q; move(i, q, p); } });
  // Each knob buds from the skin of its ray: from the ring at its height, on its side.
  for (const [i, q, a] of host) {
    const o = out((i / n) * TAU), s = V(-o.z, 0, o.x), m = R * 0.1 * (0.6 + 0.6 * Math.sin(Math.PI * q)) * (0.8 + 0.4 * U(25, knobs.length)), z = Math.cos(a);
    knobs.push(born({ host: spokes, u: spokes.along!(i, q), a }, R * 0.022 * (0.85 + 0.3 * U(26, knobs.length)), (at) => {
      const d = s.clone().multiplyScalar(Math.abs(z) > 0.5 ? Math.sign(z) : 0).add(V(0, Math.abs(z) > 0.5 ? 0.25 : 1, 0)).addScaledVector(o, 0.2 + 0.35 * U(27, knobs.length)).normalize();
      return [at.clone().addScaledVector(d, m * 0.55), at.clone().addScaledVector(d, m).addScaledVector(o, m * 0.12)];
    }));
  }
  parts.push(spokes);
  parts.push(thicket(knobs, { rows: 7, sides: 8, foot: { rings: 1, flare: 0.8, rise: 1.2, blend: 0.2 }, r: (q) => Math.max(0.36, 1.05 * Math.sqrt(Math.max(0, 1 - ((q - 0.7) / 0.31) ** 2))), paint: (q, _a, k, p) => { p.tip = 0.9 * ease(0.4, 0.7, q); p.mark = 0.3; p.glow = 0.12 * q; move(host[k][0], host[k][1], p); } }));
  const mouth: Stem[] = [];
  for (let i = 0; i < 110; i++) { const a = i * 2.4, k = i && Math.sqrt((i + 0.5) / 110) * 0.8, o = out(a).multiplyScalar(R * k).setY(-0.1 * R), l = R * (0.2 + 0.2 * U(22, i)) * (i ? 1 : 2); (i ? under : mouth).push({ from: o, to: o.clone().add(V((U(23, i) - 0.5) * l * 0.5, -l, (U(24, i) - 0.5) * l * 0.5)), r: R * (i ? 0.04 : 0.14) }); }
  parts.push(stomach(planted(parts[0], mouth), [0.6], [0.5], 24), trails(planted(parts[0], under), { rows: 6, sides: 7, waves: 0.3, swing: 0.08, tip: 0.4, foot: { rings: 2, flare: 0.7 }, r: (q) => 0.7 + 0.5 * q - 0.7 * ease(0.8, 1, q), paint: (q, _a, _k, p) => { p.pale = 0.6 * q; p.mark = 0.35; } }));
  parts[0].sd = () => 1e3; tilted(parts, 0.45 + 0.4 * U(2));
  return { mode: 'drift', tissue: { soft: 'jelly', hard: 'nacre', scale: 0.4, print: 0, stain: 0.2, relief: 0.8, nacre: 0.5, rate: 1.2 } };
}

/** The float of a stemmed colony: a small drop of gas with a dark cap. */
const drop = (parts: Part[], y: number, r: number) => parts.push(turned({ base: V(0, y, 0), axis: V(0, 1, 0), rows: 22, sides: 20, ring: (u, _a, q) => { q[0] = r * Math.sin(Math.PI * clamp01(u * 0.98 + 0.01)) ** 0.6 * (1 - 0.35 * u); q[1] = r * 2.5 * u; }, paint: (u, _a, _s, p) => { p.mark = 0.9 * ease(0.55, 0.9, u); p.pale = 0.6 * (1 - ease(0.5, 0.7, u)); } }));

function skirt({ P, U, parts }: Make): Made {
  // Physophora: two files of bells above a skirt of fat fingers, curls of bait among them.
  const r = 0.2 + 0.05 * P.size, pairs = 2 + Math.floor(5 * U(8)), inner: Part[] = [], outer: Part[] = [], step = r * 1.35, fingers: Stem[] = [], threads: Stem[] = [];
  const n = 9 + Math.round(24 * U(4)), l = r * (1.9 + 3.6 * P.reach), droop = U(3), fat = 0.13 + 0.13 * U(5) * (n < 20 ? 1.4 : 0.8), rings = U(6) < 0.45 ? 2 + Math.floor(4 * U(7)) : 0;
  for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) { const a = ((i + row / 2) / n) * TAU, o = out(a), b = o.clone().multiplyScalar(r * 0.35).setY(-r * (0.3 + 0.3 * row)), L = l * (1 - 0.25 * row) * (0.85 + 0.3 * U(20 + row, i)); fingers.push({ from: b, via: b.clone().addScaledVector(o, L * 0.68).add(V(0, L * (0.3 - 0.4 * droop - 0.15 * row), 0)), to: b.clone().addScaledVector(o, L * (0.95 - 0.35 * droop - 0.12 * row)).add(V(0, L * (0.25 - 1.05 * droop - 0.25 * row), 0)), r: r * fat }); }
  for (let i = 0; i < 26; i++) { const a = U(30, i) * TAU, o = out(a), L = l * (0.6 + 0.9 * U(31, i)), b = o.clone().multiplyScalar(r * 0.3).setY(-r * 0.8), e = b.clone().addScaledVector(o, L * 0.5).add(V(0, -L, 0)); threads.push({ from: b, via: b.clone().addScaledVector(o, L * 0.3).add(V(0, -L * 0.35, 0)), to: e, r: r * 0.034 }); }
  // The bells sit clear above the arch of the fingers.
  let arch = -0.57 * r; for (const f of fingers) for (let q = 0; q <= 1; q += 0.1) { const w = 1 - q, k = (n: 'x' | 'y' | 'z') => w * w * f.from[n] + 2 * w * q * f.via![n] + q * q * f.to[n]; if (Math.hypot(k('x'), k('z')) < 2.3 * r) arch = Math.max(arch, k('y') + 1.2 * f.r); }
  const top = pairs * step + arch + 0.62 * r;
  drop(inner, top + r * 0.6, r * 0.42);
  // The stem is short and swells below the bells: every finger and every thread buds from that base.
  const long = top + 2.05 * r, core = limb({ points: [V(0, top + r, 0), V(0, top / 2, 0), V(0, -1.05 * r, 0)], rows: 54, sides: 28, spread: 'even', r: (u) => { const y = top + r - u * long; return r * (0.13 + 0.09 * ease(top, 0.3 * r, y) + 0.05 * ease(top + 0.55 * r, top + 0.95 * r, y) + 0.018 * Math.sin(y * 7 / r) + 0.18 * ease(0.35 * r, -0.35 * r, y) * Math.sqrt(1 - ease(-0.62 * r, -1.06 * r, y) ** 2)); }, paint: (_u, _a, _s, p) => { p.mark = 0.75; } });
  inner.push(core); planted(core, fingers); planted(core, threads);
  const pack: Bell[] = [];
  for (let i = 0; i < pairs * 2; i++) { const z = i % 2 ? 1 : -1, d = V(z * 0.95, -0.3 + 0.26 * (U(40, i) - 0.5), 0.12 * z + 0.42 * (U(41, i) - 0.5)).normalize(), k = (0.68 + 0.42 * ease(0, 3, Math.floor(i / 2))) * (0.93 + 0.14 * U(42, i)); pack.push({ at: V(z * r * 0.05, top - (i * step) / 2 + 0.16 * step * (U(43, i) - 0.5), 0), dir: d, up: V(0, 1, 0), r: r * 1.02 * k, long: r * 2.1 * k * (0.94 + 0.14 * U(44, i)), phase: i * 0.9, angled: 0.2 }); }
  bells(inner, outer, pack, core);
  parts.push(...inner);
  parts.push(baited(threads));
  // Each finger closes over a length of its own, one in a round tip and the next in a slender one; its colour deepens towards the end without a line.
  const tips = fingers.map((_f, k) => ({ from: 0.5 + 0.22 * unitAt(ODD, k, 40), slim: 0.5 + 0.4 * unitAt(ODD, k, 41), girth: 0.92 + 0.16 * unitAt(ODD, k, 42), dyed: 0.66 + 0.14 * unitAt(ODD, k, 43) }));
  parts.push(trails(fingers, { rows: 17, sides: 14, waves: 0.35, swing: 0.07, tip: 0.5, foot: { flare: 0.8, rise: 1.2, blend: 0.22 }, r: (q, k) => { const c = tips[k]; return c.girth * (0.5 + 0.75 * Math.sin(Math.PI * clamp01(0.08 + 0.72 * q))) * Math.max(1 - clamp01((q - c.from) / (1 - c.from)) ** 2, 0.004) ** c.slim; }, paint: (q, _a, k, p) => { const b = rings ? ease(0, 0.5, Math.sin(q * rings * TAU)) : 0; p.mark = Math.max(0.75 * (1 - 0.7 * q), 0.8 * b); p.pale = 0.45 * bump(q - 0.6, 0.25) * (1 - b); p.tip = 0.8 * ease(tips[k].dyed, 1.02, q); p.thin = 0.25; } }));
  parts.push(...outer);
  return { mode: 'jet', tissue: { soft: 'jelly', scale: 0.5, print: 0, stain: 0.08, clear: 1.35, relief: 0.35, rate: 1.6 } };
}

/** A feeding polyp from its foot to its mouth and back down into its pouch: place along it, and girth. Shut, then open. */
const FLASK: [at: number, shut: number, open: number][] = [
  [0, 0.4, 0.4], [0.1, 0.46, 0.44], [0.22, 0.86, 0.8], [0.34, 1.04, 0.96], [0.47, 0.9, 0.8], [0.6, 1, 0.92], [0.74, 0.84, 0.72], [0.86, 0.58, 0.82],
  [0.95, 0.36, 1.26], [0.985, 0.24, 1.44], [0.975, 0.17, 1.34], [0.88, 0.12, 0.86], [0.74, 0.08, 0.5], [0.62, 0.02, 0.12],
];

/** Feeding polyps, one skin from the foot over the lip and down into the pouch. `gape`: how wide each opens; `age`: how much of its own colour it has. */
const stomach = (stems: Stem[], gape: number[], age: number[], sides: number): Part => thicket(stems, {
  rows: FLASK.length - 1, sides, tip: 0, foot: { rings: 4, flare: 1.15, rise: 1.6, blend: 0.36 },
  r: () => 1, profile: (q, k, out) => { const [at, shut, open] = FLASK[Math.round(q * (FLASK.length - 1))]; out[0] = at; out[1] = lerp(shut, open, gape[k]); },
  // The belly sags to one side; the mouth is slanted, and its lip waves instead of closing a circle.
  form: (q, a, k) => 1 + 0.1 * Math.cos(a - k * 1.9) * bump(q - 0.4, 0.22) + gape[k] * (0.09 * Math.cos(3 * a + k) + 0.08 * Math.cos(2 * a + k * 2.3)) * ease(0.5, 0.68, q) * ease(1, 0.8, q),
  shift: (q, a, k) => ease(0.45, 0.66, q) * ease(1, 0.78, q) * (0.34 * Math.cos(a - k * 1.3) + gape[k] * (0.2 * Math.sin(2 * a + k) + 0.1 * Math.sin(3 * a + k * 2))),
  paint: (q, a, k, p) => { const y = age[k], in_ = ease(0.7, 0.86, q), rim = bump(q - 0.69, 0.06); p.tip = lerp(0.35, 0.92, y) * ease(0.02, 0.4, q) * (1 - 0.5 * in_); p.mark = 0.35 * (1 - ease(0, 0.35, q)) + 0.3 * in_; p.pale = 0.3 * rim + 0.25 * (1 - y) + 0.1 * Math.max(0, Math.cos(6 * a + k)) * ease(0.3, 0.6, q); p.deep = 0.55 * in_ * gape[k]; p.hollow = 0.8 * in_ * gape[k]; p.thin = 0.18 + 0.5 * bump(q - 0.64, 0.12); },
});
/** Fishing threads: the bait is the swollen end of the thread, not a bead held near it. */
const baited = (threads: Stem[]): Part => trails(threads, {
  rows: 52, sides: 6, waves: 1.2, swing: 0.06, foot: { rings: 2, flare: 1.4, rise: 1.6, blend: 0.05 },
  r: (q) => 0.8 + 0.6 * Math.max(0, Math.sin(q * 50)) * ease(0.93, 0.86, q) + 1.2 * Math.exp(-q * 40) + 2.6 * Math.sqrt(Math.max(0, 1 - ((q - 0.955) / 0.045) ** 2)),
  paint: (q, _a, _k, p) => { const b = ease(0.9, 0.94, q); p.mark = 0.75 * (1 - b); p.tip = 0.9 * b; p.glow = 0.35 * b; },
});

/**
 * Bodies along a trailing stem: a stomach, clear leaves over it, a thread with its bait. All bud from the stem
 * itself, near the bells: there they are small, shut and still of the stem's colour, and they grow and take
 * their own as the stem carries them down. Some open wide, some wait shut, now and then one is gone.
 */
function garlands(stem: ReturnType<typeof limb>, n: number, s: number, m: Make, parts: Part[], outer: Part[], from = 0.02): void {
  const { P, U } = m, stomachs: Stem[] = [], leaves: Stem[] = [], threads: Stem[] = [], gape: number[] = [], age: number[] = [], loaf: number[] = [], down = V(0, -1, 0);
  for (let i = 0; i < n; i++) {
    const u = from + (1 - from) * ((i + 0.5 + 0.5 * (U(44, i) - 0.5)) / n), a = i * 2.399 + 0.7 * (U(45, i) - 0.5), old = ease(from - 0.05, from + 0.45 * (1 - from), u), k = s * (0.7 + 0.6 * U(40, i)) * lerp(0.45, 1.08, old), f = stem.frame(u), t = f.tangent;
    const lost = U(46, i) < 0.07 && old > 0.5, wide = lost ? 0 : clamp01(old * (1.75 * U(47, i) - 0.35)), l = k * (lost ? 0.25 : lerp(0.95, 1.35, U(48, i)) * lerp(0.75, 1, old)), aside = V(0, 0, 0).crossVectors(t, down).addScaledVector(t, 0.3).multiplyScalar(U(49, i) - 0.5);
    stomachs.push(born({ host: stem, u, a }, k * lerp(0.2, 0.25, U(41, i)) * (lost ? 0.8 : 1), (o, d) => {
      const e = d.clone().multiplyScalar(0.75).addScaledVector(down, 0.3 + 0.75 * U(48, i)).add(aside).normalize();
      return [o.clone().addScaledVector(d, l * 0.42).addScaledVector(aside, l * 0.35), o.clone().addScaledVector(d, l * 0.3).addScaledVector(e, l * 0.75)];
    }, { phase: i })); gape.push(wide); age.push(old);
    for (const z of [-1, 1]) {
      const v = U(50 + (z > 0 ? 1 : 0), i), size = k * lerp(0.75, 1.2, v), b = a + z * (0.85 + 0.35 * v), w = clamp01(u + (z * 0.12 * (1 - from)) / n);
      leaves.push(born({ host: stem, u: w, a: b }, size * 0.42, (o, d) => {
        const e = d.clone().multiplyScalar(0.8).addScaledVector(t, 0.35 + 0.5 * v).normalize();
        return [o.clone().addScaledVector(e, size * 0.75).addScaledVector(t, -size * 0.12), o.clone().addScaledVector(e, size * 0.95).addScaledVector(t, size * (0.5 + 0.35 * v))];
      }, { dorsal: f.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a)), phase: i })); loaf.push(z * (0.5 + v));
    }
    const L = s * (2 + 3.5 * P.reach) * (0.5 + 0.8 * U(41, i)) * lerp(0.35, 1.05, old), g = V((U(42, i) - 0.5) * 0.8, -1, (U(43, i) - 0.5) * 0.8).normalize();
    threads.push(born({ host: stem, u: clamp01(u + (0.18 * (1 - from)) / n), a: a + 0.5 }, s * 0.035 * lerp(0.6, 1.05, old), (o, d) => {
      g.addScaledVector(d, 0.35).normalize(); return [o.clone().addScaledVector(g, L * 0.5).addScaledVector(d, L * 0.18), o.clone().addScaledVector(g, L)];
    }));
  }
  parts.push(stomach(stomachs, gape, age, n > 40 ? 16 : 22), baited(threads));
  outer.push(thicket(leaves, {
    rows: 15, sides: 16, oval: [0.26, 1], tip: 0, spread: (t) => 0.35 * t + 0.65 * Math.sin((Math.PI / 2) * t), foot: { flare: 0.6, rise: 0.9, blend: 0.13 },
    r: (q) => (0.3 + 0.72 * Math.sin(Math.PI * clamp01(0.92 * q ** 0.85)) ** 1.1 - 0.12 * q) * Math.sqrt(1 - clamp01((q - 0.66) / 0.342) ** 2.4),
    // Lopsided, keeled on the back, with a margin that is never quite the same.
    form: (q, a, k) => 1 + 0.14 * loaf[k] * Math.sin(a) * Math.sin(Math.PI * q) + 0.05 * Math.sin(q * 11 + k) * Math.abs(Math.sin(a)) + 0.5 * bump(a % TAU, 0.35) * Math.sin(Math.PI * q),
    paint: (q, a, _k, p) => { p.thin = 1; p.pale = 0.5 * bump(Math.cos(a), 0.25) * ease(0, 0.3, q) + 0.3 * bump(q - 0.95, 0.06); },
  }));
}

function rocket(m: Make): Made {
  // Marrus: an orange float, a double file of bells, a stem hung with stomachs and threads.
  const { P, U, parts, twigs } = m, r = 0.17 + 0.04 * P.size, pairs = 5 + Math.floor(4 * P.count), step = r * 1.25, top = pairs * step, inner: Part[] = [], outer: Part[] = [], turn = (U(1) - 0.5) * 1.6;
  drop(inner, top + r * 0.5, r * 0.5);
  const pack: Bell[] = [];
  for (let i = 0; i < pairs * 2; i++) { const z = i % 2 ? 0 : Math.PI, j = Math.floor(i / 2), d = out(z + turn * (j / pairs) + 0.4 * (U(41, i) - 0.5)).add(V(0, -0.36 + 0.24 * (U(40, i) - 0.5), 0)).normalize(), k = (0.62 + 0.43 * ease(0, 3, j)) * (0.93 + 0.14 * U(42, i)); pack.push({ at: V(0, top - (i * step) / 2, 0).addScaledVector(d, r * 0.05), dir: d, up: V(0, 1, 0), r: r * 0.98 * k, long: r * 2.3 * k * (0.94 + 0.14 * U(44, i)), phase: i * 0.7, angled: 0.24 }); }
  const L = 0.9 + 2 * P.tall, sw = 0.2 + 0.9 * P.lean, ph = U(2) * TAU, line = (z: number, l: number): Vector3[] => { const p: Vector3[] = []; for (let i = 0; i <= 40; i++) { const t = i / 40; p.push(V(sw * t * Math.sin(ph + t * 4.5) - sw * t * 0 + z * 0.9 * l * t, -L * l * t, sw * t * Math.cos(ph + t * 3.4))); } return p; };
  const stem = limb({ points: [V(0, top + r, 0), V(0, top * 0.5, 0), ...line(0, 1)], rows: 90, sides: 8, r: (u) => r * (0.17 - 0.09 * u), paint: (_u, _a, _s, p) => { p.mark = 0.95; } }); inner.push(stem);
  bells(inner, outer, pack, stem);
  garlands(stem, 22 + Math.round(12 * P.fringe), r * 0.75, m, inner, outer, 0.34);
  if (twigs) for (const z of [-1, 1]) { const b = limb({ points: line(z, 0.72), rows: 60, sides: 8, r: (u) => r * (0.13 - 0.07 * u), paint: (_u, _a, _s, p) => { p.mark = 0.95; } }); inner.push(b); garlands(b, 12, r * 0.65, m, inner, outer, 0.15); }
  parts.push(...inner, ...outer);
  return { mode: 'jet', tissue: { soft: 'jelly', scale: 0.5, print: 0, stain: 0.05, clear: 1.4, relief: 0.3, rate: 1.7 } };
}

function cone(m: Make): Made {
  // Forskalia: hundreds of bells wound in a spiral into a glass pine cone, and a wide skirt.
  const { P, U, parts } = m, n = 38 + Math.round(20 * P.count), R = 0.45 + 0.15 * P.flare, H = 1.3 + 0.7 * P.tall, inner: Part[] = [], outer: Part[] = [];
  drop(inner, H + 0.02, 0.07);
  const core = limb({ points: [V(0, H + 0.05, 0), V(0, 0, 0), V(0.05, -0.2, 0)], rows: 24, sides: 10, r: () => 0.06, paint: (_u, _a, _s, p) => { p.mark = 0.9; } }); inner.push(core);
  const pack: Bell[] = [];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, k = (0.3 + 0.7 * ease(0, 0.6, t)) * (0.88 + 0.22 * U(43, i)), d = out(i * 2.399 + 0.35 * (U(41, i) - 0.5)).add(V(0, 0.55 - 0.9 * t + 0.3 * (U(40, i) - 0.5), 0)).normalize(), l = R * k; pack.push({ at: V(0, H * (1 - t), 0).addScaledVector(d, l * 0.35), dir: d, up: V(0, 1, 0), r: l * 0.3, long: l * 0.95, phase: t * 9, angled: 0.3 }); }
  bells(inner, outer, pack, core);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + U(1), o = out(a), s = V(-o.z, 0, o.x), L = 0.8 + 0.7 * P.reach, b = limb({ points: curve([V(0, -0.05, 0), o.clone().multiplyScalar(L * 0.4).setY(-L * 0.3), o.clone().multiplyScalar(L * 0.55).addScaledVector(s, L * 0.3).setY(-L * 0.8), o.clone().multiplyScalar(L * 0.4).addScaledVector(s, L * 0.55).setY(-L * 1.3)]), rows: 34, sides: 8, close: 'end', r: (u) => 0.03 - 0.015 * u + 0.028 * Math.exp(-u * 26), paint: (_u, _a, _s, p) => { p.mark = 0.9; } }); inner.push(b); garlands(b, 9, 0.13, { ...m, U: (i, j = 0) => U(i, j + k * 40) }, inner, outer, 0.1); }
  parts.push(...inner, ...outer);
  return { mode: 'jet', tissue: { soft: 'jelly', scale: 0.5, print: 0, stain: 0.05, clear: 1.5, relief: 0.3, rate: 1.5 } };
}

function twin(m: Make): Made {
  // Praya, Hippopodius: two great bells back to back tow a long curtain of small lives.
  const { P, U, parts } = m, r = 0.42 + 0.14 * P.size, inner: Part[] = [], outer: Part[] = [], face = U(1) * TAU, spread = 0.3 + 0.5 * U(2), D = out(face);
  const pack = [-1, 1].map((z) => ({ at: D.clone().multiplyScalar(z * r * 0.62).setY(z > 0 ? r * 0.25 : 0), dir: D.clone().multiplyScalar(z * spread).add(V(0, -1, 0)).normalize().multiplyScalar(-1), up: D, r: r * (z > 0 ? 1 : 0.82), long: r * (z > 0 ? 2.5 : 2), phase: z > 0 ? 0 : 1.6, angled: 0.05 }));
  const L = 1.8 + 1.3 * P.tall, w = 0.5 + 0.5 * P.lean, pts: Vector3[] = [V(0, r * 0.7, 0)]; for (let i = 0; i <= 60; i++) { const t = i / 60; pts.push(V(w * t * Math.sin(t * 7 + face), -L * t, w * t * Math.cos(t * 5.5 + face))); }
  const stem = limb({ points: pts, rows: 110, sides: 12, r: (u) => 0.035 - 0.015 * u, paint: (_u, _a, _s, p) => { p.mark = 0.9; } }); inner.push(stem);
  bells(inner, outer, pack, stem);
  garlands(stem, 34 + Math.round(16 * P.fringe), 0.17, m, inner, outer, 0.1);
  parts.push(...inner, ...outer);
  return { mode: 'jet', tissue: { soft: 'jelly', scale: 0.7, print: 0, stain: 0.04, clear: 1.6, relief: 0.25, rate: 1.3 } };
}

function spiral(m: Make): Made {
  // Apolemia at rest: metres of stem laid in a flat coil or a tall screw in open water, a
  // curtain of threads hanging from every turn.
  const { P, U, parts } = m, screw = U(3) < 0.5, turns = screw ? 3 + 2 * P.whorl : 2 + 1.6 * P.whorl, tilt = screw ? 0.15 + 0.35 * U(1) : 0.55 + 0.75 * U(1), deep = screw ? 1.6 + 0.9 * P.tall : 0.25 * U(4), core = screw ? 0.45 + 0.4 * U(5) : 0.12 + 0.2 * U(5), hand = U(2) < 0.5 ? 1 : -1, R = 1.35, pts: Vector3[] = [], inner: Part[] = [], outer: Part[] = [], hair: Stem[] = [], plumes: Stem[] = [];
  for (let i = 0; i <= 160; i++) { const t = i / 160, a = hand * turns * TAU * t + 1, q = R * (screw ? 0.7 * (core + (1 - core) * (U(6) < 0.35 ? Math.sin(Math.PI * (0.12 + 0.76 * t)) : U(6) < 0.7 ? t : 1 - t)) : core + (1 - core) * t); pts.push(V(q * Math.cos(a), deep * (t - 0.5), q * Math.sin(a)).applyAxisAngle(V(1, 0, 0), tilt)); }
  const stem = limb({ points: pts, rows: 200, sides: 8, r: (u) => 0.035 + 0.01 * Math.sin(u * 200), paint: (_u, _a, _s, p) => { p.mark = 0.85; p.pale = 0.2; } }), n = 620; inner.push(stem);
  for (let i = 0; i < n; i++) { const f = stem.frame((i + 0.5) / n), a = i * 2.4, d = f.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a)); const on = { host: stem, u: (i + 0.5) / n, a }; if (i % 2) { const l = 0.1 + 0.05 * U(20, i); plumes.push({ on, from: f.point, to: f.point.clone().addScaledVector(d, l).add(V(0, -0.02, 0)), r: 0.02 }); } else { const l = (screw ? 0.12 + 0.25 * P.reach : 0.2 + 0.7 * P.reach) * (0.4 + U(21, i)); hair.push({ on, from: f.point, via: f.point.clone().addScaledVector(d, 0.08).add(V(0, -l * 0.5, 0)), to: f.point.clone().addScaledVector(d, 0.05).add(V(0, -l, 0)), r: 0.007 }); } }
  parts.push(...inner, thicket(plumes, { rows: 6, sides: 7, tip: 0.5, foot: { rings: 1, flare: 0.8, rise: 0.9, blend: 0.3 }, r: (q) => 0.5 + 0.7 * Math.sin(Math.PI * q) - 0.3 * q, paint: (q, _a, k, p) => { p.pale = 0.6; p.tip = k % 5 ? 0.15 : 0.9; p.thin = 0.4; p.mark = 0.2 * (1 - q); } }), trails(hair, { rows: 9, sides: 4, waves: 0.9, swing: 0.09, foot: { rings: 1, flare: 1.2, rise: 1.5, blend: 0.1 }, paint: (q, _a, _k, p) => { p.pale = 0.6; p.tip = 0.5 * q; p.thin = 0.5; } }));
  const head = pts[160], dir = pts[160].clone().sub(pts[157]).normalize();
  const pack: Bell[] = [];
  for (let i = 0; i < 10; i++) { const a = i * 2.4, e = V(0, 1, 0).cross(dir).normalize(), g = dir.clone().cross(e), d = e.multiplyScalar(Math.cos(a)).addScaledVector(g, Math.sin(a)).addScaledVector(dir, 0.35).normalize(), k = 1 - 0.05 * i; pack.push({ at: head.clone().addScaledVector(dir, 0.045 * i), dir: d, up: dir, r: 0.075 * k, long: 0.2 * k, phase: i, angled: 0.2 }); }
  // The stem goes on through the bells it carries, to a round end.
  const mast = limb({ points: [pts[157], head, head.clone().addScaledVector(dir, 0.2), head.clone().addScaledVector(dir, 0.46)], rows: 16, sides: 10, r: (u) => 0.035 - 0.012 * u, paint: (_u, _a, _s, p) => { p.mark = 0.85; p.pale = 0.2; } }); inner.push(mast);
  bells(inner, outer, pack, mast);
  parts.push(...inner.slice(1), ...outer);
  return { mode: 'drift', tissue: { soft: 'jelly', scale: 0.4, print: 0, stain: 0.1, clear: 0.9, relief: 0.4, rate: 1 } };
}

const MAKE: Record<Form, (m: Make) => Made> = { war, sailor, button, skirt, rocket, cone, twin, spiral };

export function siphonophore(genome: Genome, pk: number, oddity: Oddity): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 1600 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)], parts: Part[] = [], twigs = oddity === 'branching';
  const made = MAKE[form]({ P: genome.plan, U: (i, j) => U(10 + i, j), parts, twigs });
  return {
    kind: 'drifter', mode: made.mode, body: new Body(parts, { origin: V(0, 1, 0), dir: V(0, -1, 0), length: 3 }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false,
    // The name of a branched colony is older than its new forms, and stays.
    family: `${twigs ? 'siphonophore (branched)' : 'siphonophore'} ${form}`, oddity: form, tissue: { ...made.tissue, dye: dyed(DYES[form], U(1), [U(2), U(3)], 0.2) },
  };
}
