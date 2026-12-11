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
import type { Surface } from '../render/ground';
import type { LandRig } from '../render/land';
import forestPlate from './plates/forest.jpg';
import nightPlate from './plates/night.jpg';
import desertPlate from './plates/desert.jpg';
import { buildCarpet, type CarpetOptions, type Root } from './carpet';
import type { Sheet } from './clash';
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
/**
 * Frozen slices: the family is read from where the plan's form unit falls in its flora slice,
 * here in eighths. The jaw's quarter [0.5, 0.75) is retired for now (owner, 2026-12-11) and split
 * between lantern and tuft; every other seed keeps its family. `jaws` stays built, unreachable.
 */
export const FLORA_FAMILIES: readonly FloraFamily[] = ['lantern', 'lantern', 'tuft', 'tuft', 'lantern', 'tuft', 'maw', 'maw'];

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
  /** Where stems meet the ground (collars of soil and moss), and the carpet round them. */
  roots?: Root[];
  carpet?: CarpetOptions;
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
export const gardenStage: {
  rig: 'A' | 'B' | 'C' | 'N' | 'D';
  surface: Surface;
  /** The garden's own colours for the far backdrop and its discs, over the rig's. */
  backdrop?: Partial<LandRig>;
  /** How much of the ground's relief to keep under the garden's own carpet. */
  relief: number;
  /** How much of the ground's fine shading relief to keep (a carpet covers it; bare sand shows it). */
  detail: number;
  /** How far the bed sits under the garden's soil line, world units. */
  sink: number;
  /** The camera's offset from the subject, in place of the land default (LAND_VIEW). */
  view?: Vector3;
} = { rig: 'N', surface: 'soil', relief: 0.1, detail: 0.05, sink: 0.01 };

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
  // The foot swells where it enters the soil, as a living stem does (no pipe stuck in the ground).
  return smoothTube([root.clone().setY(root.y - r0 * 2), root, mid1, mid2, top], (t) => (r0 + (r1 - r0) * Math.sqrt(t)) * (1 + 0.6 * Math.exp(-t * 22)) * (t > 0.94 ? Math.sqrt(Math.max(0, 1 - ((t - 0.94) / 0.06) ** 2)) : 1), 30, radial);
}

// ---------------------------------------------------------------------------------------
// Family 1: gel lanterns

