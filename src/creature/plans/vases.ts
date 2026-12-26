import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { Body, type Part } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, bare, blooms, born, bump, clamp01, curve, dyed, ease, grafted, laid, lerp, limb, nearest, rooted, spot, sprung, thicket, trails, turned, turnTo, type Dye, type Seat, type Stem } from './kit';
import { colony, standing, type Grow, type Settle } from './reef';
import { TAU, V } from './shared';
import type { Plan } from './types';

/**
 * Tuba: animals built as horns, cups and pipes (docs/FAUNA-NOTES.md, part 7). A stalked jelly,
 * a sea squirt that hunts with its mouth, a veined gourd, a pleated vase sponge, a tubular
 * hydroid, organ pipes of sponge, a horn coral.
 */
type Form = 'goblet' | 'trap' | 'gourd' | 'vase' | 'hydroid' | 'pipes' | 'horn';
const FORMS: Form[] = ['goblet', 'trap', 'gourd', 'vase', 'hydroid', 'pipes', 'horn'];
const DYES: Record<Form, Dye[]> = {
  goblet: [
    [[0.7, 0.13, 45], [0.45, 0.14, 30], [0.96, 0.03, 70], [0.82, 0.15, 70], [0.65, 0.18, 40]],
    [[0.68, 0.12, 130], [0.45, 0.12, 125], [0.96, 0.04, 110], [0.82, 0.14, 165], [0.62, 0.15, 125]],
    [[0.62, 0.14, 345], [0.4, 0.15, 340], [0.96, 0.02, 350], [0.86, 0.09, 200], [0.6, 0.2, 350]],
  ],
  trap: [
    [[0.9, 0.025, 210], [0.7, 0.08, 220], [0.98, 0.01, 200], [0.76, 0.16, 50], [0.8, 0.1, 40]],
    [[0.88, 0.05, 90], [0.7, 0.1, 80], [0.98, 0.02, 95], [0.66, 0.19, 30], [0.8, 0.13, 60]],
    [[0.86, 0.06, 300], [0.62, 0.13, 305], [0.97, 0.02, 300], [0.82, 0.14, 345], [0.72, 0.16, 330]],
  ],
  gourd: [
    [[0.86, 0.04, 90], [0.42, 0.17, 305], [0.97, 0.02, 95], [0.84, 0.17, 88], [0.7, 0.16, 75]],
    [[0.62, 0.2, 28], [0.4, 0.17, 20], [0.95, 0.04, 60], [0.84, 0.15, 75], [0.6, 0.2, 30]],
    [[0.72, 0.1, 215], [0.38, 0.13, 260], [0.96, 0.02, 200], [0.8, 0.17, 130], [0.6, 0.13, 220]],
  ],
  vase: [
    [[0.68, 0.13, 315], [0.48, 0.15, 300], [0.93, 0.05, 330], [0.78, 0.13, 220], [0.6, 0.17, 320]],
    [[0.72, 0.12, 25], [0.5, 0.14, 20], [0.95, 0.04, 50], [0.85, 0.11, 75], [0.65, 0.17, 25]],
    [[0.72, 0.1, 185], [0.48, 0.1, 205], [0.95, 0.03, 170], [0.86, 0.12, 120], [0.62, 0.12, 190]],
    [[0.82, 0.14, 88], [0.6, 0.14, 65], [0.97, 0.04, 95], [0.85, 0.12, 105], [0.75, 0.16, 75]],
  ],
  hydroid: [
    [[0.82, 0.08, 60], [0.58, 0.15, 30], [0.97, 0.02, 60], [0.68, 0.2, 5], [0.72, 0.18, 20]],
    [[0.86, 0.05, 330], [0.6, 0.17, 340], [0.98, 0.01, 340], [0.62, 0.21, 20], [0.72, 0.17, 345]],
    [[0.82, 0.08, 95], [0.55, 0.12, 80], [0.97, 0.03, 95], [0.76, 0.17, 55], [0.72, 0.16, 70]],
  ],
  pipes: [
    [[0.6, 0.12, 300], [0.4, 0.13, 290], [0.9, 0.05, 310], [0.78, 0.12, 335], [0.55, 0.16, 310]],
    [[0.82, 0.16, 92], [0.62, 0.15, 75], [0.96, 0.05, 95], [0.88, 0.12, 105], [0.75, 0.17, 80]],
    [[0.66, 0.15, 40], [0.45, 0.14, 30], [0.94, 0.05, 60], [0.82, 0.14, 65], [0.62, 0.19, 35]],
    [[0.62, 0.09, 235], [0.42, 0.1, 250], [0.92, 0.03, 220], [0.8, 0.09, 200], [0.55, 0.12, 245]],
  ],
  horn: [
    [[0.78, 0.05, 75], [0.52, 0.07, 55], [0.96, 0.02, 80], [0.74, 0.17, 150], [0.68, 0.14, 140]],
    [[0.72, 0.04, 40], [0.46, 0.06, 30], [0.95, 0.02, 60], [0.68, 0.2, 25], [0.64, 0.19, 30]],
    [[0.75, 0.03, 260], [0.48, 0.05, 260], [0.96, 0.01, 240], [0.66, 0.18, 295], [0.62, 0.17, 300]],
  ],
};

type Make = Grow;
type Made = Omit<TissueSpec, 'dye'>;
const out = (a: number) => V(Math.cos(a), 0, Math.sin(a));

