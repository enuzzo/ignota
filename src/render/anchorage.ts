import type { Creature } from '../creature/creature';
import type { Hold } from '../creature/holdfast';
import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import type { Tier } from './pacer';
import { warm } from './pipeline';
import { coverShadow, scene } from './stage';
import type { Rock } from './reefRock';
import { water } from './water';

/**
 * Keeps the rock of the animal on the stage, if it holds on to any. The rock is drawn while the animal is
 * already there, its shaders are built out of the way, and it comes up out of the colour of the water.
 */
const SIDES: Record<Tier, number> = { high: 192, medium: 144, low: 104 };
let now: { hold: Hold; tier: Tier } | null = null, rock: Rock | null = null, here = 0, turn = 0;
let arrival: { value: number } | null = null;

/** Who holds on and how it stands: a file of its own, asked for while the renderer starts, so that it is there for the first animal. */
let table: typeof import('../creature/holdfast') | null = null;
export const charted = import('../creature/holdfast').then((m) => { table = m; }, (error) => console.warn('No rock:', error));
export const settle = (genome: Genome, creature: Creature): Hold | null => table?.settle(genome, creature) ?? null;

function clear() {
  if (!rock) return;
  scene.remove(rock.mesh);
  rock.dispose();
  rock = null;
}

/** The place of this animal instead of the last one's. Resolves when it can be drawn; without its files the animal stands alone. */
export const moor = (hold: Hold | null, tier: Tier, creature: Creature) => pour(hold, tier, creature).catch((error) => console.warn('No rock:', error));
async function pour(hold: Hold | null, tier: Tier, creature: Creature): Promise<void> {
  if (hold && now?.hold === hold && now.tier === tier) return;
  const same = now?.hold === hold, mine = ++turn;
  now = hold && { hold, tier };
  coverShadow(hold ? 1.5 : undefined);
  water.hush.value = hold ? 1 : 0;
  if (!same) clear();
  if (!hold) return;
  const { pourRock, wearPlace, arrival: shown } = await import('./reefRock');
  const next = await pourRock(hold, creature, SIDES[tier]);
  if (mine !== turn) { next.dispose(); return; }
  arrival = shown;
  wearPlace(hold, (i) => unitAt(hold.order.key, 0x401d, i));
  if (!same) here = shown.value = 0;
  await warm(next.mesh);
  if (mine !== turn) { next.dispose(); return; }
  clear();
  rock = next;
  scene.add(rock.mesh);
  if (rock.feet) creature.space.add(rock.feet);
}

/** `dt` seconds of its arrival; a whole second for a first picture, which has it from the start. */
export function surface(dt: number) {
  if (!rock || !arrival || here >= 1) return;
  here = Math.min(1, here + dt / 0.7);
  arrival.value = here * here * (3 - 2 * here);
}
