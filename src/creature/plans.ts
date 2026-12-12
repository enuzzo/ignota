import { Vector3 } from 'three/webgpu';
import { abyssal, planOf, planPlace, type Genome, type LiveryKind, type PlanKind } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { ELEMENTS, type ElementKind } from './elements';
import { Body, basis, lobesPart, newSample, revolvePart, smooth, tubePart, type Lobe, type Part, type SurfaceSample } from './parts';
import { oklch } from './palette';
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
  /** Light of its own: the colour of the body's `aux` glow (linear RGB, may pass 1). */
  glow?: { lit?: [number, number, number] };
  /** A livery family every animal of the plan wears, whatever its pattern gene says. */
  livery?: LiveryKind;
  /** Clear tissue: how much of the water shows through where the skin faces the eye (0..0.8). */
  clear?: number;
  /** Always wears the abyssal palette (a species drawn from the deep-sea references). */
  abyss?: boolean;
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

/**
 * Veils of a swimmer: thin, translucent fins rooted along the body and trailing towards the
 * tail (the layered sheets of the deep-water references: a dorsal crest, paired flank veils, a
 * ventral keel). Each is a frill whose root points carry their own place along the body, so the
 * sheet strokes with the spine under it. All draws are keyed on the plan key: no gene moves.
 */
interface VeilLine { around: number; from: number; to: number }
function swimmerVeils(shape: ReturnType<typeof shapeBody>, pk: number, bend: number, organ: number): { frills: FrillSpec[]; lines: VeilLine[] } {
  if (unitAt(pk, 200, 0) > 0.78) return { frills: [], lines: [] };
  let widest = 0;
  for (let i = 0; i <= 40; i++) widest = Math.max(widest, shape.radius(i / 40, 0));
  const lush = unitAt(pk, 200, 1), sets: { around: number; gain: number; from: number; to: number; sweep: number }[] = [];
  const dorsal = unitAt(pk, 201, 0) < 0.7, flanks = unitAt(pk, 201, 1) < 0.75, keel = unitAt(pk, 201, 2) < 0.3;
  const drop = 0.25 + 0.35 * unitAt(pk, 202, 0);
  if (dorsal || !flanks) sets.push({ around: Math.PI / 2, gain: 1, from: 0.1 + 0.15 * unitAt(pk, 202, 1), to: 0.97, sweep: 0.45 + 0.4 * unitAt(pk, 202, 2) });
  if (flanks) for (const side of [0, 1]) {
    sets.push({ around: side ? Math.PI + drop : -drop, gain: 1.15, from: 0.16 + 0.2 * unitAt(pk, 203, 0), to: 0.99, sweep: 0.7 + 0.45 * unitAt(pk, 203, 1) });
  }
  if (keel) sets.push({ around: -Math.PI / 2, gain: 0.7, from: 0.3, to: 0.95, sweep: 0.6 });
  const n = 150, out: FrillSpec[] = [];
  sets.forEach((set, k) => {
    const points: Vector3[] = [], outs: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
    // A coiled or twisted spine fans the sheet's rulings together: it carries narrower veils.
    // It must also stand clear of the coat, or it is lost among the organs.
    const reach = Math.min(Math.max((widest * (0.8 + 1.1 * lush) * set.gain) / (1 + 0.55 * bend), organ * 1.5 * set.gain), widest * 2.3);
    // The free edge is cut into a few lobes of uneven length, each drawn out to a point.
    const lobes = 2 + Math.floor(unitAt(pk, 208, k % 3) * 4.999), lph = unitAt(pk, 209, k) * TAU, cut = 0.25 + 0.4 * unitAt(pk, 210, k % 3);
    // Where the sheet is widest along its run: mid-body crests or veils that grow to the tail.
    const peak = 0.45 + 0.5 * unitAt(pk, 204, k % 3);
    let mean = 0;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), u = set.from + (set.to - set.from) * t;
      const f = shape.frame(u), r = shape.radius(u, set.around);
      const dir = f.side.clone().multiplyScalar(Math.cos(set.around)).addScaledVector(f.up, Math.sin(set.around));
      // Swept back more and more towards the tail, where the sheet trails behind the animal.
      const sweep = set.sweep * (0.5 + 0.8 * t);
      const rise = t < peak ? Math.sin((Math.PI / 2) * (t / peak)) ** 0.8 : 0.35 + 0.65 * Math.cos((Math.PI / 2) * ((t - peak) / (1 - peak + 1e-3)));
      const q = t * lobes + 0.35 * Math.sin(t * 5 + lph);
      const lobe = 1 - cut * (1 - Math.abs(Math.sin(Math.PI * q)) ** 0.6) * (0.6 + 0.4 * Math.sin(2.3 * Math.floor(q) + lph));
      // Low where it leaves the head, never wider than the body there can carry.
      const w = Math.min(reach * (0.04 + 0.96 * rise) * lobe, 3.4 * r + 0.1 * reach);
      points.push(f.point.clone().addScaledVector(dir, r * 0.8));
      outs.push(dir.multiplyScalar(Math.cos(sweep)).addScaledVector(f.tangent, Math.sin(sweep)).normalize());
      width.push(w); gs.push(u); centres.push(f.point);
      mean += w / n;
    }
    const run = shape.length * (set.to - set.from);
    out.push({
      points, out: outs, width, closed: false, folds: Math.max(3, Math.round(run / (mean * (2.2 + 1.6 * unitAt(pk, 205, k % 3))))),
      swing: 0.1 + 0.1 * unitAt(pk, 206, k % 3), phase: unitAt(pk, 207, k) * TAU, free: 1, centre: V(0, 0, 0), g: 0.5,
      thick: 0.012 * widest, gs, centres,
    });
  });
  return { frills: out, lines: sets };
}