function lanterns(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  gardenStage.rig = 'N';
  gardenStage.surface = 'moss';
  gardenStage.relief = 0.05;
  // The same far forest as the tuft's, turned to a cold night blue (as the reference's foliage).
  gardenStage.backdrop = { low: '#03070c', high: '#0b1a2a', blot: '#27507a', warm: '#c0603a', discs: 0, discSize: 1.3, plate: nightPlate, plateLift: 0.05 };
  // As the owner's reference: icy blue petals, orange heart and spots, six petals in two whorls.
  const hue = 238 + (rand(0, 40) - 0.5) * 24;
  const warm = 42 + (rand(1, 40) - 0.5) * 16;
  const petals = 6;
  const L = 0.5;
  const petal: SlabShape = {
    // Soft and fluid: broad round blades, a slow wave along the margin, no short ripple, a body
    // thick enough that every edge rolls over.
    length: L, width: 0.6 + 0.1 * genome.plan.flare, cup: -0.3, curl: 0.1 + 0.1 * rand(4, 40), ruffle: 0.035, waves: 1.6, belly: 0.55, root: 0.16, point: 0.28,
    thick: 0.022, jitter: 0.55, ripple: 0.08, grooves: 7, groove: 0.12,
  };
  // Soft, rounded leaves (owner, round 7: "too square"): a broad belly, a round tip, smooth margins.
  const leafShape: SlabShape = { length: 0.46, width: 0.3, cup: -0.22, curl: 0.5, ruffle: 0.012, waves: 1.4, belly: 0.5, root: 0.14, point: 0.3, thick: 0.026, jitter: 0.25 };

  interface Bloom { top: Vector3; axis: Vector3; scale: number; spin: number; phase: number }
  const blooms: Bloom[] = [];
  const stems: BufferGeometry[] = [];
  const leaves: { at: Vector3; yaw: number; tilt: number; scale: number }[] = [];
  const outline: Vector3[] = [];
  const plants = [{ at: new Vector3(), scale: 1, yaw: rand(0, 1) * TAU }, ...companions(rand, 1 + Math.floor(rand(2, 40) * 2), 41)];
  const roots: Root[] = [];
  for (const [i, sp] of plants.entries()) {
    const h = (0.62 + 0.1 * rand(i, 44)) * sp.scale;
    const root = sp.at.clone();
    // The hero turns its face to the lens, as a flower turns to light; the others look about.
    const axis = i === 0
      ? UP.clone().multiplyScalar(0.55).addScaledVector(LENS, 0.85).normalize()
      : UP.clone().add(new Vector3(rand(i, 45) - 0.5, 0, rand(i, 46) - 0.5).multiplyScalar(1.4)).normalize();
    const top = root.clone().add(new Vector3((rand(i, 42) - 0.5) * 0.06, h, (rand(i, 43) - 0.5) * 0.06));
    stems.push(stemTo(root, top.clone().addScaledVector(axis, -0.03 * sp.scale), axis.clone().multiplyScalar(-0.05 * sp.scale), 0.022 * sp.scale, 0.016 * sp.scale));
    roots.push({ at: root.clone(), radius: 0.022 * sp.scale });
    blooms.push({ top, axis, scale: sp.scale, spin: sp.yaw, phase: rand(i, 47) * TAU });
    // Leaves fan out behind the bloom, never between it and the lens.
    const behind = Math.atan2(-LENS.x, -LENS.z);
    // Dense foliage at the foot (owner, round 3): two rings of broad leaves all round, the
    // outer lying low, the inner rising; only a narrow gap left towards the lens.
    for (let k = 0, count = 11 + Math.floor(rand(i, 48) * 4); k < count; k++) {
      const ring = k % 2;
      leaves.push({ at: root.clone().setY(0.012 + 0.03 * ring), yaw: behind + (k / count - 0.5) * 1.75 * Math.PI + (rand(k, 57 + i) - 0.5) * 0.3, tilt: ring ? 0.75 + 0.3 * rand(k, 58 + i) : 1.2 + 0.25 * rand(k, 58 + i), scale: sp.scale * (ring ? 0.75 : 0.95) * (0.85 + 0.35 * rand(k, 59 + i)) });
    }
    // Two leaves up the stem, under the bloom and behind it, framing it without touching it.
    for (let k = 0; k < 2; k++) {
      leaves.push({ at: root.clone().lerp(top, 0.38 + 0.14 * k), yaw: behind + (k - 0.5) * 1.4 + (rand(k, 60 + i) - 0.5) * 0.3, tilt: 1.05 + 0.2 * rand(k, 61 + i), scale: sp.scale * (0.95 + 0.25 * rand(k, 62 + i)) });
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

  // The outer whorl lies flatter (a shallow cup), the inner one is a deeper bowl: their margins
  // part where they overlap instead of rising into each other (owner, round 7).
  const outerGeos = variants({ ...petal, cup: -0.1 }, 1, 26, 34);
  const innerGeos = variants({ ...petal, cup: -0.36 }, 2, 26, 34);
  const outerW = variantMeshes(outerGeos, mats.gel, blooms.length * (petals / 2));
  const innerW = variantMeshes(innerGeos, mats.gel, blooms.length * (petals / 2));
  const outer = {
    set(i: number, m4: Matrix4) { const k = i % petals, n = Math.floor(i / petals) * (petals / 2) + (k >> 1); (k % 2 ? innerW : outerW).set(n, m4); },
    done() { outerW.done(); innerW.done(); },
    meshes: [...outerW.meshes, ...innerW.meshes],
  };
  const geoOf = (j: number, k: number) => (k % 2 ? innerGeos : outerGeos)[(j * (petals / 2) + (k >> 1)) % 3];
  // The centre as in the reference (owner, round 7: "a ball of lava, a sun"; too big and heavy): a
  // pale green column the petals and stamens spring from, crowned by a small low dome of fine,
  // glistening red-orange grains, a sixth of the bloom across, lit by the light, not a lamp.
  const receptacle = instanced(smoothLathe([[0.012, -0.07], [0.03, -0.055], [0.05, -0.03], [0.056, 0], [0.052, 0.03], [0.05, 0.06], [0.054, 0.072]], 20, 32, 14, 0.04), mats.wax, blooms.length);
  const grains = cap(640, 0.8);
  const boss = instanced(smoothLathe([[0, 0.13], [0.05, 0.127], [0.08, 0.11], [0.094, 0.085], [0.088, 0.064]], 14, 28), mats.pollen, blooms.length, false);
  const grain = instanced(new IcosahedronGeometry(1, 1), mats.pollen, blooms.length * grains.length, false);
  // Stamens are one piece each: a fine bowed filament that swells, at its tip, into its oval
  // anther (round 7: anthers placed apart from the bowed tip floated beside it).
  const stamenCount = 28;
  const stamen = smoothTube([0, 0.33, 0.66, 1].map((t) => new Vector3(0, t, 0.3 * t * t)), (t) => {
    const stalk = 0.011 * (1 - 0.35 * t);
    const bulb = 0.044 * Math.sqrt(Math.max(0, 1 - ((t - 0.925) / 0.075) ** 2));
    return Math.max(stalk, bulb);
  }, 30, 8);
  const filamentMesh = instanced(stamen, mats.anther, blooms.length * stamenCount, false);
  const bloomM = new Matrix4(), local = new Matrix4(), m = new Matrix4();
  const dir = new Vector3(), hook = new Vector3(), at = new Vector3(), q4 = new Quaternion(), s4 = new Vector3();
  const anthers: { dir: Vector3; length: number }[] = [];
  for (let k = 0; k < stamenCount; k++) {
    const a = (k / stamenCount) * TAU + 0.3 * rand(k, 49), spread = 0.45 + 0.6 * rand(k, 51);
    anthers.push({ dir: new Vector3(Math.cos(a) * spread, 1, Math.sin(a) * spread).normalize(), length: 0.2 + 0.1 * rand(k, 52) });
  }
  // Two whorls of three (the round 5 look the owner preferred): the outer three open wide, the
  // inner three, turned a sixth, stand more upright, so each rests over the gap between two outer
  // ones. Every petal springs from a ring under the centre, never from the axis.
  const petalAt = (out: Matrix4, j: number, k: number, breathe: number) => {
    const r = rand(k + j * 10, 46), inner = k % 2 === 1;
    const open = (inner ? 1.22 + 0.08 * r : 1.4 + 0.1 * r) + 0.08 * (breathe - 0.5);
    const size = (inner ? 0.84 : 1) * (0.94 + 0.1 * rand(k + j * 10, 54));
    const yaw = (k / petals) * TAU + 0.08 * (rand(k + j * 10, 47) - 0.5);
    const ring = inner ? 0.046 : 0.054;
    return poseMatrix(out, at.set(Math.sin(yaw) * ring, inner ? 0.006 + lifts[j] : -0.008, Math.cos(yaw) * ring), yaw, open, size, 0.06 * (r - 0.5));
  };
  // Petals may overlap, never pass through each other (owner, round 7). The whorls are nested:
  // seen along the bloom's axis, every inner petal lies wholly above every outer one wherever they
  // share a column, at every phase of the breathing. Each bloom's inner whorl is lifted by exactly
  // the deepest overlap found (vertex columns on a fine grid), plus a clearance; tools/petals.mjs
  // proves the result triangle against triangle and fails the build if any pair crosses.
  const lifts = blooms.map(() => 0);
  {
    const cell = 0.006, v = new Vector3(), pose = new Matrix4();
    blooms.forEach((_, j) => {
      let deficit = -Infinity;
      for (const breathe of [0, 0.25, 0.5, 0.75, 1]) {
        const high = new Map<number, number>(), low = new Map<number, number>();
        for (let k = 0; k < petals; k++) {
          const inner = k % 2 === 1, pos = geoOf(j, k).getAttribute('position');
          petalAt(pose, j, k, breathe);
          for (let n = 0; n < pos.count; n++) {
            v.fromBufferAttribute(pos, n).applyMatrix4(pose);
            const key = Math.round(v.x / cell) * 4096 + Math.round(v.z / cell);
            if (inner) low.set(key, Math.min(low.get(key) ?? Infinity, v.y));
            else high.set(key, Math.max(high.get(key) ?? -Infinity, v.y));
          }
        }
        // A column and its eight neighbours, so a thin edge between two samples is not missed.
        for (const [key, y] of low) {
          for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
            const h = high.get(key + dx * 4096 + dz);
            if (h !== undefined) deficit = Math.max(deficit, h - y);
          }
        }
      }
      // Where they come close, the margins' rounded rims fall between the sampled columns: keep
      // a clearance of 8 mm (in bloom units) over the closest approach, whatever its sign.
      lifts[j] = Math.max(0, deficit + 0.008);
    });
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
          for (let k = 0; k < petals; k++) outer.set(j * petals + k, m.multiplyMatrices(bloomM, petalAt(local, j, k, breathe)));
          for (let k = 0; k < grains.length; k++) {
            const g = grains[k];
            local.compose(at.copy(g).multiplyScalar(0.092).setY(g.y * 0.066 + 0.07), q4.identity(), s4.setScalar(0.005 + 0.0025 * rand(k, 56)));
            grain.setMatrixAt(j * grains.length + k, m.multiplyMatrices(bloomM, local));
          }
          anthers.forEach((an, k) => {
            dir.copy(an.dir);
            dir.x += 0.04 * Math.sin(t * 0.5 + k);
            hook.set(an.dir.x, 0, an.dir.z);
            if (hook.lengthSq() < 1e-6) hook.set(1, 0, 0);
            aim(local, at.set(an.dir.x * 0.045, 0.05, an.dir.z * 0.045), dir, hook, an.length);
            filamentMesh.setMatrixAt(j * stamenCount + k, m.multiplyMatrices(bloomM, local));
          });
        });
        outer.done();
        for (const mesh of [receptacle, boss, grain, filamentMesh]) mesh.instanceMatrix.needsUpdate = true;
      },
    },
    ...outer.meshes.slice(1).map((mesh) => ({ mesh, pose() {} })),
    { mesh: receptacle, pose() {} },
    { mesh: boss, pose() {} },
    { mesh: grain, pose() {} },
    { mesh: filamentMesh, pose() {} },
    // Neighbouring leaves alternate lighter and darker (owner, round 7).
    ...slabPart(variants(leafShape, 20, 14, 22), mats.leaf, leaves.filter((_, n) => n % 2 === 0)),
    ...slabPart(variants(leafShape, 21, 14, 22), mats.leafDark, leaves.filter((_, n) => n % 2 === 1)),
  ];
  const palette = makePalette({
    gel: oklch(0.56, 0.13, hue), heart: oklch(0.72, 0.19, warm), speck: oklch(0.76, 0.19, warm + 6), rim: oklch(0.84, 0.09, hue - 30),
    wax: oklch(0.8, 0.09, 140), flush: oklch(0.6, 0.12, warm), maw: oklch(0.7, 0.15, warm), leaf: oklch(0.56, 0.08, 228),
    horn: oklch(0.8, 0.1, warm), beadA: oklch(0.74, 0.2, warm), beadB: oklch(0.62, 0.22, warm - 25),
    soil: oklch(0.2, 0.02, 60), moss: oklch(0.3, 0.05, hue - 90), backdrop: oklch(0.2, 0.06, hue - 5), edge: oklch(0.08, 0.04, hue), night: true,
    powers: { heart: 1.5, speck: 6, speckShare: 0.32 + 0.15 * rand(5, 40), rim: 0.6, maw: 1, bead: 4 },
  });
  flora.frost.value = 0.7;
  flora.leafBloom.value = 0;
  flora.gelGlow.value = 0.45;
  flora.leafGlow.value = 0.5;
  // The stem as in the reference: pale clear gel, lit along its edges, never a dark rod.
  flora.glass.value = 0.35;
  flora.stalkTip.value = 0;
  // Teal moss (owner, round 5: too brown), with the heart's glow pooled warm on it as in round 5
  // (owner, soil review: "more lit"); the leaves stay cold blue above it.
  ground({ moss: oklch(0.56, 0.11, 165), moss2: oklch(0.46, 0.09, 180), stone: oklch(0.42, 0.015, 250), seta: oklch(0.45, 0.08, 190), pool: 1.6, poolReach: 0.45 });
  return { parts, still: [still(mergeGeometries(stems), mats.wax)], outline, palette, roots, carpet: { shoots: 30000, reach: 2, height: 0.045, stones: 30, grit: 400, setae: 28 } };
}

