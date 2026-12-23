import { Vector3 } from 'three/webgpu';
import type { Site } from './substrate';

/**
 * What the limbs of a shrimp do, worked out here and handed to the shader as thirteen rows an animal
 * (batch.ts): where six feet and four chelae are, how two antennae lie, how the tail is bent.
 *
 * A foot is planted on the stone or the sand and stays there while the body goes on. It lifts when it
 * is stretched too far, if the legs next to it stand (Cruse's rules for crayfish and stick insects),
 * takes a short time that hardly depends on speed, and lands as far ahead as it had been left behind.
 * Everything is in body lengths, x to the head, y up, z to the right, as in caridina.ts.
 */
export const ROWS = 13;
/** Rows: 0 to 5 the feet (pair * 2, right side first), 6 to 9 the chelae, 10 and 11 the antennae, 12 the tail and swimmerets. */
export const FEELER = 10, TAIL = 12;

export type Spot = readonly [number, number, number];
export const hip = (i: number, side: number): Spot => [0.158 - 0.055 * i, 0.082, (0.054 + 0.004 * i) * side];
export const sole = (i: number, side: number): Spot => [0.219 - 0.118 * i, 0.006, (0.146 + 0.007 * i) * side];
export const heel = (i: number, side: number): Spot => [0.24 - 0.03 * i, 0.116, (0.034 - 0.003 * i) * side];
export const chela = (i: number, side: number): Spot => [0.318 + 0.012 * i, 0.03, (0.034 + 0.026 * i) * side];
export const socket = (side: number): Spot => [0.291, 0.18, 0.042 * side];
/** Lengths of the two links of a walking leg and of a cheliped. */
export const LEG = [0.083, 0.113] as const, ARM = [0.07, 0.076] as const;

const { sin, cos, exp, min, max, floor, hypot, PI } = Math;
const clamp = (x: number, a: number, b: number) => min(max(x, a), b);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fract = (x: number) => x - floor(x);
const dice = (a: number, b: number) => fract(sin(a * 12.9898 + b * 78.233) * 43758.5453);

export interface Walking {
  readonly point: Vector3; readonly forward: Vector3; readonly up: Vector3; readonly right: Vector3;
  readonly length: number; readonly site: Site; readonly phase: number;
  time: number; pace: number;
  /** Seconds into a flick of the tail, below 0 when there is none. */
  flight: number;
}

const FLIGHT = 0.42, STEP = 0.17, STRETCH = 0.046, CLEAR = 0.107;
/** Height over the ground, 0 to 1, and bend of the tail through a flick. */
export const hop = (t: number) => (t < 0 || t > FLIGHT ? 0 : sin(PI * (t / FLIGHT) ** 0.72));
export const flying = (t: number) => t >= 0 && t < FLIGHT;
/** How far of its way back a flick has come. */
export const dash = (t: number) => ease(0.03, FLIGHT, t) ** 0.6;

export class Limbs {
  readonly rows = new Float32Array(ROWS * 4);
  private readonly planted = Array.from({ length: 6 }, () => new Vector3());
  private readonly from = Array.from({ length: 6 }, () => new Vector3());
  private readonly goal = Array.from({ length: 6 }, () => new Vector3());
  /** Progress of a step, 1 when the foot stands. */
  readonly swing = new Float32Array(6).fill(1);
  private readonly rested = new Float32Array(6);
  private readonly pick = new Float32Array(4);
  private readonly bout = new Int32Array(4);
  private readonly reach = Array.from({ length: 4 }, () => new Vector3());
  private readonly world = new Vector3();
  private readonly near = new Vector3();
  private airborne = false;
  private swim = 0;
  private beat = 0;
  constructor(private readonly o: Walking) {
    for (let k = 0; k < 6; k++) { const s = sole(k >> 1, k % 2 ? -1 : 1); this.place(s[0], s[1], s[2], this.planted[k]); }
    for (let k = 0; k < 4; k++) { this.pick[k] = (k % 2) * 0.5 + (k >> 1) * 0.27; this.aim(k); this.rows.set(chela(k >> 1, k % 2 ? -1 : 1), (6 + k) * 4); }
  }
  /** On the ground under a place of the body's own space. */
  private place(x: number, y: number, z: number, out: Vector3): Vector3 {
    const { point, forward, up, right, length: l, site } = this.o;
    out.copy(point).addScaledVector(forward, x * l).addScaledVector(up, y * l).addScaledVector(right, z * l);
    if (site.kind === 'sand') out.y = site.height(out.x, out.z);
    else if (site.kind === 'rock') out.z = site.height(out.x, out.y);
    else out.x = -site.height(out.y, out.z);
    return out.addScaledVector(up, 0.004 * l);
  }
  private inside(p: Vector3, out: Vector3): Vector3 {
    const { point, forward, up, right, length: l } = this.o, d = this.near.copy(p).sub(point);
    return out.set(d.dot(forward) / l, d.dot(up) / l, d.dot(right) / l);
  }
  /** Where the next jab of a chela goes: anywhere on the ground before the mouth. */
  private aim(k: number) {
    const side = k % 2 ? -1 : 1, c = chela(k >> 1, side), n = ++this.bout[k], a = dice(n, k + this.o.phase), b = dice(n, k + 9 + this.o.phase);
    const out = this.inside(this.place(c[0] + 0.05 * (a - 0.6), 0, c[2] + 0.04 * (b - 0.5), this.world), this.reach[k]);
    out.y = clamp(out.y, -0.02, 0.06);
  }

