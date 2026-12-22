import { Group, Mesh, Quaternion, Vector3, type Material, type PerspectiveCamera } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import type { Genome } from '../../genome/genome';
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
}

const axis = new Vector3(), up = new Vector3(0, 1, 0);

export function living(cast: Cast, size: number, key: number, material: Material, share = 1): Living {
  const group = new Group(), mesh = new Mesh(cast.levels[1], material), pose = new Pose();
  const { plan, genome } = cast, bell = plan.motion?.bell, coil = plan.motion?.coil;
  // The group is what the lens follows: its middle is the animal's, its scale the animal's length.
  group.scale.setScalar(size);
  mesh.scale.setScalar(1 / cast.size);
  mesh.position.copy(cast.pivot).multiplyScalar(-1 / cast.size);
  if (plan.mode === 'rooted') mesh.position.y -= cast.height / cast.size / 2;
  group.add(mesh);
  pose.time = 40 * unitAt(key, 1);
  pose.rate = plan.tissue?.rate ?? 0.9;
  pose.clear = cast.clear;
  pose.fieldAmp = cast.size * 0.018 * (plan.family?.startsWith('siphonophore') ? 2.4 : 1);
  pose.glow.copy(cast.accent).multiplyScalar(share);
  if (bell) {
    pose.bell.set(1, bell.rim, bell.waves, bell.amp);
    pose.response.z = 1 / ((1 + 0.5 * genome.plan.size) * (0.5 + 0.5 * genome.plan.tall));
  }
  if (coil) {
    pose.coil.set(...coil.axis, coil.amp);
    pose.coilAt.set(...coil.at, (2 * PI) / coil.period);
  }
  wear(mesh, pose);
  return { group, genome, mesh, cast, pose, level: 1 };
}

/** The mesh each animal deserves at the size it has on screen. Two thresholds, so a slow zoom never flickers. */
export function resolve(animals: Living[], camera: PerspectiveCamera, tier: Tier) {
  const scale = (camera.projectionMatrix.elements[5] * innerHeight) / 2, bias = tier === 'high' ? 1 : tier === 'medium' ? 1.5 : 2.6;
  for (const a of animals) {
    const px = (a.group.scale.x * scale) / max(0.2, camera.position.distanceTo(a.group.position)) / bias;
    const near = a.level === 0 ? 330 : 400, far = a.level === 2 ? 135 : 110;
    const level = px > near ? 0 : px > far ? 1 : 2;
    if (level === a.level && a.mesh.geometry === a.cast.levels[level]) continue;
    a.level = level;
    a.mesh.geometry = a.cast.levels[level];
  }
}

export type Way = 'bell' | 'chain' | 'feather' | 'shell' | 'oar';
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
}

/** The water that carries them: velocity in decimetres per second. */
export type Current = (x: number, y: number, z: number, out: Vector3) => Vector3;

const flow = new Vector3(), wish = new Vector3(), side = new Vector3(), post = new Vector3(), aim = new Quaternion(), roll = new Quaternion();
const half = new Vector3(5.7, 2.35, 2.1);

export function drifter(body: Living, way: Way, key: number, at: Vector3, carried = false, roam = 0.7): Drifter {
  const r = (i: number) => unitAt(key, i);
  const heading = way === 'shell' || way === 'oar' ? new Vector3(r(2) < 0.5 ? -1 : 1, 0, 0.4 * (r(3) - 0.5)).normalize() : new Vector3(r(2) - 0.5, 1.5, 0.6 * (r(3) - 0.5)).normalize();
  body.group.position.copy(at);
  return { ...body, way, velocity: new Vector3(), heading, turn: 2 * PI * r(4), clock: r(5), key, home: at.clone(), carried, roam };
}

