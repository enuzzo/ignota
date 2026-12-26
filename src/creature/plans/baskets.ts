import { CatmullRomCurve3, Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { cirriRig, PAIRS, type Netter } from '../../motion/crust';
import { REST, curlAt } from '../../motion/rig';
import { sweep, type Sweep } from '../anatomy';
import { Body, type Part } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, bare, bump, clamp01, curve, dyed, ease, flank, grafted, lerp, limb, rooted, spot, thicket, turned, turnTo, woven, type Dye, type Stem, type Strand } from './kit';
import { colony, standing, type Grow, type Settle } from './reef';
import { TAU, V } from './shared';
import type { Plan } from './types';

/**
 * Corbis: baskets, nets and bags that strain the water (docs/FAUNA-NOTES.md, part 7). A basket
 * star with armoured arms, a glass sponge woven of spicules, goose barnacles, a net of yellow
 * tubes, a bunch of clear sea squirts.
 */
type Form = 'gorgon' | 'glass' | 'barnacle' | 'net' | 'squirt';
const FORMS: Form[] = ['gorgon', 'glass', 'barnacle', 'net', 'squirt'];
const DYES: Record<Form, Dye[]> = {
  gorgon: [
    [[0.8, 0.07, 55], [0.55, 0.11, 35], [0.96, 0.02, 80], [0.86, 0.08, 70], [0.6, 0.13, 30]],
    [[0.62, 0.13, 25], [0.4, 0.12, 20], [0.94, 0.04, 60], [0.82, 0.1, 55], [0.55, 0.16, 25]],
    [[0.7, 0.05, 290], [0.42, 0.07, 285], [0.95, 0.01, 290], [0.85, 0.08, 330], [0.55, 0.12, 330]],
  ],
  glass: [
    [[0.93, 0.015, 210], [0.75, 0.05, 220], [0.99, 0.005, 200], [0.88, 0.08, 190], [0.8, 0.05, 210]],
    [[0.92, 0.03, 90], [0.76, 0.07, 75], [0.99, 0.01, 90], [0.85, 0.11, 70], [0.8, 0.08, 60]],
    [[0.88, 0.04, 330], [0.7, 0.09, 320], [0.98, 0.01, 330], [0.86, 0.09, 20], [0.78, 0.1, 340]],
  ],
  barnacle: [
    [[0.42, 0.05, 40], [0.3, 0.06, 35], [0.92, 0.025, 230], [0.7, 0.19, 48], [0.45, 0.12, 30]],
    [[0.5, 0.09, 50], [0.24, 0.04, 40], [0.95, 0.02, 95], [0.62, 0.2, 28], [0.5, 0.14, 35]],
    [[0.36, 0.05, 300], [0.24, 0.05, 290], [0.9, 0.035, 200], [0.8, 0.15, 85], [0.45, 0.12, 330]],
  ],
  net: [
    [[0.88, 0.16, 98], [0.74, 0.15, 85], [0.97, 0.04, 100], [0.93, 0.13, 100], [0.8, 0.15, 85]],
    [[0.93, 0.02, 90], [0.78, 0.05, 80], [0.98, 0.01, 90], [0.95, 0.04, 95], [0.8, 0.08, 60]],
    [[0.62, 0.19, 28], [0.48, 0.17, 25], [0.94, 0.04, 50], [0.75, 0.16, 40], [0.6, 0.19, 28]],
    [[0.6, 0.1, 235], [0.4, 0.1, 250], [0.92, 0.03, 220], [0.78, 0.1, 200], [0.55, 0.12, 250]],
    [[0.68, 0.13, 345], [0.48, 0.14, 340], [0.95, 0.03, 350], [0.82, 0.1, 20], [0.62, 0.16, 350]],
    [[0.66, 0.12, 165], [0.44, 0.1, 175], [0.95, 0.04, 150], [0.84, 0.13, 120], [0.6, 0.13, 160]],
    [[0.6, 0.15, 305], [0.42, 0.15, 295], [0.94, 0.03, 310], [0.8, 0.11, 330], [0.58, 0.17, 310]],
  ],
  squirt: [
    [[0.85, 0.04, 230], [0.62, 0.12, 245], [0.98, 0.01, 220], [0.88, 0.09, 210], [0.72, 0.13, 60]],
    [[0.84, 0.06, 150], [0.62, 0.13, 145], [0.98, 0.02, 120], [0.9, 0.12, 105], [0.68, 0.13, 40]],
    [[0.84, 0.06, 325], [0.6, 0.16, 320], [0.98, 0.01, 330], [0.86, 0.12, 60], [0.68, 0.16, 20]],
  ],
};

type Make = Grow;
type Made = Omit<TissueSpec, 'dye'>;

