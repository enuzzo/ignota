import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { ORGAN_MOTION } from '../../motion/sway';
import { Body, type Part, type SurfaceSample, basis, newSample, revolvePart, smooth, tubePart } from '../parts';
import { umbra } from '../umbra';
import { type Oddity, TAU, V, light, readTable, ringLength, roundEnd, unitVec, walk } from './shared';
import type { Plan, Ring, Zone } from './types';
import { seaAngel, veiled } from './veiled';

// ---------------------------------------------------------------------------------------
// Drifters (2026-12-11, in the sea slugs' slices): animals of open water. A radiolarian's glass
// cage bristling with spines, a siphonophore colony trailing from its swimming bells, or a sea
// angel rowing with two wings. See docs/FAUNA-NOTES.md, part 3.

type DrifterFamily = 'radiolarian' | 'siphonophore' | 'angel' | 'veiled';
/**
 * Upper bounds on `plan.family` for the drifter plan. Frozen (the sea slugs' bounds, renamed).
 * 2026-12-11 (owner, deep-sea reference 36): the veiled drifter took the first half of the
 * angel's slice.
 */
const DRIFTER_FAMILIES: readonly [number, DrifterFamily][] = [[0.45, 'radiolarian'], [0.8, 'siphonophore'], [0.9, 'veiled'], [1, 'angel']];
const DRIFTER_ODDITIES: readonly [number, Oddity][] = [[0.5, 'true'], [0.66, 'doubled'], [0.8, 'mixed'], [0.9, 'branching'], [1, 'coiled']];

/**
 * The edges of a Goldberg cage on the unit sphere: the dual of an icosahedron divided `freq`
 * times (freq 1, a dodecahedron of 20 nodes and 30 bars; freq 2, 12 pentagonal and 30
 * hexagonal pores, 80 nodes and 120 bars). Returns node directions and node index pairs.
 */
