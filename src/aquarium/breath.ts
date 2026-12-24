import type { N } from '../tsl';
import { attribute, sin, vec2 } from 'three/tsl';

// What a skin and its mesh both need to know of the beat of the animal.
export interface Pulse { phase: N; breath: N; batch: boolean; tetra: boolean }

// A fish breathes with two pumps, one behind the other. The mouth takes the water in and the
// gill cover, still filling, opens a moment later. In radians of the breath.
const behind = 0.7;

// x how far the mouth is open, y how far the gill cover stands off, from 0 to 1.
export function ventilation({ phase, breath, tetra }: Pulse): N {
  const beat: N = tetra ? breath.x.add(phase.w.mul(0.06)).add((attribute('fishCentre', 'vec4') as N).w.mul(54)) : breath.x;
  return sin(vec2(beat, beat.sub(behind))).mul(0.5).add(0.5);
}
