import { mixSeeds, unitAt } from '../genome/hash';
import type { Genome } from '../genome/genome';
import { oklch } from '../creature/palette';
import { Cilia, Eyepiece, Grains, Skins, Threads, type Illumination, type Ink } from './optics';

export const TAU = Math.PI * 2;
const { sin, cos, exp, sqrt, floor, max, min, PI, hypot, atan2 } = Math;
export const clamp = (x: number, a = 0, b = 1) => min(b, max(a, x));
export const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export type Point = { x: number; y: number };
export type Reading = [english: string, italian: string];

export const keyOf = (g: Genome) => g.seeds[1] === undefined ? g.seeds[0] : mixSeeds(g.seeds[0], g.seeds[1]);
export const ink = (l: number, c: number, h: number): Ink => oklch(l, c, ((h % 360) + 360) % 360).toArray() as unknown as Ink;
/** What a pigment takes out of white light, for the techniques with a bright field. */
export const absorb = (l: number, c: number, h: number, strength = 1): Ink => {
  const [r, g, b] = ink(l, c, h), top = max(r, g, b, .01);
  return [r, g, b].map(x => -Math.log(max(.02, x / top)) * strength) as unknown as Ink;
};

/** Random walk of one preparation: the same seed always starts the same way. */
export function walk(seed: number) {
  let n = seed >>> 0, i = 0;
  return () => unitAt(n, i++, 7001);
}

/** Smooth random values along a line: how a stain takes on a fibre, how thick a skin is. */
export const TABLE = Float32Array.from({ length: 2048 }, (_, i) => unitAt(77, i, 1499));
export const grit = (x: number) => { const i = floor(x), f = x - i; return lerp(TABLE[i & 2047], TABLE[(i + 1) & 2047], f * f * (3 - 2 * f)); };

export interface Life {
  light: Illumination;
  /** Half the field that holds the body as it wanders, stretches and pulls back, world units. The usual field where it says nothing. */
  reach?: number;
  /** Micrometres across two world units. */
  span: number;
  motus: Reading;
  /** Stirs the water: velocity at a point of the slide. */
  current?(x: number, y: number, out: Point): void;
  /** How crowded the drop is. */
  company?: Partial<Crowd>;
  /** Share of the depth of field: thick bodies need a softer one. */
  spread?: number;
  /** A point worth keeping in view when the lens closes in. */
  centre(out: Point): void;
  step(dt: number, bench: Bench, drop: Drop): void;
  draw(bench: Bench): void;
}

/** The buffers every family writes to. */
/** How much a layer can hold. A family that needs more says so, since every layer is sent to the GPU whole. */
export const ROOM = { grains: 2800, nuclei: 320, skins: 30000, cilia: 900, threads: 14000 };
export type Room = Partial<typeof ROOM>;

export class Bench {
  readonly eyepiece: Eyepiece;
  readonly grains: Grains;
  readonly nuclei: Grains;
  readonly skins: Skins;
  readonly cilia: Cilia;
  readonly threads: Threads;
  /** What the eyepiece shows: centre and half sides. A crowded family draws nothing outside it. */
  readonly view = { x: 0, y: 0, w: 2.6, h: 1.7 };
  constructor(light: Illumination, rows = 0, room: Room = {}) {
    const n = { ...ROOM, ...room };
    const e = this.eyepiece = new Eyepiece(light), f = e.focus;
    this.grains = new Grains(n.grains, f, false);
    this.nuclei = new Grains(n.nuclei, f, true);
    this.skins = new Skins(n.skins, f, rows);
    this.cilia = new Cilia(n.cilia, f);
    this.threads = new Threads(n.threads, f);
    for (const part of [this.skins, this.nuclei, this.grains, this.threads, this.cilia]) e.scene.add(part.mesh);
  }
  private get parts() { return [this.grains, this.nuclei, this.skins, this.cilia, this.threads]; }
  begin() { for (const p of this.parts) p.begin(); }
  end() { for (const p of this.parts) p.end(); }
}

interface Crowd { specks: number; bacteria: number; neighbours: number; ink: Ink; strength: number; still: boolean; /** Brownian jitter, 1 as a rule. */ shake: number }

