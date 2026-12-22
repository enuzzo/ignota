import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { type MotionSpec, ORGAN_MOTION } from '../../motion/sway';
import type { ElementKind } from '../elements';
import { Body, type Part, type SurfaceSample, basis, newSample, smooth, tubePart } from '../parts';
import { ammonite } from './ammonite';
import { type Oddity, TAU, V, choose, clearAxis, readTable, ringLength, roundEnd, sphereDir, unitVec } from './shared';
import type { MotionMode, Plan, Ring, Zone } from './types';
import { CURLER, curler } from './veiled';

// ---------------------------------------------------------------------------------------
// Spiral: a tube coiled by Raup's model (docs/FAUNA-NOTES.md, part 2): the generating curve
// sweeps round an axis, its distance from the axis and its own size growing by W every turn,
// its inner edge at D of its outer edge, sliding T radii along the axis. One generator gives
// a turreted shell, an ammonite and a serpulid tube. Coated by up to
// three organs in zones (bands along it, sides, or patches), each in its own colour role.

type SpiralFamily = 'shell' | 'ammonite' | 'knot' | 'serpulid';
/**
 * Upper bounds on `plan.family` for the spiral plan. Frozen. 2026-12-11: the fan worm crown's
 * slot went to the knot (a tube along a torus knot, same bounds), built by knot() below.
 */
const SPIRAL_FAMILIES: readonly [number, SpiralFamily][] = [[0.3, 'shell'], [0.55, 'ammonite'], [0.8, 'knot'], [1, 'serpulid']];
const SPIRAL_ODDITIES: readonly [number, Oddity][] = [[0.5, 'true'], [0.66, 'branching'], [0.8, 'twin'], [0.9, 'reversed'], [1, 'mixed']];

interface Raup {
  /** Whorl expansion per turn, distance ratio of the inner edge, translation per radius, turns. */
  W: number; D: number; T: number; turns: number;
  /** Turn direction (1 dextral, -1 sinistral) and starting angle. */
  hand: number; start: number;
}

/**
 * Centreline and tube radius of a Raup coil about the y axis, from the aperture (s = 0) back
 * to the apex (s = 1), the aperture's generating curve centred `R` from the axis. Raup's own
 * equations, in our notation: at angle th from the apex, r_c = R W^((th - thMax) / 2pi), the
 * curve's radius a = r_c (1 - D) / (1 + D), and the centre slides y = -T r_c along the axis.
 */
function raupCoil(c: Raup, R: number, N: number): { pts: Vector3[]; radius: number[] } {
  const pts: Vector3[] = [], radius: number[] = [];
  const thMax = TAU * c.turns;
  for (let i = 0; i <= N; i++) {
    const s = i / N, th = thMax * (1 - s);
    const rc = R * c.W ** ((th - thMax) / TAU);
    const a = (rc * (1 - c.D)) / (1 + c.D);
    const ang = c.start + c.hand * th;
    pts.push(V(rc * Math.cos(ang), -c.T * rc, rc * Math.sin(ang)));
    radius.push(a);
  }
  return { pts, radius };
}

