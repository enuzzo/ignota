import { umbraForward } from '../creature/umbra';
import type { Creature } from '../creature/creature';
import { Euler, Quaternion, Vector3 } from 'three/webgpu';
import type { Genome } from '../genome/genome';
import { Arms } from './arms';
import { Bell } from './bell';
import { heldBy } from './den';
import { fieldAt, type Wave } from './field';
import { Gaze } from './gaze';
import { jet as jetStroke, jetTime } from './jet';
import { WAYS, sway } from './sway';

/**
 * What the animal does: a small state machine (drift, cruise, burst, rest, startle) that
 * drives the stroke and the contraction, and the travel that results from them.
 *
 * A gait is a set of numbers, not a code path: every state is a target for the same few
 * quantities (stroke rate, reach, squeeze), followed smoothly, and the phases are integrated
 * rather than computed from the clock. So the animal can change pace, stop, or bolt at any
 * moment without a pop, which a formula of time cannot do.
 */
type Mood = 'drift' | 'cruise' | 'burst' | 'rest' | 'startle';

/** Each mood: share of the cruise stroke rate and reach, and how long it lasts (seconds). */
const MOODS: Record<Mood, { rate: number; reach: number; min: number; max: number }> = {
  drift: { rate: 0.55, reach: 0.4, min: 4, max: 9 },
  cruise: { rate: 1, reach: 1, min: 6, max: 14 },
  burst: { rate: 1.9, reach: 1.25, min: 1.2, max: 2.6 },
  rest: { rate: 0.22, reach: 0.12, min: 2.5, max: 6 },
  startle: { rate: 2.4, reach: 1.35, min: 0.9, max: 1.5 },
};

const UPWARD = new Vector3(0, 1, 0), slanted = new Euler();

export class Behaviour {
  /** Orientation and place of the creature's group, updated every frame. */
  readonly quaternion = new Quaternion();
  readonly position = new Vector3();
  /** How far the water has moved past the animal, world space (for the motes). */
  readonly waterDrift = new Vector3();
  mood: Mood = 'cruise';

  private moodLeft = 5;
  private rate = 0;
  private reach = 0;
  private strokePhase = 0;
  private pulseClock = 0;
  private squeeze = 0;
  private speed = 0;
  private thrust = 0;
  private swing = 0;
  private swingRate = 0;
  private drag = 0;
  private dragRate = 0;
  private yaw = 0;
  private yawRate = 0;
  get turnRate() { return this.yawRate; }
  /** Seconds since the last touch. */
  get sinceTouch() { return this.tapAge; }
  private yawKick = 0;
  private spin = 0;
  private bank = 0;
  private tapAge = 99;
  /** How old the touch before was when the last one came. */
  private tapWas = 99;
  private readonly gaze?: Gaze;
  /** The stroke of a medusa: it drives the travel and the turns too (bell.ts). */
  readonly bell?: Bell;
  /** Arms of an animal that drifts and swims in bouts (arms.ts). */
  readonly arms?: Arms;
  private born = 0;
  private readonly fish: boolean;
  private readonly baseYaw: number;
  private readonly heading = new Vector3();
  private readonly axis = new Vector3();
  private readonly euler = new Euler(0, 0, 0, 'YZX');
  private readonly bob = { x: 0, y: 0, z: 0 };
  private retract = 0;
  /** How far up its body points (rad), now and soon: a long animal lies across a wide frame and swims up across a tall one. */
  private posture = 0;
  private wish = 0;
  private readonly follows: boolean;
  /** What it leans towards, and for how much longer (s). */
  private lure = { x: 0, y: 0, left: 0 };
  private readonly leaning = { x: 0, y: 0 };

