import { Quaternion, Vector3, Vector4 } from 'three/webgpu';
import { abs, atan, cos, dot, exp, float, fract, max, min, mix, sign, smoothstep, sqrt, vec3 } from 'three/tsl';
import type { N } from '../tsl';

/**
 * The swimming of a medusa, one record an animal (docs/MOTION-MATH.md section 1).
 *
 * `Bell` runs on the CPU: pacemakers fire, the ring muscle closes the bell, the closing gives
 * thrust, the thrust gives speed, and an uneven closing turns the animal. Nothing about the
 * travel is animated apart from the stroke. `bellPoint` runs in the vertex shader and shapes the
 * bell, its lip and all that hangs from it from five vec4 of that record. It takes them as
 * nodes: uniforms for one animal on stage, rows of an instanced buffer for a tank full.
 *
 * Creature space: the apex at the origin, the bell along Y. Lengths in bell radii unless said.
 */

export interface BellSpec {
  /** Rim radius, and height from apex to margin: negative when the animal lies on its back. */
  radius: number;
  height: number;
  /** Diameter of the living animal, cm: sets the pulse rate. */
  cm: number;
  /** A shelf inside the margin that narrows the jet (hydromedusae, cubomedusae), 0..1. */
  velum?: number;
  /** How far threads and arms give to the water, 0 (held stiff) .. 1 (limp). */
  limp?: number;
  /** Swims, or pulses on the spot. */
  swims?: boolean;
  seed: number;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2, RHOPALIA = 8;

/** Repeatable noise of pulse `i`, organ `k`: the same animal always swims the same way. */
const roll = (seed: number, i: number, k: number) => {
  let h = (seed ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const normal = (seed: number, i: number, k: number) => Math.sqrt(-2 * Math.log(1 - roll(seed, i, k))) * Math.cos(TAU * roll(seed, i, k + 64));

/**
 * How closed the bell is at place `x` (0..1) of a cycle: the muscle closes it in a share
 * `close`, elastic jelly opens it in a share `open`, fast at first and then ever slower, a
 * little past its rest. The remainder is a glide.
 */
export function pulseAt(x: number, close: number, open: number): number {
  const rise = ease(0, close, x), q = 1 - clamp((x - close) / open), s = 1 - q * Math.sqrt(q);
  const past = clamp((x - close - open * 0.72) / (1 - close - open * 0.72));
  return rise * (1 - s * s * (3 - 2 * s)) - 0.24 * past * (1 - past) * (1 - past);
}
const pulseNode = (x: N, close: N, open: N): N => {
  const q = float(1).sub(x.sub(close).div(open).clamp(0, 1)) as N, s = float(1).sub(q.mul(sqrt(q))) as N;
  const from = close.add(open.mul(0.72)) as N, past = x.sub(from).div(float(1).sub(from)).clamp(0, 1) as N, rest = float(1).sub(past) as N;
  return smoothstep(0, close, x).mul(float(1).sub(s.mul(s).mul(float(3).sub(s.mul(2))))).sub(past.mul(rest).mul(rest).mul(0.24)) as N;
};

/** What the build of a bell decides: everything here follows from fineness (height over diameter) and size. */
export function gaitOf(spec: BellSpec) {
  const fineness = Math.abs(spec.height) / (2 * spec.radius);
  // 0 rows with its margin, 1 squirts a jet.
  const jet = ease(0.36, 0.72, fineness);
  // Siblings of one size differ by about a tenth.
  const own = Math.exp(0.11 * clamp(normal(spec.seed, -7, 1), -2, 2));
  // One on its back pumps water over its arms all day: about 0.9 Hz at 9 cm, hardly a pause.
  if (spec.swims === false) return { fineness, jet, rate: (0.9 - 0.33 * Math.log10(spec.cm / 9)) * own, close: 0.4, open: 0.52, rim: 0.2 };
  // Rowers follow f = 1.1 D^-0.51 (Hz, cm). Jetters of a size beat faster: two or three times a
  // second in life, kept near one here, where the animal fills the frame.
  const rate = 1.1 * spec.cm ** -0.51 * (1 + 1.7 * jet) * own;
  // The larger the bell, the longer it takes to close: a fifth of the cycle in a 3 cm Aurelia,
  // over a third in a 50 cm Cyanea. Jetters open slowly and hardly glide.
  const big = clamp(Math.log(spec.cm / 3) / Math.log(50 / 3));
  const close = (0.2 + 0.17 * big) * (1 - jet) + 0.27 * jet, open = (0.38 + 0.06 * big) * (1 - jet) + 0.55 * jet;
  return { fineness, jet, rate, close, open, rim: 0.27 + 0.06 * jet };
}

export class Bell {
  /** Fixed: (radius, signed height, how far the rim closes, jet 0..1) and (close, open, lip gain, velum). */
  readonly shape = new Vector4();
  readonly lip = new Vector4();
  /** Every frame: (clock in cycles, strength, lead of one side x, z), (stream, trail, bend x, z). */
  readonly beat = new Vector4();
  readonly wake = new Vector4();
  /** Orientation of the bell's axis (a turn of +Y), speed along it and travel seen by a following eye, world units. */
  readonly tilt = new Quaternion();
  speed = 0;
  surge = 0;
  readonly gait: ReturnType<typeof gaitOf>;
  /** Pulses so far, and seconds since the last one began. */
  pulses = 0;
  since = 0;

  private x: number;
  private pause = 0.3;
  private strength = 0;
  private aim = 1;
  private bout = 0;
  private fright = 0;
  private readonly lean = { x: 0, z: 0, vx: 0, vz: 0 };
  private readonly steer = { x: 0, z: 0, fx: 0, fz: 0 };
  private readonly bend = { x: 0, z: 0 };
  private late = 0;
  private mean = 0;
  private time = 0;
  /** Mean of the thrust over a full cycle at strength 1, to give each build its own cruise. */
  private readonly norm: number;
  private readonly cruise: number;
  private readonly glide: number;

  private readonly seed: number;

  constructor(readonly spec: BellSpec) {
    this.seed = spec.seed;
    const g = (this.gait = gaitOf(spec)), D = spec.radius * 2;
    this.shape.set(spec.radius, spec.height, g.rim, g.jet);
    this.lip.set(g.close, g.open, 1.2 - 0.75 * g.jet, spec.velum ?? 0);
    this.x = roll(this.seed, -3, 5);
    let sum = 0;
    for (let i = 0; i < 200; i++) sum += this.push((i + 0.5) / 200) / 200;
    this.norm = 1 / sum;
    // Body lengths a pulse: a rower's pulse carries it further for its rate.
    this.cruise = D * g.rate * (0.7 - 0.05 * g.jet);
    // The length over which the water takes most of its speed.
    this.glide = D * (0.45 - 0.1 * g.jet);
    this.plan();
  }

  /** Thrust at `x`: the closing bell, then, on a rower, the vortex left under it that pushes as the bell refills. */
  private push(x: number): number {
    const { close, open, jet } = this.gait, e = 0.004;
    const closing = Math.max(0, (pulseAt(x, close, open) - pulseAt(Math.max(x - e, 0), close, open)) / e) * close;
    const b = clamp((x - close - 0.6 * open) / (0.4 * open + 0.6 * (1 - close - open)));
    return (x < close ? closing ** (1 + 0.6 * jet) : 0) + 0.3 * (1 - jet) * Math.sin(Math.PI * b) ** 2;
  }

  /** The next beat: each pacemaker on the margin counts down on its own, and the first to fire starts it. */
  private plan() {
    const i = this.pulses, s = this.seed, g = this.gait;
    let first = Infinity, who = 0;
    for (let k = 0; k < RHOPALIA; k++) {
      const a = (k / RHOPALIA) * TAU;
      // The side that must lead is the more eager one.
      const wait = Math.exp(0.42 * normal(s, i, k)) * (1 - 0.35 * (this.steer.x * Math.cos(a) + this.steer.z * Math.sin(a)));
      if (wait < first) { first = wait; who = a; }
    }
    this.steer.fx = 0.022 * Math.cos(who); this.steer.fz = 0.022 * Math.sin(who);
    const rest = 1 - g.close - g.open;
    this.pause = (rest * first) / 0.56;
    this.aim = 0.86 + 0.26 * roll(s, i, 20);
    // A phrase: a run of beats, then a long glide.
    if (--this.bout <= 0) {
      this.bout = (this.spec.swims === false ? 25 : 5) + Math.floor(9 * roll(s, i, 21));
      if (i > 0) { this.pause += 0.7 + 0.9 * roll(s, i, 22); this.aim *= 1.1; }
    }
    if (this.fright > 0) { this.pause *= 0.25; this.aim *= 1.12; }
  }

  /** Touched: a few quick, deep beats. */
  startle(strength: number) { this.fright = Math.max(this.fright, 1.2 + 1.6 * strength); }

  /** `effort`: 1 at cruise. `toward`: where its axis should lean (world x, z, radians). */
  step(dt: number, effort = 1, toward = { x: 0, z: 0 }) {
    const n = Math.max(1, Math.ceil(dt * 60));
    for (let i = 0; i < n; i++) this.tick(dt / n, effort, toward);
    const u = this.speed / this.cruise, limp = this.spec.limp ?? 1;
    this.beat.set(this.x, this.strength, this.steer.x * 0.09 + this.lead.x, this.steer.z * 0.09 + this.lead.z);
    // Water streams past what hangs from the bell: spread at rest, drawn out in the glide.
    const stream = this.spec.swims === false ? 0.05 * u : clamp(-0.12 + 0.36 * u, -0.12, 0.62);
    this.wake.set(stream * limp, clamp((this.surge - this.late) / this.spec.radius, -0.5, 0.5) * limp, this.bend.x * limp, this.bend.z * limp);
  }
  private readonly lead = { x: 0, z: 0 };

  private tick(dt: number, effort: number, toward: { x: number; z: number }) {
    const { rate, close, open } = this.gait, active = close + open, swims = this.spec.swims !== false;
    this.time += dt; this.since += dt; this.fright = Math.max(0, this.fright - dt);
    const quick = this.fright > 0 ? 1.35 : 1;
    // The stroke keeps its own time; only the glide between strokes stretches.
    const f = rate * (0.8 + 0.2 * effort) * quick;
    const glide = this.x >= active;
    this.x += dt * (glide ? ((1 - active) * f) / Math.max(this.pause, 0.03) : f);
    if (this.x >= 1) { this.x -= 1; this.pulses++; this.since = 0; this.plan(); }
    const follow = 1 - Math.exp(-dt / 0.12);
    this.strength += (this.aim * Math.min(1.15, 0.55 + 0.45 * effort) * Math.min(1, this.time / 1.5) - this.strength) * follow;
    this.lead.x += (this.steer.fx - this.lead.x) * follow; this.lead.z += (this.steer.fz - this.lead.z) * follow;

    // Thrust against drag that grows with the square of the speed.
    const thrust = this.push(this.x) * this.norm * this.strength ** 2 * (glide ? 1 : quick ** 2);
    if (swims) this.speed += ((this.cruise ** 2 * thrust * 1.15 - this.speed * Math.abs(this.speed)) / this.glide) * dt;
    this.mean += (this.speed - this.mean) * (1 - Math.exp(-dt / 3));
    // The eye follows at an even pace: the animal gains on it in each stroke and falls back in the glide.
    this.surge += (this.speed - this.mean - this.surge / 2.2) * dt;
    this.late += (this.surge - this.late) * (1 - Math.exp(-dt / 0.4));

    // Turning: one side closes sooner and harder, and only a stroke can turn the bell.
    const L = this.lean, k = 1 - Math.exp(-dt / 0.5);
    const wantX = swims ? clamp((toward.x - L.x) * 2.4 - L.vx * 1.6, -1, 1) : 0, wantZ = swims ? clamp((toward.z - L.z) * 2.4 - L.vz * 1.6, -1, 1) : 0;
    this.steer.x += (wantX - this.steer.x) * k; this.steer.z += (wantZ - this.steer.z) * k;
    const turn = this.x < close + 0.1 ? thrust * 0.55 * rate : 0;
    L.vx += (this.steer.x * turn - L.vx * 0.9) * dt; L.vz += (this.steer.z * turn - L.vz * 0.9) * dt;
    L.x += L.vx * dt; L.z += L.vz * dt;
    // Whatever hangs from the bell swings out of the turn and comes after.
    const b = 1 - Math.exp(-dt / 0.7);
    this.bend.x += (-L.vx * 0.9 - this.bend.x) * b; this.bend.z += (-L.vz * 0.9 - this.bend.z) * b;
    this.tilt.setFromUnitVectors(UP, AXIS.set(Math.sin(L.x), Math.cos(L.x) * Math.cos(L.z), Math.sin(L.z)).normalize());
  }
}
const UP = new Vector3(0, 1, 0), AXIS = new Vector3();

export interface BellNodes { shape: N; lip: N; beat: N; wake: N }

/**
 * Where a point of a medusa is now. `root`: the place on the bell it hangs from (the point
 * itself on the bell), `tied`: how far from there along the organ, in bell radii. Below zero it
 * marks the velum, 0..-1: the shelf of the inner wall that narrows the mouth while the bell closes.
 */
export function bellPoint(rest: N, root: N, tied: N, { shape, lip, beat, wake }: BellNodes): N {
  const R = shape.x, H = abs(shape.y) as N, up = sign(shape.y) as N, rim = shape.z, jet = shape.w;
  const tether = max(tied, 0).toVar() as N;
  const flat = root.xz.div(R).toVar() as N, wide = flat.length().toVar() as N;
  const depth = root.y.mul(up).negate().div(H).clamp(0, 1).toVar() as N;
  // Place on the meridian: 0 at the apex, 1 at the margin, the same on the outer and inner wall.
  const t = atan(wide, max(float(1).sub(depth), 1e-3)).mul(2 / Math.PI).toVar() as N;
  // What hangs near the axis is not pulled by the ring muscle.
  const outer = smoothstep(0.1, 0.75, wide).toVar() as N;
  const flap = smoothstep(0.72, 1, t).toVar() as N;
  // A thread repeats what its root did a while ago, less and less towards its tip.
  const behind = float(1).sub(exp(tether.mul(-0.55))).toVar() as N;
  const side = dot(beat.zw, flat) as N;
  // The wave runs from apex to margin; the thin lip has no muscle and comes last.
  const clock = beat.x.add(side).sub(t.mul(0.05)).sub(behind.mul(0.34)).add(1).toVar() as N;
  const strength = beat.y.mul(side.mul(3).add(1)).mul(exp(tether.mul(-0.4))).toVar() as N;
  const body = pulseNode(fract(clock), lip.x, lip.y).mul(strength).toVar() as N;
  const lag = pulseNode(fract(clock.sub(mix(float(0.11), float(0.05), jet))), lip.x, lip.y).mul(strength).toVar() as N;
  const loose = lag.sub(body).mul(flap).mul(lip.z).toVar() as N;
  // A rower bends its outer half, a jetter closes the whole wall.
  const reach = mix(t.mul(t), smoothstep(0.05, 0.6, t), jet) as N;
  const shelf = max(tied.negate(), 0).mul(lip.w).mul(body).mul(0.34) as N;
  // The pleats of a lip gathered into a smaller ring.
  const pleat = cos(atan(flat.y, flat.x.add(1e-5)).mul(16)).mul(flap).mul(lag).mul(0.012) as N;
  const close = rim.mul(reach.mul(body).add(loose)).add(shelf).add(pleat).mul(outer).toVar() as N;
  // The meridian keeps its length: a bell drawn in grows taller, a flat one much, a tall one hardly.
  const now = rim.mul(body.add(loose.mul(0.6))) as N, gone = float(1).sub(now) as N;
  const taller = sqrt(max(H.mul(H).add(R.mul(R).mul(float(1).sub(gone.mul(gone)))), 1e-4)).sub(H).mul(mix(float(0.42), float(0.8), jet)) as N;
  const tuck = max(loose, 0).mul(R).mul(0.24) as N;
  const drop = depth.mul(taller).mul(outer.mul(0.55).add(0.45)).sub(tuck) as N;
  const down = up.negate() as N;
  const inward = root.xz.mul(close).negate() as N;
  const base = vec3(inward.x, down.mul(drop), inward.y) as N;

  // Threads and arms: the water draws them out behind, they lag the surge and swing out of a turn.
  const arm = rest.sub(root).toVar() as N, len = max(arm.length(), 1e-4) as N;
  const far = smoothstep(0, 1, tether.mul(0.45)) as N;
  const drawn = wake.x.sub(wake.y.mul(far).mul(1.1)).mul(behind) as N;
  const along = arm.div(len) as N;
  const heading = along.add(vec3(0, down, 0).sub(along).mul(drawn)).add(vec3(wake.z, 0, wake.w).mul(far)) as N;
  const free = min(tether.mul(20), 1) as N;
  const hung = heading.div(max(heading.length(), 1e-3)).mul(len) as N;
  return root.add(base).add(mix(arm, hung, free)).add(vec3(0, down.mul(wake.y).mul(R).mul(far).mul(0.8), 0)) as N;
}
