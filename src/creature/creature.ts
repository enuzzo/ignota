import { BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, Mesh, type Material } from 'three/webgpu';
import type { Genome } from '../genome/genome';
import { drawFor } from '../genome/hash';
import { drawWaves, setWaves, type Wave } from '../motion/field';
import { sway } from '../motion/sway';
import { elementGeometry } from './elements';
import { bodyMaterial, coatMaterial, setLook } from './material';
import { OcclusionField, type Capsule } from './occlusion';
import { buildPalette, type Palette } from './palette';
import { bodyGeometry, shapeBody, type BodyShape } from './shape';

/**
 * A creature: a body mesh and one or two coats of instanced elements, built from a genome.
 * Building is plain arithmetic (no baking, no relaxation), a few milliseconds, so a new
 * species appears at once.
 */
export interface Creature {
  genome: Genome;
  group: Group;
  palette: Palette;
  waves: Wave[];
  /** Total time spent working out occlusion, ms, once it is done. */
  readonly bakedMs: number | undefined;
  /** Advances the birth work (occlusion) for about `budgetMs` of this frame. */
  work(budgetMs: number): void;
  /** Radius of the sphere that holds it, world units. */
  reach: number;
  /** Shows a share (0..1) of the coat: the quality tiers thin it out evenly. */
  setDensity(share: number): void;
  dispose(): void;
}

/** One shared material per kind: creatures differ by uniforms and attributes only. */
let materials: { body: Material; coat: Material } | null = null;

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

interface CoatSpec {
  count: number;
  geometry: BufferGeometry;
  /** Element length and radius for instance i at (u, around). */
  size(i: number, u: number): { length: number; radius: number };
  /** Lean towards the tail, radians. */
  sweep: number;
  crown: number;
  whorls: number;
  salt: string;
}

function coat(shape: BodyShape, genome: Genome, spec: CoatSpec): Mesh {
  const d = drawFor(genome.move.field ^ 0x51ed, spec.salt);
  const n = spec.count;
  const root = new Float32Array(n * 3), axis = new Float32Array(n * 3), centre = new Float32Array(n * 3);
  const params = new Float32Array(n * 4), along = new Float32Array(n * 2);
  const offsetU = d.unit('u'), offsetA = d.unit('a') * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    // A low-discrepancy sequence: any first part of the list covers the body evenly, so
    // drawing fewer instances (lower tiers) thins the coat without leaving holes.
    const h = (offsetU + (i + 1) * 0.6180339887) % 1;
    const u = 0.02 + 0.95 * h ** (1 + spec.crown * 2.6);
    const around = spec.whorls > 0
      ? ((i % spec.whorls) / spec.whorls) * Math.PI * 2 + u * 9 + offsetA
      : i * GOLDEN + offsetA;
    const at = shape.surface(u, around);
    const rand = ((i * 0.7548776662 + offsetU) % 1);
    const size = spec.size(i, u);
    const lean = at.normal.clone().addScaledVector(at.tangent, Math.tan(Math.min(Math.max(spec.sweep, -1.2), 1.2))).normalize();
    // Sink the root a little, so no gap shows where the element meets the skin.
    const sunk = at.point.clone().addScaledVector(at.normal, -size.radius * 0.6);
    root.set([sunk.x, sunk.y, sunk.z], i * 3);
    axis.set([lean.x, lean.y, lean.z], i * 3);
    centre.set([at.centre.x, at.centre.y, at.centre.z], i * 3);
    params.set([size.length, size.radius, u, rand], i * 4);
    along.set([u, around], i * 2);
  }
  const geometry = spec.geometry;
  geometry.setAttribute('iRoot', new InstancedBufferAttribute(root, 3));
  geometry.setAttribute('iAxis', new InstancedBufferAttribute(axis, 3));
  geometry.setAttribute('iCentre', new InstancedBufferAttribute(centre, 3));
  geometry.setAttribute('iParams', new InstancedBufferAttribute(params, 4));
  geometry.setAttribute('iAlong', new InstancedBufferAttribute(along, 2));
  const mesh = new Mesh(geometry, materials!.coat);
  mesh.userData.capsules = Array.from({ length: n }, (_, i): Capsule => {
    const l = params[i * 4], r = params[i * 4 + 1];
    return {
      ax: root[i * 3], ay: root[i * 3 + 1], az: root[i * 3 + 2],
      bx: root[i * 3] + axis[i * 3] * l, by: root[i * 3 + 1] + axis[i * 3 + 1] * l, bz: root[i * 3 + 2] + axis[i * 3 + 2] * l,
      r,
    };
  });
  mesh.count = n;
  mesh.userData.full = n;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildCreature(genome: Genome): Creature {
  materials ??= { body: bodyMaterial(), coat: coatMaterial() };
  const shape = shapeBody(genome.body);
  const palette = buildPalette(genome.palette);
  const waves = drawWaves(genome.move.field, genome.body.length);
  setLook(palette, genome.pattern);
  setWaves(waves);
  sway.bodyLength.value = genome.body.length;

  const group = new Group();
  const body = new Mesh(bodyGeometry(shape, 150, 48), materials.body);
  body.frustumCulled = false;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const cover = genome.cover;
  const fine = cover.kind === 'cilia';
  const elementLength = cover.length * genome.body.length;
  // Elements shrink towards both ends of the body, and vary between neighbours.
  const swell = (u: number) => 0.45 + 0.55 * Math.sin(Math.min(u * 1.1, 1) * Math.PI) ** 0.6;
  const meshes: Mesh[] = [
    coat(shape, genome, {
      count: cover.count,
      geometry: elementGeometry(cover.kind, fine ? 6 : 14, fine ? 6 : 16),
      size: (i, u) => {
        const vary = 1 - cover.ragged * ((i * 0.3819660113) % 1);
        const length = elementLength * vary * swell(u);
        // Arms, clubs and fronds read best close-packed and full: thin sticks looked turned
        // on a lathe. Hairs stay hairs.
        const body = fine ? 1 : 1.7;
        return { length, radius: Math.max(length * cover.slender * body, 0.006) };
      },
      sweep: cover.sweep,
      crown: cover.crown,
      whorls: cover.whorls,
      salt: 'cover',
    }),
  ];
  if (cover.down > 0) {
    meshes.push(coat(shape, genome, {
      count: cover.down,
      geometry: elementGeometry('down', 10, 5),
      size: (i, u) => {
        const length = genome.body.length * 0.022 * swell(u) * (0.7 + 0.6 * ((i * 0.5698402909) % 1));
        return { length, radius: length * 0.55 };
      },
      sweep: 0,
      crown: 0,
      whorls: 0,
      salt: 'down',
    }));
  }
  for (const mesh of meshes) group.add(mesh);
  // Fully open until the occlusion is worked out (see bakeOcclusion).
  body.geometry.setAttribute('shade', new BufferAttribute(new Float32Array(body.geometry.getAttribute('position').count).fill(1), 1));
  for (const mesh of meshes) mesh.geometry.setAttribute('iShade', new InstancedBufferAttribute(new Float32Array(mesh.count * 3).fill(1), 3));
  const baking = bakeOcclusion(body, meshes, elementLength);
  let bakedMs = 0;
  let done = false;

  return {
    genome,
    group,
    palette,
    waves,
    reach: shape.reach + elementLength * 0.45,
    get bakedMs() { return done ? bakedMs : undefined; },
    work(budgetMs) {
      if (done) return;
      const start = performance.now();
      while (performance.now() - start < budgetMs) {
        if (baking.next().done) { done = true; break; }
      }
      bakedMs += performance.now() - start;
    },
    setDensity(share) {
      for (const mesh of meshes) mesh.count = Math.max(1, Math.round((mesh.userData.full as number) * share));
    },
    dispose() {
      body.geometry.dispose();
      for (const mesh of meshes) mesh.geometry.dispose();
    },
  };
}

