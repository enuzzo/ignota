import { Vector3, Vector4 } from 'three/webgpu';
import { Fn, abs, atan, pow, cos, cross, dot, exp, float, fract, max, min, normalize, select, sin, smoothstep, sqrt, uniform, uniformArray, vec3 } from 'three/tsl';
import { fieldNode } from './field';
import type { N } from '../tsl';

/**
 * Deformation shared by every material of a creature: how the body moves (ambient field,
 * stroke of the gait, contraction pulse) and how each element of the coat bends from its
 * root to its tip. All of it runs in the vertex shader from a few uniforms that the
 * behaviour (behaviour.ts) drives, so the cost on the CPU does not grow with the coat.
 */
export const sway = {
  time: uniform(0),
  /** Amplitude of the ambient field, world units. */
  fieldAmp: uniform(0.1),
  /** Stroke: (phase in radians, amplitude in world units, waves along the body, unused). */
  stroke: uniform(new Vector4(0, 0.1, 1, 0)),
  /** Contraction: (clock in cycles, squeeze 0..1, lag from head to tail in cycles, unused). */
  pulse: uniform(new Vector4(0, 0, 0.5, 0)),
  /** Water moving past the body, creature space, world units per second. */
  flow: uniform(new Vector3()),
  /** Last touch: point in creature space, and (age in seconds, strength). */
  tapPoint: uniform(new Vector3(0, 99, 0)),
  tap: uniform(new Vector4(99, 0, 0, 0)),
  /** How loose the coat is (0 stiff, 1 limp), and the body length. */
  flex: uniform(0.6),
  bodyLength: uniform(4),
  /** World size of one pixel at the subject: nothing is drawn thinner than about a pixel. */
  pixel: uniform(0.005),
  /** The current: travelling waves through the water, (wave vector xyz, rate rad/s). */
  current: uniformArray([new Vector4(), new Vector4(), new Vector4(), new Vector4()], 'vec4'),
  /** Strength of the current, in element lengths, and the mean element length. */
  currentAmp: uniform(0.3),
  meanLength: uniform(0.6),
  /** How far a sessile animal has drawn in (0 open, 1 withdrawn): the flesh contracts and the
   * organs shorten. */
  retract: uniform(0),
};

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
const pulseShape = (x: N): N => smoothstep(0, 0.28, x).mul(float(1).sub(smoothstep(0.28, 0.8, x)));

/** Stroke angle at `u` along the body (0 head, 1 tail), optionally seen `delay` radians late. */
const strokeAngle = (u: N, delay: N = float(0)): N => u.mul(sway.stroke.z).mul(Math.PI * 2).sub(sway.stroke.x).add(delay);

/** The tail swings wider than the head. */
const strokeEnvelope = (u: N): N => float(0.22).add(u.mul(u).mul(0.78));

/**
 * Where a point of the body is now. `p`: rest position, `u`: place along the body,
 * `centre`: the point it contracts towards, `free`: 0 where the body is anchored (a foot, a
 * pebble: it neither strokes, drifts nor draws in), 1 free.
 */
export const bodyPoint = Fn(([p, u, centre, free]: N[]) => {
  const drift = fieldNode(p, sway.time).mul(sway.fieldAmp).mul(float(0.45).add(u.mul(0.55)));
  const angle = strokeAngle(u);
  const reach = sway.stroke.y.mul(strokeEnvelope(u));
  const stroke = SIDE.mul(sin(angle)).add(UP.mul(sin(angle.add(1.1)).mul(0.3))).mul(reach);
  const squeeze = pulseShape(fract(sway.pulse.x.sub(u.mul(sway.pulse.z)))).mul(sway.pulse.y).add(sway.retract.mul(0.16));
  return p.add(drift.add(stroke).add(p.sub(centre).mul(squeeze.negate())).mul(free));
});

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

/**
 * Where a vertex of a coat element is now, and its normal, in creature space.
 * The element follows its root, then bends: the push it feels at height `t` is the push its
 * root felt a little earlier, so a wave travels from root to tip and long elements trail and
 * curl instead of tilting like sticks.
 */
export function elementPoint(input: ElementInputs): { position: N; normal: N } {
  const { local, localNormal, root, axis, centre, params } = input;
  const supple = float(1).sub(input.stiff ?? float(0));
  const free = input.free ?? float(1);
  // Drawn in, supple organs shorten to two fifths; rigid ones stay as they are.
  const length = params.x.mul(float(1).sub(sway.retract.mul(0.6).mul(supple).mul(free))), radius = max(params.y, sway.pixel.mul(0.65)), u = params.z, rand = params.w;
  const t = local.y;
  const rootNow = bodyPoint(root, u, centre, free);

  // The same quantities, seen later the further up the element: the bend climbs from root
  // to tip in about a fifth of a second, longer elements slower.
  const late = t.mul(float(0.5).mul(length.div(sway.meanLength))).add(t.mul(rand.mul(0.2)));
  const now = sway.time.sub(late);
  const w0 = float(Math.PI * 2 * 0.46).mul(sqrt(sway.meanLength.div(max(length, 0.01))));
  // The current: long waves through the water, felt at the root, so neighbours move together
  // and a gust can be seen crossing the coat.
  const current = vec3(0).toVar();
  for (let i = 0; i < 4; i++) {
    const wave = sway.current.element(i) as N;
    const { gain, lag } = rod(wave.w, w0);
    current.addAssign(normalize(wave.xyz).mul(sin(dot(wave.xyz, root).sub(wave.w.mul(now)).sub(lag)).mul(gain)));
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
  const eddy = current.mul(0.75).add(voice).mul(sway.currentAmp);
  // The body's stroke whips the coat: elements swing against the motion of their root.
  const whip = SIDE.mul(cos(strokeAngle(u, late.mul(2.2)))).mul(sway.stroke.y.mul(strokeEnvelope(u)).mul(-4 / 3).div(sway.bodyLength));
  const drag = sway.flow.mul(-0.55);
  // A touch sends a ring outwards from where the finger landed, parting the coat as it passes.
  const away = root.sub(sway.tapPoint);
  const distance = away.length();
  const age = sway.tap.x.sub(late.mul(0.3));
  const ring = distance.sub(age.mul(sway.bodyLength).mul(0.9)).div(sway.bodyLength.mul(0.12));
  const ripple = exp(ring.mul(ring).negate()).mul(exp(age.div(0.7).negate())).mul(sway.tap.y);
  const touch = away.div(max(distance, 0.001)).mul(ripple).mul(1.6);

  const push: N = eddy.add(whip).add(drag).add(touch);
  // Only the part of the push across the element bends it; the rest would stretch it.
  // Supple organs give to the water far more than stiff ones.
  const across = push.sub(axis.mul(dot(push, axis))).mul(sway.flex).mul(supple.mul(1.4).add(0.4));
  // Soft limit: a strong push lays an element over, never through its neighbours.
  const lean = across.div(across.length().div(0.85).add(1)).mul(length).mul(supple);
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
  const swell = float(1).add(sin(t.mul(5.3).add(phase)).mul(0.085)).add(sin(t.mul(13.1).add(phase.mul(3))).mul(0.035)).add(fillet);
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
  return {
    position: spine.add(turn(section, axis, tangent)),
    normal: normalize(turn(normalRest, axis, tangent)),
  };
}
