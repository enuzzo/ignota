import type { Genome } from '../../genome/genome';
import { basket } from './baskets';
import { coral } from './corals';
import { crinoid } from './crinoids';
import { readTable } from './shared';
import type { Plan } from './types';

/**
 * Rooted colonies and stalked animals: which family a genome of the frond plan belongs to.
 * Upper bounds on `plan.family`, frozen. 2026-12-11: the sea pen's slot went to the baskets;
 * 2026-12-22: the pen came back as one of the corals.
 */
type FrondFamily = 'frond' | 'basket' | 'crinoid';
const FROND_FAMILIES: readonly [number, FrondFamily][] = [[0.5, 'frond'], [0.75, 'basket'], [1, 'crinoid']];

export function frond(genome: Genome, pk: number): Plan {
  const family = readTable(FROND_FAMILIES, genome.plan.family);
  return family === 'basket' ? basket(genome, pk) : family === 'crinoid' ? crinoid(genome, pk) : coral(genome, pk);
}
