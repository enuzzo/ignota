import { Group, Matrix4, Mesh, Quaternion, Vector3, type Material, type PerspectiveCamera } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import type { Genome } from '../../genome/genome';
import { Arms } from '../../motion/arms';
import { Bell } from '../../motion/bell';
import type { Tier } from '../../render/pacer';
import type { Cast } from './cast';
import { Pose, wear } from './flesh';

const { sin, cos, exp, max, min, abs, hypot, PI } = Math;

/** One animal in the water or on the rock: a mesh of its species, a pose of its own. */
export interface Living {
  group: Group;
  genome: Genome;
  mesh: Mesh;
  cast: Cast;
  pose: Pose;
  level: number;
  /** What it swims with: the stroke gives the shape and the travel together. */
  bell?: Bell;
  arms?: Arms;
}

/** Strokes that flow into one another: a longer push, no wait, and each arm behind its neighbour, tip behind root. */
const trailing = { power: 0.44, back: 0.5, lag: 0.3, lead: 0.17 };
const axis = new Vector3(), up = new Vector3(0, 1, 0);

export function living(cast: Cast, size: number, key: number, material: Material, share = 1, soft = false): Living {
  const group = new Group(), mesh = new Mesh(cast.levels[1], material), pose = new Pose();
  const { plan, genome } = cast, { bell: bells, arms: oars, coil } = plan.motion ?? {};
  // The group is what the lens follows: its middle is the animal's, its scale the animal's length.
  group.scale.setScalar(size);
  mesh.scale.setScalar(1 / cast.size);
  mesh.position.copy(cast.pivot).multiplyScalar(-1 / cast.size);
  if (plan.mode === 'rooted') {
    mesh.position.y -= cast.height / cast.size / 2;
    pose.crown = cast.pivot.y + 0.35 * cast.height;
    pose.neck = 0.4 * cast.height;
  }
  group.add(mesh);
  pose.time = 40 * unitAt(key, 1);
  pose.rate = plan.tissue?.rate ?? 0.9;
  pose.clear = cast.clear;
  pose.fieldAmp = cast.size * 0.018 * (plan.family?.startsWith('siphonophore') ? 2.4 : 1);
  pose.glow.copy(cast.accent).multiplyScalar(share);
  // A beat of its own for each animal, or a cloud of siblings would pulse as one. The rate goes
  // with the width of the bell in this tank (a unit is a decimetre): the young beat faster.
  const cm = (20 * (bells?.radius ?? 0) * size) / cast.size;
  const bell = bells && new Bell({ ...bells, cm, seed: key }), arms = oars && new Arms({ ...oars, ...(soft && trailing), seed: key });
  if (bell) {
    pose.bell = 1;
    pose.bellShape.copy(bell.shape);
    pose.bellLip.copy(bell.lip);
  }
  if (arms) {
    pose.armsAxis.copy(arms.axis);
    pose.armsHeart.copy(arms.heart);
    pose.armsBeat.copy(arms.beat);
    pose.armsRest.copy(arms.rest);
  }
  pose.fold = plan.motion?.fold ?? 0;
  if (coil) {
    pose.coil.set(...coil.axis, coil.amp);
    pose.coilAt.set(...coil.at, (2 * PI) / coil.period);
  }
  wear(mesh, pose);
  return { group, genome, mesh, cast, pose, level: 1, bell, arms };
}

/** The mesh each animal deserves at the size it has on screen. Two thresholds, so a slow zoom never flickers. */
export function resolve(animals: Living[], camera: PerspectiveCamera, tier: Tier) {
  const scale = (camera.projectionMatrix.elements[5] * innerHeight) / 2, bias = tier === 'high' ? 1 : tier === 'medium' ? 1.5 : 2.6;
  for (const a of animals) {
    const px = (a.group.scale.x * scale) / max(0.2, camera.position.distanceTo(a.group.position)) / bias;
    // A tree has many small things on it, each of which must be round before the whole of it fills the picture.
    const dense = a.cast.triangles[0] > 90000 ? 2.4 : 1, near = (a.level === 0 ? 270 : 320) * dense, far = a.level === 2 ? 135 : 110;
    const level = px > near ? 0 : px > far ? 1 : 2;
    if (level === a.level && a.mesh.geometry === a.cast.levels[level]) continue;
    a.level = level;
    a.mesh.geometry = a.cast.levels[level];
  }
}

