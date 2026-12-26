import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { Body, type Paint, type Part, type SurfaceSample } from '../parts';
import type { ArmsSpec } from '../../motion/arms';
import type { TissueSpec } from '../tissue';
import type { Den } from '../../motion/den';
import { BARE, bare, bump, clamp01, denned, dyed, ease, housed, held, lerp, loose, oared, ODD, planted, rooted, thicket, tilted, turned, waver, type Dye, type Place, type Stem } from './kit';
import { alone, colony, type Grow, type Settle } from './reef';
import { TAU, V } from './shared';
import type { Plan } from './types';

/**
 * Actinia (docs/FAUNA-NOTES.md, part 7): a plumose anemone with a folded disc, a bubble tip, a
 * tube anemone in its felt, a dahlia, a carpet, a flytrap of the deep, jewels, a pompom that rolls.
 */
type Form = 'plumose' | 'bubble' | 'felt' | 'dahlia' | 'carpet' | 'flytrap' | 'jewel' | 'pompom';
const FORMS: Form[] = ['plumose', 'bubble', 'felt', 'dahlia', 'carpet', 'flytrap', 'jewel', 'pompom'];
const DYES: Record<Form, Dye[]> = {
  plumose: [
    [[0.93, 0.02, 80], [0.8, 0.06, 65], [0.99, 0.005, 90], [0.95, 0.03, 70], [0.85, 0.09, 60]],
    [[0.72, 0.15, 50], [0.52, 0.15, 40], [0.96, 0.04, 70], [0.86, 0.11, 60], [0.68, 0.18, 45]],
    [[0.55, 0.07, 45], [0.38, 0.06, 40], [0.94, 0.02, 80], [0.8, 0.05, 70], [0.55, 0.12, 40]],
  ],
  bubble: [
    [[0.62, 0.1, 100], [0.45, 0.09, 80], [0.95, 0.03, 110], [0.7, 0.2, 350], [0.6, 0.14, 120]],
    [[0.6, 0.2, 20], [0.42, 0.16, 15], [0.95, 0.04, 40], [0.78, 0.17, 45], [0.6, 0.21, 20]],
    [[0.62, 0.13, 155], [0.42, 0.1, 150], [0.95, 0.04, 140], [0.68, 0.18, 300], [0.6, 0.17, 150]],
  ],
  felt: [
    [[0.5, 0.06, 60], [0.35, 0.05, 50], [0.93, 0.02, 90], [0.68, 0.17, 310], [0.55, 0.15, 305]],
    [[0.46, 0.04, 290], [0.3, 0.04, 285], [0.95, 0.01, 250], [0.82, 0.17, 125], [0.6, 0.15, 135]],
    [[0.52, 0.05, 40], [0.34, 0.05, 30], [0.95, 0.02, 70], [0.8, 0.15, 65], [0.62, 0.18, 45]],
  ],
  dahlia: [
    [[0.55, 0.19, 24], [0.4, 0.15, 135], [0.96, 0.03, 50], [0.7, 0.18, 15], [0.58, 0.21, 22]],
    [[0.66, 0.11, 120], [0.55, 0.2, 20], [0.96, 0.03, 110], [0.75, 0.13, 350], [0.6, 0.15, 90]],
    [[0.6, 0.14, 300], [0.4, 0.15, 295], [0.97, 0.02, 310], [0.84, 0.09, 330], [0.58, 0.18, 310]],
  ],
  carpet: [
    [[0.6, 0.12, 230], [0.42, 0.13, 255], [0.95, 0.03, 200], [0.76, 0.15, 180], [0.55, 0.14, 230]],
    [[0.7, 0.15, 125], [0.5, 0.13, 135], [0.96, 0.06, 115], [0.84, 0.18, 115], [0.65, 0.17, 125]],
    [[0.62, 0.17, 335], [0.42, 0.16, 320], [0.95, 0.03, 340], [0.8, 0.14, 350], [0.6, 0.19, 335]],
  ],
  flytrap: [
    [[0.66, 0.13, 35], [0.45, 0.14, 25], [0.95, 0.04, 50], [0.82, 0.12, 50], [0.62, 0.18, 30]],
    [[0.84, 0.05, 60], [0.62, 0.11, 35], [0.97, 0.02, 70], [0.72, 0.15, 25], [0.72, 0.15, 35]],
    [[0.55, 0.12, 320], [0.36, 0.12, 310], [0.94, 0.03, 330], [0.76, 0.14, 345], [0.55, 0.17, 325]],
  ],
  jewel: [
    [[0.66, 0.22, 350], [0.46, 0.18, 340], [0.97, 0.02, 0], [0.96, 0.03, 60], [0.65, 0.24, 350]],
    [[0.7, 0.19, 45], [0.52, 0.17, 35], [0.97, 0.03, 70], [0.92, 0.09, 85], [0.68, 0.2, 45]],
    [[0.74, 0.18, 145], [0.5, 0.15, 150], [0.97, 0.03, 130], [0.7, 0.2, 340], [0.68, 0.19, 145]],
    [[0.6, 0.17, 290], [0.42, 0.17, 285], [0.96, 0.02, 300], [0.82, 0.13, 190], [0.6, 0.2, 295]],
  ],
  pompom: [
    [[0.76, 0.1, 10], [0.55, 0.14, 5], [0.97, 0.02, 20], [0.7, 0.17, 5], [0.7, 0.16, 10]],
    [[0.82, 0.09, 70], [0.6, 0.13, 50], [0.97, 0.03, 80], [0.72, 0.18, 45], [0.74, 0.16, 60]],
    [[0.7, 0.08, 255], [0.48, 0.12, 270], [0.96, 0.02, 240], [0.64, 0.17, 290], [0.62, 0.14, 265]],
  ],
};

