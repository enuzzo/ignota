import type { Genome } from '../genome/genome';

const unit = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { const t = unit(x); return t * t * t * (10 + t * (-15 + 6 * t)); };

/** Length of a phrase, seconds on the local clock, and the strokes in it: (start, power). */
export const PHRASE = 26;
const STROKES: readonly (readonly [number, number])[] = [[3.2, 1], [6.1, 0.52], [17.4, 0.74]];

export interface Stroke {
  /** The mantle fills and the arms begin to gather. */
  intake: number;
  /** The mantle is closed. */
  squeeze: number;
  /** Push of the water leaving. */
  drive: number;
  /** Speed kept through the glide, arms trailing. */
  coast: number;
  /** The arms spread again and catch the water. */
  bloom: number;
}

/** One stroke, `age` seconds after its intake begins: fill 1.1 s, close 0.45 s, refill 1.9 s. */
function add(out: Stroke, age: number, power: number) {
  if (age <= 0 || age > 10) return;
  const close = unit((age - 1.05) / 0.45);
  out.intake += power * ease(age / 1.1) * (1 - ease(close));
  out.squeeze += power * ease(close) * (1 - ease((age - 1.5) / 1.9));
  // Normalized derivative of the closing mantle: no thrust on the refill.
  out.drive += power * 16 * (close * (1 - close)) ** 2;
  // Added mass delays the peak of the speed; the water then takes it back slowly.
  out.coast += power * ease((age - 1.12) / 0.62) * (1 - ease((age - 2) / 3.4));
  out.bloom += power * ease((age - 3.5) / 1.9) * (1 - ease((age - 5.6) / 4));
}

/**
 * A phrase of jet swimming, not a metronome: a strong stroke and a softer one after it, a long
 * glide, an unfurling, seconds of hovering on the fins, a single stroke. Closed form, every
 * output smooth and zero at the seams, so any part of the body can sample it later than another.
 * Refill longer than contraction, jets a small share of the time: docs/AQUARIUM-CEPHALOPODS.md.
 * `fright`: seconds since a touch, which adds a stroke of its own with hardly any intake.
 */
export function jet(t: number, fright = 99): Stroke {
  const at = t - PHRASE * Math.floor(t / PHRASE);
  const out: Stroke = { intake: 0, squeeze: 0, drive: 0, coast: 0, bloom: 0 };
  for (const [start, power] of STROKES) add(out, at - start, power);
  if (fright < 10) add(out, fright + 0.8 * unit(fright / 0.25), 0.9);
  // Strokes that overlap saturate instead of adding up.
  out.coast = Math.tanh(out.coast * 1.25) / 0.85;
  out.squeeze = Math.min(1, out.squeeze);
  out.intake = Math.min(1, out.intake);
  return out;
}

// The posed skin and its motion through the water must agree even when the
// operator slows time. The drift in cadence prevents a metronomic sequence.
export function jetTime(seconds: number, move: Genome['move']) {
  const phase = ((move.field % 65536) * Math.PI) / 32768;
  return seconds * (0.74 + 0.4 * move.rate) + 0.47 * Math.sin(phase + seconds * 0.27);
}