  /**
   * `body.mode`: 'swim' follows the genome's gait; 'jet' always pulses; 'drift' floats with
   * no stroke; 'rooted' is held to the ground and only sways. `body.size`: longest side.
   */
  constructor(
    private readonly genome: Genome,
    private readonly waves: Wave[],
    private readonly body: Pick<Creature, 'family' | 'ribbonFins' | 'landmarks' | 'mode' | 'size' | 'bell' | 'arms'> =
      { mode: 'swim', size: genome.body.length },
    private readonly random: () => number = Math.random,
  ) {
    this.fish = body.family === 'pisces';
    if (body.bell) this.bell = new Bell(body.bell);
    if (body.arms) this.arms = new Arms(body.arms);
    this.follows = body.family === 'umbra' || body.family === 'veiled';
    if (body.mode !== 'rooted' && body.landmarks?.length) {
      this.gaze = new Gaze(genome.seeds[0], body.family === 'curler');
    }
    // Seen three-quarters on, head towards the key light.
    this.baseYaw = this.fish ? 0 : 0.5;
    this.yaw = this.baseYaw;
    // The pose it is born in, so the camera can frame it before the first frame.
    if (body.family === 'umbra' && globalThis.innerWidth > globalThis.innerHeight) this.posture = this.wish = 0.5;
    this.euler.set(body.mode === 'rooted' ? 0.32 : 0, this.yaw, this.posture);
    this.quaternion.setFromEuler(this.euler);
  }

  /** Whether whoever frames it may choose how far up it points (main.ts). */
  get climbs() { return this.body.mode !== 'rooted' && !this.bell && !this.arms && this.body.family !== 'umbra'; }

  /** The pose it would have now if it pointed `up` by so much (rad). */
  poseAt(up: number, out: Quaternion) {
    const { x, y, z } = this.euler;
    return out.setFromEuler(slanted.set(x, y, z - this.posture + up, 'YZX'));
  }

  /** Points it `up` by so much: at once before it is seen, else as it swims on. */
  climb(up: number, now: boolean) {
    this.wish = up;
    if (!now) return;
    this.poseAt(up, this.quaternion);
    this.euler.z += up - this.posture;
    this.posture = up;
  }

  /** A cephalopod watches: `x`, `y` is where, in animal widths from its centre on the screen. */
  attend(x: number, y: number) {
    if (!this.follows) return;
    this.gaze?.attend(-.42 * Math.tanh(x * 1.4), -.3 * Math.tanh(y * 1.4));
    this.lure = { x: Math.tanh(x), y: Math.tanh(y), left: 4 };
  }

  /** A touch at `point` (creature space): the coat parts, and a shy animal bolts. */
  touch(point: Vector3) {
    sway.tapPoint.value.copy(point);
    const den = sway.armsAxis.value.w;
    this.tapWas = den === WAYS.tube || den === WAYS.polyp ? heldBy(den === WAYS.tube, this.tapAge, this.tapAge + this.tapWas) : this.tapAge;
    this.tapAge = 0;
    if (this.bell) { this.bell.startle(this.genome.move.shy); return; }
    if (this.arms) { this.arms.startle(); return; }
    // An animal that cannot swim away draws in instead.
    if (this.body.mode === 'rooted' || this.body.mode === 'drift') return;
    const shy = this.genome.move.shy;
    if (shy > 0.25) {
      this.mood = 'startle';
      this.moodLeft = MOODS.startle.min + (MOODS.startle.max - MOODS.startle.min) * shy;
      // On a fish the head points along +X. A positive yaw turns it away
      // from a touch on the +Z flank. The body bends without a sudden pinch.
      const kick = this.fish ? -.48 : this.body.ribbonFins ? .48 : 1;
      this.yawKick = kick * (point.z >= 0 ? -1 : 1) * (0.6 + shy * 0.9);
      if (!this.fish) this.squeeze = Math.max(this.squeeze, (this.body.ribbonFins ? .17 : .5) * shy);
    }
  }

  private nextMood() {
    const restless = this.genome.move.restless;
    const r = this.random();
    if (this.mood === 'startle' || this.mood === 'burst') this.mood = 'cruise';
    else if (this.mood === 'rest' || this.mood === 'drift') this.mood = r < 0.75 ? 'cruise' : 'drift';
    else this.mood = r < 0.2 + restless * 0.25 ? 'burst' : r < 0.6 ? 'drift' : r < 0.6 + (1 - restless) * 0.3 ? 'rest' : 'cruise';
    const m = MOODS[this.mood];
    this.moodLeft = m.min + (m.max - m.min) * this.random();
  }

