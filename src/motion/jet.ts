import type { Genome } from '../genome/genome';

const unit = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x * x * x * (10 + x * (-15 + 6 * x));

/**
 * Seconds on a local clock. Sample it again a little earlier for a travelling
 * fold. A pair of strokes, two solitary jets and an interval of fin swimming.
 * The outputs meet at zero with zero slope, including on a rewind.
 */
export function jet(t: number) {
  const at = t - 17 * Math.floor(t / 17);
  const start = at < 2.25 ? 0 : at < 6.4 ? 2.25 : at < 10.8 ? 6.4 : 10.8;
  const power = start === 0 ? 0.82 : start === 2.25 ? 0.56 : start === 6.4 ? 1 : 0.71;
  const elapsed = at - start;
  const duration = 0.58 - 0.24 * power;
  const closing = unit((elapsed - 0.19) / duration);
  const refill = unit((elapsed - 0.19 - duration) / 1.19);
  // A brief intake primes a closing mantle. The animal remains fully relaxed
  // in the long quiet interval, without borrowing the next stroke's envelope.
  const intake = power * ease(unit(elapsed / 0.19)) * (1 - ease(closing));
  const squeeze = power * ease(closing) * (1 - ease(refill));
  // Normalized derivative of the contracting mantle, with no thrust on refill.
  const drive = power * 16 * (closing * (1 - closing)) ** 2;
  // A little added mass delays the speed peak. Lose speed early in the
  // refill, then coast back to the fin swimming speed without a hard stop.
  const coastAge = unit((elapsed - 0.26 - duration) / 1.46);
  const coast = (power * ease(unit((elapsed - 0.22) / (duration + 0.04))) * (1 - ease(coastAge))) / (1 + 5 * coastAge * coastAge);
  return { intake, squeeze, drive, coast };
}

// The posed skin and its motion through the water must agree even when the
// operator slows time. The drift in cadence prevents a metronomic sequence.
export function jetTime(seconds: number, move: Genome['move']) {
  const phase = ((move.field % 65536) * Math.PI) / 32768;
  return seconds * (0.62 + 0.77 * move.rate) + 0.47 * Math.sin(phase + seconds * 0.27);
}
