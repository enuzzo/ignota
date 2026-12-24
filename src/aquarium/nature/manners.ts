import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import type { Manner } from '../gaits';
import { abs, cos, exp, floor, max, min, PI, sin, sqrt } from './field';
import type { Bed } from './stone';
import type { Build } from './bodies';
import { defend, follow, perform, rite, rout, turnabout, type Rites } from './rites';

// What each fish wants. Nothing here is shared by a pod except the place
// it happens to live in: every animal decides when its own moment ends,
// and news (we are leaving, something moved) passes from fish to fish.
export const ROAM = 0, HOVER = 1, PECK = 2, CHASE = 3, FLEE = 4, REST = 5, TRAVEL = 6, STRAY = 7, FEED = 8;
// From here on two fish have business with each other, or one with the surface: see rites.ts.
export const POSE = 9, TEND = 10, SHOW = 11, GULP = 12;
export type Act = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface Mind extends Rites {
  id: number;
  length: number;
  swarm: number;
  manner: Manner;
  zone: string;
  position: Vector3;
  velocity: Vector3;
  yaw: number;
  pitch: number;
  build: Build;
  group: { visible: boolean };
  steered: boolean; // somebody is at the controls
  act: Act;
  count: number; // decisions taken so far, the key of every draw
  since: number;
  until: number;
  goal: Vector3;
  urge: number; // wanted speed, body lengths per second
  heed: number;
  gaze: number;
  glance: number;
  place: number; // which of the pod's homes this fish believes in
  adopt: number;
  mark: number; // the fish being chased
  fright: number; // when a startle will begin
  calm: number;
  scare: number;
  wave: number;
  nod: number;
  back: number;
  sociable: number;
  latency: number;
  pace: number;
  first: number;
  leaving: number; // called out of the tank at this time, or never
  clan: number; // small company inside the pod, or -1
  company: number;
  hush: number; // 1 asleep on its fins, 0 as by day, below 0 livelier than by day
}

export interface Pod {
  members: Mind[];
  count: number;
  centre: Vector3;
  places: Vector3[];
  place: number;
  since: number;
  leave: number;
  leader: number;
  alarm: number;
  veer: number; // when the shoal turns about next, and how often it has
  tide: number;
  field: number;
  level: number;
  depth: number;
  zone: string;
  kind: string; // species
  home: boolean; // lives at fixed dens instead of moving through the tank
  open: boolean;
  dark: number; // 0 with the lamp on, 1 in the light of the moon
}

const tau = 2 * PI;
const clamp = (x: number, a: number, b: number) => min(b, max(a, x));

// Every pod weighs the same water, so without a look at the others they all
// pick the same best corner. A crowded place loses to a fair one that is free.
function settle(s: Pod, k: number, bed: Bed, front: Bed, pods: Pod[]) {
  const r = (j: number) => unitAt(s.field + 70, k, j);
  const last = s.places[(k + 3) & 3], before = s.places[(k + 2) & 3];
  const p = s.places[k & 3];
  let total = 0;
  for (const o of pods) if (o !== s && !o.home) total += o.count;
  let best = -Infinity, X = 0, Y = 0, Z = 0;
  for (let i = 0; i < 14; i++) {
    const x = (r(3 * i) - 0.5) * 8.8;
    const y = clamp(s.level + (r(3 * i + 1) - 0.5) * 1.5, -1.1, 1.75);
    const wall = front(x, y);
    const z = max(wall + 0.5, s.depth + (r(3 * i + 2) - 0.5) * 1.1);
    let crowd = 0;
    for (const o of pods) {
      if (o === s || !o.count || o.home || (o.zone === 'surface') !== (s.zone === 'surface')) continue;
      const q = o.places[o.place & 3];
      crowd += (o.count / total) * exp(-(((x - q.x) / 2.1) ** 2) - ((y - q.y) / 2.8) ** 2);
    }
    // Prefer water with nothing right behind it, where a shoal reads best.
    const open = min(1, (1.1 - wall) / 3);
    const journey = k ? (s.count > 24 ? 1.35 : 0.8) * min(3.4, abs(x - last.x)) + 0.35 * min(2.4, abs(x - before.x)) : 0;
    const score = journey + 1.3 * open - 5.4 * crowd - 3 * max(0, z - 1.5) - 2 * max(0, bed(x, z) + 0.6 - y);
    if (score > best) {
      best = score;
      X = x; Y = y; Z = min(1.6, z);
    }
  }
  p.set(X, Y, Z);
}

