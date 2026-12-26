import { Vector3, type BufferGeometry } from 'three/webgpu';
import { PI, abs, cos, floor, max, min, sin, sqrt } from '../nature/field';

const CELL = 0.09, id = (i: number, j: number) => (i + 512) * 1024 + j + 512;

/** Faces sorted by where they lie across one direction, so that a line along it meets only the few in its way. */
class Sheaf {
  readonly u = new Vector3();
  readonly v = new Vector3();
  private readonly cells = new Map<number, number[]>();

  constructor(private readonly solids: BufferGeometry[], readonly up: Vector3, readonly about?: Vector3, reach = 0) {
    this.u.set(0.31, 0.17, 1).cross(up).normalize();
    this.v.crossVectors(up, this.u);
    const { u, v } = this;
    solids.forEach((geo, g) => {
      const p = geo.attributes.position.array as Float32Array, ids = geo.index!.array;
      for (let k = 0; k < ids.length; k += 3) {
        const a = ids[k] * 3, b = ids[k + 1] * 3, c = ids[k + 2] * 3;
        if (about && (abs(p[a] - about.x) > reach || abs(p[a + 1] - about.y) > reach || abs(p[a + 2] - about.z) > reach)) continue;
        const ua = p[a] * u.x + p[a + 1] * u.y + p[a + 2] * u.z, ub = p[b] * u.x + p[b + 1] * u.y + p[b + 2] * u.z, uc = p[c] * u.x + p[c + 1] * u.y + p[c + 2] * u.z;
        const va = p[a] * v.x + p[a + 1] * v.y + p[a + 2] * v.z, vb = p[b] * v.x + p[b + 1] * v.y + p[b + 2] * v.z, vc = p[c] * v.x + p[c + 1] * v.y + p[c + 2] * v.z;
        for (let i = floor(min(ua, ub, uc) / CELL); i <= floor(max(ua, ub, uc) / CELL); i++) for (let j = floor(min(va, vb, vc) / CELL); j <= floor(max(va, vb, vc) / CELL); j++) {
          const cell = this.cells.get(id(i, j));
          cell ? cell.push(g, k) : this.cells.set(id(i, j), [g, k]);
        }
      }
    });
  }

  /** How far a line from `o` runs before it meets a face, along the direction or against it. */
  along(o: Vector3, against: boolean, far: number) {
    const cell = this.cells.get(id(floor(o.dot(this.u) / CELL), floor(o.dot(this.v) / CELL)));
    if (!cell) return far;
    const s = against ? -1 : 1, dx = s * this.up.x, dy = s * this.up.y, dz = s * this.up.z;
    let best = far;
    for (let i = 0; i < cell.length; i += 2) {
      const geo = this.solids[cell[i]], v = geo.attributes.position.array, ids = geo.index!.array, a = ids[cell[i + 1]] * 3, b = ids[cell[i + 1] + 1] * 3, c = ids[cell[i + 1] + 2] * 3;
      const ex = v[b] - v[a], ey = v[b + 1] - v[a + 1], ez = v[b + 2] - v[a + 2], gx = v[c] - v[a], gy = v[c + 1] - v[a + 1], gz = v[c + 2] - v[a + 2];
      const px = dy * gz - dz * gy, py = dz * gx - dx * gz, pz = dx * gy - dy * gx, det = ex * px + ey * py + ez * pz;
      if (abs(det) < 1e-9) continue;
      const tx = o.x - v[a], ty = o.y - v[a + 1], tz = o.z - v[a + 2], q = (tx * px + ty * py + tz * pz) / det;
      if (q < -1e-4 || q > 1.0001) continue;
      const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, w = (dx * qx + dy * qy + dz * qz) / det;
      if (w < -1e-4 || q + w > 1.0001) continue;
      const t = (gx * qx + gy * qy + gz * qz) / det;
      if (t > 1e-5 && t < best) best = t;
    }
    return best;
  }

