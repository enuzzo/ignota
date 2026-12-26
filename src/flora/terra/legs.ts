import { type Color, Vector3 } from 'three/webgpu';
import { bone } from './bones';
import { spot } from './born';
import { groundAt } from './footing';
import type { Gauge } from './gauge';
import { blade, clamp01, ease, lerp, V } from './props';
import { STRIDE, UP, Weave } from './weave';

/**
 * Legs of the land's arthropods: how they are built, where they may be, and how they walk.
 *
 * A leg is coxa, femur, tibia and a tarsus of three parts, and it lies in a plane that turns about its socket.
 * Everything that keeps it out of the body is decided before the first step: `Roof` is the underside of
 * what the animal carries, in both poses, and `fitLeg` finds the lengths that keep the whole leg under it, or
 * outside its rim, wherever the foot may go. Neighbours cannot cross because their planes open like a fan and no
 * foot leaves its own sector. `Walk` then moves the body with a will and a weight, and lifts the feet by the rules
 * found in stick insects (Cruse): a leg does not lift while a neighbour is in the air, a leg that lands calls the
 * one in front, a leg at the end of its reach goes first. Swings last about the same at every speed, stances do
 * not: from that alone come the wave when slow, then fours, then the tripod.
 *
 * The frame of the body: x to the head, y up, z to the right.
 */

/** Bones of one leg: coxa, femur, tibia, and three of the tarsus. */
export const LEG_BONES = 6;
/** How the length of the tarsus is shared, ankle to claw. */
const PARTS = [0.42, 0.3, 0.28] as const;
/** Bends of its three parts over the ground when it stands. */
const FLAT = [0.42, 0.2, 0.06] as const;
/** How high a foot may be lifted over the ground, against the height of the body. */
const LIFT = 0.15;
/** How far a coxa swings up when its leg works over the ground. */
const RAISE = 0.8;
/** What the joints allow, degrees, bent down (-) or up (+). */
const LIMITS = [[-75, 110], [-165, -12], [-40, 125], [-75, 60], [-75, 60]] as const;

export interface LegPlan {
  side: number;
  /** The socket, in the frame of the body. */
  hip: Vector3;
  /** Where it points at rest, radians from the side towards the head, and how far it may turn from there. */
  az: number;
  sweep: number;
  coxa: number;
  /** Slope of the coxa in the plane of the leg. */
  slope: number;
  femur: number;
  tibia: number;
  tarsus: number;
  /** Distance of the ankle from the socket, seen from above, at rest. It may go from 0.84 to 1.17 of it. */
  out: number;
  /** Room left between the leg and the disguise in the worst pose, world units. Negative: they touch. */
  room: number;
  /** A leg that feels about instead of walking (the second pair of a harvestman). */
  feels?: boolean;
}

/** The underside of what the animal carries: for each place under it, the lowest height it ever has. */
export class Roof {
  private readonly n: number;
  private low: Float32Array;
  constructor(private half = 1.6, private cell = 0.02) {
    this.n = Math.ceil(2 * half / cell);
    this.low = new Float32Array(this.n * this.n).fill(Infinity);
  }

  /** Takes in a woven part in its two poses and between them. `give` is how far it may still sink at a place. */
  add(rest: Weave, closed: Weave, give: (x: number) => number = () => 0): this {
    const a = rest.data, b = closed.data;
    for (let i = 0; i < rest.count; i++) for (const k of [0, 0.5, 1]) {
      const o = i * STRIDE, x = lerp(a[o], b[o], k), y = lerp(a[o + 1], b[o + 1], k) - give(x), z = lerp(a[o + 2], b[o + 2], k);
      const u = Math.floor((x + this.half) / this.cell), v = Math.floor((z + this.half) / this.cell);
      if (u >= 0 && v >= 0 && u < this.n && v < this.n) this.low[v * this.n + u] = Math.min(this.low[v * this.n + u], y);
    }
    return this;
  }

  /** Widens everything by one cell: the thickness of a leg, and the gaps between the points. */
  swell(): this {
    const n = this.n, from = this.low, to = new Float32Array(from.length).fill(Infinity);
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
      const y = from[v * n + u];
      if (y === Infinity) continue;
      for (let j = Math.max(0, v - 1); j <= Math.min(n - 1, v + 1); j++) for (let i = Math.max(0, u - 1); i <= Math.min(n - 1, u + 1); i++) to[j * n + i] = Math.min(to[j * n + i], y);
    }
    this.low = to;
    return this;
  }

  over(x: number, z: number): number {
    const u = Math.floor((x + this.half) / this.cell), v = Math.floor((z + this.half) / this.cell);
    return u >= 0 && v >= 0 && u < this.n && v < this.n ? this.low[v * this.n + u] : Infinity;
  }
}

export interface LegWish {
  hip: Vector3;
  az: number;
  sweep: number;
  coxa: number;
  slope?: number;
  tarsus: number;
  /** Height of the body's origin over the ground, and how far the foot would like to stand. */
  stand: number;
  reach: number;
  /** Knee over the socket, against `stand`; share of the way out where it stands. */
  knee: number;
  mid: number;
  /** Half the thickness of the femur and of the tibia, hairs included. */
  thick: [number, number];
}

/** A weave that only wants the shape: a third of the detail, no colours. */
export class Rough extends Weave {
  override grid(columns: number, rows: number, size: [number, number], at: (u: number, v: number, out: Vector3) => void, wrap = false) {
    super.grid(Math.max(4, Math.ceil(columns / 3)), Math.max(3, Math.ceil(rows / 3)), size, at, wrap);
  }
}

const STEPS = 90, STEP = 0.02;

