import type { Genome } from './genome';

const { floor } = Math;
const pick = <const T extends string>(list: readonly T[], unit: number) => list[floor(unit * list.length)] as T;

// Each microscopic family holds several architectures. The slices are frozen in this order: the label,
// the notes and the living model all read them here.
export const lanceKind = (g: Genome) => pick(['slipper', 'swan', 'worm', 'barrel'], g.plan.whorl);
export const coronaKind = (g: Genome) => pick(['sun', 'wheel', 'rosette'], g.plan.whorl);
export const lobeKind = (g: Genome) => pick(['star', 'net', 'collars'], g.plan.whorl);
export const valveKind = (g: Genome) => pick(['disc', 'boat', 'angle', 'raft'], (g.plan.oddity + g.plan.ribs) % 1);
export const rodKind = (g: Genome) => pick(['runner', 'colony', 'spores'], g.plan.whorl);
export const chainKind = (g: Genome) => pick(['beads', 'stack', 'coil'], g.plan.gap);
export const helixKind = (g: Genome) => pick(['spirillum', 'spirochaete', 'compass'], g.plan.oddity);

export const coronaLobes = (g: Genome) => 10 + floor(11 * g.plan.count);
export const lobeArms = (g: Genome) => 4 + floor(5 * g.plan.count);
export const ciliaCount = (g: Genome, base: number, more: number) => base + floor(more * g.plan.fringe);
export const valveRows = (g: Genome) => 14 + floor(6 * g.plan.ribs);
export const valveCorners = (g: Genome) => 3 + floor(3 * g.plan.count);
export const raftCells = (g: Genome) => 7 + floor(9 * g.plan.count);
export const boatStriae = (g: Genome) => 34 + 2 * floor(16 * g.plan.ribs);
/** Rays of a sun: on a sphere they stand out in every direction. */
export const coronaRays = (g: Genome) => coronaLobes(g) * (g.plan.gap > .5 ? 4 : 2) + 6;
export const rodWhips = (g: Genome) => 4 + floor(5 * g.plan.skirt);
export const sporeCells = (g: Genome) => 4 + floor(5 * g.plan.count);
export const chainCells = (g: Genome) => ({ beads: 26, stack: 52, coil: 130 })[chainKind(g)] + floor(22 * g.plan.count);
/**
 * The screw of a spiral cell: half its length, how thick it is, how far it swings and how often it turns. Seen from the
 * side its axis is a wave whose tightest bend has the radius b * b / swing, with b the pitch over a full turn: that stays
 * over one and a half times the thickness for every cell, or its inner side would close in a crease.
 */
export const helixForm = (g: Genome) => {
  const { tall, flare, whorl } = g.plan;
  if (helixKind(g) === 'spirochaete') {
    // Tightly wound for good, so the thread is thin. It also shortens by a fifth when it flexes.
    const half = 1.1 + .25 * tall, turns = 7 + 5 * whorl, b = .82 * half / turns / Math.PI, swing = Math.min(.045 + .035 * flare, b * b / .021);
    return { half, turns, swing, thick: Math.min(.015 + .01 * flare, b * b / swing / 1.55) };
  }
  const half = .66 + .2 * tall, thick = .05 + .034 * flare, most = half / Math.PI / (1.5 * thick), turns = 1.4 + (most - 1.4) * whorl, b = half / turns / Math.PI;
  return { half, turns, swing: Math.min(.13 + .11 * flare, b * b / thick / 1.55), thick };
};
export const helixTurns = (g: Genome) => helixForm(g).turns;
export const helixTuft = (g: Genome) => 5 + floor(5 * g.plan.count);
export const phageKind = (g: Genome) => g.plan.whorl < .5 ? 'spring' as const : g.plan.reach > .5 ? 'whip' as const : 'plug' as const;
export const capsidKind = (g: Genome) => pick(['guest', 'puzzle', 'crown'], g.plan.whorl);
export const spindleKind = (g: Genome) => pick(['grower', 'rosette', 'swarm'], g.plan.gap);
export const phageFibres = (g: Genome) => 6 + 2 * floor(2 * g.plan.count);
export const phageRows = (g: Genome) => 12 + floor(12 * g.plan.ribs);
export const capsidOrder = (g: Genome) => 2 + floor(3 * g.plan.count);
export const crownSpikes = (g: Genome) => 26 + floor(30 * g.plan.count);
export const rosetteBodies = (g: Genome) => 5 + floor(4 * g.plan.count);

// The 213 namespace: three architectures for each family, always read from the whorl.
const ponds = {
  flow: ['stream', 'hands', 'cap'], stalk: ['meadow', 'tree', 'lodge'], globe: ['world', 'cluster', 'plate'],
  rotor: ['wheels', 'urn', 'crown'], horn: ['solo', 'choir', 'rover'], mitosis: ['sheet', 'spindle', 'egg'],
} as const;
export type PondForm = keyof typeof ponds;
export const pondKind = <F extends PondForm>(g: Genome, family: F) => pick(ponds[family], g.plan.whorl) as typeof ponds[F][number];
/** Some sheets close into a ring round a hollow, as in a gland cut across. */
export const mitosisGland = (g: Genome) => pondKind(g, 'mitosis') === 'sheet' && g.plan.gap < .32;
export const flowArms = (g: Genome) => pondKind(g, 'flow') === 'stream' ? 2 : 4 + floor(4 * g.plan.count);
export const stalkBells = (g: Genome) => ({ meadow: 3 + floor(4 * g.plan.count), tree: 7 + floor(8 * g.plan.count), lodge: 1 + floor(3 * g.plan.count) })[pondKind(g, 'stalk')];
export const globeCells = (g: Genome) => ({ world: 380 + 40 * floor(10 * g.plan.count), cluster: g.plan.count > .5 ? 32 : 16, plate: 16 })[pondKind(g, 'globe')];
export const globeDaughters = (g: Genome) => 3 + floor(6 * g.plan.skirt);
export const rotorFolds = (g: Genome) => 9 + floor(7 * g.plan.ribs);
export const rotorSpines = (g: Genome) => 2 + 2 * floor(3 * g.plan.count);
export const rotorArms = (g: Genome) => 5 + floor(4 * g.plan.count);
export const hornBells = (g: Genome) => pondKind(g, 'horn') === 'choir' ? 3 + floor(4 * g.plan.count) : 1;
export const hornBeads = (g: Genome) => 6 + floor(9 * g.plan.count);
export const chromosomes = (g: Genome) => 8 + floor(9 * g.plan.count);
