import {
  Box3, BufferAttribute, BufferGeometry, Euler, Group, IcosahedronGeometry, InstancedMesh, type Material, Matrix4, Mesh, Quaternion, Vector3,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { drawWaves, setWaves } from '../motion/field';
import { sway } from '../motion/sway';
import { creatureKey } from '../creature/coat';
import type { Creature } from '../creature/creature';
import { oklch, type Palette } from '../creature/palette';
import { flora, floraMaterials } from './materials';
import { filament, sheetPoint, slab, smoothLathe, smoothTube, type SlabShape } from './shapes';

/**
 * A garden of alien flora (docs/ALIEN-FLORA.md): a few plants of one family rooted in a patch
 * of ground, built from the genome like any creature and shown through the same interface.
 * Families: gel lanterns, glowing tufts, carnivorous jaws, desert maws.
 *
 * Every plant part of a kind is one instanced mesh for the whole garden, its instance
 * transforms written on the CPU each frame from a handful of joint angles (petals breathing,
 * stalks turning, jaws opening and snapping): a few hundred matrices, no skinning, no physics.
 */

export type FloraFamily = 'lantern' | 'tuft' | 'jaw' | 'maw';
/** Frozen order: the family is read from where the plan's form unit falls in its flora slice. */
export const FLORA_FAMILIES: readonly FloraFamily[] = ['lantern', 'tuft', 'jaw', 'maw'];

const TAU = Math.PI * 2;

/** Draws for one garden: unit i of slot s, stable for the key. */
type Rand = (i: number, slot?: number) => number;

/** One instanced part and the function writing each instance's matrix at time t (seconds). */
interface Part {
  mesh: InstancedMesh;
  pose(t: number): void;
  /** Lower tiers draw only a share of these instances (pebbles, beads); plants stay whole. */
  thin?: boolean;
  /** Meshes this part also writes (bead heads on their pins). */
  extra?: InstancedMesh[];
}

interface Built {
  parts: Part[];
  /** Static meshes (stems, ground). */
  still: Mesh[];
  /** Points that frame the garden at rest. */
  outline: Vector3[];
  palette: Palette;
}

function instanced(geometry: BufferGeometry, material: Material, count: number, shadow = true): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, Math.max(count, 1));
  mesh.count = count;
  mesh.frustumCulled = false;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

function still(geometry: BufferGeometry, material: Material, shadow = true): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

const q = new Quaternion(), eu = new Euler(), s3 = new Vector3();

/** Matrix at `pos`, turned by yaw (about y), then tilted (about the turned x), then rolled; scaled. */
function poseMatrix(out: Matrix4, pos: Vector3, yaw: number, tilt: number, scale: number, roll = 0): Matrix4 {
  eu.set(tilt, yaw, roll, 'YXZ');
  q.setFromEuler(eu);
  return out.compose(pos, q, s3.setScalar(scale));
}