function goblet(m: Make): Made {
  // Haliclystus, Lucernaria: a jelly that stands on a stalk, eight arms in four pairs, each with
  // a pompom of clubbed tentacles, an anchor knob between them.
  const { P, U, parts } = m, S = 0.7 + 0.8 * P.tall, R = 0.75 + 0.3 * P.flare, D = 0.55 + 0.4 * P.gap, pair = 0.35 * U(2), nod = (U(10) - 0.5) * 0.9, axis = V(Math.sin(nod), Math.cos(nod), 0.25).normalize(), top = V(nod * 0.45, 0.1 + S, 0.1), pom: Stem[] = [], seats: { p: Vector3; d: Vector3 }[] = [];
  parts.push(limb({ points: curve([V(0, -0.04, 0), V(0.05, 0.1 + S * 0.5, 0), top.clone().addScaledVector(axis, 0.06)]), rows: 44, sides: 28, close: 'none', r: (u) => 0.085 + 0.08 * bump(u, 0.12) + 0.05 * u * u, form: (u, a) => 1 + 0.09 * Math.cos(4 * a) + 0.03 * Math.sin(u * 60), paint: (u, a, _s, p) => { p.mark = 0.5 * ease(0, 0.8, Math.cos(4 * a)); p.pale = 0.2 * Math.max(0, Math.sin(u * 60)); } }));
  const arm = (a: number) => { let best = 0; for (let k = 0; k < 8; k++) best = Math.max(best, bump(turnTo(a, armAt(k)), 0.2)); return best; }, armAt = (k: number) => ((k + 0.5) / 8) * TAU + (k % 2 ? -1 : 1) * pair * 0.4;
  const bowl = turned({
    base: top, axis, dorsal: V(1, 0, 0), rows: 84, sides: 144, thick: 0.3,
    ring: (u, a, q) => { const inside = u > 0.52, t = inside ? 1 - (u - 0.52) / 0.48 : u / 0.52, k = arm(a), r = 0.13 + (R - 0.13) * t ** 0.85 * (0.66 + 0.4 * k * t); q[0] = Math.max(r - (inside ? 0.035 : 0) - (inside ? 0.09 * (1 - t) : 0), 0.0); q[1] = D * (t ** 1.7) * (1 + 0.1 * k) + (inside ? 0.07 * (1 - t * 0.6) : 0) - 0.25 * R * k * t ** 6; if (inside && t < 0.12) { q[0] *= t / 0.12; } },
    paint: (u, a, _s, p) => { const inside = u > 0.52, t = inside ? 1 - (u - 0.52) / 0.48 : u / 0.52, k = arm(a); p.thin = 0.6; p.mark = 0.55 * ease(0.3, 0.9, k) * ease(0.15, 0.4, t) + 0.3 * bump(t, 0.2); p.pale = 0.6 * ease(0.95, 1, t) + (inside ? 0.7 * ease(0.75, 0.95, Math.sin(26 * t) * Math.sin(40 * a)) * ease(0.3, 0.9, k) : 0); p.tip = inside ? 0.4 * (1 - t) : 0; },
  });
  parts.push(bowl);
  const [bx, bz] = [V(1, 0, 0).addScaledVector(axis, -axis.x).normalize(), V(0, 0, 0)]; bz.crossVectors(axis, bx);
  for (let k = 0; k < 8; k++) { const s = spot(bowl, 0.5, armAt(k)), d = bx.clone().multiplyScalar(Math.cos(armAt(k))).addScaledVector(bz, Math.sin(armAt(k))); seats.push({ p: s.p, d }); }
  const n = Math.round((36 + 24 * P.fringe) * m.D ** 0.7), size = R * (0.2 + 0.1 * P.reach);
  seats.forEach(({ p, d }, k) => { for (let i = 0; i < n; i++) { const z = 1 - (1.35 * (i + 0.5)) / n, a = i * 2.4, e = d.clone().multiplyScalar(z).addScaledVector(axis, Math.sqrt(1 - z * z) * Math.cos(a)).addScaledVector(new Vector3().crossVectors(d, axis), Math.sqrt(1 - z * z) * Math.sin(a)).normalize(); const w = 0.55 * Math.sqrt((i + 0.5) / n), s = spot(bowl, 0.5 + 0.045 * w * Math.cos(a), armAt(k) + 0.2 * w * Math.sin(a)); pom.push({ on: s.on, from: s.p, to: p.clone().addScaledVector(e, size * (0.75 + 0.4 * U(20 + k, i))), r: size * 0.055, phase: k + i * 0.2 }); } });
  parts.push(trails(pom, { rows: 9, sides: 9, foot: { rings: 1, flare: 0.5, rise: 0.8, blend: 0.2, sink: 0.5 }, waves: 0.2, swing: 0.08, r: (q) => Math.max(0.75, 1.9 * Math.sqrt(Math.max(0, 1 - ((q - 0.86) / 0.145) ** 2))) * (q > 0.99 ? 0.8 : 1), paint: (q, _a, _k, p) => { p.pale = 0.6 * (1 - ease(0.7, 0.8, q)); p.tip = ease(0.72, 0.8, q); } }));
  const anchors: Stem[] = []; for (let k = 0; k < 8; k++) { const s = spot(bowl, 0.5, (k / 8) * TAU); anchors.push({ on: s.on, from: s.p, to: s.p.clone().addScaledVector(axis, 0.06 + 0.02 * U(29, k)), r: 0.045 * (0.85 + 0.3 * U(30, k)) }); }
  parts.push(thicket(anchors, { rows: 7, sides: 10, r: (q) => Math.sqrt(Math.max(0, 1 - (1.7 * q - 0.75) ** 2)), paint: (_q, _a, _k, p) => { p.mark = 0.9; } }));
  // Four ruffled lips round the mouth.
  parts.push(turned({ base: top.clone().addScaledVector(axis, 0.06), axis, rows: 22, sides: 48, ring: (u, a, q) => { const back = u > 0.5, t = back ? 2 - 2 * u : 2 * u; q[0] = R * (0.1 + 0.09 * t + 0.04 * t * Math.cos(4 * a) + 0.012 * t * Math.sin(20 * a)) * (back ? 0.12 + 0.76 * t : 1); q[1] = D * (0.42 * t + (back ? 0.05 * (1 - t) : 0)); }, paint: (u, _a, _s, p) => { const t = u > 0.5 ? 2 - 2 * u : 2 * u; p.tip = 0.7 * t; p.pale = 0.5 * t; p.deep = u > 0.5 ? 0.7 * (1 - t) : 0; } }));
  rooted(parts, 0.15, S + D, 0.8);
  return { soft: 'mantle', scale: 0.4, print: 0.05, stain: 0.35, clear: 0.55, relief: 0.8, rate: 0.9 };
}

