import {
  Box3, BufferAttribute, BufferGeometry, Euler, Group, IcosahedronGeometry, InstancedMesh, type Material, Matrix4, Mesh, Quaternion, Vector3,
} from 'three/webgpu';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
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
import { channel, filament, sheetPoint, slab, smoothLathe, smoothTube, type SlabShape } from './shapes';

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

/** Lantern petals' roll about their own length (radians): their margins ride over their neighbours'. */
let TWIST = 0.4;
export function setTwist(v: number) { TWIST = v; }

function lanterns(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  gardenStage.rig = 'N';
  gardenStage.surface = 'moss';
  gardenStage.relief = 0.05;
  // The same far forest as the tuft's, turned to a cold night blue (as the reference's foliage).
  gardenStage.backdrop = { low: '#03070c', high: '#0b1a2a', blot: '#27507a', warm: '#c0603a', discs: 0, discSize: 1.3, plate: nightPlate, plateLift: 0.05 };
  // Round 11, rebuilt from scratch on the reference's own anatomy (docs/flora-specs/lantern.txt,
  // docs/FLORA-REBUILD.md). D is the bloom's width across the petal tips; every size below is a
  // share of it, as the spec gives them.
  const D = 0.9;
  const hue = 240 + (rand(0, 40) - 0.5) * 20;
  const warm = 32 + (rand(1, 40) - 0.5) * 14;
  const petals = 7;
  // Seven broad petals with narrow claws, widest two thirds out, thin as paper (0.006 D), a shallow
  // U across and a slow wave along the margin.
  const petal: SlabShape = {
    length: 0.5 * D, width: (0.355 + 0.03 * genome.plan.flare) * D, cup: -0.2, curl: 0.12 + 0.1 * rand(4, 40), ruffle: 0.03, waves: 1.4, belly: 0.56, root: 0.16, point: 0.15,
    thick: 0.0065 * D, jitter: 0.6, ripple: 0.12, grooves: 6, groove: 0.25,
  };
  // Broad entire leaves on petioles, dark blue-green, one strong midrib.
  const leafShape: SlabShape = { length: 0.42 * D, width: 0.19 * D, cup: -0.18, curl: 0.45, ruffle: 0.018, waves: 1.6, belly: 0.5, root: 0.12, point: 0.6, thick: 0.008 * D, jitter: 0.45 };
  const sepalShape: SlabShape = { length: 0.08 * D, width: 0.035 * D, cup: -0.3, curl: 0.6, ruffle: 0, waves: 1, belly: 0.46, root: 0.4, point: 0.8, thick: 0.004 * D, jitter: 0.3 };

  interface Bloom { top: Vector3; axis: Vector3; scale: number; spin: number; phase: number }
  const blooms: Bloom[] = [];
  const stems: BufferGeometry[] = [];
  const leaves: { at: Vector3; yaw: number; tilt: number; scale: number }[] = [];
  const outline: Vector3[] = [];
  const plants = [{ at: new Vector3(), scale: 1, yaw: rand(0, 1) * TAU }, ...companions(rand, 1 + Math.floor(rand(2, 40) * 2), 41)];
  const roots: Root[] = [];
  const behind = Math.atan2(-LENS.x, -LENS.z);
  for (const [i, sp] of plants.entries()) {
    const h = (0.6 + 0.1 * rand(i, 44)) * sp.scale;
    const root = sp.at.clone();
    // The hero turns its face to the lens, as a flower turns to light; the others look about.
    const axis = i === 0
      ? UP.clone().multiplyScalar(0.42).addScaledVector(LENS, 0.9).normalize()
      : UP.clone().add(new Vector3(rand(i, 45) - 0.5, 0, rand(i, 46) - 0.5).multiplyScalar(1.4)).normalize();
    const top = root.clone().add(new Vector3((rand(i, 42) - 0.5) * 0.06, h, (rand(i, 43) - 0.5) * 0.06));
    // The peduncle ends inside the receptacle cup under the petals.
    const stemTop = top.clone().addScaledVector(axis, -0.06 * D * sp.scale);
    const bow = axis.clone().setY(0).multiplyScalar(-0.06 * sp.scale);
    stems.push(stemTo(root, stemTop, bow, 0.02 * sp.scale, 0.014 * sp.scale));
    // bed: the basal leaves' outer reach (0.42 D long, up to 1.2x), so the moss under them lies
    // pressed flat instead of growing through them (carpet.ts Root.bed, soils round 3).
    roots.push({ at: root.clone(), radius: 0.02 * sp.scale, bed: 0.45 * sp.scale });
    blooms.push({ top, axis, scale: sp.scale, spin: sp.yaw, phase: rand(i, 47) * TAU });
    // Leaves on petioles up the stem (owner, soils round 3: "no leaves halfway up the stem" read as
    // wrong), each turned 125 to 150 degrees from the last, fanned behind and beside the bloom so
    // none crosses in front of it.
    const leafCount = 4 + Math.floor(rand(i, 48) * 2);
    let turn = behind + (rand(i, 49) - 0.5) * 0.6;
    for (let k = 0; k < leafCount; k++) {
      const t = 0.16 + 0.42 * (k / Math.max(leafCount - 1, 1)) + 0.04 * (rand(k, 50 + i) - 0.5);
      // The stem's centre line at t (the same curve stemTo draws, near enough for a petiole's foot).
      const on = root.clone().lerp(stemTop, t).addScaledVector(bow, 0.8 * Math.sin(Math.PI * t));
      // Keep the side away from the lens: fold any turn that points at it back behind.
      let yaw = turn;
      const toLens = Math.atan2(LENS.x, LENS.z);
      const off = Math.atan2(Math.sin(yaw - toLens), Math.cos(yaw - toLens));
      if (Math.abs(off) < 1.15) yaw = toLens + Math.sign(off || 1) * (1.15 + 0.2 * rand(k, 51 + i));
      turn += (125 + 25 * rand(k, 52 + i)) * (Math.PI / 180);
      const out = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const pl = (0.07 + 0.08 * rand(k, 53 + i)) * D * sp.scale;
      const end = on.clone().addScaledVector(out, pl * 0.85).add(new Vector3(0, pl * 0.5, 0));
      stems.push(smoothTube([on.clone().addScaledVector(out, -0.004), on.clone().addScaledVector(out, pl * 0.4).add(new Vector3(0, pl * 0.35, 0)), end], (s) => (0.0055 - 0.002 * s) * sp.scale, 10, 7));
      leaves.push({ at: end, yaw, tilt: 1.0 + 0.35 * rand(k, 54 + i), scale: sp.scale * (0.85 + 0.3 * rand(k, 55 + i)) });
    }
    // A few broad leaves at the foot, lying low behind and beside the stem, never under the soil.
    for (let k = 0; k < 4; k++) {
      leaves.push({ at: root.clone().setY(0.01), yaw: behind + (k / 3 - 0.5) * 2.6 + (rand(k, 56 + i) - 0.5) * 0.3, tilt: 1.15 + 0.15 * rand(k, 57 + i), scale: sp.scale * (0.95 + 0.25 * rand(k, 58 + i)) });
    }
  }
  const leafGeos = [variants(leafShape, 20, 16, 26), variants(leafShape, 21, 16, 26)];
  // No leaf passes under the ground: each is lifted by its own lowest posed point (soils round 3).
  {
    const m4 = new Matrix4(), v = new Vector3();
    leaves.forEach((l, n) => {
      const g = leafGeos[n % 2][Math.floor(n / 2) % 3].getAttribute('position');
      poseMatrix(m4, l.at, l.yaw, l.tilt, l.scale);
      let low = Infinity;
      for (let q = 0; q < g.count; q++) low = Math.min(low, v.fromBufferAttribute(g, q).applyMatrix4(m4).y);
      if (low < 0.004) l.at.y += 0.004 - low;
    });
  }

  // Petals: one whorl of seven, neighbours overlapping only at their margins (the spec: 0.02 to
  // 0.055 D). Each is rolled about its own length, so its leading margin rides over the next petal
  // and its trailing margin tucks under the one before, as petals folded in a bud (contorted
  // aestivation). tools/petals.mjs proves, triangle against triangle over many seeds and every
  // phase of the breathing, that no petal passes through another; the build fails if one does
  // (owner, round 7: "petals may overlap, but they must not interpenetrate").
  const petalGeos = variants(petal, 1, 26, 40);
  const petalW = variantMeshes(petalGeos, mats.gel, blooms.length * petals);
  const qa = new Quaternion(), qb = new Quaternion(), qc = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
  const twists = blooms.map((_, j) => TWIST + 0.04 * rand(j, 45));
  const at = new Vector3(), s4 = new Vector3();
  const petalAt = (out: Matrix4, j: number, k: number, breathe: number) => {
    const r = rand(k + j * 10, 46);
    const open = 1.2 + 0.1 * r + 0.08 * (breathe - 0.5);
    const size = 0.86 + 0.2 * rand(k + j * 10, 54);
    const yaw = (k / petals) * TAU + 0.07 * (rand(k + j * 10, 47) - 0.5);
    const ring = 0.048 * D;
    qa.setFromAxisAngle(Y, yaw).multiply(qb.setFromAxisAngle(X, open)).multiply(qc.setFromAxisAngle(Y, -twists[j]));
    return out.compose(at.set(Math.sin(yaw) * ring, -0.01 * D, Math.cos(yaw) * ring), qa, s4.setScalar(size));
  };
  // The centre. Bloom space: y along the axis, 0 at the bottom of the throat.
  const crownGeo = smoothLathe([[0.0005, 0.262], [0.022, 0.27], [0.043, 0.278], [0.075, 0.299], [0.094, 0.325], [0.088, 0.35], [0.065, 0.369], [0.03, 0.378], [0.0005, 0.38]].map(([r, y]) => [r * D, y * D] as [number, number]), 26, 48);
  // Oval 1.12:1 and 9 shallow lobes round the shoulder, fading out above it.
  const lobes = 9, lobePhase = rand(6, 40) * TAU;
  const shape = (x: number, y: number, z: number, out: Vector3) => {
    const a = Math.atan2(z, x);
    const w = 1 - smoothstep01((y / D - 0.33) / 0.04);
    const k = (1 + 0.07 * w * Math.sin(lobes * a + lobePhase + 0.6 * Math.sin(3 * a))) ;
    return out.set(x * k * 1.06, y - 0.006 * D * w * (0.5 + 0.5 * Math.sin(lobes * a + lobePhase)), z * k / 1.06);
  };
  {
    const pos = crownGeo.getAttribute('position') as BufferAttribute, v = new Vector3();
    for (let n = 0; n < pos.count; n++) { shape(pos.getX(n), pos.getY(n), pos.getZ(n), v); pos.setXYZ(n, v.x, v.y, v.z); }
    crownGeo.computeVertexNormals();
  }
  const styleGeo = smoothLathe([[0.019, 0.0], [0.027, 0.045], [0.04, 0.105], [0.047, 0.165], [0.059, 0.224], [0.055, 0.253], [0.035, 0.278]].map(([r, y]) => [r * D, y * D] as [number, number]), 18, 32, 10, 0.08);
  const receptacleGeo = smoothLathe([[0.004, -0.09], [0.018, -0.078], [0.033, -0.06], [0.053, -0.037], [0.065, -0.014], [0.05, 0.004]].map(([r, y]) => [r * D, y * D] as [number, number]), 12, 24);
  const crown = instanced(crownGeo, mats.crown, blooms.length);
  const style = instanced(styleGeo, mats.style, blooms.length);
  const receptacle = instanced(receptacleGeo, mats.wax, blooms.length);
  // The floor of the throat: the petals' claws fused into a shallow funnel just under their roots,
  // so no gap opens to the dark between them (spec: claws overlap like folded fabric). It is one of
  // the gel sheets tools/petals.mjs tests against every petal.
  const floorGeo = smoothLathe([[0.028 * D, -0.06 * D], [0.046 * D, -0.046 * D], [0.08 * D, -0.034 * D], [0.12 * D, -0.02 * D], [0.15 * D, -0.01 * D]], 10, 42);
  const throatFloor = instanced(floorGeo, mats.gel, blooms.length);
  // Papillae over the dome and shoulder, a fringe past the rim; coarse grains on the underside.
  // Placed along the crown's own profile, weighted by circumference, then pushed by the same lobes.
  const profile: [number, number][] = [[0.022, 0.27], [0.043, 0.278], [0.075, 0.299], [0.094, 0.325], [0.088, 0.35], [0.065, 0.369], [0.03, 0.378], [0.0, 0.38]];
  const onProfile = (s: number) => {
    const f = s * (profile.length - 1), i0 = Math.min(Math.floor(f), profile.length - 2), u = f - i0;
    const [r0, y0] = profile[i0], [r1, y1] = profile[i0 + 1];
    return { r: (r0 + (r1 - r0) * u) * D, y: (y0 + (y1 - y0) * u) * D, dr: (r1 - r0), dy: (y1 - y0) };
  };
  const bead = (() => { const g = new IcosahedronGeometry(1, 1); g.deleteAttribute('normal'); g.deleteAttribute('uv'); const m = mergeVertices(g); m.computeVertexNormals(); return m; })();
  const papillae: Matrix4[] = [], grainsM: Matrix4[] = [];
  {
    const golden = Math.PI * (3 - Math.sqrt(5)), v = new Vector3(), n = new Vector3(), qq = new Quaternion();
    const place = (list: Matrix4[], count: number, s0: number, s1: number, size: number, flat: number, lean: number, salt: number) => {
      for (let c = 0; c < count; c++) {
        // Area-weighted draw along the profile: favour the wide shoulder over the narrow top.
        let s = 0, p = onProfile(0);
        for (let tries = 0; tries < 6; tries++) {
          s = s0 + (s1 - s0) * rand(c, salt + tries);
          p = onProfile(s);
          if (rand(c, salt + 10 + tries) * 0.1 * D < p.r + 0.006 * D) break;
        }
        const a = c * golden + 0.3 * rand(c, salt + 20);
        shape(Math.cos(a) * p.r, p.y, Math.sin(a) * p.r, v);
        // The outward normal of the profile, turned round the axis.
        n.set(p.dy * Math.cos(a), -p.dr, p.dy * Math.sin(a)).normalize();
        n.lerp(new Vector3(Math.cos(a), 0, Math.sin(a)), lean).normalize();
        qq.setFromUnitVectors(Y, n);
        const sz = size * (0.6 + 0.8 * rand(c, salt + 30));
        list.push(new Matrix4().compose(v.clone().addScaledVector(n, sz * 0.4), qq.clone(), new Vector3(sz, sz * flat, sz)));
      }
    };
    place(papillae, 1000, 0.36, 1, 0.0026 * D, 1.4, 0, 300);
    place(papillae, 110, 0.3, 0.42, 0.0019 * D, 1.6, 0.35, 340);
    place(grainsM, 120, 0.0, 0.36, 0.0045 * D, 0.6, 0, 380);
  }
  const papilla = instanced(bead, mats.papilla, blooms.length * papillae.length, false);
  const grain = instanced(bead, mats.grain, blooms.length * grainsM.length, false);
  // Stamens: 28 hair-thin filaments springing from round the style's foot in two loose rows, rising
  // and fanning out to staggered heights; each its own curve, all merged into one mesh per bloom.
  const stamenCount = 28;
  const tall: [number, number][] = [[0.048, 0.018], [0.065, 0.081], [0.101, 0.174], [0.152, 0.281], [0.19, 0.383], [0.204, 0.464], [0.209, 0.513]];
  const low: [number, number][] = [[0.032, 0.016], [0.051, 0.049], [0.085, 0.092], [0.127, 0.127], [0.153, 0.168], [0.159, 0.212], [0.16, 0.24]];
  const threads: BufferGeometry[] = [];
  const tips: { at: Vector3; dir: Vector3; side: Vector3 }[] = [];
  for (let k = 0; k < stamenCount; k++) {
    const outerRow = k < 17;
    const a0 = (outerRow ? k / 17 : (k - 17 + 0.5) / 11) * TAU + 0.25 * (rand(k, 60) - 0.5);
    // Taller towards the back of the bloom, lower in front, as the spec's fan.
    const hgt = Math.min(1, Math.max(0, 0.55 + 0.45 * Math.cos(a0 - Math.PI) * 0.6 + 0.5 * (rand(k, 61) - 0.5)));
    const drift = (4 + 10 * rand(k, 62)) * (Math.PI / 180) * (rand(k, 63) < 0.5 ? -1 : 1);
    const reach = outerRow ? 1 : 0.8;
    const ctrl = tall.map(([r, y], q) => {
      const [r2, y2] = low[q];
      const f = q / (tall.length - 1);
      const rr = (r2 + (r - r2) * hgt) * D * (q === 0 ? reach : 1), yy = (y2 + (y - y2) * hgt) * D;
      const aa = a0 + drift * f;
      return new Vector3(Math.cos(aa) * rr, yy, Math.sin(aa) * rr);
    });
    const width = (0.0016 + 0.0012 * rand(k, 64)) * D;
    const g = smoothTube(ctrl, (t) => width * (1 - 0.35 * t) * (t > 0.97 ? 0.6 : 1), 22, 6);
    const tone = new Float32Array(g.getAttribute('position').count).fill(rand(k, 65));
    g.setAttribute('tone', new BufferAttribute(tone, 1));
    threads.push(g);
    const end = ctrl[ctrl.length - 1], before = ctrl[ctrl.length - 2];
    const dir = end.clone().sub(before).normalize();
    // The anther lies across the filament, turned its own way.
    const side = new Vector3(-Math.sin(a0), 0, Math.cos(a0)).applyAxisAngle(dir, (rand(k, 66) - 0.5) * 1.4);
    tips.push({ at: end.clone(), dir, side });
  }
  const stamens = instanced(mergeGeometries(threads), mats.filament, blooms.length, false);
  // Anther: a flattened bean capsule, long axis along x, its upper lip at +y, held from below.
  const antherGeo = smoothLathe([[0.0005, -0.5], [0.14, -0.49], [0.68, -0.38], [0.96, -0.19], [1, 0.06], [0.87, 0.28], [0.51, 0.44], [0.08, 0.5], [0.0005, 0.5]], 12, 14);
  {
    const pos = antherGeo.getAttribute('position') as BufferAttribute;
    for (let n = 0; n < pos.count; n++) {
      const x = pos.getX(n), y = pos.getY(n), z = pos.getZ(n);
      // Long axis to x; flattened front to back; a shallow seam along the top.
      const seam = 1 - 0.07 * Math.exp(-((z * 1) ** 2) / 0.02) * (x > 0 ? 1 : 1);
      pos.setXYZ(n, y, x * 0.42 * seam, z * 0.3);
    }
    antherGeo.computeVertexNormals();
  }
  const anther = instanced(antherGeo, mats.antherCap, blooms.length * stamenCount, false);
  const sepalGeos = variants(sepalShape, 30, 10, 12);
  const sepalCount = 6;
  const sepalW = variantMeshes(sepalGeos, mats.leafDark, blooms.length * sepalCount);

  // Static centre parts, written once.
  const bloomM = new Matrix4(), local = new Matrix4(), m = new Matrix4();
  const ax = new Vector3(), ay = new Vector3(), az = new Vector3();
  blooms.forEach((b, j) => {
    frame(bloomM, b.top, b.axis, b.spin, b.scale);
    crown.setMatrixAt(j, bloomM);
    style.setMatrixAt(j, bloomM);
    receptacle.setMatrixAt(j, bloomM);
    throatFloor.setMatrixAt(j, bloomM);
    stamens.setMatrixAt(j, bloomM);
    papillae.forEach((p, k) => papilla.setMatrixAt(j * papillae.length + k, m.multiplyMatrices(bloomM, p)));
    grainsM.forEach((p, k) => grain.setMatrixAt(j * grainsM.length + k, m.multiplyMatrices(bloomM, p)));
    tips.forEach((tp, k) => {
      ay.copy(tp.side).cross(tp.dir).normalize();
      if (ay.dot(tp.dir) < 0) ay.negate();
      ax.copy(tp.side).normalize();
      az.crossVectors(ax, ay).normalize();
      ay.crossVectors(az, ax).normalize();
      const len = (0.024 + 0.01 * rand(k, 67)) * D;
      local.makeBasis(ax.clone().multiplyScalar(len), ay.clone().multiplyScalar(len), az.clone().multiplyScalar(len));
      // Held halfway along, from underneath: the capsule's centre sits a little above the tip.
      local.setPosition(tp.at.clone().addScaledVector(ay, len * 0.22));
      anther.setMatrixAt(j * stamenCount + k, m.multiplyMatrices(bloomM, local));
    });
    for (let k = 0; k < sepalCount; k++) {
      const yaw = (k / sepalCount) * TAU + 0.4 + 0.2 * rand(k + j * 7, 68);
      sepalW.set(j * sepalCount + k, m.multiplyMatrices(bloomM, poseMatrix(local, at.set(Math.sin(yaw) * 0.05 * D, -0.03 * D, Math.cos(yaw) * 0.05 * D), yaw, 2.0 + 0.3 * rand(k + j * 7, 69), 0.9 + 0.3 * rand(k + j * 7, 70))));
    }
  });
  sepalW.done();
  for (const mesh of [crown, style, receptacle, throatFloor, stamens, papilla, grain, anther]) mesh.instanceMatrix.needsUpdate = true;

  const parts: Part[] = [
    {
      mesh: petalW.meshes[0],
      pose(t) {
        blooms.forEach((b, j) => {
          const breathe = 0.5 + 0.5 * Math.sin((t / 10) * TAU + b.phase);
          if (j === 0) flora.breath.value = breathe;
          frame(bloomM, b.top, b.axis, b.spin, b.scale);
          for (let k = 0; k < petals; k++) petalW.set(j * petals + k, m.multiplyMatrices(bloomM, petalAt(local, j, k, breathe)));
        });
        petalW.done();
      },
    },
    ...petalW.meshes.slice(1).map((mesh) => ({ mesh, pose() {} })),
    ...[crown, style, receptacle, throatFloor, stamens, papilla, grain, anther, ...sepalW.meshes].map((mesh) => ({ mesh, pose() {} })),
    // Neighbouring leaves alternate lighter and darker (owner, round 7).
    ...slabPart(leafGeos[0], mats.leaf, leaves.filter((_, n) => n % 2 === 0)),
    ...slabPart(leafGeos[1], mats.leafDark, leaves.filter((_, n) => n % 2 === 1)),
  ];
  const palette = makePalette({
    // A dense satin blue (spec: #245783 in the middle of the blade), rose at the throat, orange spores.
    gel: oklch(0.5, 0.12, hue), heart: oklch(0.62, 0.16, warm - 6), speck: oklch(0.8, 0.19, warm + 22), rim: oklch(0.8, 0.09, hue - 25),
    // The peduncle, receptacle and petioles: dark blue-green, never a pale collar under the bloom.
    wax: oklch(0.32, 0.04, 200), flush: oklch(0.36, 0.045, 205), maw: oklch(0.5, 0.1, warm), leaf: oklch(0.44, 0.065, 215),
    horn: oklch(0.8, 0.1, warm), beadA: oklch(0.72, 0.19, warm), beadB: oklch(0.62, 0.2, warm - 25),
    soil: oklch(0.2, 0.02, 60), moss: oklch(0.3, 0.05, hue - 90), backdrop: oklch(0.2, 0.06, hue - 5), edge: oklch(0.08, 0.04, hue), night: true,
    powers: { heart: 0.9, speck: 5, speckShare: 0.3 + 0.12 * rand(5, 40), rim: 0.45, maw: 0.3, bead: 2 },
  });
  flora.frost.value = 0.6;
  flora.leafBloom.value = 0;
  flora.gelGlow.value = 0.28;
  flora.leafGlow.value = 0.3;
  flora.glass.value = 0;
  flora.stalkTip.value = 0;
  // Teal moss, the heart's glow pooled warm on it (owner, soil review); the leaves stay cold blue above it.
  ground({ moss: oklch(0.56, 0.11, 165), moss2: oklch(0.46, 0.09, 180), stone: oklch(0.42, 0.015, 250), seta: oklch(0.45, 0.08, 190), pool: 1.6, poolReach: 0.45 });
  return { parts, still: [still(mergeGeometries(stems), mats.wax)], outline, palette, roots, carpet: { shoots: 30000, reach: 2, height: 0.045, stones: 30, grit: 400, setae: 28 } };
}