type Make = Grow;
type Made = Omit<TissueSpec, 'dye'> & { arms?: Omit<ArmsSpec, 'seed'> };
const out = (a: number) => V(Math.cos(a), 0, Math.sin(a));

interface Column {
  base?: Vector3; H: number;
  /** Radii of foot, waist and disc. */
  foot: number; waist: number; disc: number;
  /** The oral disc: height of its surface above the margin at t (1 margin, 0 mouth), folds. */
  dish?(t: number, a: number): number; fold?(t: number, a: number): number;
  skin(h: number, a: number, p: Paint): void; face(t: number, a: number, p: Paint): void;
  relief?(h: number, a: number): number; collar?: number; rows?: number; sides?: number; bow?: number; spread?: number;
  /** Depth of a round sole, for one that lets go of the rock: its foot closes like a purse. */
  sole?: number;
}
/** What closes at a touch: everything from the column on, round the middle of the disc. */
const CLOSING = new WeakMap<Part[], { from: number; home: Den }>();
/** How much of the column a closed foot takes. */
const SOLE = 0.34;
/** Foot, column and oral disc in one skin, with the lips and throat in the middle. */
function column(parts: Part[], o: Column) {
  const b = o.base ?? V(0, -0.04, 0), bow = o.bow ?? 0, bend = (y: number) => bow * (y < o.H ? (y / o.H) ** 2 : 1 + 0.35 * (1 - Math.exp((-2 / 0.35) * (y / o.H - 1)))); // above the disc it levels off, or what stands there is sheared into a long point
  const at = (t: number, a: number, q: number[]) => { q[0] = o.disc * t * (1 + (o.fold?.(t, a) ?? 0)); q[1] = o.H + (o.dish?.(t, a) ?? 0) * 1; };
  const part = turned({
    base: b, axis: V(0, 1, 0), dorsal: V(1, 0, 0), rows: o.rows ?? 110, sides: o.sides ?? 120, thick: o.waist,
    ring: (u, a, q) => {
      if (u < 0.55) {
        const h = u / 0.55, top = ease(o.spread ?? 0.8, 1, h); at(1, a, q); const rim = q[0], y = q[1];
        q[0] = lerp(lerp(o.waist, o.foot, (1 - ease(0, 0.2, h)) ** 1.5), rim, top ** 1.4) * (1 + (o.relief?.(h, a) ?? 0) * (1 - top)) + (o.collar ?? 0) * bump(h - (o.spread ?? 0.8), 0.025); q[1] = y * h;
        if (o.sole && h < SOLE) {
          // A ball that draws in under itself to a pucker, with folds that run to it and are not all as deep.
          const k = 1 - h / SOLE, fold = (0.6 * Math.cos(11 * a) + 0.4 * Math.cos(17 * a + 1.3)) * bump(k - 0.72, 0.26);
          q[0] = q[0] * Math.cos((Math.PI / 2) * k) ** 0.8 * (1 + 0.1 * fold); q[1] = y * SOLE - (y * SOLE + o.sole) * Math.sin((Math.PI / 2) * k) + o.sole * (0.55 * bump(1 - k, 0.17) + 0.08 * fold);
        }
      } else {
        const t = 1 - (u - 0.55) / 0.45, lip = 0.16; at(Math.max(t, lip * 0.6), a, q);
        if (t < lip * 1.6) { const k = 1 - t / (lip * 1.6); q[0] = o.disc * t * (1 + 0.12 * Math.cos(2 * a)); q[1] += o.disc * (0.1 * Math.sin(Math.PI * clamp01(k * 1.5)) * (1 + 0.15 * Math.cos(14 * a)) - 0.3 * ease(0.6, 1, k)); }
        else q[1] += 0.02 * o.disc * Math.sin(Math.PI * clamp01((1 - t) * 14)) * (t > 0.92 ? 1 : 0);
      }
    },
    paint: (u, a, _s, p) => { if (u < 0.55) o.skin(u / 0.55, a, p); else { const t = 1 - (u - 0.55) / 0.45; o.face(t, a, p); p.deep = Math.max(p.deep, 0.85 * (1 - ease(0.03, 0.09, t))); p.hollow = Math.max(p.hollow, 1 - ease(0.02, 0.1, t)); } },
  });
  if (bow) { const own = part.at!, site = part.site!, sample = part.sample; part.at = (u, a, x) => { own(u, a, x); x[0] += bend(x[1] - b.y); }; part.site = (u, a, s) => { site(u, a, s); s.cx += bend(s.cy - b.y); }; part.sample = (u, a, s) => { sample(u, a, s); s.px += bend(s.py - b.y); s.cx += bend(s.cy - b.y); return s; }; }
  CLOSING.set(parts, { from: parts.length, home: { at: b.clone().add(V(bow, o.H, 0)), dir: V(0, 1, 0), bore: o.disc * 0.95, deep: 8 * Math.min(o.disc * 0.36, o.H * 0.3) } });
  parts.push(part);
  const q = [0, 0];
  /** A place on the disc, which way is up there, and the skin a tentacle is born from. */
  return Object.assign((t: number, a: number) => { at(t, a, q); const [r, y] = q; at(Math.min(t + 0.03, 1), a, q); const slope = (q[1] - y) / Math.max(q[0] - r, 1e-3), o2 = out(-a); return { p: V(r * Math.cos(a), y, -r * Math.sin(a)).add(b).add(V(bend(y), 0, 0)), n: o2.clone().multiplyScalar(-slope).add(V(0, 1, 0)).normalize(), o: o2, on: { host: part, u: 0.55 + 0.45 * (1 - t), a } }; }, { skin: part });
}
/** Every tentacle knows its root, so that it can draw in at a touch (motion/sway.ts, `fold`). */
function drawn(part: Part): Part {
  const { site, sample } = part, q = [0, 0, 0, 0, 0];
  const tie = (u: number, s: SurfaceSample) => { part.hold!(u, q); s.cx = q[0]; s.cy = q[1]; s.cz = q[2]; s.g = -0.01 - q[3]; };
  part.ownG = true;
  part.site = (u, a, s) => { site!(u, a, s); tie(u, s); };
  part.sample = (u, a, s) => { sample(u, a, s); tie(u, s); return s; };
  return part;
}
/** Tentacles: they sway in a slow wave that crosses the crown, tips most. Each grows out of the disc, and none is as thick as the next. */
const crown = (stems: Stem[], o: { fillet?: number; sink?: number; rows?: number; sides?: number; swing?: number; r(q: number, k: number): number; paint(q: number, a: number, k: number, p: Paint): void }): Part => drawn(thicket(stems.map((s, k) => ({ path: waver(k, s.from.distanceTo(s.to), 1.5), ...s, r: s.r * (0.86 + 0.28 * unitAt(ODD, k, 40)) })), {
  rows: o.rows ?? 11, sides: o.sides ?? 8, r: o.r, foot: { rings: o.fillet ?? 2, flare: 0.75, rise: 1, blend: 0.16, sink: o.sink ?? 0.4 },
  paint: (q, a, k, p) => { const s = stems[k], l = s.from.distanceTo(s.to) * (o.swing ?? 0.13) * q ** 1.5; p.fx = l * 0.8; p.fz = l * 0.6; p.fy = l * 0.25; p.phase = s.from.x * 1.9 + s.from.z * 1.3 - q * 1.1 + (k % 5) * 0.12; o.paint(q, a, k, p); },
}));
const arch = (s: { p: Vector3; n: Vector3; o: Vector3; on: Place }, l: number, lean: number, r: number, droop = 0, phase?: number): Stem => { const d = s.n.clone().addScaledVector(s.o, lean).normalize(); return { on: s.on, from: s.p.clone().addScaledVector(d, -r), via: s.p.clone().addScaledVector(d, l * 0.6), to: s.p.clone().addScaledVector(d, l * 0.85).addScaledVector(s.o, l * (0.25 * lean + droop)).add(V(0, l * (0.12 - droop), 0)), r, phase }; };

