import { BufferGeometry, DoubleSide, Float32BufferAttribute, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, float, mix, normalize, positionGeometry, sin as wave, smoothstep, varying, vec2, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { current, vibration } from '../current';
import { daylight } from '../nature/daylight';
import { PI, cos, max, min, sin, step, type Relief } from '../nature/field';
import { planting, withinPanes } from '../nature/planting';
import type { Bed } from '../nature/stone';
import { dusk, ring, type Pulse } from './pulse';
import type { RGB } from './water';

/** The small life that covers a floor. Each habit is a form of its own, never a colour of another one. */
export type Habit = 'lash' | 'bead' | 'cup' | 'parasol' | 'club' | 'plume' | 'crozier' | 'needles' | 'bract' | 'tube' | 'globe' | 'flute' | 'star' | 'bell' | 'coil';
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
  /** How much the water moves it. */
  soft?: number;
  key?: number;
}

/** x and z in widths, y in heights, then: share of its light, share of its tip colour. */
class Form {
  private readonly at: number[] = [];
  private readonly mark: number[] = [];
  private readonly faces: number[] = [];
  point(x: number, y: number, z: number, light: number, tip: number) { this.at.push(x, y, z); this.mark.push(light, tip); return this.at.length / 3 - 1; }
  face(a: number, b: number, c: number) { this.faces.push(a, b, c); }
  /** Turned on a lathe: radius, height, light, tip. */
  lathe(profile: [number, number, number, number][], sides: number, lobes = 0) {
    const from = this.at.length / 3;
    profile.forEach(([r, y, light, tip]) => { for (let i = 0; i <= sides; i++) { const a = (i / sides) * 2 * PI, q = r * (1 + lobes * cos(a * Math.round(sides / 2))); this.point(q * cos(a), y, q * sin(a), light, tip); } });
    for (let j = 1; j < profile.length; j++) for (let i = 0; i < sides; i++) { const d = from + j * (sides + 1) + i, a = d - sides - 1; this.face(a, d, a + 1); this.face(a + 1, d, d + 1); }
    return this;
  }
  /** A flat blade along a line: x across, then y, z of the line. */
  strip(rows: number, line: (t: number) => [half: number, y: number, z: number, light: number, tip: number]) {
    const from = this.at.length / 3;
    for (let j = 0; j <= rows; j++) { const [w, y, z, light, tip] = line(j / rows); this.point(-w, y, z, light, tip); this.point(w, y, z, light, tip); if (j) { const a = from + j * 2 - 2; this.face(a, a + 1, a + 2); this.face(a + 1, a + 3, a + 2); } }
    return this;
  }
  /** A round stem that bends in one plane: half its width, then y, z of its middle, light, tip. */
  stem(rows: number, sides: number, line: (t: number) => [half: number, y: number, z: number, light: number, tip: number]) {
    const from = this.at.length / 3;
    for (let j = 0; j <= rows; j++) {
      const [w, y, z, light, tip] = line(j / rows), a = line(max(0, j / rows - 0.01)), b = line(min(1, j / rows + 0.01)), dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dy, dz) || 1;
      for (let i = 0; i <= sides; i++) { const q = (i / sides) * 2 * PI; this.point(w * cos(q), y - (dz / l) * w * 0.42 * sin(q), z + (dy / l) * w * sin(q), light, tip); }
      if (j) for (let i = 0; i < sides; i++) { const d = from + j * (sides + 1) + i, c = d - sides - 1; this.face(c, d, c + 1); this.face(c + 1, d, d + 1); }
    }
    return this;
  }
  /** What was drawn since `first` is moved aside and stretched: one of a cluster. */
  shift(first: number, x: number, y: number, z: number, tall = 1) {
    for (let i = first; i < this.count; i++) { this.at[i * 3] += x; this.at[i * 3 + 1] = this.at[i * 3 + 1] * tall + y; this.at[i * 3 + 2] += z; }
    return this;
  }
  get count() { return this.at.length / 3; }
  /** Everything above `from` leans over: a mouth that is seen from the side as well. */
  tip(slope: number, from: number) {
    for (let i = 0; i < this.at.length; i += 3) { const y = this.at[i + 1], k = step(from, 1, y); this.at[i + 1] = y - k * (this.at[i] * slope + 0.5 * slope * slope); this.at[i] += k * slope * 0.8 * (y - from); }
    return this;
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.at, 3));
    g.setAttribute('mark', new Float32BufferAttribute(this.mark, 2));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    return g;
  }
}

