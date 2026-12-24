import { night } from './nocturne';
import { lumina } from './lumina';
import { evening } from './nightfall';
import { thalli } from './thalli';
import { Group, type Vector3 } from 'three/webgpu';
import type { Tier } from '../../render/pacer';
import type { Fresh } from '../catalog';
import { Relief, hill, max, noise, step } from './field';
import { eddy, ground, slope, type Floor } from './ground';
import { meadow, type Lawn } from './meadow';
import { seam } from '../scapes/joints';
import { rockery, type Bed } from './stone';
import { sanzon } from './hakkai';
import { bryophytes } from './moss';
import { bank as herbage } from './fronds';
import { skylight } from './canopy';
import { driftwood } from './wood';

const bank: Floor = { edge: eddy, tint: [0.3, 0.31, 0.29] };
/** The lawn round a triad: long in the lee, grazed short on the crowns and in front, worn through where the water turns. */
function lea(bed: Bed, relief: Relief): Lawn {
  const foot = seam(bed, relief, 0.34);
  return {
    grass: (x, z) => step(-0.04, 0.2, eddy(x, z)) * (1 - 0.55 * foot(x, z) * step(-0.3, 0.3, z)),
    length: (x, z) => 0.62 + 0.55 * step(-0.35, 0.5, noise(x * 1.1 + 7, z * 1.3)) + 0.75 * foot(x, z) * step(0.35, -0.3, z) + 0.6 * hill(x, z, -1.75, 0.3, 0.8, 0.9) + 0.35 * step(-0.7, -1.9, z) - 0.25 * step(0.5, 0.1, eddy(x, z)),
    tall: (x, z) => max(0.62 * hill(x, z, 4.15, -2, 1.2, 1.2), 0.46 * hill(x, z, 0.75, -2.05, 0.85, 1), 0.2 * hill(x, z, 2.4, -2.2, 1.6, 0.8), 0.24 * hill(x, z, -5.2, -2.1, 1.3, 0.9)),
  };
}

export function garden(layout: Fresh) {
  const relief = new Relief(),
    bed = slope(layout),
    group = new Group();
  const stones = layout === 'sanzon' ? sanzon(bed, relief) : rockery(layout, bed, relief);
  // The names say what a tank is made of (tools/wall.mjs reads them).
  stones.name = 'stone';
  const hard = [stones.geometry],
    leaves = [];
  if (layout === 'ryuboku') {
    const wood = driftwood(relief),
      vegetation = herbage(bed);
    hard.push(wood.geometry);
    leaves.push(vegetation.geometry);
    wood.name = 'wood';
    group.add(wood, vegetation);
  }
  const moss = layout === 'sanzon' ? undefined : bryophytes(stones.geometry, relief, hard[1]);
  if (moss) group.add(...moss.meshes);
  const gap = skylight(hard, leaves);
  const triad = layout === 'sanzon' && !night;
  const plants = meadow(layout, bed, relief, triad ? lea(bed, relief) : undefined);
  plants.group.name = 'plants';
  const sediment = ground(layout, bed, relief, triad ? bank : undefined);
  group.add(sediment.mesh, stones, plants.group);
  const terrain = (x: number, z: number) => Math.max(bed(x, z), relief.top(x, z));
  if (night) group.add(thalli(layout, terrain), lumina(layout, terrain));
  const edge = relief.front(), heart = night ? evening()?.hearth?.at : undefined;
  function front(x: number, y: number) {
    let hard = edge(x, y);
    // Nobody swims through the lantern. Its flesh reaches about half a unit from its light, a little more below.
    if (heart) { const d = ((x - heart[0]) / 0.68) ** 2 + ((y - heart[1]) / 0.8) ** 2; if (d < 1) hard = Math.max(hard, heart[2] + 0.72 * Math.sqrt(1 - d)); }
    // Include the skimmer, return bell and intake in the upstream test.
    if (x > 4.94 && y > 1.119) return Math.max(hard, -1.551);
    if (x < -4.438 && y > 1.786) return Math.max(hard, -1.104);
    if (x < -5.19 && y > -0.19) return Math.max(hard, -1.76);
    return hard;
  }
  return {
    group,
    terrain,
    gap,
    bed,
    floor: sediment.surface,
    rock: stones.geometry,
    front,
    quality(tier: Tier) {
      plants.quality(tier);
      for (const l of moss?.layers ?? []) l.density(tier);
    },
    focus(zoom: number, tier: Tier, eye?: Vector3) {
      plants.focus(zoom, tier, eye);
      for (const l of moss?.layers ?? []) l.focus(zoom, tier, eye);
    },
  };
}