  step(dt: number) {
    const { o, rows, swing, planted } = this, t = o.time, l = o.length, foot = this.world, air = flying(o.flight);
    // Legs. In flight they trail, folded; on landing each takes hold where it is.
    for (let k = 0; k < 6; k++) {
      const i = k >> 1, side = k % 2 ? -1 : 1, s = sole(i, side), r = k * 4;
      if (air) {
        const pull = 1 - exp(-dt / 0.05);
        rows[r] += (s[0] - 0.03 - rows[r]) * pull; rows[r + 1] += (0.022 - rows[r + 1]) * pull; rows[r + 2] += (s[2] * 0.72 - rows[r + 2]) * pull;
        continue;
      }
      if (this.airborne) { this.place(rows[r], 0, rows[r + 2], planted[k]); swing[k] = 1; this.rested[k] = 0.2 * dice(k, 3); }
      this.rested[k] += dt;
      const at = this.inside(planted[k], foot), ex = at.x - s[0], ez = at.z - s[2], off = hypot(ex, ez);
      if (swing[k] >= 1) {
        // Standing about, a foot now and then feels for a better place; the front pair most.
        const restless = this.rested[k] > 3 + 9 * dice(floor(t / 5), k + o.phase) * (1 + i);
        const free = [k - 2, k + 2, k ^ 1].every((j) => j < 0 || j > 5 || swing[j] >= 1);
        if ((off > STRETCH && free) || off > STRETCH * 1.75 || (restless && free)) {
          const a = restless && off < STRETCH ? 0.03 : 0;
          this.from[k].copy(planted[k]); swing[k] = 0; this.rested[k] = 0;
          this.goal[k].set(s[0] - clamp(ex, -0.06, 0.06) * 0.8 + a * (dice(t, k) - 0.3), 0, s[2] - clamp(ez, -0.04, 0.04) * 0.6 + a * (dice(t, k + 7) - 0.5));
        }
      }
      if (swing[k] < 1) {
        // The goal moves along with the body until the foot is down.
        const p = (swing[k] = min(swing[k] + dt / STEP, 1)), g = this.goal[k];
        this.place(g.x, 0, g.z, planted[k]);
        if (p < 1) planted[k].lerp(this.from[k], 1 - ease(0, 1, p)).addScaledVector(o.up, l * (0.034 - 0.004 * i) * sin(PI * p ** 0.85) ** 1.3);
        this.inside(planted[k], foot);
        // Lifted over a bump close to its hip, a foot goes round it: folded tighter, the knee would meet the belly.
        const h = hip(i, side), near = hypot(foot.x - h[0], foot.y - h[1]), wide = h[2] * side + Math.sqrt(max(CLEAR * CLEAR - near * near, 0));
        foot.z += side * max(wide - foot.z * side, 0) * sin(PI * p);
      }
      rows[r] = foot.x; rows[r + 1] = clamp(foot.y, -0.05, 0.075); rows[r + 2] = foot.z;
    }
    this.airborne = air;

    // Now and then, at rest, one antenna is bowed down and drawn through the chelae.
    const watch = floor(t / 11), busy = dice(watch, o.phase) < 0.4 && !air ? 1 : 0, into = t - watch * 11 - 2.2, groom = busy * ease(0, 0.4, into) * (1 - ease(3.1, 3.6, into)) * (1 - ease(0.35, 0.7, o.pace)), which = dice(watch, o.phase + 4) < 0.5 ? 1 : -1;
    for (const side of [1, -1]) {
      const r = (FEELER + (side > 0 ? 0 : 1)) * 4, w = o.phase + side, own = side === which ? groom : 0, live = 0.7 + 0.5 * o.pace;
      const yaw = live * (0.2 * sin(t * 0.83 + w) + 0.13 * sin(t * 1.94 + w * 3)) - 0.5 * own - (air ? 0.25 : 0);
      const pitch = live * (0.16 * sin(t * 1.07 + w * 2) + 0.09 * sin(t * 2.63 + w)) + 0.1 - 0.95 * own + (air ? 0.1 : 0);
      const now = 1 - exp(-dt / 0.11), late = 1 - exp(-dt / 0.24);
      rows[r] += (yaw - rows[r]) * now; rows[r + 1] += (pitch - rows[r + 1]) * now;
      rows[r + 2] += (rows[r] - rows[r + 2]) * late; rows[r + 3] += (max(rows[r + 1], -0.12) - rows[r + 3]) * late;
    }

    // Chelae: down, a scrape, up to the mouth, one after the other, several times a second.
    const eager = clamp(0.35 + 0.8 * sin(t * 0.61 + o.phase) + 0.35 * sin(t * 1.7), 0, 1) * (1 - 0.55 * o.pace);
    for (let k = 0; k < 4; k++) {
      const i = k >> 1, side = k % 2 ? -1 : 1, r = (6 + k) * 4, c = chela(i, side);
      const was = this.pick[k];
      this.pick[k] += dt * (0.55 + 1.9 * eager);
      if (floor(this.pick[k]) > floor(was)) this.aim(k);
      const x = fract(this.pick[k]), g = this.reach[k];
      // Quick to the ground, a short scrape towards the mouth, then up with it; held there a moment.
      const down = ease(0, 0.18, x) * (1 - ease(0.42, 0.66, x)), work = ease(0.05, 0.3, eager);
      let px = mix(0.292, g.x - 0.022 * ease(0.18, 0.42, x), down), py = mix(0.122, g.y + 0.006, down), pz = mix(0.014 * side, g.z, down);
      px = mix(c[0] - 0.012, px, work); py = mix(0.062, py, work); pz = mix(c[2], pz, work);
      if (groom > 0 && i === 1) {
        // Both second chelae hold the bowed antenna and slide out along it.
        const q = 0.05 + 0.09 * fract(into * 1.4 + (side > 0 ? 0 : 0.5)), a = rows[(FEELER + (which > 0 ? 0 : 1)) * 4 + 1], b = socket(which);
        px = mix(px, b[0] + q * cos(a), groom); py = mix(py, b[1] + q * sin(a) + 0.004, groom); pz = mix(pz, b[2] + 0.004 * side, groom);
      }
      if (air) { px = 0.27; py = 0.075; pz = c[2]; }
      // Never further than the arm is long.
      const h = heel(i, side), far = hypot(px - h[0], py - h[1], pz - h[2]), k1 = min(1, (0.98 * (ARM[0] + ARM[1])) / far);
      px = h[0] + (px - h[0]) * k1; py = h[1] + (py - h[1]) * k1; pz = h[2] + (pz - h[2]) * k1;
      const pull = 1 - exp(-dt / 0.022);
      rows[r] += (px - rows[r]) * pull; rows[r + 1] += (py - rows[r + 1]) * pull; rows[r + 2] += (pz - rows[r + 2]) * pull;
    }

    // The tail: a flick bends it under in a twentieth of a second and lets it out more slowly.
    const f = o.flight, snap = air ? ease(0, 0.06, f) * (1 - ease(0.1, 0.36, f)) : 0, fan = max(0, sin(t * 0.37 + o.phase * 2)) ** 3 * 0.5 + 0.16;
    this.swim += ((air ? 1 : fan * (1 - 0.5 * o.pace)) - this.swim) * (1 - exp(-dt / 0.15));
    this.beat += dt * 2 * PI * (1.3 + 3.4 * this.swim);
    rows[TAIL * 4] = 2.5 * snap + 0.05 * sin(t * 0.71 + o.phase) + 0.06 * groom; rows[TAIL * 4 + 1] = this.beat % (2 * PI); rows[TAIL * 4 + 2] = this.swim;
  }
}
