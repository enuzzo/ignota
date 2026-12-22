import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { sweep } from '../anatomy';
import { Body, basis, type Paint, type Part } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, bare, bump, clamp01, curve, dyed, ease, eye, lerp, limb, perch, rooted, thicket, turned, turnTo, type Dye, type Stem } from './kit';
import { TAU, V } from './shared';
import type { MotionMode, Plan, Ring } from './types';

/**
 * Nodus: animals that wind, loop and grip (docs/FAUNA-NOTES.md, part 7). A ribbon worm in a real
 * knot, with a head and a tail; a hagfish that ties itself to pull free; a snake star wound round
 * a sea whip; a ring-armoured seahorse; a chain of salps; the worm with one head and many tails.
 */
type Form = 'ribbon' | 'hag' | 'serpent' | 'horse' | 'salp' | 'manytail';
const FORMS: Form[] = ['ribbon', 'serpent', 'horse', 'salp', 'manytail', 'hag'];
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
  horse: [
    [[0.8, 0.15, 88], [0.52, 0.12, 60], [0.96, 0.04, 95], [0.7, 0.17, 55], [0.7, 0.15, 60]],
    [[0.62, 0.17, 35], [0.38, 0.13, 25], [0.95, 0.03, 60], [0.85, 0.13, 85], [0.6, 0.19, 30]],
    [[0.62, 0.07, 130], [0.36, 0.07, 140], [0.93, 0.05, 110], [0.75, 0.14, 100], [0.55, 0.11, 110]],
    [[0.55, 0.12, 320], [0.34, 0.1, 310], [0.95, 0.02, 330], [0.78, 0.13, 30], [0.55, 0.16, 350]],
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
};

interface Make { parts: Part[]; rings: Ring[]; P: Genome['plan']; U(i: number, j?: number): number }
interface Made { tissue: Omit<TissueSpec, 'dye'>; mode: MotionMode }

/** Torus knots (p turns round the axis, q round the ring). Frozen, read by `plan.curve`. */
const KNOTS: readonly [number, number][] = [[2, 3], [2, 5], [3, 4], [3, 5], [2, 7], [3, 7]];

/** A torus knot cut on its outer side, both ends let go: a rope that can be untied by its owner. */
function openKnot(P: Genome['plan'], U: Make['U'], limit: number): { pts: Vector3[]; clear: number } {
  const [p, q] = KNOTS[Math.min(Math.floor(P.curve * limit), KNOTS.length - 1)], a = 0.36 + 0.12 * P.gap, A = V(0.2, 0.42, 0.9).normalize(), [E1, E2] = basis(A), S = 1.02, roll = U(90) * TAU;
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
  parts.push(thicket(barbs, { rows: 9, sides: 8, sway: 0.1, r: (q) => 1.2 - 0.75 * q, paint: (q, _a, _k, p) => { p.tip = 0.8 * q; p.pale = 0.3; p.thin = 0.3; } }));
  return { mode: 'drift', tissue: { soft: 'mantle', scale: 0.5, print: 0.12, stain: 0.45, relief: 0.6, rate: 0.7 } };
}

