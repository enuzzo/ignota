import { exp, sqrt } from './life';

/**
 * Gliding by fits and starts. Runs last a random time at a random speed, some end in a halt and some in a
 * reversal, and the speed itself is never steady: the motors under a diatom pull in small groups, against each other.
 */
export class Fits {
  v = 0;
  /** Which way the last run went. */
  way: number;
  private want = 0;
  private uneven = 0;
  private left: number;
  constructor(private random: () => number, private o: { run: number; rest: number; halts?: number; turns?: number }) {
    this.way = random() < .5 ? -1 : 1;
    this.left = random() * o.rest;
  }
  /** Ends the present run at once, after a halt of the given length. */
  halt(time: number) { this.want = 0; this.left = time; }
  /** `lean` from -1 to 1 favours one way. */
  step(dt: number, lean = 0) {
    const { random, o } = this;
    this.left -= dt;
    if (this.left <= 0) {
      const wait = -Math.log(1 - .98 * random());
      if (this.want && random() < (o.halts ?? .6)) { this.want = 0; this.left = o.rest * (.12 + wait); } else {
        if (random() < (o.turns ?? .5) || lean) this.way = random() < .5 + .5 * lean ? 1 : -1;
        this.want = this.way * (.3 + .7 * random()); this.left = o.run * (.2 + wait);
      }
    }
    // It lets go faster than it takes hold.
    this.v += (this.want - this.v) * (1 - exp(-dt * (this.want ? 2.1 : 6)));
    this.uneven += -this.uneven * dt * 3 + (random() - .5) * sqrt(dt) * 4.6;
    return this.v * Math.max(.05, 1 + this.uneven * .75);
  }
}

/** A value that wanders round zero as a thing in water does: never periodic. `size` is its usual reach, `time` its pace in seconds. */
export class Sway {
  x: number;
  private v = 0;
  constructor(private random: () => number, private size: number, private time: number) { this.x = (random() - .5) * 2 * size; }
  step(dt: number) {
    const k = (6.283 / this.time) ** 2, c = 1.3 * sqrt(k);
    this.v += (-k * this.x - c * this.v) * dt + (this.random() - .5) * sqrt(dt * 24 * c * k) * this.size;
    return this.x += this.v * dt;
  }
}