function plumose(m: Make): Made {
  // Metridium: a smooth pillar, a collar, and a disc so folded that the fine tentacles make a cloud.
  const { P, U, parts } = m, H = 1.1 + 1 * P.tall, W = 0.26 + 0.1 * P.size, D = 0.72 + 0.28 * P.flare, lobes = 4 + Math.floor(3 * P.count), ph = U(2) * TAU, stems: Stem[] = [];
  const at = column(parts, {
    H, foot: W * 1.6, waist: W, disc: D, collar: 0.05, spread: 0.76, bow: (U(10) - 0.5) * 0.5, sides: 180,
    fold: (t, a) => 0.3 * Math.cos(lobes * a + ph) * t ** 2 + 0.09 * Math.cos((2 * lobes + 1) * a) * t ** 3, dish: (t, a) => -0.12 * D * t * t + 0.22 * D * Math.sin(lobes * a + ph + 0.8) * t ** 2.5,
    relief: (h, a) => 0.02 * Math.cos(24 * a) + 0.012 * Math.sin(h * 90 + 2 * Math.sin(4 * a)), skin: (h, a, p) => { p.mark = 0.35 * (1 - h) + 0.2 * ease(0.4, 1, Math.cos(24 * a)); p.pale = 0.3 * bump(h - 0.76, 0.03); p.thin = 0.3; }, face: (t, a, p) => { p.pale = 0.45 * ease(0.8, 1, Math.cos(24 * a)); p.mark = 0.4 * ease(0.2, 0.5, t); p.hollow = 0.3 * ease(0.3, 0.6, t); p.tip = 0.7 * (1 - ease(0.14, 0.26, t)); p.thin = 0.55; },
  });
  const n = Math.round(900 * m.D ** 0.8); for (let i = 0; i < n; i++) { const t = 0.42 + 0.58 * Math.sqrt((i + 0.5) / n), a = i * 2.39996, l = D * (0.2 + 0.16 * P.reach) * (1.25 - 0.5 * t) * (0.6 + 0.7 * U(20, i)); stems.push(arch(at(t, a), l, 0.25 + 0.7 * t, D * 0.011 * m.D ** -0.3, 0.12 * U(20, i))); }
  parts.push(crown(stems, { fillet: 1, sink: 0.24, rows: 7, sides: 5, r: (q) => 1.3 - 1.05 * q, paint: (q, _a, _k, p) => { p.pale = 0.2 + 0.45 * q; p.tip = 0.35; p.thin = 0.7 + 0.3 * q; } })); rooted(parts, 0.15, H, 0.8);
  return { soft: 'mantle', scale: 0.4, print: 0.03, stain: 0.25, relief: 0.6, rate: 0.7 };
}

