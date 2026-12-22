import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { type MotionSpec, ORGAN_MOTION } from '../../motion/sway';
import type { ElementKind } from '../elements';
import { Body, type Lobe, type Part, type SurfaceSample, lobesPart, newSample, smooth, tubePart } from '../parts';
import { type Oddity, TAU, UP, V, choose, readTable, ringLength, roundEnd, sphereDir, unitVec, walk } from './shared';
import type { Plan, Ring, Zone } from './types';

// ---------------------------------------------------------------------------------------
// Rooted frond: a pebble holding branching stalks, leaves or paddles up them, a knob on each tip.

type FrondFamily = 'frond' | 'basket' | 'crinoid';
/**
 * Upper bounds on `plan.family` for the rooted frond. Frozen; 'frond' is the plan as first built.
 * 2026-12-11: the sea pen's slot went to the basket star (same bounds).
 */
const FROND_FAMILIES: readonly [number, FrondFamily][] = [[0.5, 'frond'], [0.75, 'basket'], [1, 'crinoid']];
const STALK_ODDITIES: readonly [number, Oddity][] = [[0.5, 'true'], [0.66, 'doubled'], [0.82, 'mixed'], [1, 'branching']];

/**
 * Basket star (Gorgonocephalus, FAUNA-NOTES 3.6; 2026-12-11, in the sea pen's slot): a five-lobed
 * disc clinging to a pebble or a coral stub, five arms forking again and again into a bowl of
 * branches, every last branch rolled into a tight logarithmic spiral. The tendrils curl and
 * open slowly in a wave round the animal (sway.ts curlPoint).
 */
