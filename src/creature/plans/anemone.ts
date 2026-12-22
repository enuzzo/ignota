import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { type MotionSpec, ORGAN_MOTION } from '../../motion/sway';
import type { ElementKind } from '../elements';
import { Body, type SurfaceSample, revolvePart, smooth } from '../parts';
import { type Oddity, TAU, UP, V, choose, radial, readTable, ringLength, uAt, unitVec } from './shared';
import type { Plan, Ring, Zone } from './types';

// ---------------------------------------------------------------------------------------
// Tube anemone: foot, ribbed column, oral disc; a bare mouth ringed by cups, tubes on the
// disc, whorls of fingers on the margin. Rooted.
//
// Since 2026-12-10 the plan also draws on real anemone families (docs/FAUNA-NOTES.md, part 1),
// chosen by the plan gene's `family` unit; 'classic' is the plan as first built, unchanged.

type TubeFamily = 'classic' | 'plumose' | 'bubble' | 'cerianthus' | 'urticina';
/** Upper bounds on `plan.family` for the tube plan. Frozen, like PLAN_FORMS. */
const TUBE_FAMILIES: readonly [number, TubeFamily][] = [[0.2, 'classic'], [0.4, 'plumose'], [0.6, 'bubble'], [0.8, 'cerianthus'], [1, 'urticina']];
const ANEMONE_ODDITIES: readonly [number, Oddity][] = [[0.5, 'true'], [0.64, 'fused'], [0.78, 'doubled'], [0.9, 'mixed'], [1, 'inverted']];

/** Tentacles per cycle: anemones add them in sixes, doubling each cycle (Urticina in tens). */
const HEXAMEROUS = [6, 6, 12, 24, 48, 96, 192];
const DECAMEROUS = [10, 10, 20, 40, 80];

