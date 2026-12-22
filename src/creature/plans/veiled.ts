import { Vector3 } from 'three/webgpu';
import { type Genome, abyssal } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { ORGAN_MOTION } from '../../motion/sway';
import { curlerFins } from '../curlerFins';
import type { FrillSpec } from '../frill';
import { Body, type SurfaceSample, newSample, smooth, tubePart } from '../parts';
import { type Oddity, TAU, V, aroundToward, light, ringLength, unitVec } from './shared';
import type { Plan, Ring, Zone } from './types';

/**
 * Sea angel (Clione limacina): a clear spindle of a body, head and neck in front, two wings at
 * the neck rowing in a figure of eight, small horns on the head and an orange gut glowing in the
 * trunk. Lies along x, head at +x. Altered: two pairs of wings, the six orange buccal cones
 * everted (Clione does this to seize its prey), feathered wings, a tail rolled into a spiral.
 */
export function seaAngel(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan;
  const L = 2.8 + 0.9 * P.size, Rmax = L * (0.12 + 0.04 * P.flare);
  const pts: Vector3[] = [];
  const N = 72, sway = unitAt(pk, 87, 0) * TAU;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let x = L * (0.5 - t), y = 0.06 * L * Math.sin(Math.PI * t + sway) * t;
    if (oddity === 'coiled' && t > 0.6) {
      // The tail rolls up under the body.
      const s = (t - 0.6) / 0.4, R0 = 0.4 * L * 0.4, th = s * 1.6 * Math.PI;
      const x0 = L * (0.5 - 0.6);
      x = x0 - R0 * Math.sin(th) * (1 - 0.35 * s);
      y = -R0 * (1 - Math.cos(th)) * (1 - 0.35 * s);
    }
    pts.push(V(x, y, 0));
  }
  const env = (u: number) => Math.sqrt(smooth(0, 0.07, u)) * (0.74 * Math.exp(-(((u - 0.1) / 0.085) ** 2)) + Math.exp(-(((u - 0.45) / 0.2) ** 2))) * (1 - u) ** 0.35;
  const bodyPart = tubePart({ role: 'body', points: pts, rows: 120, sides: 56, radius: (u) => Math.max(Rmax * env(u), 0.008), free: () => 1 });
  // The gut, orange-red through the clear trunk; altered animals glow in another colour.
  bodyPart.aux = (u, _a, out) => { out[0] = Math.exp(-(((u - 0.47) / 0.075) ** 2)) + 0.12 * Math.exp(-(((u - 0.1) / 0.04) ** 2)); out[1] = 0; out[2] = 0; out[3] = 0; };
  const body = new Body([bodyPart], { origin: pts[0].clone(), dir: V(-1, 0, 0), length: L });
  const rings: Ring[] = [];
  const pairs = oddity === 'doubled' ? 2 : 1, frills: FrillSpec[] = [], at = newSample();
  // Branching: each wing split into two lobes fanned apart, like a forked fin.
  const lobesPer = oddity === 'branching' ? 2 : 1, broad = 0.8 + 0.4 * unitAt(pk, 88, 0), raked = 0.5 * (unitAt(pk, 88, 1) - 0.5);
  for (let w = 0; w < pairs; w++) for (const side of [-1, 1]) for (let l = 0; l < lobesPer; l++) {
    // A thin membrane on a short root just behind the neck, opening like a fan into a rounded
    // blade. Both wings are listed so that their sheets rise and fall together.
    const fan = lobesPer > 1 ? l - 0.5 : 0, n = 40, from = 0.27 + 0.15 * w + 0.07 * fan, chord = 0.1 / lobesPer ** 0.5;
    const span = Rmax * (2.3 + 0.9 * P.reach) * (1 - 0.3 * w) * (lobesPer > 1 ? 0.86 : 1);
    const points: Vector3[] = [], out: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const t = side > 0 ? i / (n - 1) : 1 - i / (n - 1), u = from + chord * t;
      body.sample(0, u, aroundToward(bodyPart, u, V(0, 0.3, side).normalize()), at);
      const c = V(at.cx, at.cy, at.cz);
      points.push(V(at.px, at.py, at.pz).lerp(c, 0.25));
      out.push(V((0.62 - 1.25 * t) * broad / lobesPer ** 0.5 + raked - 0.12 - 0.45 * w - 1.1 * fan, 0.3, side).normalize());
      width.push(span * (0.05 + 0.95 * Math.sin(Math.PI * (0.06 + 0.88 * t ** 0.86)) ** 0.5));
      gs.push(at.g); centres.push(c);
    }
    const turn = 0.16 * TAU, start = 0.9 * w + 0.35 * l;
    frills.push({ points, out, width, closed: false, folds: side * 0.16, swing: 0.72, phase: side > 0 ? start : start + turn, free: 1,
      centre: V(0, 0, 0), g: 0.3, thick: 0.05 * Rmax, gs, centres, ruling: 'fan' });
  }
  // Two small horns on the head (cephalic tentacles), leaning forwards.
  const hw = Rmax * 0.22;
  for (const side of [-1, 1]) {
    rings.push({
      part: 0, u: 0.05, count: 1, phase: aroundToward(bodyPart, 0.05, V(0.4, 1, side * 0.8).normalize()), kind: 'finger', slot: 2, tone: 2, width: hw,
      length: ringLength('finger', hw, Rmax * 0.8), ragged: 0,
      axis: (_at, o3) => { o3[0] = 0.6; o3[1] = 0.8; o3[2] = side * 0.45; unitVec(o3); },
    });
  }
  if (oddity === 'mixed') {
    // Six buccal cones everted from the mouth, orange and alight.
    const wc = Rmax * 0.14;
    for (let k = 0; k < 6; k++) {
      const psi = (k / 6) * TAU;
      rings.push({
        part: 0, u: 0.03, count: 1, phase: aroundToward(bodyPart, 0.03, V(0.3, Math.cos(psi), Math.sin(psi)).normalize()), kind: 'finger', slot: 2, tone: 3, width: wc,
        length: ringLength('finger', wc, Rmax * 1.5), ragged: 0.1, motion: ORGAN_MOTION.flick,
        axis: (_at, o3) => { o3[0] = 1; o3[1] = 0.55 * Math.cos(psi); o3[2] = 0.55 * Math.sin(psi); unitVec(o3); },
      });
    }
  }
  const zones: Zone[] = [{ kind: null, slot: 0, carpet: false }];
  const zoneAt = (_s: SurfaceSample, _u: number, _a: number, out: number[]) => { out[0] = 1; };
  const gutHue = oddity === 'true' ? 32 + 14 * unitAt(pk, 87, 1) : unitAt(pk, 87, 2) * 360;
  const spotted = abyssal(genome);
  return {
    kind: 'drifter', mode: 'drift', body, zones, zoneAt, rings, frills, budget: 200, room: false,
    // Abyssal angels wear reference 36's spots on clear cobalt flesh; the rest stay glass.
    livery: spotted ? 'leopard' : 'glass', clear: 0.45,
    motion: { axis: [0, 1, 0], beat: { rate: 0.36 + 0.2 * P.lean, around: 0, along: 0, amp: 1.05, power: 0.5 } }, family: 'sea angel', oddity,
    // A spotted angel's gut shows faint and cool through the cobalt, as in reference 36.
    glow: { lit: spotted ? light(0.8, 0.05, 250, 0.25) : light(0.62, 0.2, gutHue, 1.1) },
  };
}
/**
 * Veiled drifter (owner's deep-sea reference 36, 2026-12-11): an invented cephalopod-like
 * animal of clear cobalt flesh. A slender mantle ending forward in a long beak that curves
 * down, an eye behind it, and the trunk dressed in petals: soft clear veils in rows along both
 * flanks and the back, swept backwards, largest at mid-body, overlapping into a plume at the
 * tail. Spotted white and cobalt (livery 'leopard'), paler below. Lies along x, head at +x.
 * Altered: petals doubled into a denser plume, or a beak coiled into a hook.
 */
