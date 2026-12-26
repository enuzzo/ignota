import { BufferAttribute, DynamicDrawUsage, Vector3, type BufferGeometry } from 'three/webgpu';
import { cephalopod, type CephForm } from '../genome/cephalopod';
import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { jet, jetTime, type Stroke } from '../motion/jet';
import { Body, smooth, type Part, type SurfaceSample } from './parts';
import type { Plan, Ring } from './plans';

/**
 * The night arms: five cephalopod anatomies on one rig (docs/CEPHALOPOD-MOTION.md).
 *
 * One closed skin runs from the tip of the mantle over the head and on into the web between the
 * arms; each arm is a tube laid along a rib of that web. Everything is posed from a single
 * function of time, `Rig.pose`, which also makes the rest shape, so the body the lens frames, the
 * eyes rooted on it and the moving animal can never disagree.
 *
 * An arm is a curve of fixed length: the pose gives the direction at each step and the steps are
 * summed, so an arm bends, curls and reaches but never stretches. Each step feels the phrase a
 * little later than the one before it: the root leads and the tip follows.
 *
 * Local frame: x across the mantle, y down the axis from the mantle tip towards the arms, z
 * towards the lens. The crown, where the arms meet the head, is the origin; the head never moves
 * in this frame, so the eyes stay in their sockets.
 */
const TAU = 2 * Math.PI;
const across = new Vector3(0.89, 0.456, 0).normalize();
const axis = new Vector3(across.y, -across.x, 0);
/** The way the animal travels: mantle tip first. */
export const umbraForward = axis.clone().negate();
const bell = (x: number) => Math.exp(-x * x);
/** Outline of a fin across its base, -1 to 1: long skirts fade out, paddles are round. */
const outline = (x: number, round: boolean) => round ? Math.max(0, 1 - x * x) ** 0.62 : bell(Math.abs(x) ** 1.35);

const MANTLE = 72, WEB = 34, ROWS = MANTLE + WEB;
const STEPS = 40, ROUND = 12;
const DISC = 7;
/** Place between two arms, 0 to 1, of a column of the web: the columns gather at the arms, where the hem turns. */
const between = (phi: number, t: number) => phi - 0.24 * smooth(0, 0.3, t) * Math.sin(TAU * phi) / TAU;
/** How far the hem of the web hangs back between two arms: a sheet drawn tight bends evenly from arm to arm, with no straight stretch in the middle. */
const hollow = (phi: number) => 1.45 * Math.max(0, 4 * phi * (1 - phi)) ** 0.94;
/** Height of the eyes on the head (share of the mantle rows) and their angle above the side. */
const EYE = 0.885, ORBIT = 0.68;

interface Shape {
  /** Mantle length and half-width, arm length, crown radius, head half-width: shares of the size. */
  mantle: number; girth: number; arms: number; crown: number; head: number;
  /** Where the mantle is fullest, how pointed its tip is, depth against width. */
  full: number; point: number; depth: number;
  /** Fins: reach, how far a paddle widens from its base, middle and half-length along the mantle, sweep, waves along it, beats per second, stroke (rad). */
  fin: number; spread: number; finAt: number; finLong: number; sweep: number; finWaves: number; finRate: number; finBeat: number;
  /** Web: share of the arm it follows, and how deep its edge hangs between two arms. */
  web: number; sag: number;
  /** Arms at rest: opening at the root, how far they turn down again, curl of the tips (rad), thickness. */
  flare: number; hang: number; curl: number; thick: number;
  eye: number; feeler: number;
}