function swimmer(genome: Genome, pk: number): Plan {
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
  const veils = swimmerVeils(shape, pk, Math.abs(genome.body.curl) + Math.abs(genome.body.twist), cover.length * genome.body.length);
  const zones: Zone[] = slots.map((kind, slot) => ({ kind, slot }));
  // Bare skin in a corridor along each veil's root, so the sheet is seen from root to edge.
  const bare = zones.length;
  if (veils.lines.length > 0) zones.push({ kind: null, slot: 0 });
  return {
    kind: 'swimmer', mode: 'swim', body, rings: [], frills: veils.frills, room: false,
    budget: 1100 + 1300 * organs.density,
    zones,
    zoneAt(_at, u, around, out) {
      // Head crown, back, flanks, belly, with borders that wander (a few slow sines, seeded).
      const wander = 0.6 * Math.sin(u * 3 * TAU + ph[0] + 1.7 * Math.sin(2 * around + ph[1])) + 0.4 * Math.sin(u * 7 * TAU + 3 * around + ph[2]);
      const crown = 1 - smooth(crownEnd - 0.035, crownEnd + 0.035, u + 0.025 * wander);
      const lift = Math.sin(around) + 0.16 * wander + 0.1 * Math.sin(u * 5 * TAU + ph[3]);
      const back = smooth(0.12, 0.5, lift), belly = smooth(0.12, 0.5, -lift);
      const rest = 1 - crown;
      z[0] = crown; z[1] = back * rest; z[2] = (1 - back - belly) * rest; z[3] = belly * rest;
      out.fill(0);
      let clear = 0;
      for (const line of veils.lines) {
        const d = Math.abs(Math.atan2(Math.sin(around - line.around), Math.cos(around - line.around)));
        clear = Math.max(clear, (1 - smooth(0.16, 0.34, d)) * smooth(line.from - 0.03, line.from + 0.04, u) * (1 - smooth(line.to - 0.03, line.to, u)));
      }
      for (let k = 0; k < 4; k++) out[layout[k]] += z[k] * (1 - clear);
      if (clear > 0) out[bare] = clear;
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

/**
 * Turns an organ's axis, in place, from where it points towards the surface normal at its root
 * until a rod of length `len` and radius `r` from the root stays clear of every part: a tight
 * coil or a knot can bring the body's own wall across the path of an organ set by the tangent.
 */
function clearAxis(parts: Part[], at: SurfaceSample, out: [number, number, number], len: number, r: number) {
  const want = [out[0], out[1], out[2]];
  for (let k = 0; k <= 8; k++) {
    const w = k / 8;
    out[0] = want[0] * (1 - w) + at.nx * w; out[1] = want[1] * (1 - w) + at.ny * w; out[2] = want[2] * (1 - w) + at.nz * w;
    unitVec(out);
    let clear = true;
    for (let i = 3; i <= 6 && clear; i++) {
      const d = (len * i) / 6, x = at.px + out[0] * d, y = at.py + out[1] * d, z = at.pz + out[2] * d;
      for (const part of parts) if (part.sd(x, y, z) < r * 0.9) { clear = false; break; }
    }
    if (clear) return;
  }
}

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

type FrondFamily = 'frond' | 'basket' | 'crinoid';
/**
 * Upper bounds on `plan.family` for the rooted frond. Frozen; 'frond' is the plan as first built.
 * 2026-12-11: the sea pen's slot went to the basket star (same bounds).
 */
const FROND_FAMILIES: readonly [number, FrondFamily][] = [[0.5, 'frond'], [0.75, 'basket'], [1, 'crinoid']];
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

function frond(genome: Genome, pk: number): Plan {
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

function spiral(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const family = readTable(SPIRAL_FAMILIES, P.family);
  const oddity = readTable(SPIRAL_ODDITIES, P.oddity);
  if (family === 'knot') return knot(genome, pk, oddity);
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

/** A light colour in linear RGB, from perceptual lightness, chroma and hue, times `gain`. */
const light = (l: number, c: number, hue: number, gain: number): [number, number, number] => {
  const col = oklch(l, c, hue);
  return [col.r * gain, col.g * gain, col.b * gain];
};

/** The angle round a part, at `u`, whose outward normal leans most along `want`. */
function aroundToward(part: Part, u: number, want: Vector3): number {
  const s = newSample();
  let best = 0, score = -Infinity;
  for (let k = 0; k < 96; k++) {
    const a = (k / 96) * TAU;
    part.sample(u, a, s);
    const sc = s.nx * want.x + s.ny * want.y + s.nz * want.z;
    if (sc > score) { score = sc; best = a; }
  }
  return best;
}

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

/**
 * Sea angel (Clione limacina): a clear spindle of a body, head and neck in front, two wings at
 * the neck rowing in a figure of eight, small horns on the head and an orange gut glowing in the
 * trunk. Lies along x, head at +x. Altered: two pairs of wings, the six orange buccal cones
 * everted (Clione does this to seize its prey), feathered wings, a tail rolled into a spiral.
 */
function seaAngel(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan;
  const L = 2.8 + 0.9 * P.size, Rmax = L * (0.12 + 0.04 * P.flare);
  const pts: Vector3[] = [];
  const N = 72, sway = unitAt(pk, 87, 0) * TAU;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let x = L * (0.5 - t), y = 0.06 * L * Math.sin(Math.PI * t + sway) * t;
    if (oddity === 'coiled' && t > 0.6) {
      // The tail rolls up under the body.
      const s = (t - 0.6) / 0.4, R0 = 0.4 * L * 0.4, th = s * 1.6 * Math.PI;
      const x0 = L * (0.5 - 0.6);
      x = x0 - R0 * Math.sin(th) * (1 - 0.35 * s);
      y = -R0 * (1 - Math.cos(th)) * (1 - 0.35 * s);
    }
    pts.push(V(x, y, 0));
  }
  const env = (u: number) => Math.sqrt(smooth(0, 0.07, u)) * (0.74 * Math.exp(-(((u - 0.1) / 0.085) ** 2)) + Math.exp(-(((u - 0.45) / 0.2) ** 2))) * (1 - u) ** 0.35;
  const bodyPart = tubePart({ role: 'body', points: pts, rows: 120, sides: 56, radius: (u) => Math.max(Rmax * env(u), 0.008), free: () => 1 });
  // The gut, orange-red through the clear trunk; altered animals glow in another colour.
  bodyPart.aux = (u, _a, out) => { out[0] = Math.exp(-(((u - 0.47) / 0.075) ** 2)) + 0.12 * Math.exp(-(((u - 0.1) / 0.04) ** 2)); out[1] = 0; out[2] = 0; out[3] = 0; };
  const body = new Body([bodyPart], { origin: pts[0].clone(), dir: V(-1, 0, 0), length: L });
  const rings: Ring[] = [];
  const wing = ORGAN_MOTION.wing;
  const pairs = oddity === 'doubled' ? 2 : 1;
  // Branching: each wing split into two lobes fanned apart, like a forked fin.
  const lobesPer = oddity === 'branching' ? 2 : 1;
  for (let w = 0; w < pairs; w++) {
    // Just behind the neck, where the trunk is broad enough to hold both roots apart.
    const u = (lobesPer > 1 ? 0.37 : 0.31) + 0.11 * w, ww = Rmax * (1.3 - 0.35 * w) * (lobesPer > 1 ? 0.6 : 1);
    for (const side of [-1, 1]) for (let l = 0; l < lobesPer; l++) {
      const fan = lobesPer > 1 ? (l - 0.5) * 0.9 : 0;
      const want = V(0, 0.2, side).normalize();
      rings.push({
        part: 0, u: u + 0.15 * fan, count: 1, phase: aroundToward(bodyPart, u, want), kind: 'lappet', slot: 1, tone: 0, motion: wing, width: ww,
        length: ringLength('lappet', ww, ww * (1.3 + 0.4 * P.reach)), ragged: 0,
        // Raised in a V, so the wings show from the side as well as from above.
        axis: (_at, o3) => { o3[0] = -0.15 - 0.6 * w + 1.2 * fan; o3[1] = 0.75; o3[2] = side; unitVec(o3); },
      });
    }
  }
  // Two small horns on the head (cephalic tentacles), leaning forwards.
  const hw = Rmax * 0.22;
  for (const side of [-1, 1]) {
    rings.push({
      part: 0, u: 0.05, count: 1, phase: aroundToward(bodyPart, 0.05, V(0.4, 1, side * 0.8).normalize()), kind: 'finger', slot: 2, tone: 2, width: hw,
      length: ringLength('finger', hw, Rmax * 0.8), ragged: 0,
      axis: (_at, o3) => { o3[0] = 0.6; o3[1] = 0.8; o3[2] = side * 0.45; unitVec(o3); },
    });
  }
  if (oddity === 'mixed') {
    // Six buccal cones everted from the mouth, orange and alight.
    const wc = Rmax * 0.14;
    for (let k = 0; k < 6; k++) {
      const psi = (k / 6) * TAU;
      rings.push({
        part: 0, u: 0.03, count: 1, phase: aroundToward(bodyPart, 0.03, V(0.3, Math.cos(psi), Math.sin(psi)).normalize()), kind: 'finger', slot: 2, tone: 3, width: wc,
        length: ringLength('finger', wc, Rmax * 1.5), ragged: 0.1, motion: ORGAN_MOTION.flick,
        axis: (_at, o3) => { o3[0] = 1; o3[1] = 0.55 * Math.cos(psi); o3[2] = 0.55 * Math.sin(psi); unitVec(o3); },
      });
    }
  }
  const zones: Zone[] = [{ kind: null, slot: 0, carpet: false }];
  const zoneAt = (_s: SurfaceSample, _u: number, _a: number, out: number[]) => { out[0] = 1; };
  const gutHue = oddity === 'true' ? 32 + 14 * unitAt(pk, 87, 1) : unitAt(pk, 87, 2) * 360;
  const spotted = abyssal(genome);
  return {
    kind: 'drifter', mode: 'drift', body, zones, zoneAt, rings, frills: [], budget: 200, room: false,
    // Abyssal angels wear reference 36's spots on clear cobalt flesh; the rest stay glass.
    livery: spotted ? 'leopard' : 'glass', clear: 0.45,
    motion: { axis: [0, 1, 0], beat: { rate: 0.9 + 0.8 * P.lean, around: 0, along: 0, amp: 1.1, power: 0.5 } }, family: 'sea angel', oddity,
    // A spotted angel's gut shows faint and cool through the cobalt, as in reference 36.
    glow: { lit: spotted ? light(0.8, 0.05, 250, 0.25) : light(0.62, 0.2, gutHue, 1.1) },
  };
}

/**
 * Veiled drifter (owner's deep-sea reference 36, 2026-12-11): an invented cephalopod-like
 * animal of clear cobalt flesh. A slender mantle ending forward in a long beak that curves
 * down, an eye behind it, and the trunk dressed in petals: soft clear veils in rows along both
 * flanks and the back, swept backwards, largest at mid-body, overlapping into a plume at the
 * tail. Spotted white and cobalt (livery 'leopard'), paler below. Lies along x, head at +x.
 * Altered: petals doubled into a denser plume, or a beak coiled into a hook.
 */
function veiled(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan;
  const L = 3.2 + 0.8 * P.size, Rmax = L * (0.095 + 0.03 * P.flare);
  const hook = oddity === 'coiled' ? 1.6 : 1;
  const pts: Vector3[] = [];
  const N = 80, sway = unitAt(pk, 88, 0) * TAU;
  // The rostrum: the front 28% of the animal, tapering into a strongly downturned tip.
  const R0 = 0.28;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const beak = Math.max(0, R0 - t) / R0;
    // A shoulder rises over and behind the eye; the throat dips before the rostrum.
    const y = -0.17 * L * hook * beak ** 2.5 + 0.03 * L * Math.sin(Math.PI * t + sway) * (1 - beak) + 0.035 * L * Math.exp(-(((t - 0.36) / 0.11) ** 2));
    // Behind the veil roots the trunk is short: the rear dissolves into the veils.
    const x = t < 0.5 ? t : 0.5 + (t - 0.5) * 0.3;
    pts.push(V(L * (0.5 - x), y, 0));
  }
  // One continuous loft from a narrow rostrum tip through the shoulder to the mantle, no neck:
  // the rostrum is about 6% of the length thick at its base, the mantle fullest behind it.
  const env = (u: number) => {
    const front = 0.018 + 0.982 * smooth(0, 0.48, u) ** 1.05;
    // Behind the veils the trunk draws in fast to a short tail they hide.
    return front * (1 - u) ** 0.6 * (1 - 0.97 * smooth(0.53, 0.97, u)) + 0.015 * smooth(0, 0.03, u);
  };
  // Two shallow orbital depressions with a rolled outer brow. The axis of
  // this planar spine has its transported side vector on Z.
  const bodyPart = tubePart({ role: 'body', points: pts, rows: 180, sides: 84,
    radius: (u, a) => {
      const d = Math.hypot((u - 0.31) / 0.036, (Math.sin(a) + 0.18) / 0.4);
      const socket = 0.085 * Math.exp(-(((d - 1.1) / 0.34) ** 2)) - 0.1 * Math.exp(-d * d);
      return Math.max(Rmax * env(u) * (1 + socket), 0.003);
    }, free: () => 1 });
  const body = new Body([bodyPart], { origin: pts[0].clone(), dir: V(-1, 0, 0), length: L });
  const rings: Ring[] = [];
  // Petals: thin clear sheets (frills), each rooted along a short run of the trunk and reaching
  // out and back into a leaf with a drawn-out point. Rows on both flanks, the back and the
  // lower flanks, alternating, largest at mid-body; a plume of them at the tail.
  // The rostrum curves and the mantle is compressed. Point index and arc share
  // differ strongly here. Sample the actual loft so no veil starts in open water.
  const root = newSample();
  const frills: FrillSpec[] = [];
  // A veil is a leaf grown along its midrib: two frills share the rib as their root line, one
  // reaching to each side of it in the plane the rib sweeps back in (the strip folds only across
  // its root, so the rib can run back from the body and the blade face the side). The rib
  // leaves the trunk at `around`, curves back to lie within about 20 degrees of the axis, and
  // the half-blades are widest about 40% along it, drawn to a sharp, slightly curled tip.
  const petal = (u: number, around: number, len: number, sweep: number, key: number) => {
    const n = 64;
    body.sample(0, u, aroundToward(bodyPart, u, V(0, Math.cos(around), Math.sin(around))), root);
    const c = V(root.cx, root.cy, root.cz), r = root.r;
    const radial = V(root.px, root.py, root.pz).sub(c).normalize();
    const curl = 0.43 * (unitAt(pk, 97, key) - 0.3), halfW = len * (0.14 + 0.05 * unitAt(pk, 98, key));
    const twist = 0.8 * (unitAt(pk, 102, key) - 0.5), phase = unitAt(pk, 93, key) * TAU;
    const rib: Vector3[] = [], dirs: Vector3[] = [];
    const plane = radial.clone().cross(V(1, 0, 0)).normalize();
    let at = c.clone().addScaledVector(radial, r * 0.8);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      // Leaves the body steeply, then bends back along the animal; the tip curls a little.
      const sw = sweep * (0.8 + 0.2 * smooth(0, 0.3, t)) + curl * t * t + 0.08 * Math.sin(8 * t + phase);
      const d = radial.clone().multiplyScalar(Math.cos(sw)).add(V(-Math.sin(sw), 0, 0)).normalize();
      rib.push(at.clone()); dirs.push(d);
      at = at.clone().addScaledVector(d, len / (n - 1));
    }
    for (const side of [-1, 1]) {
      const outs: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        // In the plane of the rib and the axis: perpendicular to the rib, towards the side.
        const perp = dirs[i].clone().cross(plane).normalize();
        // Roll each blade about its rib. Near the flanks the blade turns towards
        // the viewer instead of ending edge-on as a needle.
        perp.applyAxisAngle(dirs[i], (twist + 0.55 * Math.sin(around)) * smooth(0, 0.5, t) + 0.22 * Math.sin(t * 7 + phase));
        outs.push(perp.multiplyScalar(side));
        const leaf = t < 0.4 ? Math.sin((Math.PI / 2) * (t / 0.4)) ** 0.82 : Math.cos((Math.PI / 2) * ((t - 0.4) / 0.6)) ** 0.87;
        // Not quite symmetric: one half a little broader, as real veils are.
        width.push(halfW * (0.008 + 0.992 * leaf) * (1 + 0.055 * Math.sin(17 * t + phase + side)) * (side > 0 ? 1 : 0.8 + 0.3 * unitAt(pk, 100, key)));
        gs.push(root.g + (1 - root.g) * t); centres.push(c);
      }
      frills.push({ points: rib, out: outs, width, closed: false, folds: 2, swing: 0.12 + 0.08 * unitAt(pk, 92, key),
        phase: unitAt(pk, 93, key) * TAU + side, free: 1, centre: V(0, 0, 0), g: 0.5, thick: 0.01 * Rmax, gs, centres });
    }
  };
  // Veils root in one zone behind the eye, in three staggered whorls, and sweep back within
  // about 20 degrees of the axis, overlapping into a loose fan: longest in the middle whorl,
  // about half the animal's length, fullest over the back and below.
  const whorls = oddity === 'doubled' ? 4 : 3;
  const perWhorl = 4 + Math.floor(P.count * 2.999);
  let key = 0;
  for (let k = 0; k < whorls; k++) {
    const f = k / Math.max(whorls - 1, 1), u = 0.44 + 0.21 * f;
    for (let j = 0; j < perWhorl; j++) {
      const around = ((j + 0.5 * (k % 2)) / perWhorl) * TAU + Math.PI / 2 + 0.35 * (unitAt(pk, 95, key) - 0.5);
      // Veils straight out to the sides are shorter: the fan lies mostly above and below.
      const side = Math.abs(Math.sin(around));
      const len = L * (0.36 + 0.14 * P.skirt + 0.35 * unitAt(pk, 101, key)) * (0.65 + 0.35 * Math.sin(Math.PI * (0.3 + 0.5 * f))) * (1 - 0.3 * side) * (0.8 + 0.4 * unitAt(pk, 96, key));
      petal(u, around, len, 1.16 + 0.28 * f + 0.12 * unitAt(pk, 99, key), key++);
    }
  }
  // An eye on each side of the head: a pale bead set in the flesh.
  const ew = Rmax * 0.315;
  for (const side of [-1, 1]) {
    rings.push({
      part: 0, u: 0.31, count: 1, phase: aroundToward(bodyPart, 0.31, V(0, 0.18, side).normalize()), kind: 'bead', slot: 2, tone: 4, width: ew,
      length: ew, ragged: 0,
      axis: (at, o3) => { o3[0] = at.nx; o3[1] = at.ny; o3[2] = at.nz; unitVec(o3); },
    });
  }
  const zones: Zone[] = [{ kind: null, slot: 0, carpet: false }];
  const zoneAt = (_s: SurfaceSample, _u: number, _a: number, out: number[]) => { out[0] = 1; };
  return {
    kind: 'drifter', mode: 'drift', body, zones, zoneAt, rings, frills, budget: 200, room: false, livery: 'leopard', clear: 0.5, abyss: true,
    motion: { axis: [0, 1, 0], beat: { rate: 0.5 + 0.5 * P.lean, around: 0, along: 0, amp: 0.7, power: 0.5 } }, family: 'veiled', oddity,
  };
}

/**
 * A cirrate-inspired hybrid for reference 38. A mantle is a closed tube under
 * two undulating lateral webs. Each arm starts inside the same basal disc and
 * follows its own diminishing spiral. Preview only, no existing link changes.
 */
function umbra(genome: Genome, pk: number): Plan {
  const P = genome.plan, L = 3.5 + P.size, R = L * (0.1 + 0.025 * P.flare);
  const centre = (t: number) => V(L * (0.18 * Math.sin(t * 2.7) - 0.16), L * (0.48 - 0.5 * t), 0);
  const hood = tubePart({
    role: 'body', points: Array.from({ length: 65 }, (_, i) => centre(i / 64)), rows: 90, sides: 60,
    radius: (u, a) => R * (0.72 + 0.32 * Math.sin(4 * u) + 0.1 * Math.cos(a * 2))
      * Math.sin(Math.PI * u) ** 0.53 + 0.002,
    free: () => 1,
  });
  const parts = [hood], rings: Ring[] = [], frills: FrillSpec[] = [];
  for (let k = 0; k < 8; k++) {
    const a = TAU * k / 8, len = L * (0.29 + 0.3 * unitAt(pk, k, 601)), ph = unitAt(pk, k, 602) * TAU;
    const points: Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const t = i / 48, r = R * (0.12 + smooth(0, 0.32, t) * 0.27 + t * (0.32 + unitAt(pk, k, 603)));
      points.push(centre(0.79).add(V(
        Math.cos(a + t * 0.7) * r + t * R * (0.8 * Math.sin(ph + 4 * t) - 0.65 * t),
        -len * t, Math.sin(a + t * 0.7) * r + 0.3 * R * Math.sin(t * 7 + ph) * t,
      )));
    }
    parts.push(tubePart({ role: 'body', points, rows: 68, sides: 20, radius: u => R * (0.215 * (1 - u) ** 1.35 + 0.006), free: () => 1 }));
  }
  const body = new Body(parts, { origin: centre(0), dir: V(0, -1, 0), length: L });
  for (const side of [-1, 1]) {
    const points: Vector3[] = [], out: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
    const ph = unitAt(pk, 604, side) * TAU;
    for (let i = 0; i <= 108; i++) {
      const t = i / 108, u = 0.012 + t * 0.85;
      const s = body.sample(0, u, aroundToward(hood, u, V(side, 0, -0.1)), newSample());
      const c = V(s.cx, s.cy, s.cz);
      points.push(c.clone().lerp(V(s.px, s.py, s.pz), 0.56));
      out.push(V(side, 0, -0.42 + 0.28 * Math.sin(ph + 6 * t)).normalize());
      width.push(R * (1.6 + 0.8 * P.skirt) * Math.sin(Math.PI * t) ** 0.56 * (0.93 + 0.1 * Math.sin(t * 19 + ph)));
      gs.push(s.g); centres.push(c);
    }
    frills.push({ points, out, width, closed: false, folds: 3, swing: 0.21, phase: ph, free: 1,
      centre: centre(0.4), g: 0.2, thick: R * 0.018, gs, centres });
    rings.push({ part: 0, u: 0.72, count: 1, phase: aroundToward(hood, 0.72, V(side, 0, 1.4).normalize()),
      kind: 'bead', slot: 1, tone: 4, width: 0.28 * R, length: 0.28 * R, ragged: 0,
      axis: (a, v) => { v[0] = a.nx; v[1] = a.ny; v[2] = a.nz; } });
  }
  return {
    kind: 'drifter', mode: 'drift', body, zones: [{ kind: null, slot: 0, carpet: false }],
    zoneAt: (_s, _u, _a, out) => { out[0] = 1; }, rings, frills, budget: 200, room: false,
    family: 'umbra', oddity: 'true', clear: 0.58, abyss: true, livery: 'glass',
  };
}

