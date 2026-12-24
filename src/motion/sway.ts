import { Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, abs, atan, attribute, pow, cos, cross, dot, exp, float, fract, max, min, mix, normalize, select, sin, smoothstep, sqrt, step, uniform, uniformArray, vec3 } from 'three/tsl';
import { fieldNode } from './field';
import type { N } from '../tsl';
import { armPoint, type ArmsSpec } from './arms';
import { bellPoint, type BellSpec } from './bell';
import { DEN, denPoint, polypPoint } from './den';
import { fanMotion } from './veil';
import { WING, heave, wingPoint } from './wings';
import { shared } from '../creature/wardrobe';

/**
 * Deformation shared by every material of a creature: how the body moves (ambient field,
 * stroke of the gait, contraction pulse) and how each element of the coat bends from its
 * root to its tip. All of it runs in the vertex shader from a few uniforms that the
 * behaviour (behaviour.ts) drives, so the cost on the CPU does not grow with the coat.
 */
export const sway = shared({
  time: uniform(0),
  pupil: uniform(.35),
  foldedIris: uniform(0),
  gaze: uniform(new Vector4(1, 0, 1, 0)),
  /** Amplitude of the ambient field, world units. */
  fieldAmp: uniform(0.1),
  finRatio: uniform(2.5),
  /** A fish holds its head steady and drives the tail across local Z. */
  lateral: uniform(0),
  /** Stroke: (phase in radians, amplitude in world units, waves along the body, rad/s). */
  stroke: uniform(new Vector4(0, 0.1, 1, 0)),
  /** Contraction: (clock in cycles, squeeze 0..1, lag from head to tail in cycles, end of refill). */
  pulse: uniform(new Vector4(0, 0, 0.5, 0.78)),
  /** Velata: mantle, middle and tip contraction, enabled. */
  veil: uniform(new Vector4(0, 0, 0, 0)),
  /** Current gain, rotational drag per unit. */
  response: uniform(new Vector4(0, 0, 0, 0)),
  /** Water moving past the body, creature space, world units per second. */
  flow: uniform(new Vector3()),
  /** Last touch: point in creature space, and (age in seconds, strength, age of the touch before at that moment). */
  tapPoint: uniform(new Vector3(0, 99, 0)),
  tap: uniform(new Vector4(99, 0, 0, 0)),
  /** How loose the coat is (0 stiff, 1 limp), and the body length. */
  flex: uniform(0.6),
  bodyLength: uniform(4),
  /** World size of one drawing pixel at the subject. */
  pixel: uniform(0.005),
  /** The current: travelling waves through the water, (wave vector xyz, rate rad/s). */
  current: uniformArray([new Vector4(), new Vector4(), new Vector4(), new Vector4()], 'vec4'),
  /** Strength of the current, in element lengths, and the mean element length. */
  currentAmp: uniform(0.3),
  meanLength: uniform(0.6),
  /** How far a sessile animal has drawn in (0 open, 1 withdrawn): the flesh contracts and the
   * organs shorten. */
  retract: uniform(0),
  /** In a tank: the same for what is far from the touch, which follows. */
  late: uniform(0),
  /** Polyps: share of its length a tentacle loses when the animal is touched. Their mesh has `u` below zero and `centre` at the root. */
  fold: uniform(0),
  /** Plan motions (setMotion), all from published models (docs/MOTION-MATH.md). */
  /** Organ beat: (rate Hz, waves round a ring, waves along the body, amplitude). */
  beat: uniform(new Vector4(0, 0, 0, 0)),
  /** Axis the rings and rows turn about (through the origin), and the power stroke's share of a beat. */
  beatAxis: uniform(new Vector4(0, 1, 0, 0.33)),
  /** Oscillating surge felt by rooted organs: (direction x, direction z, amplitude, rad/s). */
  surge: uniform(new Vector4(0, 0, 0, 0)),
  /** Feeding: (period s, depth, unused, unused). */
  feed: uniform(new Vector4(30, 0, 0, 0)),
  /** The bell of a medusa (bell.ts): its build, its lip, its beat and the water behind it. */
  bell: uniform(0),
  bellShape: uniform(new Vector4(1, 1, 0, 0)),
  bellLip: uniform(new Vector4(0.3, 0.4, 1, 0)),
  bellBeat: uniform(new Vector4()),
  bellWake: uniform(new Vector4()),
  /** Arms that row in turns (arms.ts); the axis carries the switch in w. */
  armsAxis: uniform(new Vector4(0, 1, 0, 0)),
  armsHeart: uniform(new Vector4()),
  armsBeat: uniform(new Vector4(0, 0, 0.33, 0.33)),
  armsRest: uniform(new Vector4(0, 0, 0, 3)),
  /** Coil breathing: (axis xyz, amplitude rad) and (point on the axis xyz, rad/s). */
  coil: uniform(new Vector4(0, 1, 0, 0)),
  coilAt: uniform(new Vector4(0, 0, 0, 0)),
  /** Tendril curl (basket star): (amplitude rad at the tip, rad/s, phase per radian round the y axis, phase per unit out). */
  curl: uniform(new Vector4(0, 0, 0, 0)),
});

