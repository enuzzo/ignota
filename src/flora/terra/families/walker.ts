import { walkerCount } from '../../../genome/landCounts';
import { Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { bone } from '../bones';
import { groundAt } from '../footing';
import { fitLeg, LEG_BONES, type LegPlan, type LegWish, Roof, roomAt, Rough, Walk, weaveLeg, type Will } from '../legs';
import { blade, clamp01, ease, lerp, TAU, V, wob } from '../props';
import { sway } from '../../../motion/sway';
import type { Builder } from '../specimen';
import { born, spot, woven } from '../born';
import { UP, Weave } from '../weave';
import type { Slices } from '../../../slices';

/**
 * Phyllobata: between animal and plant. A leaf, a twig, a clod of moss or a flower that gets up on six or eight long
 * jointed legs. Under the disguise there is a whole insect: a head that looks about, a short thorax with the
 * sockets of the legs, an abdomen that breathes. The legs come out from under what it carries and the knees stay below it
 * or beyond its rim (legs.ts); it walks from place to place, stops, sometimes with a leg in the air, rocks as leaf insects do,
 * cleans a feeler with a foreleg, and goes stiff when it is touched. The winged seed is built like a harvestman, and
 * like a harvestman it feels its way with the second pair of legs.
 */
const LIVERIES = [
  { leaf: [0.62, 0.16, 130], vein: [0.82, 0.12, 112], edge: [0.5, 0.12, 45], leg: [0.45, 0.08, 95] },
  { leaf: [0.6, 0.14, 60], vein: [0.42, 0.09, 35], edge: [0.35, 0.06, 30], leg: [0.38, 0.06, 40] },
  { leaf: [0.56, 0.18, 28], vein: [0.8, 0.14, 75], edge: [0.35, 0.12, 15], leg: [0.32, 0.07, 20] },
  { leaf: [0.86, 0.07, 350], vein: [0.7, 0.16, 350], edge: [0.62, 0.19, 355], leg: [0.8, 0.08, 20] },
  { leaf: [0.5, 0.07, 170], vein: [0.76, 0.08, 165], edge: [0.7, 0.12, 60], leg: [0.28, 0.03, 180] },
  { leaf: [0.82, 0.06, 80], vein: [0.78, 0.14, 0], edge: [0.6, 0.2, 350], leg: [0.7, 0.09, 350] },
  { leaf: [0.55, 0.11, 200], vein: [0.85, 0.09, 180], edge: [0.42, 0.13, 290], leg: [0.4, 0.07, 230] },
  { leaf: [0.8, 0.13, 100], vein: [0.58, 0.14, 130], edge: [0.6, 0.15, 55], leg: [0.6, 0.1, 90] },
] as const;
/** Bones: the head, the spine from neck to tail, then legs, feelers and palps. */
const HEAD = 0, NECK = 1, SPINE = 6, FEELER = 6;

export const walker: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 12 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const leaf = c(L.leaf), vein = c(L.vein), edge = c(L.edge), leg = c(L.leg).multiplyScalar(0.62), joint = vein.clone().multiplyScalar(0.6);
  const dark = leg.clone().multiplyScalar(0.32), membrane = leg.clone().lerp(vein, 0.45).lerp(oklch(0.82, 0.05, 70), 0.3);
  const { kind, legs } = walkerCount(s), rows = legs / 2;
  const len = { leaf: 1.05, twig: 1.45, moss: 0.86, flower: 0.72, seed: 0.42 }[kind] * lerp(0.85, 1.2, P.size), wide = { leaf: s.range('wide', 0.26, 0.42), twig: 0.035, moss: 0.2, flower: 0.16, seed: 0.42 }[kind] * len;
  const H = lerp(0.32, 0.6, P.tall) * (kind === 'seed' ? 1.15 : kind === 'twig' ? 0.7 : 1), reach = H * s.range('reach', 0.75, 1.15);
  const thin = lerp(0.012, 0.02, P.size), thigh = s.range('thigh', 1.2, 2.6), leafy = s.chance('leafyLegs', kind === 'leaf' ? 0.8 : 0.25);
  const xAt = (t: number) => len * (0.5 - t), B = SPINE - 0.001, feel = len * s.range('feel', 0.45, 1.3) + 0.15;
  const inBody = (o: Vector3) => NECK + clamp01(0.5 - o.x / len) * B, onSpine = (t: number) => NECK + t * B;

  // The thorax, where the legs are born: short, in front, as in every insect. The rest of the body hangs behind it.
  const chest = kind === 'seed' ? wide * 0.8 : kind === 'moss' ? wide * 0.62 : Math.max(kind === 'twig' ? wide * 1.2 : 0.036, thin * 2.5), belly = kind === 'moss' ? -0.055 : 0;
  const [t0, t1] = { leaf: [0.075, 0.075 + 0.13 * (rows - 1)], twig: [0.06, 0.06 + 0.14 * (rows - 1)], moss: [0.07, 0.07 + 0.145 * (rows - 1)], flower: [0.085, 0.085 + 0.125 * (rows - 1)], seed: [0.24, 0.72] }[kind];
  const stand = H + belly, bloom = chest * 1.1;
  const spread = rows === 3 ? [0.76, -0.02, -0.76] : [0.9, 0.31, -0.3, -0.87], sweep = rows === 3 ? 0.36 : 0.27;

  const trunk = (w: Weave, r: number, tone = leg) => { w.set({ colour: tone, layer: 'bark', repeat: 0.2, grain: 0.9, gloss: 0.3, thick: 0.04, worn: 0 }); w.tube([V(len * 0.5, 0, 0), V(len * 0.15, 0.012, 0), V(-len * 0.2, 0, 0), V(-len * 0.5, 0.01, 0)], (t) => r * (0.7 + 0.5 * Math.sin(Math.PI * clamp01(0.1 + 0.8 * t))) * (1 + 0.22 * Math.exp(-(((t - 0.09) * 30) ** 2)) - 0.2 * Math.exp(-(((t - 0.17) * 30) ** 2))), { rows: 60, radial: 14, lump: (u, t) => (kind === 'twig' ? 0.16 * wob(u * 7, t * 30, 3) + 0.25 * Math.exp(-((((t * 6) % 1) - 0.5) ** 2) * 60) : 0), dye: (ink, _u, _v, o) => { ink.bone = inBody(o); } }); };

  const cuticle = leg.clone().lerp(leaf, 0.06);

  /**
   * The midrib of the leaf drawn last, `half` wide at each point. Over the legs it deepens into the back of the insect, and the
   * leaf grows out of it as the wing covers of a leaf insect do; behind them it thins out along the blade.
   */
  const midrib = (w: Weave, half: (t: number) => number) => {
    const net = w.nets.length - 3, back = belly + chest * 0.86, deep = belly + chest * 0.3, fore = len * s.range('ribFore', 0, 0.08), aft = -len * s.range('ribAft', 0.16, 0.3), neck = s.range('ribNeck', 0.34, 0.5);
    const along = (v: number) => 0.004 + 0.95 * v ** 1.15, state = (v: number) => {
      const t = along(v), mid = spot(w, 0.5, t, net).at, fine = Math.min(thin * lerp(0.62, 0.1, v ** 0.7), half(t) * 0.5), down = mid.y - deep;
      const h = lerp(fine * 0.9, down, ease(aft, fore, mid.x)), into = ease(0.55, 1.02, h / Math.max(1e-4, mid.y - back));
      return { t, fine, h, into, rim: Math.min(lerp(fine, chest * 1.25, into), half(t) * 0.62) };
    };
    w.set({ colour: cuticle, layer: 'shell', repeat: 0.055, grain: 0.22, gloss: 0.42, fuzz: 0.16, thick: 0.03, worn: 0 });
    w.grid(26, 54, [0.2, len], (u, v, out) => {
      const { t, fine, h, into, rim } = state(v), q = Math.abs(1 - 2 * u), side = u < 0.5 ? 1 : -1;
      // Free of the back it is a half round under the blade; on the back it has a waist, and opens into the leaf and into the insect.
      const c = clamp01((1 - q) / 0.86), waist = chest * neck, flared = q < 0.14 ? chest * 0.66 * q / 0.14 : waist + (rim - waist) * (1 - ease(0, 0.62, c)) ** 1.6 * (1 - c) + chest * (0.66 - neck) * ease(0.4, 1, c) ** 1.4;
      const z = lerp(Math.sin(q * Math.PI / 2) * fine, Math.min(flared, lerp(rim, 9, clamp01(c * 2))), into), low = lerp(Math.cos(q * Math.PI / 2), c, into);
      const top = spot(w, 0.5 - side * Math.min(z, half(t) * 0.9) / (2 * half(t)), t, net).at;
      out.set(top.x, top.y - h * low, side * z);
    }, false, (ink, u, v, o) => {
      const { into } = state(v), q = Math.abs(1 - 2 * u);
      ink.bone = inBody(o); ink.colour.lerp(leaf, lerp(0.75, 0.9 * ease(0.35, 1, q) ** 1.5, into) * 0.85).lerp(vein, 0.45 * (1 - into)).multiplyScalar(0.8 + 0.16 * Math.sin(o.x / len * 60) * ease(0.2, 0.7, q)); ink.gloss = lerp(0.5, 0.36, q);
    });
  };

  /**
   * What it carries: a leaf, leaves, moss, petals or wings. Drawn in the frame of the body, held `up` over its back.
   * `bare` is the plain form the legs are cut to: it stays as it was first drawn, so that no walker changes its gait.
   */
  const disguise = (w: Weave, pose: number, up: number, bare = false) => {
    const p = V(0, 0, 0), eaten = s.chance('eaten', 0.6);
    w.set({ colour: leaf, layer: 'vein', repeat: len * 0.5, grain: 1, gloss: 0.4, fuzz: 0.15, thick: 0.012, worn: 0, glow: 0, swell: 0, sway: 0, breath: 0.5, shy: 1, pace: 0.9, phase: 0, bone: NECK });
    if (kind === 'leaf') {
      const lobes = s.pick('lobes', [0, 5, 9]), tail = s.range('tail', 0.02, 0.35);
      w.set({ colour: leaf, layer: 'vein', repeat: len * 0.42, grain: 1.5, gloss: 0.4, thick: 0.009, worn: eaten ? 0.5 : 0 });
      const lay = chest * 0.75, pts = [V(len * 0.46, lay + up * 0.45, 0), V(len * 0.16, lay + 0.045 + up, 0), V(-len * 0.25, lay + 0.035 + up + 0.03 * pose, 0), V(-len * (0.5 + tail), lay - 0.02 + up * 0.6 + 0.1 * pose, 0)];
      const half = (t: number) => (wide * Math.sin(Math.PI * clamp01(0.03 + 0.95 * t ** 0.85)) ** 0.75 * (1 - 0.4 * ease(0.72, 1, t)) + 0.002) * (bare ? 1 : Math.sqrt(clamp01(t / 0.09 + 0.004)));
      blade(w, pts, UP, half, { columns: 34, rows: 90, cup: () => 0.24 + 0.36 * pose, ruffle: 0.16, waves: 11, salt: 3, margin: (e, t) => 1 - Math.abs(e) * (lobes ? 0.3 * (0.5 - 0.5 * Math.cos(t * TAU * lobes)) : 0.06 * ((t * 24) % 1)), dye: (ink, u, v, o) => {
        const x = Math.abs(u * 2 - 1), rib = Math.exp(-((x * 17) ** 2)), side = ease(0.9, 0.99, Math.sin((v - x * 0.17) * 66) * 0.5 + 0.5);
        ink.bone = inBody(o); ink.colour.multiplyScalar(0.62 + 0.3 * Math.sin((v - x * 0.17) * 66 - 1.2) - 0.18 * x).lerp(vein, 0.6 * Math.max(rib, side * 0.75)).lerp(edge, 0.85 * ease(0.8, 1, x) * (0.5 + 0.5 * Math.sin(v * 40)) + 0.6 * ease(0.2, 0.5, wob(u * 8, v * 11, 6)) * s.u('blotch')); ink.thick = lerp(0.014, 0.004, x);
      } });
      if (!bare) midrib(w, half);
    } else if (kind === 'twig') {
      if (!bare) trunk(w, wide, leg.clone().lerp(leaf, 0.25));
      const wood = woven(w, 0);
      for (let i = 0; i < 9; i++) { const t = 0.12 + 0.82 * i / 9, a = i * 2.4, d = V(-0.5, Math.abs(Math.cos(a)) + (t < 0.7 ? 1.15 : 0.35) + 3 * up, Math.sin(a)).normalize(), at = V(xAt(t), wide * 0.6, 0), l = len * s.range('tl', 0.08, 0.2, i); w.set({ bone: onSpine(t), colour: i % 3 ? leaf : edge, layer: 'vein', repeat: 0.12, grain: 0.9, gloss: 0.4, thick: 0.006, worn: i % 4 === 1 ? 0.5 : 0 }); 
        if (bare) { blade(w, [at, at.clone().addScaledVector(d, l * 0.5).add(V(0, l * 0.1, 0)), at.clone().addScaledVector(d, l).add(V(0, -l * (0.1 - 0.4 * pose), 0))], UP, (v) => l * 0.27 * Math.sin(Math.PI * clamp01(0.05 + 0.92 * v)), { columns: 7, rows: 14, cup: () => 0.3, ruffle: 0.1, salt: i }); continue; }
        // A leaf of birch: a stalk, a broad heel, a point that hangs, and each one turned its own way.
        const lean = l * s.s('leafLean', i), droop = s.range('leafDroop', 0.12, 0.38, i), stalk = s.range('leafStalk', 0.2, 0.32, i), turn = 1.1 * s.s('leafTurn', i), broad = s.range('leafBroad', 0.25, 0.34, i);
        blade(w, [at, at.clone().addScaledVector(d, l * 0.36).add(V(0, l * 0.04, lean * 0.06)), at.clone().addScaledVector(d, l * 0.74).add(V(-l * 0.05, l * 0.02, lean * 0.18)), at.clone().addScaledVector(d, l * 0.98).add(V(-l * 0.18, -l * (droop - 0.42 * pose), lean * 0.34))], UP,
          (v) => { const x = clamp01((v - stalk) / (1 - stalk)); return l * (0.026 * (1 - x) + broad * Math.sin(Math.PI * x ** 0.72) ** 0.9 * (1 - 0.35 * x)) + 1e-4; }, { columns: 9, rows: 22, cup: (v) => 0.3 + 0.25 * (1 - v), ruffle: 0.12, salt: i, twist: (v) => turn * ease(0, 0.5, v), margin: (e, v) => 1 - Math.abs(e) * 0.09 * ((v * 13) % 1),
            dye: (ink, u, v) => { const x = Math.abs(u * 2 - 1), rib = Math.exp(-((x * 5) ** 2)), green = ease(stalk + 0.1, stalk - 0.05, v); ink.colour.multiplyScalar(0.8 + 0.16 * Math.sin((v - x * 0.14) * 52) * x).lerp(vein, 0.4 * rib + 0.35 * green).lerp(edge, 0.3 * ease(0.85, 1, v)); ink.thick = lerp(0.012, 0.004, x); } });
        born(w, wood, { wide: 2, reach: l * 0.08, blush: 2, stain: 0.7 });
      }
      for (let i = 0; i < 7; i++) { const t = s.u('knot', i); w.set({ bone: onSpine(t), colour: vein, layer: 'thallus', repeat: 0.1, grain: 1, gloss: 0.1, worn: 0 }); w.ball(V(xAt(t), wide * 0.85, wide * 0.5 * s.s('kz', i)), wide * s.range('kr', 0.4, 0.8, i), { detail: 7, long: 0.5 }); if (!bare) born(w, wood, { wide: 1.4, reach: wide * 0.3, blush: 1.5 }); }
    } else if (kind === 'moss') {
      // A clod: bark below, cushions of moss and cups of lichen on its back.
      w.set({ colour: leg, layer: 'bark', repeat: 0.25, grain: 1.1, gloss: 0.2, thick: 0.1 });
      w.tube([V(len * 0.5, up, 0), V(len * 0.2, up + 0.03, 0), V(-len * 0.2, up + 0.03, 0), V(-len * 0.5, up, 0)], (t) => wide * (0.35 + 0.75 * Math.sin(Math.PI * clamp01(0.06 + 0.86 * t))) * Math.sqrt(clamp01((1.0005 - t) * 9)), { rows: 60, radial: 30, up: UP, flat: 0.75, lump: (u, t) => 0.13 * lerp(wob(u * 9, t * 16, 2), wob((u - 1) * 9, t * 16, 2), ease(0.86, 1, u)) - 0.62 * ease(0.1, 0.95, -Math.cos(u * TAU)), dye: (ink, _u, _v, o) => { ink.bone = inBody(o); } });
      const clod = woven(w), turf = w.nets.length - 3;
      /** A place on the clod as it was woven, lumps and all: `a` from its crest, a little under the skin. */
      const sod = (t: number, a: number) => { const on = spot(w, (a / TAU + 1) % 1, t, turf, V(0, Math.cos(a), Math.sin(a))); return on.at.addScaledVector(on.n, -0.0055); };
      if (!bare) for (let i = 0; i < 1500; i++) { const t = 0.12 + 0.8 * s.u('mt', i), a = 1.25 * s.s('ma', i), cl = wob(t * 14, a * 3, 5); if (cl < -0.05) continue; p.copy(sod(t, a)); w.set({ bone: onSpine(t), colour: leaf.clone().lerp(vein, s.u('mc', i)), layer: 'wax', grain: 0, gloss: 0.3, fuzz: 0.5, thick: 0.003, sway: 0.002, phase: i }); w.hair(p, V(0.35 * s.s('mx', i), 1, Math.sin(a) + 0.3 * s.s('mz', i)), len * s.range('ml', 0.035, 0.085, i) * (0.7 + cl), 0.0042, V(0, -0.006, 0), 2); }
      // The oldest shoots hang over the edge of the clod.
      if (!bare) for (let i = 0; i < 620; i++) { const q = s.s('hemT', i), t = 0.5 + 0.485 * Math.sign(q) * Math.sqrt(Math.abs(q)), e = i % 2 ? 1 : -1, a = 1.3 + 0.35 * s.u('hemA', i); p.copy(sod(t, a * e)); w.set({ bone: onSpine(t), colour: leaf.clone().lerp(vein, 0.7 * s.u('hemC', i)).multiplyScalar(0.8), layer: 'wax', grain: 0, gloss: 0.25, fuzz: 0.5, thick: 0.003, sway: 0.003, phase: i }); w.hair(p, V(0.5 * s.s('hemX', i) + (0.5 - t) * 2.4, 0.15 - 0.5 * s.u('hemY', i), e), len * s.range('hemL', 0.03, 0.075, i), 0.0044, V(0, -0.022, 0), 3); }
      if (!bare) for (let i = 0; i < 360; i++) { const e = i % 2, t = e ? 0.9 + 0.075 * s.u('endT', i) : 0.03 + 0.09 * s.u('endT', i), a = 1.4 * s.s('endA', i); p.copy(sod(t, a)); w.set({ bone: onSpine(t), colour: leaf.clone().lerp(vein, s.u('endC', i)), layer: 'wax', grain: 0, gloss: 0.3, fuzz: 0.5, thick: 0.003, sway: 0.002, phase: i }); w.hair(p, V(e ? -1.1 : 1.1, 0.9 * Math.cos(a) + 0.2, Math.sin(a)), len * s.range('endL', 0.03, 0.07, i), 0.0044, V(0, -0.012, 0), 2); }
      for (let i = 0; i < 9; i++) { const t = 0.2 + 0.65 * s.u('ct', i), a = 0.9 * s.s('ca', i), z = len * s.range('cz', 0.03, 0.065, i); p.copy(sod(t, a)); p.y -= z * 0.15; w.set({ bone: onSpine(t), colour: vein, layer: 'thallus', repeat: 0.1, grain: 0.9, gloss: 0.2, fuzz: 0.2, sway: 0 }); w.turn(p, V(0, 1, Math.sin(a) * 0.6), [[z * 0.25, 0], [z * 0.2, z * 1.1], [z * 0.75, z * 2], [z * 0.85, z * 2.1], [z * 0.5, z * 1.8], [0.001, z * 1.6]], { rows: 16, radial: 14, dye: (ink, _u, v) => { ink.colour.lerp(edge, ease(0.7, 0.78, v)); } }); if (!bare) born(w, clod, { wide: 2, reach: z * 0.5, blush: 1.6, stain: 0.6 }); }
    } else if (kind === 'flower') {
      const whorls = s.int('whorls', 2, 4), per = s.int('per', 5, 9), broad = s.range('broad', 0.15, 0.42), blown = s.range('blown', 0.1, 0.75), petal = s.pick('petal', [leaf, vein, edge]), throat = petal === edge ? vein : edge;
      for (let k = 0; k < whorls; k++) for (let i = 0; i < per; i++) {
        // The bloom faces up and a little ahead; its gap is over the head, like an open ruff.
        const turn = (i + k * 0.5) / per * TAU, l = len * (0.5 - 0.055 * k) * s.range('pl', 0.85, 1.1, i + k * 9), rise = 0.16 + 0.24 * (1 - blown) + 0.21 * k + 0.4 * pose + 0.12 * Math.sin(i * 2.4 + k);
        const out = V(-Math.cos(turn), 0, Math.sin(turn)), d = V(out.x * Math.cos(rise), Math.sin(rise) - 0.22 * out.x, out.z * Math.cos(rise)).normalize(), at = V(-len * 0.07, bloom + up + (bare ? 0.012 * k : 0.005 + 0.002 * k), 0).addScaledVector(out, len * (bare ? 0.05 - 0.01 * k : 0.034 - 0.007 * k));
        if (Math.cos(turn) < -0.72) continue;
        w.set({ bone: inBody(at), colour: petal, layer: 'vein', repeat: 0.24, grain: 0.7, gloss: 0.35, fuzz: 0.25, thick: 0.007, worn: s.chance('petalHole', 0.12, i + k * 9) ? 0.5 : 0, phase: i * 0.4 });
        blade(w, [at, at.clone().addScaledVector(d, l * 0.5).add(V(0, l * 0.07, 0)), at.clone().addScaledVector(d, l).add(V(0, -l * 0.04, 0))], UP, (v) => l * broad * Math.sin(Math.PI * clamp01(0.06 + 0.82 * v)) ** 0.8 * (bare ? 1 : lerp(0.4, 1, ease(0, 0.22, v))), { columns: 12, rows: 20, cup: () => 0.3 + 0.4 * pose, ruffle: 0.14, salt: i + k * 7, dye: (ink, u, v) => { ink.colour.lerp(throat, 0.8 * ease(0.45, 0, v) + 0.45 * ease(0.8, 1, v)).lerp(leaf, 0.4 * Math.exp(-(((u - 0.5) * 12) ** 2))); } });
      }
      for (let i = 0; i < 16; i++) { const a = i * 2.4, d = V(0.3 + 0.6 * Math.cos(a), 1.1, 0.6 * Math.sin(a)).normalize(), at = V(-len * 0.07, bloom + up + 0.01, 0), l = len * s.range('st', 0.2, 0.34, i); w.set({ bone: inBody(at), colour: vein, layer: 'wax', grain: 0, gloss: 0.5, thick: 0.004, worn: 0 }); w.hair(at, d, l, 0.005, V(0, 0.02, 0)); w.set({ colour: edge }); w.ball(at.clone().addScaledVector(d, l).add(V(0, 0.02, 0)), 0.011, { detail: 4 }); }
    } else {
      // A winged seed: a ribbed bead under papery wings, like a harvestman from a maple.
      w.set({ colour: edge, layer: 'shell', repeat: 0.09, grain: 0.26, gloss: 0.6, thick: 0.05 });
      w.tube([V(len * 0.5, 0, 0), V(0, 0.02, 0), V(-len * 0.5, 0, 0)], (t) => wide * 0.95 * Math.sin(Math.PI * clamp01(0.03 + 0.94 * t)) ** 0.6, { rows: 44, radial: 40, up: UP, flat: 0.8, lump: (u) => 0.07 * Math.cos(u * TAU * 10), dye: (ink, u, _v, o) => { ink.bone = inBody(o); ink.colour.lerp(leaf, 0.75 * ease(0, 0.8, Math.cos(u * TAU * 10))); } });
      const bead = woven(w);
      for (const e of [-1, 1]) { const at = V(-len * 0.1, wide * 0.6, e * wide * 0.3), l = len * s.range('wing', 1.7, 2.6); w.set({ bone: inBody(at), colour: vein, layer: 'paper', repeat: 0.3, grain: 0.9, gloss: 0.55, thick: 0.003, breath: 0.9, worn: eaten ? 0.48 : 0 }); blade(w, [at, at.clone().add(V(-l * 0.35, l * (0.22 - 0.1 * pose) + up * 0.6, e * l * (0.3 - 0.18 * pose))), at.clone().add(V(-l * 0.9, l * (0.32 - 0.24 * pose) + up * 1.6, e * l * (0.5 - 0.38 * pose)))], UP, (v) => l * 0.17 * Math.sin(Math.PI * clamp01(0.1 + 0.8 * v ** 1.3)) ** 0.7 * (bare ? 1 : lerp(0.3, 1, ease(0, 0.26, v))), { columns: 14, rows: 36, cup: () => 0.2, ruffle: 0.1, salt: e, dye: (ink, u, v) => { const ribs = ease(0.75, 0.97, Math.sin((u * 1.4 + v * 0.5) * 46) * 0.5 + 0.5); ink.colour.lerp(edge, 0.6 * ribs + 0.7 * ease(0.16, 0.02, u)); } }); if (!bare) born(w, bead, { wide: 2.2, reach: l * 0.05, blush: 1.6, stain: 0.8 }); }
      w.set({ breath: 0.5 });
    }
    // Where it grows out of the insect: a neck of the insect's own skin that widens into it.
    if ((kind === 'leaf' && bare) || kind === 'flower') {
      const foot = belly + chest * 0.35, top = (kind === 'leaf' ? chest * 0.75 + 0.036 : bloom + 0.02) + up, [mid, l0, l1, z1] = { leaf: [0.03, 0.065, 0.1, chest * 0.42], flower: [-0.05, 0.13, 0.1, len * 0.085] }[kind];
      w.set({ bone: NECK, colour: cuticle, layer: 'shell', repeat: 0.055, grain: 0.22, gloss: 0.5, fuzz: 0.16, thick: 0.04, worn: 0, sway: 0, breath: 0, shy: 0 });
      // Under a flower it is a peduncle: it leaves the back in a fillet, narrows, opens into a calyx and closes under the petals.
      const back = chest * 0.8, cup = (u: number, v: number, out: Vector3) => {
        const a = u * TAU, over = Math.max(0, v - 0.8) / 0.2 * Math.PI / 2, y = lerp(foot, top - 0.014, Math.min(1, v / 0.8)) + 0.014 * Math.sin(over), h = clamp01((y - back) / (top - back));
        const r = (0.5 + 0.7 * Math.exp(-4.5 * h) + 0.4 * ease(0.25, 1, h)) * Math.cos(over) * (1 + 0.07 * Math.cos(a * 5 + 0.6) * ease(0.3, 0.9, h));
        out.set(len * mid + Math.cos(a) * len * l1 * r, y, Math.sin(a) * lerp(chest * 0.7, z1, ease(0, 0.6, h)) * r);
      };
      w.grid(28, kind === 'flower' ? 20 : 12, [0.6, top - foot], kind === 'flower' ? cup : (u, v, out) => { const h = v ** 2.4, a = u * TAU; out.set(len * mid + Math.cos(a) * len * lerp(l0, l1, h), lerp(foot, top - (kind === 'leaf' ? 0.2 * up * Math.max(0, Math.cos(a)) - 0.012 * Math.abs(Math.sin(a)) : 0), v) + 0.004 * wob(u * 9, v * 4, 8) * (1 - v), Math.sin(a) * lerp(chest * 0.55, z1, h)); }, true, (ink, u, v, o) => { ink.bone = inBody(o); ink.colour.lerp(membrane, 0.4 * Math.max(0, Math.sin(v * 22)) * (1 - v)).lerp(leaf, (kind === 'leaf' ? 0.3 : 0.8) * ease(0.6, 1, v)).multiplyScalar(0.72 + 0.2 * Math.sin(u * TAU * 13) * v); });
    }
  };

  // The legs are cut to what is carried: its underside is sampled in both poses, and lifted only when no leg would fit.
  const roofs = [0, 0.03, 0.06, 0.09, 0.12, 0.15].map((up) => () => {
    const probe = [new Rough(), new Rough()];
    disguise(probe[0], 0, up, true); disguise(probe[1], 1, up, true);
    return { up, roof: new Roof().add(probe[0], probe[1], (x) => 0.02 * len * clamp01((0.5 - x / len - 0.45) / 0.55) ** 2).swell() };
  });
  const coxa = thin * 3.9, tarsus = Math.max(0.07, 0.17 * H), lobes = leafy ? s.range('lobeWide', 0.1, 0.17) : 0, shins = leafy && s.chance('shinLobes', 0.5) ? 0.07 : 0;
  const thick: [number, number] = [thin * Math.max(1.15, thigh * 0.62 + 0.1) + 0.005 + 0.006 * +leafy, thin * 0.95 + 0.004 + 0.004 * +(shins > 0)];
  const wishes = Array.from({ length: rows }, (_, i): LegWish => {
    const t = lerp(t0, t1, i / (rows - 1)), round = kind === 'seed' ? Math.sin(Math.PI * clamp01(0.03 + 0.94 * t)) ** 0.6 : 1;
    const feels = kind === 'seed' && i === 1;
    return {
      hip: V(xAt(t), belly - chest * 0.5, chest * round * (kind === 'seed' ? 0.98 : kind === 'twig' ? 0.86 : kind === 'moss' ? 0.8 : 0.7)), az: spread[i] + 0.06 * s.s('fan', i), sweep, coxa, slope: kind === 'seed' ? 0.1 : -0.62, tarsus, stand, reach: reach * (feels ? 1.35 : 1),
      knee: { leaf: 0.18, twig: 0.42, moss: 0.3, flower: 0.36, seed: 0.62 }[kind] + 0.1 * s.s('knee'), mid: kind === 'seed' ? 0.4 : 0.5, thick,
    };
  });
  let { up: raise, roof } = roofs[0](), fits = wishes.map((w) => fitLeg(roof, w));
  for (const higher of roofs.slice(1)) {
    if (fits.every((f) => f.room >= 0)) break;
    const next = higher(), legsThere = wishes.map((w) => fitLeg(next.roof, w));
    if (Math.min(...legsThere.map((f) => f.room)) > Math.min(...fits.map((f) => f.room))) { fits = legsThere; raise = next.up; roof = next.roof; }
  }
  const plans: LegPlan[] = fits.flatMap((f, i) => [-1, 1].map((side) => ({ ...f, side, hip: V(f.hip.x, f.hip.y, f.hip.z * side), feels: kind === 'seed' && i === 1 })));
  const legBase = NECK + SPINE + 1, feelBase = legBase + legs * LEG_BONES, palpBase = feelBase + 2 * (FEELER + 1);
  const hd = 0.034 * lerp(0.9, 1.4, P.size), headAt = V(len * 0.5 + hd * 0.9, belly * 0.7 + 0.006, 0), stalk = V(headAt.x + hd * 0.72, headAt.y + hd * 0.52, hd * 0.36);
  

  /** The insect itself. */
  const soma = (w: Weave) => {
    const shell = (colour = cuticle, bones = NECK) => w.set({ bone: bones, colour, layer: 'shell', repeat: 0.055, grain: 0.22, gloss: 0.68, fuzz: 0.14, thick: 0.05, worn: 0, glow: 0, sway: 0, breath: 0, shy: 0, swell: 0, phase: 0, pace: 1 });
    if (kind !== 'seed') {
      // Thorax: a collar, then one ring for each pair of legs, with a soft seam between.
      const front = len * 0.5 + 0.004, back = xAt(t1) - (kind === 'twig' ? 0.05 : 0.045), long = front - back, seam = (x: number) => { let k = 0; for (let i = 0; i < rows; i++) { const at = xAt(lerp(t0, t1, i / (rows - 1))) - (xAt(t0) - xAt(t1)) / (rows - 1) * 0.5; k = Math.max(k, Math.exp(-(((x - at) / 0.007) ** 2))); } return k; };
      shell();
      w.tube([V(front, belly, 0), V((front + back) / 2, belly, 0), V(back, belly, 0)], (t) => { const x = front - t * long; return chest * (0.62 + 0.38 * ease(0, 0.28, t)) * (1 - 0.14 * seam(x)) * (1 - 0.18 * ease(0.8, 1, t)) * Math.sqrt(clamp01(t * 16 + 0.05) * clamp01((1 - t) * 16 + 0.05)); }, {
        rows: 70, radial: 22, up: UP, flat: 0.86, lump: (u, t) => 0.05 * wob(u * 12, t * 20, 4) - 0.06 * Math.exp(-(((u < 0.5 ? u : 1 - u) * 16) ** 2)),
        dye: (ink, u, _v, o) => { ink.bone = inBody(o); const k = seam(o.x); ink.colour.lerp(membrane, 0.7 * k).lerp(dark, 0.35 * ease(0.1, 0.9, wob(u * 14, o.x * 40, 7)) + 0.3 * ease(0.2, -0.7, Math.cos(u * TAU))); ink.gloss = lerp(0.68, 0.25, k); },
      });
      if (kind !== 'twig') {
        // Abdomen: seven rings that slide over each other and pump, slowly.
        const from = back + 0.016, to = -len * (kind === 'leaf' ? 0.4 : 0.44), rings = 7, fat = chest * (kind === 'moss' ? 0.86 : 1.12), ring = (t: number) => (t * rings) % 1;
        shell();
        w.set({ swell: chest * 0.035, breath: 0, pace: 0.85 });
        w.tube([V(from, belly, 0), V((from + to) / 2, belly - 0.004, 0), V(to, belly + chest * 0.25, 0)], (t) => fat * Math.sin(Math.PI * clamp01(0.16 + 0.8 * t)) ** 0.7 * (0.94 + 0.1 * ring(t) - 0.12 * ease(0.9, 1, ring(t))) * Math.sqrt(clamp01((1 - t) * 14 + 0.03) * clamp01(t * 20 + 0.03)), {
          rows: 98, radial: 20, up: UP, flat: 0.74, lump: (u, t) => 0.03 * wob(u * 15, t * 30, 9), dye: (ink, u, v, o) => { ink.bone = inBody(o); ink.along = v * 7; const k = ease(0.86, 1, ring(v)); ink.colour.lerp(dark, 0.4 * ease(0.55, 0.85, ring(v)) + 0.25 * ease(0.1, 0.8, wob(u * 9, v * 26, 3))).lerp(membrane, 0.75 * k + 0.35 * ease(-0.3, -0.9, Math.cos(u * TAU))); },
        });
        w.set({ swell: 0 });
      }
    }
    // Sockets: a raised rim on the flank, the soft skin inside it.
    for (const q of plans) {
      const dir = V(Math.sin(q.az), Math.sin(q.slope), q.side * Math.cos(q.az)).normalize(), at = q.hip.clone().addScaledVector(dir, -thin * 0.9), b = inBody(q.hip);
      shell(cuticle.clone().lerp(dark, 0.45), b);
      w.turn(at, dir, [[thin * 2.9, -thin * 1.5], [thin * 2.6, -thin * 0.25], [thin * 2.3, thin * 0.15], [thin * 1.95, 0], [thin * 1.8, -thin * 0.6]], { rows: 12, radial: 18, lump: (u) => 0.04 * Math.sin(u * TAU * 5 + q.az * 9) });
      w.set({ bone: b, colour: membrane, layer: 'velvet', repeat: 0.05, grain: 0.8, gloss: 0.3 });
      w.ball(at.clone().addScaledVector(dir, -thin * 0.4), thin * 1.95, { detail: 9, axis: dir, long: 0.7 });
    }
    // Neck and head. The head is a bone of its own: it looks where it goes.
    w.set({ bone: HEAD + 0.5, colour: membrane, layer: 'velvet', repeat: 0.06, grain: 0.8, gloss: 0.3, fuzz: 0.2, thick: 0.02 });
    w.ball(V(len * 0.5 + 0.002, headAt.y - 0.002, 0), hd * 0.72, { detail: 10, axis: V(1, 0, 0), long: 1.1 });
    const skull = cuticle.clone().lerp(leaf, 0.22), h = (x: number, y: number, z: number) => V(headAt.x + hd * x, headAt.y + hd * y, hd * z);
    shell(skull, HEAD);
    w.ball(headAt, hd, { detail: 20, axis: V(1, -0.45, 0), long: 1.22, dye: (ink, u, v) => { ink.colour.lerp(dark, 0.45 * ease(0.78, 1, v) + 0.25 * ease(0.2, 0.8, wob(u * 20, v * 9, 5))); } });
    // The plate over the jaws, and the lip.
    w.ball(h(0.86, -0.52, 0), hd * 0.44, { detail: 9, axis: V(0.8, -1, 0), long: 1.1 });
    for (const e of [-1, 1]) {
      // Compound eyes: bulging, pebbled, with a sheen that moves; a dark ring where they sit.
      w.set({ bone: HEAD, colour: dark, layer: 'shell', gloss: 0.5 }); w.ball(h(0.2, 0.26, e * 0.66), hd * 0.5, { detail: 9, axis: V(0.35, 0.3, e), long: 0.72 });
      w.set({ colour: oklch(0.3, 0.07, 40 + 200 * s.u('eye')), layer: 'thallus', repeat: 0.018, grain: 0.75, gloss: 0.78, glow: -0.4, fuzz: 0, thick: 0.02 }); w.ball(h(0.24, 0.3, e * 0.74), hd * 0.47, { detail: 14, axis: V(0.35, 0.3, e), long: 0.92 });
      w.set({ glow: 0 });
      // Jaws: curved, toothed, crossing at the tips.
      w.set({ colour: dark, layer: 'wax', grain: 0.4, repeat: 0.05, gloss: 0.72, thick: 0.02 });
      w.tube([h(0.62, -0.56, e * 0.38), h(1.12, -1.02, e * 0.5), h(1.28, -1.3, e * 0.26), h(1.24, -1.42, e * 0.02)], (t) => hd * 0.2 * (1.05 - 0.85 * t) * Math.sqrt(clamp01(t * 12 + 0.2)), { rows: 16, radial: 9, flat: 0.7, lump: (u, t) => 0.3 * ease(0.5, 0.9, Math.sin(t * 34)) * ease(0.3, 0.9, Math.sin(u * TAU) * -e) });
      shell(skull, HEAD); w.ball(h(0.66, 0.5, e * 0.36), Math.max(hd * 0.22, thin * 0.72), { detail: 7 });
      // Palps, on bones of their own.
      const b = palpBase + (e + 1) / 2; w.set({ bone: b, colour: cuticle, gloss: 0.4 });
      w.tube([V(0, 0, 0), V(hd * 0.55, hd * 0.1, 0), V(hd * 1.25, -hd * 0.2, 0)], (t) => hd * 0.13 * (0.8 + 0.35 * Math.abs(Math.sin(t * 7.8))) * Math.sqrt(clamp01((1 - t) * 9 + 0.1)), { rows: 18, radial: 7, dye: (ink, _u, v) => { ink.colour.lerp(membrane, ease(0.8, 1, v)); } });
    }
    for (const e of [-1, 0, 1]) { w.set({ bone: HEAD, colour: oklch(0.5, 0.1, 60), layer: 'wax', grain: 0, gloss: 0.9 }); w.ball(h(0.3 - 0.14 * Math.abs(e), 0.9 - 0.03 * Math.abs(e), e * 0.2), hd * 0.075, { detail: 5 }); }
  };

  function* draw(w: Weave, pose: number): Slices<void> {
    w.framed = false;
    disguise(w, pose, raise);
    yield;
    soma(w);
    yield;
    const look = { cuticle, band: joint, dark, membrane, leaf, edge, thin, thigh, lobes, shins, salt: s.u('lobeSalt') };
    for (const [i, q] of plans.entries()) { if (w.due()) yield; w.tally++; weaveLeg(w, q, legBase + i * LEG_BONES, look); }
    for (const e of [0, 1]) {
      if (w.due()) yield;
      // Feelers: a long first joint, a small second, then a whip of many rings with down on them.
      const base = feelBase + e * (FEELER + 1), rings = 34;
      w.set({ colour: cuticle, layer: 'shell', repeat: 0.045, grain: 0.22, gloss: 0.5, fuzz: 0.25, thick: 0.006, shy: 0, breath: 0 });
      w.tube([V(-hd * 0.1, 0, 0), V(feel * 0.5, 0, 0), V(feel, 0, 0)], (t) => thin * (t < 0.12 ? 0.62 + 0.2 * Math.sin(Math.PI * t / 0.12) - 0.3 * Math.exp(-(((t - 0.115) * 160) ** 2)) : lerp(0.5, 0.13, (t - 0.12) / 0.88) * (0.86 + 0.24 * ((t * rings) % 1))) * Math.sqrt(clamp01((1 - t) * 40 + 0.05) * clamp01(t * 55 + 0.02)), {
        rows: 170, radial: 6, dye: (ink, _u, v) => { ink.bone = base + v * (FEELER - 0.001); ink.colour.lerp(joint, 0.6 * ease(0.4, 0.9, Math.sin(v * 24) * 0.5 + 0.5)).lerp(dark, 0.5 * ease(0.8, 1, (v * rings) % 1)); },
      });
      // The down stands on the whip as it was woven, on the bones it bends with.
      const whip = w.nets.length - 3;
      for (let i = 0; i < 46; i++) { const t = 0.16 + 0.82 * i / 46, way = V(0.7, Math.cos(i * 2.4), Math.sin(i * 2.4)), on = spot(w, 1 - (i * 2.4 / TAU) % 1, t, whip, V(0, way.y, way.z)); w.set({ ...on.moves, bone: base + t * (FEELER - 0.001), colour: cuticle, layer: 'wax', grain: 0, gloss: 0.3, thick: 0.002 }); w.hair(on.at.addScaledVector(on.n, -thin * 0.06), way, thin * 0.6, thin * 0.05, undefined, 2); }
    }
    w.set({ bone: -1, breath: 0, shy: 0 });
    const far = Math.max(...plans.map((q) => Math.hypot(q.hip.x + Math.sin(q.az) * (q.out + tarsus), Math.cos(q.az) * (q.out + tarsus)))), rx = Math.max(len * 0.5 + 0.22, far * 0.84);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; w.outline.push(V(Math.cos(a) * rx, 0, Math.sin(a) * rx), V(Math.cos(a) * rx * 0.8, H * 1.4 + raise + (kind === 'flower' ? len * 0.25 : 0), Math.sin(a) * rx * 0.8)); }
  }

  // Life. It has somewhere to go, gets there, and stands about.
  const place = s.pick('place', { leaf: ['birch', 'overcast', 'dawn', 'alp'], twig: ['birch', 'desert', 'alp'], moss: ['alp', 'rain', 'cave'], flower: ['dawn', 'desert', 'night'], seed: ['birch', 'cave', 'desert'] }[kind] as ('rain')[]);
  const night = ['night', 'cave'].includes(place), salt = s.u('salt') * 20, roam = s.range('roam', 0.14, 0.24), rocky = s.range('rock', 0.4, 1), yaw0 = s.range('heading', -0.9, 0.9) + s.pick('facing', [0, Math.PI]);
  const swing = (night ? 0.62 : 0.5) * (0.8 + 0.45 * H), walk = new Walk(plans, legBase, stand, swing, thin * 0.48, (i) => s.u('step', i));
  const top = s.range('pace', 0.085, 0.15) * (night ? 0.72 : 1);
  walk.yaw = yaw0;
  const will: Will = { ahead: 0, turn: 0, hold: 0, crouch: 0, busy: -1, busyAt: V(0, 0, 0) };
  let mood: 'go' | 'stay' | 'groom' | 'fright' | 'flee' = 'go', left = 6, turns = 0, gx = Math.cos(yaw0) * roam * 1.6, gz = Math.sin(yaw0) * roam * 1.6, age = 99, sweepT = 0, calm = 0, pausing = 0, lookYaw = 0, lookPitch = 0, groomed = 0, wiper = -1, stirred = 0, feeling = 0, tasting = 0, bendL = 0, bendU = 0;
  // The ground each link of a feeler is about to meet, followed quickly up and slowly down.
  const felt = new Float32Array(2 * (FEELER + 1)).fill(NaN);
  const focus = V(0, H, 0), O = V(0, 0, 0), a = V(0, 0, 0), k = V(0, 0, 0), x = V(0, 0, 0), y = V(0, 0, 0), z = V(0, 0, 0), r = V(0, 0, 0), hx = V(1, 0, 0), hy = V(0, 1, 0), hz = V(0, 0, 1), hc = V(0, 0, 0);
  // Where a foreleg can meet its feeler without touching what it carries: a direction from the feeler's foot, and how far along.
  const wipe = { yaw: 0, pitch: 0, ends: [0.3, 0.8], on: false };
  search: for (const pitch of [-0.35, -0.6, -0.15, -0.85]) for (const yaw of [0.75, 1, 0.5, 1.25]) for (const [from, to] of [[0.32, 0.85], [0.45, 0.95], [0.3, 0.6], [0.55, 0.95]]) {
    const fits = [from, (from + to) / 2, to].every((t) => {
      const l = t * Math.min(feel, 0.75), q = plans[1];
      a.set(stalk.x + Math.cos(yaw) * Math.cos(pitch) * l, stalk.y + Math.sin(pitch) * l, stalk.z + Math.sin(yaw) * Math.cos(pitch) * l);
      const dx = a.x - q.hip.x, dz = a.z - q.hip.z, d = Math.hypot(dx, dz);
      if (dz < 0.02 || a.y < -stand + 0.05) return false;
      a.x -= dx / d * tarsus * 0.72; a.z -= dz / d * tarsus * 0.72; a.y += tarsus * 0.6;
      return roomAt(roof, q, 1, a, thick, headAt, hd * 1.7) > 0;
    });
    if (fits) { Object.assign(wipe, { yaw, pitch, ends: [from, to], on: true }); break search; }
  }
  const next = () => {
    const n = ++turns, u = s.u('mood', n);
    if (mood === 'fright') { mood = u < 0.55 ? 'flee' : 'stay'; left = mood === 'flee' ? 2.6 : lerp(2, 4, s.u('moodL', n)); }
    else if (mood === 'go' || mood === 'flee') { mood = wipe.on && u < 0.36 ? 'groom' : 'stay'; left = mood === 'groom' ? lerp(3.6, 5.5, s.u('moodL', n)) : lerp(1.6, 5, s.u('moodL', n)); pausing = u > 0.6 ? lerp(0.6, 1.5, s.u('pausing', n)) : 0; }
    else { mood = 'go'; left = lerp(6, 13, s.u('moodL', n)); }
    if (mood === 'go' || mood === 'flee') {
      // The next place lies mostly along the line it was first seen on, so that it shows its flank more than its back.
      const w = s.u('goal', n) * TAU, u0 = Math.cos(w) * roam * 1.75, v0 = Math.sin(w) * roam * 0.8;
      gx = Math.cos(yaw0) * u0 - Math.sin(yaw0) * v0; gz = Math.sin(yaw0) * u0 + Math.cos(yaw0) * v0;
    }
    if (mood === 'groom') { will.busy = s.u('hand', n) < 0.5 ? 0 : 1; sweepT = 0; }
  };
  const wrap = (q: number) => q - TAU * Math.round(q / TAU), soft = (now: number, want: number, dt: number, tau: number) => now + (want - now) * (1 - Math.exp(-dt / tau));

  // From the last foot, or the end of what it carries, to the first.
  const toes = plans.map((q) => q.hip.x + Math.sin(q.az) * (q.out + tarsus)), fore = Math.max(len * 0.5 + hd, ...toes), aft = Math.min(-len * 0.6, ...toes);
  const subject = { at: V(0, 0, 0), ahead: V(1, 0, 0), wide: Math.max(fore - aft, 2 * Math.max(...plans.map((q) => Math.cos(q.az) * (q.out + tarsus)))), tall: H * 1.4 + raise + (kind === 'flower' ? len * 0.25 : 0) };
  return {
    draw, subject,
    gauge: walk.gauge,
    // Every place it may make for (`next`), and the reach of its feet, or of its tail, around it.
    way: { points: Array.from({ length: 9 }, (_, i) => { const w = i * TAU / 8, e = +(i < 8), u = e * Math.cos(w) * roam * 1.75, v = e * Math.sin(w) * roam * 0.8; return V(Math.cos(yaw0) * u - Math.sin(yaw0) * v, 0, Math.sin(yaw0) * u + Math.cos(yaw0) * v); }), wide: Math.max(walk.reach(), len * 0.52 + walk.pivot), feel: headAt.x - walk.pivot + feel * 0.95 },
    animate(time, dt) {
      const t0 = sway.tap.value.x;
      if (t0 < age - 0.05 && t0 < 0.5) { mood = 'fright'; left = lerp(1.5, 3, s.u('fright', turns)); turns++; }
      age = t0;
      if (dt > 0 && (left -= dt) < 0) next();
      const moving = mood === 'go' || mood === 'flee', ox = walk.px + Math.cos(walk.yaw) * walk.pivot, oz = walk.pz + Math.sin(walk.yaw) * walk.pivot, dx = gx - ox, dz = gz - oz, far = Math.hypot(dx, dz);
      if (moving && far < 0.06 && left > 0.4) left = 0.4;
      // It walks to the place it has in mind, turning first when that is behind it, with small doubts on the way.
      const off = moving && far > 0.05 ? wrap(Math.atan2(dz, dx) - walk.yaw) : 0, doubt = ease(-0.86, -0.6, Math.sin(time * 0.83 + salt) * 0.6 + Math.sin(time * 1.9 + salt * 2.1) * 0.4);
      // At the edge of its patch it turns where it stands: it never walks out of the picture.
      const pc = Math.cos(yaw0), ps = Math.sin(yaw0), pu = (pc * ox + ps * oz) / (roam * 1.75), pv = (pc * oz - ps * ox) / (roam * 0.8), hu = Math.cos(walk.yaw - yaw0) / 1.75, hv = Math.sin(walk.yaw - yaw0) / 0.8;
      const edge = pu * hu + pv * hv > 0 ? ease(1.2, 0.75, Math.hypot(pu, pv)) : 1;
      will.ahead = moving ? top * (mood === 'flee' ? 1.9 : 1) * ease(1.35, 0.35, Math.abs(off)) * ease(0, 0.12, far) * doubt * edge : 0;
      will.turn = moving ? Math.max(-1, Math.min(1, off * 1.6)) * (night ? 0.3 : 0.42) * (mood === 'flee' ? 1.5 : 1) * doubt : 0;
      const fright = mood === 'fright' ? 1 : 0;
      if (mood === 'stay' && pausing > 0) pausing -= dt;
      will.hold = soft(will.hold, fright || (mood === 'stay' && pausing > 0 ? 1 : 0), dt, fright ? 0.03 : 0.16);
      if (will.hold < 0.002) will.hold = 0;
      will.crouch = soft(will.crouch, fright, dt, fright ? 0.09 : 0.7);
      if (mood !== 'groom') will.busy = -1;
      const hand = will.busy;
      groomed = soft(groomed, hand >= 0 ? 1 : 0, dt, 0.3);
      if (hand >= 0) wiper = hand;
      // The feelers quicken on the way: their phase is gathered, so a change of mind never makes them skip.
      stirred = soft(stirred, +moving, dt, 0.2); feeling += dt * lerp(1.05, 1.5, stirred); tasting += dt * (3.1 + 1.6 * calm);
      if (hand >= 0) {
        // Out along the feeler, slowly, and quickly back to its foot.
        sweepT += dt / 1.6;
        const q = sweepT % 1, l = lerp(wipe.ends[0], wipe.ends[1], q < 0.58 ? ease(0, 0.58, q) : 1 - ease(0.58, 1, q)) * Math.min(feel, 0.75), side = hand ? 1 : -1;
        will.busyAt.set(stalk.x + Math.cos(wipe.yaw) * Math.cos(wipe.pitch) * l, stalk.y + Math.sin(wipe.pitch) * l, side * (stalk.z + Math.sin(wipe.yaw) * Math.cos(wipe.pitch) * l));
      }
      // At rest it rocks, in gusts, as a leaf would: more just after a fright, not at all during it.
      calm = soft(calm, fright ? 0 : moving ? 0.22 : mood === 'groom' ? 0.15 : 1, dt, fright ? 0.05 : 0.9);
      const gust = 0.35 + 0.65 * ease(-0.2, 0.9, Math.sin(time * 0.41 + salt) + 0.5 * Math.sin(time * 0.97 + salt * 1.7)), rock = rocky * calm * gust * (Math.sin(time * 2.3 + 0.8 * Math.sin(time * 0.6)) * 0.8 + 0.2 * Math.sin(time * 3.7));
      walk.move(dt, will, rock * 0.05 * H, 0.012 * H * Math.sin(time * 1.3) * calm, -rock * 0.07);
      const { at, X, Y, Z } = walk;
      walk.bones();
      // The spine: stiff as far as the last legs, then it follows late into a turn, and lifts and sinks a little.
      bendL = soft(bendL, Math.max(-1, Math.min(1, walk.spin * 1.6)), dt, 0.45); bendU = soft(bendU, Math.max(-1, Math.min(1, walk.speed * 3)), dt, 0.5);
      for (let j = 0; j <= SPINE; j++) {
        const t = j / SPINE, loose = clamp01((t - 0.45) / 0.55) ** 2;
        const sag = loose * len * (0.012 * Math.sin(time * 0.9 + t * 2.4) + 0.006 * bendU), bend = loose * len * (0.012 * Math.sin(time * 0.6 - t * 2) - 0.05 * bendL + 0.02 * rock);
        a.copy(at).addScaledVector(X, xAt(t)).addScaledVector(Y, sag).addScaledVector(Z, bend);
        bone(NECK + j, a, X, Y, Z, r.set(xAt(t), 0, 0));
      }
      // The head turns before the body does.
      const search = Math.sin(time * 0.71 + salt * 3) * 0.6 + Math.sin(time * 1.37 + salt) * 0.4;
      lookYaw = soft(lookYaw, fright ? 0 : hand >= 0 ? (hand ? 0.08 : -0.08) : Math.max(-0.3, Math.min(0.3, off * 0.5 + 0.16 * search * (moving ? 0.5 : 1))), dt, fright ? 0.05 : 0.22);
      lookPitch = soft(lookPitch, fright ? -0.12 : hand >= 0 ? -0.2 : 0.07 * Math.sin(time * 0.93 + salt), dt, 0.2);
      hx.copy(X).multiplyScalar(Math.cos(lookYaw) * Math.cos(lookPitch)).addScaledVector(Z, Math.sin(lookYaw) * Math.cos(lookPitch)).addScaledVector(Y, Math.sin(lookPitch));
      hz.crossVectors(hx, Y).normalize(); hy.crossVectors(hz, hx);
      hc.copy(at).addScaledVector(X, len * 0.5).addScaledVector(Y, headAt.y);
      bone(HEAD, hc, hx, hy, hz, r.set(len * 0.5, headAt.y, 0));
      const onHead = (p: Vector3, side: number, out: Vector3) => out.copy(hc).addScaledVector(hx, p.x - len * 0.5).addScaledVector(hy, p.y - headAt.y).addScaledVector(hz, p.z * side);
      for (const e of [0, 1]) {
        const side = e ? 1 : -1;
        // Palps: they taste, a little faster when it stands.
        const q = Math.sin(tasting + e * 1.9 + salt) * 0.5 + Math.sin(time * 1.3 + e) * 0.5, stir = 1 - fright;
        x.copy(hx).multiplyScalar(0.6).addScaledVector(hy, -0.74 + 0.2 * q * stir).addScaledVector(hz, side * (0.1 + 0.06 * q * stir)).normalize();
        z.crossVectors(x, hy).normalize(); y.crossVectors(z, x);
        bone(palpBase + e, onHead(k.set(headAt.x + hd * 0.56, headAt.y - hd * 0.82, hd * 0.34), side, a), x, y, z, O);
        // Feelers: each explores in its own time, down to the ground and along it, and folds back when frightened.
        const base = feelBase + e * (FEELER + 1), w = feeling + e * 2.4 + salt, wiped = wiper === e ? groomed : 0, link = feel / FEELER;
        const room = Math.PI / 2 - walk.bearing(e) - 0.2;
        let yaw = side * Math.min(Math.max(0.12, room), 0.42 + 0.24 * Math.sin(w * 0.7)), pitch = 0.3 + 0.38 * Math.sin(w) - 0.1 * stirred, curl = -0.17;
        yaw = lerp(yaw, side * 0.2, will.crouch); pitch = lerp(pitch, 0.12, will.crouch);
        yaw = lerp(yaw, side * wipe.yaw - lookYaw, wiped); pitch = lerp(pitch, wipe.pitch, wiped); curl *= 1 - wiped;
        onHead(stalk, side, a);
        for (let j = 0; j <= FEELER; j++) {
          x.copy(hx).multiplyScalar(Math.cos(yaw) * Math.cos(pitch)).addScaledVector(hz, Math.sin(yaw) * Math.cos(pitch)).addScaledVector(hy, Math.sin(pitch)).normalize();
          // Where the next joint would go into the ground, a log or a stone, it climbs along it instead.
          const o = e * (FEELER + 1) + j, there = Math.max(groundAt(a.x + x.x * link, a.z + x.z * link), groundAt(a.x + x.x * link * 1.5, a.z + x.z * link * 1.5));
          felt[o] = Number.isNaN(felt[o]) ? there : soft(felt[o], there, dt, there > felt[o] ? 0.035 : 0.12);
          const floor = felt[o] + thin - a.y;
          if (x.y * link < floor) {
            const up = Math.max(-0.95, Math.min(0.95, floor / link)), flat = Math.sqrt(1 - up * up) / Math.max(1e-4, Math.hypot(x.x, x.z));
            x.set(x.x * flat, up, x.z * flat); pitch = Math.max(pitch, Math.asin(up));
          }
          z.crossVectors(x, UP).normalize(); y.crossVectors(z, x);
          bone(base + j, a, x, y, z, r.set(link * j, 0, 0));
          a.addScaledVector(x, link);
          yaw += (1 - wiped) * side * (0.05 + 0.07 * Math.sin(w * 1.3 - j)); pitch += curl + (1 - wiped) * 0.1 * Math.sin(w * 1.6 - j * 0.8);
          // Where it meets the ground it bends along it.
          const over = a.y - groundAt(a.x, a.z), touch = ease(0.09, 0.012, over);
          if (touch > 0 && pitch < 0.1) pitch = lerp(pitch, 0.1, touch);
        }
      }
      focus.copy(at).addScaledVector(X, len * 0.3);
      subject.at.copy(at).addScaledVector(X, (fore + aft) / 2); subject.at.y += subject.tall / 2 - stand; subject.ahead.copy(X);
    },
    skin: leaf, inner: vein, focus, place,
    carpet: { shoots: 5000, height: 0.032, setae: 8 },
    view: V(0.25 * s.s('viewX'), s.range('view', 0.12, 0.5), 1),
  };
};