export function veiled(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan;
  const L = 3.2 + 0.8 * P.size, Rmax = L * (0.095 + 0.03 * P.flare);
  const hook = oddity === 'coiled' ? 1.6 : 1;
  const pts: Vector3[] = [];
  const N = 80, sway = unitAt(pk, 88, 0) * TAU;
  // The rostrum: the front 28% of the animal, tapering into a strongly downturned tip.
  const R0 = 0.28;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const beak = Math.max(0, R0 - t) / R0;
    // A shoulder rises over and behind the eye; the throat dips before the rostrum.
    const y = -0.17 * L * hook * beak ** 2.5 + 0.03 * L * Math.sin(Math.PI * t + sway) * (1 - beak) + 0.035 * L * Math.exp(-(((t - 0.36) / 0.11) ** 2));
    // Behind the veil roots the trunk is short: the rear dissolves into the veils.
    const x = t < 0.5 ? t : 0.5 + (t - 0.5) * 0.3;
    pts.push(V(L * (0.5 - x), y, 0));
  }
  // One continuous loft from a narrow rostrum tip through the shoulder to the mantle, no neck:
  // the rostrum is about 6% of the length thick at its base, the mantle fullest behind it.
  const env = (u: number) => {
    const front = 0.018 + 0.982 * smooth(0, 0.48, u) ** 1.05;
    // Behind the veils the trunk draws in fast to a short tail they hide.
    return front * (1 - u) ** 0.6 * (1 - 0.97 * smooth(0.53, 0.97, u)) + 0.015 * smooth(0, 0.03, u);
  };
  // Two shallow orbital depressions with a rolled outer brow. The axis of
  // this planar spine has its transported side vector on Z.
  const bodyPart = tubePart({ role: 'body', points: pts, rows: 180, sides: 84,
    radius: (u, a) => {
      const d = Math.hypot((u - 0.31) / 0.036, (Math.sin(a) + 0.18) / 0.4);
      const socket = 0.085 * Math.exp(-(((d - 1.1) / 0.34) ** 2)) - 0.1 * Math.exp(-d * d);
      return Math.max(Rmax * env(u) * (1 + socket), 0.003);
    }, free: () => 1 });
  const body = new Body([bodyPart], { origin: pts[0].clone(), dir: V(-1, 0, 0), length: L });
  const rings: Ring[] = [];
  // Petals: thin clear sheets (frills), each rooted along a short run of the trunk and reaching
  // out and back into a leaf with a drawn-out point. Rows on both flanks, the back and the
  // lower flanks, alternating, largest at mid-body; a plume of them at the tail.
  // The rostrum curves and the mantle is compressed. Point index and arc share
  // differ strongly here. Sample the actual loft so no veil starts in open water.
  const root = newSample();
  const frills: FrillSpec[] = [];
  // A veil is a leaf grown along its midrib: two frills share the rib as their root line, one
  // reaching to each side of it in the plane the rib sweeps back in (the strip folds only across
  // its root, so the rib can run back from the body and the blade face the side). The rib
  // leaves the trunk at `around`, curves back to lie within about 20 degrees of the axis, and
  // the half-blades are widest about 40% along it, drawn to a sharp, slightly curled tip.
  // Each animal has a cut of its own: long narrow streamers, leaves, or broad short sails.
  const cut = unitAt(pk, 105, 0), broad = 0.55 + 0.75 * cut, reach = 1.2 - 0.36 * cut, spreadBy = 0.24 * (unitAt(pk, 106, 0) - 0.5);
  const petal = (u: number, around: number, plain: number, closed: number, key: number) => {
    const n = 64, len = plain * reach, sweep = closed + spreadBy;
    body.sample(0, u, aroundToward(bodyPart, u, V(0, Math.cos(around), Math.sin(around))), root);
    const c = V(root.cx, root.cy, root.cz), r = root.r;
    const radial = V(root.px, root.py, root.pz).sub(c).normalize();
    const curl = 0.43 * (unitAt(pk, 97, key) - 0.3), halfW = len * broad * (0.14 + 0.05 * unitAt(pk, 98, key));
    const twist = 0.8 * (unitAt(pk, 102, key) - 0.5), phase = unitAt(pk, 93, key) * TAU;
    const rib: Vector3[] = [], dirs: Vector3[] = [];
    const plane = radial.clone().cross(V(1, 0, 0)).normalize();
    let at = c.clone().addScaledVector(radial, r * 0.8);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      // Leaves the body steeply, then bends back along the animal; the tip curls a little.
      const sw = sweep * (0.8 + 0.2 * smooth(0, 0.3, t)) + curl * t * t + 0.08 * Math.sin(8 * t + phase);
      const d = radial.clone().multiplyScalar(Math.cos(sw)).add(V(-Math.sin(sw), 0, 0)).normalize();
      rib.push(at.clone()); dirs.push(d);
      at = at.clone().addScaledVector(d, len / (n - 1));
    }
    for (const side of [-1, 1]) {
      const outs: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        // In the plane of the rib and the axis: perpendicular to the rib, towards the side.
        const perp = dirs[i].clone().cross(plane).normalize();
        // Roll each blade about its rib. Near the flanks the blade turns towards
        // the viewer instead of ending edge-on as a needle.
        perp.applyAxisAngle(dirs[i], (twist + 0.55 * Math.sin(around)) * smooth(0, 0.5, t) + 0.22 * Math.sin(t * 7 + phase));
        outs.push(perp.multiplyScalar(side));
        const leaf = t < 0.4 ? Math.sin((Math.PI / 2) * (t / 0.4)) ** 0.82 : Math.cos((Math.PI / 2) * ((t - 0.4) / 0.6)) ** 0.87;
        // Not quite symmetric: one half a little broader, as real veils are.
        width.push(halfW * (0.008 + 0.992 * leaf) * (1 + 0.055 * Math.sin(17 * t + phase + side)) * (side > 0 ? 1 : 0.8 + 0.3 * unitAt(pk, 100, key)));
        gs.push(root.g + (1 - root.g) * t); centres.push(c);
      }
      frills.push({ points: rib, out: outs, width, closed: false, folds: 2, swing: (0.12 + 0.08 * unitAt(pk, 92, key)) / Math.max(broad, 1) ** 1.5,
        phase: unitAt(pk, 93, key) * TAU + side, free: 1, centre: V(0, 0, 0), g: 0.5, thick: 0.01 * Rmax, gs, centres });
    }
  };
  // Veils root in one zone behind the eye, in three staggered whorls, and sweep back within
  // about 20 degrees of the axis, overlapping into a loose fan: longest in the middle whorl,
  // about half the animal's length, fullest over the back and below.
  const whorls = oddity === 'doubled' ? 4 : 3;
  const perWhorl = 4 + Math.floor(P.count * 2.999);
  let key = 0;
  for (let k = 0; k < whorls; k++) {
    const f = k / Math.max(whorls - 1, 1), u = 0.44 + 0.21 * f;
    for (let j = 0; j < perWhorl; j++) {
      const around = ((j + 0.5 * (k % 2)) / perWhorl) * TAU + Math.PI / 2 + 0.35 * (unitAt(pk, 95, key) - 0.5);
      // Veils straight out to the sides are shorter: the fan lies mostly above and below.
      const side = Math.abs(Math.sin(around));
      const len = L * (0.36 + 0.14 * P.skirt + 0.35 * unitAt(pk, 101, key)) * (0.65 + 0.35 * Math.sin(Math.PI * (0.3 + 0.5 * f))) * (1 - 0.3 * side) * (0.8 + 0.4 * unitAt(pk, 96, key));
      petal(u, around, len, 1.16 + 0.28 * f + 0.12 * unitAt(pk, 99, key), key++);
    }
  }
  // An eye on each side of the head: a pale bead set in the flesh.
  const ew = Rmax * 0.315;
  for (const side of [-1, 1]) {
    rings.push({
      part: 0, u: 0.31, count: 1, phase: aroundToward(bodyPart, 0.31, V(0, 0.18, side).normalize()), kind: 'bead', slot: 2, tone: 4, width: ew,
      length: ew, ragged: 0,
      axis: (at, o3) => { o3[0] = at.nx; o3[1] = at.ny; o3[2] = at.nz; unitVec(o3); },
    });
  }
  const zones: Zone[] = [{ kind: null, slot: 0, carpet: false }];
  const zoneAt = (_s: SurfaceSample, _u: number, _a: number, out: number[]) => { out[0] = 1; };
  return {
    kind: 'drifter', mode: 'drift', body, zones, zoneAt, rings, frills, budget: 200, room: false, livery: 'leopard', clear: 0.5, abyss: true,
    motion: { axis: [0, 1, 0], beat: { rate: 0.5 + 0.5 * P.lean, around: 0, along: 0, amp: 0.7, power: 0.5 } }, family: 'veiled', oddity,
  };
}
// ---------------------------------------------------------------------------------------
// Velifer: a veiled swimmer, written from scratch for the deep-water references (2026-12-11)

