import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import type { Site } from './substrate';
import type { GrazerPose } from './batch';
import { dash, flying, hop, Limbs } from './limbs';

export type Kind = 'shrimp' | 'snails';
export interface Target {
  kind: Kind;
  index: number;
  position: Vector3;
  head: Vector3;
  length: number;
  yaw: number;
  pitch: number;
  span: number;
}
const { sin, cos, min, max, exp, atan2, PI } = Math;

export class Grazer implements GrazerPose, Target {
  readonly forward = new Vector3();
  readonly up = new Vector3();
  readonly right = new Vector3();
  readonly point = new Vector3();
  /** Where it stands, or would stand: the ground under it in a flick. */
  readonly foot = new Vector3();
  readonly position = new Vector3();
  readonly head = new Vector3();
  readonly variant: number;
  readonly dye: number;
  readonly span: number;
  readonly shrimp: boolean;
  readonly phase: number;
  readonly rate: number;
  readonly arm: number;
  readonly sense: number;
  private readonly last = new Vector3();
  yaw = 0;
  pitch = 0;
  angle = 0;
  gait = 0;
  time = 0;
  pace = 0;
  forage = 0;
  /** Seconds into a flick of the tail; below 0, seconds until the next. */
  flight: number;
  readonly limbs?: Limbs;
  private readonly level = new Vector3();
  private readonly way = new Vector3();
  a = 0;
  b = 0;
  constructor(
    readonly kind: Kind,
    readonly index: number,
    readonly length: number,
    readonly site: Site,
    seed: number
  ) {
    this.shrimp = kind === 'shrimp';
    const gene = (i: number) => unitAt(seed + (this.shrimp ? 612 : 824), index, i);
    this.variant = gene(0);
    this.dye = gene(1);
    this.phase = gene(2) * 2 * PI;
    this.rate = (this.shrimp ? 0.238 : 0.089) * (0.774 + 0.469 * gene(3));
    this.arm = 0.617 + 0.283 * gene(4);
    this.sense = index && gene(5) < 0.5 ? -1 : 1;
    this.angle = index ? this.phase : this.shrimp ? -0.276 : 0.18;
    this.time = this.phase;
    this.forage = this.time * 2;
    this.span = length * (this.shrimp ? 1.073 : 1.48);
    this.flight = -6 - 50 * gene(6);
    this.step(0);
    if (this.shrimp) this.limbs = new Limbs(this);
    this.last.copy(this.point);
    this.chooseAngle();
  }
  chooseAngle() {
    const rock = this.site.kind === 'rock';
    if (this.site.kind === 'glass') {
      this.yaw = -0.46;
      this.pitch = 0.07;
      return;
    }
    if (!rock) {
      this.yaw = this.shrimp ? 0.248 : 0.174;
      this.pitch = this.shrimp ? 0.234 : 0.286;
      return;
    }
    // Keep the ray through the wet front pane and away from silicone.
    // On a rock the animal is often vertical. Maximise the side view
    // subject to a clear path, without chasing each turn of the shell.
    const p = this.position;
    let best = -Infinity;
    this.yaw = 0;
    this.pitch = 0.105;
    for (let i = -5; i <= 5; i++)
      for (let j = -2; j <= 5; j++) {
        const yaw = i * 0.147,
          pitch = j * 0.112;
        const direction = this.head.set(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
        const depth = (2.503 - p.z) / direction.z;
        if (Math.abs(p.x + depth * direction.x) > 5.586) continue;
        const exit = p.y + depth * direction.y;
        if (exit > 2.281 || exit < -1.928) continue;
        const cosine = direction.dot(this.up);
        if (cosine < 0.396) continue;
        let free = true;
        for (let step = 0.039; step < depth; step *= 1.523) {
          const z = this.site.height(p.x + step * direction.x, p.y + step * direction.y);
          if (z > p.z + step * direction.z - 0.031) {
            free = false;
            break;
          }
        }
        if (!free) continue;
        const rank = Math.abs(direction.dot(this.right)) - 0.061 * (yaw * yaw + pitch * pitch) + cosine * 0.241 + 0.078 * pitch;
        if (rank > best) {
          this.yaw = yaw;
          this.pitch = pitch;
          best = rank;
        }
      }
  }
  step(dt: number) {
    const site = this.site;
    this.time += dt;
    const t = this.time;
    const urge = sin(t * 0.926 + this.phase) + 0.52 * cos(t * 2.071);
    const speed = this.shrimp ? 0.017 + 0.973 / (1 + exp(-6.4 * (urge - 0.235))) : 0.673 + 0.287 * sin(t * 0.429);
    if (this.shrimp && dt > 0) {
      // Startled by nothing we can see, a shrimp flicks its tail and shoots back the way it came.
      const was = this.flight, far = min(1.35 * this.length, 1.25 * site.radius) / site.radius;
      this.flight += dt;
      this.angle -= far * (dash(this.flight) - dash(was));
      if (this.flight > 1.4) this.flight = -28 - 45 * unitAt(this.index + 77, Math.floor(t), 3);
    }
    this.angle += dt * this.rate * speed * (this.flight > 0 ? 0 : 1);
    const sa = sin(this.angle),
      ca = cos(this.angle),
      dir = this.sense;
    const a = (this.a = site.x + dir * site.radius * sa);
    const b = (this.b = site.y + site.radius * this.arm * ca);
    const r = this.length * (this.shrimp ? 0.316 : 0.359);
    const at = site.height,
      h = at(a, b);
    const slopeA = (at(a + r, b) - at(a - r, b)) / (2 * r);
    const slopeB = (at(a, b + r) - at(a, b - r)) / (2 * r);
    const turn = atan2(-this.arm * sa, dir * ca) + (this.shrimp ? 0.091 : 0.057) * sin(t * 0.819 + this.phase);
    const u = cos(turn),
      v = sin(turn),
      along = u * slopeA + v * slopeB;
    const support =
      0.25 *
      (at(a + r * u, b + r * v) +
        at(a - r * u, b - r * v) +
        at(a + r * v * 0.58, b - r * u * 0.58) +
        at(a - r * v * 0.58, b + r * u * 0.58));
    const q = h * 0.29 + support * 0.71;
    if (site.kind === 'sand') {
      this.point.set(a, q, b);
      this.up.set(-slopeA, 1, -slopeB);
      this.forward.set(u, along, v);
    } else if (site.kind === 'rock') {
      this.point.set(a, b, q);
      this.up.set(-slopeA, -slopeB, 1);
      this.forward.set(u, v, along);
    } else {
      this.point.set(-q, a, b);
      this.up.set(-1, 0, 0);
      this.forward.set(0, u, v);
    }
    this.forward.normalize();
    this.up.normalize();
    if (this.shrimp) {
      // The body has weight: it tilts and turns a little after the ground does.
      const soon = this.limbs ? 1 - exp(-dt / 0.14) : 1;
      this.up.copy(this.level.lerp(this.up, soon)).normalize();
      this.forward.copy(this.way.lerp(this.forward, soon)).addScaledVector(this.up, -this.forward.dot(this.up)).normalize();
    }
    this.right.crossVectors(this.forward, this.up).normalize();
    this.point.addScaledVector(this.up, this.shrimp ? 0.00063 : 0.00037);
    this.foot.copy(this.point);
    // It breathes, sinks a little on its legs as it walks, and leaves the ground in a flick.
    if (this.shrimp) this.point.addScaledVector(this.up, this.length * (0.006 * sin(t * 1.3 + this.phase) - 0.007 * this.pace + 0.62 * hop(this.flight)));
    this.position
      .copy(this.point)
      .addScaledVector(this.up, this.length * (this.shrimp ? 0.171 : 0.412))
      .addScaledVector(this.forward, this.length * (this.shrimp ? 0.041 : 0.039));
    this.head
      .copy(this.point)
      .addScaledVector(this.forward, this.length * (this.shrimp ? 0.265 : 0.33))
      .addScaledVector(this.up, this.length * (this.shrimp ? 0.179 : 0.236));
    if (dt > 0) {
      const stride = this.point.distanceTo(this.last) / this.length;
      const pace = flying(this.flight) ? 0 : min(1, Math.sqrt((stride / dt) * 7.41));
      this.pace += (pace - this.pace) * (1 - exp(-12 * dt));
      this.gait += this.shrimp ? (stride * 2 * PI) / (0.144 * max(0.164, this.pace)) : stride * 17.3 + dt * 0.86;
      this.forage += dt * (10.73 + 3.481 * sin(t * 0.751) + 1.753 * cos(t * 2.98)) * (1 - 0.37 * this.pace);
    }
    this.last.copy(this.point);
    if (dt > 0) this.limbs?.step(dt);
  }
}