const SHAPES: Record<CephForm, Shape> = {
  // A squid's spindle: a skirt of fin along both flanks, slim arms and two long feelers.
  spindle: { mantle: 0.5, girth: 0.088, arms: 0.4, crown: 0.05, head: 0.066, full: 0.56, point: 0.85, depth: 0.92,
    fin: 0.15, spread: 0, finAt: 0.4, finLong: 0.36, sweep: 0.1, finWaves: 1.22, finRate: 0.42, finBeat: 0.62,
    web: 0.16, sag: 0.5, flare: 0.62, hang: 0.72, curl: 2.1, thick: 0.0165, eye: 0.52, feeler: 1.75 },
  // A dumbo octopus: a short round mantle rowing with two ears, arms joined almost to their tips.
  eared: { mantle: 0.34, girth: 0.135, arms: 0.44, crown: 0.085, head: 0.112, full: 0.5, point: 0.5, depth: 0.95,
    fin: 0.2, spread: 1.15, finAt: 0.48, finLong: 0.17, sweep: -0.22, finWaves: 0.42, finRate: 0.3, finBeat: 0.82,
    web: 0.72, sag: 0.34, flare: 1.18, hang: 0.98, curl: 2.4, thick: 0.02, eye: 0.42, feeler: 1 },
  // A vampire squid: a wide cloak with barbed ribs, small ears high on the mantle, great eyes.
  cloak: { mantle: 0.3, girth: 0.115, arms: 0.56, crown: 0.08, head: 0.105, full: 0.52, point: 0.62, depth: 0.95,
    fin: 0.115, spread: 0.9, finAt: 0.36, finLong: 0.15, sweep: -0.2, finWaves: 0.36, finRate: 0.36, finBeat: 0.75,
    web: 0.86, sag: 0.27, flare: 1.02, hang: 0.7, curl: 1.9, thick: 0.0185, eye: 0.54, feeler: 1 },
  // A glass squid: a balloon of clear water, paddles at its end, short arms held up.
  glass: { mantle: 0.56, girth: 0.155, arms: 0.27, crown: 0.045, head: 0.062, full: 0.58, point: 0.6, depth: 0.96,
    fin: 0.11, spread: 0.5, finAt: 0.13, finLong: 0.12, sweep: 0.1, finWaves: 0.5, finRate: 0.44, finBeat: 0.7,
    web: 0.12, sag: 0.5, flare: 0.95, hang: 0.5, curl: 2.6, thick: 0.0135, eye: 0.74, feeler: 1.9 },
  // A blanket octopus: a small mantle, and a cape strung between some of its arms.
  cape: { mantle: 0.29, girth: 0.1, arms: 0.62, crown: 0.07, head: 0.09, full: 0.52, point: 0.6, depth: 0.94,
    fin: 0.022, spread: 0, finAt: 0.42, finLong: 0.3, sweep: 0, finWaves: 1, finRate: 0.3, finBeat: 0.4,
    web: 0.93, sag: 0.27, flare: 0.92, hang: 0.62, curl: 1.7, thick: 0.0165, eye: 0.52, feeler: 1 },
};

/** The identity every draw of the body hangs from. */
const keyOf = (g: Genome) => g.seeds.reduce((h, s) => Math.imul(h ^ s, 0x2c1b3c6d) >>> 0, 0x51ed);

class Rig {
  readonly L: number;
  readonly shape: Shape;
  readonly arms: number;
  readonly sides: number;
  readonly cell: number;
  readonly count: number;
  private readonly key: number;
  private readonly long: number[] = [];
  private readonly webs: number[] = [];
  /** Arm tables: centre, outward direction, side, for every arm and step. */
  private readonly centre: Float32Array;
  private readonly outward: Float32Array;
  private readonly sideways: Float32Array;
  private readonly middle = new Float32Array(3 * (STEPS + 1));
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;

  constructor(private readonly g: Genome) {
    const { form, arms, feelers } = cephalopod(g.plan), P = g.plan;
    this.key = keyOf(g);
    this.L = 3.7 + P.size;
    const base = SHAPES[form], mix = (field: number, by: number) => 1 + by * (2 * unitAt(this.key, field, 620) - 1);
    // Siblings of one anatomy still differ in every proportion.
    this.shape = { ...base,
      mantle: base.mantle * (0.86 + 0.28 * P.tall), girth: base.girth * (0.86 + 0.3 * P.flare), arms: base.arms * (0.84 + 0.34 * P.reach),
      full: base.full * mix(0, 0.12), fin: base.fin * (0.78 + 0.5 * P.skirt), finAt: base.finAt * mix(1, 0.08), finLong: base.finLong * mix(2, 0.13),
      sweep: base.sweep + 0.25 * (P.lean - 0.5), web: base.web * mix(3, 0.09), sag: base.sag * (0.75 + 0.5 * P.fringe),
      flare: base.flare * mix(4, 0.14), curl: base.curl * (0.7 + 0.6 * P.curve), eye: base.eye * mix(5, 0.12), thick: base.thick * mix(6, 0.16),
    };
    this.arms = arms + feelers;
    this.cell = 2 * Math.round(48 / this.arms);
    this.sides = this.cell * this.arms;
    for (let k = 0; k < this.arms; k++) {
      const feeler = feelers > 0 && (k === 0 || k === this.arms - 1);
      this.long.push(feeler ? this.shape.feeler * mix(20 + k, 0.1) : mix(20 + k, 0.13));
      this.webs.push(feeler ? 0.05 : Math.min(0.96, this.shape.web * mix(40 + k, 0.07)));
    }
    if (form === 'cape') {
      // The cape hangs between neighbouring arms, longer than the rest; the others go almost free.
      const first = Math.floor(unitAt(this.key, 7, 620) * this.arms), wide = Math.ceil(this.arms * 0.5);
      for (let k = 0; k < this.arms; k++) {
        const inside = (k - first + this.arms) % this.arms < wide;
        this.long[k] *= inside ? 1.14 : 0.74;
        if (!inside) this.webs[k] = 0.24;
      }
    }
    const n = 3 * this.arms * (STEPS + 1);
    this.centre = new Float32Array(n);
    this.outward = new Float32Array(n);
    this.sideways = new Float32Array(n);
    this.cos = Float32Array.from({ length: this.sides + 1 }, (_, j) => Math.cos(TAU * j / this.sides));
    this.sin = Float32Array.from({ length: this.sides + 1 }, (_, j) => Math.sin(TAU * j / this.sides));
    this.count = this.arms * (STEPS + 1) * (ROUND + 1) + (DISC + 1 + ROWS + 1) * (this.sides + 1);
  }