function trap(m: Make): Made {
  // Megalodicopia: the front siphon has become a hood of two lips that shuts on what swims in.
  const { P, U, parts } = m, n = 1;
  const inner: Part[] = [], outer: Part[] = [], whisk: Stem[] = [];
  for (let i = 0; i < n; i++) {
    const s = (n === 1 ? 1 : i ? 0.55 + 0.25 * U(10, i) : 0.85) * (0.85 + 0.3 * P.size), a = i * 2.3 + U(3) * 2, o = out(a).multiplyScalar(n === 1 ? 0 : 0.34), face = V(Math.sin(i * 1.1) * 0.5, 0, 1).normalize(), side = V(face.z, 0, -face.x), h = (0.5 + 0.9 * P.tall) * s, b = o.clone().setY(-0.03), c = o.clone().multiplyScalar(1.7).setY(0.05 + h), R = 0.55 * s * (0.85 + 0.35 * P.flare), gape = 0.45 + 0.5 * U(14, i);
    // A body like a goblet on its side: two lips, upper and lower, that open to the front. Under its floor lies the flesh that holds the gut.
    const axis = face.clone().multiplyScalar(0.85).add(V(0, 0.52, 0)).normalize();
    outer.push(turned({
      base: c.clone().addScaledVector(axis, -R * 0.35).add(V(0, R * 0.18, 0)), axis, dorsal: V(0, 1, 0), rows: 70, sides: 96, thick: R * 0.4,
      ring: (u, q, w) => { const inside = u > 0.56, t = inside ? 1 - (u - 0.56) / 0.44 : u / 0.56, lip = ease(0.55, 1, t), v = Math.cos(q), corner = 1 - Math.abs(v) ** 0.8; w[0] = R * (0.8 * Math.sin(Math.PI * 0.5 * clamp01(t * 1.7)) ** 0.7 + lip * (0.25 + 0.2 * Math.abs(v)) * gape * (1 - 0.5 * corner)) * (inside ? 0.93 : 1); w[1] = R * (1.35 * t + lip * (v > 0 ? 0.55 : 0.25) * Math.abs(v) - 0.35 * lip * corner) + (inside ? R * (0.46 * (1 - t) ** 2 - 0.07 * bump(t, 0.09)) : 0) + 0.012 * R * Math.sin(40 * q) * lip; },
      paint: (u, q, _s, p) => { const inside = u > 0.56, t = inside ? 1 - (u - 0.56) / 0.44 : u / 0.56; p.thin = 0.97; p.pale = 0.8 * ease(0.95, 1, t) + 0.35 * ease(0.86, 0.98, Math.cos(18 * q)) * ease(0.2, 0.4, t); p.tip = inside ? 0.45 * (1 - t) : 0; p.mark = 0.35 * ease(0.8, 0.95, Math.sin(18 * t + 2 * Math.sin(6 * q))) * (inside ? 1 : 0.3); p.fy = 0.05 * R * (Math.cos(q) > 0 ? 1 : 0.2) * t ** 4; p.phase = i * 2; },
    }));
    const hood = outer[outer.length - 1]; hood.sd = () => 1e3;
    // Folded in that flesh: down from the mouth in the floor, a stomach, one turn round, and up to the rear spout.
    const pole = c.clone().addScaledVector(axis, -R * 0.35).add(V(0, R * 0.18, 0)), up = V(0, 1, 0).addScaledVector(axis, -axis.y).normalize(), across = new Vector3().crossVectors(axis, up), hand = U(23, i) < 0.5 ? -1 : 1;
    const bed = (r: number, q: number, h: number) => pole.clone().addScaledVector(axis, h * R).addScaledVector(up, Math.cos(q) * r * R).addScaledVector(across, Math.sin(q) * r * R * hand);
    const loop = [[0.03, 0.6, 0.37], [0.17, 1.2, 0.31], [0.31, 2.1, 0.3], [0.36, 3, 0.31], [0.33, 3.8, 0.32], [0.36, 4.6, 0.34], [0.41, 5.3, 0.37], [0.53, 6, 0.45], [0.63, TAU, 0.49]].map(([r, q, h], k) => bed(r * (0.92 + 0.16 * U(24, k)), q + 0.2 * (U(25, k) - 0.5), h));
    inner.push(laid(limb({ points: curve(loop, 40), rows: 56, sides: 12, r: (u) => R * (0.042 + 0.022 * ease(0.12, 0, u) + 0.105 * bump(u - 0.3, 0.12) + 0.022 * bump(u - 0.58, 0.06) + 0.016 * bump(u - 0.74, 0.05)), paint: (u, _a, _s, p) => { p.tip = 0.95 - 0.35 * ease(0.5, 0.75, u); p.deep = 0.4 * bump(u - 0.3, 0.13); } }), hood));
    // The stalk is the underside of the body drawn out to the stone.
    const from = bed(0.12, Math.PI, 0.22), low = b.clone().lerp(from, 0.5).addScaledVector(side, 0.08 * s);
    inner.push(sprung(limb({ points: curve([from, from.clone().lerp(low, 0.45).setX(lerp(from.x, low.x, 0.25)).setZ(lerp(from.z, low.z, 0.25)), low, b]), rows: 38, sides: 16, close: 'none', r: (u) => s * (0.075 + 0.05 * bump(1 - u, 0.12) + 0.05 * (1 - u) ** 3), form: (u) => 1 + 0.04 * Math.sin(u * 50) * ease(0.1, 0.4, u), paint: (u, _a, _s, p) => { p.pale = 0.4; p.thin = 0.9 - 0.5 * ease(0.08, 0.5, u); } }), hood, { rings: 6, flare: 1.7, blend: 0.75 }));
    // Short feelers inside the lips and the small rear spout.
    for (let k = 0; k < 22; k++) { const q = (k / 22) * TAU, e = spot(outer[outer.length - 1], 0.64, q); whisk.push({ on: e.on, from: e.p, to: e.p.clone().addScaledVector(e.n, R * (0.1 + 0.1 * U(17, k))).addScaledVector(axis, R * (0.02 + 0.12 * U(18, k))), r: R * 0.018 }); }
    const wag = TAU * U(16, i), nape = spot(outer[outer.length - 1], 0.19, 0), way = V(0, 1, 0).addScaledVector(face, -0.5).normalize().lerp(nape.n, 0.4).normalize();
    outer.push(grafted(turned({ base: nape.p.clone().addScaledVector(way, R * 0.14), axis: way, rows: 26, sides: 28, thick: R * 0.05, ring: (u, q, w) => { const t = Math.min(u / 0.6, 1), roll = clamp01((u - 0.6) / 0.22) * Math.PI, k = clamp01((u - 0.82) / 0.18), wave = Math.cos(2 * q + wag) + 0.6 * Math.cos(3 * q + 2 * wag); w[0] = R * ((0.3 - 0.135 * ease(0, 0.8, t) + 0.055 * ease(0.6, 1, t) ** 1.3) * (1 + 0.05 * wave * t) + 0.02 * (1 - Math.cos(roll)) * -1 + 0.012 * Math.sin(roll) - 0.03 * k); w[1] = R * ((0.5 + 0.12 * (wag / TAU)) * t + 0.03 * Math.sin(roll) + 0.022 * wave * ease(0.5, 1, t) - 0.3 * k); }, paint: (u, _q, _s, p) => { const k = clamp01((u - 0.82) / 0.18); p.thin = 0.9; p.pale = 0.8 * bump(u - 0.71, 0.1); p.deep = 0.5 * k; } }), nape.on, { flare: 0.5, blend: 0.35 }));
  }
  parts.push(...inner, thicket(whisk, { rows: 4, sides: 5, foot: { rings: 2 }, r: (q) => 1.1 - 0.6 * q, paint: (_q, _a, _k, p) => { p.pale = 0.8; } }), ...outer); rooted(parts, 0.15, 1.8, 0.7);
  return { soft: 'jelly', scale: 0.5, print: 0, stain: 0.08, clear: 1.25, relief: 0.4, rate: 0.5 };
}