export type Way = 'bell' | 'chain' | 'feather' | 'shell' | 'oar' | 'slug';
export interface Drifter extends Living {
  way: Way;
  velocity: Vector3;
  heading: Vector3;
  turn: number;
  clock: number;
  key: number;
  home: Vector3;
  /** Carried round the whole tank by the current, or held near its own station. */
  carried: boolean;
  /** How far it strays from its station. */
  roam: number;
  /** How far it goes up and down there. */
  rise: number;
  /** Its mean speed. Most of it is spent against its own weight, so it never climbs out of its station. */
  coast: number;
  /** Food it smells: where, and how much it wants it (0 to 1). */
  lure: Vector3;
  appetite: number;
  /** Taken out of the tank by its owner. */
  absent?: boolean;
}

/** The water that carries them: velocity in decimetres per second. */
export type Current = (x: number, y: number, z: number, out: Vector3) => Vector3;

const flow = new Vector3(), wish = new Vector3(), side = new Vector3(), post = new Vector3(), aim = new Quaternion(), roll = new Quaternion(), toward = { x: 0, z: 0 };
const half = new Vector3(5.7, 2.35, 2.1);

export function drifter(body: Living, way: Way, key: number, at: Vector3, carried = false, roam = 0.7, rise = roam * 0.4): Drifter {
  const r = (i: number) => unitAt(key, i);
  const heading = way === 'shell' || way === 'oar' || way === 'slug' ? new Vector3(r(2) < 0.5 ? -1 : 1, 0, 0.4 * (r(3) - 0.5)).normalize() : new Vector3(r(2) - 0.5, 1.5, 0.6 * (r(3) - 0.5)).normalize();
  body.group.position.copy(at);
  return { ...body, way, velocity: new Vector3(), heading, turn: 2 * PI * r(4), clock: r(5), key, home: at.clone(), carried, roam, rise, coast: 0, lure: at.clone(), appetite: 0 };
}

const local = new Matrix4(), world = new Matrix4(), ahead = new Vector3(), over = new Vector3(), across = new Vector3();
{
  // How the studio lays a sea slug down: head towards the lens by a little, back rolled to it (plans/swimmers.ts, `lie`).
  const yaw = 0.31, tilt = 0.9;
  ahead.set(cos(yaw), 0, sin(yaw));
  over.set(-sin(yaw) * sin(tilt), cos(tilt), cos(yaw) * sin(tilt)).normalize();
  local.makeBasis(ahead, over, across.crossVectors(ahead, over)).transpose();
}
/** Share of its time a sea slug spends off the ground, as an eased 0 to 1. */
const aloft = (t: number) => {
  const c = t - Math.floor(t), s = (x: number) => (x = max(0, min(1, x))) * x * (3 - 2 * x);
  return s((c - 0.5) / 0.2) * s((1 - c) / 0.2);
};

/** A sea slug glides over sand and stone on its foot. Now and then it lets go and swims, all mantle, then comes down. */
function creep(a: Drifter, step: number, time: number, ground: (x: number, z: number) => number) {
  const { group, velocity: v, heading: h, key } = a, p = group.position, size = group.scale.x, phase = 6.28 * unitAt(key, 6), reach = 0.3 * size;
  const flight = a.rise * aloft(time / 150 + unitAt(key, 8)) * (1 - 0.8 * a.appetite);
  // Round and round a long loop of its own, unless it smells food.
  post.set(a.home.x + a.roam * sin(time * 0.034 + phase), 0, a.home.z + 0.3 * sin(time * 0.068 + 2 * phase + 0.6)).lerp(a.lure, a.appetite);
  side.set(post.x - p.x, 0, post.z - p.z);
  const far = side.length(), pace = 0.13 * min(1, far / (0.4 * size));
  side.normalize();
  // It turns in a curve, never on the spot.
  const wants = max(-0.35, min(0.35, Math.atan2(h.x * side.z - h.z * side.x, h.x * side.x + h.z * side.z))) * min(1, far / (0.3 * size));
  a.turn += (wants - a.turn) * (1 - exp(-step / 1.5));
  h.set(h.x * cos(a.turn * step) - h.z * sin(a.turn * step), 0, h.x * sin(a.turn * step) + h.z * cos(a.turn * step)).normalize();
  const ease = 1 - exp(-step / 1.4);
  v.x += (h.x * pace - v.x) * ease;
  v.z += (h.z * pace - v.z) * ease;
  p.x = max(-5.2, min(5.2, p.x + v.x * step));
  p.z = max(-1.9, min(2.12 - 0.2 * size, p.z + v.z * step));
  // The foot rests on what its whole length covers, not on each grain.
  const head = ground(p.x + h.x * reach, p.z + h.z * reach), tail = ground(p.x - h.x * reach, p.z - h.z * reach), front = ground(p.x, p.z + reach), rear = ground(p.x, p.z - reach);
  const floor = max((head + tail) / 2, (front + rear) / 2, ground(p.x, p.z)) + 0.13 * size + flight;
  const before = p.y;
  p.y = step ? p.y + (floor - p.y) * (1 - exp(-step / 0.9)) : floor;
  const free = min(1, flight / 0.5), climb = step ? (p.y - before) / step : 0;
  ahead.set(h.x, max(-0.6, min(0.6, ((head - tail) / (2 * reach)) * (1 - free) + climb * 2.5 * free)), h.z).normalize();
  // Its back leans to the glass, whichever way it goes, and rolls slowly while it swims.
  over.set(0.16 * free * sin(time * 0.5 + phase), 1, 0.55 + 0.45 * free + ((rear - front) / (2 * reach)) * 0.6 * (1 - free) + 0.2 * free * sin(time * 0.37));
  over.addScaledVector(ahead, -over.dot(ahead)).normalize();
  aim.setFromRotationMatrix(world.makeBasis(ahead, over, across.crossVectors(ahead, over)).multiply(local));
  group.quaternion.slerp(aim, step ? 1 - exp(-step / 0.8) : 1);
}