export function advance(swarm: Drifter[], dt: number, time: number, current: Current, gap?: (x: number, y: number, z: number, r: number) => number) {
  const step = min(dt, 0.05);
  for (const a of swarm) {
    if (!a.group.visible) continue;
    const { group, pose, cast, velocity: v, heading: h, key } = a, p = group.position, size = group.scale.x, move = a.genome.move;
    const r = (i: number) => unitAt(key, i), phase = 6.28 * r(6);
    current(p.x, p.y, p.z, flow);
    pose.time += step;
    let thrust = 0;
    if (a.way === 'bell' || a.way === 'chain') {
      const cadence = (0.2 + 0.28 * move.rate) * min(1.1, (4 / cast.size) ** 0.5) * (1 + 0.16 * sin(time * 0.41 + phase));
      a.clock += step * cadence;
      const c = a.clock % 1, bell = a.way === 'bell';
      const drive = c < 0.34 ? sin((c / 0.34) * PI) : c > 0.48 && c < 0.84 ? 0.24 * sin(((c - 0.48) * PI) / 0.36) ** 2 : 0;
      pose.pulse.set(a.clock, bell ? 0.15 + 0.09 * move.vigor : 0.1, 0.55, 0.84);
      pose.response.w = 0.058 * sin(time * 0.73 + phase);
      thrust = drive * (bell ? 0.3 : 0.1) * (0.55 + 0.45 * move.vigor) * min(1, 0.45 + 0.4 * size);
    } else if (a.way === 'shell') {
      a.clock += step * 0.42;
      const c = a.clock % 1;
      thrust = c < 0.3 ? 0.42 * sin((c / 0.3) * PI) : 0;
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
    } else post.set(a.home.x + a.roam * sin(time * 0.031 + phase), a.home.y + a.roam * 0.4 * sin(time * 0.043 + phase * 1.7), a.home.z);
    wish.set(swims ? 0 : max(-0.22, min(0.22, (post.x - p.x) * 0.4)), max(-0.22, min(0.22, (post.y - p.y) * 0.5)), 0);
    const reach = size * 0.42;
    wish.x -= Math.sign(p.x) * max(0, abs(p.x) + reach - half.x) * 2.2;
    wish.y -= Math.sign(p.y) * max(0, abs(p.y) + reach - half.y) * 2.2;
    wish.z += (a.home.z - p.z) * 0.12 - Math.sign(p.z) * max(0, abs(p.z) + reach - half.z) * 2.2;
    for (const b of swarm) {
      if (b === a || !b.group.visible) continue;
      side.subVectors(p, b.group.position);
      side.z *= 0.6;
      const room = (size + b.group.scale.x) * 0.47, d = side.length();
      if (d < room && d > 1e-4) wish.addScaledVector(side, ((room - d) / d / room) * 0.9);
    }
    if (gap) {
      const need = reach + 0.1, clear = gap(p.x, p.y, p.z, need);
      if (clear < need) wish.y += (need - clear) * 1.6;
    }
    // A bell steers by leaning, slowly. A swimmer turns its head towards where it goes.
    if (swims) {
      const bend = 0.32 * sin(time * 0.11 + phase) + (abs(p.x) > half.x - reach - 0.5 && h.x * p.x > 0 ? 1.1 : 0);
      a.turn = bend * step;
      side.set(h.x * cos(a.turn) - h.z * sin(a.turn), 0, h.x * sin(a.turn) + h.z * cos(a.turn));
      side.y = max(-0.3, min(0.3, wish.y * 0.6));
      side.z += wish.z * step;
      h.lerp(side.normalize(), min(1, step * 2)).normalize();
      aim.setFromAxisAngle(up, Math.atan2(-h.z, h.x));
      axis.set(-h.z, 0, h.x).normalize();
      aim.premultiply(roll.setFromAxisAngle(axis, Math.asin(max(-0.6, min(0.6, h.y)))));
    } else {
      const lean = a.way === 'feather' ? 0.28 : 0.55;
      side.set(lean * sin(time * 0.071 + phase) + wish.x * 0.35 + flow.x * 1.2, 1.15, 0.5 * lean * sin(time * 0.053 + 2 * phase) + wish.z * 0.35 + 0.18).normalize();
      h.lerp(side, min(1, step * 0.45)).normalize();
      a.turn += step * (0.05 + 0.08 * (r(7) - 0.5));
      aim.setFromUnitVectors(up, h).multiply(roll.setFromAxisAngle(up, a.turn));
    }
    group.quaternion.slerp(aim, dt ? min(1, step * 2.6) : 1);
    const ease = 1 - exp(-step / 1.1);
    v.x += (flow.x + wish.x - v.x) * ease + h.x * thrust * step * 1.6;
    v.y += (flow.y + wish.y - v.y) * ease + h.y * thrust * step * 1.6;
    v.z += (flow.z + wish.z - v.z) * ease + h.z * thrust * step * 1.6;
    if (a.way === 'oar' || a.way === 'shell') { v.x += h.x * 0.12 * step; v.z += h.z * 0.12 * step; }
    p.addScaledVector(v, step);
  }
}
