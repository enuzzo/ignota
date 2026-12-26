import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import type { Sweep } from '../anatomy';
import { Body, basis, type Paint, type Part } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, bare, bump, clamp01, curve, dyed, ease, eye, flank, grafted, laid, lerp, limb, nearest, planted, rooted, thicket, turned, turnTo, type Dye, type Stem } from './kit';
import { perch } from './reef';
import { TAU, V } from './shared';
import type { MotionMode, Plan, Ring } from './types';

/**
 * Nodus: animals that wind, loop and grip (docs/FAUNA-NOTES.md, part 7). A ribbon worm in a real
 * knot, with a head and a tail; a hagfish that ties itself to pull free; a snake star wound round
 * a sea whip; a chain of salps; the worm with one head and many tails; a fireworm in full bristle; a
 * sea snake that knots itself to shed its skin; three garden eels in one plait.
 */
type Form = 'ribbon' | 'hag' | 'serpent' | 'salp' | 'manytail' | 'fireworm' | 'krait' | 'plait';
/** Frozen. The third share was the seahorse's (retired 2026-12-22): its seeds draw one of `HEIRS`. */
const FORMS: (Form | null)[] = ['ribbon', 'serpent', null, 'salp', 'manytail', 'hag'];
const HEIRS: Form[] = ['fireworm', 'krait', 'plait'];
const DYES: Record<Form, Dye[]> = {
  // Tubulanus annulatus, Notospermus, Micrura verrilli, Baseodiscus.
  ribbon: [
    [[0.5, 0.17, 30], [0.34, 0.14, 25], [0.97, 0.01, 80], [0.9, 0.05, 70], [0.55, 0.19, 28]],
    [[0.34, 0.05, 160], [0.2, 0.03, 170], [0.95, 0.04, 105], [0.86, 0.15, 98], [0.42, 0.08, 150]],
    [[0.42, 0.14, 315], [0.28, 0.12, 310], [0.97, 0.01, 320], [0.72, 0.19, 45], [0.5, 0.16, 330]],
    [[0.88, 0.05, 80], [0.4, 0.1, 35], [0.97, 0.01, 90], [0.6, 0.17, 30], [0.7, 0.12, 40]],
  ],
  hag: [
    [[0.68, 0.08, 25], [0.42, 0.06, 15], [0.93, 0.03, 40], [0.8, 0.08, 30], [0.62, 0.15, 20]],
    [[0.5, 0.04, 270], [0.3, 0.04, 280], [0.88, 0.02, 260], [0.72, 0.08, 330], [0.55, 0.13, 350]],
    [[0.62, 0.06, 60], [0.36, 0.05, 45], [0.92, 0.03, 80], [0.8, 0.07, 55], [0.6, 0.14, 25]],
  ],
  // Astrobrachion on black coral, Asteroschema on sea whips.
  serpent: [
    [[0.92, 0.02, 85], [0.2, 0.03, 40], [0.98, 0.01, 90], [0.68, 0.18, 40], [0.7, 0.12, 40]],
    [[0.78, 0.15, 75], [0.36, 0.11, 25], [0.96, 0.03, 90], [0.6, 0.19, 28], [0.65, 0.16, 45]],
    [[0.42, 0.11, 280], [0.82, 0.13, 95], [0.95, 0.02, 280], [0.72, 0.1, 200], [0.5, 0.15, 320]],
    [[0.66, 0.17, 30], [0.92, 0.04, 70], [0.97, 0.01, 60], [0.42, 0.09, 200], [0.6, 0.19, 28]],
  ],
  salp: [
    [[0.86, 0.03, 220], [0.68, 0.08, 220], [0.98, 0.01, 200], [0.68, 0.19, 42], [0.78, 0.07, 220]],
    [[0.86, 0.035, 320], [0.66, 0.11, 315], [0.98, 0.01, 320], [0.5, 0.17, 300], [0.76, 0.1, 340]],
    [[0.86, 0.04, 130], [0.7, 0.1, 140], [0.98, 0.02, 110], [0.62, 0.2, 28], [0.78, 0.1, 100]],
  ],
  manytail: [
    [[0.82, 0.08, 60], [0.55, 0.13, 40], [0.97, 0.02, 80], [0.72, 0.17, 45], [0.62, 0.18, 28]],
    [[0.76, 0.09, 180], [0.46, 0.1, 200], [0.96, 0.02, 180], [0.86, 0.13, 95], [0.6, 0.13, 180]],
    [[0.78, 0.09, 350], [0.5, 0.16, 345], [0.97, 0.01, 350], [0.88, 0.09, 60], [0.6, 0.19, 10]],
  ],
  // Hermodice carunculata, Chloeia, Eurythoe: gills like red thread, bristles like spun glass.
  fireworm: [
    [[0.42, 0.09, 150], [0.26, 0.06, 160], [0.97, 0.01, 95], [0.6, 0.2, 28], [0.55, 0.14, 30]],
    [[0.74, 0.11, 60], [0.42, 0.13, 25], [0.98, 0.01, 90], [0.62, 0.21, 20], [0.66, 0.16, 35]],
    [[0.5, 0.13, 330], [0.3, 0.11, 320], [0.97, 0.01, 330], [0.76, 0.17, 55], [0.6, 0.18, 10]],
    [[0.4, 0.09, 240], [0.24, 0.07, 255], [0.97, 0.015, 220], [0.68, 0.19, 40], [0.5, 0.12, 250]],
  ],
  // Laticauda colubrina, Hydrophis platurus, Emydocephalus, Aipysurus.
  krait: [
    [[0.74, 0.06, 240], [0.18, 0.025, 265], [0.93, 0.03, 100], [0.86, 0.13, 95], [0.6, 0.08, 240]],
    [[0.84, 0.16, 92], [0.2, 0.03, 60], [0.96, 0.05, 100], [0.72, 0.18, 60], [0.7, 0.14, 70]],
    [[0.72, 0.13, 45], [0.3, 0.09, 25], [0.94, 0.04, 80], [0.88, 0.1, 85], [0.62, 0.15, 30]],
    [[0.68, 0.09, 175], [0.24, 0.06, 200], [0.95, 0.03, 140], [0.86, 0.13, 100], [0.6, 0.1, 180]],
  ],
  // Gorgasia preclara, Heteroconger hassi, H. klausewitzi, a ghost ribbon eel.
  plait: [
    [[0.95, 0.02, 90], [0.68, 0.18, 52], [0.98, 0.01, 90], [0.8, 0.15, 75], [0.72, 0.14, 40]],
    [[0.93, 0.02, 80], [0.24, 0.03, 60], [0.98, 0.01, 90], [0.84, 0.14, 88], [0.7, 0.12, 40]],
    [[0.5, 0.17, 262], [0.28, 0.12, 268], [0.95, 0.04, 220], [0.87, 0.16, 95], [0.55, 0.16, 265]],
    [[0.62, 0.12, 170], [0.34, 0.09, 185], [0.96, 0.03, 120], [0.76, 0.17, 45], [0.6, 0.12, 170]],
  ],
};

interface Make { parts: Part[]; rings: Ring[]; P: Genome['plan']; U(i: number, j?: number): number }
interface Made { tissue: Omit<TissueSpec, 'dye'>; mode: MotionMode }