/** Colours of the ground cover, and the plants' glow pooled round their feet. */
function ground(c: { moss: ReturnType<typeof oklch>; moss2: ReturnType<typeof oklch>; stone: ReturnType<typeof oklch>; seta: ReturnType<typeof oklch>; pool: number; poolReach: number }) {
  flora.moss.value.copy(c.moss);
  flora.moss2.value.copy(c.moss2);
  flora.stone.value.copy(c.stone);
  flora.seta.value.copy(c.seta);
  flora.pool.value = c.pool;
  flora.poolReach.value = c.poolReach;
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
  gardenStage.relief = 0.05;
  // Night forest behind (owner, round 3, after the reference): dark ground, emerald, teal at the top,
  // big teal discs and a denser emerald layer lower down, all drifting very slowly.
  // Shot from low, as the reference: the horizon sinks behind the moss and the forest fills the frame.
  gardenStage.view = new Vector3(0.3, 0.1, 1);
  gardenStage.backdrop = { low: '#071a12', high: '#0f3a3a', mid: '#0d3d24', blot: '#3fc0b0', warm: '#d8406a', discs: 0, discSize: 0.9, forest: 0, plate: forestPlate, plateLift: 0.08 };
  const hue = 345 + (rand(0, 60) - 0.5) * 50;
  interface Head { root: Vector3; ctrl: Vector3[]; top: Vector3; axis: Vector3; scale: number; phase: number; turn: number; spin: number }
  const heads: Head[] = [];
  const stems: BufferGeometry[] = [];
  const outline: Vector3[] = [];
  const roots: Root[] = [];
  const n = 9 + Math.floor(rand(1, 60) * 4);
  for (let i = 0; i < n; i++) {
    const a = rand(i, 62) * TAU, r = 0.1 * Math.sqrt(rand(i, 63));
    const root = new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
    // Staggered heights, one or two well above the rest, a few low ones in front.
    const h = (0.32 + 0.75 * rand(i, 64) ** 1.4) * (0.85 + 0.3 * genome.plan.tall) * (i === 0 ? 1.25 : 1);
    const out = new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(h * (0.15 + 0.3 * rand(i, 65)));
    const sway = new Vector3(rand(i, 66) - 0.5, 0, rand(i, 67) - 0.5).multiplyScalar(h * 0.2);
    // An S: out from the clump, back a little, out again under the head.
    const top = root.clone().add(out).setY(h);
    const lean = out.clone().normalize().setY(1).normalize();
    // Heads face the sky as goblets (owner, round 5: discs turned to the lens hid where the stalk
    // joins); only a little lean with the stalk and towards the lens.
    const axis = lean.multiplyScalar(0.3).addScaledVector(LENS, 0.12).add(UP).normalize();
    // The stalk's last stretch runs along the head's own axis, so stalk and head are one line.
    const ctrl = [root.clone().setY(-0.02), root, root.clone().addScaledVector(out, 0.2).add(sway).setY(h * 0.35), root.clone().addScaledVector(out, 0.55).sub(sway).setY(h * 0.7), top.clone().addScaledVector(axis, -h * 0.1), top];
    const scale = (0.75 + 0.5 * rand(i, 68)) * (0.7 + 0.5 * h);
    const rad = 0.0075 * (0.8 + 0.4 * scale);
    // The foot swells into the moss it grows from.
    stems.push(smoothTube(ctrl, (t) => rad * (1.25 - 0.45 * t) * (1 + 0.9 * Math.exp(-t * 26)), 30, 10));
    // The stalk flows on into a fleshy receptacle, the same gel, no collar (owner, round 6: heads
    // floated on their stalks): from the stalk's own width it swells and rounds over at the top.
    const r0 = rad * 0.8, k = scale;
    // (Round 8: a calyx, not a knob. It starts down the stalk at the stalk's own width, overlapping
    // it, and widens like a goblet's foot to where the rays leave.)
    const bulb = smoothLathe([[r0 * 0.96, -0.04 * k], [r0 * 1.05, -0.026 * k], [r0 * 1.5, -0.014 * k], [0.011 * k, -0.002 * k], [0.017 * k, 0.012 * k], [0.02 * k, 0.022 * k], [0.015 * k, 0.029 * k], [0.005 * k, 0.033 * k], [0.0005, 0.034 * k]], 22, 16);
    {
      // Its shading carries on from the stalk's top (uv.y near 1), never restarting at its foot.
      const uvs = bulb.getAttribute('uv') as BufferAttribute;
      for (let j = 0; j < uvs.count; j++) uvs.setY(j, 0.97 + 0.03 * uvs.getY(j));
    }
    bulb.applyMatrix4(frame(new Matrix4(), top, axis, 0, 1));
    stems.push(bulb);
    roots.push({ at: root.clone(), radius: rad * 1.6 });
    heads.push({ root, ctrl, top: top.clone().addScaledVector(axis, 0.016 * scale), axis, scale, phase: rand(i, 69) * TAU, turn: 0.03 + 0.04 * rand(i, 70), spin: rand(i, 71) * TAU });
    outline.push(top.clone().add(new Vector3(0, 0.1 * scale, 0)), top.clone().add(new Vector3(0.12 * scale, 0, 0)), top.clone().add(new Vector3(-0.12 * scale, 0, 0)));
  }
  outline.push(new Vector3(0, 0, 0.15), new Vector3(0, 0, -0.15));
  // Tallest heads first: the taller half are mature (open, pale blue), the lower ones young
  // (smaller, closer, warm orange), as in the owner's reference.
  heads.sort((a, b) => b.top.y - a.top.y);
  const mature = Math.ceil(heads.length * 0.5);
  // Each head: a cup of small elongated flasks of clear gel, open at the truncated top; an outer
  // spreading ring and an inner upright one.
  // Slimmer rays with a small flared mouth (round 5: the old lips read as cyan balls).
  // Round 7 (owner: "rigid like fireworks, not organic flasks"): soft filaments that bow outwards
  // and droop under their own weight, slim in the middle, ending in a swollen, rounded bulb.
  // Round 8 (owner: "make the calyxes wider, like champagne flutes, not just pistils; remember
  // the transparency"): each ray is a hollow glass flute, a slender foot that widens slowly and
  // opens at the top into a wide mouth with a fluted rim, its inner wall glowing; it bows outwards
  // and droops a little under its own weight.
  const flask = smoothLathe([[0.01, -0.02], [0.01, 0.25], [0.014, 0.5], [0.026, 0.7], [0.05, 0.87], [0.08, 0.975], [0.086, 1.0], [0.08, 1.006], [0.07, 0.985], [0.045, 0.9], [0.02, 0.78], [0.003, 0.68]], 22, 14, 7, 0.06);
  {
    const pos = flask.getAttribute('position') as BufferAttribute, uvs = flask.getAttribute('uv') as BufferAttribute;
    for (let n = 0; n < pos.count; n++) {
      const y = pos.getY(n);
      // Shading runs with height (the inner wall reads as the glowing top), and the flute bows.
      uvs.setY(n, Math.min(1, Math.max(0, y)));
      pos.setZ(n, pos.getZ(n) + 0.36 * Math.max(y, 0) ** 2);
      pos.setY(n, y - 0.05 * Math.max(y, 0) ** 3);
    }
    flask.computeVertexNormals();
  }
  const outerN = 28, innerN = 12, per = outerN + innerN;
  const calyx = instanced(flask, mats.calyx, heads.length * per);
  flora.calyxPer.value = per;
  flora.matureHeads.value = mature;
  const core = instanced(new IcosahedronGeometry(1, 2), mats.anther, heads.length, false);
  const m = new Matrix4(), hm = new Matrix4(), local = new Matrix4(), tip = new Vector3(), off = new Vector3(), at = new Vector3();
  const parts: Part[] = [
    {
      mesh: calyx,
      pose(t) {
        flora.breath.value = 0.5 + 0.5 * Math.sin((t / 8) * TAU);
        heads.forEach((h, i) => {
          // The head tracks slowly round, a few degrees: a stalk turning towards something.
          // It turns on its own receptacle, never sliding off the stalk.
          const k = Math.sin((t / 9) * TAU + h.phase), l = Math.sin((t / 13) * TAU + h.phase * 1.7);
          off.copy(h.axis).add(tip.set(k, 0, l).multiplyScalar(h.turn * 2)).normalize();
          frame(hm, h.top, off, h.spin, h.scale);
          const open = 0.06 * Math.sin((t / 8) * TAU + h.phase);
          // Young heads are smaller and still half closed.
          const young = i >= mature, shut = young ? 0.55 : 1, size = young ? 0.72 : 1;
          for (let s = 0; s < per; s++) {
            const ring = s < outerN;
            const idx = ring ? s : s - outerN;
            const a = (idx / (ring ? outerN : innerN)) * TAU + (ring ? 0 : 0.5) + 0.12 * rand(s + i * 50, 72);
            // A goblet of rays: the outer ring rises at half a right angle and more, the inner nearly upright.
            const tilt = (ring ? 0.5 + 0.35 * rand(s + i * 50, 73) + open : 0.12 + 0.25 * rand(s + i * 50, 74) + open * 0.5) * shut;
            // Lengths and thicknesses differ; a wide sideways roll lets neighbours cross.
            const len = size * (ring ? 0.17 : 0.12) * (0.7 + 0.55 * rand(s + i * 50, 75));
            const wid = size * (ring ? 0.16 : 0.12) * (0.75 + 0.5 * rand(s + i * 50, 77));
            eu.set(tilt, a, (rand(s + i * 50, 76) - 0.5) * 0.9, 'YXZ');
            local.compose(at.set(0, ring ? -0.004 : 0.002, 0), q.setFromEuler(eu), s3.set(wid, len, wid));
            calyx.setMatrixAt(i * per + s, m.multiplyMatrices(hm, local));
          }
          local.compose(at.set(0, 0.02, 0), new Quaternion(), new Vector3(0.024, 0.02, 0.024));
          core.setMatrixAt(i, m.multiplyMatrices(hm, local));
        });
        calyx.instanceMatrix.needsUpdate = true;
        core.instanceMatrix.needsUpdate = true;
      },
    },
    { mesh: core, pose() {} },
  ];
  const palette = makePalette({
    gel: oklch(0.7, 0.14, hue), heart: oklch(0.88, 0.1, 350), speck: oklch(0.85, 0.1, hue), rim: oklch(0.88, 0.09, 210),
    wax: oklch(0.9, 0.03, 15), flush: oklch(0.7, 0.1, hue), maw: oklch(0.75, 0.12, hue), leaf: oklch(0.35, 0.06, 150),
    horn: oklch(0.85, 0.08, hue), beadA: oklch(0.72, 0.2, 20), beadB: oklch(0.82, 0.12, 195),
    soil: oklch(0.22, 0.03, 80), moss: oklch(0.5, 0.1, 100), backdrop: oklch(0.24, 0.06, 195), edge: oklch(0.08, 0.035, 210), night: true,
    powers: { heart: 2.6, speck: 2, speckShare: 0.08, rim: 0.45, maw: 1, bead: 4 },
  });
  flora.frost.value = 0.25;
  flora.leafBloom.value = 0;
  flora.gelGlow.value = 0.5;
  flora.glass.value = 0.15;
  // Softer and as the reference (owner, round 4): magenta-pink hearts, lilac-blue rims on the
  // mature heads, coral-pink young ones; the rims lit, never burnt.
  flora.tipGlow.value = 0.95;
  flora.stalkTip.value = 0;
  flora.stalkHeart.value = 1;
  // As the reference (owner, round 5): every head pink-white at the heart, rays turning cyan at the tips;
  // the young ones stay pinker.
  flora.young.value.copy(oklch(0.74, 0.15, 0));
  flora.mature.value.copy(oklch(0.82, 0.12, 215));
  ground({ moss: oklch(0.55, 0.13, 150), moss2: oklch(0.42, 0.1, 160), stone: oklch(0.38, 0.02, 60), seta: oklch(0.5, 0.15, 10), pool: 1.2, poolReach: 0.45 });
  return { parts, still: [still(mergeGeometries(stems), mats.stalk)], outline, palette, roots, carpet: { shoots: 30000, reach: 1.8, height: 0.05, stones: 24, grit: 400, setae: 0, hummock: 0.13, sprouts: 26 } };
}

