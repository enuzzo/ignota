import { cos, cross, exp, float, normalize, sin, smoothstep, vec3 } from 'three/tsl';
import type { N } from '../tsl';
import { sway } from './sway';

/**
 * How a thin sheet moves in water. Two waves share one clock: the pleats, which travel tailward,
 * and a long billow at half their pace that lifts several pleats together. Both reach the free
 * edge later than the root, so the root leads and the margin follows, and both grow from nothing
 * at the root (`fold.x` carries that growth). Points move only along S, across the strip's plane,
 * so a sheet cannot pass through itself (frill.ts).
 *
 * `fold` = (amplitude, phase along the sheet, amplitude times phase rate, slope towards the edge),
 * `v` = 0 at the root, 1 at the free edge. Returns the offset and the normal.
 */
const LAG = 1.25, LONG = 0.37, BILLOW = 1.15, REST = 0.78;
export function veilFold(fold: N, v: N, S: N, T: N): { offset: N; normal: N } {
  const clock = (sway.stroke.x as N).mul(sway.finRatio), late = v.mul(LAG);
  const pleat = fold.y.sub(clock).add(late).add(sin(sway.time.mul(0.31).add(fold.y.mul(0.37))).mul(0.12));
  const swell = fold.y.mul(LONG).sub(clock.mul(0.5)).add(late.mul(0.8));
  const lift = sin(pleat).mul(REST).add(sin(swell).mul(BILLOW)), offset = fold.x.mul(lift);
  const alongSlope = fold.z.mul(cos(pleat).mul(REST).add(cos(swell).mul(BILLOW * LONG)));
  // Amplitude grows as v^1.5 over the width: A / width = slope * v / 1.5.
  const edgeSlope = fold.w.mul(lift).add(fold.w.mul(v).mul(LAG / 1.5).mul(cos(pleat).mul(REST).add(cos(swell).mul(BILLOW * 0.8))));
  return { offset: S.mul(offset), normal: normalize(S.sub(T.mul(alongSlope)).sub(cross(S, T).mul(edgeSlope))) };
}

/**
 * The fan of a veiled animal, as a move away from its axis: `arm` is the point from its own
 * centre, `u` its place from head (0) to tips (1). Each veil in turn folds towards the axis and
 * opens again, the turn passing round the body, while a long wave runs down to the tips. In the
 * glide after a jet (`hold` 0..1) the fan lies still.
 */
export function fanMotion(arm: N, azimuth: N, u: N, hold: N): N {
  const free = smoothstep(0.46, 1, u), still = float(1).sub(hold.mul(0.8));
  const time = sway.time as N;
  const turn = azimuth.sub(time.mul(0.74)).add(sin(time.mul(0.19)).mul(1.1));
  const gather = sin(turn).mul(0.5).add(0.5).pow(2).mul(0.34).sub(0.09);
  const wave = sin(u.mul(7.5).sub(time.mul(1.35)).add(azimuth.mul(2))).mul(0.11);
  return arm.mul(vec3(0.16, 1, 1)).mul(gather.negate().add(wave).mul(free).mul(still));
}

/** Light answering a touch at `p`: a front that runs out from the finger, then a soft afterglow. */
export function touchLight(p: N): N {
  const age = sway.tap.x as N, away = p.sub(sway.tapPoint).length().div(sway.bodyLength);
  const front = away.sub(age.mul(0.42));
  return exp(front.div(0.06).pow(2).negate()).mul(exp(age.mul(-0.55)))
    .add(smoothstep(0, -0.14, front).mul(exp(age.mul(-0.45))).mul(0.16)).mul(sway.veil.w);
}
