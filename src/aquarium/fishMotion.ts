import { Vector2, Vector4 } from 'three/webgpu';
import type { MoveGene } from '../genome/genome';

const { sin, exp, min, max, PI } = Math;
const tau = PI * 2;

// Integrate frequency instead of multiplying a changing speed by world
// time. A coast can fade the wave but never resets its angle or side.
export class SwimClock {
  amplitude = .54;
  frequency = 1.18;
  constructor(public phase: number) {}

  advance(dt: number, speed: number, drive: number, turn: number, tempo: number) {
    const cruising = 1 - exp(-max(0, speed) * .93);
    const frequency = tempo * (.56 + 1.07 * cruising + .47 * drive + .16 * turn);
    const next = this.frequency + (frequency - this.frequency) * (1 - exp(-dt * 5));
    this.phase = (this.phase + dt * PI * (next + this.frequency)) % tau;
    this.frequency = next;
    const energy = min(1, .045 + .74 * cruising + .38 * drive);
    this.amplitude += (energy * (1 - .46 * turn) - this.amplitude) * (1 - exp(-dt * 6));
  }

  // Direct control for a fish whose thrust is computed from its own tail.
  // Strokes start faster than they fade, and fade without a straight reset.
  stroke(dt: number, frequency: number, amplitude: number) {
    const next = this.frequency + (frequency - this.frequency) * (1 - exp(-dt * 9));
    this.phase = (this.phase + dt * PI * (next + this.frequency)) % tau;
    this.frequency = next;
    this.amplitude += (amplitude - this.amplitude) * (1 - exp(-dt * (amplitude > this.amplitude ? 13 : 5)));
  }
}

// The six larger reef fish use individual uniforms with the same
// components as the per-instance attributes of the small swimmers.
export function fishMotion(move: MoveGene) {
  const clock = new SwimClock(move.field % tau);
  const phase = new Vector4(clock.phase, .7, 0, move.field % 19);
  const motion = new Vector2(clock.amplitude, 0);
  const breath = new Vector4(move.field % 6, 0, 0, 0);
  let last = 0;
  function beat(dt: number, effort: number, turn: number, lengthsPerSecond = effort) {
    const steering = max(-1, min(1, turn));
    phase.z += (steering - phase.z) * (1 - exp(-dt * 9));
    motion.y += (phase.z - motion.y) * (1 - exp(-dt * 7));
    const bank = Math.abs(phase.z);
    clock.advance(dt, lengthsPerSecond, effort, bank, .72 + move.vigor * .22);
    phase.x = clock.phase;
    motion.x = clock.amplitude;
    phase.y += (min(1, .93 - .53 * effort + .34 * bank) - phase.y) * (1 - exp(-dt * 8));
    const scull = 6.1 + move.rate * 4 + 1.7 * effort + 4.2 * bank;
    phase.w = (phase.w + dt * scull) % (100 * tau);
    // Fins spread while the fish slows or banks, and fold as it speeds up.
    const slowing = max(0, last - lengthsPerSecond) / max(dt, .001);
    last = lengthsPerSecond;
    const open = min(1, slowing * .55 + .7 * bank + .3 * exp(-lengthsPerSecond * 3));
    breath.w += (open - breath.w) * (1 - exp(-dt * (open > breath.w ? 12 : 4)));
    breath.x += dt * (4.7 + move.rate * 2 + effort * .64);
    breath.y = .089 * Math.tanh(sin(breath.x * .32) * 4) + phase.z * .082;
    breath.z = .072 * sin(breath.x * .39);
  }
  beat(0, .5, 0);
  return { phase, motion, breath, beat };
}