// Anemones and soft corals of the reef (see coral.ts), the largest first.
const dens = [[1.5, 0.67], [-2.18, 0.22], [4.73, 0.78], [-4.76, 0.76], [2.61, 0.05], [-0.36, 0.13], [-1.53, 0.55]];
const den = new Vector3();

// The middle of a fish's own world. Clownfish keep to one anemone for life,
// hatchetfish hang in small companies with gaps between them.
export function homeOf(f: Mind, s: Pod, bed: Bed) {
  if (f.manner.guard && !s.home) {
    // A place of its own, spread so that neighbours have a border and not a crowd.
    const u = (unitAt(s.field, 95) + 0.618034 * f.id) % 1, low = f.zone === 'bottom';
    const x = 8.6 * (u - 0.5), z = low ? 1.05 + 0.5 * unitAt(s.field + 96, f.id) : 0.35 + 0.7 * unitAt(s.field + 96, f.id);
    return den.set(x, bed(x, z) + (low ? 0.2 : 0.55 + 0.5 * f.sociable - 0.25 * max(0, f.hush)), z);
  }
  const home = s.places[f.place & 3];
  if (f.clan < 0) {
    if (f.hush < 0.03 || f.zone === 'bottom' || f.zone === 'graze' || f.zone === 'surface') return home;
    // With the lamp out a shoal sinks, and hangs low over sand and corals until morning.
    const ground = bed(home.x, home.z) + 0.5 + 0.45 * f.sociable;
    return den.set(home.x, home.y + min(0, ground - home.y) * 0.85 * f.hush, home.z);
  }
  if (s.home) {
    const [x, z] = dens[f.clan % dens.length];
    return den.set(x, bed(x, z) + 0.34 - 0.1 * max(0, f.hush), z + 0.3);
  }
  const r = (j: number) => unitAt(s.field + 90 + f.clan, f.place, j);
  const x = home.x + (r(0) - 0.5) * 7.6;
  // Fold back at the glass, so companies do not pile up in the corners.
  return den.set(abs(x) > 4.6 ? Math.sign(x) * 9.2 - x : x, home.y, clamp(0.3 + (r(1) - 0.5) * 2.4, -1, 1.5));
}

// Uneven companies: pairs, threes, now and then one on its own.
export function joinClan(f: Mind, s: Pod) {
  if (f.manner.mode !== 'waddle' && f.manner.mode !== 'hang') return;
  const [least, most] = s.home ? [2, 4] : [1, 5];
  const size = (clan: number) => least + floor(unitAt(s.field, 80, clan) * (most - least + 1));
  // The first company with room: whoever left makes way for a newcomer.
  f.clan = 0;
  while (s.members.filter((m) => m.clan === f.clan).length >= size(f.clan)) f.clan++;
  f.company = size(f.clan);
}

export function makePod(seed: number, slot: number, kind: string, zone: string, home: boolean): Pod {
  const i = slot % 7;
  const field = seed + 137 * slot;
  return {
    members: [], count: 0, centre: new Vector3(), kind, zone, field, home, open: false, dark: 0,
    places: Array.from({ length: 4 }, () => new Vector3()),
    place: 0, since: 0, leave: 7 + 16 * unitAt(field, 1), leader: unitAt(field, 2),
    alarm: 11 + 40 * unitAt(field, 3), veer: 5 + 14 * unitAt(field, 4), tide: 0,
    level: [0.3, -0.4, 1.05, 1.15, -0.5, -0.1, 0.72][i],
    depth: [1.05, 0.6, 0.2, 1.2, 0.8, 1.4, 0.3][i],
  };
}

// First homes, once it is known how many fish each pod has. The largest
// shoal chooses first and the others arrange themselves around it.
export function openPods(pods: Pod[], bed: Bed, front: Bed) {
  const fresh = pods.filter((s) => s.count && !s.open).sort((a, b) => b.count - a.count || a.field - b.field);
  if (!fresh.length) return;
  const settled = pods.filter((s) => s.open);
  for (const s of fresh) {
    settle(s, s.place, bed, front, settled);
    s.open = true;
    settled.push(s);
  }
}

