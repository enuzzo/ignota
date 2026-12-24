import { BufferAttribute, BufferGeometry, Euler, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, Vector3 } from 'three/webgpu';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { soilMaterials } from '../render/soil';
import { crustRelief, cushion, cushionRise, cushions, hollowRim } from '../render/terrain';
import { floraMaterials } from './materials';
import { filament, smoothTube } from './shapes';
import { SLICE, type Slices } from '../slices';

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
  /**
   * Radius of the leaves lying round this foot (0 or absent: none). Under them the moss is pressed
   * into a low mat that stays below the leaves: leaves rest on the floor, the floor never swallows them.
   */
  bed?: number;
}

/** A moss shoot that grows on something laid on the floor: its foot, the way it points, its height. */
export interface Tuft { at: Vector3; up: Vector3; h: number }
/** What a setting has laid on the floor: moss of its own, and the places where nothing of the carpet's can lie. */
export interface Laid { tufts: Tuft[]; covered(x: number, z: number): boolean }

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
  /** Size of the stones, 1 as on moss. */
  stoneSize?: number;
  /**
   * The floor's kind of stone: `pebble` (moss: rounded, few) or `desert` (weathered pebbles and
   * worn rock, three times as many, fragments and grit patches). A carpet with clods (`plates`)
   * is a desert. (It was once read from `stoneSize` above 1, which gave desert rock to the moss
   * round any large animal and to the forest's foreground bank.)
   */
  rock?: 'pebble' | 'desert';
  /** A hummock of moss raised round the middle, world units high (0: flat). */
  hummock?: number;
  /** Young sprouts pushing out of the moss: a pale stalk and a glossy round cap. */
  sprouts?: number;
  /**
   * Clods of crusted silt round the plant (desert): heaped at its foot, scattered over the floor.
   * A carpet with clods lies on the desert floor's relief (terrain.ts).
   */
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
    const width = 0.17 - 0.07 * f;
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

/** A number for a lattice point, 0..1. */
function hash2(x: number, y: number, k: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(Math.round(k * 1000), 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 100000) / 100000;
}
/**
 * The carpet round a garden and the collars round each stem's foot. Returns instanced parts
 * (thin) and a still mesh of disturbed soil.
 */
