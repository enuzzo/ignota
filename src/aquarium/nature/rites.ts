import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import { begin, CHASE, FLEE, GULP, HOVER, PECK, POSE, REST, ROAM, SHOW, STRAY, TEND, TRAVEL, type Mind, type Pod } from './manners';
import { abs, cos, exp, floor, max, min, PI, sin, sqrt, step } from './field';
import type { Bed } from './stone';

// What fish do with one another, two by two or from neighbour to neighbour: a wrasse cleans a tang, a
// gourami goes up for air and takes a friend along, a dwarf cichlid shows its fins at the border and
// then sees the other off, a shoal turns about, water opens round something large.
// Sources and figures: docs/library/fish-behaviour.md.

/** What a fish keeps in mind about the others. `side` and `course` hold the figure of a pair. */
export const rites = {
  temper: 0, // not in the mood again before then
  served: -Infinity, // was cleaned at this time
  air: NaN, // will want a breath
  sip: -Infinity, // had one
  intruder: -1,
  side: 1, course: 0,
  veer: Infinity, turned: -Infinity, tide: 0,
  // 0 in a loose shoal, 1 in a school under way: it holds its line and its place.
  order: 0,
};
export type Rites = typeof rites;

const tau = 2 * PI;
const clamp = (x: number, a: number, b: number) => min(b, max(a, x));
const calm = (f: Mind) => f.act === ROAM || f.act === HOVER || f.act === REST || f.act === PECK;
const low = (f: Mind) => f.zone === 'bottom' || f.zone === 'graze';
const q = new Vector3();

// ---- Air. Labyrinth fish breathe it, armoured catfish gulp it. A blue gourami at 27 degrees goes up
// twelve times an hour. Ours have a little less breath, or nobody would see it.
const lungs: Record<string, [every: number, vary: number, haste: number]> = {
  betta: [60, 70, 0.95], honey: [90, 110, 1], pearl: [100, 120, 0.8], cory: [130, 200, 3.6],
};
function breathe(f: Mind, s: Pod, time: number, front: Bed) {
  const lung = lungs[s.kind];
  if (!lung) return false;
  const next = () => lung[0] + lung[1] * unitAt(f.id + 5003, f.count);
  if (f.air !== f.air) f.air = time + next() * unitAt(f.id + 5009, 1);
  if (time < f.air) return false;
  // Something hangs over its head: look for open water first.
  const p = f.position;
  if (front(p.x, 2.2) + 0.2 > p.z || front(p.x, 1.2) + 0.15 > p.z) { f.air = time + 4; return false; }
  f.air = time + next();
  f.sip = time;
  const rise = 2.6 - p.y, run = (s.kind === 'cory' ? 0.3 : 0.75) * rise + 0.6 * f.length;
  const side = abs(p.x + run * cos(f.yaw)) > 4.9 ? -1 : 1;
  f.goal.set(p.x + side * run * cos(f.yaw), 2.64 - 0.2 * f.length, clamp(p.z - 0.4 * run * sin(f.yaw), front(p.x, 2.2) + 0.25, 1.8));
  begin(f, GULP, time, 14, lung[2], 0);
  // One leads, a friend follows. Together is safer.
  for (const o of s.members) if (o !== f && time > o.sip + 50 && o.air > time + 2 && o.position.distanceTo(p) < 7 * f.length && unitAt(o.id + 5011, f.count) < 0.4) {
    o.air = time + 0.5 + 1.8 * unitAt(o.id + 5021, f.count);
    if (calm(o)) o.until = min(o.until, o.air);
  }
  return true;
}