/**
 * What an organ does of its own accord, stored per organ (iMotion). Frozen codes.
 * 1: metachronal beat across a row (comb plates, cilia): power stroke along the row.
 * 2: flick in its own plane (radioles, pinnules, crinoid arms).
 * 3: a cantilever in oscillating flow, curling in to feed now and then (anemone tentacles).
 * 4: sways along the body with a wave running down it (polyps along a knotted tube).
 * 5: retired (the ctenophore's comb plate, 2026-12-11).
 * 6: wing: up and down about the beat axis with a fore and aft sweep along +x at twice the
 *    rate, a figure of eight (sea angel).
 */
export const ORGAN_MOTION = { beat: 1, flick: 2, surge: 3, sway: 4, wing: 6 } as const;

/** Plan motions, in creature space. Absent parts are off. */
export interface MotionSpec {
  /** Axis rings and rows turn about, through the origin. */
  axis?: [number, number, number];
  /** Organ beat: rate Hz, waves round a ring, waves along the body, amplitude, power share. */
  beat?: { rate: number; around: number; along: number; amp: number; power: number };
  /** Surge: horizontal direction (radians), amplitude, wave period s; feeding period s and depth. */
  surge?: { angle: number; amp: number; period: number; feed: number; depth: number };
  /** The bell of a medusa. */
  bell?: BellSpec;
  /** Tentacles that draw in at a touch: share of their length. Below 0 the animal closes in a way of its own (`den`): -1 into a tube, -2 it rows with wings. */
  fold?: number;
  /** What draws in at a touch, each animal of a colony at its own time (den.ts): crowns into tubes, or whole polyps into themselves. Or wings (wings.ts). */
  den?: 'tube' | 'polyp' | 'wing';
  /** Arms that row in turns, of an animal that drifts. */
  arms?: ArmsSpec;
  /** Coil breathing: axis, a point on it, amplitude rad at the far end, period s. */
  coil?: { axis: [number, number, number]; at: [number, number, number]; amp: number; period: number };
  /** Tendril curl: amplitude rad at the tip, period s, waves round the y axis, waves per unit out. */
  curl?: { amp: number; period: number; around: number; out: number };
}

/** What `armsAxis.w` says below 0. In a tank a tube is TANK_TUBE (den.ts, `denPoint`). */
export const WAYS = { tube: -1, polyp: -2, wing: -3 }, TANK_TUBE = -1.25;

