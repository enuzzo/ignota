import { Matrix4, Quaternion, Vector3, type InterleavedBufferAttribute, type Mesh } from 'three/webgpu';
import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import type { Place, ShapeOrder } from '../render/reefShape';
import { SLICE, type Slices } from '../slices';
import { creatureKey } from './coat';
import type { Creature } from './creature';
import type { Part } from './parts';
import type { Habit } from './plans/reef';

/**
 * Who spends its life holding on to something, and to what (docs/DECISIONS.md, 2026-12-24, has the real
 * animal behind each line). An anchored animal does not float before the lens: it stands still where it
 * holds, and the water bends it from the foot up. Here is only what the main bundle needs: the table, the
 * pose, the framing and the few numbers the rock is poured from (render/reefShape.ts draws it).
 */
interface Life {
  /** Where: places to draw from, or the way of the stone it already grew on. */
  on: Place[] | 'stone';
  /** Without a stone of its own: which way it holds. 'disc' stands on edge, 'heart' ploughs, 'bell' lies on its back. */
  sit?: 'test' | 'disc' | 'heart' | 'bell';
  /** Height of the lower pole over the ground, in radii of the body: it stands on its spines. */
  lift?: number;
  /** Sediment covers the stone it was drawn on, and this much of the foot, in shares of the body's size. */
  drape?: number;
  /** Sediment piles up against it, this high in shares of the body's size: flat sand would cut a net of glass off. */
  heap?: number;
  /** One of a company more covered than this share is left out: only a scrap of it would show. */
  most?: number;
  /** On a wall, how far its company is turned from the lens (radians): seen from in front, heads hide what they stand on. */
  aside?: number;
}
const stone: Life = { on: 'stone' };
const LIVES: Record<string, Life> = {
  'anemone plumose': stone, 'anemone bubble': stone, 'anemone dahlia': stone, 'anemone carpet': stone, 'anemone flytrap': stone, 'anemone jewel': stone,
  'anemone felt': { on: ['sand'], drape: 0.03 },
  'trumpet goblet': stone, 'trumpet trap': stone, 'trumpet gourd': stone, 'trumpet vase': stone, 'trumpet hydroid': stone, 'trumpet pipes': stone, 'trumpet horn': stone,
  'serpulid tree': stone, 'serpulid fan': stone, 'serpulid twist': stone, 'serpulid stopper': stone, 'serpulid snail': stone, 'serpulid lace': stone,
  'basket gorgon': stone, 'basket barnacle': { on: 'stone', aside: 0.98 }, 'basket net': stone, 'basket squirt': stone,
  'basket glass': { on: ['sand'], drape: 0.06, heap: 0.045, most: 0.85 },
  'frond pen': { on: ['sand'], drape: 0.09 }, 'frond harp': { on: ['sand'], drape: 0.1 },
  'frond soft': { on: ['crest', 'rubble', 'wall'] }, 'frond fan': { on: ['wall', 'crest', 'wall'] },
  'frond plume': { on: ['crest', 'wall', 'rubble'] }, 'frond wire': { on: ['wall', 'crest'] },
  'knot serpent': { on: ['crest', 'wall'] },
  'urchin pencil': { on: ['rubble', 'crest'], sit: 'test', lift: 0.22 }, 'urchin needle': { on: ['crest', 'rubble'], sit: 'test', lift: 0.4 },
  'urchin flower': { on: ['rubble', 'sand'], sit: 'test', lift: 0.12 }, 'urchin fire': { on: ['rubble', 'sand'], sit: 'test', lift: 0.2 },
  'urchin shingle': { on: ['crest'], sit: 'test', lift: 0.02 },
  'urchin dollar': { on: ['sand'], sit: 'disc' }, 'urchin heart': { on: ['sand'], sit: 'heart' },
  'medusa upside': { on: ['sand', 'sand', 'rubble'], sit: 'bell' }, 'medusa (smooth) upside': { on: ['sand', 'sand', 'rubble'], sit: 'bell' },
  // Crinoids float with the current, never attached (owner, 2026-12-22). To let them hold on by their cirri, add the
  // families here: 'crinoid feather': { on: ['crest', 'rubble'], sit: 'test' }.
};
/** Every kind that holds on, for the check that none is under its own ground (tools/standing.mjs). */
export const HOLDERS = Object.keys(LIVES);
const STONES: Record<Habit, Place[]> = { boulder: ['crest', 'crest', 'rubble'], bank: ['rubble', 'crest'], ledge: ['crest'], wall: ['wall'], roof: ['roof'] };

