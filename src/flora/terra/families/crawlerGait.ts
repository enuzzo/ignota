import { Vector3 } from 'three/webgpu';
import { sway } from '../../../motion/sway';
import { bone, tempo, type Rail } from '../bones';
import { groundAt } from '../footing';
import type { GaugedLeg } from '../gauge';
import { boneRows } from '../living';
import { clamp01, ease, lerp, TAU, V } from '../props';
import { UP } from '../weave';

/**
 * How the crawlers (crawler.ts) walk. Every leg is on its own: it stands on one spot of the real
 * ground until its turn in the wave, goes over to the next spot, and never passes the leg in front
 * or the one behind. The body rides on the legs: it follows its own head along the rail, sinks
 * where legs are off the ground, lengthens with speed, and passes contractions along.
 *
 * What the models do (sources in docs/DECISIONS.md, "Crawlers"): swings run from the tail to the
 * head and neighbours do not swing together (velvet worms, tardigrades); millipedes bunch the
 * lifted legs of a dense wave; fast centipedes let the wave run backwards, which allows strides
 * several segments long; caterpillars lift both legs of a pair with a hump of the body.
 */
export type Habit = 'velvet' | 'centipede' | 'millipede' | 'spined' | 'woolly' | 'frilled';

export const RINGS = 24, FEELER = 6, LEG_BONES = 3, LEG_BASE = RINGS + 1;

export interface Gait {
  /** Turn of the wave from a leg to the one in front of it, in cycles: above 0 the tail begins. */
  lag: number;
  /** The same between the two legs of a pair, and how loosely they keep it. */
  pair: number;
  loose: number;
  /** Share of the cycle on the ground, slow and fast. */
  slow: number;
  fast: number;
  /** Height of a step, against the leg. */
  lift: number;
  /** Strides a second it never exceeds. */
  rate: number;
  /** Growth of the body at full speed; depth of the contractions that run along it. */
  extend: number;
  squeeze: number;
  /** Body over its lifted legs: above 0 it humps up, below 0 it sinks (against the leg). */
  hump: number;
  /** Sideways waves of the body at speed, against its radius. */
  weave: number;
  /** How high the front lifts to look about, against the radius. */
  rear: number;
}

export const GAITS: Record<Habit, Gait> = {
  velvet: { lag: 0.4, pair: 0.5, loose: 0.1, slow: 0.76, fast: 0.63, lift: 0.26, rate: 1.5, extend: 0.14, squeeze: 0.1, hump: -0.05, weave: 0, rear: 1 },
  centipede: { lag: -0.14, pair: 0.5, loose: 0, slow: 0.68, fast: 0.54, lift: 0.2, rate: 1.28, extend: 0.02, squeeze: 0, hump: -0.03, weave: 0.3, rear: 0.45 },
  millipede: { lag: 0.085, pair: 0, loose: 0.02, slow: 0.78, fast: 0.68, lift: 0.16, rate: 1.2, extend: 0.015, squeeze: 0.02, hump: -0.02, weave: 0, rear: 0.25 },
  spined: { lag: 0.36, pair: 0.5, loose: 0.03, slow: 0.82, fast: 0.68, lift: 0.3, rate: 0.95, extend: 0.05, squeeze: 0.04, hump: -0.07, weave: 0, rear: 0.7 },
  woolly: { lag: 0.11, pair: 0, loose: 0.015, slow: 0.76, fast: 0.68, lift: 0.3, rate: 0.95, extend: 0.05, squeeze: 0.14, hump: 0.3, weave: 0, rear: 1.2 },
  frilled: { lag: 0.34, pair: 0.5, loose: 0.05, slow: 0.78, fast: 0.65, lift: 0.28, rate: 1.2, extend: 0.08, squeeze: 0.08, hump: -0.06, weave: 0, rear: 0.5 },
};

/** Way made by a foot in the air at share p of its flight: off at once, and down almost plumb. */
const over = (p: number) => ease(0.06, 0.92, p);
/** Height of a foot in the air at share p of its flight, 1 at the top: up at once, down slower. */
const arc = (p: number) => Math.sin(Math.PI * p ** 0.8) ** 1.5;
/** Where a foot is against its middle place, in steps, `x` cycles into its turn. */
const placeAt = (x: number, duty: number) => { const f = x - Math.floor(x); return f < duty ? 0.5 - f / duty : over((f - duty) / (1 - duty)) - 0.5; };

/** The longest step that keeps `gap` between the feet of neighbours `spacing` apart, all through the cycle. */
export function longestStep(g: Gait, spacing: number, gap: number): number {
  let worst = 0;
  for (const duty of [g.slow, (g.slow + g.fast) / 2, g.fast]) for (let k = 0; k < 200; k++) worst = Math.min(worst, placeAt(k / 200, duty) - placeAt(k / 200 + g.lag, duty));
  return worst < -1e-3 ? Math.max(0, spacing - gap) / -worst : 99;
}