/** Torus knots (p turns round the axis, q round the ring). Frozen, read by `plan.curve`. */
const KNOTS: readonly [number, number][] = [[2, 3], [2, 5], [3, 4], [3, 5], [2, 7], [3, 7]];

/** The way every knot faces: towards the lens, a little from above. */
const KNOT_AXIS = V(0.2, 0.42, 0.9).normalize();

/** A torus knot cut on its outer side, both ends let go: a rope that can be untied by its owner. */
function openKnot(P: Genome['plan'], U: Make['U'], limit: number): { pts: Vector3[]; clear: number } {
  const [p, q] = KNOTS[Math.min(Math.floor(P.curve * limit), KNOTS.length - 1)], a = 0.36 + 0.12 * P.gap, A = KNOT_AXIS, [E1, E2] = basis(A), S = 1.02, roll = U(90) * TAU;
  const at = (t: number) => { const r = 1 + a * Math.cos(q * t), x = r * Math.cos(p * t + roll), y = r * Math.sin(p * t + roll); return E1.clone().multiplyScalar(x * S).addScaledVector(E2, y * S).addScaledVector(A, -a * Math.sin(q * t) * S); };
  const cut = 0.2 / p, n = 90 * p, pts: Vector3[] = [];
  for (let i = 0; i <= n; i++) pts.push(at(lerp(cut, TAU - cut, i / n)));
  // The ends leave along the rope, turn outwards and wave about.
  const end = (from: Vector3, dir: Vector3, len: number, bend: number) => { const out: Vector3[] = [], d = dir.clone(), x = from.clone(), away = from.clone().normalize(); for (let i = 1; i <= 26; i++) { const t = i / 26; d.addScaledVector(away, 0.085 * (1 - t)).addScaledVector(A, 0.05 * Math.sin(t * 5 + bend)).addScaledVector(V(0, 1, 0), 0.05 * Math.cos(t * 4 + bend)).normalize(); x.addScaledVector(d, len / 26); out.push(x.clone()); } return out; };
  const head = end(pts[0], pts[0].clone().sub(pts[1]).normalize(), 0.85 + 0.4 * U(91), U(92) * 6), tail = end(pts[n], pts[n].clone().sub(pts[n - 1]).normalize(), 0.7 + 0.8 * U(93), U(94) * 6);
  return { pts: [...head.reverse(), ...pts, ...tail], clear: a * Math.sin(Math.PI / p) * S };
}

function ribbon({ parts, P, U }: Make): Made {
  const { pts, clear } = openKnot(P, U, 6), r = Math.min(0.1 + 0.05 * P.size, 0.5 * clear), rings = 16 + Math.round(50 * U(1)), lines = Math.floor(U(2) * 4), flat = 0.5 + 0.35 * U(3), wide = 0.05 + 0.18 * U(4);
  parts.push(limb({
    points: pts, rows: 430, sides: 26, selfRoom: true, balls: 90, g: (u) => u, oval: [flat, 1.05],
    r: (u) => r * (1 - 0.62 * ease(0.6, 1, u)) * (1 - 0.28 * bump(u - 0.035, 0.012) + 0.12 * bump(u - 0.016, 0.012)) * (1 + 0.07 * Math.sin(u * 37 + 2 * Math.sin(u * 11))),
    form: (u, a) => 1 + 0.018 * Math.sin(u * 700) + 0.03 * Math.cos(2 * a) * Math.sin(u * 60),
    paint: (u, a, _s, p) => {
      const k = (((u * rings) % 1) + 1) % 1, ring = ease(wide * 1.25, wide * 0.8, Math.abs(k - 0.5) * 2) * ease(0.045, 0.06, u), top = Math.abs(turnTo(a, 0)), belly = Math.abs(turnTo(a, Math.PI));
      const line = lines === 0 ? 0 : lines === 1 ? bump(top, 0.13) : lines === 2 ? Math.max(bump(top, 0.1), bump(top - 1.3, 0.1)) : bump(top - 0.75, 0.12);
      p.pale = Math.max(ring, line * ease(0.02, 0.04, u)); p.mark = 0.6 * (1 - p.pale) * (bump(k - 0.5 - wide, 0.1) + 0.4 * ease(0.2, 0.9, Math.cos(a)));
      p.tip = 0.85 * ease(0.03, 0.012, u) * (1 - 0.5 * belly / Math.PI); p.deep = 0.9 * bump(u - 0.014, 0.003) * bump(top - 1.05, 0.22); p.thin = 0.15; p.hollow = 0.25 * (0.5 + 0.5 * Math.sin(u * 700));
    },
  }));
  return { mode: 'drift', tissue: { soft: 'mantle', scale: 0.35, print: 0.06, stain: 0.3, relief: 0.7, rate: 0.8 } };
}

function hag({ parts, P, U }: Make): Made {
  // Eptatretus: no jaws, no eyes to speak of, barbels round the nostril, gill pores and a row of
  // slime glands down each side; a low fin runs round the tail.
  const { pts, clear } = openKnot(P, U, 2), r = Math.min(0.17 + 0.05 * P.size, 0.56 * clear), pores = 54;
  const body = limb({
    points: pts, rows: 330, sides: 34, selfRoom: true, balls: 80, g: (u) => u, oval: [1.06, 0.92],
    r: (u) => r * (0.62 + 0.38 * ease(0, 0.12, u)) * (1 - 0.45 * ease(0.8, 1, u)),
    form: (u, a) => { const side = Math.abs(Math.abs(turnTo(a, 0)) - 2.1), k = (((u * pores) % 1) + 1) % 1; return 1 + 0.9 * ease(0.84, 0.95, u) * (bump(turnTo(a, 0), 0.22) + 0.6 * bump(turnTo(a, Math.PI), 0.22)) + 0.035 * bump(side, 0.16) * (1 - 2.4 * bump(k - 0.5, 0.16)) * ease(0.05, 0.1, u) + 0.016 * Math.sin(u * 220 + 3 * Math.sin(a * 2)); },
    paint: (u, a, _s, p) => { const side = Math.abs(Math.abs(turnTo(a, 0)) - 2.1), k = (((u * pores) % 1) + 1) % 1, pore = bump(side, 0.09) * bump(k - 0.5, 0.17) * ease(0.05, 0.08, u); p.pale = Math.max(0.75 * ease(-0.45, -0.95, Math.cos(a)), 0.95 * pore); p.mark = 0.65 * ease(0, 0.9, Math.cos(a)) * (1 - pore); p.tip = 0.55 * ease(0.05, 0, u); p.hollow = 0.5 * bump(side, 0.16) * bump(k, 0.14); p.deep = 0.9 * bump(u - 0.13, 0.02) * bump(side - 0.25, 0.1) * ease(0.3, 0.8, Math.sin(u * 900)); p.thin = 0.2 + 0.5 * ease(0.88, 0.96, u) * Math.abs(Math.cos(a)); },
  });
  parts.push(body);
  const f = body.frame(0.004), barbs: Stem[] = [];
  for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU, d = f.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a)), b = f.point.clone().addScaledVector(d, r * 0.24).addScaledVector(f.tangent, 0.02); barbs.push({ from: b, via: b.clone().addScaledVector(d, r * 0.5).addScaledVector(f.tangent, -r * 0.9), to: b.clone().addScaledVector(d, r * 1.4).addScaledVector(f.tangent, -r * 1.5), r: r * 0.12, g: 0, phase: i }); }
  parts.push(thicket(planted(body, barbs), { rows: 9, sides: 8, sway: 0.1, foot: { rings: 3, flare: 0.8, rise: 1, blend: 0.3 }, r: (q) => 1.2 - 0.75 * q, paint: (q, _a, _k, p) => { p.tip = 0.8 * q; p.pale = 0.3; p.thin = 0.3; } }));
  return { mode: 'drift', tissue: { soft: 'mantle', scale: 0.5, print: 0.12, stain: 0.45, relief: 0.6, rate: 0.7 } };
}

