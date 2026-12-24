import { Vector3, Vector4 } from 'three/webgpu';
import { cos, cross, dot, float, floor, int, max, min, mix, normalize, select, sin, uniform, uniformArray, vec3, vec4 } from 'three/tsl';
import type { N } from '../tsl';
import { shared } from '../creature/wardrobe';

/**
 * Joints for animals with a skeleton outside: a sine in the vertex stage shears a leg, a hinge
 * turns it. The pose is worked out on the CPU, a few dozen turns a frame (motion/crust.ts), and
 * reaches the shader as rows of one small uniform array; nothing is allocated while it runs.
 *
 * Way 1, bones: three rows a bone, and every vertex says in `centre` which two bones it follows
 * and how much of the second (Part.joint). Way 2, curls: one row a cirrus, and every vertex says
 * where its cirrus is rooted and which way it lies (Part.furl). Way 0 is every other animal.
 */
export const ROWS = 480;
export const rigRows: Vector4[] = shared(Array.from({ length: ROWS }, () => new Vector4()));
export const rig = shared({ way: uniform(0), rows: uniformArray(rigRows, 'vec4') });

/** What the pose of a frame depends on. `effort` is 1 at cruise, `turn` the yaw rate, `touched` seconds since the last touch. */
export interface Drive { time: number; dt: number; effort: number; turn: number; touched: number }

export interface Rigging {
  way: 1 | 2;
  /** Rows of the array it fills. */
  rows: number;
  pose(d: Drive, out: Float32Array): void;
  /** Which bone carries the eye rooted at this place. */
  eyeBone?(at: readonly number[]): number;
}

const { sin: sine, cos: cosine } = Math;

/** Bones as 3 x 4 matrices that take a point at rest to where it is now. A bone never comes before its parent. */
export class Bones {
  constructor(readonly m: Float32Array) {}
  /** A bone that turns about a line through `at` (rest place), carried by `parent` (-1 for none). */
  turn(i: number, parent: number, at: Vector3, axis: Vector3, angle: number): this {
    const c = cosine(angle), s = sine(angle), t = 1 - c, { x, y, z } = axis;
    return this.join(i, parent, at, t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c);
  }
  /** Turns a bone once more, about a line of its own rest place: the new turn happens first. */
  also(i: number, at: Vector3, axis: Vector3, angle: number): this {
    return this.turn(i, i, at, axis, angle);
  }
  private join(i: number, parent: number, at: Vector3, a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, k: number): this {
    const m = this.m, o = i * 12, { x, y, z } = at;
    const tx = x - (a * x + b * y + c * z), ty = y - (d * x + e * y + f * z), tz = z - (g * x + h * y + k * z);
    if (parent < 0) { m[o] = a; m[o + 1] = b; m[o + 2] = c; m[o + 3] = tx; m[o + 4] = d; m[o + 5] = e; m[o + 6] = f; m[o + 7] = ty; m[o + 8] = g; m[o + 9] = h; m[o + 10] = k; m[o + 11] = tz; return this; }
    const p = parent * 12;
    for (let r = 0; r < 12; r += 4) {
      const u = m[p + r], v = m[p + r + 1], w = m[p + r + 2], q = m[p + r + 3];
      m[o + r] = u * a + v * d + w * g; m[o + r + 1] = u * b + v * e + w * h; m[o + r + 2] = u * c + v * f + w * k; m[o + r + 3] = u * tx + v * ty + w * tz + q;
    }
    return this;
  }
}

/** Where bone `i` takes a point (or, with `way`, a direction) of the rest pose. */
export function carry(m: ArrayLike<number>, i: number, x: number, y: number, z: number, out: Vector3, way = false): Vector3 {
  const o = i * 12, k = way ? 0 : 1;
  return out.set(m[o] * x + m[o + 1] * y + m[o + 2] * z + k * m[o + 3], m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + k * m[o + 7], m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + k * m[o + 11]);
}

/** Hands a pose to the shader. */
export function wearRig(way: 0 | 1 | 2, rows = 0, m?: Float32Array): void {
  rig.way.value = way;
  if (m) for (let i = 0; i < rows; i++) rigRows[i].fromArray(m, i * 4);
}

/** Way 1 in the shader: point and normal between two bones. `centre`: first bone, second bone, share of the second. */
export function bonePoint(p: N, n: N, centre: N): { point: N; normal: N } {
  const a = int(centre.x.add(0.5)).mul(3).toVar(), b = int(centre.y.add(0.5)).mul(3).toVar();
  const row = (k: number): N => mix(rig.rows.element(a.add(k)) as N, rig.rows.element(b.add(k)) as N, centre.z);
  const r0 = row(0).toVar() as N, r1 = row(1).toVar() as N, r2 = row(2).toVar() as N, q = vec4(p, 1);
  return { point: vec3(dot(r0, q), dot(r1, q), dot(r2, q)), normal: normalize(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n))) };
}

/**
 * How a cirrus is bent at rest: the angle it has turned through at `q` of its length is
 * REST * q, on a circle. Unrolled or rolled up, it stays on a circle of its own length.
 */
export const REST = 1.5;
/** Steps in which the plane of a curl is stored beside the freedom of its root. */
export const PLANES = 512;

/** Drawn in all the way: how much smaller and flatter a cirrus is, how soon it goes flat, how far it moves in shares of its length. */
export const SHUT = { shrink: 0.75, flat: 0.95, early: 3, draw: 0.08 };

