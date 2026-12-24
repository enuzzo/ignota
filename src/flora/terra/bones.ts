import { Vector3 } from 'three/webgpu';
import { boneRows } from './living';

/**
 * How the land animals move. A bone is a rigid frame: it takes what was woven round `rest` to
 * `at`, turned to (x, y, z). Vertices between two bones blend, so a leg woven from hip to foot
 * stretches between a body that moves and a foot that stands.
 */
export function bone(i: number, at: Vector3, x: Vector3, y: Vector3, z: Vector3, rest: Vector3) {
  const o = i * 3;
  boneRows[o].set(x.x, y.x, z.x, at.x - (x.x * rest.x + y.x * rest.y + z.x * rest.z));
  boneRows[o + 1].set(x.y, y.y, z.y, at.y - (x.y * rest.x + y.y * rest.y + z.y * rest.z));
  boneRows[o + 2].set(x.z, y.z, z.z, at.z - (x.z * rest.x + y.z * rest.y + z.z * rest.z));
}

/** A closed path on the ground, walked by length. */
export class Rail {
  readonly length: number;
  private points: Vector3[] = [];
  private lengths: number[] = [0];
  constructor(at: (angle: number) => Vector3, private n = 512) {
    for (let i = 0; i <= n; i++) {
      this.points.push(at((i / n) * Math.PI * 2));
      if (i) this.lengths.push(this.lengths[i - 1] + this.points[i].distanceTo(this.points[i - 1]));
    }
    this.length = this.lengths[n];
  }

  /** The place at length s, and the unit tangent there. */
  at(s: number, out: Vector3, tangent: Vector3) {
    const L = this.length, q = ((s % L) + L) % L;
    let a = 0, b = this.n;
    while (b - a > 1) { const m = (a + b) >> 1; if (this.lengths[m] <= q) a = m; else b = m; }
    const p = this.points, k = (q - this.lengths[a]) / (this.lengths[b] - this.lengths[a]);
    out.copy(p[a]).lerp(p[b], k);
    // Tangents blend between the ends of the piece, so nothing jumps.
    const n = this.n, dx = (i: number, axis: 'x' | 'z') => p[i >= n ? i - n + 1 : i + 1][axis] - p[i <= 0 ? n - 1 : i - 1][axis];
    tangent.set(dx(a, 'x') * (1 - k) + dx(b, 'x') * k, 0, dx(a, 'z') * (1 - k) + dx(b, 'z') * k).normalize();
  }

  /** Places along the path, close enough to keep clear of it. */
  places(): Vector3[] { return this.points.filter((_, i) => i % 8 === 0).map((p) => p.clone()); }

  outline(rise: number, wide: number): Vector3[] {
    const out: Vector3[] = [];
    for (let i = 0; i < this.n; i += 16) { const p = this.points[i], k = 1 + wide / Math.max(p.length(), 0.01); out.push(new Vector3(p.x * k, 0, p.z * k), new Vector3(p.x * k, rise, p.z * k)); }
    return out;
  }
}

/**
 * The tempo of a small animal: it goes, slows, stops to feel about, goes on. Returns the speed
 * share 0..1 for time t; `rest` is the share of time spent still.
 */
export function tempo(t: number, salt: number, rest: number): number {
  const w = 0.5 + 0.5 * (0.6 * Math.sin(t * 0.37 + salt) + 0.4 * Math.sin(t * 0.83 + salt * 2.3));
  const k = Math.min(1, Math.max(0, (w - rest + 0.12) / 0.24));
  return k * k * (3 - 2 * k);
}

/** Middle joint of a two-part leg from hip to foot, bent towards `up`. */
export function knee(hip: Vector3, foot: Vector3, a: number, b: number, up: Vector3, out: Vector3) {
  const d = out.subVectors(foot, hip), l = Math.min(d.length(), (a + b) * 0.999);
  d.normalize();
  const along = (a * a - b * b + l * l) / (2 * l), rise = Math.sqrt(Math.max(0, a * a - along * along));
  const u = up.clone().addScaledVector(d, -up.dot(d)).normalize();
  return out.multiplyScalar(along).add(hip).addScaledVector(u, rise);
}