// ---- Cleaning. The wrasse dances up to a larger fish. If that one stops, tilts and spreads its fins,
// it is worked over from cheek to tail for some seconds.
function clean(f: Mind, s: Pod, all: Mind[], time: number, front: Bed) {
  if (s.kind !== 'cleaner' || time < f.temper) return false;
  let best = 3.4, client: Mind | undefined;
  for (const o of all) {
    if (o.length < 1.15 * f.length || !o.group.visible || o.swarm === f.swarm || !calm(o) || low(o) || time < o.served + 40 || o.steered || o.leaving !== Infinity || o.fright !== Infinity) continue;
    const d = o.position.distanceTo(f.position) + 0.6 * abs(o.position.z - 1);
    if (d < best && o.position.z > front(o.position.x, o.position.y) + 0.3 * o.length) { best = d; client = o; }
  }
  if (!client) return false;
  const t = 7 + 8 * unitAt(f.id + 5101, f.count) + best;
  f.temper = time + t + 4 + 12 * unitAt(f.id + 5107, f.count);
  client.served = time;
  client.nod = client.back = 0;
  begin(client, POSE, time, t, 0, 0);
  client.mark = f.id;
  client.goal.copy(client.position).addScaledVector(client.velocity, 0.5);
  client.goal.z = max(client.goal.z, front(client.goal.x, client.goal.y) + 0.35);
  client.gaze = client.yaw;
  // A head-stander or a tail-stander, by species. It leans over to the side that itches.
  client.side = unitAt(client.swarm + 5113, 2) < 0.5 ? 1 : -1;
  begin(f, TEND, time, t, 1.9 * f.manner.roam, 0);
  f.mark = client.id;
  // The flank turned to the glass, most of the time.
  const glass = cos(client.yaw) >= 0 ? 1 : -1;
  f.side = unitAt(f.id + 5119, f.count) < 0.8 ? glass : -glass;
  f.course = tau * unitAt(f.id + 5123, f.count);
  return true;
}

// ---- Two of a kind measure each other: flank by flank, a hand apart, every fin open, beating water at
// the other in place. Guppies bend into an S instead.
const shows: Record<string, number> = {
  apisto: 0.09, ram: 0.09, angel: 0.05, discus: 0.03, killi: 0.09, guppy: 0.03, sword: 0.05, boesemani: 0.06, galaxy: 0.025, congo: 0.05,
  honey: 0.05, pearl: 0.05, barb: 0.04, molly: 0.04, fairy: 0.09, anthias: 0.012, bartlett: 0.012, threadfin: 0.02, damsel: 0.04, daedalma: 0.04,
};
function parade(f: Mind, o: Mind, time: number, seconds: number, front: Bed) {
  if (o.leaving !== Infinity) return false;
  q.addVectors(f.position, o.position).multiplyScalar(0.5);
  const room = 0.6 * f.length;
  q.z = max(q.z, front(q.x, q.y) + room);
  if (q.z > 1.95 || abs(q.x) > 4.8 || front(q.x - room, q.y) + 0.2 > q.z || front(q.x + room, q.y) + 0.2 > q.z) return false;
  const u = (j: number) => unitAt(f.id + 5209, f.count, j);
  // Broadside to whoever looks in, but never square: the far one has to be seen past the near one.
  const course = (cos(f.yaw) >= 0 ? 0 : PI) + (u(0) < 0.5 ? -1 : 1) * (0.28 + 0.4 * u(2)), turn = u(1) < 0.55 ? PI : 0;
  // Each starts from the side it is already on.
  const over = (f.position.x - q.x) * sin(course) + (f.position.z - q.z) * cos(course) >= 0 ? 1 : -1;
  for (const a of [f, o]) {
    begin(a, SHOW, time + (a === f ? 0 : 0.25), seconds, 1.15 * a.manner.roam + 0.2, 0);
    a.goal.copy(q);
    a.nod = a.back = 0;
    a.temper = time + seconds + 12 + 26 * unitAt(a.id + 5227, a.count);
    a.course = a === f ? course : course + turn;
    a.side = a === f ? over : turn ? over : -over;
  }
  f.mark = o.id; o.mark = f.id;
  return true;
}

