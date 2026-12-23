import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import { FALLING, FLOATING, SETTLED, SWALLOWED, type Flake, type Food } from '../feed';
import { begin, homeOf, FEED, FLEE, HOVER, PECK, ROAM, type Mind, type Pod } from './manners';
import { cos, exp, floor, max, min, PI, sin, sqrt } from './field';
import type { Bed } from './stone';

// Hunger, and what a fish does about it. Whoever is nearest sees the food first, the others see a
// neighbour turn and speed up. Each kind has its own table: the film, open water, or the bed.
// Sources and figures: docs/FEEDING.md.

export interface Eater extends Mind {
  pitch: number;
  hunger: number; // 0 fed, 1 ready for a meal
  aware: number; // when the news will sink in
  keen: number; // busy with food until then
  meal?: Flake;
  bite: number; // seconds left of the strike, or 0
  mouthful: number; // size of a flake that will be spat out
  spit: number; // when
  chew: number; // no new target before then
  tried: number; // when it chose this flake
}
export const appetite = { hunger: 1, aware: Infinity, keen: -Infinity, meal: undefined as Flake | undefined, bite: 0, mouthful: 0, spit: Infinity, chew: 0, tried: 0 };

const tau = 2 * PI;
const mouth = new Vector3(), away = new Vector3();
const clamp = (x: number, a: number, b: number) => min(b, max(a, x));
const low = (f: Mind) => f.zone === 'bottom' || f.zone === 'graze';
/** Grazers live off what grows. Few of them bother. */
const cares = (f: Eater) => f.hunger > 0.3 && (f.zone !== 'graze' && f.manner.mode !== 'crawl' || unitAt(f.id + 4409, 3) < 0.3);
/** How far a fish that owns a place leaves it for a bite. */
const tether = (f: Mind) => f.manner.mode === 'waddle' ? 3.5 : f.manner.mode === 'perch' ? 3.2 : f.manner.mode === 'crawl' ? 1.6 : Infinity;

export function mouthOf(f: { position: Vector3; length: number; yaw: number; pitch: number }, out = mouth) {
  const r = 0.47 * f.length, c = cos(f.pitch);
  return out.set(f.position.x + r * c * cos(f.yaw), f.position.y + r * sin(f.pitch), f.position.z - r * c * sin(f.yaw));
}

// Over the ground from here to there: gentle slopes only, and room for the body where the crumb lies.
function reachable(f: Eater, q: Vector3, bed: Bed) {
  const p = f.position, L = f.length, x = q.x - p.x, z = q.z - p.z;
  const way = sqrt(x * x + z * z), steps = max(2, Math.ceil(way / 0.16)), stride = way / steps;
  let floor = bed(p.x, p.z);
  for (let i = 1; i <= steps; i++) {
    const X = p.x + (x * i) / steps, Z = p.z + (z * i) / steps, next = bed(X, Z);
    if (next - floor > 0.06 + 0.8 * stride) return false;
    // A stone on either hand would catch the flank.
    const sx = (0.3 * L * z) / (way + 0.001), sz = (0.3 * L * x) / (way + 0.001);
    if (max(bed(X + sx, Z - sz), bed(X - sx, Z + sz)) > next + 0.2 * L + 0.08) return false;
    floor = next;
  }
  // Room for the head where the crumb lies.
  const r = 0.3 * L + 0.08, top = q.y + 0.2 * L + 0.05 + 0.4 * r;
  for (let i = 0; i < 8; i++) if (bed(q.x + r * cos((i * PI) / 4), q.z + r * sin((i * PI) / 4)) > top) return false;
  return true;
}

// May this fish want this flake, seen from where it can go?
function within(f: Eater, m: Flake, bed: Bed, front: Bed, home?: Vector3) {
  if (m.state === SWALLOWED || m.state === FALLING) return false;
  const q = m.position, L = f.length;
  if (f.zone === 'surface') { if (q.y < 2.05) return false; }
  else if (low(f)) { if (m.state !== SETTLED || q.z < 0.55) return false; }
  // Tall fish cannot stand under the film without breaking it.
  else if (m.state === SETTLED || q.y > 2.72 - 0.42 * max(0, L - 0.42) * 2.4) return false;
  // What has almost reached the bed is left to those who live there.
  else if (tether(f) === Infinity && q.y < bed(q.x, q.z) + 0.8) return false;
  if (home && q.distanceTo(home) > tether(f)) return false;
  // Seen from the glass, most crumbs lie behind some ridge of sand. Bottom fish ask the ground instead.
  return low(f) ? reachable(f, q, bed) : q.z > front(q.x, q.y) + 0.1;
}

