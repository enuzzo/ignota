import { Vector3, type Group } from 'three/webgpu';
import { Swing } from './glide';
import type { Animal } from './view';

const { abs, atan2, exp, cos, sin, min, max, hypot } = Math;
const limit = (x: number, range: number) => max(-range, min(range, x));
const signed = (x: number) => atan2(sin(x), cos(x));
/** How far a fish is minded by the one that is ridden, squared. */
const SIGHT = 12;
const axes = ['x', 'z', 'y'] as const;
type Axis = (typeof axes)[number];

export interface Habitat {
  bed: (x: number, z: number) => number;
  gap: (x: number, y: number, z: number, radius: number) => number;
}

// A player borrows an actual animal. Its transform, velocity and visual
// presence to other fish must survive both changes of control.
export class Pilot {
  target?: Animal;
  free = false;
  position = new Vector3();
  sensitivity = 1;
  power = 1;
  lens = 1;
  rise = 0;
  manual = false;
  forward = 0;
  side = 0;
  bearing = 0;
  elevation = 0;
  yaw = 0;
  pitch = 0;
  roll = 0;
  rate = 0;
  speed = 0;
  velocity = new Vector3();
  private impulse = new Vector3();
  private avoid = new Vector3();
  private phase = 0;
  private observing = true;
  /** The line of sight, and how far to the side of its course the fish is looking. */
  private azimuth = new Swing();
  private altitude = new Swing();
  private aside = 0;
  private gaze = new Vector3();
  private radius = 0.1;

  constructor(private habitat: Habitat) {}

  get heading() {
    return this.azimuth.value;
  }
  get inclination() {
    return this.altitude.value;
  }
  get active() {
    return this.free || !!this.target;
  }
  controls(group: Group) {
    return this.manual && this.target?.group === group;
  }

  board(animal?: Animal) {
    this.free = false;
    this.power = this.lens = 1;
    this.target = animal;
    this.school();
    if (!animal) return;
    this.yaw = animal.group.rotation.y;
    this.pitch = animal.group.rotation.z;
    this.roll = animal.group.rotation.x;
    this.azimuth.set((this.bearing = this.yaw));
    this.altitude.set((this.elevation = limit(this.pitch * 0.48 - 0.105, 0.34)));
    this.aside = 0;
    this.radius = 0.041 + animal.group.scale.x * 0.426;
    this.rate = 0;
    this.velocity.set(0, 0, 0);
  }

  explore(eye: Vector3, yaw: number, pitch: number) {
    this.board();
    this.manual = this.free = true;
    this.observing = false;
    this.position.copy(eye);
    this.azimuth.set((this.bearing = this.yaw = yaw));
    this.altitude.set((this.elevation = this.pitch = pitch));
    this.velocity.set(0, 0, 0);
    this.radius = 0.074;
  }

  magnify(factor: number) {
    this.power = max(0.72, min(5, this.power * factor));
  }

  school() {
    this.manual = false;
    this.observing = true;
    this.side = this.forward = this.rise = 0;
    this.bearing = this.heading;
    this.elevation = this.inclination;
  }

  /** From here on the hand says where to look, beginning with what is in view: the first touch does not swing the lens. */
  private attend() {
    if (!this.observing) return;
    this.observing = false;
    this.bearing = this.heading;
    this.elevation = this.inclination;
  }

  look(x: number, y: number) {
    if (!x && !y) return;
    this.attend();
    this.bearing = signed(this.bearing + (x * this.sensitivity) / this.lens);
    this.elevation = limit(this.elevation + (y * this.sensitivity) / this.lens, 1.485);
  }

  take() {
    const a = this.target;
    if (!a || this.manual) return;
    this.manual = true;
    this.attend();
    this.velocity.set(0.33, 0, 0).applyQuaternion(a.group.quaternion);
  }