const ax = new Vector3(), ay = new Vector3(), az = new Vector3();
/** Matrix whose +y is `dir` and whose +z leans towards `hook`, at `pos`, scaled. */
function aim(out: Matrix4, pos: Vector3, dir: Vector3, hook: Vector3, scale: number): Matrix4 {
  ay.copy(dir).normalize();
  ax.crossVectors(ay, hook);
  if (ax.lengthSq() < 1e-8) ax.set(1, 0, 0).cross(ay);
  ax.normalize();
  az.crossVectors(ax, ay).normalize();
  out.makeBasis(ax.multiplyScalar(scale), ay.multiplyScalar(scale), az.multiplyScalar(scale));
  return out.setPosition(pos);
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// ---------------------------------------------------------------------------------------
// Ground: a wide patch melting into the backdrop, pebbles, glowing seed beads.

function groundMesh(rand: Rand, reach: number, mound: number): Mesh {
  const rings = 56, around = 96;
  const pos = new Float32Array((rings + 1) * (around + 1) * 3);
  const uv = new Float32Array((rings + 1) * (around + 1) * 2);
  const index: number[] = [];
  const p0 = rand(0, 7) * 6, p1 = rand(1, 7) * 6;
  for (let j = 0; j <= rings; j++) {
    const r = reach * (j / rings) ** 1.7;
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * TAU;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      let y = mound * 0.14 * Math.exp(-(x * x + z * z) / 0.3);
      y += 0.02 * Math.sin(x * 3.1 + p0) * Math.sin(z * 2.7 + p1) + 0.008 * Math.sin(x * 11 + z * 7 + p1);
      const k = j * (around + 1) + i;
      pos.set([x, y, z], k * 3);
      uv.set([i / around, j / rings], k * 2);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < around; i++) {
    const k = j * (around + 1) + i;
    index.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = still(g, floraMaterials().ground, false);
  return mesh;
}

/**
 * On land the stage brings its own ground (render/landStage.ts), level at the garden's foot:
 * the garden then draws no ground of its own and roots everything at y = 0.
 */
let onLand = false;

/** Height of the ground under (x, z), matching groundMesh near the middle (for rooting). */
function groundAt(rand: Rand, mound: number, x: number, z: number): number {
  if (onLand) return 0;
  const p0 = rand(0, 7) * 6, p1 = rand(1, 7) * 6;
  return mound * 0.14 * Math.exp(-(x * x + z * z) / 0.3) + 0.02 * Math.sin(x * 3.1 + p0) * Math.sin(z * 2.7 + p1) + 0.008 * Math.sin(x * 11 + z * 7 + p1);
}

function pebbles(rand: Rand, count: number, spread: number, mound: number): Part {
  const g = new IcosahedronGeometry(1, 2);
  // Squash and dent the stone once: every pebble is the same shape, turned and scaled.
  const p = g.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = 1 + 0.12 * Math.sin(x * 4.1 + y * 2.3) + 0.08 * Math.sin(z * 5.7 - x * 3.1);
    p.setXYZ(i, x * d * 1.2, y * d * 0.55, z * d);
  }
  g.computeVertexNormals();
  const mesh = instanced(g, floraMaterials().ground, count);
  const m = new Matrix4(), at = new Vector3();
  for (let i = 0; i < count; i++) {
    const a = rand(i, 20) * TAU, r = spread * (0.25 + 2.2 * rand(i, 21) ** 1.5);
    at.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    const size = 0.012 + 0.05 * rand(i, 22) ** 2;
    at.y = groundAt(rand, mound, at.x, at.z) + size * 0.2;
    mesh.setMatrixAt(i, poseMatrix(m, at, rand(i, 23) * TAU, (rand(i, 24) - 0.5) * 0.4, size));
  }
  return { mesh, pose() {}, thin: true };
}

/** Glowing beads on short pins round the plants: the brightest points, they open into discs. */
function seedBeads(rand: Rand, count: number, spread: number, mound: number, height: number): Part {
  const mats = floraMaterials();
  const pins = instanced(filament(1, 0.012, 0.15, 6), mats.stalk, count, false);
  const heads = instanced(new IcosahedronGeometry(1, 2), mats.bead, count, false);
  const m = new Matrix4(), at = new Vector3(), tip = new Vector3();
  const base: { at: Vector3; yaw: number; tilt: number; size: number; bead: number }[] = [];
  for (let i = 0; i < count; i++) {
    const a = rand(i, 30) * TAU, r = spread * (0.15 + 1.4 * rand(i, 31));
    at.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    at.y = groundAt(rand, mound, at.x, at.z) - 0.005;
    base.push({ at: at.clone(), yaw: rand(i, 32) * TAU, tilt: (rand(i, 33) - 0.5) * 0.6, size: height * (0.4 + 0.8 * rand(i, 34)), bead: 0.006 + 0.005 * rand(i, 35) });
  }
  return {
    mesh: pins,
    thin: true,
    pose(t) {
      base.forEach((b, i) => {
        const nod = 0.05 * Math.sin(t * 0.4 + i * 1.7);
        poseMatrix(m, b.at, b.yaw, b.tilt + nod, b.size);
        pins.setMatrixAt(i, m);
        tip.set(0, 1, 0.15).applyMatrix4(m);
        heads.setMatrixAt(i, poseMatrix(m, tip, 0, 0, b.bead));
      });
      heads.count = pins.count;
      pins.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
    },
    extra: [heads],
  };
}

// ---------------------------------------------------------------------------------------
// Shared plant pieces

/** A rosette of leaves round a root. */
function rosette(list: { at: Vector3; yaw: number; tilt: number; scale: number }[], rand: Rand, root: Vector3, count: number, size: number, salt: number, lift = 1) {
  for (let k = 0; k < count; k++) {
    list.push({
      at: root.clone(),
      yaw: (k / count) * TAU + rand(k, salt) * 0.7,
      tilt: lift + 0.35 * rand(k, salt + 1),
      scale: size * (0.7 + 0.5 * rand(k, salt + 2)),
    });
  }
}

// ---------------------------------------------------------------------------------------
// Second generation (2026-12-11). What made the first drafts read cheap, and what each family
// does about it (docs/DECISIONS.md, docs/ALIEN-FLORA.md "Why the first gardens read cheap"):
//  - one hero plant fills the frame, the others stand well behind it and melt into the blur;
//  - every petal, leaf and lobe is a slab with a body that rounds over at its margins;
//  - no two petals share a surface: three variants per kind, each with its own margin;
//  - grains, anthers and beads are their own smooth meshes, never a bead swept on a tube;
//  - the glowing families are shot at night, the desert maw in low warm sun.

/** The lens in the garden's own frame at rest (main.ts turns land subjects 0.5 rad, LAND_VIEW). */
const LENS = new Vector3(-0.205, 0.19, 0.96).normalize();
const UP = new Vector3(0, 1, 0);

/** How the stage should dress a garden: the land rig and the ground it stands on. */
export const gardenStage: { rig: 'A' | 'B' | 'C' | 'N'; surface: 'moss' | 'bark' | 'leaf' | 'stone' | 'soil' | 'sand' } = { rig: 'N', surface: 'moss' };

/** Variants of one slab kind: the same shape with three different irregular margins. */
function variants(shape: SlabShape, salt: number, across = 22, along = 28): BufferGeometry[] {
  return [0, 1, 2].map((k) => slab({ ...shape, seed: salt + k * 1.7 }, across, along));
}

/** Instanced meshes for slab variants, instance i going to variant i % 3; returns a setter. */
function variantMeshes(geos: BufferGeometry[], material: Material, total: number, shadow = true) {
  const meshes = geos.map((g, k) => instanced(g, material, Math.ceil(Math.max(total - k, 0) / 3), shadow));
  return {
    meshes,
    set(i: number, m: Matrix4) { meshes[i % 3].setMatrixAt(Math.floor(i / 3), m); },
    done() { for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true; },
  };
}

/** Points evenly over a cap of a unit sphere (Fibonacci), from the pole down to `reach` (0..1 of a hemisphere). */
function cap(count: number, reach: number): Vector3[] {
  const out: Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i + 0.5) / count * reach;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    out.push(new Vector3(Math.cos(i * golden) * r, y, Math.sin(i * golden) * r));
  }
  return out;
}

/** A frame at `pos` whose +y is `axis`, turned about it by `spin`. */
const tmpA = new Vector3(), tmpB = new Vector3();
function frame(out: Matrix4, pos: Vector3, axis: Vector3, spin: number, scale: number): Matrix4 {
  tmpA.set(Math.cos(spin), 0, Math.sin(spin));
  tmpB.copy(axis).normalize();
  if (Math.abs(tmpA.dot(tmpB)) > 0.95) tmpA.set(0, 0, 1);
  return aim(out, pos, tmpB, tmpA, scale);
}

/** Where companions stand: well behind the hero (away from the lens) and to the sides, so they blur. */
function companions(rand: Rand, count: number, salt: number): { at: Vector3; scale: number; yaw: number }[] {
  const out: { at: Vector3; scale: number; yaw: number }[] = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const back = 1.4 + 1.0 * rand(i, salt) + 0.6 * i;
    out.push({
      at: new Vector3(side * (0.8 + 0.6 * rand(i, salt + 1)), 0, -back).addScaledVector(LENS.clone().setY(0).normalize(), -0.2),
      scale: 0.55 + 0.25 * rand(i, salt + 2),
      yaw: rand(i, salt + 3) * TAU,
    });
  }
  return out;
}

/** Fleshy stem from the ground to a head, bowing, thick at the foot. */
function stemTo(root: Vector3, top: Vector3, bow: Vector3, r0: number, r1: number, radial = 14): BufferGeometry {
  const mid1 = root.clone().lerp(top, 0.35).addScaledVector(bow, 0.8);
  const mid2 = root.clone().lerp(top, 0.7).addScaledVector(bow, 0.6);
  // The tip closes in a rounded cap (no open ring where a head sits on it).
  return smoothTube([root.clone().setY(root.y - r0 * 2), root, mid1, mid2, top], (t) => (r0 + (r1 - r0) * Math.sqrt(t)) * (t > 0.94 ? Math.sqrt(Math.max(0, 1 - ((t - 0.94) / 0.06) ** 2)) : 1), 30, radial);
}

// ---------------------------------------------------------------------------------------
// Family 1: gel lanterns

