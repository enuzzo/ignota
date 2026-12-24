import { crystalCount } from '../../../genome/landCounts';
import { Color, Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { along } from '../../shapes';
import { blade, clamp01, ease, lerp, stone, TAU, V, wob } from '../props';
import type { Builder } from '../specimen';
import { type Dye, UP, type Weave } from '../weave';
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
          const shape = (t: number) => habit === 'panes' ? wide * (0.35 + 0.65 * Math.sin(Math.PI * clamp01(0.08 + 0.72 * t))) * (t > 0.94 ? Math.sqrt(clamp01((1.002 - t) / 0.06)) : 1) : wide * (broken ? 1 : Math.sqrt(clamp01((1.002 - t) * 3.5)));
          const cutPts = broken ? [0, 0.35, 0.7, 1].map((t) => along(pts, t * cutAt, new Vector3())) : pts;
          // Two sheets meet at sharp edges: the front one ridged, the back flat.
          for (const e of [1, -1]) blade(w, habit === 'panes' ? cutPts : Array.from({ length: 15 }, (_, q) => along(cutPts, q / 14, new Vector3()).addScaledVector(face, e * 0.42 * shape(q / 14) * Math.sqrt(clamp01((1.002 - q / 14) * 12)))), face.clone().multiplyScalar(e), shape, { columns: habit === 'panes' ? 14 : 6, rows: 44, cup: () => (habit === 'panes' ? 0.1 : -0.42), margin: (u, t) => 1 + 0.05 * Math.sin(t * lines * 1.5) + (habit === 'panes' ? 0.12 * wob(t * 9, u * 2, i) : 0) + (broken && t > 0.93 ? 0.25 * wob(t * 80, u * 4, i) : 0), dye: (ink, u, v, p) => { living(ink, u, v * cutAt, p); ink.colour.lerp(edge, 0.7 * ease(0.8, 1, Math.abs(u * 2 - 1))); if (habit === 'panes') { const vein = Math.exp(-(((u - 0.5) * 22) ** 2)); ink.colour.lerp(core, 0.7 * vein); ink.glow = lerp(ink.glow, 9.1, vein); } } });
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
            const top = at.clone().addScaledVector(axis, h);
            w.set({ colour: core, layer: 'vein', repeat: 0.1, glow: 0, gloss: 0.5, thick: 0.02 });
            w.turn(top, lid, [[r * 0.72, -r * 0.02], [r * 0.62, r * 0.05], [r * 0.4, r * 0.13], [r * 0.24, r * 0.32], [r * 0.13, r * 0.6], [0.0001, r * 0.72]], { rows: 10, radial: 16, dye: (ink, _u, v) => { ink.colour.multiplyScalar(lerp(0.4, 1, ease(0, 0.6, v))); } });
            w.set({ colour: core, layer: 'vein', gloss: 0.5, glow: 0.12, fuzz: 0.2, thick: 0.012, sway: 0.012 });
            const l = r * s.range('sprout', 2.4, 5, i) * (1 - 0.45 * pose);
            for (let q = 0; q < 3; q++) { const g = q * 2.1 + i, o = V(Math.cos(g), 0, Math.sin(g)); blade(w, [top.clone(), top.clone().addScaledVector(axis, l * 0.6).addScaledVector(o, l * 0.08), top.clone().addScaledVector(axis, l).addScaledVector(o, l * 0.42)], o, (t) => l * 0.13 * Math.sin(Math.PI * clamp01(0.12 + 0.86 * t)), { columns: 4, rows: 10, cup: () => -0.4 }); }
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
            if (i % 5 === 0) { w.set({ colour: edge, glow: 9.7 }); prism(w, at.clone().addScaledVector(d, R * 0.2 + l * 0.98), d, r * 2.6, r * 2, 4, { tip: r * 3 }); }
          }
        }
      } else if (habit === 'salt') {
        // Hopper cubes: each smaller step set back on the last, stacked on a living stalk.
        const pts = [V(0, -0.02, 0), V(0.1 * s.s('b1'), tall * 0.4, 0.04), V(-0.12 * s.s('b2'), tall * 0.8, 0), V(0.06, tall * 1.15, -0.05)];
        set(w, 0);
        w.set({ colour: core, glow: 0.04, layer: 'vein', gloss: 0.5, fuzz: 0.3, grain: 0.6 });
        w.tube(pts, (t) => 0.03 * (1.25 - 0.8 * t), { rows: 40, radial: 10 });
        for (let i = 0; i < n; i++) {
          if (w.due()) yield;
          w.tally++;
          const t = 0.18 + 0.82 * i / (n - 1), a = i * 2.4, d = V(Math.cos(a), 0.35, Math.sin(a)).normalize(), size = 0.2 * lerp(1.1, 0.55, t) * s.range('cube', 0.7, 1.25, i) * lerp(0.85, 1.25, P.size), at = along(pts, t, new Vector3()).addScaledVector(d, size * (i === n - 1 ? 0 : 0.55));
          const X = V(1, 0.3 * s.s('q1', i), 0.5 * s.s('q2', i)).normalize(), Y = V(0.25 * s.s('q3', i), 1, 0.25 * s.s('q4', i)), Z = new Vector3().crossVectors(X, Y).normalize(); Y.crossVectors(Z, X).normalize();
          const steps = s.int('steps', 3, 6, i), half = size * 0.5 * (1 - 0.06 * pose), dirs: [Vector3, Vector3, Vector3][] = [[X, Y, Z], [Y, Z, X], [Z, X, Y]];
          for (const [f, g, h] of dirs) for (const e of [-1, 1]) {
            // A face sinks inward in square steps: treads and risers as one stepped grid.
            set(w, i);
            w.set({ thick: 0.03, sway: 0.004 * t, colour: glass });
            const m = steps * 2, ring = (k: number, depth: number, u: number, out: Vector3) => { const q = half * (1 - k / (steps + 0.6)), l = (u * 4) % 4, seg = Math.floor(l) % 4, x = l - Math.floor(l); const [px, py] = seg === 0 ? [-1 + 2 * x, -1] : seg === 1 ? [1, -1 + 2 * x] : seg === 2 ? [1 - 2 * x, 1] : [-1, 1 - 2 * x]; out.copy(at).addScaledVector(f, e * (half - depth * size * 0.07)).addScaledVector(g, px * q).addScaledVector(h, py * q); };
            for (let k = 0; k < m; k++) w.grid(4, 1, [size, size * 0.1], (u, v, out) => { const tread = k % 2 === 0, level = Math.floor(k / 2); ring(level + (tread ? v : 1), level + (tread ? 0 : v), u, out); }, false, (ink) => { ink.colour.lerp(edge, k % 2 ? 0.15 : 0.6).lerp(core, 0.45 * k / m); ink.glow = k % 2 ? 9.35 : clear; });
            w.grid(1, 1, [size * 0.3, size * 0.3], (u, v, out) => { const q = half * (1 - steps / (steps + 0.6)); out.copy(at).addScaledVector(f, e * (half - steps * size * 0.07)).addScaledVector(g, (u * 2 - 1) * q).addScaledVector(h, (v * 2 - 1) * q); }, false, (ink) => { ink.colour.lerp(core, 0.6); ink.glow = 9.2; });
          }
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
      crust(w, habit === 'urchin' ? 0.3 : 0.42, 46);
      for (let i = 0; i < 4; i++) { w.set({ colour: oklch(0.42, 0.02, 250), glow: 0, layer: 'stone', repeat: 0.3, grain: 0.9, gloss: 0.3, breath: 0, shy: 0 }); stone(w, V(0.6 * Math.cos(i * 1.9 + 1), 0, 0.5 * Math.sin(i * 1.9 + 1)), V(0.12, 0.07, 0.1).multiplyScalar(s.range('rock', 0.7, 1.7, i)), i * 3, 12); }
      w.framed = true;
    },
    skin: glass, inner: core,
    place: s.pick('place', ['cave', 'alp', 'night', 'dawn', 'desert', 'cave', 'overcast'] as const),
    carpet: { shoots: 600 },
    view: V(0.3 * s.s('viewX'), s.range('view', 0.08, 0.4), 1),
  };
};
