import { Vector4, type Vector3 } from 'three/webgpu';
import { asin, clamp, cos, cross, dot, exp, float, floor, fract, max, min, mix, normalize, select, sin, smoothstep, vec3 } from 'three/tsl';
import type { N } from '../tsl';

/**
 * Animals that drift and, now and then, swim with their arms (docs/MOTION-MATH.md section 6).
 *
 * A feather star beats three sets of arms one after another: at any moment one set pushes down
 * stretched, one comes back up folded, one waits. A swimming anemone beats all its tentacles
 * together, those of the margin first. Both keep it up for a bout, then sink with arms spread.
 *
 * Everything the vertex shader needs is four vec4 per animal (axis, heart, beat, rest), and two
 * values per vertex: the root of its arm (`centre`), and `u` = set (1, 2, 3; 0 is the body) plus
 * the place along the arm, 0..0.98.
 */
export interface ArmsSpec {
  /** Which way the mouth faces: the animal swims that way. */
  axis: Vector3;
  /** Arms point away from here at rest: it tells how high each one stands. */
  heart: Vector3;
  /** Distance across the spread arms, world units. */
  span: number;
  /** Sets that beat in turn. */
  sets: number;
  /** Strokes a second at full effort; shares of the cycle spent pushing and coming back. */
  rate: number; power: number; back: number;
  /** How much later the tip moves than the root, and the inner arms than the outer (cycles). */
  lag: number; lead?: number;
  /** Share of the push that the return stroke takes back. */
  cancel: number;
  /** Cruising speed, spans a second. */
  speed: number;
  /** How far it coasts, in spans: heavy animals surge less. */
  glide?: number;
  /** How strongly it swims: 0 only opens and closes. */
  swims: number;
  seed: number;
}

/** Height of an arm in its stroke, 1 raised to -1 lowered, at `x` cycles. */
export function rowAt(x: number, power: number, back: number): number {
  const f = x - Math.floor(x);
  return f < power ? Math.cos((f / power) * Math.PI) : f < power + back ? -Math.cos(((f - power) / back) * Math.PI) : 1;
}

const smooth = (x: number) => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t); };

export class Arms {
  /** (axis xyz, on), (heart xyz, lead), (cycles, effort, push share, return share), (openness, turn of the slow wave, closing, sets + lag). */
  readonly axis: Vector4; readonly heart: Vector4; readonly beat: Vector4; readonly rest: Vector4;
  /** World units a second along the axis, and how fast it sinks. */
  speed = 0; sink = 0; effort = 0; surge = 0;
  /** True while it swims. */
  swimming = false;
  private left: number; private bout = 0; private mean = 0; private slow: number; private shut = 0; private draws = 0; private fright = 0;

  constructor(readonly spec: ArmsSpec) {
    const { axis: a, heart: h } = spec;
    this.axis = new Vector4(a.x, a.y, a.z, 1); this.heart = new Vector4(h.x, h.y, h.z, spec.lead ?? 0);
    this.beat = new Vector4(0, 0, spec.power, spec.back); this.rest = new Vector4(0, 0, 0, spec.sets + spec.lag);
    this.left = 3 + 5 * this.draw(); this.slow = 20 * this.draw();
  }

  private draw() { const x = Math.sin((this.spec.seed % 9973) * 12.9898 + ++this.draws * 78.233) * 43758.5453; return x - Math.floor(x); }

  /** Touched, it closes its arms, then swims off. */
  startle() { this.fright = 1.1; this.swimming = false; this.left = this.spec.swims ? 1.1 : 6; }

  step(dt: number) {
    const s = this.spec, n = Math.max(Math.ceil(dt * 120 - 1e-6), 1), h = dt / n;
    for (let i = 0; i < n; i++) this.tick(h, s);
    this.beat.y = this.effort;
    // Quiet, the arms open and curl in a slow wave that goes round the crown.
    this.rest.set(0.2 * (1 - 0.75 * this.effort), this.slow, this.shut, s.sets + s.lag);
  }