/** A smooth curve through knots (u, value): Hermite pieces with finite-difference slopes. */
function through(knots: readonly [number, number][], u: number): number {
  let i = 0;
  while (i < knots.length - 2 && u > knots[i + 1][0]) i++;
  const [u0, v0] = knots[i], [u1, v1] = knots[i + 1];
  const slope = (k: number) => {
    const a = knots[Math.max(k - 1, 0)], b = knots[Math.min(k + 1, knots.length - 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const h = u1 - u0, t = Math.min(Math.max((u - u0) / h, 0), 1), m0 = slope(i) * h, m1 = slope(i + 1) * h;
  return (2 * t ** 3 - 3 * t * t + 1) * v0 + (t ** 3 - 2 * t * t + t) * m0 + (-2 * t ** 3 + 3 * t * t) * v1 + (t ** 3 - t * t) * m1;
}

/** Radius of the velifer's body along its length, as a share of the widest: snout, head, neck, trunk, tail. */
const VELIFER_BODY: readonly [number, number][] = [
  [0, 0.1], [0.008, 0.21], [0.04, 0.3], [0.11, 0.4], [0.19, 0.55], [0.26, 0.73], [0.32, 0.87], [0.38, 0.96],
  [0.44, 1], [0.57, 0.9], [0.72, 0.66], [0.87, 0.36], [0.96, 0.15], [1, 0.04],
];

/**
 * The veiled swimmer: no coat of organs at all. A bare, tapering body with a pointed snout, a
 * brow and an eye on each side, and long thin veils rooted along the flanks in layers, each
 * leaving the body square and trailing far behind it (the layered sheets of the deep-water
 * references). Some carry barbels under the chin and a crest along the back. Lies along x,
 * head at +x. Every draw is keyed on the plan key: no gene moves.
 */
/** Review switch (temporary): ?curler=prima shows the coiled shell the curler replaced. */
export const CURLER = new URLSearchParams(globalThis.location?.search ?? '').get('curler') !== 'prima';

/** Body radius of the curler along its length (share of the trunk radius), snout to tail tip. */
const CURLER_BODY: readonly [number, number][] = [
  [0, 0.1], [0.01, 0.26], [0.035, 0.4], [0.07, 0.6], [0.105, 0.8], [0.135, 0.84], [0.17, 0.6], [0.205, 0.54],
  [0.26, 0.94], [0.32, 1], [0.42, 0.86], [0.54, 0.56], [0.66, 0.32], [0.78, 0.19], [0.9, 0.1], [1, 0.03],
];

// ---------------------------------------------------------------------------------------
// Curler (2026-12-11, in the coiled shell's slot): the coil worn by an animal. A bare body with
// a blunt head and two dark eyes, a trunk that tapers without a break into a tail wound in a
// spiral under the belly, as a seahorse or a chameleon holds it. Its organs stand in order, not
// scattered: one scalloped crest down the midline of the back, tallest over the shoulders, and
// a single row of blades along each flank, graded from the shoulder to the coil.
export function curler(genome: Genome, pk: number): Plan {
  const P = genome.plan;
  const L = 5.2 + 1.4 * P.size, R = L * (0.062 + 0.016 * P.flare);
  const turns = 1.15 + 0.9 * P.count, arch = 0.12 + 0.2 * unitAt(pk, 240, 0), hand = unitAt(pk, 240, 1) < 0.5 ? 1 : -1;
  // Walk the spine from the snout (heading -x) and turn ever faster: the steps shorten as the
  // turn tightens, so the tail winds into a spiral that never crosses itself.
  const N = 200, pts: Vector3[] = [];
  let x = 0, y = 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N, wind = smooth(0.56, 1, t);
    // The head is carried high on a neck that drops to the shoulders, then the back arches.
    const neck = 0.75 * Math.exp(-(((t - 0.19) / 0.07) ** 2));
    const phi = Math.PI + neck - arch * Math.sin(Math.PI * smooth(0.25, 0.6, t)) * (1 - wind) + arch * 0.5 * wind + TAU * turns * wind ** 1.6;
    const step = (L / N) * (1 - 0.74 * wind ** 1.5);
    pts.push(V(x, y, hand * R * 1.5 * wind * wind * (1 - 0.5 * t)));
    x += step * Math.cos(phi); y += step * Math.sin(phi);
  }
  const mid = pts[Math.round(N * 0.3)].clone();
  for (const q of pts) { q.x -= mid.x; q.y -= mid.y; }
  // Which way round the tube the back is, set once the tube exists (the radius reads it lazily).
  let back = -Math.PI / 2;
  const radius = (u: number, around: number) => {
    // A flat wedge of a snout, a trunk taller than wide, a brow over each eye and the socket under it.
    const tall = 0.2 * smooth(0.2, 0.34, u) * (1 - smooth(0.5, 0.8, u)) - 0.24 * (1 - smooth(0.02, 0.11, u));
    const up = Math.max(0, Math.sign(back) * Math.sin(around)), sideways = Math.cos(around) ** 2;
    const brow = 0.1 * Math.exp(-(((u - 0.115) / 0.03) ** 2)) * up ** 2 * (0.4 + sideways);
    // Seat the globe in a shallow cup with a raised, slightly heavier dorsal rim.
    const orbit = Math.hypot((u - .1) * L * .82, (Math.sign(back) * Math.sin(around) - .23) * R * .8) / (.16 * R);
    const socket = .099 * Math.exp(-orbit * orbit * 1.5)
      - (.071 + .071 * up) * Math.exp(-(((orbit - 1.11) / .39) ** 2));
    // The mouth: a seam along each side of the snout, a little below the middle, ending under the eye.
    const low = -Math.sign(back) * Math.sin(around);
    const mouth = 0.16 * (1 - smooth(0.075, 0.105, u)) * smooth(0, 0.012, u) * Math.exp(-(((low - 0.3) / 0.11) ** 2));
    return Math.max(R * through(CURLER_BODY, u) * (1 - tall * Math.cos(2 * around) + brow - socket - mouth + 0.28 * smooth(0.35, 0.8, low) * (1 - smooth(0.07, 0.12, u))), 0.012);
  };
  const part = tubePart({ role: 'body', points: pts, rows: 288, sides: 92, radius, free: () => 1, balls: 72 });
  const wingAt = curlerFins(part, 3 + Math.round(1.4 * unitAt(pk, 242, 0)), R, P.fringe);
  // Resolve both tangents where the socket and wings curve around the tube.
  const sample = part.sample, a = newSample(), b = newSample();
  const axial = new Vector3(), azimuth = new Vector3();
  part.sample = (u, angle, out) => {
    sample(u, angle, out);
    if ((u > .01 && u < .165) || wingAt(u, angle) > 0) {
      sample(u - .0006, angle, a); sample(u + .0006, angle, b);
      axial.set(b.px - a.px, b.py - a.py, b.pz - a.pz);
      sample(u, angle - .008, a); sample(u, angle + .008, b);
      azimuth.set(b.px - a.px, b.py - a.py, b.pz - a.pz).cross(axial).normalize();
      out.nx = azimuth.x; out.ny = azimuth.y; out.nz = azimuth.z;
    }
    return out;
  };
  const body = new Body([part], { origin: pts[0].clone(), dir: V(-1, 0, 0), length: L * 0.5 });
  const s = newSample();
  // Which way round the tube the back is: the side whose normal points up over the shoulders.
  if (body.sample(0, 0.3, back, s).py < s.cy) back = -back;
  const sideAngle = (el: number, side: number) => (side > 0 ? Math.PI : 0) + (side > 0 ? -1 : 1) * Math.sign(back) * el;

  // The crest: one sheet down the midline of the back, cut into lobes.
  const frills: FrillSpec[] = [];
  const lobes = 7 + Math.round(7 * unitAt(pk, 241, 0)), tallest = R * (0.9 + 1.0 * P.reach), cph = unitAt(pk, 241, 1) * TAU;
  {
    const n = 200, from = 0.165, to = 0.72;
    const points: Vector3[] = [], outs: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), u = from + (to - from) * t;
      body.sample(0, u, back, s);
      const c = V(s.cx, s.cy, s.cz), nrm = V(s.px - s.cx, s.py - s.cy, s.pz - s.cz).normalize();
      points.push(c.clone().addScaledVector(nrm, s.r * 0.85));
      outs.push(V(-.1, 1, 0).normalize());
      const env = Math.sin((Math.PI * Math.min(t / 0.4, 1)) / 2) ** 1.2 * (1 - 0.9 * smooth(0.4, 1, t));
      const lobe = 0.58 + 0.42 * Math.abs(Math.sin(Math.PI * lobes * t ** 0.85 + cph)) ** 0.55;
      width.push(tallest * (0.04 + 0.96 * env * lobe));
      gs.push(s.g); centres.push(c);
    }
    frills.push({
      points, out: outs, width, closed: false, folds: Math.round(lobes * 0.6), swing: 0.07, phase: cph, free: 1,
      centre: V(0, 0, 0), g: 0.5, thick: 0.012 * R, gs, centres, ruling: 'fan',
    });
  }

  const rings: Ring[] = [];
  // An eye on each side of the head.
  const eyeU = 0.1, eyeW = 0.43 * R * through(CURLER_BODY, eyeU);
  for (const side of [-1, 1]) {
    rings.push({
      part: 0, u: eyeU, count: 1, phase: sideAngle(.23, side), kind: 'bead', slot: 1, tone: 4, width: eyeW, length: eyeW, ragged: 0,
      axis: (at, o3) => { o3[0] = .18; o3[1] = .13; o3[2] = Math.sign(at.pz - at.cz); unitVec(o3); },
    });
  }
  // Two rows of small beads along the middle of each flank, shrinking towards the tail.
  const beads = 16 + Math.round(10 * unitAt(pk, 242, 1));
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < beads; i++) {
      const f = (i + 0.5 * row) / beads, u = 0.24 + 0.5 * f;
      const w = R * 0.1 * (1 - 0.6 * f) * (row ? 0.7 : 1);
      for (const side of [-1, 1]) {
        rings.push({
          part: 0, u, count: 1, phase: sideAngle(.64 - .26 * row, side), kind: 'bead', slot: 0, tone: row ? 0.4 : 1.6, width: w, length: w, ragged: 0,
          axis: (at, o3) => { o3[0] = at.nx; o3[1] = at.ny; o3[2] = at.nz; },
        });
      }
    }
  }
  // Two horns on the crown, on some.
  if (unitAt(pk, 243, 0) < 0.6) {
    const wh = 0.2 * R;
    for (const side of [-1, 1]) {
      rings.push({
        part: 0, u: 0.135, count: 1, phase: sideAngle(1.05, side), kind: 'finger', slot: 2, tone: 1.2, width: wh,
        length: ringLength('finger', wh, R * (1.2 + 1.2 * unitAt(pk, 243, 1))), ragged: 0,
        axis: (at, o3) => { o3[0] = at.nx - 0.5 * at.tx; o3[1] = at.ny - 0.5 * at.ty + 0.4; o3[2] = at.nz - 0.5 * at.tz; unitVec(o3); },
      });
    }
  }
  const zones: Zone[] = [{ kind: null, slot: 0, carpet: false }];
  return {
    kind: 'swimmer', mode: 'swim', body, zones, zoneAt: (_s, _u, _a, out) => { out[0] = 1; }, rings, frills,
    budget: 200, room: false, family: 'curler', oddity: 'true',
  };
}

