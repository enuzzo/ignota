import { orchidCount } from '../../../genome/landCounts';
import { Color, Quaternion, Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { blade, clamp01, dew, ease, lerp, TAU, V, wob } from '../props';
import { born, spot, woven, type Body } from '../born';
import { bough } from '../bough';
import type { Builder } from '../specimen';
import { along } from '../../shapes';
import { type Ink, UP, type Weave } from '../weave';
import type { Slices } from '../../../slices';

/**
 * Labellifera: orchids with a hinged lip. The lip is dressed as an insect (fur, a wet mirror,
 * false wings) or blown into a slipper, or combed; touch it and it folds up against the column.
 */
const LIVERIES = [
  { sepal: [0.78, 0.11, 125], blush: [0.45, 0.13, 20], lip: [0.27, 0.09, 25], fur: [0.6, 0.12, 70], mirror: [0.55, 0.16, 285], mark: 'veins' },
  { sepal: [0.86, 0.06, 340], blush: [0.62, 0.2, 350], lip: [0.35, 0.12, 15], fur: [0.82, 0.13, 92], mirror: [0.62, 0.12, 240], mark: 'stripes' },
  { sepal: [0.88, 0.09, 100], blush: [0.5, 0.15, 30], lip: [0.62, 0.17, 62], fur: [0.35, 0.09, 35], mirror: [0.4, 0.13, 20], mark: 'spots' },
  { sepal: [0.4, 0.14, 8], blush: [0.24, 0.08, 350], lip: [0.2, 0.05, 330], fur: [0.5, 0.17, 15], mirror: [0.66, 0.1, 200], mark: 'net' },
  { sepal: [0.93, 0.02, 130], blush: [0.72, 0.13, 135], lip: [0.88, 0.05, 110], fur: [0.95, 0.02, 90], mirror: [0.62, 0.17, 145], mark: 'veins' },
  { sepal: [0.62, 0.13, 300], blush: [0.38, 0.16, 295], lip: [0.76, 0.14, 88], fur: [0.9, 0.05, 95], mirror: [0.4, 0.15, 300], mark: 'net' },
  { sepal: [0.68, 0.16, 48], blush: [0.42, 0.15, 25], lip: [0.24, 0.05, 40], fur: [0.42, 0.13, 40], mirror: [0.72, 0.13, 175], mark: 'spots' },
] as const;

interface Bloom { at: Vector3; out: Vector3; size: number; ripe: number; dead: boolean; i: number }

export const orchid: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 16 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const sepal = c(L.sepal), blush = c(L.blush), lipTone = c(L.lip), fur = c(L.fur), mirror = c(L.mirror);
  const green = oklch(s.range('green', 0.42, 0.6), 0.1, s.range('greenHue', 105, 140));
  const { habit, spray, n } = orchidCount(s);
  const lip = s.pick('lip', ['bee', 'slipper', 'comb', 'bee', 'spider'] as const);
  const wide = s.range('wide', 0.3, 0.62), long = s.range('long', 0.8, 1.35), curl = s.range('curl', -0.5, 0.9), tail = s.chance('tail', 0.35) ? s.range('tailL', 0.5, 1.3) : 0;
  const frill = s.range('frill', 0.12, 0.34);
  const petals = s.pick('petals', ['horns', 'wings', 'threads', 'wings'] as const);
  const blooms: Bloom[] = [];
  /** `ovary`: from where a stalk swells into the flower's own ovary, which takes the flower's colour. */
  const stems: { points: Vector3[]; r: number; ovary: number; bloom?: Bloom }[] = [];
  const branch = habit === 'epiphyte' ? [V(-1.6, -0.14, -0.14), V(-0.95, 0.16, -0.05), V(-0.35, 0.3, 0.03), V(0.25, 0.37, 0), V(0.9, 0.5, -0.1), V(1.6, 0.68, -0.25)] : null;
  const wood = branch && bough(s, { line: branch, radius: 0.085, up: 1, colour: oklch(0.34, 0.035, 60), home: [0.3, 0.75] });
  const tall = lerp(0.8, 1.35, P.tall);
  const base = branch ? along(branch, 0.52, new Vector3()).add(V(0, 0.07, 0.03)) : V(0, 0, 0);
  const lean = 0.25 * s.s('lean');
  const facing = (i: number, spread = 0.5) => V(spread * s.s('face', i), -0.12 + 0.25 * s.s('nod', i), 1).normalize();
  const stalk = (bloom: Bloom, from: Vector3, r: number, bow: number) => {
    const top = bloom.at, mid = from.clone().lerp(top, 0.5).add(V(bow, 0.05, 0));
    const neck = top.clone().add(V(-0.02 * Math.sign(bow || 1), 0.09, -0.07));
    stems.push({ points: [from.clone().add(V(0, -0.04, 0)), mid, neck, top.clone().addScaledVector(bloom.out, 0.085 * bloom.size)], r, ovary: 0.86, bloom });
  };
  if (!spray) {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.55, h = tall * (1 - 0.24 * i * (s.chance('order', 0.5) ? 1 : 0.4));
      const top = V(x + lean, h, -0.1 * i);
      blooms.push({ at: top, out: facing(i, 0.35), size: 0.42 * (n === 1 ? 1.15 : 0.85) * (n > 1 ? s.range('bloomSize', 0.68, 1.15, i) : 1) * lerp(0.85, 1.15, P.size), ripe: 1, dead: n > 1 && i === n - 1 && s.chance('withered', 0.45), i });
      const b = blooms.at(-1)!;
      stalk(b, V(x * 0.25, 0, -0.04 * i), 0.021, -lean * 0.6 + 0.1 * s.s('bow', i));
    }
  } else {
    // A spike: buds at the top, spent flowers at the bottom.
    const sweep = branch ? s.range('hang', -0.35, 0.5) : 1;
    const top = branch ? base.clone().add(V(0.75, 0.72 * sweep + 0.25, 0.2)) : V(lean * 1.6, tall * 1.3, 0);
    const points = [base.clone().add(V(0, -0.03, 0)), base.clone().lerp(top, 0.35).add(V(-0.05, branch ? 0.28 : 0.02, 0)), base.clone().lerp(top, 0.72).add(V(0, branch ? 0.2 : 0, 0.02)), top];
    stems.push({ points, r: 0.022, ovary: 2 });
    for (let i = 0; i < n; i++) {
      const t = lerp(0.42, 0.98, i / (n - 1)), p = along(points, t, new Vector3()), a = i * 2.4 + s.u('turn') * TAU;
      const out = V(Math.cos(a) * 0.75, 0.1, 0.75 + 0.35 * Math.sin(a)).normalize();
      const ripe = clamp01(1.5 - 1.25 * (i / (n - 1)) + 0.15 * s.s('ripe', i));
      blooms.push({ at: p.clone().addScaledVector(out, 0.075), out, size: 0.225 * lerp(0.85, 1.2, P.size) * lerp(0.55, 1, ripe), ripe, dead: i === 0 && s.chance('withered', 0.5), i });
      stems.push({ points: [p, p.clone().addScaledVector(out, 0.035).add(V(0.012 * s.s('pedX', i), 0.018 + 0.014 * s.u('pedY', i), 0)), p.clone().addScaledVector(out, 0.075 + 0.085 * blooms.at(-1)!.size)], r: 0.009, ovary: 0.5, bloom: blooms.at(-1) });
    }
  }

  const marks = (ink: Ink, e: number, v: number, salt: number) => {
    const a = Math.abs(e);
    let m = 0;
    if (L.mark === 'stripes') m = ease(0.35, 0.8, Math.cos(e * 15 + 0.6 * Math.sin(v * 5)) * 0.5 + 0.5) * (1 - v * 0.6);
    else if (L.mark === 'spots') m = ease(0.35, 0.55, wob(e * 9, v * 13, salt));
    else if (L.mark === 'net') m = Math.max(ease(0.82, 1, Math.cos(e * 13 + 2 * v) * 0.5 + 0.5), ease(0.86, 1, Math.cos(v * 34 + a * 9) * 0.5 + 0.5)) * 0.9;
    else m = Math.max(ease(0.86, 1, Math.cos(e * 11 * (1.1 - 0.4 * v)) * 0.5 + 0.5) * 0.8, 0);
    ink.colour.lerp(blush, clamp01(0.85 * m + 0.6 * ease(0.6, 0, v) * s.range('throat', 0.2, 1) + 0.4 * ease(0.8, 1, a)));
  };

  /** Where the claw of each slipper takes hold, round its pouch. */
  const claws: number[] = [];
  function* bloom(w: Weave, b: Bloom, pose: number, ovary: Body): Slices<void> {
    const F = b.out.clone().normalize(), R = new Vector3().crossVectors(UP, F).normalize(), U = new Vector3().crossVectors(F, R);
    const z = b.size, at = (r: number, u: number, f: number) => b.at.clone().addScaledVector(R, r * z).addScaledVector(U, u * z).addScaledVector(F, f * z);
    const bud = clamp01(1 - b.ripe * 1.25), shut = bud + 0.05 * pose, dead = b.dead;
    const brown = oklch(0.38, 0.06, 55);
    const phase = b.i * 1.3;
    const petal = (angle: number, len: number, wd: number, bend: number, salt: number, kind: 'sepal' | 'horn' | 'thread') => {
      const dir = (k: number) => R.clone().multiplyScalar(Math.sin(angle) * k).addScaledVector(U, Math.cos(angle) * k);
      const open = lerp(1, 0.12, shut) * (dead ? 0.5 : 1);
      const pts = [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const r = len * t * open, f = 0.1 + len * t * (1 - open) * 0.9 - bend * t * t * 0.42 * len * open + (dead ? -0.1 * t : 0);
        return at(0, 0, 0).add(dir(r * z)).addScaledVector(F, f * z).addScaledVector(U, dead ? -0.35 * t * t * z : 0);
      });
      const tone = dead ? brown : sepal;
      w.set({ colour: tone, layer: dead ? 'paper' : 'vein', repeat: z * 1.1, grain: 0.7, gloss: dead ? 0.1 : 0.42, fuzz: 0.3, thick: 0.009, worn: dead ? 0.62 : s.chance('eaten', 0.1, b.i * 7 + salt) ? 0.48 : 0, glow: 0, swell: 0, phase, sway: 0.012, breath: 0.6, shy: 0.8, bone: -1, pace: 1 });
      blade(w, pts, F, (t) => z * wd * (kind === 'thread' ? 0.12 + 0.12 * (1 - t) : Math.sin(Math.PI * clamp01(0.06 + 0.9 * t ** 0.8)) ** 0.75 * (tail && kind === 'sepal' ? Math.max(0.16, 1 - 0.9 * ease(0.36, 0.84, t)) : 1) + 0.02 * (1 - t)), {
        columns: kind === 'thread' ? 4 : 14, rows: kind === 'thread' ? 14 : 22, cup: () => (dead ? 0.9 : 0.28), ruffle: kind === 'thread' ? 0.05 : frill, waves: 11, salt,
        // A crimped hem, thin as wet paper.
        margin: kind === 'thread' ? undefined : (e, v) => 1 + 0.12 * frill * Math.abs(e) * wob(v * 23 + e, v * 41, salt) * Math.sin(Math.PI * v),
        dye: (ink, u, v) => { if (!dead) marks(ink, u * 2 - 1, v, salt); ink.thick = lerp(0.008, 0.0035, ease(0.55, 1, Math.abs(u * 2 - 1))) + 0.012 * Math.exp(-(((u - 0.5) * 9) ** 2)); },
      });
      return w.nets.length - 3;
    };
    const reflex = curl;
    petal(0.02, long * (1 + tail * 0.7), wide * 0.72, reflex - 0.6, 1, 'sepal');
    const lower = [petal(2.05, long * (0.95 + tail), wide * 0.78, reflex, 2, 'sepal'), petal(-2.05, long * (0.95 + tail), wide * 0.78, reflex, 3, 'sepal')];
    const hornL = petals === 'wings' ? 0.85 * long : petals === 'horns' ? 0.5 : 1.1, hornW = petals === 'wings' ? wide * 0.6 : petals === 'horns' ? 0.12 : 0.16;
    petal(1.12, hornL, hornW, -0.5, 4, petals === 'threads' ? 'thread' : 'horn');
    petal(-1.12, hornL, hornW, -0.5, 5, petals === 'threads' ? 'thread' : 'horn');
    // A tight bud has no lip yet. Asked of the flower at rest: both poses must weave the same parts.
    if (bud > 0.75) return;

    // The lip hangs from its hinge under the column. Drawn in, it swings up and closes the way.
    const swing = -0.95 + 0.25 * s.s('lipTilt') + 1.35 * pose, hinge = at(0, -0.05, 0.16);
    const lipAxis = F.clone().multiplyScalar(Math.cos(swing)).addScaledVector(U, Math.sin(swing));
    const lipUp = U.clone().multiplyScalar(Math.cos(swing)).addScaledVector(F, -Math.sin(swing));
    const P0 = (x: number, y: number, h: number) => hinge.clone().addScaledVector(R, x * z).addScaledVector(lipAxis, y * z).addScaledVector(lipUp, h * z);
    const tone = dead ? brown.clone().multiplyScalar(0.6) : lipTone;
    // Of the breathing, the lip takes a tremble; the touch takes it all the way.
    w.set({ breath: 0.07, shy: 1.5, pace: 2.2, phase, sway: 0.004, worn: 0 });
    if (lip === 'bee' || lip === 'spider') {
      const len = lip === 'bee' ? 0.62 : 0.56, girth = lip === 'bee' ? 0.29 : 0.23;
      const half = (v: number) => girth * Math.sin(Math.PI * clamp01(0.07 + 0.88 * v ** 0.9)) ** 0.55 * (1 - 0.22 * Math.exp(-(((v - 0.33) * 9) ** 2)));
      w.set({ colour: tone, layer: 'velvet', repeat: z * 0.35, grain: 0.9, gloss: 0.28, fuzz: 0.7, thick: 0.05, glow: 0 });
      w.grid(30, 26, [TAU * girth * z, len * z], (u, v, out) => {
        const a = u * TAU, h = half(v), bulge = 0.62 * h * (Math.cos(a) > 0 ? 1.15 : 0.4);
        out.copy(P0(Math.sin(a) * h, v * len, Math.cos(a) * bulge + 0.05 * Math.sin(v * 3)));
      }, true, (ink, u, v) => {
        const a = u * TAU, x = Math.sin(a) * half(v) / girth, face = Math.cos(a) > 0 ? 1 : 0;
        // The mirror: an H, a shield or two eyes, wet and shifting in colour.
        const shape = L.mark === 'stripes' ? ease(0.16, 0.08, Math.abs(Math.abs(x) - 0.38)) * ease(0.2, 0.3, v) * ease(0.85, 0.7, v) + ease(0.09, 0.04, Math.abs(v - 0.5)) * ease(0.45, 0.35, Math.abs(x))
          : L.mark === 'spots' ? ease(0.2, 0.13, Math.hypot(Math.abs(x) - 0.36, (v - 0.42) * 1.6)) + ease(0.2, 0.12, Math.hypot(x, (v - 0.72) * 1.8))
          : ease(0.55, 0.42, Math.hypot(x, (v - 0.42) * 2.1));
        const m = clamp01(shape) * face * (dead ? 0 : 1);
        ink.colour.lerp(fur, 0.65 * ease(0.62, 1, Math.abs(x)) + 0.5 * ease(0.86, 1, v)).lerp(mirror, m);
        ink.gloss = lerp(0.28, 1, m); ink.fuzz = lerp(0.7, 0, m); ink.grain = lerp(0.9, 0.15, m); ink.glow = -0.6 * m;
      });
      // Side lobes: humps of fur, or the legs of a spider.
      if (w.due()) yield;
      for (const e of [-1, 1]) {
        if (lip === 'bee') { w.set({ colour: fur, layer: 'velvet', fuzz: 0.9, gloss: 0.1, thick: 0.03 }); w.ball(P0(e * girth * 1.02, len * 0.26, 0.05), 0.085 * z, { detail: 9, axis: lipAxis.clone().addScaledVector(R, e * 0.9).addScaledVector(lipUp, 0.7), long: 2 }); }
        else for (let k = 0; k < 4; k++) {
          const y = len * (0.12 + 0.2 * k), x0 = half(y / len);
          w.set({ colour: tone, layer: 'wax', fuzz: 0.5, gloss: 0.4, thick: 0.01, grain: 0.3 });
          w.tube([P0(e * x0 * 0.9, y, 0.05), P0(e * (x0 + 0.16), y - 0.05 + 0.04 * k, 0.16), P0(e * (x0 + 0.34), y + 0.05 * (k - 1), 0.02), P0(e * (x0 + 0.42), y + 0.09 * (k - 1), -0.14)], (t) => 0.014 * z * (1 - 0.7 * t), { rows: 10, radial: 5 });
        }
      }
      // Fur.
      w.set({ layer: 'wax', grain: 0, gloss: 0.35, fuzz: 0.6, thick: 0.002 });
      const n = Math.round(b.size > 0.3 ? 620 : 260);
      for (let i = 0; i < n; i++) {
        if (w.due()) yield;
        const v = 0.03 + 0.95 * s.u('furV', i), a = (s.u('furA', i) - 0.5) * TAU, x = Math.sin(a), h = half(v);
        const inside = Math.cos(a) > 0 && Math.abs(x) < 0.6 && v > 0.15 && v < 0.75;
        if (Math.cos(a) < -0.3) continue;
        const root = P0(x * h, v * len, Math.cos(a) * 0.62 * h * (Math.cos(a) > 0 ? 1.15 : 0.4) + 0.05 * Math.sin(v * 3));
        const d = R.clone().multiplyScalar(x).addScaledVector(lipUp, Math.cos(a) * 0.8).addScaledVector(lipAxis, 0.6);
        w.ink.colour.copy(fur).multiplyScalar(0.7 + 0.6 * s.u('furC', i));
        root.addScaledVector(d, -0.014 * z);
        w.hair(root, d, z * (inside ? 0.0001 : s.range('furL', 0.05, 0.13, i)), 0.0016, lipAxis.clone().multiplyScalar(0.05 * z), 2);
      }
    } else if (lip === 'slipper') {
      w.set({ colour: tone, layer: 'vein', repeat: z * 0.7, grain: 0.75, gloss: 0.62, fuzz: 0.1, thick: 0.014, glow: 0 });
      const mouth = P0(0, 0.12, 0.02), down = lipUp.clone().negate().multiplyScalar(0.75).addScaledVector(lipAxis, 0.65).normalize();
      w.turn(mouth, down, [[0.13, 0.06], [0.215, 0.005], [0.205, 0.05], [0.245, 0.2], [0.27, 0.36], [0.2, 0.55], [0.07, 0.64], [0, 0.65]].map(([r, h]) => [r * z, h * z] as [number, number]), {
        rows: 34, radial: 36, lump: (u, v) => 0.05 * Math.cos(u * TAU) + 0.025 * wob(u * TAU, v * 8, 3),
        dye: (ink, u, v) => { ink.colour.lerp(blush, 0.8 * ease(0.8, 1, Math.cos(u * TAU * 9 + Math.sin(v * 7)) * 0.5 + 0.5) + 0.5 * ease(0.3, 0.1, v)); ink.colour.lerp(sepal, 0.4 * ease(0.6, 1, v)); },
      });
      // A claw carries it: from within the column to the nearest place of its back, and into it.
      const pouch = w.nets.length - 3, heel = at(0, 0.045, 0.13), wall = (k: number) => spot(w, k / 36, 0.32, pouch).at;
      // The same place of it in both poses.
      claws[b.i] ??= Array.from({ length: 36 }, (_, k) => k).reduce((a, k) => (wall(k).distanceToSquared(heel) < wall(a).distanceToSquared(heel) ? k : a));
      const back = wall(claws[b.i]), within = back.clone().lerp(mouth.clone().addScaledVector(down, 0.2 * z), 0.4);
      w.tube([heel, heel.clone().lerp(back, 0.6).addScaledVector(down, -0.03 * z), back, within], (t) => z * (0.05 + 0.05 * ease(0.2, 0.62, t) - 0.055 * ease(0.66, 0.95, t)), { rows: 14, radial: 12, flat: 0.6 });
    } else {
      // A combed lip: a tongue with a deep fringe.
      const len = 0.52;
      w.set({ colour: tone, layer: 'vein', repeat: z * 0.6, grain: 0.7, gloss: 0.5, fuzz: 0.3, thick: 0.012, glow: 0 });
      const half = (v: number) => 0.3 * Math.sin(Math.PI * clamp01(0.12 + 0.72 * v)) ** 0.8;
      blade(w, [P0(0, -0.06, -0.03), P0(0, len * 0.4, 0.09), P0(0, len * 0.8, 0.02), P0(0, len, -0.1)], lipUp, (v) => half(v) * z, { columns: 16, rows: 22, cup: () => 0.3, ruffle: 0.2, waves: 9, dye: (ink, u, v) => { marks(ink, u * 2 - 1, v, 8); ink.colour.lerp(mirror, 0.6 * ease(0.3, 0, Math.abs(u - 0.5) * 2) * ease(0.1, 0.4, v)); } });
      const tongue = w.nets.length - 3;
      for (let i = 0; i < 74; i++) {
        const v = 0.16 + 0.84 * (i / 73), e = i % 2 ? 1 : -1, x = v > 0.93 ? (s.u('endX', i) - 0.5) * 2 * half(1) : e * half(v);
        const across = Math.max(-1, Math.min(1, x / half(v))), on = (u: number, v2: number) => spot(w, 0.5 - u * across, Math.min(0.985, v2), tongue, lipUp), hem = on(0.485, v);
        const dir = R.clone().multiplyScalar(e * (1.1 - v)).addScaledVector(lipAxis, 0.35 + v).addScaledVector(lipUp, 0.15).normalize(), far = z * s.range('comb', 0.14, 0.34, i), end = hem.at.clone().addScaledVector(dir, far).addScaledVector(lipUp, -0.12 * z);
        w.set({ colour: fur, layer: 'wax', grain: 0, thick: 0.004, gloss: 0.5, ...hem.moves });
        // Threaded through the tongue: from over it, down through it a little way in, then out from under its edge.
        const over = on(0.435, v - 0.02), under = on(0.45, v - 0.012), hair = 0.0055 * z * 2;
        w.tube([over.at.addScaledVector(over.n, 0.014 * z), under.at.addScaledVector(under.n, -0.012 * z), hem.at.clone().addScaledVector(dir, far * 0.45).addScaledVector(lipUp, -0.02 * z), end], (t) => hair * (1 - 0.82 * t), { rows: 7, radial: 3 });
        w.set({ colour: mirror, gloss: 0.9 });
        w.ball(end, 0.013 * z, { detail: 3 });
      }
    }
    if (w.due()) yield;
    // The column: a hooded beak over the lip, with its pollen.
    w.set({ colour: dead ? brown : sepal.clone().lerp(blush, 0.25), layer: 'wax', repeat: 0.1, grain: 0.4, gloss: 0.6, fuzz: 0.1, thick: 0.03, glow: 0, breath: 0.5, shy: 0.6, pace: 1 });
    // It goes on from the ovary: from behind, a flower is its stalk opening.
    w.tube([at(0, 0, 0.085), at(0, 0.07, 0.16), at(0, 0.1, 0.27), at(0, 0.02, 0.36)], (t) => z * (0.062 + 0.03 * Math.sin(t * 3)) * Math.sqrt(clamp01((1 - t) * 7)), { rows: 16, radial: 12, flat: 0.8 });
    born(w, ovary, { ring: true, reach: z * 0.06, blush: 1.6 });
    w.set({ colour: oklch(0.85, 0.14, 95), gloss: 0.8, layer: 'wax' });
    for (const e of [-1, 1]) w.ball(at(e * 0.028, 0.035, 0.375), 0.028 * z, { detail: 5 });
    if (!dead && s.chance('dew', 0.7, b.i)) for (let i = 0; i < 4; i++) {
      // On the sepal as it was woven, cupped and crimped, and it goes where the sepal goes.
      const drop = spot(w, 0.5 + 0.14 * s.s('dewU', i + b.i * 9), s.range('dewT', 0.4, 0.85, i + b.i * 9), lower[i % 2 ? 0 : 1], F);
      w.set({ ...drop.moves });
      dew(w, drop.at, drop.n, z * s.range('dewR', 0.014, 0.034, i), drop.skin);
    }
  }

  return {
    *draw(w, pose) {
      if (branch && wood) {
        w.framed = false; yield* wood.draw(w); w.framed = true;
        // Aerial roots grip the bark: silver, with green growing tips.
        for (let i = 0; i < 11; i++) {
          const t = clamp01(0.52 + 0.3 * s.s('rootT', i)), a = s.range('rootA', -1.4, 1.9, i);
          const wrap = [0, 0.35, 0.7, 1].map((k) => { const f = wood.at(lerp(0.52, t, k), lerp(0.2, a, k)); return f.p.addScaledVector(f.n, 0.005); });
          if (s.chance('free', 0.35, i)) wrap[3].add(V(0.08 * s.s('fx', i), -0.3, 0.05));
          w.set({ colour: oklch(0.74, 0.03, 130), layer: 'paper', repeat: 0.1, grain: 0.6, gloss: 0.2, thick: 0.02, breath: 0.2 });
          w.tube(wrap, (k) => 0.013 * (1 - 0.35 * k) * Math.sqrt(clamp01((1.0002 - k) * 16)) * s.range('rootR', 0.7, 1.25, i), { rows: 22, radial: 8, dye: (ink, _u, v) => { ink.colour.lerp(oklch(0.62, 0.15, 130), ease(0.85, 0.95, v)); } });
        }
      }
      // Stems, with a sheath or two.
      let main: Body | undefined;
      const ovaries = new Map<Bloom, Body>();
      const brownish = oklch(0.38, 0.06, 55);
      for (const st of stems) {
        if (w.due()) yield;
        w.set({ colour: green, layer: 'wax', repeat: 0.2, grain: 0.5, gloss: 0.45, fuzz: 0.35, thick: 0.03, breath: 0.4, shy: 0.4, worn: 0, glow: 0, sway: 0, phase: 0.4 });
        const own = st.ovary < 1, swell = (t: number) => !own ? 0 : ease(st.ovary, st.ovary + (1 - st.ovary) * 0.55, t) * ease(1.06, 0.9, t), tone = st.bloom?.dead ? brownish : sepal;
        w.tube(st.points, (t) => st.r * (1.15 - 0.45 * t) * (1 + 1.1 * swell(t)), {
          rows: 40, radial: 10,
          // The ovary is ribbed, and turned half round on itself.
          lump: (u, t) => 0.1 * swell(t) * Math.cos(u * TAU * 3 + t * 5),
          dye: (ink, _u, v) => { ink.colour.lerp(blush, 0.55 * ease(0.2, 1, v)).lerp(tone, own ? 0.85 * ease(st.ovary, 1, v) : 0); ink.sway = 0.012 * v; },
        });
        if (st.ovary > 1) main = woven(w);
        else if (main && st.bloom) born(w, main, { wide: 1.9, reach: 0.02 });
        const skin: Body = woven(w);
        if (st.bloom) ovaries.set(st.bloom, skin);
        if (st.r > 0.015) for (let i = 0; i < 3; i++) {
          const t = 0.12 + 0.2 * i, p = along(st.points, t, new Vector3()), q = along(st.points, t + 0.14, new Vector3()), a = i * 2.6;
          const n = V(Math.cos(a), 0.1, Math.sin(a));
          w.set({ colour: green.clone().lerp(blush, 0.35), layer: 'vein', repeat: 0.2, thick: 0.01, grain: 0.6 });
          blade(w, [p.clone().addScaledVector(n, -st.r * 0.4), p.clone().lerp(q, 0.5).addScaledVector(n, st.r * 1.1), q.clone().addScaledVector(n, st.r * 3)], n, (v) => st.r * 2.1 * (0.8 + 0.7 * v) * (1 - v) ** 0.85, { columns: 8, rows: 12, cup: () => -0.9 });
          born(w, skin, { wide: 1, reach: st.r * 1.4, blush: 2.2 });
        }
      }
      // Leaves at the foot: broad straps, some mottled, some gone at the tip.
      const n = s.int('leaves', 2, 5), mottled = s.chance('mottled', 0.5);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + s.u('leafTurn') * TAU, d = V(Math.cos(a), 0, Math.sin(a) * 0.9), len = tall * s.range('leafL', 0.38, 0.72, i), up = s.range('leafUp', 0.12, 0.5, i);
        w.set({ colour: green.clone().multiplyScalar(0.8), layer: 'vein', repeat: 0.3, grain: 0.7, gloss: 0.6, fuzz: 0.05, thick: 0.02, worn: s.chance('leafEaten', 0.3, i) ? 0.5 : 0, breath: 0.35, shy: 0.25, phase: i, sway: 0.006 });
        blade(w, [0, 0.33, 0.66, 1].map((t) => base.clone().addScaledVector(d, len * t).add(V(0, 0.01 + len * up * Math.sin(t * 2.5) - pose * 0.02 * t, 0))), UP, (t) => len * s.range('leafW', 0.13, 0.24, i) * Math.sin(Math.PI * clamp01(0.12 + 0.86 * t)) ** 0.6, {
          columns: 12, rows: 24, cup: () => 0.4, ruffle: 0.08, waves: 4, salt: i,
          dye: (ink, u, v) => { if (mottled) ink.colour.lerp(blush, 0.7 * ease(0.1, 0.35, wob(u * 9, v * 13, i))); ink.colour.multiplyScalar(1 - 0.3 * Math.exp(-(((u - 0.5) * 16) ** 2))).lerp(oklch(0.45, 0.08, 60), ease(0.9, 1, v) * 0.8); },
        });
      }
      for (const b of blooms) { if (w.due()) yield; yield* bloom(w, b, pose, ovaries.get(b)!); w.tally++; }
    },
    skin: sepal, inner: blush,
    place: habit === 'epiphyte' ? s.pick('place', ['rain', 'cave', 'glade'] as const) : s.pick('place', ['dawn', 'glade', 'overcast', 'birch', 'rain'] as const),
    tufts: wood ? () => wood.tufts() : undefined,
    open: branch ? undefined : 0.26,
    roots: branch ? [] : [{ at: V(0, 0, 0), radius: 0.05, bed: 0.22 }],
    focus: blooms.reduce((a, b) => (b.dead || b.size * b.ripe < a.size * a.ripe ? a : b)).at.clone().add(V(0, 0, 0.08)),
    view: V(0.18 * s.s('viewX'), s.range('view', 0.05, 0.28), 1),
  };
};
void Color; void Quaternion;