/** The other one gives way, in a direction of its own. */
export function rout(f: Mind, o: Mind, time: number, span: number, u: number, v: number, front: Bed) {
  begin(f, CHASE, time, span, 1.5 * f.manner.travel, 0);
  f.mark = o.id;
  begin(o, STRAY, time + 0.12, 0.5 * span + 0.7, 1.45 * o.manner.travel, 0);
  o.mark = -1;
  o.nod = o.back = 0;
  q.subVectors(o.position, f.position).setY(0).normalize();
  const side = u < 0.5 ? 0.7 : -0.7, p = o.position;
  o.goal.set(clamp(p.x + 1.7 * (q.x + side * q.z), -4.9, 4.9), clamp(p.y + 0.5 * (v - 0.5), -1.2, 2), clamp(p.z + 1.7 * (q.z - side * q.x), -1, 1.85));
  if (low(o)) o.goal.y = p.y;
  o.goal.z = max(o.goal.z, front(o.goal.x, o.goal.y) + 0.2);
}

/** Before the usual dice: is there something to settle with somebody? */
export function rite(f: Mind, s: Pod, all: Mind[], time: number, last: number, front: Bed) {
  // Called away: it starts nothing any more.
  if (f.leaving !== Infinity) return false;
  const other = all[f.first] as Mind | undefined;
  // After a parade the one at home, or the bolder one, sees the other off.
  if (last === SHOW && f.side > 0 && other && other.leaving === Infinity && other.swarm === f.swarm && unitAt(f.id + 5303, f.count) < (f.manner.guard ? 0.9 : 0.35) && other.position.distanceTo(f.position) < 2 * f.length) {
    rout(f, other, time, 0.6 + 0.7 * unitAt(f.id + 5309, f.count), unitAt(f.id + 5309, f.count, 1), 0.5, front);
    return true;
  }
  if (breathe(f, s, time, front)) return true;
  if (f.hush > 0.4) return false;
  if (clean(f, s, all, time, front)) return true;
  if (other && time > f.temper && time > other.temper && calm(other) && other.swarm === f.swarm && other.position.distanceTo(f.position) < 2.6 * f.length
    && unitAt(f.id + 5317, f.count) < (shows[s.kind] ?? 0)) return parade(f, other, time, 3.4 + 4 * unitAt(f.id + 5323, f.count), front);
  return false;
}

/** Somebody came over the border. Called for every pair near enough to care. */
export function trespass(f: Mind, o: Mind) {
  if (o.length > 1.35 * f.length || o.act === FLEE || o.act === CHASE || o.act >= POSE) return;
  // Its own kind is worth more anger than anybody else.
  if (o.swarm !== f.swarm && unitAt(f.id + 5407, o.id, floor(f.count / 3)) > 0.12) return;
  f.intruder = o.id;
}
export function defend(f: Mind, all: Mind[], home: Vector3, time: number, front: Bed) {
  const o = all[f.intruder];
  if (!o || o.leaving !== Infinity || time < f.temper || f.hush > 0.4 || !calm(f) || !calm(o) || o.position.distanceTo(home) > 1.5 * f.manner.guard! * f.length) return false;
  f.count++;
  f.nod = f.back = 0;
  if (o.swarm === f.swarm && time > o.temper && parade(f, o, time, 2.2 + 2.6 * unitAt(f.id + 5413, f.count), front)) return true;
  f.temper = time + 16 + 34 * unitAt(f.id + 5419, f.count);
  rout(f, o, time, 0.5 + 0.6 * unitAt(f.id + 5431, f.count), unitAt(f.id + 5431, f.count, 1), 0.5, front);
  return true;
}