function serpent({ parts, P, U }: Make): Made {
  parts.push(perch(0.44, Math.floor(U(1) * 97), 0.5));
  const H = 2.6 + 0.5 * P.tall, bend = 0.3 * (U(2) - 0.5), rw = 0.065 + 0.02 * P.size, ra = 0.062 + 0.024 * P.size, line = curve([V(0, 0.05, 0), V(bend, H * 0.35, 0.08), V(-bend * 0.6, H * 0.7, -0.05), V(bend, H, 0.1)], 60);
  const whip = limb({ points: line, dorsal: V(0, 0, 1), rows: 90, sides: 12, close: 'end', r: (u) => rw * (1.3 - 0.75 * u), form: (u, a) => 1 + 0.06 * Math.sin(u * 90 + a * 3), paint: (_u, a, _s, p) => { p.shell = 1; p.tip = 0.75; p.deep = 0.35 + 0.2 * Math.sin(a * 3); } });
  parts.push(whip);
  // Twigs of the sea whip, so there is something to hold on to.
  for (let i = 0; i < 4; i++) { const f = whip.frame(0.4 + 0.15 * i), a = i * 2.4 + 6 * U(3), d = f.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a)), l = 0.5 + 0.4 * U(4, i); parts.push(limb({ points: curve([f.point, f.point.clone().addScaledVector(d, l * 0.6).add(V(0, l * 0.3, 0)), f.point.clone().addScaledVector(d, l * 0.75).add(V(0, l * 0.95, 0))], 10), rows: 24, sides: 8, close: 'end', r: (u) => rw * (0.6 - 0.3 * u), paint: (_u, _a, _s, p) => { p.shell = 1; p.tip = 0.75; p.deep = 0.3; } })); }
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
    for (let k = 3; k < joints; k += 2) for (const z of [-1, 1]) { const g = arm.frame(k / joints), l = ra * (1.1 - 0.72 * (k / joints)), d = g.side.clone().multiplyScalar(z).addScaledVector(g.dorsal, 0.25).addScaledVector(g.tangent, 0.4).normalize(); spines.push({ from: g.point.clone().addScaledVector(d, l * 0.8), to: g.point.clone().addScaledVector(d, l * 1.9), r: l * 0.2 }); }
  }
  parts.push(thicket(spines, { rows: 2, sides: 5, r: (q) => 1.2 - 0.9 * q, paint: (_q, _a, _k, p) => { p.shell = 1; p.pale = 0.8; } }));
  parts.push(turned({
    base: c.clone().addScaledVector(face, -R * 0.3), axis: face, dorsal: up, rows: 38, sides: 80, thick: R * 0.4,
    ring: (u, a, q) => { const th = u * Math.PI, five = Math.cos(5 * (a - 0.3)), s = Math.sin(th) ** 0.75, rib = Math.max(0, five) ** 3 * bump(u - 0.68, 0.14); q[0] = R * s * (1 + 0.13 * five); q[1] = R * (0.3 - 0.36 * Math.cos(th)) + R * 0.13 * rib; },
    paint: (u, a, _s, p) => { const five = Math.cos(5 * (a - 0.3)), rib = Math.max(0, five) ** 3 * bump(u - 0.68, 0.16); p.shell = 1; p.pale = 0.85 * rib; p.mark = 0.9 * ease(0.5, 0.75, u) * (1 - rib) * ease(-0.5, 0.2, Math.sin(u * 40)); p.hollow = 0.3 * (1 - rib); },
  }));
  rooted(parts, 0.2, H, 0.5);
  return { mode: 'rooted', tissue: { soft: 'mantle', hard: 'stereom', scale: 0.4, hardScale: 0.22, print: 0, stain: 0.4, relief: 0.9, rate: 0.6 } };
}