function basket(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan, o = genome.organs;
  const parts: Part[] = [];
  const role: ('base' | 'disc' | 'arm' | 'tendril')[] = [];
  // The ground it holds: a pebble, or a stub of dead coral standing out of the sand.
  const stub = P.skirt > 0.55;
  const rb = 0.32 + 0.1 * P.size;
  parts.push(lobesPart({ role: 'pebble', centre: V(0, 0, 0), lobes: [{ c: V(0, 0, 0), r: rb, pole: V(0, 1, 0) }], flat: 0.6, lumps: 0.06, lumpSeed: pk & 1023, free: () => 0, rows: 36, sides: 48 }));
  role.push('base');
  let seat = rb * 0.55;
  if (stub) {
    const hs = unitAt(pk, 100, 0) * TAU, Ls = 0.7 + 0.6 * P.tall, rs = 0.13 + 0.03 * P.size;
    const pts = walk(V(0, rb * 0.3, 0), V(0.15 * Math.cos(hs), 1, 0.15 * Math.sin(hs)), Ls, 16, (i, d) => { d.x += 0.02 * Math.sin(i * 0.7 + hs); d.z += 0.02 * Math.cos(i * 0.6 + hs); });
    parts.push(tubePart({ role: 'stalk', points: pts, rows: 24, sides: 20, k: 1, radius: (u) => rs * (1.15 - 0.3 * u) * roundEnd(u, Ls, rs * 0.8), free: () => 0 }));
    role.push('base');
    seat = pts[pts.length - 1].y;
  }
  // The disc: a central dome and five radial shields, flattened.
  const rd = 0.3 + 0.08 * P.size, dph = unitAt(pk, 100, 1) * TAU;
  const narms = oddity === 'doubled' ? 10 : 5;
  const dc = V(0, seat + rd * 0.25, 0);
  const lobes: Lobe[] = [{ c: dc.clone(), r: rd, pole: V(0, 1, 0) }];
  for (let k = 0; k < 5; k++) {
    const az = dph + (k / 5) * TAU;
    lobes.push({ c: dc.clone().add(V(Math.cos(az) * rd * 0.62, 0, Math.sin(az) * rd * 0.62)), r: rd * 0.5, pole: V(0, 1, 0) });
  }
  parts.push(lobesPart({ role: 'disc', centre: dc, lobes, flat: 0.42, lumps: 0.04, lumpSeed: (pk >> 10) & 1023, free: () => 0.4, rows: 40, sides: 64 }));
  role.push('disc');

  // Arms: each fork splits into two that spread round the bowl and rise; after the last fork the
  // branch is a tendril rolled down and in, in the vertical plane through the axis.
  const gens = Math.min(3 + Math.floor(P.count * 1.999) + (oddity === 'branching' ? 1 : 0) - (oddity === 'doubled' ? 1 : 0), 4);
  const L0 = (0.9 + 0.5 * P.reach) * (0.9 + 0.2 * P.size) * (oddity === 'doubled' ? 0.8 : 1);
  const r0 = 0.065 + 0.02 * P.size;
  const turns = 1.7 + 0.9 * P.lean, steep = 3.4;
  const tips: number[] = [];
  let maxY = dc.y + rd;
  const branch = (start: Vector3, dir: Vector3, L: number, r: number, depth: number, id: number, level: number) => {
    // Freedom grows steadily out from the disc, so joints never part as the water moves them.
    const f0 = Math.min(0.4 + 0.15 * level, 1);
    if (depth < gens) {
      const lift = 0.012 + 0.02 * P.flare;
      const pts = walk(start, dir, L, 10, (i, d) => { d.y += lift; d.x += 0.03 * Math.sin(i + id); d.z += 0.03 * Math.cos(i * 0.8 + id); });
      for (const pt of pts) maxY = Math.max(maxY, pt.y);
      const end = pts[pts.length - 1], d = end.clone().sub(pts[pts.length - 2]).normalize();
      parts.push(tubePart({ role: 'stalk', points: pts, rows: 12, sides: 10, k: parts.length, radius: (u) => r * (1 - 0.22 * u), free: (u) => Math.min(0.4 + 0.15 * (level + u), 1) }));
      role.push('arm');
      // Scorpioid when branching: only the outer branch forks on (the inner one ends in a tendril).
      const side = V(0, 1, 0).cross(d).normalize();
      const spread = 0.6 + 0.25 * P.flare - 0.05 * depth;
      for (const sgn of [-1, 1]) {
        const child = d.clone().addScaledVector(side, spread * sgn).add(V(0, 0.18, 0)).normalize();
        const scorpioid = oddity === 'branching' && sgn < 0 && depth > 0;
        branch(end, child, L * 0.74, r * 0.72, scorpioid ? gens : depth + 1, id * 2 + (sgn > 0 ? 1 : 0), level + 1);
      }
      return;
    }
    // The tendril: straight out, then rolling down at a rate growing towards the tip.
    const e = V(start.x, 0, start.z).normalize(), up = V(0, 1, 0);
    let psi = Math.atan2(dir.y, Math.max(dir.x * e.x + dir.z * e.z, 0.05));
    const Lt = L * (1.25 + 0.35 * P.reach), NT = 56, theta = turns * TAU;
    const pts: Vector3[] = [start.clone()];
    const at = start.clone();
    for (let i = 1; i <= NT; i++) {
      const s = i / NT;
      psi = Math.atan2(dir.y, Math.max(dir.x * e.x + dir.z * e.z, 0.05)) - (theta * (Math.exp(steep * s) - 1)) / (Math.exp(steep) - 1);
      at.addScaledVector(e.clone().multiplyScalar(Math.cos(psi)).addScaledVector(up, Math.sin(psi)), Lt / NT);
      pts.push(at.clone());
      maxY = Math.max(maxY, at.y);
    }
    const rho = Math.hypot(start.x, start.z), y0 = start.y;
    const tendril = tubePart({ role: 'stalk', points: pts, rows: 48, sides: 8, k: parts.length, radius: (u) => Math.max(r * (1 - 0.8 * u ** 0.8), 0.006), free: (u) => f0 + (1 - f0) * u });
    tendril.aux = (u, _a, out) => { out[0] = 0; out[1] = u ** 1.4; out[2] = rho; out[3] = y0; };
    tips.push(parts.length);
    parts.push(tendril);
    role.push('tendril');
  };
  for (let k = 0; k < narms; k++) {
    const az = dph + ((k + (narms > 5 ? 0.5 * (k % 2) : 0)) / narms) * TAU;
    const out = V(Math.cos(az), 0, Math.sin(az));
    const start = dc.clone().addScaledVector(out, rd * 0.75);
    branch(start, out.clone().multiplyScalar(0.9).add(V(0, 0.25 + 0.2 * P.tall, 0)).normalize(), L0 * (k % 2 && narms > 5 ? 0.75 : 1), r0, 0, k + 1, 0);
  }
  const body = new Body(parts, { origin: V(0, maxY, 0), dir: V(0, -1, 0), length: maxY + rb });

  const used: ElementKind[] = [];
  const spine = choose(['spine', 'bristle', 'knob', 'spine', 'rod'], o.first, used);
  const gran = choose(['bead', 'drum', 'bead', 'cup'], o.second, used);
  const zones: Zone[] = [
    // Rows of short spines and hooks down the flanks of the arms.
    { kind: spine, slot: 0, size: 0.35 + 0.2 * P.fringe, spacing: 1.5, sweep: 0.5, carpet: false },
    { kind: gran, slot: 1, size: 0.55, spacing: 0.9, sweep: 0, tones: [1, 1.6] },
    { kind: null, slot: 0 },
    { kind: null, slot: 0, carpet: false },
  ];
  const zoneAt = (s: SurfaceSample, u: number, around: number, out: number[]) => {
    out.fill(0);
    const r = role[s.part];
    if (r === 'tendril') { out[3] = 1; return; }
    if (r === 'base') { out[s.ny < -0.3 ? 3 : 2] = 1; return; }
    if (r === 'disc') { out[s.ny < -0.2 ? 3 : 1] = 1; return; }
    const flank = smooth(0.4, 0.8, Math.abs(Math.sin(around))) * smooth(0.05, 0.2, u);
    out[0] = flank; out[3] = 1 - flank;
  };
  const rings: Ring[] = [];
  if (oddity === 'mixed') {
    // Every tendril ends in a bead of light.
    for (const t of tips) {
      const end = parts[t].sample(1, 0, newSample()), w = Math.max(end.r * 4, 0.04);
      rings.push({
        part: t, u: 1, count: 1, phase: 0, kind: 'knob', slot: 3, tone: 3, width: w, length: ringLength('knob', w, w * 2.2), ragged: 0,
        axis: (at, o3) => { o3[0] = at.tx; o3[1] = at.ty; o3[2] = at.tz; },
      });
    }
  }
  const motion: MotionSpec = {
    axis: [0, 1, 0],
    curl: { amp: 0.35 + 0.25 * P.lean, period: 7 + 5 * unitAt(pk, 100, 2), around: 2, out: 0.4 },
  };
  return { kind: 'frond', mode: 'rooted', body, zones, zoneAt, rings, frills: [], budget: 220 + 200 * o.density, room: true, motion, family: 'basket', oddity };
}