function lanterns(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  gardenStage.rig = 'N';
  gardenStage.surface = 'moss';
  const hue = 245 + (rand(0, 40) - 0.5) * 50;
  const warm = 38 + (rand(1, 40) - 0.5) * 26;
  const petals = 5 + Math.floor(rand(3, 40) * 2);
  const L = 0.5;
  const petal: SlabShape = {
    length: L, width: 0.5 + 0.12 * genome.plan.flare, cup: -0.16, curl: 0.35 + 0.3 * rand(4, 40), ruffle: 0.02, waves: 2, belly: 0.55, root: 0.14, point: 0.1,
    thick: 0.014, jitter: 1, grooves: 9, groove: 0.25,
  };
  const leafShape: SlabShape = { length: 0.5, width: 0.26, cup: -0.18, curl: 0.55, ruffle: 0.02, waves: 2, belly: 0.42, root: 0.12, point: 0.55, thick: 0.02, jitter: 0.8 };

  interface Bloom { top: Vector3; axis: Vector3; scale: number; spin: number; phase: number }
  const blooms: Bloom[] = [];
  const stems: BufferGeometry[] = [];
  const leaves: { at: Vector3; yaw: number; tilt: number; scale: number }[] = [];
  const outline: Vector3[] = [];
  const plants = [{ at: new Vector3(), scale: 1, yaw: rand(0, 1) * TAU }, ...companions(rand, 1 + Math.floor(rand(2, 40) * 2), 41)];
  for (const [i, sp] of plants.entries()) {
    const h = (0.16 + 0.1 * rand(i, 44)) * sp.scale;
    const root = sp.at.clone();
    // The hero turns its face to the lens, as a flower turns to light; the others look about.
    const axis = i === 0
      ? UP.clone().multiplyScalar(0.55).addScaledVector(LENS, 0.85).normalize()
      : UP.clone().add(new Vector3(rand(i, 45) - 0.5, 0, rand(i, 46) - 0.5).multiplyScalar(1.4)).normalize();
    const top = root.clone().add(new Vector3((rand(i, 42) - 0.5) * 0.06, h, (rand(i, 43) - 0.5) * 0.06));
    stems.push(stemTo(root, top.clone().addScaledVector(axis, -0.03 * sp.scale), axis.clone().multiplyScalar(-0.05 * sp.scale), 0.022 * sp.scale, 0.016 * sp.scale));
    blooms.push({ top, axis, scale: sp.scale, spin: sp.yaw, phase: rand(i, 47) * TAU });
    // Leaves fan out behind the bloom, never between it and the lens.
    const behind = Math.atan2(-LENS.x, -LENS.z);
    for (let k = 0, count = 3 + Math.floor(rand(i, 48) * 2); k < count; k++) {
      leaves.push({ at: root.clone().setY(0.012), yaw: behind + (k / (count - 1) - 0.5) * 2.4 + (rand(k, 57 + i) - 0.5) * 0.4, tilt: 1.05 + 0.3 * rand(k, 58 + i), scale: sp.scale * (0.8 + 0.4 * rand(k, 59 + i)) });
    }
    if (i === 0) {
      // The frame holds the bloom: its rim in its own plane, and the stamens' reach.
      const side = new Vector3().crossVectors(axis, LENS).normalize();
      const across = new Vector3().crossVectors(side, axis).normalize();
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TAU;
        outline.push(top.clone().addScaledVector(side, Math.cos(a) * L * 0.86).addScaledVector(across, Math.sin(a) * L * 0.86).addScaledVector(axis, 0.1));
      }
      outline.push(top.clone().addScaledVector(axis, 0.3), top.clone().addScaledVector(axis, -0.12));
    }
  }

  const outerGeos = variants(petal, 1);
  const outer = variantMeshes(outerGeos, mats.gel, blooms.length * petals);
  // The receptacle: a smooth green-gold cup the petals grow out of.
  const receptacle = instanced(smoothLathe([[0.012, -0.06], [0.03, -0.045], [0.055, -0.015], [0.07, 0.01], [0.06, 0.025]], 18, 32, 10, 0.06), mats.wax, blooms.length);
  // The boss: a dome of pollen grains, and stamens round it with waxy anthers.
  const grains = cap(150, 0.75);
  const boss = instanced(smoothLathe([[0, 0.065], [0.03, 0.06], [0.05, 0.04], [0.058, 0.015], [0.05, -0.01]], 14, 28), mats.anther, blooms.length, false);
  const grain = instanced(new IcosahedronGeometry(1, 1), mats.anther, blooms.length * grains.length, false);
  const stamenCount = 34;
  const filamentMesh = instanced(filament(1, 0.01, 0.35, 6), mats.anther, blooms.length * stamenCount, false);
  const antherMesh = instanced(new IcosahedronGeometry(1, 2), mats.anther, blooms.length * stamenCount, false);

  const bloomM = new Matrix4(), local = new Matrix4(), m = new Matrix4(), sm = new Matrix4();
  const dir = new Vector3(), hook = new Vector3(), at = new Vector3(), q4 = new Quaternion(), s4 = new Vector3();
  const anthers: { dir: Vector3; length: number; size: number }[] = [];
  for (let k = 0; k < stamenCount; k++) {
    const a = rand(k, 49) * TAU, spread = 0.25 + 0.75 * rand(k, 51);
    anthers.push({ dir: new Vector3(Math.cos(a) * spread, 1, Math.sin(a) * spread).normalize(), length: 0.17 + 0.11 * rand(k, 52), size: 0.0065 + 0.003 * rand(k, 53) });
  }
  const parts: Part[] = [
    {
      mesh: outer.meshes[0],
      pose(t) {
        blooms.forEach((b, j) => {
          const breathe = 0.5 + 0.5 * Math.sin((t / 10) * TAU + b.phase);
          if (j === 0) flora.breath.value = breathe;
          frame(bloomM, b.top, b.axis, b.spin, b.scale);
          receptacle.setMatrixAt(j, bloomM);
          boss.setMatrixAt(j, bloomM);
          for (let k = 0; k < petals; k++) {
            const r = rand(k + j * 10, 46);
            const open = 1.22 + 0.16 * r + 0.08 * (breathe - 0.5);
            poseMatrix(local, at.set(0, 0.005, 0), (k / petals) * TAU + 0.25 * rand(k + j * 10, 47), open, 0.92 + 0.14 * rand(k + j * 10, 54), 0.08 * (r - 0.5));
            outer.set(j * petals + k, m.multiplyMatrices(bloomM, local));
          }
          for (let k = 0; k < grains.length; k++) {
            const g = grains[k];
            local.compose(at.copy(g).multiplyScalar(0.056).setY(g.y * 0.05 + 0.017), q4.identity(), s4.setScalar(0.0085 + 0.004 * rand(k, 56)));
            grain.setMatrixAt(j * grains.length + k, m.multiplyMatrices(bloomM, local));
          }
          anthers.forEach((an, k) => {
            dir.copy(an.dir);
            dir.x += 0.04 * Math.sin(t * 0.5 + k);
            hook.set(an.dir.x, 0, an.dir.z);
            if (hook.lengthSq() < 1e-6) hook.set(1, 0, 0);
            aim(local, at.set(an.dir.x * 0.03, 0.02, an.dir.z * 0.03), dir, hook, an.length);
            filamentMesh.setMatrixAt(j * stamenCount + k, m.multiplyMatrices(bloomM, local));
            // The anther sits on the filament's tip, a grain of wax a little longer than wide.
            at.set(0, 1, 0).applyMatrix4(local);
            dir.normalize();
            q4.setFromUnitVectors(UP, dir);
            sm.compose(at, q4, s4.set(an.size, an.size * 1.5, an.size));
            antherMesh.setMatrixAt(j * stamenCount + k, m.multiplyMatrices(bloomM, sm));
          });
        });
        outer.done();
        for (const mesh of [receptacle, boss, grain, filamentMesh, antherMesh]) mesh.instanceMatrix.needsUpdate = true;
      },
    },
    ...outer.meshes.slice(1).map((mesh) => ({ mesh, pose() {} })),
    { mesh: receptacle, pose() {} },
    { mesh: boss, pose() {} },
    { mesh: grain, pose() {} },
    { mesh: filamentMesh, pose() {} },
    { mesh: antherMesh, pose() {} },
    ...slabPart(variants(leafShape, 20, 12, 20), mats.leaf, leaves),
  ];
  const palette = makePalette({
    gel: oklch(0.48, 0.14, hue), heart: oklch(0.7, 0.2, warm), speck: oklch(0.78, 0.18, warm + 8), rim: oklch(0.74, 0.11, hue - 25),
    wax: oklch(0.55, 0.1, 110), flush: oklch(0.6, 0.12, warm), maw: oklch(0.7, 0.15, warm), leaf: oklch(0.26, 0.05, hue - 60),
    horn: oklch(0.8, 0.1, warm), beadA: oklch(0.74, 0.2, warm), beadB: oklch(0.62, 0.22, warm - 25),
    soil: oklch(0.2, 0.02, 60), moss: oklch(0.3, 0.05, hue - 90), backdrop: oklch(0.2, 0.06, hue - 5), edge: oklch(0.08, 0.04, hue), night: true,
    powers: { heart: 3.2, speck: 6, speckShare: 0.3 + 0.2 * rand(5, 40), rim: 0.45, maw: 1, bead: 5 },
  });
  flora.frost.value = 0.7;
  flora.leafBloom.value = 0;
  flora.gelGlow.value = 0.45;
  return { parts, still: [still(mergeGeometries(stems), mats.wax)], outline, palette };
}

