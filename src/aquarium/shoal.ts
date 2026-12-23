import type { Froth } from './froth';
import { Group, Vector3 } from 'three/webgpu';
import { fishForm, type FishForm } from '../genome/collection';
import { cross, PISCES_FIRST } from '../genome/genome';
import { unitAt } from '../genome/hash';
import type { Pilot } from './pilot';
import { makeFish } from './fish';

const { cos, sin, exp, tanh, abs, atan2, min, max, PI } = Math;
const clamp = (x: number, low: number, high: number) => min(high, max(low, x));
const ease = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

// Shape and pigment targets for the water column. Select actual crosses rather
// than repainting an existing animal, so every individual has a valid DNA link.
interface Niche {
  form: FishForm;
  hue: number;
  length: number;
  start: [number, number, number];
  facing: number;
  altitude: number;
  spread: number;
  cruise: number;
  pause: number;
}

const shoal: Niche[] = [
  { form: 'moon', hue: 263, length: 1.32, start: [-1.64, 1.54, 1.09], facing: 1, altitude: 1.23, spread: 0.64, cruise: 0.66, pause: 0.17 },
  { form: 'sail', hue: 43, length: 0.87, start: [1.18, -0.58, 1.67], facing: -1, altitude: -0.66, spread: 0.87, cruise: 0.81, pause: 0.44 },
  { form: 'sail', hue: 36, length: 0.62, start: [2.94, -0.29, 1.59], facing: -1, altitude: -0.47, spread: 0.93, cruise: 0.91, pause: 0.38 },
  { form: 'wing', hue: 94, length: 0.85, start: [-1.39, 0.02, 1.93], facing: 1, altitude: -0.26, spread: 1.12, cruise: 0.8, pause: 0.21 },
  { form: 'ribbon', hue: 190, length: 1.14, start: [2.93, 1.76, -1.06], facing: -1, altitude: 1.67, spread: 0.38, cruise: 0.86, pause: 0.06 },
  { form: 'wing', hue: 312, length: 0.66, start: [-0.23, 0.65, 1.26], facing: -1, altitude: 0.66, spread: 1.01, cruise: 1.03, pause: 0.16 },
];

export function breed(seed: number, index: number, niche: Pick<Niche, 'form' | 'hue'>) {
  const parent = (slot: number) => PISCES_FIRST + Math.floor(10_000_000 * unitAt(seed, index, slot));
  let best = Infinity,
    match;
  for (let i = 0; i < 320; ++i) {
    const candidate = cross(parent(2 * i), parent(2 * i + 1));
    if (fishForm(candidate) !== niche.form) continue;
    const delta = abs(candidate.palette.hue - niche.hue);
    const error = min(delta, 360 - delta) + (1 - candidate.palette.chroma) * 5;
    if (error < best) {
      match = candidate;
      best = error;
      if (best < 4) break;
    }
  }
  return match ?? cross(parent(0), parent(1));
}

interface Neighbour {
  group: Group;
  velocity?: Vector3;
}

// The high coral branches reach further back than the low shelves. A
// fish descending to browse moves into the water in front of them first.
const reef = (y: number) => 1.42 - 0.67 * ease((y + 0.42) / 0.94) - 2.31 * ease((y - 0.55) / 0.79);