/** Sets the plan motions of the creature on stage (all off when `spec` is absent). */
export function setMotion(spec: MotionSpec = {}) {
  sway.lateral.value = 0;
  sway.veil.value.set(0, 0, 0, 0);
  const a = spec.axis ?? [0, 1, 0];
  const b = spec.beat;
  sway.beat.value.set(b?.rate ?? 0, b?.around ?? 0, b?.along ?? 0, b?.amp ?? 0);
  sway.beatAxis.value.set(a[0], a[1], a[2], b?.power ?? 0.33);
  const s = spec.surge;
  sway.surge.value.set(Math.cos(s?.angle ?? 0), Math.sin(s?.angle ?? 0), s?.amp ?? 0, (Math.PI * 2) / (s?.period ?? 8));
  sway.feed.value.set(s?.feed ?? 30, s?.feed ? s.depth : 0, 0, 0);
  sway.bell.value = spec.bell ? 1 : 0;
  // A polyp closes by itself (den.ts): what is left of the common fold only says that it does not squeeze.
  sway.fold.value = spec.den === 'polyp' ? 1e-6 : spec.fold ?? 0;
  sway.armsAxis.value.w = spec.arms ? 1 : spec.den ? WAYS[spec.den] : 0;
  const c = spec.coil;
  sway.coil.value.set(c?.axis[0] ?? 0, c?.axis[1] ?? 1, c?.axis[2] ?? 0, c?.amp ?? 0);
  sway.coilAt.value.set(c?.at[0] ?? 0, c?.at[1] ?? 0, c?.at[2] ?? 0, (Math.PI * 2) / (c?.period ?? 10));
  const cl = spec.curl;
  sway.curl.value.set(cl?.amp ?? 0, (Math.PI * 2) / (cl?.period ?? 8), cl?.around ?? 0, (Math.PI * 2) * (cl?.out ?? 0));
}

/**
 * Draws the current for a creature from its seed: four long waves, half to nine tenths of the
 * animal long, crossing the water in their own directions at their own pace. Deterministic.
 */
export function setCurrent(seed: number, size: number, strength: number, meanLength: number) {
  let state = (seed * 2654435761) >>> 0 || 1;
  const next = () => ((state = Math.imul(state ^ (state >>> 15), 2246822507) >>> 0), (state & 0xffffff) / 0x1000000);
  for (const v of sway.current.array as Vector4[]) {
    const yaw = next() * Math.PI * 2, pitch = (next() - 0.5) * 1.2;
    const k = (Math.PI * 2) / (size * (0.5 + next() * 0.4));
    // Slow swell, five to eight seconds a wave: an anemone in a current, not a flag.
    v.set(Math.cos(yaw) * Math.cos(pitch) * k, Math.sin(pitch) * k, Math.sin(yaw) * Math.cos(pitch) * k, 0.75 + next() * 0.55);
  }
  sway.currentAmp.value = (0.55 + 0.2 * next()) * strength;
  sway.meanLength.value = meanLength;
}

/**
 * Steady answer of a damped rod to a sine of frequency `w`: gain and phase lag. Long
 * elements are softer (lower natural frequency), so some sizes resonate with the water.
 */
const rod = (w: N, w0: N): { gain: N; lag: N } => {
  const r = w.div(w0);
  const a = float(1).sub(r.mul(r)), b = r.mul(1.3);
  return { gain: float(1).div(sqrt(a.mul(a).add(b.mul(b)))), lag: atan(b, a) };
};

/** Axes of the stroke in creature space: the body lies along X, head towards +X. */
const SIDE = vec3(0, 1, 0);
const UP = vec3(0, 0, 1);

/**
 * One contraction cycle, `x` in 0..1: a quick squeeze, a slower release, then a rest.
 * Smooth at both ends so that nothing kicks when a stroke starts.
 */
const pulseShape = (x: N): N => smoothstep(0, 0.3, x).mul(float(1).sub(smoothstep(0.3, sway.pulse.w, x)));

/**
 * One beat of a cilium or comb plate, `x` in cycles: a fast power stroke from +1 to -1 over the
 * first `p` of the cycle, then a slow recovery back (MOTION-MATH.md, metachronal waves).
 */
const beatShape = (x: N, p: N): N => {
  const f = fract(x);
  return select(f.lessThan(p), cos(f.div(p).mul(Math.PI)), cos(f.sub(p).div(float(1).sub(p)).mul(Math.PI)).negate());
};

