import { seedheadCount } from '../../../genome/landCounts';
import { Color, Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { along } from '../../shapes';
import { blade, clamp01, dew, ease, lerp, TAU, V, wob } from '../props';
import { born, woven, type Body } from '../born';
import type { Builder } from '../specimen';
import { UP, type Weave } from '../weave';
import type { Slices } from '../../../slices';

/**
 * Papposa: seed heads at the moment they let go. Each seed hangs from a parachute; a head may be
 * whole, half blown or bare to its pitted receptacle, and every so often one leaves on the wind.
 */
const LIVERIES = [
  { stem: [0.55, 0.09, 125], seed: [0.42, 0.06, 60], silk: [0.96, 0.008, 90], bract: [0.5, 0.08, 120] },
  { stem: [0.45, 0.1, 20], seed: [0.3, 0.07, 25], silk: [0.93, 0.03, 60], bract: [0.42, 0.1, 15] },
  { stem: [0.6, 0.06, 85], seed: [0.55, 0.11, 65], silk: [0.88, 0.07, 80], bract: [0.62, 0.07, 80] },
  { stem: [0.5, 0.06, 160], seed: [0.25, 0.03, 280], silk: [0.86, 0.05, 300], bract: [0.45, 0.08, 330] },
  { stem: [0.42, 0.04, 50], seed: [0.6, 0.15, 35], silk: [0.94, 0.03, 20], bract: [0.38, 0.06, 40] },
] as const;

export const seedhead: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 10 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const stem = c(L.stem), seedTone = c(L.seed), silk = c(L.silk).multiplyScalar(0.72), bract = c(L.bract);
  const kind = s.pick('kind', ['clock', 'pots', 'plume', 'coins', 'star', 'bur', 'feather', 'web', 'pots', 'coins'] as const);
  const { habit, bare } = seedheadCount(s);
  const tall = lerp(0.75, 1.15, P.tall), count = Math.round(lerp(60, 120, P.count)), rays = kind === 'web' ? 13 : s.int('rays', 13, 20);
  interface Head { at: Vector3; axis: Vector3; root: Vector3; R: number; full: number; blown: number; i: number }
  const heads: Head[] = [];
  const add = (i: number, x: number, z: number, h: number, R: number, full: number) => {
    const lean = habit === 'bow' ? 0.9 : 0.25;
    const axis = V(lean * s.s('hx', i), 1, 0.25 * s.s('hz', i)).normalize();
    heads.push({ at: V(x + axis.x * 0.2, h, z), axis, root: V(x * 0.35, -0.03, z * 0.4), R: R * lerp(0.85, 1.15, P.size), full, blown: s.u('side', i) * TAU, i });
  };
  const state = s.pick('state', [1, 0.95, 0.62, 0.4, 0.78]);
  if (habit === 'one' || habit === 'bow') { add(0, 0, 0, tall, 0.4, state); if (bare) add(1, 0.42 * s.pick('bx', [-1, 1]), -0.22, tall * 0.7, 0.24, 0.06); }
  else if (habit === 'pair') { add(0, -0.3, 0.04, tall, 0.32, state); add(1, 0.33, -0.1, tall * 0.74, 0.29, s.u('state2') < 0.5 ? 0.12 : 0.7); }
  else { add(0, 0, 0, tall * 1.05, 0.3, state); add(1, -0.44, -0.08, tall * 0.72, 0.25, 1); add(2, 0.42, 0.04, tall * 0.6, 0.22, 0.25); }

  /** One seed with its flight gear; `d` is outward. `open` 0 folded, 1 spread. Gives the place where a drop would hold. */
  const seed = (w: Weave, foot: Vector3, d: Vector3, R: number, open: number, id: number, host?: { phase: number; sway: number }): Vector3 => {
    const x = V(d.y, d.z, d.x).cross(d).normalize(), y = new Vector3().crossVectors(d, x);
    const at = (r: number, a: number, h: number) => foot.clone().addScaledVector(d, h * R).addScaledVector(x, Math.cos(a) * r * R).addScaledVector(y, Math.sin(a) * r * R);
    w.set({ colour: seedTone.clone().multiplyScalar(s.range('sc', 0.75, 1.25, id)), layer: 'paper', repeat: 0.06, grain: 0.8, gloss: 0.3, fuzz: 0, thick: 0.01, glow: 0 });
    // Its foot stands in the pit it grew in, and stays there when the head shuts or sways: it keeps the beat of the head, its top has its own.
    w.tube([at(0, 0, -0.05), at(0, 0, 0.1), at(0, 0, 0.27)], (t) => R * 0.026 * Math.sin(Math.PI * clamp01(0.07 + 0.88 * t)), { rows: 6, radial: 6, lump: (u) => 0.16 * Math.cos(u * TAU * 3), dye: (ink, _u, v) => { ink.colour.lerp(silk, 0.8 * ease(0.6, 1, v)); if (host) { const k = ease(0.2, 1, v); ink.phase = lerp(host.phase, ink.phase, k); ink.sway = lerp(host.sway, ink.sway, k); } } });
    w.set({ colour: silk, layer: 'wax', grain: 0, gloss: 0.55, fuzz: 0.2, thick: 0.0015 });
    if (kind === 'plume') {
      // A long tail, curled and feathered.
      const tail = [0.25, 0.5, 0.75, 1.05].map((h, k) => at(0.09 * k * k * 0.35, id + k * 0.7, h));
      w.tube(tail, (t) => R * 0.008 * (1 - 0.6 * t), { rows: 10, radial: 4 });
      for (let i = 0; i < 26; i++) { const t = 0.1 + 0.9 * i / 26, p = along(tail, t, new Vector3()), a = i * 2.4 + id; w.hair(p, d.clone().multiplyScalar(0.7).addScaledVector(x, Math.cos(a)).addScaledVector(y, Math.sin(a)), R * 0.19 * (0.4 + open * 0.6), R * 0.0032, undefined, 2); }
      return along(tail, 0.72, new Vector3());
    }
    const beak = kind === 'star' ? 0.3 : 0.62;
    w.hair(at(0, 0, 0.25), d, (beak - 0.25) * R, R * 0.0062, undefined, 2);
    const hub = at(0, 0, beak), span = (kind === 'web' ? 0.4 : kind === 'star' ? 0.32 : 0.36) * (0.3 + 0.7 * open);
    if (kind === 'star') {
      for (let i = 0; i < 6; i++) {
        const q = id * 6 + i, a = (i + 0.22 * s.s('starA', q)) * TAU / 6 + id, reach = s.range('starL', 0.82, 1.12, q);
        w.set({ colour: silk, layer: 'paper', repeat: 0.12, grain: 0.6, gloss: 0.45, thick: 0.002 });
        blade(w, [hub, at(span * 0.55 * reach, a, beak + 0.2 * reach), at(span * reach, a + 0.12 * s.s('starT', q), beak + 0.32 * reach)], d, (t) => R * 0.055 * Math.sin(Math.PI * clamp01(0.08 + 0.92 * t ** 0.85)) ** 0.7, { columns: 2, rows: 6, cup: () => 0.6, dye: (ink, _u, v) => { ink.colour.lerp(seedTone, 0.55 * ease(0.35, 0, v)); } });
      }
      return hub;
    }
    for (let i = 0; i < rays; i++) {
      const a = (i + 0.3 * s.s('ray', i)) / rays * TAU + id, tip = at(span, a, beak + 0.16 + 0.05 * s.s('rl', i + id * 20) + 0.3 * (1 - open));
      const dir = tip.clone().sub(hub), len = dir.length();
      w.hair(hub, dir, len, R * 0.0052, d.clone().multiplyScalar(-0.09 * R * open), 3);
      if (kind === 'feather' || kind === 'web') for (let k = 0; k < (kind === 'web' ? 4 : 5); k++) {
        const t = 0.35 + 0.15 * k, j = Math.min(2, Math.floor(t * 3)), sag = lerp(j * j, (j + 1) ** 2, t * 3 - j) / 9;
        // On the ray as it is woven, in three straight stretches: on the curve they stand for it hung beside it.
        const p = hub.clone().addScaledVector(dir, t).addScaledVector(d, -0.09 * R * open * sag);
        const across = x.clone().multiplyScalar(-Math.sin(a)).addScaledVector(y, Math.cos(a));
        for (const e of kind === 'web' ? [1] : [-1, 1]) w.hair(p, across.clone().multiplyScalar(e).addScaledVector(dir, kind === 'web' ? 0 : 0.9 / len * 0.6), kind === 'web' ? span * R * t * TAU / rays : R * 0.08, R * 0.003, undefined, 1);
      }
    }
    return hub;
  };

  /** A ribbed urn under a crown, with holes that shake seed like a censer. */
  const pot = (w: Weave, h: Head, X: Vector3, Z: Vector3, pose: number, stalk: Body) => {
    const { at, axis, i } = h, R = h.R * 0.72, ribs = s.int('ribs', 8, 14), wide = s.range('potW', 0.42, 0.66), body = s.range('potH', 0.8, 1.35), base = at.clone().addScaledVector(axis, -R * 0.2);
    w.set({ colour: seedTone.clone().lerp(bract, 0.5), layer: 'paper', repeat: 0.3, grain: 0.9, gloss: 0.35, fuzz: 0.15, thick: 0.012, glow: 0, worn: s.chance('potHole', 0.3, i) ? 0.4 : 0 });
    w.turn(base, axis, [[R * 0.08, 0], [R * 0.2, R * 0.08], [R * wide, R * body * 0.45], [R * wide * 0.96, R * body * 0.75], [R * wide * 0.72, R * body * 0.94], [R * wide * 0.7, R * body]], {
      rows: 40, radial: ribs * 8, lump: (u, v) => 0.055 * Math.sin(Math.PI * v) * (1 - 2 * Math.abs(Math.sin(u * Math.PI * ribs))),
      dye: (ink, u, v) => { const rib = Math.abs(Math.sin(u * Math.PI * ribs)); ink.colour.lerp(bract, 0.7 * ease(0.35, 0, rib)); const port = ease(0.92, 0.98, v) * ease(0.6, 0.9, rib); ink.colour.multiplyScalar(1 - 0.85 * port); },
    });
    born(w, stalk, { ring: true, reach: R * 0.3, blush: 1.6 });
    const lid = base.clone().addScaledVector(axis, R * (body + 0.05 - 0.03 * pose));
    w.set({ colour: seedTone.clone().lerp(silk, 0.35), worn: 0, thick: 0.008 });
    w.turn(lid, axis, [[0.001, R * 0.05], [R * wide * 0.5, R * 0.06], [R * wide * 0.95, 0], [R * wide * 1.02, -R * 0.05], [R * wide * 0.5, -R * 0.02]], { rows: 16, radial: ribs * 6, lump: (u, v) => -0.22 * ease(0.3, 0.7, v) * (0.5 - 0.5 * Math.cos(u * TAU * ribs)), lift: (u, v) => R * 0.05 * ease(0, 0.5, v) * Math.cos(u * TAU * ribs) });
    for (let k = 0; k < 11; k++) {
      const id = i * 30 + k, a = s.u('oa', id) * TAU, from = lid.clone().addScaledVector(X, Math.cos(a) * R * wide).addScaledVector(Z, Math.sin(a) * R * wide);
      grain(w, from, V(Math.cos(a) * 0.3 + 0.3 * s.s('ox', id), -0.55 * s.u('oy', id), Math.sin(a) * 0.3), R * 0.026, s.u('op', id));
    }
  };
  const grain = (w: Weave, from: Vector3, path: Vector3, r: number, phase: number) => {
    const framed = w.framed, first = w.count;
    w.framed = false;
    w.set({ colour: seedTone, layer: 'skin', repeat: 0.05, grain: 0.6, gloss: 0.4, glow: 0, fuzz: 0, thick: r, bone: -2, phase, pace: 1.5, sway: 0.02, breath: 0, shy: 0, worn: 0 });
    w.ball(from, r, { detail: 4, long: 1.3 });
    w.drift(first, from, from.clone().add(path));
    w.framed = framed;
    w.set({ bone: -1 });
  };
  /**
   * Honesty: side twigs that end in panes of silk, the seeds showing through. As in Lunaria a pane is one skin stretched
   * in a wire: a short neck goes on from the twig, the foot is round, the wire runs all round it and leaves in a beak.
   */
  function* coins(w: Weave, h: Head, pts: Vector3[], pose: number, stalk: Body): Slices<void> {
    // Moons, lances or fat hearts, by the plant.
    const n = Math.round(lerp(9, 20, P.count)), purse = s.pick('purse', ['moon', 'lance', 'heart'] as const);
    for (let k = 0; k < n; k++) {
      if (w.due()) yield;
      const id = h.i * 40 + k, t = 0.34 + 0.66 * (k + 0.5) / n, last = k === n - 1, p = along(pts, last ? 0.98 : t, new Vector3()), a = k * 2.4 + h.blown, out = V(Math.cos(a), last ? 1.6 : 0.55, Math.sin(a) * 0.8).normalize(), R = h.R * s.range('coin', 0.24, 0.42, id) * (purse === 'lance' ? 0.6 : 1), j = p.clone().addScaledVector(out, h.R * 0.32), long = s.range('coinL', 1.05, 1.4, id) * (purse === 'lance' ? 1.95 : purse === 'heart' ? 0.92 : 1);
      const down = V(out.x * 0.5, 0.8 - 1.2 * s.u('hang', id), 0.2).normalize(), face = V(0.5 * s.s('cf', id), 0.2 * s.s('cg', id), 1).normalize().applyAxisAngle(UP, 0.35 * pose);
      face.addScaledVector(down, -face.dot(down)).normalize();
      const thin = h.R * 0.012;
      w.set({ colour: stem.clone().lerp(bract, 0.5), layer: 'wax', repeat: 0.1, grain: 0.4, gloss: 0.3, fuzz: 0.1, thick: 0.01, glow: 0, sway: 0.03 * t, worn: 0, phase: id });
      const neck = R * s.range('neck', 0.16, 0.3, id), foot = j.clone().addScaledVector(down, R * 0.2);
      // It runs on into the neck of the pane, and thins out there.
      w.tube([p, p.clone().lerp(j, 0.6).addScaledVector(UP, h.R * 0.03 * s.s('sag', id)), j, foot, foot.clone().addScaledVector(down, neck * 0.8)], (q) => thin * (1.3 - 0.4 * q) * (last ? lerp(0.4, 1, ease(0, 0.25, q)) : 1) * (1 - 0.7 * ease(0.75, 1, q)), { rows: 12, radial: 5 });
      const twig: Body = woven(w);
      // The last one is the stalk itself, going on.
      born(w, stalk, last ? { ring: true, reach: h.R * 0.14 } : { wide: 1.6, reach: h.R * 0.05 });

      const fat = s.range('fat', 0.52, 0.7, id), lop = 0.12 * s.s('lop', id), bowl = 0.1 + 0.12 * s.s('bowl', id), warp = 0.5 * s.s('warp', id), tall2 = R * 2 * long, beak = R * s.range('beak', 0.14, 0.26, id), lean = s.s('lean', id), lap = s.u('lap', id) * TAU;
      const side = new Vector3().crossVectors(down, face), peak = Math.log(0.5) / Math.log(fat), columns = 22, rows = 40, foremost = 5, hindmost = 37;
      /** A place on the pane: `e` across it from wire to wire, `o` from foot (0) to tip (PI). */
      const spot = (e: number, o: number, to: Vector3) => {
        const q = 0.5 - 0.5 * Math.cos(o), r = 1 - (1 - e * e) * Math.sin(o) ** 2;
        const broad = purse === 'heart' ? 1.28 * Math.sqrt(Math.max(0, 1 - (2 * q ** peak - 1) ** 2)) : purse === 'lance' ? Math.sin(o) ** 1.2 : Math.sin(o);
        const half = Math.hypot(R * broad * (1 + e * lop * Math.sin(o) + 0.03 * wob(q * 4 + e, e * 1.5, id)), thin * 0.9), turn = warp * (q - 0.2), x = e * half;
        // Silk dries: a shallow bowl, a slow wave from end to end, and the wire standing a little over it.
        const lift = R * (bowl * e * e * Math.sin(o) + 0.09 * Math.sin(q * 5 + lap) * Math.sin(o) + 0.035 * ease(0.8, 0.97, r) * Math.min(1, broad * 3));
        return to.copy(foot).addScaledVector(down, neck + tall2 * q).addScaledVector(side, x * Math.cos(turn) - lift * Math.sin(turn) + R * 0.12 * lean * q * q).addScaledVector(face, lift * Math.cos(turn) + x * Math.sin(turn));
      };
      // The seeds: flat kidneys pressed in the silk, now on one side and now on the other, each on its thread from the wire; some never filled.
      const m = s.int('inside', 3, 6, id), near = new Vector3(), way = new Vector3();
      const seeds = Array.from({ length: m }, (_, q) => {
        const z = id * 7 + q, hand = (q % 2 ? 1 : -1) * (s.u('hand', id) < 0.5 ? -1 : 1), e = hand * (0.16 + 0.36 * Math.abs(s.s('sx', z))), o = Math.acos(1 - 2 * clamp01(0.16 + 0.68 * (q + 0.5) / m + 0.16 * (s.u('sy', z) - 0.5)));
        return { z, hand, e, o, at: spot(e, o, new Vector3()), hold: spot(hand * 0.96, Math.max(0.5, o - 0.3), new Vector3()), size: Math.min(R * 0.17, tall2 * 0.075) * (s.chance('blind', 0.22, z) ? 0.5 : s.range('sr', 0.85, 1.2, z)) };
      });
      w.set({ colour: silk, layer: 'vein', repeat: R * 2.2, grain: 0.5, gloss: 0.8, fuzz: 0.1, thick: 0.0022, worn: s.chance('torn', 0.3, id) ? 0.5 : 0, glow: s.chance('film', 0.4, id) ? -0.35 : 0 });
      const end = spot(0, Math.PI, new Vector3()), husk = seedTone.clone().lerp(bract, 0.4);
      w.grid(columns, rows, [R * 2, neck + tall2], (u, v, to) => {
        const row = Math.round(v * rows), e = 0.5 * (2 * u - 1) + 0.5 * Math.sin(Math.PI / 2 * (2 * u - 1));
        if (row < foremost) { const f = row / foremost; spot(0, 0, to).lerp(foot, 1 - f).addScaledVector(side, e * thin * (1 - 0.1 * f)); return; }
        if (row > hindmost) { const f = (row - hindmost) / (rows - hindmost); to.copy(end).addScaledVector(down, beak * f).addScaledVector(face, beak * 0.25 * f * f).addScaledVector(side, e * thin * 0.9 * (1 - 0.8 * f)); return; }
        spot(e, Math.PI * (row - foremost) / (hindmost - foremost), to);
      }, false, (ink, u, v, place) => {
        const row = Math.round(v * rows), e = 0.5 * (2 * u - 1) + 0.5 * Math.sin(Math.PI / 2 * (2 * u - 1)), o = Math.PI * clamp01((row - foremost) / (hindmost - foremost)), r = 1 - (1 - e * e) * Math.sin(o) ** 2, wire = ease(0.84, 0.97, r);
        ink.colour.multiplyScalar(1 - 0.12 * ease(-0.3, 0.8, wob(e * 3, v * 7, id + 3))).lerp(husk, 0.12 * ease(0.45, 0.9, r) + 0.62 * wire);
        ink.thick += 0.006 * wire;
        if (wire > 0.4) { ink.worn = 0; ink.glow = 0; }
        // Silk tears between the seeds: it never leaves one hanging in a hole.
        if (ink.worn) for (const q of seeds) {
          near.subVectors(q.at, q.hold);
          const f = clamp01(near.dot(way.subVectors(place, q.hold)) / near.lengthSq()), off = near.multiplyScalar(f).add(q.hold).distanceTo(place);
          ink.worn *= ease(q.size * 1.3, q.size * 1.3 + R * 0.22, off);
        }
      });
      born(w, twig, { ring: true, reach: neck * 0.8, blush: 2.2 });

      const next = new Vector3(), beside = new Vector3();
      for (const { z, hand, e, o, at: here, hold, size } of seeds) {
        spot(e, o + 0.05, next); spot(e + 0.05, o, beside);
        const ahead = next.sub(here).normalize(), across = beside.sub(here).normalize(), up = new Vector3().crossVectors(across, ahead).normalize(), tilt = s.s('st', z);
        ahead.addScaledVector(across, 0.5 * tilt).normalize(); across.crossVectors(ahead, up);
        w.set({ colour: seedTone.clone().lerp(silk, 0.12 + 0.2 * s.u('sv', z)), layer: 'skin', repeat: 0.05, grain: 0.5, gloss: 0.35, fuzz: 0.1, thick: 0.008, worn: 0, glow: 0 });
        w.grid(8, 6, [size * 4, size * 2.6], (u, v, to) => {
          const g = v * Math.PI, c = u * TAU, wide = Math.sin(g) * size;
          to.copy(here).addScaledVector(ahead, -Math.cos(g) * size * 1.12).addScaledVector(across, Math.cos(c) * wide * 0.92 - hand * 0.3 * size * Math.sin(g) ** 3 * Math.max(0, hand * Math.cos(c))).addScaledVector(up, Math.sin(c) * wide * 0.3);
        }, true, (ink, u) => { ink.colour.multiplyScalar(1 - 0.3 * Math.abs(Math.cos(u * TAU))); });
        w.set({ colour: husk.clone().lerp(silk, 0.35), layer: 'wax', grain: 0, gloss: 0.4, thick: 0.002 });
        w.hair(hold, here.clone().sub(hold), here.distanceTo(hold), thin * 0.3, undefined, 2);
      }
      w.set({ glow: 0, worn: 0 });
    }
  }
  /** A teasel: an egg of hooked spines in a cage of long bracts. */
  function* bur(w: Weave, h: Head, X: Vector3, Z: Vector3, pose: number, stalk: Body): Slices<void> {
    const { at, axis } = h, R = h.R * 0.5, long = s.range('burL', 1.1, 2), n = 300, hook = s.range('hook', 0.2, 0.9);
    w.set({ colour: seedTone.clone().multiplyScalar(0.8), layer: 'skin', repeat: 0.1, grain: 0.8, gloss: 0.2, fuzz: 0.4, thick: 0.05, glow: 0 });
    const c0 = at.clone().addScaledVector(axis, R * long * 0.85);
    w.ball(c0, R * 0.62, { detail: 20, axis, long: long * 1.35 });
    const egg: Body = woven(w);
    born(w, stalk, { ring: true, reach: R * 0.3, blush: 1.4 });
    for (let k = 0; k < n; k++) {
      if (w.due()) yield;
      const y = 1 - 2 * (k + 0.5) / n, e = Math.sqrt(1 - y * y), a = k * 2.39996, d = X.clone().multiplyScalar(Math.cos(a) * e).addScaledVector(Z, Math.sin(a) * e).addScaledVector(axis, y * 0.9 + 0.25).normalize();
      const p = c0.clone().addScaledVector(X, Math.cos(a) * e * R * 0.6).addScaledVector(Z, Math.sin(a) * e * R * 0.6).addScaledVector(axis, y * R * 0.62 * long * 1.35);
      w.set({ colour: seedTone.clone().lerp(silk, 0.25 + 0.4 * s.u('spine', k)), layer: 'wax', grain: 0, gloss: 0.6, fuzz: 0.1, thick: 0.004 });
      w.hair(p, d, R * s.range('sl', 0.5, 0.85, k), R * 0.034, axis.clone().multiplyScalar(R * hook * 0.45 + R * 0.12 * pose), 4);
      born(w, egg, { wide: 2.4, reach: R * 0.09, blush: 1.8 });
    }
    for (let k = 0, m = s.int('cage', 6, 11); k < m; k++) {
      const a = k / m * TAU, d = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a)), l = R * s.range('cageL', 1.6, 3.6, k), root = at.clone();
      w.set({ colour: bract, layer: 'paper', repeat: 0.14, grain: 0.8, gloss: 0.35, fuzz: 0.2, thick: 0.008 });
      w.tube([root, root.clone().addScaledVector(d, l * 0.5).addScaledVector(axis, -l * 0.06), root.clone().addScaledVector(d, l * (0.72 - 0.1 * pose)).addScaledVector(axis, l * 0.38), root.clone().addScaledVector(d, l * (0.62 - 0.16 * pose)).addScaledVector(axis, l * 0.85)], (t) => R * 0.06 * (1.05 - t), { rows: 18, radial: 6 });
      born(w, stalk, { wide: 1.3, reach: R * 0.12, blush: 3 });
    }
  }

  function* head(w: Weave, h: Head, pose: number): Slices<void> {
    const { at, axis, R } = h, X = V(1, 0, 0).addScaledVector(axis, -axis.x).normalize(), Z = new Vector3().crossVectors(X, axis);
    const base = { phase: h.i * 2.1, breath: 0.32, shy: 1, pace: 0.8, sway: 0.028, bone: -1, swell: 0, worn: 0 };
    // The stalk.
    const neck = at.clone().addScaledVector(axis, -0.16 * tall);
    const pts = [h.root, h.root.clone().lerp(neck, 0.45).add(V(0.07 * s.s('bow', h.i), 0.03, 0.04 * s.s('bow2', h.i))), neck, at.clone()];
    w.set({ ...base, colour: stem, layer: 'wax', repeat: 0.16, grain: 0.7, gloss: 0.4, fuzz: 0.35, thick: 0.025, glow: 0 });
    w.tube(pts, (t) => R * 0.05 * (1.15 - 0.4 * t), { rows: 44, radial: 10, lump: (u) => 0.05 * Math.cos(u * TAU * 6), dye: (ink, _u, v) => { ink.colour.lerp(bract, 0.7 * v); ink.sway = 0.028 * v * v; } });
    const stalk: Body = woven(w);
    for (let i = 0; i < 40; i++) { const t = s.u('ht', i + h.i * 50), a = s.u('ha', i) * TAU, p = along(pts, t, new Vector3()); w.set({ colour: silk, grain: 0, thick: 0.002, sway: 0.028 * t * t }); w.hair(p, V(Math.cos(a), 0.2, Math.sin(a)), R * s.range('hl', 0.06, 0.16, i), 0.0011); }
    if (kind === 'pots') { pot(w, h, X, Z, pose, stalk); return; }
    if (kind === 'coins') { yield* coins(w, h, pts, pose, stalk); return; }
    if (kind === 'bur') { yield* bur(w, h, X, Z, pose, stalk); return; }
    // The receptacle: a dome dented where each seed sat.
    const r0 = R * 0.15, dome = (e: number, a: number, r = r0) => at.clone().addScaledVector(axis, Math.cos(e) * r * 0.85 + R * 0.02).addScaledVector(X, Math.sin(e) * Math.cos(a) * r).addScaledVector(Z, Math.sin(e) * Math.sin(a) * r);
    const sites = Array.from({ length: count }, (_, i) => { const e = Math.acos(1 - 1.62 * (i + 0.5) / count), a = i * 2.39996; return { e, a }; });
    w.set({ ...base, colour: oklch(0.82, 0.06, 95), layer: 'skin', repeat: 0.1, grain: 0.4, gloss: 0.3, fuzz: 0.2, thick: 0.03 });
    // Past its edge it turns in under itself and runs down into the stalk.
    const brim = 0.74;
    w.grid(44, 32, [TAU * r0, r0 * 2.6], (u, back, out) => {
      const v = 1 - back;
      if (v > brim) {
        const f = (v - brim) / (1 - brim), a = u * TAU, r = lerp(Math.sin(1.9) * r0, R * 0.034, 1 - (1 - f) ** 2.1), y = lerp(Math.cos(1.9) * r0 * 0.85 + R * 0.02, -r0 * 1.15, f ** 1.5);
        out.copy(at).addScaledVector(axis, y).addScaledVector(X, Math.cos(a) * r).addScaledVector(Z, Math.sin(a) * r);
        return;
      }
      const e = v / brim * 1.9, a = u * TAU, dir = V(Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a));
      let pit = 0;
      for (const q of sites) { const dd = dir.x * Math.sin(q.e) * Math.cos(q.a) + dir.y * Math.cos(q.e) + dir.z * Math.sin(q.e) * Math.sin(q.a); if (dd > 0.985) pit = Math.max(pit, (dd - 0.985) / 0.015); }
      out.copy(dome(e, a, r0 * (1 - 0.09 * pit)));
    }, true, (ink, _u, back) => { ink.colour.lerp(bract, 0.8 * ease(0.62, 0.8, 1 - back)); });
    born(w, stalk, { ring: true, reach: r0 * 0.5, blush: 1.6 });
    const cushion: Body = woven(w);
    yield;
    // Bracts, thrown back from under the receptacle.
    const back = lerp(0.6, 1, s.u('back', h.i));
    for (let i = 0; i < 17; i++) {
      const a = i / 17 * TAU, d = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a)), l = R * s.range('bl', 0.32, 0.5, i);
      w.set({ ...base, colour: bract.clone().multiplyScalar(s.range('bc', 0.7, 1.15, i)), layer: 'vein', repeat: 0.12, grain: 0.8, gloss: 0.3, fuzz: 0.2, thick: 0.006 });
      const root = at.clone().addScaledVector(d, R * 0.13).addScaledVector(axis, -R * (0.045 + 0.02 * s.s('bd', i)));
      blade(w, [root, root.clone().addScaledVector(d, l * 0.45).addScaledVector(axis, -l * 0.12 * back), root.clone().addScaledVector(d, l * 0.75).addScaledVector(axis, -l * 0.75 * back)], axis, (t) => l * 0.12 * (0.55 + 1.5 * t) * (1 - t) ** 0.95 + 0.0006, { columns: 4, rows: 10, cup: () => -0.3, twist: () => 0.35 * s.s('bt', i), dye: (ink, _u, v) => { ink.colour.multiplyScalar(1 - 0.3 * ease(0.75, 1, v)); } });
      born(w, cushion, { wide: 1.25, reach: l * 0.16, blush: 2.2 });
    }
    let kept = 0;
    for (let i = 0; i < sites.length; i++) {
      if (w.due()) yield;
      const { e, a } = sites[i];
      // The wind takes them from one side.
      const gone = 0.5 + 0.5 * Math.cos(a - h.blown) * Math.sin(e) + 0.22 * s.s('gone', i + h.i * 200) > h.full * 1.12;
      if (gone) continue;
      kept++;
      const foot = dome(e, a, r0 * 0.96), d = foot.clone().sub(at.clone().addScaledVector(axis, -r0 * 0.25)).normalize().addScaledVector(X, 0.07 * s.s('jx', i)).addScaledVector(Z, 0.07 * s.s('jz', i)).normalize();
      w.set({ ...base, phase: base.phase + (i * 0.7 + Math.PI) % TAU - Math.PI, sway: 0.03 });
      const spread = clamp01(s.range('spread', 0.8, 1, i) - 0.3 * pose);
      const perch = seed(w, foot.addScaledVector(d, pose * R * 0.03), d.addScaledVector(axis, -0.07 * pose).normalize(), R, spread, i, base);
      if (i % 11 === 0 && s.chance('dew', 0.5, i)) dew(w, perch, d, R * 0.022, w.ink.colour);
    }
    void kept;
    // Those on their way.
    const flying = h.full > 0.1 ? 9 : 3;
    for (let i = 0; i < flying; i++) {
      if (w.due()) yield;
      const id = i + h.i * 20 + 700, e = 0.4 + s.u('fe', id), a = h.blown + 0.9 * s.s('fa', id), foot = dome(e, a, R * 0.5);
      const first = w.count, framed = w.framed, d = V(0.25 * s.s('fx', id), 1, 0.25 * s.s('fz', id)).normalize();
      w.framed = false;
      w.set({ bone: -2, phase: (i + 0.5 * s.u('fp', id)) / flying, pace: 0.72, sway: 0.16, breath: 0, shy: 0, swell: 0, worn: 0 });
      const low = foot.clone().addScaledVector(d, -R * 0.4);
      seed(w, low, d, R, 1, id);
      const blow = V(0.95 * Math.sign(Math.cos(h.blown) || 1), 0, 0.25);
      w.drift(first, foot, foot.clone().add(blow).add(V(0.5 * s.s('dx', id), 0.35 + 0.5 * s.u('dy', id), 0.5 * s.s('dz', id))));
      w.framed = framed;
      w.set({ bone: -1 });
    }
  }

  return {
    *draw(w, pose) {
      for (const h of heads) { yield* head(w, h, pose); w.tally++; }
      // A few toothed leaves at the foot.
      for (let i = 0, n = s.int('leaves', 3, 7); i < n; i++) {
        const a = i * 2.4 + s.u('turn') * 6, d = V(Math.cos(a), 0, Math.sin(a)), l = tall * s.range('ll', 0.3, 0.55, i);
        w.set({ colour: stem.clone().multiplyScalar(0.8), layer: 'vein', repeat: 0.22, grain: 0.8, gloss: 0.35, fuzz: 0.2, thick: 0.012, worn: s.chance('eaten', 0.35, i) ? 0.5 : 0, phase: i, sway: 0.006, breath: 0.4, shy: 0.4, pace: 1 });
        blade(w, [0, 0.35, 0.7, 1].map((t) => V(0, 0.01, 0).addScaledVector(d, l * t).addScaledVector(UP, l * 0.35 * Math.sin(t * 2.6))), UP, (t) => l * 0.15 * Math.sin(Math.PI * clamp01(0.06 + 0.9 * t ** 1.4)) ** 0.8 + 0.004, { columns: 8, rows: 30, cup: () => 0.3, ruffle: 0.1, salt: i, margin: (e, t) => 1 - 0.55 * Math.abs(e) * ((t * 7) % 1), dye: (ink, u) => { ink.colour.multiplyScalar(1 - 0.3 * Math.exp(-(((u - 0.5) * 14) ** 2))); } });
      }
    },
    skin: new Color(0.9, 0.86, 0.8), inner: seedTone,
    place: s.pick('place', ['dawn', 'glade', 'alp', 'birch', 'dawn', 'desert'] as const),
    open: 0.16,
    roots: heads.map((h) => ({ at: h.root.clone().setY(0), radius: h.R * 0.06 })),
    focus: heads[0].at.clone().add(V(0, 0, heads[0].full > 0.3 ? heads[0].R * 0.7 : 0.05)),
    view: V(0.25 * s.s('viewX'), s.range('view', 0.04, 0.26), 1),
  };
};