  private tick(h: number, s: ArmsSpec) {
    this.left -= h; this.fright = Math.max(this.fright - h, 0);
    if (this.left <= 0) {
      this.swimming = !this.swimming && s.swims > 0;
      // Bouts of 10 to 20 seconds; the rests between them last longer.
      this.left = this.swimming ? 10 + 9 * this.draw() : 14 + 18 * this.draw(); this.bout = 0;
    }
    if (this.swimming) this.bout += h;
    this.shut += ((this.fright > 0.2 ? 1 : 0) - this.shut) * (1 - Math.exp(-h / (this.fright > 0.2 ? 0.16 : 0.9)));
    // It tires: the last strokes of a bout are slower and shallower.
    const tired = this.swimming ? smooth(this.left / 3) * (1 - 0.2 * smooth(this.bout / 12)) : 0, want = s.swims * tired;
    this.effort += (want - this.effort) * (1 - Math.exp(-h / (this.swimming ? 0.7 : 0.9)));
    const rate = s.rate * (0.72 + 0.28 * tired); this.slow += h * 0.55;
    if (this.effort < 0.004 && !this.swimming) this.beat.x = Math.ceil(this.beat.x - s.lag) + s.lag;
    else this.beat.x += h * rate;
    // Push of each set as the square of its speed through the water; the folded return costs less.
    const cost = (s.cancel * s.back) / s.power, norm = (s.sets * Math.PI ** 2 / (2 * s.power)) * (1 - s.cancel);
    let push = 0;
    for (let k = 0; k < s.sets; k++) {
      const x = this.beat.x - k / s.sets - s.lag * 0.5, v = (rowAt(x, s.power, s.back) - rowAt(x + 1e-3, s.power, s.back)) / 1e-3;
      push += v > 0 ? v * v : -cost * v * v;
    }
    const U = s.speed * s.span, L = (s.glide ?? 0.28) * s.span, F = (push / norm) * this.effort ** 2 * (rate / s.rate) ** 2;
    this.speed += ((U * U * F - this.speed * Math.abs(this.speed) - 0.12 * U * this.speed) / L) * h;
    this.mean += (this.speed - this.mean) * (1 - Math.exp(-h / 1.4));
    this.surge += (this.speed - this.mean - this.surge / 0.9) * h;
    this.sink += (0.045 * s.span * (1 - Math.min(this.effort * 1.6, 1)) - this.sink) * (1 - Math.exp(-h / 1.8));
  }
}

/** The same row in the shader, with the fold of the return stroke in `y`. */
const rowNode = (x: N, power: N, back: N): { row: N; fold: N } => {
  const f = fract(x).toVar() as N, q = f.sub(power).div(back).toVar() as N, turning = f.greaterThan(power).and(q.lessThan(1));
  const row = select(f.lessThan(power), cos(f.div(power).mul(Math.PI)), select(q.lessThan(1), cos(q.mul(Math.PI)).negate(), float(1))) as N;
  const s = sin(q.mul(Math.PI)) as N;
  return { row, fold: select(turning, s.mul(s), float(0)) as N };
};

export interface ArmsNodes { axis: N; heart: N; beat: N; rest: N }

/** Where a point is now. `root`: where its arm is joined; `place`: set + place along the arm, 0 on the body. */
export function armPoint(p: N, root: N, place: N, { axis, heart, beat, rest }: ArmsNodes): N {
  const A = axis.xyz as N, set = floor(place).toVar() as N, t = place.sub(set).toVar() as N;
  const from = root.sub(heart.xyz).toVar() as N, high = dot(from, A).toVar() as N;
  const flat = from.sub(A.mul(high)).toVar() as N, wide = max(flat.length(), 1e-4) as N, out = flat.div(wide).toVar() as N;
  const el = asin(high.div(max(from.length(), 1e-4)).clamp(-1, 1)).toVar() as N;
  // Turning about this axis lifts the arm towards the mouth.
  const hinge = cross(out, A) as N;
  const sets = floor(rest.w) as N, lag = rest.w.sub(sets) as N;
  const { row, fold } = rowNode(beat.x.sub(set.sub(1).div(sets)).sub(t.mul(lag)).sub(heart.w.mul(el)).add(4), beat.z, beat.w);
  // Every arm comes down to about the same height, whatever it starts from.
  const up = float(1.25).sub(el).mul(0.42) as N, down = min(el.add(0.75).mul(-0.85), 0) as N;
  const stroke = mix(down, up, row.mul(0.5).add(0.5)).mul(t.mul(0.35).add(0.65)).add(fold.mul(t).mul(0.95)).mul(beat.y) as N;
  const round = dot(out, vec3(1.7, 0.6, 1.1)) as N;
  const idle = sin(rest.y.add(round).sub(t.mul(1.5))).mul(0.7).add(sin(rest.y.mul(0.43).add(set.mul(2.1))).mul(0.5)).mul(rest.x).mul(t.mul(1.2).add(0.15)) as N;
  const shut = rest.z.mul(max(float(1.35).sub(el), 0)).mul(t.mul(0.5).add(0.4)) as N;
  // The foot of an arm is part of the body: the arm bends just above it, or its root would tear out of the skin.
  const a = stroke.add(idle).add(shut).mul(min(set, 1)).mul(smoothstep(0, 0.06, t)).toVar() as N;
  const v = p.sub(root).toVar() as N, k = normalize(hinge) as N;
  const now = root.add(v.mul(cos(a))).add(cross(k, v).mul(sin(a))).add(k.mul(dot(k, v)).mul(float(1).sub(cos(a)))).toVar() as N;
  // Lifted, an arm keeps to its own side: near the axis it lies along its neighbours instead of going through them.
  // (Those of a closed bud point up already, whatever the height of their roots.)
  const near = clamp(dot(p.sub(heart.xyz), out), wide.mul(0.05), wide.mul(0.4)) as N, off = dot(now.sub(heart.xyz), out) as N;
  const held = select(off.lessThan(near), near.mul(exp(off.sub(near).div(near).max(-8))), off).sub(off).mul(smoothstep(0, 0.25, a)) as N;
  return now.add(out.mul(held)) as N;
}
