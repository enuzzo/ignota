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
export const rodWhips = (g: Genome) => 4 + floor(5 * g.plan.skirt);
export const sporeCells = (g: Genome) => 4 + floor(5 * g.plan.count);
export const chainCells = (g: Genome) => ({ beads: 26, stack: 52, coil: 130 })[chainKind(g)] + floor(22 * g.plan.count);
export const helixTurns = (g: Genome) => helixKind(g) === 'spirochaete' ? 7 + 5 * g.plan.whorl : 1.8 + 2.2 * g.plan.whorl;
export const helixTuft = (g: Genome) => 5 + floor(5 * g.plan.count);
