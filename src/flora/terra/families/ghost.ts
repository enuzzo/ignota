import { ghostCount } from '../../../genome/landCounts';
import { Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { along } from '../../shapes';
import { blade, clamp01, ease, lerp, TAU, trumpet, V, wob } from '../props';
import { born, spot, woven, type Body } from '../born';
import type { Builder } from '../specimen';
import { UP, type Weave } from '../weave';
import type { Slices } from '../../../slices';

/**
 * Exsanguia: plants that make no green, fed by another. Nodding pipes of wax, lanterns with
 * three arms, scaled cones, spikes, red thread wound on a host, one great fleshy star. Without
 * chlorophyll the light goes straight through.
 */
const LIVERIES = [
  { wax: [0.95, 0.015, 90], blush: [0.8, 0.07, 10], age: [0.35, 0.04, 40], heart: [0.8, 0.13, 80] },
  { wax: [0.82, 0.1, 15], blush: [0.56, 0.18, 10], age: [0.36, 0.09, 20], heart: [0.93, 0.05, 80] },
  { wax: [0.84, 0.11, 75], blush: [0.65, 0.17, 45], age: [0.4, 0.08, 50], heart: [0.55, 0.2, 25] },
  { wax: [0.8, 0.07, 300], blush: [0.5, 0.15, 310], age: [0.34, 0.06, 320], heart: [0.88, 0.1, 95] },
  { wax: [0.86, 0.05, 215], blush: [0.55, 0.12, 245], age: [0.32, 0.05, 260], heart: [0.8, 0.14, 55] },
  { wax: [0.6, 0.19, 28], blush: [0.42, 0.17, 18], age: [0.3, 0.08, 20], heart: [0.9, 0.05, 85] },
] as const;

export const ghost: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 9 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const wax = c(L.wax), blush = c(L.blush), age = c(L.age), heart = c(L.heart);
  const { habit, hosts, n: many } = ghostCount(s);
  const tall = lerp(0.8, 1.25, P.tall), roots: { at: Vector3; radius: number }[] = [];
  const live = (w: Weave, i: number, sway = 0.02) => w.set({ colour: wax, layer: 'wax', repeat: 0.16, grain: 0.55, gloss: 0.5, fuzz: 0.12, thick: 0.02, worn: 0, glow: 0.05, swell: 0, phase: i * 1.7, sway, breath: 0.35, shy: 1, pace: 0.7, bone: -1 });

  interface Stem { root: Vector3; h: number; lean: Vector3; i: number; nod: number; old: boolean }
  const stems: Stem[] = [];
  const crowd = habit === 'threads' || habit === 'star' ? 1 : many;
  for (let i = 0; i < crowd; i++) {
    const a = i * 2.4 + s.u('turn') * 6, r = { pipes: 0.075, lantern: 0.27, threads: 0, cones: 0.17, star: 0, spikes: 0.13 }[habit] * Math.sqrt(i);
    const root = V(Math.cos(a) * r, -0.02, Math.sin(a) * r * 0.85), old = habit !== 'threads' && s.chance('old', 0.16, i);
    stems.push({ root, h: tall * { pipes: 0.85, lantern: 0.42, threads: 1.3, cones: 0.42, star: 0.2, spikes: 0.95 }[habit] * s.range('h', 0.5, 1.05, i) , lean: V(root.x * 0.9 + 0.12 * s.s('lx', i), 0, root.z * 0.7 + 0.1 * s.s('lz', i)), i, nod: old ? 0 : s.range('nod', 0.65, 1.15, i), old });
    roots.push({ at: root.clone().setY(0), radius: habit === 'cones' ? 0.06 : 0.02 });
  }

  const scale = (w: Weave, at: Vector3, up: Vector3, out: Vector3, l: number, wide: number, open: number) => blade(w, [at, at.clone().addScaledVector(up, l * 0.5).addScaledVector(out, l * 0.12), at.clone().addScaledVector(up, l * 0.95).addScaledVector(out, l * (0.12 + open))], out, (t) => wide * Math.sin(Math.PI * clamp01(0.22 + 0.76 * t)) ** 0.7, { columns: 5, rows: 8, cup: () => -0.45, dye: (ink, _u, v) => { ink.colour.lerp(blush, 0.4 * ease(0.3, 1, v)).lerp(age, 0.55 * ease(0.8, 1, v)); ink.thick = lerp(0.012, 0.004, v); } });

  const girth = s.range('girth', 0.65, 1.35), bell = s.range('bellK', 0.75, 1.55);
  function* pipe(w: Weave, q: Stem, pose: number): Slices<void> {
    const th = 0.021 * lerp(0.8, 1.35, P.size) * (0.7 + 0.5 * q.h), a = Math.atan2(q.lean.z, q.lean.x) + s.s('face', q.i), d = V(Math.cos(a), 0, Math.sin(a));
    const top = q.root.clone().add(q.lean).setY(q.h), nod = q.nod * (1 - 0.3 * pose), R = Math.max(0.13 * q.h * nod, th * girth * 1.7);
    const pts = [q.root, q.root.clone().lerp(top, 0.5).add(V(0.03 * s.s('bow', q.i), 0, 0)), top];
    if (nod > 0) for (let k = 1; k <= 4; k++) { const g = k / 4 * 2.6 * nod; pts.push(top.clone().addScaledVector(d, R * (1 - Math.cos(g))).addScaledVector(UP, R * Math.sin(g))); }
    live(w, q.i, 0.022);
    if (q.old) w.set({ colour: age, layer: 'paper', gloss: 0.25, glow: 0, fuzz: 0.3 });
    w.tube(pts, (t) => th * girth * (1.15 - 0.62 * t + 0.16 * ease(0.9, 1, t)), { rows: 40, radial: 12, dye: (ink, _u, v) => { ink.sway = 0.022 * v * v; if (!q.old) ink.colour.lerp(blush, 0.45 * ease(0.35, 0, v)); } });
    const stem = woven(w);
    for (let k = 0; k < 11; k++) {
      const t = 0.05 + 0.8 * k / 11, p = along(pts, t, new Vector3()), up = along(pts, t + 0.03, new Vector3()).sub(p).normalize(), g = k * 2.4, o = V(Math.cos(g), 0, Math.sin(g)).addScaledVector(up, 0); o.addScaledVector(up, -o.dot(up)).normalize();
      w.set({ sway: 0.022 * t * t });
      scale(w, p.addScaledVector(o, th * 0.7), up, o, 0.075 * s.range('sl', 0.7, 1.3, k) * (0.6 + 0.5 * q.h), 0.022 * s.range('sw', 0.7, 1.2, k + q.i * 11), s.range('so', 0, 0.2, k + q.i * 11));
      born(w, stem, { wide: 1.25, reach: 0.02, blush: 1.8 });
    }
    // The bell: five petals round a ring of stamens, mouth down; upright once it has set seed.
    const n = pts.length, mouth = pts[n - 1].clone().sub(pts[n - 2]).normalize(), x = V(mouth.y, mouth.z, mouth.x).cross(mouth).normalize(), y = new Vector3().crossVectors(mouth, x), base = pts[n - 1], l = 0.19 * (0.65 + 0.4 * q.h) * bell * s.range('bell', 0.85, 1.2, q.i), flare = s.range('flare', 0.03, 0.4);
    w.set({ sway: 0.022 });
    if (q.old) { w.turn(base, mouth, [[th, -0.01], [l * 0.3, l * 0.16], [l * 0.34, l * 0.5], [l * 0.12, l * 0.72], [l * 0.16, l * 0.8], [0.001, l * 0.8]], { rows: 20, radial: 25, lump: (u) => 0.08 * Math.cos(u * TAU * 5), dye: (ink, u, v) => { if (v < 0.75 && Math.abs(Math.sin(u * Math.PI * 5)) < 0.12) ink.colour.multiplyScalar(0.3); } }); born(w, stem, { ring: true, reach: l * 0.16 }); return; }
    for (let k = 0; k < 5; k++) {
      const g = k / 5 * TAU, o = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g));
      w.set({ colour: wax, thick: 0.008, layer: 'vein', repeat: 0.22, grain: 0.4 });
      blade(w, [base.clone().addScaledVector(o, th * 0.5), base.clone().addScaledVector(mouth, l * 0.4).addScaledVector(o, l * 0.3), base.clone().addScaledVector(mouth, l * 0.8).addScaledVector(o, l * (0.31 + 0.05 * pose)), base.clone().addScaledVector(mouth, l).addScaledVector(o, l * (0.33 + flare))], o, (t) => l * 0.235 * Math.sin(Math.PI * clamp01(0.16 + 0.74 * t)) ** 0.55, { columns: 8, rows: 16, cup: () => -0.32, ruffle: 0.12, salt: k + q.i, dye: (ink, _u, v) => { ink.colour.lerp(blush, 0.5 * ease(0.7, 1, v)); } });
      born(w, stem, { ring: true, reach: l * 0.22, blush: 2 });
    }
    if (w.due()) yield;
    for (let k = 0; k < 10; k++) {
      const g = k / 10 * TAU, o = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)), tip = base.clone().addScaledVector(mouth, l * 0.86).addScaledVector(o, l * 0.17);
      w.set({ colour: wax, layer: 'wax', grain: 0, thick: 0.004 }); w.hair(base, tip.clone().sub(base), tip.distanceTo(base), 0.0034);
      w.set({ colour: heart, gloss: 0.3 }); w.ball(tip, l * s.range('anther', 0.036, 0.05, k + q.i * 10), { detail: 11, axis: mouth, long: 1.35 });
    }
  }

  const pot = s.pick('pot', [0, 0.38, -0.22]), ribs = s.pick('ribs', [6, 12, 20]), relief = s.range('relief', 0.02, 0.11), arms = s.int('arms', 3, 5);
  function* lantern(w: Weave, q: Stem, pose: number): Slices<void> {
    const R = 0.17 * tall * s.range('lr', 0.7, 1.15, q.i), at = q.root.clone().setY(q.h * 0.4), up = UP.clone().addScaledVector(q.lean, 0.5).normalize(), spin = s.u('ls', q.i) * TAU, X = V(1, 0, 0).addScaledVector(up, -up.x).normalize(), Z = new Vector3().crossVectors(X, up);
    live(w, q.i, 0.008);
    w.tube([q.root, q.root.clone().lerp(at, 0.5), at.clone().addScaledVector(up, 0.01)], (t) => R * lerp(0.16, 0.24, t), { rows: 12, radial: 10 });
    const stem = woven(w);
    for (let k = 0; k < 5; k++) { const g = k * 2.4, o = X.clone().multiplyScalar(Math.cos(g)).addScaledVector(Z, Math.sin(g)); scale(w, q.root.clone().lerp(at, 0.2 + k * 0.17).addScaledVector(o, R * 0.14), up, o, R * 0.5 * s.range('ll', 0.75, 1.2, k + q.i * 5), R * 0.16, 0.25 + 0.15 * s.s('lo', k + q.i * 5)); born(w, stem, { wide: 1.3, reach: R * 0.12, blush: 1.8 }); }
    w.set({ layer: 'vein', repeat: 0.3, thick: 0.007, grain: 0.5, glow: 0.12 });
    // An urn, a flat purse or a flask; ribbed or smooth; three to five arms.
    w.turn(at, up, [[R * 0.2, 0], [R * (0.72 + pot), R * 0.35], [R * (0.82 + pot), R * 0.95], [R * (0.58 - pot * 0.5), R * 1.5], [R * 0.72, R * 1.68], [R * 0.5, R * 1.62], [R * 0.34, R * 1.5], [R * 0.36, R * 1.2]], { rows: 44, radial: 60, spin, lump: (u, v) => relief * Math.cos(u * TAU * ribs) * ease(0, 0.2, v) * ease(0.75, 0.6, v), dye: (ink, u, v) => {
      ink.colour.lerp(blush, 0.75 * ease(0.4, 1, Math.cos(u * TAU * ribs) * 0.5 + 0.5) * ease(0.05, 0.4, v)).lerp(heart, 0.9 * ease(0.62, 0.72, v)); if (v > 0.85) { ink.colour.multiplyScalar(0.4); ink.glow = 0; }
    } });
    born(w, stem, { ring: true, reach: R * 0.2, blush: 1.5 });
    const urn: Body = woven(w);
    // Three arms rise from the rim, meet over the mouth, and let long tails go.
    const apex = at.clone().addScaledVector(up, R * lerp(3.0, 2.75, pose) * s.range('apex', 0.85, 1.25)), tails = s.range('tails', 0.2, 1.7);
    for (let k = 0; k < arms; k++) {
      if (w.due()) yield;
      const g = spin + k / arms * TAU, o = X.clone().multiplyScalar(Math.cos(g)).addScaledVector(Z, Math.sin(g)), base = at.clone().addScaledVector(up, R * 1.62).addScaledVector(o, R * 0.62);
      w.set({ colour: blush, layer: 'wax', gloss: 0.6, thick: 0.012, glow: 0.05 });
      blade(w, [base, base.clone().addScaledVector(up, R * 0.6).addScaledVector(o, R * 0.42), apex.clone().addScaledVector(up, -R * 0.25).addScaledVector(o, R * 0.38), apex.clone().addScaledVector(o, R * 0.06)], o, (t) => R * 0.17 * (1.25 - t), { columns: 6, rows: 20, cup: () => -0.4, dye: (ink, _u, v) => { ink.colour.lerp(heart, 0.7 * ease(0.6, 1, v)); } });
      born(w, urn, { wide: 1.45, reach: R * 0.3, blush: 1.8 });
      w.set({ colour: heart, thick: 0.006 });
      w.tube([apex.clone().addScaledVector(o, R * 0.05), apex.clone().addScaledVector(up, R * 0.35 * tails).addScaledVector(o, R * 0.3), apex.clone().addScaledVector(up, R * 0.6 * tails).addScaledVector(o, R * 0.9 * tails), apex.clone().addScaledVector(up, R * (0.2 + 0.2 * pose) * tails).addScaledVector(o, R * 1.35 * tails)], (t) => R * 0.05 * (1.08 - t), { rows: 22, radial: 6, dye: (ink, _u, v) => { ink.sway = 0.03 * v; } });
      w.ball(base.clone().addScaledVector(up, R * 0.06), R * 0.1, { detail: 6 });
      born(w, urn, { wide: 1, reach: R * 0.06 });
    }
    w.set({ colour: heart }); w.ball(apex, R * 0.13, { detail: 8 });
  }

  function* cone(w: Weave, q: Stem, pose: number): Slices<void> {
    const H = q.h * 1.15, R = 0.095 * lerp(0.85, 1.4, P.size) * s.range('cr', 0.8, 1.15, q.i), up = UP.clone().addScaledVector(q.lean, 0.7).normalize(), X = V(1, 0, 0).addScaledVector(up, -up.x).normalize(), Z = new Vector3().crossVectors(X, up), n = Math.round(46 + 60 * H);
    live(w, q.i, 0.004);
    const tone = q.old ? age : wax;
    w.set({ colour: tone });
    const prof = (t: number) => R * (0.72 + 0.42 * Math.sin(Math.PI * (0.15 + 0.7 * t))) * Math.sqrt(clamp01((1.03 - t) * 4));
    w.tube([q.root, q.root.clone().addScaledVector(up, H * 0.5), q.root.clone().addScaledVector(up, H)], (t) => prof(t) * 0.8, { rows: 16, radial: 14 });
    const axis: Body = woven(w);
    for (let k = 0; k < n; k++) {
      if (w.due()) yield;
      const t = k / n, g = k * 2.39996, o = X.clone().multiplyScalar(Math.cos(g)).addScaledVector(Z, Math.sin(g)), p = q.root.clone().addScaledVector(up, H * t).addScaledVector(o, prof(t) * 0.72), l = R * lerp(1.25, 0.75, t);
      w.set({ colour: tone, layer: q.old ? 'paper' : 'wax', repeat: 0.1, grain: 0.7, thick: 0.01, gloss: q.old ? 0.2 : 0.5 });
      scale(w, p, up.clone().addScaledVector(o, 0.25).normalize(), o, l, R * 0.42, 0.1 + 0.3 * s.u('gape', q.i * 200 + k) + (s.chance('bloom', 0.35, q.i) ? 0.25 * (1 - pose) : 0));
      born(w, axis, { wide: 1.15, reach: l * 0.18, blush: 1.4 });
      // Hooded flowers push out between the scales.
      if (!q.old && t > 0.3 && t < 0.92 && k % 3 === 0) {
        const f = p.clone().addScaledVector(o, R * 0.22).addScaledVector(up, l * 0.5), out = o.clone().addScaledVector(up, 0.35).normalize(), heel = q.root.clone().addScaledVector(up, H * t + l * 0.2).addScaledVector(o, prof(t) * 0.7);
        w.set({ colour: heart, layer: 'wax', thick: 0.007, gloss: 0.55 });
        const m = s.range('tubeL', 0.8, 1.2, q.i * 200 + k), c = s.range('tubeW', 0.85, 1.15, q.i * 200 + k);
        trumpet(w, [heel, f, f.clone().addScaledVector(out, R * 0.4 * m), f.clone().addScaledVector(out, R * 0.62 * m).addScaledVector(up, -R * 0.12 * m)], (v) => R * c * (0.09 + 0.04 * Math.sin(Math.PI * clamp01(v * 1.4 - 0.4)) + 0.075 * v * v), { rows: 10, columns: 12, deep: 0.22, salt: k, dye: (ink, _u, v, inside) => { ink.colour.lerp(blush, 0.6 * v); if (inside) ink.colour.multiplyScalar(0.7); } });
        const throat = spot(w, 0.5, 0.99);
        born(w, axis, { wide: 1.3, reach: l * 0.16, blush: 1.4 });
        w.set({ ...throat.moves }); 
        // The style rises from the heart of the flower and goes out through the whole tube: begun in its throat it stood by itself.
        w.tube([heel, f, f.clone().addScaledVector(out, R * 0.4 * m), f.clone().addScaledVector(out, R * (0.2 * m + 0.55)).addScaledVector(up, -R * 0.12)], (v) => 0.0035 * (1 - 0.8 * v), { rows: 6, radial: 4 });
      }
    }
  }

  function* spike(w: Weave, q: Stem, pose: number): Slices<void> {
    const top = q.root.clone().add(q.lean.clone().multiplyScalar(0.6)).setY(q.h * 1.15), pts = [q.root, q.root.clone().lerp(top, 0.5).add(V(0.04 * s.s('bow', q.i), 0, 0)), top], th = 0.017 * (0.8 + 0.5 * P.size), n = Math.round(22 + 18 * q.h), gape = s.range('gape', 0.4, 1);
    live(w, q.i, 0.022);
    if (q.old) w.set({ colour: age, layer: 'paper', glow: 0 });
    else w.set({ colour: blush });
    w.tube(pts, (t) => th * (1.2 - 0.75 * t), { rows: 34, radial: 10, dye: (ink, _u, v) => { ink.sway = 0.022 * v * v; ink.colour.lerp(wax, 0.5 * v); } });
    const stem = woven(w);
    for (let k = 0; k < n; k++) {
      if (w.due()) yield;
      const t = 0.32 + 0.66 * k / n, p = along(pts, t, new Vector3()), g = k * 2.39996, o = V(Math.cos(g), 0.25 + 0.5 * t, Math.sin(g)).normalize(), l = 0.12 * (1.15 - 0.75 * ease(0.3, 1, t)) * s.range('fl', 0.85, 1.15, k), bud = t > 0.86;
      w.set({ sway: 0.022 * t * t, colour: q.old ? age : wax, layer: 'vein', repeat: 0.12, grain: 0.5, thick: 0.006 });
      const tip = p.clone().addScaledVector(o, l).addScaledVector(UP, -l * 0.14);
      const path = [p, p.clone().addScaledVector(o, l * 0.5).addScaledVector(UP, l * 0.12), tip], id = k + q.i * 60;
      if (bud) w.tube(path, (v) => l * 0.16 * Math.sin(Math.PI * clamp01(0.2 + 0.8 * v)), { rows: 9, radial: 10, dye: (ink, _u, v) => { if (!q.old) ink.colour.lerp(blush, 0.7 * v * v); } });
      // Gone to seed, it is a dry pod that has split at the top, no two the same.
      else if (q.old) trumpet(w, path, (v) => l * s.range('podR', 0.8, 1.2, id) * (0.08 + 0.11 * Math.sin(Math.PI * clamp01(0.06 + 0.78 * v))), { rows: 11, lobes: 3, deep: s.range('podD', 0.3, 0.75, id), pinch: s.range('podP', 0.05, 0.5, id), salt: id * 1.9, dye: (ink, _u, _v, inside) => { if (inside) ink.colour.multiplyScalar(0.45); } });
      else trumpet(w, path, (v) => l * lerp(0.09, 0.2, v ** 1.5), { rows: 10, deep: 0.16, salt: id, dye: (ink, _u, v, inside) => { ink.colour.lerp(blush, 0.7 * v * v); if (inside) ink.colour.multiplyScalar(0.82); } });
      born(w, stem, { wide: 1.5, reach: l * 0.2 });
      // The lobes go on from the lip in its own colour: a foot of theirs would be too small to see and there are a thousand of them.
      const mouth = wax.clone().lerp(blush, 0.7);
      const lip = bud || q.old ? [] : Array.from({ length: 24 }, (_, a) => ({ edge: spot(w, a / 24, 0.7).at, wall: spot(w, a / 24, 0.6).at.lerp(spot(w, a / 24, 0.8).at, 0.5) }));
      if (!bud && !q.old) for (let e = 0; e < 5; e++) {
        const m = e / 5 * TAU, x = V(o.z, 0, -o.x).normalize(), y = new Vector3().crossVectors(o, x), r = x.multiplyScalar(Math.cos(m)).addScaledVector(y, Math.sin(m));
        w.set({ colour: e === 0 ? heart : blush });
        // From between the two walls of the tube and out of its very edge, wherever that waves to; narrow there, for the wall is round.
        const { edge: hem, wall: hold } = lip.reduce((a, b) => (b.edge.clone().sub(tip).normalize().dot(r) > a.edge.clone().sub(tip).normalize().dot(r) ? b : a));
        blade(w, [hold.clone(), hem.clone().addScaledVector(r, l * 0.005), tip.clone().addScaledVector(r, l * 0.32).addScaledVector(o, l * 0.12), tip.clone().addScaledVector(r, l * (0.3 + 0.22 * gape * (1 - pose))).addScaledVector(o, l * 0.24)], r.clone().negate(), (v) => l * 0.12 * s.range('lobeW', 0.85, 1.2, e + id * 5) * lerp(0.16, 1, ease(0, 0.4, v)) * Math.sqrt(clamp01((1 - v) * 1.8)), { columns: 4, rows: 6, cup: () => 0.3, dye: (ink, _u, v) => { ink.colour.lerp(mouth, 0.92 * ease(0.5, 0, v)); } });
      }
      w.set({ colour: q.old ? age : blush }); scale(w, p, o, UP.clone().multiplyScalar(-1), l * 0.6, l * 0.12, 0.2); born(w, stem, { wide: 1.3, reach: l * 0.12, blush: 1.8 });
    }
  }

  function* threads(w: Weave, pose: number): Slices<void> {
    // The host: a green stem that still stands.
    const H = 1.35 * tall, green = oklch(0.52, 0.11, 130);
    for (let h = 0; h < hosts; h++) {
      const x0 = (h - (hosts - 1) / 2) * 0.34, lean = 0.2 * s.s('hostLean', h), k = h ? 0.8 : 1, host = [V(x0, -0.02, -0.05 * h), V(x0 + lean * 0.4, H * 0.5 * k, 0.03), V(x0 + lean, H * k, -0.03)], hr = 0.024;
      live(w, h, 0.02);
      w.set({ colour: green, layer: 'vein', repeat: 0.2, gloss: 0.35, fuzz: 0.4, glow: 0, shy: 0.4 });
      w.tube(host, (t) => hr * (1.15 - 0.5 * t), { rows: 40, radial: 10, dye: (ink, _u, v) => { ink.sway = 0.02 * v * v; } });
      const stem: Body = woven(w);
      if (w.due()) yield;
      for (let i = 0; i < 7; i++) {
        const t = 0.2 + 0.78 * i / 7, p = along(host, t, new Vector3()), a = i * 2.4 + h, d = V(Math.cos(a), 0, Math.sin(a)), l = 0.3 * s.range('leaf', 0.7, 1.2, i + h * 9);
        w.set({ colour: green.clone().lerp(oklch(0.7, 0.12, 95), 0.5 * s.u('sick', i + h * 9)), worn: s.chance('eaten', 0.4, i + h * 9) ? 0.5 : 0, thick: 0.007, sway: 0.02 * t });
        blade(w, [p, p.clone().addScaledVector(d, l * 0.5).addScaledVector(UP, l * 0.22), p.clone().addScaledVector(d, l).addScaledVector(UP, -l * 0.12)], UP, (v) => l * (0.2 * Math.sin(Math.PI * clamp01(0.95 * (v - 0.16) / 0.84 + 0.04)) ** 0.8 * ease(0.1, 0.3, v) + 0.018 * (1 - v)), { columns: 8, rows: 16, cup: () => 0.3, ruffle: 0.1, salt: i });
        born(w, stem, { wide: 2.2, reach: l * 0.1, blush: 3 });
      }
      w.set({ worn: 0 });
      // Red thread, wound tight, loosening to search the air.
      const strands = s.int('strands', 2, 4, h);
      for (let k = 0; k < strands; k++) {
        w.tally++;
        const pts: Vector3[] = [], from = 0.03 + 0.12 * k, to = s.range('climb', 0.65, 0.97, k + h * 5), turns = s.range('turns', 5, 11, k + h * 5), n = Math.round(turns * 9), a0 = k * 2.1;
        for (let i = 0; i <= n; i++) {
          const t = lerp(from, to, i / n), p = along(host, t, new Vector3()), a = a0 + i / n * turns * TAU, loose = 0.007 + 0.022 * (0.5 + 0.5 * Math.sin(i * 0.23 + k)) ** 3;
          pts.push(p.add(V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(hr * (1.15 - 0.5 * t) + loose)));
        }
        const last = pts[n], a = a0 + turns * TAU, d = V(Math.cos(a + 0.8), 0.5, Math.sin(a + 0.8)).normalize();
        for (let i = 1; i <= 6; i++) pts.push(last.clone().addScaledVector(d, i * 0.055).add(V(0.045 * Math.sin(i * 1.2 + pose * 1.1), 0.02 * i, 0.045 * Math.cos(i * 1.2 + pose))));
        w.set({ colour: wax, layer: 'wax', repeat: 0.1, grain: 0.35, gloss: 0.75, thick: 0.009, glow: 0.05, fuzz: 0, shy: 1 });
        w.tube(pts, (t) => 0.0098 * (1.05 - 0.6 * ease(0.85, 1, t)), { rows: n * 2 + 14, radial: 7, dye: (ink, _u, v) => { ink.colour.lerp(blush, 0.5 + 0.5 * Math.sin(v * 30)); ink.sway = 0.02 * lerp(from, to, v) ** 2 + 0.05 * ease(0.9, 1, v); } });
        for (let i = 0, m = s.int('knots', 2, 5, k + h * 5); i < m; i++) {
          if (w.due()) yield;
          const here = Math.round(n * (0.15 + 0.75 * s.u('knot', i + k * 9 + h * 40))), at = pts[here], out = at.clone().sub(along(host, lerp(from, to, 0.5), new Vector3())).setY(0).normalize(), R = s.range('knotR', 0.05, 0.1, i + k * 9);
          for (let e = 0; e < 16; e++) {
            const g = e * 2.4, y = 1 - (e + 0.5) / 9, q = Math.sqrt(Math.max(0, 1 - y * y)), dd = V(Math.cos(g) * q, y, Math.sin(g) * q).addScaledVector(out, 0.7).normalize(), r = R * 0.27 * s.range('beadR', 0.72, 1.2, e + i * 20), p = at.clone().addScaledVector(dd, R * 0.72);
            w.set({ colour: s.pick('bead', [wax, heart, heart.clone().lerp(wax, 0.5)], e + i * 20), layer: 'wax', gloss: 0.55, thick: 0.01, sway: 0.02 * lerp(from, to, here / n) ** 2 });
            // A bell no wider than its share of the knot, five pointed lobes turned out, the throat deep in colour.
            w.turn(p, dd, [[r * 0.16, -R * 0.72], [r * 0.7, -r * 0.7], [r * 0.72, r * 0.1], [r * 0.6, r * 0.45], [r * 1.12, r * (0.85 - 0.15 * pose)], [r * 0.5, r * 0.4], [0.001, -r * 0.1]], { rows: 9, radial: 10, spin: e * 1.3, lump: (u, v) => 0.34 * ease(0.5, 0.68, v) * ease(0.95, 0.75, v) * Math.cos(u * TAU * 5), dye: (ink, _u, v) => { ink.colour.lerp(blush, 0.75 * ease(0.74, 0.95, v)); } });
          }
        }
      }
    }
  }

  function* star(w: Weave, pose: number): Slices<void> {
    const R = 0.62 * lerp(0.85, 1.2, P.size), n = many, H = 0.12, warts = s.range('warts', 0.3, 1), curl = s.range('curl', -0.2, 0.45);
    live(w, 0, 0);
    // The cup first: a flank the lobes leave from, a domed roof with one round door, a dark room, and in it the disc with its spikes.
    const r = R * 0.42, mouth = s.range('mouth', 0.4, 0.62) * (1 - 0.22 * pose), top = H + r * 0.56, lid = wax.clone().lerp(blush, 0.75), dark = heart.clone().lerp(age, 0.55).multiplyScalar(0.5);
    w.set({ colour: lid, layer: 'skin', repeat: 0.34, grain: 0.7, thick: 0.03, gloss: 0.5, fuzz: 0.15 });
    w.turn(V(0, -0.03, 0), UP, [[r * 0.9, 0], [r * 1.08, H * 0.9], [r * 1.02, H + r * 0.2], [r * 0.84, H + r * 0.44], [r * (0.42 + mouth * 0.5), top], [r * mouth * 1.02, top + r * 0.02], [r * mouth, top - r * 0.05], [r * mouth * 1.2, top - r * 0.14], [r * 0.88, H + r * 0.1], [r * 0.7, H * 0.45], [r * 0.36, H * 0.6], [r * 0.36, H + r * 0.02], [r * 0.5, H + r * 0.13], [r * 0.4, H + r * 0.18], [0.001, H + r * 0.15]], { rows: 72, radial: 56, lump: (u, v) => 0.022 * wob(Math.cos(u * TAU) * 3, Math.sin(u * TAU) * 3 + v * 2, 3) + 0.012 * wob(u * TAU * 4, v * 26, 5), dye: (ink, u, v) => {
      // Pale blisters on the roof, windows in rings on the wall inside.
      const roof = ease(0.2, 0.28, v) * ease(0.42, 0.36, v), room = ease(0.41, 0.47, v), wall = room * ease(0.62, 0.56, v), m = ease(0.1, 0.5, wob(u * TAU * 3, v * 60, 2) + 0.35 * Math.sin(u * TAU * 13 + 3 * Math.sin(v * 50)));
      ink.colour.lerp(heart, 0.6 * m * roof * warts).lerp(blush, 0.6 * ease(0.33, 0.4, v)).lerp(dark, room * 0.92).lerp(wax, 0.4 * wall * ease(0.3, 0.8, Math.sin(u * TAU * 17) * Math.sin(v * 90)));
      ink.colour.lerp(heart, 0.7 * ease(0.8, 0.88, v)); ink.gloss = 0.5 + 0.2 * room; ink.glow = 0.05 * (1 - room); } });
    const cup = woven(w), floor = w.nets.length - 3;
    for (let k = 0; k < 34; k++) {
      const a = k * 2.4, g = spot(w, ((a / TAU) % 1 + 1) % 1, 1 - 0.1 * Math.sqrt((k + 0.5) / 34), floor, UP), lean = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(r * 0.05 * Math.sqrt(k / 34)), l = r * s.range('sh', 0.3, 0.48, k) * 0.75;
      w.set({ colour: heart, layer: 'wax', gloss: 0.6, thick: 0.012, ...g.moves });
      w.tube([g.at.clone().addScaledVector(g.n, -0.022), g.at.clone().addScaledVector(UP, l * 0.5).addScaledVector(lean, 0.5), g.at.clone().addScaledVector(UP, l).add(lean).add(V(0.02 * s.s('sp', k), 0, 0))], (t) => 0.0125 * (1.1 - 0.75 * t) * Math.sqrt(clamp01((1.02 - t) * 6)), { rows: 6, radial: 6 });
    }
    // The lobes: flesh as thick as a finger, blunt at the margin, blistered above, one edge over the next lobe and one under the last.
    for (let k = 0; k < n; k++) {
      if (w.due()) yield;
      w.tally++;
      const a = k / n * TAU + 0.3, d = V(Math.cos(a), 0, Math.sin(a)), up = lerp(curl, curl + 0.8, pose), rot = s.chance('rot', 0.25, k), l = R * s.range('lobe', 0.85, 1.05, k), side = V(-d.z, 0, d.x);
      w.set({ colour: wax.clone().lerp(blush, 0.55), layer: 'skin', repeat: 0.34, grain: 0.8, gloss: 0.45, fuzz: 0.2, thick: 0.05, phase: k * 0.4, worn: 0, breath: 0.3 });
      const base = V(0, H + r * 0.02, 0).addScaledVector(d, r * 0.92), limp = rot ? 0.1 : 0;
      const spine = [base, base.clone().addScaledVector(d, l * 0.3).addScaledVector(UP, l * (0.1 + 0.16 * up)), base.clone().addScaledVector(d, l * (0.66 - 0.1 * up)).addScaledVector(UP, l * (0.09 + 0.42 * up - limp * 0.4)), base.clone().addScaledVector(d, l * (0.97 - 0.32 * up)).addScaledVector(UP, l * (-0.07 + 0.74 * up - limp))];
      const wide = l * Math.min(0.6, 1.1 * Math.sin(Math.PI / n)), flesh = R * 0.04, spots = Array.from({ length: 22 }, (_, i) => [s.u('wx', i + k * 30), s.u('wy', i + k * 30), s.range('wr', 0.03, 0.085, i + k * 30) * 1.15 + 0.02]);
      const wart = (x: number, v: number) => { let m = 0; const dx = 0.02 * wob(x * 9, v * 11, k), dv = 0.02 * wob(v * 10, x * 8, k + 4); for (const q of spots) m = Math.max(m, ease(q[2], q[2] * 0.45, Math.hypot((x - q[0]) * 1.1 + dx, v - q[1] + dv))); return m; };
      const rows = 56, line = Array.from({ length: rows + 1 }, (_, j) => { const f = j / rows, v = f < 0.7 ? f * 0.8 / 0.7 : 0.8 + 0.2 * Math.sin((f - 0.7) / 0.3 * Math.PI / 2), p = along(spine, v, new Vector3()), way = along(spine, Math.min(1, v + 0.02), new Vector3()).sub(along(spine, Math.max(0, v - 0.02), new Vector3())).normalize(); return { v, p, face: new Vector3().crossVectors(way, side).normalize().multiplyScalar(-1) }; });
      for (const q of line) if (q.face.y < 0) q.face.negate();
      // Round as a spoon: a broad neck, widest past the middle, closed in a half circle.
      const half = (v: number) => wide * (v < 0.44 ? lerp(0.7, 1, ease(-0.1, 0.44, v)) : Math.sqrt(Math.max(0, 1 - ((v - 0.44) / 0.56) ** 2)));
      const thick = (x: number, v: number) => flesh * lerp(1.5, 0.8, ease(0, 0.6, v)) * Math.sqrt(Math.max(0, 1 - Math.abs(x) ** 5)) * Math.sqrt(clamp01((1 - v) * 9));
      w.grid(50, rows, [4 * wide, l], (u, f, out) => {
        const g = line[Math.round(f * rows)], v = g.v, x = Math.cos(u * TAU), above = Math.sin(u * TAU) > 0, m = above ? wart(0.5 + x / 2, v) * (1 - x ** 6) : 0, far = ease(0.15, 0.6, v);
        const edge = 1 + 0.05 * far * Math.sin(v * 6 + (x > 0 ? 3 : 0) + k * 1.7), roll = (0.12 * (1 - far) - 0.2 * far) * x * x + 0.07 * far * x * Math.sin(v * 5 + k * 2.1) + 0.05 * wob(x * 2, v * 4, k + 2), lap = 0.075 * x * ease(0.75, 0.2, v) * ease(0, 0.15, v);
        out.copy(g.p).addScaledVector(side, x * half(v) * edge).addScaledVector(g.face, (roll + lap) * half(v) + (above ? 1 : -1) * thick(x, v) + m * flesh * 0.75 * warts);
      }, true, (ink, u, f) => {
        const v = line[Math.round(f * rows)].v, x = Math.cos(u * TAU), above = Math.sin(u * TAU) > -0.05, m = above ? wart(0.5 + x / 2, v) * warts : 0, rim = Math.max(ease(0.86, 1, Math.abs(x)), ease(0.93, 1, v));
        ink.colour.lerp(blush, above ? 0.35 * ease(0.5, 0, v) : 0.7).lerp(heart, m * 0.85).lerp(age, 0.4 * rim + (rot ? 0.65 * ease(0.5, 1, v + 0.12 * wob(x * 4, v * 6, k)) : 0)); ink.gloss = 0.42 + 0.2 * m;
      });
      born(w, cup, { wide: 1.04, reach: r * 0.34, blush: 1.8 });
    }
    // The vine it lives on, and buds like cabbages.
    w.framed = false;
    w.set({ colour: oklch(0.45, 0.05, 55), layer: 'bark', repeat: 0.35, grain: 1, gloss: 0.2, glow: 0, thick: 0.1, breath: 0, shy: 0 });
    w.tube([V(-2, 0.02, -0.7), V(-0.7, 0.05, -0.12), V(0.4, 0.02, -0.2), V(2, 0.06, 0.25)], () => 0.075, { rows: 60, radial: 18, lump: (u, t) => 0.12 * wob(u * 9, t * 30, 2) });
    w.framed = true;
    for (let i = 0, m = s.int('buds', 1, 4); i < m; i++) {
      if (w.due()) yield;
      const side = i % 2 ? 1 : -1, b = V(side * R * s.range('bx', 1.25, 1.6, i), 0.05, -0.12 + 0.5 * s.s('bz', i)), br = R * s.range('br', 0.13, 0.27, i);
      // The heart its scales close round: without it each stood by itself.
      live(w, i + 3, 0); w.set({ colour: age.clone().lerp(blush, 0.5), layer: 'paper', gloss: 0.3 }); w.ball(b.clone().add(V(0, br * 0.5, 0)), br * 0.82, { detail: 12 });
      for (let k = 0; k < 17; k++) { const y = 1 - 1.1 * k / 17, g = k * 2.4, q = Math.sqrt(Math.max(0.02, 1 - y * y)), o = V(Math.cos(g) * q, y * 0.4, Math.sin(g) * q).normalize(); live(w, i + 3, 0); w.set({ colour: age.clone().lerp(blush, 0.4 + 0.5 * (1 - k / 17)), layer: 'paper', gloss: 0.35 }); const p = b.clone().add(V(Math.cos(g) * q * br * 0.8, br * (0.1 + 0.2 * (1 - k / 17)), Math.sin(g) * q * br * 0.8)); blade(w, [p, p.clone().addScaledVector(UP, br * 0.9).addScaledVector(o, br * 0.24), p.clone().addScaledVector(UP, br * 1.6).addScaledVector(o, -br * 0.55 * q)], o, (t) => br * 0.62 * Math.sin(Math.PI * clamp01(0.2 + 0.75 * t)) ** 0.6, { columns: 8, rows: 10, cup: () => -0.4 }); }
    }
  }

  const rosy = habit === 'star' || habit === 'cones';
  return {
    *draw(w, pose) {
      if (habit === 'threads') yield* threads(w, pose);
      else if (habit === 'star') yield* star(w, pose);
      else for (const q of stems) { yield* ({ pipes: pipe, lantern, cones: cone, spikes: spike })[habit](w, q, pose); w.tally++; }
    },
    skin: wax, inner: blush,
    place: s.pick('place', rosy ? ['rain', 'glade', 'birch', 'overcast'] as const : ['birch', 'glade', 'night', 'rain', 'overcast', 'birch'] as const),
    open: 0.2,
    roots: habit === 'star' ? [] : roots,
    carpet: { shoots: 3500 },
    view: V(0.3 * s.s('viewX'), habit === 'star' ? s.range('view', 0.45, 0.8) : s.range('view', 0.03, 0.28), 1),
  };
};
