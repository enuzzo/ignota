import { Group } from 'three/webgpu';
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
  const relief = new Relief(), bed = slope(layout), group = new Group();
  const stones = layout === 'sanzon' ? sanzon(bed,relief) : rockery(layout,bed,relief);
  const hard = [stones.geometry], leaves = [];
  if (layout === 'ryuboku') {
    const wood = driftwood(relief), vegetation = bank(bed);
    hard.push(wood.geometry);
    leaves.push(vegetation.geometry);
    group.add(wood, vegetation);
  }
  if(layout !== 'sanzon') group.add(...bryophytes(stones.geometry, hard[1]));
  const gap = skylight(hard,leaves);
  const plants = meadow(layout,bed,relief);
  group.add(ground(layout,bed,relief), stones, plants.group);
  const terrain = (x: number,z: number) => Math.max(bed(x,z),relief.top(x,z));
  return { group, terrain, gap, bed, front: relief.front(), quality: plants.quality, focus: plants.focus };
}