function serpent({ parts, P, U }: Make): Made {
  parts.push(...perch(0.44, Math.floor(U(1) * 97), 0.5));
  const H = 2.6 + 0.5 * P.tall, bend = 0.3 * (U(2) - 0.5), rw = 0.065 + 0.02 * P.size, ra = 0.062 + 0.024 * P.size, line = curve([V(0, 0.05, 0), V(bend, H * 0.35, 0.08), V(-bend * 0.6, H * 0.7, -0.05), V(bend, H, 0.1)], 60);
  // The whip and its twigs are one coral: a rind with rows of low cups, lean where it is old, and a fork that swells where a twig is born.
  const born = (i: number) => 0.4 + 0.15 * i, cups = (u: number, a: number, k: number) => 0.05 * Math.sin(u * k + 3 * Math.sin(a + u * 9)) * Math.cos(2 * a + u * k * 0.37);
  const whip = limb({ points: line, dorsal: V(0, 0, 1), rows: 110, sides: 14, close: 'end', r: (u) => { let fork = 0; for (let i = 0; i < 4; i++) fork = Math.max(fork, bump(u - born(i) - 0.004, 0.035)); return rw * (1.3 - 0.8 * u + 0.4 * ease(0.06, 0, u) + 0.24 * fork + 0.05 * Math.sin(u * 23 + 5 * U(2))); }, form: (u, a) => 1 + cups(u, a, 130), paint: (u, a, _s, p) => { p.shell = 1; p.tip = 0.75; p.deep = 0.32 + 0.16 * Math.sin(a * 3) + 2 * cups(u, a, 130); } });
  parts.push(whip);
  // Twigs of the sea whip, so there is something to hold on to: each leaves at a slant, bends up, thins out and forks once.
  for (let i = 0; i < 4; i++) {
    const at = born(i), f = whip.frame(at), a = i * 2.4 + 6 * U(3), d = f.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a)), l = 0.5 + 0.4 * U(4, i), sway = V(U(40, i) - 0.5, 0, U(41, i) - 0.5).multiplyScalar(0.55 * l), to = (x: number, y: number, w: number) => f.point.clone().addScaledVector(d, l * x).add(V(0, l * y, 0)).addScaledVector(sway, w);
    const twig = (points: Vector3[], thick: number, on: typeof whip, u: number, dir: Vector3, long: number) => { const t = limb({ points: curve(points, 24), rows: 34, sides: 10, close: 'end', r: (u) => rw * thick * (1 - 0.55 * u + 0.05 * Math.sin(u * 17 + i)), form: (u, a) => 1 + cups(u, a, 60 * long / 0.7), paint: (u, a, _s, p) => { p.shell = 1; p.tip = 0.75 + 0.2 * ease(0.9, 1, u); p.deep = 0.32 + 2 * cups(u, a, 60 * long / 0.7); } }); parts.push(grafted(t, flank(on, u, dir), { rings: 5, flare: 0.75, from: Math.min((rw * 1.6) / long, 0.32) })); return t; };
    const main = twig([f.point.clone(), to(0.24, 0.2, 0.1), to(0.5, 0.46, 0.7), to(0.62, 0.8, 0.6), to(0.8 + 0.2 * U(42, i), 1.1, 1.2)], 0.72, whip, at, d, l);
    const g = main.frame(0.42 + 0.16 * U(43, i)), hand = U(44, i) < 0.5 ? -1 : 1, e = g.side.clone().multiplyScalar(hand).addScaledVector(g.tangent, 0.9).normalize(), m = l * (0.32 + 0.3 * U(45, i));
    const u1 = 0.42 + 0.16 * U(43, i), fork = (x: number, y: number) => g.point.clone().addScaledVector(e, m * x).add(V(0, m * y, 0)).addScaledVector(sway, 0.3 * x);
    twig([g.point.clone(), fork(0.35, 0.05), fork(0.62, 0.3), fork(0.72, 0.75)], 0.5, main, u1, e, m);
  }
  const seat = 0.5, f0 = whip.frame(seat), R = 0.21 + 0.07 * P.size, face = f0.dorsal.clone(), c = f0.point.clone().addScaledVector(face, rw + R * 0.25), bands = 7 + Math.round(16 * U(5)), duty = -0.3 + 0.9 * U(6);
  const spines: Stem[] = [], up = f0.tangent, side = f0.side;
  for (let i = 0; i < 5; i++) {
    const a0 = (i / 5) * TAU + 0.3, rise = Math.cos(a0) > -0.2 ? 1 : -1, hand = Math.sin(a0) >= 0 ? 1 : -1, turns = (rise > 0 ? 3.4 : 2.6) + 1.6 * P.whorl * U(7, i), reach = (rise > 0 ? 0.44 : 0.38) * (0.75 + 0.3 * U(8, i)), pts: Vector3[] = [];
    const out = up.clone().multiplyScalar(Math.cos(a0)).addScaledVector(side, Math.sin(a0));
    pts.push(c.clone().addScaledVector(out, R * 0.75));
    for (let k = 0; k <= 80; k++) { const t = k / 80, u = clamp01(seat + rise * (0.055 + reach * t ** 1.1)), g = whip.frame(u), an = hand * (0.7 + turns * TAU * t), lift = 0.3 * ease(0.86, 1, t), rr = rw * (1.3 - 0.75 * u) + ra * (1.05 - 0.6 * t) + lift + (i % 2) * 0.012; pts.push(g.point.clone().addScaledVector(g.dorsal, Math.cos(an) * rr).addScaledVector(g.side, Math.sin(an) * rr)); }
    const joints = 74, arm = limb({
      points: curve(pts, 150), dorsal: (k, t) => { const q = pts[Math.min(1 + Math.floor((k / 150) * 80), 80)], w = whip.frame(clamp01(seat + rise * (0.055 + reach * (k / 150) ** 1.1))).point; return q.clone().sub(w).addScaledVector(t, 1e-4).normalize(); },
      rows: 230, sides: 14, close: 'end', balls: 60, selfRoom: true, r: (u) => ra * (1.1 - 0.72 * u), oval: [0.92, 1.08], form: (u, a) => 0.9 + 0.16 * Math.abs(Math.sin(u * joints * Math.PI)) ** 0.7 + 0.03 * Math.cos(4 * a),
      paint: (u, a, _s, p) => { const j = Math.abs(Math.sin(u * joints * Math.PI)), b = ease(duty - 0.1, duty + 0.1, Math.sin(u * TAU * bands)); p.shell = 1; p.mark = 0.95 * b; p.pale = 0.5 * (1 - b) * ease(0.5, 1, j) * ease(0, 1, Math.cos(a)); p.hollow = 0.5 * (1 - ease(0, 0.45, j)); },
    });
    parts.push(arm);
    for (let k = 3; k < joints; k += 2) for (const z of [-1, 1]) { const g = arm.frame(k / joints), l = ra * (1.1 - 0.72 * (k / joints)), d = g.side.clone().multiplyScalar(z).addScaledVector(g.dorsal, 0.25).addScaledVector(g.tangent, 0.4).normalize(); spines.push({ on: flank(arm, k / joints, d), from: g.point.clone().addScaledVector(d, l * 0.8), to: g.point.clone().addScaledVector(d, l * 1.9), r: l * 0.2 }); }
  }
  parts.push(thicket(spines, { rows: 2, sides: 5, foot: { rings: 1, flare: 0.8, rise: 0.8, blend: 0.3 }, r: (q) => 1.2 - 0.9 * q, paint: (_q, _a, _k, p) => { p.shell = 1; p.pale = 0.8; } }));
  parts.push(turned({
    base: c.clone().addScaledVector(face, -R * 0.3), axis: face, dorsal: up, rows: 38, sides: 80, thick: R * 0.4,
    ring: (u, a, q) => { const th = u * Math.PI, five = Math.cos(5 * (a - 0.3)), s = Math.sin(th) ** 0.75, rib = Math.max(0, five) ** 3 * bump(u - 0.68, 0.14); q[0] = R * s * (1 + 0.13 * five); q[1] = R * (0.3 - 0.36 * Math.cos(th)) + R * 0.13 * rib; },
    paint: (u, a, _s, p) => { const five = Math.cos(5 * (a - 0.3)), rib = Math.max(0, five) ** 3 * bump(u - 0.68, 0.16); p.shell = 1; p.pale = 0.85 * rib; p.mark = 0.9 * ease(0.5, 0.75, u) * (1 - rib) * ease(-0.5, 0.2, Math.sin(u * 40)); p.hollow = 0.3 * (1 - rib); },
  }));
  rooted(parts, 0.2, H, 0.5);
  return { mode: 'rooted', tissue: { soft: 'mantle', hard: 'stereom', scale: 0.4, hardScale: 0.22, print: 0, stain: 0.4, relief: 0.9, rate: 0.6 } };
}

