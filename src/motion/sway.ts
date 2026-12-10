import { Vector3, Vector4 } from 'three/webgpu';
import { Fn, abs, cos, cross, dot, exp, float, fract, max, normalize, select, sin, smoothstep, uniform, vec3 } from 'three/tsl';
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
 * `centre`: the spine point it is built around (for the contraction).
 */
export const bodyPoint = Fn(([p, u, centre]: N[]) => {
  const drift = fieldNode(p, sway.time).mul(sway.fieldAmp).mul(float(0.45).add(u.mul(0.55)));
  const angle = strokeAngle(u);
  const reach = sway.stroke.y.mul(strokeEnvelope(u));
  const stroke = SIDE.mul(sin(angle)).add(UP.mul(sin(angle.add(1.1)).mul(0.3))).mul(reach);
  const squeeze = pulseShape(fract(sway.pulse.x.sub(u.mul(sway.pulse.z)))).mul(sway.pulse.y);
  return p.add(drift).add(stroke).add(p.sub(centre).mul(squeeze.negate()));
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
}

/**
 * Where a vertex of a coat element is now, and its normal, in creature space.
 * The element follows its root, then bends: the push it feels at height `t` is the push its
 * root felt a little earlier, so a wave travels from root to tip and long elements trail and
 * curl instead of tilting like sticks.
 */
export function elementPoint(input: ElementInputs): { position: N; normal: N } {
  const { local, localNormal, root, axis, centre, params } = input;
  const length = params.x, radius = max(params.y, sway.pixel.mul(0.65)), u = params.z, rand = params.w;
  const t = local.y;
  const rootNow = bodyPoint(root, u, centre);

  // The same quantities, seen later the further up the element.
  const late = t.mul(float(0.5).add(rand.mul(0.3)));
  const eddy = fieldNode(root.mul(2.1).add(rand.mul(19)), sway.time.sub(late).mul(1.6)).mul(0.5);
  // The body's stroke whips the coat: elements swing against the motion of their root.
  const whip = SIDE.mul(cos(strokeAngle(u, late.mul(2.2)))).mul(sway.stroke.y.mul(strokeEnvelope(u)).mul(-4).div(sway.bodyLength));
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
  const across = push.sub(axis.mul(dot(push, axis))).mul(sway.flex);
  const lean = across.mul(length);
  const tangent = normalize(axis.mul(length).add(lean.mul(t.mul(2))));

  // A frame around the rest axis to lay the cross-section in.
  const ref = select(abs(axis.y).lessThan(0.95), vec3(0, 1, 0), vec3(1, 0, 0));
  const b1 = normalize(cross(axis, ref));
  const b2 = cross(axis, b1);
  // No two elements alike: each swells and thins a little along its length (two slow waves)
  // and bows to one side, zero at root and tip, like grown things rather than turned ones.
  const phase = rand.mul(Math.PI * 2);
  const swell = float(1).add(sin(t.mul(5.3).add(phase)).mul(0.085)).add(sin(t.mul(13.1).add(phase.mul(3))).mul(0.035));
  const bow = b1.mul(cos(phase.mul(2))).add(b2.mul(sin(phase.mul(2)))).mul(length.mul(0.07).mul(sin(t.mul(Math.PI))));
  const section = b1.mul(local.x).add(b2.mul(local.z)).mul(radius.mul(swell));
  const spine = rootNow.add(axis.mul(length.mul(t))).add(lean.mul(t.mul(t))).add(bow);
  const normalRest = normalize(b1.mul(localNormal.x).add(b2.mul(localNormal.z)).add(axis.mul(localNormal.y.mul(radius).div(length))));
  return {
    position: spine.add(turn(section, axis, tangent)),
    normal: normalize(turn(normalRest, axis, tangent)),
  };
}
