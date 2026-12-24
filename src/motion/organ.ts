import { exp, float, fract, mix, select, sin, smoothstep } from 'three/tsl';
import type { N } from '../tsl';
import { sway } from './sway';

/**
 * What an organ does by itself, on top of the animal's own movement: a share (about -1..1) of the
 * vector its vertices carry in `flex.xyz`. `flex.w` says which way of moving it is.
 *
 * Below JET, a phase: the slow swing of a tentacle or a polyp.
 * From JET on, a swimming bell of a siphonophore (docs/library/soft-bodies.md): it shuts quickly, fills
 * slowly, then waits. What is above JET is its turn, in beats: bells of a colony that cruises fire one after
 * the other from the tip, so the colony glides; startled, they fire together and it darts.
 */
export const JET = 1000;

/** One beat: shut within a fifth of it, full again at two thirds, then rest. */
const beat = (x: N): N => { const q = fract(x) as N; return smoothstep(0, 0.2, q).mul(float(1).sub(smoothstep(0.24, 0.68, q))) as N; };

export function organ(w: N, clock: N): N {
  const now = clock.add(w) as N, swing = sin(now).mul(0.85).add(sin(now.mul(0.53).add(1.7)).mul(0.25)) as N;
  const turn = w.sub(JET) as N, since = sway.tap.x as N;
  // Some push harder than others, and that changes too.
  const cruise = beat(clock.mul(0.45).sub(turn).add(64)).mul(sin(clock.mul(0.21).add(turn.mul(9))).mul(0.2).add(0.72)) as N;
  const startled = (t: N): N => mix(cruise, beat(t.div(0.7)).mul(exp(t.mul(-0.3))).mul(1.15), float(1).sub(smoothstep(1.9, 2.8, t))) as N;
  // A new touch takes over from what the bell was doing, be it the answer to the last one.
  return select(w.lessThan(JET - 1), swing, mix(startled(since.add(sway.tap.z)), startled(since), smoothstep(0, 0.12, since))) as N;
}