/** The rest of the drop: debris at every depth, bacteria that run and tumble, a few passers-by. */
export class Drop {
  static readonly W = 4.4;
  static readonly H = 3.6;
  readonly crowd: Crowd;
  private x: number[] = [];
  private y: number[] = [];
  private z: number[] = [];
  private a: number[] = [];
  private until: number[] = [];
  private t = 0;
  private random: () => number;
  private flow = { x: 0, y: 0 };
  constructor(private key: number, crowd: Partial<Crowd> = {}) {
    this.crowd = { specks: 90, bacteria: 14, neighbours: 2, ink: [0, 0, 0], strength: 1, still: false, shake: 1, ...crowd };
    this.random = walk(key ^ 0x51f3);
    const { specks, bacteria, neighbours } = this.crowd;
    for (let i = 0; i < specks + bacteria + neighbours; i++) {
      this.x.push((unitAt(key, i, 900) * 2 - 1) * Drop.W);
      this.y.push((unitAt(key, i, 901) * 2 - 1) * Drop.H);
      this.z.push((unitAt(key, i, 902) * 2 - 1) * (i < specks ? 1.7 : i < specks + bacteria ? .35 : .6));
      this.a.push(unitAt(key, i, 903) * TAU);
      this.until.push(unitAt(key, i, 904) * 3);
    }
  }
  /** Moves the slide: the operator follows the subject. */
  shift(dx: number, dy: number) {
    for (let i = 0; i < this.x.length; i++) {
      // Matter far from the focal plane slides by at the same rate: the lens is telecentric.
      this.x[i] = wrap(this.x[i] + dx, Drop.W);
      this.y[i] = wrap(this.y[i] + dy, Drop.H);
    }
  }
  step(dt: number, current?: Life['current']) {
    this.t += dt;
    const { specks, bacteria } = this.crowd, { x, y, a, until, flow, random } = this;
    for (let i = 0; i < x.length; i++) {
      flow.x = flow.y = 0;
      current?.(x[i], y[i], flow);
      if (i < specks) {
        // Brownian jitter grows as the specks get smaller.
        const k = this.crowd.still ? 0 : this.crowd.shake * .02 * sqrt(dt) * (1.2 - unitAt(this.key, i, 905));
        x[i] += flow.x * dt + (random() - .5) * k;
        y[i] += flow.y * dt + (random() - .5) * k;
        a[i] += (random() - .5) * k * 6;
      } else if (i < specks + bacteria) {
        if (this.t > until[i]) { until[i] = this.t + .5 + 2.6 * random(); a[i] += (random() - .5) * 3.4; }
        const v = .1 + .14 * unitAt(this.key, i, 906);
        a[i] += (random() - .5) * sqrt(dt) * .8;
        x[i] += (cos(a[i]) * v + flow.x) * dt;
        y[i] += (sin(a[i]) * v + flow.y) * dt;
      } else {
        a[i] += (.5 * sin(this.t * .31 + i * 4) + .25 * sin(this.t * .83 + i)) * dt;
        const v = .13 + .1 * sin(this.t * .23 + i * 2) ** 2;
        x[i] += (cos(a[i]) * v + flow.x) * dt;
        y[i] += (sin(a[i]) * v + flow.y) * dt;
      }
      x[i] = wrap(x[i], Drop.W); y[i] = wrap(y[i], Drop.H);
    }
  }
  draw(b: Bench) {
    const { specks, bacteria, ink: colour, strength: s } = this.crowd, { x, y, z, a, key } = this;
    for (let i = 0; i < specks; i++) {
      const size = .007 + .034 * unitAt(key, i, 907) ** 5, n = 1 + floor(3.6 * unitAt(key, i, 908) ** 2);
      for (let k = 0; k < n; k++) {
        const at = a[i] + k * 2.3, d = k ? size * 1.25 : 0;
        b.grains.put(x[i] + cos(at) * d, y[i] + sin(at) * d, z[i], size * (k ? .8 : 1), s * (.03 + size * 5), colour, 0, .55 + .45 * unitAt(key, i, 909 + k), at);
      }
    }
    for (let i = specks; i < specks + bacteria; i++) {
      const l = .019 + .014 * unitAt(key, i, 907);
      b.grains.put(x[i], y[i], z[i], l, s * .13, colour, 0, .36, a[i] + .12 * sin(this.t * 11 + i));
    }
    for (let i = specks + bacteria; i < x.length; i++) {
      const r = .042 + .034 * unitAt(key, i, 907), roll = this.t * 1.7 + i;
      const px = x[i] + sin(roll) * r * .3 * -sin(a[i]), py = y[i] + sin(roll) * r * .3 * cos(a[i]);
      b.grains.put(px, py, z[i], r, s * .3, colour, .12, .62, a[i]);
      b.grains.put(px - cos(a[i]) * r * .2, py - sin(a[i]) * r * .2, z[i], r * .32, s * .2, colour);
      b.grains.put(px + cos(a[i] + .7 * sin(roll)) * r * .45, py + sin(a[i] + .7 * sin(roll)) * r * .45, z[i], r * .2, s * -.16, colour);
      b.threads.start(s * .06, colour);
      for (let j = 0; j <= 14; j++) {
        const t = j / 14, w = sin(t * 7 - this.t * 13) * r * .42 * t;
        b.threads.to(px + cos(a[i]) * (r + t * r * 2.4) - sin(a[i]) * w, py + sin(a[i]) * (r + t * r * 2.4) + cos(a[i]) * w, z[i], .0035);
      }
      b.threads.stop();
    }
  }
}
const wrap = (x: number, half: number) => x > half ? x - 2 * half : x < -half ? x + 2 * half : x;

