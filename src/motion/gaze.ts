import { unitAt } from '../genome/hash';

function ease(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

/** Horizontal bearing relative to the head, positive about the body's +Y axis. */
export class Gaze {
  bearing = 0;
  tilt = 0;
  private previous = 0;
  private slot = 0;
  private age = 0;
  private interval = 0;
  private duration = 1;
  private horizontal = 0;
  private vertical = 0;
  private lead = 0;
  private recovery = 0;
  /** What it is looking at: (bearing, tilt), and how much it cares, fading by itself. */
  private readonly aim = { bearing: 0, tilt: 0, interest: 0 };
  private care = 0;
  private readonly seen = { bearing: 0, tilt: 0 };
  private readonly followed = { bearing: 0, tilt: 0 };

  constructor(private readonly seed: number, private readonly curler: boolean) {}

  /** Something moves in front of the lens: the eyes go to it and stay for a while. */
  attend(bearing: number, tilt: number) {
    this.aim.bearing = Math.max(-.34, Math.min(.34, bearing));
    this.aim.tilt = Math.max(-.26, Math.min(.26, tilt));
    this.aim.interest = 1;
  }

  /** The scan of the eyes, given up for the followed target as long as it interests: (bearing, tilt). */
  view(dt: number): { bearing: number; tilt: number } {
    const { aim, followed } = this, pace = 1 - Math.exp(-dt / .13);
    aim.interest = Math.max(0, aim.interest - dt / 4.5);
    // Only the target is eased: a scan nobody disturbs keeps its exact timing.
    this.care += (ease(aim.interest * 2) - this.care) * pace;
    this.seen.bearing += (aim.bearing - this.seen.bearing) * pace;
    this.seen.tilt += (aim.tilt - this.seen.tilt) * pace;
    followed.bearing = this.bearing + (this.seen.bearing - this.bearing) * this.care;
    followed.tilt = this.tilt + (this.seen.tilt - this.tilt) * this.care;
    return followed;
  }

  private look(intent: number, lead: boolean) {
    const i = this.slot++;
    const span = this.curler ? 1 : .75;
    const x = unitAt(this.seed, i, 811) - .5;
    const y = unitAt(this.seed, i, 812) - .5;
    this.recovery = 0;
    if (lead) {
      // Advance from the current fixation, even when already looking into the bend.
      const side = Math.sign(intent);
      const aligned = side * this.bearing;
      const aim = Math.max(.07, aligned + .1, .12 + .04 * x + .38 * aligned);
      this.horizontal = side * Math.max(0, Math.min(.22, aim) - aligned);
      this.vertical = .04 * y - .2 * this.tilt;
      this.age -= .1 + .21 * unitAt(this.seed, i, 813);
      this.interval = 4.75 + .85 * unitAt(this.seed, i, 810);
      this.lead = side;
    } else {
      // Small searches between bends, biased towards the direction of travel.
      this.horizontal = span * (.085 * Math.tanh(45 * intent) + .16 * x) - this.bearing;
      this.vertical = span * .18 * y - this.tilt;
      this.interval = 1.85 + 1.55 * unitAt(this.seed, i, 810);
      this.lead = 0;
    }
    this.duration = .17 + .65 * Math.hypot(this.horizontal, this.vertical);
  }

  update(dt: number, intent: number, yawRate: number, calm: number, tapAge: number) {
    if (dt <= 0) return;
    const previous = this.previous;
    if (intent !== 0) this.previous = intent;
    // Integrate only the yaw visible at this magnification. Zooming does
    // not rotate the eyes or rescale a fixation already in progress.
    // Fade outward compensation near the edge of the orbit, even if taps
    // prolong the escape or the animal is still swinging back afterwards.
    const gain = this.bearing * yawRate < 0 ? 1 - ease((Math.abs(this.bearing) - .15) / .09) : 1;
    const turn = yawRate * dt * calm * gain;
    if (tapAge < 2.6) {
      // Interrupt even a glance in flight. Brace against the actual turn,
      // then relax without leading the escape or its rebound.
      this.age = this.duration;
      this.interval = this.age + .3;
      this.lead = 0;
      const release = Math.exp(-Math.min(dt, Math.max(0, tapAge - .36)) / .56);
      this.bearing = (this.bearing - .55 * turn) * release;
      this.tilt *= release;
      return;
    }

    // The steering request reverses before the lagging yaw rate does.
    // Interpolate that crossing and carry fractional frames between scans.
    this.age += dt;
    if (intent !== 0 && previous * intent <= 0) {
      this.age = dt * intent / (intent - previous);
      this.look(intent, true);
    } else if (this.age >= this.interval && Math.abs(intent) >= .6 * Math.abs(yawRate)) {
      this.age = Math.min(dt, this.age - this.interval);
      this.look(intent, false);
    }
    const shift = ease(this.age / this.duration) - ease((this.age - dt) / this.duration);
    this.bearing += shift * this.horizontal - .8 * turn;
    this.tilt += shift * this.vertical;

    // After the hold, give back part of the remaining lead in a slow glide.
    // If the head has already caught up, there is nothing left to release.
    if (this.lead) {
      const t = this.age - (this.interval - 2);
      if (t >= 0 && t < dt) this.recovery = .55 * this.lead * Math.max(0, this.bearing * this.lead);
      this.bearing -= this.recovery * (ease(t / 1.55) - ease((t - dt) / 1.55));
    }
  }
}
