import { type Genome, planOf, planPlace } from '../genome/genome';
import { pisces } from './pisces';
import { anemone } from './plans/anemones';
import { medusa } from './plans/medusae';
import { spiral } from './plans/coils';
import { drifter } from './plans/drifters';
import { frond } from './plans/fronds';
import { sporangia } from './plans/sporangia';
import { swimmer } from './plans/swimmers';
import { trumpet } from './plans/vases';
import type { Plan } from './plans/types';
import { urchin } from './plans/urchin';
import { velifer } from './plans/veiled';

export type { MotionMode, Plan, Ring, Zone } from './plans/types';

/**
 * Body plans: what parts a creature is made of, which organ grows in which zone of them, and
 * the organs set in rows (whorls on a margin, a fringe on a rim, a knob on each tip) rather
 * than sown. The coat (coat.ts) reads a plan; it does not know which animal it dresses.
 *
 * Choices of kind are units of the organ gene read against small pools written here: a pool
 * is part of the format (appending to one changes which kind some seeds wear, no gene moves).
 */

/** What a plan draws its own numbers from. */
export const planKey = (key: number) => (key ^ 0x9e3779b9) >>> 0;

export function buildPlan(genome: Genome, key: number): Plan {
  const pk = planKey(key);
  switch (planOf(genome)) {
    case 'tube': return anemone(genome, pk);
    case 'bell': return medusa(genome, pk);
    case 'trumpet': return trumpet(genome, pk);
    case 'urchin': return urchin(genome, pk);
    case 'frond': return frond(genome, pk);
    case 'spiral': return spiral(genome, pk);
    case 'drifter': return drifter(genome, pk);
    case 'sporangia': return sporangia(genome, pk);
    default: {
      if (genome.plan.pisces) return pisces(genome);
      // 2026-12-11: the velifer took [0.2, 0.5) of the swimmer's slice.
      const place = planPlace(genome.plan);
      return place >= 0.2 && place < 0.5 ? velifer(genome, pk) : swimmer(genome, pk);
    }
  }
}