/** One pair of legs as woven, in the body's rest space, for the side of +z: the other is its mirror. */
export interface LegPlan {
  /** Place along the body, 0 the head, and the same as x. */
  v: number;
  x: number;
  /** Joints as (y, z). Soft legs: hip, middle, and twice the sole. Jointed ones: hip, knee, ankle, claw. */
  joints: [number, number][];
}

export interface CrawlPlan {
  gait: Gait;
  habit: Habit;
  jointed: boolean;
  rail: Rail;
  len: number;
  R: number;
  /** Height of the body's middle line over the ground. */
  H: number;
  legL: number;
  legs: LegPlan[];
  /** Length of a step, and the room two feet of one side need along the path. */
  step: number;
  gap: number;
  speed: number;
  /** How far it may crouch before its knees meet its plates. */
  crouch: number;
  lazy: number;
  salt: number;
  /** Length of a feeler, its thickness, and where it starts. */
  feel: number;
  feelR: number;
  brow: Vector3;
  girth: (v: number) => number;
}

/** How far the head strays from the rail, against the radius of the body. */
const STRAY = 0.16;

/** The sharpest bend of the way it walks, 1 / radius. */
export function sharpest(rail: Rail, R: number): number {
  const p = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), h = rail.length / 128;
  let most = 0;
  for (let i = 0; i < 128; i++) { rail.at(i * h - h, p, a); rail.at(i * h + h, p, b); most = Math.max(most, Math.acos(Math.min(1, a.dot(b))) / (2 * h)); }
  return most + STRAY * R * ((TAU / (rail.length * 0.437)) ** 2 + 0.25 * (TAU / (rail.length * 0.271)) ** 2);
}