  /** The middles of the faces that look along the direction or against it, the nearest to `p` first. */
  *places(p: Vector3, reach: number) {
    const seen = new Set<number>(), found: { at: Vector3; far: number }[] = [], e = new Vector3(), g = new Vector3();
    for (const cell of this.cells.values()) for (let i = 0; i < cell.length; i += 2) {
      const key = cell[i] * 4194304 + cell[i + 1];
      if (seen.has(key)) continue;
      seen.add(key);
      const geo = this.solids[cell[i]], v = geo.attributes.position.array, ids = geo.index!.array, a = ids[cell[i + 1]] * 3, b = ids[cell[i + 1] + 1] * 3, c = ids[cell[i + 1] + 2] * 3;
      const x = (v[a] + v[b] + v[c]) / 3, y = (v[a + 1] + v[b + 1] + v[c + 1]) / 3, z = (v[a + 2] + v[b + 2] + v[c + 2]) / 3, far = sqrt((x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2);
      if (far > reach) continue;
      e.set(v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]), g.set(v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2]);
      if (abs(e.cross(g).normalize().dot(this.up)) > 0.35) found.push({ at: new Vector3(x, y, z), far });
    }
    yield* found.sort((a, b) => a.far - b.far);
  }
}

/**
 * Where a foot can hold. The shape of a rock is known only when it stands: its noise moves a ceiling by a hand from the
 * plan it was drawn with, and what was placed by the plan hung in the water. So whatever hangs or leans asks the stone.
 */
export class Hold {
  private overhead?: Sheaf;
  private count = 0;

  constructor(private readonly solids: () => BufferGeometry[]) {}

  /** The underside of the stone above a point of open water, or nothing when none is within `far`. */
  above(p: Vector3, far = 1.2) {
    const solids = this.solids();
    // More stone may have come since the last question.
    if (!this.overhead || this.count !== solids.length) this.overhead = new Sheaf([...solids], new Vector3(0, 1, 0)), this.count = solids.length;
    const t = this.overhead.along(p, false, far);
    return t < far ? p.y + t : undefined;
  }

  /**
   * The place nearest to `p` where a foot `radius` wide holds on stone that looks along `up`. `gap` is how far its rim
   * would still stand off there: the body goes in by as much, so no edge of it is left in the water.
   */
  seat(p: Vector3, up: Vector3, radius: number, reach = 1.1) {
    const sheaf = new Sheaf(this.solids(), up.clone(), p, reach + 0.6), o = new Vector3(), tried = new Set<number>();
    let best: { at: Vector3; gap: number } | undefined, price = 9;
    for (const { at, far } of sheaf.places(p, reach)) {
      if (far >= price) break;
      // One try for every patch of stone as wide as a fingertip.
      const patch = id(Math.round(at.dot(sheaf.u) / 0.07), Math.round(at.dot(sheaf.v) / 0.07)) + 1048576 * Math.round(at.dot(up) / 0.07);
      if (tried.has(patch)) continue;
      tried.add(patch);
      if (sheaf.along(o.copy(at).addScaledVector(up, 0.01), false, 0.5) < 0.5) continue;
      let gap = 0;
      for (let k = 0; k < 8; k++) {
        const a = (k * PI) / 4;
        o.copy(at).addScaledVector(sheaf.u, radius * cos(a)).addScaledVector(sheaf.v, radius * sin(a)).addScaledVector(up, 0.4);
        gap = max(gap, sheaf.along(o, true, 1.2) - 0.4);
      }
      const cost = far + 2.2 * max(0, gap - 0.04);
      if (cost < price) (price = cost), (best = { at, gap });
    }
    return best;
  }
}

/** Half the width of a body at its foot, which is at x, lowest y, z of `foot`: what has to go into the stone. */
export function footing(points: ArrayLike<number>, foot: Vector3, tall: number) {
  let r = 0;
  for (let i = 0; i < points.length; i += 3) if (points[i + 1] < foot.y + 0.06 * tall) r = max(r, (points[i] - foot.x) ** 2 + (points[i + 2] - foot.z) ** 2);
  return min(sqrt(r), 0.5 * tall);
}