// ---------------------------------------------------------------------------------------
// Family 3: carnivorous jaws

function jaws(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  gardenStage.rig = 'C';
  gardenStage.surface = 'moss';
  gardenStage.relief = 0.05;
  // A terrarium under warm lights: green dark, out-of-focus leaves, warm points of light.
  gardenStage.backdrop = { low: '#060d08', high: '#15301b', blot: '#3d6a36', warm: '#ffc070', discs: 1.3, discSize: 1.1 };
  const coldInside = rand(0, 80) < 0.4;
  const hue = 22 + (rand(1, 80) - 0.5) * 24;
  // A Venus flytrap's leaf (Dionaea): a flat winged petiole lying low, a short bare midrib, then
  // the trap, two kidney-shaped lobes hinged on the midrib, opening up like a book, a row of
  // fine cilia along each margin that interlock when it shuts, three trigger hairs inside each
  // lobe. The cilia are a quarter of the lobe's reach, no more: they are hairs, not fangs.
  const petiole: SlabShape = { length: 0.3, width: 0.13, cup: 0.12, curl: 0.25, ruffle: 0.01, waves: 2, belly: 0.72, root: 0.18, point: 0.55, thick: 0.012, jitter: 0.6 };
  // A shallow bowl: convex outside, the margin curling in towards the other lobe.
  const lobe: SlabShape = { length: 0.2, width: 0.27 + 0.05 * genome.plan.flare, cup: 0.1, curl: 0.55, ruffle: 0.004, waves: 2, belly: 0.32, root: 0.9, point: 0, thick: 0.014, jitter: 0.5, dome: 0.07, ripple: 0.2 };
  interface Trap { centre: Vector3; axis: Vector3; normal: Vector3; scale: number; period: number; phase: number; wide: number }
  const traps: Trap[] = [];
  const petioles: { at: Vector3; dir: Vector3; scale: number }[] = [];
  const ribs: BufferGeometry[] = [];
  const roots: Root[] = [];
  const outline: Vector3[] = [];
  const plants = [{ at: new Vector3(), scale: 1, yaw: rand(0, 81) * TAU }, ...companions(rand, Math.floor(rand(2, 80) * 3), 81)];
  const flat = LENS.clone().setY(0).normalize();
  const pm = new Matrix4(), tip = new Vector3();
  for (const [i, sp] of plants.entries()) {
    const count = 4 + Math.floor(rand(i, 82) * 3);
    roots.push({ at: sp.at.clone(), radius: 0.03 * sp.scale });
    // The hero's first leaf reaches across in front of the lens, so its trap's hinge runs across
    // the view and the open trap turns its inside to the lens; the rest share the circle round it.
    const yaw0 = i === 0 ? Math.atan2(flat.z, flat.x) + (rand(0, 79) < 0.5 ? -1 : 1) * 1.15 : sp.yaw;
    for (let k = 0; k < count; k++) {
      const yaw = yaw0 + (k / count) * TAU + (k === 0 ? 0 : (rand(k + i * 10, 83) - 0.5) * 0.5);
      const out = new Vector3(Math.cos(yaw), 0, Math.sin(yaw));
      const scale = sp.scale * (k === 0 && i === 0 ? 1.2 : 0.75 + 0.35 * rand(k + i * 10, 84));
      const beta = 0.22 + 0.3 * rand(k + i * 10, 85);
      const dir = out.clone().multiplyScalar(Math.cos(beta)).addScaledVector(UP, Math.sin(beta));
      const at = sp.at.clone().addScaledVector(out, 0.012 * sp.scale).setY(0.004);
      petioles.push({ at, dir, scale });
      aim(pm, at, dir, UP, scale);
      tip.copy(sheetPoint(petiole, 0.5, 0.96, new Vector3())).applyMatrix4(pm);
      // The trap stands up from the leaf's end, its mouth turned to the sky (the hero's, to the lens).
      const gamma = beta + 0.12 + 0.2 * rand(k + i * 10, 86);
      const axis = out.clone().multiplyScalar(Math.cos(gamma)).addScaledVector(UP, Math.sin(gamma));
      const normal = UP.clone().addScaledVector(axis, -UP.dot(axis));
      if (i === 0 && k === 0) normal.addScaledVector(LENS, 1.2);
      normal.addScaledVector(axis, -normal.dot(axis)).normalize();
      const neck = 0.03 * scale, hinge = lobe.width * 0.475 * scale;
      const centre = tip.clone().addScaledVector(axis, neck + hinge * 0.5);
      // The bare midrib: from inside the petiole's end, along the hinge, closing at the far end.
      ribs.push(smoothTube([tip.clone().addScaledVector(dir, -0.02 * scale), tip.clone(), tip.clone().addScaledVector(axis, neck), centre.clone().addScaledVector(axis, hinge * 0.5)], (t) => 0.007 * scale * (1.4 - 0.6 * t) * (t > 0.94 ? Math.sqrt(Math.max(0, 1 - ((t - 0.94) / 0.06) ** 2)) : 1), 16, 8));
      const hero = i === 0 && k === 0;
      const period = hero ? 26 : 11 + 6 * rand(k + i * 10, 87);
      traps.push({
        // The hero is wide open when the garden appears, and holds so for a long breath.
        centre, axis, normal, scale, period, phase: hero ? 1.6 + period * 0.45 : rand(k + i * 10, 88) * 17,
        // Some traps hardly open: they have fed, or are still young.
        wide: k === 0 && i === 0 ? 1 : rand(k + i * 10, 89) < 0.3 ? 0.12 : 0.6 + 0.4 * rand(k + i * 10, 90),
      });
    }
  }
  // Cilia on each lobe's two margins; trigger hairs on its inner face.
  const margin: { at: Vector3; out: Vector3; size: number }[] = [];
  const perSide = 13;
  const pa = new Vector3(), pb = new Vector3();
  for (let k = 0; k < perSide * 2; k++) {
    const side = k < perSide ? 0 : 1;
    const v = 0.12 + 0.86 * ((k % perSide) + 0.5) / perSide;
    sheetPoint(lobe, side, v, pa);
    sheetPoint(lobe, side === 0 ? 0.08 : 0.92, v, pb);
    margin.push({ at: pa.clone(), out: pa.clone().sub(pb).normalize(), size: (0.75 + 0.35 * Math.sin(Math.PI * v)) * (0.85 + 0.3 * rand(k, 91)) });
  }
  const triggers = [[0.38, 0.32], [0.62, 0.34], [0.5, 0.5]].map(([u, v]) => sheetPoint(lobe, u, v, new Vector3()).add(new Vector3(0, 0, lobe.thick * 0.45)));
  const cilium = smoothTube([-0.15, 0, 0.33, 0.66, 1].map((t) => new Vector3(0, t, 0.3 * Math.max(t, 0) ** 2)), (t) => {
    const s = t * 1.15 - 0.15;
    return 0.028 * Math.min(1, 1 - s) ** 0.9 * (1 + 1.3 * Math.exp(-Math.max(s, 0) * 10)) + 0.003;
  }, 12, 6);
  const lobes = variantMeshes(variants(lobe, 40, 24, 24), mats.meat, traps.length * 2);
  const cilia = instanced(cilium, mats.horn, traps.length * 2 * margin.length);
  const hairs = instanced(filament(1, 0.06, 0.1, 5), mats.horn, traps.length * 2 * triggers.length, false);
  const m = new Matrix4(), lm = new Matrix4(), tm = new Matrix4();
  const d = new Vector3(), inward = new Vector3(0, 0, 1), side = new Vector3(), ly = new Vector3(), lz = new Vector3(), lx = new Vector3(), o = new Vector3();
  /** Opening of a trap at time t: shut, slowly opens over seconds, holds trembling, snaps in a quarter second. */
  const opening = (j: Trap, t: number) => {
    const c = (t + j.phase) % j.period;
    const shut = 1.6, opened = shut + j.period * 0.45, snapAt = j.period - 0.2;
    if (c < shut) return 0.04;
    if (c < opened) return 0.04 + (j.wide - 0.04) * ease((c - shut) / (opened - shut));
    if (c < snapAt) return j.wide + 0.02 * Math.sin(c * 5);
    const s = (c - snapAt) / 0.2;
    return j.wide + (0.04 - j.wide) * s * s;
  };
  const parts: Part[] = [
    {
      mesh: lobes.meshes[0],
      pose(t) {
        let n = 0, h = 0;
        traps.forEach((j, i) => {
          // The hero starts open, so the first look is into the trap.
          const open = opening(j, t);
          if (i === 0) flora.breath.value = open / j.wide;
          const theta = 0.05 + 0.55 * open;
          side.crossVectors(j.axis, j.normal);
          for (let s = -1; s <= 1; s += 2) {
            // Each lobe: +y from the hinge to the margin, +z (the cupped inner face) towards the other.
            ly.copy(j.normal).multiplyScalar(Math.cos(theta)).addScaledVector(side, s * Math.sin(theta));
            lz.copy(side).multiplyScalar(-s * Math.cos(theta)).addScaledVector(j.normal, Math.sin(theta));
            lx.crossVectors(ly, lz);
            o.copy(j.centre).addScaledVector(side, s * 0.005 * j.scale);
            lm.makeBasis(lx.multiplyScalar(j.scale), ly.multiplyScalar(j.scale), lz.multiplyScalar(j.scale)).setPosition(o);
            lobes.set(n / margin.length, lm);
            for (const mg of margin) {
              d.copy(mg.out).multiplyScalar(0.92).add(inward.clone().multiplyScalar(0.3)).normalize();
              aim(tm, mg.at, d, inward, 0.055 * mg.size);
              cilia.setMatrixAt(n++, m.multiplyMatrices(lm, tm));
            }
            for (const at of triggers) {
              aim(tm, at, inward, UP, 0.022);
              hairs.setMatrixAt(h++, m.multiplyMatrices(lm, tm));
            }
          }
        });
        lobes.done();
        cilia.instanceMatrix.needsUpdate = true;
        hairs.instanceMatrix.needsUpdate = true;
      },
    },
    ...lobes.meshes.slice(1).map((mesh) => ({ mesh, pose() {} })),
    { mesh: cilia, pose() {} },
    { mesh: hairs, pose() {} },
    ...petioleParts(variants(petiole, 50, 12, 18), mats.leaf, petioles),
  ];
  for (let k = 0; k < 10; k++) outline.push(new Vector3(Math.cos((k / 10) * TAU) * 0.3, 0.05, Math.sin((k / 10) * TAU) * 0.3));
  // Most traps are red inside; some stay green-gold all through, as some flytraps do.
  const inside = coldInside ? oklch(0.74, 0.14, 112) : oklch(0.6, 0.2, hue + 8);
  const palette = makePalette({
    gel: oklch(0.6, 0.1, hue), heart: inside, speck: inside, rim: oklch(0.7, 0.08, hue),
    // Outside green going red at the margins; inside red, glistening; cilia green-gold to red.
    wax: oklch(0.52, 0.11, 130), flush: oklch(0.45, 0.15, hue), maw: inside, leaf: oklch(0.46, 0.11, 135),
    horn: oklch(0.66, 0.12, 118), beadA: coldInside ? oklch(0.8, 0.12, 195) : oklch(0.78, 0.16, 50), beadB: oklch(0.8, 0.14, 120),
    soil: oklch(0.22, 0.025, 70), moss: oklch(0.5, 0.12, 128), backdrop: oklch(0.22, 0.05, 150), edge: oklch(0.07, 0.03, 160), night: true,
    powers: { heart: 2, speck: 2, speckShare: 0, rim: 0.4, maw: coldInside ? 2.4 : 1.9, bead: 5 },
  });
  flora.frost.value = 0;
  flora.leafBloom.value = 0;
  flora.gelGlow.value = 0;
  ground({ moss: oklch(0.5, 0.12, 128), moss2: oklch(0.4, 0.09, 95), stone: oklch(0.4, 0.015, 70), seta: oklch(0.45, 0.12, 30), pool: 0.5, poolReach: 0.35 });
  return {
    parts, still: [still(mergeGeometries(ribs), mats.wax)], outline, palette, roots,
    carpet: { shoots: 22000, reach: 1.6, height: 0.035, stones: 20, grit: 300, setae: 30 },
  };
}

