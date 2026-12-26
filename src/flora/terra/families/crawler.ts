import { crawlerCount } from '../../../genome/landCounts';
import { Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { Rail } from '../bones';
import { blade, clamp01, ease, lerp, TAU, V } from '../props';
import { placeBody, type Builder } from '../specimen';
import { UP, type Ink, type Weave } from '../weave';
import { born, spot, woven } from '../born';
import { crawl, FEELER, GAITS, LEG_BASE, LEG_BONES, longestStep, RINGS, sharpest, type Habit, type LegPlan } from './crawlerGait';
import type { Slices } from '../../../slices';

/**
 * Onychopoda: crawlers on many legs. Four forms are soft, with legs that are bags of blood
 * (velvet worms, caterpillars, tardigrades, the spined lobopods of the Cambrian); the plated ones
 * are true arthropods, with hard plates that slide over one another and jointed legs hung under
 * their edges. How they walk is in crawlerGait.ts.
 */
const LIVERIES = [
  { skin: [0.36, 0.12, 310], wart: [0.66, 0.16, 335], band: [0.86, 0.09, 85], foot: [0.75, 0.08, 40] },
  { skin: [0.5, 0.19, 27], wart: [0.72, 0.16, 50], band: [0.3, 0.08, 15], foot: [0.92, 0.04, 80] },
  { skin: [0.42, 0.09, 205], wart: [0.76, 0.12, 180], band: [0.86, 0.13, 95], foot: [0.8, 0.12, 60] },
  { skin: [0.5, 0.13, 255], wart: [0.8, 0.1, 225], band: [0.9, 0.05, 90], foot: [0.7, 0.16, 45] },
  { skin: [0.72, 0.13, 78], wart: [0.9, 0.08, 95], band: [0.4, 0.1, 40], foot: [0.35, 0.05, 40] },
  { skin: [0.3, 0.05, 150], wart: [0.72, 0.18, 130], band: [0.85, 0.16, 110], foot: [0.6, 0.14, 130] },
  { skin: [0.88, 0.03, 60], wart: [0.8, 0.09, 15], band: [0.6, 0.16, 5], foot: [0.9, 0.05, 30] },
] as const;
export { LEG_BONES };

export const crawler: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 12 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const skin = c(L.skin), wart = c(L.wart), band = c(L.band), foot = c(L.foot), dark = skin.clone().multiplyScalar(0.42);
  const { kind, pairs } = crawlerCount(s), jointed = kind === 'plated';
  const habit: Habit = kind === 'plated' ? s.pick('habit', ['centipede', 'millipede'] as const) : kind, flat = habit === 'millipede';
  const len = lerp(1.25, 2.05, P.tall), R = lerp(0.075, 0.135, P.size) * (jointed ? 1.2 : 1);
  const flatten = jointed ? 0.62 : s.range('flat', 0.72, 1), legL = R * s.range('leg', 0.85, 1.7) * (kind === 'spined' ? 1.6 : 1), spread = s.range('spread', 0.55, 1);
  const H = R * flatten + legL * 0.62, feel = R * s.range('feel', 2.4, 5.2), bands = s.pick('bands', [0, 5, 9, 14]), pattern = s.pick('pattern', ['bands', 'stripe', 'plain', 'spots'] as const);
  // The body, thicker behind the head and tapering to the tail; x runs forward, the head at +len/2.
  const girth = (t: number) => R * (0.62 + 0.45 * Math.sin(Math.PI * clamp01(0.12 + 0.76 * t))) * Math.sqrt(clamp01(t * 16 + 0.02)) * Math.sqrt(clamp01((1.0005 - t) * 9));
  const xAt = (t: number) => len * (0.5 - t);
  const segs = pairs, pitch = 0.8 * len / pairs, hips = Array.from({ length: pairs }, (_, i) => 0.1 + 0.8 * (i + 0.5) / pairs);
  const feelBase = LEG_BASE + pairs * 2 * LEG_BONES;

  const turnR = Math.max(0.42, len * 0.3), w2 = s.range('w2', 0.08, 0.2), w3 = s.range('w3', 0.03, 0.1), pA = s.u('pA') * 6, pB = s.u('pB') * 6, dir = s.pick('dir', [-1, 1]);
  const rail = new Rail((a) => { const r = turnR * (1 + 0.4 * w2 * Math.sin(2 * a + pA) + 0.4 * w3 * Math.sin(3 * a + pB)); return V(Math.cos(a * dir) * r * 1.16, 0, Math.sin(a * dir) * r * 0.96); });

  // The legs, measured so that nothing meets: on the inner side of the sharpest bend the feet are nearer each other
  // (`inner`), a step ends before the next foot, and a knee stays under the edge of the plate it hangs from.
  const gait = GAITS[habit], bend = sharpest(rail, R) * 1.06, inner = (z: number) => Math.max(0.35, 1 - bend * z);
  /** Half width of a plate, height of its edge and of its crown, over the girth. */
  const edgeZ = flat ? 1.5 : 1.14, edgeY = flat ? 0.02 : -0.12;
  const plateY = (u: number) => edgeY + (flatten + 0.05 - edgeY) * (flat ? 1 - Math.abs(u) ** 2.2 : Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.4)));
  const legs: LegPlan[] = [];
  let step = 0, gap = 0, crouch = 9, fat = 0, sole = 0;
  /** The longest step up to `most`, and the room between feet, for feet `wide` thick at z: legs `long` that lean to and fro stand closer than they are spaced. */
  const pace = (most: number, wide: number, z: number, long: number): [number, number] => {
    let best = most, room = 0;
    for (let k = 0; k < 12; k++) { room = wide / inner(z) * Math.hypot(1, 0.5 * best / long); best += 0.6 * (Math.min(most, longestStep(gait, pitch, room)) - best); }
    return [best, room];
  };
  if (jointed) {
    const outer = (g: number) => g * edgeZ + legL * (flat ? lerp(-0.05, 0.2, spread) : lerp(0.3, 0.7, spread));
    fat = Math.min(0.16 * R, 0.27 * pitch * inner(outer(R) + 0.2 * R));
    [step, gap] = pace(1.7 * H, 2.4 * fat, outer(R), outer(R) - 0.72 * R);
    const pose = (g: number, reach: number): LegPlan['joints'] | null => {
      const y0 = -0.3 * g, z0 = 0.72 * g, z3 = outer(g), tl = 0.3 * (H + y0), ay = -H + tl * 0.866, az = z3 - tl * 0.5, cap = edgeY * g - fat - 0.1 * g;
      const need = Math.hypot(ay - 0.035 - y0, az - z0, reach);
      for (let k = 0; k < 44; k++) {
        const zk = edgeZ * g + 0.06 * g + k * 0.03 * g, la = Math.hypot(cap - y0, zk - z0), lb = Math.hypot(zk - az, cap - ay - gait.lift * legL);
        if ((la + lb) * 0.985 < need) continue;
        // The knee while it stands under its hip.
        const d = Math.hypot(ay - y0, az - z0), on = (la * la - lb * lb + d * d) / (2 * d), off = Math.sqrt(Math.max(0, la * la - on * on)), dy = (ay - y0) / d, dz = (az - z0) / d;
        return [[y0, z0], [y0 + dy * on + dz * off, z0 + dz * on - dy * off], [ay, az], [-H, z3]];
      }
      return null;
    };
    // On the outer side of a bend a foot falls further ahead and stays further behind.
    const reach = () => 0.52 * step * (1 + 0.75 * bend * outer(R)) + 0.02 * R;
    for (; step > 0.01; step *= 0.93) if (hips.every((v) => pose(girth(v), reach()))) break;
    for (const v of hips) {
      const g = girth(v), joints = pose(g, reach())!, [j0, j1, j2] = joints, la = Math.hypot(j1[0] - j0[0], j1[1] - j0[1]), lb = Math.hypot(j2[0] - j1[0], j2[1] - j1[1]);
      legs.push({ v, x: xAt(v), joints });
      // Crouching, the knees rise against the plates: as far as that and no further.
      for (let k = 0; k < 40; k++) {
        const down = k * 0.01 * H, d = Math.hypot(j2[0] - j0[0] + down, j2[1] - j0[1]), on = (la * la - lb * lb + d * d) / (2 * d), off = Math.sqrt(Math.max(0, la * la - on * on));
        if (j0[0] + (j2[0] - j0[0] + down) / d * on + (j2[1] - j0[1]) / d * off > edgeY * g - fat - 0.03 * g) { crouch = Math.min(crouch, Math.max(0, down - 0.01 * H)); break; }
      }
    }
  } else {
    // Never so far out that the feet on the inner side of the sharpest bend would share one spot.
    const far = 0.62 / bend, out = (g: number) => Math.min(far, habit === 'woolly' ? 0.86 * g + 0.16 * legL : 0.78 * g + legL * lerp(0.45, 0.85, spread) * (habit === 'frilled' ? 0.6 : 0.8));
    fat = Math.min(R * 0.38 * (kind === 'spined' ? 0.66 : 1), 0.45 * pitch * (1 - gait.squeeze) * inner(0.7 * R));
    sole = Math.min(fat * 0.62, 0.25 * pitch * (1 - gait.squeeze) * inner(out(R)));
    [step, gap] = pace(Math.min(legL * 1.05, 0.9 * H), 2.85 * sole, out(R), Math.hypot(H - 0.36 * R, out(R) - 0.72 * R));
    for (const v of hips) {
      const g = girth(v), y0 = -0.43 * g * flatten, z0 = 0.72 * g, ry = -H - y0, rz = out(g) - z0;
      legs.push({ v, x: xAt(v), joints: [[y0, z0], [y0 + ry / 2 + 0.15 * rz, z0 + rz / 2 - 0.15 * ry], [-H, out(g)], [-H, out(g)]] });
    }
  }
  const slim = (i: number) => Math.min(1, girth(hips[i]) / R + 0.2);

  const mark = (t: number, a: number) => {
    if (pattern === 'bands') return bands ? ease(0.35, 0.7, Math.sin(t * TAU * bands)) : 0;
    if (pattern === 'stripe') return Math.max(ease(0.32, 0.12, Math.abs(a)), ease(0.18, 0.06, Math.abs(Math.abs(a) - 1.25)));
    if (pattern === 'spots') return ease(0.35, 0.55, Math.sin(t * TAU * segs * 0.5) * Math.cos(a * 2.6));
    return 0;
  };
  /** Bone of a place t along the body. */
  const on = (t: number) => clamp01(t) * (RINGS - 0.001);
  /** 1 where a leg joins the flank, at t and angle a from the back: the skin swells and creases there. */
  const root = (t: number, a: number) => { const f = (t - 0.1) / 0.8 * pairs - 0.5, i = Math.round(f); return i < 0 || i >= pairs ? 0 : Math.exp(-(((f - i) / 0.34) ** 2) - ((Math.abs(a) - 2) / 0.42) ** 2); };

  function* draw(w: Weave, pose: number): Slices<void> {
    w.framed = false;
    w.set({ colour: skin, layer: 'velvet', repeat: 0.2, grain: 0.85, gloss: kind === 'velvet' ? 0.3 : 0.22, fuzz: jointed ? 0.1 : kind === 'woolly' ? 0.7 : 0.5, thick: R * 0.5, worn: 0, glow: 0, swell: 0, sway: 0, breath: 0.35, shy: 1, pace: 1.6, phase: 0, bone: 0 });
    const k = 1 - 0.09 * pose, fold = s.range('fold', 0.03, 0.09);
    /** Skin at t along (0 the head) and angle a from the back. */
    const at = (t: number, a: number, out: Vector3, lift = 0) => {
      const fine = jointed ? 0 : 0.014 * Math.sin(t * TAU * segs * 3);
      const r = girth(t) * (1 + fold * Math.sin(t * TAU * segs * 1.0 + 1.2) + fine + (jointed ? 0 : 0.1 * root(t, a))) * k + lift, belly = Math.cos(a) < 0 ? 0.72 : 1;
      return out.set(xAt(t), Math.cos(a) * r * flatten * belly, Math.sin(a) * r);
    };
    w.grid(jointed ? 20 : 32, jointed ? 90 : Math.max(140, pairs * 11), [TAU * R, len], (u, v, out) => {
      at(v, u * TAU, out);
      // Behind a hard head the body draws in to a neck, or it stands round it like a hood.
      if (jointed) { const neck = lerp(0.58, 1, ease(0.02, 0.11, v)); out.y *= neck; out.z *= neck; }
    }, true, (ink, u, v) => {
      const a = u > 0.5 ? u * TAU - TAU : u * TAU, join = root(v, a);
      ink.bone = on(v);
      if (jointed) { ink.fuzz = 0; ink.colour.copy(dark).lerp(skin, 0.5).lerp(foot, 0.12 + 0.2 * ease(0.2, 0.9, Math.sin(v * TAU * segs))); return; }
      ink.colour.lerp(band, 0.85 * mark(v, a)).lerp(foot, 0.5 * ease(1.9, 2.8, Math.abs(a))).multiplyScalar((1 - 0.32 * ease(0.2, 0.9, Math.sin(v * TAU * segs + 1.2 + Math.PI) * 0.5 + 0.5)) * (1 - 0.12 * (0.5 - 0.5 * Math.sin(v * TAU * segs * 3))) * (1 - 0.4 * join * (1 - join) * 4 * 0.6));
    });
    const hide = woven(w), hideNet = w.nets.length - 3;
    /** Puts `p` on the hide as woven, `deep` under it: its folds are finer than its net, and on the formula of them small parts hovered. */
    const plant = (t: number, a: number, p: Vector3, out: Vector3, deep: number) => p.copy(spot(w, ((a / TAU) % 1 + 1) % 1, t, hideNet).at).addScaledVector(out, -deep);
    yield;
    const p = new Vector3(), q = new Vector3();
    // Papillae in rings: the velvet of a velvet worm. Each is a little cone of scales with a sense hair at its tip.
    if (kind === 'velvet' || kind === 'frilled') {
      const rows = Math.round(len / (R * 0.21)), across = 21, e1 = new Vector3(), e2 = new Vector3();
      for (let j = 1; j < rows; j++) for (let i = 0; i < across; i++) {
        if (w.due()) yield;
        const t = 0.02 + 0.96 * j / rows, a = ((i + (j % 2) * 0.5) / across - 0.5) * 4.6, id = j * across + i;
        if (root(t, a) > 0.12) continue;
        const main = i % 4 === 2, z = R * s.range('pap', 0.05, 0.088, id) * (main ? 1.35 : 1);
        at(t, a, p, -z * 0.35); at(t, a, q, z); q.sub(p).normalize();
        e1.set(-1, 0, 0).addScaledVector(q, q.x).normalize(); e2.crossVectors(q, e1);
        plant(t, a, p, q, z * 0.95);
        const tall = z * (main ? 2.55 : 2.15), base = skin.clone().lerp(wart, main ? 0.7 : 0.35 * s.u('pt', id)).lerp(band, 0.85 * mark(t, a));
        w.set({ bone: on(t), colour: base, layer: 'velvet', repeat: 0.05, grain: 0.5, gloss: 0.28, fuzz: 0.55, thick: 0.01 });
        w.grid(7, 4, [TAU * z, tall], (u, v, out) => {
          // A cone with a wide foot and a blunt tip, bent a little to the tail.
          const r = z * (0.8 * (1 - v) ** 1.3 + 0.48 * Math.sqrt(Math.max(0, 1 - v ** 3))), b = u * TAU;
          out.copy(p).addScaledVector(q, tall * v).addScaledVector(e1, Math.cos(b) * r + 0.18 * tall * v * v).addScaledVector(e2, Math.sin(b) * r);
        }, true, (ink, _u, v) => { ink.colour.multiplyScalar(0.62 + 0.5 * v).lerp(wart, 0.35 * ease(0.55, 1, v)); });
        if (main) { w.set({ colour: foot, grain: 0, gloss: 0.3, fuzz: 0, thick: 0.002 }); w.hair(p.clone().addScaledVector(q, tall * 0.9).addScaledVector(e1, 0.15 * tall), q.clone().addScaledVector(e1, 0.5), z * 1.0, z * 0.06); }
      }
    }
    // Frills stand out over the legs, which never rise as high as their roots.
    if (kind === 'frilled') for (let j = 0; j < pairs * 2; j++) for (const e of [-1, 1]) {
      if (w.due()) yield;
      const t = 0.09 + 0.84 * j / (pairs * 2), a = e * 1.22, l = R * s.range('fr', 0.9, 1.5, j); at(t, a, p); const o = V(-0.35, 0.5, e).normalize();
      w.set({ bone: on(t), colour: wart, layer: 'vein', repeat: 0.1, grain: 0.7, gloss: 0.25, fuzz: 0.3, thick: 0.005, breath: 0.8, phase: j * 0.5 });
      blade(w, [p, p.clone().addScaledVector(o, l * 0.5).add(V(0, l * (0.08 + 0.3 * pose), 0)), p.clone().addScaledVector(o, l).add(V(-l * 0.2, -l * 0.12 + l * 0.6 * pose, 0))], UP, (v) => l * 0.3 * Math.sin(Math.PI * clamp01(0.15 + 0.8 * v)) ** 0.6, { columns: 6, rows: 10, cup: () => 0.3, ruffle: 0.12, waves: 5, salt: j + e, dye: (ink, u, v) => { ink.colour.multiplyScalar(0.7 + 0.3 * v).lerp(band, 0.8 * ease(0.55, 1, Math.max(v, Math.abs(u * 2 - 1)))); } });
      born(w, hide, { wide: 1.3, reach: l * 0.2, blush: 2 });
      w.set({ breath: 0.35, phase: 0 });
    }
    // Plates: each rides stiff on its own segment, its hind edge over the front of the next, and slides there when the body bends.
    if (jointed) for (let j = 0; j < segs; j++) {
      if (w.due()) yield;
      const t0 = 0.032 + 0.93 * j / segs, mid = t0 + 0.465 / segs, long = 0.93 * len / segs * 1.34, broad = girth(mid), rough = s.range('boss', 0.4, 1), x0 = xAt(t0) + 0.02 * long, first = j === 0 ? 0.92 : 1;
      w.set({ colour: skin, layer: 'shell', repeat: 0.08, grain: 0.24, gloss: 0.62, fuzz: 0.05, thick: 0.02, bone: on(mid) });
      w.grid(26, 16, [R * 3, long * 1.3], (u, v, out) => {
        const e = u * 2 - 1, m = Math.abs(e), v1 = Math.min(1, v / 0.8), lip = ease(0.8, 1, v);
        // The last two draw in with the tail they close.
        const g = j < segs - 2 ? broad : Math.min(broad, girth(Math.min(0.985, t0 + v1 * 1.246 / segs)) * 1.04);
        // Seen from above: drawn out to a hind corner on the flat-backed ones, rounded on the others.
        const x = x0 - long * v1 + long * lip * 0.16 + long * (flat ? -0.2 * m ** 5 * v1 + 0.1 * m ** 6 * (1 - v1) : 0.24 * m ** 7 * v1 - 0.2 * m ** 7 * (1 - v1));
        const boss = flat ? rough * 0.035 * Math.max(0, Math.sin(v1 * Math.PI * 3)) * Math.max(0, Math.cos(e * 13)) * ease(1, 0.75, m) + 0.03 * ease(0.72, 0.9, m) * ease(1, 0.93, m) - 0.03 * Math.exp(-(((v1 - 0.36) / 0.05) ** 2)) * ease(0.8, 0.6, m)
          : -0.035 * Math.exp(-(((m - 0.32) / 0.035) ** 2)) * ease(0.05, 0.2, v1) + 0.03 * ease(0.84, 0.92, m);
        const rise = (j ? 1 : 0.35) * R * (0.035 + 0.13 * v1 * (1 - 0.6 * pose) + 0.05 * Math.sin(Math.PI * v1)) + g * boss - R * 0.075 * lip;
        out.set(x, g * plateY(e * 0.995) * (0.97 + 0.03 * k) + rise, g * edgeZ * first * e * (1 - 0.06 * lip));
      }, false, (ink, u, v) => {
        const e = Math.abs(u * 2 - 1), v1 = Math.min(1, v / 0.8);
        ink.colour.lerp(band, 0.75 * ease(0.74, 0.92, v1) + 0.6 * mark(t0, (u - 0.5) * 3.5) * (1 - ease(0.74, 0.92, v1))).lerp(wart, 0.6 * ease(0.8, 0.97, e));
        // Growth lines run with the hind edge, closer and closer to it; the rim is thin and worn, the front, always covered, pale.
        const lines = 0.5 + 0.5 * Math.sin(38 * v1 ** 2.4 + 2.2 * e * e + 0.5 * Math.sin(u * 21 + j));
        ink.colour.multiplyScalar((1 - 0.2 * lines * ease(0.3, 0.8, v1)) * (0.68 + 0.32 * ease(0.05, 0.35, v1)));
        ink.colour.lerp(foot, 0.35 * Math.max(ease(0.93, 0.99, v1), ease(0.95, 1, e)));
        if (v > 0.86) ink.colour.multiplyScalar(0.45);
        ink.gloss = 0.66 - 0.36 * ease(0.8, 1, Math.max(v1, e)) + 0.08 * (1 - lines);
        ink.thick = lerp(0.02, 0.006, ease(0.85, 1, Math.max(v1, e)));
      });
    }
    if (kind === 'spined') for (let j = 0; j < pairs; j++) for (const e of [-1, 1]) {
      const t = hips[j]; at(t, e * 0.5, p, -R * 0.08); const o = V(-0.35 - 0.3 * pose, 1, e * 0.5).normalize(), l = R * s.range('spine', 2, 3.6, j) * (1 - 0.35 * Math.abs(j / pairs - 0.45));
      w.set({ bone: on(t), colour: wart, layer: 'wax', repeat: 0.12, grain: 0.7, gloss: 0.5, fuzz: 0, thick: 0.012 });
      w.tube([p, p.clone().addScaledVector(o, l * 0.5), p.clone().addScaledVector(o, l).add(V(-l * 0.25, 0, 0))], (v) => R * 0.2 * (1.04 - v) * (1 + 0.025 * Math.sin(v * v * 90)), { rows: 24, radial: 8, dye: (ink, _u, v) => { ink.colour.copy(skin).lerp(wart, ease(0.02, 0.25, v)).lerp(band, ease(0.6, 1, v)).multiplyScalar(1 - 0.16 * (0.5 + 0.5 * Math.sin(v * v * 90)) * ease(0.6, 0.2, v)); ink.gloss = lerp(0.2, 0.55, ease(0.03, 0.2, v)); } });
      born(w, hide, { wide: 2, reach: R * 0.42, blush: 1.8 });
    }
    // Wool in rows of tufts, long on the back, and short over the feet, where it would drag.
    if (kind === 'woolly') for (let i = 0; i < 2600; i++) {
      if (w.due()) yield;
      const t = 0.02 + 0.96 * s.u('ht', i), a = 1.62 * s.s('ha', i), low = ease(0.95, 1.6, Math.abs(a)); at(t, a, p, -R * 0.03); at(t, a, q, R); q.sub(p).normalize().add(V(-0.5 - 0.3 * s.u('hb', i), 0.35 * low, 0));
      plant(t, a, p, q, R * 0.05);
      const tuft = Math.sin(t * TAU * segs) > 0.1;
      w.set({ bone: on(t), colour: tuft ? wart : band, layer: 'wax', grain: 0, gloss: 0.12, fuzz: 0.1, thick: 0.002, sway: 0.004 });
      w.hair(p, q, R * s.range('hl', 0.5, tuft ? 1.8 : 0.9, i) * (1 - 0.55 * low), R * 0.021, V(0, -R * 0.3 * (1 - 0.7 * low), 0), 4);
    }
    w.set({ sway: 0 });

    if (w.due()) yield;
    head(w, at);
    yield* limbs(w);
    w.set({ bone: -1, breath: 0, shy: 0 });
    w.outline.push(...rail.outline(H + R + (kind === 'spined' ? R * 2 : 0), R));
  }

  /** Eyes, mouth parts, the feelers. */
  const head = (w: Weave, at: (t: number, a: number, out: Vector3, lift?: number) => Vector3) => {
    const h = girth(jointed ? 0.05 : 0.035), eye = oklch(0.16, 0.02, 280), here = on(0.03);
    if (jointed) {
      // A hard capsule tucked under the first plate: a flat shield with a rolled rim above, cheeks and a lip below.
      const cx = xAt(0.012), long = h * 0.72;
      /** The capsule at X along it (-1 the neck, 1 the lip) and angle b from the crown. */
      const face = (X: number, b: number, out: Vector3) => {
        const r = Math.max(0, 1 - X * X) ** 0.375, c = Math.cos(b), m = Math.abs(b);
        // Two furrows run back from the feelers and one crosses the brow; the shield ends in a rim over the cheeks.
        const cut = 0.05 * Math.exp(-(((m - 0.42 - 0.12 * X) / 0.09) ** 2)) * ease(0.75, 0.45, X) * ease(-0.9, -0.5, X) + 0.05 * Math.exp(-(((X + 0.42 - 0.1 * c) / 0.05) ** 2)) * ease(1.3, 0.9, m);
        const rim = 0.05 * Math.exp(-(((m - 1.32) / 0.1) ** 2)) - 0.07 * Math.exp(-(((m - 1.56) / 0.1) ** 2)), q = r * (1 - cut + rim * ease(0.95, 0.6, X));
        return out.set(cx + X * long, h * (0.02 - 0.1 * X) + c * q * h * (c > 0 ? 0.47 : 0.54), Math.sin(b) * q * h * 0.88);
      };
      const shield = skin.clone().lerp(foot, 0.45), deep = shield.clone().multiplyScalar(0.12), spot = V(0, 0, 0), eyes = [[0.3, 1.13, 0.085], [0.47, 1.02, 0.062], [0.36, 0.86, 0.06], [0.14, 0.98, 0.055]];
      w.set({ bone: here, colour: shield, layer: 'shell', repeat: 0.036, grain: 0.13, gloss: 0.8, fuzz: 0.03, thick: 0.03 });
      w.grid(56, 34, [TAU * h, h * 2], (u, v, out) => { face(-Math.cos(v * Math.PI), u > 0.5 ? u * TAU - TAU : u * TAU, out); }, true, (ink, u, v) => {
        const b = Math.abs(u > 0.5 ? u * TAU - TAU : u * TAU), X = -Math.cos(v * Math.PI);
        ink.colour.multiplyScalar(0.72 + 0.32 * ease(-0.95, -0.2, X)).lerp(skin, 0.55 * ease(1.5, 1.75, b)).lerp(deep, 0.9 * Math.exp(-(((b - 1.54) / 0.07) ** 2)) + 0.6 * Math.exp(-(((b - 0.42 - 0.12 * X) / 0.05) ** 2)) * ease(0.75, 0.45, X) * ease(-0.9, -0.5, X));
        // The eyes stand in a field of their own pigment; the mouth is a line under the brow. Nearly black, both: the sun eats a stop.
        ink.colour.lerp(eye, 0.97 * ease(1.25, 0.55, Math.hypot((X - 0.31) / 0.3, (b - 1) / 0.32))).lerp(deep, 0.92 * ease(0.62, 0.86, X) * Math.exp(-(((Math.cos(b) * Math.sqrt(1 - Math.min(1, X * X)) + 0.24) / 0.05) ** 2)));
      }, (u, v) => { const down = (1 - v) * Math.PI * h * 0.8; return [Math.cos(u * TAU) * down, Math.sin(u * TAU) * down]; });
      for (const e of [-1, 1]) {
        // Each eye is a lens let into the shield, not a ball laid on it.
        w.set({ colour: eye, grain: 0, gloss: 0.95, fuzz: 0, thick: 0.02 });
        for (const [X, b, r] of eyes) { face(X, e * b, spot); w.ball(spot.lerp(V(cx + X * long, 0, 0), 0.035), h * r, { detail: 8 }); }
        // The socket of a feeler, a dark ring in the brow.
        w.set({ colour: deep.clone().lerp(shield, 0.2), layer: 'shell', grain: 0.13, gloss: 0.5 });
        w.ball(V(cx + h * 0.47, h * 0.2, e * h * 0.42), feelR * 1.12, { detail: 8, axis: V(1, 0.35, e * 0.45), long: 0.55 });
        w.set({ colour: foot.clone().lerp(dark, 0.45), grain: 0.13, gloss: 0.8, thick: 0.02 });
        // Jaws; on the hunters a pair of poison claws comes round from under the first legs.
        if (flat) w.ball(V(xAt(0.012) + h * 0.55, -h * 0.3, e * h * 0.3), h * 0.24, { detail: 7, axis: V(1, -0.5, 0), long: 1.3 });
        else w.tube([V(xAt(0.012) - h * 0.35, -h * 0.15, e * h * 0.35), V(xAt(0.012) + h * 0.3, -h * 0.46, e * h * 0.8), V(xAt(0.012) + h * 0.92, -h * 0.4, e * h * 0.42), V(xAt(0.012) + h * 1.02, -h * 0.38, e * h * 0.12)], (t) => h * 0.17 * (1 - 0.94 * t ** 1.3), { rows: 18, radial: 10, dye: (ink, _u, v) => { ink.colour.lerp(eye, ease(0.5, 0.75, v)); } });
      }
    } else for (const e of [-1, 1]) {
      w.set({ bone: here, colour: eye, layer: 'wax', grain: 0, gloss: 1, fuzz: 0, thick: 0.02 });
      at(0.035, e * 1.12, brow, -R * 0.035); w.ball(brow, R * 0.12, { detail: 10 });
      w.set({ colour: foot, layer: 'velvet', repeat: 0.08, grain: 0.7, gloss: 0.3, fuzz: 0.4 });
      w.tube([V(xAt(0.055), -h * 0.1, e * h * 0.45), V(xAt(0.02), -h * 0.45, e * h * 1.2), V(xAt(-0.005), -h * 0.55, e * h * 1.3)], (t) => R * 0.16 * (1 - 0.45 * t) * (1 + 0.07 * Math.sin(t * 40)), { rows: 16, radial: 10 });
    }
    for (const e of [0, 1]) {
      const base = feelBase + e * (FEELER + 1), n = 20;
      // Woven straight along x from the origin; the bones bend it.
      if (jointed) {
        for (let i = 0; i < FEELER; i++) {
          const l = feel / FEELER, r = feelR * (1 - 0.09 * i);
          w.set({ bone: base + i, colour: skin.clone().lerp(foot, 0.14 * i), layer: 'wax', repeat: 0.1, grain: 0.5, gloss: 0.35, fuzz: 0.35, thick: 0.012 });
          w.tube([V(l * (i - (i ? 0.04 : 0.3)), 0, 0), V(l * (i + 0.5), 0, 0), V(l * (i + 1.02), 0, 0)], (t) => r * (0.58 + 0.46 * Math.sin(Math.PI * clamp01(t * 0.86 + 0.03)) ** 0.8 * (0.7 + 0.5 * t)) * (t > 0.99 ? 0.35 : 1), { rows: 12, radial: 10, dye: (ink, _u, v) => { ink.colour.multiplyScalar(0.72 + 0.4 * ease(0.04, 0.3, v)).lerp(wart, 0.55 * ease(0.72, 0.95, v)); } });
        }
        continue;
      }
      // Its root opens into the head on every side but the eye's.
      w.set({ colour: skin, layer: 'velvet', repeat: 0.1, grain: 0.7, gloss: 0.25, fuzz: 0.5, thick: 0.015 });
      w.tube([V(-feelR * 2, 0, 0), V(feel * 0.5, 0, 0), V(feel, 0, 0)], (t) => feelR * (1 - 0.6 * t) * (1 + 0.16 * Math.sin(t * TAU * n) * ease(0, 0.12, t)) * Math.sqrt(clamp01((1.0002 - t) * 18)), { rows: 84, radial: 14, lump: (u, t) => 0.55 * Math.exp(-(t * feel) / (feelR * 1.4)) * ease(-0.75, 0.5, (e ? 1 : -1) * Math.sin(u * TAU)), dye: (ink, _u, v) => { ink.bone = base + v * (FEELER - 0.001); ink.colour.lerp(wart, 0.7 * ease(0.2, 0.8, Math.sin(v * TAU * n) * 0.5 + 0.5)).lerp(foot, ease(0.88, 0.95, v)); } });
    }
  };

  function* limbs(w: Weave): Slices<void> {
    const claw = oklch(0.2, 0.03, 40);
    for (let i = 0; i < pairs; i++) for (const e of [0, 1]) {
      if (w.due()) yield;
      w.tally++;
      const b = LEG_BASE + (i * 2 + e) * LEG_BONES, side = e ? 1 : -1, { v: t, x, joints } = legs[i], [j0, j1, j2, j3] = joints.map(([y, z]) => V(x, y, side * z));
      if (jointed) {
        const r = fat * (0.75 + 0.25 * slim(i)), hard = (ink: Ink, v: number) => { ink.colour.multiplyScalar(0.8 + 0.25 * Math.sin(Math.PI * v)).lerp(foot, 0.55 * ease(0.86, 1, v)); };
        const part = (from: Vector3, to: Vector3, wide: (t: number) => number, dye: (ink: Ink, v: number) => void, rows = 12) => w.tube([from, from.clone().lerp(to, 0.5), to], wide, { rows, radial: 8, dye: (ink, _u, v) => dye(ink, v) });
        // The socket and the coxa belong to the flank.
        w.set({ bone: on(t), colour: dark.clone().lerp(foot, 0.3), layer: 'wax', repeat: 0.1, grain: 0.6, gloss: 0.3, fuzz: 0.1, thick: r });
        part(j0.clone().add(V(0, r * 1.2, -side * r * 6)), j0.clone().add(V(0, -r * 0.05, side * r * 0.35)), (q) => r * (1.75 - 0.7 * q) * Math.sqrt(clamp01((1.01 - q) * 21)), (ink, v) => { ink.colour.lerp(skin, 0.7 * ease(0.3, 0.6, v)); }, 10);
        w.set({ bone: b, colour: skin.clone().lerp(foot, 0.12), gloss: 0.36, grain: 0.6 });
        part(j0, j1, (q) => r * (0.66 + 0.42 * Math.sin(Math.PI * clamp01(0.12 + 0.72 * q)) ** 0.8) * Math.sqrt(clamp01((1.012 - q) * 22)), hard, 11);
        w.set({ bone: b + 1, colour: foot.clone().multiplyScalar(0.7), gloss: 0.25 });
        w.ball(j1, r * 0.78, { detail: 6 });
        w.set({ colour: skin.clone().lerp(foot, 0.3), gloss: 0.36 });
        part(j1, j2, (q) => r * lerp(0.82, 0.52, q) * (1 + 0.16 * Math.sin(Math.PI * q)) * Math.sqrt(clamp01((1.012 - q) * 22)), hard, 11);
        w.set({ colour: foot, grain: 0, gloss: 0.2, thick: 0.002 });
        for (let h = 0; h < 5; h++) { const f = 0.3 + 0.16 * h, a = h * 2.4 + i; w.hair(j1.clone().lerp(j2, f).add(V(Math.cos(a) * r * 0.3, 0, Math.sin(a) * r * 0.3)), V(0.4 * Math.cos(a), -1, Math.sin(a)), r * 1.1, r * 0.07); }
        w.set({ bone: b + 2, colour: skin.clone().lerp(foot, 0.6), layer: 'wax', grain: 0.5, gloss: 0.36, thick: r * 0.6 });
        w.ball(j2, r * 0.52, { detail: 5 });
        part(j2, j3, (q) => r * (0.5 * (1 - q) ** 0.7 + 0.05) * (1 + 0.1 * Math.sin(q * 26) * (1 - q)), (ink, v) => { ink.colour.lerp(claw, ease(0.66, 0.8, v)); }, 18);
        continue;
      }
      const wide = fat * slim(i), pad = sole * slim(i), end = V(x, -H + pad * 0.5, j3.z);
      w.set({ colour: skin, layer: 'velvet', repeat: 0.12, grain: 0.8, gloss: 0.22, fuzz: 0.45, thick: wide });
      // Rings that gather when the leg is short; the root widens into the flank.
      // It starts well inside the flank: a stump that began at the skin stood open beside it.
      // From the skin on it is shaped and bends as if it began there (`past`).
      const sunk = Math.min(wide * 1.5, 0.6 * Math.hypot(j0.y, j0.z)), skinAt = 0.5 * sunk / (sunk + j0.distanceTo(j1)), past = (q: number) => (q < 0.5 ? 0.5 * Math.max(0, (q - skinAt) / (0.5 - skinAt)) : q);
      w.tube([j0.clone().add(V(0, -j0.y, -j0.z).setLength(sunk)), j1, end], (at) => { const q = past(at); return (lerp(wide, pad * 0.82, q ** 0.92) + wide * 0.32 * Math.exp(-q * 6)) * (1 + 0.055 * Math.sin(q * TAU * 7) * ease(0.1, 0.3, q)); }, { rows: 32, radial: 11, dye: (ink, _u, at) => {
        const v = past(at);
        ink.bone = b + (v < 0.5 ? ease(0, 0.5, v) : 1 + ease(0.5, 1, v)) * 0.9995;
        ink.colour.lerp(foot, ease(0.5, 0.92, v)).lerp(wart, 0.35 * ease(0.6, 1, Math.sin(v * TAU * 7) * 0.5 + 0.5)).multiplyScalar((1 - 0.28 * ease(0.5, 0, Math.sin(v * TAU * 7) * 0.5 + 0.5)) * lerp(0.62, 1, ease(0.1, 0.34, v)));
      } });
      // The sole: a soft pad with a toe that carries two claws.
      w.set({ bone: b + 1.9995, colour: foot, gloss: 0.3, repeat: 0.06 });
      w.ball(end, pad * 1.02, { detail: 9, long: 0.49 });
      w.ball(V(x + pad * 0.72, -H + pad * 0.42, j3.z), pad * 0.46, { detail: 7, long: 0.8 });
      w.set({ colour: claw, layer: 'wax', grain: 0, gloss: 0.7, thick: 0.01 });
      for (const g of [-1, 1]) w.hair(V(x + pad * 0.95, -H + pad * 0.5, j3.z + g * pad * 0.22), V(1, 0.1, g * 0.25), pad * 0.7, pad * 0.12, V(0, -pad * 0.42, 0), 4);
    }
  }

  const feelR = R * (jointed ? 0.13 : 0.22), h0 = girth(jointed ? 0.05 : 0.035), brow = V(0, 0, 0);
  const salt = s.u('salt') * 20, lazy = s.range('lazy', 0.2, 0.5), quick = s.range('quick', 0.1, 0.17) * { velvet: 1, centipede: 1.5, millipede: 0.9, spined: 0.9, woolly: 0.8, frilled: 0.95 }[habit];
  const life = crawl({
    gait, habit, jointed, rail, len, R, H, legL, legs, step, gap, crouch: jointed ? crouch : 0.14 * legL, lazy, salt, girth,
    speed: Math.min(quick, gait.rate * step / gait.fast),
    feel, feelR, brow: jointed ? V(xAt(0.012) + h0 * 0.5, h0 * 0.22, h0 * 0.42) : V(xAt(0.012), h0 * flatten * 0.3, h0 * 0.5),
  });
  const line: Vector3[] = [], along = V(0, 0, 0);
  for (let i = 0; i < 64; i++) { const p = V(0, 0, 0); rail.at(rail.length * i / 64, p, along); line.push(p); }
  // It lies along its bend, never at full length.
  const tall = H + R * (kind === 'spined' ? 3 : 1.2), subject = { at: V(0, 0, 0), ahead: V(1, 0, 0), wide: Math.min(len, 2.32 * turnR) + 2 * R, tall };
  return {
    draw, subject, animate(time, dt) { life.animate(time, dt); placeBody(subject, RINGS, len, tall / 2 - H); }, gauge: life.gauge, focus: life.focus,
    skin, inner: wart, dew: 0,
    way: { points: line, wide: Math.max(...legs.map((l) => l.joints[3][1])) + R, feel: feel + R },
    place: s.pick('place', ['rain', 'birch', 'cave', 'overcast', 'glade', 'rain', 'dawn', 'desert'] as const),
    carpet: { shoots: 5000, height: 0.036, setae: 5 },
    view: V(0.3 * s.s('viewX'), s.range('view', 0.2, 0.55), 1),
  };
};