// Pod clocks only: when does somebody leave, when does somebody jump.
export function podStep(s: Pod, time: number, bed: Bed, front: Bed, pods: Pod[]) {
  if (!s.count) return;
  if (time > s.leave && s.dark > 0.5 && unitAt(s.field, 13, floor(time)) < 0.75) s.leave = time + 14;
  if (time > s.leave && !s.home) {
    s.place++;
    settle(s, s.place, bed, front, pods);
    s.centre.setScalar(0);
    for (const f of s.members) s.centre.addScaledVector(f.position, 1 / s.members.length);
    s.since = time;
    s.leader = unitAt(s.field, 11, s.place);
    s.leave = time + 17 + 23 * unitAt(s.field, 12, s.place);
  }
  turnabout(s, time);
  if (time > s.alarm) {
    const wave = floor(time * 8);
    const f = s.members[floor(unitAt(s.field, 14, wave) * s.count)];
    const nerves = f.manner.nerves;
    s.alarm = time + ((60 + 90 * s.dark) / nerves) * (0.55 + 0.9 * unitAt(s.field, 15, wave));
    if (time > f.calm && f.fright === Infinity) {
      f.fright = time;
      f.scare = unitAt(s.field, 16, wave) * tau;
      f.wave = 0;
    }
  }
}

// A startled fish is seen by those around it. Each relay loses strength
// and costs a reaction time, so the alarm crosses a school as a wave.
export function witness(a: Mind, b: Mind, x: number, z: number, d: number, time: number) {
  if (b.fright !== Infinity || time < b.calm || a.wave > 9) return;
  const reach = 4.6 * b.length;
  if (d > reach) return;
  const kin = a.swarm === b.swarm ? 1 : 0.55;
  const chance = kin * 1.15 * (1 - (d / reach) ** 2) * 0.93 ** a.wave * (0.55 + 0.6 * b.sociable) * (1 - 0.6 * max(0, b.hush));
  if (unitAt(b.id + 6011, a.count, a.id) > chance) {
    // Unmoved this time: a fish does not reconsider the same alarm.
    b.calm = time + 1.6;
    return;
  }
  b.fright = time + 0.045 + 0.55 * b.latency * (0.5 + d / reach);
  // Away from the frightened neighbour, but mostly the way it went.
  b.scare = Math.atan2(sin(a.scare) - (0.45 * z) / d, (0.45 * x) / d + cos(a.scare));
  b.wave = a.wave + 1;
}

export const roomOf = (f: Mind, s: Pod) =>
  s.home ? 0.3 + 0.2 * Math.cbrt(f.company) : f.manner.guard ? 0.62 : (1 + 0.35 * max(0, f.hush)) * f.manner.spread * (0.42 + 0.48 * Math.cbrt(f.company || s.count));

const probe = new Vector3();
export function scatter(f: Mind, home: Vector3, reach: number, draw: (j: number) => number, bed: Bed, front: Bed) {
  const p = f.position, c = cos(f.yaw), h = -sin(f.yaw);
  // A dense core, a thin edge, and a few that keep well out of it.
  const loose = f.sociable < 0.56 ? 1.75 : 0.62 + 0.9 * (1 - f.sociable);
  let best = -Infinity;
  for (let i = 0; i < 4; i++) {
    const angle = draw(10 + 3 * i) * tau, r = loose * draw(11 + 3 * i) ** 0.7;
    const x = clamp(home.x + 1.55 * reach * r * cos(angle), -4.9, 4.9);
    // Shoals are flatter than they are long, and most changes of depth
    // are small compared with the way travelled.
    let y = home.y + 1.4 * reach * loose * (draw(12 + 3 * i) - 0.5);
    y += 0.45 * (p.y - y);
    const bottom = f.zone === 'bottom' || f.zone === 'graze';
    y = clamp(y, -1.25, 1.95);
    let z = home.z + 0.85 * reach * r * sin(angle);
    if (bottom) z = max(0.75, z);
    z = clamp(max(z, front(x, bottom ? bed(x, z) + 0.2 : y) + 0.22), -1.6, 1.88);
    if (!bottom) y = max(y, bed(x, z) + 0.4);
    if (z < front(x, y)) continue;
    probe.set(x - p.x, y - p.y, z - p.z);
    const d = probe.length() + 0.001;
    // Prefer to carry on: an about-face needs a reason.
    const score = 0.9 * (probe.x * c + probe.z * h) / d - 0.6 * abs(probe.y) / d + 0.55 * draw(30 + i) - 0.9 * max(0, 1.6 * f.length - d) / f.length;
    if (score > best) {
      best = score;
      f.goal.set(x, y, z);
    }
  }
  if (best === -Infinity) f.goal.copy(home);
}

