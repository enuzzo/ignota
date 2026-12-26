import { DoubleSide, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, cameraPosition, cos as swing, faceDirection, float, mix, normalize, positionGeometry, positionWorld, sin as wave, smoothstep, varying, vec2, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { current, vibration } from '../current';
import { daylight, grain } from '../nature/daylight';
import { PI, cos, max, min, sin, step, type Relief } from '../nature/field';
import { withinPanes } from '../nature/planting';
import type { Bed } from '../nature/stone';
import { carpet } from './carpet';
import { form, type Habit } from './habits';
import { opened, visit, type Moment } from './moment';
import { dusk, ring, type Pulse } from './pulse';
import type { RGB } from './water';

export type { Habit } from './habits';
export interface Sward {
  habit: Habit;
  count: number;
  /** Share of the places that are taken, 0 to 1, and how tall it stands there, in decimetres. */
  where: Bed;
  height: Bed;
  /** Width of one, as a share of its height. */
  width?: number;
  low: RGB;
  high: RGB;
  /** A second colour, and where it takes over. */
  other?: RGB;
  patch?: Bed;
  glow?: RGB;
  /** Share of its light that shows at noon. */
  day?: number;
  pulse?: Pulse;
  lean?: number;
  /** Grows on stone as well as on the ground. */
  climb?: boolean;
  /** Hangs from the front edge of the stone, into the drop below it. */
  hangs?: boolean;
  /** Share of its height that stays in the ground. */
  sink?: number;
  /** Share of the light that comes down to its foot: a thin stand is not dark between its stems. */
  airy?: number;
  /** How much the water moves it. */
  soft?: number;
  /** The slow event of its tank: the light it brings, and whether the flowers wait for it to open. */
  moment?: Moment;
  opens?: boolean;
  key?: number;
  /** The light of its tank, when it is not that of the planted ones: base colour, normal, how much crosses it. */
  light?: (base: N, normal: N, thin: N) => N;
}

/** One living carpet: many of one habit, each with its own turn, tone and time. */
export function sward(spec: Sward, bed: Bed, relief: Pick<Relief, 'top' | 'access'>) {
  const { habit, count, where, height, width = 0.3, low, high, other, patch, glow, day = 0.3, pulse, lean = 0.3, climb, soft = 1, key = 9300, moment, opens, hangs, sink = 0, airy = 0, light: under } = spec;
  const records: number[] = [], flat = habit === 'bract' || habit === 'needles' || habit === 'bead';
  for (let i = 0; i < count; i++) {
    const r = (k: number) => unitAt(key, i, k), x = 11.94 * (r(0) - 0.5);
    let z = 4.94 * (r(1) - 0.5), drop = 0;
    if (hangs) {
      const start = relief.top(x, z);
      if (start < bed(x, z) + 0.4) continue;
      for (let k = 0; k < 12 && !drop; k++, z += 0.045) { const fall = relief.top(x, z) - max(bed(x, z + 0.12), relief.top(x, z + 0.12)); if (fall > 0.3) drop = fall; }
      if (!drop) continue;
    }
    const share = where(x, z);
    if (r(2) > share) continue;
    const ground = bed(x, z), top = relief.top(x, z);
    let y = ground;
    if (hangs) y = relief.top(x, z - 0.045) + 0.01;
    else if (top > ground + 0.05) {
      if (!climb) continue;
      // Nothing roots on a cliff.
      if (Math.abs(relief.top(x + 0.06, z) - top) + Math.abs(relief.top(x, z + 0.06) - top) > 0.16) continue;
      y = top;
    }
    // The young stand at the edges of a stand, the tall in its middle.
    const h = (hangs ? min(height(x, z), drop * 0.95) : height(x, z)) * (0.55 + 0.75 * r(3) ** 1.3) * (0.7 + 0.3 * min(1, share * 1.4)) * (0.6 + 0.4 * step(2.5, 2.05, z));
    if (h < 0.015) continue;
    const a = hangs ? 1.5 * (r(4) - 0.5) : 2 * PI * r(4);
    records.push(x, y - 0.02 - sink * h, z, hangs ? -h : min(h, 2.62 - y), cos(a), sin(a), h * width * (0.8 + 0.45 * r(5)), h * lean * (0.2 + r(6)), hangs ? max(0.6, relief.access(x, y + 0.1, z)) : relief.access(x, y + 0.1, z), 0.7 + 0.6 * r(7), 2 * PI * r(8), patch ? min(1, max(0, patch(x, z) + 0.3 * (r(9) - 0.5))) : 0);
  }
  const forms = [form(habit, 0, width), form(habit, 1, width), form(habit, 2, width)] as [ReturnType<typeof form>, ReturnType<typeof form>, ReturnType<typeof form>];
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide }), mark: N = attribute('mark', 'vec4');
  const root: N = attribute('root', 'vec4'), g: N = attribute('gesture', 'vec4'), t: N = attribute('temper', 'vec4');
  const turn = (v: N): N => vec3(v.x.mul(g.x).sub(v.z.mul(g.y)), v.y, v.x.mul(g.y).add(v.z.mul(g.x)));
  let p: N = positionGeometry;
  if (moment && opens) p = p.add((attribute('shut', 'vec3') as N).mul(opened(root.xz, moment).oneMinus()));
  const h: N = positionGeometry.y, bent = h.mul(h), tall: N = root.w.abs(), way: N = hangs ? -1 : 1;
  const body = turn(vec3(p.x.mul(g.z), p.y.mul(root.w), p.z.mul(g.z)));
  const flow = current(root.xyz.add(vec3(0, root.w.mul(h).max(0.12), 0)));
  const shiver = vibration(flow, t.z, h, 2.2, 3.1), push = flow.xz.mul(0.85).add(g.yx.mul(shiver).mul(0.25)).mul(bent).mul(tall).mul(soft);
  const reach = vec2(g.x, g.y).mul(g.w).mul(bent).add(push);
  mat.positionNode = withinPanes(root.xyz.add(body).add(vec3(reach.x, (reach.dot(reach) as N).mul(-0.5).mul(way).div(tall.max(0.05)), reach.y) as N));
  const skin = varying((vec2((positionGeometry as N).x.add((positionGeometry as N).z.mul(0.7)).mul(g.z), h.mul(root.w)) as N).mul(2.1).add(vec2(t.z, t.z.mul(1.7))) as N) as N;
  const worn = grain(skin), light = mark.x, tip = mark.y, thin = mark.z, tone = t.y;
  const plain = normalize(varying(turn((attribute('facing', 'vec3') as N).mul(vec3(1, hangs ? -1 : 1, 1)) as N)) as N).mul(faceDirection).mul(way) as N;
  const n = normalize(plain.add(vec3(worn.b.sub(0.5), worn.a.sub(0.5), worn.b.sub(worn.a)).mul(0.5))) as N;
  const crown: N = other ? mix(vec3(...high), vec3(...other), t.w) : vec3(...high);
  // No two of them the same colour: each has its own age, and wears it in spots.
  const own3 = varying((vec3(1, 2.3, 3.7).mul(t.z) as N).sin().mul(0.085).add(1)) as N;
  const rib = (swing((attribute('rib', 'float') as N).mul(2 * PI)) as N).mul(-0.5).add(0.5);
  const age = smoothstep(0.44, 0.7, worn.r).mul(0.24).add(rib.mul(0.2));
  const came: N = moment ? varying(visit(root.xz, moment)) : float(0);
  let colour: N = mix(vec3(...low), crown.mul(own3), tip.pow(1.3)).mul(tone).mul(float(1.14).sub(age));
  if (moment?.flush && glow) {
    const peak = Math.max(...glow), hues = (moment.tint ?? glow.map((v) => v / peak)) as RGB;
    colour = mix(colour, moment.tint ? vec3(...hues).mul(colour.r.max(colour.g).max(colour.b)) : colour.mul(vec3(...hues)), came.mul(moment.flush));
  }
  // Between the stems it is dark: that is what gives a lawn its depth.
  const floor = max(airy, flat ? 0.45 : 0.18), access = t.x.mul(h.max(0).pow(1.2).mul(1 - floor).add(floor)).mul(airy ? mix(mark.w, float(1), airy) : mark.w);
  const sun = vec3(-0.27, 0.87, 0.41), eye = normalize((cameraPosition as N).sub(positionWorld)), side = n.dot(sun);
  // What faces the lamp is lit, what is thin lets it through, and wet skin gives a small mirror of it.
  const lit = side.max(0).mul(0.72).add(side.negate().max(0).mul(thin).mul(0.62)).add(0.3);
  const shine = n.dot(normalize(eye.add(sun))).max(0).pow(46).mul(0.5).add(n.dot(eye).abs().oneMinus().pow(4).mul(0.22)).mul(tip.mul(0.6).add(0.4));
  const through = mix(vec3(1), crown.div(crown.length().max(0.02)).mul(1.5), side.negate().max(0).mul(thin).mul(0.8));
  mat.colorNode = under ? under(colour.mul(access.mul(0.8).add(0.2)), n, thin).add(vec3(0.5, 0.75, 1).mul(shine).mul(access).mul(0.1)) : daylight(colour.mul(through).add(vec3(0.8, 0.92, 1).mul(shine).mul(0.42)), access, lit, 0.5);
  if (glow) {
    const front: N = pulse ? ring(root.xz, pulse) : float(1);
    // An animal that passes leaves light behind it, as in a sea of sparks.
    const stirred = smoothstep(0.1, 0.32, flow.length()).mul(0.9);
    const own = wave((t.z as N).mul(3)).mul(0.25).add(0.75);
    const hue = other ? mix(vec3(...glow), vec3(...glow).mul(crown.div(crown.length().max(0.01)).mul(1.4).add(0.2)), t.w) : vec3(...glow);
    // Light from inside is strongest where the flesh is deep and stops at the ribs.
    const depth = n.dot(eye).abs().mul(0.55).add(0.55).mul(rib.mul(-0.45).add(1.08));
    let glimmer: N = hue.mul(varying(front.add(stirred)) as N).mul(dusk(day));
    if (moment) glimmer = glimmer.add((moment.tint ? vec3(...moment.tint).mul(Math.max(...glow)) : hue).mul(came).mul(moment.gain ?? 1.6).mul(dusk(moment.day ?? day)));
    mat.colorNode = (mat.colorNode as N).add(glimmer.mul(light).mul(depth).mul(own));
  }
  // The hoops of a globe are thinner than a pixel from the room: there it keeps the few that hold.
  return carpet('Sward ' + habit, records, mat, forms, 2 * max(width, 0.11), 0.6, habit !== 'globe');
}