  /** Length of the head along the axis: a short mantle still carries a round head, not a collar. */
  get skull() { return Math.max(0.22 * this.shape.mantle * this.L, 1.3 * this.head); }
  get mantle() { return 0.78 * this.shape.mantle * this.L + this.skull; }
  get head() { return this.shape.head * this.L; }

  /**
   * Station of mantle row `i`. The rows stand closer where an outline turns: at the tip, which closes in a dome and
   * not in a cut gem, and at both ends of an ear.
   */
  private station(i: number) {
    const f = this.shape, t = i / MANTLE, u = t * (1 - 0.62 * Math.exp(-t / 0.075)), x = (u - f.finAt) / f.finLong;
    return f.spread > 0 && Math.abs(x) < 1 ? u + (0.6 * f.finLong * Math.sin(Math.PI * x)) / Math.PI : u;
  }

  /** Half-width of the mantle and head at station `u`, before breath and stroke. */
  private girth(u: number) {
    const s = this.shape, L = this.L;
    const q = Math.min(1, u / 0.78), rise = Math.min(1, q / s.full), fall = smooth(s.full, 1, q);
    const sac = s.girth * L * Math.max(0, 1 - (1 - rise) ** 2) ** s.point;
    const neck = s.head * L * 0.95;
    const mantle = sac + (neck - sac) * fall ** 1.35 + 0.03 * neck * bell((u - 0.735) / 0.025);
    const head = s.head * L * (0.94 + 0.1 * bell((u - EYE) / 0.075));
    const h = smooth(0.715, 0.83, u), c = smooth(0.87, 1, u) ** 1.4;
    return (mantle + (head - mantle) * h) * (1 - c) + s.crown * L * c;
  }

