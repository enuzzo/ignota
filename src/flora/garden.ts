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
  const leafShape: SlabShape = { length: 0.5, width: 0.26, cup: -0.18, curl: 0.55, ruffle: 0.02, waves: 2, belly: 0.42, root: 0.12, point: 0.55, thick: 0.02, jitter: 0.8 };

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
    for (let k = 0, count = 7 + Math.floor(rand(i, 48) * 3); k < count; k++) {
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

  const outerGeos = variants(petal, 1, 26, 34);
  const outer = variantMeshes(outerGeos, mats.gel, blooms.length * petals);
  // The receptacle: a smooth green-gold cup the petals grow out of.
  const receptacle = instanced(smoothLathe([[0.012, -0.06], [0.03, -0.045], [0.055, -0.015], [0.07, 0.01], [0.06, 0.025]], 18, 32, 10, 0.06), mats.wax, blooms.length);
  // The boss: a dome of pollen grains, and stamens round it with waxy anthers.
  const grains = cap(420, 0.8);
  // A big raspberry of pollen at the heart, as in the reference: a dome a fifth of the bloom across.
  const boss = instanced(smoothLathe([[0, 0.13], [0.065, 0.125], [0.105, 0.095], [0.122, 0.045], [0.105, -0.01]], 14, 28), mats.anther, blooms.length, false);
  const grain = instanced(new IcosahedronGeometry(1, 1), mats.anther, blooms.length * grains.length, false);
  const stamenCount = 28;
  const filamentMesh = instanced(filament(1, 0.014, 0.3, 6), mats.anther, blooms.length * stamenCount, false);
  const antherMesh = instanced(new IcosahedronGeometry(1, 2), mats.anther, blooms.length * stamenCount, false);

  const bloomM = new Matrix4(), local = new Matrix4(), m = new Matrix4(), sm = new Matrix4();
  const dir = new Vector3(), hook = new Vector3(), at = new Vector3(), q4 = new Quaternion(), s4 = new Vector3();
  const anthers: { dir: Vector3; length: number; size: number }[] = [];
  for (let k = 0; k < stamenCount; k++) {
    const a = (k / stamenCount) * TAU + 0.3 * rand(k, 49), spread = 0.45 + 0.6 * rand(k, 51);
    anthers.push({ dir: new Vector3(Math.cos(a) * spread, 1, Math.sin(a) * spread).normalize(), length: 0.2 + 0.1 * rand(k, 52), size: 0.009 + 0.004 * rand(k, 53) });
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
            // Two whorls of three (owner, round 3: petals must lie on each other, never through):
            // the outer three open wide, the inner three, turned a sixth, stand more upright and
            // a little higher, so every inner petal rests over the gap between two outer ones.
            const r = rand(k + j * 10, 46), inner = k % 2 === 1;
            const open = (inner ? 1.22 + 0.08 * r : 1.4 + 0.1 * r) + 0.08 * (breathe - 0.5);
            const size = (inner ? 0.84 : 1) * (0.94 + 0.1 * rand(k + j * 10, 54));
            poseMatrix(local, at.set(0, inner ? 0.02 : 0.004, 0), (k / petals) * TAU + 0.08 * (rand(k + j * 10, 47) - 0.5), open, size, 0.06 * (r - 0.5));
            outer.set(j * petals + k, m.multiplyMatrices(bloomM, local));
          }
          for (let k = 0; k < grains.length; k++) {
            const g = grains[k];
            local.compose(at.copy(g).multiplyScalar(0.12).setY(g.y * 0.11 + 0.025), q4.identity(), s4.setScalar(0.0085 + 0.004 * rand(k, 56)));
            grain.setMatrixAt(j * grains.length + k, m.multiplyMatrices(bloomM, local));
          }
          anthers.forEach((an, k) => {
            dir.copy(an.dir);
            dir.x += 0.04 * Math.sin(t * 0.5 + k);
            hook.set(an.dir.x, 0, an.dir.z);
            if (hook.lengthSq() < 1e-6) hook.set(1, 0, 0);
            aim(local, at.set(an.dir.x * 0.09, 0.012, an.dir.z * 0.09), dir, hook, an.length);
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
    gel: oklch(0.56, 0.13, hue), heart: oklch(0.72, 0.19, warm), speck: oklch(0.76, 0.19, warm + 6), rim: oklch(0.84, 0.09, hue - 30),
    wax: oklch(0.82, 0.07, 195), flush: oklch(0.6, 0.12, warm), maw: oklch(0.7, 0.15, warm), leaf: oklch(0.42, 0.07, 212),
    horn: oklch(0.8, 0.1, warm), beadA: oklch(0.74, 0.2, warm), beadB: oklch(0.62, 0.22, warm - 25),
    soil: oklch(0.2, 0.02, 60), moss: oklch(0.3, 0.05, hue - 90), backdrop: oklch(0.2, 0.06, hue - 5), edge: oklch(0.08, 0.04, hue), night: true,
    powers: { heart: 1.5, speck: 6, speckShare: 0.32 + 0.15 * rand(5, 40), rim: 0.6, maw: 1, bead: 4 },
  });
  flora.frost.value = 0.7;
  flora.leafBloom.value = 0;
  flora.gelGlow.value = 0.45;
  flora.leafGlow.value = 0.35;
  // The stem as in the reference: pale clear gel, lit along its edges, never a dark rod.
  flora.glass.value = 0.35;
  flora.stalkTip.value = 0;
  ground({ moss: oklch(0.42, 0.09, 135), moss2: oklch(0.34, 0.07, 95), stone: oklch(0.42, 0.015, 250), seta: oklch(0.4, 0.1, 35), pool: 1.6, poolReach: 0.45 });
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
    const ctrl = [root.clone().setY(-0.02), root, root.clone().addScaledVector(out, 0.2).add(sway).setY(h * 0.35), root.clone().addScaledVector(out, 0.55).sub(sway).setY(h * 0.7), root.clone().add(out).setY(h)];
    const top = ctrl[ctrl.length - 1].clone();
    const lean = top.clone().sub(ctrl[ctrl.length - 2]).normalize();
    const axis = lean.multiplyScalar(0.8).addScaledVector(LENS, 0.25).add(UP.clone().multiplyScalar(0.3)).normalize();
    const scale = (0.75 + 0.5 * rand(i, 68)) * (0.7 + 0.5 * h);
    const rad = 0.0075 * (0.8 + 0.4 * scale);
    // The foot swells into the moss it grows from.
    stems.push(smoothTube(ctrl, (t) => rad * (1.25 - 0.45 * t) * (1 + 0.9 * Math.exp(-t * 26)), 30, 10));
    roots.push({ at: root.clone(), radius: rad * 1.6 });
    heads.push({ root, ctrl, top, axis, scale, phase: rand(i, 69) * TAU, turn: 0.03 + 0.04 * rand(i, 70), spin: rand(i, 71) * TAU });
    outline.push(top.clone().add(new Vector3(0, 0.1 * scale, 0)), top.clone().add(new Vector3(0.12 * scale, 0, 0)), top.clone().add(new Vector3(-0.12 * scale, 0, 0)));
  }
  outline.push(new Vector3(0, 0, 0.15), new Vector3(0, 0, -0.15));
  // Tallest heads first: the taller half are mature (open, pale blue), the lower ones young
  // (smaller, closer, warm orange), as in the owner's reference.
  heads.sort((a, b) => b.top.y - a.top.y);
  const mature = Math.ceil(heads.length * 0.5);
  // Each head: a cup of small elongated flasks of clear gel, open at the truncated top; an outer
  // spreading ring and an inner upright one.
  const flask = smoothLathe([[0.028, 0], [0.036, 0.22], [0.058, 0.52], [0.078, 0.75], [0.064, 0.88], [0.054, 0.94], [0.068, 1]], 22, 12);
  const outerN = 24, innerN = 12, per = outerN + innerN;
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
          const k = Math.sin((t / 9) * TAU + h.phase), l = Math.sin((t / 13) * TAU + h.phase * 1.7);
          off.set(k * h.turn, 0, l * h.turn).multiplyScalar(h.top.y);
          tip.copy(h.top).add(off);
          frame(hm, tip, h.axis, h.spin, h.scale);
          const open = 0.06 * Math.sin((t / 8) * TAU + h.phase);
          // Young heads are smaller and still half closed.
          const young = i >= mature, shut = young ? 0.55 : 1, size = young ? 0.72 : 1;
          for (let s = 0; s < per; s++) {
            const ring = s < outerN;
            const idx = ring ? s : s - outerN;
            const a = (idx / (ring ? outerN : innerN)) * TAU + (ring ? 0 : 0.5) + 0.12 * rand(s + i * 50, 72);
            const tilt = (ring ? 1.2 + 0.3 * rand(s + i * 50, 73) + open : 0.45 + 0.25 * rand(s + i * 50, 74) + open * 0.5) * shut;
            poseMatrix(local, at.set(0, ring ? 0 : 0.006, 0), a, tilt, size * (ring ? 0.14 : 0.1) * (0.85 + 0.3 * rand(s + i * 50, 75)), (rand(s + i * 50, 76) - 0.5) * 0.4);
            calyx.setMatrixAt(i * per + s, m.multiplyMatrices(hm, local));
          }
          local.compose(at.set(0, 0.016, 0), new Quaternion(), new Vector3(0.018, 0.013, 0.018));
          core.setMatrixAt(i, m.multiplyMatrices(hm, local));
        });
        calyx.instanceMatrix.needsUpdate = true;
        core.instanceMatrix.needsUpdate = true;
      },
    },
    { mesh: core, pose() {} },
  ];
  const palette = makePalette({
    gel: oklch(0.7, 0.14, hue), heart: oklch(0.72, 0.21, 350), speck: oklch(0.85, 0.1, hue), rim: oklch(0.86, 0.07, 285),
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
  flora.young.value.copy(oklch(0.7, 0.17, 12));
  flora.mature.value.copy(oklch(0.74, 0.1, 262));
  ground({ moss: oklch(0.62, 0.13, 110), moss2: oklch(0.35, 0.08, 20), stone: oklch(0.38, 0.02, 60), seta: oklch(0.5, 0.15, 10), pool: 1.2, poolReach: 0.45 });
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

/** A tooth: a curved cone whose foot flares and runs down into the wall it grows from. */
function smoothTooth(): BufferGeometry {
  const ctrl = [-0.25, 0, 0.33, 0.66, 1].map((t) => new Vector3(0, t, 0.4 * Math.max(t, 0) ** 2));
  return smoothTube(ctrl, (t) => {
    const s = t * 1.25 - 0.25;
    return 0.07 * Math.min(1, 1 - s) ** 1.1 * (1 + 1.4 * Math.exp(-Math.max(s, 0) * 9)) + 0.004;
  }, 20, 8);
}

// ---------------------------------------------------------------------------------------
// Family 4: desert maws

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
  gardenStage.view = new Vector3(0.3, 0.07, 1);
  // Round 5: a photographed dusk canyon (Codex plate) in place of the painted rocks and shrub.
  gardenStage.backdrop = { low: '#8a6f6c', high: '#f2a596', blot: '#768aa3', discs: 0, plate: desertPlate, plateLift: 0.02 };
  const flushHue = 10 + (rand(0, 100) - 0.5) * 30;
  const H = 0.24 + 0.08 * genome.plan.tall;
  // Pitcher: a narrow foot, a belly, a waist, then the lip rolling outwards and over.
  const flare = 0.075 + 0.035 * genome.plan.flare;
  // (Round 4, after the specimen sheet: no heavy calyx; a slender ivory neck that opens into the mouth.)
  const body = smoothLathe([[0.018, -0.01], [0.02, H * 0.25], [0.024, H * 0.5], [0.034, H * 0.7], [0.056, H * 0.85], [flare * 0.92, H * 0.99], [flare * 1.08, H * 0.975], [flare * 1.14, H * 0.93]], 48, 56, 9, 0.035);
  const hooksPer = 6 + Math.floor(rand(2, 100) * 3);
  // Short, dense, irregular denticles round the lip, pointing into the throat (Codex review, round 4).
  const teethPer = 56;
  const stems: BufferGeometry[] = [];
  const list: { base: Vector3; axis: Vector3; scale: number; spin: number; phase: number }[] = [];
  const leaves: { at: Vector3; yaw: number; tilt: number; scale: number }[] = [];
  const outline: Vector3[] = [];
  const roots: Root[] = [];
  const plants = [{ at: new Vector3(), scale: 1, yaw: 0 }, ...companions(rand, 1 + Math.floor(rand(1, 100) * 2), 101)];
  for (const [i, sp] of plants.entries()) {
    const root = sp.at.clone();
    const h = (0.16 + 0.1 * rand(i, 101)) * sp.scale;
    // A stalk that bows, the mouth nodding towards the lens.
    const axis = i === 0
      ? UP.clone().multiplyScalar(0.7).addScaledVector(LENS, 0.7).normalize()
      : UP.clone().add(new Vector3(rand(i, 102) - 0.5, 0, rand(i, 103) - 0.5)).normalize();
    const base = root.clone().add(new Vector3(0, h, 0)).addScaledVector(axis, -0.01);
    // One continuous ivory column: the stalk meets the neck at the neck's own width, no collar.
    stems.push(stemTo(root, base, axis.clone().setY(0).multiplyScalar(-0.05 * sp.scale), 0.022 * sp.scale, 0.018 * sp.scale));
    roots.push({ at: root.clone(), radius: 0.022 * sp.scale });
    list.push({ base, axis, scale: sp.scale, spin: rand(i, 104) * TAU, phase: rand(i, 105) * TAU });
    // A tuft of many narrow, felted grey-green leaves (as the reference), rising then arching out.
    rosette(leaves, rand, root.clone().setY(0.006), 14 + Math.floor(rand(i, 106) * 5), 0.5 * sp.scale, 110 + i * 3, 0.45);
    if (i === 0) {
      const top = base.clone().addScaledVector(axis, H);
      for (let k = 0; k < 10; k++) outline.push(top.clone().add(new Vector3(Math.cos((k / 10) * TAU) * 0.26, 0.08 + Math.sin((k / 10) * TAU) * 0.1, Math.sin((k / 10) * TAU) * 0.2)));
      outline.push(root.clone().setY(0.02));
    }
  }
  // Hooked petals: flat tapering tentacles from the lip, out and down, curling back up at the tip.
  // Each grows out of the lip: a broad root sunk into the rolled rim, tapering all the way to the
  // hook, the root's colour running on from the lip's flush (uv.y turned round: 1 at the root).
  // They do not all hang (owner, after the reference): risers climb up and back in a lazy curve
  // whose tip hooks forward, reachers stretch out sideways with the tip flicking up, droopers fall
  // beside the stalk with the tip curling back in. Round in section, tapering to a hair; they
  // spring from the back and sides of the lip, the front left free so the mouth shows.
  const hookShape: SlabShape = { length: 0.3, width: 0.034, cup: 0.15, curl: 0, ruffle: 0, waves: 1, belly: 0.02, root: 1, point: 1, thick: 0.014, jitter: 0.7, openRoot: true };
  const roleCurl = [-1.4, 0.9, 2.6];
  const roleOf = (k: number) => [0, 0, 1, 2][k % 4];
  const perRole = [0, 1, 2].map((r) => Array.from({ length: hooksPer }, (_, k) => k).filter((k) => roleOf(k) === r).length);
  const hookSets = roleCurl.map((curl, r) => {
    const geos = variants({ ...hookShape, curl }, 60 + r * 7, 10, 26);
    for (const g of geos) {
      const uvs = g.getAttribute('uv') as BufferAttribute;
      for (let i = 0; i < uvs.count; i++) uvs.setY(i, 1 - 0.6 * uvs.getY(i));
    }
    return variantMeshes(geos, mats.wax, list.length * Math.max(perRole[r], 1));
  });
  // Where the lens lies round each maw, in its own frame at rest: the hooks keep to the far side.
  const tmpM = new Matrix4();
  const lensAngle = list.map((p) => {
    frame(tmpM, p.base, p.axis, p.spin, 1);
    const l = LENS.clone().transformDirection(tmpM.clone().invert());
    return Math.atan2(l.x, l.z);
  });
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
          const rank = [0, 0, 0];
          for (let k = 0; k < hooksPer; k++) {
            const role = roleOf(k), r = k + i * 20;
            const a = lensAngle[i] + Math.PI + (k / hooksPer - 0.5) * 1.2 * Math.PI + 0.3 * (rand(r, 107) - 0.5);
            const tilt = (role === 0 ? 0.15 + 0.4 * rand(r, 113) : role === 1 ? 1.2 + 0.4 * rand(r, 113) : 1.9 + 0.5 * rand(r, 113)) + 0.08 * breathe;
            const length = (0.75 + 0.7 * rand(r, 109)) * (role === 0 ? 1.15 : 1);
            poseMatrix(local, at.set(Math.sin(a) * flare * 1.04, H * 0.955, Math.cos(a) * flare * 1.04), a, tilt, length, (rand(r, 110) - 0.5) * 1.6);
            hookSets[role].set(i * perRole[role] + rank[role]++, m.multiplyMatrices(plant, local));
          }
          for (let k = 0; k < teethPer; k++) {
            const a = (k / teethPer) * TAU + 0.1 * rand(k, 111);
            const deep = k % 2;
            dir.set(-Math.sin(a), 0.6 - 0.3 * deep, -Math.cos(a));
            up.set(0, 1, 0);
            aim(local, at.set(Math.sin(a) * flare * (0.86 - 0.08 * deep), H * (0.985 - 0.05 * deep), Math.cos(a) * flare * (0.86 - 0.08 * deep)), dir, up, 0.017 + 0.016 * rand(k, 112));
            teeth.setMatrixAt(i * teethPer + k, m.multiplyMatrices(plant, local));
          }
        });
        pitcher.instanceMatrix.needsUpdate = true;
        for (const set of hookSets) set.done();
        teeth.instanceMatrix.needsUpdate = true;
      },
    },
    ...hookSets.flatMap((set) => set.meshes.map((mesh) => ({ mesh, pose() {} }))),
    { mesh: teeth, pose() {} },
    ...slabPart(variants({ length: 0.36, width: 0.055, cup: -0.6, curl: 0.6, ruffle: 0, waves: 1, belly: 0.3, root: 0.5, point: 1, thick: 0.03, jitter: 0.5 }, 70, 12, 16), mats.leaf, leaves),
  ];
  const palette = makePalette({
    gel: oklch(0.9, 0.03, 80), heart: oklch(0.72, 0.1, 40), speck: oklch(0.8, 0.06, 40), rim: oklch(0.92, 0.03, 60),
    wax: oklch(0.9, 0.035, 45), flush: oklch(0.78, 0.1, flushHue), maw: oklch(0.6, 0.14, 25), leaf: oklch(0.86, 0.035, 150),
    horn: oklch(0.93, 0.02, 85), beadA: oklch(0.85, 0.08, 60), beadB: oklch(0.85, 0.08, 60),
    soil: oklch(0.45, 0.07, 55), moss: oklch(0.64, 0.06, 55), backdrop: oklch(0.82, 0.04, 55), edge: oklch(0.62, 0.05, 35), night: false,
    powers: { heart: 0, speck: 0, speckShare: 0, rim: 0.12, maw: 0.6, bead: 0 },
  });
  flora.frost.value = 0;
  flora.leafBloom.value = 0.8;
  flora.gelGlow.value = 0;
  ground({ moss: oklch(0.64, 0.06, 55), moss2: oklch(0.55, 0.07, 40), stone: oklch(0.66, 0.08, 58), seta: oklch(0.5, 0.05, 50), pool: 0, poolReach: 0.4 });
  return { parts, still: [still(mergeGeometries(stems), mats.wax)], outline, palette, roots, carpet: { shoots: 0, reach: 1.2, height: 0.04, stones: 90, grit: 2400, setae: 0, stoneSize: 1.1, plates: 110 } };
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
