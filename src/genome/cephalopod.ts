import type { PlanGene } from './genome';

/**
 * The anatomies of the night arms (Umbra). A seed keeps its family; which of these bodies it
 * wears is read from plan genes no earlier version looked at (`whorl`, `count`). No three.js here:
 * the labels read the same table as the builder.
 */
export type CephForm = 'spindle' | 'eared' | 'cloak' | 'glass' | 'cape';

/** Upper bounds on the `whorl` unit. Frozen: a new form splits a slice, never shifts one. */
const FORMS: readonly [number, CephForm][] = [[0.18, 'cape'], [0.4, 'spindle'], [0.62, 'cloak'], [0.84, 'eared'], [1, 'glass']];

export function cephalopod(p: PlanGene): { form: CephForm; arms: number; feelers: number } {
  const form = FORMS.find(([end]) => p.whorl < end)?.[1] ?? 'glass';
  const [least, spread] = { spindle: [6, 3], eared: [6, 4], cloak: [8, 3], glass: [6, 3], cape: [6, 3] }[form];
  return { form, arms: least + Math.floor(p.count * (spread - 0.001)), feelers: form === 'spindle' || form === 'glass' ? 2 : 0 };
}