// ---- A shoal turns about. One at the front begins, and the news runs back from neighbour to neighbour.
export function turnabout(s: Pod, time: number) {
  if (time < s.veer) return;
  // Not while they are setting out: the two would cross.
  if (time < s.since + 9 && s.place) { s.veer = s.since + 9; return; }
  s.veer = time + 9 + 17 * unitAt(s.field, 21, floor(time * 8));
  let x = 0, z = 0;
  for (const f of s.members) { x += cos(f.yaw); z -= sin(f.yaw); }
  const n = sqrt(x * x + z * z) + 1e-4;
  // Nobody to turn about with, unless enough of them go the same way.
  if (s.dark > 0.5 || s.count < 8 || n / s.count < 0.3 || (s.members[0]?.manner.heed ?? 0) < 0.32) { s.veer = min(s.veer, time + 3); return; }
  x /= n; z /= n;
  let far = -Infinity, first: Mind | undefined;
  for (const f of s.members) {
    const ahead = f.position.x * x + f.position.z * z;
    if (ahead > far && calm(f)) { far = ahead; first = f; }
  }
  if (!first) return;
  first.tide = ++s.tide;
  first.veer = time;
  // Back the way they came, and more along the tank than across it.
  first.course = Math.atan2(0.45 * z, -x) + (unitAt(s.field, 22, s.tide) - 0.5) * 0.7;
}
export function relay(a: Mind, b: Mind, d: number, time: number) {
  if (a.tide <= b.tide || a.veer !== Infinity || time > a.turned + 0.7 || d > 4.4 * b.length) return;
  b.tide = a.tide;
  b.veer = time + 0.08 + 0.9 * b.latency;
  b.course = a.course + (unitAt(b.id + 5501, a.tide) - 0.5) * 0.5;
}
export function follow(f: Mind, time: number, front: Bed) {
  f.veer = Infinity;
  if (!calm(f) && f.act !== TRAVEL) return;
  f.turned = time;
  f.count++;
  f.nod = f.back = 0;
  const p = f.position, u = unitAt(f.id + 5503, f.count), far = f.length * (4.5 + 3.5 * u);
  const x = clamp(p.x + far * cos(f.course), -4.9, 4.9);
  const y = p.y + 0.5 * f.length * (unitAt(f.id + 5507, f.count) - 0.5);
  f.goal.set(x, y, clamp(max(p.z - far * sin(f.course), front(x, y) + 0.25), -1.5, 1.85));
  begin(f, ROAM, time, 1.6 + 1.8 * u, 0.68 * f.manner.travel, 0.3 + f.manner.heed);
}

// ---- Something large comes through. Small fish keep it at the edge of sight: they part before its nose
// and run back along its flanks, so the water closes again behind the tail.
export function part(big: Mind, f: Mind, pressure: Vector3, x: number, y: number, z: number, d: number, time: number) {
  const v = big.velocity, speed = v.length();
  const reach = 0.5 * big.length + 0.45 + 0.35 * min(2, speed);
  if (speed < 0.3 || d > reach) return;
  const vx = v.x / speed, vy = v.y / speed, vz = v.z / speed, ahead = x * vx + y * vy + z * vz;
  if (ahead < -0.45 * big.length) return;
  let ox = x - ahead * vx, oy = y - ahead * vy, oz = z - ahead * vz;
  const o = sqrt(ox * ox + oy * oy + oz * oz);
  if (o < 0.03) { const s = f.id % 2 ? 1 : -1; ox = -vz * s; oy = 0; oz = vx * s; } else { ox /= o; oy /= o; oz /= o; }
  const push = 3.4 * f.length * sqrt(1 - d / reach) * min(1, speed / 0.7), back = 0.8 * step(0.75, 0, ahead / (big.length + 0.2));
  pressure.x += push * (ox - back * vx); pressure.y += push * (0.7 * oy - back * vy); pressure.z += push * (oz - back * vz);
  // At a rush it is no longer a matter of manners.
  if (speed > 1.9 && d < 0.75 * reach && ahead > 0 && time > f.calm && f.fright === Infinity && f.act !== FLEE) {
    f.fright = time + 0.03 + 0.5 * f.latency;
    f.scare = Math.atan2(-(0.9 * oz - 0.3 * vz), 0.9 * ox - 0.3 * vx);
    f.wave = 0;
  }
}