export function begin(f: Mind, act: Act, time: number, seconds: number, urge: number, heed: number) {
  f.act = act;
  f.since = time;
  f.until = time + seconds;
  f.urge = urge * f.pace;
  f.heed = heed;
}

export function decide(f: Mind, s: Pod, all: Mind[], time: number, seed: number, bed: Bed, front: Bed) {
  const m = f.manner, p = f.position;
  const n = ++f.count;
  const draw = (j: number) => unitAt(seed + 911 + f.id, n, j);
  const home = homeOf(f, s, bed);
  // Room grows with the cube root of the number that share it.
  const reach = roomOf(f, s);
  const settled = m.mode === 'hop' || m.mode === 'cling' ? REST : HOVER;
  // Those who live on the bed measure on the bed.
  const ground = f.zone === 'bottom' || f.zone === 'graze', pause = m.pause ?? 1;
  const away = ground ? Math.hypot(p.x - home.x, p.z - home.z) : p.distanceTo(home);
  f.nod = f.back = 0;
  f.mark = -1;
  let dice = draw(0);
  const last = f.act;
  if (rite(f, s, all, time, last, front)) return;
  // In the dark a day fish stops, for longer and longer, and leaves the others alone.
  const calm = max(0, f.hush), lively = max(0, -f.hush);
  // While the school holds there is less time for business of one's own.
  const held = ground ? 0 : f.order, awake = (1 - 0.92 * calm) * (1 - 0.85 * held);
  // Far from home, or fresh from a pause: swim.
  const resting = last === HOVER || last === REST;
  if (away < 1.9 * reach + 1.2) {
    if (!resting && (dice -= m.hover * (1.3 - 0.7 * lively) * (1 - 0.85 * held) + 0.5 * calm) < 0) {
      const long = m.mode === 'cling' ? 9 : m.mode === 'hop' ? 3.4 : m.mode === 'tail' ? 1.5 : 2.6;
      begin(f, settled, time, pause * long * (1 + 2 * calm - 0.45 * lively) * (0.35 + 1.5 * draw(1) ** 1.6), 0, 0.06);
      f.goal.copy(p);
      f.gaze = f.yaw;
      f.glance = time + 0.5 + 1.1 * draw(2);
      return;
    }
    if (resting) dice = draw(3);
    if ((dice -= m.peck * awake) < 0) {
      const turn = f.yaw + (draw(4) - 0.5) * 1.5;
      const far = f.length * (0.8 + 1.3 * draw(5));
      f.goal.set(clamp(p.x + far * cos(turn), -5, 5), 0, clamp(p.z - far * sin(turn), -1.6, 1.9));
      const up = f.zone === 'surface' || draw(6) < 0.3;
      f.goal.y = clamp(p.y + far * (up ? 0.35 : -0.55), -1.8, 2.1);
      if (f.goal.z > front(f.goal.x, f.goal.y) + 0.12) {
        begin(f, PECK, time, 2.2, 0.9 * m.roam + 0.35, 0.02);
        return;
      }
    }
    if ((dice -= m.chase * awake) < 0 && f.first >= 0) {
      const other = all[f.first];
      if (other.swarm === f.swarm && other.act !== FLEE && other.leaving === Infinity && p.distanceTo(other.position) < 4 * f.length) {
        rout(f, other, time, 0.7 + 1.3 * draw(7), draw(8), draw(9), front);
        return;
      }
    }
    if ((dice -= m.stray * awake * (1.5 - f.sociable)) < 0) {
      scatter(f, home, 2.4 * reach + 0.9, draw, bed, front);
      begin(f, STRAY, time, 4 + 6 * draw(9), 1.1 * m.roam, 0);
      return;
    }
  }
  if (held > 0.35 && away < 2.6 * reach + 1.5 && alongside(f, all, draw, bed, front)) {
    begin(f, ROAM, time, 1.2 + 1.4 * draw(1), 0.6 * m.travel, m.heed + 0.3);
    return;
  }
  scatter(f, home, reach, draw, bed, front);
  const eager = away > 1.6 * reach + 0.7 ? 1.55 : 1;
  if (ground) f.goal.y = p.y;
  begin(f, ROAM, time, (1.3 + 3.6 * draw(1)) / pause, eager * m.roam * (1 - 0.52 * calm + 0.2 * lively) * (0.6 + 0.85 * draw(2)), m.heed * (1 - 0.8 * calm));
}