function horse({ parts, rings, P, U }: Make): Made {
  // Hippocampus: a skeleton worn outside, ring by ring, with a knob where rings and ridges cross.
  const L = 0.9 + 0.35 * P.tall, belly = 0.2 + 0.14 * P.size, all = 46, curl = 1.35 + 0.9 * P.whorl, spiny = U(1), weed = U(2) < 0.4, bow = 0.12 + 0.16 * U(3);
  const pts: Vector3[] = [V(0.02, L * 0.98, 0), V(-0.13, L * 0.86, 0), V(-bow, L * 0.55, 0), V(-bow * 0.5, L * 0.18, 0), V(0.02, -L * 0.12, 0)];
  const p0 = pts[4].clone(), d = V(0.12, -1, 0).normalize(), z = V(0, 0, 1), len = 1.9 + 0.5 * P.reach;
  for (let i = 1; i <= 70; i++) { const t = i / 70; d.applyAxisAngle(z, (0.35 + curl * TAU * 1.55 * t ** 1.4) / 70 * (t > 0.2 ? 1 : 0.2)); p0.addScaledVector(d, (len / 70) * (1.25 - 0.8 * t)).add(V(0, 0, 0.0035 * t)); if (i % 5 === 0) pts.push(p0.clone()); }
  const line = curve(pts, 170), split = 0.36;
  const ringAt = (u: number) => u * all, knob = (u: number, a: number) => { const seven = u < split ? 7 : 4; return bump((((ringAt(u) % 1) + 1) % 1) - 0.5, 0.17) * Math.max(0, Math.cos(seven * a)) ** 6; };
  const body = limb({
    points: line, dorsal: V(-1, 0.001, 0), rows: 300, sides: 42, balls: 50, selfRoom: true, close: 'end', g: (u) => u,
    r: (u) => belly * (u < split ? 0.46 + 0.58 * Math.sin(Math.PI * clamp01(0.06 + (u / split) * 0.86)) : lerp(0.52, 0.12, ((u - split) / (1 - split)) ** 0.65)), oval: [1.12, 0.78],
    form: (u, a) => { const k = (((ringAt(u) % 1) + 1) % 1), seven = u < split ? 7 : 4; return 0.94 + 0.09 * bump(k - 0.5, 0.2) + 0.05 * Math.cos(seven * a) + (0.1 + 0.4 * spiny ** 2) * knob(u, a); },
    paint: (u, a, _s, p) => { const k = (((ringAt(u) % 1) + 1) % 1), b = knob(u, a); p.shell = 1; p.pale = Math.max(0.85 * b, 0.5 * ease(-0.4, -1, Math.cos(a)) * (1 - ease(split * 0.9, split * 1.2, u))); p.hollow = 0.55 * bump(k, 0.16) + 0.55 * bump(k - 1, 0.16); p.mark = 0.75 * (1 - b) * ease(-0.1, 0.5, Math.sin(u * 28 + 2 * Math.sin(a))) ; p.tip = 0.35 * ease(0.5, 1, Math.sin(u * 90)) * ease(split, split + 0.1, u); },
  });
  parts.push(body);
  // Head: cheek, long snout, coronet.
  const h0 = V(-0.02, L * 0.96, 0), look = V(1, -0.42 - 0.3 * U(4), 0).normalize(), top = V(-look.y, look.x, 0), HL = 0.62 + 0.2 * U(5), hr = belly * 0.72;
  const head = limb({ points: [h0.clone().addScaledVector(look, -0.14).addScaledVector(top, 0.06), h0.clone().addScaledVector(look, HL * 0.4), h0.clone().addScaledVector(look, HL)], dorsal: top, rows: 70, sides: 32, g: 0, r: (u) => hr * lerp(0.95, 0.3, ease(0.22, 0.55, u)) * (1 + 0.45 * bump(u - 1, 0.07)), oval: [1.12, 0.78], form: (u, a) => 1 + 0.12 * bump(u - 0.33, 0.06) * Math.max(0, Math.cos(a)) + 0.05 * Math.cos(6 * a) * (1 - u), paint: (u, a, _s, p) => { p.shell = 1; p.mark = 0.7 * ease(0.2, 0.8, Math.sin(u * 34)) * ease(0.45, 0.6, u) + 0.3 * ease(0, 1, Math.cos(a)); p.pale = 0.5 * ease(0.2, 0.9, -Math.cos(a)); p.deep = 0.7 * ease(0.985, 1, u); } });
  parts.push(head);
  for (const s of [-1, 1]) { const at = head.frame(0.3), o = at.side.clone().multiplyScalar(s).addScaledVector(at.dorsal, 0.35).normalize(); parts.push(eye(rings, parts.length, at.point.clone().addScaledVector(o, hr * 0.7), o, hr * 0.27, { g: 0, stalk: 0.8, paint: (u, a, _s, p) => { p.pale = 0.6 * ease(0.3, 1, Math.cos(9 * a)) * u; } })); }
  const horns: Stem[] = [], crown = head.frame(0.08), cb = crown.point.clone().addScaledVector(top, hr * 0.85);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, o = look.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)); horns.push({ from: cb.clone().addScaledVector(o, 0.02), to: cb.clone().addScaledVector(o, 0.075 + 0.05 * spiny).addScaledVector(top, 0.12 + 0.12 * U(6)), r: 0.036, g: 0 }); }
  // Skin flaps, on some: weed grown by the animal itself.
  if (weed) for (let i = 0; i < 17; i++) { const u = i < 3 ? 0.01 : 0.06 + 0.055 * i, f = body.frame(clamp01(u)), sd = i % 2 ? 1 : -1, o = f.dorsal.clone().addScaledVector(f.side, 0.55 * sd), l = 0.16 + 0.26 * U(7, i), rr = belly * (u < split ? 0.8 : 0.4), b = f.point.clone().addScaledVector(o.normalize(), rr); horns.push({ from: b, via: b.clone().addScaledVector(o, l * 0.6), to: b.clone().addScaledVector(o, l).add(V(0, l * 0.5, 0)), r: 0.026, g: u, phase: i }); for (const w of [-1, 1]) horns.push({ from: b.clone().addScaledVector(o, l * 0.5), to: b.clone().addScaledVector(o, l * 0.8).addScaledVector(f.tangent, w * l * 0.45), r: 0.02, g: u, phase: i }); }
  parts.push(thicket(horns, { rows: 5, sides: 7, r: (q) => 1.15 - 0.75 * q, sway: weed ? 0.05 : 0, paint: (q, _a, _k, p) => { p.pale = 0.35; p.tip = 0.8 * q; p.thin = 0.3 * q; } }));
  // Fins: a fan on the back that rows, one behind each cheek.
  const fin = (base: Vector3[], out: Vector3, wide: number, rays: number, g: number, ph: number, rate: number) => parts.push(sweep({
    points: base, dorsal: out, rows: rays * 5, sides: 18, g, radius: () => 0.02,
    section: (u, a, w) => { const x = (1 - Math.cos(a)) / 2, r = 0.5 + 0.5 * Math.cos(u * rays * TAU), l = wide * Math.sin(Math.PI * clamp01(0.12 + 0.76 * u)) ** 0.5 * (0.93 + 0.07 * r); w[0] = x * l - 0.02; w[1] = Math.sin(a) * (0.007 + 0.009 * r ** 3 * (1 - x)); w[2] = 0; },
    paint: (u, a, _s, p) => { const x = (1 - Math.cos(a)) / 2, r = 0.5 + 0.5 * Math.cos(u * rays * TAU), m = wide * 0.2 * x * x; p.thin = 0.95 - 0.5 * r ** 3; p.pale = 0.6 * r ** 3; p.tip = 0.8 * bump(x - 0.88, 0.09); p.fz = m; p.phase = ph + u * rate; },
  }));
  const fb = [0.24, 0.28, 0.32, 0.36, 0.4].map((u) => { const f = body.frame(u); return f.point.clone().addScaledVector(f.dorsal, belly * 0.62); });
  fin(curve(fb, 14), V(-1, 0.25, 0), 0.36 + 0.12 * P.flare, 17, 0.3, 0, 7);
  for (const s of [-1, 1]) { const c = head.frame(0.1), b = c.point.clone().addScaledVector(c.side, s * hr * 0.72); fin([b.clone().addScaledVector(top, 0.09), b, b.clone().addScaledVector(top, -0.09)], c.side.clone().multiplyScalar(s).addScaledVector(look, -0.9).normalize(), 0.2, 11, 0.02, s, 5); }
  return { mode: 'drift', tissue: { soft: 'jelly', hard: 'leather', scale: 0.4, hardScale: 0.3, print: 0.12, stain: 0.45, clear: 0.55, relief: 1, rate: 3.2 } };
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
  const inner: Part[] = [], outer: Part[] = [];
  for (let i = 0; i < n; i++) {
    const { p: c, d, l, k } = arc[i], r = s * k, L = long * k, b = c.clone().addScaledVector(d, -L / 2), side = l.clone().addScaledVector(d, -l.dot(d)).normalize(), g = i / n;
    const pulse = (p: Paint, u: number) => { const m = 0.1 * r * Math.sin(Math.PI * u); p.fx = -d.x * m; p.fy = -d.y * m; p.fz = -d.z * m; p.phase = -i * 0.5; };
    const gut = b.clone().addScaledVector(d, L * 0.17).addScaledVector(side, -r * 0.45);
    inner.push(turned({ base: gut.clone().addScaledVector(d, -r * 0.3), axis: d, rows: 12, sides: 14, g, ring: (u, a, q) => { q[0] = r * 0.36 * Math.sin(Math.PI * u) ** 0.6 * (1 + 0.1 * Math.cos(3 * a + u * 6)); q[1] = r * 0.72 * u; }, paint: (u, a, _s, p) => { p.tip = 0.95; p.deep = 0.35 * ease(0, 1, Math.sin(3 * a + 7 * u)); pulse(p, 0.2); } }));
    // The gill bar, slung from floor to roof across the whole barrel.
    inner.push(limb({ points: [gut.clone().addScaledVector(d, r * 0.2), c.clone(), b.clone().addScaledVector(d, L * 0.86).addScaledVector(side, r * 0.62)], rows: 30, sides: 6, g, r: () => r * 0.075, form: (u) => 1 + 0.35 * Math.sin(u * 90), paint: (u, _a, _s, p) => { p.pale = 0.85; p.mark = 0.3 * Math.max(0, Math.sin(u * 90)); pulse(p, 0.5); } }));
    outer.push(turned({
      base: b, axis: d, dorsal: side, rows: 44, sides: 26, g,
      ring: (u, a, q) => { const t = clamp01((u - 0.1) / 0.8), in0 = clamp01((0.1 - u) / 0.1), in1 = clamp01((u - 0.9) / 0.1), e = 0.62 + 0.4 * Math.sin(Math.PI * clamp01(0.08 + 0.84 * t)) ** 0.7; q[0] = r * e * (1 - 0.3 * (in0 + in1)) * (1 - 0.05 * bump((((t * hoops) % 1) + 1) % 1 - 0.5, 0.16)) * (1 + 0.05 * Math.cos(2 * a)); q[1] = L * (t + 0.12 * in0 - 0.12 * in1) + 0.09 * L * Math.cos(a) * ease(0.8, 1, t); },
      paint: (u, a, _s, p) => { const t = clamp01((u - 0.1) / 0.8), hoop = bump((((t * hoops) % 1) + 1) % 1 - 0.5, 0.12) * ease(-0.75, -0.3, Math.cos(a)) * ease(0.03, 0.1, t) * ease(0.99, 0.93, t); p.thin = 0.95; p.pale = 0.8 * Math.max(hoop, bump(u - 0.1, 0.025), bump(u - 0.9, 0.025)); p.mark = 0.12; pulse(p, u); },
    }));
  }
  parts.push(...inner, ...outer);
  return { mode: 'drift', tissue: { soft: 'jelly', scale: 0.5, print: 0, stain: 0.08, clear: 1.1, relief: 0.35, rate: 1.7 } };
}