/** A fish sees another one feed. */
export function tell(a: Eater, b: Eater, d: number, time: number) {
  if (time > a.keen || time < b.keen || a.act !== FEED || b.aware !== Infinity || !cares(b)) return;
  if (d > (a.swarm === b.swarm ? 2 : 1.1)) return;
  b.aware = time + 0.22 + 2.2 * b.latency + 0.35 * d;
}

function choose(f: Eater, s: Pod, food: Food, time: number, bed: Bed, front: Bed) {
  const c = cos(f.yaw), h = -sin(f.yaw), p = f.position, L = f.length;
  const home = tether(f) < Infinity ? homeOf(f, s, bed) : undefined;
  // Nobody disputes a mouthful with an angelfish.
  const big = L > 0.7;
  let best = Infinity, meal: Flake | undefined;
  for (const m of food.flakes) {
    if (m.claims > 1 && !big) continue;
    const x = m.position.x - p.x, y = m.position.y - p.y, z = m.position.z - p.z;
    const d = sqrt(x * x + y * y + z * z) + 0.001;
    // Near, ahead, and not already somebody's. Taste differs a little.
    let cost = d * (1.25 - 0.35 * ((x * c + z * h) / d)) + (big ? 0.2 : 1.3) * L * m.claims + 0.5 * L * unitAt(f.id + 4513, m.id, f.count);
    if (m.state === FLOATING && f.zone !== 'surface') cost += 0.5;
    // Crumbs that rush past are hardly worth a chase.
    if (m.grain && !low(f) && d > 2.2 * L) continue;
    if (cost < best && d < 14 * L && within(f, m, bed, front, home)) { best = cost; meal = m; }
  }
  drop(f);
  if (!meal) return false;
  f.meal = meal;
  meal.claims++;
  f.count++;
  f.tried = time;
  f.bite = 0;
  f.nod = f.back = 0;
  f.mark = -1;
  begin(f, FEED, time, 5, 0, 0.03);
  return true;
}

export function drop(f: Eater) {
  if (f.meal) f.meal.claims--;
  f.meal = undefined;
  f.bite = 0;
}

// Nothing in reach just now. Mill about under the patch, or go over the sand below it.
function mill(f: Eater, food: Food, time: number, bed: Bed, front: Bed) {
  const n = ++f.count, r = (j: number) => unitAt(f.id + 4621, n, j), p = f.position, L = f.length;
  const near = food.flakes[floor(r(0) * food.flakes.length)];
  const q = near?.position ?? p;
  f.nod = f.back = 0;
  if (low(f) && near && Math.hypot(p.x - q.x, p.z - q.z) < 1.1) {
    // Bottom fish wait for it with their noses down.
    const a = f.yaw + (r(1) - 0.5) * 2.4, d = L * (0.7 + 1.4 * r(2));
    f.goal.set(clamp(p.x + d * cos(a), -5, 5), p.y, clamp(p.z - d * sin(a), 0.8, 1.9));
    begin(f, PECK, time, 1.8, 0.8 * f.manner.roam, 0.02);
    return;
  }
  const spread = 0.35 + 1.1 * r(3), a = tau * r(4);
  const x = clamp(q.x + spread * cos(a), -5, 5);
  const y = low(f) ? p.y : clamp(q.y - 0.15 - 0.75 * r(5), bed(x, q.z) + 0.45, 2.15);
  f.goal.set(x, y, clamp(max(q.z + 0.6 * spread * sin(a), front(x, y) + 0.25), -1.5, 1.8));
  begin(f, ROAM, time, 0.7 + 1.1 * r(6), f.manner.roam * (0.95 + 0.4 * r(7)), 0.12);
}

/** Notice, choose, lose interest. Returns true while food rules this fish. */
export function sense(f: Eater, s: Pod, food: Food, time: number, tick: number, dt: number, bed: Bed, front: Bed) {
  f.hunger = min(1, f.hunger + dt / 100);
  if (time >= f.spit) {
    f.spit = Infinity;
    mouthOf(f);
    away.set(cos(f.yaw), -0.15, -sin(f.yaw)).multiplyScalar(0.42).add(f.velocity);
    food.spit(f.mouthful, mouth, away);
    f.back = 0.24;
    f.chew = time + 0.28;
  }
  if (f.act === FLEE) { drop(f); return false; }
  if (time >= f.keen) {
    if (f.act === FEED) { drop(f); f.back = 0; f.until = 0; begin(f, HOVER, time, 0.6 + 2 * f.latency, 0, 0.05); f.goal.copy(f.position); f.gaze = f.yaw; }
    if (time >= f.aware) {
      f.aware = Infinity;
      if (!food.open) return false;
      f.keen = time + 13 + 12 * unitAt(f.id + 4733, f.count);
      f.chew = 0;
      if (!choose(f, s, food, time, bed, front)) mill(f, food, time, bed, front);
      return true;
    }
    if (f.aware !== Infinity || !food.open || (tick + f.id) % 10 || !cares(f)) return false;
    // The eye picks out what falls nearby. Further off it takes longer to stand out.
    const reach = f.length * min(15, 5.5 + 1.15 * max(0, food.time - food.landed));
    let nearest = reach;
    for (const m of food.flakes) if (m.state !== SWALLOWED && m.state !== FALLING) nearest = min(nearest, m.position.distanceTo(f.position));
    if (nearest < reach) f.aware = time + 0.12 + 1.6 * f.latency + (0.05 * nearest) / f.length;
    return false;
  }
  // Fed, or nothing left: the last moments are for looking round.
  if (f.hunger < 0.22 || !food.open) {
    f.keen = min(f.keen, time + 0.8 + 5 * unitAt(f.id + 4801, f.count));
    if (f.act === FEED && f.back <= 0) { drop(f); f.until = 0; mill(f, food, time, bed, front); }
    return true;
  }
  if (f.act !== FEED && time > f.chew && (tick + f.id) % 9 === 0) choose(f, s, food, time, bed, front);
  return true;
}

