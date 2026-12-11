import { BufferAttribute, BufferGeometry, Euler, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, Vector3 } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { soilMaterials } from '../render/soil';
import { floraMaterials } from './materials';
import { filament, smoothTube } from './shapes';

/**
 * The ground a garden grows in (owner, 2026-12-11: "a mantle of moss like fine micro grass,
 * with little pebbles, not a floor of warts"). Real moss at macro range is a forest of shoots a
 * few millimetres tall, each a thread of a stem with tiny leaves in a spiral, packed into
 * cushions with bare soil, grit and stones between them, and here and there the thin stalks of
 * spore capsules standing above. Every stem that comes out of it is set in disturbed soil, with
 * the moss pressing round its foot, so nothing looks placed on the ground.
 *
 * Built from instanced meshes like the plants; the carpet's parts are `thin` (lower tiers draw
 * a share of them).
 */

type Rand = (i: number, slot?: number) => number;
const TAU = Math.PI * 2;

export interface CarpetPart {
  mesh: InstancedMesh;
  thin: boolean;
}

export interface Root {
  at: Vector3;
  /** Radius of the stem at its foot. */
  radius: number;
}

export interface CarpetOptions {
  /** Moss shoots over the patch and how far it reaches; 0 shoots for bare ground (sand). */
  shoots: number;
  reach: number;
  /** Height of a shoot, world units. */
  height: number;
  stones: number;
  grit: number;
  /** Spore stalks standing above the moss. */
  setae: number;
  /** Size of the stones, 1 as on moss; larger for desert crust. */
  stoneSize?: number;
  /** A hummock of moss raised round the middle, world units high (0: flat). */
  hummock?: number;
  /** Young sprouts pushing out of the moss: a pale stalk and a glossy round cap. */
  sprouts?: number;
  /** Plates of dried, cracked mud round the plant (desert), lifted and tilted a little. */
  plates?: number;
}

/** One moss shoot, unit height: a thread of a stem and a spiral of lance leaves, smaller towards the top. */
function shootGeometry(leaves: number, spread: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const stem = [0, 0.33, 0.66, 1].map((t) => new Vector3(0.04 * Math.sin(t * 2.2), t, 0.03 * t * t));
  parts.push(smoothTube(stem, (t) => 0.028 * (1 - 0.6 * t), 5, 3));
  const pos: number[] = [], index: number[] = [];
  const axis = new Vector3(), side = new Vector3(), out = new Vector3(), up = new Vector3(0, 1, 0), base = new Vector3();
  for (let i = 0; i < leaves; i++) {
    const f = i / (leaves - 1);
    const h = 0.12 + 0.86 * f;
    const yaw = i * 2.39996;
    const length = (0.46 - 0.24 * f) * spread;
    const width = 0.1 - 0.04 * f;
    const lift = 0.95 - 0.55 * f;
    out.set(Math.cos(yaw), 0, Math.sin(yaw));
    axis.copy(out).multiplyScalar(Math.sin(lift)).addScaledVector(up, Math.cos(lift)).normalize();
    side.crossVectors(axis, up).normalize();
    base.set(0.04 * Math.sin(h * 2.2), h, 0.03 * h * h);
    const k = pos.length / 3;
    // Five points: the leaf's foot, its widest pair, a pair near the tip bending up, the tip.
    const at = (t: number, w: number, bend: number) => {
      const p = base.clone().addScaledVector(axis, length * t).addScaledVector(side, w).addScaledVector(up, bend * length);
      pos.push(p.x, p.y, p.z);
    };
    at(0, 0, 0);
    at(0.35, width * 0.5, 0.02); at(0.35, -width * 0.5, 0.02);
    at(0.75, width * 0.3, 0.08); at(0.75, -width * 0.3, 0.08);
    at(1, 0, 0.16);
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4, k + 3, k + 5, k + 4);
  }
  const leavesGeo = new BufferGeometry();
  leavesGeo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  leavesGeo.setIndex(index);
  leavesGeo.computeVertexNormals();
  const stemGeo = parts[0];
  stemGeo.deleteAttribute('uv');
  return mergeGeometries([stemGeo, leavesGeo])!;
}

/**
 * A feathery moss frond, unit height: a rachis arching up and out, with pairs of small leaflets
 * along it, shorter towards the tip (the pinnate mosses of a forest floor at macro range).
 */