function gorgon({ P, U, parts, D, ground }: Make): Made {
  // Gorgonocephalus: ten radial shields on the disc, granules in rings along every arm, the last
  // branches rolled up like watch springs.
  const R = 0.36 + 0.1 * P.size, gens = D > 0.6 ? 3 + Math.floor(P.count * 1.999) : D > 0.3 ? 3 : 2, L0 = (0.62 + 0.3 * P.reach) * (gens === 4 ? 0.88 : 1), rise = 0.25 + 0.75 * P.tall, y0 = 0.2;
  parts.push(turned({
    base: V(0, y0, 0), axis: V(0, 1, 0), rows: 44, sides: 110, thick: R * 0.3,
    ring: (u, a, q) => { const t = u * Math.PI, five = Math.cos(5 * a), r = Math.sin(t) ** 0.8, rib = bump(Math.abs(five) - 0.88, 0.1) * ease(0.5, 0.62, u) * (1 - ease(0.88, 0.98, u)) * ease(-0.3, 0.2, five); q[0] = R * r * (1 + 0.16 * five * r); q[1] = R * (-0.4 * Math.cos(t)) * (u > 0.5 ? 1 : 0.6) + R * 0.13 * rib + R * 0.03 * Math.sin(u * 60) * (1 - rib); },
    paint: (u, a, _s, p) => { const five = Math.cos(5 * a), rib = bump(Math.abs(five) - 0.88, 0.12) * ease(0.5, 0.62, u) * (1 - ease(0.88, 0.98, u)) * ease(-0.3, 0.2, five); p.shell = 1; p.pale = 0.85 * rib; p.mark = 0.75 * (1 - rib) * ease(0.5, 0.7, u); p.hollow = 0.4 * (1 - rib) * bump(five + 0.2, 0.4); },
  }));
  const spines: Stem[] = [];
  const arm = (from: Vector3, dir: Vector3, L: number, r: number, depth: number, id: number, ph: number) => {
    const end = depth >= gens, out = V(from.x, 0, from.z).normalize(), d = dir.clone(), p = from.clone(), pts = [from.clone().addScaledVector(d, -0.75 * r), from.clone()], steps = end ? 46 : 8, len = end ? L * (1.7 + 0.5 * P.lean) : L, turns = 1.5 + 1.2 * U(2);
    const axis = new Vector3().crossVectors(d, V(0, 1, 0)).normalize().addScaledVector(out, 0.25 * (id % 2 ? 1 : -1)).normalize();
    for (let i = 1; i <= steps; i++) { const t = i / steps; if (end) d.applyAxisAngle(axis, (-turns * TAU * 3 * t * t) / steps); else d.addScaledVector(V(0, 1, 0), 0.03 * rise).normalize(); p.addScaledVector(d, (len / steps) * (end ? 1.25 * (1 - 0.62 * t) : 1)); pts.push(p.clone()); }
    const joints = Math.round(len / (r * 1.7 + 0.012));
    // A fork is a round knot: the arm ends in one, a little past the place where both branches begin inside it.
    if (!end) pts.push(p.clone().addScaledVector(d, r * 0.55));
    const part = limb({
      points: pts, dorsal: V(0, 1, 0), rows: end ? 58 : Math.min(joints * 3, 34), sides: depth < 2 ? 12 : 7, close: 'both', balls: end ? 10 : 6, r: (u) => r * (end ? 1 - 0.8 * u : 1 - 0.2 * u) * (end ? 1 : 1 + 0.35 * bump(1 - u, 0.12)),
      form: (u) => 0.9 + 0.22 * Math.abs(Math.sin(u * joints * Math.PI)), paint: (u, a, _s, q) => { const j = Math.abs(Math.sin(u * joints * Math.PI)); q.shell = 1; q.pale = 0.6 * ease(0.7, 1, j) * ease(-0.3, 0.6, Math.cos(a)); q.mark = 0.6 * (1 - ease(0.1, 0.5, j)); q.hollow = 0.45 * (1 - ease(0, 0.4, j)); q.tip = end ? 0.7 * u : 0; if (end) { const m = 0.05 * u; q.fy = m; q.fx = m * out.x; q.fz = m * out.z; q.phase = ph; } },
    });
    parts.push(part);
    if (end) return;
    if (depth < 2) for (let k = 2; k < joints - 1; k += 2) for (const z of [-1, 1]) { const f = part.frame(k / joints), dd = f.side.clone().multiplyScalar(z).addScaledVector(f.dorsal, -0.5).normalize(); spines.push({ on: flank(part, k / joints, dd), from: f.point.clone().addScaledVector(dd, r * 0.7), to: f.point.clone().addScaledVector(dd, r * 1.9), r: r * 0.2 }); }
    const side = new Vector3().crossVectors(V(0, 1, 0), d).normalize(), sp = 0.5 + 0.18 * P.flare - 0.04 * depth;
    for (const z of [-1, 1]) arm(p, d.clone().addScaledVector(side, z * sp).add(V(0, 0.14 * rise, 0)).normalize(), L * (0.72 + 0.12 * U(20 + depth, id * 2 + (z > 0 ? 1 : 0))), r * 0.76, depth + 1, id * 2 + (z > 0 ? 1 : 0), ph + z * 0.3);
  };
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU, o = V(Math.cos(a), 0, -Math.sin(a)); arm(o.clone().multiplyScalar(R * 0.95).setY(y0), o.clone().add(V(0, 0.22 + 0.5 * rise + 0.6 * Math.max(ground(o.x * 0.8, o.z * 0.8), 0), 0)).normalize(), L0, 0.062 + 0.02 * P.size, 0, k + 1, a); }
  // Between the arms that fish, five short ones hold on to the ground.
  for (let k = 0; k < 5; k++) { const a = ((k + 0.5) / 5) * TAU, at = (r: number) => { const x = Math.cos(a) * r, z = -Math.sin(a) * r; return V(x, Math.max(ground(x, z), -0.35) + 0.02, z); }; parts.push(limb({ points: curve([V(Math.cos(a) * R * 0.7, y0 - 0.02, -Math.sin(a) * R * 0.7), at(R * 1.15).add(V(0, 0.05, 0)), at(R * 1.6).add(V(0, -0.01, 0)), at(R * 2).add(V(0.05, -0.04, 0.05))]), rows: 40, sides: 9, close: 'end', r: (u) => 0.055 * (1 - 0.65 * u), form: (u) => 0.9 + 0.2 * Math.abs(Math.sin(u * 44)), paint: (u, _a, _s, q) => { q.shell = 1; q.pale = 0.5 * Math.abs(Math.sin(u * 44)); q.mark = 0.3; } })); }
  if (spines.length) parts.push(thicket(spines, { rows: 2, sides: 5, foot: { rings: 1, flare: 0.8, rise: 0.8, blend: 0.3 }, r: (q) => 1.2 - 0.9 * q, paint: (_q, _a, _k, p) => { p.shell = 1; p.pale = 0.7; } }));
  rooted(parts, 0.25, 1.6, 0.7);
  return { soft: 'mantle', hard: 'stereom', scale: 0.4, hardScale: 0.22, print: 0.08, stain: 0.5, relief: 1, rate: 0.6 };
}

