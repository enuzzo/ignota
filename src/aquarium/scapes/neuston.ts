import { DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, cameraPosition, mix, normalWorld, positionGeometry, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { current, vibration } from '../current';
import { level, undulation } from '../interface';
import { illuminate, lamp } from '../light';
import { PI, Surface, cos, max, min, sin, step } from '../nature/field';
import { dusk } from './pulse';
import type { RGB } from './water';

/** One float: where, how wide, what hangs from it and what stands in the air. */
export interface Float {
  x: number;
  z: number;
  radius: number;
  /** Length of the longest thread under it. */
  hang?: number;
  threads?: number;
  /** Height of the sail over the water. */
  sail?: number;
  disc: RGB;
  rim: RGB;
  thread: RGB;
  glow?: number;
}

/** Life of the surface: half of it in the air, half in the water, and it rides every wave. */
export class Neuston {
  private readonly body = new Surface();
  private readonly seat: number[] = [];
  private readonly tint: number[] = [];
  private serial = 0;
  constructor(private readonly key = 9500) {}
  random = (i: number, k: number) => unitAt(this.key, i, k);

  /** `soft` is how far the water may carry it, `light` its own. */
  private vertex(p: Vector3, x: number, z: number, soft: number, colour: RGB, light: number, thin: number, phase: number, along: number) {
    this.body.position.push(p.x, p.y, p.z);
    this.body.traits.push(along, phase, thin, light);
    this.seat.push(x, z, soft);
    this.tint.push(...colour);
  }

  float(spec: Float) {
    const { x, z, radius: R, hang = 0.8, threads = 30, sail = 0, disc, rim, thread, glow = 0.6 } = spec, id = this.serial++, phase = 6.283 * this.random(id, 0), p = new Vector3(), c: RGB = [0, 0, 0];
    const blend = (a: RGB, b: RGB, t: number) => { for (let k = 0; k < 3; k++) c[k] = a[k] + (b[k] - a[k]) * t; return c; };
    // The float itself: a ribbed lens, its edge turned down into the water, its back a little in the air.
    for (const under of [false, true]) this.body.grid(96, 16, (s, t) => {
      const a = s * 2 * PI, spoke = cos(a * 22 + 0.5 * sin(3 * a)), ribs = 0.022 * R * spoke * step(0.12, 0.6, t), rings = 0.006 * R * sin(t * t * 62 + 0.4 * spoke), edge = 1 + 0.05 * sin(3 * a + phase) + 0.035 * sin(7 * a + 2 * phase) + 0.018 * spoke * step(0.8, 1, t);
      // The lip rolls: up out of the water on the back, down into it below.
      const lip = step(0.84, 1, t), r = R * t * edge * (1 - 0.02 * lip), lift = R * (0.17 * (1 - t * t) + 0.09 * lip - 0.03 * step(0.6, 0.85, t) * (1 - lip)) + ribs + rings;
      p.set(x + r * cos(a), level + (under ? -0.12 * R * (1 - t ** 4) - 0.014 + ribs + 0.05 * R * lip : lift * 0.7 + 0.008), z + r * sin(a) * 0.9);
      const worn = 0.78 + 0.3 * this.random(id * 7 + 1, Math.floor(s * 22)) * step(0.2, 0.5, t), deep = 0.72 + 0.28 * step(-0.6, 0.7, spoke);
      const tone = blend(disc, rim, step(0.4, 1, t) * (0.62 + 0.38 * spoke));
      for (let k = 0; k < 3; k++) tone[k] *= worn * deep;
      this.vertex(p, x, z, 0, tone, glow * (step(0.86, 1, t) + 0.35 * step(0.55, 0.9, spoke) * step(0.3, 0.7, t)), 0.6 + 0.35 * lip, phase, t);
    }, under);
    // Threads: the longest from the middle, a fringe of short ones round the edge.
    for (let i = 0; i < threads * 2; i++) {
      const q = (k: number) => this.random(id * 97 + i, k + 3), fringe = i % 3 > 0, a = i * 2.4 + q(0), r = R * (fringe ? 0.92 : 0.7 * Math.sqrt(q(1))), length = hang * (fringe ? 0.16 + 0.24 * q(2) : 0.45 + 0.6 * q(2)), rows = fringe ? 10 : 34, w0 = 0.0032 + 0.0062 * q(3) ** 2, curl = 1.5 + 3 * q(4), out = fringe ? 0.45 : 0.08;
      const bx = x + r * cos(a), bz = z + r * sin(a) * 0.9;
      this.body.grid(5, rows, (s, t) => {
        const b = s * 2 * PI, bead = 1 + 1.7 * max(0, sin(t * rows * 0.785 + 6 * q(5))) ** 6 * step(0.1, 0.3, t), w = w0 * (1 - 0.65 * t) * bead + (fringe ? w0 * 2.2 * step(0.8, 0.92, t) * (1 - step(0.97, 1, t)) : 0);
        p.set(bx + cos(a) * out * length * t ** 0.7 + 0.05 * length * sin(curl * t * 3 + phase) * t + w * cos(b), level - 0.03 - length * t * (fringe ? 0.85 : 1), bz + sin(a) * out * length * t ** 0.7 + 0.05 * length * cos(curl * t * 3) * t + w * sin(b));
        this.vertex(p, x, z, (length * t) ** 1.5 * 0.55, blend(thread, rim, step(0.7, 1, t)), glow * (fringe ? step(0.8, 0.95, t) : 0.35 * (bead - 1)), 0.8, phase + i, t);
      }, true);
    }
    // The sail: a stiff veil set across the float, ribbed, higher in the middle.
    if (sail) this.body.grid(64, 14, (s, t) => {
      const u = s * 2 - 1, top = sail * (1 - u * u) ** 0.7 * (1 + 0.1 * sin(6 * u + phase)), turn = 0.5 + 0.7 * this.random(id, 2), bow = 0.22 * R * sin(PI * s) + 0.05 * R * sin(t * 4 + 5 * u);
      p.set(x + cos(turn) * u * R * 0.86 - sin(turn) * bow, level + 0.1 * R + top * t, z + sin(turn) * u * R * 0.8 + cos(turn) * bow);
      this.vertex(p, x, z, 0, blend(disc, rim, 0.25 + 0.75 * t * (0.75 + 0.25 * cos(u * 40))), glow * 0.7 * step(0.75, 1, t), 1, phase, t);
    });
    return this;
  }

  /** A raft of bubbles, each a skin of its own: the biggest in the middle. Something may hang from it. */
  foam(x: number, z: number, spread: number, n: number, size: number, low: RGB, high: RGB, glow = 0.3) {
    const id = this.serial++, p = new Vector3(), c: RGB = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const q = (k: number) => this.random(id * 131 + i, k + 40), d = spread * Math.sqrt((i + 0.3) / n), a = i * 2.4 + 0.6 * q(0), r = size * (1.15 - 0.75 * d / spread) * (0.65 + 0.7 * q(1)), cx = x + d * cos(a), cz = z + 0.62 * d * sin(a), phase = 6.283 * q(2);
      const lift = (q(3) - 0.42) * r;
      this.body.grid(22, 12, (s, t) => {
        const u = s * 2 * PI, v = (t - 0.5) * PI;
        p.set(cx + r * cos(u) * cos(v), level + lift + r * 0.82 * sin(v), cz + r * sin(u) * cos(v));
        for (let k = 0; k < 3; k++) c[k] = low[k] + (high[k] - low[k]) * t;
        this.vertex(p, x, z, 0, c, glow * (1 - step(0, 0.35, t)), 1, phase, t);
      }, true);
    }
    return this;
  }

  get empty() { return !this.body.count; }
  mesh() {
    const geo = this.body.geometry();
    geo.setAttribute('seat', new Float32BufferAttribute(this.seat, 3));
    geo.setAttribute('tint', new Float32BufferAttribute(this.tint, 3));
    const mat = new MeshBasicNodeMaterial({ side: DoubleSide }), p: N = positionGeometry, a: N = attribute('traits', 'vec4'), seat: N = attribute('seat', 'vec3'), tint: N = attribute('tint', 'vec3');
    const flow = current(p.min(vec3(6, 2.4, 2.4))), beat = vibration(flow, a.y, a.x, 1.6, 3.4);
    const drift = flow.mul(vec3(2.6, 0.3, 1.6)).add(vec3(beat.mul(0.5), 0, beat.mul(0.35))).mul(seat.z);
    // All of one animal rides the wave under its middle, so nothing tears.
    mat.positionNode = p.add(vec3(0, undulation(vec2(seat.x, seat.y)), 0)).add(drift);
    const n: N = normalWorld, eye = (cameraPosition as N).sub(positionWorld).normalize(), face = n.mul(n.dot(eye).sign()), edge = n.dot(eye).abs().oneMinus();
    const lit = illuminate(tint, face, true), through = tint.mul(lamp).mul(a.z.mul(0.62)), rim = mix(tint, vec3(1), 0.35).mul(edge.pow(3)).mul(0.35).mul(lamp);
    mat.colorNode = lit.mul(0.72).add(through).add(rim).add(tint.mul(a.w).mul(smoothstep(0, 1, dusk(0.5))).mul(1.6));
    const mesh = new Mesh(geo, mat);
    mesh.name = 'Neuston';
    mesh.frustumCulled = false;
    return mesh;
  }
}
export const between = (a: number, b: number, t: number) => a + (b - a) * min(1, max(0, t));