/** The wish of a fish in one of these acts. Returns true when it is over. */
export function perform(f: Mind, all: Mind[], wish: Vector3, time: number, dt: number) {
  const p = f.position, L = f.length, t = time - f.since, o = all[f.mark] as Mind | undefined;
  if (f.act === GULP) {
    wish.subVectors(f.goal, p);
    const up = f.goal.y - p.y, cory = f.urge > 2;
    if (f.back > 0) {
      // The mouth is at the film. A sip, and the head sinks again.
      f.back -= dt;
      f.nod *= exp(-dt * 3);
      wish.set(0, 0.1 * L, 0);
      if (f.back > 0) return false;
      f.nod = 0;
      return true;
    }
    if (up < 0.05 * L || time > f.until) { f.back = cory ? 0.1 : 0.55; f.nod = cory ? 0.2 : 0.3; }
    const d = wish.length() + 1e-4;
    wish.multiplyScalar((f.urge * L * min(1, 0.45 + d / L)) / d);
    return false;
  }
  if (!o || o.mark !== f.id || time > f.until) { f.nod = 0; return true; }
  if (f.act === POSE) {
    if (o.act !== TEND) { f.nod = 0; return true; }
    wish.subVectors(f.goal, p).multiplyScalar(0.8).clampLength(0, 0.25 * L);
    // It waits a moment to be sure, then offers itself.
    f.nod = 0.4 * f.side * step(0.3, 1.8, t) * step(0, 0.7, f.until - time);
    return false;
  }
  if (f.act === TEND) {
    if (o.act !== POSE) { f.nod = 0; return true; }
    const c = cos(o.yaw), h = -sin(o.yaw), way = cos(0.5 * t + f.course), sweep = sin(0.5 * t + f.course);
    // Nose to the scales, body slanting away from them.
    const slant = 0.75, turning = max(0, 1 - 2.5 * abs(way));
    // It backs off a little to turn about, or its nose would swing into the flank.
    const out = o.length * o.build.wide + L * (0.12 + 0.45 * sin(slant) + 0.2 * turning), along = 0.3 * o.length * sweep - 0.4 * L * cos(slant) * (way >= 0 ? 1 : -1);
    const height = 0.5 * o.build.deep * o.length * sin(0.83 * t + 2 * f.course) + along * Math.tan(o.pitch);
    // Seen from above, the side is to the right of the heading for +1.
    wish.set(p.x, p.y, p.z);
    wish.x = o.position.x + c * along - h * out * f.side - p.x;
    wish.y = o.position.y + height - p.y;
    wish.z = o.position.z + h * along + c * out * f.side - p.z;
    // On the wrong side of its client: first up, and only then across its back.
    if (((p.z - o.position.z) * c - (p.x - o.position.x) * h) * f.side < o.length * o.build.wide + 0.2 * L) {
      const over = (o.build.deep + o.build.keel) * o.length + 0.35 * L + o.position.y - p.y;
      wish.y = over;
      if (over > 0.2 * L) { wish.x *= 0.1; wish.z *= 0.1; }
    }
    const d = wish.length() + 1e-4;
    f.gaze = Math.atan2(-(h * (way >= 0 ? 1 : -1) * cos(slant) - c * f.side * sin(slant)), c * (way >= 0 ? 1 : -1) * cos(slant) + h * f.side * sin(slant));
    if (d > 0.7 * L) {
      // The dance: up and down on the way there, so that nobody takes it for food.
      wish.multiplyScalar((f.urge * L * min(1, 0.3 + d / (2 * L))) / d);
      wish.y += 0.9 * L * sin(time * 8.5 + f.id);
    } else wish.multiplyScalar(2.2);
    // Small nods where it finds something.
    f.nod = d < 0.5 * L ? 0.16 * max(0, sin(time * 7.3 + f.id)) * step(0.2, 0.7, sin(time * 1.9 + f.id)) : 0;
    return false;
  }
  // SHOW: the pair turns slowly about its middle.
  if (o.act !== SHOW) return true;
  const spin = 0.16 * (f.goal.x > 0 ? 1 : -1), course = f.course + spin * t;
  const gap = 0.5 * (L * f.build.wide + o.length * o.build.wide) + 0.14 * (L + o.length);
  f.gaze = course;
  // Half a length out of step along the glass, the near one a little lower.
  const near = f.side * cos(course);
  wish.set(f.goal.x + f.side * gap * sin(course) + 0.32 * L * near - p.x, f.goal.y - 0.13 * near * L - p.y, f.goal.z + f.side * gap * cos(course) - p.z);
  const d = wish.length() + 1e-4;
  if (d > 0.8 * L) wish.multiplyScalar((f.urge * L * min(1, d / L)) / d);
  else wish.multiplyScalar(1.6).clampLength(0, 0.45 * L);
  return false;
}
