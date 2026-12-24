import { Group } from 'three/webgpu';
import type { Tier } from '../../render/pacer';
import { max, noise, step } from '../nature/field';
import type { Moment } from '../scapes/moment';
import { sward, type Sward } from '../scapes/sward';
import type { Lighting } from './flesh';

/** The small life on the rocks and the sand of Thalassa, between the great ones and under them. */
export function thicket(height: (x: number, z: number) => number, seats: { x: number; z: number; size: number }[], light: Lighting, moment: Moment) {
  // A hollow sees less of the lamp: how far the stone round it stands above it.
  const access = (x: number, y: number, z: number) => {
    let over = 0;
    for (let i = 0; i < 6; i++) over += max(0, height(x + 0.22 * Math.cos(i * 1.047), z + 0.22 * Math.sin(i * 1.047)) - y + 0.1);
    return Math.exp(-1.15 * over);
  };
  const free = (x: number, z: number) => seats.reduce((k, s) => k * step(0.09, 0.2, Math.hypot(x - s.x, z - s.z) / s.size), 1);
  const wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.9 + 17, z * 1.1), rock = (x: number, z: number) => step(-2.44, -2.32, height(x, z)), foot = (x: number, z: number) => (1 - rock(x, z)) * step(-2.52, -2.3, max(height(x + 0.3, z), height(x - 0.3, z), height(x, z - 0.4)));
  const specs: Partial<Sward>[] = [
    { habit: 'bract', count: 9000, where: (x, z) => rock(x, z) * (0.12 + 0.88 * step(0.42, 0.62, wide(x * 1.5, z * 1.5))), height: (x, z) => 0.075 + 0.06 * wide(x * 3, z * 3), width: 1.15, low: [0.02, 0.06, 0.09], high: [0.1, 0.62, 0.56], other: [0.5, 0.16, 0.6], patch: (x, z) => step(0.52, 0.66, wide(x * 1.3 + 9, z * 1.6)), glow: [0.03, 0.6, 0.55], day: 0.45, soft: 0.05 },
    { habit: 'lash', count: 9000, where: (x, z) => rock(x, z) * step(0.5, 0.68, wide(x * 1.4 + 31, z * 1.7)), height: (x, z) => 0.16 + 0.16 * wide(x * 2.4, z * 2), width: 0.1, low: [0.02, 0.07, 0.1], high: [0.12, 0.6, 0.72], other: [0.78, 0.36, 0.62], patch: (x) => step(0.5, 0.7, wide(x * 1.8 + 4, 7)), glow: [0.12, 1.1, 1.25], day: 0.55, soft: 0.8, lean: 0.5 },
    { habit: 'bead', count: 5200, where: (x, z) => rock(x, z) * step(0.665, 0.78, wide(x * 1.9 + 53, z * 2.1)), height: () => 0.1, width: 0.5, low: [0.12, 0.07, 0.02], high: [0.95, 0.62, 0.14], glow: [1.0, 0.52, 0.06], day: 0.5, soft: 0.15 },
    { habit: 'star', count: 5200, where: (x, z) => (0.8 * foot(x, z) + rock(x, z) * step(0.6, 0.7, wide(x * 1.6 + 71, z * 1.9))) * step(0.36, 0.6, wide(x * 1.3 + 2, z)), height: (x) => 0.12 + 0.08 * wide(x * 3, 3), width: 0.7, low: [0.08, 0.03, 0.1], high: [0.85, 0.3, 0.55], other: [0.95, 0.8, 0.85], patch: (x) => step(0.4, 0.6, wide(x * 2.6, 5)), glow: [0.9, 0.2, 0.55], day: 0.35, soft: 0.3, opens: true },
    { habit: 'plume', count: 900, where: (x, z) => rock(x, z) * step(0.1, -0.7, z) * step(0.45, 0.6, wide(x * 1.6 + 88, z * 1.4)), height: (x) => 0.34 + 0.3 * wide(x * 2, 8), width: 0.32, low: [0.03, 0.04, 0.12], high: [0.32, 0.3, 0.78], glow: [0.3, 0.35, 1.3], day: 0.4, soft: 0.8, lean: 0.55 },
    { habit: 'globe', count: 210, where: (x, z) => (1 - rock(x, z)) * step(0.55, 0.7, wide(x * 1.2 + 13, z * 1.5)), height: (x) => 0.2 + 0.2 * wide(x * 3, 2), width: 0.36, low: [0.04, 0.06, 0.12], high: [0.4, 0.62, 0.95], glow: [0.2, 0.9, 1.4], day: 0.5, soft: 0.6, lean: 0.35 },
  ];
  return meadow(specs, light, moment, 9510, (x, z) => free(x, z), () => -2.72, { top: height, access });
}

