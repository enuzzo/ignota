import { Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { bone, Rail, tempo } from '../bones';
import { blade, clamp01, ease, lerp, TAU, V, wob } from '../props';
import { groundAt } from '../footing';
import type { Builder } from '../specimen';
import { UP, type Weave } from '../weave';

/**
 * Limacina: slugs between leaf and animal. One foot, pushed by waves of swelling that run along
 * its hem; a mantle that is a leaf, a field of warts, a comb of fingers or a shell of glass;
 * four stalks that reach, and draw in when touched.
 */
const LIVERIES = [
  { mantle: [0.58, 0.14, 135], vein: [0.78, 0.13, 115], foot: [0.9, 0.05, 95], mark: [0.4, 0.13, 25] },
  { mantle: [0.5, 0.09, 45], vein: [0.7, 0.11, 60], foot: [0.86, 0.06, 70], mark: [0.25, 0.04, 40] },
  { mantle: [0.44, 0.12, 280], vein: [0.7, 0.13, 320], foot: [0.92, 0.06, 90], mark: [0.85, 0.14, 85] },
  { mantle: [0.84, 0.15, 95], vein: [0.94, 0.07, 100], foot: [0.95, 0.03, 95], mark: [0.3, 0.05, 60] },
  { mantle: [0.6, 0.18, 22], vein: [0.8, 0.12, 45], foot: [0.88, 0.05, 30], mark: [0.35, 0.12, 10] },
  { mantle: [0.68, 0.08, 200], vein: [0.86, 0.06, 185], foot: [0.92, 0.03, 200], mark: [0.4, 0.1, 235] },
  { mantle: [0.32, 0.03, 260], vein: [0.55, 0.05, 240], foot: [0.72, 0.15, 48], mark: [0.7, 0.16, 50] },
] as const;
const RINGS = 24, HORN = 5;

export const slug: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 12 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const mantle = c(L.mantle), vein = c(L.vein), foot = c(L.foot), mark = c(L.mark);
  const kind = s.pick('kind', ['leaf', 'warts', 'shell', 'fingers', 'leaf', 'keel'] as const), leafy = kind === 'leaf';
  const len = lerp(1.05, 1.6, P.tall), R = lerp(0.14, 0.215, P.size) * (kind === 'keel' ? 0.85 : 1), high = s.range('high', 0.8, 1.15), eaten = leafy && s.chance('eaten', 0.5);
  const spots = s.pick('spots', ['none', 'leopard', 'bands', 'none', 'edge'] as const), waves = s.range('waves', 6, 11);
  const body = (t: number) => Math.sqrt(clamp01(t * 9 + 0.03)) * (0.8 + 0.28 * Math.sin(Math.PI * clamp01(0.05 + 0.85 * t))) * (1 - ease(0.45, 1, t) * 0.93);
  const xAt = (t: number) => len * (0.5 - t), B = RINGS - 0.001, hornBase = RINGS + 1, horns = [
    { x: 0.045, y: 0.95, z: 0.42, l: R * s.range('eyeL', 1.3, 2.4), r: R * 0.115, eye: true }, { x: 0.012, y: 0.42, z: 0.5, l: R * s.range('feelL', 0.5, 0.9), r: R * 0.1, eye: false }];

  const turnR = Math.max(0.42, len * 0.36), w2 = s.range('w2', 0.06, 0.17), pA = s.u('pA') * 6, dir = s.pick('dir', [-1, 1]);
  const rail = new Rail((a) => { const r = turnR * (1 + w2 * Math.sin(2 * a + pA) + 0.05 * Math.sin(3 * a + pA * 2)); return V(Math.cos(a * dir) * r * 1.2, 0, Math.sin(a * dir) * r * 0.9); });

  /** The back at t (0 head) and angle a from the top, out to the hem at about 1.75. */
  const back = (t: number, a: number, k: number, out: Vector3, lift = 0) => {
    const b = body(t) * R, hump = 1 + 0.18 * Math.sin(Math.PI * clamp01((t - 0.1) / 0.5));
    return out.set(xAt(t), Math.max(0, Math.cos(a)) * (b * high * hump * k + lift) + 0.012, Math.sin(a) * (b * 0.82 + lift));
  };
  const draw = (w: Weave, pose: number) => {
    w.framed = false;
    const k = 1 - 0.07 * pose, p = V(0, 0, 0), q = V(0, 0, 0);
    w.set({ colour: mantle.clone().lerp(foot, 0.3), layer: 'skin', repeat: 0.24, grain: 0.95, gloss: 0.9, fuzz: 0, thick: R * 0.4, worn: 0, glow: 0, swell: 0, sway: 0, breath: 0.4, shy: 1, pace: 1, phase: 0, bone: 0 });
    // Body and hem in one skin: rows of long tubercles above, a pleated foot below.
    w.grid(64, 130, [R * 4, len], (u, v, out) => {
      const a = (u * 2 - 1) * 1.62, e = Math.abs(a), t = v, tuber = 0.045 * R * Math.max(0, Math.sin(a * 13) * Math.sin(t * 46 + Math.floor(a * 13 / Math.PI) * 1.6)) * ease(1.45, 1.1, e);
      back(t, a, k, out, tuber);
      const hem = ease(1.36, 1.62, e);
      out.z += Math.sign(a) * hem * body(t) * R * (0.3 + 0.045 * Math.sin(t * 90)); out.y = lerp(out.y, 0.012 + 0.012 * hem, hem);
      if (kind === 'keel') out.y += ease(0.22, 0, e) * ease(0.35, 0.6, t) * R * 0.3 * body(t);
    }, false, (ink, u, v, o) => {
      const a = Math.abs(u * 2 - 1) * 1.62, hem = ease(1.32, 1.46, a), groove = ease(0.4, 0.95, Math.abs(Math.sin(v * 90 / 2 + 0.8)));
      ink.bone = clamp01(0.5 - o.x / len) * B;
      if (spots === 'leopard') ink.colour.lerp(mark, 0.85 * ease(0.16, 0.36, wob(a * 5 + 9, v * 34, 4)) * (1 - hem));
      if (spots === 'bands') ink.colour.lerp(mark, 0.8 * ease(0.25, 0.1, Math.abs(a - 0.8)) + 0.8 * ease(0.12, 0.04, Math.abs(a - 1.25)));
      ink.colour.lerp(foot, hem).lerp(mark, 0.6 * hem * (1 - groove)).lerp(mantle, 0.35 * hem);
      // The pedal wave: it runs forward along the hem while the slug goes.
      ink.swell = R * 0.05 * ease(1.2, 1.62, a); ink.along = v * waves * TAU; ink.pace = 1.5;
      ink.thick = lerp(R * 0.4, 0.02, hem);
    });
    w.set({ swell: 0, pace: 1 });
    if (leafy) {
      // The mantle: a leaf laid over the back, its margins free and slowly beating.
      const free = s.range('free', 0.5, 1.15), from = s.range('from', 0.1, 0.2), to = s.range('to', 0.86, 1.05);
      w.set({ colour: mantle, layer: 'vein', repeat: R * 3.4, grain: 1, gloss: 0.72, fuzz: 0.08, thick: 0.014, worn: eaten ? 0.46 : 0, breath: 0.75, pace: 0.7 });
      w.grid(72, 100, [R * 6.8, len * 0.9], (u, v, out) => {
        const x = u * 2 - 1, e = Math.abs(x), t = lerp(from, to, v), a = Math.min(e * 1.7, 1.18), fr = Math.max(0, e * 1.7 - 1.18) / 0.52;
        back(Math.min(t, 0.985), a * Math.sign(x), k, out, R * 0.045);
        const wide = Math.sin(Math.PI * clamp01(0.06 + 0.92 * v)) ** 0.6, flap = fr * free * R * 1.5 * wide, ruffle = Math.sin(t * 34 + Math.sign(x) * 1.3) * 0.5 + 0.5 * Math.sin(t * 57);
        const up = lerp(0.1, 1.15, pose) + 0.45 * ruffle * fr;
        out.z += Math.sign(x) * flap * Math.cos(up) * (1 - 0.3 * pose); out.y = Math.max(out.y + flap * Math.sin(up) * 0.75, 0.03);
        out.y += R * 0.07 * Math.exp(-((x * 7) ** 2)) * wide; out.x -= flap * 0.35;
      }, false, (ink, u, v, o) => {
        const x = Math.abs(u * 2 - 1), rib = Math.exp(-((x * 20) ** 2)), side = ease(0.9, 0.99, Math.sin((v * 1.0 - x * 0.16) * 62) * 0.5 + 0.5) * ease(0.02, 0.1, x);
        ink.bone = clamp01(0.5 - o.x / len) * B;
        ink.colour.lerp(vein, 0.85 * Math.max(rib, 0.8 * side)).lerp(mark, 0.75 * ease(0.86, 1, x) + (spots === 'leopard' ? 0.6 * ease(0.25, 0.5, wob(x * 7, v * 12, 7)) : 0)); ink.thick = lerp(0.02, 0.006, x);
      });
      w.set({ worn: 0 });
    } else {
      // The shield behind the head, with its breathing pore.
      w.set({ colour: mantle, layer: 'skin', repeat: 0.2, grain: 0.9, gloss: 0.88, thick: 0.03, breath: 0.6 });
      const pore = [0.5 + 0.24 * dir, 0.62];
      w.grid(40, 40, [R * 2.6, len * 0.3], (u, v, out) => {
        const x = u * 2 - 1, oval = Math.sqrt(clamp01(1 - (2 * v - 1) ** 2 * 0.98)), t = lerp(0.12, 0.42, v), d = Math.hypot((u - pore[0]) * 1.4, v - pore[1]);
        back(t, x * 1.12 * oval, k, out, R * (0.085 * (1 - Math.abs(x) ** 6) * oval - 0.12 * ease(0.09, 0.02, d) * (1 - 0.7 * pose) + 0.03 * ease(0.05, 0.1, d) * ease(0.17, 0.1, d)));
      }, false, (ink, u, v, o) => { const d = Math.hypot((u - pore[0]) * 1.4, v - pore[1]); ink.bone = clamp01(0.5 - o.x / len) * B; if (spots === 'leopard') ink.colour.lerp(mark, 0.85 * ease(0.1, 0.3, wob(u * 12, v * 9, 2))); ink.colour.lerp(vein, 0.4 * ease(0.8, 1, Math.max(Math.abs(u * 2 - 1), Math.abs(v * 2 - 1)))).multiplyScalar(1 - 0.85 * ease(0.07, 0.03, d)); });
    }
    if (kind === 'warts') for (let i = 0; i < 260; i++) {
      const t = 0.13 + 0.8 * s.u('wt', i), a = 1.3 * s.s('wa', i), z = R * s.range('wz', 0.04, 0.17, i) * body(t); back(t, a, k, p, -z * 0.2); back(t, a, k, q, z); q.sub(p).normalize();
      w.set({ bone: t * B, colour: mantle.clone().lerp(s.chance('wm', 0.3, i) ? mark : vein, s.u('wc', i)), layer: 'skin', repeat: 0.12, grain: 0.6, gloss: 0.92, thick: 0.02 });
      w.ball(p, z, { detail: 7, axis: q.clone(), long: s.range('wl', 0.8, 1.5, i) });
    }
    // Fingers: slender spikes, swollen clubs, or few and long.
    const form = s.pick('finger', ['spikes', 'clubs', 'long'] as const), fingers = { spikes: 120, clubs: 62, long: 34 }[form], fat = { spikes: 0.055, clubs: 0.12, long: 0.085 }[form], reach = { spikes: 0.75, clubs: 0.8, long: 1.5 }[form];
    if (kind === 'fingers') for (let i = 0; i < fingers; i++) {
      const side = i % 2 ? 1 : -1, t = 0.2 + 0.68 * (i / fingers), a = side * s.range('fa', 0.35, 1.15, i), l = R * s.range('fl', 0.7, 1.7, i) * reach * Math.sin(Math.PI * clamp01(0.12 + 0.85 * (i / fingers))); back(t, a, k, p, -R * 0.03); back(t, a, k, q, R); q.sub(p).normalize().add(V(-0.45, 0.35 * pose, 0)).normalize();
      w.set({ bone: t * B, colour: vein, layer: 'wax', repeat: 0.1, grain: 0.35, gloss: 0.9, thick: 0.012, sway: 0.006, phase: i * 0.4, breath: 0.8, glow: 0.05 });
      w.tube([p, p.clone().addScaledVector(q, l * 0.5), p.clone().addScaledVector(q, l * (1 - 0.3 * pose)).add(V(-l * 0.25, l * 0.15, 0))], (v) => R * fat * (form === 'clubs' ? 0.5 + 0.9 * ease(0.3, 0.8, v) : form === 'spikes' ? 1.2 - 0.95 * v : 0.8 + 0.5 * Math.sin(Math.PI * v)) * Math.sqrt(clamp01((1.02 - v) * 6)), { rows: 12, radial: 8, dye: (ink, _u, v) => { ink.colour.copy(mantle).lerp(vein, ease(0, 0.5, v)).lerp(mark, ease(0.7, 0.85, v)); } });
    }
    w.set({ sway: 0, phase: 0, glow: 0, breath: 0.4 });
    if (kind === 'shell') {
      // A shell so thin that the animal shows through it.
      // One tube on a logarithmic spiral: every whorl rests on the one before. Drawn out along its
      // axis it is a spire on the back, wound flat it is a ramshorn at the side.
      const S = R * s.range('shell', 1.5, 2), spire = s.chance('spire', 0.5), turns = spire ? 5 : 3.6, whorl = spire ? 1.55 : 1.95;
      const r1 = S * (spire ? 0.5 : 0.4), apart = spire ? 0.82 : 1.5, rise = spire ? s.range('coil', 1.9, 2.6) : s.range('coil', 0.2, 0.9);
      // The last whorl comes over the top and opens down onto the back, the spire trails behind.
      const axis = spire ? V(-0.8, 0.42, 0.42 * dir).normalize() : V(-0.12, 0.2, dir).normalize();
      const e2 = UP.clone().addScaledVector(axis, -axis.y).normalize(), e1 = new Vector3().crossVectors(axis, e2);
      if (e1.x < 0) e1.negate();
      const ribs = s.range('ribs', 9, 26), radial = V(0, 0, 0), seat = 0.42, at = V(0, 0, 0), low = spire ? 0.45 : 0.6;
      const coil = (u: number, v: number, out: Vector3) => {
        const left = (1 - v) * turns, g = r1 * whorl ** -left, th = left * TAU - low, m = u * TAU;
        // The lip flares only where it is free: inwards it would cut through the whorl before.
        const flare = 0.14 * ease(0.985, 1, v) * ease(-0.1, 0.6, Math.cos(m));
        const tube = g * (1 + 0.03 * Math.sin(left * ribs * TAU * 0.5) + flare);
        radial.copy(e1).multiplyScalar(Math.cos(th)).addScaledVector(e2, Math.sin(th));
        return out.copy(at).addScaledVector(axis, (r1 - g) * rise + tube * 1.08 * Math.sin(m)).addScaledVector(radial, g * apart + tube * Math.cos(m));
      };
      // The mouth stands over the shoulders; the shell sinks until its weight lies on the foot.
      const mouth = radial.copy(e1).multiplyScalar(Math.cos(low)).addScaledVector(e2, -Math.sin(low)).multiplyScalar(r1 * apart).clone();
      at.set(xAt(0.3) - mouth.x, 0, -mouth.z * 0.75);
      let rest = -1e9;
      for (let j = 0; j <= 60; j++) for (let i = 0; i < 16; i++) {
        coil(i / 16, j / 60, p);
        const t = 0.5 - p.x / len, wide = t > 0 && t < 1 ? body(t) * R * 0.82 : 0, z = Math.abs(p.z) / Math.max(wide, 1e-6);
        rest = Math.max(rest, z < 1 ? back(t, Math.asin(z), k, q).y - R * 0.16 - p.y : 0.03 - p.y);
      }
      at.y = rest; mouth.add(at);
      // The animal comes out of the mouth: a column of flesh that fills it and runs into the foot.
      // Every point of the lip runs down to the back below it, so the mouth is full from any side.
      const out1 = e1.clone().multiplyScalar(-Math.sin(low)).addScaledVector(e2, -Math.cos(low)), hub = mouth.clone(), foot0 = V(0, 0, 0);
      w.set({ colour: mantle.clone().lerp(foot, 0.3), layer: 'skin', repeat: 0.24, grain: 0.95, gloss: 0.6, thick: R * 0.3, shy: 0.4, breath: 0.2 });
      w.grid(40, 26, [r1 * TAU, r1 * 2.4], (u, v, out) => {
        coil(u, 1, out).sub(hub).multiplyScalar(lerp(0.93, 1, ease(0, 0.2, v)));
        const x = hub.x + out.x * 1.12, t = clamp01(0.5 - x / len), wide = body(t) * R * 0.82, z = Math.max(-0.86, Math.min(0.86, (hub.z * 0.8 + out.z) / wide));
        back(t, Math.asin(z), k, foot0); foot0.y -= R * 0.12;
        const down = ease(0.2, 1, v), belly = 1 + 0.1 * Math.sin(Math.PI * down);
        out.multiplyScalar(belly).add(hub).addScaledVector(out1, -r1 * 0.5 * ease(0.2, 0, v));
        out.lerp(foot0, down);
      }, true, (ink, _u, v, o) => { ink.bone = lerp(seat, clamp01(0.5 - o.x / len), ease(0.3, 1, v)) * B; ink.colour.lerp(foot, 0.25 * ease(0.5, 0.25, v)).multiplyScalar(lerp(1, 0.72, ease(0.25, 0.9, v))); });
      // Mantle edge: a soft roll that lines the lip.
      const inner = V(0, 0, 0);
      w.set({ bone: seat * B, colour: foot.clone().lerp(mantle, 0.35), repeat: 0.14, gloss: 0.6, thick: 0.03 });
      w.grid(48, 10, [r1 * TAU, r1 * 0.9], (u, v, out) => {
        coil(u, 1, out); inner.subVectors(out, hub).normalize();
        const a = v * TAU, fat = r1 * 0.075 * (1 + 0.16 * Math.sin(u * TAU * 11)) * lerp(0.35, 1, ease(-0.6, 0.1, Math.cos(u * TAU)));
        out.addScaledVector(inner, -fat * 0.75 + fat * Math.cos(a)).addScaledVector(out1, fat * (0.25 + 0.9 * Math.sin(a)));
      }, true);
      // No clear coat above gloss 0.62 here: living.ts lights the coat with the normal of the resting
      // animal, and on a turned shell a lamp shows in it as a hard white patch.
      w.set({ bone: seat * B, colour: vein, layer: 'wax', repeat: 0.3, grain: 0.7, gloss: 0.61, thick: 0.012, glow: 0, shy: 0.2, breath: 0.1 });
      w.grid(26, 190, [S * 2, S * 9], coil, true, (ink, u, v) => {
        const left = (1 - v) * turns, line = ease(0.5, 0.95, Math.sin(left * ribs * TAU * 0.5) * 0.5 + 0.5), flame = ease(0.15, 0.4, wob(u * 7, left * 5, 3)), lip = ease(0.972, 0.998, v) * ease(-0.1, 0.5, Math.cos(u * TAU));
        ink.colour.lerp(mark, 0.25 * line + 0.5 * flame + (spots === 'bands' ? 0.7 * ease(0.75, 0.95, Math.sin(u * TAU * 2 + 1)) : 0)).lerp(mantle, 0.45 * (1 - v)).lerp(foot, 0.8 * lip);
      });
      w.set({ glow: 0, shy: 1, breath: 0.4 });
    }
    // Stalks: woven along x from the origin; a touch folds them in.
    horns.forEach((h, j) => { for (const e of [0, 1]) {
      w.tally++;
      const base = hornBase + (j * 2 + e) * (HORN + 1), l = h.l * (1 - 0.72 * pose);
      w.set({ colour: mantle.clone().lerp(foot, 0.35), layer: 'skin', repeat: 0.1, grain: 0.7, gloss: 0.9, thick: 0.014, bone: 0, shy: 1.6, breath: 0.12, phase: e * 2 + j });
      w.tube([V(-R * 0.1, 0, 0), V(l * 0.5, 0, 0), V(l, 0, 0)], (t) => h.r * lerp(1.35, 0.62, t), { rows: 26, radial: 10, dye: (ink, _u, v) => { ink.bone = base + v * (HORN - 0.001); ink.colour.lerp(mark, 0.35 * v); } });
      w.set({ bone: base + HORN - 0.001, colour: h.eye ? oklch(0.17, 0.02, 280) : foot });
      w.ball(V(l, 0, 0), h.r * (h.eye ? 1.05 : 0.95), { detail: 9 });
    } });
    w.set({ bone: -1, breath: 0, shy: 0, phase: 0, glow: 0, worn: 0 });
    // Its meal: gnawed leaves beside the track, curled as they dry, never under the foot.
    if (s.chance('leafMeal', 0.6)) for (let i = 0; i < 2; i++) {
      const a = pA + i * 2.6, l = 0.5 - 0.12 * i, r = turnR * 1.1 + R * 1.5, o = V(Math.cos(a) * r * 1.2, 0.035 + groundAt(Math.cos(a) * r * 1.2, Math.sin(a) * r), Math.sin(a) * r), t = V(-Math.sin(a), 0, Math.cos(a)), out = V(Math.cos(a), 0, Math.sin(a));
      const green = oklch(0.47, 0.1, 118), dry = oklch(0.4, 0.075, 62);
      w.set({ colour: green, layer: 'vein', repeat: 0.3, grain: 1, gloss: 0.5, fuzz: 0.1, thick: 0.007, worn: 0.5 });
      blade(w, [o, o.clone().addScaledVector(t, l * 0.35).add(V(0, 0.045, 0)), o.clone().addScaledVector(t, l * 0.75).addScaledVector(out, 0.04).add(V(0, 0.03, 0)), o.clone().addScaledVector(t, l).addScaledVector(out, 0.1).add(V(0, 0.1, 0))], UP,
        (v) => l * 0.3 * Math.sin(Math.PI * clamp01(0.03 + 0.95 * v)) ** 0.8, { columns: 18, rows: 34, cup: (v) => 0.28 + 0.2 * v, ruffle: 0.3, waves: 7, salt: i * 5 + pA,
          dye: (ink, u, v) => { const x = Math.abs(u * 2 - 1); ink.colour.lerp(dry, ease(0.5, 1, x * 0.75 + 0.5 * v + 0.35 * wob(u * 6, v * 9, i))).lerp(vein, 0.35 * ease(0.08, 0.02, x)); ink.thick = lerp(0.016, 0.006, ease(0, 0.12, x)); } });
    }
    w.outline.push(...rail.outline(R * (kind === 'shell' ? 3.2 : 2), R));
  };

  const focus = V(0, R, 0), salt = s.u('salt') * 20, lazy = s.range('lazy', 0.12, 0.4), quick = s.range('quick', 0.035, 0.06);
  let gone = s.u('start') * rail.length, going = 1;
  const p = V(0, 0, 0), t = V(0, 0, 0), y = V(0, 0, 0), z = V(0, 0, 0), r = V(0, 0, 0), x = V(0, 0, 0), f = V(0, 0, 0);
  /** Height of the ground under the width of the foot. */
  const lie = (at: Vector3, across: Vector3) => 0.4 * groundAt(at.x, at.z) + 0.3 * groundAt(at.x + across.x * R * 0.6, at.z + across.z * R * 0.6) + 0.3 * groundAt(at.x - across.x * R * 0.6, at.z - across.z * R * 0.6);
  return {
    draw,
    slime: true,
    way: { points: rail.places(), wide: R * 1.6 },
    animate(time, dt) {
      going += (tempo(time * 0.8, salt, lazy) - going) * Math.min(1, dt * 1.6);
      gone += quick * going * dt;
      const search = 1 - going, rise = (v: number) => search * ease(0.22, 0, v) * R * (0.55 + 0.35 * Math.sin(time * 0.45 + salt)), look = (v: number) => ease(0.28, 0, v) * R * (0.35 + 0.9 * search) * Math.sin(time * 0.38 + salt * 2);
      for (let i = 0; i <= RINGS; i++) {
        const v = i / RINGS;
        // It stretches and gathers as the waves pass.
        rail.at(gone - v * len * (1 + 0.035 * Math.sin(time * 0.6)) + 0.012 * len * Math.sin(time * 1.1 - v * 9) * going, p, t);
        z.crossVectors(t, UP); p.addScaledVector(z, look(v)); p.y = rise(v) + lie(p, z);
        // A soft foot takes the shape of what it lies on.
        const pitch = search * ease(0.25, 0.02, v) * 0.3 + Math.atan((lie(f.copy(p).addScaledVector(t, 0.07), z) - lie(f.copy(p).addScaledVector(t, -0.07), z)) / 0.14);
        x.copy(t).multiplyScalar(Math.cos(pitch)).addScaledVector(UP, Math.sin(pitch)); y.crossVectors(z, x);
        bone(i, p, x, y, z, r.set(xAt(v), 0, 0));
      }
      horns.forEach((h, j) => { for (const e of [0, 1]) {
        const side = e ? 1 : -1, base = hornBase + (j * 2 + e) * (HORN + 1), v = h.x, b = body(v) * R, q = time * 0.55 + e * 2.3 + j * 1.3 + salt;
        rail.at(gone - v * len, p, t); z.crossVectors(t, UP);
        f.copy(p).addScaledVector(z, look(v) + side * h.z * b).setY(rise(v) + lie(p, z) + h.y * b * high * 0.86);
        let yaw = side * (h.eye ? 0.3 : 0.5) + 0.3 * Math.sin(q), pitch = (h.eye ? 0.95 : -0.35) + 0.26 * Math.sin(q * 1.4 + 1);
        const T = t.clone(), Z = z.clone();
        for (let k = 0; k <= HORN; k++) {
          x.copy(T).multiplyScalar(Math.cos(yaw) * Math.cos(pitch)).addScaledVector(Z, Math.sin(yaw) * Math.cos(pitch)).addScaledVector(UP, Math.sin(pitch));
          y.copy(UP).addScaledVector(x, -x.y).normalize(); const zz = r.crossVectors(x, y).clone();
          bone(base + k, f, x, y, zz, r.set(h.l * k / HORN, 0, 0));
          f.addScaledVector(x, h.l / HORN);
          yaw += 0.09 * side + 0.13 * Math.sin(q * 1.5 - k * 0.7); pitch += (h.eye ? -0.06 : 0.07) + 0.09 * Math.sin(q * 1.2 - k * 0.6);
        }
      } });
      rail.at(gone - 0.08 * len, focus, t); focus.y = R * 1.1 + groundAt(focus.x, focus.z);
    },
    skin: mantle, inner: foot, focus,
    place: s.pick('place', ['rain', 'birch', 'alp', 'overcast', 'cave', 'dawn', 'night', 'desert'] as const),
    carpet: { shoots: 5000, height: 0.036, setae: 5 },
    view: V(0.3 * s.s('viewX'), s.range('view', 0.15, 0.48), 1),
  };
};