/** Petioles: leaf slabs posed by their own aim (along the leaf, upper face to the sky). */
function petioleParts(geos: BufferGeometry[], material: Material, list: { at: Vector3; dir: Vector3; scale: number }[]): Part[] {
  const v = variantMeshes(geos, material, list.length);
  const m = new Matrix4();
  list.forEach((l, i) => v.set(i, aim(m, l.at, l.dir, UP, l.scale)));
  v.done();
  return v.meshes.map((mesh) => ({ mesh, pose() {} }));
}

// ---------------------------------------------------------------------------------------
// Family 4: desert maws (since round 6 the trumpet anemone)

function maws(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  // Dusk on dried, cracked mud (owner's reference): soft pink light, no hard shadows, a crust of
  // plates and grit sharp round the plant, blurred rock masses and a salmon sky behind. Shot from
  // the ground, so the horizon sits low and the far crust melts within a hand's width.
  gardenStage.rig = 'D';
  gardenStage.surface = 'crust';
  gardenStage.relief = 1;
  gardenStage.detail = 1;
  gardenStage.sink = 0.004;
  gardenStage.view = new Vector3(0.3, 0.05, 1);
  // Round 5: a photographed dusk canyon (Codex plate) in place of the painted rocks and shrub.
  gardenStage.backdrop = { low: '#8a6f6c', high: '#f2a596', blot: '#768aa3', discs: 0, plate: desertPlate, plateLift: 0.02 };
  // Round 6 (owner chose the Codex specimen "trumpet anemone" over the hooked maw): a clump of three
  // to five thick waxy tubes from one felted rosette, each widening upwards and opening into a mouth
  // ringed by short, thick, blunt tentacles that curl outwards; a deep red throat. Nothing thin.
  const flushHue = 8 + (rand(0, 100) - 0.5) * 16;
  // Tube: a ribbed column, unit height, widening to the rim, then turning in and down into a closed
  // throat (the lathe runs on past the rim, so the mouth is a funnel, not a hole).
  // (Round 7, after the specimen: a trumpet, slim at the foot, widening slowly, flaring at the top,
  // and bowed outwards as it rises.)
  const BOW = 0.045;
  const tube = smoothLathe([[0.016, -0.03], [0.017, 0.2], [0.019, 0.45], [0.023, 0.65], [0.03, 0.8], [0.04, 0.92], [0.05, 0.985], [0.046, 1.003], [0.033, 0.975], [0.016, 0.88], [0.002, 0.82]], 60, 48, 28, 0.03);
  {
    const pos = tube.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + BOW * Math.max(pos.getY(i), 0) ** 2);
    tube.computeVertexNormals();
  }
  // Tentacle: a blunt finger, thick at the root, rising then curling outwards, its tip rounded.
  // (Codex review, round 6: lobes that roll outwards and hook down, not upright nubs.)
  const finger = smoothTube([[0, -0.12, 0], [0, 0, 0], [0, 0.34, 0.06], [0, 0.56, 0.3], [0, 0.55, 0.62], [0, 0.36, 0.84]].map(([x, y, z]) => new Vector3(x, y, z)), (t) => {
    const cap = t > 0.8 ? Math.sqrt(Math.max(0, 1 - ((t - 0.8) / 0.2) ** 2)) : 1;
    return 0.19 * (1 - 0.25 * Math.max(t, 0)) * cap * (1 + 0.5 * Math.exp(-Math.max(t, 0) * 12));
  }, 20, 10);
  {
    // Root pink, tips pale and clear: uv.y turned round (1 at the root, flushed by the wax material).
    const uvs = finger.getAttribute('uv') as BufferAttribute;
    // Rose at the foot, fading to milky ivory at the tip (round 8: the old mapping put the
    // tentacles' feet in the throat's crimson, so they read dark and dull).
    for (let i = 0; i < uvs.count; i++) uvs.setY(i, 0.6 - 0.5 * uvs.getY(i));
  }
  interface Trumpet { base: Vector3; axis: Vector3; H: number; width: number; spin: number; phase: number; ring: number }
  const list: Trumpet[] = [];
  const leaves: { at: Vector3; yaw: number; tilt: number; scale: number }[] = [];
  const outline: Vector3[] = [];
  const roots: Root[] = [];
  // One clump only (owner, round 8: the companions set far behind blurred into a ghostly
  // "reflection, a duplicate" of the plant in the background).
  const clumps = [{ at: new Vector3(), scale: 1, yaw: 0 }];
  for (const [i, sp] of clumps.entries()) {
    const count = 3 + Math.floor(rand(i, 120) * 3);
    for (let k = 0; k < count; k++) {
      const a = (k / count) * TAU + rand(k + i * 10, 121) * 0.8 + sp.yaw;
      const out = new Vector3(Math.cos(a), 0, Math.sin(a));
      const base = sp.at.clone().addScaledVector(out, (k === 0 ? 0.006 : 0.03) * sp.scale);
      // The first and tallest stands nearly upright, its mouth tipped a little to the lens; the
      // others lean out from the clump, lower and lower.
      const H = (k === 0 ? 0.34 : 0.13 + 0.14 * rand(k + i * 10, 122)) * (0.85 + 0.3 * genome.plan.tall) * sp.scale;
      const axis = UP.clone().addScaledVector(out, k === 0 ? 0.08 : 0.35 + 0.35 * rand(k + i * 10, 123)).addScaledVector(LENS, k === 0 ? 0.3 : 0.18).normalize();
      const width = (k === 0 ? 1 : 0.78 + 0.18 * rand(k + i * 10, 124)) * (0.9 + 0.2 * genome.plan.flare) * sp.scale;
      list.push({ base, axis, H, width, spin: a, phase: rand(k + i * 10, 126) * TAU, ring: 12 + Math.floor(rand(k + i * 10, 127) * 4) });
      roots.push({ at: base.clone(), radius: 0.03 * width });
      if (i === 0) {
        const top = base.clone().addScaledVector(axis, H);
        for (let j = 0; j < 6; j++) outline.push(top.clone().add(new Vector3(Math.cos((j / 6) * TAU) * 0.09, 0.05, Math.sin((j / 6) * TAU) * 0.09)));
      }
    }
    // A low rosette of narrow felted grey-green leaves round the tubes' feet.
    rosette(leaves, rand, sp.at.clone().setY(0.006), 20 + Math.floor(rand(i, 106) * 5), 0.52 * sp.scale, 110 + i * 3, 0.9);
    if (i === 0) outline.push(sp.at.clone().setY(0.02), sp.at.clone().add(new Vector3(0.16, 0.02, 0)), sp.at.clone().add(new Vector3(-0.16, 0.02, 0)));
  }
  const ringTotal = list.reduce((n, p) => n + p.ring, 0);
  const tubes = instanced(tube, mats.wax, list.length);
  const fingers = instanced(finger, mats.wax, ringTotal);
  const m = new Matrix4(), plant = new Matrix4(), local = new Matrix4(), shape = new Matrix4(), at = new Vector3(), dir = new Vector3(), hook = new Vector3();
  const parts: Part[] = [
    {
      mesh: tubes,
      pose(t) {
        let f = 0;
        list.forEach((p, i) => {
          // Each tube sways a little on its own, slowly; the tentacles open and close as it breathes.
          const sway = 0.04 * Math.sin((t / 12) * TAU + p.phase);
          frame(plant, p.base, p.axis, p.spin + sway, 1);
          tubes.setMatrixAt(i, m.multiplyMatrices(plant, shape.makeScale(p.width, p.H, p.width)));
          const breathe = 0.5 + 0.5 * Math.sin((t / 9) * TAU + p.phase * 1.3);
          if (i === 0) flora.breath.value = breathe;
          const rim = 0.048 * p.width;
          for (let k = 0; k < p.ring; k++) {
            const a = (k / p.ring) * TAU + 0.12 * (rand(k + i * 20, 128) - 0.5);
            const r = rand(k + i * 20, 129);
            // Up and out from the rim, curling outwards; some a little more open than others.
            const open = 0.2 + 0.25 * r + 0.12 * breathe;
            hook.set(Math.cos(a), 0, Math.sin(a));
            dir.set(Math.cos(a) * open, 1, Math.sin(a) * open).normalize();
            const length = (0.052 + 0.016 * r) * p.width;
            // The ring follows the tube's bow: its mouth sits BOW (times the width) towards the hook side.
            aim(local, at.set(Math.cos(a) * rim * 0.9, p.H * 0.995, Math.sin(a) * rim * 0.9 + BOW * p.width), dir, hook, length);
            fingers.setMatrixAt(f++, m.multiplyMatrices(plant, local));
          }
        });
        tubes.instanceMatrix.needsUpdate = true;
        fingers.instanceMatrix.needsUpdate = true;
      },
    },
    { mesh: fingers, pose() {} },
    ...slabPart(variants({ length: 0.3, width: 0.07, cup: -0.5, curl: 0.5, ruffle: 0, waves: 1, belly: 0.35, root: 0.45, point: 0.8, thick: 0.03, jitter: 0.5 }, 70, 12, 16), mats.leaf, leaves),
  ];
  const palette = makePalette({
    gel: oklch(0.9, 0.03, 80), heart: oklch(0.72, 0.1, 40), speck: oklch(0.8, 0.06, 40), rim: oklch(0.94, 0.03, 60),
    // Ivory foot, pink towards the mouth and in the tentacles' roots, a deep red throat.
    // Saturated rose over an ivory foot, as the specimen (owner, round 8: "too dull").
    wax: oklch(0.93, 0.05, 55), flush: oklch(0.72, 0.17, flushHue - 4), maw: oklch(0.36, 0.12, 15), leaf: oklch(0.9, 0.03, 150),
    horn: oklch(0.93, 0.02, 85), beadA: oklch(0.85, 0.08, 60), beadB: oklch(0.85, 0.08, 60),
    soil: oklch(0.45, 0.07, 55), moss: oklch(0.64, 0.06, 55), backdrop: oklch(0.82, 0.04, 55), edge: oklch(0.62, 0.05, 35), night: false,
    powers: { heart: 0, speck: 0, speckShare: 0, rim: 0.2, maw: 0.6, bead: 0 },
  });
  flora.frost.value = 0;
  flora.leafBloom.value = 0.8;
  flora.gelGlow.value = 0;
  // Wet and glossy as the specimen, light passing through the tentacles and the rim.
  flora.throat.value = 1;
  flora.gloss.value = 1;
  ground({ moss: oklch(0.64, 0.06, 55), moss2: oklch(0.55, 0.07, 40), stone: oklch(0.66, 0.08, 58), seta: oklch(0.5, 0.05, 50), pool: 0, poolReach: 0.4 });
  return { parts, still: [], outline, palette, roots, carpet: { shoots: 0, reach: 1.2, height: 0.04, stones: 90, grit: 2400, setae: 0, stoneSize: 1.1, plates: 110 } };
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
  flora.glass.value = 0;
  flora.tipGlow.value = 0;
  flora.leafGlow.value = 0;
  flora.stalkTip.value = 1;
  flora.throat.value = 0;
  flora.gloss.value = 0;
  flora.stalkHeart.value = 0;
  flora.young.value.copy(c.heart);
  flora.mature.value.copy(c.gel);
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
        const point = corner.clone().applyMatrix4(m);
        // Nothing of the plant counts below the soil line: the frame's floor is the ground.
        point.y = Math.max(0, point.y);
        out.push(point);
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
  // Every family dresses the stage from scratch: nothing of the last garden's set carries over.
  Object.assign(gardenStage, { backdrop: undefined, relief: 0.1, detail: 0.05, sink: 0.01, view: undefined });
  const built = BUILDERS[family](rand, genome);

  const space = new Group();
  // The ground reaches far beyond the plants, so the frame's foreground and distance are soil.
  const groundReach = 7;
  flora.groundReach.value = groundReach;
  const mound = family === 'tuft' ? 1 : family === 'maw' ? 0.3 : 0.6;
  // The ground cover: moss carpet, stones, grit, and disturbed soil round every foot (carpet.ts).
  const carpet = built.carpet ? buildCarpet(rand, built.carpet, built.roots ?? []) : { parts: [], soil: null };
  const groundParts: Part[] = carpet.parts.map((c) => ({ mesh: c.mesh, pose() {}, thin: c.thin }));
  const meshes: Mesh[] = [...(onLand ? [] : [groundMesh(rand, groundReach, mound)]), ...built.still, ...(carpet.soil ? [carpet.soil] : [])];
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

/**
 * For tools/petals.mjs: every lantern petal of `genome`, posed at time `t` (seconds), as sheets in
 * one space, so a test can prove no petal passes through another at any phase of the breathing.
 */
export function lanternPetals(genome: Genome, t: number): Sheet[] {
  const key = (creatureKey(genome) ^ 0x6a09e667) >>> 0;
  const built = lanterns((i, slot = 0) => unitAt(key, i, slot), genome);
  const gel = floraMaterials().gel;
  const sheets: Sheet[] = [];
  for (const p of built.parts) p.pose(t);
  for (const p of built.parts) {
    const mesh = p.mesh as InstancedMesh;
    if (mesh.material !== gel) continue;
    for (let i = 0; i < mesh.count; i++) {
      const matrix = new Matrix4();
      mesh.getMatrixAt(i, matrix);
      sheets.push({ geometry: mesh.geometry, matrix });
    }
  }
  return sheets;
}