function glass({ P, U, parts, D }: Make): Made {
  // Euplectella: strands along, strands round, strands both ways across, a sieve over the mouth
  // and crests that climb the outside.
  const H = 2 + 0.9 * P.tall, R = 0.3 + 0.16 * P.flare, lean = (U(10) - 0.5) * 0.7, kind = Math.floor(U(3) * 3), long = 2 * Math.round((8 + 4 * P.ribs) * (0.6 + 0.4 * D)), hoops = Math.round(H * (7 + 4 * D)), t = 0.0125;
  const prof = (u: number) => (kind === 0 ? 0.55 + 0.5 * ease(0, 0.7, u) : kind === 1 ? 0.5 + 0.75 * Math.sin(Math.PI * clamp01(0.1 + 0.72 * u)) : 0.42 + 0.95 * u ** 2.4) * (1 + 0.04 * Math.sin(u * 14));
  const spine = curve([V(0, 0.02, 0), V(lean * 0.15, H * 0.4, 0), V(lean * 0.6, H * 0.8, 0.05), V(lean, H, 0.12)], 40);
  const at = (u: number, a: number, k = 1) => { const x = clamp01(u) * 40, i = Math.min(Math.floor(x), 39), p = spine[i].clone().lerp(spine[i + 1], x - i), T = spine[i + 1].clone().sub(spine[i]).normalize(), D = V(1, 0, 0).addScaledVector(T, -T.x).normalize(), S = new Vector3().crossVectors(T, D), r = R * prof(u) * k; return p.addScaledVector(D, Math.cos(a) * r).addScaledVector(S, Math.sin(a) * r); };
  const strand = (f: (s: number) => Vector3, n: number, w: number, dye: (u: number, p: import('../parts').Paint) => void, sides = 5) => { const pts: Vector3[] = []; for (let i = 0; i <= n; i++) pts.push(f(i / n)); parts.push(limb({ points: pts, rows: n, sides, spread: 'even', close: 'none', balls: 6, r: () => w, paint: (u, _a, _s, p) => { p.shell = 1; p.thin = 0.8; dye(u, p); } })); };
  for (let i = 0; i < long; i++) strand((s) => at(s, (i / long) * TAU), 44, t * (i % 2 ? 1 : 1.45), (_u, p) => { p.pale = 0.8; });
  for (let i = 1; i <= hoops; i++) strand((s) => at(i / hoops, s * TAU, 0.985), 34, t * (i === hoops ? 3.2 : 0.95), (_u, p) => { p.pale = 0.7; });
  const turn = 1.2 + 0.8 * U(4);
  for (const h of [-1, 1]) for (let i = 0; i < 9; i++) strand((s) => at(s, h * s * TAU * turn + (i / 9) * TAU, 1.01), 48, t * 0.9, (_u, p) => { p.pale = 0.5; p.tip = 0.25; });
  // Crests: low ruffled walls that wind up the outside. On a young one, which sediment covers higher, they begin higher: cut by the sand they would lie on it in shreds.
  const crests = 2 + Math.floor(3 * U(5)), low = lerp(0.66, 0.3, ease(0.55, 0.8, D));
  for (let i = 0; i < crests; i++) { const pts: Vector3[] = [], outs: Vector3[] = [], h = i % 2 ? 1 : -1; for (let k = 0; k <= 60; k++) { const u = low + (0.98 - low) * (k / 60), a = h * u * TAU * turn + (i / crests) * TAU, q = at(u, a), c = at(u, a, 0); pts.push(q); outs.push(q.clone().sub(c).normalize()); } parts.push(sweep({ points: pts, dorsal: (k) => outs[k], rows: 120, sides: 8, radius: () => 0.02, section: (u, a, w) => { const e = Math.sin(Math.PI * u) ** 0.5, hgt = R * 0.24 * e * (0.8 + 0.2 * Math.sin(u * 90)); w[0] = (0.5 + 0.5 * Math.cos(a)) * hgt; w[1] = Math.sin(a) * 0.011 + (0.5 + 0.5 * Math.cos(a)) ** 2 * 0.035 * Math.sin(u * 75); }, paint: (_u, a, _s, p) => { p.shell = 1; p.thin = 0.9; p.pale = 0.75; p.tip = 0.6 * ease(0.4, 1, Math.cos(a)); } })); }
  // The sieve plate: a domed web over the mouth.
  const top = (r: number, a: number) => at(1, a, r).add(V(0, 0.16 * R * (1 - r * r) * 2, 0));
  for (let i = 0; i < 9; i++) strand((s) => top(Math.abs(1 - 2 * s), (i / 9) * Math.PI + (s > 0.5 ? Math.PI : 0)), 16, t, (_u, p) => { p.pale = 0.9; });
  for (const r of [0.28, 0.52, 0.76]) strand((s) => top(r, s * TAU), 28, t, (_u, p) => { p.pale = 0.9; });
  // The beard that holds it in the mud.
  const beard: Stem[] = []; for (let i = 0; i < 70; i++) { const a = (Math.round(U(20, i) * long) / long) * TAU, b = at(0.03 + 0.06 * U(21, i), a), o = V(Math.cos(a), 0, Math.sin(a)); beard.push({ from: b, via: b.clone().addScaledVector(o, 0.1).add(V(0, -0.02, 0)), to: b.clone().addScaledVector(o, 0.14 + 0.16 * U(22, i)).add(V(0, -0.24, 0)), r: 0.006 }); }
  parts.push(thicket(beard, { rows: 4, sides: 4, r: () => 1, paint: (_q, _a, _k, p) => { p.shell = 1; p.pale = 0.9; } }));
  rooted(parts, 0.2, H, 0.35);
  return { soft: 'jelly', hard: 'nacre', scale: 0.4, hardScale: 0.2, print: 0, stain: 0.1, nacre: 0.35, relief: 0.5, rate: 0.6 };
}

/** A leg of the hand, or a hair of it: where it is rooted, its line and the side it curls to, how far along the leg it stands (-1: the leg itself). */
interface Cirrus extends Stem { root: Vector3; line: Vector3; side: Vector3; at: number; one: Netter; pair: number }

/** The animals whose legs a part holds: their rows are given out when the colony is complete. */
const FLOCKS = new WeakMap<Part, Netter[]>();