function form(habit: Habit, near: boolean): BufferGeometry {
  const f = new Form(), s = near ? 9 : 6;
  if (habit === 'lash') f.strip(near ? 9 : 4, (t) => [0.05 + 0.34 * (1 - t) ** 1.4 + 0.62 * step(0.82, 0.93, t) * (1 - step(0.95, 1, t) * 0.9), sin(t * 1.9) / sin(1.9) * (t < 0.83 ? 1 : 1) , 2.6 * t ** 3, 0.25 * step(0.3, 0.7, t) + 0.75 * step(0.7, 0.92, t), t]);
  else if (habit === 'bead') f.lathe([[0.16, 0, 0, 0], [0.1, 0.5, 0.05, 0.3], [0.4, 0.62, 0.3, 0.6], [1, 0.78, 0.75, 0.9], [0.86, 0.92, 1, 1], [0.05, 1, 1, 1]], s);
  else if (habit === 'cup') f.lathe(near ? [[0.18, 0, 0, 0], [0.13, 0.3, 0.03, 0.12], [0.55, 0.52, 0.08, 0.3], [0.86, 0.78, 0.2, 0.55], [1, 1, 1, 1], [0.88, 0.97, 0.7, 0.75], [0.62, 0.7, 0.12, 0.1], [0.12, 0.55, 0.3, 0]] : [[0.17, 0, 0, 0], [0.13, 0.32, 0.03, 0.12], [0.8, 0.7, 0.18, 0.5], [1, 1, 1, 1], [0.6, 0.68, 0.12, 0.06], [0.1, 0.55, 0.3, 0]], near ? 14 : 8, near ? 0.06 : 0).tip(0.42, 0.25);
  else if (habit === 'parasol') f.lathe([[0.2, 0, 0, 0], [0.12, 0.4, 0.06, 0.2], [0.13, 0.78, 0.3, 0.4], [0.5, 0.76, 0.35, 0.3], [0.98, 0.72, 0.9, 0.5], [1, 0.76, 1, 0.8], [0.8, 0.89, 0.3, 0.85], [0.42, 0.97, 0.12, 0.95], [0.02, 1, 0.1, 1]], near ? 14 : 8, near ? 0.07 : 0);
  else if (habit === 'club') f.lathe([[0.42, 0, 0, 0], [0.5, 0.35, 0.05, 0.3], [0.86, 0.72, 0.25, 0.7], [0.8, 0.9, 0.7, 0.95], [0.02, 1, 1, 1]], s);
  else if (habit === 'tube') f.lathe([[0.5, 0, 0, 0], [0.62, 0.3, 0.04, 0.25], [0.4, 0.72, 0.1, 0.55], [0.74, 0.96, 0.5, 0.9], [0.8, 1, 1, 1], [0.42, 0.9, 0.3, 0.15], [0.1, 0.6, 0.1, 0]], near ? 12 : 8).tip(0.5, 0.4);
  else if (habit === 'plume') {
    f.strip(near ? 5 : 2, (t) => [0.05 * (1 - t) + 0.01, t * (1 - 0.1 * t), 0.5 * t * t, 0.1, t * 0.5]);
    const n = near ? 11 : 6;
    for (let i = 1; i <= n; i++) for (const side of [-1, 1]) { const t = 0.14 + 0.84 * (i / n), y = t * (1 - 0.1 * t), z = 0.5 * t * t, l = sin(PI * (0.12 + 0.86 * t)) ** 0.7, w = 0.62 / n; const a = f.point(0, y - w * 0.5, z, 0.1, t * 0.4), b = f.point(0, y + w * 0.6, z, 0.1, t * 0.4), c = f.point(side * l, y + 0.2 * l, z + 0.16 * l, 1, 1); if (side > 0) f.face(a, c, b); else f.face(a, b, c); }
  } else if (habit === 'crozier') f.stem(near ? 44 : 32, near ? 6 : 3, (t) => { const u = max(0, (t - 0.4) / 0.6), r = 0.27 * (1 - 0.83 * u), a = u * 3.6 * PI; return t < 0.4 ? [0.085 - 0.03 * t, (t / 0.4) * 0.73, 0.1 * sin(t * 2.5 * PI), 0, t] : [0.073 * (1 - 0.55 * u) + 0.05 * step(0.93, 1, u), 0.73 + r * sin(a), 1.9 * (0.27 - r * cos(a)), u ** 1.5, 0.3 + 0.7 * u]; });
  else if (habit === 'needles') { const n = near ? 11 : 7; for (let i = 0; i < n; i++) { const a = i * 2.4, tilt = 0.18 + 1.05 * Math.sqrt(i / n), l = 1 - 0.35 * (i / n), c = cos(a) * sin(tilt), d = sin(a) * sin(tilt), w = 0.045; const p = f.point(-sin(a) * w, 0, cos(a) * w, 0, 0.1), q = f.point(sin(a) * w, 0, -cos(a) * w, 0, 0.1), e = f.point(c * l, cos(tilt) * l, d * l, 1, 1); f.face(p, q, e); } }
  else if (habit === 'globe') {
    // A cage of glass thread on a thread, with something alive in the middle.
    f.strip(2, (t) => [0.05, t * 0.5, 0, 0.1, t * 0.4]);
    const n = near ? 9 : 6, m = near ? 9 : 5, w = near ? 0.05 : 0.085;
    for (let k = 0; k < n; k++) { const a = (k / n) * PI, from = f.count; for (let j = 0; j <= 2 * m; j++) { const b = (j / m) * PI, r = sin(b), y = 0.74 - 0.26 * cos(b); f.point(cos(a) * r - sin(a) * w, y, sin(a) * r + cos(a) * w, 0.55, 1); f.point(cos(a) * r + sin(a) * w, y, sin(a) * r - cos(a) * w, 0.55, 1); if (j) { const c = from + j * 2 - 2; f.face(c, c + 1, c + 2); f.face(c + 1, c + 3, c + 2); } } }
    f.lathe([[0.02, 0.66, 1, 0.7], [0.3, 0.74, 1, 0.8], [0.02, 0.82, 1, 0.7]], near ? 7 : 4);
  } else if (habit === 'flute') {
    // Pipes of an organ that somebody cut to length.
    const pipes = [[0, 0, 1], [0.62, 0.2, 0.74], [-0.5, 0.42, 0.86], [0.12, -0.6, 0.6], [-0.62, -0.28, 0.46]];
    for (const [x, z, tall] of near ? pipes : pipes.slice(0, 4)) { const from = f.count; f.lathe([[0.2, 0, 0, 0], [0.25, 0.5, 0.05, 0.35], [0.31, 0.97, 0.4, 0.85], [0.33, 1, 1, 1], [0.2, 0.95, 0.5, 0.2], [0.05, 0.75, 0.2, 0]].slice(0, near ? 6 : 5) as [number, number, number, number][], near ? 9 : 5).shift(from, x, 0, z, tall); }
  } else if (habit === 'star') {
    // An open flower of narrow plates, its face to the light.
    f.strip(near ? 3 : 1, (t) => [0.06, t * 0.8, 0, 0, t * 0.3]);
    const n = near ? 8 : 6;
    for (const [reach, lift, turn] of near ? [[1, 0.14, 0], [0.62, 0.26, 0.39]] : [[1, 0.17, 0]]) for (let k = 0; k < n; k++) { const a = (k / n) * 2 * PI + turn, c = cos(a), d = sin(a), w = 0.24 * reach; const p = f.point(0, 0.78, 0, 1, 0.5), l = f.point(c * 0.5 * reach - d * w, 0.78 + lift, d * 0.5 * reach + c * w, 0.35, 0.8), r = f.point(c * 0.5 * reach + d * w, 0.78 + lift, d * 0.5 * reach - c * w, 0.35, 0.8), e = f.point(c * reach, 0.8 + lift * 0.9, d * reach, 0.9, 1); f.face(p, l, r); f.face(l, e, r); }
    f.tip(0.35, 0.4);
  } else if (habit === 'bell') {
    // A stem that bows under its own bells.
    const arc = (t: number): [number, number] => [sin(t * 2.1) * 0.98, 1.9 * t ** 2.4];
    f.strip(near ? 10 : 5, (t) => [0.05 * (1 - 0.6 * t), arc(t)[0], arc(t)[1], 0, 0.2 + 0.2 * t]);
    for (let k = 0; k < (near ? 6 : 4); k++) { const t = 0.42 + (0.56 * k) / (near ? 5 : 3), [y, z] = arc(t), from = f.count, q = 0.36 - 0.12 * k / 5; f.lathe([[0.03, 0, 0.1, 0.6], [0.6 * q, -0.045, 0.3, 0.8], [q, -0.14, 1, 1]], near ? 8 : 4).shift(from, 0.12 * (k % 2 ? 1 : -1), y, z); }
  } else if (habit === 'coil') f.stem(near ? 26 : 13, near ? 6 : 3, (t) => [0.3 * (1 - t) ** 0.8 + 0.045 + 0.06 * step(0.9, 0.97, t) * (1 - step(0.97, 1, t)), t * (1 - 0.12 * t * t), 1.5 * t * sin(t * 7.2), 0.15 * t + 0.85 * step(0.55, 0.95, t), t]);
  else { // bract: a wavy bowl that lies half open, as a lichen or a plate of bark
    const n = near ? 10 : 6, m = near ? 3 : 2, from = 0;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const t = j / m, a = (i / n - 0.5) * 4.6, r = t * (1 + 0.14 * sin(i * 2.3)); f.point(r * sin(a), 0.12 + 0.88 * t ** 1.6 * (0.62 + 0.38 * cos(a)) + 0.1 * t * sin(i * 1.9), r * cos(a) * 0.8, step(0.6, 1, t), t); }
    for (let j = 1; j <= m; j++) for (let i = 0; i < n; i++) { const d = from + j * (n + 1) + i, a = d - n - 1; f.face(a, a + 1, d); f.face(a + 1, d + 1, d); }
  }
  return f.geometry();
}

