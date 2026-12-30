import type { Species } from './species';
import {
  type BufferGeometry,
  Frustum,
  Group,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  Sphere,
  Vector3,
  Vector4,
  type Camera,
} from 'three/webgpu';
import { attribute, uniform } from 'three/tsl';
import { unitAt } from '../genome/hash';
import type { Tier } from '../render/pacer';
import { fishSkin, silhouette } from './fish';
import { SwimClock } from './fishMotion';
import type { Pilot } from './pilot';
import type { Tetra } from './anatomy';
import { breed } from './shoal';

const { abs, asin, atan2, cos, exp, floor, min, sin, sqrt, tanh } = Math;
const max0 = (v: number) => Math.max(0, v);
const stock = [
  { form: 'ribbon', hue: 201, length: 0.39 },
  { form: 'sail', hue: 61, length: 0.29 },
  { form: 'wing', hue: 162, length: 0.34 },
] as const;
const capacity = 294;
const perSpecies = Math.ceil(capacity / stock.length);
const stride = 14;

// One pose upload per species. The shared attribute layout keeps all
// three levels in one shader, even during a continuous zoom gesture.
const parents = new Map<string, ReturnType<typeof breed>>();
export const levels = ['near', 'mid', 'far', 'macro'] as const;
export function species(seed: number, index: number, group: Group, tetra?: Tetra, specimen?: Species, whole = true) {
  const key = [seed, index, tetra].join();
  const genome = parents.get(key) ?? breed(seed, 30 + index, tetra ? { form: 'ribbon', hue: tetra === 'cardinal' ? 195 : 32 } : stock[index]);
  parents.set(key, genome);
  const breath = uniform(new Vector4());
  const material = fishSkin(genome, attribute('fishPulse', 'vec4'), breath, true, attribute('fishSwim','vec2'), tetra, specimen?.wave, specimen);
  const record = tetra ? 22 : stride;
  const poses = new InstancedInterleavedBuffer(new Float32Array(record * (tetra ? 300 : perSpecies)), record, 1);
  // One level at a time: a species that joins a running tank spreads the work over a few frames.
  const meshes: BufferGeometry[] = [];
  function shape(i: number) {
    const geo = silhouette(genome, levels[i], tetra, specimen);
    geo.setAttribute('fishCentre', new InterleavedBufferAttribute(poses, 4, 0));
    geo.setAttribute('fishRotation', new InterleavedBufferAttribute(poses, 4, 4));
    geo.setAttribute('fishPulse', new InterleavedBufferAttribute(poses, 4, 8));
    geo.setAttribute('fishSwim', new InterleavedBufferAttribute(poses, 2, tetra ? 16 : 12));
    if(tetra) {
      geo.setAttribute('individual', new InterleavedBufferAttribute(poses,4,12));
      geo.setAttribute('fishFins', new InterleavedBufferAttribute(poses,4,18));
    }
    meshes[i] = geo;
  }
  shape(2);
  if (whole) for (const i of tetra ? [0, 1, 3] : [0, 1]) shape(i);
  // Render bodies back to front before their membranes. The layer
  // below the lateral line can transmit a fraction of the background.
  const body = new MeshBasicNodeMaterial({side:material.side});
  body.positionNode = material.positionNode;
  body.colorNode = material.colorNode;
  if(tetra) {
    body.transparent=true;
    body.forceSinglePass=true;
    body.opacityNode=material.opacityNode;
  }
  const mesh = new Mesh(meshes[2], tetra ? [body, material] : material);
  mesh.frustumCulled = false;
  mesh.count = 0;
  group.add(mesh);
  return { genome, mesh, meshes, poses, breath, shape };
}

function member(seed: number, id: number, species: ReturnType<typeof breed>) {
  const r = (slot: number) => unitAt(seed, id + 510, slot);
  const group = new Group();
  group.rotation.order = 'YZX';
  const kind = id % stock.length;
  const length = stock[kind].length * (0.64 + 0.41 * r(0));
  group.scale.setScalar(length);
  group.visible = false;
  const swarm = floor(id / 24) * 3 + kind;
  const slot = floor(id / 3) % 8;
  const angle = 2.4 * slot + r(1) * 0.33,
    radius = sqrt(slot / 8);
  return {
    group,
    genome: species,
    swarm,
    kind,
    length,
    seed: r(2) * 6.28,
    delay: (slot - 3.5) * 0.127 + (r(3) - 0.5) * 0.049,
    side: radius * cos(angle),
    lift: radius * sin(angle),
    speed: 1 + 0.35 * r(4),
    clock:new SwimClock(2*Math.PI*r(5)), drive:.4, rate:0,
    attention: -1,
    second: -1,
    score: 0,
    runnerUp: 0,
    pressure: new Vector3(),
    intent: new Vector3(),
    tempo:.78+.26*r(8),
    cruise: 0,
    velocity: new Vector3(),
    destination: new Vector3(),
    yaw: 0,
    pitch: 0,
    bend: 0, curl: 0, scull: .41, fin: r(9)*6.28, roll: 0,
  };
}