/** Rings along a barnacle's leg. */
const LEG = 14;
function barnacle({ P, U, parts, D, ground }: Make): Made {
  // Lepas and Pollicipes: a leathery stalk, five porcelain plates with a bright seam, and a hand
  // of feathered legs that opens and grasps.
  const n = Math.max(Math.round((6 + 5 * P.count) * D), 1), foot = standing(ground), pol = U(2) < 0.4, big = 0.36 + 0.14 * P.size, legs: Cirrus[] = [], hairs: Cirrus[] = [], flock: Netter[] = [], hands: { head: Vector3; up: Vector3; side: Vector3; front: Vector3; s: number; h: number; i: number }[] = [], free = (y: number) => 0.6 * clamp01((y - 0.15) / 1.6) ** 0.8;
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + U(3) * TAU, k = Math.sqrt((i + 0.2) / n), out = V(Math.cos(a), 0, Math.sin(a) * 0.8), s = big * (i ? 0.62 + 0.42 * U(10, i) : 1.08), l = (0.55 + 0.95 * P.tall) * (pol ? 0.55 : 1) * (0.7 + 0.5 * U(11, i)), b = foot(out.x * 0.3 * k, out.z * 0.3 * k).add(V(0, -0.05, 0)), dir = out.clone().multiplyScalar(0.75 * k).add(V(0, 1, 0)).normalize();
    const mid = b.clone().addScaledVector(dir, l * 0.55).add(V(0.08 * Math.sin(i * 3), 0, 0.08 * Math.cos(i * 2))), head = b.clone().addScaledVector(dir, l).addScaledVector(out, 0.1 * k);
    // On a slope the foot goes in until its high side is under.
    let high = 0; for (let j = 0; j < 8; j++) { const w = 0.24 * s, x = b.x + w * Math.cos(j * 0.785), z = b.z + w * Math.sin(j * 0.785); high = Math.max(high, b.y - ground(x, z)); } b.addScaledVector(dir, -Math.min(high, 0.4 * s));
    parts.push(limb({ points: curve([b, mid, head]), rows: 48, sides: 14, close: 'none', r: (u) => s * lerp(0.22, 0.3, u) * (1 + 0.12 * Math.sin(u * 5 + i)), form: (u, q) => 1 + 0.05 * Math.sin(u * 95) * (0.6 + 0.4 * Math.sin(q * 3 + u * 20)), paint: (u, q, _s, p) => { const fold = Math.sin(u * 95 + Math.sin(q * 5)); p.mark = 0.38 + 0.32 * fold; p.pale = 0.3 - 0.2 * fold; p.hollow = 0.25; p.tip = 0.55 * ease(0.9, 1, u); } }));
    parts[parts.length - 1].tag = ['stalk', i, 0];
    // The capitulum: flat, taller than broad, its front edge open for the legs.
    const up = head.clone().sub(mid).normalize(), face = V(Math.sin(a * 0.7) * 0.5, 0, 1).normalize(), side = face.clone().addScaledVector(up, -face.dot(up)).normalize(), front = new Vector3().crossVectors(up, side).multiplyScalar(i % 2 ? 1 : -1), h = s * (pol ? 1.25 : 1.6);
    // Seams between plates, as the distance to a few lines on the flank (x: front, y: up).
    const seam = (x: number, y: number) => Math.min(Math.abs(y - 0.52 - 0.34 * x) + (x < -0.72 ? 1 : 0), Math.abs(x + 0.62 - 0.22 * (y - 0.4) ** 2 * 3), pol ? Math.abs(y - 0.24 - 0.1 * x) : 9);
    parts.push(turned({
      base: head.clone().addScaledVector(up, -0.04), axis: up, dorsal: front, rows: 52, sides: 56, thick: s * 0.35,
      ring: (u, q, w) => { const x = Math.cos(q), y = Math.sin(q), pr = Math.sin(Math.PI * clamp01(0.1 + 0.9 * u) ** 0.85) ** 0.72, cut = bump(seam(x, u), 0.03); const rx = s * 0.56 * pr * (1 + 0.1 * x), ry = s * 0.24 * pr; w[0] = (rx * ry) / Math.hypot(ry * x, rx * y || 1e-6) * lerp(0.74, 1, ease(0, 0.1, u)) * (1 - 0.06 * cut - 0.13 * bump(q > Math.PI ? turnTo(q, TAU) : q, 0.1) * ease(0.3, 0.45, u)) + 0.004 * Math.sin(u * 70 + 3 * x) * pr; w[1] = h * u + s * 0.12 * x * u; },
      paint: (u, q, _s, p) => { const x = Math.cos(q), d = seam(x, u), gap = bump(q > Math.PI ? turnTo(q, TAU) : q, 0.13) * ease(0.3, 0.45, u); p.shell = 1; p.tip = 0.95 * bump(d, 0.045); p.pale = 0.92 * (1 - p.tip) * (1 - gap); p.deep = 0.8 * gap; p.tip = Math.max(p.tip, 0.9 * bump(Math.abs(q > Math.PI ? turnTo(q, TAU) : q) - 0.2, 0.06) * ease(0.3, 0.45, u)); p.hollow = 0.25 * (0.5 + 0.5 * Math.sin(u * 70 + 3 * x)); },
    }));
    parts[parts.length - 1].tag = ['shell', i, 0];
    hands.push({ head, up, side, front, s, h, i });
  }
  for (const { head, up, side, front, s, h, i } of hands) {
    // Rooted in the middle of the shell, behind the slit.
    const root = head.clone().addScaledVector(up, h * 0.56).addScaledVector(front, s * 0.12), one: Netter = { k: i + 11 * U(40), row: 0, long: !pol };
    const ll = s * (1.15 + 0.9 * P.reach) * (0.55 + 0.45 * U(12, i));
    flock.push(one);
    // Six pairs, each leg split in two: a fan of combs, every one bent inwards along a circle (motion/rig.ts rolls it up).
    const stations = Math.round(lerp(5, 7, clamp01((s - 0.2) / 0.3)));
    for (let j = 0; j < PAIRS; j++) for (const z of [-1, 1]) for (const e of [0, 1]) {
      const far = j / (PAIRS - 1), an = lerp(0.42, 1.36, far) + 0.07 * (e - 0.5), splay = z * (0.12 + 0.2 * e);
      // In the plane of the slit where it leaves the shell, and splayed only beyond it.
      const d = front.clone().multiplyScalar(Math.cos(an)).addScaledVector(up, Math.sin(an)).normalize(), c = front.clone().multiplyScalar(Math.sin(an)).addScaledVector(up, -Math.cos(an)).normalize();
      const L = ll * lerp(0.62, 1.22, far ** 0.8) * (e ? 1 : 0.9);
      const g = root.clone().addScaledVector(side, z * s * 0.02).addScaledVector(up, s * 0.16 * far), flank = new Vector3().crossVectors(d, c);
      const path = (q: number, p: Vector3, t: Vector3) => { const w = REST * q; p.copy(g).addScaledVector(d, (Math.sin(w) / REST) * L).addScaledVector(c, ((1 - Math.cos(w)) / REST) * L).addScaledVector(side, splay * q * q * L); t.copy(d).multiplyScalar(Math.cos(w)).addScaledVector(c, Math.sin(w)).addScaledVector(side, 2 * splay * q).normalize(); };
      const leg: Cirrus = { from: g, to: new Vector3(), r: s * 0.03 * (e ? 1 : 0.86), dorsal: c.clone().negate(), path, at: -1, line: d.clone().multiplyScalar(L), side: c, one, pair: j, root: g, phase: i * 1.7 + j * 0.25 };
      path(1, leg.to, new Vector3()); legs.push(leg);
      const b = new Vector3(), t = new Vector3(), n = new Vector3();
      for (let m = 0; m < stations; m++) {
        const q = 0.32 + 0.66 * ((m + 0.5) / stations), len = L * 0.27 * (1 - 0.45 * q) * 1.3 * lerp(0.55, 1, far);
        // On the leg as it is drawn, from ring to ring: beside its true curve it would miss it.
        const at = Math.min(Math.floor(q * LEG), LEG - 1), next = new Vector3(); path((at + 1) / LEG, next, t); path(at / LEG, b, t); b.lerp(next, q * LEG - at); path(q, next, t); n.crossVectors(flank, t).normalize();
        for (const f of [-1, 1]) { const from = b.clone().addScaledVector(n, s * 0.012 * (1.15 - 0.85 * q)), way = n.clone().addScaledVector(flank, f * 0.42).addScaledVector(t, 0.42).normalize(); hairs.push({ ...leg, root: g, path: undefined, dorsal: undefined, from, via: from.clone().addScaledVector(way, len * 0.55), to: from.clone().addScaledVector(way, len).addScaledVector(t, len * 0.22), r: s * 0.0085, at: q }); }
      }
    }
  }
  /** What rolls a cirrus up, and the plain sway of it where there are no joints (the tanks). */
  const cirri = (stems: Cirrus[], part: Part) => {
    const hold = part.hold!, o = [0, 0, 0, 0, 0], rows = part.rows, one = rows + 1, each = one / stems.length;
    part.furl = (u, _a, out) => { hold(u, o); const k = o[4], s = stems[k], i = Math.round(u * rows) - k * each; s.root.toArray(out, 0); out[3] = s.at < 0 ? clamp01((i - 1) / (each - 3)) : s.at; s.line.toArray(out, 4); out[7] = s.one.row + s.pair; out[8] = free(s.root.y); s.side.toArray(out, 9); };
    return part;
  };
  const move = (s: Cirrus, t: number, p: import('../parts').Paint) => { const q = 0.16 * t * t, l = s.line; p.fx = s.side.x * q * l.length(); p.fy = s.side.y * q * l.length(); p.fz = s.side.z * q * l.length(); p.phase = s.phase ?? 0; };
  parts.push(cirri(legs, thicket(legs, { rows: LEG, sides: 5, r: (q) => (1.15 - 0.85 * q) * (0.82 + 0.3 * Math.abs(Math.sin(q * 12 * Math.PI))), paint: (q, _a, k, p) => { p.shell = 1; p.mark = 0.7; p.deep = 0.3 * (1 - q); p.pale = 0.4 * Math.abs(Math.sin(q * 12 * Math.PI)) * q; move(legs[k], q, p); } })));
  FLOCKS.set(parts[parts.length - 1], flock);
  parts.push(cirri(hairs, thicket(hairs, { rows: 1, sides: 3, r: (q) => 1.2 - 0.9 * q, paint: (q, _a, k, p) => { p.shell = 1; p.mark = 0.5; p.pale = 0.45 * q; p.thin = 0.4; move(hairs[k], hairs[k].at, p); } })));
  rooted(parts, 0.15, 1.6, 0.6);
  return { soft: 'leather', hard: 'carapace', scale: 0.25, hardScale: 0.4, print: 0.1, stain: 0.4, relief: 1.1, rate: 1.4, nacre: 0.25 };
}