function manytail({ parts, rings, P, U }: Make): Made {
  // Syllis ramosa and Ramisyllis: one head, and a body that forks at every few joints.
  const A = V(0.12, 0.35, 0.92).normalize(), [E1, E2] = basis(A), r0 = 0.062 + 0.022 * P.size, cirri: Stem[] = [], most = 18 + Math.round(16 * P.count), wind = 0.5 + 0.9 * P.whorl, seg = r0 * 0.75;
  let used = 0;
  const later: (() => void)[] = [];
  const grow = (from: Vector3, an: number, len: number, r: number, depth: number, hand: number, u0: number) => {
    const id = used++, steps = Math.max(8, Math.round(len / 0.06)), pts = [from.clone()], p = from.clone(); let a = an;
    for (let i = 1; i <= steps; i++) { const t = i / steps; a += (hand * (depth ? wind * 0.55 : wind) * (0.5 + 1.7 * t) * len) / steps; p.addScaledVector(E1, (Math.cos(a) * len) / steps).addScaledVector(E2, (Math.sin(a) * len) / steps).addScaledVector(A, 0.02 * Math.sin(id * 2.1 + t * 4)); pts.push(p.clone()); }
    const joints = Math.round(len / (seg * 1.5)), g = (u: number) => clamp01(u0 + 0.25 * u);
    const part = limb({ points: pts, dorsal: A, rows: Math.min(joints * 4, 150), sides: 12, close: depth === 0 ? 'both' : 'end', balls: 14, g, r: (u) => r * (1 - 0.6 * ease(0.35, 1, u)), oval: [0.8, 1.08], form: (u) => 0.84 + 0.22 * Math.abs(Math.sin(u * joints * Math.PI)) ** 0.6, paint: (u, q, _s, w) => { const j = Math.abs(Math.sin(u * joints * Math.PI)); w.hollow = 0.5 * (1 - ease(0, 0.45, j)); w.mark = 0.75 * bump(turnTo(q, 0), 0.35) * ease(0.3, 0.8, j) + 0.2 * (Math.floor(u * joints) % 3 === 0 ? 1 : 0); w.pale = 0.4 * ease(0.7, 1, j) * ease(0.2, 0.8, Math.abs(Math.sin(q))); w.thin = 0.4; w.tip = 0.5 * ease(0.9, 1, u); } });
    parts.push(part);
    for (let k = 1; k < joints; k++) for (const z of [-1, 1]) { if (cirri.length > 1100) break; const u = k / joints, f = part.frame(u), rr = r * (1 - 0.6 * ease(0.35, 1, u)), d = f.side.clone().multiplyScalar(z).addScaledVector(f.dorsal, 0.35 * Math.sin(k)), l = rr * (2.1 + 1.6 * P.fringe) * (k % 2 ? 1 : 0.65); cirri.push({ from: f.point.clone().addScaledVector(d, rr * 0.6), via: f.point.clone().addScaledVector(d, l * 0.8).addScaledVector(f.dorsal, rr * 0.7), to: f.point.clone().addScaledVector(d, l * 1.2).addScaledVector(f.tangent, l * 0.3), r: rr * 0.2, g: g(u), phase: u * 8 + id }); }
    if (depth < 5) for (let k = 0; k < (depth ? 3 : 5) && used < most; k++) { const u = (depth ? 0.3 : 0.16) + (depth ? 0.55 : 0.76) * ((k + 0.6 * U(20 + depth, id * 5 + k)) / (depth ? 3 : 5)), i = Math.round(u * steps), dir = pts[Math.min(i + 1, steps)].clone().sub(pts[i]), at = Math.atan2(dir.dot(E2), dir.dot(E1)), z = (k + depth) % 2 ? 1 : -1; later.push(() => { if (used < most) grow(pts[i], at + z * (0.75 + 0.35 * U(30 + depth, id * 5 + k)), len * (depth ? 0.55 + 0.25 * U(40 + depth, id * 5 + k) : 0.42 + 0.22 * U(40, k)), r * 0.86, depth + 1, z, g(u)); }); }
    return part;
  };
  const start = E1.clone().multiplyScalar(-1.25).addScaledVector(E2, 0.35), main = grow(start, -0.5, 2.6 + 0.5 * P.reach, r0, 0, 1, 0), f = main.frame(0.004);
  while (later.length) later.shift()!();
  for (const z of [-1, 1]) { parts.push(eye(rings, parts.length, main.frame(0.025).point.clone().addScaledVector(f.side, z * r0 * 0.6).addScaledVector(A, r0 * 0.55), f.side.clone().multiplyScalar(z * 0.7).add(A).normalize(), r0 * 0.24, { g: 0, stalk: 0.6 })); for (let j = 0; j < 2; j++) cirri.push({ from: f.point.clone().addScaledVector(f.side, z * r0 * 0.3 * (j + 1)), via: f.point.clone().addScaledVector(f.side, z * r0 * 2.2 * (j + 0.6)).addScaledVector(f.tangent, -r0 * 3), to: f.point.clone().addScaledVector(f.side, z * r0 * 4 * (j + 0.4)).addScaledVector(f.tangent, -r0 * 5).addScaledVector(A, r0 * 2), r: r0 * 0.24, g: 0, phase: j }); }
  parts.push(thicket(cirri, { rows: 6, sides: 5, sway: 0.09, r: (q) => (1.2 - 0.5 * q) * (0.75 + 0.45 * Math.abs(Math.sin(q * 6 * Math.PI))), paint: (q, _a, _k, p) => { p.pale = 0.6 * (1 - q); p.tip = 0.75 * q; p.thin = 0.5; } }));
  return { mode: 'drift', tissue: { soft: 'mantle', scale: 0.35, print: 0, stain: 0.35, relief: 0.8, rate: 1.3 } };
}

const MAKE: Record<Form, (m: Make) => Made> = { ribbon, hag, serpent, horse, salp, manytail };

export function knot(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 1000 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)], parts: Part[] = [], rings: Ring[] = [];
  const made = MAKE[form]({ parts, rings, P: genome.plan, U: (i, j) => U(10 + i, j) });
  return {
    kind: 'spiral', mode: made.mode, body: new Body(parts, { origin: V(0, 1.4, 0), dir: V(0, -1, 0), length: 2.8 }), zones: BARE, zoneAt: bare, rings, frills: [], budget: 200, room: false,
    family: `knot ${form}`, oddity: form, tissue: { ...made.tissue, dye: dyed(DYES[form], U(1), [U(2), U(3)], 0.2) },
  };
}