/**
 * Sky visibility for every coat element (at root, middle and tip) and every body vertex,
 * from the capsules of all coats. Elements also lose the half of the sky the body hides
 * from their roots, less as they rise above it.
 *
 * A generator: it yields every few hundred points so the work spreads over frames within a
 * time budget. Until it ends, everything reads as fully open (the attributes start at 1),
 * and the shade arrives in one step a few frames after birth.
 */
function* bakeOcclusion(body: Mesh, coats: Mesh[], cell: number): Generator<void, void, void> {
  const all: Capsule[] = coats.flatMap((m) => m.userData.capsules as Capsule[]);
  const field = new OcclusionField(all, Math.max(cell * 0.5, 0.05));
  let offset = 0;
  for (const mesh of coats) {
    const caps = mesh.userData.capsules as Capsule[];
    const centre = mesh.geometry.getAttribute('iCentre').array as Float32Array;
    const attribute = mesh.geometry.getAttribute('iShade') as InstancedBufferAttribute;
    const shade = new Float32Array(caps.length * 3);
    for (let i = 0; i < caps.length; i++) {
      const c = caps[i];
      const cx = centre[i * 3], cy = centre[i * 3 + 1], cz = centre[i * 3 + 2];
      const bodyRadius = Math.hypot(c.ax - cx, c.ay - cy, c.az - cz);
      for (let k = 0; k < 3; k++) {
        const t = k / 2;
        const x = c.ax + (c.bx - c.ax) * t, y = c.ay + (c.by - c.ay) * t, z = c.az + (c.bz - c.az) * t;
        const height = Math.max(0, Math.hypot(x - cx, y - cy, z - cz) - bodyRadius);
        const fromBody = 0.5 + 0.5 * (height / (height + bodyRadius * 0.4 + 1e-6));
        shade[i * 3 + k] = field.visibility(x, y, z, offset + i) * fromBody;
      }
      if (i % 200 === 199) yield;
    }
    (attribute.array as Float32Array).set(shade);
    attribute.needsUpdate = true;
    offset += caps.length;
  }
  const position = body.geometry.getAttribute('position');
  const normal = body.geometry.getAttribute('normal');
  const attribute = body.geometry.getAttribute('shade') as BufferAttribute;
  const shade = new Float32Array(position.count);
  const lift = cell * 0.04;
  for (let v = 0; v < position.count; v++) {
    shade[v] = field.visibility(
      position.getX(v) + normal.getX(v) * lift,
      position.getY(v) + normal.getY(v) * lift,
      position.getZ(v) + normal.getZ(v) * lift,
    );
    if (v % 600 === 599) yield;
  }
  (attribute.array as Float32Array).set(shade);
  attribute.needsUpdate = true;
}