function net({ P, U, parts, D, ground }: Make): Made {
  // Clathrina: hollow tubes that part and join again into a ball, a pillar, a cushion or an open
  // bowl, with a few chimneys where the water leaves.
  const habit = Math.floor(U(2) * 4), fine = U(3), n = Math.round(lerp(60, 165, fine) * D ** 0.7), R = (habit === 1 ? 0.5 : habit === 2 ? 0.98 : habit === 3 ? 0.95 : 0.74) * (0.9 + 0.25 * P.size), tall = habit === 1 ? 1.9 + 0.7 * P.tall : habit === 2 ? 0.42 : habit === 3 ? 0.95 + 0.4 * P.tall : 0.85 + 0.35 * P.tall, w = lerp(0.072, 0.034, fine) * D ** -0.25 * (0.85 + 0.35 * P.gap), waist = habit === 1 ? 0.3 : 0, c = V(0, 0.12 + R * tall * 0.72, 0), nodes: Vector3[] = [];
  for (let i = 0; i < n; i++) { let best = V(0, 0, 0), far = -1; for (let t = 0; t < 12; t++) { const y = 1 - 2 * U(20 + t, i), a = U(40 + t, i) * TAU, r = Math.sqrt(1 - y * y), k = (habit === 3 ? 0.96 : 0.72 + 0.28 * U(60 + t, i)) * (habit === 3 ? 1 + 0.3 * y : 1) * R * (1 + 0.14 * Math.sin((habit === 2 ? 5 : 3) * a + 2 * y) - waist * Math.cos(y * 5 + 6 * U(4))), p = c.clone().add(V(Math.cos(a) * r * k, y * k * tall, Math.sin(a) * r * k)); if (p.y < 0.08 || (habit === 3 && y > 0.25)) continue; let d = 9; for (const q of nodes) d = Math.min(d, q.distanceTo(p)); if (d > far) { far = d; best = p; } } nodes.push(best); }
  const seen = new Set<number>(), degree = new Array(n).fill(0);
  const edges: [number, number][] = [], girth = (q: number) => w * (0.8 + 0.5 * U(80, q));
  for (let i = 0; i < n; i++) { const near = nodes.map((q, j) => [q.distanceTo(nodes[i]), j]).sort((x, y) => x[0] - y[0]); for (let k = 1; k <= Math.min(3, n - 1); k++) { const j = near[k][1], key = Math.min(i, j) * 1000 + Math.max(i, j); if (seen.has(key) || degree[j] > 4) continue; seen.add(key); degree[i]++; degree[j]++; edges.push([i, j]); } }
  // A tube that found no neighbour with room for it reaches for the nearest one of the others: the net is one animal.
  const kin = nodes.map((_q, i) => i), root = (i: number): number => (kin[i] === i ? i : (kin[i] = root(kin[i]))); for (const [a, b] of edges) kin[root(a)] = root(b);
  for (;;) { let far = 99, a = -1, b = -1; for (let i = 1; i < n; i++) if (root(i) !== root(0)) for (let j = 0; j < n; j++) if (root(j) === root(0) && nodes[i].distanceTo(nodes[j]) < far) { far = nodes[i].distanceTo(nodes[j]); a = i; b = j; } if (a < 0) break; edges.push([a, b]); kin[root(a)] = root(b); }
  // Feet: the lowest knots reach down to the stone.
  const order = nodes.map((q, i) => [q.y, i]).sort((x, y) => y[0] - x[0]), knots = nodes.map((q) => q.clone()), thick = nodes.map((_q, i) => girth(i)), feet = new Set<number>();
  for (let k = 0; k < Math.min(12, n); k++) { const i = order[n - 1 - k][1], b = nodes[i], y = ground(b.x * 0.8, b.z * 0.8); if (y > -0.3) { feet.add(knots.length); edges.push([i, knots.length]); thick.push(w * 1.2); knots.push(V(b.x * 0.8, Math.max(y, -0.4) - 0.07, b.z * 0.8)); } }
  // The tubes run on through the knots: at each the two that lie straightest are one tube, and a third is born from its side.
  const at = knots.map(() => [] as number[]), next = new Map<string, number>(), done = new Set<number>();
  edges.forEach(([a, b], e) => { at[a].push(e); at[b].push(e); });
  const away = (q: number, e: number) => knots[edges[e][0] === q ? edges[e][1] : edges[e][0]].clone().sub(knots[q]).normalize();
  at.forEach((left, q) => { if (left.length > 1) { let best = 2, x = 0, y = 1; for (let i = 0; i < left.length; i++) for (let j = 0; j < i; j++) { const d = away(q, left[i]).dot(away(q, left[j])); if (d < best) { best = d; x = j; y = i; } } next.set(`${q} ${left[x]}`, left[y]); next.set(`${q} ${left[y]}`, left[x]); } });
  // A tube takes a corner on the inside, and what is born at that knot goes with it.
  const other = (q: number, e: number) => knots[edges[e][0] === q ? edges[e][1] : edges[e][0]], cuts = knots.map((k, q) => { const e = at[q].find((x) => next.has(`${q} ${x}`)); return e === undefined ? V(0, 0, 0) : other(q, e).clone().add(other(q, next.get(`${q} ${e}`)!)).multiplyScalar(0.5).sub(k).multiplyScalar(0.5).clampLength(0, 0.6 * thick[q]); });
  knots.forEach((k, q) => k.add(cuts[q]));
  // First the lines. Each runs through its knots and is then drawn soft, as a tube of flesh bends and a pipe does not.
  interface Tube { path: number[]; ring: boolean; e: number; points: Vector3[]; r: number[]; along: number[]; span: number }
  const tubes: Tube[] = [], through = new Map<number, { tube: Tube; i: number }>(), born = (k: number) => at[k].length > 1 && !feet.has(k);
  const run = (e0: number, q0: number) => {
    const path = [q0], ring = next.has(`${q0} ${e0}`); let e = e0, q = q0;
    while (!done.has(e)) { done.add(e); q = edges[e][0] === q ? edges[e][1] : edges[e][0]; path.push(q); const f = next.get(`${q} ${e}`); if (f === undefined) break; e = f; }
    const pts: Vector3[] = [], r: number[] = [], m = path.length - 1;
    path.forEach((k, i) => {
      pts.push(knots[k]); r.push(thick[k] * (!ring && (i === 0 || i === m) && born(k) ? 0.92 : at[k].length > 2 ? 1.08 : 1));
      if (i === m) return;
      // Between two knots a tube is slimmer and never straight.
      const a = knots[k], b = knots[path[i + 1]], id = k + path[i + 1], mid = a.clone().lerp(b, 0.5), out = mid.clone().sub(c).normalize(), across = new Vector3().crossVectors(out, b.clone().sub(a)).normalize(), L = a.distanceTo(b);
      pts.push(mid.addScaledVector(out, L * 0.12 * Math.sin(id)).addScaledVector(across, L * 0.3 * (U(83, id) - 0.5))); r.push(Math.min(thick[k], thick[path[i + 1]]) * (0.72 + 0.16 * U(84, id)));
    });
    const N = m * 8, line = new CatmullRomCurve3(ring ? pts.slice(0, -1) : pts, ring, 'centripetal'), points = Array.from({ length: N + 1 }, (_v, i) => line.getPoint(i / N));
    for (let pass = 0; pass < 14; pass++) { const was = points.map((v) => v.clone()); for (let i = ring ? 0 : 1; i < (ring ? N + 1 : N); i++) points[i].lerp(was[i === 0 ? N - 1 : i - 1].add(was[i === N ? 1 : i + 1]).multiplyScalar(0.5), 0.5); if (ring) points[N].copy(points[0]); }
    const tube: Tube = { path, ring, e: e0, points, r, along: [0], span: 0 }; tubes.push(tube);
    path.forEach((k, i) => { if ((i > 0 && i < m) || (ring && i === 0)) through.set(k, { tube, i: i * 8 }); });
  };
  // First the tubes with a loose end, from it; then what goes round.
  at.forEach((es, q) => es.forEach((e) => { if (!done.has(e) && !next.has(`${q} ${e}`)) run(e, q); }));
  edges.forEach(([a], e) => { if (!done.has(e)) run(e, a); });
  // A tube that ends at a knot starts on the line of the one that runs through it.
  for (const t of tubes) for (const end of t.ring ? [] : [0, 1]) {
    const N = t.points.length - 1, host = through.get(t.path[end ? t.path.length - 1 : 0]); if (!host) continue;
    const shift = host.tube.points[host.i].clone().sub(t.points[end ? N : 0]);
    for (let i = 0; i < 6; i++) t.points[end ? N - i : i].addScaledVector(shift, (1 - i / 6) ** 2);
  }
  // The vents. The youngest of a colony is woven of a few knots only: its vents stand closer, never past the last knot.
  const knot = (k: number) => { const t = through.get(k); return t ? t.tube.points[t.i] : knots[k]; };
  const vents = Math.min(habit === 2 ? 7 : habit === 1 ? 1 : 2 + Math.floor(3 * U(5)), n), apart = Math.min(habit === 2 ? 5 : 2, Math.floor((n - 1) / Math.max(vents - 1, 1)));
  const spouts = Array.from({ length: vents }, (_v, k) => {
    const b = knot(order[k * apart][1]), h = (habit === 1 ? 0.35 : 0.16) + 0.24 * U(81, k), w = (0.045 + 0.03 * U(82, k)) * (habit === 1 ? 1.7 : 1), d = b.clone().sub(c).setY(0).multiplyScalar(0.25).add(V(0, 1, 0)).normalize(), lean = V(U(85, k) - 0.5, 0, U(86, k) - 0.5), hem = 0.05 + 0.07 * U(87, k);
    // The outside, from the round end hidden in the net up to the lip: a waist, then it opens.
    const base = b.clone().addScaledVector(d, -0.9 * w), wide = (t: number) => w * (1.05 + 0.38 * ease(0.45, 1, t) - 0.12 * bump(t - 0.45, 0.25)) * Math.sqrt(1 - Math.max(1 - (t * (h + w)) / w, 0) ** 2);
    return { k, h, w, d, lean, hem, base, wide };
  });
  // Every tube as the others feel it: they grow into one another, and the vents out of them.
  const strands: Strand[] = [];
  for (const t of tubes) {
    const { points, along, r } = t; for (let i = 1; i < points.length; i++) t.span += points[i].distanceTo(points[i - 1]);
    for (let i = 1; i < points.length; i++) along.push(along[i - 1] + points[i].distanceTo(points[i - 1]) / t.span);
    strands.push({ points, ring: t.ring, girth: points.map((_p, i) => { const k = Math.min(Math.floor(i / 4), r.length - 2), f = i / 4 - k; return lerp(r[k], r[k + 1], f * f * (3 - 2 * f)); }) });
  }
  for (const v of spouts) strands.push({ points: [0.35, 0.5, 0.65, 0.8].map((t) => v.base.clone().addScaledVector(v.d, (v.h + v.w) * t)), girth: [0.35, 0.5, 0.65, 0.8].map(v.wide) });
  const knit = woven(strands, 0.27 * w);
  /** A skin worked out once for every point of its mesh: how far out it stands, how much of it is the others' flesh, which way it looks. */
  const skin = (part: () => Part, work: (u: number, a: number, out: number[]) => void) => {
    let R = 0, N = 0, kept = new Float32Array(0); const out = [0, 0, 0, 0, 0], row: number[] = [];
    return (u: number, a: number, of: number): number => {
      const p = part(); if (p.rows !== R || p.sides !== N) { R = p.rows; N = p.sides; kept = new Float32Array((R + 1) * N * 5).fill(NaN); row.length = 0; for (let i = 0; i <= R; i++) row.push(p.rowU ? p.rowU(i, R) : i / R); }
      let lo = 0, hi = R; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (row[m] <= u) lo = m; else hi = m; }
      const y = clamp01((u - row[lo]) / Math.max(row[hi] - row[lo], 1e-9)), g = ((((a / TAU) % 1) + 1) % 1) * N, j = Math.floor(g) % N, x = g - Math.floor(g);
      const at = (i: number, s: number) => { const o = (i * N + (s % N)) * 5; if (Number.isNaN(kept[o])) { work(row[i], ((s % N) / N) * TAU, out); kept.set(out, o); } return kept[o + of]; };
      return lerp(lerp(at(lo, j), at(lo, j + 1), x), lerp(at(hi, j), at(hi, j + 1), x), y);
    };
  };
  const looks = (skin: (u: number, a: number, of: number) => number) => (u: number, a: number, out: number[]) => { for (let i = 0; i < 3; i++) out[i] = skin(u, a, 2 + i); out[3] = ease(0.02, 0.3, skin(u, a, 1)); };
  tubes.forEach((t, own) => {
    const { points, path, along, e } = t, m = path.length - 1, { girth } = strands[own], place = (u: number) => { let lo = 0, hi = along.length - 1; while (hi - lo > 1) { const q = (lo + hi) >> 1; if (along[q] <= u) lo = q; else hi = q; } return lo + clamp01((u - along[lo]) / Math.max(along[hi] - along[lo], 1e-9)); };
    const thickAt = (u: number) => { const x = place(u), i = Math.min(Math.floor(x), girth.length - 2); return lerp(girth[i], girth[i + 1], x - i); };
    const ends = t.ring ? [] : [0, m].filter((i) => born(path[i])).map((i) => (i ? 1 : 0));
    const part: Sweep = limb({
      points, rows: m * 9 + 2 + 3 * ends.length, sides: fine > 0.5 ? 9 : 11, balls: m * 4, close: t.ring ? 'none' : 'both', spread: 'even', r: thickAt, form: (u, q) => stands(u, q, 0),
      paint: (u, q, _s, p) => { p.pale = 0.25 * ease(0.2, 1, Math.sin(3 * q + 8 * u * m + e)) * (1 - stands(u, q, 1)); p.thin = 0.35; },
    });
    const stands = skin(() => part, (u, q, out) => { const f = part.frame(u), r = thickAt(u) * (1 + 0.06 * Math.sin(9 * u * m + 2 * q + e) * (t.ring ? Math.sin(Math.PI * u) : 1)), x = Math.cos(q), y = Math.sin(q); knit(own, place(u), f.point, f.dorsal.x * x + f.side.x * y, f.dorsal.y * x + f.side.y * y, f.dorsal.z * x + f.side.z * y, r, out); out[0] /= thickAt(u); });
    // The rings stand closer where the tube leaves the one it is born from, and few are spent inside it.
    const sum = [0], FINE = m * 40;
    for (let i = 1; i <= FINE; i++) { let d = 1; for (const end of ends) { const s = (Math.abs((i - 0.5) / FINE - end) * t.span) / thick[path[end * m]]; d *= lerp(0.3, 1, ease(0.5, 0.9, s)) * (1 + 1.3 * bump(s - 1.35, 0.6)); } sum.push(sum[i - 1] + d); }
    part.rowU = (i, R) => { const goal = (i / R) * sum[FINE]; let lo = 0, hi = FINE; while (hi - lo > 1) { const q = (lo + hi) >> 1; if (sum[q] <= goal) lo = q; else hi = q; } return (lo + (goal - sum[lo]) / (sum[hi] - sum[lo])) / FINE; };
    part.face = looks(stands);
    parts.push(part);
  });
  spouts.forEach(({ k, h, w, d, lean, hem, base, wide }, i) => {
    // A chimney: born from the net, narrow in the middle, a thin lip that opens and rolls over, and the dark inside. It leans, and no lip is a circle.
    const dorsal = lean.clone().addScaledVector(d, -lean.dot(d)).normalize(), across = new Vector3().crossVectors(d, dorsal), p = new Vector3(), height = (t: number) => (h + w) * t;
    let part: Part | undefined;
    const stands = skin(() => part!, (u, a, out) => { const t = Math.min(u / 0.68, 1), x = Math.cos(a), y = Math.sin(a); p.copy(base).addScaledVector(d, height(t)); knit(tubes.length + i, 0, p, dorsal.x * x + across.x * y, dorsal.y * x + across.y * y, dorsal.z * x + across.z * y, Math.max(wide(t), 0.02 * w), out); });
    part = turned({ base, axis: d, dorsal, rows: 26, sides: 20, ring: (u, a, q) => {
      const t = Math.min(u / 0.68, 1), lip = ease(0.68, 0.8, u), i = clamp01((u - 0.8) / 0.2), roll = Math.sin(Math.PI * clamp01((u - 0.62) / 0.2)), wave = Math.cos(2 * a + k) + 0.6 * Math.sin(3 * a + 2 * k);
      q[0] = (part && t < 0.8 ? stands(u, a, 0) : wide(t)) - w * (0.3 * lip + 0.15 * i - 0.1 * roll) + w * hem * wave * 1.3 * ease(0.3, 1, t); q[1] = height(t) + 0.12 * w * roll + hem * w * 1.4 * wave * ease(0.7, 1, t) * (1 - i) - h * 0.75 * i;
      q[0] += 0.5 * w * ease(0.1, 1, t) * lean.length() * Math.cos(a);
    }, paint: (u, _a, _s, p) => { p.thin = 0.35 * (1 - ease(0.2, 0.45, u)) + 0.5 * ease(0.5, 0.75, u); p.deep = 0.85 * ease(0.82, 0.96, u); p.pale = 0.6 * bump(u - 0.72, 0.06); } });
    part.face = looks(stands);
    parts.push(part);
  });
  rooted(parts, 0.2, 2, 0.3);
  return { soft: 'sponge', scale: 0.3, print: 0.12, stain: 0.55, relief: 1.5, rate: 0.5 };
}