function bubble(m: Make): Made {
  // Entacmaea: every tentacle blown up below its tip, like a crowd of light bulbs.
  const { P, U, parts } = m, H = 0.5 + 0.5 * P.tall, D = 0.62 + 0.2 * P.flare, n = Math.round((84 + 60 * P.count) * m.D ** 0.6), blow = 0.6 + 0.9 * U(2), stems: Stem[] = [], big: number[] = [];
  const at = column(parts, { H, foot: 0.4, waist: 0.3, disc: D, spread: 0.45, dish: (t, a) => 0.08 * D * Math.sin(3 * a) * t * t, relief: (h, a) => 0.025 * Math.sin(20 * h + 3 * Math.sin(2 * a)), skin: (h, a, p) => { p.mark = 0.5 * (1 - h); p.pale = 0.6 * ease(0.85, 0.97, Math.sin(19 * a) * Math.sin(30 * h)); }, face: (t, a, p) => { p.mark = 0.45; p.pale = 0.6 * ease(0.86, 1, Math.cos(24 * a)) * t; p.tip = 0.6 * (1 - ease(0.12, 0.24, t)); } });
  for (let i = 0; i < n; i++) { const t = 0.3 + 0.64 * Math.sqrt((i + 0.5) / n), l = D * (0.65 + 0.6 * P.reach) * (0.75 + 0.5 * U(20, i)); stems.push(arch(at(t, i * 2.39996), l, 0.2 + 1.1 * t * t, D * 0.052 * m.D ** -0.2, 0.12 * t)); big.push(blow * (0.5 + 0.8 * U(21, i))); }
  parts.push(crown(stems, { rows: 16, sides: 11, swing: 0.1, r: (q, k) => (1 + big[k] * bump(q - 0.76, 0.17)) * Math.sqrt(Math.max(0.03, 1 - ease(0.88, 1, q) ** 2)), paint: (q, _a, _k, p) => { p.pale = 0.65 * bump(q - 0.72, 0.09); p.tip = 0.95 * ease(0.86, 0.95, q); p.mark = 0.35 * (1 - q); p.thin = 0.4 + 0.3 * bump(q - 0.76, 0.2); } })); rooted(parts, 0.15, H + D, 0.85);
  return { soft: 'mantle', scale: 0.35, print: 0.03, stain: 0.25, relief: 0.6, rate: 0.7 };
}

function felt(m: Make): Made {
  // Cerianthus: a sleeve of felt and sand, long whips outside, a brush of short ones at the mouth.
  const { P, U, parts } = m, H = 0.9 + 0.9 * P.tall, D = 0.34 + 0.12 * P.flare, outer: Stem[] = [], inner: Stem[] = [], fluff: Stem[] = [];
  parts.push(turned({ base: V(0, -0.1, 0), axis: V(0, 1, 0), rows: 70, sides: 54, thick: 0.2, ring: (u, a, q) => { const t = Math.min(u / 0.9, 1), k = clamp01((u - 0.9) / 0.1); q[0] = D * (0.95 - 0.1 * t + 0.07 * Math.sin(t * 17 + 2 * Math.sin(2 * a)) + 0.05 * Math.sin(5 * a + t * 9) + 0.12 * ease(0.92, 1, t) * Math.sin(4 * a) ** 2) * (1 - 0.2 * k); q[1] = H * (0.86 * t - 0.12 * k) + 0.05 * Math.sin(3 * a) * t ** 5; }, paint: (u, a, _s, p) => { const g = Math.sin(23 * a + 40 * u) * Math.sin(61 * u - 9 * a); p.mark = 0.6 * ease(0, 0.6, Math.sin(u * 17 + 2 * Math.sin(2 * a))); p.pale = 0.7 * ease(0.75, 0.95, g); p.hollow = ease(0.9, 1, u); p.deep = 0.6 * ease(0.93, 1, u); } }));
  for (let i = 0; i < 260 * m.D; i++) { const a = U(20, i) * TAU, y = 0.1 + 0.8 * H * U(21, i), o = out(a); fluff.push({ from: o.clone().multiplyScalar(D * 0.86).setY(y), to: o.clone().multiplyScalar(D * (1.06 + 0.14 * U(22, i))).setY(y - 0.05), r: 0.008 }); }
  parts.push(thicket(planted(parts[0], fluff), { rows: 2, sides: 4, foot: { rings: 1 }, r: (q) => 1.2 - 0.8 * q, paint: (_q, _a, k, p) => { p.pale = k % 3 ? 0.1 : 0.8; p.mark = 0.4; } }));
  const at = column(parts, { base: V(0, 0.15, 0), H: H, foot: D * 0.62, waist: D * 0.66, disc: D, spread: 0.7, dish: (t) => 0.14 * D * t, skin: (h, _a, p) => { p.tip = 0.6 * ease(0.5, 1, h); }, face: (t, a, p) => { p.tip = 0.6; p.pale = 0.6 * ease(0.8, 1, Math.cos(30 * a)); p.mark = 0.4 * (1 - t); } });
  const n = 6 * Math.round((8 + 6 * P.fringe) * m.D ** 0.4), bands = U(3) < 0.5 ? 7 + Math.floor(7 * U(4)) : 0, L = 0.8 + 0.9 * P.reach, droop = 0.05 + 0.5 * P.lean;
  for (let i = 0; i < n; i++) { const row = i % 3; outer.push(arch(at(0.97 - 0.08 * row, (i / n) * TAU), L * (1 - 0.15 * row) * (0.85 + 0.3 * U(23, i)), 0.9 - 0.25 * row, D * 0.05, droop * (1 - 0.3 * row))); }
  for (let i = 0; i < 60; i++) inner.push(arch(at(0.24 + 0.14 * (i % 3) / 2, (i / 60) * TAU), D * (0.75 + 0.3 * U(24, i)), 0.1 + 0.1 * (i % 3), D * 0.03));
  parts.push(crown(outer, { rows: 22, sides: 7, swing: 0.12, r: (q) => 1.15 - 0.95 * q, paint: (q, _a, _k, p) => { const b = bands ? ease(0, 0.5, Math.sin(q * bands * TAU)) : 0; p.tip = 0.85 * (1 - b) * (1 - 0.3 * q); p.pale = 0.8 * b + 0.25 * q; p.thin = 0.5; } }), crown(inner, { rows: 7, sides: 5, r: (q) => 1.1 - 0.75 * q, paint: (q, _a, _k, p) => { p.pale = 0.85; p.mark = 0.3 * (1 - q); p.thin = 0.4; } })); rooted(parts, 0.3, H + 0.6, 0.8);
  return { soft: 'mantle', scale: 0.35, print: 0.04, stain: 0.35, relief: 0.9, rate: 0.7 };
}