function fireworm({ parts, P, U }: Make): Made {
  // Hermodice: a square-shouldered worm, a tuft of glass bristles and a red gill on both sides of
  // every ring, a pleated crest behind the head.
  const { pts, clear } = openKnot(P, U, 4), r = Math.min(0.13 + 0.05 * P.size, 0.44 * clear), n = 84 + Math.round(26 * U(1)), long = 1.15 + 0.9 * P.fringe, lines = Math.floor(3 * U(2));
  const wide = (u: number) => (0.5 + 0.5 * ease(0, 0.05, u)) * (1 - 0.72 * ease(0.72, 1, u));
  const body = limb({
    points: pts, dorsal: KNOT_AXIS, rows: 500, sides: 30, selfRoom: true, balls: 90, g: (u) => u, oval: [0.86, 1.08], r: (u) => r * wide(u),
    form: (u, a) => { const j = Math.abs(Math.sin(u * n * Math.PI)); return 0.86 + 0.17 * j ** 0.55 + 0.06 * Math.cos(4 * a + Math.PI) * j + 0.05 * bump(Math.abs(turnTo(a, 0)), 0.5) * Math.sin(u * n * TAU * 3) * 0.4; },
    paint: (u, a, _s, p) => {
      const j = Math.abs(Math.sin(u * n * Math.PI)), top = Math.abs(turnTo(a, 0)), back = ease(-0.2, 0.6, Math.cos(a));
      p.hollow = 0.7 * (1 - ease(0, 0.5, j)); p.mark = back * (lines === 0 ? 0.85 * bump(top, 0.3) : lines === 1 ? 0.8 * ease(0.45, 0.85, j) : 0.85 * bump(top - 0.62, 0.17));
      p.pale = 0.85 * bump(j - 0.36, 0.13) * back + 0.4 * (1 - back); p.tip = 0.6 * ease(0.025, 0.005, u); p.thin = 0.15;
    },
  });
  parts.push(body);
  const glass: Stem[] = [], gills: Stem[] = [], lobes: Stem[] = [];
  for (let k = 2; k < n - 1; k++) for (const z of [-1, 1]) {
    const u = (k + 0.5) / n, f = body.frame(u), R = r * wide(u);
    // The foot of the ring (parapodium): the bristles come out of its end, not out of the flank.
    lobes.push({ on: flank(body, u, f.side.clone().multiplyScalar(z)), from: f.point, to: f.point.clone().addScaledVector(f.side, z * R * 1.42).addScaledVector(f.dorsal, R * 0.1).addScaledVector(f.tangent, R * 0.1), dorsal: f.dorsal, r: R * 0.3 * (0.9 + 0.2 * U(19, k * 2 + (z > 0 ? 1 : 0))), g: u, phase: u * 60 + z });
    const g0 = f.point.clone().addScaledVector(f.side, z * R * 0.74).addScaledVector(f.dorsal, R * 0.5), root = nearest(body, g0);
    for (let i = 0; i < 5; i++) { const w = (i - 2) * 0.42, d = f.dorsal.clone().addScaledVector(f.side, z * (0.75 + 0.25 * Math.cos(i * 2.6))).addScaledVector(f.tangent, w).normalize(), gl = R * (0.62 - 0.07 * Math.abs(i - 2)); gills.push({ on: root, from: g0, via: g0.clone().addScaledVector(d, gl * 0.6), to: g0.clone().addScaledVector(d, gl).addScaledVector(f.dorsal, gl * 0.2), r: R * 0.085, g: u, phase: u * 60 + i }); }
  }
  const held = thicket(lobes, { rows: 3, sides: 8, oval: [1.25, 0.8], foot: { rings: 2, flare: 0.6, rise: 0.5, blend: 0.6 }, r: (q) => 1 - 0.35 * q, paint: (q, _a, _k, p) => { p.pale = 0.35; p.tip = 0.35 * q; p.thin = 0.25; } });
  parts.push(held);
  for (let k = 2; k < n - 1; k++) for (const z of [-1, 1]) {
    const u = (k + 0.5) / n, f = body.frame(u), R = r * wide(u), l = R * long * (1 - 0.35 * ease(0.8, 1, u));
    for (let i = 0; i < 8; i++) {
      const an = -0.5 + 1.15 * (i / 7) + 0.12 * (U(20 + i, k * 2 + (z > 0 ? 1 : 0)) - 0.5), lean = 0.5 * (U(30 + i, k * 2 + (z > 0 ? 1 : 0)) - 0.5), d = f.side.clone().multiplyScalar(z * Math.cos(an)).addScaledVector(f.dorsal, Math.sin(an) + 0.12).addScaledVector(f.tangent, 0.28 + lean).normalize(), b = held.line!(2 * (k - 2) + (z > 0 ? 1 : 0), 0.7, new Vector3()).addScaledVector(f.dorsal, R * 0.11 * Math.sin(an));
      glass.push({ from: b, to: b.clone().addScaledVector(d, l * (0.8 + 0.35 * U(40 + i, k))), r: R * 0.034, g: u, phase: u * 60 + z, haul: f.side.clone().multiplyScalar(-z * R) });
    }
  }
  parts.push(thicket(gills, { rows: 3, sides: 5, sway: 0.12, foot: { rings: 1, flare: 0.6, rise: 0.8, blend: 0.15 }, r: (q) => 1.15 - 0.7 * q, form: (q, _a, k) => 1 + 0.25 * Math.sin(q * 20 + k), paint: (q, _a, _k, p) => { p.tip = 0.95; p.deep = 0.35 * (1 - q); p.thin = 0.35; } }));
  parts.push(thicket(glass, { rows: 2, sides: 3, sway: 0.07, r: (q) => 1.1 - 0.75 * q, paint: (q, _a, _k, p) => { p.pale = 1; p.thin = 0.5 + 0.3 * q; } }));
  // The crest (caruncle) and five feelers.
  const c0 = body.frame(0.006), crest: Vector3[] = [];
  for (let i = 0; i <= 8; i++) { const f = body.frame(0.006 + 0.034 * (i / 8)); crest.push(f.point.clone().addScaledVector(f.dorsal, r * wide(0.006 + 0.034 * (i / 8)) * 0.86)); }
  parts.push(laid(limb({ points: crest, dorsal: KNOT_AXIS, rows: 60, sides: 16, g: 0.01, r: (u) => r * 0.3 * (1 - 0.35 * u), oval: [0.9, 1.15], form: (u) => 0.72 + 0.4 * Math.abs(Math.sin(u * 9 * Math.PI)), paint: (u, _a, _s, p) => { const j = Math.abs(Math.sin(u * 9 * Math.PI)); p.tip = 0.9 * j; p.hollow = 0.6 * (1 - j); } }), body));
  const feel: Stem[] = [];
  for (let i = 0; i < 5; i++) { const w = (i - 2) / 2, b = c0.point.clone().addScaledVector(c0.side, w * r * 0.34).addScaledVector(c0.dorsal, r * 0.16), d = c0.tangent.clone().negate().addScaledVector(c0.side, w * 0.9).addScaledVector(c0.dorsal, 0.4 - 0.2 * Math.abs(w)); feel.push({ from: b, via: b.clone().addScaledVector(d, r * 0.7), to: b.clone().addScaledVector(d, r * 1.25).addScaledVector(c0.dorsal, r * 0.3), r: r * 0.1, g: 0, phase: i }); }
  parts.push(thicket(planted(body, feel), { rows: 8, sides: 8, sway: 0.1, foot: { rings: 3, flare: 0.8, rise: 1, blend: 0.25 }, r: (q) => 1.1 - 0.7 * q, paint: (q, _a, _k, p) => { p.pale = 0.6 * (1 - q); p.tip = 0.7 * q; } }));
  return { mode: 'drift', tissue: { soft: 'mantle', scale: 0.35, print: 0.05, stain: 0.35, relief: 0.9, rate: 1 } };
}