function squirt({ P, U, parts, D, ground }: Make): Made {
  // Clavelina: clear bottles in a bunch, each with its two spouts, a pharynx like a woven basket,
  // white rings round the throat, and the gut and heart below.
  const n = Math.max(Math.round((9 + 9 * P.count) * D), 2), foot = standing(ground), H = 0.85 + 0.55 * P.tall, wide = 0.15 + 0.07 * P.flare, inner: Part[] = [], outer: Part[] = [], rings = 2 + Math.floor(3 * U(2));
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + U(3), k = Math.sqrt((i + 0.3) / n), o = V(Math.cos(a), 0, Math.sin(a) * 0.85), h = H * (1.15 - 0.45 * k) * (0.8 + 0.35 * U(10, i)), r = wide * (0.8 + 0.4 * U(11, i)), b = foot(o.x * 0.4 * k, o.z * 0.4 * k, 0.7 * r).add(V(0, -0.03 - 0.2 * r, 0)), d = o.clone().multiplyScalar(0.62 * k).add(V(0, 1, 0)).normalize(), nod = i * 1.3;
    const face = V(Math.sin(nod), 0, Math.cos(nod)), prof = (u: number) => 0.42 + 0.62 * ease(0.08, 0.5, u) - 0.14 * ease(0.75, 1, u), move = (h2: number, p: import('../parts').Paint) => { p.fx = 0.02 * h2; p.fz = 0.015 * h2; p.phase = nod; };
    inner.push(turned({ base: b.clone().addScaledVector(d, h * 0.4), axis: d, dorsal: face, rows: 30, sides: 24, ring: (u, q, w) => { w[0] = r * 0.72 * Math.sin(Math.PI * clamp01(0.06 + 0.9 * u)) ** 0.5 * (1 + 0.05 * Math.cos(12 * q) * (1 - ease(0.85, 0.97, u))); w[1] = h * 0.53 * u; }, paint: (u, q, _s, p) => { const weave = Math.max(ease(0.5, 0.9, Math.cos(12 * q)), ease(0.5, 0.9, Math.cos(u * TAU * 7))); p.mark = 0.95 * weave; p.thin = 0.75; p.tip = 0.35 * (1 - weave); p.pale = 0.6 * bump(q > Math.PI ? turnTo(q, TAU) : q, 0.14) ; p.tip = Math.max(p.tip, 0.6 * bump(u - 1, 0.1)); move(0.4 + 0.5 * u, p); } }));
    inner.push(limb({ points: curve([V(0, 0.42, 0.25), V(0.3, 0.3, -0.2), V(-0.2, 0.2, 0), V(0.15, 0.12, 0.2), V(0, 0.34, -0.3)].map((v) => b.clone().addScaledVector(d, v.y * h).add(V(v.x * r, 0, v.z * r)))), rows: 34, sides: 9, selfRoom: true, r: (u) => r * (0.19 + 0.1 * bump(u - 0.45, 0.2)), paint: (u, _a, _s, p) => { p.deep = 0.5; p.mark = 0.2; p.tip = 0.9 * bump(u - 0.5, 0.22); move(0.25, p); } }));
    outer.push(turned({
      base: b, axis: d, dorsal: face, rows: 46, sides: 28,
      ring: (u, q, w) => { const t = Math.min(u / 0.82, 1), in1 = clamp01((u - 0.82) / 0.18), neck = ease(0.86, 1, t), roll = Math.sin(Math.PI * clamp01((u - 0.74) / 0.16)); w[0] = r * (prof(t) + 0.3 * (1 - ease(0, 0.12, t))) * (1 - 0.42 * neck + 0.05 * roll + 0.02 * Math.cos(6 * q + i) * neck * (1 - 0.6 * in1)) * (1 - 0.22 * ease(0, 0.4, in1) - 0.1 * in1); w[1] = h * (0.94 * t + 0.1 * neck - 0.1 * in1 * in1) + 0.02 * h * Math.cos(q) * neck + r * (0.09 * roll + 0.02 * Math.cos(6 * q + i) * neck * (1 - in1)); },
      paint: (u, q, _s, p) => { let ring = 0; for (let j = 0; j < rings; j++) ring = Math.max(ring, bump(u - 0.68 - 0.055 * j, 0.012)); p.thin = 0.95; p.pale = 0.9 * Math.max(ring, bump(u - 0.82, 0.02), 0.6 * bump(q > Math.PI ? turnTo(q, TAU) : q, 0.07) * ease(0.3, 0.45, u) * (1 - ease(0.6, 0.66, u))); p.mark = 0.35 * (1 - ease(0, 0.2, u)); p.glow = 0.05 * ring; move(u, p); },
    }));
    // The second spout leaves the shoulder of the bottle, and the bottle swells towards it.
    const sf = spot(outer[outer.length - 1], 0.69, 0), sd = face.clone().addScaledVector(d, 1.1).normalize();
    outer.push(grafted(turned({ base: sf.p.clone().addScaledVector(sd, r * 0.1), axis: sd, rows: 16, sides: 20, ring: (u, q, w) => { const t = Math.min(u / 0.7, 1), k2 = clamp01((u - 0.7) / 0.3), roll = Math.sin(Math.PI * clamp01((u - 0.5) / 0.32)); w[0] = r * (0.42 - 0.14 * ease(0, 0.85, t) + 0.035 * roll + 0.008 * Math.cos(6 * q + i) * t) * (1 - 0.24 * ease(0, 0.4, k2) - 0.1 * k2); w[1] = r * (0.75 * t + 0.07 * roll + 0.012 * Math.cos(6 * q + i) * t * (1 - k2) - 0.4 * k2 * k2); }, paint: (u, _q, _s, p) => { p.thin = 0.9; p.pale = 0.9 * bump(u - 0.7, 0.07); move(0.85, p); } }), sf.on, { flare: 0.4, blend: 0.3 }));
    rooted([...inner.slice(-2), ...outer.slice(-2)], b.y + 0.3 * r + 0.06, 1.5, 0.7);
  }
  parts.push(...inner, ...outer);
  return { soft: 'jelly', scale: 0.4, print: 0, stain: 0.1, clear: 1.12, relief: 0.4, rate: 0.7 };
}