function dahlia(m: Make): Made {
  // Urticina: a stout warty barrel, thick banded tentacles in rings of ten, rays on the disc.
  const { P, U, parts } = m, H = 0.45 + 0.4 * P.tall, W = 0.5 + 0.14 * P.size, D = W * (1.12 + 0.35 * P.flare), warts: Stem[] = [], stems: Stem[] = [], rows = 20;
  const at = column(parts, { H, foot: W * 1.12, waist: W, disc: D, spread: 0.7, dish: (t) => 0.1 * D * (1 - t * t), relief: (h, a) => 0.03 * Math.cos(rows * a) * ease(0.05, 0.2, h), skin: (h, a, p) => { p.mark = 0.75 * ease(0.1, 0.7, Math.sin(3 * a + 5 * h) * Math.sin(7 * a - 3 * h)); p.pale = 0.2 * ease(0.8, 1, h); }, face: (t, a, p) => { const ray = Math.cos(10 * a); p.mark = 0.7 * ease(0.2, 0.7, Math.cos(20 * a)) * ease(0.2, 0.35, t); p.pale = 0.75 * ease(0.9, 0.98, ray) * ease(0.2, 0.3, t); p.tip = 0.6 * (1 - ease(0.14, 0.26, t)); } });
  for (let r = 0; r < rows * 2; r++) for (let j = 0; j < 6; j += m.D > 0.45 ? 1 : 2) { const a = ((r + 0.5 * (j % 2)) / (rows * 2)) * TAU, h = 0.14 + 0.1 * j, o = out(a), rad = (h < 0.2 ? W * 1.05 : W * (1 + 0.1 * ease(0.6, 0.8, h))); warts.push({ from: o.clone().multiplyScalar(rad * 0.985).setY(0.1 + H * h * 1.1), to: o.clone().multiplyScalar(rad * 1.04).setY(0.1 + H * h * 1.1 + 0.005), r: 0.026 * (0.8 + 0.4 * U(20, r * 8 + j)) }); }
  parts.push(thicket(planted(at.skin, warts), { rows: 5, sides: 9, foot: { rings: 2, flare: 0.5, rise: 0.15 }, r: (q) => Math.sqrt(1 - 0.9 * q * q), paint: (q, _a, _k, p) => { p.pale = 0.8 * ease(0.3, 1, q); } }));
  const blunt = U(2) < 0.5, bands = 1 + Math.floor(3 * U(3)); for (const [ring, c] of [[0.5, 10], [0.62, 10], [0.74, 20], [0.86, 40], [0.96, 40]]) for (let i = 0; i < c; i++) stems.push(arch(at(ring, ((i + (ring === 0.62 || ring === 0.96 ? 0.5 : 0)) / c) * TAU), D * (0.45 + 0.5 * P.reach) * (1.15 - 0.45 * ring) * (0.9 + 0.2 * U(21, i)), 0.25 + 1.1 * ring ** 2, D * 0.056, 0.15 * ring));
  parts.push(crown(stems, { rows: 14, sides: 11, swing: 0.08, r: (q) => (blunt ? 1.2 - 0.25 * q : 1.35 - 0.95 * q) * Math.sqrt(Math.max(0.03, 1 - ease(0.86, 1, q) ** 2)), paint: (q, _a, _k, p) => { const b = ease(0.2, 0.7, Math.sin(q * bands * TAU - 0.6)); p.pale = 0.85 * b; p.tip = 0.75 * (1 - b) * ease(0.1, 0.9, q); p.thin = 0.45; } })); rooted(parts, 0.15, H + D, 0.7);
  return { soft: 'leather', scale: 0.35, print: 0.05, stain: 0.35, relief: 0.9, rate: 0.6 };
}