export function crawl(c: CrawlPlan) {
  const { gait, habit, jointed, rail, len, R, H, legs, step, gap, salt } = c, n = legs.length, count = n * 2;
  const feelBase = LEG_BASE + count * LEG_BONES, spacing = len / RINGS, xAt = (v: number) => len * (0.5 - v);

  // Everything the animation writes to is made here, once.
  const vectors = (k: number) => Array.from({ length: k }, () => new Vector3());
  const [p, t, y, z, r, hip, foot, D, N, x, a, b, q, out, knee, ankle] = vectors(16), focus = V(0, H, 0);

  let gone = rail.length * ((salt / 20) % 1), phase = salt % 1, going = 1, flow = 1, dash = 0, search = 0, sink = 0, curl = 0, draw = 0, grown = 1;
  // What comes before them, so that nothing starts or stops at a stroke.
  let sank = 0, curled = 0, drew = 0, sought = 0;
  let last = 99, fright = 99;
  /** Every foot: its place along the path, its progress through the air (-1 standing), how long it has stood, the weight on it. */
  const at = new Float64Array(count).fill(NaN), air = new Float64Array(count).fill(-1), from = new Float64Array(count), aim = new Float64Array(count), still = new Float64Array(count).fill(1), bears = new Float64Array(count).fill(1), load = new Float64Array(count).fill(1);
  /** A flight: the height it comes down to, and how high it goes to clear what lies between. */
  const land = new Float64Array(count), arch = new Float64Array(count), shift = new Float64Array(count);
  /** The ground as a hanging leg and a feeler's joints know it: they take a moment to follow its edges. */
  const steep = new Float64Array(count), vault = new Float64Array(count), heave = new Float64Array(count), beneath = new Float64Array(count).fill(NaN), felt = new Float64Array(2 * (FEELER + 1)).fill(NaN);
  /** How stretched a jointed leg is: at 1 it reaches no further. */
  const taut = new Float64Array(count);
  const hold = vectors(count), start = vectors(count), way = vectors(count), lifted = new Float64Array(n);
  const gauge: { legs: GaugedLeg[] } = { legs: hold.map((_, k) => ({ first: LEG_BASE + k * LEG_BONES, joints: LEG_BONES, standing: true, tip: new Vector3() })) };
  /** The body, ring by ring. */
  const spot = vectors(RINGS + 1), ahead = vectors(RINGS + 1), rise = new Float64Array(RINGS + 1), under = new Float64Array(RINGS + 1).fill(NaN), smooth = new Float64Array(RINGS + 1);
  const waves = Math.max(-3.2, Math.min(3.2, gait.lag * n / 0.8)), sideways = gait.weave ? Math.min(gait.weave * R, 1.1 / (TAU * waves / len) ** 2) : 0;
  const mid = (gait.fast + 1) / 2, recoil = [0, 0], kick = [0, 0], dip = [0, 0];
  let sweep = 0;

  // The path of the head: the rail, with a wander across it that differs at every lap.
  const k1 = TAU / (rail.length * 0.437), k2 = TAU / (rail.length * 0.271), stray = STRAY * R;
  const path = (s: number, to: Vector3, along: Vector3) => {
    rail.at(s, to, along);
    N.crossVectors(along, UP);
    to.addScaledVector(N, stray * (Math.sin(s * k1 + salt) + 0.25 * Math.sin(s * k2 + 2 * salt)));
    along.addScaledVector(N, stray * (k1 * Math.cos(s * k1 + salt) + 0.25 * k2 * Math.cos(s * k2 + 2 * salt))).normalize();
  };

  /** Way from the front of the path to the place v of the body, which grows and shrinks about its middle. */
  const back = (v: number) => len * (0.5 + (v - 0.5) * grown)
    + (gait.squeeze ? len * gait.squeeze * flow * Math.sin(TAU * (phase - mid + waves * (v - 0.5))) / (TAU * Math.max(1, Math.abs(waves))) : 0);

  /** Where a point woven on the body at v is now: the bones' own blend, as the vertex stage does it. */
  const onBody = (v: number, px: number, py: number, pz: number, to: Vector3) => {
    const f = v * (RINGS - 0.001), i = Math.floor(f), k = f - i, o = i * 3;
    const row = (e: number) => { const m = boneRows[o + e], w = boneRows[o + 3 + e]; return (m.x * px + m.y * py + m.z * pz + m.w) * (1 - k) + (w.x * px + w.y * py + w.z * pz + w.w) * k; };
    const X = row(0), Y = row(1), Z = row(2);
    return to.set(X, Y, Z);
  };

  /**
   * A bone of a leg. Woven, its length lies along (0, dy, dz) and its fore-aft along x; now they lie
   * along `d` and `f`, both of length 1. `long` and `wide` stretch it along and across.
   */
  const limb = (i: number, now: Vector3, d: Vector3, f: Vector3, dy: number, dz: number, rest: Vector3, long = 1, wide = 1) => {
    N.crossVectors(f, d);
    // The third axis of the woven frame is x cross d = (0, -dz, dy).
    y.copy(d).multiplyScalar(dy * long).addScaledVector(N, -dz * wide);
    z.copy(d).multiplyScalar(dz * long).addScaledVector(N, dy * wide);
    q.copy(f).multiplyScalar(wide);
    bone(i, now, q, y, z, rest);
  };

  /** Where a foot comes to rest: a claw on its point, a soft sole draped over what lies under all of it. */
  const pad = jointed ? 0 : 0.3 * gap;
  const rest = (u: number, w: number) => {
    const g = groundAt(u, w);
    return pad ? g + Math.min(0.009 * len, 0.6 * (Math.max(g, groundAt(u - pad, w), groundAt(u + pad, w), groundAt(u, w - pad), groundAt(u, w + pad)) - g)) : g;
  };

  /** The spot on the ground `wide` to the right of the path at s; leaves the way ahead in `a`. */
  const ground = (s: number, wide: number, to: Vector3) => {
    path(s, to, a);
    b.crossVectors(a, UP);
    to.addScaledVector(b, wide);
    to.y = rest(to.x, to.z);
  };

  /** How deep the last joint of a leg would stand in what lies beside its claw, set down at s. */
  const beside = (k: number, s: number, wide: number) => {
    const j = legs[k >> 1].joints, dy = j[2][0] - j[3][0], dz = j[3][1] - j[2][1], sg = k & 1 ? 1 : -1;
    ground(s, wide, out);
    let deep = 0;
    for (let q = 1; q <= 4; q++) deep = Math.max(deep, groundAt(out.x - b.x * sg * dz * q / 4, out.z - b.z * sg * dz * q / 4) - out.y - dy * q / 4);
    return deep;
  };
  /** A step a little shorter or longer than its turn asks for, where the claw stands free of leaves and stones. */
  const choose = (k: number, s: number, wide: number) => {
    let best = 0, least = beside(k, s, wide);
    for (let q = 1; q <= 6 && least > 0.002 * len; q++) {
      const o = (q & 1 ? 1 : -1) * Math.ceil(q / 2) * 0.06 * step, deep = beside(k, s + o, wide);
      if (deep < least - 1e-4) { least = deep; best = o; }
    }
    return best;
  };

  /** The height a flight needs over the line from its start to its end, so that the whole of it clears the ground. */
  const clearance = (k: number, wide: number) => {
    const usual = c.legL * gait.lift * (0.6 + 0.4 * going) * (1 - 0.5 * sink);
    let most = usual;
    for (let j = 1; j < 10; j++) {
      const u = j / 10, m = over(u);
      ground(lerp(from[k], aim[k], m), wide, out);
      most = Math.max(most, (out.y + 0.06 * c.legL - lerp(start[k].y, land[k], m)) / Math.max(0.35, arc(u)));
    }
    // No higher under the body, wherever that rides by now, than its knee can go under the plates.
    const belly = under[Math.round(legs[k >> 1].v * RINGS)], room = (belly === belly ? belly : 0) - (start[k].y + land[k]) / 2;
    return Math.min(most, Math.max(usual, room + (jointed ? Math.min(1.1 * c.crouch, 0.7 * c.legL) : 0.75 * c.legL)));
  };

  function feet(time: number, dt: number, duty: number, stride: number, turned: number) {
    // Neighbours that swing together keep the wave's time; the others land when they are ready.
    const own = Math.abs(gait.lag) >= 1 - gait.slow ? 1 : 1 - going;
    for (let k = 0; k < count; k++) {
      const i = k >> 1, e = k & 1, leg = legs[i], hub = gone - back(leg.v), wide = (e ? 1 : -1) * leg.joints[3][1];
      let f = phase + i * gait.lag + e * (gait.pair + gait.loose * Math.sin(time * 0.31 + salt + i * 0.12)) + 0.012 * Math.sin(i * 2.4 + e * 1.7 + salt);
      f -= Math.floor(f);
      if (Number.isNaN(at[k])) { at[k] = hub + step * placeAt(f, duty); ground(at[k], wide, hold[k]); way[k].copy(a); }
      const next = hub + step / 2 + (f >= duty ? (1 - f) * stride : 0), lag = at[k] - hub;
      const front = i > 0 ? at[k - 2] - gap : Infinity, rear = i < n - 1 && !Number.isNaN(at[k + 2]) ? at[k + 2] + gap : -Infinity;
      still[k] += dt;
      if (air[k] < 0) {
        const due = f >= duty && going > 0.06 && next - at[k] > 0.4 * step && still[k] > 0.12;
        // Left behind, or stretched by a body that stopped or drew in: it steps out of turn, but only while its neighbours stand.
        const strained = Math.abs(lag) > 0.5 * step + 0.35 * (1 - duty) * stride + 0.12 * c.legL && still[k] > 0.25
          && !(i > 0 && air[k - 2] >= 0) && !(i < n - 1 && air[k + 2] >= 0) && air[k ^ 1] < 0;
        if (due || strained || (taut[k] > 0.97 && still[k] > 0.1)) { air[k] = 0; from[k] = at[k]; aim[k] = due ? next : hub + 0.2 * step; start[k].copy(hold[k]);
          shift[k] = jointed ? choose(k, aim[k], wide) : 0; aim[k] += shift[k];
          ground(aim[k], wide, out); land[k] = out.y; arch[k] = clearance(k, wide);
        } else hold[k].y += (rest(hold[k].x, hold[k].z) - hold[k].y) * (1 - Math.exp(-dt / 0.05));
      }
      if (air[k] >= 0) {
        air[k] = Math.min(1, air[k] + Math.max(turned / (1 - duty), own * dt / 0.34));
        if (f >= duty && air[k] < 0.75) aim[k] += (next + shift[k] - aim[k]) * Math.min(1, dt * 12);
        // What it has to clear and where it comes down are judged again as the aim moves, never at a stroke.
        const heed = 1 - Math.exp(-dt / 0.07);
        // The feet beside it may keep it from its aim: it comes down where they let it.
        ground(Math.min(front, Math.max(rear, aim[k])), wide, out); land[k] += (out.y - land[k]) * (1 - Math.exp(-dt / 0.04));
        if (air[k] < 0.7) arch[k] += (clearance(k, wide) - arch[k]) * heed;
        const m = over(air[k]);
        at[k] = Math.min(front, Math.max(rear, lerp(from[k], aim[k], m)));
        ground(at[k], wide, hold[k]);
        way[k].copy(a);
        hold[k].y = lerp(start[k].y, land[k], m) + arch[k] * arc(air[k]);
        // The arc is slow at both ends: over an edge that stands right beside its foothold the claw is lifted besides.
        ground(at[k] + 0.12 * step * Math.sign(aim[k] - from[k]), wide, out);
        const brink = Math.max(out.y, groundAt(hold[k].x, hold[k].z)) + 0.05 * c.legL - hold[k].y;
        heave[k] += (Math.max(0, brink) * ease(1, 0.6, air[k]) - heave[k]) * (1 - Math.exp(-dt / 0.035));
        vault[k] += (heave[k] - vault[k]) * (1 - Math.exp(-dt / 0.035));
        hold[k].y += vault[k];
        if (air[k] >= 1) { air[k] = -1; still[k] = 0; }
      }
      const want = air[k] < 0 ? 1 : 0;
      bears[k] += (want - bears[k]) * Math.min(1, dt * 15);
      load[k] += (bears[k] - load[k]) * Math.min(1, dt * 15);
    }
  }

  const follow = (now: number, to: number, dt: number, up: number, down: number) => now + (to - now) * (1 - Math.exp(-dt / (to > now ? up : down)));
  /** A number known per pair of legs, read at the place v of the body. */
  const between = (list: (i: number) => number, v: number) => { const f = Math.max(0, Math.min(n - 1.001, (v - 0.1) / 0.8 * n - 0.5)), i = Math.floor(f); return lerp(list(i), list(i + 1), f - i); };
  const aloft = (i: number) => lifted[i], heel = (i: number) => load[i * 2] - load[i * 2 + 1];

  /** Mood and speed: how it goes, and what a touch does to it. */
  function feel(time: number, dt: number) {
    const since = sway.tap.value.x;
    if (since < last && since < 0.5) fright = 0;
    last = since;
    fright += dt;
    let will = tempo(time, salt, c.lazy) * (0.82 + 0.18 * Math.sin(time * 0.23 + salt * 3)), low = 0, ball = 0, drawn = 0, rush = 0;
    if (habit === 'centipede' && fright < 2.4) { will = fright < 0.35 ? 0 : 1; rush = will; drawn = 1 - will; }
    else if (habit === 'woolly' && fright < 5) { will = 0; ball = fright < 3.4 ? 1 : 0; drawn = fright < 3.8 ? 1 : 0; }
    else if (habit !== 'centipede' && habit !== 'woolly') { const hush = habit === 'millipede' ? 3 : 1.9; if (fright < hush) { will = 0; low = drawn = fright < hush - 0.5 ? 1 : 0; } }
    going = follow(going, will, dt, 0.16, fright < 1 ? 0.05 : 0.14);
    // Blood takes its time: the body lengthens and shrinks after its legs have changed their mind.
    flow = follow(flow, going, dt, 0.5, 0.6);
    dash = follow(dash, rush, dt, 0.25, 0.5);
    sought = follow(sought, fright < 4 ? 0 : 1 - going, dt, 0.5, 0.2); search = follow(search, sought, dt, 0.5, 0.24);
    sank = follow(sank, low, dt, 0.06, 0.4); sink = follow(sink, sank, dt, 0.07, 0.35);
    drew = follow(drew, drawn, dt, 0.06, 0.3); draw = follow(draw, drew, dt, 0.07, 0.35);
    curled = follow(curled, ball, dt, 0.2, 0.45); curl = follow(curl, curled, dt, 0.22, 0.45);
    grown = 1 + gait.extend * flow - (jointed ? 0.01 : 0.1) * sink;
  }

  function body(time: number, dt: number) {
    for (let i = 0; i < n; i++) lifted[i] = 1 - 0.5 * (load[i * 2] + load[i * 2 + 1]);
    for (let i = 0; i <= RINGS; i++) {
      const v = i / RINGS, w = c.girth(v) * 0.8, s = spot[i];
      path(gone - back(v), s, t);
      z.crossVectors(t, UP);
      smooth[i] = (groundAt(s.x, s.z) + groundAt(s.x + z.x * w, s.z + z.z * w) + groundAt(s.x - z.x * w, s.z - z.z * w)) / 3;
      if (sideways) s.addScaledVector(z, sideways * flow * Math.sin(TAU * (phase + waves * (v - 0.5))) * ease(0, 0.12, v));
      // The front lifts and looks about when it stops.
      const f = search * ease(0.34, 0, v);
      rise[i] = f * gait.rear * R * (1 + 0.6 * Math.sin(time * 0.7 + salt));
      s.addScaledVector(z, f * f * gait.rear * R * 1.3 * Math.sin(time * 0.53 + salt * 2));
    }
    // On jointed legs it rides high enough over what its feet climb for the knees to stay under the plates.
    if (jointed) for (let i = 0; i <= RINGS; i++) {
      z.crossVectors(ahead[i], UP);
      const e = legs[0].joints[3][1], g = spot[i];
      smooth[i] = Math.max(smooth[i], 0.7 * Math.max(groundAt(g.x + z.x * e, g.z + z.z * e), groundAt(g.x - z.x * e, g.z - z.z * e)));
    }
    // Between two rings may lie a twig.
    for (let i = RINGS; i > 0; i--) smooth[i] = Math.max(smooth[i], groundAt((spot[i].x + spot[i - 1].x) / 2, (spot[i].z + spot[i - 1].z) / 2));
    // It rises before what it is about to pass, feels the ground over a few segments and takes a moment to follow it.
    for (let i = RINGS; i > 0; i--) smooth[i] = Math.max(smooth[i], smooth[i - 1]);
    for (let k = 0; k < 2; k++) for (let i = 0, was = smooth[0]; i <= RINGS; i++) { const now = smooth[i]; smooth[i] = 0.25 * was + 0.5 * now + 0.25 * smooth[Math.min(RINGS, i + 1)]; was = now; }
    const settle = 1 - Math.exp(-dt / 0.16), crouch = Math.min(c.crouch, 0.32 * c.legL) * (jointed ? 0.4 : 0.65) * sink + 0.3 * c.legL * curl;
    for (let i = 0; i <= RINGS; i++) {
      const v = i / RINGS;
      under[i] = Number.isNaN(under[i]) ? smooth[i] : under[i] + (smooth[i] - under[i]) * settle;
      spot[i].y = under[i] + H + rise[i] + gait.hump * c.legL * between(aloft, v) * (1 - curl) - crouch - (jointed ? 0.12 : 0.35) * sink * R * ease(0.16, 0, v) + R * 0.02 * Math.sin(time * 1.1 - v * 4);
    }
    // Rolled up: the body turns about its own middle until both ends meet.
    let bent = 0;
    if (curl > 0.001) for (let i = 1; i < RINGS; i++) { a.subVectors(spot[i], spot[i - 1]); b.subVectors(spot[i + 1], spot[i]); bent += Math.atan2(a.z * b.x - a.x * b.z, a.x * b.x + a.z * b.z); }
    if (curl > 0.001) for (const dir of [1, -1]) {
      // It closes the way it already bends.
      const m = RINGS / 2, turn = curl * (Math.sign(bent) * 4.2 - bent) / RINGS;
      p.copy(spot[m]); b.copy(p);
      for (let i = m; i !== (dir > 0 ? RINGS : 0); i += dir) {
        const s = spot[i + dir], w = turn * (i + 0.5 * dir - m), co = Math.cos(w), si = Math.sin(w);
        q.subVectors(s, b); b.copy(s);
        p.x += q.x * co + q.z * si; p.y += q.y; p.z += q.z * co - q.x * si;
        s.copy(p);
      }
    }
    for (let i = 0; i <= RINGS; i++) {
      const v = i / RINGS, i0 = Math.max(0, i - 1), i1 = Math.min(RINGS, i + 1);
      t.subVectors(spot[i0], spot[i1]);
      const long = Math.max(0.6, Math.min(1.5, t.length() / (spacing * (i1 - i0)))), wide = jointed ? 1 : long ** -0.5;
      t.normalize();
      z.crossVectors(t, UP).normalize();
      // It leans towards the side whose legs are off the ground.
      y.crossVectors(z, t).addScaledVector(z, 0.07 * between(heel, v) * (1 - curl)).normalize();
      z.crossVectors(t, y).normalize();
      ahead[i].copy(t);
      bone(i, spot[i], t, y.multiplyScalar(wide), z.multiplyScalar(wide), r.set(xAt(v), 0, 0));
    }
  }

  function limbs(time: number, dt: number) {
    const heed = 1 - Math.exp(-dt / 0.08);
    for (let k = 0; k < count; k++) {
      const i = k >> 1, e = k & 1, sg = e ? 1 : -1, leg = legs[i], [j0, j1, j2, j3] = leg.joints, id = LEG_BASE + k * LEG_BONES, ring = Math.round(leg.v * RINGS);
      onBody(leg.v, leg.x, j0[0], sg * j0[1], hip);
      const up = rise[ring], loose = Math.max(curl, jointed ? ease(0.06 * c.legL, 0.4 * c.legL, up) : ease(0.2 * c.legL, 0.9 * c.legL, up));
      foot.copy(hold[k]);
      const below = groundAt(foot.x, foot.z);
      beneath[k] = Number.isNaN(beneath[k]) ? below : beneath[k] + (below - beneath[k]) * heed;
      t.copy(way[k]);
      if (loose > 0) {
        // Off the ground: the leg hangs from the body and treads slowly.
        const tuck = 0.3 * curl, tread = 0.12 * step * Math.sin(time * 2.1 + i * 0.9 + e * 2);
        onBody(leg.v, leg.x + tread, lerp(j3[0], j0[0], 0.2 + tuck), sg * lerp(j3[1], j0[1], 0.15 * (1 - curl)), out);
        foot.lerp(out, loose);
        foot.y = Math.max(foot.y, beneath[k] + 0.14 * R * loose);
        t.lerp(ahead[ring], loose).normalize();
      }
      const flight = air[k] < 0 ? 0 : Math.sin(Math.PI * air[k]), told = gauge.legs[k];
      told.standing = air[k] < 0 && loose === 0;
      told.tip.copy(foot);
      if (jointed) {
        // Coxa, femur, tibia, tarsus in one upright plane through hip and claw.
        const la = Math.hypot(j1[0] - j0[0], j1[1] - j0[1]), lb = Math.hypot(j2[0] - j1[0], j2[1] - j1[1]), tl = Math.hypot(j3[0] - j2[0], j3[1] - j2[1]);
        out.subVectors(foot, hip).setY(0).normalize();
        x.crossVectors(UP, out).multiplyScalar(sg);
        const slant = (j3[1] - j2[1]) / tl;
        // Beside a stone or the edge of a leaf the last joint stands up, or it would lie in it.
        let deep = 0;
        for (let q = 1; q <= 3; q++) deep = Math.max(deep, groundAt(foot.x - out.x * tl * slant * q / 3, foot.z - out.z * tl * slant * q / 3) + 0.35 * c.feelR - foot.y - tl * Math.sqrt(1 - slant * slant) * q / 3);
        steep[k] += (clamp01(deep / (0.2 * tl)) - steep[k]) * heed;
        const lay = slant * (1 - 0.5 * flight) * (1 - 0.85 * steep[k]);
        ankle.copy(foot).addScaledVector(out, -tl * lay).addScaledVector(UP, tl * Math.sqrt(1 - lay * lay));
        D.subVectors(ankle, hip);
        const far = (la + lb) * 0.998, give = 0.05 * far;
        let l = D.length();
        taut[k] = l / far;
        D.divideScalar(l);
        // Near its full reach it gives way little by little: a knee that locks at a stroke jerks.
        if (l > far - give) { l = far - give + give * Math.tanh((l - far + give) / give); ankle.copy(hip).addScaledVector(D, l); }
        const dl = Math.max(Math.abs(la - lb) * 1.02, Math.min(l, far)), on = (la * la - lb * lb + dl * dl) / (2 * dl);
        b.copy(UP).addScaledVector(D, -D.y).normalize();
        knee.copy(hip).addScaledVector(D, on).addScaledVector(b, Math.sqrt(Math.max(0, la * la - on * on)));
        D.subVectors(knee, hip).normalize();
        limb(id, hip, D, x, (j1[0] - j0[0]) / la, sg * (j1[1] - j0[1]) / la, r.set(leg.x, j0[0], sg * j0[1]));
        D.subVectors(ankle, knee).normalize();
        limb(id + 1, knee, D, x, (j2[0] - j1[0]) / lb, sg * (j2[1] - j1[1]) / lb, r.set(leg.x, j1[0], sg * j1[1]));
        D.subVectors(foot, ankle).normalize();
        limb(id + 2, ankle, D, x, (j3[0] - j2[0]) / tl, sg * (j3[1] - j2[1]) / tl, r.set(leg.x, j2[0], sg * j2[1]));
        continue;
      }
      // The root is part of the flank.
      const f = leg.v * (RINGS - 0.001), o = Math.floor(f) * 3, w = f - Math.floor(f);
      for (let g = 0; g < 3; g++) boneRows[id * 3 + g].copy(boneRows[o + g]).lerp(boneRows[o + 3 + g], w);
      // A soft leg is a bag of blood: what it loses in length it gains in girth.
      const ry = j3[0] - j0[0], rz = j3[1] - j0[1], l0 = Math.hypot(ry, rz), dy = ry / l0, dz = rz / l0;
      D.subVectors(foot, hip);
      const l = D.length(), long = l / l0;
      D.divideScalar(l);
      x.copy(t).addScaledVector(D, -t.dot(D)).normalize();
      a.crossVectors(x, D).multiplyScalar(sg);
      // The middle keeps the bow it was woven with, and bows out a little more when the leg is short.
      const my = j1[0] - j0[0], mz = j1[1] - j0[1];
      knee.copy(hip).addScaledVector(D, (my * dy + mz * dz) * long).addScaledVector(a, mz * dy - my * dz - 0.3 * Math.max(0, l0 - l));
      limb(id + 1, knee, D, x, dy, sg * dz, r.set(leg.x, j1[0], sg * j1[1]), long, Math.max(0.84, Math.min(1.16, long ** -0.5)) * (1 - 0.28 * curl));
      // The foot: flat while it stands and spread by the weight, heel first off the ground.
      const tilt = -0.55 * flight + 0.35 * loose, co = Math.cos(tilt), si = Math.sin(tilt), press = 1 + 0.13 * load[k] * (1 - loose);
      q.copy(t).multiplyScalar(co).addScaledVector(UP, si).multiplyScalar(press);
      a.copy(UP).multiplyScalar(co).addScaledVector(t, -si);
      b.crossVectors(t, UP).normalize().multiplyScalar(press);
      bone(id + 2, foot, q, a, b, r.set(leg.x, j3[0], sg * j3[1]));
    }
  }

  /** Feelers: each sweeps its own cone, comes down to touch what lies ahead, and starts back from it. */
  function feelers(time: number, dt: number) {
    // The rhythm wanders, so the phase is gathered: time by a changing rate would run wild on a page left open.
    sweep += dt * (0.9 + 0.25 * Math.sin(time * 0.17 + salt));
    onBody(0.03, c.brow.x, c.brow.y, 0, focus);
    const T = ahead[0], flat = out.crossVectors(T, UP).normalize();
    p.copy(T).setY(0).normalize();
    for (let e = 0; e < 2; e++) {
      const sg = e ? 1 : -1, base = feelBase + e * (FEELER + 1), w = sweep + e * 2.1 + salt;
      const reach = c.feel * (1 - (jointed ? 0 : 0.45 * draw + 0.12 * recoil[e])), link = reach / FEELER;
      // Now one, now the other goes down to feel the way.
      dip[e] += (clamp01(1.6 * Math.sin(w * 1.15) - 0.25) * (1 - draw) - dip[e]) * Math.min(1, dt * 7);
      // It starts back in a few hundredths of a second, not in one frame.
      kick[e] *= Math.exp(-dt / 0.3);
      recoil[e] += (kick[e] - recoil[e]) * (1 - Math.exp(-dt / 0.05));
      let yaw = sg * (0.42 + 0.2 * Math.sin(w * 0.8) + (jointed ? 0.9 : 0.3) * draw), pitch = lerp(0.3 + 0.16 * Math.sin(w * 1.3), -0.5, dip[e]) + 0.55 * recoil[e] + 0.15 * search - 0.2 * draw, touched = false;
      onBody(0.03, c.brow.x, c.brow.y, sg * c.brow.z, foot);
      for (let k = 0; k <= FEELER; k++) {
        x.copy(p).multiplyScalar(Math.cos(yaw) * Math.cos(pitch)).addScaledVector(flat, Math.sin(yaw) * Math.cos(pitch)).addScaledVector(UP, Math.sin(pitch));
        // Where the next joint would go into the ground, it lies along it instead.
        const o = e * (FEELER + 1) + k, now = Math.max(groundAt(foot.x + x.x * link, foot.z + x.z * link), groundAt(foot.x + x.x * link * 1.5, foot.z + x.z * link * 1.5));
        felt[o] = Number.isNaN(felt[o]) ? now : felt[o] + (now - felt[o]) * (1 - Math.exp(-dt / (now > felt[o] ? 0.035 : 0.12)));
        const floor = felt[o] + c.feelR * 1.35;
        if (foot.y + x.y * link < floor) {
          const s = Math.max(-0.95, Math.min(0.95, (floor - foot.y) / link)), g = Math.sqrt(1 - s * s) / Math.max(1e-4, Math.hypot(x.x, x.z));
          x.set(x.x * g, s, x.z * g);
          pitch = Math.max(pitch, Math.asin(s));
          touched ||= k > FEELER - 3;
        }
        y.copy(UP).addScaledVector(x, -x.y).normalize(); z.crossVectors(x, y);
        bone(base + k, foot, q.copy(x).multiplyScalar(reach / c.feel), y, z, r.set(c.feel * k / FEELER, 0, 0));
        foot.addScaledVector(x, link);
        yaw += sg * 0.1 + 0.14 * Math.sin(w * 1.3 - k * 0.8); pitch += -0.1 + 0.14 * Math.sin(w * 1.7 - k * 0.9) + 0.1 * dip[e];
      }
      if (touched && dip[e] > 0.6 && kick[e] < 0.12) kick[e] = 1;
    }
  }

  return {
    focus, gauge,
    animate(time: number, dt: number) {
      feel(time, dt);
      const pace = clamp01(going), duty = lerp(gait.slow, gait.fast, pace), stride = step / duty, steps = Math.max(1, Math.ceil(dt / 0.02)), h = dt / steps;
      for (let k = 0; k < steps; k++) {
        const moved = c.speed * going * (1 + 0.3 * dash) * h;
        gone += moved;
        phase += moved / stride;
        feet(time, h, duty, stride, moved / stride);
      }
      body(time, dt);
      limbs(time, dt);
      feelers(time, dt);
    },
  };
}