  // The horizon has its own damped frame. A fast start is a body motion,
  // never an instruction to roll the borrower's head or spin the lens.
  // A fish swings its head once a second as it swims: left to itself the view rides over
  // that, and the further it is off the more it hurries. Under a finger it answers at once.
  private stabilise(dt: number) {
    const own = this.observing, off = own ? min(1, abs(signed(this.bearing - this.heading)) / 1.3) : 1;
    const pace = own ? 2 + 3 * off * off : 40;
    this.azimuth.step(this.bearing, dt, pace, own ? 1.3 : 3.6, own ? 4.6 : undefined);
    this.altitude.step(this.elevation, dt, own ? 2.6 : 40, own ? 0.6 : 2.74, own ? 2 : undefined);
    this.lens += (this.power - this.lens) * (1 - exp(-dt * 12));
  }

  private clearance(p: Vector3) {
    const radius = this.radius;
    return min(
      radius,
      6 - abs(p.x),
      2.5 - abs(p.z),
      2.68 - p.y,
      p.y - this.habitat.bed(p.x, p.z),
      this.habitat.gap(p.x, p.y, p.z, radius)
    );
  }

  // Resolve components independently to slide along the glass. A large
  // swimmer already closer than its turning radius can always move away.
  private displace(p: Vector3, axis: Axis, dt: number) {
    const value = this.velocity[axis];
    if (abs(value) < 1e-6) return;
    const from = p[axis],
      gap = this.clearance(p);
    p[axis] += value * dt;
    if (this.clearance(p) < gap - 1e-6) {
      p[axis] = from;
      this.velocity[axis] = 0;
    }
  }

  step(dt: number, animals: Animal[]) {
    if (this.free) {
      this.stabilise(dt);
      const s = sin(this.heading),
        c = cos(this.heading);
      const h = this.forward * cos(this.inclination);
      this.impulse.set(c * h + s * this.side, this.rise + this.forward * sin(this.inclination), -s * h + c * this.side);
      this.impulse.clampLength(0, 1).multiplyScalar(1.64 / Math.sqrt(this.lens));
      this.velocity.lerp(this.impulse, 1 - exp(-dt * 9));
      // A long frame must not carry the lens through a narrow branch.
      const n = max(1, Math.ceil((dt * this.velocity.length()) / 0.038));
      for (let i = 0; i < n; i++) for (const axis of axes) this.displace(this.position, axis, dt / n);
      return;
    }
    if (!this.target || !this.manual) return;
    const g = this.target.group,
      a = g.rotation;
    const length = g.scale.x;
    this.phase += dt * 4.6;
    this.stabilise(dt);
    const p = g.position;
    // Saccades of the eye lead the turn. Shoulders and peduncle follow.
    const angle = signed(this.heading - this.yaw);
    const turn = limit(angle * (1 - exp(-dt * 9)), dt * (4.7 - 1.18 * length));
    this.yaw = signed(this.yaw + turn);
    this.rate += (turn / max(0.001, dt) - this.rate) * (1 - exp(-dt * 9));
    this.pitch += (this.inclination * 0.84 - this.pitch) * (1 - exp(-dt * 7.8));
    this.roll += (limit(-this.rate * 0.061, 0.23) - this.side * 0.1 - this.roll) * (1 - exp(-dt * 7.6));
    a.set(this.roll, this.yaw, this.pitch);
    const c = cos(this.yaw),
      s = sin(this.yaw);
    const span = 1 / max(1, hypot(this.forward, this.side, this.rise));
    const pace = (0.79 + 0.81 * min(0.97, length)) * span;
    const drive = pace * this.forward * (this.forward < 0 ? 0.54 : 1) * (0.96 + 0.095 * sin(this.phase));
    const scull = pace * this.side * 0.71;
    const h = drive * cos(this.inclination);
    this.impulse.set(c * h + s * scull, drive * sin(this.inclination) + this.rise * pace * 0.74, -s * h + c * scull);
    this.avoid.setScalar(0);
    for (const other of animals) {
      const o = other.group;
      if (g === o || !o.visible) continue;
      const r = length * 0.24 + 0.245 * o.scale.x;
      const d2 = o.position.distanceToSquared(p);
      if (d2 >= r * r) continue;
      const d = Math.sqrt(d2);
      const strength = ((r - d) * 4) / (d + 0.001);
      this.avoid.x += (p.x - o.position.x) * strength;
      this.avoid.y += (p.y - o.position.y) * strength;
      this.avoid.z += (p.z - o.position.z) * strength;
    }
    this.impulse.add(this.avoid.clampLength(0, 0.62));
    this.velocity.lerp(this.impulse, 1 - exp(-dt * (this.impulse.lengthSq() > 0.05 ? 7.4 : 6.44)));
    for (const axis of axes) this.displace(p, axis, dt);
    this.speed = this.velocity.length();
  }