function carpet(m: Make): Made {
  // Stichodactyla: a wide sheet laid in deep folds, close-set with tentacles no longer than beads.
  const { P, U, parts } = m, D = 1.2 + 0.4 * P.flare, H = 0.4 + (U(4) < 0.65 ? 0.3 : 0.9) * P.tall + (U(4) < 0.65 ? 0 : 0.3), f = 2 + Math.floor(5 * P.count), ph = U(2) * TAU, lie = U(4), fold = 0.3 + 1 * U(5), oval = 0.3 * U(16), spots = U(7), n = Math.round(1050 * m.D ** 0.8), stems: Stem[] = [], patch: number[] = [], long = U(3) < 0.35;
  // A fold is broad and round at its crest, none as high as the next, and its margin rolls outwards: a fold that runs up to a point is a folded napkin.
  const crest = (t: number, a: number) => { const x = Math.sin(f * a + ph + 1.4 * t + 0.35 * Math.sin(a + 2 * ph)); return x * (1.2 - 0.36 * x * x) * (0.84 + 0.24 * Math.sin(2 * a - ph)); };
  const wave = (t: number, a: number) => fold * (0.24 * D * t ** 2 * crest(t, a) + 0.035 * D * t ** 3 * Math.sin((2 * f + 1) * a - ph)) + (lie < 0.35 ? 0.5 * t ** 2.2 : lie < 0.65 ? 0.12 * t : -0.42 * t ** 2.4) * D;
  const at = column(parts, { H, foot: 0.45, waist: 0.36, disc: D, spread: 0.25, sides: 160, rows: 96, fold: (t, a) => 0.08 * t * t * Math.cos(f * a + ph) + 0.09 * fold * t ** 5 * crest(t, a) + oval * Math.cos(2 * a + ph) * t - (lie < 0.35 ? 0.24 * t * t : 0), dish: (t, a) => wave(t, a) - 0.05 * D * t ** 14, skin: (h, a, p) => { p.mark = 0.5 * (1 - h); p.pale = 0.5 * ease(0.8, 0.97, Math.sin(26 * a) * Math.sin(24 * h)); }, face: (t, a, p) => { p.mark = 0.55; p.tip = 0.75 * (1 - ease(0.1, 0.2, t)); p.pale = 0.3 * ease(0.8, 1, Math.cos(30 * a)); } });
  for (let i = 0; i < n; i++) { const t = 0.2 + 0.79 * Math.sqrt((i + 0.5) / n), a = i * 2.39996, l = D * (long ? 0.09 + 0.07 * P.reach : 0.045 + 0.03 * P.reach) * (0.8 + 0.4 * U(20, i)); stems.push(arch(at(t, a), l, 0.15 + 0.35 * t, D * 0.0165 * m.D ** -0.3)); patch.push(spots < 0.35 ? ease(0, 0.5, Math.sin(3 * a + 5 * t + ph) * Math.sin(5 * t - 2 * a)) : spots < 0.65 ? ease(0.2, 0.7, Math.cos(6 * a + 2 * t)) : ease(0.75, 0.95, t)); }
  // Most rows go to the face, closest at its margin: a foot stands on the flat faces of the mesh, and where they are long one corner of it lifts as the sheet folds at a touch.
  at.skin.rowU = (i, R) => { const q = i / R, x = (q - 0.32) / 0.68; return x < 0 ? (0.55 * q) / 0.32 : 0.55 + 0.45 * x * (0.6 + 0.4 * x); };
  // The sheet is thin where it folds: a deep foot would come out of its underside.
  const beads = crown(stems, { fillet: 1, sink: 0.08, rows: 4, sides: 6, swing: 0.16, r: (q) => (long ? 1 - 0.35 * q : 0.85 + 0.3 * q) * Math.sqrt(1 - 0.93 * ease(0.45, 1, q) ** 2), paint: (q, _a, k, p) => { p.tip = 0.85 * ease(0.4, 0.9, q) * (1 - patch[k]); p.pale = 0.75 * ease(0.4, 0.9, q) * patch[k]; p.mark = 0.45 * (1 - q); } });
  beads.least = 6; parts.push(beads); rooted(parts, 0.15, H + 0.5, 0.75);
  return { soft: 'mantle', scale: 0.3, print: 0.04, stain: 0.35, relief: 0.8, rate: 0.7 };
}

function flytrap(m: Make): Made {
  // Actinoscyphia: the disc folds in two like a trap, a double fringe along its edge, held out
  // to the current on a bent stem.
  const { P, U, parts } = m, H = 0.7 + 0.7 * P.tall, D = 0.72 + 0.25 * P.flare, shut = 0.55 + 0.5 * U(2), uneven = 0.3 * (U(6) - 0.5), askew = 0.5 * (U(7) - 0.5), stems: Stem[] = [], n = 2 * Math.round((46 + 34 * P.fringe) * m.D ** 0.4);
  // Two round halves on a hinge shorter than they are wide, one a little larger, each hollow as a hand, as the leaf of a Venus flytrap: |cos| draws half circles, cos squared drew two long points.
  const half = (a: number) => (Math.hypot(Math.cos(a - askew * 0.3), 0.27) - 0.27) / 0.77 * (1 + uneven * Math.cos(a));
  const at = column(parts, {
    H, foot: 0.3, waist: 0.17, disc: D, spread: 0.42, bow: 0.35 * (U(3) < 0.5 ? 1 : -1), sides: 144, rows: 130, fold: (t, a) => -0.52 * shut * t ** 3 * half(a) - 0.12 * t * t * Math.sin(a) ** 4 + 0.022 * Math.cos(16 * a) * t ** 4 + 0.03 * Math.sin(5 * a + 9 * askew) * t ** 3,
    dish: (t, a) => D * (0.9 * shut * half(a) * t ** 2.4 - 0.16 * Math.sin(a) ** 4 * t * t + 0.022 * Math.sin(9 * a) * t ** 3 + 0.03 * Math.sin(4 * a + 12 * askew) * t ** 3 - 0.05 * t ** 14),
    relief: (h, a) => 0.05 * Math.sin(h * 40 + Math.sin(3 * a)) * (1 - h), skin: (h, a, p) => { p.mark = 0.55 * (1 - ease(0.1, 0.7, h)) + 0.45 * ease(0.5, 1, Math.cos(24 * a)) * ease(0.4, 0.8, h); p.pale = 0.25 * ease(0.5, 1, -Math.cos(24 * a)) * h; p.thin = 0.5 * h; }, face: (t, a, p) => { p.pale = 0.45 * ease(0.6, 1, Math.cos(24 * a)); p.mark = 0.6 * bump(t - 0.2, 0.08); p.tip = 0.55 * ease(0.8, 1, t) + 0.6 * (1 - ease(0.1, 0.18, t)); p.thin = 0.45; },
  });
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, row = i % 2, s = at(row ? 0.95 : 0.995, a), l = D * (0.22 + 0.24 * P.reach) * (0.85 + 0.3 * U(20, i)); const d = row ? s.n.clone().multiplyScalar(0.9).addScaledVector(s.o, 0.25).normalize() : s.o.clone().multiplyScalar(0.8).add(V(0, 0.55, 0)).normalize(); stems.push({ on: s.on, from: s.p.clone().addScaledVector(d, -0.01), via: s.p.clone().addScaledVector(d, l * 0.6), to: s.p.clone().addScaledVector(d, l).add(V(0, row ? 0 : -l * 0.12, 0)), r: D * 0.017 }); }
  parts.push(crown(stems, { sink: 0.55, rows: 9, sides: 7, swing: 0.12, r: (q) => 1.25 - 0.9 * q, paint: (q, _a, _k, p) => { p.tip = 0.85 * (1 - 0.4 * q); p.pale = 0.5 * q; p.thin = 0.5; } })); rooted(parts, 0.15, H + D, 0.8);
  return { soft: 'mantle', scale: 0.4, print: 0.03, stain: 0.35, relief: 0.8, clear: 0, rate: 0.6 };
}