/** Tries a few hundred legs in a roof, over the whole ground the foot may use, and keeps the one nearest to the wish. */
export function fitLeg(roof: Roof, w: LegWish): Omit<LegPlan, 'side'> {
  const slope = w.slope ?? -0.25, tx = w.coxa * Math.cos(slope), ty = w.coxa * Math.sin(slope), turns = 5;
  // Along each direction the leg may take, on both sides of the body: how high it may go at each distance.
  const profile = new Float32Array(turns * STEPS).fill(Infinity);
  for (let a = 0; a < turns; a++) for (const side of [-1, 1]) {
    const az = w.az + w.sweep * 1.08 * (a / (turns - 1) * 2 - 1), ox = Math.sin(az), oz = Math.cos(az) * side;
    for (let k = 0; k < STEPS; k++) profile[a * STEPS + k] = Math.min(profile[a * STEPS + k], roof.over(w.hip.x + ox * (k + 0.5) * STEP, w.hip.z * side + oz * (k + 0.5) * STEP) - w.hip.y);
  }
  const roomAt = (a: number, r: number, y: number) => { const k = Math.floor(r / STEP); return k < STEPS ? profile[a * STEPS + k] - y : Infinity; };
  // The ankle over the ground: standing, on a stone with the body low, and at the top of a swing.
  const floor = -w.stand - w.hip.y, heights = [floor - 0.05, floor + 0.06 + 0.12 * w.stand, floor + LIFT * w.stand + w.tarsus * 0.8];
  let best: Omit<LegPlan, 'side'> | null = null, least = Infinity;
  for (const far of [0.92, 1.05, 1.2, 1.38, 1.6, 1.85]) for (const mid of [0.4, 0.5, 0.6, 0.72]) for (const up of [-0.22, -0.08, 0.06, 0.2, 0.35, 0.52, 0.74, 1]) {
    const out = w.reach * far, kx = tx + (out - tx) * mid, ky = ty + up * w.stand;
    const A = Math.hypot(kx - tx, ky - ty), B = Math.hypot(out - kx, floor + w.tarsus * 0.12 - ky);
    if (B < A * 0.75 || B > A * 1.9) continue;
    const wish = 2.4 * (far - 1.05) ** 2 + 1.5 * (up - w.knee) ** 2 + 1.2 * (mid - w.mid) ** 2;
    if (wish >= least) continue;
    let room = Infinity, fits = true;
    for (const share of [0.84, 0.94, 1.07, 1.17]) for (const y of heights) {
      // The top of a swing is in its middle: the foot is not at the ends of its reach then.
      if (y === heights[2] ? share < 0.9 || share > 1.1 : share > 0.9 && share < 1.1) continue;
      const dx = out * share - tx, dy = y - ty, L = Math.hypot(dx, dy);
      if (L > (A + B) * 0.975 || L < Math.abs(A - B) * 1.03 + 0.01) { fits = false; break; }
      const top = Math.atan2(dy, dx) + Math.acos((A * A + L * L - B * B) / (2 * A * L));
      if (top > 1.5 || top - slope > 1.78) { fits = false; break; }
      const hx = tx + A * Math.cos(top), hy = ty + A * Math.sin(top);
      for (let a = 0; a < turns; a++) {
        // The root of the femur sits against the body: it is judged from a little way out.
        for (let k = 2; k <= 12; k++) room = Math.min(room, roomAt(a, lerp(tx, hx, k / 12), lerp(ty, hy, k / 12)) - w.thick[0] * (k > 10 ? 0.8 : 1));
        for (let k = 1; k <= 8; k++) room = Math.min(room, roomAt(a, lerp(hx, out * share, k / 8), lerp(hy, y, k / 8)) - w.thick[1]);
      }
    }
    if (!fits) continue;
    const cost = wish + (room < 0 ? 5 - 60 * room : 0);
    if (cost < least) { least = cost; best = { hip: w.hip, az: w.az, sweep: w.sweep, coxa: w.coxa, slope, femur: A, tibia: B, tarsus: w.tarsus, out, room: Math.min(room, 1) }; }
  }
  if (!best) throw new Error('No leg fits this body');
  return best;
}

export interface LegLook {
  cuticle: Color;
  band: Color;
  dark: Color;
  /** The soft skin between the plates. */
  membrane: Color;
  leaf: Color;
  edge: Color;
  /** Radius of the tibia at the knee; swelling of the femur against it. */
  thin: number;
  thigh: number;
  /** Leafy lobes on the femur, and on the tibia. */
  lobes: number;
  shins: number;
  salt: number;
}