export function tubeAnemone(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const family = readTable(TUBE_FAMILIES, P.family);
  const oddity: Oddity = family === 'classic' ? 'true' : readTable(ANEMONE_ODDITIES, P.oddity);
  // Proportions by family: tall plumose column with a collar, squat warty Urticina, slender
  // Cerianthus in its felt tube, short bubble tip under a broad crown.
  const shape = {
    classic: { H: 1.9 + 1.5 * P.tall, Rc: 0.36 + 0.2 * P.size, disc: 1.25 + 0.75 * P.flare, ribDepth: 0.02 + 0.05 * P.ribs, collar: 0 },
    plumose: { H: 2 + 1.2 * P.tall, Rc: 0.3 + 0.14 * P.size, disc: 2.3 + 0.6 * P.flare, ribDepth: 0.006, collar: 0.08 },
    bubble: { H: 1.3 + 0.8 * P.tall, Rc: 0.4 + 0.18 * P.size, disc: 1.45 + 0.5 * P.flare, ribDepth: 0.012, collar: 0 },
    cerianthus: { H: 3 + 1.6 * P.tall, Rc: 0.26 + 0.1 * P.size, disc: 1.35 + 0.3 * P.flare, ribDepth: 0.015, collar: 0 },
    urticina: { H: 1 + 0.7 * P.tall, Rc: 0.58 + 0.2 * P.size, disc: 1.12 + 0.3 * P.flare, ribDepth: 0, collar: 0 },
  }[family];
  const H = shape.H, Rc = shape.Rc;
  const Rf = Rc * (1.3 + 0.45 * P.flare);
  const Rd = Rc * shape.disc;
  const lip = 0.07 * Rd, Rm = 0.24 * Rd, pit = 0.35 * Rd, e = 0.18 * Rf;
  const prof: { x: number; r: number }[] = [];
  for (let k = 0; k <= 4; k++) prof.push({ x: 0, r: ((Rf - e) * k) / 4 });
  for (let k = 1; k <= 5; k++) { const t = (k / 5) * (Math.PI / 2); prof.push({ x: e - e * Math.cos(t), r: Rf - e + e * Math.sin(t) }); }
  const iFoot = prof.length - 1;
  const x1 = 0.9 * H;
  for (let k = 1; k <= 40; k++) {
    const x = e + ((x1 - e) * k) / 40;
    let r = Rc + (Rf - Rc) * Math.exp(-(((x - e) / (0.14 * H)) ** 2));
    r *= 1 - 0.07 * Math.sin((Math.PI * (x - e)) / (x1 - e));
    // Metridium's collar: a fold of the column just below the crown.
    if (shape.collar > 0) r *= 1 + shape.collar * Math.exp(-(((x - 0.84 * H) / (0.035 * H)) ** 2));
    prof.push({ x, r });
  }
  const iColumn = prof.length - 1, rTop = prof[iColumn].r;
  for (let k = 1; k <= 12; k++) { const t = k / 12; prof.push({ x: x1 + (H - x1) * t, r: rTop + (Rd - rTop) * t ** 1.8 }); }
  const iLip = prof.length;
  for (let k = 1; k <= 8; k++) { const t = (k / 8) * Math.PI; prof.push({ x: H + lip * Math.sin(t), r: Rd - lip + lip * Math.cos(t) }); }
  const r0 = Rd - 2 * lip, dome = 0.12 * Rd;
  for (let k = 1; k <= 16; k++) { const t = k / 16; prof.push({ x: H + dome * t ** 0.7, r: r0 + (Rm - r0) * t }); }
  const xm = H + dome, rim = 0.05 * Rd;
  for (let k = 1; k <= 5; k++) { const t = (k / 5) * Math.PI; prof.push({ x: xm + rim * Math.sin(t), r: Rm - rim * (1 - Math.cos(t)) }); }
  const rp = Rm - 2 * rim;
  for (let k = 1; k <= 8; k++) { const t = k / 8; prof.push({ x: xm - pit * Math.sin((t * Math.PI) / 2), r: rp * Math.cos((t * Math.PI) / 2) }); }

  const ribs = 12 + Math.round(16 * P.ribs), depth = Rc * shape.ribDepth, twist = (unitAt(pk, 1, 0) - 0.5) * 3;
  // Metridium's oral disc is folded into lobes.
  const lobes = family === 'plumose' ? 2 + Math.floor(P.count * 3.999) : 0, lph = unitAt(pk, 1, 1) * TAU;
  let uFoot = 0, uCol = 1, uDisc = 1;
  const part = revolvePart({
    role: 'column', origin: V(0, 0, 0), axis: V(0, 1, 0), profile: prof, rows: 150, sides: Math.max(72, ribs * 4),
    relief: (u, a, x) => depth * smooth(uFoot, uFoot + 0.04, u) * (1 - smooth(uCol - 0.03, uCol, u)) * Math.cos(ribs * a + (twist * x) / H)
      + (lobes > 0 ? 0.14 * Rd * Math.cos(lobes * a + lph) * smooth(uCol, uDisc, u) * (1 - smooth(uDisc, 1, u)) : 0),
    thick: () => Rc,
    free: (_u, x) => smooth(0.03 * H, 0.55 * H, x),
  });
  uFoot = part.uOf(iFoot); uCol = part.uOf(iColumn); uDisc = part.uOf(iLip + 10);
  const body = new Body([part], { origin: V(0, xm, 0), dir: V(0, -1, 0), length: xm });

  const used: ElementKind[] = [];
  const whorl = choose(['finger', 'finger', 'tentacle', 'knob', 'rod', 'finger'], o.first, used);
  const disc = choose(['straw', 'straw', 'cup', 'finger', 'straw', 'bead'], o.second, used);
  const column = choose(['bead', 'rod', 'knob', 'bead', 'cup', 'drum'], o.third, used);
  const mouth = choose(['cup', 'trumpet', 'cup', 'straw'], o.fourth, used);
  const ph = unitAt(pk, 2, 0) * TAU, ph2 = unitAt(pk, 2, 1) * TAU;
  const real = family !== 'classic';
  // Real families: a smooth oral disc, a bare column (Urticina's warts in vertical rows,
  // Cerianthus's felt tube), the crown in cycles.
  const zones: Zone[] = real ? [
    { kind: null, slot: 1 },
    family === 'urticina' ? { kind: 'bead', slot: 2, spacing: 1.15, size: 0.75, sweep: 0 }
      : family === 'cerianthus' ? { kind: 'cilia', slot: 0, spacing: 1.25, size: 0.5, sweep: 0.6 }
        : { kind: null, slot: 0 },
    { kind: null, slot: 0 },
    { kind: null, slot: 0, carpet: false },
  ] : [
    { kind: disc, slot: 1, lean: UP, leanBy: 0.5, sweep: 0 },
    { kind: column, slot: 2, spacing: 1.7, size: 0.45, sweep: 0.3 },
    { kind: null, slot: 0 },
    { kind: null, slot: 0, carpet: false },
  ];
  const wartRows = 20 + Math.floor(P.ribs * 16);
  const zoneAt = (at: SurfaceSample, _u: number, around: number, out: number[]) => {
    out.fill(0);
    const x = at.py, rho = Math.hypot(at.px, at.pz);
    if (x < 0.5 * e && at.ny < -0.5) { out[3] = 1; return; }
    const top = smooth(0.93 * H, 0.985 * H, x);
    const mouthW = 1 - smooth(Rm * 1.55, Rm * 1.85, rho);
    const margin = smooth(r0 * 0.82, r0 * 0.92, rho) * (1 - mouthW);
    out[3] += top * mouthW;
    out[2] += top * margin;
    out[0] += top * Math.max(0, 1 - mouthW - margin);
    const low = 1 - top;
    const foot = 1 - smooth(0.12 * H, 0.22 * H, x);
    let col: number;
    if (family === 'urticina') col = (1 - foot) * smooth(0.25, 0.7, Math.cos(wartRows * around + 0.6 * Math.sin(x * 9 / H + ph)));
    else if (family === 'cerianthus') col = 1 - foot;
    else if (real) col = 0;
    else {
      const patch = 0.5 + 0.5 * Math.sin(3 * around + (4.1 * x) / H + ph) * Math.sin(2 * around - (2.3 * x) / H + ph2);
      col = (1 - foot) * smooth(0.55, 0.75, patch + 0.2 * genome.organs.density);
    }
    out[1] += low * col;
    out[2] += low * (1 - col);
  };

  const rings: Ring[] = [];
  const surge = ORGAN_MOTION.surge;
  const radialUp = (el: number) => (at: SurfaceSample, out: [number, number, number]) => {
    radial(at, out); out[0] *= Math.cos(el); out[2] *= Math.cos(el); out[1] = Math.sin(el); unitVec(out);
  };
  // Profile index (fractional) of the top surface at radius rho: the lip and the disc run
  // inwards monotonically from iLip to iLip + 23.
  const topAt = (rho: number) => {
    for (let i = iLip; i < iLip + 23; i++) {
      const a = prof[i].r, b = prof[i + 1].r;
      if (rho <= a && rho >= b) return i + (a - rho) / Math.max(a - b, 1e-6);
    }
    return rho > prof[iLip].r ? iLip : iLip + 23;
  };
  if (!real) {
    const rows = 1 + Math.floor(P.fringe * 2.999);
    const wf = Rd * (0.075 + 0.035 * (1 - P.fringe));
    const lipAt = [4, 6, 2];
    const elev = [0.4, 0.85, 0.08];
    for (let r = 0; r < rows; r++) {
      const pt = prof[iLip + lipAt[r] - 1];
      const count = Math.max(8, Math.floor((TAU * pt.r) / (wf * 1.08)));
      rings.push({
        part: 0, u: part.uOf(iLip + lipAt[r] - 1), count, phase: (Math.PI / count) * r, kind: whorl, slot: 0, motion: surge,
        width: wf * (1 - 0.1 * r), length: ringLength(whorl, wf, Rd * (0.45 + 0.75 * P.reach) * (1 - 0.18 * r)), ragged: 0.25,
        axis: radialUp(elev[r] + 0.25 * P.lean),
      });
    }
  } else if (family === 'cerianthus') {
    // Two whorls: long marginal tentacles spreading from the rim, short labial ones standing
    // round the mouth (Ceriantharia add them from one growth zone, in sixes here).
    const nOuter = 6 * (5 + Math.floor(P.fringe * 5.999)), wo = Rd * 0.095;
    const longest = Rd * (1.7 + 1.3 * P.reach);
    for (let r = 0; r < 2; r++) {
      rings.push({
        part: 0, u: uAt(part, iLip + 2 + 2 * r), count: nOuter, phase: (Math.PI / nOuter) * r, kind: 'tentacle', slot: 0, motion: surge,
        width: wo * (1 - 0.12 * r), length: ringLength('tentacle', wo, longest * (1 - 0.22 * r)), ragged: 0.3,
        axis: radialUp((oddity === 'inverted' ? -0.7 : 0.15 + 0.3 * r) + 0.2 * P.lean),
      });
    }
    const nInner = 6 * (3 + Math.floor(P.fringe * 3.999)), wi = Rd * 0.042;
    const labial = oddity === 'mixed' ? 'flask' : choose(['finger', 'tentacle', 'finger'], o.first);
    rings.push({
      part: 0, u: uAt(part, topAt(Rm * 1.55)), count: nInner, phase: ph, kind: labial, slot: 2, tone: 2, motion: surge,
      width: wi, length: ringLength(labial, wi, Rd * (0.35 + 0.3 * P.reach)), ragged: 0.25, axis: radialUp(1.2),
    });
  } else {
    // Cycles: the first are innermost and longest, each later cycle sits further out and is
    // shorter (FAUNA-NOTES: hexamerous cycles, length ratio about 0.7 to 0.85).
    const counts = family === 'urticina' ? DECAMEROUS : HEXAMEROUS;
    const C = family === 'plumose' ? 5 + Math.floor(P.fringe * 1.999) : family === 'bubble' ? 3 + Math.floor(P.fringe * 2.999) : 3 + Math.floor(P.fringe * 1.999);
    const rOut = Rd - lip, rIn = rOut * (family === 'plumose' ? 0.72 : family === 'bubble' ? 0.42 : 0.6);
    const ratio = family === 'plumose' ? 0.82 : family === 'bubble' ? 0.86 : 0.8;
    const elIn = family === 'plumose' ? 0.95 : family === 'bubble' ? 1.15 : 1.0, elOut = family === 'plumose' ? 0.2 : family === 'bubble' ? 0.5 : 0.3;
    const L0 = Rd * (family === 'plumose' ? 0.55 + 0.3 * P.reach : family === 'bubble' ? 0.6 + 0.4 * P.reach : 0.5 + 0.35 * P.reach);
    const w0 = Rd * (family === 'plumose' ? 0.04 : family === 'bubble' ? 0.075 : 0.1);
    const main: ElementKind = family === 'plumose' ? 'tentacle' : family === 'bubble' ? 'flask' : 'finger';
    const tipPool: ElementKind[] = family === 'bubble' ? ['finger', 'knob', 'plume'] : ['flask', 'knob', 'plume'];
    const tipKind = tipPool[Math.floor(unitAt(pk, 3, 0) * 2.999)];
    for (let c = 0; c < C; c++) {
      // Fused: cycles merge in pairs onto one row, so the crown has half as many, denser rows.
      const place = oddity === 'fused' ? Math.floor(c / 2) * 2 : c;
      const f = C > 1 ? place / (C - 1) : 1;
      const rho = rIn + (rOut - rIn) * f;
      const kind = oddity === 'mixed' && c % 2 === 1 ? tipKind : main;
      const w = w0 * 0.93 ** c;
      const el = oddity === 'inverted' ? -0.25 - 0.5 * f : elIn + (elOut - elIn) * f + 0.25 * P.lean;
      rings.push({
        part: 0, u: uAt(part, topAt(rho)), count: counts[c], phase: (Math.PI / counts[c]) * (c % 2) + ph * (c === 0 ? 1 : 0), kind, slot: 0, motion: surge,
        width: w, length: ringLength(kind, w, L0 * ratio ** (oddity === 'fused' ? place : c)), ragged: 0.2, axis: radialUp(el),
      });
    }
    if (oddity === 'doubled') {
      // A second crown half way down the column, opening outwards.
      const iMid = iFoot + Math.round((iColumn - iFoot) * 0.55), n = counts[Math.min(C - 1, 3)];
      rings.push({
        part: 0, u: part.uOf(iMid), count: n, phase: ph2, kind: main, slot: 0, tone: 2, motion: surge,
        width: w0, length: ringLength(main, w0, L0 * 0.7), ragged: 0.2, axis: radialUp(0.35),
      });
    }
  }
  if (!real || oddity === 'inverted') {
    // The ring of cups round the bare mouth.
    let iMouth = iLip + 8, best = Infinity;
    for (let i = iLip + 8; i < iLip + 24; i++) { const d = Math.abs(prof[i].r - Rm * 1.3); if (d < best) { best = d; iMouth = i; } }
    const wc = Rm * 0.42;
    rings.push({
      part: 0, u: part.uOf(iMouth), count: Math.max(6, Math.floor((TAU * Rm * 1.3) / (wc * 1.1))), phase: ph, kind: mouth, slot: 3,
      width: wc, length: ringLength(mouth, wc, wc * (2 + 0.8 * P.reach)), ragged: 0.2,
      axis: (at, out) => { radial(at, out); out[0] *= 0.35; out[2] *= 0.35; out[1] = 1; unitVec(out); },
    });
  }
  const motion: MotionSpec = {
    axis: [0, 1, 0],
    // Waves of six to twelve seconds rock the crown; every half minute or so a sector curls in.
    surge: { angle: unitAt(pk, 3, 1) * TAU, amp: 0.3 + 0.25 * genome.habitat.current, period: 6 + 6 * unitAt(pk, 3, 2), feed: 22 + 18 * unitAt(pk, 3, 3), depth: real ? 1.4 : 0.9 },
  };
  return { kind: 'tube', mode: 'rooted', body, zones, zoneAt, rings, frills: [], budget: real ? 900 + 600 * o.density : 1300 + 1000 * o.density, room: true, motion, family, oddity };
}