function gourd(m: Make): Made {
  // Polycarpa, Rhopalaea, Pyura: a leathery flask with two spouts, veins that run together towards them.
  const { P, U, parts, D } = m, n = 1, habit = Math.floor(U(3) * 3), hair: Stem[] = [];
  for (let i = 0; i < n; i++) {
    const s = (i ? 0.5 + 0.2 * U(10, i) : n > 1 ? 0.8 : 1) * (0.85 + 0.3 * P.size), a = i * 2.2 + 0.6, o = n > 1 ? out(a).multiplyScalar(i ? 0.42 : 0.2) : V(0, 0, 0), H = s * (0.95 + 0.7 * P.tall), W = s * (0.42 + 0.2 * P.flare), tilt = o.clone().multiplyScalar(0.7).add(V((U(11, i) - 0.5) * 0.3, 1, 0.08)).normalize(), b = o.clone().setY(-0.06), vein = 5 + Math.floor(4 * U(4));
    const net = (x: number, a2: number) => { const w1 = Math.abs(Math.sin(vein * a2 + 3.2 * Math.sin(x * 5 + i) + x * 6)), w2 = Math.abs(Math.sin(vein * a2 * 0.5 + 2.6 * Math.cos(x * 7 + a2) - x * 9)); return Math.max(1 - ease(0.05, 0.28, w1), 1 - ease(0.04, 0.22, w2)); };
    const body = turned({
      base: b, axis: tilt, dorsal: V(1, 0, 0), rows: 84, sides: 96, thick: W * 0.8,
      ring: (u, q, w) => { const p = Math.sin(Math.PI * clamp01(0.12 + 0.88 * u)) ** 0.62, lump = habit === 1 ? 0.07 * Math.sin(5 * q + 4 * u) * Math.sin(9 * u + q) + 0.03 * Math.sin(13 * q) * Math.sin(17 * u) : 0; w[0] = W * p * (1 + 0.1 * Math.cos(2 * q) + lump + (habit === 0 ? 0.035 * net(u, q) : 0) + (habit === 2 ? 0.045 * Math.cos(16 * q) * Math.sin(Math.PI * u) : 0)); w[1] = H * u; },
      paint: (u, q, _s, p) => { const v = net(u, q); if (habit === 0) { p.mark = 0.95 * v; p.pale = 0.35 * (1 - v); p.tip = 0.55 * (1 - v) * ease(0.55, 0.95, u); } else if (habit === 1) { p.mark = 0.45 * ease(0, 0.8, Math.sin(5 * q + 4 * u) * Math.sin(9 * u + q)); p.pale = 0.8 * ease(0.8, 0.95, Math.sin(31 * q + 6 * u) * Math.sin(43 * u)); } else { p.mark = 0.7 * ease(-0.2, 0.7, -Math.cos(16 * q)); p.pale = 0.6 * ease(0.6, 1, Math.cos(16 * q)); } p.hollow = 0.3 * (1 - ease(0, 0.15, u)); },
    }); parts.push(body);
    for (const [u, q, k] of [[0.93, 0, 1], [0.66, Math.PI * 0.55, 0.9]]) {
      const f = spot(body, u, q), dir = f.n.clone().multiplyScalar(u > 0.9 ? 0.5 : 0.8).addScaledVector(V(0, 1, 0), 0.75).normalize(), r = W * 0.36 * k, L = H * 0.34 * k * (0.7 + 0.8 * P.reach);
      parts.push(grafted(turned({
        base: f.p.clone().addScaledVector(dir, -r * 0.7), axis: dir, rows: 48, sides: 64, thick: r,
        ring: (t, a2, w) => { const o2 = Math.min(t / 0.62, 1), in2 = clamp01((t - 0.62) / 0.38), four = habit === 1 ? 4 : 8; w[0] = r * (1.25 - 0.5 * ease(0, 0.6, o2) + 0.26 * ease(0.75, 1, o2)) * (1 - 0.42 * in2) * (1 + 0.09 * Math.cos(four * a2) * ease(0.6, 1, o2)); w[1] = L * (1.25 * o2 - 0.85 * in2) + r * 0.09 * Math.cos(four * a2) * ease(0.8, 1, o2); },
        paint: (t, a2, _s, p) => { const in2 = clamp01((t - 0.62) / 0.38); p.mark = habit === 0 ? 0.8 * ease(0.2, 0.7, Math.cos(8 * a2)) * (1 - in2) : 0.5 * bump(t - 0.45, 0.1); p.tip = 0.95 * bump(t - 0.63, 0.12) + 0.6 * in2; p.deep = 0.7 * ease(0.5, 1, in2); p.hollow = in2; },
      }), f.on, { rings: 5, flare: 0.45, blend: 0.22, from: clamp01((0.62 * r * 0.85) / (1.25 * L)) }));
    }
    if (habit === 1) for (let k = 0; k < 170 * D ** 0.6; k++) { const f = spot(body, 0.12 + 0.78 * U(20 + i, k), U(24 + i, k) * TAU); hair.push({ on: f.on, from: f.p, to: f.p.clone().addScaledVector(f.n, s * (0.03 + 0.05 * U(28 + i, k))), r: s * 0.013 }); }
  }
  if (hair.length) parts.push(thicket(hair, { rows: 3, sides: 5, foot: { rings: 1 }, r: (q) => 1.2 - 0.8 * q, paint: (q, _a, _k, p) => { p.pale = 0.75 * q; p.mark = 0.5 * (1 - q); } }));
  rooted(parts, 0.15, 1.8, 0.45);
  return { soft: habit === 2 ? 'mantle' : 'leather', scale: 0.32, print: 0.08, stain: 0.45, relief: 1.2, rate: 0.6 };
}

