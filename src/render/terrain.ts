import { shared } from '../creature/wardrobe';

/**
 * The shape of the dry desert floor, one height function shared by the ground's geometry and by
 * everything laid on it (stones, grit, clods), so nothing floats and nothing is swallowed.
 *
 * Built from what a macro lens sees on real dry ground (and in the owner's references): the
 * floor is never a plane. Slow swells, lumps and clods of crusted silt
 * heaped in places, soft hollows where wind scoured it, and fine crumbs. Round the
 * plant's foot the floor settles a hair lower, so the leaves of its rosette start on top of it.
 *
 * Sizes are in world units, against a plant about 0.6 units tall standing at the origin.
 */

function hash2(x: number, y: number, k: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(k, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 100000) / 100000;
}

function vnoise(x: number, y: number, k: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, k), b = hash2(xi + 1, yi, k), c = hash2(xi, yi + 1, k), d = hash2(xi + 1, yi + 1, k);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, k: number, octaves = 4): number {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < octaves; o++) { sum += amp * vnoise(x * f, y * f, k + o * 17); norm += amp; amp *= 0.5; f *= 2.03; }
  return sum / norm;
}

/**
 * Lumps: each cell of a jittered grid holds one rounded lump of its own size, 0 between them,
 * up to 1 on a big lump's crown. The lumps are domes (a smooth cap), not cones.
 */
function lumps(x: number, y: number, k: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  let best = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j;
      const px = cx + 0.15 + 0.7 * hash2(cx, cy, k), py = cy + 0.15 + 0.7 * hash2(cx, cy, k + 1);
      const size = 0.35 + 0.5 * hash2(cx, cy, k + 2);
      // Elongated a little, each its own way.
      const a = hash2(cx, cy, k + 3) * Math.PI;
      const dx = x - px, dy = y - py;
      const u = (dx * Math.cos(a) + dy * Math.sin(a)) / 1.3, v = -dx * Math.sin(a) + dy * Math.cos(a);
      const d2 = (u * u + v * v) / (size * size);
      if (d2 < 1) best = Math.max(best, Math.sqrt(1 - d2) * size);
    }
  }
  return best;
}

const smooth = (a: number, b: number, t: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

const scour = (x: number, z: number) => smooth(0.55, 0.78, fbm(x * 2.6 - 4.4, z * 2.6 + 8.2, 7, 3));

/** Select the high shoulder of a depression without resampling the full bed. */
export function hollowRim(x: number, z: number): number {
  const depth = scour(x, z);
  return depth * (1 - depth) ** 3;
}

function raw(x: number, z: number): number {
  // Slow swells, about 0.04 either way over half a unit.
  const swell = (fbm(x * 1.4, z * 1.4, 3) - 0.5) * 0.08;
  // Clods of crusted silt, 0.03 to 0.08 across, heaped in patches (where a slow mask allows).
  const heap = smooth(0.38, 0.62, fbm(x * 2.2 + 7.1, z * 2.2 - 3.3, 5, 3));
  const clods = lumps(x * 11, z * 11, 11) * 0.03 * (0.15 + 0.85 * heap);
  // Smaller crumbs everywhere, under 0.01.
  const crumbs = lumps(x * 45, z * 45, 23) * 0.004;
  // Scoured hollows: soft dips where the wind took the silt.
  const hollow = -0.04 * scour(x, z);
  return swell + clods + crumbs + hollow;
}

const origin = raw(0, 0);

/** Height of the desert floor at (x, z), world units, 0 at the plant's foot. */
export function crustRelief(x: number, z: number): number {
  const r = Math.hypot(x, z);
  // Right at the foot the floor settles to a hair under 0, so the rosette's leaves start on it,
  // and comes back to its own shape by 0.18.
  const settle = smooth(0.06, 0.18, r);
  return (raw(x, z) - origin) * settle - 0.003 * (1 - settle);
}

/**
 * The moss floor's cushions, shared by the bed's mesh and by all that grows on it: pillows with
 * creases between them. Low under the subject, where feet and fallen leaves lie, and rounder
 * the further out. The carpet sets the numbers before the ground is built.
 */
export const cushions = shared({ on: false, x: 0, z: 0, turn: 0, salt: 0, reach: 1.9, height: 0.05 });

/** A specimen on land stands a little turned to the lens, and its garden with it (radians about the vertical). */
export const LAND_TURN = 0.5;

/** A place of the set, in the frame of the carpet that lies there. */
export function onCarpet(x: number, z: number): [number, number] {
  const c = Math.cos(cushions.turn), s = Math.sin(cushions.turn);
  return [c * x - s * z + cushions.x, s * x + c * z + cushions.z];
}

/** Fullness of the moss at a place of the carpet: 0 bare to 1. */
export function cushion(x: number, z: number): number {
  const f = (0.05 / cushions.height) ** 0.6, k = cushions.salt;
  const u = x * f, v = z * f;
  const a = vnoise(u * 2.7 + k, v * 2.7 - k, 11) * 0.68 + vnoise(u * 6.1, v * 6.1 + k, 12) * 0.32;
  return Math.min(1, Math.max(0, (a - 0.3) * 2.3 + (vnoise(u * 17, v * 17, 13) - 0.5) * 0.3));
}

/** Height of the cushions there, in the carpet's own frame. */
export function cushionRise(x: number, z: number): number {
  const far = smooth(0.4, 1.05, Math.hypot(x, z) / cushions.reach);
  const full = cushion(x, z);
  return cushions.height * (0.25 + 2.1 * far) * Math.sqrt(smooth(0.12, 0.95, full)) + cushions.height * 2.2 * far * (fbm(x * 0.8, z * 0.8, 29, 2) - 0.45);
}
