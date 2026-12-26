import { DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, cameraPosition, mix, normalWorld, positionGeometry, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { current, vibration } from '../current';
import { illuminate, lamp } from '../light';
import { canopy } from '../nature/canopy';
import { daylight, grain } from '../nature/daylight';
import { PI, Surface, abs, cos, max, min, noise, sin, sqrt, step } from '../nature/field';
import { withinPanes } from '../nature/planting';
import type { Bed } from '../nature/stone';
import type { RGB } from './water';

/** Everything soft that is not a leaf of the first planted tanks: ribbons, kelp, lilies, whips, eels, litter. */
export interface Ribbon {
  length: number;
  width: number;
  /** Direction it leans to, radians round the vertical, and how far it bows, radians. */
  heading: number;
  bow: number;
  /** Half turns along the blade. */
  twist?: number;
  ruffle?: number;
  low: RGB;
  high: RGB;
  /** Height where it meets the surface and lies along it. */
  ceiling?: number;
  /** Stays a flat strap to the end instead of tapering from the middle. */
  strap?: boolean;
}
export class Blades {
  private readonly body = new Surface();
  private readonly axis: number[] = [];
  private readonly tint: number[] = [];
  private serial = 0;
  constructor(readonly ground: Bed, private readonly key = 8800) {}
  random = (i: number, k: number) => unitAt(this.key, i, k);

  private vertex(p: Vector3, q: number, t: number, phase: number, shade: number, root: Vector3, flex: number, colour: RGB, ribs: number, glow = 0) {
    this.body.position.push(p.x, p.y, p.z);
    this.body.traits.push(q, t, phase, shade);
    this.axis.push(root.x, root.y, root.z, flex);
    this.tint.push(colour[0], colour[1], colour[2], ribs + 0.001 + glow * 100);
  }

  /** The line a soft blade settles along, as points. */
  line(from: Vector3, length: number, heading: number, bow: number, ceiling = 9, rows = 20, start = PI / 2) {
    const points = [from.clone()], p = from.clone(), dx = cos(heading), dz = sin(heading), step = length / rows;
    for (let i = 1; i <= rows; i++) {
      const t = i / rows, angle = start - bow * t ** 1.5;
      const near = min(1, max(0, (ceiling - p.y) / 0.35)), up = sin(angle) * (angle > 0 ? near : 1), out = sqrt(max(0, 1 - up * up));
      p.x += dx * out * step;
      p.z += dz * out * step;
      p.y += up * step;
      points.push(p.clone());
    }
    return points;
  }

  ribbon(from: Vector3, r: Ribbon, line = this.line(from, r.length, r.heading, r.bow, r.ceiling), root = from, base = 0) {
    const id = this.serial++, phase = 6.283 * this.random(id, 0), rows = line.length - 1, shade = 0.75 + 0.5 * this.random(id, 1);
    const across = new Vector3(), along = new Vector3(), p = new Vector3(), c: RGB = [0, 0, 0];
    this.body.grid(4, rows, (s, t) => {
      const i = Math.round(t * rows), q = s * 2 - 1;
      along.subVectors(line[min(rows, i + 1)], line[max(0, i - 1)]).normalize();
      const turn = r.heading + PI / 2 + (r.twist ?? 0.4) * PI * (t + 0.3 * sin(phase + 3 * t)) + 0.9 * sin(phase);
      across.set(cos(turn), 0, sin(turn)).addScaledVector(along, -(cos(turn) * along.x + sin(turn) * along.z)).normalize();
      const form = r.strap ? step(0, 0.04, t) * (1 - step(0.9, 1, t) * 0.92) : (0.3 + 0.7 * sin(PI * min(1, t * 1.02 + 0.03)) ** 0.6) * (1 - 0.96 * step(0.7, 1, t));
      const wavy = (r.ruffle ?? 0) * abs(q) * sin(phase + t * r.length * 13 + q * 1.4);
      p.copy(line[i]).addScaledVector(across, q * r.width * form);
      p.y += wavy * r.width + 0.12 * r.width * q * q;
      p.x += wavy * r.width * 0.4;
      for (let k = 0; k < 3; k++) c[k] = r.low[k] + (r.high[k] - r.low[k]) * step(0, 0.9, t);
      this.vertex(p, q, t, phase, shade * (0.55 + 0.45 * step(0, 0.5, t)), root, (base + r.length * t) ** 2 * 0.1 / (1 + 0.1 * r.length), c, 3);
    });
  }

  /** A round living cord: stipes, stems, whips, eels, hanging roots. */
  cord(points: Vector3[], radius: (t: number) => number, colour: (t: number, a: number) => RGB, flex = 0.05, sides = 6, root = points[0], glow = 0) {
    const id = this.serial++, phase = 6.283 * this.random(id, 0), rows = points.length - 1, shade = 0.8 + 0.4 * this.random(id, 1);
    const along = new Vector3(), u = new Vector3(), v = new Vector3(), p = new Vector3();
    this.body.grid(sides, rows, (s, t) => {
      const i = Math.round(t * rows), a = s * 2 * PI;
      along.subVectors(points[min(rows, i + 1)], points[max(0, i - 1)]).normalize();
      u.set(0, 0, 1).cross(along).normalize();
      v.crossVectors(along, u);
      const r = radius(t);
      p.copy(points[i]).addScaledVector(u, cos(a) * r).addScaledVector(v, sin(a) * r);
      this.vertex(p, cos(a) * 0.6, t, phase, shade, root, flex * t * t, colour(t, a), 0, glow);
    });
  }

  /** A round leaf on its own stalk: water lilies and lotus. `tilt` turns its face to the front pane. */
  pad(from: Vector3, to: Vector3, radius: number, tilt: number, turn: number, low: RGB, high: RGB, stalk: RGB, flex = 0.05) {
    const id = this.serial, phase = 6.283 * this.random(id, 0), mid = from.clone().lerp(to, 0.5);
    mid.x += 0.18 * (to.x - from.x) + 0.14 * sin(phase);
    mid.y += 0.12 * (to.y - from.y);
    const points = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14;
      return new Vector3().addScaledVector(from, (1 - t) ** 2).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(to, t * t);
    });
    this.cord(points, (t) => 0.02 - 0.007 * t, () => stalk, flex, 5, from);
    const n = new Vector3(sin(turn) * sin(tilt), cos(tilt), cos(turn) * sin(tilt)), u = new Vector3(cos(turn), 0, -sin(turn)), v = new Vector3().crossVectors(n, u), p = new Vector3(), c: RGB = [0, 0, 0];
    const shade = 0.75 + 0.5 * this.random(id, 2);
    this.body.grid(34, 6, (s, t) => {
      const a = 0.16 + s * (2 * PI - 0.32), edge = 1 + 0.03 * sin(9 * a + phase) + 0.05 * sin(3 * a + phase);
      const r = radius * t * edge * (1 + 0.14 * cos(a)), lift = radius * (0.16 * t * t + 0.05 * t * t * sin(7 * a + phase));
      p.copy(to).addScaledVector(v, -r * cos(a)).addScaledVector(u, r * sin(a)).addScaledVector(n, lift);
      const m = 0.5 + 0.5 * noise(3 * p.x + phase, 3 * p.y);
      for (let k = 0; k < 3; k++) c[k] = low[k] + (high[k] - low[k]) * m;
      this.vertex(p, s, t, phase, shade, from, flex, c, 17);
    });
  }

  /** Fallen leaves: each settles on whatever is under it, tilted as the ground is, touching at its lowest point. */
  litter(count: number, where: (i: number) => [number, number] | undefined, size: number, colours: RGB[]) {
    const p = new Vector3();
    for (let i = 0; i < count; i++) {
      const at = where(i);
      if (!at) continue;
      const r = (k: number) => this.random(5000 + i, k), a = 6.283 * r(1), length = size * (0.6 + 0.8 * r(2)), width = length * (0.2 + 0.14 * r(3)), curl = 0.04 + 0.2 * r(4) ** 2, turn = (r(5) - 0.5) * 0.5, c0 = cos(a), s0 = sin(a);
      const rest = (l: number, w: number) => this.ground(at[0] + c0 * l - s0 * w, at[1] + s0 * l + c0 * w);
      const slope = (rest(length * 0.4, 0) - rest(-length * 0.4, 0)) / (length * 0.8), roll = (rest(0, width) - rest(0, -width)) / (2 * width);
      // Nothing balances on a ridge thinner than itself.
      if (abs(slope) > 0.7 || abs(roll) > 0.9) continue;
      const lift = (l: number, w: number) => slope * l + (roll + turn * (l / length)) * w + curl * length * (2 * l / length) ** 2 * 0.5 + 0.35 * w * w / width + 0.05 * width * sin(9 * l / length + i);
      let y = -9;
      for (let j = -3; j <= 3; j++) for (const w of [-0.8, 0, 0.8]) y = max(y, rest((j / 6) * length * 0.94, w * width) - lift((j / 6) * length * 0.94, w * width));
      if (y - rest(0, 0) > 0.09) continue;
      // It lies on something, not on the tip of a twig with the rest of it in the water.
      let held = 0;
      for (let j = -3; j <= 3; j++) for (const w of [-0.8, 0, 0.8]) if (y + lift((j / 6) * length * 0.94, w * width) - rest((j / 6) * length * 0.94, w * width) < 0.04 + 0.12 * length) held++;
      if (held < 12) continue;
      y += 0.006 + 0.02 * r(6);
      const c = colours[Math.floor(r(7) * colours.length)], phase = r(8) * 6.283, root = new Vector3(at[0], y, at[1]), shade = 0.6 + 0.7 * r(9);
      this.body.grid(size < 0.3 ? 2 : 6, size < 0.3 ? 7 : 12, (s, t) => {
        // The first part is the stalk.
        const q = s * 2 - 1, l = (t - 0.5) * length, f = max(0, (t - 0.1) / 0.9), w = q * width * (t < 0.1 ? 0.045 : 0.045 + 0.955 * sin(PI * min(1, f * 1.005)) ** 0.75 * (1 - 0.25 * f));
        p.set(at[0] + c0 * l - s0 * w, y + lift(l, w), at[1] + s0 * l + c0 * w);
        this.vertex(p, q, t, phase, shade, root, 0, c, 5);
      });
    }
  }

  get empty() { return !this.body.count; }

  mesh(sea: boolean) {
    const geo = this.body.geometry();
    geo.setAttribute('axis', new Float32BufferAttribute(this.axis, 4));
    geo.setAttribute('tint', new Float32BufferAttribute(this.tint, 4));
    const p: N = positionGeometry, a: N = attribute('traits', 'vec4'), axis: N = attribute('axis', 'vec4'), tint: N = attribute('tint', 'vec4');
    const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
    const flow = current(p), tremor = vibration(flow, a.z, a.y, 1.4, 4.2);
    mat.positionNode = withinPanes(p.add(flow.mul(vec3(1, 0.4, 1)).add(vec3(tremor.mul(0.3), tremor.mul(0.1), tremor.mul(0.2))).mul(axis.w).mul(4)));
    const cells = grain(vec2(a.x.mul(0.21).add(a.z), a.y.mul(0.9)));
    const glow = tint.w.mul(0.01).floor(), count = tint.w.mod(100);
    const rib = smoothstep(0.06, 0.2, a.x.mul(count).fract().sub(0.5).abs()).oneMinus().mul(count.min(1));
    const colour = mix(tint.rgb, tint.rgb.mul(1.5).add(vec3(0.05, 0.06, 0.02)), rib.mul(0.4)).mul(cells.r.mul(0.7).add(0.62)).mul(a.w);
    const n: N = normalWorld, eye = (cameraPosition as N).sub(positionWorld).normalize();
    const face = n.mul(n.dot(eye).sign());
    if (sea) {
      // Thin tissue lets the lamp through: the far side is never black.
      const through = colour.mul(canopy(positionWorld as N)).mul(lamp).mul(0.55);
      mat.colorNode = illuminate(colour, face, true).add(through).add(tint.rgb.mul(glow));
    } else {
      const key = face.dot(vec3(-0.46, 0.8, 0.38)).max(0).mul(0.6).add(face.dot(vec3(0.3, 0.85, -0.4)).abs().mul(0.4)).add(0.16);
      mat.colorNode = daylight(colour, a.w.mul(0.5).add(0.5), key, 0.45).add(tint.rgb.mul(glow));
    }
    const mesh = new Mesh(geo, mat);
    mesh.name = 'Blades';
    return mesh;
  }

  /** Giant kelp: a stipe from its holdfast to the surface, blades on floats all the way, a raft on top. */
  kelp(x: number, z: number, heading: number, { lean = 0.25, raft = 2, size = 1, low = [0.1, 0.075, 0.012] as RGB, high = [0.42, 0.3, 0.05] as RGB } = {}) {
    const id = 200 + this.serial, y = this.ground(x, z) - 0.04, from = new Vector3(x, y, z), top = 2.56 - 0.1 * this.random(id, 1), length = top - y + raft;
    const line = this.line(from, length, heading, lean, top, 60), at = new Vector3();
    this.cord(line, (t) => 0.028 * size * (1 - 0.4 * t), () => [0.22, 0.15, 0.03], 0.35, 6);
    // Holdfast.
    for (let k = 0; k < 9; k++) {
      const a = k * 0.7 + this.random(id, k + 20), foot = this.line(from.clone().setY(y + 0.18), 0.34 * size, a, 1.6, 9, 6, 0.2);
      this.cord(foot, (t) => 0.028 * size * (1 - 0.7 * t), () => [0.16, 0.09, 0.03], 0, 5);
    }
    const n = Math.round(length * 6.5);
    for (let k = 2; k < n; k++) {
      const t = k / n, f = t * 60, i = Math.floor(f);
      at.copy(line[i]).lerp(line[min(60, i + 1)], f - i);
      const side = k % 2 ? 1 : -1, r = (j: number) => this.random(id * 7 + k, j), way = heading + side * (0.75 + 0.5 * r(1)), open = at.y > top - 0.25;
      const bulb = this.line(at, 0.11 * size, way, 0.3, 9, 4, 0.5);
      this.cord(bulb, (s) => 0.034 * size * sin(PI * min(0.97, 0.12 + s * 0.85)), () => [0.45, 0.31, 0.07], 0.3 * t * t, 6, from);
      const span = size * (0.62 + 0.75 * r(2)) * (0.6 + 0.4 * step(0, 0.3, t));
      this.ribbon(bulb[4], { length: span, width: span * 0.115, heading: way, bow: open ? 0.3 : 1.1 + 0.5 * r(3), ruffle: 0.5, twist: 0.7, low, high, ceiling: 2.62 }, this.line(bulb[4], span, way, open ? 0.25 : 1 + 0.6 * r(3), 2.62, 11, open ? 0.05 : 0.55), from, length * t * 0.55);
    }
  }
}