  update(dt: number, time: number, calm = 1) {
    const move = this.genome.move, size = this.body.size * 0.85;
    const umbra = this.body.family === 'umbra', veiled = this.body.family === 'veiled';
    const clock = umbra || veiled ? jetTime(time, move) : 0;
    const fright = this.tapAge;
    const pulse = umbra || veiled ? jetStroke(clock, fright) : null;
    const sessile = this.body.mode === 'rooted' || this.body.mode === 'drift', rooted = this.body.mode === 'rooted';
    this.born += dt;
    if ((this.moodLeft -= dt) <= 0) this.nextMood();
    const mood = MOODS[this.mood];
    // Fade in from stillness at birth; a startle is followed at once, the rest unhurriedly.
    const wake = Math.min(1, this.born / (this.fish ? 1.15 : 2.5));
    const follow = 1 - Math.exp(-dt / (this.mood === 'startle' ? 0.12 : this.fish ? .68 : 1.1));
    const bell = this.bell, arms = this.arms;
    // A slowly changing effort within a mood. Keep phase precision even for large field keys.
    const phase = (move.field % 65536) * (Math.PI / 32768);
    // Strokes come in groups with a glide between them.
    const groups = 1 + .42 * Math.sin(this.born * .39 + phase);
    const effort = 1 + 0.14 * Math.sin(this.born * 0.61 + phase) + 0.07 * Math.sin(this.born * 1.37 + phase * 2);
    // Long fins carry a slow travelling wave. Limit the effort of an escape too,
    // so it can accelerate smoothly without a sudden flutter of the membranes.
    const finned = this.fish || this.body.ribbonFins, curler = this.body.family === 'curler', angel = this.body.family === 'sea angel';
    // About one lateral wave on the body. A cruise beat takes 2.3 to
    // 3.2 seconds before modulation by effort and glides.
    const waves = this.fish ? .5 + .3 * move.waves : move.waves;
    const cadence = this.fish ? .31 + .45 * move.rate
      : bell ? 1 : angel ? .5 + .4 * move.rate : finned ? Math.min(.43, move.rate * .65) : move.rate;
    const urgency = angel ? Math.min(1.9, mood.rate) : finned ? Math.min(1.42, mood.rate) : mood.rate;
    sway.lateral.value = this.fish ? 1 : 0;
    // Sheets are heavy in water: the larger the animal, the slower they roll. Veils
    // trailing free are slower still than a fin that drives the body.
    const heavy = Math.min(1.15, Math.max(.7, (4 / Math.max(size, 1)) ** .6));
    sway.finRatio.value = this.fish ? 1 : heavy * (veiled ? .5 : angel ? 1.25 : finned ? .84 : .95);
    this.rate += (urgency * cadence * effort - this.rate) * follow;
    this.reach += (mood.reach * wake * (0.5 + 0.5 * effort) - this.reach) * follow;

    const jet = this.body.mode === 'jet' || (!this.fish && this.body.mode === 'swim' && move.gait === 'jet');
    const drifter = sessile || (!this.fish && this.body.mode === 'swim' && move.gait === 'drift');
    const pace = this.rate * (finned || veiled || angel ? groups : 1);
    this.strokePhase += dt * pace * Math.PI * 2 * (jet ? 0.5 : 0.7);
    this.pulseClock += dt * this.rate * (jet ? 1 : 0.5);

    // Reach of the stroke (world units) and depth of the contraction, by gait.
    const undulates = !sessile && !jet && !drifter;
    // An undulating swimmer's tail swings by St * slip * wavelength / 2 (Strouhal 0.3, slip 0.7:
    // docs/library/marine-locomotion.md A2), kept within 0.05 to 0.1 body lengths.
    const tail = this.fish ? .075 + .035 * move.vigor
      : Math.min(Math.max(0.105 / waves, 0.05), 0.1) * (0.6 + 0.4 * move.vigor);
    // A transverse stroke along world Y would compress the inside of a
    // curved spine. Reduce the excursion as the resting curl increases.
    // An animal that swims with ribbons holds its trunk almost still, as knifefish do.
    const freedom = this.fish ? 1 : this.body.family === 'velifer' ? .3 : curler ? .55 : finned ? 1 / (1 + .7 * this.genome.body.curl ** 2) : 1;
    const strokeReach = sessile || bell ? 0 : this.reach * size * (jet ? 0.015 * move.vigor : drifter ? 0.025 * move.vigor : tail * freedom);
    const squeezeTarget = sessile ? 0.035 * wake : this.reach * move.vigor * (jet ? 0.2 : drifter ? 0.07 : 0.03);
    this.squeeze += (squeezeTarget - this.squeeze) * (1 - Math.exp(-dt / 0.5));

    // Thrust, 1 at cruise. A jet pushes while it closes; an undulation pushes all the time,
    // a little more at each end of the stroke.
    const cycle = this.pulseClock % 1;
    const release = 0.78;
    const closing = cycle < 0.28 ? Math.sin((cycle / 0.28) * Math.PI) : 0;
    const raw = jet
      ? this.reach * closing * 2.4
      : this.reach * this.reach * (this.rate / (finned ? cadence : move.rate)) * (1 + 0.2 * Math.sin(this.strokePhase * 2));
    this.thrust += (raw - this.thrust) * (1 - Math.exp(-dt / 0.45));

    // Travel: thrust against the water's drag, which grows with the square of the speed.
    // An undulator's cruise follows its body wave: U = slip * frequency * wavelength, slip 0.7
    // (the stroke runs at 0.7 of the gene's rate, and a wavelength is the body over its waves).
    const cruise = undulates
      ? Math.max(0.7 * (0.7 * (finned ? cadence : move.rate)) * (size / waves), size * 0.08)
      : size * (drifter ? 0.05 : 0.14) * (0.6 + move.vigor * 0.6);
    const tau = 1.6;
    if (sessile) this.thrust = rooted ? 0 : 0.3;
    const speedBefore = this.speed;
    if (bell) {
      // It rises and leans now to one side, now to the other. One on its back stays where it lies.
      const roam = 0.55 + 0.45 * move.restless;
      bell.step(dt, this.rate, {
        x: roam * (0.3 * Math.sin(this.born * 0.083 + phase) + 0.14 * Math.sin(this.born * 0.19 + phase * 3)),
        z: roam * 0.26 * Math.sin(this.born * 0.067 + phase * 2),
      });
      this.speed = bell.speed;
    } else if (arms) {
      arms.step(dt);
      this.speed = arms.speed;
    } else if (pulse) {
      // Quiet fin propulsion between jets. Water keeps streaming past the
      // animal through the glide while the mantle is already taking water in.
      this.speed = size * (.021 + (.13 + .08 * move.vigor) * pulse.coast);
    } else {
      this.speed += ((cruise * cruise * this.thrust - this.speed * Math.abs(this.speed)) / (cruise * tau)) * dt;
    }

    // Heading: it wanders, banks into its turns, and is drawn back to face the lens's side.
    const wander = Math.sin(time * 0.12 + move.field) * 0.5 + Math.sin(time * 0.05 + move.field * 1.7) * 0.5;
    const pull = (this.baseYaw - this.yaw) * 0.25;
    let intent = wander * move.restless * (rooted ? 0.04 : sessile ? 0.1 : 0.22) + pull;
    if (this.fish) {
      // Follow a broad arc past the lens and let the bank relax on the
      // glide. Steering reverses before the body so the eyes can lead.
      const arc = this.born * (.35 + .12 * move.restless) + .22 * Math.sin(phase + this.born * .25);
      const course = -.08 - .35 * Math.sin(arc) + .05 * Math.sin(.17 * this.born + phase);
      intent = (course - this.yaw) * .62;
    }
    const want = intent + this.yawKick;
    this.yawKick *= Math.exp(-dt / 0.5);
    this.yawRate += (want - this.yawRate) * (1 - Math.exp(-dt / 0.8));
    this.yaw += this.yawRate * dt;
    const recoil = undulates ? 0.026 * this.reach * Math.sin(this.strokePhase + 0.4) : 0;
    if (this.fish) {
      const pitch = .075 * Math.sin(.51 * this.born) + .032 * wake * Math.sin(.29 * this.born + phase);
      const tailBeat = Math.sin(2 * Math.PI * waves * .88 - this.strokePhase);
      // The damped response to the turn rounds off the bank on a tap.
      const bank = -.23 * Math.tanh(4.5 * this.yawRate);
      this.bank += (bank - this.bank) * (1 - Math.exp(-dt / .24));
      this.euler.set(this.bank, this.yaw - .019 * this.reach * tailBeat, pitch + recoil * .24);
    } else {
      // A rooted animal is shot from a little above: it leans its crown towards the lens.
      const pitch = Math.sin(time * 0.1 + move.field * 0.3) * (rooted ? 0.03 : 0.16) * move.restless;
      this.euler.set(rooted ? 0.32 : this.yawRate * -0.9, this.yaw - recoil * 0.4, pitch + recoil);
    }
    this.posture += (this.wish - this.posture) * (1 - Math.exp(-dt / 0.6));
    if (!rooted) this.euler.z += this.posture;
    if (this.follows) {
      // The whole animal turns a little after its eyes, and slowly forgets.
      this.lure.left = Math.max(0, this.lure.left - dt);
      const care = Math.min(1, this.lure.left / 2), pace = 1 - Math.exp(-dt / 1.3);
      this.leaning.x += (this.lure.x * care - this.leaning.x) * pace;
      this.leaning.y += (this.lure.y * care - this.leaning.y) * pace;
      this.euler.y += .2 * this.leaning.x;
      this.euler.z += .1 * this.leaning.y;
    }
    if (pulse) {
      this.euler.x *= 1 - .56 * pulse.coast;
      this.euler.z += .058 * pulse.squeeze - .038 * jetStroke(clock - .42, fright - .42).coast;
    }
    if (bell) this.quaternion.setFromAxisAngle(UPWARD, this.yaw).premultiply(bell.tilt);
    else if (arms) {
      // Adrift it turns over slowly and spins; swimming, it holds its mouth up.
      const roll = 1 - 0.72 * Math.min(1, arms.effort * 1.4), t = this.born;
      this.spin += dt * (0.5 + 0.5 * roll) * 0.13 * (Math.sin(phase * 7) > 0 ? 1 : -1);
      this.euler.set(roll * (0.62 * Math.sin(t * 0.13 + phase) + 0.2 * Math.sin(t * 0.31 + phase * 3)), this.yaw + this.spin,
        roll * (0.55 * Math.sin(t * 0.11 + phase * 2) + 0.2 * Math.sin(t * 0.27 + phase * 5)), 'YZX');
      this.quaternion.setFromEuler(this.euler);
    } else this.quaternion.setFromEuler(this.euler);

    // The animal stays before the lens (the operator follows it); what shows its travel is
    // the water going by, a slight surge at each stroke, and the swell that carries it.
    if (bell) this.axis.copy(UPWARD);
    else if (arms) this.axis.copy(arms.spec.axis);
    else if (umbra) this.axis.copy(umbraForward);
    else this.axis.set(1, 0, 0);
    this.heading.copy(this.axis).applyQuaternion(this.quaternion);
    this.waterDrift.addScaledVector(this.heading, -this.speed * dt);
    if (arms) this.waterDrift.y += arms.sink * dt;
    fieldAt(this.waves, 0, 0, 0, time * 0.6, this.bob);
    const swell = sway.fieldAmp.value * (rooted ? 0 : 1.4);
    const surge = pulse ? size * (.075 * jetStroke(clock - .16, fright - .16).coast - .02 * pulse.intake)
      // Kept inside the framing margin.
      : bell ? size * (0.055 * Math.tanh(bell.surge / (0.055 * size)) - 0.012)
      : arms ? 0.06 * size * Math.tanh(arms.surge / (0.06 * size)) : (this.thrust - 1) * cruise * (this.fish ? .05 : .12);
    this.position.set(this.bob.x * swell, this.bob.y * swell, this.bob.z * swell).addScaledVector(this.heading, surge);

    // What the shaders see.
    this.tapAge += dt;
    sway.time.value = time;
    if (this.gaze) {
      this.gaze.update(dt, intent, this.yawRate, calm, this.tapAge);
      // On both sides the bead's local X is axis cross up, opposite positive yaw.
      const { bearing, tilt } = this.follows ? this.gaze.view(dt) : this.gaze;
      sway.gaze.value.set(Math.cos(bearing), -Math.sin(bearing), Math.cos(tilt), Math.sin(tilt));
    } else sway.gaze.value.set(1, 0, 1, 0);
    sway.fieldAmp.value = umbra ? 0 : size * 0.018 * this.genome.habitat.current * (0.5 + 0.5 * wake) * (this.body.family?.startsWith('siphonophore') ? 2.4 : 1);
    // The coat trails acceleration and turns. Semi-implicit steps no longer than 1/60 s,
    // 0.72 Hz, damping ratio 0.65. One spring per axis for the entire animal.
    const count = Math.ceil(dt * 60);
    const acceleration = dt > 0 ? (this.speed - speedBefore) / (dt * size) : 0;
    const w = 2 * Math.PI * 0.72;
    for (let i = 0; i < count; i++) {
      const h = dt / count;
      this.swingRate += (w * w * (this.yawRate - this.swing) - 1.3 * w * this.swingRate) * h;
      this.swing += this.swingRate * h;
      this.dragRate += (w * w * (acceleration - this.drag) - 1.3 * w * this.dragRate) * h;
      this.drag += this.dragRate * h;
    }
    const gust = Math.max(0, Math.cos(0.47 * this.born + phase)) ** 4;
    const wind = wake * (0.72 + 0.68 * gust + 0.18 * Math.sin(0.77 * this.born + phase));
    sway.stroke.value.set(this.strokePhase, strokeReach, waves, pace * Math.PI * (jet ? 1 : 1.4));
    sway.pulse.value.set(this.pulseClock, this.squeeze, jet ? 0.55 : 0.3, release);
    sway.response.value.set(wind, this.swing / size, 0, 0);
    if (bell) {
      sway.bellShape.value.copy(bell.shape); sway.bellLip.value.copy(bell.lip);
      // Sides of the bell are named in creature space, turns in the world.
      const c = Math.cos(this.yaw), q = Math.sin(this.yaw), { beat: k, wake: w } = bell;
      sway.bellBeat.value.set(k.x, k.y, k.z * c - k.w * q, k.z * q + k.w * c);
      sway.bellWake.value.set(w.x, w.y, w.z * c - w.w * q, w.z * q + w.w * c);
    }
    if (arms) {
      sway.armsAxis.value.copy(arms.axis); sway.armsHeart.value.copy(arms.heart);
      sway.armsBeat.value.copy(arms.beat); sway.armsRest.value.copy(arms.rest);
    }
    // The water going by, in creature space: against the travel, plus the turn.
    const by = -this.speed / size * 0.95 - this.drag * 0.45;
    sway.flow.value.set(this.axis.x * by, this.axis.y * by, this.axis.z * by);
    sway.tap.value.set(this.tapAge, Math.max(0, 1 - this.tapAge / 3), this.tapWas, 0);
    // Touched, a sessile animal draws in fast, holds a moment, then opens again over seconds.
    const withdrawn = sessile && this.tapAge < 1.4;
    // Out fast (a fifth of a second), back slowly (about three seconds to open; real anemones
    // take tens of seconds, MOTION-MATH.md, shortened so the viewer sees it reopen).
    this.retract += ((withdrawn ? 1 : 0) - this.retract) * (1 - Math.exp(-dt / (withdrawn ? 0.18 : 1.6)));
    sway.retract.value = umbra ? 0 : this.retract;
    if (pulse) sway.pulse.value.y = 0;
    if (veiled && pulse) {
      // Three samples of the same jet travel from the shoulder to the free
      // tips. The fan narrows on the glide and flares as the water catches up.
      const tip = jetStroke(clock - .57, fright - .57);
      sway.veil.value.set(.19 * pulse.squeeze - .06 * pulse.intake,
        .3 * jetStroke(clock - .24, fright - .24).coast, .46 * tip.coast - .2 * tip.bloom, 1);
      sway.stroke.value.y = size * .016 * (.6 + pulse.coast);
      sway.stroke.value.z = .79;
    } else sway.veil.value.set(0, 0, 0, 0);
  }
}