function frondGeometry(pairs: number): BufferGeometry {
  const pos: number[] = [], index: number[] = [];
  const point = (t: number) => new Vector3(0.45 * t * t, Math.sin(t * 1.3) / Math.sin(1.3), 0.05 * Math.sin(t * 3));
  const leaf = (base: Vector3, dir: Vector3, side: Vector3, length: number, width: number) => {
    const k = pos.length / 3;
    const tip = base.clone().addScaledVector(dir, length);
    const mid = base.clone().addScaledVector(dir, length * 0.45);
    pos.push(base.x, base.y, base.z, mid.x + side.x * width, mid.y + side.y * width + width * 0.3, mid.z + side.z * width,
      mid.x - side.x * width, mid.y - side.y * width + width * 0.3, mid.z - side.z * width, tip.x, tip.y + length * 0.1, tip.z);
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  };
  const steps = 8;
  for (let i = 0; i < steps; i++) {
    const a = point(i / steps), b = point((i + 1) / steps);
    const d = b.clone().sub(a), side = new Vector3(0, 0, 1).cross(d).normalize().multiplyScalar(0.012);
    const k = pos.length / 3;
    pos.push(a.x - side.x, a.y - side.y, a.z - 0.012, a.x + side.x, a.y + side.y, a.z + 0.012, b.x, b.y, b.z);
    index.push(k, k + 1, k + 2);
  }
  for (let i = 0; i < pairs; i++) {
    const t = 0.2 + (0.78 * i) / pairs;
    const at = point(t), along = point(t + 0.02).sub(at).normalize();
    const out = new Vector3(0, 0, 1);
    const length = 0.22 * (1 - 0.65 * t);
    for (const sgn of [1, -1]) {
      const dir = along.clone().multiplyScalar(0.5).addScaledVector(out, sgn).normalize();
      leaf(at, dir, along, length, 0.035 * (1 - 0.5 * t));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A stone: an icosphere dented by a few smooth waves, squashed; three variants. */
function stoneGeometry(salt: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 2);
  const p = g.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = 1 + 0.14 * Math.sin(x * 3.1 + y * 2.3 + salt) + 0.09 * Math.sin(z * 4.7 - x * 2.9 + salt * 2) + 0.05 * Math.sin(y * 9 + z * 7 + salt);
    p.setXYZ(i, x * d * (1.1 + 0.2 * Math.sin(salt)), y * d * 0.62, z * d);
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

/** Smooth value noise, 0..1 (CPU). */
function hash2(x: number, y: number, k: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(Math.round(k * 1000), 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 100000) / 100000;
}
function vnoise(x: number, y: number, k: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, k), b = hash2(xi + 1, yi, k), c = hash2(xi, yi + 1, k), d = hash2(xi + 1, yi + 1, k);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/**
 * Height of the moss cushions at (x, z), 0 bare to 1 full: irregular cushions at two scales of
 * noise. (Products of sines drew parallel dark stripes across the carpet, read at once as CG.)
 */
function cushion(x: number, z: number, k: number): number {
  const a = vnoise(x * 3.1 + k, z * 3.1 - k, 11) * 0.65 + vnoise(x * 7.3, z * 7.3, 12) * 0.35;
  const b = vnoise(x * 17, z * 17, 13);
  return Math.min(1, Math.max(0, (a - 0.3) * 2.2 + (b - 0.5) * 0.35));
}

/**
 * The carpet round a garden and the collars round each stem's foot. Returns instanced parts
 * (thin) and a still mesh of disturbed soil.
 */
export function buildCarpet(rand: Rand, o: CarpetOptions, roots: Root[]): { parts: CarpetPart[]; soil: Mesh | null } {
  const mats = soilMaterials();
  const fm = floraMaterials();
  const parts: CarpetPart[] = [];
  const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), at = new Vector3(), tilt = new Vector3(), up = new Vector3(0, 1, 0);
  const k = rand(0, 200) * 20;
  // The hummock: moss heaped round the clump's feet, falling away into the flat carpet.
  // A cushion, lumpy as moss grows: a broad dome with a few softer bulges on it.
  const rise = (x: number, z: number) => (o.hummock ?? 0) * Math.exp(-(x * x + z * z) / 0.06)
    * (1 + 0.22 * Math.sin(x * 23 + k) * Math.sin(z * 19 - k) + 0.12 * Math.sin(x * 47 - z * 41 + k * 2));

  // Moss: shoots in cushions, packed round each stem's foot and leaning on it.
  const shots: { at: Vector3; h: number; lean: Vector3; yaw: number }[] = [];
  for (let i = 0; i < o.shoots; i++) {
    const a = rand(i, 201) * TAU, r = o.reach * rand(i, 202) ** 0.85;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const c = cushion(x, z, k);
    // Bare humus between the cushions, with a few stray shoots in it.
    if (c < 0.22 && rand(i, 203) > 0.12) continue;
    // Shoots shorten towards the patch's rim, so it melts into the bed instead of ending in a cut edge.
    const rim = Math.min(1, Math.max(0.15, (1 - r / o.reach) / 0.25));
    shots.push({ at: new Vector3(x, rise(x, z) - 0.004, z), h: o.height * rim * (0.45 + 0.75 * Math.max(c, rise(x, z) / Math.max(o.hummock ?? 1, 1e-6))) * (0.8 + 0.4 * rand(i, 204)), lean: new Vector3(rand(i, 205) - 0.5, 0, rand(i, 206) - 0.5).multiplyScalar(0.5), yaw: rand(i, 207) * TAU });
  }
  if (o.shoots > 0) {
    roots.forEach((root, j) => {
      // Many round the foot, thinning out to where a rosette's leaves lie: the moss rises between them.
      for (let i = 0; i < 160; i++) {
        const a = rand(i + j * 1000, 208) * TAU, r = root.radius * (1.1 + 12 * rand(i + j * 1000, 209) ** 1.7);
        const x = root.at.x + Math.cos(a) * r, z = root.at.z + Math.sin(a) * r;
        // Shoots close to the stem lean on it and climb a little: the moss holds the foot.
        const toward = new Vector3(-Math.cos(a), 0, -Math.sin(a)).multiplyScalar(0.5 * Math.exp(-(r - root.radius) / (root.radius * 2)));
        shots.push({ at: new Vector3(x, rise(x, z) - 0.004, z), h: o.height * (1 + 0.7 * rand(i + j * 1000, 210)), lean: toward, yaw: rand(i + j * 1000, 211) * TAU });
      }
    });
    const geos = [shootGeometry(11, 1), frondGeometry(9), shootGeometry(14, 0.8)];
    const per = [0, 1, 2].map((v) => instanced3(geos[v], mats.shoot, Math.ceil((shots.length - v) / 3)));
    shots.forEach((sh, i) => {
      tilt.copy(up).add(sh.lean).normalize();
      q.setFromUnitVectors(up, tilt).multiply(new Quaternion().setFromAxisAngle(up, sh.yaw));
      per[i % 3].setMatrixAt(Math.floor(i / 3), m.compose(sh.at, q, s.setScalar(sh.h)));
    });
    for (const mesh of per) parts.push({ mesh, thin: true });
  }

  // Stones and grit. Stones half sunk, of every size (many small, few large), more of them round
  // the feet; on a dry floor (stoneSize above 1) they are angular, broken rock, many more of
  // them, a desert pavement. Each throws a soft contact shade on the floor round its foot.
  const desert = (o.stoneSize ?? 1) > 1;
  const stoneGeos = desert ? [rockGeometry(1), rockGeometry(2.7), rockGeometry(4.1)] : [stoneGeometry(1), stoneGeometry(2.7), stoneGeometry(4.1)];
  const stones: { at: Vector3; size: number; yaw: number; tilt: number; shape?: Vector3 }[] = [];
  const stoneCount = desert ? o.stones * 3 : o.stones * 2;
  for (let i = 0; i < stoneCount; i++) {
    const near = roots.length > 0 && i % 4 === 0;
    const root = roots[i % Math.max(roots.length, 1)];
    const a = rand(i, 220) * TAU;
    const r = near ? root.radius * (2 + 5 * rand(i, 221)) : o.reach * (0.08 + 0.92 * Math.sqrt(rand(i, 221)));
    const c = near ? root.at : at.set(0, 0, 0);
    const size = (desert ? 0.01 + 0.075 * rand(i, 222) ** 2.5 : 0.006 + 0.04 * rand(i, 222) ** 3) * (o.stoneSize ?? 1);
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    // Sunk by a third to a half of its height: stones lie in the floor, never on it. Desert rock
    // comes in chips, flat flakes and elongated pieces (axes from 1:1 to 4:1), sunk deeper.
    const flat = desert ? 0.6 + 0.5 * rand(i, 230) : 1, long = desert ? 1 + 1.4 * rand(i, 231) ** 2 : 1;
    const shape = new Vector3(Math.sqrt(long), flat, 1 / Math.sqrt(long));
    const sink = desert ? 0.25 + 0.3 * rand(i, 228) : 0.1 + 0.25 * rand(i, 228);
    stones.push({ at: new Vector3(x, rise(x, z) - size * flat * sink, z), size, yaw: rand(i, 223) * TAU, tilt: (rand(i, 229) - 0.5) * 0.5, shape });
  }
  // On the desert, broken fragments lie round each larger stone, and grit gathers in patches
  // with bare silt between (a floor of single stones scattered one by one reads as set dressing).
  if (desert) {
    const lead = stones.length;
    for (let i = 0; i < lead; i++) {
      const st = stones[i];
      if (st.size < 0.03 * (o.stoneSize ?? 1)) continue;
      for (let j = 0; j < 9; j++) {
        const a = rand(i * 31 + j, 232) * TAU, r = st.size * (1.1 + 2.5 * rand(i * 31 + j, 233));
        const x = st.at.x + Math.cos(a) * r, z = st.at.z + Math.sin(a) * r;
        const size = st.size * (0.08 + 0.22 * rand(i * 31 + j, 234) ** 1.5);
        const flat = 0.6 + 0.5 * rand(i * 31 + j, 235);
        stones.push({ at: new Vector3(x, rise(x, z) - size * flat * 0.3, z), size, yaw: rand(i * 31 + j, 236) * TAU, tilt: (rand(i * 31 + j, 237) - 0.5) * 0.6, shape: new Vector3(1, flat, 1) });
      }
    }
  }
  const big = stones.length;
  const gritCount = desert ? o.grit * 3 : o.grit;
  const patches = [0, 1, 2, 3, 4, 5].map((k) => ({ a: rand(k, 238) * TAU, r: o.reach * (0.15 + 0.7 * rand(k, 239)), w: o.reach * (0.06 + 0.1 * rand(k, 240)) }));
  for (let i = 0; i < gritCount; i++) {
    if (desert && i % 5 < 3) {
      // In a patch: a tight scatter round one of six centres.
      const pc = patches[i % 6], a = rand(i, 241) * TAU, r = pc.w * Math.sqrt(rand(i, 242));
      const x = Math.cos(pc.a) * pc.r + Math.cos(a) * r, z = Math.sin(pc.a) * pc.r + Math.sin(a) * r;
      const size = 0.0015 + 0.007 * rand(i, 243) ** 2.2;
      stones.push({ at: new Vector3(x, rise(x, z) - size * 0.15, z), size, yaw: rand(i, 244) * TAU, tilt: (rand(i, 245) - 0.5) * 0.8, shape: new Vector3(1, 0.5 + 0.5 * rand(i, 246), 1) });
      continue;
    }
    const near = roots.length > 0 && i % 2 === 0;
    const root = roots[i % Math.max(roots.length, 1)];
    const a = rand(i, 224) * TAU;
    const r = near ? root.radius * (1.2 + 4 * rand(i, 225) ** 2) : o.reach * Math.sqrt(rand(i, 225)) * 0.8;
    const c = near ? root.at : at.set(0, 0, 0);
    const size = 0.0018 + 0.005 * rand(i, 226) ** 2;
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    stones.push({ at: new Vector3(x, rise(x, z) + size * 0.1, z), size, yaw: rand(i, 227) * TAU, tilt: 0 });
  }
  const stoneMeshes = [0, 1, 2].map((v) => instanced3(stoneGeos[v], mats.stone, Math.ceil((stones.length - v) / 3)));
  const e = new Euler();
  stones.forEach((st, i) => {
    q.setFromEuler(e.set(st.tilt, st.yaw, st.tilt * 0.6, 'YXZ'));
    stoneMeshes[i % 3].setMatrixAt(Math.floor(i / 3), m.compose(st.at, q, st.shape ? s.copy(st.shape).multiplyScalar(st.size) : s.setScalar(st.size)));
  });
  for (const mesh of stoneMeshes) parts.push({ mesh, thin: true });
  // Contact shades: a flat soft dark disc under each of the larger stones, just above the floor.
  const shadeGeo = new PlaneGeometry(1, 1);
  shadeGeo.rotateX(-Math.PI / 2);
  const shades = instanced3(shadeGeo, mats.contact, big);
  shades.receiveShadow = false;
  shades.renderOrder = 1;
  for (let i = 0; i < big; i++) {
    const st = stones[i];
    q.setFromAxisAngle(up, st.yaw);
    shades.setMatrixAt(i, m.compose(at.set(st.at.x, st.at.y + st.size * 0.05, st.at.z), q, desert ? s.set(st.size * 2.1 * (st.shape?.x ?? 1), 1, st.size * 1.9 * (st.shape?.z ?? 1)) : s.set(st.size * 3.2, 1, st.size * 2.8)));
  }
  parts.push({ mesh: shades, thin: true });

  // Litter: fragments of dead leaves curled at their edges, and bits of twig, lying in the moss or on the sand.
  const litterCount = Math.round((desert ? 0.25 : 1) * (12 + o.reach * 14));
  if (litterCount > 0) {
    const leafGeos = [litterLeaf(1.3), litterLeaf(2.9)];
    const twigGeo = filament(1, 0.035, 0.9, 5);
    const leaves = [0, 1].map((v) => instanced3(leafGeos[v], mats.litter, Math.ceil((litterCount - v) / 2)));
    const twigs = instanced3(twigGeo, mats.litter, Math.ceil(litterCount / 3));
    let t = 0;
    for (let i = 0; i < litterCount; i++) {
      const a = rand(i, 270) * TAU, r = o.reach * (0.12 + 0.88 * Math.sqrt(rand(i, 271)));
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const size = (0.03 + 0.05 * rand(i, 272)) * (desert ? 0.6 : 1);
      q.setFromEuler(e.set((rand(i, 273) - 0.5) * 0.5, rand(i, 274) * TAU, (rand(i, 275) - 0.5) * 0.5, 'YXZ'));
      // Lying in the moss, not on top of it: a little under the shoots' tips.
      leaves[i % 2].setMatrixAt(Math.floor(i / 2), m.compose(at.set(x, rise(x, z) + o.height * 0.35, z), q, s.setScalar(size)));
      if (i % 3 === 0) {
        q.setFromEuler(e.set(Math.PI / 2 + (rand(i, 276) - 0.5) * 0.2, rand(i, 277) * TAU, 0, 'YXZ'));
        twigs.setMatrixAt(t++, m.compose(at.set(x + 0.05, rise(x, z) + o.height * 0.25, z - 0.03), q, s.setScalar(size * 2.2)));
      }
    }
    twigs.count = t;
    for (const mesh of [...leaves, twigs]) parts.push({ mesh, thin: true });
  }

  // Spore stalks: thin red-brown setae, each with a capsule nodding at the top.
  if (o.setae > 0) {
    const setae = instanced3(filament(1, 0.012, 0.25, 4), fm.seta, o.setae);
    const caps = instanced3(new IcosahedronGeometry(1, 2), fm.seta, o.setae);
    for (let i = 0; i < o.setae; i++) {
      const a = rand(i, 230) * TAU, r = o.reach * (0.1 + 0.6 * Math.sqrt(rand(i, 231)));
      at.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      const h = o.height * (2.2 + 1.6 * rand(i, 232));
      tilt.set(rand(i, 233) - 0.5, 4, rand(i, 234) - 0.5).normalize();
      q.setFromUnitVectors(up, tilt).multiply(new Quaternion().setFromAxisAngle(up, rand(i, 235) * TAU));
      m.compose(at, q, s.setScalar(h));
      setae.setMatrixAt(i, m);
      const tip = new Vector3(0, 1, 0.25).applyMatrix4(m);
      const size = o.height * 0.12;
      caps.setMatrixAt(i, new Matrix4().compose(tip, q, new Vector3(size, size * 1.9, size)));
    }
    parts.push({ mesh: setae, thin: true }, { mesh: caps, thin: true });
  }

  // Crust plates: broken flat pieces with chipped, undercut edges, shingled round the plant,
  // denser near the feet, a few leaning against the stem.
  if (o.plates) {
    const geos = [plateGeometry(1.3), plateGeometry(3.1), plateGeometry(5.7)];
    // Crust only in places (a floor plated all over read as tiles): a third of the plates, in two patches.
    const plates = Math.round(o.plates * 0.35);
    const meshes = [0, 1, 2].map((v) => instanced3(geos[v], mats.crust, Math.ceil((plates - v) / 3)));
    for (let i = 0; i < plates; i++) {
      const lean = roots.length > 0 && i < roots.length * 3;
      const root = roots[i % Math.max(roots.length, 1)];
      const a = rand(i, 260) * TAU;
      const r = lean ? root.radius * (1.3 + 1.2 * rand(i, 261)) : 0.2 * Math.sqrt(rand(i, 261));
      const patch = rand(i % 2, 268) * TAU;
      const c = lean ? root.at : at.set(Math.cos(patch) * (0.35 + 0.25 * (i % 2)), 0, Math.sin(patch) * (0.35 + 0.25 * (i % 2)));
      const size = lean ? 0.025 + 0.02 * rand(i, 262) : 0.04 + 0.09 * rand(i, 262) ** 1.5;
      const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      // Lying plates tilt up to a quarter radian; those at a stem's foot lean on it.
      const t = lean ? 0.5 + 0.4 * rand(i, 263) : 0.25 * rand(i, 263) ** 2;
      e.set(lean ? -t : (rand(i, 264) - 0.5) * 2 * t, lean ? Math.PI / 2 - a : rand(i, 265) * TAU, lean ? 0 : (rand(i, 266) - 0.5) * 2 * t, 'YXZ');
      q.setFromEuler(e);
      const thick = size * (0.07 + 0.05 * rand(i, 267));
      meshes[i % 3].setMatrixAt(Math.floor(i / 3), m.compose(new Vector3(x, thick * 0.35 + (lean ? size * 0.3 : 0), z), q, s.set(size, thick, size)));
    }
    for (const mesh of meshes) parts.push({ mesh, thin: true });
  }

  // Sprouts: mostly on the cushion and round it, leaning a little, of every height.
  if (o.sprouts) {
    const stalks = instanced3(filament(1, 0.03, 0.12, 6), fm.stalk, o.sprouts);
    const caps = instanced3(new IcosahedronGeometry(1, 3), fm.anther, o.sprouts);
    for (let i = 0; i < o.sprouts; i++) {
      const a = rand(i, 250) * TAU, r = 0.04 + 0.42 * rand(i, 251) ** 1.4;
      at.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      at.y = rise(at.x, at.z) - 0.006;
      const h = 0.03 + 0.12 * rand(i, 252) ** 1.6;
      tilt.set((rand(i, 253) - 0.5) * 0.5, 1, (rand(i, 254) - 0.5) * 0.5).normalize();
      q.setFromUnitVectors(up, tilt);
      m.compose(at, q, s.setScalar(h));
      stalks.setMatrixAt(i, m);
      const tip = new Vector3(0, 1, 0.12).applyMatrix4(m);
      const size = 0.007 + 0.009 * rand(i, 255);
      caps.setMatrixAt(i, new Matrix4().compose(tip, q, new Vector3(size, size * 1.1, size)));
    }
    parts.push({ mesh: stalks, thin: false }, { mesh: caps, thin: false });
  }

  // Disturbed soil round each foot: a low broken ring of crumbs pushed up as the stem grew.
  let soil: Mesh | null = null;
  if (roots.length > 0) {
    const rings = roots.map((root, j) => soilCollar(root, rand(j, 240) * 9, rise(root.at.x, root.at.z)));
    // Under a hummock, a dark bed of old moss and humus, so no light shows through the shoots.
    if (o.hummock) rings.push(dome(rise));
    soil = new Mesh(mergeGeometries(rings)!, mats.crumb);
    soil.frustumCulled = false;
    soil.receiveShadow = true;
  }
  return { parts, soil };
}

function instanced3(geometry: BufferGeometry, material: InstancedMesh['material'], count: number): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, Math.max(count, 1));
  mesh.count = count;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/** A collar of heaped, crumbly soil round a stem: highest just off the stem, falling away, lumpy. */
function soilCollar(root: Root, k: number, lift = 0): BufferGeometry {
  const rings = 12, around = 40;
  const r0 = root.radius * 0.9, r1 = root.radius * 4.5;
  const pos = new Float32Array((rings + 1) * (around + 1) * 3);
  for (let j = 0; j <= rings; j++) {
    const f = j / rings;
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * TAU;
      const lump = 1 + 0.35 * Math.sin(a * 5 + k) + 0.2 * Math.sin(a * 11 - k * 2 + f * 6);
      const r = r0 + (r1 - r0) * f * (0.85 + 0.15 * Math.sin(a * 3 + k));
      const y = root.radius * 1.1 * Math.sin(Math.PI * Math.min(1, f * 1.4 + 0.15)) * (1 - f) * lump - 0.004;
      pos.set([root.at.x + Math.cos(a) * r, y + lift, root.at.z + Math.sin(a) * r], (j * (around + 1) + i) * 3);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < rings; j++) for (let i = 0; i < around; i++) {
    const q = j * (around + 1) + i;
    index.push(q, q + 1, q + around + 1, q + 1, q + around + 2, q + around + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The bed under a hummock: a smooth dome following `rise`, sunk a hair under the shoots' feet. */
function dome(rise: (x: number, z: number) => number): BufferGeometry {
  const rings = 24, around = 48, reach = 0.6;
  const pos = new Float32Array((rings + 1) * (around + 1) * 3);
  for (let j = 0; j <= rings; j++) {
    const r = reach * (j / rings) ** 1.3;
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r;
      pos.set([x, rise(x, z) - 0.008, z], (j * (around + 1) + i) * 3);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < rings; j++) for (let i = 0; i < around; i++) {
    const q = j * (around + 1) + i;
    index.push(q, q + around + 1, q + 1, q + 1, q + around + 1, q + around + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * A plate of crust, unit across and unit thick: an irregular 7 to 9 sided outline, the top a
 * little dished, the underside inset (the edge undercut where it broke), flat-shaded facets.
 */
function plateGeometry(salt: number): BufferGeometry {
  const n = 7 + Math.floor(Math.abs(Math.sin(salt * 12.9)) * 3);
  const top: number[][] = [], bottom: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.35 * Math.sin(salt * 3.1 + i * 1.7);
    const r = 0.5 * (0.72 + 0.28 * Math.abs(Math.sin(salt * 7.3 + i * 2.9)));
    top.push([Math.cos(a) * r, 0.5, Math.sin(a) * r]);
    bottom.push([Math.cos(a) * r * 0.86, -0.5, Math.sin(a) * r * 0.86]);
  }
  const pos: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  const dish = [0, 0.38, 0];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tri(dish, top[j], top[i]);
    tri(top[i], top[j], bottom[j]);
    tri(top[i], bottom[j], bottom[i]);
    tri([0, -0.5, 0], bottom[i], bottom[j]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

/**
 * A broken rock, unit size: a low-detail sphere pushed into flat facets (a few planes cut it),
 * so its edges are sharp and its faces catch the light at different angles.
 */
function rockGeometry(salt: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 1).toNonIndexed();
  const p = g.getAttribute('position') as BufferAttribute;
  const planes: Vector3[] = [];
  for (let i = 0; i < 7; i++) {
    const a = salt * 3.7 + i * 2.39996, b = Math.sin(salt * 1.3 + i * 4.1);
    planes.push(new Vector3(Math.cos(a) * Math.sqrt(1 - b * b), b, Math.sin(a) * Math.sqrt(1 - b * b)));
  }
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i));
    // Clip against each plane at 0.7 to 0.85 of the radius.
    for (let j = 0; j < planes.length; j++) {
      const d = v.dot(planes[j]), cut = 0.7 + 0.15 * Math.abs(Math.sin(salt * 5 + j));
      if (d > cut) v.addScaledVector(planes[j], cut - d);
    }
    p.setXYZ(i, v.x * (1.1 + 0.25 * Math.sin(salt)), v.y * 0.78, v.z * (0.95 + 0.2 * Math.cos(salt * 2)));
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

/** A fragment of dead leaf, unit length: a strip with a midrib fold, curled up at its edges, torn at one end. */
function litterLeaf(salt: number): BufferGeometry {
  const g = new PlaneGeometry(0.55, 1, 4, 8);
  const p = g.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const w = 0.5 * (1 - (2 * y) ** 2 * 0.6) * (1 + 0.15 * Math.sin(y * 9 + salt));
    const xx = x * w / 0.275;
    // Curled: the edges lift, the midrib folds a little, the whole leaf bends along its length.
    const curl = 0.5 * xx * xx + 0.05 * Math.abs(xx) + 0.12 * y * y + 0.03 * Math.sin(y * 13 + salt);
    p.setXYZ(i, xx * 0.5, curl * 0.5, y);
  }
  g.computeVertexNormals();
  return g;
}