/** `v` without its component along unit `a`, normalised (zero stays near zero). */
const perpTo = (v: N, a: N): N => {
  const w = v.sub(a.mul(dot(v, a)));
  return w.div(max(w.length(), 1e-4));
};

/** Stroke angle at `u` along the body (0 head, 1 tail), optionally seen `delay` radians late. */
const strokeAngle = (u: N, delay: N = float(0)): N => u.mul(sway.stroke.z).mul(Math.PI * 2).sub(sway.stroke.x).add(delay);

/** A short, stiff forebody keeps the eyes and mouth together. The deepest
 * bend of a fish occurs behind its shoulders, approaching the tail. */
const strokeEnvelope = (u: N): N => select(sway.lateral.greaterThan(.5),
  u.mul(u).mul(u).mul(.94).add(.06), float(.22).add(u.mul(u).mul(.78)));

// Axial centres are common even on bodies with no curl. Give them a defined
// direction before atan2, since a zero curl weight cannot cancel a NaN.
export const azimuth = (p: N): N =>
  atan(p.z, select(p.x.equal(0).and(p.z.equal(0)), float(1), p.x));

/**
 * Where a point of the body is now. `p`: rest position, `u`: place along the body,
 * `centre`: the point it contracts towards, `free`: 0 where the body is anchored (a foot, a
 * pebble: it neither strokes, drifts nor draws in), 1 free.
 */