export function velifer(genome: Genome, pk: number): Plan {
  const P = genome.plan;
  const L = 3 + 1.1 * P.size, R = L * (0.115 + 0.03 * P.flare);
  const N = 96, pts: Vector3[] = [];
  const arch = 0.04 + 0.04 * unitAt(pk, 220, 0), ph = unitAt(pk, 220, 1) * TAU, sink = 0.03 + 0.08 * unitAt(pk, 220, 2);
  for (let i = 0; i <= N; i++) {
    const t = i / N, ease = smooth(0.34, 0.85, t);
    pts.push(V(L * (0.5 - t), L * (arch * Math.sin(Math.PI * 1.3 * t + ph) * ease - sink * t * t), L * 0.035 * Math.sin(TAU * 0.7 * t + 2 * ph) * ease));
  }
  // Round the body: taller than wide along the trunk, the snout flattened into a beak, a brow
  // over each eye. `around` runs from the side (0, pi) to the belly (pi / 2) and the back (-pi / 2).
  const radius = (u: number, around: number) => {
    const tall = -0.06 + 0.26 * smooth(0.14, 0.42, u);
    const brow = 0.04 * Math.exp(-(((u - 0.235) / 0.05) ** 2)) * Math.max(0, -Math.sin(around)) ** 2;
    return Math.max(R * through(VELIFER_BODY, u) * (1 - tall * Math.cos(2 * around) + brow), 0.006);
  };
  const part = tubePart({ role: 'body', points: pts, rows: 150, sides: 64, radius, free: () => 1, balls: 64 });
  const body = new Body([part], { origin: pts[0].clone(), dir: V(-1, 0, 0), length: L });
  /** The angle round the body at an elevation above the horizon, on the side `side` (+z or -z). */
  const angle = (el: number, side: number) => (side > 0 ? Math.PI + el : -el);

  // Veils: ribbons, each rooted along a flank from the shoulder to the tail and then running on
  // free behind the animal, hanging from its upper edge. The pleats of a frill run along it, so
  // the ribbon ripples down its length; its end tapers away. Lower ribbons are wider and longer.
  const lush = unitAt(pk, 221, 0), s = newSample(), frills: FrillSpec[] = [];
  body.sample(0, 1, 0, s);
  const tail = V(s.cx, s.cy, s.cz), aft = V(s.tx, s.ty, s.tz);
  const ribbon = (k: number, el: number, side: number, from: number, wide: number, trail: number) => {
    const id = k * 2 + (side > 0 ? 1 : 0), n = 220, points: Vector3[] = [], outs: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
    const run = L * (1 - from), total = run + trail, ph = unitAt(pk, 223, id) * TAU, waves = 1.2 + 1.6 * unitAt(pk, 222, id);
    const hang = V(0, 0, 0), last = V(0, 0, 0), free = V(0, 0, 0);
    // The layers part behind the body: the upper pair rises, the lower one sinks, each to its side.
    const spread = V(0, 0.34 - 0.72 * ((0.35 - el) / 1.55), side * (0.1 + 0.16 * unitAt(pk, 224, id)));
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), d = t * total;
      let p: Vector3, c: Vector3, g: number;
      if (d <= run) {
        body.sample(0, from + (1 - from) * (d / run), angle(el, side), s);
        c = V(s.cx, s.cy, s.cz); g = s.g;
        const dir = V(s.px - s.cx, s.py - s.cy, s.pz - s.cz).normalize();
        p = c.clone().addScaledVector(dir, s.r * 0.8);
        // It hangs out and down from the flank, and a little back.
        hang.copy(dir).multiplyScalar(0.75).add(V(0, -0.65, 0)).addScaledVector(V(s.tx, s.ty, s.tz), 0.35 + 1.4 * (1 - smooth(0, 0.26, t))).normalize();
        last.copy(p);
      } else {
        // Free water: on along the tail's heading, sinking and wandering, each ribbon its own way.
        const x = d - run, e = x / trail;
        c = tail; g = 1;
        p = last.clone().addScaledVector(aft, x).addScaledVector(spread, trail * e ** 1.4)
          .add(V(0, 0.05 * L * Math.sin(waves * TAU * e + ph) * e, side * 0.06 * L * Math.sin(0.8 * waves * TAU * e + 2 * ph) * e));
        // The sheet turns slowly about its own length, showing now its face, now its edge.
        free.copy(hang).applyAxisAngle(aft, side * (0.75 * Math.sin(0.55 * waves * TAU * e + ph) - 0.75 * Math.sin(ph)) * e);
      }
      const rise = smooth(0, 0.4, t), fall = Math.sin((Math.PI / 2) * Math.min((1 - t) / 0.55, 1)) ** 1.1;
      const wave = 1 - 0.22 * (0.5 + 0.5 * Math.sin(TAU * (1.2 + waves) * t + ph)) * (0.5 + 0.5 * Math.sin(TAU * 0.7 * t + 2 * ph));
      points.push(p); outs.push((d <= run ? hang : free).clone()); width.push(wide * (0.004 + 0.996 * rise * fall) * wave); gs.push(g); centres.push(c);
    }
    frills.push({
      points, out: outs, width, closed: false, folds: Math.max(3, Math.round((total / wide) * (0.2 + 0.13 * unitAt(pk, 226, id)))),
      swing: 0.15 + 0.09 * unitAt(pk, 227, id), phase: unitAt(pk, 228, id) * TAU, free: 1, centre: V(0, 0, 0), g: 0.5,
      thick: 0.01 * R, gs, centres,
    });
  };
  const layers = lush > 0.3 ? 4 : 3, gain = 0.85 + 0.4 * lush;
  for (let k = 0; k < layers; k++) {
    const f = k / (layers - 1), el = 0.35 - 1.5 * f - 0.1 * unitAt(pk, 229, k);
    for (const side of [-1, 1]) {
      const id = k * 2 + (side > 0 ? 1 : 0);
      ribbon(k, el, side, 0.3 + 0.16 * f + 0.05 * unitAt(pk, 230, id), R * (1.9 + 1.3 * f) * gain, L * (0.75 + 0.55 * f + 0.5 * unitAt(pk, 231, id)));
    }
  }

  const rings: Ring[] = [];
  // An eye on each side of the head, under the brow.
  const eyeU = 0.22, eyeW = 0.39 * R * through(VELIFER_BODY, eyeU);
  for (const side of [-1, 1]) {
    rings.push({
      part: 0, u: eyeU, count: 1, phase: angle(0.3, side), kind: 'bead', slot: 1, tone: 4, width: eyeW, length: eyeW, ragged: 0,
      axis: (at, o3) => { o3[0] = at.nx; o3[1] = at.ny; o3[2] = at.nz; },
    });
  }
  const zones: Zone[] = [{ kind: null, slot: 0, carpet: false }];
  return {
    kind: 'swimmer', mode: 'swim', body, zones, zoneAt: (_s, _u, _a, out) => { out[0] = 1; }, rings, frills,
    budget: 200, room: false, family: 'velifer', oddity: 'true', clear: 0.4,
  };
}