/** A static slab part across its three variants. */
function slabPart(geos: BufferGeometry[], material: Material, list: { at: Vector3; yaw: number; tilt: number; scale: number; roll?: number }[]): Part[] {
  const v = variantMeshes(geos, material, list.length);
  const m = new Matrix4();
  list.forEach((l, i) => v.set(i, poseMatrix(m, l.at, l.yaw, l.tilt, l.scale, l.roll ?? 0)));
  v.done();
  return v.meshes.map((mesh) => ({ mesh, pose() {} }));
}

// ---------------------------------------------------------------------------------------
// Family 2: glowing tufts

function tufts(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  gardenStage.rig = 'N';
  gardenStage.surface = 'moss';
  const hue = 345 + (rand(0, 60) - 0.5) * 50;
  interface Head { root: Vector3; ctrl: Vector3[]; top: Vector3; axis: Vector3; scale: number; phase: number; turn: number; spin: number }
  const heads: Head[] = [];
  const stems: BufferGeometry[] = [];
  const outline: Vector3[] = [];
  const n = 7 + Math.floor(rand(1, 60) * 4);
  for (let i = 0; i < n; i++) {
    const a = rand(i, 62) * TAU, r = 0.1 * Math.sqrt(rand(i, 63));
    const root = new Vector3(Math.cos(a) * r, 0.03, Math.sin(a) * r);
    // Staggered heights, one or two well above the rest, a few low ones in front.
    const h = (0.32 + 0.75 * rand(i, 64) ** 1.4) * (0.85 + 0.3 * genome.plan.tall) * (i === 0 ? 1.25 : 1);
    const out = new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(h * (0.15 + 0.3 * rand(i, 65)));
    const sway = new Vector3(rand(i, 66) - 0.5, 0, rand(i, 67) - 0.5).multiplyScalar(h * 0.2);
    // An S: out from the clump, back a little, out again under the head.
    const ctrl = [root.clone().setY(-0.02), root, root.clone().addScaledVector(out, 0.2).add(sway).setY(h * 0.35), root.clone().addScaledVector(out, 0.55).sub(sway).setY(h * 0.7), root.clone().add(out).setY(h)];
    const top = ctrl[ctrl.length - 1].clone();
    const lean = top.clone().sub(ctrl[ctrl.length - 2]).normalize();
    const axis = lean.multiplyScalar(0.8).addScaledVector(LENS, 0.25).add(UP.clone().multiplyScalar(0.3)).normalize();
    const scale = (0.75 + 0.5 * rand(i, 68)) * (0.7 + 0.5 * h);
    const rad = 0.0075 * (0.8 + 0.4 * scale);
    stems.push(smoothTube(ctrl, (t) => rad * (1.25 - 0.45 * t), 30, 10));
    heads.push({ root, ctrl, top, axis, scale, phase: rand(i, 69) * TAU, turn: 0.03 + 0.04 * rand(i, 70), spin: rand(i, 71) * TAU });
    outline.push(top.clone().add(new Vector3(0, 0.1 * scale, 0)), top.clone().add(new Vector3(0.12 * scale, 0, 0)), top.clone().add(new Vector3(-0.12 * scale, 0, 0)));
  }
  outline.push(new Vector3(0, 0, 0.15), new Vector3(0, 0, -0.15));
  // Each head: a parasol of narrow gel straps, an outer spreading ring and an inner upright one.
  const strap: SlabShape = { length: 0.19, width: 0.026, cup: -0.6, curl: -0.6, ruffle: 0, waves: 1, belly: 0.6, root: 0.4, point: 0.2, thick: 0.0035, jitter: 0.6 };
  const outerN = 26, innerN = 14;
  const straps = variantMeshes(variants({ ...strap }, 30, 6, 14), mats.gel, heads.length * (outerN + innerN));
  const core = instanced(new IcosahedronGeometry(1, 2), mats.anther, heads.length, false);
  const m = new Matrix4(), hm = new Matrix4(), local = new Matrix4(), tip = new Vector3(), off = new Vector3(), at = new Vector3();
  const parts: Part[] = [
    {
      mesh: straps.meshes[0],
      pose(t) {
        flora.breath.value = 0.5 + 0.5 * Math.sin((t / 8) * TAU);
        heads.forEach((h, i) => {
          // The head tracks slowly round, a few degrees: a stalk turning towards something.
          const k = Math.sin((t / 9) * TAU + h.phase), l = Math.sin((t / 13) * TAU + h.phase * 1.7);
          off.set(k * h.turn, 0, l * h.turn).multiplyScalar(h.top.y);
          tip.copy(h.top).add(off);
          frame(hm, tip, h.axis, h.spin, h.scale);
          const open = 0.06 * Math.sin((t / 8) * TAU + h.phase);
          for (let s = 0; s < outerN + innerN; s++) {
            const ring = s < outerN;
            const idx = ring ? s : s - outerN;
            const a = (idx / (ring ? outerN : innerN)) * TAU + (ring ? 0 : 0.5) + 0.12 * rand(s + i * 50, 72);
            const tilt = ring ? 1.25 + 0.25 * rand(s + i * 50, 73) + open : 0.55 + 0.2 * rand(s + i * 50, 74) + open * 0.5;
            poseMatrix(local, at.set(0, ring ? 0 : 0.006, 0), a, tilt, (ring ? 1 : 0.7) * (0.85 + 0.3 * rand(s + i * 50, 75)), (rand(s + i * 50, 76) - 0.5) * 0.4);
            straps.set(i * (outerN + innerN) + s, m.multiplyMatrices(hm, local));
          }
          local.compose(at.set(0, 0.016, 0), new Quaternion(), new Vector3(0.018, 0.013, 0.018));
          core.setMatrixAt(i, m.multiplyMatrices(hm, local));
        });
        straps.done();
        core.instanceMatrix.needsUpdate = true;
      },
    },
    ...straps.meshes.slice(1).map((mesh) => ({ mesh, pose() {} })),
    { mesh: core, pose() {} },
    seedBeads(rand, 30, 0.35, 1, 0.09),
  ];
  const palette = makePalette({
    gel: oklch(0.7, 0.14, hue), heart: oklch(0.86, 0.1, hue + 20), speck: oklch(0.85, 0.1, hue), rim: oklch(0.8, 0.1, hue - 150),
    wax: oklch(0.8, 0.06, hue), flush: oklch(0.7, 0.1, hue), maw: oklch(0.75, 0.12, hue), leaf: oklch(0.35, 0.06, 150),
    horn: oklch(0.85, 0.08, hue), beadA: oklch(0.72, 0.2, 20), beadB: oklch(0.82, 0.12, 195),
    soil: oklch(0.22, 0.03, 80), moss: oklch(0.5, 0.1, 100), backdrop: oklch(0.24, 0.06, 195), edge: oklch(0.08, 0.035, 210), night: true,
    powers: { heart: 9, speck: 2, speckShare: 0.08, rim: 1.2, maw: 1, bead: 7 },
  });
  flora.frost.value = 0.25;
  flora.leafBloom.value = 0;
  flora.gelGlow.value = 1.6;
  return { parts, still: [still(mergeGeometries(stems), mats.stalk), moundMesh(rand, 0.3, 0.09)], outline, palette };
}