/**
 * Steering of a free cell, and of the hand that follows it. The cell swims in the drop. The operator
 * brings the slide back a little late, so the subject wanders in the field while the water slides by.
 */
export class Swimmer {
  x = 0; y = 0; heading: number; roll = 0; speed = 0; turning = 0;
  /** -1 while backing off, +1 forward: cilia reverse with it. */
  sense = 1;
  /** 0 while the cell rests and grazes, 1 under way. */
  effort = 1;
  mode: 'swim' | 'back' | 'turn' | 'graze' = 'swim';
  private t = 0;
  private until: number;
  private want = 0;
  private random: () => number;
  constructor(key: number, private o: { speed: number; roll: number; wander: number; graze: number; startle: number; hold?: number }) {
    this.random = walk(key ^ 0x2e11);
    this.heading = TAU * unitAt(key, 1, 77);
    this.until = 3 + 5 * unitAt(key, 2, 77);
    this.roll = TAU * unitAt(key, 3, 77);
    this.speed = o.speed;
  }
  step(dt: number, drop: Drop) {
    const { o, random } = this;
    this.t += dt;
    if (this.t > this.until) {
      const roll = random();
      if (this.mode === 'swim') {
        this.mode = roll < o.startle ? 'back' : roll < o.startle + o.graze ? 'graze' : 'swim';
        this.until = this.t + (this.mode === 'back' ? 1 + .6 * random() : this.mode === 'graze' ? 5 + 6 * random() : 4 + 6 * random());
        this.want = (random() - .5) * o.wander;
      } else if (this.mode === 'back') {
        this.mode = 'turn'; this.until = this.t + 1.3 + random(); this.want = (random() < .5 ? -1 : 1) * (.7 + .5 * random());
      } else { this.mode = 'swim'; this.until = this.t + 5 + 7 * random(); this.want = (random() - .5) * o.wander; }
    }
    const v = this.mode === 'swim' ? 1 : this.mode === 'back' ? -.75 : this.mode === 'turn' ? .12 : .05;
    this.speed += (v * o.speed - this.speed) * (1 - exp(-dt * 2.2));
    this.sense += ((this.mode === 'back' ? -1 : 1) - this.sense) * (1 - exp(-dt * 5));
    this.effort += ((this.mode === 'graze' ? .35 : 1) - this.effort) * (1 - exp(-dt * 1.5));
    const turn = this.mode === 'back' || this.mode === 'graze' ? 0 : this.want + .16 * sin(this.t * .37);
    this.turning += (turn - this.turning) * (1 - exp(-dt * 1.6));
    this.heading += this.turning * dt;
    this.roll += o.roll * dt * (this.speed / (o.speed || 1)) + o.roll * .12 * dt;
    this.x += cos(this.heading) * this.speed * dt;
    this.y += sin(this.heading) * this.speed * dt;
    const pull = 1 - exp(-dt * (o.hold ?? 1.15)), dx = this.x * pull, dy = this.y * pull;
    this.x -= dx; this.y -= dy;
    drop.shift(-dx, -dy);
  }
  place(x: number, y: number, out: Point) {
    const c = cos(this.heading), s = sin(this.heading);
    out.x = this.x + x * c - y * s;
    out.y = this.y + x * s + y * c;
  }
}

/** A vacuole that fills slowly and empties at once. Its feeding canals swell while it is shut. */
export class Pump {
  constructor(private period: number, private phase: number) {}
  at(t: number) { const f = (t / this.period + this.phase) % 1; return { f, size: f < .93 ? Math.cbrt(f / .93) : 1 - ease((f - .93) / .035), canal: f < .3 ? 1 - f / .3 * .7 : .3 + .7 * ease((f - .55) / .38) * (f < .95 ? 1 : 1) }; }
}