/** Between two bites. Called instead of the usual decision while the fish is busy with food. */
export function again(f: Eater, s: Pod, food: Food, time: number, bed: Bed, front: Bed) {
  if (time > f.chew && f.hunger >= 0.22 && choose(f, s, food, time, bed, front)) return;
  mill(f, food, time, bed, front);
}

/** Swim to the flake and take it. Returns true when it is time to choose again. */
export function hunt(f: Eater, food: Food, wish: Vector3, time: number, dt: number) {
  const L = f.length, m = f.meal;
  if (f.back > 0) {
    // A mouthful: hang back on the fins for a moment.
    f.back -= dt;
    f.nod *= exp(-dt * 5);
    wish.set(0, -0.1 * L, 0);
    return f.back <= 0;
  }
  if (!m || m.state === SWALLOWED || time - f.tried > (low(f) ? 7 : f.manner.mode === 'disc' ? 6.5 : 4.2) || (low(f) && m.state !== SETTLED) || (f.zone === 'surface' && m.position.y < 1.9)) {
    drop(f);
    f.nod *= 0.5;
    return true;
  }
  mouthOf(f);
  wish.copy(m.position).addScaledVector(m.velocity, 0.12).sub(mouth);
  // Barbels and a mouth under the head reach the last bit down to the sand.
  if (low(f)) wish.y -= clamp(wish.y, -0.3 * L, 0.1 * L);
  const d = wish.length() + 1e-4;
  const flat = sqrt(wish.x * wish.x + wish.z * wish.z);
  const facing = (wish.x * cos(f.yaw) - wish.z * sin(f.yaw)) / (flat + 1e-4);
  const r = (j: number) => unitAt(f.id + 4909, f.count, j);
  if (d < 0.1 * L + m.size + (low(f) ? 0.05 : 0.015)) {
    f.back = 0.2 + 0.18 * r(1);
    if (r(2) < 0.14) {
      // Missed: the rush of water throws it aside.
      m.velocity.set(0.3 * (r(3) - 0.5) + 0.25 * cos(f.yaw), 0.08, 0.3 * (r(4) - 0.5) - 0.25 * sin(f.yaw));
      f.chew = time + 0.2;
    } else {
      food.take(m, mouth);
      if (r(5) < 0.13) {
        f.mouthful = m.size;
        f.spit = time + 0.45 + 0.7 * r(6);
        f.chew = f.spit + 0.3;
      } else {
        f.hunger = max(0, f.hunger - (0.24 + 0.2 * r(7)) * min(1.2, sqrt(0.45 / L)));
        f.chew = time + 0.5 + 1.5 * r(8) + (f.manner.mode === 'disc' ? 0.7 : 0);
      }
    }
    drop(f);
    return false;
  }
  const lift = clamp(Math.asin(clamp(wish.y / d, -1, 1)), -0.6, 0.72);
  const aim = min(1, max(0, 1.7 - d / L));
  f.nod += ((low(f) ? -0.46 : 0.8 * lift) * aim - f.nod) * (1 - exp(-dt * 9));
  // Quick to the place, slower for the last length, then one short lunge.
  const brisk = f.manner.travel * f.pace * (time - f.tried < 1.6 ? 1.02 : 0.86);
  let speed = brisk * min(1, 0.42 + 0.3 * (d / L));
  if (f.bite > 0) {
    f.bite = max(0, f.bite - dt);
    speed = max(2.4, 1.25 * f.manner.travel);
  } else if (d < 0.5 * L && facing > 0.86 && !low(f)) f.bite = 0.36;
  wish.multiplyScalar((speed * L) / d);
  return false;
}