/** A cushion of moss under a clump: a low dome with a lumpy crown, sunk a little into the ground. */
function moundMesh(rand: Rand, radius: number, height: number): Mesh {
  const rings = 28, around = 72;
  const pos = new Float32Array((rings + 1) * (around + 1) * 3);
  const index: number[] = [];
  const p0 = rand(0, 77) * 9, p1 = rand(1, 77) * 9;
  for (let j = 0; j <= rings; j++) {
    const f = j / rings;
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * TAU;
      const wob = 1 + 0.18 * Math.sin(a * 3 + p0) + 0.1 * Math.sin(a * 7 + p1);
      const r = radius * f * wob;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const lump = 0.25 * Math.sin(x * 40 + p0) * Math.sin(z * 37 + p1) + 0.12 * Math.sin(x * 95 + z * 71);
      const y = height * ((1 - f * f) ** 1.3) * (1 + lump) - 0.012;
      pos.set([x, y, z], (j * (around + 1) + i) * 3);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < around; i++) {
    const k = j * (around + 1) + i;
    index.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return still(g, floraMaterials().moss);
}

// ---------------------------------------------------------------------------------------
// Family 3: carnivorous jaws

function jaws(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  gardenStage.rig = 'C';
  gardenStage.surface = 'moss';
  const coldInside = rand(0, 80) < 0.4;
  const hue = 18 + (rand(1, 80) - 0.5) * 24;
  const lobe: SlabShape = { length: 0.42, width: 0.58 + 0.12 * genome.plan.flare, cup: 0.3, curl: -0.1, ruffle: 0.01, waves: 3, belly: 0.5, root: 0.25, point: 0, thick: 0.045, jitter: 0.5, dome: 0.12 };
  const stems: BufferGeometry[] = [];
  const jawList: { hinge: Vector3; scale: number; dir: Vector3; period: number; phase: number; wide: number }[] = [];
  const leaves: { at: Vector3; yaw: number; tilt: number; scale: number }[] = [];
  const outline: Vector3[] = [];
  const plants = [{ at: new Vector3(), scale: 1, yaw: 0 }, ...companions(rand, Math.floor(rand(2, 80) * 3), 81)];
  // A trap is a head seen in profile: lobes above and below, the mouth opening sideways. The
  // hero's opens three-quarters towards the lens, so the eye meets the teeth and looks inside.
  const flat = LENS.clone().setY(0).normalize();
  const across = new Vector3().crossVectors(UP, flat).normalize();
  for (const [i, sp] of plants.entries()) {
    const root = sp.at.clone();
    const h = (0.3 + 0.2 * rand(i, 81)) * sp.scale;
    const hinge = root.clone().add(new Vector3((rand(i, 82) - 0.5) * 0.08, h, 0.04 * sp.scale));
    stems.push(stemTo(root, hinge, new Vector3(0.03, 0, -0.05).multiplyScalar(sp.scale), 0.05 * sp.scale, 0.034 * sp.scale, 16));
    jawList.push({
      hinge, scale: sp.scale,
      dir: i === 0
        ? flat.clone().multiplyScalar(0.55).addScaledVector(across, (rand(i, 84) < 0.5 ? -1 : 1) * 0.8).add(new Vector3(0, 0.3 + 0.2 * rand(i, 85), 0)).normalize()
        : new Vector3(Math.cos(sp.yaw), 0.3 + 0.3 * rand(i, 85), Math.sin(sp.yaw)).normalize(), period: 10 + 5 * rand(i, 86), phase: rand(i, 87) * 15, wide: 0.85 + 0.3 * rand(i, 88),
    });
    rosette(leaves, rand, root.clone().setY(0.01), 5 + Math.floor(rand(i, 89) * 3), 0.85 * sp.scale, 90 + i * 3);
    if (i === 0) {
      const r = lobe.length;
      for (let k = 0; k < 10; k++) outline.push(hinge.clone().add(new Vector3(Math.cos((k / 10) * TAU) * r * 0.75, r * 0.15 + Math.sin((k / 10) * TAU) * r * 0.75, r * 0.3)));
      outline.push(root.clone().setY(h * 0.35));
    }
  }
  // Teeth stand on each lobe's margin, leaning out and curving in: long, thin, translucent.
  const margin: { u: number; v: number; at: Vector3; out: Vector3; size: number }[] = [];
  const perSide = 11;
  const pa = new Vector3(), pb = new Vector3();
  for (let k = 0; k < perSide * 2; k++) {
    const side = k < perSide ? 0 : 1;
    const v = 0.16 + 0.82 * ((k % perSide) + 0.5) / perSide;
    sheetPoint(lobe, side === 0 ? 0.0 : 1.0, v, pa);
    sheetPoint(lobe, side === 0 ? 0.1 : 0.9, v, pb);
    margin.push({ u: side, v, at: pa.clone(), out: pa.clone().sub(pb).normalize(), size: (0.55 + 0.6 * Math.sin(Math.PI * v)) * (0.85 + 0.3 * rand(k, 91)) });
  }
  const lobes = variantMeshes(variants(lobe, 40, 24, 24), mats.meat, jawList.length * 2);
  const teeth = instanced(smoothTooth(), mats.horn, jawList.length * 2 * margin.length);
  const m = new Matrix4(), head = new Matrix4(), lm = new Matrix4(), tm = new Matrix4(), local = new Matrix4();
  const at = new Vector3(), d = new Vector3(), inward = new Vector3(0, 0, 1), lift = new Vector3(0, 0.1, 0.45);
  const hx = new Vector3(), hy = new Vector3(), hz = new Vector3();
  /** Opening of a jaw at time t: shut, slowly opens over seconds, holds trembling, snaps in a quarter second. */
  const opening = (j: (typeof jawList)[number], t: number) => {
    const c = (t + j.phase) % j.period;
    const shut = 1.6, opened = shut + j.period * 0.45, snapAt = j.period - 0.25;
    if (c < shut) return 0.06;
    if (c < opened) return 0.06 + (j.wide - 0.06) * ease((c - shut) / (opened - shut));
    if (c < snapAt) return j.wide + 0.025 * Math.sin(c * 5);
    const s = (c - snapAt) / 0.25;
    return j.wide + (0.06 - j.wide) * s * s;
  };
  const parts: Part[] = [
    {
      mesh: lobes.meshes[0],
      pose(t) {
        let n = 0;
        jawList.forEach((j, i) => {
          // The hero starts open, so the first look is into the mouth.
          const o = opening(j, t + (i === 0 ? 5 : 0));
          if (i === 0) flora.breath.value = o / j.wide;
          hy.copy(j.dir);
          hx.copy(UP).addScaledVector(hy, -UP.dot(hy)).normalize();
          hz.crossVectors(hx, hy);
          head.makeBasis(hx.multiplyScalar(j.scale), hy.multiplyScalar(j.scale), hz.multiplyScalar(j.scale)).setPosition(j.hinge);
          for (let side = 0; side < 2; side++) {
            // The lobes stand left and right of the head, hinging apart, so the lens looks into the mouth.
            poseMatrix(local, at.set((side === 0 ? -1 : 1) * 0.05, 0, 0), side === 0 ? Math.PI / 2 : -Math.PI / 2, -o * 0.9, 1);
            lm.multiplyMatrices(head, local);
            lobes.set(i * 2 + side, lm);
            for (const mg of margin) {
              d.copy(mg.out).multiplyScalar(0.85).add(lift).normalize();
              aim(tm, mg.at, d, inward, 0.105 * mg.size);
              m.multiplyMatrices(lm, tm);
              teeth.setMatrixAt(n++, m);
            }
          }
        });
        lobes.done();
        teeth.instanceMatrix.needsUpdate = true;
      },
    },
    ...lobes.meshes.slice(1).map((mesh) => ({ mesh, pose() {} })),
    { mesh: teeth, pose() {} },
    ...slabPart(variants({ length: 0.5, width: 0.2, cup: -0.35, curl: 0.45, ruffle: 0.02, waves: 2, belly: 0.4, root: 0.25, point: 0.7, thick: 0.02, jitter: 0.8 }, 50, 12, 18), mats.leaf, leaves),
    seedBeads(rand, 18, 0.5, 0.6, 0.07),
  ];
  const inside = coldInside ? oklch(0.76, 0.13, 200) : oklch(0.66, 0.19, hue + 12);
  const palette = makePalette({
    gel: oklch(0.6, 0.1, hue), heart: inside, speck: inside, rim: oklch(0.7, 0.08, hue),
    wax: oklch(0.52, 0.13, hue), flush: oklch(0.34, 0.13, hue - 8), maw: inside, leaf: oklch(0.38, 0.1, 135),
    horn: oklch(0.82, 0.1, 75), beadA: coldInside ? oklch(0.8, 0.12, 195) : oklch(0.78, 0.16, 50), beadB: oklch(0.8, 0.14, 120),
    soil: oklch(0.2, 0.025, 70), moss: oklch(0.32, 0.07, 135), backdrop: oklch(0.22, 0.05, 150), edge: oklch(0.07, 0.03, 160), night: true,
    powers: { heart: 2, speck: 2, speckShare: 0, rim: 0.4, maw: coldInside ? 2.6 : 2.1, bead: 5 },
  });
  flora.frost.value = 0;
  flora.leafBloom.value = 0;
  flora.gelGlow.value = 0;
  return { parts, still: [still(mergeGeometries(stems), mats.wax)], outline, palette };
}

/** A long curved tooth or cilium along +y, hooking towards +z, smooth and fine-tipped. */
function smoothTooth(): BufferGeometry {
  const ctrl = [0, 0.33, 0.66, 1].map((t) => new Vector3(0, t, 0.4 * t * t));
  return smoothTube(ctrl, (t) => 0.07 * (1 - t) ** 1.1 + 0.004, 16, 8);
}

// ---------------------------------------------------------------------------------------
// Family 4: desert maws

function maws(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  gardenStage.rig = 'B';
  gardenStage.surface = 'sand';
  const flushHue = 10 + (rand(0, 100) - 0.5) * 30;
  const H = 0.24 + 0.08 * genome.plan.tall;
  // Pitcher: a narrow foot, a belly, a waist, then the lip rolling outwards and over.
  const flare = 0.075 + 0.035 * genome.plan.flare;
  const body = smoothLathe([[0.02, -0.01], [0.032, H * 0.12], [0.06, H * 0.42], [0.05, H * 0.74], [0.064, H * 0.9], [flare * 0.92, H * 0.99], [flare * 1.08, H * 0.975], [flare * 1.14, H * 0.93]], 48, 56, 9, 0.07);
  const hooksPer = 6 + Math.floor(rand(2, 100) * 3);
  const teethPer = 34;
  const stems: BufferGeometry[] = [];
  const list: { base: Vector3; axis: Vector3; scale: number; spin: number; phase: number }[] = [];
  const leaves: { at: Vector3; yaw: number; tilt: number; scale: number }[] = [];
  const outline: Vector3[] = [];
  const plants = [{ at: new Vector3(), scale: 1, yaw: 0 }, ...companions(rand, 1 + Math.floor(rand(1, 100) * 2), 101)];
  for (const [i, sp] of plants.entries()) {
    const root = sp.at.clone();
    const h = (0.16 + 0.1 * rand(i, 101)) * sp.scale;
    // A stalk that bows, the mouth nodding towards the lens.
    const axis = i === 0
      ? UP.clone().multiplyScalar(0.85).addScaledVector(LENS, 0.4).normalize()
      : UP.clone().add(new Vector3(rand(i, 102) - 0.5, 0, rand(i, 103) - 0.5)).normalize();
    const base = root.clone().add(new Vector3(0, h, 0)).addScaledVector(axis, -0.01);
    stems.push(stemTo(root, base, axis.clone().setY(0).multiplyScalar(-0.05 * sp.scale), 0.026 * sp.scale, 0.022 * sp.scale));
    list.push({ base, axis, scale: sp.scale, spin: rand(i, 104) * TAU, phase: rand(i, 105) * TAU });
    rosette(leaves, rand, root.clone().setY(0.006), 6 + Math.floor(rand(i, 106) * 3), 0.6 * sp.scale, 110 + i * 3, 0.55);
    if (i === 0) {
      const top = base.clone().addScaledVector(axis, H);
      for (let k = 0; k < 10; k++) outline.push(top.clone().add(new Vector3(Math.cos((k / 10) * TAU) * 0.26, 0.08 + Math.sin((k / 10) * TAU) * 0.1, Math.sin((k / 10) * TAU) * 0.2)));
      outline.push(root.clone().setY(0.02));
    }
  }
  // Hooked petals: flat tapering tentacles from the lip, out and down, curling back up at the tip.
  const hookShape: SlabShape = { length: 0.3, width: 0.036, cup: 0.3, curl: 2.3, ruffle: 0, waves: 1, belly: 0.2, root: 0.8, point: 1, thick: 0.012, jitter: 0.7 };
  const hooks = variantMeshes(variants(hookShape, 60, 10, 26), mats.wax, list.length * hooksPer);
  const pitcher = instanced(body, mats.wax, list.length);
  const teeth = instanced(smoothTooth(), mats.horn, list.length * teethPer);
  const m = new Matrix4(), plant = new Matrix4(), local = new Matrix4(), at = new Vector3(), dir = new Vector3(), up = new Vector3();
  const parts: Part[] = [
    {
      mesh: pitcher,
      pose(t) {
        list.forEach((p, i) => {
          // The whole maw turns a little, slowly: it is looking for something.
          const turn = 0.2 * Math.sin((t / 14) * TAU + p.phase);
          frame(plant, p.base, p.axis, p.spin + turn, p.scale);
          pitcher.setMatrixAt(i, plant);
          const breathe = Math.sin((t / 11) * TAU + p.phase * 1.3);
          if (i === 0) flora.breath.value = 0.5 + 0.5 * breathe;
          for (let k = 0; k < hooksPer; k++) {
            const a = (k / hooksPer) * TAU + 0.3 * rand(k + i * 20, 107);
            poseMatrix(local, at.set(Math.sin(a) * flare * 1.05, H * 0.985, Math.cos(a) * flare * 1.05), a, 0.5 + 0.1 * breathe + 0.2 * rand(k + i * 20, 108), 0.85 + 0.45 * rand(k + i * 20, 109), (rand(k + i * 20, 110) - 0.5) * 0.5);
            hooks.set(i * hooksPer + k, m.multiplyMatrices(plant, local));
          }
          for (let k = 0; k < teethPer; k++) {
            const a = (k / teethPer) * TAU + 0.1 * rand(k, 111);
            const deep = k % 2;
            dir.set(-Math.sin(a), 0.6 - 0.3 * deep, -Math.cos(a));
            up.set(0, 1, 0);
            aim(local, at.set(Math.sin(a) * flare * (0.86 - 0.08 * deep), H * (0.985 - 0.05 * deep), Math.cos(a) * flare * (0.86 - 0.08 * deep)), dir, up, 0.035 + 0.025 * rand(k, 112));
            teeth.setMatrixAt(i * teethPer + k, m.multiplyMatrices(plant, local));
          }
        });
        pitcher.instanceMatrix.needsUpdate = true;
        hooks.done();
        teeth.instanceMatrix.needsUpdate = true;
      },
    },
    ...hooks.meshes.map((mesh) => ({ mesh, pose() {} })),
    { mesh: teeth, pose() {} },
    ...slabPart(variants({ length: 0.36, width: 0.12, cup: -0.45, curl: 0.45, ruffle: 0, waves: 1, belly: 0.35, root: 0.5, point: 0.8, thick: 0.06, jitter: 0.5 }, 70, 12, 16), mats.leaf, leaves),
  ];
  const palette = makePalette({
    gel: oklch(0.9, 0.03, 80), heart: oklch(0.72, 0.1, 40), speck: oklch(0.8, 0.06, 40), rim: oklch(0.92, 0.03, 60),
    wax: oklch(0.92, 0.022, 85), flush: oklch(0.76, 0.09, flushHue), maw: oklch(0.66, 0.13, 22), leaf: oklch(0.58, 0.05, 165),
    horn: oklch(0.93, 0.02, 85), beadA: oklch(0.85, 0.08, 60), beadB: oklch(0.85, 0.08, 60),
    soil: oklch(0.72, 0.06, 70), moss: oklch(0.64, 0.06, 55), backdrop: oklch(0.82, 0.04, 55), edge: oklch(0.62, 0.05, 35), night: false,
    powers: { heart: 0, speck: 0, speckShare: 0, rim: 0.12, maw: 0.6, bead: 0 },
  });
  flora.frost.value = 0;
  flora.leafBloom.value = 0.8;
  flora.gelGlow.value = 0;
  return { parts, still: [still(mergeGeometries(stems), mats.wax)], outline, palette };
}

// ---------------------------------------------------------------------------------------

interface Colours {
  gel: ReturnType<typeof oklch>; heart: ReturnType<typeof oklch>; speck: ReturnType<typeof oklch>; rim: ReturnType<typeof oklch>;
  wax: ReturnType<typeof oklch>; flush: ReturnType<typeof oklch>; maw: ReturnType<typeof oklch>; leaf: ReturnType<typeof oklch>;
  horn: ReturnType<typeof oklch>; beadA: ReturnType<typeof oklch>; beadB: ReturnType<typeof oklch>;
  soil: ReturnType<typeof oklch>; moss: ReturnType<typeof oklch>; backdrop: ReturnType<typeof oklch>; edge: ReturnType<typeof oklch>;
  night: boolean;
  powers: { heart: number; speck: number; speckShare: number; rim: number; maw: number; bead: number };
}

/** Writes the garden's colours into the shared uniforms and returns the palette the studio reads. */
function makePalette(c: Colours): Palette {
  flora.gel.value.copy(c.gel);
  flora.heart.value.copy(c.heart);
  flora.speck.value.copy(c.speck);
  flora.rim.value.copy(c.rim);
  flora.wax.value.copy(c.wax);
  flora.flush.value.copy(c.flush);
  flora.maw.value.copy(c.maw);
  flora.leaf.value.copy(c.leaf);
  flora.horn.value.copy(c.horn);
  flora.beadA.value.copy(c.beadA);
  flora.beadB.value.copy(c.beadB);
  flora.soil.value.copy(c.soil);
  flora.moss.value.copy(c.moss);
  flora.far.value.copy(c.edge).lerp(c.backdrop, 0.5);
  flora.heartPower.value = c.powers.heart;
  flora.speckPower.value = c.powers.speck;
  flora.speckShare.value = c.powers.speckShare;
  flora.rimPower.value = c.powers.rim;
  flora.mawPower.value = c.powers.maw;
  flora.beadPower.value = c.powers.bead;
  return {
    skin: c.wax.clone(), mark: c.flush.clone(), tip: c.heart.clone(), pale: c.horn.clone(), inner: c.maw.clone(),
    backdrop: c.backdrop.clone(), backdropEdge: c.edge.clone(), night: c.night,
  };
}

/**
 * The frame holds the hero plant and nothing else: the corners of every instanced part standing
 * near the garden's middle (companions stand well behind and are left to the blur), leaves
 * excepted (they spread along the ground), plus the root, so the ground sits at y = 0.
 */
function heroOutline(parts: Part[]): Vector3[] {
  const out: Vector3[] = [new Vector3(0, 0, 0)];
  const m = new Matrix4(), corner = new Vector3(), centre = new Vector3(), at = new Vector3();
  const leaf = floraMaterials().leaf;
  for (const p of parts) for (const mesh of [p.mesh, ...(p.extra ?? [])]) {
    if (mesh.material === leaf || p.thin) continue;
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!;
    box.getCenter(centre);
    const stride = Math.max(1, Math.floor(mesh.count / 40));
    for (let i = 0; i < mesh.count; i += stride) {
      mesh.getMatrixAt(i, m);
      at.setFromMatrixPosition(m);
      if (Math.hypot(at.x, at.z) > 0.6) continue;
      for (let c = 0; c < 8; c++) {
        corner.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).lerp(centre, 0.15);
        out.push(corner.clone().applyMatrix4(m));
      }
    }
  }
  return out;
}