/** Weaves one leg, stretched out along x from its socket; the bones bend it. */
export function weaveLeg(w: Weave, p: LegPlan, first: number, o: LegLook) {
  const { thin } = o, c = p.coxa, A = p.femur, B = p.tibia, k0 = c, k1 = c + A, k2 = c + A + B;
  const closed = (t: number, ends = 26) => Math.sqrt(clamp01(t * ends + 0.02) * clamp01((1 - t) * ends + 0.02));
  const shell = (at: number) => w.set({ bone: at, colour: o.cuticle, layer: 'shell', repeat: 0.055, grain: 0.22, gloss: 0.68, fuzz: 0.12, thick: 0.02, shy: 0, breath: 0, sway: 0, worn: 0, swell: 0 });
  /** The skin of a joint: it follows both parts by half. */
  const joint = (x: number, r: number, at: number, long = 1) => { w.set({ bone: at + 0.5, colour: o.membrane, layer: 'velvet', repeat: 0.05, grain: 0.8, gloss: 0.3, fuzz: 0.2, thick: 0.008 }); w.ball(V(x, 0, 0), r, { detail: 8, axis: V(1, 0, 0), long }); };
  // Coxa: a short cone that turns in its socket, a dark hinge at its end.
  shell(first);
  w.tube([V(-c * 0.35, 0, 0), V(c * 0.4, 0, 0), V(c, 0, 0)], (t) => thin * lerp(2.05, 1.3, ease(0.1, 0.9, t)) * closed(t, 12) * (1 + 0.1 * ease(0.72, 0.8, t)), { rows: 16, radial: 12, lump: (u, t) => 0.05 * Math.cos(u * Math.PI * 6) * t, dye: (ink, _u, v) => { ink.colour.lerp(o.dark, 0.7 * ease(0.74, 0.9, v)); } });
  joint(k0, thin * 1.12, first, 1.1);
  // Femur: a small trochanter, a neck, the swelling of the muscle, and two lobes that hold the tibia.
  shell(first + 1);
  const femur = (t: number) => thin * (0.86 + 0.42 * Math.exp(-(((t - 0.035) * 42) ** 2)) - 0.12 * Math.exp(-(((t - 0.085) * 40) ** 2)) + (o.thigh * 0.72 - 0.6) * Math.sin(Math.PI * clamp01((t - 0.06) / 0.92)) ** 1.3 * (1 - 0.42 * t) + 0.34 * ease(0.93, 0.975, t)) * closed(t, 40);
  w.tube([V(k0, 0, 0), V(k0 + A * 0.5, 0, 0), V(k1 + thin * 0.35, 0, 0)], femur, {
    rows: 46, radial: 12, lump: (u, t) => 0.055 * Math.cos(u * Math.PI * 8) + 0.3 * ease(0.93, 0.98, t) * (Math.sin(u * Math.PI * 2) ** 2 - 0.55) + 0.035 * Math.sin(t * 60 + Math.cos(u * 6.28) * 2) * ease(0.1, 0.2, t),
    dye: (ink, u, v) => { ink.colour.lerp(o.band, 0.8 * ease(0.52, 0.72, Math.sin(v * 19) * 0.5 + 0.5)).lerp(o.dark, 0.75 * Math.max(ease(0.92, 0.97, v), ease(0.07, 0.03, v)) + 0.18 * ease(0.2, -0.8, Math.cos(u * Math.PI * 2))); },
  });
  // The bristles stand on the skin as it was woven: the swelling of the thigh and the bend of the shin are not where a formula has them.
  const thighNet = w.nets.length - 3, bristle = (net: number, u: number, t: number, dir: Vector3, long: number, r: number) => { const on = spot(w, u, t, net, dir); w.hair(on.at.addScaledVector(on.n, -r), dir, long, r, undefined, 2); };
  if (o.lobes > 0) lobe(k0 + A * 0.12, k0 + A * 0.93, A * o.lobes);
  for (let q = 0; q < 9; q++) { w.set({ colour: o.dark, layer: 'wax', grain: 0, gloss: 0.5, thick: 0.004 }); bristle(thighNet, q % 2 ? 0.985 : 0.015, 0.14 + 0.09 * q, V(0.8, 1, q % 2 ? 0.6 : -0.6), thin * 1.4, thin * 0.13); }
  joint(k1, thin * 0.98, first + 1, 1.15);
  // Tibia: a bent neck under the knee, a slender shaft, spurs at the end.
  shell(first + 2);
  const tibia = (t: number) => thin * (lerp(0.86, 0.5, t ** 0.8) - 0.2 * Math.exp(-((t * 30) ** 2)) + 0.12 * Math.exp(-(((t - 0.07) * 26) ** 2)) + 0.2 * ease(0.95, 0.985, t)) * closed(t, 50);
  w.tube([V(k1, 0, 0), V(k1 + B * 0.07, thin * 0.35, 0), V(k1 + B * 0.5, B * 0.012, 0), V(k2 + thin * 0.2, 0, 0)], tibia, {
    rows: 46, radial: 10, lump: (u, t) => 0.05 * Math.cos(u * Math.PI * 6) + 0.03 * Math.sin(t * 70 + u * 6.28),
    dye: (ink, _u, v) => { ink.colour.lerp(o.band, 0.8 * ease(0.52, 0.72, Math.sin(v * 24) * 0.5 + 0.5)).lerp(o.dark, 0.8 * Math.max(ease(0.05, 0.02, v), ease(0.93, 0.98, v))); },
  });
  const shinNet = w.nets.length - 3;
  if (o.shins > 0) lobe(k1 + B * 0.1, k1 + B * 0.6, A * o.shins);
  for (let q = 0; q < 12; q++) { w.set({ colour: o.dark, layer: 'wax', grain: 0, gloss: 0.55 }); const t = 0.1 + 0.072 * q; bristle(shinNet, q % 2 ? 0.515 : 0.485, t, V(1, -0.9, q % 2 ? 0.55 : -0.55), thin * (1 + 0.05 * q), thin * 0.12); }
  for (const e of [-1, 0, 1]) { w.set({ colour: o.dark, gloss: 0.7 }); w.hair(V(k2 - thin * 0.7, -thin * 0.1, e * thin * 0.18), V(1, -0.55, e * 0.7), thin * 2.2, thin * 0.2, V(0, -thin * 0.2, 0), 3); }
  // Tarsus: one long joint and three short ones, each wider where it holds the next, with a pale sole.
  const T = p.tarsus, ends = [0, PARTS[0], PARTS[0] + PARTS[1] * 0.52, PARTS[0] + PARTS[1], 1], bones = [3, 4, 4, 5];
  for (let j = 0; j < 4; j++) {
    const a = k2 + T * ends[j], b = k2 + T * ends[j + 1], last = j === 3, r = thin * (0.52 - 0.03 * j);
    if (j !== 2) joint(a, r * 0.85, first + bones[j] - 1);
    shell(first + bones[j]);
    w.tube([V(a, 0, 0), V((a + b) / 2, 0, 0), V(b + r * 0.3, last ? 0 : -r * 0.12, 0)], (t) => r * (last ? lerp(0.62, 0.95, t) : lerp(0.66, 1.18, ease(0.05, 0.95, t))) * closed(t, 14), { rows: 12, radial: 9, flat: 0.86, dye: (ink, u, v) => { ink.colour.lerp(o.dark, 0.45 * ease(0.75, 1, v)).lerp(o.membrane, 0.7 * ease(-0.5, -0.9, Math.cos(u * Math.PI * 2))); } });
  }
  const end = k2 + T;
  w.set({ bone: first + 5, colour: o.membrane, layer: 'velvet', repeat: 0.04, grain: 0.6, gloss: 0.35, fuzz: 0.3, thick: 0.006 });
  w.ball(V(end + thin * 0.3, -thin * 0.12, 0), thin * 0.34, { detail: 6, long: 0.6 });
  for (const e of [-1, 1]) {
    w.set({ colour: o.dark, layer: 'wax', grain: 0.2, gloss: 0.75, fuzz: 0, thick: 0.01 });
    w.tube([V(end - thin * 0.05, thin * 0.05, e * thin * 0.18), V(end + thin * 0.6, thin * 0.26, e * thin * 0.55), V(end + thin * 1.15, thin * 0.06, e * thin * 0.85), V(end + thin * 1.35, -thin * 0.3, e * thin * 0.9)], (t) => thin * 0.24 * (1.05 - t) * closed(t, 20) + 1e-5, { rows: 9, radial: 5 });
  }

  /** A leaf insect's lobe: flat, on both sides of the leg, eaten along the margin. */
  function lobe(from: number, to: number, wide: number) {
    const at = w.ink.bone;
    w.set({ bone: at, colour: o.leaf, layer: 'vein', repeat: 0.12, grain: 1.2, gloss: 0.35, fuzz: 0.12, thick: 0.005, shy: 0, breath: 0 });
    blade(w, [V(from, 0, 0), V(lerp(from, to, 0.5), thin * 0.12, 0), V(to, 0, 0)], V(0, 1, 0.12), (t) => wide * Math.sin(Math.PI * clamp01(0.04 + 0.92 * t ** 0.8)) ** 0.55 * (1 - 0.32 * ((t * 4.5 + o.salt) % 1)) + 0.0006, {
      columns: 9, rows: 30, cup: () => -0.16, ruffle: 0.12, salt: o.salt, dye: (ink, u, v) => { const x = Math.abs(u * 2 - 1); ink.colour.multiplyScalar(0.7 + 0.25 * Math.sin((v + x * 0.2) * 44)).lerp(o.edge, 0.7 * ease(0.72, 1, x)); },
    });
  }
}