export function spiral(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const family = readTable(SPIRAL_FAMILIES, P.family) as SpiralFamily;
  const oddity = readTable(SPIRAL_ODDITIES, P.oddity);
  if (family === 'knot') return knot(genome, pk, oddity);
  if ((family as string) === 'ammonite') return ammonite(genome, pk);
  // 2026-12-11: the bare shell gave its place to an animal that wears the coil as a tail.
  if (family === 'shell' && CURLER) return curler(genome, pk);
  // Each family maps W, D, T to its own measured range (FAUNA-NOTES: Nautilus W 3.4 D 0.04,
  // ammonoids W 1.7 to 3, gastropods T 1 to 4, open coils D above 0.5).
  const hand = unitAt(pk, 40, 0) < (family === 'shell' ? 0.85 : 0.5) ? 1 : -1;
  const start = unitAt(pk, 40, 1) * TAU;
  let c: Raup;
  if (family === 'shell') {
    const W = 1.7 + 1.3 * P.whorl;
    c = { W, D: Math.max(0.6 / W, 0.05 + 0.3 * P.gap), T: 1.2 + 2.6 * P.rise, turns: 2.2 + 2 * P.count, hand, start };
  } else if (family === 'ammonite') {
    const W = 1.75 + 1.25 * P.whorl;
    c = { W, D: Math.max(0.8 / W, 0.1 + 0.45 * P.gap), T: 0.04 * P.rise, turns: 2.6 + 2 * P.count, hand, start };
  } else {
    c = { W: 1.2 + 0.45 * P.whorl, D: 0.5 + 0.35 * P.gap, T: 0.3 + 1.1 * P.rise, turns: 1.2 + 1.6 * P.count, hand, start };
  }
  // Generating curve: round, or with ribs every so often (ammonite ribs, serpulid growth rings)
  // and, past a threshold, lobed into a few keels.
  const ribsPerTurn = family === 'ammonite' ? 14 + Math.round(18 * P.curve) : family === 'serpulid' ? 10 + Math.round(10 * P.curve) : 0;
  const ribDepth = family === 'ammonite' ? 0.05 + 0.05 * P.ribs : family === 'serpulid' ? 0.04 : 0;
  const keels = P.curve > 0.7 && (family === 'shell' || family === 'ammonite') ? 3 + Math.floor((P.curve - 0.7) * 9.999) : 0;
  const N = 220;
  const coil = raupCoil(c, 1, N);
  // Sized so the whole coil spans about three units, whatever W and T made of it.
  const box = { lo: V(Infinity, Infinity, Infinity), hi: V(-Infinity, -Infinity, -Infinity) };
  coil.pts.forEach((p, i) => { const a = coil.radius[i]; box.lo.min(V(p.x - a, p.y - a, p.z - a)); box.hi.max(V(p.x + a, p.y + a, p.z + a)); });
  const span = Math.max(box.hi.x - box.lo.x, box.hi.y - box.lo.y, box.hi.z - box.lo.z);
  const scale = (family === 'serpulid' ? 2.4 : 3) * (0.85 + 0.3 * P.size) / span;
  // Lie the coil the way the animal sits: a shell leans, an ammonite stands like a wheel.
  const axis = family === 'ammonite' ? V(0.25, 0.2, 1).normalize() : family === 'shell' ? V(0.45, 1, 0.2).normalize() : V(0, 1, 0);
  const [E1, E2] = basis(axis);
  const place = (p: Vector3) => E1.clone().multiplyScalar(p.x).addScaledVector(axis, p.y).addScaledVector(E2, p.z);
  const minR = 0.035;
  const tubeOf = (src: { pts: Vector3[]; radius: number[] }, k: number, scaleBy: number, offset: Vector3, reversed: boolean): Part => {
    const pts = src.pts.map((p) => place(p.clone().multiplyScalar(scale * scaleBy)).add(offset));
    const rad = src.radius.map((a) => Math.max(a * scale * scaleBy, minR * scaleBy));
    const n = rad.length - 1;
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]);
    const tube = tubePart({
      role: 'body', points: pts, rows: Math.min(80 + 70 * Math.ceil(c.turns), 400), sides: 48, k,
      radius: (u, a) => {
        const x = (reversed ? 1 - u : u) * n, i = Math.min(Math.floor(x), n - 1), f = x - i;
        let r = rad[i] * (1 - f) + rad[i + 1] * f;
        if (ribsPerTurn > 0) r *= 1 + ribDepth * Math.max(0, Math.cos(TAU * ribsPerTurn * c.turns * u)) ** 6;
        if (keels > 0) r *= 1 + 0.12 * Math.cos(keels * a) ** 2;
        return r * roundEnd(u, L, rad[n] * 1.1) * (family === 'serpulid' ? 1 : roundEnd(1 - u, L, rad[0] * 0.5));
      },
      free: () => 1,
    });
    const own = tube.sample;
    tube.sample = (u, a, out) => { own(u, a, out); out.g = u; return out; };
    tube.ownG = true;
    tube.selfRoom = true;
    return tube;
  };
  const parts: Part[] = [tubeOf(coil, 0, 1, V(0, 0, 0), oddity === 'reversed')];
  if (oddity === 'twin') {
    // A mirror coil beside the first, turning the other way (Spirobranchus wears two crowns).
    const mirror = raupCoil({ ...c, hand: -c.hand, start: Math.PI - c.start }, 1, N);
    parts.push(tubeOf(mirror, 1, 0.8, E1.clone().multiplyScalar(span * scale * 1.05 * 0.55), false));
  } else if (oddity === 'branching') {
    // A smaller coil buds from the middle of the first and winds the other way.
    const at = parts[0].sample(0.4, 0, newSample());
    const bud = raupCoil({ ...c, hand: -c.hand, turns: Math.max(1.2, c.turns * 0.6) }, 1, 140);
    const first = bud.pts[0].clone().multiplyScalar(scale * 0.5);
    parts.push(tubeOf(bud, 1, 0.5, V(at.cx, at.cy, at.cz).sub(place(first)).addScaledVector(V(at.nx, at.ny, at.nz), 0.1), false));
  }
  let base = 0;
  for (const part of parts) for (let u = 0; u <= 1; u += 0.02) base = Math.min(base, part.sample(u, 0, newSample()).py);
  let top = -Infinity;
  for (const part of parts) for (let u = 0; u <= 1; u += 0.02) top = Math.max(top, part.sample(u, Math.PI / 2, newSample()).py);
  const body = new Body(parts, { origin: V(0, top, 0), dir: V(0, -1, 0), length: Math.max(top - base, 0.5) });

  const used: ElementKind[] = [];
  const fur = choose(['bristle', 'cilia', 'finger', 'bristle', 'spine'], o.first, used);
  const tubes = choose(['straw', 'cup', 'trumpet', 'straw', 'rod'], o.second, used);
  const discs = choose(['drum', 'bead', 'drum', 'knob', 'bead'], o.third, used);
  const flick = ORGAN_MOTION.flick;
  const rings: Ring[] = [];
  let zones: Zone[];
  let zoneAt: Plan['zoneAt'];
  let mode: MotionMode = 'drift';
  const beat = { rate: 0, around: 0, along: 0, amp: 0, power: 0.33 };
  if (family === 'serpulid') {
    // A bare calcareous tube, ringed with growth lines, and at its mouth a funnel of feathered
    // radioles round a stoppered operculum.
    mode = 'rooted';
    zones = [{ kind: null, slot: 0 }, { kind: discs, slot: 2, size: 0.5, spacing: 1.4, sweep: 0 }];
    const sp = unitAt(pk, 41, 3) * 10;
    zoneAt = (at, _u, _a, out) => {
      const v = smooth(0.35, 0.6, Math.sin(3.1 * at.px + sp) * Math.sin(2.7 * at.pz - sp) * Math.sin(2.3 * at.py + 1.1));
      out[0] = 1 - v; out[1] = v;
    };
    for (let p = 0; p < parts.length; p++) {
      const mouth = parts[p].sample(0.004, 0, newSample());
      const rm = mouth.r, funnel = 0.95 + 0.35 * P.flare;
      const n = 12 + 6 * Math.floor(P.fringe * 1.999);
      const wr = ((TAU * rm) / n) * 1.1;
      // Out of the mouth: against the tube's tangent, opened by `funnel` towards the wall.
      const dir = (at: SurfaceSample, out: [number, number, number]) => {
        const nx = at.px - at.cx, ny = at.py - at.cy, nz = at.pz - at.cz, l = Math.hypot(nx, ny, nz) || 1;
        out[0] = -at.tx * Math.cos(funnel) + (nx / l) * Math.sin(funnel);
        out[1] = -at.ty * Math.cos(funnel) + (ny / l) * Math.sin(funnel);
        out[2] = -at.tz * Math.cos(funnel) + (nz / l) * Math.sin(funnel);
        unitVec(out);
      };
      rings.push({
        part: p, u: 0.004, count: n, phase: start, kind: oddity === 'mixed' ? 'flask' : 'plume', slot: 0, motion: flick,
        width: wr, length: ringLength('plume', wr, rm * (4 + 2.5 * P.reach) * (p > 0 ? 0.8 : 1)), ragged: 0.15, axis: dir,
      });
      // The operculum stoppers the mouth: a short stalk and a plug no wider than the tube, turned
      // away from any whorl of the coil that lies across its path.
      const wo = rm * 0.95, lo = ringLength('knob', wo, rm * 2.2);
      rings.push({
        part: p, u: 0.0, count: 1, phase: 0, kind: 'knob', slot: 3, tone: 2, width: wo, length: lo, ragged: 0,
        axis: (at, out) => { out[0] = -at.tx; out[1] = -at.ty; out[2] = -at.tz; clearAxis(parts, at, out, lo, wo * 0.5); },
      });
    }
    Object.assign(beat, { rate: 0.5, around: 2, amp: 0.45, power: 0.3 });
  } else {
    const coats = 2 + (o.fourth < 0.75 ? 1 : 0);
    // Tall coats first where the eye goes; each zone its own colour role, sizes in contrast.
    zones = [
      { kind: oddity === 'mixed' ? 'flask' : fur, slot: 0, size: 1.25, spacing: 1.05, tones: [0, 0, 0.12], sweep: 0.5 },
      { kind: tubes, slot: 1, size: 1, spacing: 0.95, tones: [1, 1, 1.75, 0.35] },
      { kind: discs, slot: 2, size: 0.95, spacing: 0.9, tones: [1.9, 1.6, 0], sweep: 0 },
    ].slice(0, coats) as Zone[];
    // An ammonite shows its ribbed shell between the coats: the middle zone is bare.
    if (family === 'ammonite') zones[1] = { kind: null, slot: 1 };
    const layout = (['bands', 'sides', 'patches', 'bands'] as const)[Math.floor(unitAt(pk, 41, 0) * 3.999)];
    const bands = c.turns * (1.4 + 1.6 * unitAt(pk, 41, 1));
    const cut = -0.15 + 0.4 * unitAt(pk, 41, 2);
    const r0 = 0.5;
    const wave: number[] = [];
    for (let i = 0; i < 3; i++) {
      const d = sphereDir(unitAt(pk, 42 + i, 0), unitAt(pk, 42 + i, 1)).multiplyScalar((TAU / (r0 * 4)) * (0.7 + 0.6 * unitAt(pk, 42 + i, 2)));
      wave.push(d.x, d.y, d.z, unitAt(pk, 42 + i, 3) * TAU);
    }
    const noise = (x: number, y: number, z: number) => {
      let v = 0;
      for (let i = 0; i < 12; i += 4) v += Math.sin(wave[i] * x + wave[i + 1] * y + wave[i + 2] * z + wave[i + 3]);
      return v / 3;
    };
    const EDGE = 0.07;
    zoneAt = (at, u, _a, out) => {
      out.fill(0);
      const wob = 0.12 * noise(at.px, at.py, at.pz);
      if (layout === 'bands') {
        const b = u * bands + 0.35 * noise(at.px * 0.6, at.py * 0.6, at.pz * 0.6) + 10;
        const i = Math.floor(b) % coats, f = b - Math.floor(b), e = smooth(1 - EDGE, 1, f);
        out[i] = 1 - e; out[(i + 1) % coats] += e;
        return;
      }
      let field: number;
      if (layout === 'sides') {
        const l = Math.hypot(at.cx, at.cz) || 1;
        field = 0.55 * at.ny + 0.75 * (at.nx * at.cx + at.nz * at.cz) / l + wob;
      } else field = noise(at.px * 0.5, at.py * 0.5, at.pz * 0.5) + wob;
      const cuts = coats === 3 ? [cut + 0.25, cut - 0.35] : [cut];
      let left = 1;
      for (let k = 0; k < cuts.length; k++) {
        const w = smooth(cuts[k] - EDGE, cuts[k] + EDGE, field) * left;
        out[k] += w; left -= w;
      }
      out[cuts.length] += left;
    };
  }
  // The coil winds and unwinds about its own axis, barely.
  const centre = place(V(0, 0, 0));
  const motion: MotionSpec = {
    axis: [axis.x, axis.y, axis.z],
    beat,
    coil: { axis: [axis.x, axis.y, axis.z], at: [centre.x, centre.y, centre.z], amp: { shell: 0.05, ammonite: 0.09, serpulid: 0.06 }[family], period: 9 + 6 * unitAt(pk, 41, 4) },
  };
  return { kind: 'spiral', mode, body, zones, zoneAt, rings, frills: [], budget: family === 'serpulid' ? 260 : 1000 + 700 * o.density, room: true, relax: 2, motion, family, oddity };
}