export function* layCarpet(rand: Rand, o: CarpetOptions, roots: Root[], laid?: Laid): Slices<{ parts: CarpetPart[]; soil: Mesh | null }> {
  const mats = soilMaterials();
  const fm = floraMaterials();
  const parts: CarpetPart[] = [];
  const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), at = new Vector3(), tilt = new Vector3(), up = new Vector3(0, 1, 0);
  const k = rand(0, 200) * 20;
  Object.assign(cushions, { on: !o.plates && o.shoots > 0, x: 0, z: 0, turn: 0, salt: k, reach: o.reach, height: o.height });
  // The hummock: moss heaped round the clump's feet, falling away into the flat carpet.
  // A cushion, lumpy as moss grows: a broad dome with a few softer bulges on it.
  // On the desert (a carpet with clods) everything lies on the floor's relief.
  const floor = o.plates ? crustRelief : o.shoots > 0 ? cushionRise : () => 0;
  const rise = (x: number, z: number) => floor(x, z) + (o.hummock ?? 0) * Math.exp(-(x * x + z * z) / 0.06)
    * (1 + 0.22 * Math.sin(x * 23 + k) * Math.sin(z * 19 - k) + 0.12 * Math.sin(x * 47 - z * 41 + k * 2));

  // Stones and litter under something laid are out of sight: they go down, so every other keeps its number.
  const lie = laid ? (x: number, z: number) => rise(x, z) - (laid.covered(x, z) ? 1 : 0) : rise;

  // Moss: shoots in cushions, packed round each stem's foot and leaning on it.
  // Moss pressed under lying leaves: a mat of about a sixth of the height inside each bed,
  // rising back to full height over its last fifth.
  const pressed = (x: number, z: number) => {
    let k = 1;
    for (const root of roots) {
      if (!root.bed) continue;
      const d = Math.hypot(x - root.at.x, z - root.at.z) / root.bed;
      k = Math.min(k, 0.15 + 0.85 * Math.min(1, Math.max(0, (d - 0.8) / 0.25)));
    }
    return k;
  };
  const shots: { at: Vector3; h: number; lean: Vector3; yaw: number }[] = [];
  for (let i = 0; i < o.shoots; i++) {
    if (i % SLICE === SLICE - 1) yield;
    const a = rand(i, 201) * TAU, r = o.reach * rand(i, 202) ** 0.85;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const c = cushion(x, z);
    // Bare humus between the cushions, with a few stray shoots in it.
    if (c < 0.28 && rand(i, 203) > 0.12) continue;
    if (laid?.covered(x, z)) continue;
      const rim = pressed(x, z);
    shots.push({ at: new Vector3(x, rise(x, z) - 0.004, z), h: o.height * rim * (0.64 + 0.76 * Math.max(c, o.hummock ? rise(x, z) / o.hummock : 0)) * (0.8 + 0.4 * rand(i, 204)), lean: new Vector3(rand(i, 205) - 0.5, 0, rand(i, 206) - 0.5).multiplyScalar(0.5), yaw: rand(i, 207) * TAU });
  }
  yield;
  if (laid?.tufts.length) {
    const tufts = laid.tufts, geometry = clumpGeometry();
    geometry.setAttribute('shootRank', new InstancedBufferAttribute(Float32Array.from(tufts, (_, i) => i), 1));
    const mesh = instanced3(geometry, mats.shoot, tufts.length);
    tufts.forEach((t, i) => mesh.setMatrixAt(i, m.compose(t.at, q.setFromUnitVectors(up, t.up).multiply(new Quaternion().setFromAxisAngle(up, i * 2.4)), s.setScalar(t.h))));
    mesh.computeBoundingSphere();
    mesh.userData.fullCount = tufts.length;
    mesh.userData.rides = true;
    parts.push({ mesh, thin: true });
  }
  if (o.shoots > 0) {
    roots.forEach((root, j) => {
      // Under a bed of leaves the foot shows only the pressed mat.
      if (root.bed) return;
      // Many round the foot, thinning out to where a rosette's leaves lie: the moss rises between them.
      for (let i = 0; i < 160; i++) {
        const a = rand(i + j * 1000, 208) * TAU, r = root.radius * (1.1 + 12 * rand(i + j * 1000, 209) ** 1.7);
        const x = root.at.x + Math.cos(a) * r, z = root.at.z + Math.sin(a) * r;
        // Shoots close to the stem lean on it and climb a little: the moss holds the foot.
        const toward = new Vector3(-Math.cos(a), 0, -Math.sin(a)).multiplyScalar(0.5 * Math.exp(-(r - root.radius) / (root.radius * 2)));
        shots.push({ at: new Vector3(x, rise(x, z) - 0.004, z), h: o.height * (1 + 0.7 * rand(i + j * 1000, 210)), lean: toward, yaw: rand(i + j * 1000, 211) * TAU });
      }
    });
    const geos = [shootGeometry(10, 1.1), frondGeometry(8), shootGeometry(12, 0.9)];
    // Keep the small dew-bearing beds in their original three batches. Larger
    // gardens need spatial batches so the lens can reject off-screen cushions.
    const grid = o.shoots > 7000 ? 6 : 1;
    const cell = (v: number) => Math.max(0, Math.min(grid-1, Math.floor((v/o.reach+1)*grid/2)));
    const bins = Array.from({length:grid*grid*3}, () => [] as number[]);
    shots.forEach(({at}, i) => bins[3*(grid*cell(at.z)+cell(at.x))+i%3].push(i));
    bins.forEach((ids, bin) => {
      if (!ids.length) return;
      const geometry = geos[bin%3].clone();
      // The original index controls the shoot's tint. Keep it through rebatching.
      const ranks = Float32Array.from(ids, i => Math.floor(i/3));
      geometry.setAttribute('shootRank', new InstancedBufferAttribute(ranks, 1));
      const mesh = instanced3(geometry, mats.shoot, ids.length);
      ids.forEach((id, index) => {
        const sh = shots[id];
        tilt.copy(up).add(sh.lean).normalize();
        q.setFromUnitVectors(up, tilt).multiply(new Quaternion().setFromAxisAngle(up, sh.yaw));
        mesh.setMatrixAt(index, m.compose(sh.at, q, s.setScalar(sh.h)));
      });
      // Bound every shoot before the pacer thins the bed. A later increase in
      // density must never expose shoots outside a previously cached sphere.
      mesh.computeBoundingSphere();
      mesh.frustumCulled = true;
      mesh.userData.fullCount = Math.ceil((shots.length-bin%3)/3);
      parts.push({mesh, thin:true});
    });
    yield;
    parts.push(...outerMoss(rand, o, mats.shoot, laid));
  }
  yield;

  // Stones and grit. Stones half sunk, of every size (many small, few large), more of them round
  // the feet; on a dry floor (stoneSize above 1) they are angular, broken rock, many more of
  // them, a desert pavement. Each throws a soft contact shade on the floor round its foot.
  const desert = o.rock === 'desert' || (o.plates ?? 0) > 0;
  // Desert stones: weathered pebbles and worn broken rock, smooth shaded, every one its own shape
  // (ruler-cut facets read as CG). The larger ones get a finer mesh than the fragments and grit.
  const stoneGeos = desert ? [pebbleGeometry(1, 3, .2), pebbleGeometry(2.7, 3, .96), pebbleGeometry(4.1, 3, 1)] : [stoneGeometry(1), stoneGeometry(2.7), stoneGeometry(4.1)];
  const chipGeos = desert ? [pebbleGeometry(5.3, 1, .95), pebbleGeometry(6.9, 1, 1), pebbleGeometry(8.2, 1, 0)] : stoneGeos;
  const stones: { at: Vector3; size: number; yaw: number; tilt: number; shape?: Vector3 }[] = [];
  const stoneCount = desert ? o.stones * 3 : o.stones * 2;
  // Gravel lag: six patches where the wind left the heavy grains, bare silt between them.
  const patches = [0, 1, 2, 3, 4, 5].map((k) => ({ a: rand(k, 238) * TAU, r: o.reach * (0.15 + 0.7 * rand(k, 239)), w: o.reach * (0.06 + 0.1 * rand(k, 240)) }));
  for (let i = 0; i < stoneCount; i++) {
    const near = roots.length > 0 && i % 4 === 0;
    const root = roots[Math.floor(i / 4) % Math.max(roots.length, 1)];
    const a = rand(i, 220) * TAU;
    // On the desert half the stones lie in the gravel patches.
    const lag = desert && !near && i % 2 === 0 ? patches[(i >> 1) % 6] : null;
    const r = near ? root.radius * (2 + 5 * rand(i, 221)) : lag ? lag.w * 1.3 * Math.sqrt(rand(i, 221)) : o.reach * (0.08 + 0.92 * Math.sqrt(rand(i, 221)));
    const c = near ? root.at : lag ? at.set(Math.cos(lag.a) * lag.r, 0, Math.sin(lag.a) * lag.r) : at.set(0, 0, 0);
    const size = (desert ? 0.005 + 0.03 * rand(i, 222) ** 2.5 + (i % 29 === 0 ? 0.03 : 0) : 0.006 + 0.04 * rand(i, 222) ** 3) * (o.stoneSize ?? 1);
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    // Sunk by a third to a half of its height: stones lie in the floor, never on it. Desert rock
    // comes in chips, flat flakes and elongated pieces (axes from 1:1 to 4:1), sunk deeper.
    const flat = desert ? 0.25 + 0.35 * rand(i, 230) : 1, long = desert ? 1 + 1.4 * rand(i, 231) ** 2 : 1;
    const shape = new Vector3(Math.sqrt(long), flat, 1 / Math.sqrt(long));
    const sink = desert ? 0.25 + 0.3 * rand(i, 228) : 0.1 + 0.25 * rand(i, 228);
    stones.push({ at: new Vector3(x, lie(x, z) - size * flat * sink, z), size, yaw: rand(i, 223) * TAU, tilt: (rand(i, 229) - 0.5) * (desert ? 0.25 : 0.5), shape });
  }
  const leading = stones.length;
  // On the desert, broken fragments lie round each larger stone, and grit gathers in patches
  // with bare silt between (a floor of single stones scattered one by one reads as set dressing).
  if (desert) {
    const lead = stones.length;
    for (let i = 0; i < lead; i++) {
      const st = stones[i];
      if (st.size < 0.02 * (o.stoneSize ?? 1)) continue;
      for (let j = 0; j < 6; j++) {
        const a = rand(i * 31 + j, 232) * TAU, r = st.size * (1.1 + 2.5 * rand(i * 31 + j, 233));
        const x = st.at.x + Math.cos(a) * r, z = st.at.z + Math.sin(a) * r;
        const size = st.size * (0.08 + 0.22 * rand(i * 31 + j, 234) ** 1.5);
        const flat = 0.6 + 0.5 * rand(i * 31 + j, 235);
        stones.push({ at: new Vector3(x, lie(x, z) - size * flat * 0.3, z), size, yaw: rand(i * 31 + j, 236) * TAU, tilt: (rand(i * 31 + j, 237) - 0.5) * 0.3, shape: new Vector3(1, flat, 1) });
      }
    }
  }
  const big = stones.length;
  const gritCount = desert ? o.grit * 3 : o.grit;
  for (let i = 0; i < gritCount; i++) {
    if (desert && i % 20 < 17) {
      // In a patch: a tight scatter round one of six centres.
      const pc = patches[i % 6], a = rand(i, 241) * TAU, r = pc.w * Math.sqrt(rand(i, 242));
      const x = Math.cos(pc.a) * pc.r + Math.cos(a) * r, z = Math.sin(pc.a) * pc.r + Math.sin(a) * r;
      const size = 0.0015 + 0.007 * rand(i, 243) ** 2.2;
      stones.push({ at: new Vector3(x, lie(x, z) - size * 0.15, z), size, yaw: rand(i, 244) * TAU, tilt: (rand(i, 245) - 0.5) * 0.8, shape: new Vector3(1, 0.5 + 0.5 * rand(i, 246), 1) });
      continue;
    }
    const near = roots.length > 0 && i % 2 === 0;
    const root = roots[i % Math.max(roots.length, 1)];
    const a = rand(i, 224) * TAU;
    const r = near ? root.radius * (1.2 + 4 * rand(i, 225) ** 2) : o.reach * Math.sqrt(rand(i, 225)) * 0.8;
    const c = near ? root.at : at.set(0, 0, 0);
    const size = 0.0018 + 0.005 * rand(i, 226) ** 2;
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    stones.push({ at: new Vector3(x, lie(x, z) + size * 0.1, z), size, yaw: rand(i, 227) * TAU, tilt: 0 });
  }
  yield;
  // The leading stones on the fine meshes, fragments and grit on the light ones.
  const chips = stones.length - leading;
  const stoneMat = desert ? mats.stoneDesert : mats.stone;
  const stoneMeshes = [0, 1, 2].map((v) => instanced3(stoneGeos[v], stoneMat, Math.ceil(((desert ? leading : stones.length) - v) / 3)));
  const chipMeshes = desert ? [0, 1, 2].map((v) => instanced3(chipGeos[v], stoneMat, Math.ceil((chips - v) / 3))) : stoneMeshes;
  const e = new Euler();
  stones.forEach((st, i) => {
    q.setFromEuler(e.set(st.tilt, st.yaw, st.tilt * 0.6, 'YXZ'));
    m.compose(st.at, q, st.shape ? s.copy(st.shape).multiplyScalar(st.size) : s.setScalar(st.size));
    if (!desert) stoneMeshes[i % 3].setMatrixAt(Math.floor(i / 3), m);
    else if (i < leading) stoneMeshes[i % 3].setMatrixAt(Math.floor(i / 3), m);
    else chipMeshes[(i - leading) % 3].setMatrixAt(Math.floor((i - leading) / 3), m);
  });
  if (desert) for (const mesh of chipMeshes) parts.push({ mesh, thin: true });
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
    shades.setMatrixAt(i, m.compose(at.set(st.at.x, desert ? lie(st.at.x, st.at.z) + .0004 : st.at.y + st.size * .05, st.at.z), q, desert ? s.set(st.size * 2.1 * (st.shape?.x ?? 1), 1, st.size * 1.9 * (st.shape?.z ?? 1)) : s.set(st.size * 3.2, 1, st.size * 2.8)));
  }
  parts.push({ mesh: shades, thin: true });

  yield;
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
      leaves[i % 2].setMatrixAt(Math.floor(i / 2), m.compose(at.set(x, lie(x, z) + o.height * 0.35, z), q, s.setScalar(size)));
      if (i % 3 === 0) {
        q.setFromEuler(e.set(Math.PI / 2 + (rand(i, 276) - 0.5) * 0.2, rand(i, 277) * TAU, 0, 'YXZ'));
        twigs.setMatrixAt(t++, m.compose(at.set(x + 0.05, lie(x, z) + o.height * 0.25, z - 0.03), q, s.setScalar(size * 2.2)));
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
      if (laid) at.y = lie(at.x, at.z) - 0.004;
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

  yield;
  // Clods of crusted silt (desert): lumpy, crumbling, the floor's own colour. A heap of them
  // round each foot (the plant pushed up through the crust, as in the owner's references), the
  // rest in a few loose clusters over the floor. (Flat polygon plates read as cut cardboard.)
  if (o.plates) {
    const geos = [pebbleGeometry(1.3, 2, 0.9, 4), pebbleGeometry(3.1, 2, 1, 4.5), pebbleGeometry(5.7, 2, 0.7, 4)];
    // Twice the garden's count: the references heap them thick at the foot.
    const count = o.plates * 2;
    const meshes = [0, 1, 2].map((v) => instanced3(geos[v], mats.crust, Math.ceil((count - v) / 3)));
    // The edge of a scoured hollow is where the old crust breaks up.
    // Pick the strongest rim among eight candidates in each sector.
    const clusters = Array.from({ length: 9 }, (_, c) => {
      let x = 0, z = 0, best = -1;
      for (let j = 0; j < 8; j++) {
        const a = (c + rand(c * 8 + j, 291)) * TAU / 9;
        const r = .17 + .56 * rand(c * 8 + j, 292);
        const px = r * Math.cos(a), pz = r * Math.sin(a);
        const strength = hollowRim(px, pz);
        if (strength > best) { best = strength; x = px; z = pz; }
      }
      return { x, z };
    });
    for (let i = 0; i < count; i++) {
      const foot = roots.length > 0 && i % 5 === 0;
      const root = roots[i % Math.max(roots.length, 1)];
      const a = rand(i, 260) * TAU;
      let x: number, z: number, size: number;
      if (foot) {
        const r = root.radius * (1.8 + 5.2 * rand(i, 261) ** 1.5);
        x = root.at.x + Math.cos(a) * r; z = root.at.z + Math.sin(a) * r;
        // Biggest next to the stem, crumbs further out.
        size = (.011 + .026 * rand(i, 262)) * (1.2 - .5 * Math.min(1, (r / root.radius - 1.8) / 5.2));
      } else {
        const c = clusters[i % clusters.length], r = .12 * rand(i, 261);
        x = c.x + Math.cos(a) * r; z = c.z + Math.sin(a) * r;
        size = .004 + (.035 - .24 * r) * rand(i, 262) ** 2;
      }
      e.set((rand(i, 264) - 0.5) * 0.6, rand(i, 265) * TAU, (rand(i, 266) - 0.5) * 0.6, 'YXZ');
      q.setFromEuler(e);
      const flat = 0.55 + 0.35 * rand(i, 267);
      // Sunk by a third: clods sit in the floor they broke from.
      meshes[i % 3].setMatrixAt(Math.floor(i / 3), m.compose(new Vector3(x, lie(x, z) - size * flat * 0.3, z), q, s.set(size * (0.9 + 0.3 * rand(i, 268)), size * flat, size)));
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

  yield;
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

/**
 * The moss beyond the patch in focus: whole clumps of a few broad shoots, larger as they go out
 * of focus, so the floor runs on to the haze and under the lens instead of ending in a rim.
 */
function outerMoss(rand: Rand, o: CarpetOptions, material: InstancedMesh['material'], laid?: Laid): CarpetPart[] {
  // A sparse carpet (an animal's ground) is turfed all over with low clumps, and only on its fuller cushions.
  const sparse = o.shoots < 9000, turf = sparse ? Math.round(1700 * Math.min(1, o.shoots / 5000)) : 0;
  const count = turf + Math.round(3400 * Math.min(1, o.shoots / 11000));
  const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), up = new Vector3(0, 1, 0), at = new Vector3();
  const bins = Array.from({ length: 8 }, () => [] as { i: number; at: Vector3; size: number }[]);
  for (let i = 0; i < count; i++) {
    const a = rand(i, 310) * TAU, r = o.reach * (i < turf ? 0.92 * Math.sqrt(rand(i, 311)) : 0.86 + 1.9 * rand(i, 311) ** 0.8);
    const x = Math.cos(a) * r, z = Math.sin(a) * r, c = cushion(x, z);
    if (c < (sparse ? 0.4 : 0.24) && rand(i, 312) > 0.1) continue;
    if (laid?.covered(x, z)) continue;
    const size = o.height * (0.95 + 0.8 * Math.max(0, r / o.reach - 0.86)) * (0.75 + 0.5 * rand(i, 313)) * (0.7 + 0.45 * c);
    bins[Math.floor((a / TAU) * 8) % 8].push({ i, at: new Vector3(x, cushionRise(x, z) - size * 0.12, z), size });
  }
  const clump = clumpGeometry();
  return bins.filter((b) => b.length).map((b) => {
    const geometry = clump.clone();
    geometry.setAttribute('shootRank', new InstancedBufferAttribute(Float32Array.from(b, (c) => c.i), 1));
    const mesh = instanced3(geometry, material, b.length);
    b.forEach((c, n) => mesh.setMatrixAt(n, m.compose(at.copy(c.at), q.setFromAxisAngle(up, rand(c.i, 314) * TAU), s.set(c.size, c.size, c.size))));
    mesh.computeBoundingSphere();
    mesh.frustumCulled = true;
    mesh.userData.fullCount = count;
    return { mesh, thin: true };
  });
}

/** Seven shoots leaning out from one foot, each a stack of crossed leaves: about unit height, twice as wide. */
function clumpGeometry(): BufferGeometry {
  const pos: number[] = [], index: number[] = [];
  const foot = new Vector3(), stem = new Vector3(), out = new Vector3(), side = new Vector3(), p = new Vector3(), up = new Vector3(0, 1, 0);
  for (let j = 0; j < 8; j++) {
    const a = j * 2.39996, r = j ? 0.3 + 0.5 * Math.sqrt(j / 8) : 0;
    foot.set(Math.cos(a) * r * 0.9, 0, Math.sin(a) * r * 0.9);
    stem.set(Math.cos(a) * r * 0.35, 1 - 0.28 * r * r, Math.sin(a) * r * 0.35);
    for (let i = 0; i < 8; i++) {
      const f = i / 7, yaw = i * 2.39996 + j, length = 0.5 - 0.22 * f, width = 0.13 - 0.05 * f, lift = 0.95 - 0.55 * f;
      out.set(Math.cos(yaw) * Math.sin(lift), Math.cos(lift), Math.sin(yaw) * Math.sin(lift));
      side.crossVectors(out, up).normalize().multiplyScalar(width);
      const k = pos.length / 3;
      const base = foot.clone().addScaledVector(stem, 0.2 + 0.75 * f);
      for (const [t, w] of [[0, 0], [0.45, 1], [0.45, -1], [1, 0]]) {
        p.copy(base).addScaledVector(out, length * t).addScaledVector(side, w);
        pos.push(p.x, p.y, p.z);
      }
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function instanced3(geometry: BufferGeometry, material: InstancedMesh['material'], count: number): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, Math.max(count, 1));
  mesh.count = count;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  // How far what it grows on has made way for the lens (terra/lane.ts); the shoots' shader reads it.
  mesh.userData.sunk = 0;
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

/** Smooth 3D value noise, 0..1 (CPU), for the stones' shapes. */
function vnoise3(x: number, y: number, z: number, k: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const h = (i: number, j: number, l: number) => hash2(xi + i + (zi + l) * 157, yi + j, k);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const plane = (l: number) => lerp(lerp(h(0, 0, l), h(1, 0, l), sx), lerp(h(0, 1, l), h(1, 1, l), sx), sy);
  return lerp(plane(0), plane(1), sz);
}

/**
 * A desert stone, unit size, smooth shaded. `worn` 0 is a water-worn pebble (a lumpy ellipsoid);
 * toward 1 it is a broken rock whose fracture faces were rounded by wind and sand: the planes
 * that cut it meet in soft edges, never in a ruled line. Lumps at three scales on every face, a
 * flatter foot to lie on. (Ruler-cut facets on a coarse sphere read at once as fake 3D.)
 */
function pebbleGeometry(salt: number, detail: number, worn: number, rough = 1): BufferGeometry {
  const base = new IcosahedronGeometry(1, detail);
  base.deleteAttribute('uv');
  base.deleteAttribute('normal');
  const g = mergeVertices(base);
  const p = g.getAttribute('position') as BufferAttribute;
  const planes: Vector3[] = [];
  const cuts = Math.round(3 + 4 * worn);
  for (let i = 0; i < cuts; i++) {
    const a = salt * 3.7 + i * 2.39996, b = Math.sin(salt * 1.3 + i * 4.1) * 0.8;
    planes.push(new Vector3(Math.cos(a) * Math.sqrt(1 - b * b), b, Math.sin(a) * Math.sqrt(1 - b * b)));
  }
  // Soft minimum: how round the fracture edges are (wider is rounder).
  // Broken rock keeps hard fracture edges (a few hundredths of round), pebbles soft ones.
  const soft = worn > 0.6 ? 0.012 : 0.035 + 0.1 * (1 - worn);
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
    if (worn > 0) {
      for (let j = 0; j < planes.length; j++) {
        const d = v.dot(planes[j]), cut = 0.48 + 0.3 * Math.abs(Math.sin(salt * 5 + j * 1.9));
        // smin(d, cut): the vertex is pulled onto the plane, with a rounded shoulder.
        const sm = -soft * Math.log(Math.exp(-d / soft) + Math.exp(-cut / soft));
        v.addScaledVector(planes[j], (sm - d) * worn);
      }
    }
    // A fresh chip retains a tilted bedding plane, with a chipped leading
    // edge. Place the cut before the fine roughness so it still catches grit.
    if (worn > .9) {
      const plane = .54 + .24 * v.x * Math.sin(salt * 7) - .19 * v.z;
      v.y = Math.min(v.y, plane);
      v.x = Math.min(v.x, .54 + .35 * v.z - .22 * v.y);
    }
    const r = v.length();
    const n = v.clone().divideScalar(r);
    // Lumps: broad swellings, smaller knobs, a fine pitting.
    const lump = (vnoise3(n.x * 1.6 + salt, n.y * 1.6, n.z * 1.6, 31) - 0.5) * 0.34
      + (vnoise3(n.x * 4.1, n.y * 4.1 + salt, n.z * 4.1, 37) - 0.5) * 0.1 * rough
      + (vnoise3(n.x * 11, n.y * 11, n.z * 11 + salt, 41) - 0.5) * 0.035 * rough
      // A ridged octave: creases and knuckles, so no face is a smooth bean.
      - Math.abs(vnoise3(n.x * 2.6 - salt, n.y * 2.6, n.z * 2.6, 43) - 0.5) * 0.22;
    v.multiplyScalar(1 + lump);
    // A flatter foot: the lower half squashed toward its bed.
    if (v.y < 0) v.y *= 0.72;
    p.setXYZ(i, v.x * (1.08 + 0.2 * Math.sin(salt)), v.y * 0.8, v.z * (0.96 + 0.16 * Math.cos(salt * 2)));
  }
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