function swimmer(niche: Niche, index: number, seed: number) {
  const genome = breed(seed, index, niche);
  const fish = makeFish(genome);
  const { move } = genome;
  const { length, cruise } = niche;
  const current = fish.group.position.fromArray(niche.start);
  const attitude = fish.group.rotation;
  const target = new Vector3(),
    velocity = new Vector3();
  const delta = new Vector3(),
    approach = new Vector3();
  fish.group.scale.setScalar(length);
  attitude.order = 'YZX';
  let direction = niche.facing,
    heading = direction > 0 ? 0 : PI;
  let yawRate = 0,
    pitch = 0,
    bank = 0,
    speed = cruise * 0.68;
  let age = 0,
    leg = 0,
    hold = 0,
    pivot = 0,
    pace = 1;
  let gaze = heading,
    glance = 0;
  let bout = 0,
    boutTime = 0,
    thrust = 0.6,
    drive = 0.6;
  const signed = (difference: number) => atan2(sin(difference), cos(difference));
  const field = move.field | 0;

  // Each journey has a destination and a loose pace. A fish can turn
  // before reaching the pane, linger, or continue in the same direction.
  function depart() {
    const draw = (slot: number) => unitAt(field, leg, slot);
    const limit = 5.2 - 0.24 * length;
    const remaining = limit - direction * current.x;
    if (remaining < 1.62 || (leg && remaining < 7.4 && draw(0) < 0.26 + 0.24 * move.restless)) {
      const centre = (reef(current.y) + 2.11) * 0.5;
      pivot = direction * (current.z > centre ? -1 : 1);
      direction *= -1;
    }
    const distance = (1.82 + draw(1) * 3.77) * (0.78 + 0.19 * length);
    target.x = direction * min(limit, direction * current.x + distance);
    target.y = niche.altitude + (2 * draw(2) - 1) * niche.spread;
    const front = max(reef(target.y), reef(current.y));
    target.z = front + 0.13 + draw(3) * (1.84 - front);
    pace = 0.72 + 0.48 * draw(4);
    leg++;
  }
  depart();

  // Predict the closest approach instead of steering from the fish's
  // current separation. Each animal sees the same previous frame.
  let yieldY = 0,
    yieldZ = 0,
    risk = 0,
    lift = 0,
    slip = 0;
  function watch(neighbours: Neighbour[]) {
    for (const other of neighbours) {
      const g = other.group;
      if (g === fish.group || !g.visible) continue;
      delta.subVectors(current, g.position);
      if (delta.lengthSq() > 16) continue;
      approach.copy(velocity);
      if (other.velocity) approach.sub(other.velocity);
      const t = clamp(-delta.dot(approach) / (approach.lengthSq() + 0.012), 0, 1.48);
      delta.addScaledVector(approach, t);
      const distance = delta.length();
      const gap = min(1.25, 0.57 * (length + g.scale.x));
      if (distance > gap) continue;
      const weight = ease(1 - distance / gap) * (1 - 0.28 * t);
      const vertical = abs(current.y - g.position.y) > 0.08 ? Math.sign(current.y - g.position.y) : length > g.scale.x ? 1 : -1;
      yieldY += weight * vertical;
      yieldZ += weight * tanh(delta.z * 5);
      risk = max(risk, weight);
    }
  }
  function observe(neighbours: Neighbour[], others?: Neighbour[]) {
    yieldY = yieldZ = risk = 0;
    watch(neighbours);
    if (others) watch(others);
  }

  // Called away: it is bubbles before it has come to rest.
  let leaving = false, gone = 0;
  function dissolve(dt: number) {
    gone += dt;
    velocity.multiplyScalar(exp(-dt * 5));
    current.addScaledVector(velocity, dt);
    fish.group.scale.setScalar(max(0.001, length * (1 - ease((gone - 0.04) / 0.3))));
    fish.group.visible = gone < 0.34;
    fish.beat(dt, 0.3, 0, velocity.length() / length);
  }

  function step(dt: number, pilot?:Pilot) {
    if (leaving) {
      if (fish.group.visible) dissolve(dt);
      return;
    }
    age += dt;
    if(pilot?.controls(fish.group)) {
      velocity.copy(pilot.velocity);
      speed = pilot.speed/length; heading=-pilot.yaw; pitch=pilot.pitch; bank=pilot.roll;
      yawRate=-pilot.rate; hold=0; pivot=0;
      direction = cos(heading)<0 ? -1:1;
      target.copy(current);
      fish.beat(dt,min(1,pilot.speed+.13), yawRate*.3, speed);
      return;
    }
    boutTime -= dt;
    if (boutTime <= 0) {
      // An active stroke is followed by a shorter recovery. Response
      // times differ for muscle activation and translation through water.
      const active = !(bout % 2);
      boutTime = active ? 0.64 + unitAt(field, bout, 10) * 1.44 : 0.19 + unitAt(field, bout, 11) * 0.48;
      thrust = active ? 0.56 + 0.41 * unitAt(field, bout, 12) : 0.034;
      bout++;
    }
    drive += (thrust - drive) * (1 - exp(-dt * 7));
    if (hold > 0) {
      hold -= dt;
      if (hold <= 0 || risk > 0.56) {
        hold = 0;
        depart();
      }
    } else if (direction * (target.x - current.x) < 0.43 * length) {
      if (risk < 0.18 && unitAt(field, leg, 7) < niche.pause) {
        hold = 1.06 + 1.85 * unitAt(field, leg, 8);
        gaze = heading;
      } else depart();
    }

    // Turn on a finite radius. Commit to the open side until broadside
    // so that tiny course corrections cannot flip an about-face.
    const ahead = max(0.83, direction * (target.x - current.x));
    const nose = current.z + 0.46 * length * sin(heading);
    const clearance = reef(current.y);
    const guideZ = clamp(target.z + 0.32 * yieldZ, clearance + 0.084, 2.03);
    const guard = max(0, clearance + 0.08 - nose) - max(0, nose - 2.08);
    const course = atan2(guideZ - current.z + 1.25 * guard, direction * ahead);
    let error = signed(course - heading);
    if (pivot && abs(error) < 1.44) pivot = 0;
    if (pivot && pivot * error < 0) error += pivot * 2 * PI;
    const maxYaw = 2.31 + 1.22 * move.restless;
    if (hold && age > glance) {
      // Lingering is not freezing: look at something else now and then.
      gaze = heading + 1.5 * (unitAt(field, Math.floor(age * 60), 13) - 0.5);
      glance = age + 0.6 + 1.5 * unitAt(field, Math.floor(age * 60), 14);
    }
    const wantYaw = hold ? 0.9 * tanh(1.6 * signed(gaze - heading)) : maxYaw * tanh(error * 1.45);
    yawRate += (wantYaw - yawRate) * (1 - exp(-dt * 8.3));
    heading = signed(heading + yawRate * dt);
    const turning = abs(yawRate) / maxYaw;
    // On departure the tail engages before forward speed builds. Short
    // turns trade forward motion for rotation. Hover keeps the fins live.
    const braking = max(turning, ease(abs(error) / 1.78));
    const cruiseSpeed = cruise * pace * (0.68 + 0.56 * drive) * (1 - 0.42 * risk);
    const targetSpeed = hold ? 0.013 : cruiseSpeed * (1 - braking) + 0.29 * braking;
    speed += (targetSpeed - speed) * (1 - exp(-dt * (targetSpeed < speed ? 5 : 2.7)));

    const clearToDescend = ease((current.z - reef(current.y - 0.24) + 0.12) / 0.35);
    const dy = hold ? 0.026 * sin(age * 2.23 + index) : (target.y - current.y) / ahead;
    const rise = dy + 0.52 * yieldY + 0.6 * max(0, clearance - current.z);
    const wantPitch = 0.238 * tanh(3 * rise) * (rise < 0 ? clearToDescend : 1);
    pitch += (wantPitch - pitch) * (1 - exp(-dt * 3.2));
    bank += ((0.118 * yawRate) / maxYaw - bank) * (1 - exp(-dt * 4.3));
    attitude.set(bank, -heading, pitch);

    // Small paired-fin corrections displace the animal without pointing
    // its nose up or down at every encounter.
    lift += (0.21 * tanh(yieldY * 2.4) - lift) * (1 - exp(-dt * 5.2));
    slip += (0.14 * tanh(yieldZ * 2.3) - slip) * (1 - exp(-dt * 5.2));
    const horizontal = length * speed * cos(pitch);
    const vertical = length * speed * sin(pitch) + (lift < 0 ? clearToDescend * lift : lift);
    const lateral = horizontal * sin(heading) + slip;
    velocity.set(
      horizontal * cos(heading),
      clamp(vertical, -1.81 - current.y, 2.04 - current.y),
      clamp(lateral, min(0, clearance - current.z) * 3, max(0, 2.09 - current.z) * 3)
    );
    current.addScaledVector(velocity, dt);
    fish.beat(dt, hold ? 0 : min(1, drive + 0.48 * turning), yawRate / maxYaw, velocity.length() / length);
  }
  step(0);
  return { fish, step, observe, group: fish.group, velocity, heading: () => -heading, dismiss: () => (leaving = true) };
}

export function makeShoal(seed: number) {
  const group = new Group();
  const swimmers = shoal.map((n, i) => swimmer(n, i, seed));
  const fish = swimmers.map((s) => s.fish);
  for (const f of fish) group.add(f.group);
  let dismissed = false;
  return {
    group,
    fish,
    get dismissed() {
      return dismissed;
    },
    /** Their owner stocks the tank now: they climb out like any other fish. */
    dismiss(tuft?: Froth['tuft']) {
      if (dismissed) return;
      dismissed = true;
      for (const s of swimmers) {
        if (s.group.visible) tuft?.(s.group.position, s.group.scale.x, s.heading());
        s.dismiss();
      }
    },
    update(dt: number, others?: { group: Group }[],pilot?:Pilot) {
      for (const s of swimmers) s.observe(swimmers, others);
      for (const s of swimmers) s.step(dt,pilot);
    },
  };
}