export const bodyPoint = Fn(([p0, u0, centre, free]: N[]) => {
  const moved = vec3(0).toVar(), rest = vec3(p0).toVar() as N, u = float(u0).toVar() as N;
  // Polyps, on the stage (where the touch closes them) or in a tank (where each has a `retract` of its own).
  If(sway.fold.greaterThan(0), () => {
    const closes = u0.greaterThan(DEN),
      drawn = select(sway.armsAxis.w.lessThan(-1.5), -1, mix(sway.retract, sway.late, smoothstep(0.2, 2.4, p0.sub(sway.tapPoint).length())));
    rest.assign(select(closes, polypPoint(p0, u0, centre, sway.tap, sway.tapPoint, drawn), p0)); u.assign(select(closes, 0.5, u0));
  });
  // One path per build, so that no animal pays for the motion of another. The mesh of a medusa,
  // or of an animal that rows with its arms, says in `centre` and `u` where each organ hangs from
  // and how far along it is.
  If(sway.bell.greaterThan(0.5), () => {
    moved.assign(bellPoint(rest, centre, u, { shape: sway.bellShape, lip: sway.bellLip, beat: sway.bellBeat, wake: sway.bellWake }));
  }).ElseIf(sway.armsAxis.w.greaterThan(0.5), () => {
    moved.assign(armPoint(rest, centre, u, { axis: sway.armsAxis, heart: sway.armsHeart, beat: sway.armsBeat, rest: sway.armsRest })
      .add(fieldNode(rest, sway.time).mul(sway.fieldAmp).mul(free)));
  }).ElseIf(sway.armsAxis.w.lessThan(-2.5), () => {
    // Everything at one place along the body goes together, so what lies in it stays in it.
    const wing = u0.greaterThan(WING - 0.5), clock = sway.stroke.x.mul(sway.finRatio);
    const shift = fieldNode(centre, sway.time).mul(sway.fieldAmp).add(heave(clock));
    const flesh = rest.sub(rest.sub(centre).mul(sway.retract.mul(0.12)));
    // Touched, the trunk draws in towards its axis (z = 0) and the line the wings hang on goes with it.
    const flank = vec3(0, 0, centre.z.mul(sway.retract.mul(0.12)));
    moved.assign(select(wing, wingPoint(p0, vec3(0, 1, 0), u0, centre, free, clock).point.sub(flank), flesh).add(shift));
  }).ElseIf(sway.armsAxis.w.lessThan(-0.5).and(sway.armsAxis.w.greaterThan(-1.5)), () => {
    const drift = fieldNode(rest, sway.time).mul(sway.fieldAmp).mul(free);
    // The drift goes in with the crown: folded, it has no room to sway.
    moved.assign(select(u0.greaterThan(DEN), denPoint(rest.add(drift), u0, centre, sway.tap, sway.tapPoint,
      select(sway.armsAxis.w.lessThan(-1.1), 1, 0), sway.time, sway.retract), rest.add(drift)));
  }).Else(() => {
    // Coil breathing: the coil winds and unwinds about its axis, more towards its far end, like
    // a spring that tightens (a logarithmic spiral whose turn grows with arc length).
    const k = sway.coil.xyz, c = sway.coilAt.xyz;
    const turnBy = sway.coil.w.mul(sin(sway.time.mul(sway.coilAt.w))).mul(u).mul(free);
    const v = rest.sub(c);
    const p = c.add(v.mul(cos(turnBy)).add(cross(k, v).mul(sin(turnBy))).add(k.mul(dot(k, v)).mul(float(1).sub(cos(turnBy)))));
    const drift = fieldNode(p, sway.time).mul(sway.fieldAmp).mul(float(0.45).add(u.abs().clamp(0, 1).mul(0.55)));
    const angle = strokeAngle(u);
    const reach = sway.stroke.y.mul(strokeEnvelope(u));
    const swing = sin(angle), lift = sin(angle.add(1.1));
    const stroke = select(sway.lateral.greaterThan(.5), vec3(0, lift.mul(.12), swing),
      vec3(0, swing, lift.mul(.3))).mul(reach);
    const beat = pulseShape(fract(sway.pulse.x.sub(u.mul(sway.pulse.z)))).mul(sway.pulse.y);
    const squeeze = select(sway.fold.greaterThan(0), 0, beat.add(sway.retract.mul(0.16)));
    // Touched, the tentacles under the finger draw in most, those further off a little less.
    const near = float(1).sub(smoothstep(0.4, 2.2, centre.sub(sway.tapPoint).length()).mul(0.35));
    const drawn = p.sub(centre).mul(sway.fold.max(0).mul(sway.retract).mul(near).mul(step(u, 0)).negate());
    const contract = p.sub(centre).mul(squeeze.negate()).toVar();
    If(sway.veil.w.greaterThan(.5), () => {
      // The rostrum stays rigid. At each root the mantle, both halves of the
      // leaf and its midrib all see the same station and contract together.
      const { x, y, z } = sway.veil;
      const close = x.mul(smoothstep(.24, .41, u)).add(y.sub(x).mul(smoothstep(.45, .72, u)))
        .add(z.sub(y).mul(smoothstep(.72, 1, u)));
      const arm = p.sub(centre);
      contract.addAssign(arm.mul(vec3(.105, -1, -1)).mul(close));
      contract.addAssign(fanMotion(arm, atan(arm.z, arm.y), u, y.mul(2.6).clamp(0, 1)));
    });
    moved.assign(rest.add(p.sub(rest).add(drift.add(stroke).add(contract).mul(free))).add(drawn));
  });
  return moved;
});

/**
 * A tendril curling tighter and opening again (basket star arm tips, MOTION-MATH.md section 9):
 * each point turns about a horizontal axis through the tendril's base, in the vertical plane
 * through the y axis that holds the tendril, by an angle growing towards the tip. `aux`: (glow,
 * weight along the tendril, distance of the base from the y axis, height of the base). A wave
 * runs round the animal and outwards. Applied to the rest position, before bodyPoint.
 */
export const curlPoint = Fn(([rest, centre, aux]: N[]) => {
  const az = azimuth(centre);
  const ca: N = cos(az), sa: N = sin(az);
  const pivot = vec3(ca.mul(aux.z), aux.w, sa.mul(aux.z));
  const k = vec3(sa.negate(), 0, ca);
  const turnBy = sway.curl.x.mul(aux.y).mul(sin(sway.time.mul(sway.curl.y).sub(az.mul(sway.curl.z)).sub(aux.z.mul(sway.curl.w))));
  const v = rest.sub(pivot);
  return pivot.add(v.mul(cos(turnBy)).add(cross(k, v).mul(sin(turnBy))).add(k.mul(dot(k, v)).mul(float(1).sub(cos(turnBy)))));
});