function vase(m: Make): Made {
  // Callyspongia, Niphates: a vase of pleats and valleys, a frill at the lip, a smooth dark well.
  const { P, U, parts } = m, n = 1, pleat = Math.floor(U(3) * 3), brittle: Seat[] = [];
  for (let i = 0; i < n; i++) {
    const s = i ? 0.45 + 0.3 * U(10, i) : 1, a = i * 2.5 + 1, o = n > 1 ? out(a).multiplyScalar(i ? 0.52 : 0.16) : V(0, 0, 0), H = s * (1.15 + 0.9 * P.tall), W = s * (0.42 + 0.35 * P.flare), ax = o.clone().multiplyScalar(0.6).add(V(0.12 * (U(11, i) - 0.5), 1, 0.12)).normalize(), folds = 9 + Math.floor(8 * P.ribs), oval = 0.1 + 0.2 * U(12, i);
    const own = U(15, i) * TAU, sway = (q: number) => 0.55 * Math.sin(2 * q + own) + 0.4 * Math.sin(3 * q + 2 * own);
    const ridge = (u: number, q: number) => pleat === 0 ? 0.5 + 0.5 * Math.sin(folds * q + sway(q) + 2.4 * Math.sin(u * 6 + q) + i) : pleat === 1 ? 0.5 + 0.5 * Math.sin(u * 30 + 1.5 * Math.sin(3 * q + i) + 0.8 * Math.sin(7 * q)) : Math.abs(Math.sin(folds * 0.5 * q + u * 5) * Math.sin(-folds * 0.5 * q + u * 9));
    parts.push(turned({
      base: o.clone().setY(-0.08), axis: ax, dorsal: V(1, 0, 0), rows: 110, sides: 150, thick: 0.1 * s,
      ring: (u, q, w) => {
        // Outside to u = 0.57, over a round lip, and down the well: the pleats run over the lip and die out inside.
        const roll = clamp01((u - 0.57) / 0.08), inside = u > 0.61, t = roll > 0 && roll < 1 ? 1 : inside ? 1 - (u - 0.65) / 0.35 : u / 0.57, g = ridge(t, q), top = ease(0.75, 1, t);
        const r = W * (0.34 + 0.75 * t ** 1.15 + 0.12 * bump(t, 0.08)) * (1 + oval * Math.cos(2 * q) + 0.04 * top * Math.sin(3 * q + own)), wall = r * (1 + 0.17 * (g - 0.35) * ease(0, 0.15, t)), well = Math.max(r * (0.8 + 0.1 * (g - 0.35) * top) - 0.05 * s, 0.02) * (t < 0.1 ? t / 0.1 : 1), half = (wall - well) / 2;
        w[0] = roll <= 0 ? wall : roll >= 1 ? well : (wall + well) / 2 + half * Math.cos(roll * Math.PI);
        w[1] = H * (roll >= 1 ? 0.12 + 0.88 * t : t) + 0.055 * H * (g - 0.5) * ease(0.8, 1, t) + H * t * t * (0.05 * Math.sin(2 * q + 1) + 0.03 * Math.sin(3 * q + own)) + (roll > 0 && roll < 1 ? half * Math.sin(roll * Math.PI) : 0);
      },
      paint: (u, q, _s, p) => { const inside = u > 0.6, t = inside ? 1 - (u - 0.6) / 0.4 : u / 0.6, g = ridge(t, q); if (inside) { p.deep = 0.55 * (1 - t); p.hollow = 0.9 * (1 - ease(0.5, 1, t)); p.mark = 0.6 * (1 - t); p.pale = 0.4 * ease(0.9, 1, t) + 0.35 * ease(0.8, 0.95, Math.sin(30 * q) * Math.sin(40 * t)); } else { p.pale = 0.55 * ease(0.6, 1, g); p.mark = 0.75 * (1 - ease(0.1, 0.5, g)); p.hollow = 0.75 * (1 - ease(0, 0.45, g)); p.tip = 0.6 * ease(0.93, 1, t); } p.thin = 0.35 * ease(0.85, 1, t); },
    }));
    // Small zoanthids that live in the valleys.
    if (U(4) < 0.5) for (let k = 0; k < 34; k++) { const f = spot(parts[parts.length - 1], 0.04 + 0.5 * U(20 + i, k), U(24 + i, k) * TAU); brittle.push({ on: f.on, p: f.p, n: f.n, r: 0.032 * (0.7 + 0.6 * U(28, k)) }); }
  }
  if (brittle.length) parts.push(blooms(brittle, { lobes: 9, sides: 18, lift: 1.1, paint: (r, _a, _k, p) => { p.tip = r > 2 ? 0.9 : 0; p.pale = r > 4 ? 0.7 : 0.3; } }));
  rooted(parts, 0.15, 2.4, 0.3);
  return { soft: 'sponge', scale: 0.28, print: 0.08, stain: 0.6, relief: 1.6, rate: 0.5 };
}

