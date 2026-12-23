import { night } from './nocturne';
import { lumina } from './lumina';
import { thalli } from './thalli';
import { Group, type Vector3 } from 'three/webgpu';
import type { Tier } from '../../render/pacer';
import type { Fresh } from '../catalog';
import { Relief } from './field';
import { ground, slope } from './ground';
import { meadow } from './meadow';
import { rockery } from './stone';
import { sanzon } from './hakkai';
import { bryophytes } from './moss';
import { bank } from './fronds';
import { skylight } from './canopy';
import { driftwood } from './wood';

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
      vegetation = bank(bed);
    hard.push(wood.geometry);
    leaves.push(vegetation.geometry);
    wood.name = 'wood';
    group.add(wood, vegetation);
  }
  const moss = layout === 'sanzon' ? undefined : bryophytes(stones.geometry, relief, hard[1]);
  if (moss) group.add(...moss.meshes);
  const gap = skylight(hard, leaves);
  const plants = meadow(layout, bed, relief);
  plants.group.name = 'plants';
  const sediment = ground(layout, bed, relief);
  group.add(sediment.mesh, stones, plants.group);
  const terrain = (x: number, z: number) => Math.max(bed(x, z), relief.top(x, z));
  if (night) group.add(thalli(layout, terrain), lumina(layout, terrain));
  const edge = relief.front();
  function front(x: number, y: number) {
    // Include the skimmer, return bell and intake in the upstream test.
    const hard = edge(x, y);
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
    quality: plants.quality,
    focus(zoom: number, tier: Tier, eye?: Vector3) {
      plants.focus(zoom, tier, eye);
      for (const l of moss?.layers ?? []) l.focus(zoom, tier, eye);
    },
  };
}