// ---------------------------------------------------------------------------------------
// Knot (2026-12-11, in the fan worm crown's slot): a soft tube following a torus knot, as if a
// tube worm had grown round and round a ring that is no longer there. Real parts, altered
// order: the tube swells and pinches in beads like a serpulid's growth, polyps or bristles stand
// on its outer side only, and it drifts, writhing slowly about its own axis.

/** Torus knots (p turns round the axis, q round the ring) a knot may follow. Frozen, read by `plan.curve`. */
const KNOTS: readonly [number, number][] = [[2, 3], [2, 5], [3, 4], [3, 5], [2, 7], [3, 7]];

/** Centreline of a (p, q) torus knot round the z axis, ring radius 1, tube offset `a`, closed. */
function torusKnot(p: number, q: number, a: number, N: number): Vector3[] {
  const pts: Vector3[] = [];
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * TAU, r = 1 + a * Math.cos(q * t);
    pts.push(V(r * Math.cos(p * t), r * Math.sin(p * t), -a * Math.sin(q * t)));
  }
  return pts;
}

function knot(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan, o = genome.organs;
  const [p, q] = KNOTS[Math.min(Math.floor(P.curve * KNOTS.length), KNOTS.length - 1)];
  const a = 0.34 + 0.14 * P.gap;
  // Strands of the knot pass within 2 a sin(pi / p) of each other: the tube stays well inside.
  const clear = a * Math.sin(Math.PI / p);
  const rt = Math.min(0.09 + 0.06 * P.size, 0.5 * clear);
  const beads = 3 + Math.floor(P.whorl * 6.999), swell = 0.18 + 0.27 * P.rise, bph = unitAt(pk, 90, 0) * TAU;
  const S = 1.05 * (0.85 + 0.3 * P.size);
  // The knot's own axis leans towards the lens, so the star of its lobes shows.
  const A = V(0.25, 0.5, 0.85).normalize();
  const [E1, E2] = basis(A);
  const place = (v: Vector3) => E1.clone().multiplyScalar(v.x).addScaledVector(E2, v.y).addScaledVector(A, v.z);
  const N = 120 * p + 60;
  const strand = (k: number, turn: (v: Vector3) => Vector3, scaleBy: number): Part => {
    const pts = torusKnot(p, q, a, N).map((v) => place(turn(v)).multiplyScalar(S * scaleBy));
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]);
    const tube = tubePart({
      role: 'body', points: pts, rows: Math.min(140 * p, 480), sides: 32, k, balls: Math.ceil(L / (rt * S * scaleBy * 0.9)),
      radius: (u) => rt * S * scaleBy * (1 + swell * Math.sin(TAU * beads * u + bph)),
      free: () => 1,
    });
    // Closed: the place along it runs out and back, so the writhe has no seam.
    const own = tube.sample;
    tube.sample = (u, aa, out) => { own(u, aa, out); out.g = 0.5 - 0.5 * Math.cos(TAU * u); return out; };
    tube.ownG = true;
    tube.selfRoom = true;
    return tube;
  };
  const parts: Part[] = [strand(0, (v) => v, 1)];
  if (oddity === 'twin') {
    // A second knot through the first's hole, at right angles to it (a Hopf link of knots).
    parts.push(strand(1, (v) => V(v.x + 1, v.z, -v.y), 0.86));
  }
  let top = -Infinity, bottom = Infinity;
  const tmp = newSample();
  for (const part of parts) for (let u = 0; u <= 1; u += 0.01) { part.sample(u, Math.PI / 2, tmp); top = Math.max(top, tmp.py); bottom = Math.min(bottom, tmp.py); }
  const body = new Body(parts, { origin: V(0, top, 0), dir: V(0, -1, 0), length: Math.max(top - bottom, 0.5) });

  const used: ElementKind[] = [];
  const polyp = choose(['cup', 'bristle', 'straw', 'trumpet', 'finger', 'cup', 'cilia'], o.first, used);
  const second = choose(['flask', 'knob', 'plume', 'trumpet'], o.second, used);
  const bead = choose(['bead', 'drum', 'bead', 'knob'], o.third, used);
  const sway4 = ORGAN_MOTION.sway;
  const zones: Zone[] = [
    { kind: polyp, slot: 0, size: 0.8, spacing: 1.2, sweep: 0.2, motion: sway4 },
    { kind: oddity === 'mixed' ? second : null, slot: 1, size: 1.2, spacing: 1.15, sweep: 0.2, motion: sway4, tones: [2, 1.6] },
    { kind: bead, slot: 2, size: 0.55, spacing: 0.9, sweep: 0, tones: [1, 1.5] },
    { kind: null, slot: 0 },
  ];
  // The outer side faces away from the ring the knot winds round (the torus it lies on), so the
  // weave inside stays bare; reversed, the organs crowd the inside instead.
  const outerSign = oddity === 'reversed' ? -1 : 1;
  const rings0 = [{ o: V(0, 0, 0), ax: A, R: S }, { o: E1.clone().multiplyScalar(S * 0.86), ax: E2, R: S * 0.86 }];
  const zoneAt = (at: SurfaceSample, u: number, _a: number, out: number[]) => {
    out.fill(0);
    const f = rings0[at.part] ?? rings0[0];
    const cx = at.cx - f.o.x, cy = at.cy - f.o.y, cz = at.cz - f.o.z;
    const ax = cx * f.ax.x + cy * f.ax.y + cz * f.ax.z;
    let rx = cx - f.ax.x * ax, ry = cy - f.ax.y * ax, rz = cz - f.ax.z * ax;
    const rl = Math.hypot(rx, ry, rz) || 1;
    // From the nearest point of the ring to the strand: the torus's own outward normal.
    rx = cx - (rx / rl) * f.R; ry = cy - (ry / rl) * f.R; rz = cz - (rz / rl) * f.R;
    const tl = Math.hypot(rx, ry, rz) || 1;
    const outer = (outerSign * (at.nx * rx + at.ny * ry + at.nz * rz)) / tl;
    const live = smooth(0.1, 0.5, outer);
    // Swellings carry beads on their crest, the waists stay bare.
    const crest = Math.sin(TAU * beads * u + bph);
    const b = smooth(0.55, 0.85, crest) * live * 0.7;
    const alt = oddity === 'mixed' ? smooth(-0.25, 0.25, Math.sin(TAU * beads * 2 * u + bph)) : 0;
    const main = live - b;
    out[0] = main * (1 - alt); out[1] = main * alt; out[2] = b; out[3] = 1 - live;
  };
  const rings: Ring[] = [];
  if (oddity === 'branching') {
    // A whorl of fingers round every swelling, as if each bead were a small polyp head.
    const wf = rt * S * 0.45;
    for (let j = 0; j < beads; j++) {
      const u = ((((0.25 - bph / TAU + j) / beads) % 1) + 1) % 1;
      rings.push({
        part: 0, u, count: 9, phase: unitAt(pk, 91, j) * TAU, kind: 'finger', slot: 1, tone: 2, motion: sway4, width: wf,
        length: ringLength('finger', wf, rt * S * (3 + 2 * P.reach)), ragged: 0.2,
        axis: (s, out3) => { out3[0] = s.nx; out3[1] = s.ny; out3[2] = s.nz; },
      });
    }
  }
  const motion: MotionSpec = {
    axis: [A.x, A.y, A.z],
    beat: { rate: 0.18 + 0.14 * P.lean, around: 0, along: 2 + 2 * P.fringe, amp: 0.4, power: 0.5 },
    coil: { axis: [A.x, A.y, A.z], at: [0, 0, 0], amp: 0.18 + 0.12 * P.lean, period: 11 + 7 * unitAt(pk, 90, 1) },
  };
  return { kind: 'spiral', mode: 'drift', body, zones, zoneAt, rings, frills: [], budget: 260 + 260 * o.density, room: true, relax: 2, motion, family: 'knot', oddity };
}