/** The two directions square to `d` that the plane of a curl is measured from. */
export function curlFrame(d: Vector3): [Vector3, Vector3] {
  const e1 = Math.abs(d.y) < 0.9 ? new Vector3(-d.z, 0, d.x) : new Vector3(0, d.z, -d.y);
  e1.normalize();
  return [e1, new Vector3().crossVectors(d, e1)];
}

/** The step, from 1, that stands for a cirrus along `line` which curls to `side`. */
export function curlPlane(line: Vector3, side: Vector3): number {
  const [e1, e2] = curlFrame(line.normalize());
  return 1 + (((Math.round((Math.atan2(side.dot(e2), side.dot(e1)) / (2 * Math.PI)) * PLANES) % PLANES) + PLANES) % PLANES);
}

/**
 * Way 2 in the shader. `root`: where the cirrus starts; `line`: its direction there times its
 * length, and the row that holds its pose in w (whole part); `q`: how far along it the point is;
 * `plane`: which way it curls, in steps (whole part, from 1).
 * The row: how far it is rolled (1 at rest), how far it is drawn in, its lean sideways, its lean over.
 */
export function curlPoint2(p: N, n: N, root: N, line: N, q: N, plane: N): { point: N; normal: N } {
  const L = line.xyz.length().toVar() as N, d = line.xyz.div(L).toVar() as N;
  const e1 = normalize(select(d.y.abs().lessThan(0.9), vec3(d.z.negate(), 0, d.x), vec3(0, d.z, d.y.negate()))).toVar() as N, e2 = cross(d, e1) as N;
  const a = floor(plane).sub(1).mul((Math.PI * 2) / PLANES), side = e1.mul(cos(a)).add(e2.mul(sin(a))).toVar() as N, axis = cross(d, side).toVar() as N;
  const state = rig.rows.element(int(floor(line.w))) as N;
  // A point of the circle: how far along the line, how far to the side.
  const arc = (k: N): N => { const t = k.mul(q), s = max(k.abs(), 1e-3).mul(select(k.lessThan(0), float(-1), float(1))); return d.mul(sin(t).div(s)).add(side.mul(float(1).sub(cos(t)).div(s))).mul(L); };
  const k0 = float(REST), k1 = state.x.mul(REST).toVar() as N;
  const by = k1.sub(k0).mul(q).toVar() as N, c = cos(by), s = sin(by);
  const spin = (v: N): N => v.mul(c).add(cross(axis, v).mul(s)).add(axis.mul(dot(axis, v).mul(float(1).sub(c))));
  const shrink = float(1).sub(state.y.mul(SHUT.shrink));
  const bent = arc(k1).add(spin(p.sub(root).sub(arc(k0)))).mul(shrink).toVar() as N;
  // To pass the slit the fan folds flat; open, it leans from its roots, more the further out.
  bent.subAssign(axis.mul(dot(axis, bent).mul(min(state.y.mul(SHUT.early), 1)).mul(SHUT.flat)));
  const lean = axis.mul(state.z.mul(q)).add(side.mul(state.w)).mul(q.mul(L));
  return { point: root.add(bent).add(lean).sub(d.mul(state.y.mul(L).mul(SHUT.draw))), normal: normalize(spin(n)) };
}

/**
 * The same on the CPU, for whoever has to know where a cirrus is: `p` at rest, `f` its numbers as
 * Part.furl gives them (root, q, line, row, freedom, side), and the pose of its row.
 */
export function curlAt(p: ArrayLike<number>, f: ArrayLike<number>, roll: number, drawn: number, twist: number, over: number, out: number[]): number[] {
  const q = f[3], L = Math.hypot(f[4], f[5], f[6]), k1 = roll * REST, w = (k: number) => Math.max(Math.abs(k), 1e-3) * (k < 0 ? -1 : 1);
  const dx = f[4] / L, dy = f[5] / L, dz = f[6] / L, sx = f[9], sy = f[10], sz = f[11], ax = dy * sz - dz * sy, ay = dz * sx - dx * sz, az = dx * sy - dy * sx;
  const a0 = (sine(REST * q) / REST) * L, b0 = ((1 - cosine(REST * q)) / REST) * L, a1 = (sine(k1 * q) / w(k1)) * L, b1 = ((1 - cosine(k1 * q)) / w(k1)) * L;
  // The point off the line of the cirrus, in the terms of that line: along, to the side it curls to, across.
  const ox = p[0] - f[0], oy = p[1] - f[1], oz = p[2] - f[2], u = ox * dx + oy * dy + oz * dz - a0, v = ox * sx + oy * sy + oz * sz - b0, by = (k1 - REST) * q, c = cosine(by), s = sine(by), small = 1 - drawn * SHUT.shrink;
  const along = (a1 + u * c - v * s) * small - drawn * L * SHUT.draw, aside = (b1 + u * s + v * c) * small + over * q * L, across = (ox * ax + oy * ay + oz * az) * small * (1 - Math.min(drawn * SHUT.early, 1) * SHUT.flat) + twist * q * q * L;
  for (let i = 0; i < 3; i++) out[i] = f[i] + along * (i ? (i === 1 ? dy : dz) : dx) + aside * f[9 + i] + across * (i ? (i === 1 ? ay : az) : ax);
  return out;
}