/**
 * Crinoid (sea lily, FAUNA-NOTES part 3): a jointed stalk with whorls of five cirri, a cup,
 * five arms each forking (ten arms, twenty when branching) and fringed with pinnules, opening
 * like a feather duster and curling at the tips. Pinnules flick in a wave up the arms.
 */
function crinoid(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan, o = genome.organs;
  const rb = 0.36 + 0.1 * P.size;
  const pebble = lobesPart({ role: 'pebble', centre: V(0, 0, 0), lobes: [{ c: V(0, 0, 0), r: rb, pole: V(0, 1, 0) }], flat: 0.55, lumps: 0.06, lumpSeed: pk & 1023, free: () => 0, rows: 40, sides: 56 });
  const parts: Part[] = [pebble];
  const Ls = 1.4 + 1.2 * P.tall, rs = 0.075 + 0.025 * P.size;
  const hs = unitAt(pk, 70, 0) * TAU;
  const stalk = walk(V(0, rb * 0.4, 0), V(0, 1, 0), Ls, 24, (i, d) => { d.x += 0.015 * Math.sin(i * 0.4 + hs); d.z += 0.015 * Math.cos(i * 0.35 + hs); });
  parts.push(tubePart({ role: 'stalk', points: stalk, rows: 48, sides: 20, k: 1, radius: (u) => rs * (1 + 0.12 * Math.max(0, Math.cos(TAU * 18 * u)) ** 4) * (1 + 1.6 * smooth(0.82, 1, u)), free: (u) => 0.1 + 0.9 * u }));
  const top = stalk[stalk.length - 1], cup = rs * 2.4;
  const arms: number[] = [];
  const forks = oddity === 'branching' ? 2 : 1;
  const armL = (1.4 + 1.2 * P.reach) * (0.9 + 0.2 * P.size);
  const curl = 0.06 + 0.06 * P.lean;
  let maxY = top.y;
  const grow = (start: Vector3, out: Vector3, L: number, r0: number, depth: number, id: number) => {
    const pts = walk(start, out, L, 30, (i, d) => {
      // Up and out first, then bending over: each step turns down by a growing angle.
      const t = i / 30;
      d.y -= curl * (0.2 + 2.2 * t * t);
    });
    for (const p of pts) maxY = Math.max(maxY, p.y);
    const forkAt = depth < forks ? 0.22 + 0.1 * unitAt(pk, 71, id) : 1;
    const n = Math.round(forkAt * 30);
    const own = forkAt < 1 ? pts.slice(0, n + 1) : pts;
    const len = L * (forkAt < 1 ? forkAt : 1);
    const index = parts.length;
    parts.push(tubePart({ role: 'stalk', points: own, rows: 36, sides: 12, k: index, radius: (u) => r0 * (1 - 0.35 * u) * (forkAt < 1 ? 1 : roundEnd(u, len, r0 * 0.6)), free: () => 1 }));
    arms.push(index);
    if (forkAt < 1) {
      const at = pts[n], d = pts[n].clone().sub(pts[n - 1]).normalize();
      const side = V(0, 1, 0).cross(d).normalize();
      for (const sgn of [-1, 1]) grow(at, d.clone().addScaledVector(side, 0.45 * sgn).normalize(), L * (1 - forkAt), r0 * 0.75, depth + 1, id * 2 + (sgn > 0 ? 1 : 0) + 8);
    }
  };
  for (let a = 0; a < 5; a++) {
    const az = (a / 5) * TAU + hs;
    grow(top.clone().add(V(Math.cos(az) * cup * 0.5, 0.02, Math.sin(az) * cup * 0.5)), V(Math.cos(az) * 0.55, 0.85, Math.sin(az) * 0.55), armL, rs * 0.95, 0, a + 1);
  }
  const body = new Body(parts, { origin: V(0, maxY, 0), dir: V(0, -1, 0), length: maxY + rb });
  const used: ElementKind[] = [];
  const crust = choose(['bead', 'cup', 'drum', 'bead'], o.second, used);
  const tipKind: ElementKind = oddity === 'mixed' ? 'flask' : 'knob';
  const zones: Zone[] = [
    // Pinnules: two rows down each arm, on its flanks (a sown coat restricted to the sides).
    { kind: 'bristle', slot: 0, size: 0.55 + 0.3 * P.fringe, spacing: 0.9, sweep: 0.6, motion: ORGAN_MOTION.flick, carpet: false },
    { kind: crust, slot: 1, size: 0.6, sweep: 0 },
    { kind: null, slot: 0 },
    { kind: null, slot: 0, carpet: false },
  ];
  const zoneAt = (s: SurfaceSample, u: number, around: number, out: number[]) => {
    out.fill(0);
    if (s.part === 0) { out[s.ny < -0.3 ? 3 : 1] = 1; return; }
    if (s.part === 1) { out[2] = 1; return; }
    const flank = smooth(0.35, 0.75, Math.abs(Math.sin(around))) * smooth(0.04, 0.12, u);
    out[0] = flank; out[2] = 1 - flank;
  };
  // Cirri: whorls of five short hooked fingers up the stalk.
  const rings: Ring[] = [];
  const whorls = 3 + Math.floor(P.count * 4.999);
  for (let w = 0; w < whorls; w++) {
    const u = 0.15 + 0.6 * (w / Math.max(whorls - 1, 1)), wc = rs * 0.55;
    rings.push({
      part: 1, u, count: 5, phase: w * 0.63, kind: 'finger', slot: 2, tone: 1, width: wc, length: ringLength('finger', wc, rs * (4 + 2 * P.fringe)), ragged: 0.15,
      axis: (at, out) => { const l = Math.hypot(at.px - at.cx, at.pz - at.cz) || 1; out[0] = (at.px - at.cx) / l; out[1] = -0.35; out[2] = (at.pz - at.cz) / l; unitVec(out); },
    });
  }
  for (const index of arms) {
    const end = parts[index].sample(1, 0, newSample());
    const tipW = Math.max(end.r * 2.4, 0.05);
    rings.push({
      part: index, u: 1, count: 1, phase: 0, kind: tipKind, slot: 3, tone: 2, width: tipW, length: ringLength(tipKind, tipW, tipW * 2.2), ragged: 0,
      axis: (at, out) => { out[0] = at.tx; out[1] = at.ty; out[2] = at.tz; },
    });
  }
  const motion: MotionSpec = { axis: [0, 1, 0], beat: { rate: 0.3 + 0.2 * P.lean, around: 0, along: 2.5, amp: 0.6, power: 0.35 } };
  return { kind: 'frond', mode: 'rooted', body, zones, zoneAt, rings, frills: [], budget: 420 + 300 * o.density, room: true, motion, family: 'crinoid', oddity };
}