  /**
   * Arm centre lines. `rest`: the open pose the lens frames. `phrase(k, s)` holds, per arm and at
   * four places along it, how gathered the arm is: neighbours close together and open in turn.
   */
  private poseArms(time: number, clock: number, turn: number, fright: number, rest: boolean) {
    const { shape: f, L } = this, move = this.g.move, crown = f.crown * L;
    const slow = 0.8 + 0.4 * move.rate, field = (move.field % 65536) * TAU / 65536;
    // The whole crown leans: its own curve, a slow sway, and the drag of a turn.
    const leanX = 0.34 * (this.g.plan.lean - 0.5) + 0.2 + (rest ? 0 : 0.17 * Math.sin(0.19 * slow * time + field)) - 0.7 * turn;
    const leanZ = rest ? 0 : 0.14 * Math.sin(0.137 * slow * time + 2 * field);
    // One arm at a time leaves the bunch to feel ahead, the next begins before it is back.
    const tour = 5.2, round = time * slow / tour + 0.37;
    const gathered = [0, 0, 0, 0], bloom = [0, 0, 0, 0];
    this.middle.fill(0);
    for (let k = 0; k < this.arms; k++) {
      const a = TAU * (k + 0.5) / this.arms, ca = Math.cos(a), sa = Math.sin(a);
      const own = unitAt(this.key, 60 + k, 620), phase = TAU * unitAt(this.key, 80 + k, 620), lax = 0.84 + 0.32 * unitAt(this.key, 100 + k, 620);
      const len = f.arms * L * this.long[k], ds = len / STEPS, feeler = this.long[k] > 1.4;
      const order = ((k * 3 + 1) % this.arms) / this.arms;
      for (let i = 0; i < 4; i++) {
        if (rest) { gathered[i] = 0; bloom[i] = 0; continue; }
        const late = i / 3 * (feeler ? 0.85 : 0.5);
        const early = jet(clock - late - 0.14 * order, fright - late), after = jet(clock - late - 1.5 * order, fright - late - 1.1 * order);
        const hold = Math.max(0.42 * early.intake + early.coast, after.coast);
        gathered[i] = 1 - 1 / (1 + hold ** 3 * 5 + hold * 0.7);
        bloom[i] = after.bloom;
      }
      const slot = ((round - k * ((this.arms > 6 ? 3 : 1) / this.arms) * 1) % 1 + 1) % 1;
      const reach = rest ? (k === 2 ? 0.55 : 0) : smooth(0, 0.2, slot) * (1 - smooth(0.3, 0.62, slot));
      const hover = rest ? 0.95 : 0.86 + 0.14 * Math.sin(0.33 * slow * time + phase * 0.35);
      const wave = TAU * 0.125 * slow * time, still = rest ? 0.4 : 1;
      let x = 0, y = 0, z = 0;
      const bx = crown * 0.86 * ca, bz = crown * 0.86 * sa;
      for (let i = 0; i <= STEPS; i++) {
        const s = i / STEPS, at = 3 * (k * (STEPS + 1) + i);
        const j = Math.min(2, Math.floor(s * 3)), w = s * 3 - j;
        const shut = gathered[j] + (gathered[j + 1] - gathered[j]) * w, puff = bloom[j] + (bloom[j + 1] - bloom[j]) * w;
        const open = hover * (1 - shut) * (1 + 0.24 * puff);
        const rise = smooth(0, 0.2, s), down = smooth(0.24, 0.92, s), tip = s * s * s;
        const curl = f.curl * (0.55 + 0.75 * own) * (feeler ? 0.35 : 1) * (1 - 0.86 * reach) * (0.82 + 0.18 * Math.sin(0.27 * slow * time + phase));
        const theta = open * (f.flare * lax * rise * (1 + 0.35 * reach) - f.hang * (0.6 + 0.4 * lax) * down * (1 - 0.5 * reach) + curl * tip * s)
          + 0.05 * shut + still * (0.2 * s * (1 - 0.6 * shut)) * Math.sin(TAU * 0.85 * s - wave + phase);
        const zeta = still * s * (0.24 * (1 - 0.65 * shut) * Math.sin(TAU * 0.6 * s - 0.77 * wave + 1.9 * phase)
          + reach * 0.62 * Math.sin(TAU * 0.13 * slow * time + phase - 1.6 * s));
        const ct = Math.cos(theta), st = Math.sin(theta), cz = Math.cos(zeta), sz = Math.sin(zeta);
        let dx = st * cz * ca - sz * sa + leanX * s * (1 - 0.4 * shut), dy = ct * cz, dz = st * cz * sa + sz * ca + leanZ * s;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
        dx *= inv; dy *= inv; dz *= inv;
        if (i > 0) { x += dx * ds; y += dy * ds; z += dz * ds; }
        const c = this.centre, o = this.outward, b = this.sideways;
        c[at] = bx + x; c[at + 1] = y; c[at + 2] = bz + z;
        // Outward: the back of the arm, square to its course.
        let nx = ct * ca, ny = -st, nz = ct * sa;
        const d = nx * dx + ny * dy + nz * dz;
        nx -= d * dx; ny -= d * dy; nz -= d * dz;
        const m = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + 1e-12);
        nx *= m; ny *= m; nz *= m;
        o[at] = nx; o[at + 1] = ny; o[at + 2] = nz;
        // n x T in this left-handed frame: n, side and course wind outwards.
        b[at] = ny * dz - nz * dy; b[at + 1] = nz * dx - nx * dz; b[at + 2] = nx * dy - ny * dx;
        const mid = 3 * i;
        this.middle[mid] += c[at] / this.arms; this.middle[mid + 1] += c[at + 1] / this.arms; this.middle[mid + 2] += c[at + 2] / this.arms;
      }
    }
  }

  /** Writes every vertex (arms, oral disc, then the skin) and its normal, in creature space. */
  pose(P: Float32Array, N: Float32Array, time: number, yawRate = 0, fright = 99, rest = false) {
    const f = this.shape, L = this.L, move = this.g.move, sides = this.sides, width = sides + 1;
    const clock = jetTime(time, move), turn = rest ? 0 : Math.tanh(yawRate * 0.8);
    this.poseArms(time, clock, turn, fright, rest);
    const { centre, outward, sideways } = this;
    let v = 0;
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
      P[v] = across.x * x + axis.x * y; P[v + 1] = across.y * x + axis.y * y; P[v + 2] = z;
      N[v] = across.x * nx + axis.x * ny; N[v + 1] = across.y * nx + axis.y * ny; N[v + 2] = nz;
      v += 3;
    };
    // Arms: a rounded back, a flatter oral side.
    const thick = f.thick * L;
    for (let k = 0; k < this.arms; k++) for (let i = 0; i <= STEPS; i++) {
      const at = 3 * (k * (STEPS + 1) + i), s = i / STEPS;
      const club = this.long[k] > 1.4 ? 0.62 + 0.8 * bell((s - 0.9) / 0.07) * (1 - smooth(0.95, 1, s)) : 1;
      const r = thick * club * (1 - 0.9 * s ** 0.95) * (i === STEPS ? 0.05 : 1);
      for (let j = 0; j <= ROUND; j++) {
        const a = TAU * j / ROUND, c = Math.cos(a), q = Math.sin(a), flat = c < 0 ? 0.68 : 1;
        put(centre[at] + r * (c * flat * outward[at] + q * 1.12 * sideways[at]),
          centre[at + 1] + r * (c * flat * outward[at + 1] + q * 1.12 * sideways[at + 1]),
          centre[at + 2] + r * (c * flat * outward[at + 2] + q * 1.12 * sideways[at + 2]),
          c * outward[at] + q * sideways[at], c * outward[at + 1] + q * sideways[at + 1], c * outward[at + 2] + q * sideways[at + 2]);
      }
    }
    // The oral disc closes the head between the arms.
    const crown = f.crown * L;
    for (let i = 0; i <= DISC; i++) {
      const t = i / DISC, r = crown * (1 - 0.985 * t);
      for (let j = 0; j <= sides; j++) put(r * this.cos[j], crown * (0.22 * Math.sin(Math.PI * t) - 0.35 * t ** 6), r * this.sin[j], 0, 1, 0);
    }

    // The skin, in the local frame first: its normals come from the posed grid itself.
    const skin = v / 3, S = this.scratch;
    let w = 0;
    const beat = f.finRate * (4 / L) ** 0.7 * (0.75 + 0.55 * move.rate), field = (move.field % 65536) * TAU / 65536;
    // One clock for both fins: it hurries and lingers, so strokes come in groups with a pause.
    const fin = TAU * beat * time + 2.6 * Math.sin(TAU * 0.057 * time + field);
    const effort = rest ? 0 : 0.72 + 0.28 * Math.sin(TAU * 0.057 * time + field + 0.6);
    const breath = rest ? 0 : Math.sin(TAU * 0.21 * time + field);
    const Lm = f.mantle * L, headW = this.head, skull = this.skull;
    const nodX = 0.16 * (unitAt(this.key, 8, 620) - 0.5) + (rest ? 0 : 0.07 * Math.sin(0.23 * time + field) + 0.2 * turn);
    const nodZ = rest ? 0 : 0.05 * Math.sin(0.19 * time + 1 + field);
    let now: Stroke = jet(0);
    for (let i = 0; i < MANTLE; i++) {
      const u = this.station(i), soft = 1 - smooth(0.6, 0.79, u);
      // The contraction runs from the collar to the tip.
      if (!rest && i % 3 === 0) now = jet(clock - 0.2 * (1 - u), fright - 0.2 * (1 - u));
      const swell = 1 + soft * (0.035 * breath + 0.13 * now.intake - 0.3 * now.squeeze) * smooth(0, 0.2, u);
      const X = this.girth(u) * swell, Z = X * (f.depth + (1 - f.depth) * smooth(0.7, 0.8, u));
      const bend = Math.max(0, 1 - u / 0.78) ** 2;
      const cx = Lm * bend * nodX, cz = Lm * bend * nodZ, y = -(u > 0.78 ? skull * (1 - u) / 0.22 : skull + Lm * (0.78 - u)) * (1 + soft * 0.035 * now.squeeze);
      const reach = f.fin * L * outline((u - f.finAt) / f.finLong, f.spread > 0) * smooth(0, 0.05, u) * soft;
      const lay = 1 - 0.75 * Math.min(1, now.coast), held = effort * lay;
      const angle = fin - TAU * f.finWaves * (u - f.finAt) / (2.4 * f.finLong);
      const place = Math.abs(u - f.finAt) / f.finLong;
      // An ear stands on a shoulder of the flank that flattens well before and after it.
      const presence = f.spread > 0 ? soft * smooth(1.55, 0.5, place) : Math.min(1, reach / (0.35 * f.girth * L));
      for (let j = 0; j <= sides; j++) {
        const c = this.cos[j], q = this.sin[j], side = c < 0 ? -1 : 1, lat = Math.abs(c);
        const wide = smooth(0.42, 1, lat), d = reach * wide;
        // The root leads, the margin follows a third of a stroke later, and swings furthest.
        const psi = 0.16 * wide + f.finBeat * held * (1 - 0.3 * turn * side) * (0.35 + 0.65 * wide) * Math.sin(angle - 1.5 * wide);
        let x = side * (X * lat + d * Math.cos(0.75 * psi)), z = Z * q * (1 - 0.88 * presence * smooth(0.36, 0.86, lat)) + d * Math.sin(psi);
        if (u > 0.76) {
          const e = Math.hypot((u - EYE) * skull / (0.22 * f.eye * headW), (Math.atan2(q, lat) - ORBIT) / (0.95 * f.eye));
          const brow = headW * smooth(0.76, 0.8, u) * (1 - smooth(0.95, 1, u)) * (0.24 * bell(e / 1.9) + 0.13 * bell((e - 1.0) / 0.42) - 0.2 * bell(e / 0.9));
          x += brow * c; z += brow * q;
        }
        S[w++] = cx + x; S[w++] = y + (f.sweep + (f.spread > 0 ? 0.24 * held * Math.cos(angle - 1.5 * wide) : 0)) * d + (1 - lay) * 0.3 * d + f.spread * (u - f.finAt) * Lm * smooth(0, 0.8, d / (f.fin * L)); S[w++] = cz + z;
      }
    }
    // The web: a sheet hung between neighbouring ribs, full when it opens, pleated when it shuts.
    const last = this.arms - 1, M = this.middle, sway = TAU * 0.16 * time;
    const openness = rest ? 1 : 1 - Math.min(1, jet(clock - 0.4, fright - 0.4).coast);
    const billow = rest ? 0.05 : 0.05 + 0.13 * jet(clock - 1, fright - 1).bloom + 0.02 * breath;
    for (let i = 0; i <= WEB; i++) {
      const t = i / WEB;
      for (let j = 0; j <= sides; j++) {
        const g = (j / this.cell - 0.5 + this.arms) % this.arms, k = Math.min(last, Math.floor(g)), phi = between(g - k, t), m = k === last ? 0 : k + 1;
        const hang = 4 * phi * (1 - phi), hem = hollow(phi) * (0.8 + 0.4 * unitAt(this.key, 120 + k, 620));
        const s = t * (this.webs[k] + (this.webs[m] - this.webs[k]) * phi * phi * (3 - 2 * phi)) * (1 - Math.min(f.sag * hem, 0.8));
        const e = Math.min(STEPS - 1, Math.floor(s * STEPS)), h = s * STEPS - e;
        const a = 3 * (k * (STEPS + 1) + e), b = 3 * (m * (STEPS + 1) + e), lift = i === 0 ? 0.14 * crown : thick * 0.3 * (1 - s) + 0.14 * crown * (1 - smooth(0, 0.3, s));
        const ax = centre[a] + (centre[a + 3] - centre[a]) * h + outward[a] * lift, ay = centre[a + 1] + (centre[a + 4] - centre[a + 1]) * h + outward[a + 1] * lift, az = centre[a + 2] + (centre[a + 5] - centre[a + 2]) * h + outward[a + 2] * lift;
        const bx = centre[b] + (centre[b + 3] - centre[b]) * h + outward[b] * lift, by = centre[b + 1] + (centre[b + 4] - centre[b + 1]) * h + outward[b + 1] * lift, bz = centre[b + 2] + (centre[b + 5] - centre[b + 2]) * h + outward[b + 2] * lift;
        const mx = M[3 * e] + (M[3 * e + 3] - M[3 * e]) * h, mz = M[3 * e + 2] + (M[3 * e + 5] - M[3 * e + 2]) * h;
        const ra = Math.hypot(ax - mx, az - mz), rb = Math.hypot(bx - mx, bz - mz);
        const x = ax + (bx - ax) * phi - mx, z = az + (bz - az) * phi - mz, r = Math.hypot(x, z) + 1e-6;
        const ruffle = t * t * hang * Math.sin(TAU * phi + 1.7 * k - sway - 1.4 * t);
        const pleat = (1 - openness) * t * 0.2 * Math.sin(TAU * 1.5 * phi) ** 2;
        const full = (ra + (rb - ra) * phi) * (1 + hang * t * billow * 2 + 0.06 * ruffle - pleat) / r;
        S[w++] = i === 0 ? crown * this.cos[j] : mx + x * full;
        S[w++] = i === 0 ? 0 : ay + (by - ay) * phi + 0.022 * L * f.web * ruffle;
        S[w++] = i === 0 ? crown * this.sin[j] : mz + z * full;
      }
    }
    v = 3 * skin;
    for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= sides; j++) {
      const at = 3 * (i * width + j);
      const d = at + (j === sides ? 1 - sides : 1) * 3, e = at + (j === 0 ? sides - 1 : -1) * 3;
      const a = at + (i === ROWS ? 0 : 3 * width), b = at - (i === 0 ? 0 : 3 * width);
      const x1 = S[a] - S[b], y1 = S[a + 1] - S[b + 1], z1 = S[a + 2] - S[b + 2], x2 = S[d] - S[e], y2 = S[d + 1] - S[e + 1], z2 = S[d + 2] - S[e + 2];
      let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2;
      const m = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (m > 1e-9) { nx /= m; ny /= m; nz /= m; } else { nx = 0; ny = -1; nz = 0; }
      put(S[at], S[at + 1], S[at + 2], nx, ny, nz);
    }
  }
  private _scratch?: Float32Array;
  private get scratch() { return (this._scratch ??= new Float32Array(3 * (ROWS + 1) * (this.sides + 1))); }

  /** What the skin material reads at each vertex: (station, edge, along the arm, round it). */
  region(): Float32Array {
    const out = new Float32Array(4 * this.count);
    let v = 0;
    const put = (a: number, b: number, c: number, d: number) => { out[v++] = a; out[v++] = b; out[v++] = c; out[v++] = d; };
    for (let k = 0; k < this.arms; k++) for (let i = 0; i <= STEPS; i++) for (let j = 0; j <= ROUND; j++) put(3, this.long[k] > 1.4 ? 1 : 0, i / STEPS, 2 + j / ROUND);
    for (let i = 0; i <= DISC; i++) for (let j = 0; j <= this.sides; j++) put(-1, i / DISC, 0, 0);
    for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= this.sides; j++) {
      const u = this.station(i), g = (j / this.cell - 0.5 + this.arms) % 1;
      if (i < MANTLE) {
        const reach = outline((u - this.shape.finAt) / this.shape.finLong, this.shape.spread > 0) * smooth(0, 0.05, u);
        put(u, smooth(0.42, 1, Math.abs(this.cos[j])) * reach, 0, g);
      } else put(1 + (i - MANTLE) / WEB, 0, (i - MANTLE) / WEB, between(g, (i - MANTLE) / WEB));
    }
    return out;
  }
}

