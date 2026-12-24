import type { Creature } from '../creature/creature';
import type { Hold } from '../creature/holdfast';
import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import type { Slices } from '../slices';
import type { Tier } from './pacer';
import { warm } from './pipeline';
import { coverShadow, scene } from './stage';
import type { Rock } from './reefRock';
import { site } from './water';

/**
 * Keeps the rock of the animal on the stage, if it holds on to any. Behind the animal on the screen the next one gets
 * its rock before it is seen (understudy.ts), and the two come together. The first of a visit, and a change of quality,
 * have theirs drawn while the animal is already there: it comes up out of the colour of the water.
 */
const SIDES: Record<Tier, number> = { high: 192, medium: 144, low: 104 };
/** Encrusting sponges: orange, sulphur, red, violet grey, cream. */
const SPONGES = [[0.44, 0.15, 0.035], [0.46, 0.31, 0.06], [0.3, 0.035, 0.03], [0.17, 0.12, 0.24], [0.42, 0.33, 0.2]];
/** Beds: shell sand, grey silt, coral sand, dark volcanic grit. */
const SANDS = [[0.4, 0.34, 0.26], [0.25, 0.235, 0.2], [0.46, 0.41, 0.34], [0.16, 0.145, 0.13]];
let now: { hold: Hold; tier: Tier } | null = null, rock: Rock | null = null, here = 1, turn = 0;
let arrival: { value: number } | null = null;

/** Who holds on and how it stands: a file of its own, asked for while the renderer starts, so that it is there for the first animal. */
let table: typeof import('../creature/holdfast') | null = null;
export const charted = import('../creature/holdfast').then((m) => { table = m; }, (error) => console.warn('No rock:', error));

/**
 * Where this creature holds on, if it does, and all that its place writes in the shaders: part of the build, so it is
 * done in the dress of the one being made (creature/wardrobe.ts). `free`: on land, or cut out of its picture.
 */
export function* settle(genome: Genome, creature: Creature, free: boolean): Slices<Hold | null> {
  const hold = free || !table ? null : yield* table.settle(genome, creature);
  site.hush.value = hold ? 1 : 0;
  if (!hold) return null;
  const pick = (from: number[][], slot: number) => from[Math.floor(unitAt(hold.order.key, 0x401d, slot) * from.length)];
  site.foot.value.copy(hold.at);
  site.reach.value = hold.reach;
  site.sponge.value.fromArray(pick(SPONGES, 20));
  site.sand.value.fromArray(pick(SANDS, 21));
  return hold;
}

/** The rock for it, to be drawn in slices once its form has come back from the worker. */
export async function quarry(hold: Hold, creature: Creature, tier: Tier): Promise<Slices<Rock>> {
  const { orderRock } = await import('./reefRock');
  return orderRock(hold, creature, SIDES[tier]);
}

function clear() {
  if (!rock) return;
  scene.remove(rock.mesh);
  rock.dispose();
  rock = null;
}

function stand(next: Rock, creature: Creature) {
  clear();
  rock = next;
  scene.add(rock.mesh);
  if (rock.feet) creature.space.add(rock.feet);
}

/** The place of this animal instead of the last one's: `ready` if it was drawn behind the last one. Resolves when it can be seen; without its files the animal stands alone. */
export const moor = (hold: Hold | null, tier: Tier, creature: Creature | null, ready?: Rock) => pour(hold, tier, creature, ready).catch((error) => console.warn('No rock:', error));
async function pour(hold: Hold | null, tier: Tier, creature: Creature | null, ready?: Rock): Promise<void> {
  if (hold && now?.hold === hold && now.tier === tier) return;
  const same = now?.hold === hold, mine = ++turn;
  now = hold && { hold, tier };
  coverShadow(hold ? 1.5 : undefined);
  if (!same) clear();
  if (!hold || !creature) return;
  if (ready) {
    stand(ready, creature);
    here = 1;
    if (arrival) arrival.value = 1;
    // The quality changed while it was made.
    if (ready.sides === SIDES[tier]) return;
  }
  const work = await quarry(hold, creature, tier);
  arrival = (await import('./reefRock')).arrival;
  for (let from = performance.now(), slice = work.next(); ; slice = work.next()) {
    if (slice.done) {
      const next = slice.value;
      if (mine === turn) {
        if (!rock) here = arrival.value = 0;
        await warm(next.mesh);
      }
      if (mine !== turn) next.dispose();
      else stand(next, creature);
      return;
    }
    if (performance.now() - from < 4) continue;
    await new Promise((go) => setTimeout(go, 0));
    if (mine !== turn) return;
    from = performance.now();
  }
}

/** `dt` seconds of its arrival; a whole second for a first picture, which has it from the start. */
export function surface(dt: number) {
  if (!rock || !arrival || here >= 1) return;
  here = Math.min(1, here + dt / 0.7);
  arrival.value = here * here * (3 - 2 * here);
}
