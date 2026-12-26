import { Vector3 } from 'three/webgpu';
import { type Genome, abyssal } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { JET } from '../../motion/organ';
import { LEAN, WING } from '../../motion/wings';
import { skinPart } from '../anatomy';
import { oklch } from '../palette';
import { Body, type Paint, type Part } from '../parts';
import { BARE, bare, bump, clamp01, curve, ease, laid, lerp, limb, sprung } from './kit';
import { type Oddity, TAU, V, light } from './shared';
import type { Plan } from './types';

/**
 * Sea angel (Clione, docs/library/soft-bodies.md): a slug that left the ground. It hangs in the water with
 * its head up: a blunt head with two short feelers, a narrow neck, and at the shoulders the two winglets that
 * row (motion/wings.ts); then a clear trunk that runs out to a small red tail. Nearly all one sees is inside:
 * the orange gut that fills the front half, a pale gland behind it, the red cones folded away in the head, a
 * heart that beats. Altered: two pairs of wings, the six cones thrown out as it does to seize its prey, each
 * wing in two lobes, a tail rolled into a spiral.
 */

/** Half thickness of the trunk along it, in shares of its widest. */
const FORM: [number, number][] = [[0, 0.02], [0.012, 0.24], [0.035, 0.4], [0.075, 0.5], [0.115, 0.48], [0.155, 0.37], [0.185, 0.35], [0.22, 0.48], [0.27, 0.71], [0.34, 0.92], [0.43, 1], [0.54, 0.92], [0.66, 0.7], [0.78, 0.45], [0.89, 0.23], [0.96, 0.1], [1, 0.01]];
const girthAt = (u: number): number => {
  let i = 0;
  while (i < FORM.length - 2 && FORM[i + 1][0] < u) i++;
  // Through the points with a slope of its own at each, so no ring shows on the skin.
  const [x0, y0] = FORM[i], [x1, y1] = FORM[i + 1], h = x1 - x0, t = clamp01((u - x0) / h), slope = (k: number) => {
    if (k === 0 || k === FORM.length - 1) return 0;
    const a = (FORM[k][1] - FORM[k - 1][1]) / (FORM[k][0] - FORM[k - 1][0]), b = (FORM[k + 1][1] - FORM[k][1]) / (FORM[k + 1][0] - FORM[k][0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const m0 = i ? slope(i) : 6, m1 = slope(i + 1), t2 = t * t, t3 = t2 * t;
  return Math.max((2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * m1, 0.01);
};

export function seaAngel(genome: Genome, pk: number, oddity: Oddity): Plan {
  const P = genome.plan, U = (i: number, j = 0) => unitAt(pk, 2300 + i, j), spotted = abyssal(genome);
  const L = 2.8 + 0.9 * P.size, R = L * (0.12 + 0.04 * P.flare), parts: Part[] = [];
  const ahead = V(Math.cos(LEAN), Math.sin(LEAN), 0), above = V(-Math.sin(LEAN), Math.cos(LEAN), 0);
  const put = (x: number, y: number, z: number) => V(0, 0, z).addScaledVector(ahead, x).addScaledVector(above, y);
  const N = 72, sway = unitAt(pk, 87, 0) * TAU, spine: Vector3[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let x = L * (0.5 - t), y = 0.06 * L * Math.sin(Math.PI * t + sway) * t;
    if (oddity === 'coiled' && t > 0.6) {
      // The tail rolls up under the body, and stops short of it.
      const s = (t - 0.6) / 0.4, R0 = 0.4 * L * 0.4, th = s * 1.3 * Math.PI, y0 = 0.06 * L * Math.sin(Math.PI * 0.6 + sway) * 0.6;
      x = L * (0.5 - 0.6) - R0 * Math.sin(th) * (1 - 0.2 * s);
      y = y0 - R0 * (1 - Math.cos(th)) * (1 - 0.2 * s);
    }
    spine.push(put(x, y, 0));
  }
  const axis = (u: number) => { const i = Math.min(Math.floor(clamp01(u) * N), N - 1); return spine[i].clone().lerp(spine[i + 1], clamp01(u) * N - i); };
  const girth = (u: number) => R * girthAt(u), side = V(0, 0, 1);
  /** A stretch of the trunk's own line, moved off it. */
  const along = (from: number, to: number, y = 0, z = 0, n = 26) => Array.from({ length: n }, (_, i) => axis(lerp(from, to, i / (n - 1))).addScaledVector(above, y * R).addScaledVector(side, z * R));
  /** Organs take the colour of the food: the slot of the marks, or on a spotted animal, whose marks are its spots, that of the tips. */
  const stain = (p: Paint, k: number) => { if (spotted) p.tip = k; else p.mark = k; };

  // ----- inside, drawn first
  const mouth = oddity === 'mixed';
  for (let k = 0; k < 6; k++) {
    const a = ((k + 0.5) / 6) * TAU, o = above.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)), l = R * (mouth ? 1.25 + 0.3 * U(1, k) : 0.62);
    // Folded away they lie side by side in the head, tips to the mouth. Thrown out they curl round what is there.
    const from = axis(mouth ? 0.035 : 0.115).addScaledVector(o, R * (mouth ? 0.13 : 0.17)), line = mouth
      ? [from, from.clone().addScaledVector(ahead, l * 0.42).addScaledVector(o, l * 0.3), from.clone().addScaledVector(ahead, l * 0.86).addScaledVector(o, l * 0.42), from.clone().addScaledVector(ahead, l * 1.1).addScaledVector(o, l * 0.28)]
      : [from, from.clone().addScaledVector(ahead, l * 0.5).addScaledVector(o, R * 0.05), axis(0.03).addScaledVector(o, R * 0.09)];
    parts.push(limb({
      points: curve(line), rows: mouth ? 44 : 20, sides: mouth ? 18 : 12, g: 0.05, r: (u) => R * (mouth ? 0.135 * (1 - 0.62 * u) : 0.1 * (1 - 0.35 * u)),
      form: (u, x) => 1 + (mouth ? 0.07 * Math.sin(u * 60 + 1.2 * Math.sin(3 * x)) * ease(0.1, 0.3, u) : 0.05 * Math.sin(u * 30)),
      paint: (u, _a, _s, p) => { stain(p, mouth ? 0.92 - 0.25 * u : 0.95); p.deep = mouth ? 0 : 0.18; p.pale = mouth ? 0.35 * ease(0.75, 1, u) : 0; p.thin = mouth ? 0.3 : 0.1; p.glow = 0.05; if (mouth) { p.fx = o.x * R * 0.12 * u * u; p.fy = o.y * R * 0.12 * u * u; p.fz = o.z * R * 0.12 * u * u; p.phase = k * 1.1; } },
    }));
  }
  // The brain: a ring of pale knots round the gullet, where the head joins the neck.
  for (const [y, z] of [[0.13, 0.12], [0.13, -0.12], [-0.12, 0.13], [-0.12, -0.13]]) parts.push(limb({ points: along(0.148, 0.176, y, z, 5), rows: 12, sides: 12, g: 0.16, r: () => R * 0.085, paint: (_u, _a, _s, p) => { p.pale = 0.8; p.thin = 0.3; } }));
  parts.push(limb({ points: along(0.12, 0.3), rows: 20, sides: 12, g: 0.2, r: (u) => R * (0.075 + 0.05 * u), form: (u) => 1 + 0.08 * Math.sin(u * 50), paint: (_u, _a, _s, p) => { stain(p, 0.55); p.thin = 0.4; } }));
  // The gland at the back, then the gut: a sack knobbled like a raspberry, that fills the shoulders and tapers.
  const lie = 0.1 * (U(2) - 0.5), rolled = oddity === 'coiled', far = rolled ? 0.5 : 0.6 + 0.07 * U(3), knobs = 7 + Math.floor(4 * U(4));
  /** Lobes of the gut, each of its own size: rows that lean, drift and swell, so no two meet alike. */
  const knob = (u: number, a: number) => {
    const w = u + 0.035 * Math.sin(2 * a + 9 * u) + 0.02 * Math.sin(5 * a - 23 * u), b = a + 0.5 * Math.sin(8 * u + 1.7) + 0.16 * Math.sin(3 * a + 19 * u);
    return Math.abs(Math.sin((knobs / 2) * b + 5 * u)) ** 0.6 * Math.abs(Math.sin(21 * w + 0.9 * Math.sin(b))) ** 0.6;
  };
  parts.push(limb({
    points: along(far - 0.05, rolled ? 0.6 : Math.min(far + 0.16, 0.8), 0.06 + lie, -lie), rows: 40, sides: 24, g: far + 0.05, r: (u) => R * 0.36 * (1 - 0.5 * u), form: (u, a) => 1 + 0.07 * Math.sin(5 * a + 9 * u) + 0.05 * Math.sin(11 * a - 26 * u),
    paint: (u, a, _s, p) => { p.pale = 0.72; stain(p, 0.18 + 0.12 * Math.sin(5 * a + 9 * u)); p.thin = 0.35; p.hollow = 0.3 * bump(Math.sin(5 * a + 9 * u) + 1, 0.4); },
  }));
  parts.push(limb({
    points: along(0.235, far + 0.03, lie, lie, 34), rows: 96, sides: 44, g: 0.42,
    r: (u) => girth(lerp(0.235, far + 0.03, u)) * lerp(0.74, 0.5, ease(0.35, 1, u)),
    form: (u, a) => 0.93 + 0.1 * knob(u, a) + 0.05 * Math.sin(2 * a + 5 * u),
    paint: (u, a, _s, p) => {
      const k = knob(u, a), full = 0.5 + 0.5 * Math.sin(5 * u + 2 * Math.sin(a + 4 * lie) + 6 * U(6));
      stain(p, 0.97); p.deep = 0.2 * (1 - k) + 0.12 * full; p.hollow = 0.45 * (1 - ease(0, 0.4, k)); p.pale = 0.16 * ease(0.75, 1, k) * (1 - full); p.thin = 0.35; p.glow = 0.05 + 0.08 * k;
    },
  }));
  // The heart, on the right of the gut: it draws together about every two seconds.
  const beat = R * 0.13, seat = axis(0.52).addScaledVector(side, R * 0.62).addScaledVector(above, R * 0.18);
  parts.push(skinPart({
    rows: 14, sides: 16, g: 0.52, balls: [seat.x, seat.y, seat.z, beat], thick: () => beat, core: (_u, _a, out) => { out[0] = seat.x; out[1] = seat.y; out[2] = seat.z; },
    at: (u, a, out) => { const t = u * Math.PI, c = Math.sin(t) * beat; out[0] = seat.x + Math.cos(t) * beat * 1.25 * ahead.x + c * Math.cos(a) * above.x; out[1] = seat.y + Math.cos(t) * beat * 1.25 * ahead.y + c * Math.cos(a) * above.y; out[2] = seat.z + c * Math.sin(a); },
    paint: (_u, _a, s, p) => { p.pale = 0.5; stain(p, 0.4); p.thin = 0.5; p.fx = (seat.x - s.px) * 0.32; p.fy = (seat.y - s.py) * 0.32; p.fz = (seat.z - s.pz) * 0.32; p.phase = JET + 0.3; },
  }));

  // ----- the clear skin
  const skin = limb({
    points: spine, dorsal: side, rows: 132, sides: 72, close: 'none', spread: 'ends', r: girth,
    // Two cheeks on the head; the trunk a little flatter than it is wide, with faint bands of muscle along it.
    form: (u, a) => 1 + 0.1 * bump(u - 0.075, 0.05) * (Math.abs(Math.cos(a)) - 0.4) - 0.12 * bump(u - 0.012, 0.022) * Math.abs(Math.sin(a)) + 0.012 * Math.cos(12 * a) * ease(0.24, 0.4, u) * (1 - ease(0.7, 0.95, u)),
    oval: [1.03, 0.96],
    paint: (u, a, _s, p) => {
      // Red in the last of the tail, and a breath of it on the snout.
      const tail = ease(0.84, 0.97, u), snout = 1 - ease(0, 0.03, u);
      stain(p, 0.8 * tail + 0.3 * snout); p.thin = spotted ? 0.62 : 0.96 - 0.3 * tail; p.deep = spotted ? 0.3 : 0; p.pale = (spotted ? 0 : 0.16) * ease(0.5, 1, Math.cos(12 * a)) * ease(0.24, 0.4, u) * (1 - ease(0.6, 0.85, u)); p.grow = 0.02;
    },
  });
  // A clear shell, not a solid: it casts no shade on what hangs inside it.
  skin.sd = () => 1e3;
  parts.push(skin);
  // The two feelers at the corners of the head.
  for (const z of [-1, 1]) {
    const b = axis(0.05).addScaledVector(above, R * 0.3).addScaledVector(side, z * R * 0.26), d = ahead.clone().multiplyScalar(0.75).addScaledVector(above, 0.5).addScaledVector(side, z * 0.42).normalize(), l = R * (0.6 + 0.25 * U(5));
    parts.push(sprung(limb({ points: curve([b, b.clone().addScaledVector(d, l * 0.55), b.clone().addScaledVector(d, l).addScaledVector(above, l * 0.12)]), rows: 26, sides: 16, g: 0.05, close: 'end', r: (u) => R * (0.12 - 0.05 * u), paint: (u, _a, _s, p) => { p.thin = 0.7; p.pale = 0.3 + 0.3 * u; stain(p, 0.3 * ease(0.7, 1, u)); p.fx = above.x * l * 0.07 * u * u; p.fy = above.y * l * 0.07 * u * u; p.phase = z; } }), skin, { flare: 0.8, blend: 0.3 }));
  }
  // What is left of the foot it crept on: a small tongue between the wings, underneath.
  {
    const b = axis(0.2).addScaledVector(above, -girth(0.2) * 0.86);
    // It lies along the belly from a round end that begins under the skin, and draws in with it.
    parts.push(laid(limb({ points: curve([b, b.clone().addScaledVector(ahead, -R * 0.3).addScaledVector(above, -R * 0.26), b.clone().addScaledVector(ahead, -R * 0.72).addScaledVector(above, -R * 0.42)]), dorsal: above, oval: [0.3, 1], rows: 22, sides: 18, g: 0.2, r: (u) => R * 0.2 * (1 - 0.7 * u) * (0.7 + 0.6 * Math.sin(Math.PI * clamp01(u * 1.1))) * Math.sqrt(1 - (1 - Math.min(u / 0.35, 1)) ** 2), paint: (u, _a, _s, p) => { p.thin = 0.7; p.pale = 0.25 + 0.25 * u; } }), skin));
  }

  // ----- the wings, last: each a closed blade on a short hinge along the shoulder
  const pairs = oddity === 'doubled' ? 2 : 1, lobes = oddity === 'branching' ? 2 : 1, broad = 0.8 + 0.4 * unitAt(pk, 88, 0), raked = unitAt(pk, 88, 1) - 0.5;
  for (let w = 0; w < pairs; w++) for (let l = 0; l < lobes; l++) for (const z of [-1, 1]) {
    const from = 0.205 + 0.13 * w + 0.045 * l, root = (lobes > 1 ? 0.04 : 0.085) * L, span = R * (2.05 + 0.8 * P.reach) * (1 - 0.3 * w), wide = R * 1.55 * broad * (pairs > 1 ? 0.62 : 1) * (lobes > 1 ? 0.6 : 1);
    const splay = (raked * 0.5 - 0.12) + (lobes > 1 ? 0.8 * (0.5 - l) : 0) - 0.1 * w, thick = R * 0.035;
    // Front and back edge at v: a short neck, then a blade that is broadest past its middle and round at the end.
    const share = (v: number) => lerp(root / wide, 1, ease(0.02, 0.62, v)) * Math.sqrt(Math.max(1 - clamp01((v - 0.62) / 0.38) ** 2.4, 0));
    // The hinge is one straight line, parallel to the trunk: on a slanted one the tip, where all of the blade meets, would be drawn out into a hook. Where the flank lies further in, the skin of the wing runs in to it.
    const flank = Math.max(...[0, 0.5, 1].map((q) => girth(from + (root / L) * q))) * 0.99, hinge = (q: number) => axis(from + (root / L) * q).addScaledVector(side, z * flank);
    /** Across the blade: 0 at the front edge, 1 at the back, on either face. */
    const chord = (a: number) => 0.5 - 0.5 * Math.cos(a);
    /** How much of the root there is at v: the shoulder swells out of the flank, thick and long, and is spent before the blade begins to bend. */
    const START = -0.03, swell = (v: number) => (1 - ease(START, 0.17, v)) ** 1.7;
    const at = (u: number, a: number, out: number[]) => {
      const v = lerp(START, 1, u), q = chord(a), h = hinge(q), k = share(Math.max(v, 0)), mid = splay * span * Math.max(v, 0), f = swell(v);
      const e = (0.5 - q) * wide * k - (0.5 - q) * root * (1 - 0.75 * f) + mid, t = Math.sin(a) * z * (thick * (0.35 + 0.65 * Math.sqrt(1 - clamp01(v))) * (k > 0 ? 1 : 0) * (1 + 1.2 * (1 - ease(0, 0.3, v))) + root * 0.3 * f);
      // At the root it lies on the skin of the trunk, wherever that is under this point: the edge of it is nowhere seen, not even through clear flesh.
      const g = girth(from + (root / L) * q - e / L), skinned = g * Math.sqrt(Math.max(0, 1 - (t / (0.96 * g)) ** 2));
      h.addScaledVector(side, z * (v * span - (flank - skinned) * (1 - ease(0, 0.2, v)))).addScaledVector(ahead, e).addScaledVector(above, -t); out[0] = h.x; out[1] = h.y; out[2] = h.z;
    };
    const blade = skinPart({
      rows: 44, sides: 40, balls: [0.2, 0.45, 0.7, 0.92].flatMap((v) => { const p = [0, 0, 0]; at(v, Math.PI / 2, p); return [...p, thick * 2]; }), at, thick: (u) => thick * 1.6 * ease(0.02, 0.28, u) ** 3, free: (u) => clamp01(lerp(START, 1, u)),
      core: (_u, a, out) => { const h = hinge(chord(a)); out[0] = h.x; out[1] = h.y; out[2] = h.z; },
      paint: (u, a, _s, p) => {
        // Clear, with the strands of muscle that bend it fanning out from the root, and a paler hem.
        const q = chord(a), hem = Math.max(ease(0.93, 1, u), bump(q, 0.035), bump(1 - q, 0.035));
        // Towards the root it clears and thins to nothing (`thick`): clear flesh laid twice shows where the second sheet begins.
        const own = ease(0.03, 0.2, u);
        p.thin = 1; p.pale = 0.35 * hem * own + 0.1 * bump(u - 0.2, 0.09); p.grow = 0.25 + 0.7 * u;
      },
    });
    const { site, sample } = blade, tie = (u: number, a: number) => WING + (0.5 + (chord(a) - 0.5) * share(Math.max(lerp(START, 1, u), 0)) + l) / lobes + 1.1 * w;
    blade.ownG = true;
    // The rings gather at the root and at the tip, where the outline turns.
    blade.rowU = (i, n) => i / n - 0.1 * Math.sin((i / n) * TAU);
    blade.site = (u, a, s) => { site!(u, a, s); s.g = tie(u, a); };
    blade.sample = (u, a, s) => { sample(u, a, s); s.g = tie(u, a); return s; };
    parts.push(blade);
  }

  // Orange to red, as the pigment of its food makes it: each seed leans its own way, altered animals further.
  const hue = (oddity === 'true' ? 32 + 14 * unitAt(pk, 87, 1) : 20 + 46 * unitAt(pk, 87, 2)) + 360, gut = oklch(0.63, 0.19, hue % 360);
  return {
    kind: 'drifter', mode: 'drift', body: new Body(parts, { origin: spine[0].clone(), dir: ahead.clone().negate(), length: L }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false,
    // Abyssal angels wear reference 36's spots on clear cobalt flesh; the rest are glass.
    livery: spotted ? 'leopard' : 'glass', motion: { den: 'wing', fold: -2 }, family: 'sea angel', oddity,
    tissue: { soft: 'jelly', scale: 0.6, print: spotted ? 1 : 0.1, stain: 0.12, relief: 0.6, rate: 1, clear: 1.2, canals: [14, 0.45, 0.78, 0.0035], dye: (p) => { (spotted ? p.tip : p.mark).copy(gut); if (spotted) p.skin.multiplyScalar(0.55); } },
    glow: { lit: light(0.62, 0.19, hue % 360, 1) },
  };
}
