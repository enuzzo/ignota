import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicNodeMaterial, Quaternion, Vector3 } from 'three/webgpu';
import { attribute, cameraPosition, float, mix, normalWorld, positionWorld, smoothstep, uniform, varying, vec3 } from 'three/tsl';
import { unitAt } from '../genome/hash';
import type { N } from '../tsl';
import { level } from './interface';
import { lamp, sea, shimmer } from './light';

// A pinch of flakes. It rains on the surface, spreads on it, soaks, sinks with the water and ends
// on the bed. What eats it is not decided here: anything may read `flakes` and `take` one.
// Sources and figures: docs/FEEDING.md.

export const FALLING = 0, FLOATING = 1, SINKING = 2, SETTLED = 3, SWALLOWED = 4;
export interface Flake {
  id: number;
  state: 0 | 1 | 2 | 3 | 4;
  position: Vector3;
  velocity: Vector3;
  size: number;
  since: number; // when the present state began
  soak: number; // seconds it stays afloat
  sink: number;
  grain: boolean; // a heavy crumb, down on the bed in seconds
  claims: number; // animals on their way to it
  whole: number; // 1, then towards 0 as it dissolves
  mouth?: Vector3; // follows the mouth that is swallowing it
}
export interface Events {
  /** A flake touches the surface. */
  land?(x: number, z: number): void;
  /** A mouth closes on a flake. */
  bite?(x: number, y: number, z: number): void;
}
type Height = (x: number, z: number) => number;
type Flow = (x: number, y: number, z: number, out: Vector3) => unknown;

/** Light of its own, for waters where a lamp hardly reaches. */
export const ember = uniform(0);
export const mostFlakes = 140;
const { min, max, exp, cos, sin, abs, PI } = Math;
const float0 = level - 0.035;

