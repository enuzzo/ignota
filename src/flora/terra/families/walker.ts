import { walkerCount } from '../../../genome/landCounts';
import { Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { bone, knee, tempo } from '../bones';
import { blade, clamp01, ease, lerp, stone, TAU, V, wob } from '../props';
import type { Builder } from '../specimen';
import { UP, type Weave } from '../weave';

/**
 * Phyllobata: between animal and plant. A leaf, a twig, a clod of moss or a flower that gets up
 * on six or eight long jointed legs. Feet are planted; a leg steps only when the body has left
 * it behind and its neighbours are standing, so the walk is never in time with anything. Between
 * steps it rocks, as leaf insects do, to pass for something moved by the wind.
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
const FEELER = 5, SPINE = 6;

export const walker: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 12 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const leaf = c(L.leaf), vein = c(L.vein), edge = c(L.edge), leg = c(L.leg).multiplyScalar(0.62), joint = vein.clone().multiplyScalar(0.6);
  const { kind, legs } = walkerCount(s);
  const len = { leaf: 1.05, twig: 1.45, moss: 0.86, flower: 0.72, seed: 0.42 }[kind] * lerp(0.85, 1.2, P.size), wide = { leaf: s.range('wide', 0.26, 0.42), twig: 0.035, moss: 0.2, flower: 0.16, seed: 0.42 }[kind] * len;
  const H = lerp(0.32, 0.6, P.tall) * (kind === 'seed' ? 1.15 : kind === 'twig' ? 0.7 : 1), reach = H * s.range('reach', 0.75, 1.15);
  const A = Math.hypot(H, reach) * 0.72, Bn = Math.hypot(H, reach) * 0.9, thin = lerp(0.012, 0.02, P.size), thigh = s.range('thigh', 1.2, 2.6), leafy = s.chance('leafyLegs', kind === 'leaf' ? 0.8 : 0.25);
  const xAt = (t: number) => len * (0.5 - t), B = SPINE - 0.001, legBase = SPINE + 1, feelBase = legBase + legs * 2, feel = len * s.range('feel', 0.45, 1.3) + 0.15;
  const homes = Array.from({ length: legs }, (_, i) => {
    const row = Math.floor(i / 2), rows = legs / 2, side = i % 2 ? 1 : -1, t = kind === 'seed' ? 0.3 + 0.4 * row / (rows - 1) : 0.16 + 0.42 * row / (rows - 1), fan = lerp(0.95, -0.95, row / (rows - 1));
    return { side, hip: V(xAt(t), -0.02 * len, side * Math.min(wide * 0.35, 0.05)), foot: V(xAt(t) + Math.sin(fan) * reach, 0, side * Math.cos(fan) * reach * s.range('rf', 0.9, 1.1, i)) };
  });

  const draw = (w: Weave, pose: number) => {
    w.framed = false;
    const p = V(0, 0, 0), eaten = s.chance('eaten', 0.6);
    const inBody = (o: Vector3) => clamp01(0.5 - o.x / len) * B;
    w.set({ colour: leaf, layer: 'vein', repeat: len * 0.5, grain: 1, gloss: 0.4, fuzz: 0.15, thick: 0.012, worn: 0, glow: 0, swell: 0, sway: 0, breath: 0.5, shy: 1, pace: 0.9, phase: 0, bone: 0 });
    // The trunk under the disguise.
    const trunk = (r: number, tone = leg) => { w.set({ colour: tone, layer: 'bark', repeat: 0.2, grain: 0.9, gloss: 0.3, thick: 0.04, worn: 0 }); w.tube([V(len * 0.5, 0, 0), V(len * 0.15, 0.012, 0), V(-len * 0.2, 0, 0), V(-len * 0.5, 0.01, 0)], (t) => r * (0.7 + 0.5 * Math.sin(Math.PI * clamp01(0.1 + 0.8 * t))) * (1 + 0.22 * Math.exp(-(((t - 0.09) * 30) ** 2)) - 0.2 * Math.exp(-(((t - 0.17) * 30) ** 2))), { rows: 60, radial: 14, lump: (u, t) => (kind === 'twig' ? 0.16 * wob(u * 7, t * 30, 3) + 0.25 * Math.exp(-((((t * 6) % 1) - 0.5) ** 2) * 60) : 0), dye: (ink, _u, _v, o) => { ink.bone = inBody(o); } }); };
    if (kind === 'leaf') {
      trunk(0.038);
      const lobes = s.pick('lobes', [0, 5, 9]), tail = s.range('tail', 0.02, 0.35);
      w.set({ colour: leaf, layer: 'vein', repeat: len * 0.42, grain: 1.5, gloss: 0.4, thick: 0.009, worn: eaten ? 0.5 : 0 });
      const pts = [V(len * 0.47, 0.03, 0), V(len * 0.15, 0.065, 0), V(-len * 0.25, 0.05 + 0.03 * pose, 0), V(-len * (0.5 + tail), 0.0 + 0.1 * pose, 0)];
      blade(w, pts, UP, (t) => wide * Math.sin(Math.PI * clamp01(0.03 + 0.95 * t ** 0.85)) ** 0.75 * (1 - 0.4 * ease(0.72, 1, t)) + 0.002, { columns: 34, rows: 90, cup: () => -0.1 + 0.7 * pose, ruffle: 0.16, waves: 11, salt: 3, margin: (e, t) => 1 - Math.abs(e) * (lobes ? 0.3 * (0.5 - 0.5 * Math.cos(t * TAU * lobes)) : 0.06 * ((t * 24) % 1)), dye: (ink, u, v, o) => {
        const x = Math.abs(u * 2 - 1), rib = Math.exp(-((x * 17) ** 2)), side = ease(0.9, 0.99, Math.sin((v - x * 0.17) * 66) * 0.5 + 0.5);
        ink.bone = inBody(o); ink.colour.multiplyScalar(0.62 + 0.3 * Math.sin((v - x * 0.17) * 66 - 1.2) - 0.18 * x).lerp(vein, 0.6 * Math.max(rib, side * 0.75)).lerp(edge, 0.85 * ease(0.8, 1, x) * (0.5 + 0.5 * Math.sin(v * 40)) + 0.6 * ease(0.2, 0.5, wob(u * 8, v * 11, 6)) * s.u('blotch')); ink.thick = lerp(0.014, 0.004, x);
      } });
    } else if (kind === 'twig') {
      trunk(wide, leg.clone().lerp(leaf, 0.25));
      for (let i = 0; i < 9; i++) { const t = 0.12 + 0.82 * i / 9, a = i * 2.4, d = V(-0.5, Math.abs(Math.cos(a)), Math.sin(a)).normalize(), at = V(xAt(t), 0.02, 0), l = len * s.range('tl', 0.08, 0.2, i); w.set({ bone: t * B, colour: i % 3 ? leaf : edge, layer: 'vein', repeat: 0.12, grain: 0.9, gloss: 0.4, thick: 0.006, worn: i % 4 === 1 ? 0.5 : 0 }); blade(w, [at, at.clone().addScaledVector(d, l * 0.5).add(V(0, l * 0.1, 0)), at.clone().addScaledVector(d, l).add(V(0, -l * (0.1 - 0.4 * pose), 0))], UP, (v) => l * 0.27 * Math.sin(Math.PI * clamp01(0.05 + 0.92 * v)), { columns: 7, rows: 14, cup: () => 0.3, ruffle: 0.1, salt: i }); }
      for (let i = 0; i < 7; i++) { const t = s.u('knot', i); w.set({ bone: t * B, colour: vein, layer: 'thallus', repeat: 0.1, grain: 1, gloss: 0.1, worn: 0 }); w.ball(V(xAt(t), wide * 0.6, wide * 0.7 * s.s('kz', i)), wide * s.range('kr', 0.4, 0.8, i), { detail: 7, long: 0.5 }); }
    } else if (kind === 'moss') {
      // A clod: bark below, cushions of moss and cups of lichen on its back.
      w.set({ colour: leg, layer: 'bark', repeat: 0.25, grain: 1.1, gloss: 0.2, thick: 0.1 });
      w.tube([V(len * 0.5, 0, 0), V(len * 0.2, 0.03, 0), V(-len * 0.2, 0.03, 0), V(-len * 0.5, 0, 0)], (t) => wide * (0.35 + 0.75 * Math.sin(Math.PI * clamp01(0.06 + 0.86 * t))) * Math.sqrt(clamp01((1.01 - t) * 9)), { rows: 60, radial: 30, up: UP, flat: 0.75, lump: (u, t) => 0.13 * wob(u * 9, t * 16, 2), dye: (ink, _u, _v, o) => { ink.bone = inBody(o); } });
      for (let i = 0; i < 1500; i++) { const t = 0.12 + 0.8 * s.u('mt', i), a = 1.25 * s.s('ma', i), cl = wob(t * 14, a * 3, 5); if (cl < -0.05) continue; const r = wide * (0.35 + 0.75 * Math.sin(Math.PI * clamp01(0.06 + 0.86 * t))) * 0.98; p.set(xAt(t), 0.03 + Math.cos(a) * r * 0.75, Math.sin(a) * r); w.set({ bone: t * B, colour: leaf.clone().lerp(vein, s.u('mc', i)), layer: 'wax', grain: 0, gloss: 0.3, fuzz: 0.5, thick: 0.003, sway: 0.002, phase: i }); w.hair(p, V(0.35 * s.s('mx', i), 1, Math.sin(a) + 0.3 * s.s('mz', i)), len * s.range('ml', 0.035, 0.085, i) * (0.7 + cl), 0.0042, V(0, -0.006, 0), 2); }
      for (let i = 0; i < 9; i++) { const t = 0.2 + 0.65 * s.u('ct', i), a = 0.9 * s.s('ca', i), r = wide * 0.8, z = len * s.range('cz', 0.03, 0.065, i); p.set(xAt(t), 0.03 + Math.cos(a) * r * 0.75, Math.sin(a) * r); w.set({ bone: t * B, colour: vein, layer: 'thallus', repeat: 0.1, grain: 0.9, gloss: 0.2, fuzz: 0.2, sway: 0 }); w.turn(p, V(0, 1, Math.sin(a) * 0.6), [[z * 0.25, 0], [z * 0.2, z * 1.1], [z * 0.75, z * 2], [z * 0.85, z * 2.1], [z * 0.5, z * 1.8], [0.001, z * 1.6]], { rows: 16, radial: 14, dye: (ink, _u, v) => { ink.colour.lerp(edge, ease(0.7, 0.78, v)); } }); }
    } else if (kind === 'flower') {
      trunk(0.03, leaf);
      const whorls = s.int('whorls', 2, 4), per = s.int('per', 5, 9), broad = s.range('broad', 0.15, 0.42), blown = s.range('blown', 0.1, 0.75), petal = s.pick('petal', [leaf, vein, edge]), throat = petal === edge ? vein : edge;
      for (let k = 0; k < whorls; k++) for (let i = 0; i < per; i++) {
        const a = (i + k * 0.5) / per * TAU, d = V(-blown - 0.25 * k + 0.25 * pose, Math.cos(a), Math.sin(a) * 1.15).normalize(), at = V(-len * (0.02 + 0.13 * k), 0.02, 0), l = len * (0.52 - 0.07 * k) * s.range('pl', 0.85, 1.1, i + k * 9);
        if (Math.cos(a) < -0.72) continue;
        w.set({ bone: inBody(at), colour: petal, layer: 'vein', repeat: 0.24, grain: 0.7, gloss: 0.35, fuzz: 0.25, thick: 0.007, worn: s.chance('petalHole', 0.12, i + k * 9) ? 0.5 : 0, phase: i * 0.4 });
        blade(w, [at, at.clone().addScaledVector(d, l * 0.5).add(V(l * 0.12, 0, 0)), at.clone().addScaledVector(d, l).add(V(-l * 0.18, 0, 0))], V(1, 0.2, 0), (v) => l * broad * Math.sin(Math.PI * clamp01(0.06 + 0.82 * v)) ** 0.8, { columns: 12, rows: 20, cup: () => 0.3 + 0.4 * pose, ruffle: 0.14, salt: i + k * 7, dye: (ink, u, v) => { ink.colour.lerp(throat, 0.8 * ease(0.45, 0, v) + 0.45 * ease(0.8, 1, v)).lerp(leaf, 0.4 * Math.exp(-(((u - 0.5) * 12) ** 2))); } });
      }
      for (let i = 0; i < 16; i++) { const a = i * 2.4, d = V(0.9, 0.55 * Math.cos(a) + 0.3, 0.55 * Math.sin(a)).normalize(), at = V(len * 0.02, 0.03, 0), l = len * s.range('st', 0.2, 0.34, i); w.set({ bone: inBody(at), colour: vein, layer: 'wax', grain: 0, gloss: 0.5, thick: 0.004, worn: 0 }); w.hair(at, d, l, 0.005, V(0, 0.02, 0)); w.set({ colour: edge }); w.ball(at.clone().addScaledVector(d, l).add(V(0, 0.02, 0)), 0.011, { detail: 4 }); }
    } else {
      // A winged seed: a ribbed bead under papery wings, like a harvestman from a maple.
      w.set({ colour: edge, layer: 'skin', repeat: 0.2, grain: 0.9, gloss: 0.6, thick: 0.05 });
      w.tube([V(len * 0.5, 0, 0), V(0, 0.02, 0), V(-len * 0.5, 0, 0)], (t) => wide * 0.95 * Math.sin(Math.PI * clamp01(0.03 + 0.94 * t)) ** 0.6, { rows: 44, radial: 40, up: UP, flat: 0.8, lump: (u) => 0.07 * Math.cos(u * TAU * 10), dye: (ink, u, _v, o) => { ink.bone = inBody(o); ink.colour.lerp(leaf, 0.75 * ease(0, 0.8, Math.cos(u * TAU * 10))); } });
      for (const e of [-1, 1]) { const at = V(-len * 0.1, wide * 0.6, e * wide * 0.3), l = len * s.range('wing', 1.7, 2.6); w.set({ bone: inBody(at), colour: vein, layer: 'paper', repeat: 0.3, grain: 0.9, gloss: 0.55, thick: 0.003, breath: 0.9, worn: eaten ? 0.48 : 0 }); blade(w, [at, at.clone().add(V(-l * 0.35, l * (0.22 - 0.1 * pose), e * l * (0.3 - 0.18 * pose))), at.clone().add(V(-l * 0.9, l * (0.32 - 0.24 * pose), e * l * (0.5 - 0.38 * pose)))], UP, (v) => l * 0.17 * Math.sin(Math.PI * clamp01(0.1 + 0.8 * v ** 1.3)) ** 0.7, { columns: 14, rows: 36, cup: () => 0.2, ruffle: 0.1, salt: e, dye: (ink, u, v) => { const ribs = ease(0.75, 0.97, Math.sin((u * 1.4 + v * 0.5) * 46) * 0.5 + 0.5); ink.colour.lerp(edge, 0.6 * ribs + 0.7 * ease(0.16, 0.02, u)); } }); }
      w.set({ breath: 0.5 });
    }
    // Head: small, with dark eyes and jaws.
    w.set({ bone: 0, worn: 0, colour: leg.clone().lerp(leaf, 0.4), layer: 'skin', repeat: 0.1, grain: 0.7, gloss: 0.5, fuzz: 0.2, thick: 0.02, phase: 0, sway: 0 });
    const hd = 0.034 * lerp(0.9, 1.4, P.size), hc = V(len * 0.5 + hd * 0.7, 0.012, 0);
    w.ball(hc, hd, { detail: 12, axis: V(1, -0.35, 0), long: 1.35 });
    for (const e of [-1, 1]) {
      w.set({ colour: oklch(0.18, 0.03, 60), gloss: 1, layer: 'wax', grain: 0 }); w.ball(hc.clone().add(V(hd * 0.35, hd * 0.45, e * hd * 0.8)), hd * 0.36, { detail: 8 });
      w.set({ colour: edge, gloss: 0.6 }); w.hair(hc.clone().add(V(hd * 0.9, -hd * 0.6, e * hd * 0.3)), V(0.7, -0.6, e * 0.1), hd * 0.8, hd * 0.16, V(0, 0, -e * hd * 0.25));
    }
    // Legs: thigh and shin, each woven along x from its joint.
    for (let i = 0; i < legs; i++) {
      w.tally++;
      const b = legBase + i * 2;
      w.set({ bone: b, colour: leg, layer: 'skin', repeat: 0.12, grain: 0.7, gloss: 0.5, fuzz: 0.25, thick: 0.012, shy: 0 });
      w.tube([V(-0.01, 0, 0), V(A * 0.5, 0, 0), V(A, 0, 0)], (t) => thin * (0.75 + (thigh - 0.75) * Math.exp(-(((t - 0.35) * 3.2) ** 2)) + 0.6 * ease(0.93, 1, t)), { rows: 30, radial: 9, dye: (ink, _u, v) => { ink.colour.lerp(joint, 0.75 * ease(0.55, 0.85, Math.sin(v * 19) * 0.5 + 0.5)); } });
      if (leafy) { w.set({ colour: leaf, layer: 'vein', repeat: 0.14, thick: 0.005 }); blade(w, [V(A * 0.15, thin, 0), V(A * 0.5, thin * 1.5, 0), V(A * 0.92, thin, 0)], V(0, 0, 1), (t) => A * 0.11 * Math.sin(Math.PI * clamp01(t)) ** 0.6 * (1 - 0.35 * ((t * 5) % 1)) + 0.0005, { columns: 6, rows: 26, dye: (ink, u) => { ink.colour.lerp(edge, 0.6 * Math.abs(u * 2 - 1)); } }); }
      for (let q = 0; q < 9; q++) { w.set({ colour: edge, layer: 'wax', grain: 0, gloss: 0.6, thick: 0.004 }); w.hair(V(A * (0.15 + 0.09 * q), thin * 0.6, 0), V(0.5, 1, q % 2 ? 0.7 : -0.7), thin * 2.6, thin * 0.2, undefined, 2); }
      w.set({ bone: b + 1, colour: leg, layer: 'skin', grain: 0.7, thick: 0.01 });
      w.tube([V(0, 0, 0), V(Bn * 0.5, Bn * 0.02, 0), V(Bn, 0, 0)], (t) => thin * lerp(0.95, 0.42, t) * (1 + 0.5 * ease(0.04, 0, t)), { rows: 26, radial: 8, dye: (ink, _u, v) => { ink.colour.lerp(joint, 0.75 * ease(0.55, 0.85, Math.sin(v * 24) * 0.5 + 0.5)).lerp(edge, ease(0.85, 1, v)); } });
      for (let q = 0; q < 12; q++) { w.set({ colour: edge, layer: 'wax', grain: 0 }); w.hair(V(Bn * (0.1 + 0.07 * q), 0, 0), V(0.6, q % 2 ? 1 : -1, q % 3 - 1), thin * 1.7, thin * 0.14, undefined, 2); }
      for (const e of [-1, 1]) { w.set({ colour: edge, gloss: 0.9 }); w.hair(V(Bn, 0, 0), V(0.4, 0.3 * e, e), thin * 2, thin * 0.32, V(thin * 0.8, 0, -e * thin * 0.5), 3); }
    }
    for (const e of [0, 1]) {
      const base = feelBase + e * (FEELER + 1);
      w.set({ colour: leg, layer: 'wax', repeat: 0.1, grain: 0.3, gloss: 0.5, thick: 0.004, shy: 0 });
      w.tube([V(0, 0, 0), V(feel * 0.5, 0, 0), V(feel, 0, 0)], (t) => thin * 0.55 * (1.05 - 0.75 * t) * (1 + 0.25 * Math.sin(t * 160)), { rows: 80, radial: 5, dye: (ink, _u, v) => { ink.bone = base + v * (FEELER - 0.001); ink.colour.lerp(joint, 0.6 * ease(0.4, 0.9, Math.sin(v * 24) * 0.5 + 0.5)); } });
    }
    w.set({ bone: -1, breath: 0, shy: 0 });
    for (let i = 0; i < 8; i++) { const a = i * 2.4, r = lerp(0.3, 1.5, s.u('sr', i)), z = s.range('sz', 0.05, 0.16, i); w.set({ colour: s.pick('rc', [oklch(0.5, 0.02, 250), oklch(0.55, 0.03, 70), oklch(0.42, 0.04, 140)], i), layer: 'stone', repeat: 0.3, grain: 0.9, gloss: 0.3, fuzz: 0, thick: 0.2 }); stone(w, V(Math.cos(a) * r, 0, Math.sin(a) * r), V(z, z * 0.5, z * 0.8), i * 2.7, 14); }
    const rx = Math.max(len * 0.5 + 0.26, reach * 1.05);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; w.outline.push(V(Math.cos(a) * rx, 0, Math.sin(a) * rx), V(Math.cos(a) * rx * 0.8, H * 1.4 + (kind === 'flower' ? len * 0.25 : 0), Math.sin(a) * rx * 0.8)); }
  };

  // Life: the body wanders, the feet follow.
  const salt = s.u('salt') * 20, focus = V(0, H, 0), roam = s.range('roam', 0.14, 0.24), rocky = s.range('rock', 0.4, 1), yaw0 = s.range('heading', -0.9, 0.9) + s.pick('facing', [0, Math.PI]);
  let walk = salt, going = 1;
  const at = V(0, 0, 0), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), O = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), k = V(0, 0, 0), x = V(0, 0, 0), y = V(0, 0, 0), z = V(0, 0, 0), r = V(0, 0, 0), out = V(0, 0, 0);
  const stand = (time: number) => {
    const yaw = yaw0 + 0.55 * Math.sin(walk * 0.41) + 0.25 * Math.sin(walk * 0.93 + 1), rock = rocky * (0.35 + 0.65 * (1 - going)) * Math.sin(time * 1.9) * (0.6 + 0.4 * Math.sin(time * 0.37));
    at.set(roam * (Math.sin(walk * 0.53) + 0.4 * Math.sin(walk * 1.13 + 2)), H + 0.02 * H * Math.sin(time * 1.1) - 0.05 * H * Math.abs(rock), roam * (Math.cos(walk * 0.47) + 0.4 * Math.sin(walk * 0.89)));
    X.set(Math.cos(yaw), 0.05 * Math.sin(time * 0.7 + 1), Math.sin(yaw)).normalize(); Z.crossVectors(X, UP).normalize();
    at.addScaledVector(Z, rock * 0.07 * H);
    Y.copy(UP).addScaledVector(Z, -rock * 0.16).normalize(); Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X);
  };
  const home = (i: number, to: Vector3) => { const f = homes[i].foot; return to.set(at.x, 0, at.z).addScaledVector(r.copy(X).setY(0).normalize(), f.x).addScaledVector(b.crossVectors(r, UP), f.z); };
  stand(0);
  const feet = homes.map((_, i) => ({ now: home(i, V(0, 0, 0)).clone(), from: V(0, 0, 0), to: V(0, 0, 0), step: 1 }));
  return {
    draw,
    animate(time, dt) {
      going += (tempo(time, salt, 0.42) - going) * Math.min(1, dt * 3);
      walk += dt * going * 0.8;
      const px = at.x, pz = at.z;
      stand(time);
      const vx = dt > 0 ? (at.x - px) / dt : 0, vz = dt > 0 ? (at.z - pz) / dt : 0;
      // The leg farthest from where it should stand goes first, if both its neighbours stand.
      const order = feet.map((f, i) => ({ i, d: f.step < 1 ? 0 : home(i, a).distanceTo(f.now) })).sort((m, n) => n.d - m.d);
      for (const { i, d } of order) {
        if (d < reach * 0.16) break;
        if ([i - 2, i + 2, i ^ 1].some((j) => feet[j] && feet[j].step < 1)) continue;
        const f = feet[i]; f.step = 0; f.from.copy(f.now); home(i, f.to); f.to.x += vx * 0.45; f.to.z += vz * 0.45;
      }
      for (let i = 0; i < legs; i++) {
        const f = feet[i], h = homes[i];
        if (f.step < 1) { f.step = Math.min(1, f.step + dt / 0.55); const q = ease(0, 1, f.step); f.now.copy(f.from).lerp(f.to, q); f.now.y = Math.sin(Math.PI * q) * H * 0.22; }
        a.copy(at).addScaledVector(X, h.hip.x).addScaledVector(Y, h.hip.y).addScaledVector(Z, h.hip.z);
        out.subVectors(f.now, a).setY(0).normalize().multiplyScalar(kind === 'leaf' ? 2.2 : 0.35).add(UP);
        knee(a, f.now, A, Bn, out, k);
        x.subVectors(k, a).normalize(); z.crossVectors(x, UP).normalize(); y.crossVectors(z, x);
        bone(legBase + i * 2, a, x, y, z, O);
        x.subVectors(f.now, k).normalize(); z.crossVectors(x, UP).normalize(); y.crossVectors(z, x);
        bone(legBase + i * 2 + 1, k, x, y, z, O);
      }
      // The body bends a little: the tail follows the head, and lifts in the wind.
      for (let j = 0; j <= SPINE; j++) {
        const t = j / SPINE, sag = 0.035 * len * Math.sin(time * 0.9 + t * 2.4) * t, bend = 0.05 * len * Math.sin(time * 0.6 - t * 2) * t * t;
        a.copy(at).addScaledVector(X, xAt(t)).addScaledVector(Y, sag).addScaledVector(Z, bend);
        bone(j, a, X, Y, Z, r.set(xAt(t), 0, 0));
      }
      for (const e of [0, 1]) {
        const side = e ? 1 : -1, base = feelBase + e * (FEELER + 1), q = time * 1.15 + e * 2.4 + salt;
        a.copy(at).addScaledVector(X, len * 0.5 + 0.05).addScaledVector(Y, 0.03).addScaledVector(Z, side * 0.015);
        let yaw = side * (0.4 + 0.25 * Math.sin(q * 0.7)), pitch = 0.35 + 0.35 * Math.sin(q);
        for (let j = 0; j <= FEELER; j++) {
          x.copy(X).multiplyScalar(Math.cos(yaw) * Math.cos(pitch)).addScaledVector(Z, Math.sin(yaw) * Math.cos(pitch)).addScaledVector(Y, Math.sin(pitch)).normalize();
          z.crossVectors(x, UP).normalize(); y.crossVectors(z, x);
          bone(base + j, a, x, y, z, r.set(feel * j / FEELER, 0, 0));
          a.addScaledVector(x, feel / FEELER);
          yaw += side * 0.08 + 0.08 * Math.sin(q * 1.3 - j); pitch += -0.16 + 0.1 * Math.sin(q * 1.6 - j * 0.8);
        }
      }
      focus.copy(at).addScaledVector(X, len * 0.3);
    },
    skin: leaf, inner: vein, focus,
    place: s.pick('place', { leaf: ['birch', 'overcast', 'dawn', 'alp'], twig: ['birch', 'desert', 'alp'], moss: ['alp', 'rain', 'cave'], flower: ['dawn', 'desert', 'night'], seed: ['birch', 'cave', 'desert'] }[kind] as ('rain')[]),
    carpet: { shoots: 5000, height: 0.032, setae: 8 },
    view: V(0.25 * s.s('viewX'), s.range('view', 0.12, 0.5), 1),
  };
};