function hydroid(m: Make): Made {
  // Tubularia, Corymorpha: a flower head on a horny straw, long tentacles below, short ones round
  // the mouth, and bunches of buds between the two.
  const { P, U, parts, D, ground } = m, alone = U(2) < 0.4, n = alone ? 1 : Math.max(Math.round((4 + 6 * P.count) * D), 1), low: Stem[] = [], high: Stem[] = [], bunches: Stem[] = [], grapes: { k: number; q: number; a: number; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    const k = Math.sqrt((i + 0.2) / n), a = i * 2.4 + U(3) * 3, o = out(a), s = (alone ? 0.36 : 0.19 + 0.07 * U(10, i)) * (0.85 + 0.3 * P.size), H = (alone ? 1.2 + 0.7 * P.tall : (0.7 + 0.9 * P.tall) * (0.6 + 0.6 * U(11, i))), b = o.clone().multiplyScalar(alone ? 0 : 0.26 * k), top = o.clone().multiplyScalar(alone ? 0.15 : 0.75 * k).setY(0.15 + H), nod = o.clone().multiplyScalar(alone ? 0.7 : 0.3 + 0.8 * k).add(V(0, 1, 0.25)).normalize(); b.y = ground(b.x, b.z) - 0.03;
    parts.push(limb({ points: curve([b, b.clone().lerp(top, 0.5).add(V(0.09 * Math.sin(i * 3), 0, 0.09 * Math.cos(i * 5))), top.clone().addScaledVector(nod, 0.03)]), rows: 54, sides: 12, close: 'none', r: (u) => s * (alone ? 0.34 - 0.12 * u + 0.2 * bump(u, 0.15) : 0.16 + 0.03 * u), form: (u) => 1 + 0.07 * Math.sin(u * 60) * (alone ? 0.4 : 1), paint: (u, q, _s, p) => { p.shell = alone ? 0 : 0.35; p.mark = alone ? 0.7 * ease(0.5, 0.9, Math.cos(8 * q)) * u : 0.35; p.pale = 0.45 * bump(u - 1, 0.1); } }));
    const head = turned({ base: top, axis: nod, rows: 34, sides: 30, thick: s * 0.6, ring: (u, q, w) => { w[0] = s * (0.62 * Math.sin(Math.PI * clamp01(0.08 + 0.6 * u)) ** 1.1 * (1 - ease(0.45, 1, u) * 0.62) + 0.02 * Math.cos(10 * q)); w[1] = s * 1.65 * u; }, paint: (u, _q, _s, p) => { p.tip = 0.9 * ease(0.05, 0.25, u); p.mark = 0.4 * bump(u - 0.45, 0.12); p.pale = 0.6 * ease(0.92, 1, u); } }); parts.push(head);
    const e1 = new Vector3().crossVectors(nod, V(0.3, 0.1, 1)).normalize(), e2 = new Vector3().crossVectors(nod, e1), at = (q: number) => e1.clone().multiplyScalar(Math.cos(q)).addScaledVector(e2, Math.sin(q));
    const c = Math.round(alone ? 16 + 30 * D : 22); for (let j = 0; j < c; j++) { const d = at((j / c) * TAU), L = s * (1.9 + 1.6 * P.reach) * (0.85 + 0.3 * U(20 + i, j)), f = top.clone().addScaledVector(nod, s * 0.28).addScaledVector(d, s * 0.42); low.push({ on: nearest(head, f), from: f, via: f.clone().addScaledVector(d, L * 0.6).addScaledVector(nod, L * 0.18), to: f.clone().addScaledVector(d, L).addScaledVector(nod, -L * (0.05 + 0.35 * P.lean)), r: s * 0.055, phase: i + j * 0.3 }); }
    for (let j = 0; j < c; j++) { const d = at((j / c) * TAU * 1.02), row = j % 2, f = top.clone().addScaledVector(nod, s * (1.3 + 0.18 * row)).addScaledVector(d, s * 0.16); high.push({ on: nearest(head, f), from: f, to: f.clone().addScaledVector(d, s * 0.42).addScaledVector(nod, s * (0.34 + 0.2 * row)), r: s * 0.036, phase: i + j }); }
    const g = alone ? 14 : 8; for (let j = 0; j < g; j++) { const d = at((j / g) * TAU + 0.2), f = top.clone().addScaledVector(nod, s * 0.62).addScaledVector(d, s * 0.45); const hang = (0.85 + 0.35 * U(40 + i, j)) * s; bunches.push({ on: nearest(head, f), from: f, via: f.clone().addScaledVector(d, hang * 0.45).addScaledVector(nod, hang * 0.1), to: f.clone().addScaledVector(d, hang * 0.72).addScaledVector(nod, -hang * 0.5), r: s * 0.03, phase: i + j }); for (let k2 = 0; k2 < 7; k2++) { const q = (k2 + 1) / 7; grapes.push({ k: bunches.length - 1, q: 0.16 + 0.82 * q, a: k2 * 2.4 + j, r: s * 0.09 * (1.15 - 0.5 * q) * (0.8 + 0.4 * U(41 + i, j * 7 + k2)) }); } }
  }
  // The gonophores hang in bunches: every one on a stalk that all the others of its bunch share.
  const stalks = thicket(bunches, { rows: 9, sides: 6, foot: { rings: 2 }, r: (q) => 1.1 - 0.5 * q, paint: (q, _a, _k, p) => { p.mark = 0.5; p.pale = 0.3 * q; } });
  const berries = grapes.map((b): Stem => born({ host: stalks, u: stalks.along!(b.k, b.q), a: b.a }, b.r, (o, n) => [o.clone().addScaledVector(n, b.r), o.clone().addScaledVector(n, 2 * b.r)]));
  parts.push(stalks, trails(low, { rows: 12, sides: 6, waves: 0.4, swing: 0.07, r: (q) => 1.15 - 0.75 * q, paint: (q, _a, _k, p) => { p.pale = 0.75; p.tip = 0.3 * (1 - q); p.thin = 0.5; } }), trails(high, { rows: 6, sides: 5, waves: 0.3, swing: 0.1, paint: (q, _a, _k, p) => { p.pale = 0.6; p.tip = 0.6 * (1 - q); p.thin = 0.4; } }), thicket(berries, { rows: 6, sides: 8, tip: 0, foot: { rings: 1, flare: 0.6, rise: 0.5, blend: 0.2 }, r: (q) => Math.max(0.34, Math.sqrt(Math.max(0, 1 - (1.9 * q - 0.9) ** 2))) * (q > 0.99 ? 0.3 : 1), paint: (q, _a, _k, p) => { p.mark = 0.85 * ease(0, 0.3, q); p.pale = 0.45 * ease(0.7, 1, q); } }));
  rooted(parts, 0.15, 1.6, 0.9);
  return { soft: 'mantle', hard: 'carapace', scale: 0.3, print: 0.04, stain: 0.3, relief: 0.8, rate: 1 };
}