// A school sets out as it stands: each takes its place in it along, so all courses run side by side.
function keep(f: Mind, s: Pod, home: Vector3, bed: Bed, front: Bed) {
  if (s.count < 8 || f.clan >= 0 || f.manner.heed < 0.25 || f.zone === 'bottom' || f.zone === 'graze' || f.zone === 'surface' || f.hush > 0.4) return false;
  const p = f.position, c = s.centre, reach = 1.7 * roomOf(f, s);
  const x = home.x + clamp(0.8 * (p.x - c.x), -1.5 * reach, 1.5 * reach), z = home.z + clamp(0.8 * (p.z - c.z), -reach, reach);
  if (abs(x) > 4.9 || z > 1.88 || z < -1.6) return false;
  const y = clamp(max(home.y + clamp(0.8 * (p.y - c.y), -reach, reach), bed(x, z) + 0.4), -1.25, 1.95);
  if (z < front(x, y) + 0.22) return false;
  f.goal.set(x, y, z);
  return true;
}

// Arrived, but still a school: on in the direction of the one it watches, until the order wears off.
function alongside(f: Mind, all: Mind[], draw: (j: number) => number, bed: Bed, front: Bed) {
  const p = f.position, o = f.first >= 0 ? all[f.first] : f;
  let x = cos(f.yaw) + 1.4 * cos(o.yaw), z = -sin(f.yaw) - 1.4 * sin(o.yaw);
  const n = sqrt(x * x + z * z);
  if (n < 0.5) return false;
  const far = (f.length * (4 + 3 * draw(2))) / n;
  x = p.x + far * x; z = clamp(p.z + far * z, -1.5, 1.85);
  const y = clamp(max(p.y + 0.4 * f.length * (draw(3) - 0.5), bed(x, z) + 0.4), -1.25, 1.95);
  if (abs(x) > 4.7 || z < front(x, y) + 0.2) return false;
  f.goal.set(x, y, z);
  return true;
}

// Interruptions: a scare, or the news that the shoal is leaving.
export function attend(f: Mind, s: Pod, all: Mind[], time: number, seed: number, bed: Bed, front: Bed, busy = false) {
  if (time >= f.fright) {
    f.fright = Infinity;
    f.count++;
    f.calm = time + 7 + 9 * unitAt(seed + f.id, f.count, 40);
    const p = f.position, r = f.length * 4.2;
    // Take the clearest of a few escape headings around the first impulse.
    let best = -Infinity, course = f.scare;
    for (let i = 0; i < 7; i++) {
      const a = f.scare + (i % 2 ? 1 : -1) * floor((i + 1) / 2) * 0.62;
      const x = p.x + r * cos(a), z = p.z - r * sin(a);
      const open = min(0.3, z - front(clamp(x, -5.6, 5.6), p.y)) - 1.4 * max(0, z - 1.85) - 1.4 * max(0, abs(x) - 5) - 0.11 * i * 0.3;
      if (open > best) { best = open; course = a; }
    }
    f.scare = course;
    const lift = (unitAt(seed + f.id, f.count, 41) - 0.45) * 0.8 * f.length;
    f.goal.set(p.x + 3 * r * cos(course), clamp(p.y + lift, -1.3, 2), p.z - 3 * r * sin(course));
    const hard = 0.75 + 0.45 * unitAt(seed + f.id, f.count, 42);
    begin(f, FLEE, time, 0.34 + 0.4 * hard, (2.1 * f.manner.travel + 1.2) * hard * 0.93 ** f.wave, 0.1);
    f.mark = -1;
    f.nod = f.back = 0;
    return;
  }
  if (busy) return;
  if (time >= f.veer) follow(f, time, front);
  if (f.manner.guard) {
    f.place = s.place;
    if (f.intruder >= 0) defend(f, all, homeOf(f, s, bed), time, front);
    return;
  }
  if (f.place < s.place && f.act !== FLEE && f.act !== CHASE && f.act < POSE) {
    if (f.adopt === Infinity) {
      const leader = s.members[floor(s.leader * s.count)];
      const patience = 3.5 + 5 * unitAt(seed + f.id, s.place, 50);
      const other = f.first >= 0 ? all[f.first] : undefined;
      if (f === leader) f.adopt = max(time, s.since + 0.3);
      else if (time > s.since + patience) f.adopt = time;
      else if (other && other.swarm === f.swarm && other.place > f.place && other.act === TRAVEL && time > other.since + 0.3)
        // Followers hesitate; the least sociable wait to be left behind.
        f.adopt = time + (f.sociable < 0.6 ? 1.3 : 0.1) + 1.8 * f.latency;
    }
    if (time >= f.adopt) {
      f.adopt = Infinity;
      f.place = s.place;
      const draw = (j: number) => unitAt(seed + 911 + f.id, f.count, j);
      f.count++;
      const home = homeOf(f, s, bed);
      if (!keep(f, s, home, bed, front)) scatter(f, home, 0.8 * roomOf(f, s), draw, bed, front);
      f.mark = -1;
      f.nod = f.back = 0;
      begin(f, TRAVEL, time, 12, f.manner.travel * (0.72 + 0.4 * draw(1)), 0.5 + f.manner.heed);
      return;
    }
  }
}