function drifter(genome: Genome, pk: number): Plan {
  if (genome.plan.family >= 0.88 && genome.plan.family < 0.9 && new URLSearchParams(globalThis.location?.search).has('umbra')) {
    return umbra(genome, pk);
  }
  const family = readTable(DRIFTER_FAMILIES, genome.plan.family);
  const oddity = readTable(DRIFTER_ODDITIES, genome.plan.oddity);
  if (family === 'veiled') return veiled(genome, pk, oddity);
  if (family === 'radiolarian') return radiolarian(genome, pk, oddity);
  if (family === 'siphonophore') return siphonophore(genome, pk, oddity);
  return seaAngel(genome, pk, oddity);
}

// ---------------------------------------------------------------------------------------
// Velifer: a veiled swimmer, written from scratch for the deep-water references (2026-12-11)

/** A smooth curve through knots (u, value): Hermite pieces with finite-difference slopes. */
function through(knots: readonly [number, number][], u: number): number {
  let i = 0;
  while (i < knots.length - 2 && u > knots[i + 1][0]) i++;
  const [u0, v0] = knots[i], [u1, v1] = knots[i + 1];
  const slope = (k: number) => {
    const a = knots[Math.max(k - 1, 0)], b = knots[Math.min(k + 1, knots.length - 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const h = u1 - u0, t = Math.min(Math.max((u - u0) / h, 0), 1), m0 = slope(i) * h, m1 = slope(i + 1) * h;
  return (2 * t ** 3 - 3 * t * t + 1) * v0 + (t ** 3 - 2 * t * t + t) * m0 + (-2 * t ** 3 + 3 * t * t) * v1 + (t ** 3 - t * t) * m1;
}

/** Radius of the velifer's body along its length, as a share of the widest: snout, head, neck, trunk, tail. */
const VELIFER_BODY: readonly [number, number][] = [
  [0, 0.1], [0.008, 0.21], [0.04, 0.3], [0.11, 0.4], [0.19, 0.55], [0.26, 0.73], [0.32, 0.87], [0.38, 0.96],
  [0.44, 1], [0.57, 0.9], [0.72, 0.66], [0.87, 0.36], [0.96, 0.15], [1, 0.04],
];

/**
 * The veiled swimmer: no coat of organs at all. A bare, tapering body with a pointed snout, a
 * brow and an eye on each side, and long thin veils rooted along the flanks in layers, each
 * leaving the body square and trailing far behind it (the layered sheets of the deep-water
 * references). Some carry barbels under the chin and a crest along the back. Lies along x,
 * head at +x. Every draw is keyed on the plan key: no gene moves.
 */
/** Review switch (temporary): ?curler=prima shows the coiled shell the curler replaced. */
const CURLER = new URLSearchParams(globalThis.location?.search ?? '').get('curler') !== 'prima';

/** Body radius of the curler along its length (share of the trunk radius), snout to tail tip. */
const CURLER_BODY: readonly [number, number][] = [
  [0, 0.1], [0.01, 0.26], [0.035, 0.4], [0.07, 0.6], [0.105, 0.8], [0.135, 0.84], [0.17, 0.6], [0.205, 0.54],
  [0.26, 0.94], [0.32, 1], [0.42, 0.86], [0.54, 0.56], [0.66, 0.32], [0.78, 0.19], [0.9, 0.1], [1, 0.03],
];

// ---------------------------------------------------------------------------------------
// Curler (2026-12-11, in the coiled shell's slot): the coil worn by an animal. A bare body with
// a blunt head and two dark eyes, a trunk that tapers without a break into a tail wound in a
// spiral under the belly, as a seahorse or a chameleon holds it. Its organs stand in order, not
// scattered: one scalloped crest down the midline of the back, tallest over the shoulders, and
// a single row of blades along each flank, graded from the shoulder to the coil.
function curler(genome: Genome, pk: number): Plan {
  const P = genome.plan;
  const L = 5.2 + 1.4 * P.size, R = L * (0.062 + 0.016 * P.flare);
  const turns = 1.15 + 0.9 * P.count, arch = 0.12 + 0.2 * unitAt(pk, 240, 0), hand = unitAt(pk, 240, 1) < 0.5 ? 1 : -1;
  // Walk the spine from the snout (heading -x) and turn ever faster: the steps shorten as the
  // turn tightens, so the tail winds into a spiral that never crosses itself.
  const N = 200, pts: Vector3[] = [];
  let x = 0, y = 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N, wind = smooth(0.56, 1, t);
    // The head is carried high on a neck that drops to the shoulders, then the back arches.
    const neck = 0.75 * Math.exp(-(((t - 0.19) / 0.07) ** 2));
    const phi = Math.PI + neck - arch * Math.sin(Math.PI * smooth(0.25, 0.6, t)) * (1 - wind) + arch * 0.5 * wind + TAU * turns * wind ** 1.6;
    const step = (L / N) * (1 - 0.74 * wind ** 1.5);
    pts.push(V(x, y, hand * R * 1.5 * wind * wind * (1 - 0.5 * t)));
    x += step * Math.cos(phi); y += step * Math.sin(phi);
  }
  const mid = pts[Math.round(N * 0.3)].clone();
  for (const q of pts) { q.x -= mid.x; q.y -= mid.y; }
  // Which way round the tube the back is, set once the tube exists (the radius reads it lazily).
  let back = -Math.PI / 2;
  const radius = (u: number, around: number) => {
    // A flat wedge of a snout, a trunk taller than wide, a brow over each eye and the socket under it.
    const tall = 0.2 * smooth(0.2, 0.34, u) * (1 - smooth(0.5, 0.8, u)) - 0.24 * (1 - smooth(0.02, 0.11, u));
    const up = Math.max(0, Math.sign(back) * Math.sin(around)), sideways = Math.cos(around) ** 2;
    const brow = 0.1 * Math.exp(-(((u - 0.115) / 0.03) ** 2)) * up ** 2 * (0.4 + sideways);
    const socket = 0.16 * Math.exp(-(((u - 0.1) / 0.018) ** 2)) * sideways ** 3;
    // The mouth: a seam along each side of the snout, a little below the middle, ending under the eye.
    const low = -Math.sign(back) * Math.sin(around);
    const mouth = 0.16 * (1 - smooth(0.075, 0.105, u)) * smooth(0, 0.012, u) * Math.exp(-(((low - 0.3) / 0.11) ** 2));
    return Math.max(R * through(CURLER_BODY, u) * (1 - tall * Math.cos(2 * around) + brow - socket - mouth + 0.28 * smooth(0.35, 0.8, low) * (1 - smooth(0.07, 0.12, u))), 0.012);
  };
  const part = tubePart({ role: 'body', points: pts, rows: 220, sides: 56, radius, free: () => 1, balls: 72 });
  const body = new Body([part], { origin: pts[0].clone(), dir: V(-1, 0, 0), length: L * 0.5 });
  const s = newSample();
  // Which way round the tube the back is: the side whose normal points up over the shoulders.
  if (body.sample(0, 0.3, back, s).py < s.cy) back = -back;
  const sideAngle = (el: number, side: number) => (side > 0 ? Math.PI : 0) + (side > 0 ? -1 : 1) * Math.sign(back) * el;

  // The crest: one sheet down the midline of the back, cut into lobes.
  const frills: FrillSpec[] = [];
  const lobes = 7 + Math.round(7 * unitAt(pk, 241, 0)), tallest = R * (0.9 + 1.0 * P.reach), cph = unitAt(pk, 241, 1) * TAU;
  {
    const n = 200, from = 0.165, to = 0.72;
    const points: Vector3[] = [], outs: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), u = from + (to - from) * t;
      body.sample(0, u, back, s);
      const c = V(s.cx, s.cy, s.cz), nrm = V(s.px - s.cx, s.py - s.cy, s.pz - s.cz).normalize();
      points.push(c.clone().addScaledVector(nrm, s.r * 0.85));
      outs.push(nrm.clone());
      const env = Math.sin((Math.PI * Math.min(t / 0.4, 1)) / 2) ** 1.2 * (1 - 0.9 * smooth(0.4, 1, t));
      const lobe = 0.58 + 0.42 * Math.abs(Math.sin(Math.PI * lobes * t ** 0.85 + cph)) ** 0.55;
      width.push(tallest * (0.04 + 0.96 * env * lobe));
      gs.push(s.g); centres.push(c);
    }
    frills.push({
      points, out: outs, width, closed: false, folds: Math.round(lobes * 0.6), swing: 0.07, phase: cph, free: 1,
      centre: V(0, 0, 0), g: 0.5, thick: 0.012 * R, gs, centres,
    });
  }

  const rings: Ring[] = [];
  // An eye on each side of the head.
  const eyeU = 0.1, eyeW = 0.4 * R * through(CURLER_BODY, eyeU);
  for (const side of [-1, 1]) {
    rings.push({
      part: 0, u: eyeU, count: 1, phase: sideAngle(0.3, side), kind: 'bead', slot: 1, tone: 4, width: eyeW, length: eyeW, ragged: 0,
      axis: (at, o3) => { o3[0] = at.nx; o3[1] = at.ny; o3[2] = at.nz; },
    });
  }
  // Fins along each flank, each rooted on an oblique fold of the side: a broad fan behind the
  // head, then smaller flaps that lie closer to the body towards the coil.
  const fins = 3 + Math.round(1.4 * unitAt(pk, 242, 0)), reach = R * (2.6 + 1.8 * P.fringe);
  for (let i = 0; i < fins; i++) {
    const f = i / (fins - 1), size = i === 0 ? 0.95 : 0.55 * (1 - 0.7 * f);
    const u0 = 0.235 + 0.4 * f ** 1.1, span = (0.05 - 0.02 * f) * (i === 0 ? 1.3 : 1);
    for (const side of [-1, 1]) {
      const id = i * 2 + (side > 0 ? 1 : 0), m = 26;
      const points: Vector3[] = [], outs: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
      for (let k = 0; k < m; k++) {
        const t = k / (m - 1);
        body.sample(0, u0 + span * t, sideAngle(0.15 - 0.55 * t, side), s);
        const c = V(s.cx, s.cy, s.cz), nrm = V(s.px - s.cx, s.py - s.cy, s.pz - s.cz).normalize();
        points.push(c.clone().addScaledVector(nrm, s.r * 0.9));
        outs.push(nrm.multiplyScalar(0.55 + 0.4 * (1 - f)).add(V(s.tx, s.ty - 0.55, s.tz).multiplyScalar(0.8)).normalize());
        width.push(reach * size * (0.05 + 0.95 * Math.sin(Math.PI * t) ** 0.45) * (0.93 + 0.07 * Math.cos(TAU * 4 * t)));
        gs.push(s.g); centres.push(c);
      }
      frills.push({
        points, out: outs, width, closed: false, folds: i === 0 ? 5 : 3, swing: 0.1, phase: unitAt(pk, 244, id) * TAU, free: 1,
        centre: V(0, 0, 0), g: 0.5, thick: 0.012 * R, gs, centres,
      });
    }
  }
  // Two rows of small beads along the middle of each flank, shrinking towards the tail.
  const beads = 16 + Math.round(10 * unitAt(pk, 242, 1));
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < beads; i++) {
      const f = (i + 0.5 * row) / beads, u = 0.24 + 0.5 * f;
      const w = R * 0.1 * (1 - 0.6 * f) * (row ? 0.7 : 1);
      for (const side of [-1, 1]) {
        rings.push({
          part: 0, u, count: 1, phase: sideAngle(0.32 - 0.34 * row, side), kind: 'bead', slot: 0, tone: row ? 0.4 : 1.6, width: w, length: w, ragged: 0,
          axis: (at, o3) => { o3[0] = at.nx; o3[1] = at.ny; o3[2] = at.nz; },
        });
      }
    }
  }
  // Two horns on the crown, on some.
  if (unitAt(pk, 243, 0) < 0.6) {
    const wh = 0.2 * R;
    for (const side of [-1, 1]) {
      rings.push({
        part: 0, u: 0.135, count: 1, phase: sideAngle(1.05, side), kind: 'finger', slot: 2, tone: 1.2, width: wh,
        length: ringLength('finger', wh, R * (1.2 + 1.2 * unitAt(pk, 243, 1))), ragged: 0,
        axis: (at, o3) => { o3[0] = at.nx - 0.5 * at.tx; o3[1] = at.ny - 0.5 * at.ty + 0.4; o3[2] = at.nz - 0.5 * at.tz; unitVec(o3); },
      });
    }
  }
  const zones: Zone[] = [{ kind: null, slot: 0, carpet: false }];
  return {
    kind: 'swimmer', mode: 'swim', body, zones, zoneAt: (_s, _u, _a, out) => { out[0] = 1; }, rings, frills,
    budget: 200, room: false, family: 'curler', oddity: 'true',
  };
}

