import { BufferAttribute, BufferGeometry } from 'three/webgpu';
import type { CoverKind } from '../genome/genome';

/**
 * Unit shapes of the coat's elements: y runs 0..1 from root to tip, the cross-section is in
 * x and z with radius 1 at its widest. The vertex shader scales, places and bends them
 * (motion/sway.ts), so one small mesh serves thousands of instances.
 */

interface Profile {
  /** Radius at height t (0..1), 1 at the widest. */
  radius(t: number): number;
  /** Squash of the cross-section along z (1 = round). */
  flat: number;
}

const PROFILES: Record<CoverKind | 'down', Profile> = {
  // A tapering arm with a rounded tip.
  tentacle: { radius: (t) => (1 - 0.72 * t ** 1.3) * Math.min(1, Math.sqrt(Math.max(0, 1 - t) * 14)), flat: 1 },
  // A thin stalk carrying a swollen head.
  club: {
    radius: (t) => {
      const stalk = 0.42 - 0.12 * t;
      const head = Math.exp(-(((t - 0.84) / 0.12) ** 2));
      return (stalk + head * 0.62) * Math.min(1, Math.sqrt(Math.max(0, 1 - t) * 22));
    },
    flat: 1,
  },
  // A hair.
  cilia: { radius: (t) => (1 - t) ** 0.8, flat: 1 },
  // A leaf: narrow at the root, wide in the middle, pointed, and flat.
  frond: { radius: (t) => Math.sin(Math.min(1, t * 1.08) * Math.PI) ** 0.75 * 2.4 * (1 - 0.4 * t) + 0.25 * (1 - t), flat: 0.22 },
  // The understory: a short rounded bud.
  down: { radius: (t) => Math.sqrt(Math.max(0, 1 - t * t)), flat: 1 },
};

export function elementGeometry(kind: CoverKind | 'down', sides: number, rows: number): BufferGeometry {
  const profile = PROFILES[kind];
  const count = (rows + 1) * (sides + 1);
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  let v = 0;
  for (let i = 0; i <= rows; i++) {
    // Rows gather towards the tip, where shapes round off.
    const t = 1 - (1 - i / rows) ** 1.35;
    const r = profile.radius(t);
    const slope = (profile.radius(Math.min(t + 0.01, 1)) - profile.radius(Math.max(t - 0.01, 0))) / 0.02;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      position.set([cx * r, t, cz * r * profile.flat], v * 3);
      // Normal of a surface of revolution; the slope is in radii per length, so it is damped
      // by a typical slenderness to stay sensible once the element is stretched.
      const ny = -slope * 0.08;
      const nx = cx * profile.flat, nz = cz;
      const len = Math.hypot(nx, ny, nz) || 1;
      normal.set([nx / len, ny / len, nz / len], v * 3);
      v++;
    }
  }
  const index: number[] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    index.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}
