import { umbraForward } from '../creature/umbra';
import type { Creature } from '../creature/creature';
import { Euler, Quaternion, Vector3 } from 'three/webgpu';
import type { Genome } from '../genome/genome';
import { fieldAt, type Wave } from './field';
import { Gaze } from './gaze';
import { jet as jetStroke, jetTime } from './jet';
import { sway } from './sway';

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
  private bank = 0;
  private tapAge = 99;
  private readonly gaze?: Gaze;
  private born = 0;
  private readonly fish: boolean;
  private readonly baseYaw: number;
  private readonly heading = new Vector3();
  private readonly axis = new Vector3();
  private readonly euler = new Euler(0, 0, 0, 'YZX');
  private readonly bob = { x: 0, y: 0, z: 0 };
  private retract = 0;
  /** A long animal lies across a wide frame and stands in a tall one. */
  private posture = 0;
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
    private readonly body: Pick<Creature, 'family' | 'ribbonFins' | 'landmarks' | 'mode' | 'size'> =
      { mode: 'swim', size: genome.body.length },
    private readonly random: () => number = Math.random,
  ) {
    this.fish = body.family === 'pisces';
    this.follows = body.family === 'umbra' || body.family === 'veiled';
    if (body.mode !== 'rooted' && body.landmarks?.length) {
      this.gaze = new Gaze(genome.seeds[0], body.family === 'curler');
    }
    // Seen three-quarters on, head towards the key light.
    this.baseYaw = this.fish ? 0 : 0.5;
    this.yaw = this.baseYaw;
    // The pose it is born in, so the camera can frame it before the first frame.
    if (body.family === 'umbra' && globalThis.innerWidth > globalThis.innerHeight) this.posture = 0.5;
    this.euler.set(body.mode === 'rooted' ? 0.32 : 0, this.yaw, this.posture);
    this.quaternion.setFromEuler(this.euler);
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
    this.tapAge = 0;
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
      if (!this.fish && !sway.bell.value.x) this.squeeze = Math.max(this.squeeze, (this.body.ribbonFins ? .17 : .5) * shy);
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
    const bell = sway.bell.value.x > 0.5;
    // A slowly changing effort within a mood. Keep phase precision even for large field keys.
    const phase = (move.field % 65536) * (Math.PI / 32768);
    // Strokes come in groups with a glide between them.
    const groups = 1 + .42 * Math.sin(this.born * .39 + phase);
    const effort = 1 + 0.14 * Math.sin(this.born * 0.61 + phase) + 0.07 * Math.sin(this.born * 1.37 + phase * 2);
    // Long fins carry a slow travelling wave. Limit the effort of an escape too,
    // so it can accelerate smoothly without a sudden flutter of the membranes.
    const finned = this.fish || this.body.ribbonFins, curler = this.body.family === 'curler';
    // About one lateral wave on the body. A cruise beat takes 2.3 to
    // 3.2 seconds before modulation by effort and glides.
    const waves = this.fish ? .5 + .3 * move.waves : move.waves;
    const cadence = this.fish ? .31 + .45 * move.rate
      : bell ? (0.2 + 0.28 * move.rate) * Math.min(1.1, (4 / Math.max(size, 1)) ** .5) : finned ? Math.min(.43, move.rate * .65) : move.rate;
    const urgency = finned ? Math.min(1.42, mood.rate) : mood.rate;
    sway.lateral.value = this.fish ? 1 : 0;
    const angel = this.body.family === 'sea angel';
    sway.rowing.value = angel ? 1 : 0;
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
    // A bell has no side to side stroke: it travels along its own axis, apex first.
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
    // Rowing folds a broad, shallow bell mainly around its lip. Keep jet squeezing for the
    // elongated nectophores. An inverted bell still pulses gently without travelling.
    const squeezeTarget = bell ? Math.min(0.255, this.reach * (sessile ? 0.09 : 0.15 + move.vigor * 0.07))
      : sessile ? 0.035 * wake : this.reach * move.vigor * (jet ? 0.2 : drifter ? 0.07 : 0.03);
    this.squeeze += (squeezeTarget - this.squeeze) * (1 - Math.exp(-dt / 0.5));

    // Thrust, 1 at cruise. A jet pushes while it closes; an undulation pushes all the time,
    // a little more at each end of the stroke.
    const cycle = this.pulseClock % 1;
    const release = bell ? Math.min(0.98, 0.84 + Math.max(0, this.rate / cadence - 1) * 0.11) : 0.78;
    // Peak thrust follows the contracting margin. A weaker second impulse comes from the
    // stopping vortex as the cavity refills. Both pulses have zero value at the cycle wrap.
    const closer = bell ? 0.34 : 0.28;
    const closing = cycle < closer ? Math.sin((cycle / closer) * Math.PI) : 0;
    const recovery = bell && cycle > 0.48 && cycle < release ?
      0.24 * Math.sin((cycle - 0.48) * Math.PI / (release - 0.48)) ** 2 : 0;
    const raw = jet
      ? this.reach * (closing + recovery) * 2.4
      : this.reach * this.reach * (this.rate / (finned ? cadence : move.rate)) * (1 + 0.2 * Math.sin(this.strokePhase * 2));
    this.thrust += (raw - this.thrust) * (1 - Math.exp(-dt / (bell ? 0.22 : 0.45)));

    // Travel: thrust against the water's drag, which grows with the square of the speed.
    // An undulator's cruise follows its body wave: U = slip * frequency * wavelength, slip 0.7
    // (the stroke runs at 0.7 of the gene's rate, and a wavelength is the body over its waves).
    const cruise = undulates
      ? Math.max(0.7 * (0.7 * (finned ? cadence : move.rate)) * (size / waves), size * 0.08)
      : size * (drifter ? 0.05 : 0.14) * (0.6 + move.vigor * 0.6);
    const tau = 1.6;
    if (sessile) this.thrust = rooted ? 0 : 0.3;
    const speedBefore = this.speed;
    if (pulse) {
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
    if (umbra) this.euler.z += this.posture;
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
    this.quaternion.setFromEuler(this.euler);

    // The animal stays before the lens (the operator follows it); what shows its travel is
    // the water going by, a slight surge at each stroke, and the swell that carries it.
    if (bell) this.axis.set(sway.beatAxis.value.x, sway.beatAxis.value.y, sway.beatAxis.value.z).multiplyScalar(Math.sign(sway.bell.value.y) || 1).normalize();
    else if (umbra) this.axis.copy(umbraForward);
    else this.axis.set(1, 0, 0);
    this.heading.copy(this.axis).applyQuaternion(this.quaternion);
    this.waterDrift.addScaledVector(this.heading, -this.speed * dt);
    fieldAt(this.waves, 0, 0, 0, time * 0.6, this.bob);
    const swell = sway.fieldAmp.value * (rooted ? 0 : 1.4);
    // A rower gains on the camera through the power stroke, then the camera catches
    // up while the umbrella opens. Keep the full range inside the framing margin.
    const gain = (this.thrust - 0.7) * cruise * 0.47;
    const surge = pulse ? size * (.075 * jetStroke(clock - .16, fright - .16).coast - .02 * pulse.intake)
      : bell ? Math.min(0.045 * size, gain) : (this.thrust - 1) * cruise * (this.fish ? .05 : .12);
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
    // The umbrella profile is built in plans.ts with height Rb * (0.5 + 0.5 * tall).
    const height = (1 + 0.5 * this.genome.plan.size) * (0.5 + 0.5 * this.genome.plan.tall);
    // Alternate pacemaker dominance, with the turn advancing one side of the bell.
    const lead = 0.058 * Math.sin(this.born * 0.73 + phase) + this.yawRate * 0.16;
    sway.response.value.set(wind, this.swing / size, 1 / height, Math.min(0.075, Math.max(-0.075, lead)));
    // The water going by, in creature space: against the travel, plus the turn.
    const by = -this.speed / size * 0.95 - this.drag * 0.45;
    sway.flow.value.set(this.axis.x * by, this.axis.y * by, this.axis.z * by);
    sway.tap.value.set(this.tapAge, Math.max(0, 1 - this.tapAge / 3), 0, 0);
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
