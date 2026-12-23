import { Group, type PerspectiveCamera } from 'three/webgpu';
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
  const group = new Group(), carpets = specs.map((spec, i) => sward({ ...(spec as Sward), key: 9510 + i, climb: true, light, moment, where: (x, z) => spec.where!(x, z) * free(x, z) }, () => -2.72, { top: height, access })).filter((c) => c.mesh.count);
  for (const c of carpets) group.add(c.mesh, c.lens);
  let tier: Tier | undefined;
  return {
    group,
    update(next: Tier, camera: PerspectiveCamera) {
      if (next !== tier) for (const c of carpets) c.density((tier = next));
      // How much of the height of the tank the picture holds.
      const zoom = (3 * camera.projectionMatrix.elements[5]) / max(0.5, camera.position.z);
      for (const c of carpets) c.focus(zoom, next);
    },
  };
}