const crust = (u: number, a: number, p: import('../parts').Paint) => { p.mark = 0.4 * (1 - u); p.pale = 0.35 * ease(0.5, 0.95, Math.sin(7 * a + 14 * u)); p.hollow = 0.25; };
/** How each kind settles (reef.ts). */
const LIFE: Record<Form, Settle> = {
  gorgon: { n: [2, 3], room: 0.85, foot: 0.45, size: 0.8, young: 0.35, budget: 1.15, habits: ['boulder', 'ledge', 'wall', 'bank'], rise: 0.4 },
  glass: { n: [2, 5], room: 0.46, foot: 0.24, size: 0.75, budget: 1.7, rise: 0.8, crust: (_u, _a, p) => { p.shell = 1; p.pale = 0.8; } },
  barnacle: { n: [3, 5], room: 0.55, foot: 0.3, size: 0.8, budget: 0.95, rise: 0.25, crust },
  net: { n: [2, 5], room: 0.75, foot: 0.4, size: 0.75, budget: 1.7, rise: 0.4, crust },
  squirt: { n: [3, 6], room: 0.55, foot: 0.36, size: 0.8, budget: 1.5, rise: 0.4, crust: (u, _a, p) => { p.thin = 0.3; p.pale = 0.4; p.mark = 0.2 * u; } },
};
const MAKE: Record<Form, (m: Make) => Made> = { gorgon, glass, barnacle, net, squirt };
/** One of each kind, without a stone (see `alone` in reef.ts). */
export const BASKETS = MAKE;