function krait({ parts, rings, P, U }: Make): Made {
  // Laticauda and Hydrophis: a snake of the sea ties itself in a knot to rub off its skin and its
  // barnacles. Tiles of scale all round, black hoops, a tail like an oar.
  const { pts, clear } = openKnot(P, U, 4), r = Math.min(0.125 + 0.05 * P.size, 0.5 * clear), L = pts.reduce((s, p, i) => (i ? s + p.distanceTo(pts[i - 1]) : 0), 0), around = 14, tile = (TAU * r) / around * 1.35, rows = Math.round(Math.min(L / tile, 150)), hoops = 17 + Math.round(24 * U(1)), duty = 0.42 + 0.3 * U(2), saddle = U(3) < 0.35;
  const hl = (r * 3) / L, girth = (u: number) => lerp(0.52, 0.86, ease(0, hl * 0.35, u)) + 0.14 * bump(u - hl * 0.62, hl * 0.26) - 0.16 * bump(u - hl * 1.3, hl * 0.4) + 0.14 * ease(hl, hl * 5, u) - 0.4 * ease(0.72, 0.94, u);
  const scale = (u: number, a: number) => {
    const col = (a / TAU) * around, i = Math.floor(col), x = Math.abs(col - i - 0.5) * 2, y = (((u * rows + (i % 2) * 0.5) % 1) + 1) % 1;
    return { x, y, e: Math.max(x ** 3, Math.abs(y * 2 - 1) ** 3) };
  };
  const body = limb({
    points: pts, dorsal: KNOT_AXIS, rows: 640, sides: 56, selfRoom: true, balls: 90, g: (u) => u, r: (u) => r * girth(u),
    oval: [1, 1],
    form: (u, a) => {
      const on = ease(hl * 0.7, hl * 1.3, u), k = scale(u, a), oar = ease(0.88, 0.955, u) * (1 - 0.45 * ease(0.98, 1, u)), c = Math.cos(a) ** 2;
      const head = 1 - ease(hl, hl * 1.5, u), flat = 1 - 0.24 * head * c;
      return (flat + oar * (1.25 * (1 - c) - 0.62 * c)) * (1 + on * (0.045 * (1 - k.e) + 0.03 * (k.y - 0.5)));
    },
    paint: (u, a, _s, p) => {
      const k = scale(u, a), on = ease(hl * 0.7, hl * 1.3, u), w = ((((u - hl) * hoops) % 1) + 1) % 1, belly = ease(0.2, 0.9, -Math.cos(a)), d = duty * (saddle ? 1 - 0.75 * belly : 1 - 0.25 * belly), hoop = ease(d / 2 + 0.05, d / 2 - 0.05, Math.abs(w - 0.5));
      const mask = bump(u - hl * 0.62, hl * 0.3) * ease(-0.2, 0.3, Math.cos(a));
      p.mark = 0.97 * Math.max(hoop * ease(hl * 1.05, hl * 1.25, u), mask); p.tip = 0.85 * ease(hl * 0.42, hl * 0.2, u) + 0.35 * bump(Math.abs(w - 0.5) - d / 2 - 0.07, 0.05) * (1 - p.mark) * on;
      p.pale = 0.75 * belly * (1 - p.mark) + 0.22 * on * (1 - k.e) * (1 - p.mark); p.hollow = 0.6 * on * ease(0.5, 0.95, k.e);
      // The line of the mouth, and a nostril each side of the snout.
      p.deep = 0.9 * bump(Math.abs(turnTo(a, 0)) - 1.75, 0.07) * ease(hl * 0.75, hl * 0.55, u) + 0.9 * bump(u - hl * 0.1, hl * 0.035) * bump(Math.abs(turnTo(a, 0)) - 0.6, 0.14);
    },
  });
  parts.push(body);
  for (const z of [-1, 1]) { const f = body.frame(hl * 0.44), o = f.side.clone().multiplyScalar(z).addScaledVector(f.dorsal, 0.75).addScaledVector(f.tangent, -0.15).normalize(); parts.push(eye(rings, parts.length, f.point.clone().addScaledVector(o, r * 0.62), o, r * 0.17, { g: 0, stalk: 0.55, on: body, paint: (_u, _a, _s, p) => { p.mark = 0.8; } })); }
  return { mode: 'drift', tissue: { soft: 'leather', scale: 0.32, print: 0, stain: 0.3, relief: 0.8, rate: 0.8 } };
}

