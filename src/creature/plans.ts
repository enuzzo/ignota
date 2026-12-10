import { Vector3 } from 'three/webgpu';
import { planKind, type Genome, type PlanKind } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { ELEMENTS, type ElementKind } from './elements';
import { Body, basis, lobesPart, newSample, revolvePart, smooth, tubePart, type Lobe, type Part, type SurfaceSample } from './parts';
import { shapeBody, swimmerPart } from './shape';
import type { FrillSpec } from './frill';
import { ORGAN_MOTION, type MotionSpec } from '../motion/sway';

/**
 * Body plans: what parts a creature is made of, which organ grows in which zone of them, and
 * the organs set in rows (whorls on a margin, a fringe on a rim, a knob on each tip) rather
 * than sown. The coat (coat.ts) reads a plan; it does not know which animal it dresses.
 *
 * Choices of kind are units of the organ gene read against small pools written here: a pool
 * is part of the format (appending to one changes which kind some seeds wear, no gene moves).
 */

/** How the animal moves: strokes along its body, pulses a bell, drifts, or stays rooted. */
export type MotionMode = 'swim' | 'jet' | 'drift' | 'rooted';

export interface Zone {
  /** The organ grown here; null leaves the skin bare. */
  kind: ElementKind | null;
  /** Colour slot (0 the main coat; later slots lean to the pattern colour). */
  slot: number;
  /** Spacing as a multiple of the kind's own, and length as a multiple of its usual. */
  spacing?: number;
  size?: number;
  /** Comb towards growing u (tangent of an angle), instead of the cover gene's sweep. */
  sweep?: number;
  /** A direction in creature space the organs lean towards, and how far (0..1). */
  lean?: [number, number, number];
  leanBy?: number;
  /** Grains of the carpet in the gaps (also on bare skin). Default true. */
  carpet?: boolean;
  /**
   * Colour roles of the organs here, one drawn per organ: 0 main (skin), 1 second (mark), up to
   * 2 the accent (the tip colour). Overrides the slot's tone.
   */
  tones?: number[];
  /** What the organs here do of their own accord (motion/sway.ts ORGAN_MOTION). */
  motion?: number;
}

/** Organs set in a row round a part at one u (or a single one, count 1). */
export interface Ring {
  part: number;
  u: number;
  count: number;
  /** Angle of the first one, radians. */
  phase: number;
  kind: ElementKind;
  width: number;
  length: number;
  /** Length varies by up to this share between neighbours. */
  ragged?: number;
  slot: number;
  /** Colour role, overriding the slot's tone. */
  tone?: number;
  /** What these organs do of their own accord (motion/sway.ts ORGAN_MOTION). */
  motion?: number;
  /** Direction of the organ from its root sample. */
  axis(at: SurfaceSample, out: [number, number, number]): void;
}

export interface Plan {
  kind: PlanKind;
  mode: MotionMode;
  body: Body;
  zones: Zone[];
  /** Weights over `zones` at a place of the body (summing to 1). */
  zoneAt(at: SurfaceSample, u: number, around: number, out: number[]): void;
  rings: Ring[];
  frills: FrillSpec[];
  /** Element budget of the sown coat. */
  budget: number;
  /** Shorten sown organs that would grow into another part (or a valley of their own). */
  room: boolean;
  /** Relaxation rounds of the scatter (default 5): dense coats settle with fewer. */
  relax?: number;
  /** Plan motions (bell pulse, coil breathing, margin ripple, organ beats). */
  motion?: MotionSpec;
  /** The real family drawn on, and how it is altered ('true' when it is not), for the review. */
  family?: string;
  oddity?: string;
}

/** The kind at `unit` in a pool, skipping ones already used. */
export function choose(pool: ElementKind[], unit: number, used: ElementKind[] = []): ElementKind {
  let i = Math.floor(Math.min(Math.max(unit, 0), 0.9999) * pool.length);
  for (let n = 0; n < pool.length && used.includes(pool[i]); n++) i = (i + 1) % pool.length;
  used.push(pool[i]);
  return pool[i];
}

const TAU = Math.PI * 2;
const UP: [number, number, number] = [0, 1, 0];
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

// ---------------------------------------------------------------------------------------
// Swimmer: today's tube, crown, back, flanks and belly

/** The first slot (the main coat) comes from the cover gene's family. */
const MAIN: Record<Genome['cover']['kind'], ElementKind[]> = {
  tentacle: ['finger', 'finger', 'tentacle', 'rod', 'finger'],
  club: ['knob', 'knob', 'rod', 'paddle'],
  cilia: ['bristle', 'bristle', 'cilia'],
  frond: ['frond', 'finger', 'paddle'],
};
/** Pools of the other slots: the second leans to hollow mouths, the rest mix round things in. */
const POOLS: ElementKind[][] = [
  ['straw', 'straw', 'cup', 'trumpet', 'straw', 'drum', 'cup'],
  ['bead', 'knob', 'spine', 'cup', 'rod', 'paddle', 'finger', 'straw'],
  ['straw', 'bead', 'bristle', 'trumpet', 'drum', 'spine', 'cup'],
];
/** Which slot each zone wears (crown, back, flanks, belly), by number of kinds. */
const LAYOUTS: Record<number, [number, number, number, number][]> = {
  2: [[1, 1, 0, 0], [0, 1, 0, 0], [1, 0, 0, 1], [1, 0, 0, 0]],
  3: [[2, 1, 0, 0], [1, 2, 0, 1], [2, 0, 0, 1], [2, 1, 0, 2]],
  4: [[3, 1, 0, 2], [2, 1, 0, 3], [3, 2, 0, 1]],
};