/** One living carpet: many of one habit, each with its own turn, tone and time. */
export function sward(spec: Sward, bed: Bed, relief: Relief) {
  const { habit, count, where, height, width = 0.3, low, high, other, patch, glow, day = 0.3, pulse, lean = 0.3, climb, soft = 1, key = 9300 } = spec;
  const records: number[] = [], flat = habit === 'bract' || habit === 'needles' || habit === 'bead';
  for (let i = 0; i < count; i++) {
    const r = (k: number) => unitAt(key, i, k), x = 11.94 * (r(0) - 0.5), z = 4.94 * (r(1) - 0.5);
    const share = where(x, z);
    if (r(2) > share) continue;
    const ground = bed(x, z), top = relief.top(x, z);
    let y = ground;
    if (top > ground + 0.05) {
      if (!climb) continue;
      // Nothing roots on a cliff.
      if (Math.abs(relief.top(x + 0.06, z) - top) + Math.abs(relief.top(x, z + 0.06) - top) > 0.16) continue;
      y = top;
    }
    // The young stand at the edges of a stand, the tall in its middle.
    const h = height(x, z) * (0.55 + 0.75 * r(3) ** 1.3) * (0.7 + 0.3 * min(1, share * 1.4)) * (0.6 + 0.4 * step(2.5, 2.05, z));
    if (h < 0.015) continue;
    const a = 2 * PI * r(4);
    records.push(x, y - 0.02, z, min(h, 2.62 - y), cos(a), sin(a), h * width * (0.8 + 0.45 * r(5)), h * lean * (0.2 + r(6)), relief.access(x, y + 0.1, z), 0.7 + 0.6 * r(7), 2 * PI * r(8), patch ? min(1, max(0, patch(x, z) + 0.3 * (r(9) - 0.5))) : 0);
  }
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide }), p: N = positionGeometry, mark: N = attribute('mark', 'vec2'), n0: N = attribute('normal', 'vec3');
  const root: N = attribute('root', 'vec4'), g: N = attribute('gesture', 'vec4'), t: N = attribute('temper', 'vec4');
  const h = p.y, bent = h.mul(h);
  const turn = (v: N): N => vec3(v.x.mul(g.x).sub(v.z.mul(g.y)), v.y, v.x.mul(g.y).add(v.z.mul(g.x)));
  const body = turn(vec3(p.x.mul(g.z), h.mul(root.w), p.z.mul(g.z)));
  const flow = current(root.xyz.add(vec3(0, root.w.mul(h).max(0.12), 0)));
  const shiver = vibration(flow, t.z, h, 2.2, 3.1), push = flow.xz.mul(0.85).add(g.yx.mul(shiver).mul(0.25)).mul(bent).mul(root.w).mul(soft);
  const reach = vec2(g.x, g.y).mul(g.w).mul(bent).add(push);
  mat.positionNode = withinPanes(root.xyz.add(body).add(vec3(reach.x, reach.dot(reach).mul(-0.5).div(root.w.max(0.05)), reach.y)));
  const n = normalize(varying(turn(vec3(n0.x.div(g.z.max(0.004)), n0.y.div(root.w), n0.z.div(g.z.max(0.004))).normalize())) as N) as N;
  const tip = mark.y, tone = t.y;
  const crown: N = other ? mix(vec3(...high), vec3(...other), t.w) : vec3(...high);
  const colour = mix(vec3(...low), crown, tip.pow(1.3)).mul(tone);
  // Between the stems it is dark: that is what gives a lawn its depth.
  const access = t.x.mul(h.pow(1.2).mul(flat ? 0.55 : 0.82).add(flat ? 0.45 : 0.18));
  mat.colorNode = daylight(colour, access, n.dot(vec3(-0.27, 0.87, 0.41)).abs().mul(0.6).add(0.4), 0.5);
  if (glow) {
    const front = pulse ? ring(root.xz, pulse) : float(1);
    // An animal that passes leaves light behind it, as in a sea of sparks.
    const stirred = smoothstep(0.1, 0.32, flow.length()).mul(0.9);
    const own = wave((t.z as N).mul(3)).mul(0.25).add(0.75);
    const hue = other ? mix(vec3(...glow), vec3(...glow).mul(crown.div(crown.length().max(0.01)).mul(1.4).add(0.2)), t.w) : vec3(...glow);
    mat.colorNode = (mat.colorNode as N).add(hue.mul(mark.x).mul(varying(front.add(stirred)) as N).mul(own).mul(dusk(day)));
  }
  return planting('Sward ' + habit, records, mat, form(habit, false), form(habit, true), ['root', 'gesture', 'temper'], 0.6);
}