export function frond(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const family = readTable(FROND_FAMILIES, P.family);
  if (family === 'basket') return basket(genome, pk, readTable(STALK_ODDITIES, P.oddity));
  if (family === 'crinoid') return crinoid(genome, pk, readTable(STALK_ODDITIES, P.oddity));
  const rc = 0.62 + 0.15 * P.size, flat = 0.55;
  const lobes: Lobe[] = [{ c: V(0, 0, 0), r: rc, pole: V(0, 1, 0) }];
  const nl = 2 + Math.floor(unitAt(pk, 10, 0) * 2.999);
  for (let i = 0; i < nl; i++) {
    const a = (i / nl) * TAU + unitAt(pk, 11 + i, 0), r = rc * (0.6 + 0.2 * unitAt(pk, 11 + i, 1));
    lobes.push({ c: V(Math.cos(a) * rc * 0.75, -0.08, Math.sin(a) * rc * 0.75), r, pole: V(0, 1, 0) });
  }
  const pebble = lobesPart({ role: 'pebble', centre: V(0, 0, 0), lobes, flat, lumps: 0.06, lumpSeed: pk & 1023, free: () => 0, rows: 48, sides: 72 });
  const parts: Part[] = [pebble];
  const tips: { part: number; r: number }[] = [];
  const topY = rc * flat;
  const ns = 3 + Math.floor(P.count * 3.999);
  const r0 = 0.065 + 0.04 * P.size;
  let maxY = topY;
  const grow = (start: Vector3, dir: Vector3, L: number, rStart: number, f0: number, id: number, depth: number) => {
    const pts: Vector3[] = [start.clone()];
    const d = dir.clone(), p = start.clone();
    const h1 = unitAt(pk, id, 3) * TAU, h2 = unitAt(pk, id, 4) * TAU;
    const out = V(dir.x, 0, dir.z);
    if (out.lengthSq() > 1e-6) out.normalize();
    const STEPS = 28;
    for (let i = 1; i <= STEPS; i++) {
      d.x += 0.05 * Math.sin(i * 0.4 + h1) + 0.02 * P.lean * out.x;
      d.z += 0.05 * Math.cos(i * 0.33 + h2) + 0.02 * P.lean * out.z;
      d.y += 0.01;
      d.normalize();
      p.addScaledVector(d, L / STEPS);
      pts.push(p.clone());
      maxY = Math.max(maxY, p.y + rStart);
    }
    const index = parts.length;
    parts.push(tubePart({
      role: 'stalk', points: pts, rows: 48, sides: 24, k: id,
      radius: (u) => rStart * (1 - 0.4 * u) * roundEnd(u, L, rStart * 0.6),
      free: (u) => f0 + (1 - f0) * u ** 0.8,
    }));
    // A fork part way up.
    if (depth === 0 && unitAt(pk, id, 5) < 0.35 + 0.5 * P.flare) {
      const uf = 0.45 + 0.15 * unitAt(pk, id, 6), at = pts[Math.round(uf * STEPS)];
      const side = sphereDir(unitAt(pk, id, 7), unitAt(pk, id, 8));
      const child = d.clone().multiplyScalar(0).add(pts[Math.round(uf * STEPS) + 1].clone().sub(at).normalize());
      child.addScaledVector(side.addScaledVector(child, -side.dot(child)).normalize(), 0.6 + 0.3 * unitAt(pk, id, 9)).normalize();
      if (child.y < 0.2) child.y = 0.2;
      child.normalize();
      grow(at, child, L * (1 - uf) * 0.9, rStart * (1 - 0.4 * uf) * 0.8, f0 + (1 - f0) * uf ** 0.8, id + 50, 1);
    } else tips.push({ part: index, r: rStart * 0.6 });
  };
  for (let s = 0; s < ns; s++) {
    const az = (s / ns) * TAU + (unitAt(pk, 20 + s, 0) - 0.5) * 0.8;
    const tilt = 0.12 + 0.55 * unitAt(pk, 20 + s, 1) * (0.4 + P.lean);
    const L = (1.3 + 1.3 * P.tall) * (0.7 + 0.4 * unitAt(pk, 20 + s, 2));
    const start = V(Math.cos(az) * rc * 0.25, topY * 0.4, Math.sin(az) * rc * 0.25);
    grow(start, V(Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az)), L, r0 * (0.85 + 0.3 * unitAt(pk, 20 + s, 3)), 0.12, 20 + s, 0);
  }
  const body = new Body(parts, { origin: V(0, maxY, 0), dir: V(0, -1, 0), length: maxY + topY });
  const used: ElementKind[] = [];
  const leaf = choose(['paddle', 'frond', 'lappet', 'finger', 'paddle', 'cup'], o.first, used);
  const crust = choose(['bead', 'cup', 'drum', 'straw', 'bead'], o.second, used);
  const base = choose(['bead', 'bristle', 'knob', 'bead'], o.third, used);
  const tip = choose(['knob', 'bead', 'cup', 'trumpet', 'knob'], o.fourth, used);
  const sp = unitAt(pk, 30, 0) * 10;
  const zones: Zone[] = [
    { kind: leaf, slot: 0, spacing: 1.3, lean: UP, leanBy: 0.35, sweep: 0.5 },
    { kind: base, slot: 2, spacing: 1.1, size: 0.6, sweep: 0.3 },
    { kind: crust, slot: 1, size: 0.7, sweep: 0 },
    { kind: null, slot: 0 },
    { kind: null, slot: 0, carpet: false },
  ];
  const zoneAt = (s: SurfaceSample, u: number, _a: number, out: number[]) => {
    out.fill(0);
    if (s.part === 0) {
      if (s.ny < -0.3) { out[4] = 1; return; }
      const patch = smooth(-0.1, 0.3, Math.sin(4.3 * s.px + sp) * Math.sin(3.7 * s.pz - sp) + 0.3);
      out[2] = patch; out[3] = 1 - patch;
      return;
    }
    const lf = smooth(0.32, 0.45, u) * (1 - smooth(0.92, 0.97, u));
    const b = (1 - lf) * smooth(0.06, 0.16, u) * (1 - smooth(0.92, 0.97, u)) * 0.6;
    out[0] = lf; out[1] = b; out[3] = 1 - lf - b;
  };
  const rings: Ring[] = tips.map((t) => {
    const width = Math.max(t.r * 2.8, 0.06);
    return {
      part: t.part, u: 1, count: 1, phase: 0, kind: tip, slot: 3, width, length: ringLength(tip, width, width * 2.6), ragged: 0,
      axis: (s: SurfaceSample, out: [number, number, number]) => { out[0] = s.tx; out[1] = s.ty; out[2] = s.tz; },
    };
  });
  return { kind: 'frond', mode: 'rooted', body, zones, zoneAt, rings, frills: [], budget: 520 + 520 * o.density, room: true };
}
