import { BufferAttribute, BufferGeometry, Vector3 } from 'three/webgpu';
import type { BodyGene } from '../genome/genome';

/**
 * The body: a tube swept along a curved spine, its radius shaped by the body gene. The same
 * description answers "where is the surface at (u, around)?", which is how the coat finds
 * its roots (creature.ts).
 */
export interface BodyShape {
  length: number;
  /** Spine point and frame at u (0 head, 1 tail). `tangent` points towards the tail. */
  frame(u: number): { point: Vector3; tangent: Vector3; side: Vector3; up: Vector3 };
  /** Radius of the surface at (u, angle around the spine). */
  radius(u: number, around: number): number;
  /** Surface point and outward normal. */
  surface(u: number, around: number): { point: Vector3; normal: Vector3; centre: Vector3; tangent: Vector3 };
  /** Radius of the sphere around the origin that holds the body. */
  reach: number;
  /** The same as `surface`, written into `out` without allocating: for the scatter's hot loops. */
  sample(u: number, around: number, out: SurfaceSample): SurfaceSample;
}

/** A surface point, flat: point, outward normal, spine point, tangent towards the tail, the
 * unit direction of growing `around`, and the local radius. */
export interface SurfaceSample {
  px: number; py: number; pz: number;
  nx: number; ny: number; nz: number;
  cx: number; cy: number; cz: number;
  tx: number; ty: number; tz: number;
  ax: number; ay: number; az: number;
  r: number;
}

export const newSample = (): SurfaceSample => ({ px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 1, cx: 0, cy: 0, cz: 0, tx: 1, ty: 0, tz: 0, ax: 0, ay: 1, az: 0, r: 0 });

const SPINE_STEPS = 200;

