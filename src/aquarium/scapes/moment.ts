import { float, smoothstep, vec2 } from 'three/tsl';
import type { N } from '../../tsl';
import { seconds } from '../light';
import { grain } from '../nature/daylight';

/** The slow thing that happens in a tank to whoever stays: a front that leaves one place and crosses the floor. */
export interface Moment {
  from: [number, number];
  /** Seconds from one to the next, and when the first one starts. */
  every: number;
  first?: number;
  /** Decimetres a second. */
  speed: number;
  /** Decimetres of floor that answer at the same time. */
  wide?: number;
  gain?: number;
  /** The front starts on a circle this wide and closes on its middle. */
  inward?: number;
  /** How open a flower is while it waits, 0 to 1. */
  rest?: number;
  /** Seconds that what has opened stays open. */
  stay?: number;
  /** Share of its light that shows at noon, where it is more than the share of the light that is always there. */
  day?: number;
  /** In pale water light adds nothing to white: there the flesh flushes with its colour as the front goes by, 0 to 1. */
  flush?: number;
  /** The colour of the front, where the light of the flesh itself is too near the colour of the water. */
  tint?: [number, number, number];
}

/** Seconds since the last one started. Before the first it is a whole period old. */
export const since = ({ every, first = 22 }: Moment): N => (seconds as N).add(every - first).mod(every);
/** Seconds since it passed a place; negative when it has yet to come. */
const passed = (at: N, m: Moment): N => {
  const bend = grain(at.mul(0.06)).level(0).g.sub(0.5).mul(2.4).add(grain(at.mul(0.23)).level(0).r.sub(0.5).mul(0.6));
  const d = at.sub(vec2(...m.from)).length();
  return since(m).sub((m.inward ? float(m.inward).sub(d) : d).add(bend).max(0).div(m.speed));
};
/** 0 to 1 as it goes by: quick to come, slow to leave. */
export function visit(at: N, m: Moment): N {
  const t = passed(at, m), wide = (m.wide ?? 0.9) / m.speed;
  return smoothstep(0, wide * 0.4, t).mul(t.max(0).div(-wide).exp());
}
/** 0 to 1 for flowers that open when it reaches them. */
export function opened(at: N, m: Moment): N {
  const t = passed(at, m), stay = m.stay ?? m.every * 0.45, rest = m.rest ?? 0.4;
  return float(rest).add(smoothstep(0, 5, t).mul(smoothstep(stay, stay + 14, t).oneMinus()).mul(1 - rest));
}

/** The same front for the animals, which are few and are asked one by one. */
export function passes(distance: number, m: Moment) {
  const every = m.every, t = ((seconds.value + every - (m.first ?? 22)) % every) - (m.inward ? Math.max(0, m.inward - distance) : distance) / m.speed, wide = (m.wide ?? 0.9) / m.speed + 1.5, rise = Math.min(1, Math.max(0, t / (wide * 0.6)));
  return rise * rise * (3 - 2 * rise) * Math.exp(-Math.max(0, t) / wide);
}
