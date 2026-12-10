import { Vector3 } from 'three/webgpu';
import { planKind, type Genome, type PlanKind } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { ELEMENTS, type ElementKind } from './elements';
import { Body, basis, lobesPart, revolvePart, smooth, tubePart, type Lobe, type Part, type SurfaceSample } from './parts';
import { shapeBody, swimmerPart } from './shape';
import type { FrillSpec } from './frill';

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

function tubeAnemone(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const H = 1.9 + 1.5 * P.tall;
  const Rc = 0.36 + 0.2 * P.size;
  const Rf = Rc * (1.3 + 0.45 * P.flare);
  const Rd = Rc * (1.25 + 0.75 * P.flare);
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

  const ribs = 12 + Math.round(16 * P.ribs), depth = Rc * (0.02 + 0.05 * P.ribs), twist = (unitAt(pk, 1, 0) - 0.5) * 3;
  let uFoot = 0, uCol = 1;
  const part = revolvePart({
    role: 'column', origin: V(0, 0, 0), axis: V(0, 1, 0), profile: prof, rows: 150, sides: Math.max(72, ribs * 4),
    relief: (u, a, x) => depth * smooth(uFoot, uFoot + 0.04, u) * (1 - smooth(uCol - 0.03, uCol, u)) * Math.cos(ribs * a + (twist * x) / H),
    thick: () => Rc,
    free: (_u, x) => smooth(0.03 * H, 0.55 * H, x),
  });
  uFoot = part.uOf(iFoot); uCol = part.uOf(iColumn);
  const body = new Body([part], { origin: V(0, xm, 0), dir: V(0, -1, 0), length: xm });

  const used: ElementKind[] = [];
  const whorl = choose(['finger', 'finger', 'tentacle', 'knob', 'rod', 'finger'], o.first, used);
  const disc = choose(['straw', 'straw', 'cup', 'finger', 'straw', 'bead'], o.second, used);
  const column = choose(['bead', 'rod', 'knob', 'bead', 'cup', 'drum'], o.third, used);
  const mouth = choose(['cup', 'trumpet', 'cup', 'straw'], o.fourth, used);
  const ph = unitAt(pk, 2, 0) * TAU, ph2 = unitAt(pk, 2, 1) * TAU;
  const zones: Zone[] = [
    { kind: disc, slot: 1, lean: UP, leanBy: 0.5, sweep: 0 },
    { kind: column, slot: 2, spacing: 1.7, size: 0.45, sweep: 0.3 },
    { kind: null, slot: 0 },
    { kind: null, slot: 0, carpet: false },
  ];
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
    const patch = 0.5 + 0.5 * Math.sin(3 * around + (4.1 * x) / H + ph) * Math.sin(2 * around - (2.3 * x) / H + ph2);
    const col = (1 - foot) * smooth(0.55, 0.75, patch + 0.2 * genome.organs.density);
    out[1] += low * col;
    out[2] += low * (1 - col);
  };

  const rings: Ring[] = [];
  const rows = 1 + Math.floor(P.fringe * 2.999);
  const wf = Rd * (0.075 + 0.035 * (1 - P.fringe));
  const lipAt = [4, 6, 2];
  const elev = [0.4, 0.85, 0.08];
  for (let r = 0; r < rows; r++) {
    const pt = prof[iLip + lipAt[r] - 1];
    const count = Math.max(8, Math.floor((TAU * pt.r) / (wf * 1.08)));
    const el = elev[r] + 0.25 * P.lean;
    rings.push({
      part: 0, u: part.uOf(iLip + lipAt[r] - 1), count, phase: (Math.PI / count) * r, kind: whorl, slot: 0,
      width: wf * (1 - 0.1 * r), length: ringLength(whorl, wf, Rd * (0.45 + 0.75 * P.reach) * (1 - 0.18 * r)), ragged: 0.25,
      axis: (at, out) => { radial(at, out); out[0] *= Math.cos(el); out[2] *= Math.cos(el); out[1] = Math.sin(el); unitVec(out); },
    });
  }
  // The ring of cups round the bare mouth.
  let iMouth = iLip + 8, best = Infinity;
  for (let i = iLip + 8; i < iLip + 24; i++) { const d = Math.abs(prof[i].r - Rm * 1.3); if (d < best) { best = d; iMouth = i; } }
  const wc = Rm * 0.42;
  rings.push({
    part: 0, u: part.uOf(iMouth), count: Math.max(6, Math.floor((TAU * Rm * 1.3) / (wc * 1.1))), phase: ph, kind: mouth, slot: 3,
    width: wc, length: ringLength(mouth, wc, wc * (2 + 0.8 * P.reach)), ragged: 0.2,
    axis: (at, out) => { radial(at, out); out[0] *= 0.35; out[2] *= 0.35; out[1] = 1; unitVec(out); },
  });
  return { kind: 'tube', mode: 'rooted', body, zones, zoneAt, rings, frills: [], budget: 1300 + 1000 * o.density, room: true };
}

// ---------------------------------------------------------------------------------------
// Bell: an umbrella with its cavity, lappets on the margin, a manubrium, long hanging fingers.