function plait({ parts, rings, P, U }: Make): Made {
  // Garden eels, three of them, in a true plait bent into an open hoop: heads out at one end, tails
  // at the other.
  const r = 0.115 + 0.03 * P.size, turns = 2.4 + 0.9 * P.whorl, wide = r * 1.75, high = r * 1.22, R = 0.86 + 0.12 * U(1), arc = 4.5 + 0.4 * U(2), lead = 1.2 + U(3) * 0.9, [E1, E2] = basis(KNOT_AXIS), design = Math.floor(4 * U(4)), flip = U(5) < 0.5 ? -1 : 1;
  const ex = E1.clone().multiplyScalar(flip);
  for (let k = 0; k < 3; k++) {
    const ph = (k / 3) * TAU, at = (t: number) => { const b = lead + arc * t, q = turns * TAU * t + ph, o = ex.clone().multiplyScalar(Math.cos(b)).addScaledVector(E2, Math.sin(b)); return o.multiplyScalar(R + wide * Math.sin(q)).addScaledVector(KNOT_AXIS, high * Math.sin(2 * q)); };
    const mid: Vector3[] = []; for (let i = 0; i <= 90; i++) mid.push(at(i / 90));
    const leave = (e: Vector3, d: Vector3, l: number, j: number, rank: number) => { const away = e.clone().normalize(), out: Vector3[] = [], x = e.clone(), h = d.clone(); for (let i = 1; i <= 24; i++) { const t = i / 24; h.addScaledVector(away, (0.03 + 0.055 * rank) * (1 - 0.4 * t)).addScaledVector(KNOT_AXIS, 0.045 * Math.sin(t * 4 + j)).addScaledVector(V(0, 1, 0), 0.035 * Math.sin(t * 5 + j * 2)).normalize(); x.addScaledVector(h, l / 24); out.push(x.clone()); } return out; };
    // The strand on the outside bends out the most, so the three part like fingers.
    const rank = (p: Vector3) => (p.length() - R) / wide + 0.9;
    const head = leave(mid[0], mid[0].clone().sub(mid[1]).normalize(), 0.72 + 0.4 * U(6, k), k * 2 + 6 * U(7), rank(mid[0])), tail = leave(mid[90], mid[90].clone().sub(mid[89]).normalize(), 0.6 + 0.6 * U(8, k), k * 2, rank(mid[90]));
    const pts = [...head.reverse(), ...mid, ...tail], L = pts.reduce((s, p, i) => (i ? s + p.distanceTo(pts[i - 1]) : 0), 0), hl = (r * 3.4) / L, bands = Math.round(22 + 16 * U(9)), seed = U(10, k) * 9;
    const body = limb({
      points: pts, dorsal: KNOT_AXIS, rows: 330, sides: 28, selfRoom: true, balls: 70, g: (u) => u,
      r: (u) => r * (lerp(0.55, 1, ease(0, hl * 0.6, u)) + 0.12 * bump(u - hl * 0.75, hl * 0.3) - 0.62 * ease(0.5, 1, u)),
      // A low fin runs down the back from behind the head.
      form: (u, a) => 1 + 0.5 * ease(hl * 1.5, hl * 2.6, u) * ease(1, 0.96, u) * bump(turnTo(a, 0), 0.16) * (1 + 0.12 * Math.sin(u * 420)) - 0.05 * bump(Math.abs(turnTo(a, 0)) - 1.75, 0.12) * ease(hl * 0.6, hl * 0.4, u),
      paint: (u, a, _s, p) => {
        const top = Math.abs(turnTo(a, 0)), back = ease(-0.7, 0.2, Math.cos(a)), fin = bump(top, 0.14) * ease(hl * 1.5, hl * 2.6, u);
        const w = (((u * bands) % 1) + 1) % 1, x = u * 62 * (L / 6), c = (a / TAU) * 9, i = Math.floor(x), dx = x - i - 0.5, dc = ((c + (i % 2) * 0.5) % 1) - 0.5, rnd = Math.abs(Math.sin(i * 12.99 + Math.floor(c + (i % 2) * 0.5) * 78.2 + seed)) ;
        const m = design === 0 ? ease(0.31, 0.24, Math.abs(w - 0.5) + 0.05 * Math.sin(a * 2)) : design === 1 ? ease(0.36, 0.24, Math.hypot(dx, dc) / (0.6 + 0.6 * rnd)) * back : design === 2 ? bump(top - 1.05, 0.2) : ease(0.1, 0.5, Math.sin(u * bands * 5 + 2.2 * Math.sin(3 * a + u * 40)) * Math.cos(2 * a + u * 25)) * back;
        const blot = design === 1 ? bump(u - hl * 2.7, hl * 0.42) * bump(top - 1.3, 0.55) : 0;
        p.mark = 0.95 * Math.max(m * ease(hl * 0.25, hl * 0.5, u), blot); p.pale = 0.55 * (1 - back) * (1 - p.mark); p.tip = Math.max(0.9 * fin, 0.8 * ease(hl * 0.3, hl * 0.08, u)); p.thin = 0.15 + 0.6 * fin; p.mark *= 1 - fin;
        p.deep = 0.9 * bump(top - 1.75, 0.09) * ease(hl * 0.55, hl * 0.4, u); p.hollow = 0.5 * bump(u - hl * 1.5, hl * 0.1) * bump(top - 1.6, 0.35);
      },
    });
    parts.push(body);
    for (const z of [-1, 1]) { const f = body.frame(hl * 0.42), o = f.side.clone().multiplyScalar(z).addScaledVector(f.dorsal, 0.7).normalize(); parts.push(eye(rings, parts.length, f.point.clone().addScaledVector(o, r * 0.62), o, r * 0.3, { g: 0, stalk: 0.6, on: body, paint: (u, a, _s, p) => { p.tip = 0.7 * u; p.pale = 0.4 * ease(0.2, 1, Math.cos(8 * a)); } })); }
  }
  return { mode: 'drift', tissue: { soft: 'mantle', scale: 0.4, print: 0.04, stain: 0.2, relief: 0.6, rate: 1 } };
}

