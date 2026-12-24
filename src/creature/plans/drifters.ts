import type { Genome } from '../../genome/genome';
import { umbra } from '../umbra';
import { siphonophore } from './colonies';
import { radiolarian } from './radiolaria';
import { type Oddity, readTable } from './shared';
import type { Plan } from './types';
import { seaAngel } from './angels';
import { veiled } from './veiled';

// ---------------------------------------------------------------------------------------
// Drifters (2026-12-11, in the sea slugs' slices): animals of open water. Radiolaria
// (radiolaria.ts), siphonophore colonies (colonies.ts), a veiled drifter or a sea angel.

type DrifterFamily = 'radiolarian' | 'siphonophore' | 'angel' | 'veiled';
/**
 * Upper bounds on `plan.family` for the drifter plan. Frozen (the sea slugs' bounds, renamed).
 * 2026-12-11 (owner, deep-sea reference 36): the veiled drifter took the first half of the
 * angel's slice.
 */
const DRIFTER_FAMILIES: readonly [number, DrifterFamily][] = [[0.45, 'radiolarian'], [0.8, 'siphonophore'], [0.9, 'veiled'], [1, 'angel']];
const DRIFTER_ODDITIES: readonly [number, Oddity][] = [[0.5, 'true'], [0.66, 'doubled'], [0.8, 'mixed'], [0.9, 'branching'], [1, 'coiled']];

export function drifter(genome: Genome, pk: number): Plan {
  const preview = genome.plan.family >= 0.88 && genome.plan.family < 0.9 && new URLSearchParams(globalThis.location?.search).has('umbra');
  if (genome.plan.umbra || preview) {
    return umbra(genome, pk);
  }
  const family = readTable(DRIFTER_FAMILIES, genome.plan.family);
  const oddity = readTable(DRIFTER_ODDITIES, genome.plan.oddity);
  if (family === 'veiled') return veiled(genome, pk, oddity);
  if (family === 'radiolarian') return radiolarian(genome, pk, oddity);
  if (family === 'siphonophore') return siphonophore(genome, pk, oddity);
  return seaAngel(genome, pk, oddity);
}