/** The floor of the drum. The great bells began here: a goblet the size of a pea, a bell still on its thread, and one day it lets go.
 * It crowds in the two lit corners, in the colour of the lamp that stands there, and leaves the middle to the dark. */
export function nursery(light: Lighting, moment: Moment) {
  const wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.9 + 43, z * 1.2 + 5);
  const isle = (x: number, z: number, u: number, v: number, r: number) => step(1.15, 0.55, Math.hypot(x - u, (z - v) * 1.35) / r + 0.55 * noise(x * 1.5 + u, z * 1.9));
  const crowd = (x: number, z: number) => max(step(-2.7, -4.7, x + 0.5 * z + 1.1 * noise(z * 0.9, 3)), step(3.0, 4.9, x - 0.45 * z - 1.1 * noise(z * 0.9, 8)), isle(x, z, -1.9, -1.1, 1.0), isle(x, z, 2.35, -1.5, 1.05));
  const core = (x: number, z: number) => step(0.45, 0.95, crowd(x, z));
  const specs: Partial<Sward>[] = [
    { habit: 'cup', count: 17000, where: (x, z) => crowd(x, z) * (0.3 + 0.7 * step(0.3, 0.55, wide(x * 1.7, z * 1.6))), height: (x, z) => 0.075 + 0.1 * core(x, z) * wide(x * 2.3, z * 2), width: 0.62, low: [0.02, 0.035, 0.08], high: [0.17, 0.24, 0.38], other: [0.36, 0.14, 0.27], patch: (x, z) => step(0.55, 0.72, wide(x * 1.6 + 9, z * 1.8)), glow: [0.05, 0.42, 0.8], day: 0.4, soft: 0.25, lean: 0.35 },
    { habit: 'parasol', count: 620, where: (x, z) => core(x, z) * step(0.4, 0.62, wide(x * 2 + 21, z * 1.9)), height: (x, z) => 0.26 + 0.42 * wide(x * 3.1, z * 2.7), width: 0.27, low: [0.03, 0.05, 0.1], high: [0.62, 0.7, 0.86], other: [0.85, 0.42, 0.56], patch: (x) => step(0.4, 0.6, wide(x * 2.4 + 2, 3)), glow: [0.12, 0.62, 1.15], day: 0.5, soft: 0.7, lean: 0.35 },
    { habit: 'lash', count: 2600, where: (x, z) => crowd(x, z) * step(0.55, 0.4, wide(x * 1.7, z * 1.6)), height: (x, z) => 0.2 + 0.24 * wide(x * 2.6 + 4, z * 2), width: 0.09, low: [0.02, 0.04, 0.08], high: [0.4, 0.62, 0.85], glow: [0.16, 0.9, 1.5], day: 0.45, soft: 0.8, lean: 0.55 },
    { habit: 'globe', count: 54, where: (x, z) => core(x, z) * step(0.1, -0.9, z), height: (x) => 0.55 + 0.45 * wide(x * 3, 2), width: 0.26, low: [0.04, 0.06, 0.12], high: [0.3, 0.42, 0.62], glow: [0.2, 0.9, 1.5], day: 0.6, soft: 0.6, lean: 0.25 },
  ];
  return { ...meadow(specs, light, moment, 9560, () => 1, () => -2.7, { top: () => -3, access: () => 1 }), crowd: core };
}

function meadow(specs: Partial<Sward>[], light: Lighting, moment: Moment, key: number, free: (x: number, z: number) => number, bed: (x: number, z: number) => number, relief: Parameters<typeof sward>[2]) {
  const group = new Group(), carpets = specs.map((spec, i) => sward({ ...(spec as Sward), key: key + i, climb: true, light, moment, where: (x, z) => spec.where!(x, z) * free(x, z) }, bed, relief)).filter((c) => c.mesh.count);
  for (const c of carpets) group.add(c.mesh, c.lens);
  let tier: Tier | undefined;
  return {
    group,
    update(next: Tier, close: number) {
      if (next !== tier) for (const c of carpets) c.density((tier = next));
      for (const c of carpets) c.focus(close, next);
    },
  };
}
