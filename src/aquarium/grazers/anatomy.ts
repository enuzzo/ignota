import { Float32BufferAttribute, Vector3 } from 'three/webgpu';
import { Surface, PI, cos, sin } from '../nature/field';

export type Point = [number, number, number];
export type Skin = [part: number, u: number, v: number, density: number];
export type Muscle = [hz: number, phase: number, pull: Point, swing: Point];
export const still: Muscle = [0, 0, [0, 0, 0], [0, 0, 0]];

// One indexed mesh per animal. Motion has two quadrature components
// so the tip of an appendage can describe a loop. A negative rate binds
// it to a behaviour clock rather than to elapsed time.
export class Anatomy extends Surface {
  private pull: number[] = [];
  private swing: number[] = [];
  constructor(public readonly close: boolean) {
    super();
  }
  point(x: number, y: number, z: number, skin: Skin, m: Muscle = still) {
    this.position.push(x, y, z);
    this.traits.push(...skin);
    this.pull.push(...m[2], m[1]);
    this.swing.push(...m[3], m[0]);
  }
  ellipsoid(c: Point, r: Point, ink: Skin, m: Muscle = still, rings = 8) {
    const rows = this.close ? rings : Math.max(3, Math.ceil(rings * 0.48));
    this.grid(
      rows * 2,
      rows,
      (u, v) => {
        const a = 2 * PI * u,
          b = PI * (v - 0.5);
        this.point(c[0] + r[0] * cos(b) * cos(a), c[1] + r[1] * sin(b), c[2] + r[2] * cos(b) * sin(a), ink, m);
      },
      true
    );
  }
  // A tapered cylindrical strand. Parallel transport the section along
  // each successive tangent, including the bend at a leg joint.
  strand(points: Point[], radii: number[], ink: Skin, poses?: Muscle[], resolution = 6) {
    const sides = this.close ? resolution : 3;
    const dir = new Vector3(),
      a = new Vector3(),
      b = new Vector3();
    for (let i = 0; i < points.length; i++) {
      const p = points[i],
        last = points[Math.max(0, i - 1)],
        next = points[Math.min(i + 1, points.length - 1)];
      dir.set(next[0] - last[0], next[1] - last[1], next[2] - last[2]).normalize();
      if (!i) a.set(0, Math.abs(dir.y) < 0.83 ? 1 : 0, Math.abs(dir.y) < 0.83 ? 0 : 1);
      b.crossVectors(dir, a).normalize();
      a.crossVectors(b, dir).normalize();
      const radius = radii[i];
      const start = this.count;
      for (let j = 0; j < sides; j++) {
        const x = radius * cos((2 * PI * j) / sides),
          z = radius * sin((2 * PI * j) / sides);
        this.point(p[0] + a.x * x + b.x * z, p[1] + a.y * x + b.y * z, p[2] + a.z * x + b.z * z, ink, poses?.[i]);
        if (i) {
          const k = start + j,
            q = start + ((j + 1) % sides);
          this.faces.push(k - sides, q - sides, k, q - sides, q, k);
        }
      }
    }
  }
  finish() {
    const geo = this.geometry();
    geo.setAttribute('pull', new Float32BufferAttribute(this.pull, 4));
    geo.setAttribute('swing', new Float32BufferAttribute(this.swing, 4));
    return geo;
  }
}

export function strength(m: Muscle, a: number): Muscle {
  return [m[0], m[1], [m[2][0] * a, m[2][1] * a, m[2][2] * a], [m[3][0] * a, m[3][1] * a, m[3][2] * a]];
}
