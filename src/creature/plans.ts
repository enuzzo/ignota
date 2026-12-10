import { Vector3 } from 'three/webgpu';
import { planKind, type Genome, type PlanKind } from '../genome/genome';
import { unitAt } from '../genome/hash';
import type { ElementKind } from './elements';
import { Body, smooth, type SurfaceSample } from './parts';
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

export function buildPlan(genome: Genome, key: number): Plan {
  const kind = planKind(genome.plan);
  void key; void UP;
  switch (kind) {
    default: return swimmer(genome);
  }
}