  /** What a fish that swims by itself looks at. Asked once it has moved: the picture shows where it is, not where it was. */
  watch(dt: number, animals: Animal[]) {
    if (!this.target || this.manual) return;
    const g = this.target.group, a = g.rotation;
    this.yaw += signed(a.y - this.yaw) * (1 - exp(-dt * 11));
    this.pitch += (a.z - this.pitch) * (1 - exp(-dt * 7));
    this.roll += (a.x - this.roll) * (1 - exp(-dt * 6));
    // Keep the school in the visual field. A distant animal subtends
    // a smaller angle than a neighbour. Let the user break fixation
    // without taking the animal out of its autonomous gait.
    if (this.observing) {
      const c = cos(a.y), s = sin(a.y), p = g.position;
      const gaze = this.gaze.set(c * 0.88, -0.224, -s * 0.88 - 0.627);
      for (const other of animals) {
        if (!other.group.visible || other.group === g || !other.genome.plan.pisces) continue;
        const o = other.group.position;
        const dx = o.x - p.x, dy = o.y - p.y, dz = o.z - p.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > SIGHT || d2 < 0.001) continue;
        const d = Math.sqrt(d2);
        // Nobody enters or leaves its attention all at once.
        const weight = (max(0, 0.64 + (dx * c - dz * s) / d) * other.group.scale.x * (1 - d2 / SIGHT) ** 2) / (d * (0.42 + d2));
        gaze.x += dx * weight;
        gaze.y += dy * weight;
        gaze.z += dz * weight;
      }
      // How far to the side: most for what is abeam, nothing for what is right behind, on either side of which it would have to
      // choose. An angle that is cut at a limit changes sides there in one picture, and takes the view with it.
      const lateral = -gaze.x * s - gaze.z * c, level = hypot(gaze.x, gaze.z);
      this.aside += ((1.12 * lateral) / hypot(level, 0.35) - this.aside) * (1 - exp(-dt * 1.6));
      this.bearing = a.y + this.aside;
      this.elevation = limit(atan2(gaze.y, max(0.35, level)) * 0.54 - 0.105 + 0.18 * this.pitch, 0.41);
    }
    this.stabilise(dt);
  }
}