export interface Hold {
  /** What the rock is made from, all but how fine it is. */
  order: Omit<ShapeOrder, 'sides'>;
  /** How the animal stands, for good. */
  pose: Quaternion;
  /** The point it holds and the way out of the rock there. */
  at: Vector3; out: Vector3;
  /** Where the lens usually stands (a direction). */
  station: Vector3;
  /** How much of the water's push the body gives to: little if it is a shell on spines. */
  give: number;
  /** How far round the camera may go, or nothing where it may go all the way. */
  arc?: [number, number];
  /** Lowest and highest angle from the zenith the camera may stand at, seen from `azimuth`: never inside the rock. */
  tilt(azimuth: number): [number, number];
  reach: number;
  /** Half of what the picture holds, along the axes of the world. */
  size: Vector3;
}

const KEY = new Vector3(-4.5, 6.2, 3.2).normalize(), V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const N = 72;

/** `from` becomes `to`, and `front` looks as nearly along `face` as that allows. */
function stand(from: Vector3, to: Vector3, front: Vector3, face: Vector3): Quaternion {
  const base = (y: Vector3, f: Vector3) => { const z = f.clone().addScaledVector(y, -f.dot(y)).normalize(); return new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z); };
  return new Quaternion().setFromRotationMatrix(base(to, face).multiply(base(from, front).transpose()));
}
/** The way out of a floor that leans towards the lens by `lean`, turned by `yaw`. */
const floor = (lean: number, yaw: number) => V(Math.sin(lean) * Math.sin(yaw), Math.cos(lean), Math.sin(lean) * Math.cos(yaw));

