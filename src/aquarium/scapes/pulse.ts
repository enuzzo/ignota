import { float, mix, smoothstep, vec2 } from 'three/tsl';
import type { N } from '../../tsl';
import { lamp, seconds } from '../light';
import { grain } from '../nature/daylight';

/** Light that runs through a living floor in rings, away from one place, as a thought through a skin. */
export interface Pulse {
  /** Where every ring is born. */
  from: [number, number];
  /** Decimetres between two rings, and how fast they go. */
  length: number;
  speed: number;
  /** What is left between two rings, 0 to 1. */
  rest?: number;
  /** How narrow a ring is: 1 is a swell, 8 a thread. */
  edge?: number;
}

/** What living light gains when the lamp goes down: `day` of it at noon, more than all of it under the moon. */
export const dusk = (day: number): N => mix(float(1.5), day, smoothstep(0.16, 0.8, (lamp as N).g));

/** 0 to 1 at a place of the floor. The ring is never a circle: the ground bends it. */
export function ring(at: N, { from, length, speed, rest = 0.2, edge = 4 }: Pulse): N {
  const bend = grain(at.mul(0.045)).level(0).g.sub(0.5).mul(3.2).add(grain(at.mul(0.17)).level(0).g.sub(0.5).mul(0.7));
  const d = at.sub(vec2(...from)).length().add(bend);
  return d.sub((seconds as N).mul(speed)).mul((2 * Math.PI) / length).sin().mul(0.5).add(0.5).pow(edge).mul(1 - rest).add(rest);
}