function swimmer(genome: Genome): Plan {
  const { organs, cover } = genome;
  const shape = shapeBody(genome.body);
  const body = new Body([swimmerPart(shape)], { origin: V(0, 0, 0), dir: V(-1, 0, 0), length: 1 });
  const count = Math.min(Math.max(Math.round(organs.kinds), 2), 4);
  const used: ElementKind[] = [];
  const units = [organs.first, organs.second, organs.third, organs.fourth];
  const slots: ElementKind[] = [choose(MAIN[cover.kind], units[0], used)];
  for (let s = 1; s < count; s++) slots.push(choose(POOLS[s - 1], units[s], used));
  const layouts = LAYOUTS[count];
  const layout = layouts[Math.min(Math.floor(organs.layout * layouts.length), layouts.length - 1)];
  const ph = [0, 1, 2, 3].map((i) => unitAt(organs.borders, i, 3) * TAU);
  const crownEnd = 0.08 + 0.16 * (cover.crown > 0 ? cover.crown : 0.35);
  const z = [0, 0, 0, 0];
  return {
    kind: 'swimmer', mode: 'swim', body, rings: [], frills: [], room: false,
    budget: 1100 + 1300 * organs.density,
    zones: slots.map((kind, slot) => ({ kind, slot })),
    zoneAt(_at, u, around, out) {
      // Head crown, back, flanks, belly, with borders that wander (a few slow sines, seeded).
      const wander = 0.6 * Math.sin(u * 3 * TAU + ph[0] + 1.7 * Math.sin(2 * around + ph[1])) + 0.4 * Math.sin(u * 7 * TAU + 3 * around + ph[2]);
      const crown = 1 - smooth(crownEnd - 0.035, crownEnd + 0.035, u + 0.025 * wander);
      const lift = Math.sin(around) + 0.16 * wander + 0.1 * Math.sin(u * 5 * TAU + ph[3]);
      const back = smooth(0.12, 0.5, lift), belly = smooth(0.12, 0.5, -lift);
      const rest = 1 - crown;
      z[0] = crown; z[1] = back * rest; z[2] = (1 - back - belly) * rest; z[3] = belly * rest;
      out.fill(0);
      for (let k = 0; k < 4; k++) out[layout[k]] += z[k];
    },
  };
}

// ---------------------------------------------------------------------------------------
// Shared helpers

/** A unit direction from two units (uniform on the sphere). */
function sphereDir(a: number, b: number): Vector3 {
  const z = 2 * a - 1, t = b * TAU, r = Math.sqrt(Math.max(0, 1 - z * z));
  return V(r * Math.cos(t), z, r * Math.sin(t));
}

/** `d` turned at random by up to about `amount` radians (units a, b). */
function jitterDir(d: Vector3, amount: number, a: number, b: number): Vector3 {
  return d.clone().addScaledVector(sphereDir(a, b), amount).normalize();
}

/** Radius share that rounds a tube's far end over its last `r` of length `L`. */
const roundEnd = (u: number, L: number, r: number) => {
  const q = Math.min(Math.max(1 - ((1 - u) * L) / Math.max(r, 1e-4), 0), 1);
  return Math.sqrt(1 - q * q);
};

/** Directions for buds round a core, spread apart and away from `avoid` (keyed draws). */
function budDirs(count: number, pk: number, salt: number, avoid: Vector3 | null, spread: number): Vector3[] {
  const out: Vector3[] = [];
  for (let b = 0; b < count; b++) {
    let best: Vector3 | null = null, bestScore = -Infinity;
    for (let t = 0; t < 24; t++) {
      const d = sphereDir(unitAt(pk, salt + b * 64 + t, 0), unitAt(pk, salt + b * 64 + t, 1));
      let score = -(avoid ? Math.max(d.dot(avoid) + 0.2, 0) * 3 : 0);
      for (const o of out) score -= Math.max(d.dot(o) - spread, 0) * 4;
      if (score > bestScore) { bestScore = score; best = d; }
      if (score >= 0) break;
    }
    out.push(best!);
  }
  return out;
}

/** Ring length for a kind: round things keep their proportion, others are clamped to a sane range. */
function ringLength(kind: ElementKind, width: number, want: number): number {
  const def = ELEMENTS[kind];
  if (!def.stretch) return width * def.variants[want / width > 4 ? def.variants.length - 1 : 0];
  const most = Math.max(def.stretch[1], def.variants[def.variants.length - 1]) * 1.15;
  return Math.min(Math.max(want, width * def.stretch[0]), width * most);
}

/** The horizontal outward direction at a sample (radial about the y axis). */
const radial = (at: SurfaceSample, out: [number, number, number]) => {
  const l = Math.hypot(at.px, at.pz) || 1;
  out[0] = at.px / l; out[1] = 0; out[2] = at.pz / l;
  return out;
};
const unitVec = (out: [number, number, number]) => {
  const l = Math.hypot(out[0], out[1], out[2]) || 1;
  out[0] /= l; out[1] /= l; out[2] /= l;
};

// ---------------------------------------------------------------------------------------
// Tube anemone: foot, ribbed column, oral disc; a bare mouth ringed by cups, tubes on the
// disc, whorls of fingers on the margin. Rooted.
//
// Since 2026-12-10 the plan also draws on real anemone families (docs/FAUNA-NOTES.md, part 1),
// chosen by the plan gene's `family` unit; 'classic' is the plan as first built, unchanged.

type TubeFamily = 'classic' | 'plumose' | 'bubble' | 'cerianthus' | 'urticina';
/** Upper bounds on `plan.family` for the tube plan. Frozen, like PLAN_FORMS. */
const TUBE_FAMILIES: readonly [number, TubeFamily][] = [[0.2, 'classic'], [0.4, 'plumose'], [0.6, 'bubble'], [0.8, 'cerianthus'], [1, 'urticina']];
/** Ways a family is bent into the impossible, on `plan.oddity`. Frozen; 'true' keeps it real. */
type Oddity = 'true' | 'fused' | 'doubled' | 'mixed' | 'inverted' | 'branching' | 'twin' | 'reversed' | 'coiled';
const ANEMONE_ODDITIES: readonly [number, Oddity][] = [[0.5, 'true'], [0.64, 'fused'], [0.78, 'doubled'], [0.9, 'mixed'], [1, 'inverted']];

function readTable<T>(table: readonly [number, T][], unit: number): T {
  for (const [bound, kind] of table) if (unit < bound) return kind;
  return table[table.length - 1][1];
}

/** Tentacles per cycle: anemones add them in sixes, doubling each cycle (Urticina in tens). */
const HEXAMEROUS = [6, 6, 12, 24, 48, 96, 192];
const DECAMEROUS = [10, 10, 20, 40, 80];

/** The u of a fractional profile index (uOf takes whole indices). */
const uAt = (part: { uOf(i: number): number }, i: number) => {
  const a = Math.floor(i), f = i - a;
  return part.uOf(a) * (1 - f) + part.uOf(a + 1) * f;
};

