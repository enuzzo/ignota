import { BufferGeometry, InstancedBufferAttribute, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, cameraPosition, normalize, positionGeometry, positionWorld, sin as wave, smoothstep, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { current } from '../current';
import { seconds } from '../light';
import { withinPanes } from '../nature/planting';
import { Form } from './form';
import { since, type Moment } from './moment';
import { dusk } from './pulse';
import type { RGB } from './water';

/** Small lights that a plant or an animal lets go. They live as long as the wave that freed them. */
export interface Spores {
  count: number;
  /** Where the i-th one sits before it goes. */
  from(i: number, q: (k: number) => number): [number, number, number] | undefined;
  size: number;
  colour: RGB;
  other?: RGB;
  /** Decimetres a second: up, or down if negative; and how far they stray. */
  rise: number;
  stray?: number;
  /** Seconds one lives, and over how many seconds they all leave. */
  life: number;
  over: number;
  /** Seconds until the light gets to a place. */
  after?(x: number, y: number, z: number): number;
  /** One moment for all, or a steady trickle without one. */
  moment?: Moment;
  day?: number;
  key?: number;
}

/** Opaque and tiny on purpose: the lens opens each one into a disc as it leaves the focus. */
export function spores({ count, from, size, colour, other = colour, rise, stray = 0.25, life, over, after, moment, day = 0.25, key = 9700 }: Spores) {
  const seat: number[] = [], habit: number[] = [];
  for (let i = 0; i < count; i++) {
    const q = (k: number) => unitAt(key, i, k), p = from(i, q);
    if (!p) continue;
    seat.push(...p, size * (0.55 + 0.9 * q(20) ** 2));
    habit.push(q(21) * over + (after?.(...p) ?? 0), 0.7 + 0.6 * q(22), q(23) * 6.283, q(24));
  }
  const ball = new Form().ball(0, 0, 0, 1, 10, 0, 0).geometry(1), geo = new BufferGeometry();
  geo.setAttribute('position', ball.attributes.position);
  geo.setAttribute('facing', ball.attributes.facing);
  geo.setIndex(ball.index);
  geo.setAttribute('seat', new InstancedBufferAttribute(new Float32Array(seat), 4));
  geo.setAttribute('habit', new InstancedBufferAttribute(new Float32Array(habit), 4));
  const mat = new MeshBasicNodeMaterial(), s: N = attribute('seat', 'vec4'), h: N = attribute('habit', 'vec4');
  const clock: N = moment ? since(moment) : (seconds as N).add(over).mod(over), late = clock.sub(h.x), age = moment ? late : late.add(over).mod(over);
  const live = age.max(0), part = live.div(h.y.mul(life)).clamp(0, 1);
  const flow = current(s.xyz.add(vec3(0, live.mul(rise * 0.5), 0)).clamp(vec3(-5.8, -2.5, -2.4), vec3(5.8, 2.4, 2.4)));
  const sway = vec3(wave(live.mul(0.37).add(h.z)), wave(live.mul(0.53).add(h.z.mul(2))).mul(0.25), wave(live.mul(0.31).add(h.z.mul(3)))).mul(stray).mul(smoothstep(0, 6, live));
  const away = vec3(0, live.mul(h.y).mul(rise).mul(smoothstep(0, 5, live)), 0).add(sway).add(flow.mul(vec3(1, 0.3, 1)).mul(live.mul(0.12).min(1.4)));
  // It swells before it goes and wastes away at the end.
  const born = smoothstep(-3.5, 0, age).mul(smoothstep(0.72, 1, part).oneMinus());
  mat.positionNode = withinPanes(s.xyz.add(away).add((positionGeometry as N).mul(s.w).mul(born)));
  const eye = normalize((cameraPosition as N).sub(positionWorld)), core = (attribute('facing', 'vec3') as N).dot(eye).abs();
  const blink = wave((seconds as N).mul(h.w.mul(1.2).add(0.7)).add(h.z.mul(5))).mul(0.3).add(0.75);
  mat.colorNode = h.w.greaterThan(0.72).select(vec3(...other), vec3(...colour)).mul(core.pow(1.4).mul(0.85).add(0.25)).mul(blink).mul(dusk(day));
  const mesh = new Mesh(geo, mat);
  mesh.count = seat.length / 4;
  mesh.name = 'Spores';
  mesh.frustumCulled = false;
  return mesh;
}
