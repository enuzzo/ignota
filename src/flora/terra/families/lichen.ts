import { lichenCount } from '../../../genome/landCounts';
import { Color, Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { along } from '../../shapes';
import { ease, lerp, stone, stoneSkin, TAU, V, wob } from '../props';
import { born, spot, woven, type Body } from '../born';
import { bough } from '../bough';
import type { Builder } from '../specimen';
import { STRIDE, type Weave } from '../weave';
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

  /**
   * A place on the seat again, `x` along it and `y` across it from (t, a), in world units over the skin, and `h` over it.
   * A crust is as round as the wood it grows on: it goes round a branch and dives under it, it is not a cloth laid on top.
   */
  const lay = (t: number, a: number) => {
    const from = seatAt(t, a), over = new Vector3().crossVectors(from.n, from.d);
    if (wood) {
      const run = 0.3 * 40 * wood.at(0.5 + t * 0.3, a).p.distanceTo(wood.at(0.525 + t * 0.3, a).p), round = 2.3;
      return { ...from, over, to: (x: number, y: number, h: number) => { const q = wood.at(0.5 + t * 0.3 + 0.3 * x / run, a - round * Math.tanh(y / thickB / round)); return { p: q.p.addScaledVector(q.n, h), n: q.n }; } };
    }
    return { ...from, over, to: (x: number, y: number, h: number) => {
      const n = from.p.clone().addScaledVector(from.d, x).addScaledVector(over, y).divide(dome).normalize(), p = n.clone().multiplyScalar(rock(n) * 0.99).multiply(dome);
      return { p: p.addScaledVector(n.divide(dome).normalize(), h), n };
    } };
  };
  type Bed = ReturnType<typeof lay>;

  /** One lobe: it creeps outward on the seat, forks into rounded ends, and lifts them a little. */
  const lobe = (w: Weave, bed: Bed, r0: number, a: number, ring: number, len: number, wide: number, salt: number, pose: number, phase: number) => {
    const lift = (bend * s.range('lift', 0.25, 1.1, salt) + 0.28 * pose) * [1, 0.55, 0.3][ring], ca = Math.cos(a), sa = Math.sin(a), age = s.u('age', salt), forks = s.range('forks', 2.2, 4.2, salt), split = s.u('split', salt) * Math.PI;
    // The skin of the seat under it, by three lines from its root to its tip; between them it bends as the seat does.
    const lines = [-1, 0, 1].map((e) => [0, 0.25, 0.5, 0.75, 1].map((q) => { const x = r0 + len * q * 1.1, y = e * wide; return bed.to(ca * x - sa * y, sa * x + ca * y, 0); }));
    const skins = lines.map((l) => l.map((q) => q.p)), ways = lines[1].map((q) => q.n), at = [new Vector3(), new Vector3(), new Vector3()], n = new Vector3();
    w.set({ colour: top, layer: 'thallus', repeat: 0.42, grain: 0.85, gloss: 0.16, fuzz: 0.25, thick: 0.02, worn: s.chance('bitten', 0.12, salt) ? 0.42 : 0, glow: 0, swell: 0, phase, sway: 0.002, breath: 0.35, shy: 1, pace: 0.5, bone: -1 });
    // Always more than two knobs across: with a single one, in the middle, the lobe came to a point like a kite.
    const scallop = (e: number) => 0.5 + 0.5 * Math.cos(2 * (e * (forks + 1.3) + split));
    w.grid(20, 34, [2 * wide, len], (u, v, out) => {
      const e = Math.sin((u - 0.5) * Math.PI) * 0.5 + (u - 0.5), front = 1 - Math.sqrt(1 - 0.985 * Math.abs(e) ** 2.6), knob = scallop(e);
      const t = v * (1 - v * v * (0.45 * front + 0.08 * (1 - knob) * (1 - 0.35 * e * e))), half = (0.45 + 0.85 * ease(0, 0.75, t)) * (1 + 0.07 * Math.sin(t * 13 + salt + e) * t), x = e * half;
      for (let q = 0; q < 3; q++) along(skins[q], t / 1.1, at[q]);
      along(ways, t / 1.1, n);
      out.copy(at[1]).addScaledVector(at[0], 0.5 * x * (x - 1)).addScaledVector(at[2], 0.5 * x * (x + 1)).addScaledVector(at[1], -x * x);
      // Rooted in the seat, over the ring below, free only at its ends.
      const free = t * t, high = -0.006 + (0.01 + 0.012 * ring) * ease(0, 0.3, t) + len * lift * 0.42 * free * t + wide * free * ((0.12 + 0.1 * pose) * e * e + 0.12 * knob + 0.22 * Math.abs(e) ** 2.5 * wob(t * 6 + e, e * 0.8, salt));
      out.addScaledVector(n, high);
    }, false, (ink, u, v) => {
      const side = Math.abs(u * 2 - 1), e = Math.max(side, ease(0.5, 1, v));
      ink.colour.lerp(under, 0.55 * ease(0.35, 0, v) + 0.3 * age * ease(0.4, 0.7, wob(u * 6, v * 7, salt) * 0.5 + 0.5)).lerp(rim, 0.85 * ease(0.82, 1, e));
      ink.thick = lerp(0.03, 0.008, e);
      ink.worn *= ease(0.25, 0.5, v);
    });
  };
  /** What is there already when a cup or a branch comes up: the seat, then the crust on it. */
  let crust: Body = [0, 0];
  /** Where each shield stands, and how wide it is, for the other pose. */
  const stood: { seat: number; wide: number }[] = [], lean = new Vector3();
  const disc = (w: Weave, at: Vector3, n: Vector3, r: number, i: number, stalk: number, walls: { n: Vector3; far: number }[], phase: number) => {
    w.set({ colour: rim, layer: 'thallus', repeat: 0.2, grain: 0.6, gloss: 0.25, thick: 0.02, worn: 0, phase, breath: 0.35, shy: 1, pace: 0.5, sway: 0.002, fuzz: 0.1 });
    const cup = s.range('cup', 0.15, 0.6, i);
    w.turn(at, n, [[r * 0.16, -stalk], [r * 0.74, r * 0.1], [r * 1.04, r * (0.24 + cup * 0.3)], [r * 0.95, r * (0.3 + cup * 0.3)], [r * 0.8, r * 0.22], [r * 0.4, r * 0.15], [0.0005, r * 0.17]], {
      rows: 17, radial: 30, lump: (u, v) => 0.09 * Math.sin(u * TAU * 2 + i) * v * (1 - v) * 4 + 0.035 * Math.sin(u * TAU * 3 + i * 3) + 0.02 * Math.sin(u * TAU * 5 + i * 1.7),
      // Against a neighbour it grows flat: the nearer the wall, the less it gets on.
      mould: (p) => { for (const l of walls) { const x = lean.copy(p).sub(at).dot(l.n), from = 0.7 * l.far, room = 0.27 * l.far; if (x > from) p.addScaledVector(l.n, from + room * (1 - Math.exp((from - x) / room)) - x); } },
      dye: (ink, _u, v) => { const k = ease(0.62, 0.72, v); ink.colour.lerp(fruit, k); ink.gloss = lerp(0.2, 0.62, k); ink.layer = v > 0.67 ? 'velvet' : 'thallus'; ink.grain = lerp(0.6, 0.35, k); },
    });
  };
  interface Cup { at: Vector3; root: Vector3; up: Vector3; wide: number; first: number; last: number }
  /** One lobe as woven, and the ball round it: a shield asks only those it can touch. */
  interface Leaf { first: number; last: number; columns: number; rows: number; at: Vector3; r: number }
  const leafOf = (w: Weave): Leaf => {
    const [first, columns, rows] = w.nets.slice(-3), last = w.count, d = w.data, at = new Vector3(), p = new Vector3();
    for (let v = first; v < last; v++) at.add(p.fromArray(d, v * STRIDE));
    at.divideScalar(last - first);
    let r = 0;
    for (let v = first; v < last; v++) r = Math.max(r, at.distanceTo(p.fromArray(d, v * STRIDE)));
    return { first, last, columns, rows, at, r };
  };
  const near = (leaves: Leaf[], p: Vector3, far: number) => leaves.filter((l) => l.at.distanceTo(p) < l.r + far);
  /** The ends of lobes that would come up through the floor of a shield lie down under it. */
  const tuck = (w: Weave, { root: at, up, wide }: Pick<Cup, 'root' | 'up' | 'wide'>, leaves: Leaf[]) => {
    const d = w.data;
    for (const l of near(leaves, at, 3 * wide)) for (let v = l.first; v < l.last; v++) {
      const o = v * STRIDE, dx = d[o] - at.x, dy = d[o + 1] - at.y, dz = d[o + 2] - at.z;
      if (dx * dx + dy * dy + dz * dz > 9 * wide * wide) continue;
      const h = dx * up.x + dy * up.y + dz * up.z, out = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)) / wide, over = h - (0.05 + 0.1 * out * out) * wide;
      if (over > 0 && out < 1.35) for (let e = 0; e < 3; e++) d[o + e] = d[o + 3 + e] -= up.getComponent(e) * over * ease(1.35, 1.08, out);
    }
  };
  const goblet = (w: Weave, at: Vector3, n: Vector3, h: number, r: number, i: number, pose: number) => {
    const dir = n.clone().multiplyScalar(0.5).add(V(0.16 * s.s('gx', i), 1, 0.16 * s.s('gz', i))).normalize(), a = 0.7 + 0.3 * s.u('ga', i);
    w.set({ colour: top.clone().lerp(rim, 0.25), layer: 'thallus', repeat: 0.16, grain: 1, gloss: 0.12, fuzz: 0.45, thick: 0.025, worn: 0, phase: i * 0.9, breath: 0.3, shy: 0.6, sway: 0.004, glow: 0 });
    // A blunt lip: a flat cup would else be as thin as paper.
    const R = r * (1 - 0.1 * pose), wall = Math.min(0.09 * r, 0.12 * h);
    w.turn(at, dir, [[r * 0.5, -0.02], [r * 0.3, h * 0.2], [r * 0.32, h * 0.55], [R * 0.6, h * 0.8 - wall], [R * a, h * 0.97 - wall], [R * 1.05, h], [R * 0.86, h * 0.935], [R * 0.45, h * 0.79], [0.001, h * 0.74]], {
      rows: 34, radial: 24, // The inner wall has the dents of the outer one: two of their own would cross at the lip.
      lump: (u, v) => 0.07 * wob(u * TAU * 1, (v > 0.625 ? 1.25 - v : v) * 9, i) + (v > 0.5 && v < 0.75 ? 0.1 * Math.sin(u * TAU * 5 + i) : 0),
      dye: (ink, _u, v) => { ink.colour.lerp(under, 0.4 * ease(0.2, 0, v)); },
    });
    born(w, crust, { wide: 1.6, reach: Math.max(r * 1.1, h * 0.3), blush: 1.2, stain: 0.35 });
    const net = w.nets.length - 3, flesh = top.clone().lerp(rim, 0.25);
    // Red fruit beaded round the lip.
    if (s.chance('red', 0.75, i)) for (let k = 0, m = s.int('beads', 5, 13, i); k < m; k++) {
      const q = (k + 0.4 * s.u('bk', i * 20 + k)) / m * TAU;
      w.set({ colour: fruit, layer: 'skin', repeat: 0.07, grain: 0.3, gloss: 0.75, fuzz: 0, thick: 0.012 });
      // On the lip as it was woven, dents and all: the two walls meet there in an edge, and the bead swells out of it.
      const lip = spot(w, q / TAU, 21 / 34, net), [out, inn] = [19, 23].map((j) => spot(w, q / TAU, j / 34, net).at), neck = 0.12 * out.distanceTo(inn), heart = out.lerp(inn, 0.5), up = lip.at.clone().sub(heart), deep = up.length(), bead = r * s.range('bead', 0.14, 0.3, i * 20 + k);
      w.set({ ...lip.moves });
      w.turn(lip.at, up, [[Math.min(neck, 0.3 * bead), -deep], [0.4 * bead, -0.1 * bead], [0.98 * bead, 0.42 * bead], [0.86 * bead, 1.05 * bead], [0.42 * bead, 1.34 * bead], [0, 1.4 * bead]], { rows: 8, radial: 12, spin: k, dye: (ink, _u, v) => { ink.colour.lerp(flesh, 0.75 * ease(0.4, 0.05, v)); } });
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
      const cups: Cup[] = [], laid: Leaf[] = [];
      for (let k = 0; k < leafy; k++) {
        if (habit === 'leafy') w.tally++;
        // A rosette: rings of lobes, the outer ones first, each ring lying over the last.
        const bed = lay((k - (leafy - 1) / 2) * 0.62 + 0.15 * s.s('rx', k), s.range('ra', 0.35, 1.0, k)), R = s.range('rr', 0.24, 0.4, k) * lerp(0.85, 1.2, small), leaves: Leaf[] = [], mat = w.count,
          // It breathes as one, shields and all: lobes with a beat each came up through the floors of the shields that lie on them.
          beat = k * 2.1;
        for (let ring = 0; ring < 3; ring++) {
          const m = Math.round([13, 9, 6][ring] * lobesPer);
          for (let i = 0; i < m; i++) {
            if (w.due()) yield;
            const id = k * 100 + ring * 30 + i, a = (i + 0.6 * s.u('la', id)) / m * TAU;
            lobe(w, bed, R * [0.45, 0.2, -0.06][ring], a, ring, R * s.range('ll', 0.42, 0.72, id), R * s.range('lw', 0.14, 0.24, id) / Math.sqrt(lobesPer), id, pose, beat);
            leaves.push(leafOf(w));
          }
        }
        // It creeps under the shields that stand there already.
        for (const g of cups) tuck(w, g, leaves);
        laid.push(...leaves);
        const rosette: Body = [mat, w.count], nd = habit === 'discs' ? 15 : habit === 'leafy' ? s.int('nd', 0, 7, k) : 3;
        for (let i = 0; i < nd; i++) {
          if (w.due()) yield;
          if (habit === 'discs') w.tally++;
          const a = i * 2.4 + k, r = R * 0.62 * Math.sqrt((i + 0.5) / nd), x = Math.cos(a) * r, y = Math.sin(a) * r;
          const full = R * s.range('dr', 0.075, 0.2, i + k * 20) * (habit === 'discs' ? 1.15 : 1), least = R * 0.045, d = w.data;
          const on = bed.to(x, y, 0), up = on.n.clone().addScaledVector(bed.d, 0.35 * s.s('dx', i)).addScaledVector(bed.over, 0.35 * s.s('dy', i)).normalize(), foot = new Vector3(), head = new Vector3();
          // In the other pose it is the same shield on the same lobe.
          const known = pose > 0 ? stood[i + k * 20] : undefined;
          let wide = known?.wide ?? full, clear = 0, seat = known?.seat ?? -1, walls: { n: Vector3; far: number }[] = [];
          for (let turn = 0; turn < 7; turn++) {
            // It rises from the lobe that is on top there, from its middle and not from its margin: at a height of its own it hung over the
            // gaps. Where others stand already it looks for its place farther off.
            if (!known) {
              seat = -1; wide = full;
              // The nearest ring of places where the crust offers one, and the highest of them there.
              let top = 0, nearest = 10;
              for (const { first: start, columns, rows } of near(leaves, on.p, 0.6)) {
                for (let j = Math.ceil(rows * 0.2); j <= rows * 0.8; j++) for (let c = Math.ceil(columns * 0.3); c <= columns * 0.7; c++) {
                  const o = (start + j * (columns + 1) + c) * STRIDE, dx = d[o] - on.p.x, dy = d[o + 1] - on.p.y, dz = d[o + 2] - on.p.z, h = dx * on.n.x + dy * on.n.y + dz * on.n.z;
                  if (h <= 0 || h >= 0.12) continue;
                  const ring = Math.max(0, Math.floor(Math.log(Math.sqrt(Math.max(1e-12, dx * dx + dy * dy + dz * dz - h * h)) / 0.012) / Math.log(1.5)) + 1);
                  if (ring > nearest || (ring === nearest && h <= top) || ring > 9) continue;
                  if (cups.every((g) => (d[o] - g.at.x) ** 2 + (d[o + 1] - g.at.y) ** 2 + (d[o + 2] - g.at.z) ** 2 > (g.wide * (1.1 + 0.15 * turn) + R * 0.06) ** 2)) { nearest = ring; top = h; seat = o; }
                }
              }
            }
            if (seat < 0) foot.copy(on.p); else foot.fromArray(d, seat);
            // Two shields may push each other out of round, but never cross: what is left of the way to the neighbour's own skin is a wall,
            // and one that finds less than half its width there is a smaller one.
            for (let again = 0; again < 4; again++) {
              // Nor does a lobe come up through its floor: it stands clear of those under it.
              clear = 0.2 * wide - 0.004;
              for (const l of near(leaves, foot, 3 * wide)) for (let v = l.first; v < l.last; v++) {
                const o = v * STRIDE, dx = d[o] - foot.x, dy = d[o + 1] - foot.y, dz = d[o + 2] - foot.z, h = dx * up.x + dy * up.y + dz * up.z, out = dx * dx + dy * dy + dz * dz - h * h;
                if (h > 0 && out < (0.95 * wide) ** 2) clear = Math.max(clear, h - (0.06 + 0.1 * out / (wide * wide)) * wide);
              }
              clear = Math.min(clear, 0.7 * wide);
              head.copy(foot).addScaledVector(up, clear);
              walls = [];
              let room = Infinity;
              for (const g of cups) {
                if (g.at.distanceTo(head) > (g.wide + wide) * 1.6) continue;
                const n = g.at.clone().sub(head).normalize();
                let far = Infinity;
                for (let v = g.first; v < g.last; v++) far = Math.min(far, (d[v * STRIDE] - head.x) * n.x + (d[v * STRIDE + 1] - head.y) * n.y + (d[v * STRIDE + 2] - head.z) * n.z);
                if (far < wide * 1.7) { walls.push({ n, far: Math.max(far, 0.002) }); room = Math.min(room, far); }
              }
              if (known || room > 0.55 * wide) break;
              wide = Math.max(least * 0.5, room / 0.6);
            }
            if (known || wide >= least) break;
          }
          stood[i + k * 20] ??= { seat, wide };
          tuck(w, { root: head, up, wide }, laid);
          const first = w.count;
          disc(w, head, up, wide, i, clear + 0.004, walls, beat);
          cups.push({ at: head.clone().addScaledVector(up, 0.25 * wide), root: head, up, wide, first, last: w.count });
          born(w, rosette, { wide: 0.4, reach: wide * 0.24, blush: 1.8 });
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