const smoothstep01 = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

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
  // Round 11, rebuilt from scratch on the reference's anatomy (docs/flora-specs/tuft.txt,
  // docs/FLORA-REBUILD.md). D is the main head's diameter across its ray tips. Each head: a narrow
  // pink neck flaring into a scalloped collar, a white-hot throat with three pink tongues, and a
  // bowl of 36 open channels that broaden into scoops with cyan rolled lips. Round 10's rays were
  // lathed flutes, tubes open at both ends: every stem read as full of holes.
  const D = (0.4 + 0.08 * genome.plan.tall) * (0.95 + 0.1 * rand(0, 61));
  const lens = LENS.clone().setY(0).normalize();
  const right = new Vector3().crossVectors(UP, lens).normalize();
  // The spec's six heads: (screen x, junction height, depth away from the lens, diameter), in D.
  const layout: [number, number, number, number][] = [
    [0, 1.52, -0.08, 1], [-0.64, 1.18, -0.02, 0.72], [0.42, 1.31, 0.04, 0.61], [0.9, 0.83, 0.11, 0.58], [0.33, 0.68, 0.34, 0.41], [-0.16, 0.59, -0.21, 0.3],
  ];
  if (rand(1, 60) < 0.5) layout.push([-0.42, 0.9, 0.3, 0.46]);
  interface Head { top: Vector3; axis: Vector3; size: number; phase: number; turn: number; spin: number }
  const heads: Head[] = [];
  const stems: BufferGeometry[] = [];
  const outline: Vector3[] = [];
  const roots: Root[] = [];
  const mirror = rand(2, 60) < 0.5 ? -1 : 1;
  layout.forEach(([sx, hy, dz, size], i) => {
    const jx = (sx + 0.08 * (rand(i, 62) - 0.5)) * mirror, jh = hy * (0.92 + 0.16 * rand(i, 63));
    const top = new Vector3().addScaledVector(right, jx * D).addScaledVector(lens, -dz * D).setY(jh * D);
    // Roots gather in a loose clump, about a third of the way out under each head.
    const root = new Vector3().addScaledVector(right, jx * D * 0.34 + 0.04 * (rand(i, 64) - 0.5)).addScaledVector(lens, -dz * D * 0.5 + 0.04 * (rand(i, 65) - 0.5));
    // The head leans outwards with its stalk, the main one a little towards the lens.
    const out = top.clone().sub(root).setY(0);
    const axis = UP.clone().addScaledVector(out.lengthSq() > 1e-6 ? out.normalize() : out, i === 0 ? 0.1 : 0.32 + 0.12 * rand(i, 66)).addScaledVector(lens, i === 0 ? 0.2 : 0.08).normalize();
    // A stalk with its own independent S, its last stretch along the head's axis.
    const sway = new Vector3(rand(i, 67) - 0.5, 0, rand(i, 68) - 0.5).multiplyScalar(0.12 * D);
    const ctrl = [
      root.clone().setY(-0.03), root.clone(),
      root.clone().lerp(top, 0.3).add(sway).setY(jh * D * 0.3),
      root.clone().lerp(top, 0.62).sub(sway.clone().multiplyScalar(0.7)).setY(jh * D * 0.62),
      top.clone().addScaledVector(axis, -0.16 * D * size),
      top.clone().addScaledVector(axis, 0.01 * D * size),
    ];
    const rad = 0.014 * D * (0.7 + 0.3 * size);
    stems.push(smoothTube(ctrl, (t) => rad * (1.15 - 0.4 * t + 0.25 * smoothstep01((t - 0.85) / 0.15)) * (1 + 0.8 * Math.exp(-t * 26)), 30, 10));
    roots.push({ at: root.clone(), radius: rad * 1.4 });
    heads.push({ top, axis, size: size * D, phase: rand(i, 69) * TAU, turn: 0.025 + 0.03 * rand(i, 70), spin: rand(i, 71) * TAU });
    outline.push(top.clone().add(new Vector3(0, 0.4 * D * size, 0)), top.clone().addScaledVector(right, 0.5 * D * size), top.clone().addScaledVector(right, -0.5 * D * size));
  });

  // One head, in head space (unit D, y up the axis, 0 at the junction).
  // Collar: the spec's profile, a narrow neck flaring to a rolled, scalloped lip.
  const collarGeo = smoothLathe([[0.013, -0.04], [0.016, -0.011], [0.017, 0.012], [0.027, 0.033], [0.052, 0.05], [0.084, 0.068], [0.117, 0.087], [0.112, 0.1], [0.1, 0.098]], 22, 40);
  {
    const pos = collarGeo.getAttribute('position') as BufferAttribute;
    for (let n = 0; n < pos.count; n++) {
      const x = pos.getX(n), y = pos.getY(n), z = pos.getZ(n), a = Math.atan2(z, x);
      const w = smoothstep01((y - 0.05) / 0.04);
      pos.setY(n, y + w * 0.009 * Math.cos(6 * a + 0.7 * Math.sin(2 * a)));
    }
    collarGeo.computeVertexNormals();
  }
  // Throat: a softly domed floor, and three tongues standing in it.
  const floorGeo = smoothLathe([[0.0005, 0.073], [0.022, 0.077], [0.045, 0.084], [0.062, 0.097], [0.078, 0.11], [0.09, 0.116], [0.085, 0.1]], 10, 32);
  const tongues: BufferGeometry[] = [floorGeo];
  [110, 225, 345].forEach((deg, k) => {
    const a = (deg * Math.PI) / 180, r0 = 0.028 + 0.017 * rand(k, 72), len = 0.055 + 0.045 * rand(k, 73);
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    const ctrl = [0, 0.33, 0.66, 1].map((t) => dir.clone().multiplyScalar(r0 - 0.012 * t + 0.01 * Math.sin(t * Math.PI)).setY(0.075 + len * t));
    tongues.push(smoothTube(ctrl, (t) => [0.005, 0.01, 0.012, 0.0095, 0.003][Math.min(4, Math.round(t * 4))] * (1 - 0.2 * t), 10, 8));
  });
  const throatGeo = mergeGeometries(tongues.map((g) => { g.deleteAttribute('face'); return g; }));
  // Rays: 24 long outer, 9 short inner, 3 low reflexed ones, as open channels along the spec's
  // centreline, each its own length, width, lean and twist; merged into one mesh per head.
  const outerCtrl: [number, number][] = [[0.076, 0.091], [0.116, 0.111], [0.174, 0.149], [0.246, 0.201], [0.321, 0.256], [0.396, 0.307], [0.458, 0.338], [0.487, 0.33]];
  const widthAt = (n: number) => [0.012, 0.019, 0.032, 0.047, 0.059, 0.067, 0.064][Math.min(6, Math.floor(n * 6))] * (1 - (n * 6 - Math.floor(n * 6))) + [0.012, 0.019, 0.032, 0.047, 0.059, 0.067, 0.064][Math.min(6, Math.floor(n * 6) + 1)] * (n * 6 - Math.floor(n * 6));
  const rays: BufferGeometry[] = [];
  const total = 36, golden = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < total; k++) {
    const kind = k < 24 ? 0 : k < 33 ? 1 : 2;
    const a = kind === 0 ? (k / 24) * TAU + 0.07 * (rand(k, 74) - 0.5) : kind === 1 ? ((k - 24 + 0.5) / 9) * TAU + 0.15 * (rand(k, 74) - 0.5) : (k - 33) * 2.1 + golden;
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    const reach = kind === 1 ? 0.6 + 0.15 * rand(k, 75) : 0.9 + 0.12 * rand(k, 75);
    const lift = kind === 1 ? 1.15 : kind === 2 ? 0.55 : 0.85 + 0.3 * rand(k, 76);
    const ctrl = outerCtrl.map(([r, y], q) => {
      const f = q / (outerCtrl.length - 1);
      const rr = 0.076 + (r - 0.076) * reach, yy = 0.091 + (y - 0.091) * lift * (kind === 1 ? 0.95 : 1);
      // Reflexed rays bend down over their last quarter.
      const droop = kind === 2 ? 0.05 * smoothstep01((f - 0.7) / 0.3) : 0;
      // Every tip rolls outward and down over its last stretch, into a small rounded cap.
      const roll = 0.03 * smoothstep01((f - 0.8) / 0.2);
      return dir.clone().multiplyScalar(rr + 0.4 * roll).setY(yy - droop - roll).applyAxisAngle(UP, 0.05 * (rand(k, 77) - 0.5) * f);
    });
    // The channel opens up and in, towards the head's axis.
    const up = UP.clone().addScaledVector(dir, -0.35).normalize().applyAxisAngle(dir, (rand(k, 78) - 0.5) * 0.4);
    const wScale = (kind === 1 ? 1.05 : 1.2) + 0.3 * rand(k, 79);
    const g = channel(ctrl, up, (n) => widthAt(n) * wScale * (kind === 1 ? 0.85 : 1), (n) => 0.2 + 0.2 * smoothstep01(n), (n) => (n > 0.86 ? 0.0065 : 0.006 - 0.003 * n), 24, 8);
    g.deleteAttribute('face');
    rays.push(g);
  }
  const rayGeo = mergeGeometries(rays);
  const rayMesh = instanced(rayGeo, mats.ray, heads.length);
  const collar = instanced(collarGeo, mats.collar, heads.length);
  const throat = instanced(throatGeo, mats.throat, heads.length, false);
  const m = new Matrix4(), off = new Vector3(), tip = new Vector3();
  const parts: Part[] = [
    {
      mesh: rayMesh,
      pose(t) {
        flora.breath.value = 0.5 + 0.5 * Math.sin((t / 8) * TAU);
        heads.forEach((h, i) => {
          // The head tracks slowly round, a few degrees, turning on its own collar.
          const k = Math.sin((t / 9) * TAU + h.phase), l = Math.sin((t / 13) * TAU + h.phase * 1.7);
          off.copy(h.axis).add(tip.set(k, 0, l).multiplyScalar(h.turn)).normalize();
          frame(m, h.top, off, h.spin, h.size);
          rayMesh.setMatrixAt(i, m);
          collar.setMatrixAt(i, m);
          throat.setMatrixAt(i, m);
        });
        for (const mesh of [rayMesh, collar, throat]) mesh.instanceMatrix.needsUpdate = true;
      },
    },
    { mesh: collar, pose() {} },
    { mesh: throat, pose() {} },
  ];
  const hue = 345;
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
  ground({ moss: oklch(0.55, 0.13, 150), moss2: oklch(0.42, 0.1, 160), stone: oklch(0.38, 0.02, 60), seta: oklch(0.5, 0.15, 10), pool: 1.2, poolReach: 0.45 });
  return { parts, still: [still(mergeGeometries(stems), mats.peduncle)], outline, palette, roots, carpet: { shoots: 30000, reach: 1.8, height: 0.05, stones: 24, grit: 400, setae: 0, hummock: 0.13, sprouts: 26 } };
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