function velifer(genome: Genome, pk: number): Plan {
  const P = genome.plan;
  const L = 3 + 1.1 * P.size, R = L * (0.115 + 0.03 * P.flare);
  const N = 96, pts: Vector3[] = [];
  const arch = 0.04 + 0.04 * unitAt(pk, 220, 0), ph = unitAt(pk, 220, 1) * TAU, sink = 0.03 + 0.08 * unitAt(pk, 220, 2);
  for (let i = 0; i <= N; i++) {
    const t = i / N, ease = smooth(0.34, 0.85, t);
    pts.push(V(L * (0.5 - t), L * (arch * Math.sin(Math.PI * 1.3 * t + ph) * ease - sink * t * t), L * 0.035 * Math.sin(TAU * 0.7 * t + 2 * ph) * ease));
  }
  // Round the body: taller than wide along the trunk, the snout flattened into a beak, a brow
  // over each eye. `around` runs from the side (0, pi) to the belly (pi / 2) and the back (-pi / 2).
  const radius = (u: number, around: number) => {
    const tall = -0.06 + 0.26 * smooth(0.14, 0.42, u);
    const brow = 0.04 * Math.exp(-(((u - 0.235) / 0.05) ** 2)) * Math.max(0, -Math.sin(around)) ** 2;
    return Math.max(R * through(VELIFER_BODY, u) * (1 - tall * Math.cos(2 * around) + brow), 0.006);
  };
  const part = tubePart({ role: 'body', points: pts, rows: 150, sides: 64, radius, free: () => 1, balls: 64 });
  const body = new Body([part], { origin: pts[0].clone(), dir: V(-1, 0, 0), length: L });
  /** The angle round the body at an elevation above the horizon, on the side `side` (+z or -z). */
  const angle = (el: number, side: number) => (side > 0 ? Math.PI + el : -el);

  // Veils: ribbons, each rooted along a flank from the shoulder to the tail and then running on
  // free behind the animal, hanging from its upper edge. The pleats of a frill run along it, so
  // the ribbon ripples down its length; its end tapers away. Lower ribbons are wider and longer.
  const lush = unitAt(pk, 221, 0), s = newSample(), frills: FrillSpec[] = [];
  body.sample(0, 1, 0, s);
  const tail = V(s.cx, s.cy, s.cz), aft = V(s.tx, s.ty, s.tz);
  const ribbon = (k: number, el: number, side: number, from: number, wide: number, trail: number) => {
    const id = k * 2 + (side > 0 ? 1 : 0), n = 220, points: Vector3[] = [], outs: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
    const run = L * (1 - from), total = run + trail, ph = unitAt(pk, 223, id) * TAU, waves = 1.2 + 1.6 * unitAt(pk, 222, id);
    const hang = V(0, 0, 0), last = V(0, 0, 0);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), d = t * total;
      let p: Vector3, c: Vector3, g: number;
      if (d <= run) {
        body.sample(0, from + (1 - from) * (d / run), angle(el, side), s);
        c = V(s.cx, s.cy, s.cz); g = s.g;
        const dir = V(s.px - s.cx, s.py - s.cy, s.pz - s.cz).normalize();
        p = c.clone().addScaledVector(dir, s.r * 0.8);
        // It hangs out and down from the flank, and a little back.
        hang.copy(dir).multiplyScalar(0.75).add(V(0, -0.65, 0)).addScaledVector(V(s.tx, s.ty, s.tz), 0.35).normalize();
        last.copy(p);
      } else {
        // Free water: on along the tail's heading, sinking and wandering, each ribbon its own way.
        const x = d - run, e = x / trail;
        c = tail; g = 1;
        p = last.clone().addScaledVector(aft, x)
          .add(V(0, -0.1 * trail * e * e + 0.05 * L * Math.sin(waves * TAU * e + ph) * e, side * 0.06 * L * Math.sin(0.8 * waves * TAU * e + 2 * ph) * e + side * 0.12 * trail * e * (0.4 + unitAt(pk, 224, id))));
      }
      const rise = Math.sin((Math.PI / 2) * Math.min(t / 0.22, 1)) ** 0.8, fall = Math.sin((Math.PI / 2) * Math.min((1 - t) / 0.4, 1)) ** 0.9;
      const wave = 1 - 0.22 * (0.5 + 0.5 * Math.sin(TAU * (1.2 + waves) * t + ph)) * (0.5 + 0.5 * Math.sin(TAU * 0.7 * t + 2 * ph));
      points.push(p); outs.push(hang.clone()); width.push(wide * (0.03 + 0.97 * rise * fall) * wave); gs.push(g); centres.push(c);
    }
    frills.push({
      points, out: outs, width, closed: false, folds: Math.max(3, Math.round((total / wide) * (0.32 + 0.22 * unitAt(pk, 226, id)))),
      swing: 0.1 + 0.08 * unitAt(pk, 227, id), phase: unitAt(pk, 228, id) * TAU, free: 1, centre: V(0, 0, 0), g: 0.5,
      thick: 0.01 * R, gs, centres,
    });
  };
  const layers = lush > 0.3 ? 4 : 3, gain = 0.85 + 0.4 * lush;
  for (let k = 0; k < layers; k++) {
    const f = k / (layers - 1), el = 0.35 - 1.5 * f - 0.1 * unitAt(pk, 229, k);
    for (const side of [-1, 1]) {
      const id = k * 2 + (side > 0 ? 1 : 0);
      ribbon(k, el, side, 0.3 + 0.16 * f + 0.05 * unitAt(pk, 230, id), R * (2.3 + 1.7 * f) * gain, L * (0.8 + 0.8 * f + 0.6 * unitAt(pk, 231, id)));
    }
  }

  const rings: Ring[] = [];
  // An eye on each side of the head, under the brow.
  const eyeU = 0.22, eyeW = 0.39 * R * through(VELIFER_BODY, eyeU);
  for (const side of [-1, 1]) {
    rings.push({
      part: 0, u: eyeU, count: 1, phase: angle(0.3, side), kind: 'bead', slot: 1, tone: 4, width: eyeW, length: eyeW, ragged: 0,
      axis: (at, o3) => { o3[0] = at.nx; o3[1] = at.ny; o3[2] = at.nz; },
    });
  }
  const zones: Zone[] = [{ kind: null, slot: 0, carpet: false }];
  return {
    kind: 'swimmer', mode: 'swim', body, zones, zoneAt: (_s, _u, _a, out) => { out[0] = 1; }, rings, frills,
    budget: 200, room: false, family: 'velifer', oddity: 'true', clear: 0.4,
  };
}

