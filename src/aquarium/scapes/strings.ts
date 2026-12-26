import { DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, cameraPosition, cameraProjectionMatrix, mix, normalize, positionGeometry, positionWorld, sin as wave, smoothstep, varying, vec2, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { current } from '../current';
import { seconds } from '../light';
import { grain } from '../nature/daylight';
import { PI, Surface, cos, max, sin } from '../nature/field';
import { carpet } from './carpet';
import { Form } from './form';
import { since, type Moment } from './moment';
import { dusk } from './pulse';
import type { RGB } from './water';

/** Silk under tension: two plies twisted round each other, uneven, with drops that hold on where it lets them. */
export class Strings {
  private readonly body = new Surface();
  private readonly core: number[] = [];
  private readonly drops: number[] = [];
  private serial = 0;
  constructor(private readonly silk: RGB, private readonly dew: RGB, private readonly light: RGB, private readonly moment: Moment, private readonly key = 9600) {}
  random = (i: number, k: number) => unitAt(this.key, i, k);

  /**
   * `at` gives the line from 0 to 1, `order` when the light gets to it, `slack` how far the water moves its middle. A bridge
   * between two lines rides on them: `ride` is where on each it is tied and `order` that of both, so its ends move as they do.
   * `knot` is the drop of glue that holds its first end to the stone.
   */
  span(at: (s: number, out: Vector3) => Vector3, { radius = 0.004, rows = 40, drops = 8, size = 0.03, slack = 0.1, order = 0, bright = 1, ride = [0, 1], knot = 0 }: { knot?: number; radius?: number; rows?: number; drops?: number; size?: number; slack?: number; order?: number | [number, number]; bright?: number; ride?: [number, number] } = {}) {
    const [o0, o1] = typeof order === 'number' ? [order, order] : order, along = (t: number) => ride[0] + (ride[1] - ride[0]) * t, turn = (t: number) => o0 + (o1 - o0) * t;
    const id = this.serial++, phase = 6.283 * this.random(id, 0), p = new Vector3(), ahead = new Vector3(), u = new Vector3(), v = new Vector3(), length = at(0, p).distanceTo(at(1, ahead));
    this.body.grid(5, rows, (s, t) => {
      if (!s) { at(Math.min(1, t + 0.005), ahead).sub(at(max(0, t - 0.005), p)).normalize(); u.set(0, 0, 1).cross(ahead).normalize(); v.crossVectors(ahead, u); at(t, p); }
      const a = s * 2 * PI, r = radius * (0.7 + 0.6 * this.random(id * 41 + Math.round(t * rows), 1)) * (1 + 1.8 * (Math.exp(-t * length * 9) + Math.exp(-(1 - t) * length * 9)));
      this.body.position.push(u.x * cos(a) + v.x * sin(a), u.y * cos(a) + v.y * sin(a), u.z * cos(a) + v.z * sin(a));
      this.body.traits.push(along(t), phase, turn(t), bright);
      this.core.push(p.x, p.y, p.z, r * 100 + Math.floor(slack * 100) * 10);
    }, true);
    if (knot) at(0, p), this.drops.push(p.x, p.y, p.z, knot, along(0), 0, turn(0), phase, 0.2, 0.1, 0.6 * bright, 0);
    for (let k = 0; k < drops; k++) {
      const q = (j: number) => this.random(id * 131 + k, j + 7), s = 0.03 + 0.94 * q(0), w = size * (0.35 + 0.95 * q(1) ** 2.5);
      at(s, p);
      // Two satellites ride beside a heavy one, as on every wet web.
      for (const [d, k2] of q(2) > 0.55 ? [[0, 1], [1, 0.42], [-1, 0.3]] : [[0, 1]]) {
        const t = Math.min(0.995, max(0.005, s + (d * w * 1.9) / length));
        at(t, p);
        this.drops.push(p.x, p.y - 0.14 * w * k2, p.z, w * k2, along(t), slack, turn(t), phase, q(3), q(4), bright, 0);
      }
    }
    return this;
  }

  meshes() {
    const { body, moment } = this, geo = body.geometry(false);
    geo.setAttribute('core', new Float32BufferAttribute(this.core, 4));
    const speed = moment.speed;
    /** Where the light is on a line: it starts at one end, and each line hears it a little later. */
    const passing = (t: N, order: N, wide: number): N => { const gap = since(moment).mul(speed).sub(order).sub(t); return smoothstep(0, wide * 0.25, gap).mul(gap.max(0).div(-wide).exp()); };
    // All the time, small signals run along single lines.
    const murmur = (t: N, phase: N): N => (seconds as N).mul(0.045).add(phase.mul(1.7)).fract().mul(1.6).sub(0.3).sub(t).abs().mul(26).negate().exp();
    const sway = (p: N, t: N, slack: N, order: N): N => {
      const belly = (t.mul(Math.PI) as N).sin(), hum = wave((seconds as N).mul(0.42).add(order.mul(2.6)).add(p.x.mul(0.35)));
      return current(p.clamp(vec3(-5.8, -2.5, -2.3), vec3(5.8, 2.4, 2.3))).mul(vec3(0.6, 1, 1)).add(vec3(0, hum.mul(0.12), hum.mul(0.2))).mul(belly).mul(slack);
    };
    const mat = new MeshBasicNodeMaterial({ side: DoubleSide }), a: N = attribute('traits', 'vec4'), c: N = attribute('core', 'vec4');
    const slack = c.w.div(10).floor().mul(0.01), thick = c.w.mod(10).mul(0.01), base = c.xyz.add(sway(c.xyz, a.x, slack, a.z));
    // Never thinner than the grain of the picture, or a harp seen from the room would break into dashes.
    const least = (cameraPosition as N).sub(base).length().div((cameraProjectionMatrix as N).element(1).element(1)).mul(0.00095)
      // The lamp photographs without perspective: it sees a thread as thin as it is, or its shade would be a band.
      .mul((cameraProjectionMatrix as N).element(3).element(3).oneMinus());
    const width = thick.max(least), thinned = varying(thick.div(width).pow(0.2)) as N;
    mat.positionNode = base.add((positionGeometry as N).mul(width));
    const eye = normalize((cameraPosition as N).sub(positionWorld)), side = normalize(varying(positionGeometry as N)) as N, round = side.dot(eye).max(0);
    const ply = wave(a.x.mul(900).add(side.dot(vec3(0.3, 0.8, 0.5)).mul(3))).mul(0.5).add(0.5), uneven = grain(vec2(a.x.mul(2.3), a.y));
    const lit = varying(passing(a.x, a.z, 0.16).mul(2.4).add(murmur(a.x, a.y).mul(0.9))) as N;
    // Here and there a stretch of it turns its bright side to the lens.
    const glint = smoothstep(0.52, 0.72, uneven.g).mul(round.pow(3)).mul(0.9);
    mat.colorNode = vec3(...this.silk).mul(round.mul(0.6).add(0.45)).mul(ply.mul(0.3).add(0.75)).mul(uneven.r.mul(0.7).add(0.6)).add(vec3(1, 0.95, 0.84).mul(glint)).mul(thinned).mul(a.w).add(vec3(...this.light).mul(lit).mul(round.mul(0.6).add(0.4)).mul(dusk(0.6)));
    const lines = new Mesh(geo, mat);
    lines.name = 'Strings';
    lines.frustumCulled = false;

    const skin = new MeshBasicNodeMaterial(), root: N = attribute('root', 'vec4'), g: N = attribute('gesture', 'vec4'), t: N = attribute('temper', 'vec4');
    skin.positionNode = root.xyz.add(sway(root.xyz, g.x, g.y, g.z)).add((positionGeometry as N).mul(root.w));
    const n: N = normalize(varying(attribute('facing', 'vec3') as N)), view = normalize((cameraPosition as N).sub(positionWorld)), facing = n.dot(view).max(0);
    const sun = normalize(view.add(vec3(-0.27, 0.87, 0.41))) as N;
    // A lens of honey: the lamp enters above, gathers below, and the rim is dark.
    const gather = n.y.negate().mul(0.5).add(0.5).pow(3.2).mul(1.5).mul(facing.mul(0.8).add(0.2)), rim = facing.oneMinus().pow(2.2);
    const heart = facing.pow(5), glow = varying(passing(g.x, g.z, 0.22).mul(3).add(murmur(g.x, g.w).mul(1.4)).add(wave((seconds as N).mul(0.5).add(t.x.mul(6.283))).mul(0.12).add(0.3))) as N;
    const honey = mix(vec3(...this.dew), vec3(...this.light), t.y.mul(0.5));
    skin.colorNode = honey.mul(gather.mul(1.7).add(0.1)).mul(rim.mul(-0.85).add(1)).add(vec3(1, 0.92, 0.85).mul(n.dot(sun).max(0).pow(160).mul(4).add(rim.mul(0.1)))).add(vec3(...this.light).mul(heart.mul(0.9).add(0.22)).mul(glow).mul(dusk(0.7)));
    const ball = (cols: number) => new Form().ball(0, 0, 0, 1, cols, 0, 0, 0.7, 1.12).geometry(1);
    return { lines, beads: carpet('Dew', this.drops, skin, [ball(8), ball(16), ball(36)], 2, 0.3) };
  }
}
