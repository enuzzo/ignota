import { colonyStage, gardenStage } from '../flora/garden';
import type { Creature } from '../creature/creature';
import type { Genome } from '../genome/genome';
import { raiseGround, SURFACES, type Ground, type Surface } from './ground';
import type { LAND_RIGS, LandRig } from './land';
import { growMoss, type Moss } from './moss';
import type { SoilColours } from './soil';
import type { Vector3 } from 'three/webgpu';
import type { Slices } from '../slices';

/**
 * The piece of land a creature stands on: what its family or its hour asks for, and the floor itself. Laying a
 * floor takes longer than a frame lasts, so it is laid in slices, before anything of it is seen.
 */
export interface Plot {
  seed: number;
  reach: number;
  /** Lowest point of the creature, from its middle. */
  lowest: number;
  surface: Surface;
  relief: number;
  /** How far under its feet the bed lies; the default if it does not say. */
  sink?: number;
  /** Creatures that bring no ground cover of their own stand in the moss of the land: how wide their foot is. */
  foot?: number;
  rig?: keyof typeof LAND_RIGS;
  view?: Vector3;
  backdrop?: Partial<LandRig>;
  light?: Partial<LandRig>;
  soil?: Partial<SoilColours>;
  foliage?: [string, string, string, string];
}

/** Read right after the creature was built: a garden says what it wants in `gardenStage`. */
export function plotOf(creature: Creature, genome: Genome): Plot {
  let lowest = Infinity;
  for (const p of creature.outline) lowest = Math.min(lowest, p.y);
  const named = SURFACES.find((s) => s === new URLSearchParams(location.search).get('suolo'));
  const { reach } = creature, seed = genome.seeds[0];
  if (creature.plan === 'flora') return { ...gardenStage, seed, reach, lowest, surface: named ?? gardenStage.surface };
  let foot = 0;
  for (const p of creature.outline) if (p.y < lowest + reach * 0.06) foot = Math.max(foot, Math.hypot(p.x, p.z));
  // A Sporifera has its hour and its weather. Animals stand in the one moss of the land (render/moss.ts); the bed
  // under it keeps a trace of its relief.
  return {
    ...(creature.plan === 'sporangia' ? colonyStage(genome) : null),
    seed, reach, lowest, surface: named ?? 'moss', relief: 0.05, sink: reach * 0.004, foot: Math.max(foot, reach * 0.1),
  };
}

export interface Bed { ground: Ground; moss: Moss | null }

export function* layBed(plot: Plot): Slices<Bed> {
  const { seed, reach, lowest } = plot;
  // The moss first: the bed takes the shape of the cushions just grown.
  const moss = plot.foot === undefined ? null : yield* growMoss(seed, reach, plot.foot);
  if (moss) moss.group.position.y = lowest;
  const ground = yield* raiseGround(plot.surface, reach * 7, seed, plot.relief);
  ground.mesh.position.y = plot.sink !== undefined ? lowest - plot.sink : lowest + reach * 0.02;
  return { ground, moss };
}