// ---------------------------------------------------------------------------------------
// Sporangia (land): a colony of slender stalks rising from one shared foot spread on the moss,
// each carrying a round or egg-shaped head, like a slime mould's fruiting bodies but invented:
// the heads are crusted with small bumps and short fingers tipped in the accent colour, the
// stalks carry a few beads, the foot is a low lobed crust. Owner's choice, 2026-12-11.

function sporangia(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  // The foot: a low, lobed crust the stalks rise from, its edge spreading over the ground.
  const rf = 0.42 + 0.14 * P.size;
  const footLobes: Lobe[] = [{ c: V(0, 0, 0), r: rf, pole: V(0, 1, 0) }];
  const nf = 3 + Math.floor(unitAt(pk, 1, 0) * 3.999);
  for (let i = 0; i < nf; i++) {
    const a = (i / nf) * TAU + unitAt(pk, 2 + i, 0) * 1.2, d = rf * (0.7 + 0.35 * unitAt(pk, 2 + i, 1));
    footLobes.push({ c: V(Math.cos(a) * d, -0.04, Math.sin(a) * d), r: rf * (0.5 + 0.25 * unitAt(pk, 2 + i, 2)), pole: V(0, 1, 0) });
  }
  const flat = 0.3;
  const foot = lobesPart({ role: 'foot', centre: V(0, 0.02, 0), lobes: footLobes, flat, lumps: 0.08, lumpSeed: pk & 1023, free: () => 0, rows: 40, sides: 64 });
  const parts: Part[] = [foot];
  const footTop = rf * flat;

  // Stalks: five to nine, leaning a little apart, of different heights; each a thin tube that
  // narrows upwards and ends inside its head.
  const ns = 5 + Math.floor(P.count * 4.999);
  const r0 = 0.04 + 0.02 * P.size;
  const heads: { at: Vector3; dir: Vector3; r: number; egg: number }[] = [];
  const stalks: number[] = [];
  let maxY = footTop;
  for (let s = 0; s < ns; s++) {
    const az = (s / ns) * TAU + (unitAt(pk, 20 + s, 0) - 0.5) * 1.1;
    // The outer ones lean more; a few stand nearly straight in the middle.
    const ring = s === 0 ? 0 : 0.35 + 0.65 * unitAt(pk, 20 + s, 1);
    const tilt = (0.08 + 0.42 * ring) * (0.6 + 0.6 * P.lean);
    const L = (1.5 + 0.9 * P.tall) * (0.62 + 0.45 * unitAt(pk, 20 + s, 2)) * (1.05 - 0.25 * ring);
    const start = V(Math.cos(az) * rf * 0.6 * ring, footTop * 0.5, Math.sin(az) * rf * 0.6 * ring);
    const d = V(Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az));
    const pts: Vector3[] = [start.clone()];
    const p = start.clone(), h1 = unitAt(pk, 20 + s, 3) * TAU;
    const STEPS = 24;
    for (let i = 1; i <= STEPS; i++) {
      // A slow S: the stalk bows a little one way, then the other.
      d.x += 0.018 * Math.sin(i * 0.3 + h1);
      d.z += 0.018 * Math.cos(i * 0.26 + h1);
      d.normalize();
      p.addScaledVector(d, L / STEPS);
      pts.push(p.clone());
    }
    const rs = r0 * (0.85 + 0.3 * unitAt(pk, 20 + s, 4));
    stalks.push(parts.length);
    parts.push(tubePart({
      role: 'stalk', points: pts, rows: 40, sides: 16, k: s,
      // Wider at the foot, where it flares into the crust; narrow below the head.
      radius: (u) => rs * (1 + 0.9 * Math.exp(-u * 14)) * (1 - 0.35 * u),
      free: (u) => 0.08 + 0.92 * u ** 0.9,
      balls: 64,
    }));
    const r = (0.26 + 0.1 * P.flare) * (0.8 + 0.4 * unitAt(pk, 20 + s, 5)) * (1.1 - 0.2 * ring);
    heads.push({ at: p.clone(), dir: d.clone(), r, egg: unitAt(pk, 20 + s, 6) });
    maxY = Math.max(maxY, p.y + r * 1.6);
  }
  // Heads: a ball, or an egg drawn out along the stalk, sitting over the stalk's end.
  const headParts: number[] = [];
  for (const h of heads) {
    const lobes: Lobe[] = [{ c: h.at.clone().addScaledVector(h.dir, h.r * 0.7), r: h.r, pole: h.dir.clone() }];
    if (h.egg > 0.45) lobes.push({ c: h.at.clone().addScaledVector(h.dir, h.r * (0.7 + 0.55 * h.egg)), r: h.r * 0.78, pole: h.dir.clone() });
    const centre = h.at.clone().addScaledVector(h.dir, h.r * (0.75 + 0.25 * (h.egg > 0.45 ? h.egg : 0)));
    headParts.push(parts.length);
    const head = lobesPart({ role: 'bulbs', centre, lobes, lumps: 0.05, lumpSeed: (pk + headParts.length * 97) & 1023, free: () => 1, rows: 32, sides: 48 });
    head.selfRoom = true;
    parts.push(head);
  }
  const body = new Body(parts, { origin: V(0, maxY, 0), dir: V(0, -1, 0), length: maxY + 0.05 });

  const used: ElementKind[] = [];
  const bump = choose(['bead', 'knob', 'bead', 'drum', 'cup'], o.first, used);
  const finger = choose(['finger', 'knob', 'straw', 'finger', 'trumpet'], o.second, used);
  const node = choose(['bead', 'cup', 'drum', 'bead', 'straw'], o.third, used);
  const crust = choose(['bead', 'cup', 'knob', 'drum'], o.fourth, used);
  const sp = unitAt(pk, 30, 0) * 10;
  const zones: Zone[] = [
    // Heads: a dense crust of small bumps, the second colour in patches.
    { kind: bump, slot: 0, size: 0.45, spacing: 0.8, sweep: 0, tones: [0, 0, 1] },
    // Short fingers standing out of the crust, tipped in the accent.
    { kind: finger, slot: 2, size: 0.45, spacing: 1.5, sweep: 0, tones: [2] },
    // Stalks: a few beads or little cups, sparse.
    { kind: node, slot: 1, size: 0.4, spacing: 3.2, sweep: 0.2, lean: UP, leanBy: 0.4, tones: [0, 1] },
    // Foot: a crust of the same, with bare gel between.
    { kind: crust, slot: 1, size: 0.6, spacing: 1.2, sweep: 0, tones: [0, 1, 1] },
    { kind: null, slot: 0 },
    { kind: null, slot: 0, carpet: false },
  ];
  const isHead = new Set(headParts), isStalk = new Set(stalks);
  const zoneAt = (s: SurfaceSample, u: number, _a: number, out: number[]) => {
    out.fill(0);
    if (isHead.has(s.part)) {
      // Fingers stand in loose patches over the head, thicker towards its crown.
      const n = Math.sin(9.1 * s.px + sp) * Math.sin(8.3 * s.py - sp * 0.7) * Math.sin(7.7 * s.pz + 1.3);
      const f = smooth(0.05, 0.35, n + 0.25 * s.ny);
      out[1] = f; out[0] = 1 - f;
      return;
    }
    if (isStalk.has(s.part)) {
      const on = smooth(0.08, 0.2, u) * (1 - smooth(0.85, 0.95, u));
      // Bare stalk is smooth gel: no carpet grains between the beads.
      out[2] = on * 0.35; out[5] = 1 - out[2];
      return;
    }
    if (s.ny < -0.2) { out[5] = 1; return; }
    const patch = smooth(-0.2, 0.3, Math.sin(5.3 * s.px + sp) * Math.sin(4.1 * s.pz - sp) + 0.2);
    out[3] = patch; out[4] = 1 - patch;
  };
  return { kind: 'sporangia', mode: 'rooted', body, zones, zoneAt, rings: [], frills: [], budget: 1300 + 900 * o.density, room: true, family: 'sporangia', oddity: 'true' };
}

export function buildPlan(genome: Genome, key: number): Plan {
  const pk = (key ^ 0x9e3779b9) >>> 0;
  switch (planOf(genome)) {
    case 'tube': return tubeAnemone(genome, pk);
    case 'bell': return bell(genome, pk);
    case 'trumpet': return trumpet(genome, pk);
    case 'urchin': return urchin(genome, pk);
    case 'frond': return frond(genome, pk);
    case 'spiral': return spiral(genome, pk);
    case 'drifter': return drifter(genome, pk);
    case 'sporangia': return sporangia(genome, pk);
    default: {
      // 2026-12-11: the velifer took [0.2, 0.5) of the swimmer's slice.
      const place = planPlace(genome.plan);
      return place >= 0.2 && place < 0.5 ? velifer(genome, pk) : swimmer(genome, pk);
    }
  }
}