const BUILDERS: Record<FloraFamily, (rand: Rand, genome: Genome) => Built> = { lantern: lanterns, tuft: tufts, jaw: jaws, maw: maws };

export function buildGarden(genome: Genome, family: FloraFamily): Creature {
  const started = performance.now();
  const key = (creatureKey(genome) ^ 0x6a09e667) >>> 0;
  const rand: Rand = (i, slot = 0) => unitAt(key, i, slot);
  onLand = genome.habitat.kind === 'terrestrial';
  const built = BUILDERS[family](rand, genome);

  const space = new Group();
  // The ground reaches far beyond the plants, so the frame's foreground and distance are soil.
  const groundReach = 7;
  flora.groundReach.value = groundReach;
  const mound = family === 'tuft' ? 1 : family === 'maw' ? 0.3 : 0.6;
  // Pebbles only in the desert: on moss at night they read as blobs.
  const groundParts: Part[] = family === 'maw' ? [pebbles(rand, 70, 0.6, mound)] : [];
  const meshes: Mesh[] = [...(onLand ? [] : [groundMesh(rand, groundReach, mound)]), ...built.still];
  const parts = [...built.parts, ...groundParts];
  for (const mesh of meshes) space.add(mesh);
  for (const p of parts) { space.add(p.mesh); for (const e of p.extra ?? []) space.add(e); }
  for (const p of parts) p.pose(0);
  built.outline.splice(0, built.outline.length, ...heroOutline(parts));

  const bounds = new Box3().setFromPoints(built.outline);
  const middle = bounds.getCenter(new Vector3());
  space.position.copy(middle).negate();
  bounds.translate(middle.clone().negate());
  const outline = built.outline.map((p) => p.clone().sub(middle));
  const extent = bounds.getSize(new Vector3());
  const size = Math.max(extent.x, extent.y, extent.z);
  const reach = 0.5 * extent.length();
  const waves = drawWaves(genome.move.field, size * 0.85);
  setWaves(waves);
  sway.bodyLength.value = size * 0.85;
  const group = new Group();
  group.add(space);
  const born = performance.now();
  const buildMs = born - started;
  let share = 1;
  const counts = parts.map((p) => p.mesh.count);

  return {
    genome,
    group,
    space,
    plan: 'flora',
    mode: 'rooted',
    bounds,
    size,
    outline,
    palette: built.palette,
    waves,
    reach,
    meanLength: size * 0.2,
    buildMs,
    timings: {},
    get instances() { return parts.reduce((sum, p) => sum + p.mesh.count, 0); },
    bakedMs: 0,
    work() {
      const t = (performance.now() - born) / 1000;
      flora.time.value = t;
      for (const p of parts) p.pose(t);
    },
    setDensity(value) {
      share = value;
      // Lower tiers draw fewer pebbles and beads; the plants themselves stay whole.
      parts.forEach((p, i) => {
        if (p.thin) p.mesh.count = Math.max(1, Math.round(counts[i] * share));
      });
    },
    dispose() {
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const p of parts) {
        for (const mesh of [p.mesh, ...(p.extra ?? [])]) {
          mesh.geometry.dispose();
          mesh.dispose();
        }
      }
    },
  };
}