function salp({ parts, P, U }: Make): Made {
  // A chain of clear barrels, budded one from the next and still holding on by their sides.
  const shape = Math.floor(U(1) * 3), n = shape === 1 ? 9 + Math.round(6 * P.count) : 18 + Math.round(14 * P.count), s = (shape === 1 ? 0.34 : 0.2) * (0.85 + 0.3 * P.size), long = s * (2.7 + 0.9 * U(2)), hoops = 4 + Math.floor(5 * U(3)), A = V(0.15, 0.45, 0.88).normalize(), [E1, E2] = basis(A);
  // Neighbours touch: seats are laid by arc length, one body width apart.
  const arc: { p: Vector3; d: Vector3; l: Vector3; k: number }[] = [];
  let a = shape === 0 ? 0.6 : 0;
  for (let i = 0; i < n; i++) {
    const k = shape === 0 ? lerp(0.62, 1.15, i / n) : 1, step = 1.72 * s * k;
    if (shape === 1) { const b = (i / n) * TAU, o = E1.clone().multiplyScalar(Math.cos(b)).addScaledVector(E2, Math.sin(b)); arc.push({ p: o.clone().multiplyScalar(Math.max((step * n) / TAU, long * 0.55)), d: o.clone().addScaledVector(A, 0.3).normalize(), l: A, k }); continue; }
    const pitch = shape === 0 ? (long * 0.92) / TAU : (long * 1.05) / TAU, R = shape === 0 ? 0.32 + pitch * a : 0.5 + 0.2 * U(4);
    if (shape === 0) { const o = E1.clone().multiplyScalar(Math.cos(a)).addScaledVector(E2, Math.sin(a)); arc.push({ p: o.clone().multiplyScalar(R), d: o.clone().addScaledVector(A, 0.55).normalize(), l: new Vector3().crossVectors(A, o), k }); }
    else { const h = V(Math.cos(a), 0, Math.sin(a)); arc.push({ p: h.clone().multiplyScalar(R).setY(pitch * a * 0.62), d: h.clone().add(V(0, 0.45, 0)).normalize(), l: V(-h.z, 0, h.x), k }); }
    a += step / R;
  }
  if (shape === 2) { const mid = arc[n - 1].p.y / 2; for (const x of arc) x.p.y -= mid; }
  const inner: Part[] = [], outer: Part[] = [], plugs: Stem[] = [];
  const beat = (i: number, u: number, p: Paint) => { const m = 0.1 * s * arc[i].k * Math.sin(Math.PI * u), { d } = arc[i]; p.fx = -d.x * m; p.fy = -d.y * m; p.fz = -d.z * m; p.phase = -i * 0.5; };
  for (let i = 0; i < n; i++) {
    const { p: c, d, l, k } = arc[i], r = s * k, L = long * k, b = c.clone().addScaledVector(d, -L / 2), side = l.clone().addScaledVector(d, -l.dot(d)).normalize(), g = i / n;
    const pulse = (p: Paint, u: number) => beat(i, u, p), girth = 0.94 + 0.14 * U(20, i), skew = 0.85 + 0.3 * U(21, i), turn = TAU * U(22, i), reach = 0.13 * (U(23, i) - 0.5), tip = Math.PI / 2 + 0.7 * (U(24, i) - 0.5);
    // Muscle bands: not one spacing for all, they crowd towards the mouths.
    const band = (t: number) => bump((((t + 0.035 * Math.sin(TAU * t + turn) + 0.02 * Math.sin(2 * TAU * t)) * hoops) % 1 + 1) % 1 - 0.5, 0.24);
    const gut = b.clone().addScaledVector(d, L * 0.17).addScaledVector(side, -r * 0.45);
    inner.push(turned({ base: gut.clone().addScaledVector(d, -r * 0.3), axis: d, rows: 22, sides: 22, g, ring: (u, a, q) => { q[0] = r * 0.36 * Math.sin(Math.PI * u) ** 0.6 * (1 + 0.1 * Math.cos(3 * a + u * 6)); q[1] = r * 0.72 * u; }, paint: (u, a, _s, p) => { p.tip = 0.95; p.deep = 0.35 * ease(0, 1, Math.sin(3 * a + 7 * u)); pulse(p, 0.2); } }));
    // The gill bar, slung from floor to roof across the whole barrel.
    inner.push(limb({ points: [gut.clone().addScaledVector(d, r * 0.2), c.clone(), b.clone().addScaledVector(d, L * 0.86).addScaledVector(side, r * 0.62)], rows: 72, sides: 7, g, r: () => r * 0.075, form: (u) => 1 + 0.35 * Math.sin(u * 90), paint: (u, _a, _s, p) => { p.pale = 0.85; p.mark = 0.3 * Math.max(0, Math.sin(u * 90)); pulse(p, 0.5); } }));
    outer.push(turned({
      base: b, axis: d, dorsal: side, rows: 44, sides: 26, g,
      ring: (u, a, q) => {
        // A barrel that closes to two small mouths, one drawn up towards the back and one down, each with a soft rolled lip that is never level.
        const t = clamp01((u - 0.14) / 0.72), end = clamp01(Math.abs(u - 0.5) * (1 / 0.14) - 0.36 / 0.14), z = u < 0.5 ? -1 : 1, roll = clamp01(end / 0.6) * Math.PI, deep = clamp01((end - 0.6) / 0.4), near = z > 0 ? ease(0.74, 1, t) : ease(0.26, 0, t);
        const belly = Math.sin(Math.PI * clamp01(0.04 + 0.92 * t ** skew)) ** 0.72, flare = z > 0 ? ease(0.9, 1, t) : ease(0.1, 0, t), wide = 0.46 + 0.54 * belly + 0.07 * flare, wave = near * (Math.cos(2 * a + turn * z) + 0.6 * Math.cos(3 * a - 2 * turn * z));
        q[0] = r * (girth * wide * (1 - 0.045 * band(t)) * (1 + 0.05 * Math.cos(2 * a) + 0.06 * Math.cos(a - turn) * Math.sin(Math.PI * t) + 0.05 * wave) + 0.17 * near * z * Math.cos(a - tip) - 0.05 * (1 - Math.cos(roll)) - 0.1 * deep);
        q[1] = L * (t + 2 * reach * (t - 0.4) - 0.1 * z * deep) + z * r * (0.07 * Math.sin(roll) + 0.025 * wave) + 0.14 * r * near * Math.cos(a - tip);
      },
      paint: (u, a, _s, p) => { const t = clamp01((u - 0.14) / 0.72), hoop = band(t) ** 2 * ease(-0.75, -0.3, Math.cos(a)) * ease(0.03, 0.1, t) * ease(0.99, 0.93, t); p.thin = 0.95; p.pale = 0.8 * Math.max(hoop, bump(u - 0.1, 0.03), bump(u - 0.9, 0.03)); p.mark = 0.12; pulse(p, u); },
    }));
  }
  // Pegs of flesh hold the chain: two from the flank of each animal into the next, or a touch would part them.
  for (let i = 0; i < (shape === 1 ? n : n - 1); i++) for (const z of [-1, 1]) {
    const j = (i + 1) % n, at = (k: number) => arc[k].p.clone().addScaledVector(arc[k].d, z * 0.2 * long * arc[k].k), from = at(i), to = at(j);
    plugs.push({ on: nearest(outer[i], from.clone().lerp(to, 0.5)), from, to: to.lerp(from, 0.25), r: s * arc[i].k * (0.13 + 0.04 * U(9, i * 2 + (z > 0 ? 1 : 0))), g: i / n, phase: i });
  }
  outer.push(thicket(plugs, { rows: 5, sides: 9, tip: 0.6, foot: { rings: 3, flare: 1.1, rise: 0.3, blend: 0.9 }, r: (q) => 1 - 0.25 * bump(q - 0.4, 0.25), paint: (_q, _a, k, p) => { p.thin = 0.8; p.pale = 0.3; beat(plugs[k].phase!, 0.5, p); } }));
  parts.push(...inner, ...outer);
  return { mode: 'drift', tissue: { soft: 'jelly', scale: 0.5, print: 0, stain: 0.08, clear: 1.1, relief: 0.35, rate: 1.7 } };
}