// The first input takes over the animal, while looking alone leaves its
// own swimming decisions intact. The pad and keyboard use the same axes.
export function swimInput(canvas: HTMLCanvasElement, pilot: Pilot, manual: (on: boolean) => void) {
  const keys = new Set<string>();
  const bindings = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'KeyQ', 'KeyE'];
  const touch = document.createElement('div');
  touch.id = 'swim-pad';
  touch.innerHTML = '<i></i>';
  document.body.append(touch);
  let pad = -1,
    gaze = -1,
    px = 0,
    py = 0,
    ox = 0,
    oy = 0;
  let pinch = -1,
    zx = 0,
    zy = 0;
  const distance = () => max(8, hypot(zx - px, zy - py));
  const knob = touch.querySelector('i')!;
  const clear = () => {
    keys.clear();
    pilot.side = pilot.forward = pilot.rise = 0;
    pad = gaze = pinch = -1;
    canvas.classList.remove('looking');
    touch.classList.remove('active');
    knob.style.transform = '';
  };
  function take() {
    if (!pilot.manual) {
      pilot.take();
      manual(true);
    }
  }
  function key(e: KeyboardEvent, on: boolean) {
    if (!pilot.active || !bindings.includes(e.code)) return;
    if (
      on &&
      (e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target instanceof HTMLInputElement ||
        document.querySelector('#aquatic-atlas[open]'))
    )
      return;
    if (!on && !keys.has(e.code)) return;
    e.preventDefault();
    e.stopPropagation();
    if (on) {
      keys.add(e.code);
      take();
    } else keys.delete(e.code);
    const axis = (k: string, a: string) => Number(keys.has('Key' + k) || keys.has('Arrow' + a));
    pilot.rise = Number(keys.has('KeyE')) - Number(keys.has('KeyQ'));
    pilot.forward = axis('W', 'Up') - axis('S', 'Down');
    pilot.side = axis('D', 'Right') - axis('A', 'Left');
  }
  addEventListener('keydown', (e) => key(e, true), true);
  addEventListener('keyup', (e) => key(e, false), true);
  addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  document.addEventListener('focusin', (e) => {
    if (e.target instanceof Element && e.target.closest('dialog,input')) clear();
  });
  function down(e: PointerEvent) {
    if (!pilot.active) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const x = e.clientX,
      y = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse' && x < innerWidth * 0.46 && pad === -1) {
      pad = e.pointerId;
      ox = x;
      oy = y;
      touch.style.left = x + 'px';
      touch.style.top = y + 'px';
      touch.classList.add('active');
    } else {
      if (gaze !== -1 && e.pointerType !== 'mouse') {
        pinch = e.pointerId;
        zx = x;
        zy = y;
      } else {
        gaze = e.pointerId;
        px = x;
        py = y;
        canvas.classList.add('looking');
      }
    }
  }
  function move(e: PointerEvent) {
    if (!pilot.active) return;
    e.stopImmediatePropagation();
    const x = e.clientX,
      y = e.clientY;
    if (e.pointerId === pad) {
      const dx = x - ox,
        dy = y - oy,
        r = hypot(dx, dy);
      if (r > 4) take();
      const amp = max(0, min(1, (r - 4) / 39)) / max(1, r);
      pilot.forward = -dy * amp;
      pilot.side = dx * amp;
      knob.style.transform = 'translate(' + dx * amp * 39 + 'px,' + dy * amp * 39 + 'px)';
      return;
    }
    if (e.pointerId !== gaze && e.pointerId !== pinch) return;
    if (pinch !== -1) {
      const before = distance();
      if (e.pointerId === pinch) {
        zx = x;
        zy = y;
      } else {
        px = x;
        py = y;
      }
      pilot.magnify(distance() / before);
      return;
    }
    const k = e.pointerType === 'mouse' ? 0.00275 : 2.56 / max(366, min(innerWidth, innerHeight * 1.54));
    pilot.look((px - x) * k, (py - y) * k * 0.83);
    px = x;
    py = y;
  }
  function up(e: PointerEvent) {
    if (!pilot.active) return;
    e.stopImmediatePropagation();
    if (e.pointerId === pad) {
      pad = -1;
      pilot.forward = pilot.side = 0;
      touch.classList.remove('active');
      knob.style.transform = '';
    }
    if (e.pointerId === pinch) pinch = -1;
    if (e.pointerId === gaze) {
      gaze = pinch;
      pinch = -1;
      px = zx;
      py = zy;
      if (gaze < 0) canvas.classList.remove('looking');
    }
  }
  canvas.addEventListener('pointerdown', down, true);
  canvas.addEventListener('pointermove', move, true);
  canvas.addEventListener('pointerup', up, true);
  canvas.addEventListener('pointercancel', up, true);
  canvas.addEventListener('lostpointercapture', up, true);
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!pilot.active) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      pilot.magnify(Math.exp(limit(-e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 0.009 : 0.0018), 0.41)));
    },
    { capture: true, passive: false }
  );
  return { clear };
}
