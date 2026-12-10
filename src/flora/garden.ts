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
import { curve, lathe, sheet, sheetPoint, sweep, thread, tooth, type SheetShape } from './shapes';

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

/** Placement: a hero in the middle, the rest behind it (away from the lens, -z) and to the sides. */
function spots(rand: Rand, count: number, spread: number): { at: Vector3; scale: number; yaw: number }[] {
  const out = [{ at: new Vector3(0, 0, 0), scale: 1, yaw: rand(0, 1) * TAU }];
  for (let i = 1; i < count; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const a = side * (0.45 + 0.8 * rand(i, 2));
    const r = spread * (0.6 + 0.5 * rand(i, 3)) * (1 + 0.3 * (i - 1));
    out.push({
      at: new Vector3(Math.sin(a) * r, 0, -Math.abs(Math.cos(a)) * r - 0.1 * i),
      scale: 0.5 + 0.3 * rand(i, 4),
      yaw: rand(i, 5) * TAU,
    });
  }
  return out;
}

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
  const mesh = instanced(thread(1, 0.012, 0.15, 0.05), mats.stalk, count, false);
  const m = new Matrix4(), at = new Vector3();
  const base: { at: Vector3; yaw: number; tilt: number; size: number }[] = [];
  for (let i = 0; i < count; i++) {
    const a = rand(i, 30) * TAU, r = spread * (0.15 + 1.4 * rand(i, 31));
    at.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    at.y = groundAt(rand, mound, at.x, at.z) - 0.005;
    base.push({ at: at.clone(), yaw: rand(i, 32) * TAU, tilt: (rand(i, 33) - 0.5) * 0.6, size: height * (0.4 + 0.8 * rand(i, 34)) });
  }
  return {
    mesh,
    thin: true,
    pose(t) {
      base.forEach((b, i) => {
        const nod = 0.05 * Math.sin(t * 0.4 + i * 1.7);
        mesh.setMatrixAt(i, poseMatrix(m, b.at, b.yaw, b.tilt + nod, b.size));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------------------------------
// Shared plant pieces

/** A stem from the ground to `top`, bowed, tapering. */
function stemGeometry(from: Vector3, top: Vector3, bow: Vector3, r0: number, r1: number): BufferGeometry {
  const dir = top.clone().sub(from);
  const L = dir.length();
  dir.normalize();
  const pts = curve(from, dir, L, bow.clone().multiplyScalar(1 / Math.max(L, 1e-3)), 14);
  // Bend back so the curve still ends at `top`.
  const end = pts[pts.length - 1].clone().sub(top);
  pts.forEach((p, i) => p.addScaledVector(end, -((i / (pts.length - 1)) ** 2)));
  const radii = pts.map((_, i) => r0 + (r1 - r0) * (i / (pts.length - 1)) ** 0.7);
  return sweep(pts, radii, 10);
}

/** A rosette of leaves round a root. */
function rosette(list: { at: Vector3; yaw: number; tilt: number; scale: number }[], rand: Rand, root: Vector3, count: number, size: number, salt: number) {
  for (let k = 0; k < count; k++) {
    list.push({
      at: root.clone(),
      yaw: (k / count) * TAU + rand(k, salt) * 0.7,
      tilt: 1.0 + 0.35 * rand(k, salt + 1),
      scale: size * (0.7 + 0.5 * rand(k, salt + 2)),
    });
  }
}

function staticPart(geometry: BufferGeometry, material: Material, list: { at: Vector3; yaw: number; tilt: number; scale: number; roll?: number }[], shadow = true): Part {
  const mesh = instanced(geometry, material, list.length, shadow);
  const m = new Matrix4();
  list.forEach((l, i) => mesh.setMatrixAt(i, poseMatrix(m, l.at, l.yaw, l.tilt, l.scale, l.roll ?? 0)));
  return { mesh, pose() {} };
}

// ---------------------------------------------------------------------------------------
// Family 1: gel lanterns

function lanterns(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  const hue = 255 + (rand(0, 40) - 0.5) * 60;
  const warm = 40 + (rand(1, 40) - 0.5) * 30;
  const spotsList = spots(rand, 2 + Math.floor(rand(2, 40) * 3), 0.9);
  const petals = 5 + Math.floor(rand(3, 40) * 2);
  const shape: SheetShape = {
    length: 0.5, width: 0.46 + 0.1 * genome.plan.flare, cup: -0.22, curl: 0.3 + 0.3 * rand(4, 40), ruffle: 0.025, waves: 2, belly: 0.5, root: 0.12, point: 0,
  };
  const leafShape: SheetShape = { length: 0.55, width: 0.3, cup: -0.25, curl: 0.5, ruffle: 0.03, waves: 2, belly: 0.45, root: 0.1, point: 0.6 };
  const stems: BufferGeometry[] = [];
  const blooms: { top: Vector3; scale: number; yaw: number; lean: number }[] = [];
  const leaves: { at: Vector3; yaw: number; tilt: number; scale: number }[] = [];
  const outline: Vector3[] = [];
  for (const [i, sp] of spotsList.entries()) {
    const h = (0.18 + 0.2 * rand(i, 41)) * sp.scale;
    const root = sp.at.clone();
    root.y = groundAt(rand, 0.6, root.x, root.z);
    const top = root.clone().add(new Vector3((rand(i, 42) - 0.5) * 0.08, h, (rand(i, 43) - 0.5) * 0.08 + 0.03));
    stems.push(stemGeometry(root, top, new Vector3(0.02, 0, 0.03), 0.028 * sp.scale, 0.02 * sp.scale));
    blooms.push({ top, scale: sp.scale, yaw: sp.yaw, lean: 0.12 + 0.1 * rand(i, 44) });
    rosette(leaves, rand, root.clone().setY(root.y + 0.01), 4 + Math.floor(rand(i, 45) * 3), 0.9 * sp.scale, 50 + i * 3);
    const r = shape.length * sp.scale;
    for (let k = 0; k < 8; k++) outline.push(top.clone().add(new Vector3(Math.cos((k / 8) * TAU) * r, r * 0.4, Math.sin((k / 8) * TAU) * r)));
    // The frame holds the blooms and only a little of the stem: the autofocus lands on petals.
    outline.push(top.clone().lerp(root, 0.5));
  }

  const petal = instanced(sheet(shape, 22, 28), mats.gel, blooms.length * petals);
  const stamenCount = 34;
  const stamen = instanced(thread(1, 0.006, 0.35, 0.028), mats.stalk, blooms.length * stamenCount, false);
  const heart = instanced(new IcosahedronGeometry(1, 3), mats.bead, blooms.length, false);
  const m = new Matrix4(), dir = new Vector3(), hook = new Vector3(), at = new Vector3();
  const parts: Part[] = [
    {
      mesh: petal,
      pose(t) {
        blooms.forEach((b, j) => {
          const breathe = 0.5 + 0.5 * Math.sin((t / 10) * TAU + j * 2.1);
          flora.breath.value = j === 0 ? breathe : flora.breath.value;
          for (let k = 0; k < petals; k++) {
            const open = 1.0 + 0.18 * rand(k + j * 10, 46) + 0.14 * (breathe - 0.5);
            petal.setMatrixAt(j * petals + k, poseMatrix(m, b.top, b.yaw + (k / petals) * TAU + 0.2 * rand(k + j * 10, 47), open, b.scale));
          }
        });
        petal.instanceMatrix.needsUpdate = true;
      },
    },
    {
      mesh: stamen,
      pose(t) {
        blooms.forEach((b, j) => {
          for (let k = 0; k < stamenCount; k++) {
            const a = rand(k + j * 50, 48) * TAU, spread = 0.1 + 0.8 * rand(k + j * 50, 49);
            dir.set(Math.cos(a) * spread, 1, Math.sin(a) * spread);
            dir.x += 0.03 * Math.sin(t * 0.5 + k);
            hook.set(Math.cos(a), 0, Math.sin(a));
            stamen.setMatrixAt(j * stamenCount + k, aim(m, b.top, dir, hook, b.scale * (0.2 + 0.14 * rand(k + j * 50, 51))));
          }
        });
        stamen.instanceMatrix.needsUpdate = true;
      },
    },
    {
      mesh: heart,
      pose() {
        blooms.forEach((b, j) => heart.setMatrixAt(j, poseMatrix(m, at.copy(b.top).add(new Vector3(0, 0.03 * b.scale, 0)), 0, 0, 0.05 * b.scale)));
        heart.instanceMatrix.needsUpdate = true;
      },
    },
    staticPart(sheet(leafShape, 8, 14), mats.leaf, leaves),
  ];
  const palette = makePalette({
    gel: oklch(0.5, 0.13, hue), heart: oklch(0.72, 0.19, warm), speck: oklch(0.78, 0.17, warm + 8), rim: oklch(0.72, 0.1, hue - 30),
    wax: oklch(0.72, 0.08, warm), flush: oklch(0.6, 0.12, warm), maw: oklch(0.7, 0.15, warm), leaf: oklch(0.3, 0.05, hue - 40),
    horn: oklch(0.8, 0.1, warm), beadA: oklch(0.76, 0.19, warm), beadB: oklch(0.66, 0.2, warm - 25),
    soil: oklch(0.2, 0.02, 60), moss: oklch(0.27, 0.05, hue - 90), backdrop: oklch(0.27, 0.07, hue - 5), edge: oklch(0.1, 0.04, hue), night: true,
    powers: { heart: 3.5, speck: 7, speckShare: 0.3 + 0.25 * rand(5, 40), rim: 0.35, maw: 1, bead: 7 },
  });
  return { parts, still: [still(mergeGeometries(stems), mats.wax)], outline, palette };
}

// ---------------------------------------------------------------------------------------
// Family 2: glowing tufts

function tufts(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  const hue = 340 + (rand(0, 60) - 0.5) * 50;
  const clumps = spots(rand, 1 + Math.floor(rand(1, 60) * 2), 1.1);
  const stalks: { root: Vector3; top: Vector3; scale: number; phase: number; turn: number }[] = [];
  const stems: BufferGeometry[] = [];
  const outline: Vector3[] = [];
  for (const [c, sp] of clumps.entries()) {
    const n = (c === 0 ? 6 : 4) + Math.floor(rand(c, 61) * 4);
    for (let i = 0; i < n; i++) {
      const a = rand(i + c * 20, 62) * TAU, r = 0.12 * sp.scale * Math.sqrt(rand(i + c * 20, 63));
      const root = sp.at.clone().add(new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      root.y = groundAt(rand, 1, root.x, root.z) - 0.01;
      const h = sp.scale * (0.45 + 0.75 * rand(i + c * 20, 64) ** 1.3) * (0.8 + 0.4 * genome.plan.tall);
      const out = new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(h * (0.12 + 0.25 * rand(i + c * 20, 65)));
      const top = root.clone().add(out).setY(root.y + h);
      stems.push(stemGeometry(root, top, out.clone().multiplyScalar(-1.2).add(new Vector3(0, 0, 0.04)), 0.009 * sp.scale, 0.005 * sp.scale));
      stalks.push({ root, top, scale: sp.scale * (0.7 + 0.5 * rand(i + c * 20, 66)), phase: rand(i + c * 20, 67) * TAU, turn: 0.04 + 0.05 * rand(i + c * 20, 68) });
      outline.push(top.clone().add(new Vector3(0, 0.08 * sp.scale, 0)), root.clone());
    }
  }
  const threadsPer = 22;
  const cupShape: [number, number][] = [[0, -0.01], [0.03, -0.005], [0.06, 0.012], [0.085, 0.035], [0.1, 0.06]];
  const cup = instanced(lathe(cupShape, 20), mats.gel, stalks.length);
  const fringe = instanced(thread(1, 0.0045, -0.5, 0.014), mats.stalk, stalks.length * threadsPer, false);
  const m = new Matrix4(), tip = new Vector3(), dir = new Vector3(), hook = new Vector3(), off = new Vector3(), cupAt = new Vector3(), fr = new Vector3();
  const sway3 = (s: (typeof stalks)[number], t: number) => {
    // The cup tracks slowly round, a few degrees: a stalk turning towards something.
    const k = Math.sin((t / 9) * TAU + s.phase);
    const l = Math.sin((t / 13) * TAU + s.phase * 1.7);
    off.set(k * s.turn, 0, l * s.turn).multiplyScalar(s.top.y - s.root.y);
    return tip.copy(s.top).add(off);
  };
  const parts: Part[] = [
    {
      mesh: cup,
      pose(t) {
        stalks.forEach((s, i) => {
          const p = sway3(s, t);
          cup.setMatrixAt(i, poseMatrix(m, p, s.phase, 0.15 * Math.sin(t * 0.3 + s.phase), s.scale * 0.9));
        });
        cup.instanceMatrix.needsUpdate = true;
        flora.breath.value = 0.5 + 0.5 * Math.sin((t / 8) * TAU);
      },
    },
    {
      mesh: fringe,
      pose(t) {
        stalks.forEach((s, i) => {
          const p = cupAt.copy(sway3(s, t));
          const open = 0.75 + 0.12 * Math.sin((t / 8) * TAU + s.phase);
          for (let k = 0; k < threadsPer; k++) {
            const a = (k / threadsPer) * TAU + s.phase;
            dir.set(Math.cos(a) * Math.sin(open), Math.cos(open), Math.sin(a) * Math.sin(open));
            hook.set(-Math.cos(a), 0.2, -Math.sin(a));
            const root = fr.copy(p).add(off.set(Math.cos(a) * 0.08 * s.scale, 0.05 * s.scale, Math.sin(a) * 0.08 * s.scale));
            fringe.setMatrixAt(i * threadsPer + k, aim(m, root, dir, hook, s.scale * (0.13 + 0.05 * rand(k + i * 40, 69))));
          }
        });
        fringe.instanceMatrix.needsUpdate = true;
      },
    },
    seedBeads(rand, 26, 0.45, 1, 0.09),
  ];
  // The stalks are drawn as still meshes; the cups move only a few hundredths, so the stalk
  // top follows by a tiny bend the eye reads as the cup turning on it.
  const palette = makePalette({
    gel: oklch(0.82, 0.07, hue), heart: oklch(0.8, 0.12, hue), speck: oklch(0.85, 0.1, hue), rim: oklch(0.75, 0.08, hue + 10),
    wax: oklch(0.82, 0.04, hue), flush: oklch(0.7, 0.1, hue), maw: oklch(0.75, 0.12, hue), leaf: oklch(0.35, 0.06, 150),
    horn: oklch(0.85, 0.08, hue), beadA: oklch(0.8, 0.15, hue + 5), beadB: oklch(0.82, 0.12, 195),
    soil: oklch(0.22, 0.03, 80), moss: oklch(0.42, 0.09, 110), backdrop: oklch(0.3, 0.06, 195), edge: oklch(0.1, 0.035, 210), night: true,
    powers: { heart: 6, speck: 3, speckShare: 0.12, rim: 0.9, maw: 1, bead: 7 },
  });
  return { parts, still: [still(mergeGeometries(stems), mats.stalk)], outline, palette };
}

// ---------------------------------------------------------------------------------------
// Family 3: carnivorous jaws

function jaws(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  const coldInside = rand(0, 80) < 0.4;
  const hue = 18 + (rand(1, 80) - 0.5) * 24;
  const heads = spots(rand, 1 + Math.floor(rand(2, 80) * 3), 0.95);
  const lobe: SheetShape = { length: 0.44, width: 0.7 + 0.15 * genome.plan.flare, cup: 0.42, curl: -0.15, ruffle: 0.015, waves: 3, belly: 0.42, root: 0.55, point: 0 };
  const stems: BufferGeometry[] = [];
  const jawList: { hinge: Vector3; scale: number; yaw: number; pitch: number; period: number; phase: number; wide: number }[] = [];
  const leaves: { at: Vector3; yaw: number; tilt: number; scale: number }[] = [];
  const outline: Vector3[] = [];
  for (const [i, sp] of heads.entries()) {
    const root = sp.at.clone();
    root.y = groundAt(rand, 0.6, root.x, root.z);
    const h = (0.32 + 0.25 * rand(i, 81)) * sp.scale;
    const hinge = root.clone().add(new Vector3((rand(i, 82) - 0.5) * 0.1, h, 0.05 * sp.scale));
    stems.push(stemGeometry(root, hinge, new Vector3(0, 0, -0.04), 0.05 * sp.scale, 0.04 * sp.scale));
    jawList.push({
      hinge, scale: sp.scale, yaw: (i === 0 ? 0 : (rand(i, 83) - 0.5) * 1.6) + (rand(i, 84) - 0.5) * 0.4,
      pitch: 0.8 + 0.25 * rand(i, 85), period: 10 + 5 * rand(i, 86), phase: rand(i, 87) * 15, wide: 0.9 + 0.35 * rand(i, 88),
    });
    rosette(leaves, rand, root.clone().setY(root.y + 0.01), 5 + Math.floor(rand(i, 89) * 3), 0.8 * sp.scale, 90 + i * 3);
    const r = lobe.length * sp.scale;
    for (let k = 0; k < 8; k++) outline.push(hinge.clone().add(new Vector3(Math.cos((k / 8) * TAU) * r * 0.8, r * Math.sin((k / 8) * TAU) * 0.8, r * 0.6)));
    outline.push(root.clone());
  }
  // Teeth sit on each lobe's margin (both sides and the tip), sampled from the lobe's own shape.
  const margin: { at: Vector3; out: Vector3; size: number }[] = [];
  const teethPerSide = 9;
  const pa = new Vector3(), pb = new Vector3();
  for (let k = 0; k < teethPerSide * 2; k++) {
    const side = k < teethPerSide ? 0 : 1;
    const v = 0.2 + 0.78 * ((k % teethPerSide) + 0.5) / teethPerSide;
    const u = side === 0 ? 0.02 : 0.98;
    sheetPoint(lobe, u, v, pa);
    sheetPoint(lobe, side === 0 ? 0.12 : 0.88, v, pb);
    const out = pa.clone().sub(pb).normalize();
    margin.push({ at: pa.clone(), out, size: 0.6 + 0.5 * Math.sin(Math.PI * v) });
  }
  const lobes = instanced(sheet(lobe, 22, 22), mats.meat, jawList.length * 2);
  const teeth = instanced(tooth(1, 0.12, 0.45), mats.horn, jawList.length * 2 * margin.length);
  const m = new Matrix4(), head = new Matrix4(), lm = new Matrix4(), tm = new Matrix4(), local = new Matrix4();
  const at = new Vector3(), d = new Vector3(), inward = new Vector3(0, 0, 1);
  /** Opening of a jaw at time t: shut, slowly opens over seconds, holds trembling, snaps in a quarter second. */
  const opening = (j: (typeof jawList)[number], t: number) => {
    const c = (t + j.phase) % j.period;
    const shut = 1.6, opened = shut + j.period * 0.45, snapAt = j.period - 0.25;
    if (c < shut) return 0.04;
    if (c < opened) return 0.04 + (j.wide - 0.04) * ease((c - shut) / (opened - shut));
    if (c < snapAt) return j.wide + 0.03 * Math.sin(c * 5);
    const s = (c - snapAt) / 0.25;
    return j.wide + (0.04 - j.wide) * s * s;
  };
  const parts: Part[] = [
    {
      mesh: lobes,
      pose(t) {
        let n = 0;
        jawList.forEach((j, i) => {
          const o = opening(j, t);
          if (i === 0) flora.breath.value = o / j.wide;
          poseMatrix(head, j.hinge, j.yaw, j.pitch, j.scale);
          for (let side = 0; side < 2; side++) {
            // Each lobe hinges about the head's x axis, the two opening away from each other.
            poseMatrix(local, at.set(0, 0, (side === 0 ? -1 : 1) * 0.07), side === 0 ? 0 : Math.PI, -o * 0.9, 1);
            lm.multiplyMatrices(head, local);
            lobes.setMatrixAt(i * 2 + side, lm);
            for (const mg of margin) {
              d.copy(mg.out).multiplyScalar(0.8).add(new Vector3(0, 0.15, 0.35)).normalize();
              aim(tm, mg.at, d, inward, 0.09 * mg.size);
              m.multiplyMatrices(lm, tm);
              teeth.setMatrixAt(n++, m);
            }
          }
        });
        lobes.instanceMatrix.needsUpdate = true;
        teeth.instanceMatrix.needsUpdate = true;
      },
    },
    { mesh: teeth, pose() {} },
    staticPart(sheet({ length: 0.5, width: 0.22, cup: -0.35, curl: 0.4, ruffle: 0.02, waves: 2, belly: 0.4, root: 0.2, point: 0.7 }, 8, 14), mats.leaf, leaves),
    seedBeads(rand, 18, 0.6, 0.6, 0.07),
  ];
  const inside = coldInside ? oklch(0.78, 0.13, 200) : oklch(0.72, 0.17, hue + 15);
  const palette = makePalette({
    gel: oklch(0.6, 0.1, hue), heart: inside, speck: inside, rim: oklch(0.7, 0.08, hue),
    wax: oklch(0.6, 0.13, hue), flush: oklch(0.38, 0.14, hue - 8), maw: inside, leaf: oklch(0.42, 0.1, 135),
    horn: oklch(0.86, 0.08, 80), beadA: coldInside ? oklch(0.8, 0.12, 195) : oklch(0.78, 0.16, 50), beadB: oklch(0.8, 0.14, 120),
    soil: oklch(0.2, 0.025, 70), moss: oklch(0.32, 0.07, 135), backdrop: oklch(0.28, 0.05, 150), edge: oklch(0.09, 0.03, 160), night: true,
    powers: { heart: 2, speck: 2, speckShare: 0, rim: 0.4, maw: coldInside ? 3 : 2.4, bead: 5 },
  });
  return { parts, still: [still(mergeGeometries(stems), mats.wax)], outline, palette };
}

// ---------------------------------------------------------------------------------------
// Family 4: desert maws

function maws(rand: Rand, genome: Genome): Built {
  const mats = floraMaterials();
  const flushHue = 12 + (rand(0, 100) - 0.5) * 30;
  const plants = spots(rand, 2 + Math.floor(rand(1, 100) * 2), 1);
  const H = 0.34 + 0.12 * genome.plan.tall;
  // Pitcher: narrow foot, a belly, a neck, a lip flared out.
  const flare = 0.11 + 0.06 * genome.plan.flare;
  const body = lathe([[0.035, 0], [0.05, H * 0.15], [0.075, H * 0.45], [0.06, H * 0.75], [0.075, H * 0.9], [flare, H]], 28);
  const hooksPer = 6 + Math.floor(rand(2, 100) * 3);
  const teethPer = 14;
  const stems: BufferGeometry[] = [];
  const list: { base: Vector3; scale: number; yaw: number; lean: number; phase: number }[] = [];
  const leaves: { at: Vector3; yaw: number; tilt: number; scale: number }[] = [];
  const outline: Vector3[] = [];
  for (const [i, sp] of plants.entries()) {
    const root = sp.at.clone();
    root.y = groundAt(rand, 0.3, root.x, root.z);
    const h = (0.2 + 0.15 * rand(i, 101)) * sp.scale;
    const base = root.clone().add(new Vector3((rand(i, 102) - 0.5) * 0.06, h, 0.02));
    stems.push(stemGeometry(root, base, new Vector3(0.03, 0, 0.02), 0.03 * sp.scale, 0.03 * sp.scale));
    list.push({ base, scale: sp.scale, yaw: sp.yaw, lean: 0.12 + 0.18 * rand(i, 103), phase: rand(i, 104) * TAU });
    rosette(leaves, rand, root.clone().setY(root.y + 0.005), 5 + Math.floor(rand(i, 105) * 3), 0.55 * sp.scale, 110 + i * 3);
    const top = base.clone().add(new Vector3(0, H * sp.scale, 0));
    for (let k = 0; k < 8; k++) outline.push(top.clone().add(new Vector3(Math.cos((k / 8) * TAU) * 0.32 * sp.scale, 0.1 * sp.scale, Math.sin((k / 8) * TAU) * 0.32 * sp.scale)));
    outline.push(root.clone());
  }
  // Hooked petals: tentacles from the lip, out and down, curling back up at the tip.
  const hookPts: Vector3[] = [], hookR: number[] = [];
  for (let k = 0; k <= 16; k++) {
    const t = k / 16;
    const a = t * Math.PI * 1.25;
    hookPts.push(new Vector3(0, Math.sin(a) * 0.12 + t * 0.05, (1 - Math.cos(a)) * 0.08 + t * 0.14));
    hookR.push(0.018 * (1 - t) ** 0.8 + 0.002);
  }
  const hook = instanced(sweep(hookPts, hookR, 8), mats.wax, list.length * hooksPer);
  const pitcher = instanced(body, mats.wax, list.length);
  const teeth = instanced(tooth(1, 0.14, -0.4), mats.horn, list.length * teethPer);
  const m = new Matrix4(), plant = new Matrix4(), local = new Matrix4(), at = new Vector3(), dir = new Vector3(), up = new Vector3();
  const parts: Part[] = [
    {
      mesh: pitcher,
      pose(t) {
        list.forEach((p, i) => {
          // The whole maw leans and turns a little, slowly: it is looking for something.
          const turn = 0.25 * Math.sin((t / 14) * TAU + p.phase);
          poseMatrix(plant, p.base, p.yaw + turn, p.lean + 0.05 * Math.sin((t / 9) * TAU + p.phase), p.scale);
          pitcher.setMatrixAt(i, plant);
          const breathe = Math.sin((t / 11) * TAU + p.phase * 1.3);
          if (i === 0) flora.breath.value = 0.5 + 0.5 * breathe;
          for (let k = 0; k < hooksPer; k++) {
            const a = (k / hooksPer) * TAU + 0.3 * rand(k + i * 20, 106);
            poseMatrix(local, at.set(Math.sin(a) * flare * 0.95, H * 0.99, Math.cos(a) * flare * 0.95), a, -0.2 + 0.12 * breathe, 0.9 + 0.4 * rand(k + i * 20, 107));
            m.multiplyMatrices(plant, local);
            hook.setMatrixAt(i * hooksPer + k, m);
          }
          for (let k = 0; k < teethPer; k++) {
            const a = (k / teethPer) * TAU;
            dir.set(-Math.sin(a), 0.9, -Math.cos(a));
            up.set(0, 1, 0);
            aim(local, at.set(Math.sin(a) * flare * 0.82, H * 0.97, Math.cos(a) * flare * 0.82), dir, up, 0.045 + 0.02 * rand(k, 108));
            m.multiplyMatrices(plant, local);
            teeth.setMatrixAt(i * teethPer + k, m);
          }
        });
        pitcher.instanceMatrix.needsUpdate = true;
        hook.instanceMatrix.needsUpdate = true;
        teeth.instanceMatrix.needsUpdate = true;
      },
    },
    { mesh: hook, pose() {} },
    { mesh: teeth, pose() {} },
    staticPart(sheet({ length: 0.4, width: 0.16, cup: -0.5, curl: 0.35, ruffle: 0, waves: 1, belly: 0.35, root: 0.4, point: 0.85 }, 8, 12), mats.leaf, leaves),
  ];
  const palette = makePalette({
    gel: oklch(0.9, 0.03, 80), heart: oklch(0.72, 0.1, 40), speck: oklch(0.8, 0.06, 40), rim: oklch(0.92, 0.03, 60),
    wax: oklch(0.91, 0.025, 85), flush: oklch(0.74, 0.09, flushHue), maw: oklch(0.65, 0.12, 30), leaf: oklch(0.6, 0.045, 150),
    horn: oklch(0.93, 0.02, 85), beadA: oklch(0.85, 0.08, 60), beadB: oklch(0.85, 0.08, 60),
    soil: oklch(0.72, 0.06, 70), moss: oklch(0.64, 0.06, 55), backdrop: oklch(0.82, 0.04, 55), edge: oklch(0.62, 0.05, 35), night: false,
    powers: { heart: 0, speck: 0, speckShare: 0, rim: 0.15, maw: 0.5, bead: 0 },
  });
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
  const groundParts: Part[] = [pebbles(rand, family === 'maw' ? 90 : 40, 0.6, mound)];
  const meshes: Mesh[] = [...(onLand ? [] : [groundMesh(rand, groundReach, mound)]), ...built.still];
  const parts = [...built.parts, ...groundParts];
  for (const mesh of meshes) space.add(mesh);
  for (const p of parts) space.add(p.mesh);
  for (const p of parts) p.pose(0);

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
        p.mesh.geometry.dispose();
        p.mesh.dispose();
      }
    },
  };
}
