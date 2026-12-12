import { unitAt } from '../../src/genome/hash';

type Pose = { x: number; y: number; angle: number; turning: boolean; phaseA: number; phaseB: number };
const seed = 2102206390;
const hz = 120, last = 20 * hz, tau = Math.PI * 2;

// Four independent event streams selected for a clear 20 s shot, with room for
// the preceding 4 s of each trail. Enter partway through each first run.
// The slide has no walls or steering forces.
const cast = [
  { stream: 1317, x: -.06, y: .13, heading: 4.35, speed: .226, beat: 1.78, first: 3.38 },
  { stream: 4044, x: -.56, y: .67, heading: 3.49, speed: .231, beat: 2.49, first: 1.02 },
  { stream: 2274, x: .70, y: .42, heading: 1.93, speed: .204, beat: 2.65, first: 1.49 },
  { stream: 8993, x: .43, y: -.68, heading: 2.13, speed: .246, beat: 2.81, first: .61 },
];

const tracks = cast.map(({ stream, x, y, heading, speed, beat, first }, i) => {
  const alga = i === 0;
  const draw = (event: number, slot: number) => unitAt(seed, event, 6 * stream + slot);
  const initial = tau * draw(0, 4);
  const path: Pose[] = [];
  let start = 0, leadA = 0, leadB = 0, vx = 0, vy = 0;

  for (let event = 0; path.length <= last; event++) {
    // Rates and distances are staged for the viewer. Short bacterial runs
    // are common, the alga holds course for several seconds between turns.
    const r = draw(event, 0);
    const run = alga ? 2.9 + 2.16 * r : .49 + 1.42 * r * r;
    const pivot = event === 0 ? first : start + run;
    const duration = alga ? .78 + .34 * draw(event, 1) : .24 + .15 * draw(event, 1);
    const sign = draw(event, 2) < .5 ? -1 : 1;
    const turn = sign * (alga ? 1.52 + 1.12 * draw(event, 3) : .62 + 1.43 * draw(event, 3));
    // During a pivot one anterior flagellum beats faster. An extra full
    // cycle brings the pair back into synchrony without a phase reset.
    const extraA = alga && sign < 0 ? tau : 0;
    const extraB = alga && sign > 0 ? tau : 0;
    while (path.length <= last && path.length / hz < pivot + duration) {
      const t = path.length / hz;
      const q = Math.max(0, (t - pivot) / duration);
      // The same pulse slows translation and drives yaw and beat mismatch.
      const pulse = Math.sin(Math.PI * q) ** 2;
      const progress = q - Math.sin(tau * q) / tau;
      const angle = heading + turn * progress
        + (alga ? .12 : .071) * Math.sin(1.9 * t + initial)
        + (alga ? .046 : .021) * Math.sin(5.3 * t + initial);
      const phase = initial + tau * beat * t;
      const pace = speed * (1 + .08 * Math.sin(phase) + .05 * Math.sin(.8 * t + initial))
        * (1 - (alga ? .84 : .97) * pulse);
      // Integrate instantaneous swimming velocities, with no inertial glide.
      const dx = pace * Math.cos(angle), dy = pace * Math.sin(angle);
      if (path.length) {
        x += (vx + dx) / (2 * hz);
        y += (vy + dy) / (2 * hz);
      }
      vx = dx;
      vy = dy;
      // A slow shared current carries all four centres, even mid-pivot.
      // Evaluate its bounded displacement at each trail point's own time.
      path.push({ x: x + .016 * Math.sin(.55 * t), y: y + .013 * Math.sin(.81 * t), angle, turning: q > 0,
        phaseA: phase + leadA + extraA * progress, phaseB: phase + leadB + extraB * progress });
    }
    start = pivot + duration;
    heading += turn;
    leadA += extraA;
    leadB += extraB;
  }
  return path;
});

/** Alga 0, bacteria 1-3. Seconds, +X right, +Y up, unwrapped CCW radians.
 * A is on the agent's left. Mirror the flagella with the same beat function. */
export function sampleAgent(i: number, t: number): Pose {
  const frame = Math.max(0, Math.min(last, hz * t));
  const k = Math.min(last - 1, Math.floor(frame)), f = frame - k;
  const a = tracks[i][k], b = tracks[i][k + 1];
  return {
    x: a.x + f * (b.x - a.x), y: a.y + f * (b.y - a.y),
    angle: a.angle + f * (b.angle - a.angle), turning: f < .5 ? a.turning : b.turning,
    phaseA: a.phaseA + f * (b.phaseA - a.phaseA), phaseB: a.phaseB + f * (b.phaseB - a.phaseB),
  };
}