function colony(seed: number, index: number) {
  const r = (slot: number) => unitAt(seed, index + 900, slot);
  // Scatter the schools in depth independently of their species. The
  // lanes in front of the reef can descend all the way to the sand.
  const lane = index % 5;
  const front = lane === 1 || lane === 3;
  const offset = index * 2.399963 + 0.27 * r(2);
  const reach = 5.44 - 0.35 * r(3);
  const middle = (index % 2 ? -1 : 1) * r(0) * 2.36;
  return {
    span: reach - abs(middle),
    middle,
    phase: offset + 0.8,
    offset,
    speed: (0.5 + 0.36 * r(4)) / (reach - abs(middle)),
    height: [-0.03, -1.15, 1.74, 0.09, 1.23][lane] + 0.47 * (r(5) - 0.5),
    depth: [0.97, 1.88, -0.96, 1.62, 0.26][lane] + (front ? 0.12 : 0.32) * (r(6) - 0.5),
    spread: front ? 0.28 : 0.68,
    lift: front ? 0.56 : 0.38,
    sweep: lane === 2 ? 0.16 : front ? 0.49 : 0.43,
    front,
    angle: r(7) * 6.28,
  };
}

export function makeSchool(seed: number) {
  const group = new Group();
  const batches = stock.map((_, i) => species(seed, i, group));
  const fish = Array.from({ length: capacity }, (_, i) => member(seed, i, batches[i % 3].genome));
  const schools = Array.from({ length: Math.ceil(capacity / 24) * 3 }, (_, i) => colony(seed, i));
  const frustum = new Frustum(),
    clip = new Matrix4(),
    sphere = new Sphere();
  const separation = new Vector3(),
    desired = new Vector3();
  // Broad phase along X. Each pair is tested once. Vision is directional,
  // so each member of the pair assigns its own weight to the other.
  function observe(i: number, j: number, dx: number, dy: number, dz: number, d: number) {
    const f = fish[i],
      n = fish[j];
    if (n.kind !== f.kind || d > 4.3 * f.length) return;
    const bearing = (dx * f.velocity.x + dy * f.velocity.y + dz * f.velocity.z) / (d * f.cruise + 0.0001);
    if (bearing < -0.98) return;
    const profile = abs((dx * n.velocity.x + dy * n.velocity.y + dz * n.velocity.z) / (d * n.cruise + 0.0001));
    const area = (n.length * n.length * (1 - 0.58 * profile)) / (0.02 + d * d);
    const score = area * (0.64 + 0.36 * bearing) * (n.swarm === f.swarm ? 1.65 : 1);
    if (score > f.score) {
      f.runnerUp = f.score;
      f.second = f.attention;
      f.attention = j;
      f.score = score;
    } else if (score > f.runnerUp) {
      f.second = j;
      f.runnerUp = score;
    }
  }
  // Speed information travels both ways. Bends propagate mainly from
  // ahead. A fish alongside also controls the vertical stagger.
  function respond(i: number, j: number, weight: number) {
    if (j < 0) return;
    const f = fish[i],
      n = fish[j];
    separation.subVectors(n.group.position, f.group.position);
    const d = separation.length() + 0.001;
    const bearing = separation.dot(f.velocity) / (d * f.cruise + 0.0001);
    const align = weight * (0.37 + 0.54 * Math.max(0, bearing));
    const attraction = weight * tanh((d - 0.87 * (f.length + n.length)) * 3) * 0.49;
    desired.addScaledVector(separation, attraction / d);
    desired.addScaledVector(n.velocity, align).addScaledVector(f.velocity, -align);
  }
  const buckets = new Int16Array(18),
    next = new Int16Array(capacity);
  let age = 0,
    previousLevel = 2;
  let present = 0;
  /** Everybody moves, wherever the camera is. */
  function swim(dt: number, count: number, large: { group: Group }[] = [], pilot?:Pilot) {
    age += dt;
    present = count = min(capacity, Math.max(0, floor(count)));
    for (let i = count; i < capacity; i++) fish[i].group.visible = false;
    for (const school of schools) {
      const pulse = sin(age * 1.72 + school.offset);
      school.phase += dt * school.speed * (0.73 + 0.28 * pulse + 0.21 * sin(age * 0.79 + school.offset));
    }
    buckets.fill(-1);
    for (let i = 0; i < count; i++) {
      const f = fish[i],
        s = schools[f.swarm];
      // A moving foraging zone supplies an intent, never a position
      // after birth. Local responses can split and rejoin a pod.
      const phase = s.phase + (f.delay / s.span) * 2.74 + 0.034 * sin(age * 1.6 + f.seed);
      const z = tanh(3.4 * cos(phase));
      const x = s.middle + s.span * (0.56 * sin(phase) + (0.44 * asin(0.978 * sin(phase))) / asin(0.978));
      const roll = s.angle + 0.18 * age;
      const rise = s.sweep * sin(phase * 3.59 + s.offset) + 0.122 * sin(age * 0.71 + f.seed);
      const arc = f.lift * cos(roll) + f.side * sin(roll);
      const drift = f.side * cos(roll) - f.lift * sin(roll);
      const shelf = Math.max(0, abs(x) - 3.88);
      const dive = s.front ? 0 : (0.5 + 0.31 * sin(s.offset)) * shelf * shelf;
      const altitude = s.height + s.lift * arc + rise - dive;
      const depth = s.depth + s.spread * (0.58 * z + 0.64 * drift + 0.15 * cos(phase * 4 + f.seed));
      const bank = Math.max(0, min(1, (0.74 - altitude) * 1.45));
      // Shoals that descend alongside an island slide forward to clear
      // its crown. Leave the open water outside the reef to the divers.
      const open = Math.max(0, min(1, 5.6 - abs(x)));
      f.destination.set(x, Math.max(-2.06, min(2.31, altitude)), depth + (1.59 - depth) * bank * open * (s.front ? 0.16 : 0.94));
      const p = f.group.position;
      f.attention = f.second = -1;
      f.score = f.runnerUp = 0;
      f.intent.set(
        s.span * s.speed * cos(phase),
        0.13 * cos(phase * 3.59 + s.offset),
        -s.spread * sin(phase) * (0.09 + 0.45 * (1 - z * z))
      );
      const effort=.47+.32*sin(age*3.6*f.tempo+f.seed)+.17*cos(age*2.1+f.delay*7);
      f.drive+=(effort-f.drive)*(1-exp(-dt*7));
      if (!f.group.visible) {
        p.copy(f.destination);
        f.yaw = z > 0 ? 0 : Math.PI;
        f.velocity.copy(f.intent);
        f.cruise = f.velocity.length();
      }
      const cell = floor(p.x + 8);
      f.pressure.set(0, 0, 0);
      for (let k = cell - 2; k <= cell + 2; k++) {
        for (let j = buckets[k]; j >= 0; j = next[j]) {
          const other = fish[j];
          separation.subVectors(p, other.group.position);
          const d2 = separation.lengthSq();
          if (d2 > 2.7) continue;
          const d = sqrt(d2);
          observe(i, j, -separation.x, -separation.y, -separation.z, d);
          observe(j, i, separation.x, separation.y, separation.z, d);
          // Anticipate crossings using relative velocity. No blind sector
          // for near contacts, even across species.
          const reach = 0.68 * (f.length + other.length);
          if (d > reach + 0.26) continue;
          separation.addScaledVector(f.velocity, 0.15).addScaledVector(other.velocity, -0.15);
          const predicted = separation.length();
          if (predicted >= reach) continue;
          separation.multiplyScalar((4.8 * (reach - predicted)) / (predicted + 0.008));
          f.pressure.add(separation);
          other.pressure.sub(separation);
        }
      }
      next[i] = buckets[cell];
      buckets[cell] = i;
    }
    const response = 1 - exp(-dt * 6),
      align = 1 - exp(-dt * 9);
    for (let i = 0; i < count; i++) {
      const f = fish[i],
        p = f.group.position;
      // The tail impulse precedes the speed peak. A weak vertical
      // spring around a preferred depth damps pitch independently.
      const pulse = f.drive;
      desired.copy(f.intent).multiplyScalar(0.8 + .76 * pulse);
      separation.subVectors(f.destination, p).clampLength(0, 1.2);
      desired.addScaledVector(separation, 0.48);
      desired.y += .117*pulse*sin(age*2.81+f.seed)-.31*f.velocity.y;
      desired.z += .16*pulse*cos(age*1.73+f.seed);
      respond(i, f.attention, 0.78);
      respond(i, f.second, 0.43);
      for (const a of large) {
        if (!a.group.visible) continue;
        separation.subVectors(p, a.group.position);
        const safe = 0.48 * a.group.scale.x + f.length,
          d = separation.length();
        if (d < safe) f.pressure.addScaledVector(separation, (2.2 * (safe - d)) / (d + 0.01));
      }
      desired.add(f.pressure.clampLength(0, 1.09));
      // Anticipatory steering around the front of the reef and panes.
      const nose = p.z + 0.36 * f.velocity.z;
      const lower = max0(min(1, (0.98 - p.y) * 1.5));
      if (lower && nose < 1.61) {
        if (nose > 0.44) desired.z += lower * (1.61 - nose) * 3.8;
        else desired.y += lower * 1.38;
      }
      desired.z -= max0(nose - 2.12) * 4;
      desired.y -= max0(p.y + 0.33 * f.velocity.y - 2.18) * 4;
      desired.y += max0(-2.12 - p.y - 0.33 * f.velocity.y) * 4;
      desired.x -= Math.sign(p.x) * max0(abs(p.x + 0.33 * f.velocity.x) - 5.39) * 4;
      f.destination.copy(desired).clampLength(0, 1.13);
    }
    // Integrate only after every fish has seen the same previous state.
    for (let i = 0; i < count; i++) {
      const f = fish[i],
        p = f.group.position;
      if (pilot?.controls(f.group)) {
        f.velocity.copy(pilot.velocity);
        f.cruise=pilot.speed; f.yaw=pilot.yaw;f.pitch=pilot.pitch;f.bend=-tanh(.37*pilot.rate);
      } else {
      f.velocity.lerp(f.destination, 1 - exp(-dt * 4.8));
      f.cruise = f.velocity.length();
      p.addScaledVector(f.velocity, dt);
      p.x = Math.max(-5.7, min(5.7, p.x));
      p.z = Math.max(-2.19, min(2.28, p.z));
      p.y = Math.max(-2.27, min(2.39, p.y));
      if (f.velocity.lengthSq() > 0.0001) {
        // Aim into the next stroke while the centre is still coasting.
        const target = atan2(-f.velocity.z-.38*f.destination.z, f.velocity.x+.38*f.destination.x);
        const turn = atan2(sin(target - f.yaw), cos(target - f.yaw));
        f.rate += (4*tanh(turn*1.32)-f.rate)*align;
        f.yaw += dt*f.rate;
        f.bend += (-tanh(turn * 2.8) - f.bend) * response;
        f.pitch += (0.44 * tanh(f.velocity.y * 3) - f.pitch) * response;
      }
      }
      f.group.visible = true;
      f.roll += (.36*f.bend-f.roll)*response;
      f.group.rotation.set(f.roll, f.yaw, f.pitch);
      f.curl += (f.bend-f.curl)*(1-exp(-dt*8));
      f.scull += (min(1,.43+.38*abs(f.bend)+.36*(1-f.drive))-f.scull)*(1-exp(-dt*9));
      f.clock.advance(dt,f.cruise/f.length,f.drive,abs(f.bend),f.tempo);
      f.fin += dt*(10+3*f.speed+6*abs(f.bend));
    }
  }
  /** Those the camera sees are handed to the renderer. */
  function show(tier: Tier, zoom: number, camera?: Camera, pilot?: Pilot) {
    if (camera) {
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(clip, camera.coordinateSystem);
    }
    for (const b of batches) {
      b.mesh.count = 0;
      b.breath.value.x = age * 5.8;
    }
    for (let i = 0; i < present; i++) {
      const f = fish[i],
        p = f.group.position;
      if (pilot?.target===f)continue;
      if (camera) {
        sphere.center.copy(p);
        sphere.radius = f.length * 0.79;
        if (!frustum.intersectsSphere(sphere)) continue;
      }
      const b = batches[f.kind],
        a = b.poses.array;
      const offset = b.mesh.count++ * stride;
      p.toArray(a, offset);
      a[offset + 3] = f.length;
      f.group.quaternion.toArray(a, offset + 4);
      a[offset + 8] = f.clock.phase;
      a[offset + 12] = f.clock.amplitude;
      a[offset + 13] = f.curl;
      a[offset + 9] = f.scull;
      a[offset + 10] = f.bend;
      a[offset + 11] = f.fin;
    }
    const visible = batches.reduce((n, b) => n + b.mesh.count, 0);
    const budget = tier === 'high' ? 42 : tier === 'medium' ? 30 : 19;
    const close = zoom >= (tier === 'low' ? 6 : 3.4) && visible < budget + (previousLevel === 0 ? 7 : 0);
    const level = close ? 0 : (zoom >= 1.7 && visible < budget * 6) || visible <= budget * 2 ? 1 : 2;
    previousLevel = level;
    for (const b of batches) {
      b.mesh.geometry = b.meshes[level];
      b.mesh.visible = b.mesh.count > 0;
      if (b.mesh.visible) { b.poses.needsUpdate = true; }
    }
  }
  function update(dt: number, count: number, tier: Tier, zoom: number, camera?: Camera, large: { group: Group }[] = [], pilot?: Pilot) {
    swim(dt, count, large, pilot);
    show(tier, zoom, camera, pilot);
  }
  return { group, fish, update, swim, show };
}