function manytail({ parts, rings, P, U }: Make): Made {
  // Syllis ramosa and Ramisyllis: one head, and a body that forks at every few joints.
  const A = V(0.12, 0.35, 0.92).normalize(), [E1, E2] = basis(A), r0 = 0.062 + 0.022 * P.size, cirri: Stem[] = [], most = 18 + Math.round(16 * P.count), wind = 0.5 + 0.9 * P.whorl, seg = r0 * 0.75;
  let used = 0;
  const later: (() => void)[] = [];
  const grow = (from: Vector3, an: number, len: number, r: number, depth: number, hand: number, u0: number, stock?: { part: Sweep; u: number; r: number }) => {
    const id = used++, steps = Math.max(8, Math.round(len / 0.06)), pts = [from.clone()], p = from.clone(); let a = an;
    for (let i = 1; i <= steps; i++) { const t = i / steps; a += (hand * (depth ? wind * 0.55 : wind) * (0.5 + 1.7 * t) * len) / steps; p.addScaledVector(E1, (Math.cos(a) * len) / steps).addScaledVector(E2, (Math.sin(a) * len) / steps).addScaledVector(A, 0.02 * Math.sin(id * 2.1 + t * 4)); pts.push(p.clone()); }
    const joints = Math.round(len / (seg * 1.5)), g = (u: number) => clamp01(u0 + 0.25 * u);
    const part = limb({ points: pts, dorsal: A, rows: Math.min(joints * 4, 150), sides: 12, close: depth === 0 ? 'both' : 'end', balls: 14, g, r: (u) => r * (1 - 0.6 * ease(0.35, 1, u)), oval: [0.8, 1.08], form: (u) => 0.84 + 0.22 * Math.abs(Math.sin(u * joints * Math.PI)) ** 0.6, paint: (u, q, _s, w) => { const j = Math.abs(Math.sin(u * joints * Math.PI)); w.hollow = 0.5 * (1 - ease(0, 0.45, j)); w.mark = 0.75 * bump(turnTo(q, 0), 0.35) * ease(0.3, 0.8, j) + 0.2 * (Math.floor(u * joints) % 3 === 0 ? 1 : 0); w.pale = 0.4 * ease(0.7, 1, j) * ease(0.2, 0.8, Math.abs(Math.sin(q))); w.thin = 0.4; w.tip = 0.5 * ease(0.9, 1, u); } });
    // A tail buds from the flank of its stock: the skin of one runs over into the other.
    if (stock) grafted(part, { ...flank(stock.part, stock.u, pts[1].clone().sub(from)), u: stock.part.grown?.(stock.u) ?? stock.u }, { rings: 3, flare: 0.5, blend: 0.12, from: Math.min((stock.r * 0.8) / len, 0.3) });
    parts.push(part);
    for (let k = 1; k < joints; k++) for (const z of [-1, 1]) { if (cirri.length > 1100) break; const u = k / joints, f = part.frame(u), rr = r * (1 - 0.6 * ease(0.35, 1, u)), d = f.side.clone().multiplyScalar(z).addScaledVector(f.dorsal, 0.35 * Math.sin(k)), l = rr * (2.1 + 1.6 * P.fringe) * (k % 2 ? 1 : 0.65); if (stock && u * len < stock.r * 1.6) continue; cirri.push({ on: { ...flank(part, u, d), u: part.grown?.(u) ?? u }, from: f.point.clone().addScaledVector(d, rr * 0.6), via: f.point.clone().addScaledVector(d, l * 0.8).addScaledVector(f.dorsal, rr * 0.7), to: f.point.clone().addScaledVector(d, l * 1.2).addScaledVector(f.tangent, l * 0.3), r: rr * 0.2, g: g(u), phase: u * 8 + id }); }
    if (depth < 5) for (let k = 0; k < (depth ? 3 : 5) && used < most; k++) { const u = (depth ? 0.3 : 0.16) + (depth ? 0.55 : 0.76) * ((k + 0.6 * U(20 + depth, id * 5 + k)) / (depth ? 3 : 5)), i = Math.round(u * steps), dir = pts[Math.min(i + 1, steps)].clone().sub(pts[i]), at = Math.atan2(dir.dot(E2), dir.dot(E1)), z = (k + depth) % 2 ? 1 : -1; later.push(() => { if (used < most) grow(pts[i], at + z * (0.75 + 0.35 * U(30 + depth, id * 5 + k)), len * (depth ? 0.55 + 0.25 * U(40 + depth, id * 5 + k) : 0.42 + 0.22 * U(40, k)), r * 0.86, depth + 1, z, g(u), { part, u, r: r * (1 - 0.6 * ease(0.35, 1, u)) }); }); }
    return part;
  };
  const start = E1.clone().multiplyScalar(-1.25).addScaledVector(E2, 0.35), main = grow(start, -0.5, 2.6 + 0.5 * P.reach, r0, 0, 1, 0), f = main.frame(0.004);
  while (later.length) later.shift()!();
  for (const z of [-1, 1]) { parts.push(eye(rings, parts.length, main.frame(0.025).point.clone().addScaledVector(f.side, z * r0 * 0.6).addScaledVector(A, r0 * 0.55), f.side.clone().multiplyScalar(z * 0.7).add(A).normalize(), r0 * 0.24, { g: 0, stalk: 0.6, on: main })); for (let j = 0; j < 2; j++) cirri.push({ on: nearest(main, f.point.clone().addScaledVector(f.side, z * r0 * 0.3 * (j + 1))), from: f.point.clone().addScaledVector(f.side, z * r0 * 0.3 * (j + 1)), via: f.point.clone().addScaledVector(f.side, z * r0 * 2.2 * (j + 0.6)).addScaledVector(f.tangent, -r0 * 3), to: f.point.clone().addScaledVector(f.side, z * r0 * 4 * (j + 0.4)).addScaledVector(f.tangent, -r0 * 5).addScaledVector(A, r0 * 2), r: r0 * 0.24, g: 0, phase: j }); }
  parts.push(thicket(cirri, { rows: 6, sides: 5, sway: 0.09, foot: { rings: 2, flare: 0.8, rise: 1, blend: 0.2 }, r: (q) => (1.2 - 0.5 * q) * (0.75 + 0.45 * Math.abs(Math.sin(q * 6 * Math.PI))), paint: (q, _a, _k, p) => { p.pale = 0.6 * (1 - q); p.tip = 0.75 * q; p.thin = 0.5; } }));
  return { mode: 'drift', tissue: { soft: 'mantle', scale: 0.35, print: 0, stain: 0.35, relief: 0.8, rate: 1.3 } };
}

const MAKE: Record<Form, (m: Make) => Made> = { ribbon, hag, serpent, salp, manytail, fireworm, krait, plait };

export function knot(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 1000 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)] ?? HEIRS[Math.floor(U(4) * HEIRS.length)], parts: Part[] = [], rings: Ring[] = [];
  const made = MAKE[form]({ parts, rings, P: genome.plan, U: (i, j) => U(10 + i, j) });
  return {
    kind: 'spiral', mode: made.mode, body: new Body(parts, { origin: V(0, 1.4, 0), dir: V(0, -1, 0), length: 2.8 }), zones: BARE, zoneAt: bare, rings, frills: [], budget: 200, room: false,
    family: `knot ${form}`, oddity: form, tissue: { ...made.tissue, dye: dyed(DYES[form], U(1), [U(2), U(3)], 0.2) },
  };
}
