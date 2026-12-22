import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import type { MotionSpec } from '../../motion/sway';
import type { ElementKind } from '../elements';
import { Body, type SurfaceSample, revolvePart, smooth, tubePart } from '../parts';
import { type Oddity, TAU, V, choose, radial, readTable, ringLength, roundEnd, unitVec } from './shared';
import type { Plan, Ring, Zone } from './types';

// ---------------------------------------------------------------------------------------
// Bell: an umbrella with its cavity, lappets on the margin, a manubrium, long hanging fingers.

const BELL_ODDITIES: readonly [number, Oddity][] = [[0.6, 'true'], [0.74, 'doubled'], [0.87, 'mixed'], [1, 'inverted']];

export function bell(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  // Altered (2026-12-10): a second ring of tentacles inside the first, tentacles with mixed
  // tips, or the bell turned over and resting on its apex with its arms up (Cassiopea does).
  const oddity = readTable(BELL_ODDITIES, P.oddity);
  const flip = oddity === 'inverted' ? -1 : 1;
  // 2026-12-11 (owner, reference 38): two medusae in five wear no coat on the umbrella, only
  // their livery and clear tissue, as real ones do: a smooth umbrella without ribs or lappets,
  // and fewer, longer, finer tentacles. Keyed on the plan key: no gene moves.
  const smoothBell = unitAt(pk, 5, 0) < 0.4;
  const Rb = 1.0 + 0.5 * P.size, Hb = Rb * (0.5 + 0.5 * P.tall);
  const w = 0.09 * Rb, apexWall = 0.3 * Hb;
  const tm = (Math.PI / 2) * (0.82 + 0.3 * P.flare);
  const sm = Math.sin(Math.min(tm, Math.PI / 2)), cm = 1 - Math.cos(tm);
  const outer = (t: number) => ({ x: (Hb * (1 - Math.cos(t))) / cm, r: (Rb * Math.sin(t)) / sm });
  const normalAt = (t: number) => {
    const a = outer(Math.max(t - 1e-3, 0)), b = outer(t + 1e-3);
    const dx = b.x - a.x, dr = b.r - a.r, l = Math.hypot(dx, dr) || 1;
    return { tx: dx / l, tr: dr / l, nx: -dr / l, nr: dx / l };
  };
  const N = 40;
  const prof: { x: number; r: number }[] = [];
  for (let k = 0; k <= N; k++) prof.push(outer((tm * k) / N));
  const iLip = prof.length;
  const M = outer(tm), nm = normalAt(tm);
  const cx = M.x - nm.nx * (w / 2), cr = M.r - nm.nr * (w / 2);
  for (let k = 1; k <= 8; k++) {
    const t = (k / 8) * Math.PI;
    prof.push({ x: cx + (nm.nx * Math.cos(t) + nm.tx * Math.sin(t)) * (w / 2), r: cr + (nm.nr * Math.cos(t) + nm.tr * Math.sin(t)) * (w / 2) });
  }
  // The subumbrella: back up the inside, the wall thickening towards the apex.
  for (let k = N - 1; k >= 0; k--) {
    const t = (tm * k) / N, p = outer(t), n = normalAt(t);
    const wall = w + (apexWall - w) * (1 - t / tm) ** 1.5;
    prof.push({ x: p.x - n.nx * wall, r: Math.max(p.r - n.nr * wall, 0) });
  }
  prof[prof.length - 1].r = 0;
  const canals = 8 + 4 * Math.floor(P.ribs * 2.999);
  let uLip = 1;
  const A = V(0, -flip, 0);
  const umbrella = revolvePart({
    role: 'bell', origin: V(0, 0, 0), axis: A, profile: prof, rows: 130, sides: Math.max(80, canals * 6),
    relief: (u, a) => (u < uLip && !smoothBell ? 0.02 * Rb * Math.cos(canals * a) * smooth(0.08, 0.3, u / uLip) : 0),
    thick: () => 0.35 * Rb, free: () => 1,
  });
  uLip = umbrella.uOf(iLip);
  // The manubrium: a tube hanging from inside the apex, flaring a little to its mouth.
  const Lm = Rb * (0.45 + 0.6 * P.reach), rm = Rb * (0.09 + 0.05 * P.fringe), phm = unitAt(pk, 3, 0) * TAU;
  const pts: Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, x = apexWall * 0.4 + (apexWall * 0.6 + Lm) * t;
    pts.push(V(0.05 * Rb * Math.sin(2.3 * t + phm) * t, -x * flip, 0.05 * Rb * Math.cos(1.7 * t + phm) * t));
  }
  const L = apexWall * 0.6 + Lm;
  const manubrium = tubePart({
    role: 'manubrium', points: pts, rows: 48, sides: 24,
    radius: (u, a) => rm * (1 + 0.45 * smooth(0.7, 0.95, u)) * (1 + 0.12 * smooth(0.75, 1, u) * Math.cos(4 * a)) * roundEnd(u, L, rm * 1.2),
    free: () => 1,
  });
  const body = new Body([umbrella, manubrium], { origin: V(0, 0, 0), dir: V(0, -flip, 0), length: Hb + Lm });

  const used: ElementKind[] = [];
  const ext = choose(['bead', 'knob', 'bead', 'drum', 'cup', 'bead'], o.third, used);
  const crown = choose(['cup', 'straw', 'knob', 'trumpet'], o.second, used);
  const oral = choose(['finger', 'cup', 'frond', 'bristle', 'lappet'], o.fourth, used);
  const striped = P.ribs > 0.5;
  const wobble = unitAt(pk, 4, 0) * TAU;
  const zones: Zone[] = [
    { kind: smoothBell ? null : ext, slot: 0, spacing: 1.5, size: 0.5, sweep: 0, carpet: !smoothBell },
    { kind: smoothBell ? null : crown, slot: 1, spacing: 1.2, sweep: 0, carpet: !smoothBell },
    { kind: smoothBell ? 'tentacle' : oral, slot: 2, spacing: smoothBell ? 1.65 : 1, lean: [0, -flip, 0], leanBy: smoothBell ? 0.91 : 0.6, sweep: 0.4 },
    { kind: null, slot: 0, carpet: !smoothBell },
    { kind: null, slot: 0, carpet: false },
  ];
  const zoneAt = (at: SurfaceSample, u: number, around: number, out: number[]) => {
    out.fill(0);
    if (at.part === 1) { const m = smooth(0.5, 0.6, u); out[2] = m; out[4] = 1 - m; return; }
    if (u >= uLip) { out[4] = 1; return; }
    const f = u / uLip + 0.02 * Math.sin(5 * around + wobble);
    const c = 1 - smooth(0.16, 0.26, f);
    const margin = smooth(0.86, 0.95, f) * (1 - c);
    const stripe = striped ? smooth(-0.2, 0.3, Math.cos(canals * around)) : 1;
    out[1] = c;
    out[3] = margin + (1 - c - margin) * (1 - stripe);
    out[0] = (1 - c - margin) * stripe;
  };

  const rings: Ring[] = [];
  const lipMid = prof[iLip + 3], rMargin = lipMid.r;
  const nl = P.skirt < 0.25 || smoothBell ? 0 : 8 + Math.floor(P.skirt * 9);
  if (nl > 0) {
    const wl = ((TAU * rMargin) / nl) * 0.5;
    rings.push({
      part: 0, u: umbrella.uOf(iLip + 3), count: nl, phase: 0, kind: 'lappet', slot: 1, width: wl,
      length: ringLength('lappet', wl, Rb * (0.16 + 0.12 * P.skirt)), ragged: 0.1,
      axis: (at, out) => { out[0] = at.nx; out[1] = at.ny - 0.6 * flip; out[2] = at.nz; unitVec(out); },
    });
  }
  const nt = smoothBell ? 8 + Math.floor(P.fringe * 8) : 20 + Math.floor(P.fringe * 28);
  const wt = Math.min(smoothBell ? 0.031 * Rb : 0.05 * Rb, ((TAU * rMargin) / nt) * 0.42);
  rings.push({
    part: 0, u: umbrella.uOf(iLip + 6), count: nt, phase: nl > 0 ? Math.PI / nl : 0, kind: 'tentacle', slot: 0, width: wt,
    length: ringLength('tentacle', wt, Rb * (smoothBell ? 2 + 2 * P.reach : 1.2 + 2 * P.reach)), ragged: 0.35,
    axis: (at, out) => { radial(at, out); out[0] *= 0.22; out[2] *= 0.22; out[1] = -flip; unitVec(out); },
  });
  if (oddity === 'doubled' || oddity === 'mixed') {
    // A second ring just inside the margin: shorter, or ending in bulbs and knobs.
    const kind: ElementKind = oddity === 'mixed' ? (unitAt(pk, 4, 1) < 0.5 ? 'flask' : 'knob') : 'tentacle';
    const n2 = Math.round(nt * 0.75), w2 = wt * (oddity === 'mixed' ? 2.2 : 1);
    rings.push({
      part: 0, u: umbrella.uOf(iLip + 10), count: n2, phase: Math.PI / n2, kind, slot: 2, tone: 2, width: w2,
      length: ringLength(kind, w2, Rb * (oddity === 'mixed' ? 0.5 : 0.6 + P.reach)), ragged: 0.3,
      axis: (at, out) => { radial(at, out); out[0] *= 0.35; out[2] *= 0.35; out[1] = -flip; unitVec(out); },
    });
  }
  // Rowing: fast contraction, slower refill, a pause (pulseShape), the margin leading and a
  // slow wave round it; four to a dozen waves round the rim.
  const motion: MotionSpec = { axis: [0, 1, 0], bell: { rim: rMargin * flip, waves: 4 + Math.floor(unitAt(pk, 4, 2) * 5), amp: 0.025 * Rb } };
  return {
    kind: 'bell', mode: oddity === 'inverted' ? 'drift' : 'jet', body, zones, zoneAt, rings, frills: [], budget: smoothBell ? 500 : 1100 + 900 * o.density, room: true, motion,
    livery: smoothBell ? 'glass' : undefined, family: smoothBell ? 'medusa (smooth)' : 'medusa', oddity, clear: smoothBell ? 0.72 : 0,
  };
}