export function shapeBody(gene: BodyGene): BodyShape {
  // The spine: walk from head to tail, turning steadily (curl) and rolling the turning
  // plane (twist). Frames are carried along, so they never flip.
  const points: Vector3[] = [], tangents: Vector3[] = [], sides: Vector3[] = [], ups: Vector3[] = [];
  const step = gene.length / SPINE_STEPS;
  const p = new Vector3(), t = new Vector3(-1, 0, 0), s = new Vector3(0, 1, 0), n = new Vector3(0, 0, 1);
  for (let i = 0; i <= SPINE_STEPS; i++) {
    points.push(p.clone()); tangents.push(t.clone()); sides.push(s.clone()); ups.push(n.clone());
    // The curl eases in from the head, so heads stay straight and tails coil.
    const bend = (gene.curl / SPINE_STEPS) * (0.4 + 1.2 * (i / SPINE_STEPS));
    t.applyAxisAngle(n, bend); s.applyAxisAngle(n, bend);
    const roll = gene.twist / SPINE_STEPS;
    s.applyAxisAngle(t, roll); n.applyAxisAngle(t, roll);
    t.normalize(); s.normalize(); n.crossVectors(t, s).normalize();
    p.addScaledVector(t, step);
  }
  // Centre the spine on the origin.
  const centre = new Vector3();
  for (const q of points) centre.add(q);
  centre.divideScalar(points.length);
  let reach = 0;
  for (const q of points) { q.sub(centre); reach = Math.max(reach, q.length()); }

  const lerpAt = (list: Vector3[], u: number, out: Vector3) => {
    const x = Math.min(Math.max(u, 0), 1) * SPINE_STEPS, i = Math.min(Math.floor(x), SPINE_STEPS - 1);
    return out.copy(list[i]).lerp(list[i + 1], x - i);
  };
  const frame = (u: number) => ({
    point: lerpAt(points, u, new Vector3()),
    tangent: lerpAt(tangents, u, new Vector3()).normalize(),
    side: lerpAt(sides, u, new Vector3()).normalize(),
    up: lerpAt(ups, u, new Vector3()).normalize(),
  });

  const widest = gene.girth * gene.length;
  const radius = (u: number, around: number) => {
    // A rounded head, the belly at its widest, then the taper to the tail.
    const head = u < gene.belly ? Math.sin((u / gene.belly) * Math.PI * 0.5) ** 0.7 : 1;
    const x = u < gene.belly ? 0 : (u - gene.belly) / (1 - gene.belly);
    const tail = Math.cos(x * Math.PI * 0.5) ** (0.45 + gene.taper * 2.2);
    let r = widest * Math.max(head * tail, 0);
    r *= 1 + gene.bulb * 0.55 * Math.exp(-(((u - 0.09) / 0.07) ** 2));
    const mid = Math.sin(Math.min(u * 1.15, 1) * Math.PI) ** 0.5;
    if (gene.ribs > 0) r *= 1 + gene.ribDepth * mid * Math.sin(u * gene.ribs * Math.PI * 2);
    if (gene.lobes > 0) r *= 1 + gene.lobeDepth * mid * Math.cos(around * gene.lobes);
    return r;
  };

  const surface = (u: number, around: number) => {
    const f = frame(u);
    const dir = f.side.clone().multiplyScalar(Math.cos(around)).addScaledVector(f.up, Math.sin(around));
    const r = radius(u, around);
    const du = 0.004;
    const slope = (radius(Math.min(u + du, 1), around) - radius(Math.max(u - du, 0), around)) / (2 * du * gene.length);
    return {
      point: f.point.clone().addScaledVector(dir, r),
      normal: dir.clone().addScaledVector(f.tangent, -slope).normalize(),
      centre: f.point,
      tangent: f.tangent,
    };
  };

  // Flat copies of the spine for the sampler: no allocation per call.
  const flat = (list: Vector3[]) => Float64Array.from(list.flatMap((v) => [v.x, v.y, v.z]));
  const P = flat(points), T = flat(tangents), S = flat(sides), U = flat(ups);
  const sample = (u: number, around: number, out: SurfaceSample) => {
    const x = Math.min(Math.max(u, 0), 1) * SPINE_STEPS, i = Math.min(Math.floor(x), SPINE_STEPS - 1), f = x - i;
    const o = i * 3, g = 1 - f;
    let tx = T[o] * g + T[o + 3] * f, ty = T[o + 1] * g + T[o + 4] * f, tz = T[o + 2] * g + T[o + 5] * f;
    let l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    let sx = S[o] * g + S[o + 3] * f, sy = S[o + 1] * g + S[o + 4] * f, sz = S[o + 2] * g + S[o + 5] * f;
    l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
    let ux = U[o] * g + U[o + 3] * f, uy = U[o + 1] * g + U[o + 4] * f, uz = U[o + 2] * g + U[o + 5] * f;
    l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    const co = Math.cos(around), si = Math.sin(around);
    const dx = sx * co + ux * si, dy = sy * co + uy * si, dz = sz * co + uz * si;
    const r = radius(u, around);
    const du = 0.004;
    const slope = (radius(Math.min(u + du, 1), around) - radius(Math.max(u - du, 0), around)) / (2 * du * gene.length);
    let nx = dx - tx * slope, ny = dy - ty * slope, nz = dz - tz * slope;
    l = Math.hypot(nx, ny, nz) || 1;
    out.cx = P[o] * g + P[o + 3] * f; out.cy = P[o + 1] * g + P[o + 4] * f; out.cz = P[o + 2] * g + P[o + 5] * f;
    out.px = out.cx + dx * r; out.py = out.cy + dy * r; out.pz = out.cz + dz * r;
    out.nx = nx / l; out.ny = ny / l; out.nz = nz / l;
    out.tx = tx; out.ty = ty; out.tz = tz;
    out.ax = -sx * si + ux * co; out.ay = -sy * si + uy * co; out.az = -sz * si + uz * co;
    out.r = r;
    return out;
  };

  // The sphere that holds the surface, not just the spine.
  let hold = 0;
  for (let i = 0; i <= 40; i++) hold = Math.max(hold, lerpAt(points, i / 40, new Vector3()).length() + radius(i / 40, 0) * 1.15);
  return { length: gene.length, frame, radius, surface, sample, reach: Math.max(hold, reach * 0.5) };
}

/** The body mesh. Attributes: position, normal, `centre` (spine point), `along` (u, around). */
export function bodyGeometry(shape: BodyShape, rings: number, sides: number): BufferGeometry {
  const count = (rings + 1) * (sides + 1);
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  const centre = new Float32Array(count * 3), along = new Float32Array(count * 2);
  let v = 0;
  for (let i = 0; i <= rings; i++) {
    // Rings gather at both ends, where the radius changes fastest.
    const u = 0.5 - 0.5 * Math.cos((i / rings) * Math.PI);
    for (let j = 0; j <= sides; j++) {
      const around = (j / sides) * Math.PI * 2;
      const at = shape.surface(u, around);
      position.set([at.point.x, at.point.y, at.point.z], v * 3);
      normal.set([at.normal.x, at.normal.y, at.normal.z], v * 3);
      centre.set([at.centre.x, at.centre.y, at.centre.z], v * 3);
      along.set([u, around], v * 2);
      v++;
    }
  }
  const index: number[] = [];
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    index.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('centre', new BufferAttribute(centre, 3));
  geometry.setAttribute('along', new BufferAttribute(along, 2));
  geometry.setIndex(index);
  return geometry;
}