// Turn the present act into a wanted velocity. Returns true when the
// moment has passed and the fish should decide again.
export function pursue(f: Mind, all: Mind[], wish: Vector3, time: number, dt: number, seed: number) {
  const p = f.position, L = f.length;
  wish.subVectors(f.goal, p);
  const d = wish.length() + 1e-4;
  switch (f.act) {
    case POSE: case TEND: case SHOW: case GULP: return perform(f, all, wish, time, dt);
    case HOVER:
    case REST: {
      // Hold the spot with small corrections. Look around now and then.
      wish.multiplyScalar(0.8);
      if (f.act === HOVER) {
        const w = f.id * 1.7;
        wish.x += 0.055 * L * sin(time * 0.83 + w);
        wish.y += 0.12 * L * sin(time * (0.9 + 0.5 * f.latency) + 2.1 * w);
        wish.z += 0.05 * L * sin(time * 0.61 + 3.3 * w);
      }
      wish.clampLength(0, 0.35 * L);
      if (time > f.glance) {
        const k = floor(time * 60);
        const u = unitAt(seed + f.id, k, 60);
        f.gaze = f.yaw + (u - 0.5) * (f.act === REST ? 0.7 : f.zone === 'surface' ? 3.6 : 1.7);
        f.glance = time + 0.5 + 2.4 * unitAt(seed + f.id, k, 61) ** 2;
      }
      return time > f.until;
    }
    case PECK: {
      if (f.back > 0) {
        // The bite is over: back off on the paired fins.
        f.back -= dt;
        f.nod *= exp(-dt * 9);
        wish.set(0, 0.12 * L, 0);
        return f.back <= 0;
      }
      if (d < 0.34 * L || time > f.until) {
        f.back = 0.32;
        f.nod = f.zone === 'surface' ? 0.3 : -0.42;
        return false;
      }
      wish.multiplyScalar((f.urge * L * min(1, 0.35 + d / (1.2 * L))) / d);
      return false;
    }
    case CHASE: {
      const other = all[f.mark];
      if (!other || time > f.until) return true;
      // At its tail and no further: a nip, not a ramming.
      wish.subVectors(other.position, p).addScaledVector(other.velocity, 0.12);
      wish.x -= 0.4 * other.length * cos(other.yaw);
      wish.z += 0.4 * other.length * sin(other.yaw);
      const gap = wish.length() + 1e-4;
      wish.multiplyScalar((f.urge * L * min(1, max(0.12, gap / L - 0.5))) / gap);
      return false;
    }
    case FLEE: {
      const t = (time - f.since) / (f.until - f.since);
      wish.multiplyScalar((f.urge * L * (1 - 0.55 * t * t)) / d);
      return t > 1;
    }
    default: {
      // Nobody swims a ruled line: the course meanders and settles.
      const bend = 0.34 * sin(time * (0.9 + f.latency) + f.id * 2.4) * min(1, d / (3 * L));
      const c = cos(bend), h = sin(bend);
      const x = wish.x * c + wish.z * h;
      wish.z = wish.z * c - wish.x * h;
      wish.x = x;
      wish.multiplyScalar((f.urge * L * min(1, 0.4 + d / (2.4 * L))) / d);
      return time > f.until || d < (f.act === TRAVEL ? 1.6 : 0.7) * L;
    }
  }
}
