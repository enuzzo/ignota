import type { Vector3 } from 'three/webgpu';
import { abs, cos, dot, exp, float, floor, fract, max, min, mix, pow, select, sin, smoothstep, sqrt, vec3 } from 'three/tsl';
import type { N } from '../tsl';

/**
 * An animal that lives in a tube and shoots into it at a touch (docs/library/soft-bodies.md).
 *
 * Giant fibres run the length of a tube worm, so the whole crown goes at once, in about a sixth of a
 * second: the radioles, which bend but do not shorten, close like an umbrella and slide down the bore.
 * It comes back as slowly as it left fast. First the closed brush looks out, then it opens. How long
 * each one stays in is its own habit, not the colony's: bold ones are out while shy ones still hide.
 *
 * All of it follows from the seconds since the touch, so it needs no state of its own. A vertex of the
 * crown carries the mouth of its tube in `centre`, and in `u` a number below -0.5 that packs the rest.
 */
export interface Den {
  /** The middle of the tube's mouth, and the way out. */
  at: Vector3; dir: Vector3;
  /** Radius the bundle must pass through. */
  bore: number;
  /** How far the crown stands out of the mouth: that far it slides (a polyp: eight times as far as it sinks). */
  deep: number;
  /** The cork that shuts the door: it comes down last and keeps its breadth. */
  lid?: boolean;
}

const TAU = Math.PI * 2, STAY = 2.2, SPREAD = 6;
const level = (x: number) => Math.min(Math.max(x, 0), 15);

/** Way out (8 bits round, 7 up), bore and depth (4 each, by octave), and the lid, in 24 bits: what a float holds exactly. Above 1000, where no place along a body is. */
export const DEN = 1000;
export function denCode({ dir, bore, deep, lid }: Den): number {
  const l = dir.length() || 1, round = Math.round((((Math.atan2(dir.z, dir.x) / TAU) % 1) + 1) * 256) % 256, up = Math.round((dir.y / l * 0.5 + 0.5) * 127);
  const wide = Math.max(1, level(Math.round(4 * Math.log2(bore / 0.02)))), far = level(Math.ceil(3 * Math.log2(Math.max(deep / bore, 1))));
  return 1 + (round + 256 * (up + 128 * (wide + 16 * (far + 16 * (lid ? 1 : 0)))));
}

/** How far in: (slid down, folded), 0..1, `t` seconds after a touch, for one that stays `stay` seconds. */
const shut = (t: N, stay: N): { slid: N; closed: N } => {
  const go = smoothstep(0, 0.16, t) as N;
  return { slid: go.mul(float(1).sub(smoothstep(stay, stay.add(2.4), t))) as N, closed: go.mul(float(1).sub(smoothstep(stay.add(1.5), stay.add(5), t))) as N };
};

/**
 * About how far in the animal of a den still is, `t` seconds after a touch. The shader knows two touches: at a third,
 * the older one is kept if it holds the animal more shut than the newer, or it would spring open for a frame. While that
 * one still holds, it counts as just gone in. Returns the age to remember.
 */
export function heldBy(tube: boolean, newer: number, older: number): number {
  const done = tube ? 0.5 : 1.6, open = tube ? 4.6 : 7.2;
  const ease = (a: number, b: number, t: number) => { const x = Math.min(Math.max((t - a) / (b - a), 0), 1); return x * x * (3 - 2 * x); };
  const held = (t: number) => ease(0, done, t) * (1 - ease(STAY, open, t));
  return held(older) <= held(newer) ? newer : older < STAY ? Math.min(older, done) : older;
}

interface Nest { d: N; lid: N; bore: N; deep: N; own: N; late: N; stay: N }
/** Unpacks `denCode`, with the habits of the animal that lives there. */
function nest(u: N, mouth: N, finger: N): Nest {
  const code = u.sub(1) as N, digit = (from: number, many: number): N => { const q = floor(code.div(from)) as N; return q.sub(floor(q.div(many)).mul(many)) as N; };
  const y = digit(256, 128).div(127).mul(2).sub(1) as N, r = sqrt(max(float(1).sub(y.mul(y)), 0)) as N, a = digit(1, 256).mul(TAU / 256) as N;
  const east = cos(a).mul(r) as N, south = sin(a).mul(r) as N, d = vec3(east, y, south).toVar() as N, lid = digit(1 << 23, 2) as N;
  const bore = pow(2, digit(1 << 15, 16).div(4)).mul(0.02).toVar() as N, deep = pow(2, digit(1 << 19, 16).div(3)).mul(bore) as N;
  // Those under the finger feel it first; each has its own nerve.
  const own = fract(dot(mouth, vec3(7.13, 3.71, 5.37)) as N) as N, late = mouth.sub(finger).length().min(4).mul(0.05).add(own.mul(0.07)).add(lid.mul(0.06)) as N;
  return { d, lid, bore, deep, own, late, stay: own.mul(own).mul(SPREAD).add(STAY) as N };
}

