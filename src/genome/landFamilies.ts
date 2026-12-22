import type { Genome } from './genome';

/**
 * The land families that share the slice [0.2, 0.5) of the plan's form unit, kept for them since
 * 2026-12-11 (genome.ts LAND_FORMS). Their bounds are frozen from 2026-12-22, in form units: a
 * later family may only split one of these slices, never move a bound.
 */
export type LandFamily =
  | 'crozier' | 'orchid' | 'sundew' | 'plasmodium' | 'lichen' | 'bracket' | 'succulent' | 'seedhead' | 'ghost' | 'crystal'
  | 'crawler' | 'slug' | 'walker';

export const FAMILY_FORMS: readonly [number, LandFamily][] = [
  [0.22, 'crozier'], [0.243, 'orchid'], [0.265, 'sundew'], [0.288, 'plasmodium'], [0.31, 'lichen'], [0.333, 'bracket'], [0.355, 'succulent'],
  [0.378, 'seedhead'], [0.4, 'ghost'], [0.423, 'crystal'], [0.45, 'crawler'], [0.475, 'slug'], [0.5, 'walker'],
];

/** The woven family of a land seed, or null outside the slice. */
export function landFamily(g: Pick<Genome, 'plan' | 'habitat'>): LandFamily | null {
  if (g.habitat.kind !== 'terrestrial' || g.plan.form < 0.2) return null;
  for (const [bound, family] of FAMILY_FORMS) if (g.plan.form < bound) return family;
  return null;
}