/** Sets an anchored animal down: its pose, the middle of its picture, the ground it asks for. Null for one that swims or drifts. */
export function* settle(genome: Genome, creature: Creature): Slices<Hold | null> {
  const given = LIVES[creature.family ?? ''];
  if (!given) return null;
  const key = creatureKey(genome), U = (i: number) => unitAt(key, 0x401d, i), habit = creature.parts?.[0].habit as Habit | undefined;
  // A colony that grew hanging under a ledge stays there: set on sand it would hang into it, out of sight.
  const life = habit === 'roof' ? stone : given;
  const choice = life.on === 'stone' ? STONES[habit ?? 'boulder'] : life.on, place = choice[Math.floor(U(0) * choice.length)];
  const body = creature.space.children[0] as Mesh, { array: data, stride } = (body.geometry.getAttribute('position') as InterleavedBufferAttribute).data, count = data.length / stride;
  const p = new Vector3();
  // What may be read: the stone at every vertex, the animal at every third (an animal has a hundred thousand and
  // more, and this happens between two frames), and nothing of the small life on the stone, which the rock may cover.
  const runs: { from: number; to: number; step: number; stone: boolean; part: Part }[] = [];
  let first = 0, read = 0;
  for (const part of creature.parts ?? []) {
    const n = (part.rows + 1) * (part.sides + 1), stone = data[(first + (n >> 1)) * stride + 25] < -0.5;
    if (!part.lodger) runs.push({ from: first, to: Math.min(first + n, count), step: stone ? 1 : 3, stone, part });
    first += n;
  }

  // ----- how it stands -----
  let axis = V(0, 1, 0), out = floor(place === 'sand' ? 0.17 : place === 'crest' ? 0.22 : 0.26, 0.5), pose: Quaternion, base = V(0, 0, 0), girth = 0.4, seat = 0;
  if (life.sit && life.sit !== 'bell') {
    // The first part of an urchin is its test, from the lower pole to the upper one.
    const test = creature.parts![0], last = (test.rows + 1) * (test.sides + 1) - 1, low = V(0, 0, 0).fromArray(data, 0), top = V(0, 0, 0).fromArray(data, last * stride);
    axis = top.clone().sub(low).normalize(); base = low.clone().add(top).multiplyScalar(0.5);
    for (let i = 0; i <= last; i++) { p.fromArray(data, i * stride).sub(base); girth = Math.max(i ? girth : 0, Math.sqrt(Math.max(p.lengthSq() - p.dot(axis) ** 2, 0))); }
    if (life.sit === 'disc') { out = floor(0.17, 0.1); pose = new Quaternion().setFromAxisAngle(V(0, 1, 0), 0.25); axis = out.clone().applyQuaternion(pose.clone().invert()); seat = -0.38 * girth; }
    else {
      out = life.sit === 'heart' ? floor(0.42, 0.25) : creature.family === 'urchin shingle' ? V(-0.34, 0.74, 0.58).normalize() : floor(0.38, 0.2);
      pose = stand(axis, out, V(0, 0, 1), V(0.2, 0, 1)); seat = low.clone().sub(base).dot(axis) - (life.sit === 'heart' ? -0.55 : life.lift!) * girth;
    }
  } else if (place === 'wall') {
    // A company looks out of its wall at the lens; one alone grows out of it sideways, its flat side to the lens.
    if (habit) { axis = V(0, 0.25, 1).normalize(); pose = new Quaternion().setFromAxisAngle(V(0, 1, 0), -(life.aside ?? 0.62)); out = axis.clone().applyQuaternion(pose); }
    else { out = V(-0.78, 0.2 + 0.3 * U(1), 0.5).normalize(); pose = stand(axis, out, V(0, 0, 1), V(-0.15, 0.1, 1)); }
  } else if (place === 'roof') { axis = V(0, -0.92, 0.4).normalize(); pose = new Quaternion().setFromAxisAngle(V(0, 1, 0), 0.35); out = axis.clone().applyQuaternion(pose); }
  else pose = stand(axis, out, V(0, 0, 1), V(Math.sin(0.5), 0, Math.cos(0.5)));

  // ----- the plane, in creature space -----
  const back = pose.clone().invert(), x = new Vector3(), z = new Vector3(), across = V(1, 0, 0).applyQuaternion(back);
  x.copy(across).addScaledVector(axis, -across.dot(axis)).normalize(); z.crossVectors(x, axis);
  const heights: number[] = [], feet: number[] = [], company: number[][] = [];
  let half = 0;
  for (const { from, to, step, stone, part } of runs) for (let i = from, k = 0; i < to; i += step, k++) {
    const o = i * stride, a = data[o] - base.x, b = data[o + 1] - base.y, c = data[o + 2] - base.z, u = Math.abs(a * x.x + b * x.y + c * x.z), v = Math.abs(a * z.x + b * z.y + c * z.z);
    if (++read % SLICE === 0) yield;
    if (k % 7 === 0) { const h = a * axis.x + b * axis.y + c * axis.z; (stone ? heights : feet).push(h); if (!stone && part.who) (company[part.who] ??= []).push(h); }
    if (u > half) half = u;
    if (v > half) half = v;
  }
  heights.sort((a, b) => a - b); feet.sort((a, b) => a - b);
  const s = creature.reach / 2.2, owns = heights.length > 0;
  if (owns) {
    // The stone it came with is the top of the rock: most of it is inside.
    const top = heights[Math.floor(heights.length * 0.97)], deep = heights[0], foot = feet[Math.floor(feet.length * 0.01)] ?? top;
    seat = life.drape === undefined && !habit ? top - 0.24 * (top - deep) : life.drape ? top - 0.12 * (top - deep) + life.drape * creature.reach : Math.max(deep + 0.25 * (top - deep), Math.min(top - 0.3 * (top - deep), foot - 0.02 * s));
  } else if (life.sit === 'bell') seat = feet[Math.floor(feet.length * 0.004)] + 0.13 * half; // It holds on by the middle of its bell, pressed into the sand: on the pole alone it would hover.
  const at = base.clone().addScaledVector(axis, seat);
  // The sand would leave a scrap of these in the open: they are left out. Never the eldest, which is not counted here.
  const allowed = life.most, sunk = allowed === undefined ? [] : company.map((h) => h.filter((y) => y - seat < 0.035 * s + 0.9 * (life.heap ?? 0) * creature.reach).length > allowed * h.length);

  // ----- what stands on it, seen from above -----
  half = Math.min(half * 1.04, 1.7 * creature.reach);
  const stoneTop = new Float32Array(N * N).fill(NaN), under = new Float32Array(N * N).fill(NaN), buried = life.sit && life.sit !== 'test' ? 0.12 * s : -Infinity;
  let covered = 0;
  const cell = N / (2 * half), mid = N / 2;
  for (const { from, to, step, stone, part } of runs) if (!sunk[part.who ?? 0]) for (let i = from; i < to; i += step) {
    const o = i * stride, a = data[o] - at.x, b = data[o + 1] - at.y, c = data[o + 2] - at.z;
    const u = Math.floor((a * x.x + b * x.y + c * x.z) * cell + mid), v = Math.floor((a * z.x + b * z.y + c * z.z) * cell + mid);
    if (++read % SLICE === 0) yield;
    if (u < 0 || v < 0 || u >= N || v >= N) continue;
    const h = a * axis.x + b * axis.y + c * axis.z, k = v * N + u;
    if (stone) {
      if (!(stoneTop[k] >= h)) { if (Number.isNaN(stoneTop[k])) covered++; stoneTop[k] = h; }
    } else if (h > buried && !(under[k] <= h)) under[k] = h;
  }
  // The rock carries on the cover of the stone the animal came with; bare rock draws one of its own.
  const crust = creature.parts?.find((part) => part.crust)?.crust ?? { seed: Math.floor(unitAt(key, 0x401d, 15) * 1e6), pink: U(10), turf: U(13), rust: U(11), dark: 0.25 + 0.6 * U(14), roof: false, fine: 1.2 / s };
  const foot = owns ? Math.sqrt(covered / Math.PI) * (2 * half / N) : life.sit === 'bell' ? 0.8 * half : 0.75 * girth;

  // ----- the picture: the animal, its foot, and a hand of rock under it -----
  const middle = creature.space.position.clone().negate(), kept: Vector3[] = [];
  for (const q of creature.outline) {
    p.copy(q).add(middle).sub(base);
    const h = p.dot(axis) - seat;
    if (!owns || h > 0.06 * s) kept.push(q.clone().add(middle));
  }
  // The outline is a sample and may miss the tip of a blade: the farthest points across the picture are kept too.
  const ways = Array.from({ length: 8 }, (_, i) => V(Math.cos(i * 0.785), Math.sin(i * 0.785), 0).applyQuaternion(back)), most = ways.map(() => -Infinity), tip = ways.map(() => -1);
  for (const { from, to, stone } of runs) if (!stone) for (let i = from; i < to; i += 9) {
    const o = i * stride, a = data[o], b = data[o + 1], c = data[o + 2];
    if (++read % SLICE === 0) yield;
    if ((a - at.x) * axis.x + (b - at.y) * axis.y + (c - at.z) * axis.z < 0) continue;
    for (let k = 0; k < 8; k++) { const w = ways[k], d = a * w.x + b * w.y + c * w.z; if (d > most[k]) { most[k] = d; tip[k] = o; } }
  }
  for (const o of tip) if (o >= 0) kept.push(V(0, 0, 0).fromArray(data, o));
  for (let i = 0; i < 8; i++) kept.push(at.clone().addScaledVector(x, Math.cos(i * 0.785) * foot * 0.7).addScaledVector(z, Math.sin(i * 0.785) * foot * 0.7).addScaledVector(axis, -0.02 * s));
  yield;
  // Centred in the world, not in the animal: it does not turn any more. From here on the animal is changed.
  for (const { from, to, part } of runs) if (sunk[part.who ?? 0]) {
    part.out = true;
    // All its vertices in one point under the sand: nothing of it is drawn.
    p.fromArray(data, from * stride).addScaledVector(axis, seat - 0.6 * s - p.clone().sub(base).dot(axis));
    for (let i = from; i < to; i++) { p.toArray(data, i * stride); if (++read % SLICE === 0) yield; }
  }
  if (sunk.some(Boolean)) (body.geometry.getAttribute('position') as InterleavedBufferAttribute).data.needsUpdate = true;
  const box = { min: V(9e9, 9e9, 9e9), max: V(-9e9, -9e9, -9e9) };
  for (const q of kept) { p.copy(q).applyQuaternion(pose); box.min.min(p); box.max.max(p); }
  const centre = box.min.clone().add(box.max).multiplyScalar(0.5).applyQuaternion(back), shift = middle.clone().sub(centre);
  creature.space.position.copy(centre).negate();
  creature.outline.splice(0, Infinity, ...kept.map((q) => q.sub(centre)));
  creature.bounds.makeEmpty();
  for (const q of creature.outline) creature.bounds.expandByPoint(q);
  for (const l of creature.landmarks ?? []) l.add(shift);
  const extent = creature.bounds.getSize(p);
  creature.size = Math.max(extent.x, extent.y, extent.z);
  creature.reach = 0.5 * extent.length();

  const world = (v: Vector3) => v.clone().applyQuaternion(pose), o = world(at.clone().sub(centre)), wx = world(x), wz = world(z);
  const plane = { o: o.toArray(), x: wx.toArray(), y: world(axis).toArray(), z: wz.toArray() };
  return {
    order: {
      place, key, s, foot, ...plane, n: N, half, stone: stoneTop, under, drape: life.drape !== undefined, heap: (life.heap ?? 0) * creature.reach,
      light: [KEY.dot(wx), KEY.dot(out), KEY.dot(wz)],
      crust, into: [...[V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)].flatMap((e) => world(e).toArray()), ...centre.toArray()],
      spines: life.sit === 'test', stem: creature.family === 'frond pen' ? 0.2 * s : 0, sheet: /^(frond (fan|soft)|knot serpent)$/.test(creature.family ?? '') ? 0.62 * s : 0,
    },
    pose, at: o, out,
    station: place === 'roof' ? V(0.2, -0.05, 1) : V(0.25, 0.12, 1),
    give: life.sit && life.sit !== 'bell' ? 0.12 : 1,
    // Beside a wall as far as the wall lets one see, on both sides.
    arc: place === 'wall' || place === 'roof' ? [-1.25, Math.min(1.45, Math.acos(0.13 / Math.hypot(out.x, out.z)))].map((a) => a + Math.atan2(out.x, out.z)) as [number, number] : undefined,
    tilt(azimuth) {
      // cos of the angle to the way out of the rock, kept over a small margin at every azimuth.
      const a = out.x * Math.sin(azimuth) + out.z * Math.cos(azimuth), r = Math.hypot(a, out.y) || 1, open = Math.acos(Math.min(0.1 / r, 1));
      let mid = Math.atan2(a, out.y);
      if (out.y < 0 && mid < 0) mid += 2 * Math.PI;
      return [Math.max(0, mid - open), Math.min(Math.PI, mid + open)];
    },
    reach: creature.reach, size: box.max.clone().sub(box.min).multiplyScalar(0.5),
  };
}