function bell(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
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
  const A = V(0, -1, 0);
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
    pts.push(V(0.05 * Rb * Math.sin(2.3 * t + phm) * t, -x, 0.05 * Rb * Math.cos(1.7 * t + phm) * t));
  }
  const L = apexWall * 0.6 + Lm;
  const manubrium = tubePart({
    role: 'manubrium', points: pts, rows: 48, sides: 24,
    radius: (u, a) => rm * (1 + 0.45 * smooth(0.7, 0.95, u)) * (1 + 0.12 * smooth(0.75, 1, u) * Math.cos(4 * a)) * roundEnd(u, L, rm * 1.2),
    free: () => 1,
  });
  const body = new Body([umbrella, manubrium], { origin: V(0, 0, 0), dir: V(0, -1, 0), length: Hb + Lm });

  const used: ElementKind[] = [];
  const ext = choose(['bead', 'knob', 'bead', 'drum', 'cup', 'bead'], o.third, used);
  const crown = choose(['cup', 'straw', 'knob', 'trumpet'], o.second, used);
  const oral = choose(['finger', 'cup', 'frond', 'bristle', 'lappet'], o.fourth, used);
  const striped = P.ribs > 0.5;
  const wobble = unitAt(pk, 4, 0) * TAU;
  const zones: Zone[] = [
    { kind: ext, slot: 0, spacing: 1.5, size: 0.5, sweep: 0 },
    { kind: crown, slot: 1, spacing: 1.2, sweep: 0 },
    { kind: oral, slot: 2, spacing: 1, lean: [0, -1, 0], leanBy: 0.6, sweep: 0.4 },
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
      axis: (at, out) => { out[0] = at.nx; out[1] = at.ny - 0.6; out[2] = at.nz; unitVec(out); },
    });
  }
  const nt = 20 + Math.floor(P.fringe * 28);
  const wt = Math.min(0.05 * Rb, ((TAU * rMargin) / nt) * 0.42);
  rings.push({
    part: 0, u: umbrella.uOf(iLip + 6), count: nt, phase: nl > 0 ? Math.PI / nl : 0, kind: 'tentacle', slot: 0, width: wt,
    length: ringLength('tentacle', wt, Rb * (1.2 + 2 * P.reach)), ragged: 0.35,
    axis: (at, out) => { radial(at, out); out[0] *= 0.22; out[2] *= 0.22; out[1] = -1; unitVec(out); },
  });
  return { kind: 'bell', mode: 'jet', body, zones, zoneAt, rings, frills: [], budget: 1100 + 900 * o.density, room: true };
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

function frond(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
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
// Spiral: a tapering tube coiled round a rising axis like a shell, one to three turns, coated by
// up to three organs in zones (bands along it, sides, or patches), each zone in its own colour
// role and size, packed dense. The reference's signature creature.

function spiral(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const turns = 1 + Math.floor(P.count * 2.999);
  const r0 = 0.42 + 0.18 * P.size;
  const taper = 0.45 + 0.25 * P.flare;
  const rt = (s: number) => r0 * (1 - taper * s);
  const rho0 = r0 * (1.7 + 0.9 * P.tall), shrink = 0.25 + 0.2 * P.reach;
  const pitch = 2.35 * r0 * (0.85 + 0.35 * P.lean);
  const start = unitAt(pk, 40, 1) * TAU;
  const pts: Vector3[] = [];
  const N = 160;
  for (let i = 0; i <= N; i++) {
    const s = i / N, th = start + TAU * turns * s, rho = rho0 * (1 - shrink * s);
    pts.push(V(rho * Math.cos(th), pitch * turns * s, rho * Math.sin(th)));
  }
  let L = 0;
  for (let i = 1; i <= N; i++) L += pts[i].distanceTo(pts[i - 1]);
  const tube = tubePart({
    role: 'body', points: pts, rows: 60 + 90 * turns, sides: 56,
    radius: (u) => rt(u) * roundEnd(u, L, rt(1) * 1.1) * roundEnd(1 - u, L, r0 * 0.9),
    free: () => 1,
  });
  // Place along the tube is the creature's own axis (pattern, waves): 0 at the wide end.
  const own = tube.sample;
  tube.sample = (u, a, out) => { own(u, a, out); out.g = u; return out; };
  tube.ownG = true;
  const top = pitch * turns + r0;
  const body = new Body([tube], { origin: V(0, top, 0), dir: V(0, -1, 0), length: top + r0 });

  const used: ElementKind[] = [];
  const fur = choose(['bristle', 'cilia', 'finger', 'bristle', 'spine'], o.first, used);
  const tubes = choose(['straw', 'cup', 'trumpet', 'straw', 'rod'], o.second, used);
  const discs = choose(['drum', 'bead', 'drum', 'knob', 'bead'], o.third, used);
  const coats = 2 + (o.fourth < 0.75 ? 1 : 0);
  // Tall coats first where the eye goes; each zone its own colour role, sizes in contrast.
  const zones: Zone[] = [
    { kind: fur, slot: 0, size: 1.25, spacing: 1.05, tones: [0, 0, 0.12], sweep: 0.5 },
    { kind: tubes, slot: 1, size: 1, spacing: 0.95, tones: [1, 1, 1.75, 0.35] },
    { kind: discs, slot: 2, size: 0.95, spacing: 0.9, tones: [1.9, 1.6, 0], sweep: 0 },
  ].slice(0, coats);
  const layout = (['bands', 'sides', 'patches', 'bands'] as const)[Math.floor(unitAt(pk, 41, 0) * 3.999)];
  const bands = turns * (1.4 + 1.6 * unitAt(pk, 41, 1));
  const cut = -0.15 + 0.4 * unitAt(pk, 41, 2);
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
  const zoneAt = (at: SurfaceSample, u: number, _a: number, out: number[]) => {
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
  return { kind: 'spiral', mode: 'drift', body, zones, zoneAt, rings: [], frills: [], budget: 1700 + 1100 * o.density, room: true, relax: 2 };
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
    default: return swimmer(genome);
  }
}