/** A part read off a posed grid: exact at its vertices, bilinear between them. */
function gridPart(P: Float32Array, N: Float32Array, start: number, rows: number, sides: number, reach: number): Part {
  const stride = sides + 1, mid = new Float32Array(3 * (rows + 1));
  for (let i = 0; i <= rows; i++) for (let j = 0; j < sides; j++) for (let c = 0; c < 3; c++) mid[3 * i + c] += P[3 * (start + i * stride + j) + c] / sides;
  const read = (A: Float32Array, u: number, a: number, c: number) => {
    const y = Math.max(0, Math.min(rows, u * rows)), x = (((a / TAU) % 1 + 1) % 1) * sides;
    const i = Math.min(rows - 1, Math.floor(y + 1e-9)), j = Math.min(sides - 1, Math.floor(x + 1e-6)), v = y - i, h = Math.max(0, x - j);
    const at = (q: number, p: number) => A[3 * (start + q * stride + p) + c];
    return (at(i, j) * (1 - h) + at(i, j + 1) * h) * (1 - v) + (at(i + 1, j) * (1 - h) + at(i + 1, j + 1) * h) * v;
  };
  return {
    role: 'body', rows, sides, bound: { x: 0, y: 0, z: 0, r: reach },
    // Nothing is scattered on this body and its organs are set by hand: no part buries another.
    sd: () => reach,
    sample(u: number, a: number, s: SurfaceSample) {
      const y = Math.max(0, Math.min(rows, u * rows)), i = Math.min(rows - 1, Math.floor(y)), v = y - i, e = 0.5 / rows, h = 0.5 * TAU / sides;
      [s.px, s.py, s.pz] = [0, 1, 2].map((c) => read(P, u, a, c));
      const n = new Vector3(...([0, 1, 2].map((c) => read(N, u, a, c)) as [number, number, number])).normalize();
      s.nx = n.x; s.ny = n.y; s.nz = n.z;
      [s.cx, s.cy, s.cz] = [0, 1, 2].map((c) => mid[3 * i + c] * (1 - v) + mid[3 * i + 3 + c] * v);
      const t = new Vector3(...([0, 1, 2].map((c) => read(P, Math.min(1, u + e), a, c) - read(P, Math.max(0, u - e), a, c)) as [number, number, number]));
      const b = new Vector3(...([0, 1, 2].map((c) => read(P, u, a + h, c) - read(P, u, a - h, c)) as [number, number, number]));
      s.lu = t.length() * rows; s.la = b.length() / (2 * h);
      t.normalize(); b.normalize();
      s.tx = t.x; s.ty = t.y; s.tz = t.z; s.ax = b.x; s.ay = b.y; s.az = b.z;
      s.r = Math.hypot(s.px - s.cx, s.py - s.cy, s.pz - s.cz);
      s.f = 1; s.k = 0;
      return s;
    },
  };
}

