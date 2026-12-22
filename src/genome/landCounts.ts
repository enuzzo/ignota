import type { Genome } from './genome';
import { unitAt } from './hash';
import { landKey, type Draws } from './landDraws';

/**
 * How many of its telling parts each land specimen has. The builders (flora/) and the field notes
 * read the same numbers here; tools/specimen-labels.mjs counts the parts actually drawn.
 */
export function crozierCount(s: Draws) {
  const habit = s.pick('habit', ['fist', 'crew', 'arch', 'crook', 'crew', 'mother'] as const);
  const pup = habit === 'crook' && s.chance('pup', 0.6), crew = s.int('n', 3, 6);
  const living = { fist: 1, crew, arch: 2, crook: pup ? 2 : 1, mother: 4 }[habit];
  const dead = living > 1 && s.chance('dead', 0.45);
  return { habit, pup, crew, dead, n: living + (dead ? 1 : 0) };
}

export function orchidCount(s: Draws) {
  const habit = s.pick('habit', ['single', 'spike', 'epiphyte', 'pair', 'spike', 'fan'] as const);
  const spray = habit === 'spike' || habit === 'epiphyte';
  return { habit, spray, n: habit === 'single' ? 1 : habit === 'pair' ? 2 : habit === 'fan' ? 3 : s.int('n', 4, 7) };
}

export function sundewCount(s: Draws) {
  const habit = s.pick('habit', ['paddles', 'ribbons', 'forks', 'rosette', 'spire', 'wedges'] as const);
  const [low, high] = { paddles: [4, 8], ribbons: [4, 7], forks: [2, 4], rosette: [11, 17], spire: [9, 14], wedges: [5, 9] }[habit];
  return { habit, n: s.int('n', low, high) };
}

export function plasmodiumCount(s: Draws) {
  return Math.round(9 + 37 * s.range('cases', 0.15, 1));
}

export function lichenCount(s: Draws) {
  const habit = s.pick('habit', ['leafy', 'goblets', 'antlers', 'beard', 'garden', 'discs'] as const);
  return { habit, n: { leafy: 3, discs: 30, garden: 6, goblets: s.int('ng', 9, 17), antlers: s.int('na', 6, 9), beard: s.int('nb', 9, 15) }[habit] };
}

export function bracketCount(s: Draws) {
  const kind = s.pick('kind', ['shelf', 'tails', 'hoof', 'oyster', 'ear', 'tails'] as const);
  const [low, high] = { shelf: [3, 6], tails: [13, 24], hoof: [1, 3], oyster: [6, 11], ear: [8, 15] }[kind];
  return { kind, n: s.int('n', low, high) };
}

export function succulentCount(s: Draws) {
  const habit = s.pick('habit', ['stones', 'clubs', 'jaws', 'rosette', 'stones', 'tower'] as const);
  const [low, high] = { stones: [2, 8], clubs: [14, 34], jaws: [6, 10], rosette: [15, 26], tower: [14, 20] }[habit];
  return { habit, n: s.int('n', low, high) };
}

export function seedheadCount(s: Draws) {
  const habit = s.pick('habit', ['one', 'three', 'one', 'pair', 'bow'] as const);
  const bare = (habit === 'one' || habit === 'bow') && s.chance('bare', 0.4);
  return { habit, bare, n: habit === 'three' ? 3 : habit === 'pair' || bare ? 2 : 1 };
}

export function ghostCount(s: Draws) {
  const habit = s.pick('habit', ['pipes', 'lantern', 'threads', 'cones', 'star', 'spikes'] as const);
  const hosts = s.int('hosts', 1, 3);
  let threads = 0;
  for (let h = 0; h < hosts; h++) threads += s.int('strands', 2, 4, h);
  return { habit, hosts, n: { pipes: s.int('n', 4, 15), lantern: s.int('n', 1, 5), threads, cones: s.int('n', 3, 9), star: s.pick('lobes', [5, 5, 6, 8, 4]), spikes: s.int('n', 2, 6) }[habit] };
}

export function crystalCount(s: Draws) {
  const habit = s.pick('habit', ['blades', 'prisms', 'urchin', 'salt', 'frost', 'panes'] as const);
  const n = { blades: s.int('n', 8, 17), panes: s.int('n', 4, 8), prisms: s.int('n', 7, 24), urchin: s.int('heads', 1, 3), salt: s.int('n', 5, 11), frost: s.int('n', 3, 7) }[habit];
  return { habit, n };
}

export function crawlerCount(s: Draws) {
  const kind = s.pick('kind', ['velvet', 'plated', 'spined', 'woolly', 'velvet', 'frilled'] as const);
  return { kind, pairs: kind === 'spined' ? s.int('pairs', 7, 10) : s.int('pairs', 11, 20) };
}

export function walkerCount(s: Draws) {
  const kind = s.pick('kind', ['leaf', 'twig', 'moss', 'flower', 'seed', 'leaf'] as const);
  return { kind, legs: kind === 'seed' ? 8 : s.pick('legs', [6, 6, 8]) };
}

/** Numbered draws of the garden families (flora/garden.ts). */
export type Rand = (i: number, slot?: number) => number;
export function gardenRand(g: Genome): Rand {
  const key = (landKey(g) ^ 0x6a09e667) >>> 0;
  return (i, slot = 0) => unitAt(key, i, slot);
}
const pick = <T>(u: number, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(u * list.length))];

export function tuftCount(rand: Rand) {
  const habit = pick(rand(0, 210), ['clump', 'solo', 'meadow', 'steps', 'clump', 'twins', 'meadow'] as const);
  const seventh = rand(1, 60) < 0.5, meadow = 9 + Math.floor(rand(2, 210) * 6);
  // Long outer rays, short inner ones, low bent ones.
  const many = pick(rand(5, 210), [11, 16, 24, 24, 32]), few = pick(rand(6, 210), [0, 5, 9, 9]), bent = pick(rand(7, 210), [0, 3, 3, 6]);
  return { habit, seventh, meadow, many, few, bent, crowns: { clump: seventh ? 7 : 6, solo: 3, twins: 3, steps: 5, meadow }[habit], rays: many + few + bent };
}

export function mawCount(rand: Rand) {
  const habit = pick(rand(0, 220), ['bouquet', 'solo', 'choir', 'low', 'pair', 'bouquet', 'choir'] as const);
  const choir = 6 + Math.floor(rand(15, 220) * 3.99);
  return { habit, choir, lobes: pick(rand(3, 220), [8, 11, 16, 16, 22]), funnels: { bouquet: 4, solo: 1, choir, low: 3, pair: 2 }[habit] };
}

/** Stalks of a spore colony (creature/plans/sporangia.ts), one case on each. */
export function sporangiaCount(g: Genome, key: number) {
  const habit = pick(unitAt(key, 60, 0), ['colony', 'solo', 'crowd', 'nodding', 'fan', 'colony', 'squat'] as const), c = g.plan.count;
  const [low, more] = { colony: [5, 4.999], solo: [1, 2.999], crowd: [11, 3.999], nodding: [3, 3.999], fan: [5, 2.999], squat: [4, 4.999] }[habit];
  return { habit, stalks: low + Math.floor(c * more) };
}