function tubeAnemone(genome: Genome, pk: number): Plan {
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

// ---------------------------------------------------------------------------------------
// Bell: an umbrella with its cavity, lappets on the margin, a manubrium, long hanging fingers.

const BELL_ODDITIES: readonly [number, Oddity][] = [[0.6, 'true'], [0.74, 'doubled'], [0.87, 'mixed'], [1, 'inverted']];

function bell(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  // Altered (2026-12-10): a second ring of tentacles inside the first, tentacles with mixed
  // tips, or the bell turned over and resting on its apex with its arms up (Cassiopea does).
  const oddity = readTable(BELL_ODDITIES, P.oddity);
  const flip = oddity === 'inverted' ? -1 : 1;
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
    relief: (u, a) => (u < uLip ? 0.02 * Rb * Math.cos(canals * a) * smooth(0.08, 0.3, u / uLip) : 0),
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
    { kind: ext, slot: 0, spacing: 1.5, size: 0.5, sweep: 0 },
    { kind: crown, slot: 1, spacing: 1.2, sweep: 0 },
    { kind: oral, slot: 2, spacing: 1, lean: [0, -flip, 0], leanBy: 0.6, sweep: 0.4 },
    { kind: null, slot: 0 },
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
  const nl = P.skirt < 0.25 ? 0 : 8 + Math.floor(P.skirt * 9);
  if (nl > 0) {
    const wl = ((TAU * rMargin) / nl) * 0.5;
    rings.push({
      part: 0, u: umbrella.uOf(iLip + 3), count: nl, phase: 0, kind: 'lappet', slot: 1, width: wl,
      length: ringLength('lappet', wl, Rb * (0.16 + 0.12 * P.skirt)), ragged: 0.1,
      axis: (at, out) => { out[0] = at.nx; out[1] = at.ny - 0.6 * flip; out[2] = at.nz; unitVec(out); },
    });
  }
  const nt = 20 + Math.floor(P.fringe * 28);
  const wt = Math.min(0.05 * Rb, ((TAU * rMargin) / nt) * 0.42);
  rings.push({
    part: 0, u: umbrella.uOf(iLip + 6), count: nt, phase: nl > 0 ? Math.PI / nl : 0, kind: 'tentacle', slot: 0, width: wt,
    length: ringLength('tentacle', wt, Rb * (1.2 + 2 * P.reach)), ragged: 0.35,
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
  return { kind: 'bell', mode: oddity === 'inverted' ? 'drift' : 'jet', body, zones, zoneAt, rings, frills: [], budget: 1100 + 900 * o.density, room: true, motion, family: 'medusa', oddity };
}

// ---------------------------------------------------------------------------------------
// Trumpet with a frilled skirt: a cluster of buds, a ribbed neck flaring into a bell with a
// throat, a fringe round the rim, ruffled collars behind.

function trumpet(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const A = V(-0.85, 0.35 + 0.4 * P.lean, 0.5).normalize();
  const core = 0.82 + 0.18 * P.size;
  const nb = 3 + Math.floor(P.count * 3.999);
  const lobes: Lobe[] = [{ c: V(0, 0, 0), r: core, pole: A.clone().negate() }];
  for (const d of budDirs(nb, pk, 100, A, 0.45)) {
    const r = core * (0.5 + 0.16 * unitAt(pk, lobes.length, 7));
    lobes.push({ c: d.clone().multiplyScalar(core * 0.62 + r * 0.42), r, pole: d });
  }
  const cluster = lobesPart({ role: 'cluster', centre: V(0, 0, 0), lobes, lumps: 0.03, lumpSeed: pk & 1023, free: () => 1, rows: 56, sides: 84 });
  cluster.selfRoom = true;

  const rNeck = core * 0.34, xNeck = core * (1.0 + 0.7 * P.tall), xRim = xNeck + core * (0.9 + 0.7 * P.tall);
  const rRim = core * (1.0 + 0.6 * P.flare), wall = 0.07 * core, x0 = 0.15 * core;
  const outer = (x: number) => (x < xNeck ? rNeck * (1 + 0.35 * (1 - x / xNeck) ** 2) : rNeck + (rRim - rNeck) * ((x - xNeck) / (xRim - xNeck)) ** 2.1);
  const prof: { x: number; r: number }[] = [{ x: x0, r: 0 }];
  for (let k = 0; k <= 64; k++) { const x = x0 + ((xRim - x0) * k) / 64; prof.push({ x, r: outer(x) }); }
  const iLip = prof.length;
  for (let k = 1; k <= 8; k++) { const t = (k / 8) * Math.PI; prof.push({ x: xRim + (wall / 2) * Math.sin(t), r: rRim - wall / 2 + (wall / 2) * Math.cos(t) }); }
  const iInner = prof.length;
  const xFloor = xNeck * 0.75;
  for (let k = 1; k <= 56; k++) { const x = xRim - ((xRim - xFloor) * k) / 56; prof.push({ x, r: Math.max(outer(x) - wall, 0.02) }); }
  const rF = prof[prof.length - 1].r, depth = Math.min(0.5 * rNeck, 0.3 * xFloor);
  for (let k = 1; k <= 8; k++) { const t = (k / 8) * (Math.PI / 2); prof.push({ x: xFloor - depth * Math.sin(t), r: rF * Math.cos(t) }); }
  const ribs = 30 + Math.round(14 * P.ribs), twist = 0.7 + 0.6 * unitAt(pk, 5, 0), rph = unitAt(pk, 5, 1) * TAU;
  let uLip = 1, uInner = 1;
  const neck = revolvePart({
    role: 'neck', origin: V(0, 0, 0), axis: A, profile: prof, rows: 170, sides: Math.max(96, ribs * 3),
    relief: (u, a, x) => {
      if (u < uLip) {
        const f = Math.min(Math.max((x - xNeck) / (xRim - xNeck), 0), 1);
        const ridge = (0.5 + 0.5 * Math.cos(ribs * a + (1.4 * twist * x) / core + 1.3 * Math.sin(2.3 * x + rph))) ** 1.6;
        return core * (0.055 - 0.04 * f) * smooth(0.3 * xNeck, 0.8 * xNeck, x) * (ridge - 0.5);
      }
      if (u > uInner) return 0.012 * core * Math.sin(36 * a + 1.6 * Math.sin(2 * a + rph) + (9 * x) / core);
      return 0;
    },
    thick: () => rNeck * 1.2, free: () => 1,
  });
  uLip = neck.uOf(iLip); uInner = neck.uOf(iInner);

  // Collars: rings round the cluster behind the neck, rooted just inside its skin.
  const frills: FrillSpec[] = [];
  const collars = P.skirt < 0.2 ? 0 : Math.min(3, 1 + Math.floor(P.skirt * 2.5));
  const [E1, E2] = basis(A);
  const at = [-0.42, -0.66, -0.2], widths = [0.75, 0.55, 0.42], leans = [0.35, 0.75, 0.15];
  let front = -Infinity;
  for (let c = 0; c < collars; c++) {
    const xc = at[c] * core, wdt = core * widths[c] * (0.8 + 0.4 * P.skirt), lean = leans[c];
    front = Math.max(front, xc);
    const centre = A.clone().multiplyScalar(xc);
    const points: Vector3[] = [], outs: Vector3[] = [], width: number[] = [];
    const n = 140;
    let mean = 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const D = E1.clone().multiplyScalar(Math.cos(a)).addScaledVector(E2, Math.sin(a));
      let lo = 0, hi = 2.5 * core;
      for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; const q = centre.clone().addScaledVector(D, m); if (cluster.sd(q.x, q.y, q.z) < 0) lo = m; else hi = m; }
      mean += lo / n;
      points.push(centre.clone().addScaledVector(D, lo * 0.9));
      outs.push(D.clone().multiplyScalar(Math.cos(lean)).addScaledVector(A, -Math.sin(lean)));
      width.push(wdt);
    }
    frills.push({
      points, out: outs, width, closed: true, folds: Math.max(5, Math.round((TAU * (mean + 0.5 * wdt)) / (wdt * 0.62))),
      swing: 0.3, phase: unitAt(pk, 6, c) * TAU, free: 1, centre, g: 0.75, thick: 0.05 * core,
    });
  }
  const body = new Body([cluster, neck], { origin: A.clone().multiplyScalar(xRim), dir: A.clone().negate(), length: xRim + core });

  const used: ElementKind[] = [];
  const heap = choose(['cup', 'cup', 'straw', 'trumpet', 'finger'], o.first, used);
  const back = choose(['knob', 'bead', 'spine', 'rod'], o.third, used);
  const rim = choose(['rod', 'finger', 'bristle', 'rod', 'knob'], o.second, used);
  const knobs = P.fringe > 0.3;
  const behind = front + 0.12 * core;
  const zones: Zone[] = [
    { kind: heap, slot: 0, size: 0.8, sweep: 0 },
    { kind: back, slot: 2, spacing: 1.5, size: 0.6, sweep: 0.5 },
    { kind: null, slot: 0, carpet: false },
    { kind: null, slot: 0 },
  ];
  const zoneAt = (s: SurfaceSample, u: number, _around: number, out: number[]) => {
    out.fill(0);
    if (s.part === 0) {
      const xa = s.px * A.x + s.py * A.y + s.pz * A.z;
      const h = collars > 0 ? smooth(behind - 0.06 * core, behind + 0.06 * core, xa) : 1;
      out[0] = h; out[3] = 1 - h;
      return;
    }
    if (u >= uLip) { out[2] = 1; return; }
    const [x] = neck.local(s.px, s.py, s.pz);
    const f = (x - xNeck) / (xRim - xNeck);
    const k = knobs ? smooth(0.6, 0.72, f) * (1 - smooth(0.92, 0.97, f)) : 0;
    out[1] = k; out[2] = 1 - k;
  };
  const rings: Ring[] = [];
  const rows = P.fringe > 0.55 ? 2 : 1;
  const wr = core * 0.045, slope = (2.1 * (rRim - rNeck)) / (xRim - xNeck);
  for (let r = 0; r < rows; r++) {
    const count = Math.floor((TAU * rRim) / (1.08 * wr));
    const out = 0.25 + 0.2 * r;
    rings.push({
      part: 1, u: neck.uOf(iLip + 2 + 2 * r), count, phase: (Math.PI / count) * r, kind: rim, slot: 1, width: wr * (1 - 0.1 * r),
      length: ringLength(rim, wr, core * (0.22 + 0.2 * P.reach) * (1 - 0.25 * r)), ragged: 0.2,
      axis: (s, o3) => {
        const [x, rho] = neck.local(s.px, s.py, s.pz);
        const cxp = A.x * x, cyp = A.y * x, czp = A.z * x;
        const dx = (s.px - cxp) / Math.max(rho, 1e-4), dy = (s.py - cyp) / Math.max(rho, 1e-4), dz = (s.pz - czp) / Math.max(rho, 1e-4);
        const k = slope * (1 - out) + 2.5 * out;
        o3[0] = A.x + dx * k; o3[1] = A.y + dy * k; o3[2] = A.z + dz * k; unitVec(o3);
      },
    });
  }
  return { kind: 'trumpet', mode: 'drift', body, zones, zoneAt, rings, frills, budget: 1300 + 900 * o.density, room: true };
}

// ---------------------------------------------------------------------------------------
// Urchin: one to four blended bulbs, each with a pole: a pale eye, a ring of the longest
// spines, flanks of medium ones, a few big emergent knobs.

function urchin(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const nb = 1 + Math.floor(P.count * 3.999);
  const r0 = nb === 1 ? 1.15 + 0.25 * P.size : 0.95 + 0.2 * P.size;
  const lobes: Lobe[] = [{ c: V(0, 0, 0), r: r0, pole: jitterDir(V(0.2, 0.7, 0.6).normalize(), 0.4, unitAt(pk, 7, 0), unitAt(pk, 7, 1)) }];
  budDirs(nb - 1, pk, 200, null, 0.2).forEach((d, b) => {
    const r = r0 * (0.62 + 0.25 * unitAt(pk, 8 + b, 0));
    lobes.push({ c: d.clone().multiplyScalar((r0 + r) * 0.72), r, pole: jitterDir(d, 0.3, unitAt(pk, 8 + b, 1), unitAt(pk, 8 + b, 2)) });
  });
  const bulbs = lobesPart({ role: 'bulbs', centre: V(0, 0, 0), lobes, lumps: 0.03, lumpSeed: pk & 1023, free: () => 1 });
  bulbs.selfRoom = true;
  let top = 0, bottom = 0;
  for (const l of lobes) { top = Math.max(top, l.c.y + l.r); bottom = Math.min(bottom, l.c.y - l.r); }
  const body = new Body([bulbs], { origin: V(0, top, 0), dir: V(0, -1, 0), length: top - bottom });
  const used: ElementKind[] = [];
  const spine = choose(['spine', 'spine', 'rod', 'finger', 'spine', 'bristle'], o.first, used);
  const eye = choose(['bead', 'cup', 'knob', 'straw', 'drum'], o.second, used);
  const emergent = choose(['knob', 'paddle', 'trumpet', 'knob'], o.third, used);
  const sp = unitAt(pk, 9, 0) * 10;
  const zones: Zone[] = [
    { kind: spine, slot: 0, sweep: 0 },
    { kind: spine, slot: 0, size: 1.45, sweep: 0 },
    { kind: eye, slot: 1, size: 0.6, spacing: 0.9, sweep: 0 },
    { kind: emergent, slot: 2, size: 1.5, spacing: 2.4, sweep: 0 },
  ];
  const zoneAt = (s: SurfaceSample, _u: number, _a: number, out: number[]) => {
    const l = lobes[s.k];
    const dx = s.px - l.c.x, dy = s.py - l.c.y, dz = s.pz - l.c.z, d = Math.hypot(dx, dy, dz) || 1;
    const crown = (dx * l.pole.x + dy * l.pole.y + dz * l.pole.z) / d + 0.08 * Math.sin(3.1 * s.px + 2.3 * s.pz + sp);
    const e = smooth(0.72, 0.92, crown), ring = smooth(0.3, 0.62, crown) * (1 - e);
    const n = Math.sin(7.1 * s.px + 3.3 * s.py + sp) * Math.sin(5.9 * s.pz - 2.2 * s.px + 1.3) * Math.sin(4.7 * s.py + 6.1 * s.pz);
    const em = smooth(0.45, 0.6, n) * (1 - e) * (1 - ring);
    out[2] = e; out[1] = ring; out[3] = em; out[0] = Math.max(0, 1 - e - ring - em);
  };
  return { kind: 'urchin', mode: 'drift', body, zones, zoneAt, rings: [], frills: [], budget: 1900 + 1400 * o.density, room: true };
}

// ---------------------------------------------------------------------------------------
// Rooted frond: a pebble holding branching stalks, leaves or paddles up them, a knob on each tip.

type FrondFamily = 'frond' | 'seapen' | 'crinoid';
/** Upper bounds on `plan.family` for the rooted frond. Frozen; 'frond' is the plan as first built. */
const FROND_FAMILIES: readonly [number, FrondFamily][] = [[0.5, 'frond'], [0.75, 'seapen'], [1, 'crinoid']];
const STALK_ODDITIES: readonly [number, Oddity][] = [[0.5, 'true'], [0.66, 'doubled'], [0.82, 'mixed'], [1, 'branching']];

/** A tube along points from a start, curving by `turn(i, d)` each step; returns its points. */
function walk(start: Vector3, dir: Vector3, L: number, steps: number, turn: (i: number, d: Vector3) => void): Vector3[] {
  const pts: Vector3[] = [start.clone()];
  const d = dir.clone().normalize(), p = start.clone();
  for (let i = 1; i <= steps; i++) {
    turn(i, d);
    d.normalize();
    p.addScaledVector(d, L / steps);
    pts.push(p.clone());
  }
  return pts;
}

/**
 * Sea pen (Pennatulacea, FAUNA-NOTES part 3): a bulb in the sediment, a rachis rising from it,
 * opposite leaves of polyps up its upper part, longest at the middle. The leaves beat slowly in
 * a wave climbing the rachis.
 */
function seaPen(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan, o = genome.organs;
  const rb = 0.42 + 0.12 * P.size;
  const pebble = lobesPart({ role: 'pebble', centre: V(0, 0, 0), lobes: [{ c: V(0, 0, 0), r: rb, pole: V(0, 1, 0) }], flat: 0.7, lumps: 0.04, lumpSeed: pk & 1023, free: () => 0, rows: 40, sides: 56 });
  const parts: Part[] = [pebble];
  const pens = oddity === 'doubled' ? 2 : 1;
  const rings: Ring[] = [];
  const flick = ORGAN_MOTION.flick;
  const used: ElementKind[] = [];
  const leafKind: ElementKind = 'lappet';
  const alt = choose(['flask', 'knob', 'cup'], o.second, used);
  const polyp = choose(['cup', 'straw', 'bead', 'cup'], o.third, used);
  let maxY = rb;
  for (let k = 0; k < pens; k++) {
    const L = (2.8 + 1.2 * P.tall) * (k === 0 ? 1 : 0.8);
    const az = (k === 0 ? 0 : Math.PI) + unitAt(pk, 60, k) * 0.6, tilt = pens > 1 ? 0.35 : 0.08 + 0.12 * P.lean;
    const h1 = unitAt(pk, 61, k) * TAU;
    const pts = walk(V(Math.cos(az) * rb * 0.2, rb * 0.5, Math.sin(az) * rb * 0.2), V(Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az)), L, 32,
      (i, d) => { d.x += 0.012 * Math.sin(i * 0.3 + h1); d.z += 0.012 * Math.cos(i * 0.27 + h1); });
    for (const p of pts) maxY = Math.max(maxY, p.y);
    const r0 = 0.09 + 0.04 * P.size;
    const index = parts.length;
    parts.push(tubePart({ role: 'stalk', points: pts, rows: 60, sides: 24, k: index, radius: (u) => r0 * (1 - 0.55 * u) * roundEnd(u, L, r0 * 0.5), free: (u) => 0.15 + 0.85 * u }));
    // Leaves: pairs on opposite sides from 35% of the rachis to its tip, alternating up it.
    const rows = 9 + Math.floor(P.count * 8.999), span = (0.6 * L) / rows;
    for (let r = 0; r < rows; r++) {
      const u = 0.35 + 0.6 * (r / (rows - 1));
      const env = Math.sin(Math.PI * Math.min(1, (u - 0.3) / 0.68)) ** 0.7;
      const kind = oddity === 'mixed' && r % 3 === 2 ? alt : leafKind;
      const w = Math.min(L * 0.075 * (0.5 + 0.5 * env), 0.85 * span);
      for (const side of [0, Math.PI]) {
        rings.push({
          part: index, u, count: 1, phase: side + (r % 2) * 0.25, kind, slot: 0, motion: flick, width: w,
          length: ringLength(kind, w, L * (0.09 + 0.12 * env) * (0.8 + 0.4 * P.reach)), ragged: 0.1,
          axis: (at, out) => {
            const l = Math.hypot(at.px - at.cx, at.py - at.cy, at.pz - at.cz) || 1;
            out[0] = ((at.px - at.cx) / l) * 0.75 + at.tx * 0.65; out[1] = ((at.py - at.cy) / l) * 0.75 + at.ty * 0.65; out[2] = ((at.pz - at.cz) / l) * 0.75 + at.tz * 0.65;
            unitVec(out);
          },
        });
      }
    }
  }
  const body = new Body(parts, { origin: V(0, maxY, 0), dir: V(0, -1, 0), length: maxY + rb });
  const zones: Zone[] = [
    { kind: polyp, slot: 1, size: 0.5, spacing: 1.1, sweep: 0.3 },
    { kind: null, slot: 0 },
    { kind: null, slot: 0, carpet: false },
  ];
  const zoneAt = (s: SurfaceSample, u: number, _a: number, out: number[]) => {
    out.fill(0);
    if (s.part === 0) { out[s.ny < -0.3 ? 2 : 1] = 1; return; }
    const w = smooth(0.08, 0.15, u) * (1 - smooth(0.3, 0.36, u));
    out[0] = w; out[1] = 1 - w;
  };
  const motion: MotionSpec = { axis: [0, 1, 0], beat: { rate: 0.12 + 0.1 * P.lean, around: 0, along: 1.2, amp: 0.35, power: 0.45 } };
  return { kind: 'frond', mode: 'rooted', body, zones, zoneAt, rings, frills: [], budget: 260 + 200 * o.density, room: true, motion, family: 'seapen', oddity };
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

function frond(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const family = readTable(FROND_FAMILIES, P.family);
  if (family === 'seapen') return seaPen(genome, pk, readTable(STALK_ODDITIES, P.oddity));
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

// ---------------------------------------------------------------------------------------
// Spiral: a tube coiled by Raup's model (docs/FAUNA-NOTES.md, part 2): the generating curve
// sweeps round an axis, its distance from the axis and its own size growing by W every turn,
// its inner edge at D of its outer edge, sliding T radii along the axis. One generator gives
// a turreted shell, an ammonite, a fan worm's spiral crown and a serpulid tube. Coated by up to
// three organs in zones (bands along it, sides, or patches), each in its own colour role.

type SpiralFamily = 'shell' | 'ammonite' | 'crown' | 'serpulid';
/** Upper bounds on `plan.family` for the spiral plan. Frozen. */
const SPIRAL_FAMILIES: readonly [number, SpiralFamily][] = [[0.3, 'shell'], [0.55, 'ammonite'], [0.8, 'crown'], [1, 'serpulid']];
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

function spiral(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const family = readTable(SPIRAL_FAMILIES, P.family);
  const oddity = readTable(SPIRAL_ODDITIES, P.oddity);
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
  } else if (family === 'crown') {
    c = { W: 1.06 + 0.22 * P.whorl, D: 0.72 + 0.16 * P.gap, T: -(0.35 + 0.5 * P.rise), turns: 1.6 + 2.2 * P.count, hand, start };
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
  const scale = (family === 'crown' ? 2.2 : family === 'serpulid' ? 2.4 : 3) * (0.85 + 0.3 * P.size) / span;
  // Lie the coil the way the animal sits: a shell leans, an ammonite stands like a wheel, a
  // crown opens upwards from its stalk.
  const axis = family === 'ammonite' ? V(0.25, 0.2, 1).normalize() : family === 'shell' ? V(0.45, 1, 0.2).normalize() : V(0, 1, 0);
  const [E1, E2] = basis(axis);
  const place = (p: Vector3) => E1.clone().multiplyScalar(p.x).addScaledVector(axis, p.y).addScaledVector(E2, p.z);
  const minR = family === 'crown' ? 0.045 : 0.035;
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
    const side = family === 'crown' ? 0.55 : 1.05;
    parts.push(tubeOf(mirror, 1, family === 'crown' ? 1 : 0.8, E1.clone().multiplyScalar(span * scale * side * 0.55), false));
  } else if (oddity === 'branching') {
    // A smaller coil buds from the middle of the first and winds the other way.
    const at = parts[0].sample(0.4, 0, newSample());
    const bud = raupCoil({ ...c, hand: -c.hand, turns: Math.max(1.2, c.turns * 0.6) }, 1, 140);
    const first = bud.pts[0].clone().multiplyScalar(scale * 0.5);
    parts.push(tubeOf(bud, 1, 0.5, V(at.cx, at.cy, at.cz).sub(place(first)).addScaledVector(V(at.nx, at.ny, at.nz), 0.1), false));
  }
  // A fan worm's crown stands on its tube, rising from the sediment.
  let base = 0;
  for (const part of parts) for (let u = 0; u <= 1; u += 0.02) base = Math.min(base, part.sample(u, 0, newSample()).py);
  if (family === 'crown') {
    const apex = parts[0].sample(1, 0, newSample());
    const foot = V(apex.cx * 0.3, base - 1.6 - 0.8 * P.reach, apex.cz * 0.3);
    const pts: Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      pts.push(V(foot.x + (apex.cx - foot.x) * t + 0.08 * Math.sin(3 * t + start), foot.y + (apex.cy - foot.y) * t, foot.z + (apex.cz - foot.z) * t));
    }
    const rs = 0.11 + 0.04 * P.size;
    parts.push(tubePart({ role: 'stalk', points: pts, rows: 40, sides: 24, k: 2, radius: (u) => rs * (1 + 0.15 * u), free: (u) => u ** 1.5 }));
    base = foot.y;
  }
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
  if (family === 'crown') {
    // Radioles stand on the upper, outer side of the spiral, feathered, beating in a wave
    // that runs along the coil (metachronal, MOTION-MATH.md); the underside and stalk bare.
    mode = 'rooted';
    const radiole: ElementKind = 'plume';
    zones = [
      { kind: null, slot: 1 },
      { kind: discs, slot: 2, size: 0.6, spacing: 1.2, sweep: 0 },
    ];
    zoneAt = (at, _u, _a, out) => {
      out.fill(0);
      if (at.part === parts.length - 1) { out[1] = smooth(0.6, 0.9, at.g) * 0.4; out[0] = 1 - out[1]; return; }
      out[0] = 1;
    };
    // Radioles in one row along the top of each coil, regularly spaced like a real crown.
    const tmp = newSample();
    for (let p = 0; p < parts.length - 1; p++) {
      let Lc = 0, prev = parts[p].sample(0, 0, newSample());
      for (let i = 1; i <= 60; i++) { parts[p].sample(i / 60, 0, tmp); Lc += Math.hypot(tmp.cx - prev.cx, tmp.cy - prev.cy, tmp.cz - prev.cz); prev = { ...tmp }; }
      const count = Math.round((40 + 36 * P.fringe) * (p > 0 ? 0.8 : 1));
      const w = Math.min(0.16, (Lc / count) * 1.05);
      for (let j = 0; j < count; j++) {
        const u = 0.02 + 0.93 * (j / (count - 1));
        let best = 0, score = -Infinity;
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * TAU;
          parts[p].sample(u, a, tmp);
          const l = Math.hypot(tmp.cx, tmp.cz) || 1;
          const sc = 0.8 * tmp.ny + 0.45 * (tmp.nx * tmp.cx + tmp.nz * tmp.cz) / l;
          if (sc > score) { score = sc; best = a; }
        }
        const kind: ElementKind = oddity === 'mixed' && j % 3 === 1 ? 'flask' : radiole;
        rings.push({
          part: p, u, count: 1, phase: best, kind, slot: 0, motion: flick, width: w,
          length: ringLength(kind, w, (0.75 + 0.55 * P.reach) * (1 - 0.35 * u) * (p > 0 ? 0.85 : 1)), ragged: 0.12,
          axis: (at, out) => { out[0] = at.nx * 0.8; out[1] = at.ny * 0.8 + 0.7; out[2] = at.nz * 0.8; unitVec(out); },
        });
      }
    }
    Object.assign(beat, { rate: 0.35 + 0.3 * P.lean, along: 2 + 2 * P.fringe, amp: 0.55, power: 0.3 });
  } else if (family === 'serpulid') {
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
      rings.push({
        part: p, u: 0.0, count: 1, phase: 0, kind: 'knob', slot: 3, tone: 2, width: rm * 1.2, length: ringLength('knob', rm * 1.2, rm * 3.4), ragged: 0,
        axis: (at, out) => { out[0] = -at.tx; out[1] = -at.ty; out[2] = -at.tz; },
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
  // The coil winds and unwinds about its own axis: barely for a shell, freely for a crown.
  const centre = place(V(0, 0, 0));
  const motion: MotionSpec = {
    axis: [axis.x, axis.y, axis.z],
    beat,
    coil: { axis: [axis.x, axis.y, axis.z], at: [centre.x, centre.y, centre.z], amp: { shell: 0.05, ammonite: 0.09, crown: 0.22, serpulid: 0.06 }[family], period: 9 + 6 * unitAt(pk, 41, 4) },
  };
  return { kind: 'spiral', mode, body, zones, zoneAt, rings, frills: [], budget: family === 'crown' ? 140 + 100 * o.density : family === 'serpulid' ? 260 : 1000 + 700 * o.density, room: true, relax: 2, motion, family, oddity };
}

// ---------------------------------------------------------------------------------------
// Nudibranch: a sea slug on its foot (docs/FAUNA-NOTES.md, part 3). An aeolid with rows of
// cerata, a dorid with a warty mantle and a rosette of gills, or a polyclad flatworm whose
// wide margin ripples. Lies along x, head at +x, back up.

type NudiFamily = 'aeolid' | 'dorid' | 'flatworm';
/** Upper bounds on `plan.family` for the nudibranch plan. Frozen. */
const NUDI_FAMILIES: readonly [number, NudiFamily][] = [[0.45, 'aeolid'], [0.8, 'dorid'], [1, 'flatworm']];
const NUDI_ODDITIES: readonly [number, Oddity][] = [[0.5, 'true'], [0.66, 'doubled'], [0.8, 'mixed'], [0.9, 'branching'], [1, 'coiled']];

function nudibranch(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const family = readTable(NUDI_FAMILIES, P.family);
  const oddity = readTable(NUDI_ODDITIES, P.oddity);
  const L = 3 + 0.9 * P.size;
  const half = L * { aeolid: 0.075 + 0.03 * P.flare, dorid: 0.17 + 0.06 * P.flare, flatworm: 0.26 + 0.08 * P.flare }[family];
  const high = L * { aeolid: 0.075, dorid: 0.11 + 0.03 * P.tall, flatworm: 0.03 }[family];
  // Centreline: head at +x; a gentle arch, or (coiled) bent round most of a circle.
  const pts: Vector3[] = [];
  const N = 64, bend = oddity === 'coiled' ? 4.2 : 0.5 * (P.lean - 0.5);
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = bend * (t - 0.5);
    const x = Math.abs(bend) > 1e-3 ? -(L / bend) * Math.sin(a) : L * (0.5 - t);
    const z = Math.abs(bend) > 1e-3 ? (L / bend) * (1 - Math.cos(a)) : 0;
    pts.push(V(x, high * 0.15 * Math.sin(Math.PI * t), z));
  }
  const [N0] = basis(pts[N].clone().sub(pts[0]).normalize());
  const T0 = pts[1].clone().sub(pts[0]).normalize(), B0 = T0.clone().cross(N0);
  const up = Math.atan2(B0.y, N0.y);
  const env = (u: number) => family === 'aeolid'
    ? Math.sqrt(smooth(0, 0.14, u)) * (1 - 0.82 * smooth(0.5, 1, u))
    : Math.sin(Math.PI * Math.min(Math.max(u * 0.96 + 0.02, 0), 1)) ** (family === 'dorid' ? 0.55 : 0.45);
  const ruffles = family === 'flatworm' ? 9 + Math.floor(P.skirt * 10) : family === 'dorid' ? 6 + Math.floor(P.skirt * 6) : 0;
  const rph = unitAt(pk, 50, 0) * TAU;
  const radius = (u: number, a: number) => {
    const f = a - up, c = Math.cos(f), sn = Math.sin(f);
    const w = half * env(u), h = (c >= 0 ? high : high * 0.45) * (0.4 + 0.6 * env(u));
    const n = family === 'aeolid' ? 2.2 : 3.2;
    let r = 1 / ((Math.abs(c) / Math.max(h, 1e-3)) ** n + (Math.abs(sn) / Math.max(w, 1e-3)) ** n) ** (1 / n);
    // The mantle margin is frilled into slow folds (static; the shader adds the travelling wave).
    if (ruffles > 0) r *= 1 + 0.06 * Math.sin(ruffles * TAU * u + rph + (sn > 0 ? 0 : 1.7)) * Math.abs(sn) ** 4;
    return Math.max(r, 0.01);
  };
  const slug = tubePart({ role: 'body', points: pts, rows: 150, sides: 72, radius, free: () => 1 });
  const body = new Body([slug], { origin: pts[0].clone(), dir: pts[N].clone().sub(pts[0]).normalize(), length: pts[0].distanceTo(pts[N]) });

  const used: ElementKind[] = [];
  const knobby = choose(['bead', 'knob', 'bead', 'drum'], o.third, used);
  const sway4 = ORGAN_MOTION.sway, flick = ORGAN_MOTION.flick;
  const rowsN = 6 + Math.floor(P.count * 8.999);
  const cerasKind: ElementKind = oddity === 'branching' ? 'plume' : 'ceras';
  const zones: Zone[] = [
    { kind: family === 'aeolid' ? cerasKind : family === 'dorid' ? knobby : null, slot: 0, size: family === 'aeolid' ? 1.5 + 0.9 * P.reach : 0.7, spacing: family === 'aeolid' ? 1.6 : 1.3,
      lean: [-0.4, 1, 0], leanBy: 0.35, sweep: 0.4, motion: family === 'aeolid' ? sway4 : 0, carpet: family === 'dorid' },
    { kind: oddity === 'mixed' ? 'flask' : null, slot: 2, size: 1.4, spacing: 1.2, lean: UP, leanBy: 0.3, motion: sway4, carpet: false },
    { kind: null, slot: 0, carpet: false },
  ];
  const zoneAt = (_at: SurfaceSample, u: number, around: number, out: number[]) => {
    out.fill(0);
    const c = Math.cos(around - up);
    const back = smooth(-0.1, 0.35, c);
    if (family === 'aeolid') {
      // Cerata in transverse rows down the back, none on the head or the tail tip.
      const row = smooth(0.1, 0.55, Math.cos(TAU * rowsN * u)) * smooth(0.16, 0.22, u) * (1 - smooth(0.88, 0.94, u)) * smooth(0.1, 0.4, c) * (1 - smooth(0.92, 0.99, c) * 0.6);
      const alt = oddity === 'mixed' ? smooth(-0.2, 0.2, Math.sin(TAU * rowsN * u * 0.5)) : 0;
      out[0] = row * (1 - alt); out[1] = row * alt; out[2] = 1 - row;
      return;
    }
    if (family === 'dorid') {
      const gills = 1 - smooth(0.05, 0.12, Math.hypot((u - 0.8) * 2.2, (around - up) * 0.25));
      const w = back * (1 - gills) * (1 - smooth(0.92, 0.98, Math.abs(Math.sin(around - up))));
      out[0] = w; out[2] = 1 - w;
      return;
    }
    out[2] = 1;
  };

  const rings: Ring[] = [];
  const at0 = slug.sample(0.5, up, newSample());
  const side = Math.sign(slug.sample(0.5, up + 0.6, newSample()).pz - at0.pz) || 1;
  const head = (uh: number, sign: number) => {
    const fwd = sign;
    // Rhinophores: the paired chemosensory horns on the head.
    const rk: ElementKind = family === 'dorid' ? 'rod' : family === 'flatworm' ? 'lappet' : 'finger';
    const wr = high * (family === 'flatworm' ? 1.4 : 0.42), lr = family === 'flatworm' ? high * 2.6 : high * (2.4 + 1.2 * P.reach);
    for (const s2 of [-1, 1]) {
      rings.push({
        part: 0, u: uh + 0.05 * (sign > 0 ? 1 : -1) * (family === 'flatworm' ? 0.2 : 1), count: 1, phase: up + s2 * (family === 'flatworm' ? 1.1 : 0.42), kind: rk, slot: 1, tone: 2, width: wr,
        length: ringLength(rk, wr, lr), ragged: 0, motion: sway4,
        axis: (_at, out) => { out[0] = 0.45 * fwd; out[1] = 1; out[2] = s2 * side * 0.25; unitVec(out); },
      });
      if (family === 'aeolid') {
        // Oral tentacles, longer, reaching forwards and out.
        const wo = high * 0.32;
        rings.push({
          part: 0, u: uh, count: 1, phase: up + s2 * 1.25, kind: 'tentacle', slot: 1, width: wo,
          length: ringLength('tentacle', wo, high * (3.4 + 2 * P.reach)), ragged: 0, motion: sway4,
          axis: (_at, out) => { out[0] = fwd; out[1] = 0.15; out[2] = s2 * side * 0.7; unitVec(out); },
        });
      }
    }
  };
  head(0.035, 1);
  if (oddity === 'doubled') head(0.965, -1);
  if (family === 'dorid') {
    // The gill rosette round the anus, near the back of the mantle: feathered plumes.
    const n = 6 + Math.floor(P.fringe * 4.999), wg = high * 0.5;
    const hub = slug.sample(0.8, up, newSample());
    for (let k = 0; k < n; k++) {
      const psi = (k / n) * TAU + rph;
      rings.push({
        part: 0, u: 0.8 + 0.07 * Math.cos(psi), count: 1, phase: up + 0.62 * Math.sin(psi), kind: 'plume', slot: 2, tone: 1.6, width: wg,
        length: ringLength('plume', wg, high * (1.8 + 1.2 * P.reach)), ragged: 0.1, motion: flick,
        axis: (at, out) => {
          const dx = at.px - hub.px, dy = at.py - hub.py, dz = at.pz - hub.pz, l = Math.hypot(dx, dy, dz) || 1;
          out[0] = at.nx + (0.9 * dx) / l; out[1] = at.ny + (0.9 * dy) / l + 0.3; out[2] = at.nz + (0.9 * dz) / l; unitVec(out);
        },
      });
    }
  }
  // Ripples travel back along the margin (Pseudoceros swims this way), two or three waves a
  // body length at about a hertz; cerata sway in a slower wave along the back.
  const motion: MotionSpec = {
    axis: [1, 0, 0],
    beat: { rate: 0.22 + 0.15 * P.lean, around: 0, along: 1.5 + P.fringe, amp: 0.45, power: 0.5 },
    margin: { amp: family === 'flatworm' ? 0.09 * half : family === 'dorid' ? 0.06 * half : 0, waves: 2 + P.ribs, length: L, rate: 0.5 + 0.5 * P.reach, half },
  };
  return { kind: 'nudibranch', mode: 'drift', body, zones, zoneAt, rings, frills: [], budget: family === 'aeolid' ? 380 + 300 * o.density : 700 + 500 * o.density, room: true, motion, family, oddity };
}

export function buildPlan(genome: Genome, key: number): Plan {
  const pk = (key ^ 0x9e3779b9) >>> 0;
  switch (planKind(genome.plan)) {
    case 'tube': return tubeAnemone(genome, pk);
    case 'bell': return bell(genome, pk);
    case 'trumpet': return trumpet(genome, pk);
    case 'urchin': return urchin(genome, pk);
    case 'frond': return frond(genome, pk);
    case 'spiral': return spiral(genome, pk);
    case 'nudibranch': return nudibranch(genome, pk);
    default: return swimmer(genome);
  }
}