/** What the animal wants now. Speeds are world units and radians a second. */
export interface Will {
  ahead: number;
  turn: number;
  /** 1: everything stops where it is, a leg in the air stays there. */
  hold: number;
  /** 0 to 1: pressed to the ground. */
  crouch: number;
  /** A place for a claw that is not on the ground (grooming), in the frame of the body; the leg that goes there, or -1. */
  busy: number;
  busyAt: Vector3;
}

interface Foot {
  plan: LegPlan;
  /** Claw now, where it lifted, where it is going; weave space. */
  claw: Vector3;
  from: Vector3;
  to: Vector3;
  /** Direction of the tarsus over the ground (x, z), and its slope. */
  hx: number; hz: number; fx: number; fz: number;
  tilt: number; tiltFrom: number;
  /** Heading and slope it will have where it is going. */
  gx: number; gz: number; tiltTo: number;
  /** How far the foot leans to the side, with the ground: now, and where it is going. */
  cant: number; cantTo: number;
  /** Height it is going to, and how far something under it lifts it on the way. */
  goal: number; push: number;
  /** The most its ankle may bend now, under the shin it has. */
  most: number;
  /** Bends of the three parts of the tarsus over the ground. */
  roll: [number, number, number];
  /** 1: stands. Below it: how far the step has gone. */
  step: number;
  /** Seconds since it landed. */
  since: number;
  high: number;
  /** Small choice of a better place to land, against the plan. */
  dx: number; dz: number;
  /** How far ahead of its home it lands, in the frame of the body. */
  lx: number; lz: number;
  /** How far the coxa is swung up, for work over the ground. */
  raise: number;
  busy: number;
  aim: number;
}

const TAU = Math.PI * 2, a = V(0, 0, 0), b = V(0, 0, 0), x = V(0, 0, 0), y = V(0, 0, 0), z = V(0, 0, 0), out = V(0, 0, 0), ankle = V(0, 0, 0), rest = V(0, 0, 0);
const toward = (now: number, want: number, dt: number, tau: number) => now + (want - now) * (1 - Math.exp(-dt / tau));

export class Walk {
  /** Middle of the body and its axes, weave space, with the sway and the lean. */
  readonly at = V(0, 0, 0);
  readonly X = V(1, 0, 0);
  readonly Y = V(0, 1, 0);
  readonly Z = V(0, 0, 1);
  readonly feet: Foot[];
  readonly gauge: Gauge;
  /** On the ground: place, heading, speed ahead, turn. */
  px = 0; pz = 0; yaw = 0; speed = 0; spin = 0;
  /** How much each side and end is off the ground, smoothed: the body sinks where it is not held. */
  private y = 0; private vy = 0; private roll = 0; private vr = 0; private pitch = 0; private vp = 0; private gate = 1; private felt = 0; private born = false;
  private readonly stride: number;
  /** The place the body turns about. */
  readonly pivot: number;

  /**
   * `first` is the first bone of the first leg. Legs come in pairs, front to back, left and right (side -1, then 1).
   * `swing` is the time a foot is in the air; `sole` is how high its last joint lies over the ground; `chance` gives numbers of the animal's own.
   */
  constructor(readonly plans: LegPlan[], private first: number, private stand: number, private swing: number, private sole: number, private chance: (i: number) => number) {
    this.stride = Math.min(...plans.map((p) => Math.min(0.165 * p.out, Math.tan(p.sweep * 0.8) * p.out)));
    this.pivot = 0.7 * plans.reduce((s, p) => s + p.hip.x, 0) / plans.length;
    this.feet = plans.map((plan) => ({ plan, claw: V(0, 0, 0), from: V(0, 0, 0), to: V(0, 0, 0), hx: 1, hz: 0, fx: 1, fz: 0, tilt: 0, tiltFrom: 0, gx: 1, gz: 0, tiltTo: 0, cant: 0, cantTo: 0, goal: 0, push: 0, most: 1, roll: [0.4, 0.2, 0.06], step: 1, since: 9, high: 0, dx: 0, dz: 0, lx: 0, lz: 0, raise: 0, busy: 0, aim: 0 }));
    this.gauge = { legs: this.feet.map((f, i) => ({ first: first + i * LEG_BONES, joints: LEG_BONES, standing: true, tip: f.claw, limits: LIMITS, gap: 0 })) };
  }

  /** Where the claw of a leg would stand if the body never moved, from the body's middle, along x (`home`) and z (`homeZ`). */
  private home(p: LegPlan) { return p.hip.x + Math.sin(p.az) * (p.out + p.tarsus * 0.97); }
  private homeZ(p: LegPlan) { return p.side * (p.hip.z * p.side + Math.cos(p.az) * (p.out + p.tarsus * 0.97)); }

  /** First stand: every foot somewhere along its stride. */
  private place() {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    let mean = 0;
    this.feet.forEach((f, i) => {
      const hx = this.home(f.plan) + this.stride * 0.8 * (2 * this.chance(i) - 1), hz = this.homeZ(f.plan);
      f.claw.set(this.px + c * hx - s * hz, 0, this.pz + s * hx + c * hz);
      f.claw.y = this.settle(f, f.claw);
      f.hx = f.fx = f.gx; f.hz = f.fz = f.gz; f.tilt = f.tiltFrom = f.tiltTo; f.cant = f.cantTo;
      f.since = 1 + this.chance(i + 20);
      mean += (f.claw.y - this.sole) / this.feet.length;
    });
    this.y = this.stand + mean;
    this.born = true;
  }

