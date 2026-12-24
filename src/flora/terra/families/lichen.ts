import { lichenCount } from '../../../genome/landCounts';
import { Color, Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { blade, clamp01, ease, lerp, stone, stoneSkin, TAU, V, wob } from '../props';
import { born, woven, type Body } from '../born';
import { bough } from '../bough';
import type { Builder } from '../specimen';
import type { Weave } from '../weave';
import { spore } from './plasmodium';
import type { Slices } from '../../../slices';

/**
 * Lichenaria: a thallus of overlapping lobes that fork and curl at the margin, with what it
 * bears: discs, goblets on stalks, antlers, hanging beards. Slowest of all: it breathes with
 * the damp, and a touch curls its margins.
 */
const LIVERIES = [
  { top: [0.72, 0.05, 145], under: [0.25, 0.02, 60], rim: [0.86, 0.04, 120], fruit: [0.42, 0.11, 42] },
  { top: [0.78, 0.14, 92], under: [0.5, 0.1, 80], rim: [0.88, 0.12, 98], fruit: [0.62, 0.18, 48] },
  { top: [0.5, 0.06, 165], under: [0.2, 0.02, 100], rim: [0.76, 0.07, 160], fruit: [0.58, 0.21, 25] },
  { top: [0.42, 0.05, 60], under: [0.8, 0.04, 90], rim: [0.66, 0.07, 70], fruit: [0.25, 0.03, 40] },
  { top: [0.74, 0.035, 200], under: [0.3, 0.03, 250], rim: [0.86, 0.02, 180], fruit: [0.36, 0.07, 330] },
  { top: [0.66, 0.16, 58], under: [0.45, 0.1, 50], rim: [0.8, 0.14, 75], fruit: [0.55, 0.19, 32] },
] as const;

export const lichen: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 10 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const top = c(L.top), under = c(L.under), rim = c(L.rim), fruit = c(L.fruit);
  const { habit, n: many } = lichenCount(s);
  const seat = habit === 'beard' ? 'branch' : s.pick('seat', ['stone', 'branch', 'stone', 'branch'] as const);
  const squat = s.pick('squat', [1, 0.38, 1, 0.65]);
  const rise = s.range('rise', 0.1, 0.45) * s.pick('slope', [-1, 1]), thickB = s.range('thickB', 0.1, 0.19), high = habit === 'beard' ? 0.95 : 0.36;
  // The bough slants up to one side and dives into the moss on the other.
  const up = rise > 0 ? 1 : 0, slant = lerp(0.2, 0.42, (Math.abs(rise) - 0.1) / 0.35), dive = high + thickB * 1.2;
  const line = [-1, -0.62, -0.3, 0, 0.35, 0.7, 1].map((x, i) => V(1.75 * x, high + 1.75 * x * slant + [-(dive - 1.75 * slant), -0.3 * (dive - 1.75 * slant), -0.03, 0, 0.02, 0.03, -0.02][i], 0.07 * s.s('crook', i) - 0.2 * x * x));
  if (!up) { line.reverse(); for (const p of line) p.x = -p.x; }
  const dome = V(s.range('sx', 0.55, 0.8), s.range('sy', 0.3, 0.6), s.range('sz', 0.5, 0.65));
  const bend = s.range('bend', 0.2, 0.75), lobesPer = s.range('lobes', 0.75, 1.3);

  const rockSalt = s.u('rockShape') * 9, rock = stoneSkin(rockSalt);
  const wood = seat === 'branch' ? bough(s, { line, radius: thickB, up, colour: s.pick('bark', [oklch(0.4, 0.03, 60), oklch(0.55, 0.015, 90), oklch(0.3, 0.04, 40)]), home: [0.22, 0.78] }) : null;
  /** A place on the seat: t across (-1..1), a round it (0 top, positive to the lens). */
  const seatAt = (t: number, a: number) => {
    if (wood) return wood.at(0.5 + t * 0.3, a);
    const lat = Math.PI / 2 - Math.abs(a), az = Math.PI / 2 - t * 1.3 + (a < 0 ? Math.PI : 0);
    const n = V(Math.cos(az) * Math.cos(lat), Math.sin(lat), Math.sin(az) * Math.cos(lat)), p = n.clone().multiplyScalar(rock(n) * 0.99).multiply(dome);
    return { p, n: n.divide(dome).normalize(), d: V(1, 0, 0).addScaledVector(n, -n.x).normalize() };
  };

  /** One lobe: it grows outward along the seat, then lifts and curls. */
  const lobe = (w: Weave, base: Vector3, n: Vector3, out: Vector3, len: number, wide: number, salt: number, pose: number) => {
    const lift = bend * s.range('lift', 0.25, 1.1, salt) + 0.28 * pose;
    const pts = [0, 0.3, 0.62, 1].map((t) => base.clone().addScaledVector(out, len * t * (1 - 0.16 * lift * t)).addScaledVector(n, 0.012 + len * lift * t * t * 0.8));
    const age = s.u('age', salt);
    w.set({ colour: top, layer: 'thallus', repeat: 0.42, grain: 0.85, gloss: 0.16, fuzz: 0.25, thick: 0.02, worn: s.chance('bitten', 0.12, salt) ? 0.42 : 0, glow: 0, swell: 0, phase: salt, sway: 0.002, breath: 0.35, shy: 1, pace: 0.5, bone: -1 });
    blade(w, pts, n, (t) => wide * (0.55 + 0.6 * Math.sin(Math.PI * clamp01(0.15 + 0.68 * t))) * Math.sqrt(clamp01((1.001 - t) * 9)), {
      columns: 14, rows: 20, cup: (t) => 0.24 * t + 0.1 * pose, ruffle: 0.34, waves: 9, salt,
      // Rounded forks at the front.
      margin: (e, t) => 1 + 0.2 * Math.sin(t * 17 + salt) * Math.abs(e) + 0.13 * Math.sin(t * 31 - salt * 2 + e),
      dye: (ink, u, v) => {
        const e = Math.max(Math.abs(u * 2 - 1), ease(0.55, 1, v));
        ink.colour.lerp(under, 0.55 * ease(0.35, 0, v) + 0.3 * age * ease(0.4, 0.7, wob(u * 6, v * 7, salt) * 0.5 + 0.5)).lerp(rim, 0.85 * ease(0.8, 1, e));
        ink.thick = lerp(0.03, 0.008, e);
      },
    });
  };
  /** What is there already when a cup or a branch comes up: the seat, then the crust on it. */
  let crust: Body = [0, 0];
  const disc = (w: Weave, at: Vector3, n: Vector3, r: number, i: number) => {
    w.set({ colour: rim, layer: 'thallus', repeat: 0.2, grain: 0.6, gloss: 0.25, thick: 0.02, worn: 0, phase: i, breath: 0.35, shy: 0.6, sway: 0, fuzz: 0.1 });
    const cup = s.range('cup', 0.15, 0.6, i);
    w.turn(at, n, [[r * 0.3, -r * 0.2], [r * 0.8, r * 0.12], [r * 1.04, r * (0.24 + cup * 0.3)], [r * 0.95, r * (0.3 + cup * 0.3)], [r * 0.8, r * 0.22], [r * 0.4, r * 0.15], [0.0005, r * 0.17]], {
      rows: 18, radial: 26, lump: (u, v) => 0.09 * Math.sin(u * TAU * 3 + i) * v * (1 - v) * 4 + 0.03 * Math.sin(u * TAU * 11 + i * 3),
      dye: (ink, _u, v) => { const k = ease(0.62, 0.72, v); ink.colour.lerp(fruit, k); ink.gloss = lerp(0.2, 0.62, k); ink.layer = v > 0.67 ? 'velvet' : 'thallus'; ink.grain = lerp(0.6, 0.35, k); },
    });
  };
  const goblet = (w: Weave, at: Vector3, n: Vector3, h: number, r: number, i: number, pose: number) => {
    const dir = n.clone().multiplyScalar(0.5).add(V(0.16 * s.s('gx', i), 1, 0.16 * s.s('gz', i))).normalize(), a = 0.7 + 0.3 * s.u('ga', i);
    w.set({ colour: top.clone().lerp(rim, 0.25), layer: 'thallus', repeat: 0.16, grain: 1, gloss: 0.12, fuzz: 0.45, thick: 0.025, worn: 0, phase: i * 0.9, breath: 0.3, shy: 0.6, sway: 0.004, glow: 0 });
    const R = r * (1 - 0.1 * pose);
    w.turn(at, dir, [[r * 0.5, -0.02], [r * 0.3, h * 0.2], [r * 0.32, h * 0.55], [R * 0.6, h * 0.8], [R * a, h * 0.97], [R * 1.05, h], [R * 0.9, h * 0.965], [R * 0.45, h * 0.8], [0.001, h * 0.74]], {
      rows: 34, radial: 24, lump: (u, v) => 0.07 * wob(u * TAU * 1, v * 9, i) + (v > 0.5 && v < 0.75 ? 0.1 * Math.sin(u * TAU * 5 + i) : 0),
      dye: (ink, _u, v) => { ink.colour.lerp(under, 0.4 * ease(0.2, 0, v)); },
    });
    born(w, crust, { wide: 1.6, reach: Math.max(r * 1.1, h * 0.3), blush: 1.2, stain: 0.35 });
    const cup = woven(w);
    // Red fruit beaded round the lip.
    if (s.chance('red', 0.75, i)) for (let k = 0, m = s.int('beads', 5, 13, i); k < m; k++) {
      const q = (k + 0.4 * s.u('bk', i * 20 + k)) / m * TAU, x = V(1, 0, 0).addScaledVector(dir, -dir.x).normalize(), z = new Vector3().crossVectors(x, dir);
      w.set({ colour: fruit, layer: 'skin', repeat: 0.07, grain: 0.3, gloss: 0.75, fuzz: 0, thick: 0.012 });
      w.ball(at.clone().addScaledVector(dir, h * (1.0 + 0.01 * s.s('by', k))).addScaledVector(x, Math.cos(q) * R * 1.02).addScaledVector(z, Math.sin(q) * R * 1.02), r * s.range('bead', 0.14, 0.3, i * 20 + k), { detail: 6, long: 0.8, axis: dir });
      born(w, cup, { wide: 0.95, reach: r * 0.2, blush: 1.7 });
    }
  };
  function* antler(w: Weave, at: Vector3, dir: Vector3, len: number, r: number, depth: number, id: number, hang: number, from?: Body): Slices<void> {
    const d = dir.clone().add(V(0.35 * s.s('ax', id), 0.12 - hang, 0.35 * s.s('az', id))).normalize(), mid = at.clone().addScaledVector(d, len * 0.5).add(V(0.12 * len * s.s('am', id), 0, 0.12 * len * s.s('an', id))), end = at.clone().addScaledVector(d, len).add(V(0, -hang * len * 0.35, 0));
    const tip = depth === 0;
    w.set({ colour: top, layer: 'thallus', repeat: 0.14, grain: 0.75, gloss: 0.14, fuzz: 0.4, thick: r, worn: 0, glow: 0, phase: at.x * 4, breath: 0.3, shy: 0.8, sway: hang > 0 ? 0.05 * (high - at.y) : 0.004 });
    w.tube([at, mid, end], (t) => r * lerp(1, tip ? 0.25 : 0.72, t), { rows: 9, radial: 7, flat: 0.75, dye: (ink, _u, v) => { ink.colour.lerp(tip ? rim : top, v).lerp(under, 0.35 * (depth > 2 ? 1 - v : 0)); } });
    born(w, from ?? crust, from ? { ring: true, reach: r * 2 } : { wide: 1.9, reach: r * 2.4, stain: 0.35 });
    const twig: Body = woven(w);
    if (tip) { if (s.chance('tipFruit', 0.3, id) && hang === 0) { w.set({ colour: fruit, gloss: 0.5, layer: 'velvet' }); w.ball(end, r * s.range('tipR', 0.6, 0.95, id), { detail: 6 }); born(w, twig, { ring: true, reach: r * 0.5 }); } return; }
    const n = s.chance('three', 0.25, id) ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + s.u('fork', id) * TAU, wide = 0.55 * lobesPer;
      if (w.due()) yield;
      yield* antler(w, end, d.clone().add(V(Math.cos(a) * wide, 0.1, Math.sin(a) * wide)).normalize(), len * s.range('fall', 0.62, 0.9, id * 3 + k), r * 0.68, depth - 1, id * 3 + k + 1, hang, twig);
    }
  }

  const small = s.genome.plan.size;
  return {
    *draw(w, pose) {
      w.framed = habit === 'beard' ? false : false;
      w.set({ breath: 0, shy: 0, sway: 0, worn: 0, glow: 0, fuzz: 0.05, thick: 0.2 });
      if (wood) yield* wood.draw(w);
      else { w.set({ colour: s.pick('rock', [oklch(0.5, 0.012, 250), oklch(0.44, 0.04, 45), oklch(0.62, 0.02, 80)]), layer: 'stone', repeat: 0.6, grain: 1, gloss: 0.15 }); stone(w, V(0, 0, 0), dome, rockSalt, 56); }
      w.framed = true;
      const leafy = habit === 'leafy' ? 3 : habit === 'discs' ? 2 : habit === 'garden' ? 2 : habit === 'goblets' ? 1 : 0;
      for (let k = 0; k < leafy; k++) {
        if (habit === 'leafy') w.tally++;
        // A rosette: rings of lobes, the outer ones first, each ring lying over the last.
        const seatOf = seatAt((k - (leafy - 1) / 2) * 0.62 + 0.15 * s.s('rx', k), s.range('ra', 0.35, 1.0, k)), R = s.range('rr', 0.24, 0.4, k) * lerp(0.85, 1.2, small);
        const x = seatOf.d.clone().addScaledVector(seatOf.n, -seatOf.d.dot(seatOf.n)).normalize(), y = new Vector3().crossVectors(seatOf.n, x);
        for (let ring = 0; ring < 3; ring++) {
          const m = Math.round([13, 9, 6][ring] * lobesPer);
          for (let i = 0; i < m; i++) {
            if (w.due()) yield;
            const id = k * 100 + ring * 30 + i, a = (i + 0.6 * s.u('la', id)) / m * TAU, out = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a));
            const from = seatOf.p.clone().addScaledVector(out, R * [0.45, 0.22, 0.03][ring]).addScaledVector(seatOf.n, 0.006 + ring * 0.016);
            lobe(w, from, seatOf.n, out.addScaledVector(seatOf.n, seat === 'branch' ? -0.28 : -0.12).normalize(), R * s.range('ll', 0.42, 0.72, id), R * s.range('lw', 0.14, 0.24, id) / Math.sqrt(lobesPer), id, pose);
          }
        }
        const nd = habit === 'discs' ? 15 : habit === 'leafy' ? s.int('nd', 0, 7, k) : 3;
        for (let i = 0; i < nd; i++) {
          if (w.due()) yield;
          if (habit === 'discs') w.tally++;
          const a = i * 2.4 + k, r = R * 0.62 * Math.sqrt((i + 0.5) / nd);
          disc(w, seatOf.p.clone().addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r).addScaledVector(seatOf.n, 0.065 + 0.03 * s.u('dh', i + k * 20)), seatOf.n.clone().addScaledVector(x, 0.35 * s.s('dx', i)).addScaledVector(y, 0.35 * s.s('dy', i)).normalize(), R * s.range('dr', 0.075, 0.2, i + k * 20) * (habit === 'discs' ? 1.15 : 1), i);
        }
      }
      crust = [0, w.count];
      if (habit === 'goblets' || habit === 'garden') for (let i = 0; i < many; i++) {
        if (w.due()) yield;
        w.tally++;
        const q = seatAt(0.75 * s.s('gt', i), s.range('gA', -0.25, 0.85, i));
        goblet(w, q.p, q.n, s.range('gh', 0.16, 0.5, i) * squat * lerp(0.8, 1.3, P.tall), s.range('gr', 0.05, 0.1, i) / Math.sqrt(squat) * lerp(0.85, 1.25, P.flare), i, pose);
      }
      if (habit === 'antlers' || habit === 'garden') for (let i = 0, n = habit === 'antlers' ? many : 3; i < n; i++) {
        if (habit === 'antlers') w.tally++;
        const q = seatAt((habit === 'antlers' ? 0.55 : 0.8) * s.s('at', i), s.range('aA', -0.4, 0.7, i));
        yield* antler(w, q.p, q.n.clone().add(V(0, 0.6, 0)).normalize(), s.range('al', 0.13, 0.2, i) * lerp(0.9, 1.3, P.tall), 0.017 * lerp(0.8, 1.4, small), 4, i * 1000 + 1, 0);
      }
      if (habit === 'beard') for (let i = 0; i < many; i++) {
        w.tally++;
        const q = seatAt(0.85 * s.s('bt', i), s.range('bA', 0.5, 2.4, i));
        yield* antler(w, q.p, V(0.3 * s.s('bx', i), -0.5, 0.35), Math.min(s.range('bl', 0.16, 0.27, i), Math.max(0.05, (q.p.y - 0.06) / 3.6)), 0.0095, 4, i * 1000 + 5, 0.75);
      }
      for (let i = 0; i < 26; i++) { const q = seatAt(0.6 * s.s('st', i), 0.5); spore(w, q.p.clone().addScaledVector(q.n, 0.09), V(0.4 + 0.5 * s.u('sx', i), 0.3 + 0.6 * s.u('sy', i), 0.3 * s.s('sz', i)), 0.0032, s.u('sp', i), rim.clone().lerp(new Color(1, 1, 1), 0.3)); }
    },
    skin: top, inner: fruit,
    place: seat === 'stone' ? s.pick('place', ['alp', 'overcast', 'dawn', 'alp', 'cave'] as const) : s.pick('place', ['rain', 'glade', 'birch', 'overcast'] as const),
    // The moss on the bough is taken from the floor's.
    carpet: { shoots: seat === 'stone' ? 3000 : 11400 },
    tufts: wood ? () => wood.tufts() : undefined,
    focus: seatAt(0, 0.7).p.addScaledVector(seatAt(0, 0.7).n, 0.08),
    view: V(0.25 * s.s('viewX'), s.range('view', 0.16, 0.55) * (habit === 'beard' ? 0.3 : 1), 1),
  };
};