export function umbra(g: Genome, _pk: number): Plan {
  const rig = new Rig(g), P = new Float32Array(3 * rig.count), N = new Float32Array(3 * rig.count);
  rig.pose(P, N, 0, 0, 99, true);
  const parts: Part[] = [], reach = 2 * rig.L;
  let start = 0;
  const add = (rows: number, sides: number) => { parts.push(gridPart(P, N, start, rows, sides, reach)); start += (rows + 1) * (sides + 1); };
  for (let k = 0; k < rig.arms; k++) add(STEPS, ROUND);
  add(DISC, rig.sides);
  add(ROWS, rig.sides);
  const size = rig.shape.eye * rig.head * 1.04;
  const rings: Ring[] = [ORBIT, Math.PI - ORBIT].map((phase) => ({
    part: parts.length - 1, u: EYE * MANTLE / ROWS, phase, count: 1, kind: 'bead', slot: 1, tone: 4,
    width: size, length: size, ragged: 0,
    axis: (s, v) => { v[0] = s.nx; v[1] = s.ny; v[2] = s.nz; },
  }));
  const { form } = cephalopod(g.plan);
  return {
    kind: 'drifter', mode: 'drift', body: new Body(parts, { origin: axis.clone().multiplyScalar(-rig.mantle), dir: axis, length: rig.L }),
    zones: [{ kind: null, slot: 0, carpet: false }], zoneAt: (_s, _u, _a, out) => { out[0] = 1; },
    rings, frills: [], budget: 200, room: false, family: 'umbra', oddity: 'true', clear: form === 'glass' ? 0.72 : 0.42, abyss: true, livery: 'glass',
  };
}

/**
 * Poses the mesh in place, once a frame: `pose(time, yaw rate, seconds since a touch)`. The
 * studio and the aquarium share it.
 */
export function animateUmbra(mesh: BufferGeometry, genome: Genome) {
  const rig = new Rig(genome);
  const pos = mesh.getAttribute('position') as BufferAttribute, normal = mesh.getAttribute('normal') as BufferAttribute;
  if (pos.count !== rig.count) throw Error('umbra: the mesh and the rig disagree');
  mesh.setAttribute('rest', pos.clone());
  mesh.setAttribute('region', new BufferAttribute(rig.region(), 4));
  pos.setUsage(DynamicDrawUsage);
  normal.setUsage(DynamicDrawUsage);
  return (time: number, yawRate = 0, fright = 99) => {
    rig.pose(pos.array as Float32Array, normal.array as Float32Array, time, yawRate, fright);
    pos.needsUpdate = true;
    normal.needsUpdate = true;
  };
}