// A torn sheet, a little cupped.
function sheet() {
  const rim = 8, points = [0, 0.1, 0], index: number[] = [];
  for (let i = 0; i < rim; i++) {
    const a = (i / rim) * 2 * PI, r = 0.72 + 0.42 * unitAt(77, i);
    points.push(r * cos(a), 0.22 * (unitAt(78, i) - 0.4), 0.8 * r * sin(a));
    index.push(0, 1 + ((i + 1) % rim), 1 + i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function feeder(seed: number, floor: Height, flow: Flow, events: Events = {}) {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  const mesh = new InstancedMesh(sheet(), material, mostFlakes);
  mesh.name = 'Food';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const tint = new Color();
  const rows = (mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(3 * mostFlakes), 3).setUsage(DynamicDrawUsage));
  // Colours belong to a flake, rows of the batch to a frame.
  const dye = new Float32Array(3 * mostFlakes);
  {
    const n: N = normalWorld, eye: N = (cameraPosition as N).sub(positionWorld).normalize();
    const up = n.mul(n.dot(eye).sign());
    // Thin and wet: most of the lamp goes through, and the edge is a little darker.
    const light = up.y.mul(0.5).add(0.5).mul(0.5).add(0.55).mul((shimmer(positionWorld) as N).mul(0.45).add(0.75));
    const rim = (varying((attribute('position', 'vec3') as N).xz.length()) as N);
    // The batch multiplies this by the colour of each flake.
    material.colorNode = vec3(1).mul(mix(float(1.12), float(0.78), smoothstep(0.3, 1, rim))).mul((lamp as N).mul(light).add((sea as N).mul(0.18)))
      .add((lamp as N).mul(up.dot(vec3(-0.27, 0.87, 0.41).normalize()).max(0).pow(14).mul(0.1)))
      // Seen when the lamp goes down, a hint of it before.
      .add(vec3(0.9, 1.5, 2.1).mul(ember).mul(mix(float(1), 0.4, smoothstep(0.2, 0.9, (lamp as N).y))));
  }

  const flakes: Flake[] = [];
  const free = Array.from({ length: mostFlakes }, (_, i) => mostFlakes - 1 - i);
  const water = new Vector3(), spin = new Quaternion(), pose = new Euler(), matrix = new Matrix4(), size = new Vector3();
  const colours = ['#a3401c', '#c4702a', '#7d2c17', '#b58a35', '#6f6a2c'];
  let time = 0, pinches = 0;

  const api = {
    mesh,
    events,
    /** What can still be eaten, and what is just being swallowed. */
    flakes,
    /** When food last touched the water. */
    landed: -Infinity,
    get time() {
      return time;
    },
    /** Something to eat is in the water, or about to be. */
    get open() {
      return flakes.length > 0;
    },
    /** One pinch over this point of the surface. Without a point the tank chooses one. */
    pinch(x?: number, z?: number, portion = 26) {
      const n = ++pinches, r = (j: number) => unitAt(seed + 6151, n, j);
      const X = min(4.9, max(-4.9, x ?? (r(0) - 0.5) * 5.6)), Z = min(1.7, max(-1.4, z ?? 0.45 + 0.9 * r(1)));
      // Never more than the tank can show: the oldest leftovers make room.
      const excess = flakes.length + portion - mostFlakes;
      if (excess > 0) for (const old of flakes.splice(0, excess)) {
        old.state = SWALLOWED; // whoever was after it looks for another
        free.push(old.id);
      }
      for (let i = 0; i < min(portion, mostFlakes); i++) {
        const u = (j: number) => unitAt(seed + 6217 + n, i, j);
        const id = free.pop()!;
        const angle = 2 * PI * u(0), out = 0.3 * u(1) ** 0.6;
        tint.set(colours[Math.floor(u(2) * colours.length)]).multiplyScalar(0.8 + 0.45 * u(3)).toArray(dye, 3 * id);
        const grain = u(10) < 0.22;
        flakes.push({
          id, grain, state: FALLING, claims: 0, whole: 1, since: time,
          position: new Vector3(X + out * cos(angle), level + 0.75 + 2.6 * u(4), Z + 0.7 * out * sin(angle)),
          velocity: new Vector3(0.25 * cos(angle) * u(5), -0.4, 0.2 * sin(angle) * u(5)),
          size: grain ? 0.022 + 0.009 * u(6) : 0.026 + 0.026 * u(6) ** 1.5,
          // One in four is wet through at once, the others hang on the film for a while.
          soak: grain ? 0.1 + 0.8 * u(8) : u(7) < 0.26 ? 0.3 + 1.5 * u(8) : 3.5 + 9.5 * u(8),
          sink: grain ? 0.55 + 0.25 * u(9) : 0.13 + 0.15 * u(9),
        });
      }
    },
    /** A mouth closes on it. It is gone within a blink. */
    take(f: Flake, mouth: Vector3) {
      if (f.state === SWALLOWED) return;
      f.state = SWALLOWED;
      f.since = time;
      f.mouth = mouth.clone();
      events.bite?.(mouth.x, mouth.y, mouth.z);
    },
    /** Too big, or not to its taste: out it comes, softer and smaller, for anybody. */
    spit(like: number, mouth: Vector3, push: Vector3) {
      const id = free.pop();
      if (id === undefined) return;
      tint.set('#94512a').toArray(dye, 3 * id);
      flakes.push({ id, grain: false, state: SINKING, claims: 0, whole: 1, since: time, position: mouth.clone(), velocity: push.clone(), size: like * 0.8, soak: 0, sink: 0.12 });
    },
    update(dt: number) {
      if (!flakes.length) {
        mesh.count = 0;
        return;
      }
      time += dt;
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i], p = f.position, v = f.velocity, age = time - f.since;
        const phase = f.id * 2.399;
        if (f.state === FALLING) {
          // Flakes flutter: they reach their falling speed at once.
          v.y += (-2.1 - v.y) * (1 - exp(-dt * 5));
          p.addScaledVector(v, dt);
          if (p.y <= float0) {
            p.y = float0;
            f.state = FLOATING;
            f.since = api.landed = time;
            // The film carries them apart.
            v.set(v.x * 1.5 + 0.3 * (unitAt(seed + 6301, f.id, 1) - 0.5), 0, v.z * 1.5 + 0.3 * (unitAt(seed + 6301, f.id, 2) - 0.5));
            events.land?.(p.x, p.z);
          }
        } else if (f.state === SWALLOWED) {
          f.whole = max(0, 1 - age / 0.09);
          p.lerp(f.mouth!, 1 - exp(-dt * 60));
          if (!f.whole) {
            flakes.splice(i, 1);
            free.push(f.id);
          }
        } else if (f.state === SETTLED) {
          // Leftovers soften and are gone.
          f.whole = 1 - max(0, age - 16) / 5;
          if (f.whole <= 0) {
            flakes.splice(i, 1);
            free.push(f.id);
          }
        } else {
          flow(p.x, p.y, p.z, water);
          const sinking = f.state === SINKING;
          const rock = 0.055 * sin(time * (1.4 + 9 * f.size) + phase);
          v.x += (water.x * 0.8 + (sinking ? rock : 0) - v.x) * (1 - exp(-dt * 1.3));
          v.z += (water.z * 0.8 + (sinking ? 0.6 * rock : 0) - v.z) * (1 - exp(-dt * 1.3));
          if (sinking) v.y += (water.y * 0.6 - f.sink * (1 + 0.35 * sin(time * 2.1 + phase)) - v.y) * (1 - exp(-dt * 2.4));
          p.addScaledVector(v, dt);
          if (!sinking) {
            p.y = float0;
            if (age > f.soak) {
              f.state = SINKING;
              f.since = time;
            }
          }
          if (abs(p.x) > 5.75) p.x = 5.75 * Math.sign(p.x);
          if (abs(p.z) > 2.25) p.z = 2.25 * Math.sign(p.z);
          p.y = min(p.y, float0);
          const bed = floor(p.x, p.z) + 0.012;
          if (p.y <= bed) {
            p.y = bed;
            v.setScalar(0);
            f.state = SETTLED;
            f.since = time;
          }
        }
      }
      mesh.count = 0;
      for (const f of flakes) {
        const phase = f.id * 2.399, flat = f.state === FLOATING || f.state === SETTLED;
        const t = f.state === SETTLED ? f.since : time;
        if (flat) pose.set(0.12 * sin(phase + 1.3 * t), phase, 0.12 * cos(phase * 1.7 + 1.1 * t));
        else pose.set(1.1 * sin(phase + 1.9 * t), phase + 0.5 * t, 0.9 * cos(phase * 1.7 + 1.6 * t));
        matrix.compose(f.position, spin.setFromEuler(pose), size.setScalar(max(0.0001, f.size * f.whole)));
        rows.setXYZ(mesh.count, dye[3 * f.id], dye[3 * f.id + 1], dye[3 * f.id + 2]);
        mesh.setMatrixAt(mesh.count++, matrix);
      }
      rows.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
  return api;
}
export type Food = ReturnType<typeof feeder>;