/** Cycles of the organ beat for an organ at `along` (place, angle round) seen at time `now`. */
const beatCycles = (now: N, along: N, rand: N): N =>
  now.mul(sway.beat.x).sub(along.y.mul(sway.beat.y).div(Math.PI * 2)).sub(along.x.mul(sway.beat.z)).add(rand.mul(0.06));

/** Rotates `v` by the turn that takes unit vector `a` onto unit vector `b`. */
const turn = (v: N, a: N, b: N): N => {
  const axis = cross(a, b);
  const c = dot(a, b);
  return v.mul(c).add(cross(axis, v)).add(axis.mul(dot(axis, v).div(max(c.add(1), 0.05))));
};

export interface ElementInputs {
  /** Vertex of the unit element: y runs 0..1 from root to tip, x and z are the cross-section. */
  local: N;
  localNormal: N;
  root: N;
  axis: N;
  centre: N;
  /** (length, radius, u along the body, random 0..1). */
  params: N;
  /** 0 bends freely, 1 rigid (beads, discs): it follows its root without bending. */
  stiff?: N;
  /** Freedom of the part it grows on (see bodyPoint). */
  free?: N;
}

// All vertices in one draw share the stiffness of their organ kind.
function elementLean({ local, root, axis, params }: ElementInputs, length: N, supple: N): N {
  const t = local.y, u = params.z, rand = params.w;
  // The same quantities, seen later the further up the element: the bend climbs from root
  // to tip in about a fifth of a second, longer elements slower.
  const late = t.mul(min(float(0.9), length.div(sway.meanLength).mul(0.24).add(rand.mul(0.09))));
  const now = sway.time.sub(late);
  const w0 = float(Math.PI * 2 * 0.46).mul(sqrt(sway.meanLength.div(max(length, 0.01))));
  // The current: long waves through the water, felt at the root, so neighbours move together
  // and a gust can be seen crossing the coat.
  const current = vec3(0).toVar();
  for (let i = 0; i < 4; i++) {
    const wave = sway.current.element(i) as N;
    const { gain, lag } = rod(wave.w, w0);
    current.addAssign(normalize(wave.xyz).mul(sin(dot(wave.xyz, root).sub(wave.w.mul(now)).add(lag)).mul(gain)));
  }
  // Each element's own voice: two slow sines at its own rates, longer ones slower and wider.
  const rand2 = fract(rand.mul(91.7).add(0.31));
  const slow = sqrt(length.div(sway.meanLength));
  const r1 = float(0.7).add(rand.mul(0.6)).div(slow), r2 = float(1.1).add(rand2.mul(0.8)).div(slow);
  const own1 = rod(r1, w0), own2 = rod(r2, w0);
  const ownDir = normalize(vec3(sin(rand.mul(17.0)), cos(rand2.mul(23.0)), sin(rand.add(rand2).mul(11.0))));
  const voice = ownDir.mul(sin(now.mul(r1).add(rand.mul(6.28)).sub(own1.lag)).mul(own1.gain)
    .add(sin(now.mul(r2).add(rand2.mul(6.28)).sub(own2.lag)).mul(own2.gain).mul(0.6)))
    .mul(0.22).mul(pow(length.div(sway.meanLength), 1.2));
  // Mostly the shared current, so neighbours sway together; a little voice of their own.
  const eddy = current.mul(0.75).add(voice).mul(sway.currentAmp).mul(sway.response.x);
  // With angle k*u - w*t the transverse velocity is -w*A*cos(angle).
  // Lag in this convention adds phase, and drag opposes the root velocity.
  const frequency = sway.stroke.w;
  const spring = rod(frequency, w0);
  const whip = select(sway.lateral.greaterThan(.5), UP, SIDE).mul(cos(strokeAngle(u, late.mul(frequency).add(spring.lag))))
    .mul(sway.stroke.y.mul(strokeEnvelope(u)).mul(frequency).mul(spring.gain).mul(2.4).div(sway.bodyLength));
  const drag = sway.flow.add(vec3(root.z.negate(), 0, root.x).mul(sway.response.y)).mul(0.8);
  // A touch sends a ring outwards from where the finger landed, parting the coat as it passes.
  const away = root.sub(sway.tapPoint);
  const distance = away.length();
  const age = sway.tap.x.sub(late.mul(0.3));
  const ring = distance.sub(age.mul(sway.bodyLength).mul(0.9)).div(sway.bodyLength.mul(0.12));
  const ripple = exp(ring.mul(ring).negate()).mul(exp(age.div(0.7).negate())).mul(sway.tap.y);
  const touch = away.div(max(distance, 0.001)).mul(ripple).mul(1.6);

  // What the organ does of its own accord (ORGAN_MOTION), seen as late as the rest.
  const motion = attribute('iMotion', 'float') as N;
  const along = attribute('iAlong', 'vec2') as N;
  const B = sway.beatAxis.xyz;
  const radialOut = root.sub(B.mul(dot(root, B)));
  const cycles = beatCycles(now, along, rand);
  const stroke1 = beatShape(cycles, sway.beatAxis.w).mul(sway.beat.w);
  const isBeat = step(0.5, motion).mul(step(motion, 1.5));
  const isFlick = step(1.5, motion).mul(step(motion, 2.5));
  const isSurge = step(2.5, motion).mul(step(motion, 3.5));
  const isSway = step(3.5, motion).mul(step(motion, 4.5));
  const isWing = step(5.5, motion);
  const rowDir = perpTo(cross(B, radialOut), axis);
  const flickDir = perpTo(perpTo(B, axis).add(perpTo(radialOut, axis)), axis);
  // A cantilever in waves: the water goes to and fro, the tip lags the root (MOTION-MATH.md,
  // Keulegan-Carpenter and reconfiguration); now and then a sector curls in to feed and opens
  // again slowly, the curl running round the disc.
  const sea = vec3(sway.surge.x, 0, sway.surge.y).mul(sin(now.mul(sway.surge.w).add(rand.mul(0.4))).mul(sway.surge.z));
  const feedX = fract(now.div(sway.feed.x).sub(along.y.div(Math.PI * 2).mul(0.3)));
  const curl = smoothstep(0, 0.07, feedX).mul(float(1).sub(smoothstep(0.14, 0.6, feedX))).mul(sway.feed.y);
  const inward = perpTo(B.mul(0.6).sub(radialOut.div(max(radialOut.length(), 1e-4))), axis).mul(curl);
  const own = rowDir.mul(stroke1).mul(isBeat)
    .add(flickDir.mul(stroke1).mul(isFlick))
    .add(sea.add(inward).mul(isSurge))
    .add(perpTo(B, axis).mul(sin(cycles.mul(Math.PI * 2))).mul(sway.beat.w).mul(isSway))
    // A wing rows up and down and sweeps fore and aft at twice the rate (Clione's figure of eight).
    .add(B.mul(sin(cycles.mul(Math.PI * 2))).add(vec3(1, 0, 0).mul(sin(cycles.mul(Math.PI * 4)).mul(0.45))).mul(sway.beat.w).mul(isWing));
  const push: N = eddy.add(whip).add(drag).add(touch).add(own);
  // Only the part of the push across the element bends it; the rest would stretch it.
  // Supple organs give to the water far more than stiff ones.
  const across = push.sub(axis.mul(dot(push, axis))).mul(sway.flex).mul(supple.mul(1.4).add(0.4));
  // Soft limit: a strong push lays an element over, never through its neighbours.
  return across.div(across.length().div(0.85).add(1)).mul(length).mul(supple);
}