/**
 * Loose bodies inside a cell, in the coordinates of a unit ball that the family maps to its shape. They
 * ride the stream, jitter, and push each other aside in three dimensions.
 */
export class Cytoplasm {
  readonly u: Float32Array;
  readonly v: Float32Array;
  readonly w: Float32Array;
  readonly r: Float32Array;
  private random: () => number;
  private out = { u: 0, v: 0, w: 0 };
  constructor(readonly n: number, key: number, readonly sx: number, readonly sy: number, readonly sz: number, size: (i: number) => number) {
    this.u = new Float32Array(n); this.v = new Float32Array(n); this.w = new Float32Array(n); this.r = new Float32Array(n);
    this.random = walk(key ^ 0x77a1);
    for (let i = 0; i < n; i++) {
      const a = TAU * unitAt(key, i, 801), z = unitAt(key, i, 802) * 2 - 1, d = .92 * Math.cbrt(unitAt(key, i, 803)), k = sqrt(1 - z * z);
      this.u[i] = d * k * cos(a); this.v[i] = d * k * sin(a); this.w[i] = d * z; this.r[i] = size(i);
    }
    for (let k = 0; k < 12; k++) this.settle();
  }
  step(dt: number, flow: (u: number, v: number, w: number, out: { u: number; v: number; w: number }, i: number) => void, jitter = .05) {
    const { u, v, w, out, random, sx, sy, sz } = this, k = jitter * sqrt(min(dt, .05));
    for (let i = 0; i < this.n; i++) {
      out.u = out.v = out.w = 0;
      flow(u[i], v[i], w[i], out, i);
      u[i] += out.u * dt + (random() - .5) * k / sx;
      v[i] += out.v * dt + (random() - .5) * k / sy;
      w[i] += out.w * dt + (random() - .5) * k / sz;
    }
    this.settle();
  }
  /** Bodies that must stay clear: the nucleus, a vacuole that swells. */
  readonly fixed: { u: number; v: number; w: number; r: number }[] = [];
  private settle() {
    const { u, v, w, r, n, sx, sy, sz } = this;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < i; j++) {
        const d = (r[i] + r[j]) * .95, dy = (v[i] - v[j]) * sy;
        if (dy > d || dy < -d) continue;
        const dx = (u[i] - u[j]) * sx, dz = (w[i] - w[j]) * sz, q = dx * dx + dy * dy + dz * dz;
        if (q >= d * d || q < 1e-9) continue;
        const k = (d / sqrt(q) - 1) * .3;
        u[i] += dx * k / sx; u[j] -= dx * k / sx; v[i] += dy * k / sy; v[j] -= dy * k / sy; w[i] += dz * k / sz; w[j] -= dz * k / sz;
      }
      for (const f of this.fixed) {
        const d = r[i] + f.r, dx = (u[i] - f.u) * sx, dy = (v[i] - f.v) * sy, dz = (w[i] - f.w) * sz, q = dx * dx + dy * dy + dz * dz;
        if (q >= d * d || q < 1e-9) continue;
        const k = (d / sqrt(q) - 1) * .5;
        u[i] += dx * k / sx; v[i] += dy * k / sy; w[i] += dz * k / sz;
      }
      const far = sqrt(u[i] * u[i] + v[i] * v[i] + w[i] * w[i]), room = max(.3, .97 - r[i] / min(sx, sy));
      if (far > room) { const k = room / far; u[i] *= k; v[i] *= k; w[i] *= k; }
    }
  }
}

/** Direction of the outline of a shape at the angle a of the unit circle: the outward normal. */
export function outward(place: (a: number, out: Point) => void, a: number, here: Point): number {
  place(a + .012, next); place(a - .012, before); place(a, here);
  return atan2(-(next.x - before.x), next.y - before.y);
}
const next = { x: 0, y: 0 }, before = { x: 0, y: 0 };
export const wave = (t: number, k: number) => sin(t * .73 + k * 1.9) * .6 + sin(t * 1.31 + k * 4.1) * .4;
export { sin, cos, exp, sqrt, floor, max, min, PI, hypot, atan2 };

/** Colours of a hue circle or ramp computed once: pigments are looked up in the frame loop. */
export const ramp = (n: number, at: (t: number) => Ink) => { const list = Array.from({ length: n }, (_, i) => at(i / n)); return (t: number) => list[floor(((t % 1) + 1) % 1 * n)]; };
export const CLEAR: Ink = [0, 0, 0];
