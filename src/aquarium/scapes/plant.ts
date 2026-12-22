import type { Habit } from '../nature/fronds';
import type { Kit } from './kit';
import type { RGB } from './water';

export const film: [RGB, number] = [[0.06, 0.13, 0.025], 0.42];

/** x, z, size, leaves: each clump stands on whatever is there. */
export function clumps(kit: Kit, habit: Habit, key: number, spots: [number, number, number, number][], dye?: RGB) {
  kit.herbs((f) => spots.forEach(([x, z, size, n], i) => f.rosette(habit, key + i, [x, kit.height(x, z), z, size, n], dye)));
}

/** A row of clumps standing on whatever is there. */
export const on = (kit: Kit, spots: [number, number, number, number][]) => spots.map(([x, z, size, count]) => [x, kit.height(x, z), z, size, count] as [number, number, number, number, number]);

export const sand = { edge: () => -1, tint: [1.35, 1.32, 1.22] as RGB };