function pipes(m: Make): Made {
  // Aplysina, Kallypilidion: tall tubes in a bunch, cratered or combed, each with its dark mouth.
  const { P, U, parts, D, ground } = m, foot = standing(ground), n = Math.max(Math.round((6 + 7 * P.count) * D), 2), skin = Math.floor(U(2) * 3);
  for (let i = 0; i < n; i++) {
    const k = Math.sqrt((i + 0.1) / n), a = i * 2.399 + U(3) * 5, o = out(a), H = (0.9 + 1.2 * P.tall) * (1.1 - 0.5 * k) * (0.7 + 0.5 * U(10, i)), r = (0.12 + 0.07 * P.flare) * (0.8 + 0.4 * U(11, i)), b = foot(o.x * 0.34 * k, o.z * 0.34 * k, r).add(V(0, -0.03, 0)), top = b.clone().setY(0).addScaledVector(o, 0.42 * k * (0.4 + P.lean)).setY(0.1 + H), bow = V(Math.sin(i * 7), 0, Math.cos(i * 4)).multiplyScalar(0.1), ph = i * 1.9;
    const d = top.clone().sub(b).normalize();
    parts.push(limb({
      points: curve([b, b.clone().lerp(top, 0.5).add(bow), top, top.clone().addScaledVector(d, 0.001)]), rows: 78, sides: 36, spread: 'even', close: 'none', balls: 10,
      r: (u) => r * (0.8 + 0.3 * u + 0.12 * Math.sin(u * 9 + ph)),
      form: (u, q) => 1 + (skin === 0 ? 0.1 * Math.sin(7 * q + 3 * Math.sin(u * 11 + ph)) * Math.sin(u * 26 + 2 * Math.sin(3 * q)) : skin === 1 ? 0.1 * (Math.cos(12 * q + 1.2 * Math.sin(u * 8 + ph)) * 0.5 + 0.5) : 0.035 * Math.sin(u * 62 + Math.sin(3 * q))),
      paint: (u, q, _s, p) => { const g = skin === 0 ? Math.sin(7 * q + 3 * Math.sin(u * 11 + ph)) * Math.sin(u * 26 + 2 * Math.sin(3 * q)) : skin === 1 ? Math.cos(12 * q + 1.2 * Math.sin(u * 8 + ph)) : Math.sin(u * 62 + Math.sin(3 * q)); p.pale = 0.5 * ease(0.2, 0.9, g) + 0.5 * ease(0.96, 1, u); p.mark = 0.65 * ease(0, -0.8, g); p.hollow = 0.6 * ease(0.1, -0.7, g); p.tip = 0.35 * ease(0.8, 1, u); },
    }));
    // The lip and the well.
    const R = r * (1.1 + 0.12 * Math.sin(9 + ph)); parts.push(turned({ base: top.clone().addScaledVector(d, -R * 0.02), axis: d, rows: 26, sides: 36, thick: R * 0.4, ring: (u, q, w) => { const t = u * Math.PI * 0.75, deep = ease(0.45, 1, u); w[0] = R * (0.99 - 0.17 * (1 - Math.cos(t)) - 0.2 * deep) * (1 + 0.03 * Math.sin(5 * q + ph)); w[1] = R * (0.2 * Math.sin(Math.min(t, Math.PI * 0.6)) - 2.2 * deep); }, paint: (u, _q, _s, p) => { const deep = ease(0.35, 0.8, u); p.pale = 0.8 * (1 - deep); p.deep = 0.8 * deep; p.hollow = deep; } }));
  }
  rooted(parts, 0.15, 2.2, 0.35);
  return { soft: 'sponge', scale: 0.26, print: 0.1, stain: 0.55, relief: 1.6, rate: 0.5 };
}