/**
 * Where a vertex of a coat element is now, and its normal, in creature space.
 * The element follows its root, then bends: the push it feels at height `t` is the push its
 * root felt a little earlier, so a wave travels from root to tip and long elements trail and
 * curl instead of tilting like sticks.
 */
export function elementPoint(input: ElementInputs): { position: N; normal: N; spine: N; offset: N; tangent: N } {
  const { local, localNormal, root, axis, centre, params } = input;
  const supple = float(1).sub(input.stiff ?? float(0));
  const free = input.free ?? float(1);
  // Drawn in, supple organs shorten to two fifths; rigid ones stay as they are.
  const radius = max(params.y, sway.pixel.mul(0.65)), u = params.z, rand = params.w;
  const breath = pulseShape(fract(sway.pulse.x.sub(u.mul(sway.pulse.z)).sub(0.06))).mul(sway.pulse.y);
  const contraction = sway.retract.mul(0.6).add(breath.mul(0.8));
  const length = params.x.mul(float(1).sub(contraction.mul(supple).mul(free)));
  const t = local.y;
  const rootNow = bodyPoint(root, u, centre, free);

  // Beads, drums and grains follow the body rigidly. Do not run the
  // current, spring and touch calculations only to multiply them by zero.
  const lean = vec3(0).toVar();
  If(supple.greaterThan(0), () => { lean.assign(elementLean(input, length, supple)); });
  const tangent = normalize(axis.mul(length).add(lean.mul(t.mul(float(2).sub(t)).mul(1.5))));

  // A frame around the rest axis to lay the cross-section in.
  const ref = select(abs(axis.y).lessThan(0.95), vec3(0, 1, 0), vec3(1, 0, 0));
  const b1 = normalize(cross(axis, ref));
  const b2 = cross(axis, b1);
  // No two elements alike: each swells and thins a little along its length (two slow waves)
  // and bows to one side, zero at root and tip, like grown things rather than turned ones.
  const phase = rand.mul(Math.PI * 2);
  // Grown, not stuck in: a fillet flares the root into the skin over about one radius.
  const fillet = exp(t.mul(length).div(radius.mul(0.8)).negate()).mul(0.6).mul(min(supple.mul(2.5), 1));
  // The swell fades over the last three radii, and rigid organs (beads, grains, drums) have
  // none: a ball, a bulb or a round end stays truly round (the waves ran across a bead or a
  // knob's ball as lumps that read as facets close up).
  const shaft = smoothstep(0, 3, float(1).sub(t).mul(length).div(radius)).mul(min(supple.mul(4), 1));
  const swell = float(1).add(sin(t.mul(5.3).add(phase)).mul(0.085).add(sin(t.mul(13.1).add(phase.mul(3))).mul(0.035)).mul(shaft)).add(fillet);
  const bow = b1.mul(cos(phase.mul(2))).add(b2.mul(sin(phase.mul(2)))).mul(length.mul(0.07).mul(sin(t.mul(Math.PI)))).mul(supple);
  const section = b1.mul(local.x).add(b2.mul(local.z)).mul(radius.mul(swell));
  // A rod held at its root: the bend grows as t^2 (3 - t) / 2, curving rather than tilting.
  // Long supple organs also undulate: a slow wave runs from root to tip, growing towards the
  // tip, so a tentacle snakes in the current instead of tilting like a stick.
  const longness = smoothstep(1.5, 5, length.div(sway.meanLength)).mul(supple);
  const snake = b1.mul(cos(rand.mul(9.1))).add(b2.mul(sin(rand.mul(9.1))))
    .mul(sin(t.mul(4.2).sub(sway.time.mul(0.9)).add(rand.mul(6.28))).mul(t).mul(length.mul(0.09)).mul(longness));
  const spine = rootNow.add(axis.mul(length.mul(t))).add(lean.mul(t.mul(t).mul(float(3).sub(t)).mul(0.5))).add(bow).add(snake);
  const normalRest = normalize(b1.mul(localNormal.x).add(b2.mul(localNormal.z)).add(axis.mul(localNormal.y.mul(radius).div(length))));
  const offset = turn(section, axis, tangent);
  return {
    position: spine.add(offset), spine, offset, tangent,
    normal: normalize(turn(normalRest, axis, tangent)),
  };
}
