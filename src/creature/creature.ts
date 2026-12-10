import { BufferGeometry, Group, InstancedBufferAttribute, Mesh, type Material } from 'three/webgpu';
import type { Genome } from '../genome/genome';
import { drawFor } from '../genome/hash';
import { drawWaves, setWaves, type Wave } from '../motion/field';
import { sway } from '../motion/sway';
import { elementGeometry } from './elements';
import { bodyMaterial, coatMaterial, setLook } from './material';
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

  return {
    genome,
    group,
    palette,
    waves,
    reach: shape.reach + elementLength * 0.45,
    setDensity(share) {
      for (const mesh of meshes) mesh.count = Math.max(1, Math.round((mesh.userData.full as number) * share));
    },
    dispose() {
      body.geometry.dispose();
      for (const mesh of meshes) mesh.geometry.dispose();
    },
  };
}
