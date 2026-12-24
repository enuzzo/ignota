import { Vector3 } from 'three/webgpu';
import { Bones, type Drive, type Rigging } from './rig';

/**
 * How the armoured animals of open water move: an isopod, a trilobite, a radiodont.
 *
 * What the zoologists measured (docs/DECISIONS.md has the sources): legs in a row beat one after
 * the other, the hindmost first, each a sixth of a cycle or so before the one ahead; the power
 * stroke is quick with the paddle stiff and spread, the recovery slow with it folded; swimming
 * faster is done with a wider and quicker beat, not with another order. The lag is also what
 * keeps neighbours apart, so the widest beat a row may make is worked out from its spacing.
 *
 * Every leg turns in a plane of its own, about joints set at birth. Its plane swings no further
 * than the gap to the next one allows, and it is never raised above the line that passes under
 * the plates (`ceiling`, found by the builder): nothing has to be pushed out of anything later.
 */
const { sin, cos, max, min, exp, PI, floor, atan, tanh } = Math, TAU = PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, x: number) => { const t = min(max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const wrap = (x: number) => x - floor(x);

/** One beat: from -1 (ahead) to 1 (behind) over the power share, then slowly back. Smooth at both ends. */
export const beat = (x: number, power: number) => { const f = wrap(x); return f < power ? -cos((PI * f) / power) : cos((PI * (f - power)) / (1 - power)); };
/** How far into its recovery a limb is: 0 through the power stroke, up to 1 half way back. */
export const recovery = (x: number, power: number) => { const f = wrap(x); return f < power ? 0 : sin((PI * (f - power)) / (1 - power)) ** 2; };
/** A wandering value about 0, within 1: two slow waves that never line up. */
const wander = (t: number, k: number) => 0.6 * sin(t + k * 2.4) + 0.4 * sin(t * 1.73 + k * 5.1);
/** Drawn in at a touch: in a tenth of a second, held a moment, let go slowly. */
const flinch = (age: number, hold: number, back: number, snap = 0.14) => ease(0, snap, age) * (1 - ease(hold, hold + back, age));
/** The same after one touch more: while the new one is still closing, the animal never opens below what it had drawn in. */
const drawn = (was: number, age: number, now: number, snap = 0.14) => (age < snap ? max(was, now) : now);
/** A tap of a feeler: once in a while, quick out and slower back. */
const flick = (t: number, k: number) => { const x = t * 0.23 + k * 0.37, i = floor(x), on = wrap(sin(i * 12.9898 + k * 78.233) * 43758.5453); return on < 0.45 ? 0 : sin(PI * ease(0, 0.16, (x - i - 0.2 * on) * 1.1) ** 0.7) * (1 - ease(0.1, 0.3, x - i)); };

/** Follows a value with a lag, station by station: how a turn or a shiver runs down a body. */
class Trail {
  private readonly v: Float32Array;
  constructor(n: number, private readonly tau: number) { this.v = new Float32Array(n); }
  step(lead: number, dt: number) { const k = 1 - exp(-dt / this.tau); for (let i = 0; i < this.v.length; i++) this.v[i] += ((i ? this.v[i - 1] : lead) - this.v[i]) * k; }
  at(i: number) { return this.v[min(max(i, 0), this.v.length - 1)]; }
}

export interface Joint { at: Vector3; axis: Vector3 }
/** A row of plates. The one at `still` keeps the pose of the animal, the others follow from it both ways. */
export interface Trunk { bones: number[]; still: number; /** Between bone i and i + 1: the place, the side (the tail dips about it), the back. */ hinges: { at: Vector3; side: Vector3; up: Vector3 }[] }
export interface Walker {
  /** Bone of the plate it hangs from, and its own bones, root to claw. */
  plate: number; bones: number[]; z: number; row: number;
  /** Joints from the root out, all about `across` (a positive turn lifts); `up` is what the root swings about. */
  at: Vector3[]; across: Vector3; up: Vector3;
  /** How far the root may lift from the pose at rest, and swing each way, radians. */
  ceiling: number; swing: number;
}
export interface Paddle { body: number; bones: [number, number]; row: number; /** Hinge and elbow; about `side` a positive turn goes back. */ at: [Vector3, Vector3]; side: Vector3 }
/** A feeler or a tail thread: joints from the root out, each turning about two axes. */
export interface Feeler { body: number; bones: number[]; at: Vector3[]; up: Vector3; side: Vector3; z: number; k: number }

/** Bends a row of plates: `bow(i)` and `veer(i)` are the turns between plate i and i + 1. */
function bendTrunk(b: Bones, t: Trunk, bow: (i: number) => number, veer: (i: number) => number) {
  const { bones, still, hinges } = t;
  b.turn(bones[still], -1, hinges[0].at, hinges[0].side, 0);
  for (let i = still; i < hinges.length; i++) { const h = hinges[i]; b.turn(bones[i + 1], bones[i], h.at, h.up, veer(i)).also(bones[i + 1], h.at, h.side, bow(i)); }
  for (let i = still - 1; i >= 0; i--) { const h = hinges[i]; b.turn(bones[i], bones[i + 1], h.at, h.up, -veer(i)).also(bones[i], h.at, h.side, -bow(i)); }
}

function swingFeeler(b: Bones, f: Feeler, t: number, wide: number, turn: number, back: number) {
  let parent = f.body;
  for (let i = 0; i < f.bones.length; i++) {
    // Each joint does what the one before it did a moment ago.
    const s = t - i * 0.16, share = i ? 0.75 : 1;
    const yaw = share * (wide * wander(s * 0.9, f.k) - f.z * back * 0.5) - turn * 0.35 * share, lift = share * (wide * 0.8 * wander(s * 1.13 + 4, f.k + 3) - 0.22 * flick(s, f.k));
    b.turn(f.bones[i], parent, f.at[i], f.up, yaw).also(f.bones[i], f.at[i], f.side, lift);
    parent = f.bones[i];
  }
}

/** Isopod and trilobite. */
export interface CrustSpec {
  count: number; tri: boolean; seed: number;
  trunk: Trunk; walkers: Walker[]; paddles: Paddle[]; feelers: Feeler[];
  /** The gills of a trilobite's legs: a bone each, hinged at the leg's root. */
  gills: { bone: number; walker: number; at: Vector3; across: Vector3; up: Vector3 }[];
  /** The two pairs of plates beside the tail. */
  fans: { bone: number; body: number; at: Vector3; up: Vector3; side: Vector3; z: number; k: number }[];
  /** Lag from a leg to the one behind it, cycles. */
  lag: number;
  eyeBone(at: readonly number[]): number;
}

export function crust(o: CrustSpec): Rigging {
  const joints = o.trunk.hinges.length, late = new Trail(joints, 0.13), veered = new Trail(joints, 0.1);
  let stride = o.seed * 7, row = o.seed * 3, eager = 0.4, kept = 0;
  let b: Bones | null = null;
  const aside = new Vector3(), middle = o.walkers.reduce((n, w) => Math.max(n, w.row), 0) / 2;
  return {
    way: 1, rows: o.count * 3, eyeBone: o.eyeBone,
    pose({ time: t, dt, effort, turn, touched }: Drive, out) {
      if (b?.m !== out) b = new Bones(out);
      eager += (effort - eager) * (1 - exp(-dt / 0.35));
      const go = min(eager, 1.5), balled = (kept = drawn(kept, touched, flinch(touched, o.tri ? 0.75 : 0.35, o.tri ? 1.5 : 1))), open = 1 - balled;
      stride += dt * (o.tri ? 0.34 + 0.5 * go : 0.3 + 0.12 * go) * mix(1, 0.4, balled);
      // Pleopods also breathe: at rest they beat slowly and never stop.
      row += dt * (0.42 + 0.75 * go);
      late.step(turn, dt); veered.step(sin(row * PI + 0.6) * go, dt);

      const roll = ((o.tri ? 0.9 : 0.85) * balled) / joints, tide = 0.45 * wander(t * 0.4, o.seed);
      const steer = (i: number) => min(max(-late.at(i) * 0.4, -0.35), 0.35) / joints;
      // Bent under it may go a long way, bent back hardly at all: the hind edges would meet the next plates.
      const bow = (i: number) => { const x = 0.02 * go * sin(row * TAU * 0.5 - i * 0.55) + 0.008 * tide + 0.01 * veered.at(i); return (x > -0.006 ? x : -0.006 + 0.012 * tanh((x + 0.006) / 0.012)) + roll; };
      bendTrunk(b, o.trunk, bow, steer);

      const power = o.tri ? 0.4 : 0.42;
      for (const w of o.walkers) {
        // The hindmost beats first. An isopod treads left and right in turn, a trilobite rows with both.
        const x = stride + w.row * o.lag + (o.tri || w.z > 0 ? 0 : 0.5), s = beat(x, power), r = recovery(x, power);
        const own = 1 + 0.15 * wander(t * 0.5, w.row * 0.3 + w.z), wide = w.swing * open * (o.tri ? mix(0.5, 0.88, min(go, 1)) : mix(1, 0.6, min(go, 1))) * own / 1.22;
        // Under way an isopod trails its legs; at rest they hang and grope.
        const trail = o.tri ? 0 : 0.2 * min(go, 1.2);
        const yaw = wide * s + trail, press = 0.26;
        const lift = w.ceiling - 0.05 - press * (1 - r) * own * mix(0.5, 1, open) - 0.12 * balled;
        // On the way back the knees draw in, on the stroke they straighten.
        const fold = (o.tri ? 0.2 : 0.42) * r * open + (o.tri ? 0.1 : 0.75) * balled + 0.08 * (1 + wander(t * 0.7, w.row * 0.3 + w.z * 3));
        // Rolled up, the plates turn the legs of the two ends against each other: each swings back by as much. The planes of
        // a trilobite's legs meet under the belly, so it hardly folds them.
        const [root, knee, shin, claw] = w.bones;
        b.turn(root, w.plate, w.at[0], w.up, w.z * yaw).also(root, w.at[0], w.across, lift).also(root, w.at[0], aside.crossVectors(w.across, w.up).multiplyScalar(w.z), roll * (middle - w.row));
        b.turn(knee, root, w.at[1], w.across, -0.3 * fold);
        b.turn(shin, knee, w.at[2], w.across, 0.12 * (1 - r) * open - 0.9 * fold);
        if (claw !== undefined) b.turn(claw, shin, w.at[3], w.across, 0.1 * (1 - r) - 0.55 * fold);
      }
      for (const g of o.gills) {
        const w = o.walkers[g.walker], x = stride + w.row * o.lag - 0.07, s = beat(x, power), r = recovery(x, power);
        // The comb is spread on the stroke and lies flat on the way back.
        b.turn(g.bone, w.plate, g.at, g.up, w.z * (w.swing * 0.8 * s * open + 0.1)).also(g.bone, g.at, g.across, -0.05 - 0.2 * (1 - r) * mix(0.5, 1, min(go, 1)) - 0.1 * balled);
      }
      // Broad plates closer together than they are long: only a short lag keeps each off the next.
      for (const p of o.paddles) {
        const reach = mix(0.45, 1, min(go, 1.2) / 1.2) * mix(1, 0.3, balled), x = row + p.row * 0.09, s = beat(x, 0.38), r = recovery(x, 0.38);
        b.turn(p.bones[0], p.body, p.at[0], p.side, 0.5 * reach * s + 0.16 * (1 - reach) + 0.35 * balled);
        b.turn(p.bones[1], p.bones[0], p.at[1], p.side, 0.42 * reach * r + 0.1);
      }
      for (const f of o.fans) {
        // The tail fan opens to brake and to turn, and closes for speed.
        const spread = 0.16 * (1 - min(go, 1)) + 0.3 * balled + 0.25 * max(0, -f.z * late.at(joints - 1)) + 0.05 * wander(t * 0.6, f.k);
        b.turn(f.bone, f.body, f.at, f.up, -f.z * spread * f.k).also(f.bone, f.at, f.side, 0.06 * veered.at(joints - 1) + 0.05 * f.k);
      }
      for (const f of o.feelers) swingFeeler(b, f, t, 0.1, turn, 0.35 * balled);
    },
  };
}

export interface Lobe { body: number; bones: [number, number]; row: number; z: number; at: [Vector3, Vector3]; /** Along the body, towards the tail. */ back: Vector3; side: Vector3; out: [Vector3, Vector3]; /** Half its span over the spacing of the row: how steep the wave is under it. */ steep: number }
export interface RadiodontSpec {
  count: number; seed: number; trunk: Trunk; lobes: Lobe[]; feelers: Feeler[];
  /** The great appendages: anchors along each, curling about `side`. */
  arms: { bones: number[]; at: Vector3[]; side: Vector3; up: Vector3; z: number }[];
  stalks: { bone: number; at: Vector3; up: Vector3; side: Vector3; z: number }[];
  blades: { bone: number; at: Vector3; up: Vector3; side: Vector3; z: number; k: number }[];
  eyeBone(at: readonly number[]): number;
}

/** Phase from one lobe to the next, radians: about one wave on the animal, running to the tail. A shorter wave bends the row so sharply that a hind edge would come up through the next lobe. */
export const LOBE_LAG = 0.4;

export function radiodontRig(o: RadiodontSpec): Rigging {
  const joints = o.trunk.hinges.length, late = new Trail(joints, 0.07), last = o.trunk.bones[o.trunk.bones.length - 1];
  let phase = o.seed * 20, eager = 0.4, kept = 0, b: Bones | null = null;
  /** Down fast, up slower. */
  const swell = (x: number) => sin(x - 0.2 * sin(x));
  return {
    way: 1, rows: o.count * 3, eyeBone: o.eyeBone,
    pose({ time: t, dt, effort, turn, touched }: Drive, out) {
      if (b?.m !== out) b = new Bones(out);
      eager += (effort - eager) * (1 - exp(-dt / 0.4));
      const go = min(eager, 1.5), shock = (kept = drawn(kept, touched, flinch(touched, 0.25, 0.9)));
      phase += dt * TAU * (0.24 + 0.34 * go);
      late.step(turn, dt);
      const lag = LOBE_LAG, amp = 0.25 + 0.15 * min(go, 1.2);
      bendTrunk(b, o.trunk, (i) => 0.022 * mix(0.4, 1, i / joints) * min(go, 1) * sin(phase - i * lag - 0.9) + (0.25 * shock) / joints, (i) => min(max(-late.at(i) * 0.5, -0.28), 0.28) / joints);
      for (const f of o.lobes) {
        // The side on the inside of a turn rows less.
        const a = min(amp * (1 + min(max(f.z * turn * 0.5, -0.45), 0.25)), 0.31) * (1 - 0.6 * shock), x = phase - f.row * lag;
        const up1 = a * swell(x), x2 = x - 0.75, up2 = a * swell(x2);
        // The lobe lies along the wave: its hind edge is where the next lobe will be, and trails behind the water on the way up.
        const slope = -cos(x - 0.4) * a * lag * f.steep, rise = max(0, cos(x - 0.3)), yields = 0.15 * rise * min(a / 0.4, 1);
        const twist = atan(slope) - yields;
        b.turn(f.bones[0], f.body, f.at[0], f.back, -f.z * (0.62 * up1 + 0.05 - 0.35 * shock)).also(f.bones[0], f.at[0], f.out[0], f.z * 0.35 * twist);
        b.turn(f.bones[1], f.bones[0], f.at[1], f.back, -f.z * (0.82 * up2 - 0.26 * up1)).also(f.bones[1], f.at[1], f.out[1], f.z * 0.65 * twist);
      }
      for (const a of o.arms) {
        // One gropes while the other waits, and now and then an arm closes at once and opens slowly.
        const k = a.z > 0 ? 0 : 5, grab = flick(t * 0.7, k + o.seed * 9), curl = 0.3 * wander(t * 0.55, k) + 0.5 * grab + 0.7 * shock - 0.12;
        let parent = o.trunk.bones[0];
        a.bones.forEach((bone, i) => {
          const s = curl - 0.1 * i * wander(t * 0.55 - i * 0.4, k + 1);
          b!.turn(bone, parent, a.at[i], a.side, (s * (0.7 + 0.25 * i)) / a.bones.length);
          if (!i) b!.also(bone, a.at[0], a.up, a.z * (0.05 + 0.05 * wander(t * 0.4, k + 2)));
          parent = bone;
        });
      }
      for (const e of o.stalks) b.turn(e.bone, o.trunk.bones[0], e.at, e.up, 0.16 * wander(t * 0.5, e.z * 3 + 1) - 0.3 * turn).also(e.bone, e.at, e.side, 0.14 * wander(t * 0.43, e.z * 5 + 2) + 0.25 * shock);
      for (const f of o.blades) {
        const spread = 0.1 * wander(t * 0.5, 2) + 0.12 * (1 - min(go, 1)) + 0.2 * shock;
        b.turn(f.bone, last, f.at, f.up, f.z * spread * (1 - 0.3 * f.k)).also(f.bone, f.at, f.side, 0.1 * go * sin(phase - joints * lag - 1.3 - 0.15 * f.k) + 0.3 * late.at(joints - 1) * f.z);
      }
      for (const f of o.feelers) swingFeeler(b, f, t, 0.12, late.at(joints - 1) * 1.5, 0);
    },
  };
}

/** One barnacle of a colony: `k` tells it from the others. Its rows, a pair of cirri each, follow those of the one before. */
export interface Netter { k: number; row: number; long: boolean; /** Of each pair, the share that stays drawn in for want of room (1: it never comes out). */ kept?: number[] }
export const PAIRS = 6;

/**
 * Goose barnacles. The fan of cirri rises out of the shell uncurling, the longest pairs first;
 * it stands open and combs the water, one pair or another bending in to be wiped at the mouth;
 * then it snaps shut, all pairs at once and several times faster than it opened, and rests.
 * Lepas holds it open for long, Pollicipes beats steadily. A touch shuts the whole colony, and
 * the animals open again one after the other.
 */
export function cirriRig(all: Netter[]): Rigging {
  const hash = (i: number, k: number) => wrap(sin(i * 12.9898 + k * 78.233) * 43758.5453), shy = all.map(() => 0);
  return {
    way: 2, rows: all.length * PAIRS,
    pose({ time: t, touched }: Drive, out) {
      for (const [n, a] of all.entries()) {
        const span = a.long ? 7 + 3 * hash(1, a.k) : 3.2 + 1.4 * hash(1, a.k), x = t / span + hash(2, a.k) + 0.35, i = floor(x), s = (x - i) * span;
        const hold = span * mix(0.66, 0.84, hash(i, a.k)), scared = (shy[n] = drawn(shy[n], touched, flinch(touched, 0.8 + 1.8 * hash(3, a.k), 1.3, 0.32), 0.32));
        for (let j = 0; j < PAIRS; j++) {
          const far = j / (PAIRS - 1), wait = 0.45 * (1 - far);
          const open = ease(0.05 + wait, 1.25 + wait, s) * (1 - ease(hold + 0.05 * far, hold + 0.3 + 0.05 * far, s)) * (1 - scared) * ((a.kept?.[j] ?? 0) > 0.8 ? 0 : 1), shut = 1 - open, o = (a.row + j) * 4;
          // Wiped at the mouth in turn, the short pairs more often.
          const wipe = open * max(0, sin(t * 0.8 + a.k * 3 + j * 2.1)) ** 12 * mix(0.08, 0.45, far);
          const water = wander(t * 0.7 - 0.25 * j, a.k);
          out[o] = mix(mix(0.48, 0.8, min(1, 2 * far)) + 0.12 * water, 4.2, ease(0.25, 1, shut)) + wipe;
          out[o + 1] = mix(a.kept?.[j] ?? 0, 1, ease(0, 0.7, shut));
          out[o + 2] = open * 0.07 * wander(t * 0.55, a.k + 7);
          out[o + 3] = open * (0.04 * water + 0.1 * sin(TAU * 0.16 * t - 0.35 * j + a.k)) - 0.1 * shut;
        }
      }
    },
  };
}
