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
}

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

  // The sphere that holds the surface, not just the spine.
  let hold = 0;
  for (let i = 0; i <= 40; i++) hold = Math.max(hold, lerpAt(points, i / 40, new Vector3()).length() + radius(i / 40, 0) * 1.15);
  return { length: gene.length, frame, radius, surface, reach: Math.max(hold, reach * 0.5) };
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