function jewel(m: Make): Made {
  // Corynactis, Ricordea: small animals shoulder to shoulder, every tentacle a stalk with a round
  // pale bead.
  const { P, U, parts } = m, D = 0.44 + 0.12 * P.flare, H = 0.24 + 0.4 * P.tall, tone = U(10), stems: Stem[] = [];
  const at = column(parts, { H, foot: D * 0.72, waist: D * 0.52, disc: D, spread: 0.4, rows: 60, sides: 48, dish: (t) => 0.1 * D * (1 - t * t), skin: (h, q, p) => { p.mark = 0.5 * (1 - h) + 0.35 * tone; p.pale = 0.35 * ease(0.8, 1, Math.cos(12 * q)); }, face: (t, q, p) => { p.pale = 0.5 * ease(0.6, 1, Math.cos(16 * q)) * ease(0.2, 0.4, t) + 0.8 * bump(t - 0.2, 0.06); p.mark = 0.4 * tone; p.tip = 0.3 * bump(t - 0.55, 0.12); } });
  for (const [t, c] of [[0.45, 7], [0.66, 12], [0.84, 16], [0.99, 20]]) for (let j = 0; j < c; j++) stems.push(arch(at(t, ((j + t * 3) / c) * TAU), D * (0.2 + 0.3 * P.reach) * (0.6 + 0.6 * t), 0.1 + 1.2 * t ** 3, D * 0.032, 0, tone * 9 + j * 0.1));
  parts.push(crown(stems, { rows: 11, sides: 10, swing: 0.1, r: (q) => Math.max(0.95 - 0.2 * q, 2.25 * Math.sqrt(Math.max(0, 1 - ((q - 0.885) / 0.12) ** 2))) * (q > 0.99 ? 0.8 : 1), paint: (q, _a, _k, p) => { p.tip = ease(0.72, 0.84, q); p.mark = 0.3 * tone * (1 - q); p.thin = 0.4; } })); rooted(parts, 0.1, 0.9, 0.4);
  return { soft: 'mantle', scale: 0.25, print: 0.03, stain: 0.25, relief: 0.6, rate: 0.9 };
}

function pompom(m: Make): Made {
  // Boloceroides: an anemone that lets go of the stone and swims. A low bell with its foot drawn in
  // to a button, the mouth above it, and ranks of long tentacles that all beat down at once.
  const { P, U, parts } = m, R = 0.5 + 0.12 * P.size, n = 110 + Math.round(70 * P.count), stems: Stem[] = [], cone = U(2) < 0.5, bands = Math.floor(3 * U(3)), tilt = U(5), span = 0.95 + 0.75 * P.reach, warts = 9 + Math.floor(6 * U(6));
  const at = column(parts, {
    base: V(0, 0, 0), H: R * 0.95, sole: R * 0.2, foot: R * 0.42, waist: R * 0.4, disc: R, spread: 0.3, rows: 100, sides: 90, dish: (t) => 0.3 * R * (1 - t * t), fold: (t, a) => 0.03 * Math.cos(12 * a) * t * t,
    relief: (h, a) => 0.05 * Math.cos(warts * a) * Math.sin(h * 26) * (1 - ease(0.3, 0.6, h)) - 0.55 * bump(h, 0.05), skin: (h, a, p) => { p.mark = 0.6 * (1 - ease(0.1, 0.8, h)); p.pale = 0.6 * ease(0.55, 0.95, Math.cos(warts * a) * Math.sin(h * 26)) * (1 - h) + 0.25 * ease(0.7, 1, Math.cos(24 * a)) * h; p.thin = 0.35; }, face: (t, a, p) => { p.mark = 0.45 * ease(0.2, 0.8, Math.cos(12 * a)); p.pale = 0.5 * ease(0.75, 1, -Math.cos(12 * a)) * ease(0.2, 0.4, t); p.tip = 0.75 * (1 - ease(0.13, 0.24, t)); p.thin = 0.3; },
  });
  // The stroke, caught at its widest: inner ranks still rise, the outer ones already sweep down.
  for (let i = 0; i < n; i++) {
    const t = 0.36 + 0.63 * Math.sqrt((i + 0.5) / n), a = i * 2.39996, s = at(t, a), w = ease(0.4, 1, t), l = R * span * (0.75 + 0.6 * w) * (0.85 + 0.3 * U(20, i)), d = s.o.clone().multiplyScalar(0.35 + 1.0 * w).add(V(0, 1.05 - 0.8 * w, 0)).normalize(), end = s.o.clone().multiplyScalar(0.55 + 0.35 * w).add(V(0, 0.75 - 1.5 * w, 0)).normalize();
    const via = s.p.clone().addScaledVector(d, l * 0.55); stems.push({ on: s.on, from: s.p.clone().addScaledVector(d, -0.02), via, to: via.clone().addScaledVector(end, l * 0.6), r: R * 0.05, phase: w });
  }
  parts.push(thicket(stems, {
    rows: 14, sides: 8, foot: { flare: 0.7, rise: 0.8, blend: 0.16 }, r: (q) => (cone ? 1.4 - 1.15 * q : 1.1 - 0.35 * q) * (1 - 0.4 * bump(q, 0.07)) * Math.sqrt(Math.max(0.05, 1 - ease(0.86, 1, q) ** 2)),
    paint: (q, _a, k, p) => {
      const b = bands ? ease(0, 0.6, Math.sin(q * (bands + 2) * TAU)) : 0, s = stems[k], x = s.to.x - s.from.x, z = s.to.z - s.from.z, l = Math.hypot(x, z) || 1, h = 0.17 * R * span * q ** 1.5;
      p.tip = 0.85 * ease(0.45, 0.95, q) * (1 - b); p.pale = 0.75 * b + 0.25 * bump(q - 0.4, 0.2); p.mark = 0.45 * (1 - q); p.thin = 0.5;
      // Between bouts they give to the water; the beat itself is in motion/arms.ts.
      p.fx = (-x / l) * h * 0.3; p.fz = (-z / l) * h * 0.3; p.fy = -h * 0.4; p.phase = -1.1 * q - 0.5 * (1 - s.phase!) + 0.8 * Math.sin(k * 2.4);
    },
  }));
  const arms = parts[parts.length - 1], q = [0, 0, 0, 0, 0], lean = 0.25 + 0.5 * tilt, roll = (U(7) - 0.5) * 0.9, turn = (v: Vector3) => v.applyAxisAngle(V(1, 0, 0), lean).applyAxisAngle(V(0, 0, 1), roll);
  loose(parts, V(0, R * 0.6, 0), R * 0.7, 1.8, 0.7);
  oared(parts, new Map([[arms, (u, out) => { arms.hold!(u, q); const s = stems[q[4]]; held(s.from, 1, (q[3] - 2 * s.r) / (1.12 * s.from.distanceTo(s.to)), out); }]]));
  tilted(parts, lean); tilted(parts, roll, V(0, 0, 1));
  return { soft: 'mantle', scale: 0.35, print: 0.03, stain: 0.25, relief: 0.6, rate: 0.8,
    // The outer ranks stand low and lead, the inner ones stand high and follow (Josephson and March 1966).
    arms: { axis: turn(V(0, 1, 0)), heart: turn(V(0, R * 0.55, 0)), span: 2 * R * (1 + span), sets: 1, rate: 1.2, power: 0.38, back: 0.62, lag: 0.2, lead: 0.1, cancel: 0.8, speed: 0.4, glide: 1.1, swims: 1 },
  };
}