function horn(m: Make): Made {
  // Caninia, Siphonophyllia: a curved horn of lime with growth rings and ribs; from the calice a
  // polyp opens its ranks of tentacles over the septa.
  const { P, U, parts } = m, n = 1, arms: Stem[] = [];
  for (let i = 0; i < n; i++) {
    const s = (i ? 0.55 + 0.25 * U(10, i) : 1) * (0.8 + 0.3 * P.size), a = U(10) * TAU, o = out(a), L = s * (1.2 + 0.9 * P.tall), R = s * (0.36 + 0.2 * P.flare), b = o.clone().multiplyScalar(n > 1 ? 0.1 + 0.2 * i : -0.05).setY(-0.02), bend = 0.35 + 0.6 * P.lean, ribs = 20 + 4 * Math.floor(4 * P.ribs), rings = 7 + Math.floor(8 * U(11, i));
    const pts = curve([b, b.clone().addScaledVector(o, L * bend * 0.75).add(V(0, L * 0.28, 0)), b.clone().addScaledVector(o, L * bend * 0.85).add(V(0, L * 0.68, 0)), b.clone().addScaledVector(o, L * bend * 0.55).add(V(0, L, 0))], 40), grow = (u: number) => R * (0.12 + 0.92 * u ** 0.8) * (1 + 0.075 * Math.sin(u * rings * TAU + 0.6 * Math.sin(u * 23)) + 0.02 * Math.sin(u * 170));
    const cup = limb({ points: pts, rows: 120, sides: ribs * 4, spread: 'even', close: 'none', r: grow, form: (_u, q) => 1 + 0.028 * Math.cos(ribs * q), paint: (u, q, _s, p) => { const g = Math.sin(u * rings * TAU + 0.6 * Math.sin(u * 23)); p.shell = 1; p.mark = 0.6 * ease(0.1, -0.8, g) + 0.2 * ease(0.2, 1, -Math.cos(ribs * q)); p.pale = 0.5 * ease(0.3, 1, g) + 0.5 * ease(0.95, 1, u); p.hollow = 0.45 * ease(0, -0.9, g); } }); parts.push(cup);
    const f = cup.frame(1), t = f.tangent, C = f.point, e = grow(1);
    // Calice: a wall, septa that run in to the middle, flesh between and over them.
    const calice = turned({ base: C, axis: t, dorsal: f.dorsal, rows: 48, sides: ribs * 6, thick: e * 0.3, ring: (u, q, w) => { const r = 1 - u, sep = Math.max(0, Math.cos(ribs * q)) ** 2; w[0] = e * (0.985 * r + 0.015) ; w[1] = e * (0.1 * Math.sin(Math.PI * clamp01(u * 5)) * (u < 0.2 ? 1 : 0) - 0.5 * ease(0.08, 0.6, u) + 0.3 * bump(u - 0.86, 0.13) + 0.11 * sep * ease(0.06, 0.16, u) * (1 - ease(0.55, 0.75, u))); }, paint: (u, q, _s, p) => { const sep = Math.max(0, Math.cos(ribs * q)) ** 2; p.tip = 0.85 * ease(0.1, 0.25, u) * (1 - 0.5 * sep); p.pale = 0.7 * (1 - ease(0.05, 0.14, u)) + 0.5 * sep * ease(0.1, 0.2, u); p.deep = 0.65 * ease(0.96, 1, u); p.hollow = 0.5 * (1 - sep) * bump(u - 0.45, 0.2); p.shell = 1 - ease(0.04, 0.12, u); } }); parts.push(calice);
    for (let row = 0; row < 3; row++) for (let k = 0; k < ribs; k++) { const q = ((k + (row % 2) / 2) / ribs) * TAU, d = f.dorsal.clone().multiplyScalar(Math.cos(q)).addScaledVector(f.side, Math.sin(q)), l = e * (0.75 + 0.8 * P.reach) * (1 - 0.18 * row) * (0.85 + 0.3 * U(20 + i, row * 64 + k)), c = C.clone().addScaledVector(d, e * (0.8 - 0.14 * row)).addScaledVector(t, -e * 0.05), up = 0.35 + 0.3 * row; arms.push({ on: nearest(calice, c), from: c, via: c.clone().addScaledVector(d, l * 0.45).addScaledVector(t, l * up), to: c.clone().addScaledVector(d, l * (0.95 - 0.2 * row)).addScaledVector(t, l * (up * 1.1)), r: e * 0.052, phase: q * 2 + i }); }
  }
  parts.push(trails(arms, { rows: 9, sides: 8, foot: { rings: 2, flare: 0.6, rise: 0.8, blend: 0.18 }, waves: 0.35, swing: 0.08, r: (q) => (1.1 - 0.4 * q + 0.35 * bump(q - 0.94, 0.06)) * (q > 0.97 ? 0.6 : 1), paint: (q, _a, _k, p) => { p.tip = 0.75 * (1 - 0.6 * q); p.pale = 0.85 * ease(0.86, 0.93, q) + 0.4 * ease(0.7, 0.9, Math.sin(q * 34)); p.thin = 0.45; } }));
  rooted(parts, 0.3, 2.2, 0.5);
  return { soft: 'mantle', hard: 'stereom', scale: 0.32, hardScale: 0.25, print: 0.04, stain: 0.35, relief: 1.1, rate: 0.9 };
}

const crust = (u: number, a: number, p: import('../parts').Paint) => { p.mark = 0.4 * (1 - u); p.pale = 0.35 * ease(0.5, 0.95, Math.sin(7 * a + 14 * u)); p.hollow = 0.25; };
/** How each kind settles (reef.ts). */
const LIFE: Record<Form, Settle> = {
  goblet: { n: [3, 6], room: 0.62, foot: 0.17, size: 0.75, budget: 1.7, rise: 0.4, crust },
  trap: { n: [3, 6], room: 0.55, foot: 0.17, size: 0.85, budget: 1.6, rise: 0.6, crust: (_u, _a, p) => { p.thin = 0.3; p.pale = 0.4; } },
  gourd: { n: [3, 6], room: 0.52, foot: 0.3, size: 0.8, budget: 1.4, rise: 0.35, crust },
  vase: { n: [2, 5], room: 0.6, foot: 0.24, size: 0.72, budget: 1.4, rise: 0.6, crust },
  hydroid: { n: [2, 4], room: 0.62, foot: 0.26, size: 0.8, budget: 1.35, rise: 0.4, crust },
  pipes: { n: [2, 4], room: 0.6, foot: 0.42, size: 0.75, budget: 1.4, rise: 0.5, crust },
  horn: { n: [3, 5], room: 0.6, foot: 0.12, size: 0.75, budget: 1.6, rise: 0.4, crust: (u, a, p) => { p.shell = 1; p.pale = 0.5; p.mark = 0.3 * Math.sin(5 * a + 20 * u); } },
};
const MAKE: Record<Form, (m: Make) => Made> = { goblet, trap, gourd, vase, hydroid, pipes, horn };
/** One of each kind, without a stone (see `alone` in reef.ts). */
export const TRUMPETS = MAKE;

export function trumpet(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 2000 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)], parts: Part[] = [];
  const { made } = colony(genome.plan, (i, j) => U(10 + i, j), parts, LIFE[form], MAKE[form]);
  return {
    kind: 'trumpet', mode: 'rooted', body: new Body(parts, { origin: V(0, 2.2, 0), dir: V(0, -1, 0), length: 2.4 }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false,
    family: `trumpet ${form}`, oddity: form, tissue: { ...made, dye: dyed(DYES[form], U(1), [U(2), U(3)], 0.15) },
  };
}
