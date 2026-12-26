import { succulentCount } from '../../../genome/landCounts';
import { Color, Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { blade, clamp01, ease, lerp, stone, TAU, V, wob } from '../props';
import { spot } from '../born';
import { along } from '../../shapes';
import type { Builder } from '../specimen';
import { UP, type Weave } from '../weave';

/**
 * Fenestrata: succulents that live by windows. A leaf is a swollen body cut off by a clear pane:
 * pairs fused like split stones, clubs, toothed jaws, or a rosette of glass-tipped tongues. By
 * day it swells; touched, it draws down into the grit and shuts.
 */
const LIVERIES = [
  { skin: [0.6, 0.05, 60], pane: [0.42, 0.06, 95], line: [0.34, 0.09, 30], bloom: [0.9, 0.14, 100] },
  { skin: [0.58, 0.08, 155], pane: [0.5, 0.11, 145], line: [0.78, 0.08, 130], bloom: [0.95, 0.02, 100] },
  { skin: [0.66, 0.08, 20], pane: [0.45, 0.1, 5], line: [0.32, 0.1, 350], bloom: [0.72, 0.18, 345] },
  { skin: [0.7, 0.03, 220], pane: [0.5, 0.05, 200], line: [0.36, 0.05, 250], bloom: [0.8, 0.13, 60] },
  { skin: [0.55, 0.12, 120], pane: [0.62, 0.15, 125], line: [0.4, 0.14, 25], bloom: [0.7, 0.2, 30] },
  { skin: [0.48, 0.09, 320], pane: [0.36, 0.09, 300], line: [0.66, 0.08, 340], bloom: [0.88, 0.09, 330] },
] as const;

const STEM = new Color();
/** Where along a leaf of a fan its blunt, clear end begins. */
const FAN = 0.9;

export const succulent: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 12 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const skin = c(L.skin), pane = c(L.pane), line = c(L.line), bloom = c(L.bloom).multiplyScalar(0.62), pale = pane.clone().lerp(oklch(0.88, 0.09, 125 + hue), 0.45);
  const { habit, n } = succulentCount(s);
  const net = s.range('net', 5, 14), papery = s.range('papery', 0.3, 1);
  const pebbles = Array.from({ length: s.int('pebbles', 26, 60) }, (_, i) => ({ a: s.u('pa', i) * TAU, r: 0.16 + 1.25 * s.u('pr', i) ** 0.8, z: s.range('ps', 0.018, 0.075, i) * (s.chance('big', 0.04, i) ? 2.6 : 1), i }));
  const warm = s.chance('quartz', 0.5);

  /**
   * The crown of a swollen leaf, from its widest line (r = 1, height 0) to its middle (height 1): one curve, nearly flat above
   * and round at the shoulder. The flesh comes up over the shoulder as far as `RIM` and the clear pane goes on from there.
   */
  const RIM = 0.84, crown = (r: number) => Math.sqrt(Math.max(0, 1 - Math.max(0, r) ** 2.6)), dent = (a: number, salt: number) => 1 + 0.05 * Math.sin(a * 3 + salt) + 0.025 * Math.sin(a * 7 + salt * 2.3);
  /** The clear pane: a dark depth, a net of pale lines, glints. `at` is the middle of the widest line, `h` the height of the crown. */
  const window = (w: Weave, at: Vector3, X: Vector3, Y: Vector3, Z: Vector3, rx: number, rz: number, h: number, salt: number, slit: number, columns = 40, rows = 15) => {
    w.grid(columns, rows, [TAU * rx * 0.8, rx], (u, v, out) => {
      const a = u * TAU, r = v * RIM * lerp(1, dent(a, salt), v), x = Math.cos(a) * r, z = Math.sin(a) * r;
      out.copy(at).addScaledVector(X, x * rx * (x * slit < 0 ? 0.3 : 1)).addScaledVector(Z, z * rz).addScaledVector(Y, h * crown(r) + 0.02 * rx * (1 - v ** 4) * wob(x * 8, z * 8, salt));
    }, true, (ink, u, v) => {
      const a = u * TAU, x = Math.cos(a) * v, z = Math.sin(a) * v;
      const l = Math.abs(Math.sin(x * net + 1.4 * Math.sin(z * net * 0.7 + salt)) * Math.sin(z * net * 0.85 + 1.2 * Math.sin(x * net * 0.6 - salt)));
      const m = ease(0.2, 0.05, l) * (0.35 + 0.65 * ease(0.3, 1, v)), rimK = ease(0.8, 1, v + 0.07 * wob(a * 3, v * 3, salt));
      ink.colour.copy(pane).multiplyScalar(lerp(0.4, 1, v)).lerp(line, m * 0.85).lerp(skin, rimK);
      ink.gloss = lerp(0.97, 0.3, Math.max(rimK, m * 0.5)); ink.grain = lerp(0.1, 0.6, rimK); ink.thick = lerp(0.03, 0.05, v);
    });
  };
  const body = (w: Weave, salt: number, r: number) => w.set({ colour: skin, layer: 'wax', repeat: r * 1.4, grain: 0.9, gloss: 0.34, fuzz: 0.12, thick: r * 0.4, worn: 0, glow: 0, swell: 0, phase: salt, sway: 0, breath: 0.7, shy: 1, pace: 0.6, bone: -1 });
  const sheath = (w: Weave, at: Vector3, r: number, salt: number) => {
    // Last year's leaves, dried to paper round the foot.
    w.set({ colour: oklch(0.72, 0.05, 72), layer: 'paper', repeat: 0.18, grain: 1, gloss: 0.2, fuzz: 0.1, thick: 0.004, worn: 0.35, breath: 0.2, shy: 0.2 });
    w.turn(at, UP, [[r * 1.02, -0.03], [r * 1.12, r * 0.22], [r * 1.07, r * 0.5 * papery], [r * 1.22, r * 0.78 * papery]], { rows: 14, radial: 40, lump: (u, v) => 0.06 * wob(u * 14, v * 6, salt), lift: (u, v) => v * r * 0.22 * Math.sin(u * TAU * 4 + salt) * papery });
  };
  const throat = bloom.clone().multiply(new Color(0.62, 0.2, 0.55));
  /** A flower on its own stalk: `root` is where the stalk leaves the plant, inside its flesh. */
  const flower = (w: Weave, at: Vector3, r: number, open: number, salt: number, root: Vector3, girth = r * 0.055) => {
    const lift = at.clone().sub(root), way = lift.clone().normalize(), calyx = skin.clone().lerp(line, 0.25), cupR = Math.max(r * 0.1, girth * 1.5);
    w.set({ colour: skin, layer: 'wax', repeat: 0.1, grain: 0.7, gloss: 0.34, fuzz: 0.12, thick: girth * 0.7, worn: 0, glow: 0, swell: 0, breath: 0.5, shy: 1.2, sway: 0.004, phase: salt });
    // The stalk leaves the plant wide, thins, and swells into the cup that holds the crown.
    const bow = V(0.06 * s.s('bowX', salt), 0, 0.06 * s.s('bowZ', salt)).multiplyScalar(lift.length());
    w.tube([root, root.clone().addScaledVector(lift, 0.5).add(bow), at.clone().addScaledVector(way, -r * 0.05)], (t) => girth * (1 + 0.9 * (1 - ease(0, 0.4, t))) * lerp(1, 0.86, t), { rows: 14, radial: 10, dye: (ink, _u, v) => { ink.colour.lerp(calyx, 0.7 * v); } });
    w.turn(at.clone().addScaledVector(way, -r * 0.09), way, [[girth * 0.9, 0], [cupR * 0.95, r * 0.035], [cupR * 1.1, r * 0.1], [cupR * 1.16, r * 0.17], [cupR * 1.05, r * 0.16], [cupR * 0.5, r * 0.09]], { rows: 13, radial: 20, lift: (u, v) => r * 0.075 * ease(0.35, 0.68, v) * ease(1, 0.72, v) * (0.5 + 0.5 * Math.cos(u * TAU * 5)), dye: (ink, _u, v) => { ink.colour.copy(calyx).multiplyScalar(lerp(0.75, 1.1, v)); ink.thick = lerp(girth * 0.7, 0.004, ease(0.2, 0.6, v)); } });
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 26; i++) {
      const a = (i + ring * 0.5) / 26 * TAU, d = V(Math.cos(a), 0, Math.sin(a)), l = r * (1 - ring * 0.18) * s.range('petal', 0.85, 1.08, i + ring * 30);
      w.set({ colour: bloom, layer: 'vein', repeat: 0.12, grain: 0.8, gloss: 0.42, worn: 0, glow: 0, thick: 0.004, fuzz: 0.12, breath: 0.5, shy: 1.2, sway: 0.004, phase: salt });
      // Each petal rides a little over or under its neighbours, so one shades the next.
      const lie = l * (0.05 * s.s('lie', i + ring * 30) + (i % 2 ? 0.045 : 0)), tone = s.range('petalTone', 0.82, 1.08, i + ring * 30);
      blade(w, [at, at.clone().addScaledVector(d, l * 0.4 * open).addScaledVector(UP, l * (0.3 + 0.35 * (1 - open)) + ring * 0.03 * r + lie * 0.6), at.clone().addScaledVector(d, l * open).addScaledVector(UP, l * (0.25 + 0.75 * (1 - open)) + ring * 0.08 * r + lie)], UP.clone().addScaledVector(d, -0.3), (t) => l * 0.075 * Math.sin(Math.PI * clamp01(0.12 + 0.83 * t)) ** 0.5, { columns: 10, rows: 9, cup: () => 0.62, ruffle: 0.1, salt: i + ring * 30, dye: (ink, u, v) => {
        // A fold down the middle, fine veins beside it, a deep throat and a tip thin enough to glow.
        const x = Math.abs(u * 2 - 1), fold = Math.exp(-((x * 5) ** 2)), veins = 0.5 + 0.5 * Math.cos(x * 15);
        ink.colour.lerp(throat, Math.min(1, 0.9 * ease(0.75, 0.1, v) + 0.6 * fold * (1 - 0.6 * v) + 0.42 * veins * (1 - v * 0.5))).multiplyScalar(tone * lerp(0.72, 1.05, v));
        ink.thick = lerp(0.009, 0.0015, ease(0.15, 0.9, v)) + 0.004 * fold * (1 - v);
      } });
    }
    w.set({ colour: oklch(0.85, 0.16, 90), layer: 'wax', gloss: 0.3, thick: 0.004 });
    // A half shut crown leaves little room: the stamens stay inside it.
    const wide = 0.24 * open * 0.28 / (0.3 + 0.35 * (1 - open));
    for (let i = 0; i < 60; i++) { const a = i * 2.4, q = r * wide * Math.sqrt(i / 60), p = at.clone().add(V(Math.cos(a) * q, r * 0.28, Math.sin(a) * q)); w.hair(at, p.clone().sub(at), p.distanceTo(at), 0.0028, undefined, 2); w.ball(p, 0.0062, { detail: 3 }); }
  };

  /** A pair of leaves fused below, parted by a cleft. */
  const pair = (w: Weave, at: Vector3, r: number, yaw: number, salt: number, pose: number, gape: number) => {
    const X = V(Math.cos(yaw), 0, Math.sin(yaw)), Z = V(-Math.sin(yaw), 0, Math.cos(yaw)), h = r * s.range('tallS', 0.75, 1.25, salt) * (1 - 0.13 * pose), uneven = 0.12 * s.s('uneven', salt);
    for (const e of [-1, 1]) {
      const k = 1 + e * uneven, open = gape * (1 - 0.6 * pose);
      const mid = at.clone().addScaledVector(X, e * (r * 0.17 + open * 0.5)), rx = r * 0.8 * k, rz = r * 0.86;
      const Y = UP.clone().addScaledVector(X, e * (0.05 + open * 0.9)).normalize(), cap = r * 0.5, wall = h * k - r * 0.2, top = mid.clone().addScaledVector(Y, wall);
      body(w, salt, r);
      const Xs = X.clone().addScaledVector(Y, -X.dot(Y)).normalize();
      // The flank swells out of the ground, then turns over a round shoulder: nothing alive has the edge of a cut cheese.
      w.grid(40, 20, [TAU * r * 0.6, h], (u, v, out) => {
        const a = u * TAU, t = Math.min(1, v / 0.55), g = Math.max(0, (v - 0.55) / 0.45), flat = Math.cos(a) * e < 0 ? 0.3 : 1;
        const full = g > 0 ? 1 - (1 - RIM * dent(a, salt + e)) * g * g : (Math.sin(Math.PI * (0.17 + 0.33 * t)) ** 0.7) * (1 + 0.03 * wob(a * 2, t * 3, salt) * t * (1 - t) * 4);
        out.copy(at).lerp(mid, ease(0, 0.6, t)).addScaledVector(Y, wall * t + (g > 0 ? cap * crown(full) : 0)).addScaledVector(Xs, Math.cos(a) * rx * full * flat).addScaledVector(Z, Math.sin(a) * rz * full);
      }, true, (ink, u, v) => { ink.colour.multiplyScalar(lerp(0.6, 1.05, v)).lerp(line, 0.4 * ease(0.2, 0.6, wob(u * 9, v * 5, salt)) * ease(0.4, 1, v)); });
      window(w, top, Xs, Y, Z, rx, rz, cap, salt + e, e);
    }
    if (s.chance('sheath', 0.75, salt)) sheath(w, at, r * 0.98, salt);
    if (s.chance('flower', 0.3, salt)) flower(w, at.clone().addScaledVector(UP, h * 0.85), r * s.range('fr', 0.8, 1.25, salt), lerp(0.5, 1, s.u('fo', salt)) * (1 - 0.65 * pose), salt, at.clone().addScaledVector(UP, h * 0.35));
  };

  /** A tower: pairs of leaves, each turned across the last, born from the flesh of one upright stem. */
  const tower = (w: Weave, pose: number) => {
    const R = lerp(0.42, 0.62, P.size), tall = R * 1.9 * (n - 1) / n, leanX = 0.12 * s.s('leanX') * R, leanZ = 0.08 * s.s('leanZ') * R, toothed = s.chance('toothedTower', 0.4), bloomed = s.chance('flowerJ', 0.5);
    const mid = (y: number) => { const t = clamp01(y / tall); return V(leanX * (t * t - 0.35 * Math.sin(t * Math.PI)), y, leanZ * (t * t + 0.4 * Math.sin(t * 5))); };
    const nodeAt = (i: number) => (i / n) * R * 1.9 + 0.012 * R * s.s('node', i), step = R * 1.9 / n;
    const girth = (y: number) => R * lerp(0.064, 0.036, clamp01(y / tall)) * (1 + 0.16 * Math.max(0, Math.cos((y / step - 0.5) * Math.PI)) ** 6) * (y > tall ? ease(tall + step * 1.1, tall, y) * 0.35 + 0.65 : 1);
    const wood = skin.clone().lerp(oklch(0.5, 0.06, 55), 0.6), skinAt = (az: number, y: number, out = new Vector3()) => { const g = girth(y); return out.copy(mid(y)).add(V(Math.cos(az) * g, 0, Math.sin(az) * g)); };
    const stemColour = (y: number, to: Color) => to.copy(wood).lerp(skin, 0.75 * ease(0.05, 0.75, y / tall)).lerp(line, 0.22).multiplyScalar(0.9);
    body(w, 0, R * 0.08);
    w.set({ breath: 0.2 });
    const end = tall + step * 0.55, length = end + 0.06;
    w.tube(Array.from({ length: 9 }, (_, j) => mid(-0.06 + length * j / 8)), (t) => girth(-0.06 + length * t) * (t > 0.985 ? 0.4 : 1), { rows: 60, radial: 16, dye: (ink, u, _v, p) => { stemColour(p.y, ink.colour); ink.colour.multiplyScalar(1 + 0.14 * wob(u * 9, p.y * 60 / R, 3)); ink.grain = 0.8; } });
    // Two small leaves still folded over the growing point, unless a flower has taken it.
    for (let i = 0; i < n + (bloomed ? 0 : 2); i++) {
      const bud = i >= n;
      if (!bud) w.tally++;
      const inner = Math.min(1, i / n), y0 = bud ? tall + step * 0.45 : nodeAt(i), a = i * Math.PI + Math.floor(i / 2) * (Math.PI / 2) + 0.12 * s.s('la', i) + 0.16 * s.s('turnT', Math.floor(i / 2));
      const d = V(Math.cos(a), 0, Math.sin(a)), young = ease(0.55, 1, inner), up = (bud ? 1.22 : lerp(0.34, 0.86, inner ** 1.4) + 0.13 * s.s('tilt', i)) + 0.22 * pose * (bud ? 0.3 : 1);
      const len = R * (bud ? 0.17 : 0.6 * (1 - inner * 0.55) * s.range('lenT', 0.86, 1.12, i) * (i < 2 ? 0.82 : 1));
      const axis = d.clone().multiplyScalar(Math.cos(up)).addScaledVector(UP, Math.sin(up)), nrm = UP.clone().multiplyScalar(Math.cos(up)).addScaledVector(d, -Math.sin(up)), side = new Vector3().crossVectors(axis, nrm);
      const wide = len * s.range('wideT', 0.35, 0.44, i), deep = len * s.range('deepT', 0.17, 0.25, i), hook = 0.13 * s.s('hook', i), arch = s.range('arch', -0.1, 0.2, i), skew = 0.16 * s.s('skew', i);
      const g = girth(y0), root = mid(y0).addScaledVector(d, g * 0.5);
      // A blade widest past its middle, closing to a blunt point; the neck is a third of it.
      const prof = (v: number) => lerp(0.44, 1, ease(0, 0.58, v)) * (1 - clamp01(v) ** 4.6) ** 0.56;
      const section = (q: number, v: number, out: Vector3) => {
        const x = Math.sin(q), y = Math.cos(q), keel = y < 0 ? -(Math.abs(y) ** 1.25) * deep * (1 + 0.35 * v) : y * deep * 0.3, k = prof(v);
        return out.copy(root).addScaledVector(axis, len * v).addScaledVector(side, x * wide * k * (1 + skew * x * v) + hook * len * v * v).addScaledVector(nrm, keel * Math.sqrt(k) * 0.9 + arch * len * v * v - 0.12 * wide * k * (1 - x * x) * ease(0.1, 0.5, v) * (y > 0 ? 1 : 0));
      };
      const birth = 0.27, neck = Math.max(0.12, g * 1.25 / len), along = (v: number) => neck + (1 - neck) * (1 - (1 - Math.max(0, v - birth) / (1 - birth)) ** 1.45), foot = new Vector3(), bend = new Vector3(), leaf = new Vector3();
      const hold = 1.18, sole = Math.min(step * 0.42, deep * 0.6);
      body(w, i * 0.7, wide);
      w.grid(28, 26, [TAU * wide * 0.8, len], (u, v, out) => {
        const q = u * TAU, t = Math.min(1, v / birth);
        if (v >= birth) { section(q, along(v), out); return; }
        // The foot lies on the stem's own skin, half round it, and curves away into the neck of the blade.
        const x = Math.sin(q), y = Math.cos(q);
        section(q, neck, leaf); section(q, 0, bend);
        const turnAt = Math.max(-1, Math.min(1, bend.clone().sub(mid(bend.y)).dot(side) / g * 0.8));
        skinAt(a - Math.asin(turnAt) * Math.sign(side.dot(V(Math.sin(a), 0, -Math.cos(a))) || 1), bend.y, bend);
        skinAt(a - x * hold * Math.sign(side.dot(V(Math.sin(a), 0, -Math.cos(a))) || 1), y0 + y * sole - sole * 0.35 * x * x, foot);
        out.copy(foot).multiplyScalar((1 - t) ** 2).addScaledVector(bend, 2 * t * (1 - t)).addScaledVector(leaf, t * t);
        if (v < 0.01) out.addScaledVector(d, -g * 0.03);
      }, true, (ink, u, v, p) => {
        const q = u * TAU, vv = along(v), face = ease(-0.1, 0.5, Math.cos(q));
        const glass = (0.55 + 0.45 * face) * ease(0.45, 0.72, vv + 0.05 * Math.sin(q * 7 + i)) * ease(1.02, 0.9, Math.abs(Math.sin(q))), stripe = ease(0.6, 0.95, Math.sin(Math.sin(q) * net * 1.3 + 0.5 * Math.sin(vv * 9)) * 0.5 + 0.5), wart = ease(0.3, 0.6, wob(u * 26, vv * 22, i));
        const old = i < 4 ? s.range('dry', 0, 0.5, i) : 0;
        ink.colour.multiplyScalar(lerp(0.72, 1, vv) * s.range('tone', 0.9, 1.08, i)).lerp(line, 0.4 * ease(0.8, 1, vv) + 0.2 * wart).lerp(pale, (glass * (1 - stripe * 0.75) * 0.85) * (1 - 0.4 * old) + 0.12 * young);
        ink.colour.lerp(oklch(0.62, 0.08, 62), old * ease(0.35, 1, vv + 0.12 * wob(u * 6, vv * 5, i)));
        stemColour(p.y, STEM); ink.colour.lerp(STEM, 1 - ease(0.04, birth * 1.5, v));
        ink.gloss = lerp(0.35, 0.95, glass); ink.grain = lerp(0.9, 0.2, glass); ink.breath = 0.7 * ease(0, birth, v);
      });
      const blades = w.nets.length - 3;
      if (toothed && !bud) for (let t = 0; t < 6; t++) for (const e of [-1, 1]) {
        const v = 0.42 + 0.5 * t / 6, id = i * 40 + t * 2 + (e + 1) / 2, gum = spot(w, 0.5 - e * 0.25, birth + (1 - birth) * (1 - (1 - (v - neck) / (1 - neck)) ** (1 / 1.45)), blades), at = gum.at.addScaledVector(side, -e * wide * 0.012);
        w.set({ colour: oklch(0.93, 0.03, 90), layer: 'wax', grain: 0.2, gloss: 0.5, thick: 0.004, ...gum.moves });
        const tl = len * 0.045 * s.range('tooth', 0.7, 1.3, id);
        const way = side.clone().multiplyScalar(e).addScaledVector(nrm, 0.7).addScaledVector(axis, 0.25).normalize();
        w.hair(at.addScaledVector(way, -tl * 0.08), way, tl, tl * 0.14, nrm.clone().multiplyScalar(tl * 0.35), 4);
      }
    }
    sheath(w, V(0, 0, 0), R * 0.3, 2);
    if (bloomed) { const top = mid(tall + step * 0.3); flower(w, V(top.x + leanX * 0.2, tall + step * 0.3 + R * 0.2, top.z), R * 0.62, s.range('fj', 0.55, 1) * (1 - 0.6 * pose), 5, top, R * 0.034); }
  };

  const plants: { at: Vector3; r: number; i: number }[] = [];
  const crowd = habit === 'stones' || habit === 'clubs' ? n : 1;
  for (let i = 0, tries = 0; i < crowd && tries < 400; tries++) {
    const r = habit === 'stones' ? s.range('r', 0.13, 0.27, tries) * lerp(0.85, 1.2, P.size) : s.range('r', 0.042, 0.066, tries), a = tries * 2.4 + s.u('turn') * 6, q = (habit === 'stones' ? 0.17 : 0.062) * Math.sqrt(tries);
    const at = V(Math.cos(a) * q, 0, Math.sin(a) * q * 0.85);
    if (plants.some((p) => p.at.distanceTo(at) < (p.r + r) * (habit === 'stones' ? 0.93 : 1.0))) continue;
    plants.push({ at, r, i: i++ });
  }

  return {
    draw(w, pose) {
      if (habit === 'stones') for (const p of plants) { w.tally++; pair(w, p.at.clone().setY(-0.05 - 0.02 * pose), p.r, s.u('yaw', p.i) * TAU, p.i, pose, s.range('gape', 0.01, 0.09, p.i)); }
      else if (habit === 'clubs') for (const p of plants) {
        w.tally++;
        const h = s.range('ch', 0.16, 0.42, p.i) * lerp(0.8, 1.3, P.tall) * (1 - 0.16 * pose), lean = p.at.clone().multiplyScalar(0.55).add(V(0.04 * s.s('cx', p.i), 0, 0.04 * s.s('cz', p.i)));
        const top = p.at.clone().add(lean).setY(h), Y = top.clone().sub(p.at).normalize(), X = V(1, 0, 0).addScaledVector(Y, -Y.x).normalize(), Z = new Vector3().crossVectors(X, Y);
        body(w, p.i, p.r);
        // A club: thin at the grit, swollen above, its head a dome with the pane let into it.
        const line3 = [p.at.clone().setY(-0.05), p.at.clone().lerp(top, 0.5).setY(h * 0.45), top], cap = p.r * 0.72, fat = s.range('fat', 0.96, 1.16, p.i), waist = s.range('waist', 0.5, 0.68, p.i);
        w.grid(26, 19, [TAU * p.r, h], (u, v, out) => {
          const a = u * TAU, t = Math.min(1, v / 0.68), g = Math.max(0, (v - 0.68) / 0.32), full = g > 0 ? 1 - (1 - RIM * dent(a, p.i)) * g * g : lerp(waist, 1, Math.sin(Math.PI / 2 * ease(-0.1, 1, t))) * (1 + 0.035 * wob(a, t * 5, p.i) * (1 - t));
          along(line3, t, out);
          if (g > 0) out.addScaledVector(Y, cap * crown(full));
          out.addScaledVector(X, Math.cos(a) * p.r * fat * full).addScaledVector(Z, Math.sin(a) * p.r * fat * full);
        }, true, (ink, _u, v) => { ink.colour.multiplyScalar(lerp(0.6, 1.05, v)).lerp(line, 0.35 * ease(0.4, 0, v)); });
        window(w, top, X, Y, Z, p.r * fat, p.r * fat, cap, p.i, 0, 26, 11);
        if (s.chance('flower', 0.07, p.i)) flower(w, top.clone().addScaledVector(Y, cap * 1.02), p.r * 2.4, 1 - 0.6 * pose, p.i, top.clone().addScaledVector(Y, -p.r * 0.2));
      } else if (habit === 'tower') tower(w, pose);
      else {
        // Jaws and rosettes: opposite or spiral leaves, thick, keeled, toothed or glassy.
        const R = lerp(0.42, 0.62, P.size), shut = s.range('shut', -0.12, 0.4), form = s.pick('form', ['cup', 'star', 'fan'] as const), star = habit === 'rosette' && form === 'star', fan = habit === 'rosette' && form === 'fan', tongue = star ? s.range('tongue', 0.07, 0.11) : fan ? 0.24 : s.range('tongue', 0.2, 0.32), ranks = fan ? s.int('ranks', 2, 3) : 1;
        if (fan) {
          // The short stem all the leaves of a fan are born from, sunk to its shoulders in the grit.
          const X = 0.0055 * n + 0.075, Z = 0.08 * (ranks - 1) + 0.085, Y = 0.085;
          body(w, 0, 0.1); w.set({ breath: 0.2, colour: skin.clone().lerp(line, 0.4).multiplyScalar(0.5) });
          w.grid(30, 14, [TAU * X, Y * 2], (u, v, out) => {
            const e = v * Math.PI, k = Math.sin(e) * (1 + 0.07 * wob(u * 11, v * 6, 4));
            out.set(Math.cos(u * TAU) * X * k, -Math.cos(e) * Y - 0.015, Math.sin(u * TAU) * Z * k);
          }, true, (ink, u, v) => { ink.colour.multiplyScalar(lerp(0.6, 1.15, v) * (1 + 0.18 * wob(u * 30, v * 9, 7))); });
        }
        for (let i = 0; i < n; i++) {
          w.tally++;
          // The youngest leaves of a fan are born under the top of the stem, not over it.
          const inner = i / n, a = fan ? (i % 2) * Math.PI + 0.1 * s.s('la', i) + Math.floor(i / 2) % ranks * 0.12 : habit === 'rosette' ? i * 2.39996 : i * Math.PI + Math.floor(i / 2) * (Math.PI / 2) + 0.12 * s.s('la', i);
          const d = V(Math.cos(a), 0, Math.sin(a)), up = lerp(0.2, 1.25, inner ** 1.1) + (habit === 'rosette' ? shut * (1 - inner) : 0) + (fan ? 0.16 * (1 - inner) : 0) + 0.22 * pose, len = R * lerp(1, 0.5, inner) * (star ? 1.45 : fan ? 0.8 : 1);
          const root = fan ? V(0.0042 * (n - i) * Math.cos(a), Math.min(0.004 * i, 0.054), 0.15 * ((Math.floor(i / 2) % ranks) - (ranks - 1) / 2)) : V(0, 0.015 * i, 0), axis = d.clone().multiplyScalar(Math.cos(up)).addScaledVector(UP, Math.sin(up)), nrm = UP.clone().multiplyScalar(Math.cos(up)).addScaledVector(d, -Math.sin(up)), side = new Vector3().crossVectors(axis, nrm);
          const wide = len * (habit === 'jaws' ? 0.34 : tongue), deep = len * (habit === 'jaws' ? 0.3 : 0.22);
          body(w, i * 0.7, wide);
          const prof = (v: number) => fan ? (0.8 + 0.3 * v) * lerp(0.6, 1, ease(0.02, 0.5, v)) * (v > FAN ? Math.max(0, 1 - ((v - FAN) / (1 - FAN)) ** 2) ** (1 / 2.6) : 1) : habit === 'rosette' ? Math.sin(Math.PI * clamp01(0.2 + 0.62 * v)) ** 0.6 * Math.max(0, 1 - v ** 4.4) ** 0.74 : clamp01((1 - v) * 1.7) ** 0.62 * (0.75 + 0.3 * v);
          // Rings gather towards the tip, which closes: a leaf is never a cut tube.
          const tip = (v: number) => fan ? (v < 0.4 ? v * FAN / 0.4 : FAN + (1 - FAN) * Math.sin(Math.PI / 2 * (v - 0.4) / 0.6)) : 1 - (1 - v) ** 1.35;
          w.grid(26, fan ? 34 : 20, [TAU * wide * 0.8, len], (u, v0, out) => {
            const v = tip(v0), q = u * TAU, x = Math.sin(q), y = Math.cos(q), keel = y < 0 ? -(Math.abs(y) ** 1.3) * deep * (1 + 0.5 * v) : y * deep * 0.22;
            out.copy(root).addScaledVector(axis, len * v).addScaledVector(side, x * wide * prof(v)).addScaledVector(nrm, (fan && v > FAN ? (keel + deep * 0.45) * prof(v) - deep * 0.45 * prof(FAN) : keel * prof(v)) + 0.1 * len * v * v * (star ? -3.2 : habit === 'rosette' ? 1 : 0.2));
          }, true, (ink, u, v0) => {
            const v = tip(v0), q = u * TAU, face = ease(-0.1, 0.5, Math.cos(q));
            if (fan && v > FAN) {
              // The whole blunt end is a window: dark, wet, crossed by pale lines, let into the flesh of the rim.
              const r = prof(v) / prof(FAN), x = Math.sin(q) * r, z = Math.cos(q) * r, m = ease(0.22, 0.05, Math.abs(Math.sin(x * net + 1.4 * Math.sin(z * net * 0.4 + i)))) * 0.8, rim = ease(0.8, 0.97, r + 0.05 * wob(q * 2, r * 3, i));
              ink.colour.lerp(STEM.copy(pane).multiplyScalar(lerp(0.5, 1, r)).lerp(line, m), 1 - rim); ink.gloss = lerp(0.95, 0.35, Math.max(rim, m * 0.5)); ink.grain = lerp(0.15, 0.9, rim);
              return;
            }
            const glass = (0.55 + 0.45 * face) * ease(0.45, 0.68, v + 0.05 * Math.sin(q * 7 + i)) * ease(1.02, 0.9, Math.abs(Math.sin(q))), stripe = ease(0.6, 0.95, Math.sin(Math.sin(q) * net * 1.3 + 0.5 * Math.sin(v * 9)) * 0.5 + 0.5), wart = ease(0.3, 0.6, wob(u * 26, v * 22, i));
            ink.colour.multiplyScalar(lerp(0.55, 1, v)).lerp(line, 0.4 * ease(0.8, 1, v) + 0.25 * wart).lerp(pale, glass * (1 - stripe * 0.75) * 0.85);
            ink.gloss = lerp(0.35, 0.95, glass); ink.grain = lerp(0.9, 0.2, glass);
          });
          const flesh = w.nets.length - 3;
          if (!fan) for (let t = 0; t < (habit === 'rosette' ? 9 : 6); t++) for (const e of [-1, 1]) {
            const v = 0.36 + 0.58 * t / (habit === 'rosette' ? 9 : 6), id = i * 40 + t * 2 + (e + 1) / 2, gum = spot(w, 0.5 - e * 0.25, 1 - (1 - v) ** (1 / 1.35), flesh), at = gum.at.addScaledVector(side, -e * wide * 0.012);
            w.set({ colour: oklch(0.93, 0.03, 90), layer: 'wax', grain: 0.2, gloss: 0.5, thick: 0.004, ...gum.moves });
            const tl = len * (habit === 'jaws' ? s.range('tooth', 0.1, 0.19, id) : 0.045);
            const way = side.clone().multiplyScalar(e).addScaledVector(nrm, 0.7).addScaledVector(axis, 0.25).normalize(), tip3 = at.clone().addScaledVector(way, tl).addScaledVector(nrm, tl * 0.35);
            // The teeth of a jaw are flesh drawn out to a point; on a rosette they are bristles.
            // A margin is an edge, with no skin round it to lie a foot on: the tooth is rooted in the flesh and takes its colour there.
            if (habit === 'jaws') w.tube([at.clone().addScaledVector(way, -tl * 0.2), at.clone().addScaledVector(way, tl * 0.4).addScaledVector(nrm, tl * 0.06), tip3], (q) => tl * 0.1 * (1.02 - q) ** 0.85, { rows: 6, radial: 6, dye: (ink, _u, q) => { ink.colour.lerp(skin, 0.9 * ease(0.42, 0.12, q)); } });
            else w.hair(at.addScaledVector(way, -tl * 0.06), way, tl, tl * 0.09, nrm.clone().multiplyScalar(tl * 0.35), 4);
          }
        }
        if (habit === 'jaws') sheath(w, V(0, 0, 0), R * 0.3, 2);
        if (s.chance('flowerJ', 0.5)) flower(w, V(0, R * 0.42, 0), R * 0.62, s.range('fj', 0.55, 1) * (1 - 0.6 * pose), 5, V(0, 0.015 * n * 0.5, 0), R * 0.034);
      }
      // Quartz grit pressed round it.
      w.framed = false;
      for (const p of pebbles) {
        const at = V(Math.cos(p.a) * p.r, p.z * 0.25, Math.sin(p.a) * p.r);
        if (plants.some((q) => q.at.distanceTo(at) < q.r + p.z)) continue;
        const pale = s.chance('pale', warm ? 0.6 : 0.25, p.i);
        w.set({ colour: pale ? oklch(0.72, 0.025, 75) : s.pick('pc', [oklch(0.5, 0.05, 50), oklch(0.42, 0.02, 250), oklch(0.6, 0.07, 45)], p.i), layer: 'stone', repeat: 0.16, grain: pale ? 0.4 : 0.9, gloss: pale ? 0.6 : 0.2, thick: pale ? 0.03 : 0.2, fuzz: 0, breath: 0, shy: 0, sway: 0, worn: 0, glow: 0 });
        stone(w, at, V(p.z, p.z * s.range('pf', 0.55, 0.9, p.i), p.z * s.range('pw', 0.7, 1, p.i)), p.i * 1.7, 9, p.a * 3);
      }
      w.framed = true;
    },
    skin, inner: pane,
    place: s.pick('place', ['desert', 'alp', 'desert', 'cave', 'dawn'] as const),
    open: 0.4,
    roots: [],
    carpet: { shoots: 0 },
    view: V(0.3 * s.s('viewX'), s.range('view', 0.24, 0.7), 1),
  };
};