  /**
   * How a foot would rest at a place: it points away from the socket, leans as the ground leans, and lies on the highest
   * things under it, claws and heel alike (a leaf's edge, a twig). Returns the height of the claw; the heading, slope and lean go to
   * the foot as what it is going to.
   */
  private settle(f: Foot, at: Vector3): number {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), px = this.px + c * f.plan.hip.x - s * f.plan.hip.z, pz = this.pz + s * f.plan.hip.x + c * f.plan.hip.z;
    const dx = at.x - px, dz = at.z - pz, d = Math.hypot(dx, dz) || 1, hx = dx / d, hz = dz / d, T = f.plan.tarsus, e = this.sole;
    const near = Math.max(groundAt(at.x - hx * T, at.z - hz * T), groundAt(at.x - hx * T * 0.78, at.z - hz * T * 0.78));
    const l = groundAt(at.x + hx * e * 2 - hz * e * 1.6, at.z + hz * e * 2 + hx * e * 1.6), r = groundAt(at.x + hx * e * 2 + hz * e * 1.6, at.z + hz * e * 2 - hx * e * 1.6);
    f.gx = hx; f.gz = hz;
    f.tiltTo = Math.max(-0.5, Math.min(0.5, Math.atan2(Math.max(groundAt(at.x, at.z), 0.5 * (l + r)) - near, T)));
    f.cantTo = Math.max(-0.6, Math.min(0.6, Math.atan2(l - r, 3.2 * e)));
    return this.bed(at.x, at.z, hx, hz, T, f.tiltTo, f.cantTo, FLAT);
  }

  /** The least height of the claw that keeps a foot, bent as it is, out of the ground. */
  private bed(cx: number, cz: number, hx: number, hz: number, T: number, tilt: number, cant: number, roll: readonly number[]): number {
    const e = this.sole;
    let top = -Infinity, back = 0, up = 0;
    // The hooks bite a little: they are let into the moss by their own thickness.
    for (let k = 0; k < 4; k++) {
      const u = k < 2 ? 1.3 * e : 2.7 * e, v = (k % 2 ? 1 : -1) * (k < 2 ? 1.1 : 1.8) * e;
      top = Math.max(top, groundAt(cx + hx * u - hz * v, cz + hz * u + hx * v) + Math.sin(roll[2] - tilt) * u - Math.sin(cant) * v + (k < 2 ? -0.2 : 0.2) * e);
    }
    top = Math.max(top, groundAt(cx, cz) + e);
    for (let j = 2; j >= 0; j--) {
      const q = roll[j] - tilt, cos = Math.cos(q) * PARTS[j] * T / 3, sin = Math.sin(q) * PARTS[j] * T / 3;
      for (let k = 0; k < 3; k++) { back += cos; up += sin; top = Math.max(top, groundAt(cx - hx * back, cz - hz * back) + e - up); }
    }
    return top;
  }

  /** Whether another leg may lift beside this one. */
  private free(i: number): boolean {
    const f = this.feet;
    const busy = (j: number) => j >= 0 && j < f.length && !f[j].plan.feels && (f[j].step < 1 || f[j].since < 0.05);
    let near = 2;
    // A pair that only feels carries nothing: the next pair behind it is the neighbour.
    if (i - 2 >= 0 && f[i - 2].plan.feels) near = 4;
    let far = 2;
    if (i + 2 < f.length && f[i + 2].plan.feels) far = 4;
    return !busy(i - near) && !busy(i + far) && !busy(i ^ 1);
  }

  /** How far from the place it turns about a claw may ever come down. */
  reach(): number { return Math.max(...this.plans.map((p) => Math.hypot(this.home(p) - this.pivot, this.homeZ(p)))) + this.stride + 0.1; }

  /** One frame. The sway (sideways, ahead, and lean) is laid over the walk: the feet do not know of it. */
  move(dt: number, will: Will, swayZ: number, swayX: number, lean: number) {
    if (!this.born) this.place();
    const n = Math.max(1, Math.min(8, Math.ceil(dt * 75)));
    if (dt > 0) for (let i = 0; i < n; i++) this.tick(dt / n, will);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), { X, Y, Z } = this;
    X.set(c * Math.cos(this.pitch), Math.sin(this.pitch), s * Math.cos(this.pitch));
    Z.set(-s, 0, c);
    const r = this.roll + lean;
    Y.copy(UP).multiplyScalar(Math.cos(r)).addScaledVector(Z, Math.sin(r));
    Z.crossVectors(X, Y).normalize();
    Y.crossVectors(Z, X);
    this.at.set(this.px + c * swayX - s * swayZ, this.y - Math.abs(swayZ) * 0.12, this.pz + s * swayX + c * swayZ);
  }

  private tick(h: number, will: Will) {
    const { feet, stride } = this, still = 1 - will.hold;
    this.speed = toward(this.speed, will.ahead * still, h, will.hold > 0.5 ? 0.07 : will.ahead > this.speed ? 0.42 : 0.26);
    this.spin = toward(this.spin, will.turn * still, h, will.hold > 0.5 ? 0.07 : 0.38);
    let c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    // The legs that stand hold the body back when one is near the end of its reach.
    let gate = 1;
    for (const f of feet) {
      if (f.step < 1) continue;
      const p = f.plan;
      this.ankleOf(f);
      const wx = ankle.x - this.px, wz = ankle.z - this.pz, bx = c * wx + s * wz - p.hip.x, bz = p.side * (-s * wx + c * wz - p.hip.z);
      const az = Math.atan2(bx, bz) - p.az, r = Math.hypot(bx, bz) / p.out;
      // How it moves against the body.
      const fx = bx + p.hip.x, fz = p.side * bz + p.hip.z, vx = -this.speed + this.spin * fz, vz = p.side * (-this.spin * (fx - this.pivot));
      const daz = (vx * bz - vz * bx) / (r * p.out) ** 2, dr = (vx * bx + vz * bz) / (r * p.out);
      if (az * daz > 0) gate = Math.min(gate, ease(0, 0.3, 1 - Math.abs(az) / p.sweep));
      if ((r - 1) * dr > 0) gate = Math.min(gate, ease(0, 0.09, r > 1 ? 1.16 - r : r - 0.85));
    }
    this.gate = gate < this.gate ? gate : toward(this.gate, gate, h, 0.16);
    const v = this.speed * this.gate, w = this.spin * this.gate, slip = -w * this.pivot;
    this.px += (c * v - s * slip) * h; this.pz += (s * v + c * slip) * h; this.yaw += w * h;
    c = Math.cos(this.yaw); s = Math.sin(this.yaw);

    // Who goes next.
    const pace = Math.hypot(this.speed, this.spin * 0.45), quick = pace * this.swing / stride;
    let aloft = 0, best = -1, most = 0;
    for (const f of feet) if (f.step < 1 && !f.plan.feels) aloft++;
    const most0 = quick < 0.28 ? 1 : quick < 0.62 ? 2 : feet.length / 2;
    const span = stride * (0.62 + 0.38 * Math.min(1, quick / 0.8));
    for (let i = 0; i < feet.length; i++) {
      const f = feet[i], p = f.plan;
      f.since += h;
      if (f.step < 1 || will.hold > 0.2 || f.busy > 0) continue;
      const hx = this.home(p), hz = this.homeZ(p), vx = -v + w * hz, vz = -w * (hx - this.pivot), l = Math.hypot(vx, vz);
      const wx = f.claw.x - this.px, wz = f.claw.z - this.pz, ex = c * wx + s * wz - hx, ez = -s * wx + c * wz - hz;
      const err = Math.hypot(ex, ez) / span, along = l > 1e-4 ? (ex * vx + ez * vz) / l / span : 0;
      let need = l > 0.012 ? Math.max(along, 0.8 * err) : err > 0.75 && f.since > 0.7 ? 1.02 : 0;
      if (p.feels) {
        // It feels about: a new place every second or so, sooner when the body leaves it behind.
        if (f.since > 0.35 + 1.3 * this.chance(i + 40 + Math.floor(this.felt)) || need > 1.1) { this.felt++; this.lift(f, i); }
        continue;
      }
      // The leg behind has just landed: it calls this one.
      const behind = feet[i + 2]?.plan.feels ? feet[i + 4] : feet[i + 2];
      if (l > 0.012 && behind && behind.step >= 1 && behind.since < 0.35) need += 0.22;
      if (i === will.busy && need < 1.4) { if (this.free(i) && aloft === 0) { f.busy = 1e-4; f.from.copy(f.claw); f.fx = f.hx; f.fz = f.hz; } continue; }
      if (need < 1 || !this.free(i)) continue;
      if (need > most) { most = need; best = i; }
    }
    if (best >= 0 && (aloft < most0 || most > 1.35)) this.lift(feet[best], best);

    let left = 0, right = 0, front = 0, back = 0, low = 0, held = 0;
    for (let i = 0; i < feet.length; i++) {
      const f = feet[i], p = f.plan;
      f.raise = f.busy > 0 && will.busy === i ? toward(f.raise, RAISE, h * still, 0.1) : toward(f.raise, 0, h * still, 0.4);
      if (f.busy > 0) this.busy(f, i, will, h);
      else if (f.step < 1) this.fly(f, h * still, v, w, c, s, span);
      else {
        const wear = clamp01(f.since * pace / stride - 0.5);
        f.tilt = toward(f.tilt, f.tiltTo, h, 0.04); f.cant = toward(f.cant, f.cantTo, h, 0.09);
        f.roll[0] = toward(f.roll[0], 0.42 + 0.3 * wear, h, 0.08); f.roll[1] = toward(f.roll[1], 0.2 + 0.1 * wear, h, 0.08); f.roll[2] = toward(f.roll[2], 0.06, h, 0.08);
      }
      this.gauge.legs[i].standing = f.step >= 1 && f.busy === 0;
      if (p.feels) continue;
      const up = f.busy > 0 ? 1 : f.step < 1 ? Math.sin(Math.PI * clamp01(f.step)) : 0;
      if (p.side > 0) right += up; else left += up;
      if (i < feet.length / 2) front += up; else back += up;
      low += (f.claw.y - this.sole) * (1 - up); held += 1 - up;
    }
    // A leg caught in the air has no room to fold under what is carried: the body sinks less then.
    // Weight: springs, a little loose, so that the body dips when a leg lets go and settles when it lands.
    const H = this.stand, off = (left + right) / feet.length;
    const wantY = (held > 0 ? low / held : 0) + H * (1 - 0.09 * off - (left + right > 0.01 ? 0.045 : 0.11) * will.crouch), k = 70, d = 11.5;
    this.vy += ((wantY - this.y) * k - this.vy * d) * h; this.y += this.vy * h;
    const wantR = 0.03 * (right - left) + Math.max(-0.05, Math.min(0.05, this.spin * 0.07)) + this.level(false);
    this.vr += ((wantR - this.roll) * k - this.vr * d) * h; this.roll += this.vr * h;
    const wantP = 0.02 * (back - front) - 0.05 * (this.speed - v) + this.level(true) + 0.03 * will.crouch;
    this.vp += ((wantP - this.pitch) * k - this.vp * d) * h; this.pitch += this.vp * h;
  }

  /** Half the slope of the feet that stand: the body follows the ground, not every stone. */
  private level(ahead: boolean): number {
    let u = 0, d = 0, n = 0, m = 0;
    const half = this.feet.length / 2;
    for (let i = 0; i < this.feet.length; i++) {
      const f = this.feet[i];
      if (f.step < 1 || f.busy > 0 || f.plan.feels) continue;
      if (ahead ? i < half : f.plan.side < 0) { u += f.claw.y; n++; } else { d += f.claw.y; m++; }
    }
    if (!n || !m) return 0;
    return Math.max(-0.07, Math.min(0.07, 0.4 * (u / n - d / m) / (ahead ? 0.5 : 0.9)));
  }

  /** The ankle of a foot from its claw, by the bends of the tarsus. */
  private ankleOf(f: Foot) {
    ankle.copy(f.claw);
    for (let j = 2; j >= 0; j--) { const q = f.roll[j] - f.tilt, l = PARTS[j] * f.plan.tarsus; ankle.x -= f.hx * Math.cos(q) * l; ankle.z -= f.hz * Math.cos(q) * l; ankle.y += Math.sin(q) * l; }
    return ankle;
  }

  private lift(f: Foot, i: number) {
    f.step = 0; f.from.copy(f.claw); f.fx = f.hx; f.fz = f.hz; f.tiltFrom = f.tilt; f.aim = this.chance(i + 60 + Math.floor(this.felt * 1.7));
    f.dx = f.dz = 0; f.high = -1;
  }

  /** A step: the tarsus rolls off its claw, the leg reaches, the claw comes down first and the sole after it. */
  private fly(f: Foot, h: number, v: number, w: number, c: number, s: number, span: number) {
    const p = f.plan, slow = p.feels ? 1.5 : 1;
    f.step = Math.min(1, f.step + h / (this.swing * slow));
    const q = f.step, hx = this.home(p), hz = this.homeZ(p), m = ease(0.13, 0.86, q);
    let tx = hx, tz = hz;
    const vx = v - w * hz, vz = w * (hx - this.pivot), l = Math.hypot(vx, vz), lead = Math.min(1, l / 0.03) * span;
    if (p.feels) {
      const az = p.az + p.sweep * 0.75 * (2 * f.aim - 1), r = (p.out + p.tarsus) * (0.92 + 0.2 * ((f.aim * 7.3) % 1));
      tx = p.hip.x + Math.sin(az) * r; tz = p.hip.z + p.side * Math.cos(az) * r;
    } else {
      // A change of mind in mid step bends the way there: it does not break it.
      const k = f.high < 0 ? 1 : 1 - Math.exp(-h / 0.1), e = l > 1e-4 ? lead * 0.98 / l : 0;
      f.lx += (vx * e - f.lx) * k; f.lz += (vz * e - f.lz) * k; tx += f.lx; tz += f.lz;
    }
    if (f.high < 0) {
      // The best of a few places near the plan: level, and not the edge of a stone.
      const X0 = this.px + c * tx - s * tz, Z0 = this.pz + s * tx + c * tz;
      let least = Infinity;
      for (let k = 0; k < 13; k++) {
        const reach = k ? k < 7 ? 0.035 : 0.07 : 0, ex = reach * Math.cos(k * TAU / 6), ez = reach * Math.sin(k * TAU / 6);
        a.set(X0 + ex, 0, Z0 + ez);
        const g = this.settle(f, a), T = p.tarsus, slope = Math.sin(f.tiltTo);
        // How much of the foot would hang over a hollow, how steep it would lie, and how high it is.
        let rough = 0.35 * reach + 3 * Math.max(0, g - this.y + this.stand - 0.05 - 0.1 * this.stand) + 0.05 * Math.abs(f.tiltTo) + 0.03 * Math.abs(f.cantTo);
        for (let n = 0; n < 4; n++) rough += 0.5 * Math.max(0, g - this.sole - slope * T * n / 3 - groundAt(a.x - f.gx * T * n / 3, a.z - f.gz * T * n / 3));
        if (rough < least) { least = rough; f.dx = ex; f.dz = ez; }
      }
    }
    // The place moves with the body until the foot is nearly there.
    const loose = f.high < 0 ? 1 : 1 - ease(0.45, 0.85, q);
    if (loose > 0) { f.to.x += (this.px + c * tx - s * tz + f.dx - f.to.x) * loose; f.to.z += (this.pz + s * tx + c * tz + f.dz - f.to.z) * loose; f.goal = this.settle(f, f.to); }
    f.to.y = f.high < 0 ? f.goal : toward(f.to.y, f.goal, h, 0.035);
    if (f.high < 0) {
      let top = 0;
      for (let k = 1; k < 8; k++) {
        const u = k / 8, X1 = lerp(f.from.x, f.to.x, u), Z1 = lerp(f.from.z, f.to.z, u), T = p.tarsus * 0.6;
        top = Math.max(top, Math.max(groundAt(X1, Z1), groundAt(X1 - f.gx * T, Z1 - f.gz * T) - 0.03) - lerp(f.from.y, f.to.y, u) + this.sole);
      }
      f.high = Math.min(LIFT * this.stand, Math.max((p.feels ? 0.16 : 0.12) * this.stand, top + 0.03));
    }
    f.claw.copy(f.from).lerp(f.to, m);
    f.claw.y += f.high * ease(0.1, 0.42, q) * (1 - ease(0.52, 0.94, q));
    const k = ease(0.13, 0.8, q);
    f.hx = lerp(f.fx, f.gx, k); f.hz = lerp(f.fz, f.gz, k); const u = Math.hypot(f.hx, f.hz) || 1; f.hx /= u; f.hz /= u;
    f.tilt = toward(f.tilt, lerp(f.tiltFrom, f.tiltTo, k), h, 0.03); f.cant = toward(f.cant, f.cantTo, h, 0.09);
    // Heel first off the ground, claw first on it.
    for (let j = 0; j < 3; j++) f.roll[j] = toward(f.roll[j], lerp(FLAT[j], Math.max(FLAT[j], Math.min(f.most, [1.05, 0.85, 0.7][j] + Math.min(0, f.tilt))), ease(j * 0.05, 0.24 + j * 0.05, q) * (1 - ease(0.66 + j * 0.03, 0.97, q))), h, 0.035);
    // Whatever it still meets on the way lifts it.
    const need = this.bed(f.claw.x, f.claw.z, f.hx, f.hz, p.tarsus, f.tilt, f.cant, f.roll) - f.claw.y;
    f.push = toward(f.push, Math.max(0, need), h, need > f.push ? 0.02 : 0.05);
    f.claw.y += f.push;
    if (f.step >= 1) { f.since = 0; f.push = 0; }
  }

  /** A leg called to other work: it goes to the place given and follows it, and steps down when it is let go. */
  private busy(f: Foot, i: number, will: Will, h: number) {
    if (will.busy !== i) { f.busy = 0; this.lift(f, i); return; }
    f.busy = Math.min(1, f.busy + h * (1 - will.hold) / 0.75);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), q = f.busy, t = will.busyAt, m = ease(0.12, 1, q);
    a.set(this.px + c * t.x - s * t.z, this.y + t.y, this.pz + s * t.x + c * t.z);
    f.claw.lerpVectors(f.from, a, m);
    // Up and out on the way, so that the leg never folds upon itself.
    const bow = Math.sin(Math.PI * m), wide = 0.2 * f.plan.out * bow;
    f.claw.x += f.fx * wide; f.claw.z += f.fz * wide; f.claw.y += 0.05 * bow;
    const hx = this.px + c * f.plan.hip.x - s * f.plan.hip.z, hz = this.pz + s * f.plan.hip.x + c * f.plan.hip.z, dx = f.claw.x - hx, dz = f.claw.z - hz, d = Math.hypot(dx, dz) || 1;
    f.hx = lerp(f.fx, dx / d, m); f.hz = lerp(f.fz, dz / d, m); const u = Math.hypot(f.hx, f.hz) || 1; f.hx /= u; f.hz /= u;
    f.tilt = toward(f.tilt, 0, h, 0.2); f.cant = toward(f.cant, 0, h, 0.2);
    for (let j = 0; j < 3; j++) f.roll[j] = toward(f.roll[j], [0.75, 0.55, 0.5][j], h, 0.09);
    f.to.copy(f.claw);
  }

  /** Azimuth of a leg now, from the side towards the head. */
  bearing(i: number): number { return this.turn[i] ?? this.plans[i].az; }
  private readonly turn: number[] = [];

  /** Writes the bones of every leg. */
  bones() {
    const { X, Y, Z, at } = this;
    for (let i = 0; i < this.feet.length; i++) {
      const f = this.feet[i], p = f.plan, n = this.first + i * LEG_BONES;
      this.ankleOf(f);
      a.subVectors(ankle, at);
      const bx = a.dot(X) - p.hip.x, by = a.dot(Y) - p.hip.y, bz = p.side * (a.dot(Z) - p.hip.z);
      const az = Math.atan2(bx, bz), r = Math.hypot(bx, bz);
      this.turn[i] = az;
      out.copy(X).multiplyScalar(Math.sin(az)).addScaledVector(Z, p.side * Math.cos(az));
      const slope = p.slope + f.raise, tx = p.coxa * Math.cos(slope), ty = p.coxa * Math.sin(slope), dx = r - tx, dy = by - ty, A = p.femur, B = p.tibia;
      const L0 = Math.hypot(dx, dy), L = Math.min((A + B) * 0.994, Math.max(Math.abs(A - B) * 1.01, L0));
      this.gauge.legs[i].gap = Math.abs(L - L0);
      const top = Math.atan2(dy, dx) + Math.acos(Math.min(1, Math.max(-1, (A * A + L * L - B * B) / (2 * A * L))));
      const kx = tx + A * Math.cos(top), ky = ty + A * Math.sin(top), e = L / (L0 || 1), low = Math.atan2(ty + dy * e - ky, tx + dx * e - kx);
      f.most = 0.62 + f.tilt - low;
      z.crossVectors(out, Y);
      b.copy(at).addScaledVector(X, p.hip.x).addScaledVector(Y, p.hip.y).addScaledVector(Z, p.hip.z);
      this.part(n, b, slope, 0);
      a.copy(b).addScaledVector(out, tx).addScaledVector(Y, ty);
      this.part(n + 1, a, top, p.coxa);
      a.copy(b).addScaledVector(out, kx).addScaledVector(Y, ky);
      this.part(n + 2, a, low, p.coxa + A);
      // The tarsus lies in the world, not in the plane of the leg: it stays where it was put.
      a.copy(ankle);
      let gone = p.coxa + A + B;
      for (let j = 0; j < 3; j++) {
        const q = f.roll[j] - f.tilt, cos = Math.cos(q), sin = Math.sin(q), l = PARTS[j] * p.tarsus;
        x.set(f.hx * cos, -sin, f.hz * cos); y.set(f.hx * sin, cos, f.hz * sin); z.set(-f.hz, 0, f.hx);
        const cc = Math.cos(f.cant), cs = Math.sin(f.cant);
        out.copy(y); y.multiplyScalar(cc).addScaledVector(z, -cs); z.multiplyScalar(cc).addScaledVector(out, cs);
        bone(n + 3 + j, a, x, y, z, rest.set(gone, 0, 0));
        a.addScaledVector(x, l); gone += l;
      }
    }
  }

  /** One part of a leg in its plane, at an angle over the horizontal of the body. */
  private part(i: number, from: Vector3, angle: number, woven: number) {
    const c = Math.cos(angle), s = Math.sin(angle);
    x.copy(out).multiplyScalar(c).addScaledVector(this.Y, s);
    y.copy(out).multiplyScalar(-s).addScaledVector(this.Y, c);
    bone(i, from, x, y, z, rest.set(woven, 0, 0));
  }
}