/**
 * A colony settles in clusters that know nothing of each other. When all stand, every pair of cirri
 * learns how far it may come out before it meets the shell or the stalk of another animal.
 */
function elbowRoom(parts: Part[], flock: Netter[]): void {
  const p = [0, 0, 0], f: number[] = new Array(12).fill(0), at = (part: Part, u: number, a: number) => { part.at!(u, a, p); return new Vector3(p[0], p[1], p[2]); };
  const ring = (part: Part, u: number) => { const a = at(part, u, 0), b = at(part, u, Math.PI), c = at(part, u, Math.PI / 2), d = at(part, u, 1.5 * Math.PI); return { c: a.clone().add(b).add(c).add(d).multiplyScalar(0.25), x: a.sub(b).multiplyScalar(0.5), z: c.sub(d).multiplyScalar(0.5) }; };
  const shells = parts.filter((q) => q.tag?.[0] === 'shell').map((q) => { const m = ring(q, 0.45), low = ring(q, 0).c, top = ring(q, 1).c, x = m.x.length() * 1.2, z = m.z.length() * 1.3, y = top.clone().sub(low); return { low, y: y.divideScalar(y.lengthSq()), x: m.x.normalize().divideScalar(x), z: m.z.normalize().divideScalar(z) }; });
  const stalks = parts.filter((q) => q.tag?.[0] === 'stalk').map((q) => Array.from({ length: 15 }, (_v, i) => { const m = ring(q, i / 14); return { c: m.c, r: m.x.length() * 1.15 }; }));
  if (shells.length !== flock.length) return;
  const o = new Vector3(), v = [0, 0, 0];
  const meets = (own: number) => shells.some((s, i) => { if (i === own) return false; o.set(v[0], v[1], v[2]).sub(s.low); const y = o.dot(s.y); return y > -0.02 && y < 1.05 && o.dot(s.x) ** 2 + o.dot(s.z) ** 2 < 1; }) || stalks.some((line, i) => i !== own && line.some((s) => s.c.distanceToSquared(o.set(v[0], v[1], v[2])) < s.r * s.r));
  for (const part of parts) {
    if (!part.furl || !FLOCKS.has(part)) continue;
    const stems = FLOCKS.get(part)!.length * PAIRS * 4, each = (part.rows + 1) / stems;
    for (let k = 0; k < stems; k++) {
      const spots = [0.3, 0.45, 0.6, 0.75, 0.88, 1].map((q) => { const u = (k * each + 1 + Math.round(q * (each - 3))) / part.rows, { c } = ring(part, u); part.furl!(u, 0, f); return { p: [c.x, c.y, c.z], f: [...f] }; });
      const row = Math.floor(spots[0].f[7]), own = Math.floor(row / PAIRS), kept = (flock[own].kept ??= new Array(PAIRS).fill(0)), j = row % PAIRS;
      const free = (drawn: number) => { for (const roll of [j < 3 ? 0.4 : 0.65, 0.9, 1.25, 1.6, 2.4]) for (const over of [-0.14, 0.14]) for (const s of spots) { curlAt(s.p, s.f, roll, drawn, over / 2, over, v); if (meets(own)) return false; } return true; };
      while (kept[j] < 1 && !free(kept[j])) kept[j] = Math.min(kept[j] + 0.125, 1);
    }
  }
}

export function basket(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 900 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)], parts: Part[] = [];
  const { made } = colony(genome.plan, (i, j) => U(10 + i, j), parts, LIFE[form], MAKE[form]);
  const flock = parts.flatMap((p) => FLOCKS.get(p) ?? []); flock.forEach((a, i) => { a.row = i * PAIRS; });
  if (flock.length) elbowRoom(parts, flock);
  return {
    kind: 'frond', mode: 'rooted', body: new Body(parts, { origin: V(0, 2.4, 0), dir: V(0, -1, 0), length: 2.6 }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false, rig: flock.length ? cirriRig(flock) : undefined,
    family: `basket ${form}`, oddity: form, tissue: { ...made, dye: dyed(DYES[form], U(1), [U(2), U(3)], 0.2) },
  };
}
