import { Vector4 } from 'three/webgpu';
import type { MoveGene } from '../genome/genome';

export const segments = 32;
const { sin, cos, exp, min, max, sqrt, PI } = Math;
const tau = PI * 2;

// Peak-to-peak envelope in body lengths. See docs/AQUARIUM-SWIMMING.md
// for the pooled steady-swimming fit and the separate turning model.
const envelope = Float64Array.from({ length: segments + 1 }, (_, i) => {
  const u = i / segments;
  return 0.05 - 0.13 * u + 0.28 * u * u;
});

// The forebody translates as one piece. Blend into the pooled wave
// downstream of the operculum so the eye and snout never snake apart.
const freedom = Float64Array.from({ length: segments + 1 }, (_, i) => {
  const t = min(1, max(0, (i / segments - 0.22) / 0.39));
  return t * t * (3 - 2 * t);
});
const arc = Float64Array.from({ length: segments + 1 }, (_, i) => {
  const aft = (i - 0.5) / segments - 0.25;
  return 1.86 * (0.5 * (aft + sqrt(aft * aft + 0.006)) - 0.13);
});

export function fishMotion(move: MoveGene) {
  const knots = Array.from({ length: segments + 1 }, () => new Vector4());
  const phase = new Vector4(move.field % 23, 0.08, 0, move.field % 19);
  const breath = new Vector4(move.field % 6, 0, 0, 0);
  const wavelength = 1.14 - (move.waves - 0.6) * 0.325;
  const stride = tau / wavelength;
  const strouhal = 0.27 + 0.065 * (move.vigor - 0.35);
  const bend = new Float64Array(4);
  let speed = 0.61,
    excursion = 0.7;
  function beat(dt: number, effort: number, turn: number, lengthsPerSecond = effort) {
    // Translation is measured by the navigator. Keep the tail in phase
    // when the animal accelerates, and fade the wave as it coasts.
    speed += (lengthsPerSecond - speed) * (1 - exp(-dt * 5.6));
    const frequency = min(3.5, max(0.58, (speed * strouhal) / 0.2));
    const coast = min(1, max(0, (effort - 0.09) * 6));
    const steering = max(-1, min(1, turn));
    const target = min(1, (speed * strouhal) / (frequency * 0.2)) * coast * coast * (3 - 2 * coast) * (1 - 0.68 * Math.abs(steering));
    excursion += (target - excursion) * (1 - exp(-dt * 9));
    phase.x = (phase.x + dt * tau * frequency) % tau;
    phase.y = excursion;
    phase.z += (steering - phase.z) * (1 - exp(-dt * 9));
    // Continue sculling through a hover. Pectoral timing is independent
    // of the axial oscillator, including when that wave has gone quiet.
    const scull = 6.1 + move.rate * 4 + 1.7 * effort + 4.2 * Math.abs(phase.z);
    phase.w = (phase.w + dt * scull) % (50 * tau);
    breath.x += dt * (4.7 + move.rate * 2 + effort * 0.64);
    breath.y = 0.089 * Math.tanh(sin(breath.x * 0.32) * 4) + phase.z * 0.082;
    breath.z = 0.072 * sin(breath.x * 0.39);
    breath.w = stride;

    // A travelling curvature pulse. Four successive low-pass stages
    // delay the turn in the peduncle relative to the skull.
    for (let i = 0; i < 4; i++) bend[i] += ((i ? bend[i - 1] : steering) - bend[i]) * (1 - exp(-dt * 14));
    const head = 0.005 * excursion * sin(0.115 * stride - phase.x);
    let x = 0,
      z = 0,
      previous = head,
      midline = 0;
    for (let i = 1; i <= segments; i++) {
      const u = i / segments;
      const wave = 0.5 * excursion * envelope[i] * sin(u * stride - phase.x);
      const displacement = head + (wave - head) * freedom[i];
      if (i === segments / 2) midline = displacement;
      const lateral = (displacement - previous) * segments;
      previous = displacement;
      const axial = sqrt(max(0, 1 - lateral * lateral));
      const local = (u - 0.5 / segments) * 3;
      const index = Math.floor(local);
      const gain = bend[index] + (bend[index + 1] - bend[index]) * (local - index);
      const angle = arc[i] * gain;
      const c = cos(angle),
        s = sin(angle);
      const dx = axial * c - lateral * s,
        dz = lateral * c + axial * s;
      x -= dx / segments;
      z += dz / segments;
      knots[i].set(x, z, dx, dz);
    }
    // Place the middle section at the navigator's origin. Use centred
    // tangents so the perpendicular cross sections meet smoothly.
    const middle = segments / 2;
    const offsetX = knots[middle].x;
    const offsetZ = knots[middle].y - midline;
    knots[0].set(0, 0, knots[1].z, knots[1].w);
    for (let i = 0; i <= segments; i++) {
      const p = knots[i],
        next = knots[min(i + 1, segments)];
      const dx = p.z + next.z,
        dz = p.w + next.w;
      const inv = 1 / sqrt(dx * dx + dz * dz);
      p.set(p.x - offsetX, p.y - offsetZ, dx * inv, dz * inv);
    }
  }
  beat(0, 0.5, 0);
  return { knots, phase, breath, beat };
}