/** Room left over a leg of this plan, and beside the head, with its ankle at a place of the frame of the body, or -Infinity when it cannot reach. */
export function roomAt(roof: Roof, p: Omit<LegPlan, 'side'>, side: number, at: Vector3, thick: [number, number], head: Vector3, skull: number): number {
  const bx = at.x - p.hip.x, bz = side * at.z - Math.abs(p.hip.z), by = at.y - p.hip.y, r = Math.hypot(bx, bz), ox = bx / r, oz = side * bz / r;
  const slope = p.slope + RAISE, tx = p.coxa * Math.cos(slope), ty = p.coxa * Math.sin(slope), dx = r - tx, dy = by - ty, L = Math.hypot(dx, dy), A = p.femur, B = p.tibia;
  if (L > (A + B) * 0.98 || L < Math.abs(A - B) * 1.03 + 0.01) return -Infinity;
  const top = Math.atan2(dy, dx) + Math.acos((A * A + L * L - B * B) / (2 * A * L)), hx = tx + A * Math.cos(top), hy = ty + A * Math.sin(top);
  if (top - slope > 1.5 || Math.abs(Math.atan2(bx, bz)) > 1.02) return -Infinity;
  let room = Infinity;
  const look = (u: number, y: number, t: number, under: boolean) => {
    const px = p.hip.x + ox * u, py = p.hip.y + y, pz = side * Math.abs(p.hip.z) + oz * u;
    room = Math.min(room, Math.hypot(px - head.x, py - head.y, pz - head.z) - skull - t, under ? roof.over(px, pz) - py - t : Infinity);
  };
  for (let k = 0; k <= 12; k++) look(lerp(tx, hx, k / 12), lerp(ty, hy, k / 12), thick[0], k > 1);
  for (let k = 1; k <= 10; k++) look(lerp(hx, r, k / 10), lerp(hy, by, k / 10), thick[1], true);
  return room;
}
