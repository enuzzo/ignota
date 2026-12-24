// Whom a fish of a school minds. The tanks (stream.ts) and the page that explains them (story/)
// read the same few lines.
const { abs, max, tanh } = Math;

/** Every fish follows two others: the one it sees best, and less the next. */
export const HEEDS = [0.8, 0.45] as const;
/** How far it can see its own kind, in its lengths. */
export const SIGHT = 5.2;

/**
 * How strongly a fish heading (hx, hz) is struck by another at (x, z) from it, `d` away: by its size
 * on the eye, more ahead than behind, more from the side than from the tail. 0 where it cannot see.
 */
export function regard(x: number, z: number, d: number, hx: number, hz: number, other: { hx: number; hz: number; length: number }, same: boolean): number {
  const gaze = (x * hx + z * hz) / (d + 0.0001);
  if (gaze < -0.969) return 0;
  const aspect = abs(x * other.hx + z * other.hz) / (d + 0.0001);
  const weight = (1 - 0.55 * aspect) * (1 + 0.66 * gaze) * (same ? 1.54 : 0.8);
  return weight * other.length ** 2 / (d * d + 0.047);
}
/** How much of the other's course it takes: `ahead` 1 in front, -1 behind. */
export const copies = (weight: number, heed: number, order: number, ahead: number) => weight * (heed + 0.5 * order) * (0.55 + 0.45 * ahead);
/** How hard it closes up, once further off than the two are long. */
export const closes = (weight: number, heed: number, length: number, gap: number, near: number) => weight * (0.12 + 0.5 * heed) * 0.3 * length * tanh(max(0, gap - 1.35 * near) * 2.4);