export function advance(swarm: Drifter[], dt: number, time: number, current: Current, gap?: (x: number, y: number, z: number, r: number) => number, ground?: (x: number, z: number) => number) {
  const step = min(dt, 0.05);
  for (const a of swarm) {
    if (!a.group.visible) continue;
    const { group, pose, cast, velocity: v, heading: h, key } = a, p = group.position, size = group.scale.x, move = a.genome.move;
    const r = (i: number) => unitAt(key, i), phase = 6.28 * r(6);
    current(p.x, p.y, p.z, flow);
    pose.time += step;
    if (a.way === 'slug') {
      creep(a, step, time, ground!);
      continue;
    }
    let thrust = 0, travel = 0;
    if (a.way === 'chain') {
      const cadence = (0.2 + 0.28 * move.rate) * min(1.1, (4 / cast.size) ** 0.5) * (1 + 0.16 * sin(time * 0.41 + phase));
      a.clock += step * cadence;
      const c = a.clock % 1;
      const drive = c < 0.34 ? sin((c / 0.34) * PI) : c > 0.48 && c < 0.84 ? 0.24 * sin(((c - 0.48) * PI) / 0.36) ** 2 : 0;
      pose.pulse.set(a.clock, 0.1, 0.55, 0.84);
      thrust = drive * 0.1 * (0.55 + 0.45 * move.vigor) * min(1, 0.45 + 0.4 * size);
    } else if (a.way === 'shell') {
      a.clock += step * 0.36;
      const c = a.clock % 1;
      // A long breath out that swells and dies away, then a glide.
      thrust = c < 0.62 ? 0.27 * sin((c / 0.62) * PI) ** 2 : 0;
    } else if (a.way === 'oar') {
      a.clock += step * (0.7 + 0.5 * move.rate);
      pose.stroke.set(a.clock * 2 * PI, cast.size * 0.022, 0.7, 4.4);
      thrust = 0.16 * (1 + 0.6 * sin(time * 0.33 + phase));
    }
    // It keeps to its own water, leaves the panes and the rock, and makes room for others.
    const swims = a.way === 'shell' || a.way === 'oar';
    if (a.carried) {
      // Round the drum once in about two and a half minutes, each on a track of its own.
      const rx = max(1.2, hypot(a.home.x - 0.4, a.home.y * 1.9)), angle = Math.atan2(a.home.y * 1.9, a.home.x - 0.4) - time * 0.042;
      post.set(0.4 + min(4.7, rx) * cos(angle), min(1.95, rx * 0.52) * sin(angle) - 0.2, a.home.z);
    } else post.set(a.home.x + a.roam * sin(time * 0.031 + phase), a.home.y + a.rise * sin(time * 0.043 + phase * 1.7), a.home.z);
    // Food changes where it wants to be, never how it moves.
    const lured = a.appetite;
    post.lerp(a.lure, lured);
    wish.set(swims ? 0 : max(-0.22, min(0.22, (post.x - p.x) * 0.4)), max(-0.22, min(0.22, (post.y - p.y) * 0.5)), 0);
    const reach = size * 0.42;
    wish.x -= Math.sign(p.x) * max(0, abs(p.x) + reach - half.x) * 2.2;
    wish.y -= Math.sign(p.y) * max(0, abs(p.y) + reach - half.y) * 2.2;
    wish.z += max(-0.2, min(0.2, (post.z - p.z) * (0.12 + 0.3 * lured))) - Math.sign(p.z) * max(0, abs(p.z) + reach - half.z) * 2.2;
    for (const b of swarm) {
      if (b === a || !b.group.visible) continue;
      side.subVectors(p, b.group.position);
      side.z *= 0.6;
      const room = (size + b.group.scale.x) * 0.47, d = side.length();
      if (d < room && d > 1e-4) wish.addScaledVector(side, ((room - d) / d / room) * (0.9 + 1.3 * lured));
    }
    if (gap) {
      const need = reach + 0.1, clear = gap(p.x, p.y, p.z, need);
      if (clear < need) wish.y += (need - clear) * 1.6;
    }
    // A bell steers by leaning, slowly. A swimmer turns its head towards where it goes.
    if (swims) {
      const bend = 0.32 * sin(time * 0.11 + phase) + (abs(p.x) > half.x - reach - 0.5 && h.x * p.x > 0 ? 0.55 : 0);
      // The shorter way round to the food, at the pace it always turns.
      const x = a.lure.x - p.x, z = a.lure.z - p.z, far = hypot(x, z) + 1e-4;
      const wants = max(-0.6, min(0.6, 1.6 * Math.atan2(h.x * z - h.z * x, h.x * x + h.z * z))) * min(1, far / (0.3 * size));
      a.turn = (bend + (wants - bend) * lured) * step;
      side.set(h.x * cos(a.turn) - h.z * sin(a.turn), 0, h.x * sin(a.turn) + h.z * cos(a.turn));
      side.z += wish.z * step;
      side.normalize();
      h.set(side.x, h.y + (max(-0.3, min(0.3, wish.y * 0.6)) - h.y) * min(1, step * 2), side.z).normalize();
      aim.setFromAxisAngle(up, Math.atan2(-h.z, h.x));
      axis.set(-h.z, 0, h.x).normalize();
      aim.premultiply(roll.setFromAxisAngle(axis, Math.asin(max(-0.6, min(0.6, h.y)))));
    } else {
      const lean = a.way === 'feather' ? 0.28 : 0.55;
      side.set(lean * sin(time * 0.071 + phase) + wish.x * 0.35 + flow.x * 1.2, 1.15, 0.5 * lean * sin(time * 0.053 + 2 * phase) + wish.z * 0.35 + 0.18).normalize();
      a.turn += step * (0.05 + 0.08 * (r(7) - 0.5));
      roll.setFromAxisAngle(up, a.turn);
      if (a.bell) {
        // Only an uneven stroke turns a bell: it is told where to lean, and gets there beat by beat.
        const { bell } = a, c = cos(a.turn), q = sin(a.turn);
        toward.x = Math.asin(side.x);
        toward.z = Math.asin(side.z);
        bell.step(step, 0.92 + 0.14 * sin(time * 0.41 + phase), toward);
        const { beat, wake } = bell;
        // Sides of the bell are named in its own space, turns in the tank's.
        pose.bellBeat.set(beat.x, beat.y, beat.z * c - beat.w * q, beat.z * q + beat.w * c);
        pose.bellWake.set(wake.x, wake.y, wake.z * c - wake.w * q, wake.z * q + wake.w * c);
        h.copy(up).applyQuaternion(bell.tilt);
        aim.copy(bell.tilt).multiply(roll);
        travel = bell.speed;
      } else {
        h.lerp(side, min(1, step * 0.45)).normalize();
        aim.setFromUnitVectors(up, h).multiply(roll);
      }
    }
    group.quaternion.slerp(aim, dt ? min(1, step * 2.6) : 1);
    const ease = 1 - exp(-step / 1.1);
    v.x += (flow.x + wish.x - v.x) * ease + h.x * thrust * step * 1.6;
    v.y += (flow.y + wish.y - v.y) * ease + h.y * thrust * step * 1.6;
    v.z += (flow.z + wish.z - v.z) * ease + h.z * thrust * step * 1.6;
    if (a.way === 'oar' || a.way === 'shell') { v.x += h.x * 0.12 * step; v.z += h.z * 0.12 * step; }
    if (a.arms) {
      const { arms } = a;
      arms.step(step);
      pose.armsBeat.copy(arms.beat);
      pose.armsRest.copy(arms.rest);
      travel = arms.speed;
      // It swims mouth first, whichever way the mouth of this one looks.
      side.copy(arms.spec.axis).applyQuaternion(group.quaternion);
    } else side.copy(h);
    p.addScaledVector(v, step);
    if (travel) {
      // The stroke carries it in surges and glides. It is a little heavier than water and sinks as it goes.
      const scale = size / cast.size;
      a.coast += (travel - a.coast) * (1 - exp(-step / 4));
      p.addScaledVector(side, (travel - 0.75 * a.coast) * scale * step);
    }
  }
}