const foot = (u: number, a: number, p: Paint) => { p.mark = 0.45; p.pale = 0.4 * ease(0.6, 1, Math.cos(24 * a)) * u; p.hollow = 0.15; };
/** How each kind settles (reef.ts). The pompom is the one that lets go. */
const LIFE: Record<Exclude<Form, 'pompom'>, Settle> = {
  plumose: { n: [3, 6], room: 0.72, foot: 0.42, size: 0.75, budget: 1.7, rise: 0.4, crust: foot },
  bubble: { n: [3, 5], room: 0.8, foot: 0.36, size: 0.75, budget: 1.7, rise: 0.35, crust: foot },
  felt: { n: [3, 5], room: 0.7, foot: 0.3, size: 0.72, budget: 1.5, habits: ['bank', 'boulder', 'ledge'], rise: 0.7, crust: (u, a, p) => { p.mark = 0.5; p.pale = 0.6 * ease(0.6, 0.95, Math.sin(23 * a + 40 * u)); p.hollow = 0.3; } },
  dahlia: { n: [3, 5], room: 0.82, foot: 0.58, size: 0.72, budget: 1.7, rise: 0.25, crust: foot },
  carpet: { n: [3, 5], room: 0.92, foot: 0.4, size: 0.62, young: 0.4, budget: 1.3, habits: ['boulder', 'bank', 'ledge', 'wall'], rise: 0.35, crust: foot },
  flytrap: { n: [3, 6], room: 0.66, foot: 0.3, size: 0.75, budget: 1.9, rise: 0.5, crust: foot },
  jewel: { n: [12, 19], room: 0.47, foot: 0.32, size: 0.62, young: 0.5, budget: 7, rise: 0.12, crust: foot },
};
const MAKE: Record<Form, (m: Make) => Made> = { plumose, bubble, felt, dahlia, carpet, flytrap, jewel, pompom };

const closing = (make: (m: Make) => Made) => (m: Make): Made => { const made = make(m), { from, home } = CLOSING.get(m.parts)!; denned(m.parts.slice(from), home); return made; };
/** One of each kind, without a stone (see `alone` in reef.ts). It closes as it does on one. */
export const ANEMONES = Object.fromEntries(FORMS.map((form) => [form, (m: Make) => { if (form === 'pompom') return MAKE.pompom(m); const made = closing(MAKE[form])(m); housed(m.parts); return made; }])) as typeof MAKE;

export function anemone(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 2200 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)], parts: Part[] = [];
  const V0 = (i: number, j?: number) => U(10 + i, j), free = form === 'pompom';
  const { arms, ...made } = form === 'pompom' ? MAKE.pompom(alone(genome.plan, V0, parts)) : colony(genome.plan, V0, parts, LIFE[form], closing(MAKE[form])).made;
  if (form !== 'pompom') housed(parts);
  return {
    kind: 'tube', mode: free ? 'drift' : 'rooted', body: new Body(parts, { origin: V(0, 2, 0), dir: V(0, -1, 0), length: 2.2 }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false,
    motion: arms ? { arms: { ...arms, seed: pk } } : { fold: 0.6, den: 'polyp' },
    family: `anemone ${form}`, oddity: form, tissue: { ...made, dye: dyed(DYES[form], U(1), [U(2), U(3)], 0.15) },
  };
}