function goldberg(freq: 1 | 2): { nodes: Vector3[]; bars: [number, number][] } {
  const g = (1 + Math.sqrt(5)) / 2;
  let verts = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]]
    .map(([x, y, z]) => V(x, y, z).normalize());
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  if (freq === 2) {
    const mid = new Map<string, number>();
    const m = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      let i = mid.get(key);
      if (i === undefined) { i = verts.length; verts = [...verts, verts[a].clone().add(verts[b]).normalize()]; mid.set(key, i); }
      return i;
    };
    faces = faces.flatMap(([a, b, c]) => { const ab = m(a, b), bc = m(b, c), ca = m(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  }
  const nodes = faces.map(([a, b, c]) => verts[a].clone().add(verts[b]).add(verts[c]).normalize());
  const owner = new Map<string, number>(), bars: [number, number][] = [];
  faces.forEach((f, i) => {
    for (let e = 0; e < 3; e++) {
      const a = f[e], b = f[(e + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`;
      const j = owner.get(key);
      if (j === undefined) owner.set(key, i); else bars.push([j, i]);
    }
  });
  return { nodes, bars };
}

/**
 * Radiolarian (after Haeckel's plates): a cage of glass bars with hexagonal pores round a
 * glowing central capsule, and long radial spines with fine barbs. True animals follow
 * Muller's law, twenty spines in five rings of four. Altered: a second cage nested inside, a
 * bell-shaped cage with an apical horn and feet (Nassellaria), spines forked at the tip, a
 * spindle with its spines wound round it in a spiral. Drifts and tumbles; the barbs quiver.
 */
function radiolarian(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan;
  const R = 1 + 0.3 * P.size;
  const form = oddity === 'mixed' ? 'bell' : oddity === 'coiled' ? 'spindle' : 'sphere';
  // The cage's surface point for a direction on the unit sphere.
  const shape = (d: Vector3, scale = 1): Vector3 => {
    if (form === 'spindle') { const f = Math.pow(Math.max(1 - d.y * d.y, 0), 0.35) / Math.max(Math.sqrt(1 - d.y * d.y), 1e-3); return V(d.x * f * R * scale, d.y * 1.75 * R * scale, d.z * f * R * scale); }
    if (form === 'bell') { const w = 1 + 0.55 * smooth(0.25, -0.5, d.y); return V(d.x * w * R * scale, (d.y * 1.2 + 0.25) * R * scale, d.z * w * R * scale); }
    return d.clone().multiplyScalar(R * scale);
  };
  const parts: Part[] = [];
  const free0 = () => 0.15;
  const bar = (a: Vector3, b: Vector3, scale: number, r: number) => {
    const pts: Vector3[] = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, d = a.clone().multiplyScalar(1 - t).addScaledVector(b, t).normalize();
      pts.push(shape(d, scale));
    }
    // Swollen at both ends, so the bars fuse into round nodes.
    parts.push(tubePart({ role: 'stalk', points: pts, rows: 8, sides: 7, balls: 10, radius: (u) => r * (1 + 0.6 * Math.exp(-((u / 0.14) ** 2)) + 0.6 * Math.exp(-(((1 - u) / 0.14) ** 2))), free: free0 }));
  };
  const cage = goldberg(2);
  const keep = (d: Vector3) => form !== 'bell' || d.y > -0.5;
  for (const [i, j] of cage.bars) if (keep(cage.nodes[i]) && keep(cage.nodes[j])) bar(cage.nodes[i], cage.nodes[j], 1, R * 0.034);
  if (oddity === 'doubled') {
    const inner = goldberg(1);
    for (const [i, j] of inner.bars) bar(inner.nodes[i], inner.nodes[j], 0.58, R * 0.03);
  }
  // The central capsule, alight through the pores.
  const rc = R * (oddity === 'doubled' ? 0.34 : 0.42);
  const capProfile: { x: number; r: number }[] = [];
  for (let k = 0; k <= 24; k++) { const t = (k / 24) * Math.PI; capProfile.push({ x: -rc * Math.cos(t), r: k === 0 || k === 24 ? 0 : rc * Math.sin(t) }); }
  const capY = form === 'bell' ? 0.2 * R : 0;
  const capsule = revolvePart({ role: 'body', origin: V(0, capY, 0), axis: V(0, 1, 0), profile: capProfile, rows: 32, sides: 32, thick: () => rc, free: () => 0.1 });
  capsule.aux = (u, _a, out) => { out[0] = 0.85 + 0.15 * Math.sin(u * 9); out[1] = 0; out[2] = 0; out[3] = 0; };
  parts.push(capsule);
  // Spines: directions, then a tapering rod from inside the cage well beyond it.
  const dirs: Vector3[] = [];
  if (form === 'sphere') {
    const turn = unitAt(pk, 90, 0) * TAU;
    for (const [lat, off] of [[0, 0], [30, 45], [-30, 45], [60, 0], [-60, 0]] as const) {
      for (let k = 0; k < 4; k++) {
        const az = turn + ((off + 90 * k) * Math.PI) / 180, la = (lat * Math.PI) / 180;
        dirs.push(V(Math.cos(la) * Math.cos(az), Math.sin(la), Math.cos(la) * Math.sin(az)));
      }
    }
  } else if (form === 'spindle') {
    // A spiral of spines round the spindle, the golden angle apart.
    const n = 18 + Math.floor(P.count * 10), turn = unitAt(pk, 90, 1) * TAU;
    for (let k = 0; k < n; k++) {
      const y = -0.86 + 1.72 * ((k + 0.5) / n), az = turn + k * 2.39996;
      const c = Math.sqrt(1 - y * y);
      dirs.push(V(c * Math.cos(az), y, c * Math.sin(az)));
    }
    dirs.push(V(0, 1, 0), V(0, -1, 0));
  } else {
    // An apical horn and three to five feet splayed out from the rim.
    dirs.push(V(0, 1, 0));
    const feet = 3 + Math.floor(P.count * 2.999), turn = unitAt(pk, 90, 2) * TAU;
    for (let k = 0; k < feet; k++) { const az = turn + (k / feet) * TAU; dirs.push(V(Math.cos(az) * 0.93, -0.36, Math.sin(az) * 0.93).normalize()); }
  }
  const Ls = R * (form === 'bell' ? 1.3 + 0.6 * P.reach : 1.5 + 0.9 * P.reach), r0 = R * 0.05;
  const spineStart = parts.length;
  const rings: Ring[] = [];
  const tips: { at: Vector3; dir: Vector3 }[] = [];
  dirs.forEach((d, k) => {
    const base = shape(d, form === 'sphere' ? 0.5 : 0.6), out = form === 'spindle' ? shape(d).normalize().lerp(d, 0.5).normalize() : d.clone();
    const len = Ls * (form === 'spindle' ? 0.75 + 0.25 * Math.abs(d.y) : 1) * (0.9 + 0.2 * unitAt(pk, 91, k));
    const pts: Vector3[] = [];
    for (let i = 0; i <= 10; i++) pts.push(base.clone().addScaledVector(out, (len * i) / 10));
    tips.push({ at: pts[10], dir: out });
    const index = parts.length;
    // Four-bladed at the root in real acantharians; here a rod that thins to a needle.
    parts.push(tubePart({ role: 'stalk', points: pts, k: index, rows: 28, sides: 8, balls: 24, radius: (u) => r0 * (1 - 0.82 * u) * roundEnd(u, len, r0 * 0.2), free: (u) => 0.3 + 0.5 * u }));
    // Barbs in pairs down the spine, swept towards the tip, quivering.
    const nb = 4 + Math.floor(P.fringe * 4);
    for (let j = 0; j < nb; j++) {
      const u = 0.38 + 0.56 * (j / Math.max(nb - 1, 1));
      const w = r0 * (oddity === 'branching' ? 0.55 : 0.4) * (1 - 0.5 * u);
      rings.push({
        part: index, u, count: oddity === 'branching' ? 3 : 2, phase: unitAt(pk, 92, k * 16 + j) * TAU, kind: 'spine', slot: 1, tone: 1, width: w,
        length: ringLength('spine', w, R * (oddity === 'branching' ? 0.22 : 0.15) * (1.1 - 0.5 * u)), ragged: 0.2, motion: ORGAN_MOTION.flick,
        axis: (at, o3) => { o3[0] = at.nx + 0.8 * at.tx; o3[1] = at.ny + 0.8 * at.ty; o3[2] = at.nz + 0.8 * at.tz; unitVec(o3); },
      });
    }
  });
  if (oddity === 'branching') {
    // Each spine forks at its tip into two tines.
    for (const [k, t] of tips.entries()) {
      const side = basis(t.dir)[0].applyAxisAngle(t.dir, unitAt(pk, 93, k) * TAU);
      for (const s of [-1, 1]) {
        const d = t.dir.clone().addScaledVector(side, 0.75 * s).normalize(), len = Ls * 0.3;
        const pts: Vector3[] = [];
        for (let i = 0; i <= 6; i++) pts.push(t.at.clone().addScaledVector(t.dir, -0.04 * R).addScaledVector(d, (len * i) / 6));
        parts.push(tubePart({ role: 'stalk', points: pts, rows: 12, sides: 6, balls: 12, radius: (u) => r0 * 0.3 * (1 - 0.7 * u) * roundEnd(u, len, r0 * 0.1), free: () => 0.8 }));
      }
    }
  }
  if (oddity === 'mixed') {
    // A lantern at the end of every foot and of the horn.
    for (let k = spineStart; k < spineStart + dirs.length; k++) {
      const w = r0 * 2.2;
      rings.push({ part: k, u: 0.985, count: 1, phase: 0, kind: 'bead', slot: 3, tone: 3, width: w, length: w, ragged: 0, axis: (at, o3) => { o3[0] = at.tx; o3[1] = at.ty; o3[2] = at.tz; } });
    }
  }
  let top = -Infinity, bottom = Infinity;
  const s = newSample();
  for (const part of parts) for (let u = 0; u <= 1; u += 0.1) { part.sample(u, 0, s); top = Math.max(top, s.py); bottom = Math.min(bottom, s.py); }
  const body = new Body(parts, { origin: V(0, top, 0), dir: V(0, -1, 0), length: Math.max(top - bottom, 0.5) });
  const zones: Zone[] = [{ kind: null, slot: 0, carpet: false }];
  const zoneAt = (_s: SurfaceSample, _u: number, _a: number, out: number[]) => { out[0] = 1; };
  const hue = oddity === 'true' ? 50 + 40 * unitAt(pk, 90, 3) : unitAt(pk, 90, 4) * 360;
  const tumble = V(unitAt(pk, 90, 5) - 0.5, 1, unitAt(pk, 90, 6) - 0.5).normalize();
  return {
    kind: 'drifter', mode: 'drift', body, zones, zoneAt, rings, frills: [], budget: 200, room: false, livery: 'glass',
    motion: { axis: [0, 1, 0], beat: { rate: 2.2, around: 0, along: 0, amp: 0.25, power: 0.5 }, coil: { axis: [tumble.x, tumble.y, tumble.z], at: [0, 0, 0], amp: 0.12, period: 11 } },
    family: form === 'sphere' ? 'radiolarian' : `radiolarian (${form})`, oddity,
    glow: { lit: light(0.74, 0.18, hue, 1.6) },
  };
}

/**
 * Siphonophore (Nanomia, Marrus): one colony on a long stem. At the top a small gas float, then
 * the swimming bells in two rows, pulsing one after another; below them a chain of groups, each
 * a leaf-like bract, a feeding polyp, a trailing tentacle and a small glowing lure. Altered: four
 * rows of bells, lures grown into lantern clusters, a stem that branches, a stem wound in a coil.
 */
function siphonophore(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan;
  const nb = 8 + Math.floor(P.count * 6.999), rowsOfBells = oddity === 'doubled' ? 4 : 2;
  const Lb = 0.48 + 0.14 * P.size, Rb = Lb * (0.5 + 0.12 * P.flare);
  const nectoLen = (nb / rowsOfBells) * Rb * 1.35 + 0.15;
  const Ls = nectoLen + 2.4 + 1 * P.tall, rs = 0.042;
  const ph = unitAt(pk, 95, 0) * TAU, hk = unitAt(pk, 95, 1) * TAU;
  // The stem: straight through the bells, then wandering, or wound in a coil.
  const stemPts: Vector3[] = [];
  const NS = 80;
  for (let i = 0; i <= NS; i++) {
    const s = (i / NS) * Ls, below = Math.max(s - nectoLen, 0), w = smooth(0, 0.8, below);
    let x = w * 0.12 * Math.sin(below * 1.3 + hk), z = w * 0.12 * Math.cos(below * 1.1 + hk);
    if (oddity === 'coiled' && below > 0) { const th = below * 2.4, rc = 0.32 * smooth(0, 0.6, below); x = rc * Math.cos(th + hk); z = rc * Math.sin(th + hk); }
    stemPts.push(V(x, -s * (oddity === 'coiled' ? 1 - 0.35 * smooth(0, 1, below) : 1), z));
  }
  const parts: Part[] = [];
  const stemFree = (u: number) => 0.2 + 0.7 * smooth(nectoLen / Ls, 1, u);
  const stem = tubePart({ role: 'stalk', points: stemPts, rows: 160, sides: 8, balls: 160, k: 0, radius: (u) => rs * (1 - 0.4 * u) * roundEnd(u, Ls, rs), free: stemFree });
  parts.push(stem);
  const stems: { part: number; from: number; to: number }[] = [{ part: 0, from: nectoLen / Ls + 0.02, to: 0.97 }];
  if (oddity === 'branching') {
    // Two side stems leave the main one and trail down and out.
    for (const [k, uAt] of [[0, 0.45], [1, 0.62]] as const) {
      const s0 = newSample(); stem.sample(uAt, 0, s0);
      const out = V(Math.cos(ph + k * Math.PI), 0, Math.sin(ph + k * Math.PI));
      const Lb2 = Ls * 0.42;
      const pts = walk(V(s0.cx, s0.cy, s0.cz), out.clone().multiplyScalar(0.8).add(V(0, -0.6, 0)), Lb2, 40, (i, d) => { d.y -= 0.02; d.x += 0.03 * Math.sin(i * 0.3 + hk); });
      parts.push(tubePart({ role: 'stalk', points: pts, rows: 80, sides: 7, balls: 80, k: parts.length, radius: (u) => rs * 0.75 * (1 - 0.4 * u) * roundEnd(u, Lb2, rs), free: () => 0.8 }));
      stems.push({ part: parts.length - 1, from: 0.12, to: 0.97 });
    }
  }
  // The float, a small flask with a pigmented, glowing tip.
  const fl = 0.3, fr = 0.085, flProf: { x: number; r: number }[] = [];
  for (let k = 0; k <= 20; k++) { const t = k / 20; flProf.push({ x: fl * t, r: k === 0 || k === 20 ? 0 : fr * Math.sqrt(Math.sin(Math.PI * t)) * (1 - 0.3 * t) }); }
  const float = revolvePart({ role: 'body', origin: V(0, -0.02, 0), axis: V(0, 1, 0), profile: flProf, rows: 32, sides: 24, thick: () => fr, free: () => 0.1 });
  float.aux = (u, _a, out) => { out[0] = 0.9 * smooth(0.6, 0.95, u); out[1] = 0; out[2] = 0; out[3] = 0; };
  parts.push(float);
  // Swimming bells: an open cup, rim outwards and down, apex on the stem.
  const bellProf: { x: number; r: number }[] = [];
  for (let k = 0; k <= 16; k++) { const t = k / 16; bellProf.push({ x: Lb * t, r: k === 0 ? 0 : Rb * Math.pow(Math.sin((Math.PI / 2) * t), 0.7) }); }
  for (let k = 1; k <= 3; k++) { const t = (k / 3) * Math.PI; bellProf.push({ x: Lb + 0.03 * Lb * Math.sin(t), r: Rb * (1 - 0.08 * (1 - Math.cos(t)) / 2) }); }
  for (let k = 1; k <= 10; k++) { const t = k / 10; bellProf.push({ x: Lb * (1 - 0.75 * t), r: k === 10 ? 0 : Rb * 0.84 * Math.pow(Math.sin((Math.PI / 2) * (1 - 0.75 * t)), 0.7) * (1 - 0.6 * t * t) }); }
  for (let k = 0; k < nb; k++) {
    const row = k % rowsOfBells, level = Math.floor(k / rowsOfBells);
    const az = ph + (row / rowsOfBells) * TAU + level * 0.55;
    const out = V(Math.cos(az), 0, Math.sin(az));
    const y = -0.06 - (level + 0.5) * Rb * 1.35 * (2 / rowsOfBells) * (rowsOfBells === 4 ? 1.6 : 1);
    const axis = out.clone().multiplyScalar(0.75).add(V(0, -0.55, 0)).normalize();
    const part = revolvePart({ role: 'bell', origin: V(out.x * rs * 0.5, y + 0.12 * Lb, out.z * rs * 0.5), axis, profile: bellProf, rows: 40, sides: 32, thick: () => Rb, free: () => 1 });
    const own = part.sample;
    // The bells beat one after another, from the top down.
    part.sample = (u, a, o) => { own(u, a, o); o.g = k / nb; return o; };
    part.ownG = true;
    // A glowing ring canal round the opening.
    part.aux = (u, _a, o) => { o[0] = 0.55 * Math.exp(-(((u - 0.6) / 0.06) ** 2)); o[1] = 0; o[2] = 0; o[3] = 0; };
    parts.push(part);
  }
  // Cormidia down each stem.
  const rings: Ring[] = [];
  const groups = 6 + Math.floor(P.fringe * 5.999);
  for (const st of stems) {
    const n = st.part === 0 ? groups : Math.max(3, groups - 2);
    for (let j = 0; j < n; j++) {
      const u = st.from + (st.to - st.from) * (j / n), turn = hk + j * 2.4;
      const wb = 0.12 + 0.04 * P.flare;
      rings.push({
        part: st.part, u, count: 1, phase: turn, kind: 'lappet', slot: 0, tone: oddity === 'mixed' ? 1.4 : 0, width: wb, length: ringLength('lappet', wb, wb * 1.6), ragged: 0.15,
        axis: (at, o3) => { o3[0] = at.nx; o3[1] = at.ny + 0.6; o3[2] = at.nz; unitVec(o3); },
      });
      const wg = 0.06;
      rings.push({
        part: st.part, u: u + (0.4 * (st.to - st.from)) / n, count: 1, phase: turn + 2.4 + Math.PI, kind: 'flask', slot: 2, tone: 2, width: wg, length: ringLength('flask', wg, 0.32), ragged: 0.1, motion: ORGAN_MOTION.flick,
        axis: (at, o3) => { o3[0] = at.nx; o3[1] = -0.8; o3[2] = at.nz; unitVec(o3); },
      });
      // The fishing tentacle: a thread trailing down and out, a lure of light at its end.
      const s0 = newSample(); (parts[st.part]).sample(u + 0.02, turn + Math.PI, s0);
      const out = V(s0.nx, 0, s0.nz).normalize();
      const Lt = 0.8 + 0.6 * P.reach + 0.3 * unitAt(pk, 96, st.part * 32 + j), tk = parts.length;
      const tp = walk(V(s0.px, s0.py, s0.pz), out.clone().multiplyScalar(0.7).add(V(0, -0.7, 0)), Lt, 32, (i, d) => {
        d.y -= 0.03; d.addScaledVector(out, 0.01 * Math.sin(i * 0.4 + turn));
      });
      parts.push(tubePart({ role: 'stalk', points: tp, rows: 48, sides: 6, balls: 48, k: tk, radius: (v) => 0.013 * (1 - 0.5 * v), free: () => 1 }));
      const wt = 0.045;
      rings.push({ part: tk, u: 0.985, count: 1, phase: 0, kind: 'bead', slot: 3, tone: 3, width: wt, length: wt, ragged: 0, axis: (at, o3) => { o3[0] = at.tx; o3[1] = at.ty; o3[2] = at.tz; } });
      // Mixed: the lures grow into clusters of lanterns on the stem itself.
      const wl = 0.055;
      if (oddity === 'mixed') rings.push({
        part: st.part, u: u + 0.026, count: 3, phase: turn + 3.4, kind: 'knob', slot: 3, tone: 3, width: wl, length: ringLength('knob', wl, wl * 3.2), ragged: 0.1, motion: ORGAN_MOTION.flick,
        axis: (at, o3) => { o3[0] = at.nx; o3[1] = -0.6; o3[2] = at.nz; unitVec(o3); },
      });
    }
  }
  let bottom = 0;
  const s = newSample();
  for (const part of parts) for (let u = 0; u <= 1; u += 0.05) { part.sample(u, 0, s); bottom = Math.min(bottom, s.py); }
  const top = fl;
  const body = new Body(parts, { origin: V(0, top, 0), dir: V(0, -1, 0), length: top - bottom });
  const zones: Zone[] = [{ kind: null, slot: 0, carpet: false }];
  const zoneAt = (_s: SurfaceSample, _u: number, _a: number, out: number[]) => { out[0] = 1; };
  const hue = oddity === 'true' ? 20 + 30 * unitAt(pk, 95, 2) : unitAt(pk, 95, 3) * 360;
  return {
    kind: 'drifter', mode: 'jet', body, zones, zoneAt, rings, frills: [], budget: 200, room: false, livery: 'glass',
    motion: { axis: [0, 1, 0], beat: { rate: 0.5, around: 0, along: 1.5, amp: 0.35, power: 0.4 } },
    family: oddity === 'branching' ? 'siphonophore (branched)' : 'siphonophore', oddity,
    glow: { lit: light(0.7, 0.2, hue, 1.4) },
  };
}

export function drifter(genome: Genome, pk: number): Plan {
  const preview = genome.plan.family >= 0.88 && genome.plan.family < 0.9 && new URLSearchParams(globalThis.location?.search).has('umbra');
  if (genome.plan.umbra || preview) {
    return umbra(genome, pk);
  }
  const family = readTable(DRIFTER_FAMILIES, genome.plan.family);
  const oddity = readTable(DRIFTER_ODDITIES, genome.plan.oddity);
  if (family === 'veiled') return veiled(genome, pk, oddity);
  if (family === 'radiolarian') return radiolarian(genome, pk, oddity);
  if (family === 'siphonophore') return siphonophore(genome, pk, oddity);
  return seaAngel(genome, pk, oddity);
}
