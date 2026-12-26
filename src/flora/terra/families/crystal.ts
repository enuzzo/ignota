import { crystalCount } from '../../../genome/landCounts';
import { Color, Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { along } from '../../shapes';
import { blade, clamp01, ease, lerp, stone, TAU, V, wob } from '../props';
import type { Builder } from '../specimen';
import { CLEAR, type Dye, UP, type Weave } from '../weave';
import type { Slices } from '../../../slices';

/**
 * Hyalophyta: plants that deposit their body as mineral. Blades of glass with a line for each
 * day of growth, hollow six-sided stems with a green thread inside, urchins of needles, salt in
 * stepped cubes, ferns of frost. What lives in them is a thin film of green at the core.
 */
const LIVERIES = [
  { glass: [0.93, 0.045, 195], core: [0.62, 0.17, 145], edge: [0.98, 0.02, 190] },
  { glass: [0.86, 0.09, 335], core: [0.55, 0.19, 350], edge: [0.97, 0.03, 330] },
  { glass: [0.9, 0.1, 85], core: [0.62, 0.17, 50], edge: [0.98, 0.05, 90] },
  { glass: [0.78, 0.11, 290], core: [0.5, 0.18, 300], edge: [0.95, 0.04, 290] },
  { glass: [0.82, 0.12, 160], core: [0.45, 0.13, 165], edge: [0.96, 0.05, 150] },
  { glass: [0.96, 0.012, 240], core: [0.5, 0.14, 250], edge: [1, 0, 0] },
] as const;

export const crystal: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 12 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const glass = c(L.glass), core = c(L.core), edge = c(L.edge);
  const { habit, n } = crystalCount(s);
  const tall = lerp(0.8, 1.25, P.tall), lines = s.range('lines', 14, 34), clear = s.range('clear', 9.78, 9.95);
  const set = (w: Weave, i: number) => w.set({ colour: glass, layer: 'wax', repeat: 0.3, grain: 0.25, gloss: 1, fuzz: 0, thick: 0.03, worn: 0, glow: clear, swell: 0, phase: i * 1.3, sway: 0.003, breath: 0.4, shy: 1, pace: 0.6, bone: -1 });

  /** A faceted prism: flat faces, a pointed or broken end. Returns the way a broken end faces. */
  const prism = (w: Weave, at: Vector3, axis: Vector3, r: number, h: number, n: number, o: { spin?: number; tip?: number; cut?: Vector3; flat?: number; grow?: number; dye?: Dye } = {}) => {
    const y = axis.clone().normalize(), x = (Math.abs(y.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).addScaledVector(y, -(Math.abs(y.y) > 0.9 ? y.x : y.y)).normalize(), z = new Vector3().crossVectors(x, y), tip = o.tip ?? r * 1.3, grow = o.grow ?? 1;
    const corner = (k: number, v: number, out: Vector3) => { const a = (k / n) * TAU + (o.spin ?? 0), q = r * lerp(1, grow, v) * (k % 2 ? 1 : 0.92); out.copy(at).addScaledVector(x, Math.cos(a) * q).addScaledVector(z, Math.sin(a) * q * (o.flat ?? 1)).addScaledVector(y, h * v); if (o.cut) out.addScaledVector(y, v * (o.cut.x * Math.cos(a) + o.cut.z * Math.sin(a)) * r); return out; };
    const a = new Vector3(), b = new Vector3(), top = at.clone().addScaledVector(y, h + tip + (o.cut && tip < 0.01 ? o.cut.x * 0.15 * r / grow : 0)).addScaledVector(x, r * 0.15 * (o.cut ? 1 : 0));
    for (let k = 0; k < n; k++) {
      w.grid(2, 14, [r, h], (u, v, out) => { corner(k, v, a); corner(k + 1, v, b); out.copy(a).lerp(b, u); }, false, (ink, u, v, p) => { o.dye?.(ink, u, v, p); if (u !== 0.5) ink.colour.lerp(edge, 0.45); });
      w.grid(2, 3, [r, tip], (u, v, out) => { corner(k, 1, a); corner(k + 1, 1, b); out.copy(a).lerp(b, u).lerp(top, v * 0.999); }, false, (ink, u, v, p) => { o.dye?.(ink, u, 1, p); ink.colour.lerp(edge, u !== 0.5 ? 0.6 : 0.2 + 0.5 * v); });
    }
    return o.cut ? y.clone().addScaledVector(x, -o.cut.x / grow).addScaledVector(z, -o.cut.z / grow).normalize() : y;
  };
  const living: Dye = (ink, _u, v) => {
    // Alive below, mineral above: green shows through the glass and fades out.
    const k = ease(0.7, 0.0, v), ring = 0.35 * ease(0.75, 0.98, Math.sin(v * lines) * 0.5 + 0.5) + 0.65 * ease(0.8, 1, Math.sin(v * lines * 3.7 + 1.3 * Math.sin(v * 11)) * 0.5 + 0.5);
    ink.colour.lerp(core, 0.85 * k).lerp(edge, 0.4 * ring);
    ink.glow = lerp(ink.glow, 9.62, 0.7 * k + 0.25 * ring);
  };

  /** What is alive wells up out of a hollow, and a shoot of three leaves rises from it. */
  const sprout = (w: Weave, top: Vector3, lid: Vector3, r: number, i: number, pose: number, axis = lid) => {
    w.set({ colour: core, layer: 'vein', repeat: 0.1, glow: 0, gloss: 0.5, thick: 0.02 });
    w.turn(top, lid, [[r * 0.72, -r * 0.02], [r * 0.62, r * 0.05], [r * 0.4, r * 0.13], [r * 0.24, r * 0.32], [r * 0.13, r * 0.6], [0.0001, r * 0.72]], { rows: 10, radial: 16, dye: (ink, _u, v) => { ink.colour.multiplyScalar(lerp(0.4, 1, ease(0, 0.6, v))); } });
    w.set({ colour: core, layer: 'vein', gloss: 0.5, glow: 0.12, fuzz: 0.2, thick: 0.012, sway: 0.012 });
    const l = r * s.range('sprout', 2.4, 5, i) * (1 - 0.45 * pose);
    for (let q = 0; q < 3; q++) { const g = q * 2.1 + i, o = V(Math.cos(g), 0, Math.sin(g)); blade(w, [top.clone(), top.clone().addScaledVector(axis, l * 0.6).addScaledVector(o, l * 0.08), top.clone().addScaledVector(axis, l).addScaledVector(o, l * 0.42)], o, (t) => l * 0.13 * Math.sin(Math.PI * clamp01(0.12 + 0.86 * t)), { columns: 4, rows: 10, cup: () => -0.4 }); }
  };

  const crust = (w: Weave, R: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = R * Math.sqrt(s.u('cr', i)), q = s.range('cs', 0.008, 0.05, i) * (0.4 + 0.9 * s.u('cs2', i)) * (1 - 0.5 * r / R), at = V(Math.cos(a) * r, 0, Math.sin(a) * r * 0.85);
      w.set({ colour: glass.clone().lerp(s.chance('rust', 0.3, i) ? core : new Color(0.5, 0.5, 0.5), 0.4).multiplyScalar(0.7), glow: s.chance('crustClear', 0.6, i) ? 9.4 : 0, gloss: 0.8, layer: 'stone', repeat: 0.1, grain: 0.3, thick: 0.03, breath: 0, shy: 0 });
      prism(w, at, V(0.5 * s.s('ca', i), 1, 0.5 * s.s('cb', i)), q, q * s.range('ch', 0.5, 1.6, i), 4, { spin: a, tip: q * 0.05, grow: 0.95 });
    }
  };

  const root = V(0, 0, 0);
  return {
    *draw(w, pose) {
      if (habit === 'blades' || habit === 'panes') {
        for (let i = 0; i < n; i++) {
          if (w.due()) yield;
          w.tally++;
          const a = i * 2.4 + s.u('turn') * 6, d = V(Math.cos(a), 0, Math.sin(a)), h = tall * (habit === 'panes' ? 0.75 : 1.15) * s.range('h', 0.45, 1, i), lean = s.range('lean', 0.1, 0.55, i) * (1 - 0.35 * pose), wide = habit === 'panes' ? h * s.range('pane', 0.22, 0.42, i) : h * s.range('bw', 0.045, 0.085, i), broken = s.chance('broken', 0.3, i);
          const p0 = root.clone().addScaledVector(d, 0.05 + 0.02 * i / n), pts = [0, 0.35, 0.7, 1].map((t) => p0.clone().addScaledVector(UP, h * t * (1 - 0.18 * lean * t)).addScaledVector(d, h * lean * t * t * (habit === 'panes' ? 0.7 : 1)));
          set(w, i);
          w.set({ thick: 0.012 });
          const face = d.clone().addScaledVector(UP, 0.1).applyAxisAngle(UP, 0.7 * s.s('face', i)), cutAt = broken ? 0.72 : 1;
          // A pane is a leaf of glass: a narrow foot, widest above its middle, and a round head. A broken one has healed lower down.
          const most = s.range('paneTop', 0.5, 0.66, i), roll = s.range('paneRoll', 0.16, 0.42, i), bow = s.range('paneBow', 1.6, 3, i);
          const shape = (t: number) => habit === 'panes' ? wide * (t < most ? lerp(0.24, 1, ease(-0.12, 1.02, t / most)) : Math.max(0, 1 - ((t - most) / (1 - most)) ** 2.3) ** 0.52) : wide * (broken ? 1 : Math.sqrt(clamp01((1.002 - t) * 3.5)));
          const cutPts = broken ? [0, 0.35, 0.7, 1].map((t) => along(pts, t * cutAt, new Vector3())) : pts;
          // A line for each day it grew: they lie along the edge it had that day, and no two days were as long.
          const day = (u: number, v: number) => v + (habit === 'panes' ? 0.17 : 0.05) * (u * 2 - 1) ** 2 * (0.4 + 0.6 * v) + 0.012 * Math.sin(v * 19 + i * 2) + (habit === 'panes' ? 0.014 * wob(u * 3.1, v * 4, i) : 0);
          // Two sheets meet at sharp edges: the front one ridged, the back flat.
          for (const e of [1, -1]) blade(w, habit === 'panes' ? Array.from({ length: 11 }, (_, q) => along(cutPts, q / 10, new Vector3()).addScaledVector(face, e * 0.05 * shape(q / 10))) : Array.from({ length: 15 }, (_, q) => along(cutPts, q / 14, new Vector3()).addScaledVector(face, e * 0.42 * shape(q / 14) * Math.sqrt(clamp01((1.002 - q / 14) * 12)))), face.clone().multiplyScalar(e), shape, { columns: habit === 'panes' ? 14 : 6, rows: 44, cup: (t) => (habit === 'panes' ? e * roll * (0.75 + 0.4 * Math.sin(t * bow * 2 + i)) - 0.05 : -0.42), twist: habit === 'panes' ? (t) => 0.42 * Math.sin(t * bow + i * 2.1) : undefined, margin: habit === 'panes' ? (u, t) => 1 + 0.012 * Math.sin(t * lines * 1.5) + (broken ? 0.09 : 0.05) * wob(t * 2.6, u * e, i) : (u, t) => 1 + 0.05 * Math.sin(t * lines * 1.5) + (broken && t > 0.93 ? 0.25 * wob(t * 80, u * 4, i) : 0), dye: (ink, u, v, p) => { living(ink, u, day(u, v) * cutAt, p); ink.colour.lerp(edge, 0.7 * ease(0.8, 1, Math.abs(u * 2 - 1))); if (habit === 'panes') { const vein = Math.exp(-(((u - 0.5) * 22) ** 2)); ink.colour.lerp(core, 0.7 * vein); ink.glow = lerp(ink.glow, 9.1, vein); } } });
        }
      } else if (habit === 'prisms') {
        const stout = s.pick('stout', [0.6, 1, 1.7]), open = s.pick('open', [0.35, 1, 1.9]), sides = s.pick('sides', [6, 6, 4, 8]);
        for (let i = 0; i < n; i++) {
          if (w.due()) yield;
          w.tally++;
          const a = i * 2.4 + s.u('turn') * 6, k = i / n, d = V(Math.cos(a), 0, Math.sin(a)), h = tall * lerp(1.15, 0.28, k ** 0.7) * s.range('h', 0.8, 1.1, i), r = 0.055 * stout * lerp(0.75, 1.5, P.size) * s.range('girth', 0.7, 1.3, i) * lerp(1.15, 0.75, k), hollow = s.chance('hollow', 0.5, i);
          const axis = UP.clone().addScaledVector(d, lerp(0.05, 0.75, k) * open * s.range('splay', 0.6, 1.2, i) * (1 - 0.18 * pose)).normalize(), at = root.clone().addScaledVector(d, 0.02 + 0.12 * k).addScaledVector(axis, -0.02);
          set(w, i);
          const lid = prism(w, at, axis, r, h, sides, { spin: s.u('spin', i) * 6, tip: hollow ? 0.001 : r * s.range('tip', 0.7, 2.2, i), cut: V(0.5 * s.s('cutx', i), 0, 0.5 * s.s('cutz', i)), grow: s.range('grow', 0.72, 1.08, i), dye: living });
          if (hollow) {
            // Cut open: the living core wells up out of the bore, and the sprout rises from it.
            sprout(w, at.clone().addScaledVector(axis, h), lid, r, i, pose, axis);
          }
        }
      } else if (habit === 'urchin') {
        const heads = n, needles = 210;
        for (let q = 0; q < heads; q++) {
          w.tally++;
          const at = V((q - (heads - 1) / 2) * 0.5, tall * s.range('uh', 0.35, 0.75, q), 0.12 * s.s('uz', q)), R = (heads > 1 ? 0.26 : 0.42) * s.range('ur', 0.8, 1.15, q);
          set(w, q);
          w.set({ colour: core, glow: 0.05, gloss: 0.5, layer: 'vein', fuzz: 0.2, grain: 0.5, thick: 0.03 });
          w.tube([V(at.x * 0.4, -0.02, 0), at.clone().multiplyScalar(0.55).add(V(0.05, 0, 0)), at], (t) => 0.026 * (1.2 - 0.4 * t) + R * 0.13 * ease(0.7, 1, t) ** 2, { rows: 24, radial: 12 });
          w.ball(at, R * 0.27, { detail: 14 });
          for (let i = 0; i < needles; i++) {
            if (w.due()) yield;
            const y = 1 - 2 * (i + 0.5) / needles, e = Math.sqrt(1 - y * y), g = i * 2.39996, d = V(Math.cos(g) * e, y, Math.sin(g) * e).add(V(0.12 * s.s('jx', i), 0, 0.12 * s.s('jz', i))).normalize(), l = R * s.range('nl', 0.45, 1, i + q * 300) * (1 - 0.3 * pose);
            set(w, q);
            w.set({ phase: q + s.u('np', i) * 2, thick: 0.01 });
            const r = R * 0.017 * s.range('nr', 0.7, 1.5, i);
            w.tube([at.clone().addScaledVector(d, R * 0.2), at.clone().addScaledVector(d, R * 0.2 + l * 0.5), at.clone().addScaledVector(d, R * 0.2 + l)], (t) => r * Math.sqrt(clamp01((1.0005 - t) * 3)), { rows: 6, radial: 5, dye: (ink, _u, v) => { ink.colour.lerp(core, 0.8 * ease(0.5, 0, v)); ink.glow = lerp(clear, 9.1, ease(0.4, 0, v)); } });
            // The clear head swells out of the needle, as a crystal with two ends does: a box set over the point touched it nowhere.
            if (i % 5 === 0) { w.set({ colour: edge, glow: 9.7 }); prism(w, at.clone().addScaledVector(d, R * 0.2 + l * 0.84), d, r * 0.6, l * 0.14 + r * 2, 4, { tip: r * 3, grow: 2.6 / 0.6 }); }
          }
        }
      } else if (habit === 'salt') {
        // Halite on a living stalk: the salt climbs it from the foot, many small crystals and few large ones, close below and
        // thin above. The stalk leads: no crystal is wider than two and a half of it.
        const stout = lerp(1, 1.3, P.size), pts = [V(0, -0.02, 0), V(0.1 * s.s('b1'), tall * 0.4, 0.04), V(-0.12 * s.s('b2'), tall * 0.8, 0), V(0.06, tall * 1.15, -0.05)], girth = (t: number) => 0.03 * stout * (1.25 - 0.8 * t), loose = (t: number) => 0.008 * t * t;
        set(w, 0);
        const still = { phase: 0.4, breath: 0.12 };
        w.set({ colour: core, glow: 0.04, layer: 'vein', gloss: 0.5, fuzz: 0.3, grain: 0.6, ...still });
        w.tube(pts, girth, { rows: 40, radial: 14, dye: (ink, _u, v) => { ink.sway = loose(v); ink.colour.lerp(glass, 0.25 * ease(0.5, 1, v)); } });

        /**
         * One crystal: a box of three lengths of its own with rounded edges, some corners broken off, a ledge where growth
         * stopped for a while, and on the counted ones a hollow face that sinks in uneven steps. `y` is the way its hollow or
         * its top looks. Returns the bottom of the hollow.
         */
        interface Ring { y: number; round: number; left: number; up: number; rim: number; deep: number }
        const grow = (at: Vector3, y: Vector3, spin: number, half: [number, number, number], id: number, steps: number, root: Vector3, tiny = false): Vector3 => {
          const Y = y.clone().normalize(), X = (Math.abs(Y.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).cross(Y).normalize().applyAxisAngle(Y, spin), Z = new Vector3().crossVectors(X, Y), least = Math.min(...half), pose1 = 1 - 0.06 * pose;
          const b = s.range('worn', 0.09, 0.26, id), per = steps ? 4 : tiny ? 2 : 3, C = per * 4;
          // How high, how far round the edge (0 the side, 1 the top), how much of the top is left, whether above the ledge, how bright, how deep in the hollow.
          const ledge = s.range('ledge', -0.35, 0.5, id), back = steps && s.chance('terrace', 0.6, id) ? s.range('ledgeIn', 0.04, 0.16, id) : 0, sx = s.chance('ledgeX', 0.5, id) ? 1 : -1, sz = s.chance('ledgeZ', 0.5, id) ? 1 : -1;
          const rings: Ring[] = [], put = (y1: number, round: number, left: number, up: number, rim: number, deep = 0) => rings.push({ y: y1, round, left, up, rim, deep });
          // The small ones stand on a short root narrower than themselves.
          if (steps) put(-1, 1, 0, 0, 0); else put(-1.35, 0, 0.36, 0, 0);
          if (steps) { put(-1, 1, 1, 0, 0); put(-1, 0.5, 1, 0, 1); }
          put(-1, 0, 1, 0, 0);
          if (steps) { put(ledge, 0, 1, 0, 0); put(ledge + 0.05, 0, 1, 1, 0.6); }
          put(1, 0, 1, 1, 0);
          if (!tiny) put(1, 0.5, 1, 1, 1);
          put(1, 1, 1, 1, tiny ? 0.5 : 0);
          let left = 1, down = 0;
          const floor = s.range('pitDeep', 0.25, 0.7, id), treads = Array.from({ length: steps }, (_, m) => s.range('tread', 0.4, 1.6, id * 9 + m)), all = treads.reduce((p, q) => p + q, 0.9);
          for (let m = 0; m < steps; m++) {
            left -= m ? 0.8 * treads[m] / all : s.range('brim', 0.1, 0.3, id); put(1 - down, 1, left, 1, 0.8, m / steps);
            down += floor / steps * s.range('riser', 0.5, 1.5, id * 9 + m); left -= 0.05; put(1 - down, 1, left, 1, 0, (m + 1) / steps);
          }
          put(1 - down, 1, 0, 1, 0, steps ? 1 : 0);
          const leanX = 0.35 * s.s('nestG', id), leanZ = 0.35 * s.s('nestH', id), skewX = 0.09 * s.s('skewX', id), skewZ = 0.09 * s.s('skewZ', id), R = rings.length - 1;
          // Corners that broke off, and one edge that the damp has eaten: flat cuts across the box.
          const cuts: { n: Vector3; far: number }[] = [];
          for (let q = 0; q < 4; q++) if (s.chance('chip', 0.42, id * 8 + q)) cuts.push({ n: V(q & 1 ? 1 : -1, s.range('chipUp', 0.5, 1.4, id * 8 + q), q & 2 ? 1 : -1).normalize(), far: s.range('chipAt', 1.18, 1.52, id * 8 + q) });
          if (s.chance('eatenEdge', 0.5, id)) { const g = s.int('eatenAt', 0, 3, id) * Math.PI / 2; cuts.push({ n: V(Math.cos(g), s.range('eatenUp', 0.7, 1.2, id), Math.sin(g)).normalize(), far: s.range('eatenFar', 1.12, 1.3, id) }); }
          const p = new Vector3(), flat: [number, number] = [0, 0], inner = 1 - b;
          const place = (u: number, v: number) => {
            const i = Math.round(u * C) % C, q = rings[Math.round(v * R)], side = Math.floor(i / per), x = i - side * per, soft = Math.cos(q.round * Math.PI / 2);
            // From corner to corner: the round of the corner (not on the smallest), the face from its first end to its last.
            const corner = per > 2 && x === 0, out = corner ? inner + b * soft * Math.SQRT1_2 : inner + b * soft, on = corner ? out : x === (per > 2 ? 1 : 0) ? inner : x === per - 1 ? -inner : 0, turn = side * Math.PI / 2, ct = Math.round(Math.cos(turn)), st = Math.round(Math.sin(turn));
            p.set((out * ct + on * st) * q.left, q.round === 1 && Math.abs(q.y) < 1 ? q.y : Math.abs(q.y) === 1 ? q.y * (inner + b * Math.sin(q.round * Math.PI / 2)) : q.y, (out * st - on * ct) * q.left);
            // Every face is a cut through one lump of tissue: its own two lengths, never drawn out.
            flat[0] = q.round === 1 ? p.x * half[0] : (side * 2.3 - on) * half[side % 2 ? 0 : 2]; flat[1] = q.round === 1 ? p.z * half[2] : p.y * half[1];
            const shift = back * q.up, slip = 1 - q.left;
            p.x = p.x * (1 - shift) + sx * shift * inner + leanX * slip; p.z = p.z * (1 - shift) + sz * shift * inner + leanZ * slip;
            p.x *= 1 + skewX * p.y; p.z *= 1 + skewZ * p.y;
            for (const cut of cuts) { const over = p.dot(cut.n) - cut.far; if (over > 0) p.addScaledVector(cut.n, -over); }
            return q;
          };
          const world = (out: Vector3) => { const [a, h, d] = [p.x * half[0] * pose1, p.y * half[1] * pose1, p.z * half[2] * pose1]; return out.copy(at).addScaledVector(X, a).addScaledVector(Y, h).addScaledVector(Z, d); };
          const milk = s.u('milk', id) ** 2, clear = least > 0.017 && milk < 0.6, lit = s.range('lit', 0.5, 1, id), tint = s.range('tint', 0.3, 0.75, id), base = Math.max(0, at.distanceTo(root) - half[1]), reach = at.distanceTo(root) + half[1];
          w.grid(C, R, [least * 8, least * 4], (u, v, out) => { place(u, v); world(out); }, true, (ink, u, v, where) => {
            const q = rings[Math.round(v * R)], corner = per > 2 && Math.round(u * C) % per === 0 && q.left === 1, rim = Math.max(q.rim, corner ? 1 : 0) * lit * (0.7 + 0.3 * Math.sin(u * TAU * 2 + id * 1.7 + v * 5)), near = ease(reach, base, where.distanceTo(root));
            // The longer the way through, the more of its colour, and at its foot the stalk shines through; light comes out again along the edges.
            ink.colour.lerp(core, clamp01(0.35 * tint + 0.95 * near + 0.5 * q.deep) * (1 - 0.35 * milk)).lerp(edge, rim * (1 - 0.6 * q.deep) * (1 - 0.7 * near));
            ink.glow = lerp(clear ? 9.95 - 0.2 * milk : 9.86 - 0.3 * milk, 9.4, rim * (1 - 0.5 * q.deep)); ink.thick = clear ? 0.03 : 0.018;
            // Clear salt has no near wall: one looks in between its bright edges, at the far ones and at the stalk (living.ts).
            if (clear && !corner && q.rim < 0.5) ink.gloss = CLEAR;
          }, (u, v) => { place(u, v); return [flat[0] + id * 0.031, flat[1] + id * 0.017]; });
          return at.clone().addScaledVector(X, leanX * half[0] * pose1).addScaledVector(Y, (1 - down) * half[1] * pose1).addScaledVector(Z, leanZ * half[2] * pose1);
        };
        // Wax is brushed all one way: the grain of a mineral is that of stone.
        const matter = (t: number, id: number, size: number) => { set(w, id); w.set({ ...still, layer: 'stone', sway: loose(t), grain: 0.1, repeat: 0.02 + size * 0.5, gloss: s.range('polish', 0.72, 0.92, id) }); };
        const stalk = (t: number, a: number) => { const p = along(pts, t, new Vector3()), up = along(pts, Math.min(1, t + 0.02), new Vector3()).sub(along(pts, Math.max(0, t - 0.02), new Vector3())).normalize(), d = V(Math.cos(a), 0, Math.sin(a)).addScaledVector(up, -Math.cos(a) * up.x - Math.sin(a) * up.z).normalize(); return { p, up, d }; };
        const looks = V(0.25, 0.5, 1).normalize(), big: { t: number; a: number }[] = [];
        for (let i = 0; i < n; i++) {
          if (w.due()) yield;
          w.tally++;
          // The counted ones stand where they always stood on it, against the stalk and a little into it, the last one round its tip.
          const t = 0.18 + 0.82 * i / (n - 1), a = i * 2.4, last = i === n - 1, r = girth(t), { p, up, d } = stalk(Math.min(t, 0.99), a), size = r * lerp(1, 2.2, s.u('cube', i) ** 1.4), half = [0, 1, 2].map((q) => size * s.range('proportion', 0.72, 1.12, i * 3 + q)) as [number, number, number];
          const way = d.clone().addScaledVector(up, 0.35 + 0.3 * s.s('q1', i)).add(V(0.3 * s.s('q2', i), 0, 0.3 * s.s('q3', i))).normalize(), at = p.clone().addScaledVector(d, last ? 0 : r * 0.5 + size * 0.6).addScaledVector(up, last ? size * 0.45 : 0);
          // Of its faces the one that looks out to us is the hollow one.
          const spin = 0.5 * s.s('q4', i), X = (Math.abs(way.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).cross(way).normalize().applyAxisAngle(way, spin), Z = new Vector3().crossVectors(X, way);
          const face = [way, X, X.clone().negate(), Z, Z.clone().negate()].reduce((q, k) => (k.dot(looks) > q.dot(looks) ? k : q));
          matter(t, i, size);
          grow(at, face, 0.12 * s.s('turned', i), half, i, Math.max(2, s.int('steps', 3, 6, i) - 2), p);
          big.push({ t, a });
        }
        // The crust: grains set into one another and into the stalk, most of them low down, many round the feet of the large ones.
        for (let i = 0; i < 112; i++) {
          if (w.due()) yield;
          const id = 100 + i, by = s.chance('beside', 0.4, i) ? big[s.int('besideOf', 0, big.length - 2, i)] : undefined, t = by ? by.t + 0.035 * s.s('grainT', i) * (1.3 - by.t) : 0.012 + 0.8 * s.u('grainT', i) ** 2.2, a = by ? by.a + 1.6 * s.s('grainA', i) : TAU * s.u('grainA', i), r = girth(t), { p, up, d } = stalk(Math.min(0.99, Math.max(0.01, t)), a);
          const size = r * lerp(0.16, 1.1, s.u('grain', i) ** 3) * lerp(1.2, 0.7, t), half = [0, 1, 2].map((q) => size * s.range('grainP', 0.62, 1.25, i * 3 + q)) as [number, number, number];
          matter(t, id, size);
          const way = d.clone().addScaledVector(up, 0.8 * s.s('grainUp', i)).add(V(0.45 * s.s('grainX', i), 0, 0.45 * s.s('grainZ', i))).normalize();
          // Its foot is always in the stalk.
          grow(p.clone().addScaledVector(d, Math.min(r * 0.88 + size * s.range('grainOut', -0.1, 0.5, i), r * 0.7 + half[1] * way.dot(d))), way, TAU * s.u('grainSpin', i), half, id, 0, p, size < r * 0.36);
        }
        // At the foot it has spread over the ground: a low swelling of the same salt, dull with earth, that ends among its own grains.
        const broad = 0.17 * stout, hem = (u: number) => 0.3 * wob(Math.cos(u * TAU) * 1.7, Math.sin(u * TAU) * 1.7, 3) + 0.2 * wob(Math.cos(u * TAU) * 5, Math.sin(u * TAU) * 5, 5);
        set(w, 0);
        w.set({ colour: glass.clone().lerp(core, 0.45).multiplyScalar(0.4), layer: 'stone', glow: 0, repeat: 0.09, grain: 1, gloss: 0.55, sway: 0, ...still });
        w.turn(V(0, 0, 0), UP, [[broad, -0.05], [broad * 0.94, -0.014], [broad * 0.72, 0.016], [broad * 0.4, 0.034], [0.001, 0.045]], { rows: 14, radial: 48, lump: (u, v) => hem(u) * (1 - v) + 0.05 * wob(u * 19, v * 7, 7), dye: (ink, _u, v) => { ink.colour.multiplyScalar(lerp(0.7, 1.15, v)); } });
        for (let i = 0; i < 54; i++) {
          if (w.due()) yield;
          const a = TAU * s.u('bedA', i), close = s.u('bedR', i) ** 0.7, far = broad * lerp(0.2, 0.93, close) * (1 + hem(a / TAU) * close), size = 0.034 * stout * lerp(0.18, 1.15, s.u('bed', i) ** 2.8) * lerp(1.2, 0.65, close), half = [0, 1, 2].map((q) => size * s.range('bedP', 0.62, 1.25, i * 3 + q)) as [number, number, number], on = V(Math.cos(a) * far, 0.036 * (1 - close * close) - 0.004, Math.sin(a) * far);
          matter(0, 400 + i, size);
          const way = V(0.9 * s.s('b3', i), 1, 0.9 * s.s('b4', i)).normalize();
          grow(on.clone().addScaledVector(UP, Math.min(size * s.range('bedUp', -0.15, 0.45, i), half[1] * way.y - 0.008)), way, TAU * s.u('b5', i), half, 400 + i, 0, on, size < 0.012);
        }
      } else {
        // Frost: feathers that branch at one angle, again and again.
        const angle = s.pick('angle', [1.047, 0.8, 1.25]);
        for (let i = 0; i < n; i++) {
          if (w.due()) yield;
          w.tally++;
          const a = (i - (n - 1) / 2) * 0.5 + 0.2 * s.s('fa', i), h = tall * s.range('fh', 0.6, 1.15, i), out = V(Math.sin(a) * 0.55, 1, 0.3 * s.s('fz', i)).normalize(), flat = V(Math.cos(a), 0, 0.5 * s.s('ff', i)).addScaledVector(out, -Math.cos(a) * out.x).normalize(), at = V(0.1 * (i - (n - 1) / 2), -0.01, 0.12 * s.s('fr', i)), nrm = new Vector3().crossVectors(flat, out);
          set(w, i);
          const spike = function* (p: Vector3, d: Vector3, l: number, r: number, depth: number): Slices<void> {
            if (w.due()) yield;
            const e = p.clone().addScaledVector(d, l);
            set(w, i); w.set({ thick: r * 2 });
            w.tube([p, p.clone().lerp(e, 0.5), e], (t) => r * Math.sqrt(clamp01((1.0005 - t) * 2)), { rows: 5, radial: 4, dye: (ink, _u, v) => { ink.colour.lerp(core, (depth === 0 ? 0.85 : 0.35) * (1 - v)).lerp(edge, 0.4 * v); ink.glow = lerp(9.15, clear, v); ink.sway = 0.01 * p.y; } });
            if (depth > 1) return;
            const m = depth === 0 ? Math.round(l / 0.05) : Math.round(l / 0.034);
            for (let k = 1; k < m; k++) for (const side of [-1, 1]) {
              const t = k / m, id = k * 2 + (side + 1) / 2 + i * 90, dd = d.clone().applyAxisAngle(nrm, side * (angle - 0.25 * pose));
              const l2 = depth === 0 ? l * 0.42 * Math.sin(Math.PI * clamp01(0.1 + 0.86 * t)) * s.range('fb', 0.65, 1.1, id) : l * 0.24 * (1 - t);
              if (l2 > 0.012) yield* spike(p.clone().addScaledVector(d, l * t), dd, l2, r * 0.6, depth + 1);
            }
          };
          yield* spike(at, out, h, 0.012, 0);
        }
      }
      w.framed = false;
      crust(w, habit === 'urchin' ? 0.3 : habit === 'salt' ? 0.5 : 0.42, habit === 'salt' ? 5 : 46);
      for (let i = 0; i < 4; i++) { w.set({ colour: oklch(0.42, 0.02, 250), glow: 0, layer: 'stone', repeat: 0.3, grain: 0.9, gloss: 0.3, breath: 0, shy: 0 }); stone(w, V(0.6 * Math.cos(i * 1.9 + 1), 0, 0.5 * Math.sin(i * 1.9 + 1)), V(0.12, 0.07, 0.1).multiplyScalar(s.range('rock', 0.7, 1.7, i)), i * 3, 12); }
      w.framed = true;
    },
    skin: glass, inner: core,
    place: s.pick('place', ['cave', 'alp', 'night', 'dawn', 'desert', 'cave', 'overcast'] as const),
    open: 0.74,
    carpet: { shoots: 600 },
    view: V(0.3 * s.s('viewX'), s.range('view', 0.08, 0.4), 1),
  };
};
