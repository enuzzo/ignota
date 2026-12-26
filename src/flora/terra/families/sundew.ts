import { sundewCount } from '../../../genome/landCounts';
import { Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { along } from '../../shapes';
import { blade, clamp01, ease, lerp, TAU, V } from '../props';
import { born, spot, woven, type Body } from '../born';
import type { Builder } from '../specimen';
import { type Ink, UP, type Weave } from '../weave';
import type { Slices } from '../../../slices';

/**
 * Rorifera: sundews. A leaf is a spine with a width; glands stand on it on red stalks, long at the
 * margin and short in the middle, each holding a clear drop. Touched, the stalks lean to the
 * middle and the leaf folds over what it caught.
 */
const LIVERIES = [
  { leaf: [0.66, 0.15, 125], stalk: [0.5, 0.2, 22], drop: [0.9, 0.09, 20], gland: [0.42, 0.2, 18] },
  { leaf: [0.45, 0.16, 20], stalk: [0.42, 0.18, 12], drop: [0.95, 0.05, 40], gland: [0.35, 0.16, 5] },
  { leaf: [0.76, 0.14, 105], stalk: [0.7, 0.16, 60], drop: [0.96, 0.08, 80], gland: [0.62, 0.19, 45] },
  { leaf: [0.6, 0.09, 175], stalk: [0.56, 0.17, 330], drop: [0.93, 0.06, 330], gland: [0.45, 0.2, 340] },
  { leaf: [0.4, 0.09, 325], stalk: [0.72, 0.12, 105], drop: [0.94, 0.09, 110], gland: [0.66, 0.16, 120] },
] as const;

export const sundew: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 12 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const leaf = c(L.leaf), stalk = c(L.stalk), drop = c(L.drop), gland = c(L.gland);
  const { habit, n } = sundewCount(s);
  const tall = lerp(0.75, 1.25, P.tall), plenty = s.range('plenty', 0.7, 1.25), reachOut = s.range('stalks', 0.75, 1.5);
  interface Leaf { spine: Vector3[]; fold: Vector3[]; face: Vector3; width: (t: number) => number; from: number; petiole: number; i: number; prey: boolean; old: boolean; drops: Map<number, { at: Vector3; r: number }> }
  const leaves: Leaf[] = [];
  const add = (i: number, root: Vector3, a: number, len: number, up: number, kind: 'round' | 'strap' | 'wedge', coil = 0, w0 = 1) => {
    const d = V(Math.cos(a), 0, Math.sin(a)), n = 10;
    // Two states of one spine: at rest, and with the blade rolled in over its catch.
    const run = (close: number) => {
      const p = root.clone(), pts: Vector3[] = [p.clone()];
      let angle = up;
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        const inBlade = ease(kind === 'strap' ? 0.25 : 0.6, 1, t);
        angle += (kind === 'strap' ? 0.02 : -0.05 * (1.4 - up)) + inBlade * (coil * 0.75 + close * (kind === 'strap' ? 0.34 : 0.52));
        p.addScaledVector(d, Math.cos(angle) * len / n).addScaledVector(UP, Math.sin(angle) * len / n);
        pts.push(p.clone());
      }
      return pts;
    };
    const wd = len * w0 * (kind === 'round' ? 0.2 : kind === 'wedge' ? 0.2 : 0.045);
    leaves.push({
      spine: run(0), fold: run(1), face: UP.clone().multiplyScalar(Math.cos(up)).addScaledVector(d, -Math.sin(up)), i, old: s.chance('old', 0.14, i), prey: s.chance('prey', 0.25, i), drops: new Map(),
      from: kind === 'round' ? 0.62 : kind === 'wedge' ? 0.5 : 0.2, petiole: len * 0.018 + 0.006,
      width: (t) => kind === 'round' ? wd * (t > 0.82 ? Math.sqrt(Math.max(0, 1 - ((t - 0.82) / 0.18) ** 2)) : (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, (0.82 - t) / 0.3))) ** 0.8) : kind === 'wedge' ? wd * ease(0.45, 0.95, t) * Math.sqrt(clamp01((1.0002 - t) * 14)) : wd * ease(0.12, 0.3, t) * (1 - 0.62 * ease(0.3, 1, t)),
    });
  };
  if (habit === 'paddles') { for (let i = 0; i < n; i++) add(i, V(0.04 * s.s('x', i), 0, 0.04 * s.s('z', i)), (i / n) * TAU + s.u('a', i), tall * s.range('l', 0.6, 1.05, i), s.range('up', 0.45, 1.35, i), 'round', 0.08 * s.s('coil', i)); }
  else if (habit === 'ribbons') { for (let i = 0; i < n; i++) add(i, V(0.05 * s.s('x', i), 0, 0.05 * s.s('z', i)), (i / n) * TAU + s.u('a', i), tall * s.range('l', 0.95, 1.5, i), s.range('up', 0.95, 1.45, i), 'strap', s.u('coil', i) ** 2 * 0.62); }
  else if (habit === 'rosette') { for (let i = 0; i < n; i++) add(i, V(0, 0.005 + i * 0.006, 0), i * 2.4, 0.62 * tall * s.range('l', 0.75, 1, i) * (1 - i / n * 0.35), 0.12 + 0.95 * (i / n) ** 2, 'round', 0, 1.25); }
  else if (habit === 'wedges') { for (let i = 0; i < n; i++) add(i, V(0, 0, 0), i * 2.4 + s.u('a', i) * 0.5, 0.85 * tall * s.range('l', 0.7, 1, i), s.range('up', 0.35, 1.2, i), 'wedge', 0, 1.1); }
  else if (habit === 'spire') { for (let i = 0; i < n; i++) add(i, V(0.035 * Math.sin(i * 0.8), 0.08 + tall * 0.95 * (i + 0.55 * s.s('node', i)) / n, 0.035 * Math.cos(i * 0.9)), i * 2.4, 0.4 * s.range('l', 0.55, 1.3, i) * (1.15 - 0.4 * i / n), 0.15 + 0.95 * s.u('up', i), 'round', 0, 1.15); }
  else {
    // Forked: a tall petiole splits in two, each branch in two again.
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + s.u('a', i), root = V(0, 0, 0), h = tall * s.range('l', 0.6, 0.95, i), d = V(Math.cos(a), 0, Math.sin(a));
      const fork = root.clone().addScaledVector(UP, h).addScaledVector(d, h * 0.25);
      leaves.push({ spine: [root, V(0, h * 0.5, 0).addScaledVector(d, h * 0.05), fork], fold: [root, V(0, h * 0.5, 0).addScaledVector(d, h * 0.05), fork], face: d.clone().negate(), width: () => 0, from: 2, petiole: 0.016, i: 50 + i, prey: false, old: false, drops: new Map() });
      for (let k = 0; k < 4; k++) add(i * 4 + k, fork, a + (k - 1.5) * 0.75, h * s.range('arm', 0.55, 0.85, i * 4 + k), 0.75 - 0.35 * Math.abs(k - 1.5), 'strap', 0.05 * s.s('coil', i * 4 + k), 1.1);
    }
  }
  const scape = s.chance('scape', 0.55), scapeTop = V(0.16 * s.s('sx'), tall * s.range('sh', 1.15, 1.45), -0.06);

  const gnat = (w: Weave, at: Vector3, n: Vector3, d: Vector3, z: number) => {
    const side = new Vector3().crossVectors(n, d).normalize(), p = (x: number, y: number, h: number) => at.clone().addScaledVector(d, x * z).addScaledVector(side, y * z).addScaledVector(n, h * z);
    w.set({ colour: oklch(0.2, 0.02, 60), layer: 'skin', repeat: 0.04, grain: 0.7, gloss: 0.6, fuzz: 0.3, thick: 0.01, glow: 0 });
    w.ball(p(0, 0, 0.55), 0.3 * z, { detail: 7, axis: d, long: 1.25 });
    w.ball(p(0.45, 0, 0.5), 0.2 * z, { detail: 7 });
    w.tube([p(-0.3, 0, 0.55), p(-0.8, 0, 0.5), p(-1.35, 0, 0.32)], (t) => z * 0.17 * Math.sin(Math.PI * clamp01(0.25 + 0.72 * t)), { rows: 9, radial: 8 });
    for (const e of [-1, 1]) {
      w.set({ colour: oklch(0.36, 0.13, 25), gloss: 0.9 }); w.ball(p(0.55, e * 0.13, 0.55), 0.1 * z, { detail: 5 });
      w.set({ colour: oklch(0.2, 0.02, 60), gloss: 0.4, layer: 'wax' });
      for (let k = 0; k < 3; k++) w.tube([p(0.2 - 0.2 * k, e * 0.15, 0.4), p(0.5 - 0.5 * k, e * 0.75, 0.75), p(0.7 - 0.7 * k, e * 1.15, 0.05)], () => 0.022 * z, { rows: 6, radial: 4 });
      w.set({ colour: oklch(0.85, 0.02, 200), layer: 'vein', repeat: z, grain: 0.9, glow: -0.5, gloss: 0.8, thick: 0.002 });
      blade(w, [p(0, e * 0.12, 0.72), p(-0.6, e * 0.42, 0.85), p(-1.35, e * 0.55, 0.62)], n, (t) => z * 0.27 * Math.sin(Math.PI * clamp01(0.08 + 0.85 * t)) ** 0.7, { columns: 5, rows: 9 });
      w.set({ glow: 0 });
    }
  };

  /** `from`: the stem or the forked stalk it grows from, if it does not come out of the ground. */
  function* drawLeaf(w: Weave, l: Leaf, pose: number, from?: Body): Slices<void> {
    const spine = l.spine.map((p, k) => p.clone().lerp(l.fold[k], pose * 0.9 + (l.prey ? 0.35 * (1 - pose) : 0)));
    const old = l.old, tone = old ? oklch(0.36, 0.06, 45) : leaf;
    // An arm withers from its tip: where it leaves a green stalk it is still green.
    const green = (ink: Ink, v: number) => { if (old && from) ink.colour.lerp(leaf, ease(0.6, 0.05, v)); };
    w.set({ colour: tone, layer: 'vein', repeat: 0.16, grain: 0.6, gloss: 0.6, fuzz: 0.1, thick: 0.016, worn: old ? 0.45 : 0, glow: 0, swell: 0, phase: l.i * 1.1, sway: 0.01, breath: 0.22, shy: 1, pace: 0.9, bone: -1 });
    w.tube(spine, (t) => l.petiole * (1.2 - 0.45 * t) * (t > l.from ? lerp(1, 0.6, ease(l.from, l.from + 0.2, t)) : 1) * (l.from > 1 ? 1 : Math.sqrt(clamp01((1 - t) * 5))), { rows: 26, radial: 8, dye: (ink, _u, v) => { green(ink, v); ink.colour.lerp(stalk, 0.5 * (1 - v)); } });
    if (from) born(w, from, habit === 'spire' ? { wide: 1.7, reach: l.petiole * 3.2 } : { ring: true, reach: l.petiole * 3, blush: 1.6 });
    if (l.from > 1) return;
    w.tally++;
    const face = l.face;
    blade(w, spine, face, (t) => l.width(t), { columns: 12, rows: 34, cup: () => 0.28 + 0.75 * pose, dye: (ink, u, v) => { const e = Math.abs(u * 2 - 1); green(ink, v); ink.colour.lerp(stalk, 0.55 * ease(0.5, 1, e) * ease(l.from - 0.08, l.from + 0.22, v)); ink.thick = 0.014 - 0.006 * e; void v; } });
    const pad = woven(w), sheet = w.nets.length - 3;
    // The glands.
    if (!pose) l.drops.clear();
    const T = new Vector3(), at = new Vector3(), N = new Vector3(), S = new Vector3();
    const frame = (t: number) => { along(spine, Math.min(1, t + 0.02), T).sub(along(spine, Math.max(0, t - 0.02), at)).normalize(); along(spine, t, at); N.copy(face).addScaledVector(T, -face.dot(T)).normalize(); S.crossVectors(T, N); };
    let area = 0;
    for (let k = 0; k <= 20; k++) area += l.width(lerp(l.from, 1, k / 20)) / 21;
    const n = Math.round(clamp01(area * 9 + 0.35) * 105 * plenty * (leaves.length > 9 ? 0.62 : leaves.length > 6 ? 0.8 : 1));
    for (let i = 0; i < n; i++) {
      if (w.due()) yield;
      const id = l.i * 400 + i;
      const rim = s.u('rim', id) < 0.42;
      let t = lerp(l.from, 1, s.u('gt', id));
      const x = rim ? (s.u('gx', id) < 0.5 ? -1 : 1) : (s.u('gx', id) * 2 - 1) * 0.85;
      if (l.width(t) < area * 0.25) t = lerp(l.from, 1, 0.55 + 0.4 * s.u('gt2', id));
      frame(t);
      const end = ease(0.86, 1, t), root = spot(w, 0.5 + lerp(0.485, 0.44, ease(0.75, 1, t)) * x, Math.min(0.96, t), sheet).at;
      const len = (rim ? s.range('gl', 0.075, 0.125, id) : s.range('gl', 0.022, 0.055, id)) * reachOut * (old ? 0.6 : 1.2);
      const dir = N.clone().multiplyScalar(rim ? 0.55 : 1).addScaledVector(S, x * (rim ? 1.05 : 0.25)).addScaledVector(T, end * 0.8 + 0.25 * s.s('gd', id)).normalize();
      // Drawn in, the stalk bows over to the middle of the leaf.
      const inward = N.clone().multiplyScalar(0.55).addScaledVector(S, -x * 1.1).addScaledVector(T, -end * 0.7);
      const bend = inward.multiplyScalar(len * (0.12 + pose * 0.95));
      w.set({ colour: old ? tone : stalk, layer: 'wax', grain: 0, gloss: 0.45, fuzz: 0, thick: 0.005, worn: 0, glow: 0, phase: l.i * 1.1 + 0.8 * s.u('gp', id), breath: 0.14, shy: 1.2 });
      w.hair(root, dir, len, 0.0042, bend, 4);
      born(w, pad, { wide: 2.4, reach: Math.min(0.016, len * 0.4), blush: 2.2 });
      const tip = root.clone().addScaledVector(dir, len).add(bend), full = (rim ? s.range('gr', 0.0115, 0.0185, id) : s.range('gr', 0.007, 0.012, id)) * (old ? 0.42 : rim ? 0.84 : 0.97);
      if (old) { w.set({ colour: gland.clone().multiplyScalar(0.3), gloss: 0.6 }); w.ball(tip, full, { detail: 5 }); continue; }
      // One drop stands on each hair and leaves room for those already there: larger, they ran together into bunches. The size
      // is found with the leaf open, which is drawn first, and kept as it folds.
      let r = l.drops.get(id)?.r ?? full;
      if (!pose) {
        for (const d of l.drops.values()) r = Math.min(r, Math.max(full * 0.5, d.at.distanceTo(tip) - d.r));
        l.drops.set(id, { at: tip, r });
      }
      // A red gland seen through clear glue, which is filled by the colour of its leaf.
      w.set({ colour: drop.clone().lerp(leaf, rim ? 0.8 : 0.92), glow: 10, gloss: 1, thick: r });
      w.ball(tip, r, { detail: 7, axis: dir, long: 1.12, dye: (ink, _u, v) => { ink.colour.lerp(gland, 0.6 * ease(0.45, 0.1, v)); } });
    }
    if (l.prey) { frame(lerp(l.from, 1, 0.55)); gnat(w, at.clone(), N.clone(), T.clone().applyAxisAngle(N, s.u('gnat', l.i) * 6), 0.055); }
  }

  return {
    *draw(w, pose) {
      if (habit === 'spire') {
        w.set({ colour: leaf.clone().lerp(stalk, 0.5), layer: 'velvet', repeat: 0.2, grain: 0.6, gloss: 0.4, fuzz: 0.3, thick: 0.03, breath: 0.2 });
        w.tube([V(0, -0.04, 0), V(0.035, tall * 0.35, 0.02), V(-0.03, tall * 0.7, 0), V(0.01, tall * 1.05, 0)], (t) => 0.026 * (1.1 - 0.7 * t), { rows: 40, radial: 10 });
      }
      let from: Body | undefined = habit === 'spire' ? woven(w) : undefined;
      for (const l of leaves) { yield* drawLeaf(w, l, pose, l.from > 1 ? undefined : from); if (l.from > 1) from = woven(w); }
      if (scape) {
        const pts = [V(0, 0, -0.02), V(scapeTop.x * 0.2, scapeTop.y * 0.5, -0.05), scapeTop.clone().add(V(0, -0.06, 0)), scapeTop.clone().add(V(0.09, 0, 0.02)), scapeTop.clone().add(V(0.17, -0.09, 0.03))];
        w.set({ colour: leaf.clone().lerp(stalk, 0.4), layer: 'wax', grain: 0.3, gloss: 0.4, fuzz: 0.4, thick: 0.02, worn: 0, glow: 0, breath: 0.3, shy: 0.3, phase: 2 });
        w.tube(pts, (t) => 0.0105 * (1.2 - 0.5 * t), { rows: 44, radial: 8, dye: (ink, _u, v) => { ink.sway = 0.03 * v; } });
        const mast: Body = woven(w);
        const tone = s.pick('flower', [oklch(0.94, 0.02, 100), oklch(0.72, 0.17, 350), oklch(0.7, 0.14, 300)]);
        for (let i = 0; i < 6; i++) {
          const p = along(pts, 0.7 + 0.055 * i, new Vector3()), out = V(0.2 * s.s('fo', i), 1, 0.4 * (i % 2 ? 1 : -1)).normalize(), q = p.clone().addScaledVector(out, 0.045);
          w.set({ colour: leaf.clone().lerp(stalk, 0.5), layer: 'wax', sway: 0.03, gloss: 0.4, thick: 0.01 });
          w.tube([p, q], () => 0.005, { rows: 6, radial: 6 });
          born(w, mast, { wide: 1.8, reach: 0.013 });
          const pedicel: Body = woven(w);
          w.ball(q, 0.02 * s.range('budR', 0.75, 1.15, i), { detail: 8, axis: out, long: 1.35 });
          born(w, pedicel, { ring: true, reach: 0.014 });
          const calyx: Body = woven(w);
          if (i > 0 && i < 4) for (let k = 0; k < 5; k++) {
            const a = k * TAU / 5, d = V(Math.cos(a), 0, Math.sin(a)), open = i === 2 ? 1 : 0.35;
            w.set({ colour: tone, layer: 'vein', repeat: 0.09, grain: 0.5, thick: 0.004, gloss: 0.3 });
            blade(w, [q.clone().addScaledVector(out, 0.02), q.clone().addScaledVector(out, 0.05).addScaledVector(d, 0.03 * open), q.clone().addScaledVector(out, 0.06 + 0.02 * (1 - open)).addScaledVector(d, 0.068 * open)], out, (t) => 0.026 * Math.sin(Math.PI * clamp01(0.12 + 0.88 * t ** 0.8)) ** 0.6, { columns: 4, rows: 6, cup: () => 0.4 });
            born(w, calyx, { wide: 0.9, reach: 0.012, blush: 2 });
          }
        }
      }
    },
    skin: leaf, inner: stalk,
    place: s.pick('place', ['dawn', 'glade', 'rain', 'overcast', 'dawn', 'alp'] as const),
    carpet: { stones: 14, setae: 20 },
    open: 0.14,
    roots: [{ at: V(0, 0, 0), radius: 0.04 }],
    focus: leaves.length ? along(leaves.reduce((a, b) => (b.from < 1 && b.spine[10].z > (a.from < 1 ? a.spine[a.spine.length - 1].z : -9) ? b : a)).spine, 0.8, new Vector3()) : undefined,
    view: V(0.3, habit === 'rosette' ? 0.62 : s.range('view', 0.14, 0.4), 1),
  };
};
