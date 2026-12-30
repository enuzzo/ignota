// How a lens is carried: as a mass on a damped spring, never as a value that jumps to where it is told.
// Its speed is always continuous, whatever its goal does, and the answer is the same at any frame rate.
const { exp, tanh, abs, sign, ceil, max, round, PI } = Math;
/** The same turn, by the shorter way. */
const near = (x: number) => x - 2 * PI * round(x / (2 * PI));

/** A place. The goal is taken to have moved evenly since the picture before, so the step is exact for a frame of any length. */
export class Glide {
  value = 0;
  speed = 0;
  private goal = 0;

  set(value: number) {
    this.value = this.goal = value;
    this.speed = 0;
  }

  /** `pace` in 1/s: it stays 2 / pace seconds behind a goal that moves evenly. */
  step(goal: number, dt: number, pace: number) {
    if (dt <= 0) return;
    const drift = (goal - this.goal) / dt, behind = (2 * drift) / pace, k = exp(-pace * dt);
    const x = this.value - this.goal + behind, v = this.speed - drift, c = (v + pace * x) * dt;
    this.value = goal - behind + (x + c) * k;
    this.speed = drift + (v - pace * c) * k;
    this.goal = goal;
  }
}

/**
 * An angle, which also has a greatest speed and a greatest push. Both are approached, not hit.
 * It takes the shorter way round, unless it is already on the longer one: a goal right behind it cannot make it change its mind.
 */
export class Swing {
  value = 0;
  speed = 0;
  private goal = 0;

  set(value: number) {
    this.value = this.goal = value;
    this.speed = 0;
  }

  step(goal: number, dt: number, pace: number, most: number, push = Infinity) {
    if (dt <= 0) return;
    const drift = near(goal - this.goal);
    let left = near(goal - this.value);
    if (abs(left) > 2.2 && left * this.speed < 0 && abs(this.speed) > 0.15) left -= sign(left) * 2 * PI;
    this.goal = goal;
    const n = max(1, ceil(dt * 240 - 1e-6)), h = dt / n, k = 1 - exp(-2 * pace * h);
    left -= drift;
    for (let i = 0; i < n; i++) {
      left += drift / n;
      const change = (most * tanh((left * pace) / 2 / most) - this.speed) * k;
      const step = push === Infinity ? change : push * h * tanh(change / (push * h));
      this.speed += step;
      this.value += this.speed * h;
      left -= this.speed * h;
    }
  }
}