/** How often a worm in a tank goes in by itself, seconds: each tube has its own, from here to twice as long. */
const WHIM = 80;
/**
 * Where a point of a crown is. `tap`: seconds since the last touch, and since the one before it at that moment (in z).
 * In a tank (`alone` above 0) nobody taps: now and then each worm goes in for a reason of its own, by the tank's `clock`,
 * and the spring of the tank says how far it is `drawn` in: the crown folds over a mouthful (up to 0.5), and goes in at a finger.
 */
export function denPoint(p: N, u: N, mouth: N, tap: N, finger: N, alone: N, clock: N, drawn: N): N {
  const { d, lid, bore, deep, own, late, stay } = nest(u, mouth, finger), every = own.add(1).mul(WHIM) as N;
  const since = select(alone.greaterThan(0), fract(clock.div(every).add(own.mul(17.3))).mul(every), tap.x).sub(late) as N;
  const now = shut(since, stay), before = shut(tap.x.add(tap.z).sub(late), stay), held = alone.mul(drawn) as N;
  const slid = max(max(now.slid, before.slid.mul(float(1).sub(alone))), smoothstep(own.mul(0.12).add(0.58), own.mul(0.12).add(0.86), held)).toVar() as N;
  const closed = max(max(now.closed, before.closed.mul(float(1).sub(alone))), max(smoothstep(0.1, 1.1, held), smoothstep(0.5, 0.68, held))).toVar() as N;
  const v = p.sub(mouth).toVar() as N, h = dot(v, d).toVar() as N, out = v.sub(d.mul(h)).toVar() as N, wide = max(out.length(), 1e-5).toVar() as N;
  // Closed, the radioles lie side by side in the bore; a lid fits the door.
  const tight = select(lid.greaterThan(0.5), min(wide, bore.mul(0.96)), bore.mul(0.62).mul(wide).div(wide.add(bore.mul(0.7)))) as N;
  const w = mix(wide, tight, closed).toVar() as N;
  // They keep their length: what they give up in breadth they gain in height.
  const tall = mix(h, sqrt(max(dot(v, v).sub(w.mul(w)), 0)), closed.mul(float(1).sub(lid))) as N;
  const low = tall.sub(slid.mul(deep)).toVar() as N, room = bore.mul(2.4) as N;
  // Below the door the bundle crowds together: a tube winds, and nothing may look out of its side.
  const inside = select(low.lessThan(0), exp(abs(low).div(room).negate()).sub(1).mul(room), low) as N;
  return mouth.add(d.mul(mix(low, inside, smoothstep(0, 0.12, slid)))).add(out.div(wide).mul(w)) as N;
}

/**
 * Where a point of an anemone is. It has no tube: touched, the muscles along the column pull the disc
 * down, the tentacles empty and bend in over the mouth, and the ring muscle draws the top of the column
 * shut around them. It opens again in its own time, the column first, the tentacles last to fill.
 * `mouth` is the middle of the disc; what is below it moves the less the nearer the foot. In a tank each animal
 * has a spring of its own that says how far it is `drawn` in (0..1); on the stage that is below 0 and the touch says it.
 */
export function polypPoint(p: N, u: N, mouth: N, tap: N, finger: N, drawn: N): N {
  // A polyp sinks by less than its own breadth: `deep` is written eight times over, to stay within the code.
  const { d, bore, deep: eight, own, late, stay } = nest(u, mouth, finger), deep = eight.div(8) as N;
  const at = (t: N): N => smoothstep(0, own.mul(0.35).add(0.45), t).mul(float(1).sub(smoothstep(stay, stay.add(own.mul(3)).add(5), t))) as N;
  // A light touch far off only makes it flinch.
  const much = float(1).sub(smoothstep(0.6, 3.5, mouth.sub(finger).length()).mul(0.45)) as N;
  const touched = max(at(tap.x.sub(late.mul(3))), at(tap.x.add(tap.z).sub(late.mul(3)))) as N;
  const closed = select(drawn.lessThan(0), touched, drawn.clamp(0, 1)).mul(much).toVar() as N;
  const v = p.sub(mouth).toVar() as N, h = dot(v, d).toVar() as N, out = v.sub(d.mul(h)).toVar() as N, wide = max(out.length(), 1e-5).toVar() as N;
  const share = closed.mul(smoothstep(deep.mul(-3), 0, h)).toVar() as N;
  const w = mix(wide, wide.div(wide.div(bore).add(1)), share) as N;
  // Emptied, a tentacle is less than half as long.
  const low = mix(h, max(h, 0).mul(0.42).add(min(h, 0)), closed).sub(share.mul(deep)) as N;
  return mouth.add(d.mul(low)).add(out.div(wide).mul(w)) as N;
}
