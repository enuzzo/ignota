import { Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { bone, Rail, tempo } from '../bones';
import { blade, clamp01, ease, lerp, stone, TAU, V } from '../props';
import type { Builder } from '../specimen';
import { UP, type Weave } from '../weave';

/**
 * Onychopoda: crawlers on many soft legs. The body follows its own head round a winding path;
 * each foot stands still on the ground while the body passes over it, then lifts and reaches,
 * and the lift runs along the flank as a wave. Antennae feel ahead, longest when it stops.
 */
const LIVERIES = [
  { skin: [0.36, 0.12, 310], wart: [0.66, 0.16, 335], band: [0.86, 0.09, 85], foot: [0.75, 0.08, 40] },
  { skin: [0.5, 0.19, 27], wart: [0.72, 0.16, 50], band: [0.3, 0.08, 15], foot: [0.92, 0.04, 80] },
  { skin: [0.42, 0.09, 205], wart: [0.76, 0.12, 180], band: [0.86, 0.13, 95], foot: [0.8, 0.12, 60] },
  { skin: [0.6, 0.02, 250], wart: [0.8, 0.02, 230], band: [0.36, 0.03, 260], foot: [0.55, 0.05, 60] },
  { skin: [0.72, 0.13, 78], wart: [0.9, 0.08, 95], band: [0.4, 0.1, 40], foot: [0.35, 0.05, 40] },
  { skin: [0.3, 0.05, 150], wart: [0.72, 0.18, 130], band: [0.85, 0.16, 110], foot: [0.6, 0.14, 130] },
  { skin: [0.88, 0.03, 60], wart: [0.8, 0.09, 15], band: [0.6, 0.16, 5], foot: [0.9, 0.05, 30] },
] as const;
const RINGS = 24, FEELER = 6;

export const crawler: Builder = (s) => {
  const P = s.genome.plan, L = s.pick('livery', LIVERIES), hue = 12 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const skin = c(L.skin), wart = c(L.wart), band = c(L.band), foot = c(L.foot);
  const kind = s.pick('kind', ['velvet', 'plated', 'spined', 'woolly', 'velvet', 'frilled'] as const);
  const len = lerp(1.25, 2.05, P.tall), R = lerp(0.075, 0.135, P.size) * (kind === 'plated' ? 1.2 : 1), pairs = kind === 'spined' ? s.int('pairs', 7, 10) : s.int('pairs', 11, 20);
  const flatten = kind === 'plated' ? 0.62 : s.range('flat', 0.72, 1), legL = R * s.range('leg', 0.85, 1.7) * (kind === 'spined' ? 1.6 : 1), spread = s.range('spread', 0.55, 1);
  const H = R * flatten + legL * 0.62, feel = R * s.range('feel', 2.4, 5.2), bands = s.pick('bands', [0, 5, 9, 14]), pattern = s.pick('pattern', ['bands', 'stripe', 'plain', 'spots'] as const);
  // The body, thicker behind the head and tapering to the tail; x runs forward, the head at +len/2.
  const girth = (t: number) => R * (0.62 + 0.45 * Math.sin(Math.PI * clamp01(0.12 + 0.76 * t))) * Math.sqrt(clamp01(t * 16 + 0.02)) * Math.sqrt(clamp01((1.004 - t) * 9));
  const xAt = (t: number) => len * (0.5 - t);
  const segs = pairs, hips = Array.from({ length: pairs }, (_, i) => 0.1 + 0.8 * (i + 0.5) / pairs);
  const legBase = RINGS + 1, feelBase = legBase + pairs * 4;

  const turnR = Math.max(0.42, len * 0.3), w2 = s.range('w2', 0.08, 0.2), w3 = s.range('w3', 0.03, 0.1), pA = s.u('pA') * 6, pB = s.u('pB') * 6, dir = s.pick('dir', [-1, 1]);
  const rail = new Rail((a) => { const r = turnR * (1 + w2 * Math.sin(2 * a + pA) + w3 * Math.sin(3 * a + pB)); return V(Math.cos(a * dir) * r * 1.25, 0, Math.sin(a * dir) * r * 0.9); });

  const draw = (w: Weave, pose: number) => {
    w.framed = false;
    w.set({ colour: skin, layer: 'velvet', repeat: 0.2, grain: 0.85, gloss: kind === 'velvet' ? 0.3 : 0.45, fuzz: kind === 'woolly' ? 0.7 : 0.45, thick: R * 0.5, worn: 0, glow: 0, swell: 0, sway: 0, breath: 0.35, shy: 1, pace: 1.6, phase: 0, bone: 0 });
    const k = 1 - 0.09 * pose, fold = s.range('fold', 0.03, 0.09);
    const mark = (t: number, a: number) => {
      if (pattern === 'bands') return bands ? ease(0.35, 0.7, Math.sin(t * TAU * bands)) : 0;
      if (pattern === 'stripe') return Math.max(ease(0.32, 0.12, Math.abs(a)), ease(0.18, 0.06, Math.abs(Math.abs(a) - 1.25)));
      if (pattern === 'spots') return ease(0.35, 0.55, Math.sin(t * TAU * segs * 0.5) * Math.cos(a * 2.6));
      return 0;
    };
    /** Skin at t along (0 the head) and angle a from the back. */
    const at = (t: number, a: number, out: Vector3, lift = 0) => {
      const r = girth(t) * (1 + fold * Math.sin(t * TAU * segs * 1.0 + 1.2)) * k + lift, belly = Math.cos(a) < 0 ? 0.72 : 1;
      return out.set(xAt(t), Math.cos(a) * r * flatten * belly, Math.sin(a) * r);
    };
    w.grid(30, 150, [TAU * R, len], (u, v, out) => { at(v, u * TAU, out); }, true, (ink, u, v) => {
      const a = u > 0.5 ? u * TAU - TAU : u * TAU;
      ink.bone = v * (RINGS - 0.001);
      ink.colour.lerp(band, 0.85 * mark(v, a)).lerp(foot, 0.5 * ease(1.9, 2.8, Math.abs(a))).multiplyScalar(1 - 0.32 * ease(0.2, 0.9, Math.sin(v * TAU * segs + 1.2 + Math.PI) * 0.5 + 0.5));
    });
    // Papillae in rings: the velvet of a velvet worm.
    const p = new Vector3(), q = new Vector3();
    if (kind === 'velvet' || kind === 'frilled') {
      const rows = Math.round(len / (R * 0.27));
      for (let j = 1; j < rows; j++) for (let i = 0; i < 17; i++) {
        const t = 0.02 + 0.96 * j / rows, a = ((i + (j % 2) * 0.5) / 17 - 0.5) * 4.6, id = j * 20 + i, z = R * s.range('pap', 0.055, 0.12, id) * (i % 4 === 2 ? 1.45 : 1);
        at(t, a, p, -z * 0.25); at(t, a, q, z); q.sub(p).normalize();
        w.set({ bone: t * (RINGS - 0.001), colour: mark(t, a) > 0.5 ? band : i % 4 === 2 ? wart : skin.clone().lerp(wart, 0.3 * s.u('pt', id)), layer: 'velvet', grain: 0.4, gloss: 0.4, fuzz: 0.5, thick: 0.01 });
        w.ball(p, z, { detail: 3, axis: q.clone(), long: 1.25 });
      }
    }
    if (kind === 'frilled') for (let j = 0; j < pairs * 2; j++) for (const e of [-1, 1]) {
      const t = 0.09 + 0.84 * j / (pairs * 2), a = e * 1.35, l = R * s.range('fr', 0.9, 1.5, j); at(t, a, p); const o = V(-0.35, 0.35, e).normalize();
      w.set({ bone: t * (RINGS - 0.001), colour: wart, layer: 'vein', repeat: 0.1, grain: 0.5, gloss: 0.4, fuzz: 0.2, thick: 0.005, breath: 0.8, phase: j * 0.5 });
      blade(w, [p, p.clone().addScaledVector(o, l * 0.5).add(V(0, l * (0.1 + 0.3 * pose), 0)), p.clone().addScaledVector(o, l).add(V(-l * 0.2, -l * 0.1 + l * 0.6 * pose, 0))], UP, (v) => l * 0.3 * Math.sin(Math.PI * clamp01(0.15 + 0.8 * v)) ** 0.6, { columns: 5, rows: 8, cup: () => 0.3, dye: (ink, u, v) => { ink.colour.lerp(band, 0.8 * ease(0.55, 1, Math.max(v, Math.abs(u * 2 - 1)))); } });
      w.set({ breath: 0.35, phase: 0 });
    }
    if (kind === 'plated') for (let j = 0; j < segs; j++) {
      const t0 = 0.05 + 0.9 * j / segs, t1 = t0 + 1.3 * 0.9 / segs;
      w.set({ colour: skin, layer: 'skin', repeat: 0.16, grain: 0.6, gloss: 0.72, fuzz: 0.1, thick: 0.02 });
      w.grid(26, 9, [R * 3, len / segs * 1.3], (u, v, out) => { const a = (u - 0.5) * 3.5, flare = 1 + 0.28 * ease(0.6, 1, Math.abs(u * 2 - 1)); at(lerp(t0, t1, v), a, out, R * (0.05 + 0.13 * v * (1 - 0.6 * pose) + 0.05 * Math.sin(Math.PI * v))); out.z *= flare; }, false, (ink, u, v, o) => {
        ink.bone = clamp01(0.5 - o.x / len) * (RINGS - 0.001); ink.colour.lerp(band, 0.75 * ease(0.72, 0.95, v) + 0.6 * mark(t0, (u - 0.5) * 3.5)).lerp(wart, 0.6 * ease(0.86, 1, Math.abs(u * 2 - 1)));
      });
    }
    if (kind === 'spined') for (let j = 0; j < pairs; j++) for (const e of [-1, 1]) {
      const t = hips[j]; at(t, e * 0.5, p, -R * 0.08); const o = V(-0.35 - 0.3 * pose, 1, e * 0.5).normalize(), l = R * s.range('spine', 2, 3.6, j) * (1 - 0.35 * Math.abs(j / pairs - 0.45));
      w.set({ bone: t * (RINGS - 0.001), colour: wart, layer: 'wax', grain: 0.4, gloss: 0.8, fuzz: 0, thick: 0.012 });
      w.tube([p, p.clone().addScaledVector(o, l * 0.5), p.clone().addScaledVector(o, l).add(V(-l * 0.25, 0, 0))], (v) => R * 0.2 * (1.04 - v), { rows: 10, radial: 8, dye: (ink, _u, v) => { ink.colour.copy(skin).lerp(wart, ease(0, 0.25, v)).lerp(band, ease(0.6, 1, v)); } });
    }
    if (kind === 'woolly') for (let i = 0; i < 1500; i++) {
      const t = 0.02 + 0.96 * s.u('ht', i), a = 2.1 * s.s('ha', i); at(t, a, p, -R * 0.03); at(t, a, q, R); q.sub(p).normalize().add(V(-0.5 - 0.3 * s.u('hb', i), 0, 0));
      const tuft = Math.sin(t * TAU * segs) > 0.1;
      w.set({ bone: t * (RINGS - 0.001), colour: tuft ? wart : band, layer: 'wax', grain: 0, gloss: 0.4, fuzz: 0.2, thick: 0.002, sway: 0.004 });
      w.hair(p, q, R * s.range('hl', 0.5, tuft ? 1.8 : 0.9, i), R * 0.016, V(0, -R * 0.3, 0), 3);
    }
    w.set({ sway: 0 });

    // Head: eyes like drops of ink, two short papillae, the feelers.
    const h = girth(0.035);
    for (const e of [-1, 1]) {
      w.set({ bone: 0.6, colour: oklch(0.16, 0.02, 280), layer: 'wax', grain: 0, gloss: 1, fuzz: 0, thick: 0.02 });
      w.ball(V(xAt(0.035), h * flatten * 0.42, e * h * 0.88), R * 0.13, { detail: 8 });
      w.set({ colour: foot, layer: 'velvet', gloss: 0.3, fuzz: 0.4 });
      w.tube([V(xAt(0.045), -h * 0.2, e * h * 0.8), V(xAt(0.02), -h * 0.45, e * h * 1.3), V(xAt(-0.005), -h * 0.6, e * h * 1.45)], (t) => R * 0.16 * (1 - 0.45 * t), { rows: 8, radial: 8 });
    }
    for (const e of [0, 1]) {
      const n = 20, base = feelBase + e * (FEELER + 1);
      w.set({ colour: skin, layer: 'velvet', repeat: 0.1, grain: 0.7, gloss: 0.35, fuzz: 0.5, thick: 0.015 });
      // Woven straight along x from the origin; the bones bend it.
      w.tube([V(0, 0, 0), V(feel * 0.5, 0, 0), V(feel, 0, 0)], (t) => R * 0.24 * (1 - 0.6 * t) * (1 + 0.16 * Math.sin(t * TAU * n)) + (t > 0.96 ? R * 0.03 : 0), { rows: 96, radial: 9, dye: (ink, _u, v) => { ink.bone = base + v * (FEELER - 0.001); ink.colour.lerp(wart, 0.7 * ease(0.2, 0.8, Math.sin(v * TAU * n) * 0.5 + 0.5)).lerp(foot, ease(0.88, 0.95, v)); } });
    }

    // Legs: soft cones with rings, pads and two claws; hip bone, then foot bone.
    for (let i = 0; i < pairs; i++) for (const e of [0, 1]) {
      const b = legBase + (i * 2 + e) * 2, side = e ? 1 : -1, fat = Math.min(R * 0.36, len * 0.36 / pairs) * Math.min(1, girth(hips[i]) / R + 0.2) * (kind === 'spined' ? 0.62 : 1);
      w.set({ colour: skin, layer: 'velvet', repeat: 0.12, grain: 0.8, gloss: 0.3, fuzz: 0.45, thick: fat });
      w.tube([V(0, 0, 0), V(0, -legL * 0.4, side * legL * 0.3), V(0, -legL * 0.8, side * legL * 0.42), V(0, -legL, side * legL * 0.44)], (t) => fat * lerp(1.15, 0.5, t) * (1 + 0.09 * Math.sin(t * TAU * 5)) + (t > 0.9 ? fat * 0.12 : 0), { rows: 20, radial: 10, dye: (ink, _u, v) => { ink.bone = b + ease(0.05, 0.95, v) * 0.999; ink.colour.lerp(foot, ease(0.45, 0.9, v)).lerp(wart, 0.4 * ease(0.6, 1, Math.sin(v * TAU * 5) * 0.5 + 0.5)); } });
      w.set({ bone: b + 0.999, colour: foot, gloss: 0.5 });
      w.ball(V(0, -legL, side * legL * 0.44), fat * 0.52, { detail: 5, long: 0.6 });
      w.set({ colour: oklch(0.2, 0.03, 40), layer: 'wax', gloss: 0.9, thick: 0.01 });
      for (const g of [-1, 1]) w.hair(V(fat * 0.25, -legL, side * legL * 0.5 + g * fat * 0.22), V(1, -0.1, side * 0.35), fat * 0.75, fat * 0.14, V(0, -fat * 0.3, 0), 3);
    }
    w.set({ bone: -1, breath: 0, shy: 0 });
    // The ground it knows: a few stones inside and outside its path.
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + pA, out = i % 3 > 0, r = out ? turnR * s.range('rr', 1.9, 2.8, i) : turnR * 0.2 * s.u('ri', i), z = out ? s.range('rz', 0.06, 0.2, i) : 0.09 * turnR;
      w.set({ colour: s.pick('rc', [oklch(0.5, 0.02, 250), oklch(0.55, 0.03, 70), oklch(0.4, 0.03, 140)], i), layer: 'stone', repeat: 0.3, grain: 0.9, gloss: 0.25, fuzz: 0, thick: 0.2 });
      stone(w, V(Math.cos(a) * r * 1.25, 0, Math.sin(a) * r), V(z, z * 0.6, z * 0.85), i * 2.7, 14);
    }
    w.outline.push(...rail.outline(H + R + (kind === 'spined' ? R * 2 : 0), R));
  };

  // Life.
  const h0 = girth(0.035) * 0.55;
  const focus = V(0, H, 0), salt = s.u('salt') * 20, lazy = s.range('lazy', 0.2, 0.5), quick = s.range('quick', 0.1, 0.17) * (kind === 'plated' ? 1.35 : 1);
  const cycle = legL * s.range('stride', 1.1, 1.6), duty = 0.68, lag = s.pick('lag', [0.11, 0.14, -0.12, 0.2]);
  let gone = s.u('start') * rail.length, going = 1;
  const O = V(0, 0, 0), p = V(0, 0, 0), t = V(0, 0, 0), y = V(0, 0, 0), z = V(0, 0, 0), r = V(0, 0, 0), f = V(0, 0, 0), x = V(0, 0, 0), aim = V(0, 0, 0);
  const frame = (d: number, time: number) => {
    rail.at(gone - d, p, t);
    z.crossVectors(t, UP);
    const roll = 0.07 * Math.sin((gone - d) / cycle * TAU) * going;
    y.copy(UP).addScaledVector(z, roll).normalize();
    z.crossVectors(t, y).normalize();
    p.y = H + R * 0.05 * Math.sin((gone - d) / cycle * TAU * 2) * going + R * 0.03 * Math.sin(time * 0.9 - d * 3);
  };
  return {
    draw,
    animate(time, dt) {
      const speed = tempo(time, salt, lazy);
      going += (speed - going) * Math.min(1, dt * 4);
      gone += quick * going * dt;
      const search = 1 - going;
      for (let i = 0; i <= RINGS; i++) {
        const v = i / RINGS;
        frame(v * len, time);
        // The front lifts and looks about when it stops.
        const lift = search * ease(0.3, 0, v) * R * (0.9 + 0.7 * Math.sin(time * 0.7 + salt)), look = search * ease(0.3, 0, v) * R * 1.3 * Math.sin(time * 0.53 + salt * 2);
        p.y += lift; p.addScaledVector(z, look);

        bone(i, p, t, y, z, r.set(xAt(v), 0, 0));
      }
      for (let i = 0; i < pairs; i++) for (const e of [0, 1]) {
        const d = hips[i] * len, side = e ? 1 : -1, b = legBase + (i * 2 + e) * 2;
        frame(d, time);
        const g = girth(hips[i]);
        f.copy(p).addScaledVector(z, side * g * 0.72).addScaledVector(y, -g * flatten * 0.42);
        const v = hips[i], up = search * ease(0.3, 0, v) * R * (0.9 + 0.7 * Math.sin(time * 0.7 + salt)), look = search * ease(0.3, 0, v) * R * 1.3 * Math.sin(time * 0.53 + salt * 2);
        f.y += up; f.addScaledVector(z, look);
        bone(b, f, t, y, z, O);
        // Stance: the place on the path stays the same while the body goes over it.
        let ph = gone / cycle + i * lag + e * 0.5; ph -= Math.floor(ph);
        const air = ph > duty ? (ph - duty) / (1 - duty) : 0, k = air * air * (3 - 2 * air), rel = ph <= duty ? duty * cycle * 0.5 - ph * cycle : lerp(-duty * 0.5, duty * 0.5, k) * cycle;
        rail.at(gone - d + rel, p, t); z.crossVectors(t, UP);
        const free = ease(R * 0.7, R * 1.5, up);
        p.addScaledVector(z, side * (g * 0.72 + legL * lerp(0.45, 0.85, spread) * 0.8)).setY(legL * 0.06 + Math.sin(Math.PI * air) * legL * 0.42);
        if (free > 0) p.lerp(aim.copy(f).add(V(0, -legL * 0.8, 0)).addScaledVector(z, side * legL * 0.5), free);
        // The foot's own frame: its woven end sits at the leg's tip.
        bone(b + 1, p, t, UP, z, r.set(0, -legL, side * legL * 0.44));
      }
      // Feelers: each sweeps its own cone, touches down, comes back.
      frame(0.012 * len, time);
      const lift = search * R * (0.9 + 0.7 * Math.sin(time * 0.7 + salt)), look = search * R * 1.3 * Math.sin(time * 0.53 + salt * 2), head = p.clone().addScaledVector(z, look).setY(p.y + lift), T = t.clone(), Z = z.clone();
      for (const e of [0, 1]) {
        const side = e ? 1 : -1, base = feelBase + e * (FEELER + 1), q = time * (0.9 + 0.5 * search) + e * 2.1 + salt;
        let yaw = side * (0.45 + 0.22 * Math.sin(q * 0.8)), pitch = 0.32 + 0.3 * Math.sin(q * 1.1) + 0.2 * search;
        f.copy(head).addScaledVector(Z, side * h0).addScaledVector(UP, h0 * 0.35);
        for (let k = 0; k <= FEELER; k++) {
          x.copy(T).multiplyScalar(Math.cos(yaw) * Math.cos(pitch)).addScaledVector(Z, Math.sin(yaw) * Math.cos(pitch)).addScaledVector(UP, Math.sin(pitch));
          y.copy(UP).addScaledVector(x, -x.y).normalize(); z.crossVectors(x, y);
          bone(base + k, f, x, y, z, r.set(feel * k / FEELER, 0, 0));
          f.addScaledVector(x, feel / FEELER);
          yaw += side * 0.11 + 0.17 * Math.sin(q * 1.3 - k * 0.8); pitch += -0.15 + 0.2 * Math.sin(q * 1.7 - k * 0.9);
          if (f.y < R * 0.25) pitch = Math.max(pitch, 0.1);
        }
      }
      focus.copy(head);
    },
    skin, inner: wart, focus,
    place: s.pick('place', ['rain', 'birch', 'cave', 'overcast', 'glade', 'rain', 'dawn', 'desert'] as const),
    carpet: { shoots: 2600, height: 0.028, setae: 4 },
    view: V(0.3 * s.s('viewX'), s.range('view', 0.32, 0.7), 1),
  };
};
