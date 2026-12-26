import { bracketCount } from '../../../genome/landCounts';
import { Color, Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { along } from '../../shapes';
import { clamp01, dew, ease, lerp, log, logSkin, TAU, V, wob } from '../props';
import type { Builder } from '../specimen';
import { STRIDE, type Weave } from '../weave';
import { spore } from './plasmodium';
import type { Slices } from '../../../slices';

/**
 * Conchifera: bracket fungi tiered on dead wood. A shelf is half a disc with a velvet top in
 * growth zones, a pale living edge, and pores or gills beneath; it weeps amber drops and lets
 * its spores fall as smoke.
 */
const LIVERIES = [
  { a: [0.45, 0.13, 45], b: [0.68, 0.14, 72], c: [0.3, 0.07, 30], edge: [0.93, 0.04, 95], under: [0.88, 0.04, 85] },
  { a: [0.52, 0.07, 255], b: [0.36, 0.05, 280], c: [0.7, 0.04, 220], edge: [0.95, 0.015, 240], under: [0.9, 0.02, 200] },
  { a: [0.62, 0.19, 38], b: [0.78, 0.16, 70], c: [0.5, 0.18, 28], edge: [0.92, 0.12, 98], under: [0.88, 0.14, 95] },
  { a: [0.32, 0.03, 50], b: [0.48, 0.03, 60], c: [0.2, 0.02, 40], edge: [0.84, 0.1, 55], under: [0.75, 0.05, 70] },
  { a: [0.58, 0.1, 150], b: [0.74, 0.08, 120], c: [0.4, 0.06, 90], edge: [0.94, 0.04, 130], under: [0.6, 0.14, 310] },
  { a: [0.72, 0.1, 15], b: [0.55, 0.13, 350], c: [0.82, 0.06, 40], edge: [0.96, 0.02, 20], under: [0.93, 0.03, 30] },
] as const;

/** How far a place is from the skin of the wood, the first thing drawn: below 0 it is inside. `heart` gets the middle of the wood there. */
function woodOf(w: Weave): (p: Vector3, heart?: Vector3) => number {
  const [start, columns, rows] = w.nets, at = (j: number, i: number) => new Vector3().fromArray(w.data, (start + j * (columns + 1) + i) * STRIDE);
  const lines = Array.from({ length: rows + 1 }, (_, j) => {
    const ring = Array.from({ length: columns + 1 }, (_, i) => at(j, i)), c = new Vector3();
    for (let i = 0; i < columns; i++) c.addScaledVector(ring[i], 1 / columns);
    const e1 = ring[0].clone().sub(c).normalize(), e2 = ring[Math.round(columns / 4)].clone().sub(c);
    return { c, e1, e2: e2.addScaledVector(e1, -e2.dot(e1)).normalize(), r: ring.map((q) => q.distanceTo(c)) };
  });
  const d = new Vector3();
  let j = rows >> 1;
  return (p, heart) => {
    const far = (k: number) => (k < 0 || k > rows ? Infinity : lines[k].c.distanceToSquared(p));
    while (far(j + 1) < far(j)) j++;
    while (far(j - 1) < far(j)) j--;
    const { c, e1, e2, r } = lines[j]; heart?.copy(c);
    const x = d.subVectors(p, c).dot(e1), y = d.dot(e2), u = (Math.atan2(y, x) / TAU + 1) % 1 * columns, i = Math.min(columns - 1, Math.floor(u));
    return Math.hypot(x, y) - lerp(r[i], r[i + 1], u - i);
  };
}

export const bracket: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 10 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const A = c(L.a), B = c(L.b), C = c(L.c), edge = c(L.edge), under = c(L.under);
  const { kind, n } = bracketCount(s);
  const stand = s.pick('stand', ['trunk', 'lean', 'log', 'trunk'] as const);
  const r = stand === 'log' ? s.range('girth', 0.26, 0.36) : s.range('girth', 0.22, 0.4);
  const sway = s.s('stand');
  const spine = stand === 'trunk' ? [V(-0.12 * sway, -0.3, -0.25), V(0, 0.45, -0.28), V(0.1 * sway, 1.1, -0.3), V(0.16 * sway, 2.7, -0.45)]
    : stand === 'lean' ? [V(-1.0 * Math.sign(sway), -0.35, 0), V(-0.4 * Math.sign(sway), 0.32, -0.12), V(0.3 * Math.sign(sway), 0.98, -0.25), V(1.4 * Math.sign(sway), 2.2, -0.5)]
    : [V(-1.8, r * 0.55, -0.1), V(-0.5, r * 0.72, 0), V(0.5, r * 0.76, 0), V(1.8, r * 0.6, -0.15)];
  const bark = logSkin(r, 3);
  /** The bark at t along and angle a round (0 towards the lens, positive to the right, or up on a lying log). */
  const seat = (t: number, a: number) => {
    const p = along(spine, t, new Vector3()), d = along(spine, t + 0.02, new Vector3()).sub(p).normalize();
    const n0 = V(0, 0, 1).addScaledVector(d, -d.z).normalize(), side = new Vector3().crossVectors(V(0, 1, 0), n0).normalize();
    if (stand === 'log') side.set(0, 1, 0);
    side.addScaledVector(d, -side.dot(d)).normalize();
    const n = n0.multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
    return { p: p.addScaledVector(n, bark(0.3, t) * 0.93), n };
  };
  interface Shelf { p: Vector3; n: Vector3; size: number; i: number; old: boolean; tip: number }
  const shelves: Shelf[] = [];
  const span = stand === 'log' ? 0.17 : 0.21, base = { shelf: 0.36, tails: 0.21, hoof: 0.46, oyster: 0.3, ear: 0.17 }[kind] * lerp(0.85, 1.25, P.size);
  const order = s.pick('order', ['scatter', 'spiral', 'file', 'scatter'] as const);
  for (let i = 0; i < n; i++) {
    const row = (i + 0.5) / n;
    const t = stand === 'log' ? 0.5 + span * 1.1 * s.s('t', i) : 0.36 + span * (row * 2 - 1) + 0.02 * s.s('t', i);
    // Scattered over the wood, winding round it, or in one file up its flank.
    const a = stand !== 'log' && order === 'spiral' ? 1.05 * Math.sin(row * TAU * 0.9 + sway * 3) : stand !== 'log' && order === 'file' ? 0.5 * sway + 0.14 * s.s('a', i) : stand === 'log' ? lerp(-0.25, 1.15, s.u('a', i)) : (kind === 'hoof' ? 0.35 : 0.68) * s.s('a', i);
    const q = seat(t, a);
    // Shelves grow level, whatever the wood does.
    const out = q.n.clone().setY(q.n.y * 0.25).normalize();
    shelves.push({ p: q.p, n: out, size: base * s.range('size', 0.55, 1.12, i), i, old: s.chance('old', 0.14, i), tip: s.range('tip', -0.12, 0.22, i) });
  }
  const zones = s.range('zones', 4, 11), thickK = { shelf: 0.2, tails: 0.075, hoof: 0.5, oyster: 0.13, ear: 0.13 }[kind], wavy = s.range('wavy', 0.03, 0.12) * (kind === 'hoof' ? 0.3 : kind === 'oyster' ? 1.6 : 1);

  function* shelf(w: Weave, q: Shelf, pose: number, wood: ReturnType<typeof woodOf>): Slices<void> {
    const X = new Vector3().crossVectors(V(0, 1, 0), q.n).normalize(), Y = V(0, 1, 0).addScaledVector(q.n, q.tip).normalize(), Z = new Vector3().crossVectors(X, Y).negate();
    if (Z.dot(q.n) < 0) Z.negate();
    const R = q.size, k = q.i * 2.7, fan = kind === 'oyster' ? 1.25 : 1.62, swell = 1 + 0.012 * pose;
    // Seen from above a shelf is an oval grown forward from the wood, widest well in front of it: its margin comes round and
    // back to the bark in one curve, with no corner at either horn. `far` is where the middle of the oval stands. A hoof is
    // never broader than the trunk that carries it: its ends would hang in the air.
    const [half, deep, far] = kind === 'oyster' ? [0.7, 0.55, 0.52] : kind === 'hoof' ? [stand === 'log' ? 0.8 : Math.min(0.8, 0.98 * r / R), 0.55, 0.47] : [0.88, 0.56, 0.5];
    const oval = (a: number) => { const x = Math.sin(a) / half, z = Math.cos(a) / deep, h = far / deep, q = x * x + z * z; return (z * h + Math.sqrt(Math.max(0, z * z * h * h + q * (1 - h * h)))) / q; };
    const radius = (a: number) => R * swell * oval(a) * (1 + wavy * 0.8 * Math.sin(a * 3.1 + k) + wavy * 0.35 * Math.sin(a * 6.7 - k));
    // Where it leaves the wood its flesh runs up the bark above, and down it below, in a fillet: nothing once away from it.
    const high = R * (kind === 'hoof' ? 0.17 : 0.14), near = R * (kind === 'hoof' ? 0.11 : 0.17);
    const foot = (p: Vector3) => high * Math.exp(-Math.max(0, wood(p)) / near) * (0.85 + 0.35 * wob(p.x / R * 2.2, p.z / R * 2.2, k));
    /** Its back goes into the wood, however the wood leans or turns away: an open back is the edge of a cut sheet. `z` is how far forward the place is. */
    const heart = new Vector3(), home = (z: number, out: Vector3, much = 1) => {
      const back = (1 - ease(0, 0.4 * R, z)) * much, gap = back > 0 ? wood(out, heart) + 0.05 * R : 0;
      return gap > 0 ? out.addScaledVector(heart.sub(out).normalize(), gap * back) : out;
    };
    const bare = (a: number, v: number, out: Vector3) => {
      const d = radius(a) * v, dome = kind === 'hoof' ? 0.62 * Math.sqrt(Math.max(0, 1 - v * v * 0.93)) : kind === 'ear' ? 0.42 * v * v : (kind === 'oyster' ? 0.1 : 0.17) * (1 - v * v);
      // Long shallow waves: a rim that goes up and down in short ones is folded paper.
      const curl = wavy * v ** 3 * (Math.sin(a * 2.3 + k + 1) + 0.4 * Math.sin(a * 5.3 - k));
      // It wraps the wood it grows from: the horns bend back with the trunk.
      const x = Math.min(Math.abs(Math.sin(a) * d), r * 0.94), sag = stand === 'log' ? 0 : (r - Math.sqrt(r * r - x * x)) * ease(0.5, 1.5, Math.abs(a));
      out.copy(q.p).addScaledVector(Z, -sag);
      out.addScaledVector(X, Math.sin(a) * d).addScaledVector(Z, Math.cos(a) * d).addScaledVector(Y, R * (dome + curl + 0.012 * Math.sin(v * zones * TAU) * (kind === 'hoof' ? 1.4 : 1)) - 0.03 * R * pose * v);
      return home(Math.cos(a) * d, out);
    };
    const top = (a: number, v: number, out: Vector3) => { bare(a, v, out); return out.addScaledVector(Y, foot(out)); };
    const worn = q.old ? 0.62 : s.chance('eaten', 0.12, q.i) ? 0.42 : 0, dead = q.old ? 0.55 : 1;
    w.set({ colour: A, layer: kind === 'ear' ? 'skin' : 'velvet', repeat: R * (kind === 'ear' ? 0.9 : 0.62), grain: 0.9, gloss: kind === 'ear' ? 0.75 : kind === 'hoof' ? 0.4 : 0.2, fuzz: kind === 'hoof' || kind === 'oyster' ? 0.1 : 0.6, thick: Math.max(0.012, R * thickK * 0.25), worn, glow: 0, swell: 0, phase: k, sway: 0, breath: 0.6, shy: 0.7, pace: 0.45, bone: -1 });
    const cols = kind === 'tails' || kind === 'ear' ? 44 : 60, rows = kind === 'tails' || kind === 'ear' ? 34 : 84;
    w.grid(cols, rows, [R * 3, R], (u, v, out) => { top((u - 0.5) * 2 * fan, 0.02 + 0.98 * v, out); }, false, (ink, u, v) => {
      const a = (u - 0.5) * 2 * fan, f = v + 0.045 * wob(a * 4, v * 3, k) + 0.012 * wob(a * 17, v * 11, k), z = f * zones;
      const band = 0.5 - 0.5 * Math.cos(z * TAU), fine = 0.5 - 0.5 * Math.cos(z * TAU * 2 + 1);
      ink.colour.copy(A).lerp(B, ease(0.25, 0.8, band)).lerp(C, 0.6 * ease(0.55, 0.95, fine) + 0.35 * ease(0.35, 0, v)).lerp(edge, ease(0.91, 0.98, v)).multiplyScalar(dead * lerp(0.6, 1, ease(0, 0.2, v)));
      if (kind === 'hoof') ink.gloss = 0.2 + 0.6 * ease(0.5, 0.8, band);
      // Alternate zones are silk and felt.
      else if (kind !== 'ear') { ink.gloss = 0.1 + 0.38 * band; ink.fuzz = 0.75 * (1 - band); }
      ink.thick *= lerp(2, 0.5, v);
    });
    yield;
    // The rounded living edge and the underside, back to the wood.
    const T0 = R * thickK, gills = kind === 'oyster', G = 64;
    w.set({ colour: under, layer: gills ? 'paper' : 'wax', repeat: R * 0.3, grain: 0.5, gloss: 0.25, fuzz: 0.2, thick: 0.012 });
    const p0 = new Vector3();
    w.grid(gills ? G * 4 : cols, 18, [R * 3, R], (u, v, out) => {
      const a = (u - 0.5) * 2 * fan, d = v < 0.22 ? 1 : 1 - (v - 0.22) / 0.78 * 0.985, T = T0 * (1 - 0.5 * ease(0.55, 1, Math.abs(u * 2 - 1)));
      bare(a, d, p0);
      const under0 = v < 0.22 ? T * 0.5 * (1 - Math.cos(v / 0.22 * Math.PI)) * 0.4 : T * (0.4 + 0.6 * ease(0, 0.7, 1 - d)) ;
      const bulge = v < 0.22 ? Math.sin(v / 0.22 * Math.PI) * T * 0.35 : 0;
      const gill = gills && v > 0.2 ? (Math.abs(((u * G) % 1) - 0.5) * 2) * 0.05 * R * Math.sin(Math.PI * clamp01(1 - d + 0.06)) ** 0.4 : 0;
      out.copy(p0).addScaledVector(Y, -under0 - gill).addScaledVector(X, Math.sin(a) * bulge).addScaledVector(Z, Math.cos(a) * bulge);
      // At the rim it is still the skin of the top.
      out.addScaledVector(Y, foot(out) * lerp(1, -0.9, ease(0, 0.3, v)));
      home(Math.cos(a) * radius(a) * d, out, ease(0, 0.12, v));
    }, false, (ink, u, v) => {
      ink.colour.copy(edge).lerp(under, ease(0.1, 0.35, v));
      // A hoof keeps the zones of its years down the side.
      if (kind === 'hoof' && v < 0.24) ink.colour.lerp(B, 0.75 * ease(0.03, 0.06, v) * ease(0.17, 0.12, v)).lerp(A, 0.5 * ease(0.08, 0.1, v) * ease(0.15, 0.12, v));
      ink.colour.multiplyScalar(dead);
      if (!gills && v > 0.25) { ink.layer = 'stone'; ink.repeat = R * 0.5; ink.grain = 0.75; }
      void u;
    });
    yield;
    // Drops of amber pressed out at the edge.
    if (!q.old && (kind === 'shelf' || kind === 'hoof') && s.chance('weep', 0.75, q.i)) for (let i = 0, m = s.int('drops', 4, 13, q.i); i < m; i++) {
      const a = fan * 0.85 * s.s('da', i + q.i * 20);
      top(a, s.range('dv', 0.9, 0.985, i + q.i * 20), p0);
      dew(w, p0, Y.clone().addScaledVector(Z, 0.6).normalize(), R * s.range('dr', 0.012, 0.036, i + q.i * 20), oklch(0.72, 0.17, 58), 9);
    }
    for (let i = 0; i < (kind === 'hoof' ? 26 : kind === 'shelf' ? 10 : 4); i++) {
      const id = q.i * 40 + i; top(1.2 * s.s('sa', id), 0.75, p0);
      spore(w, p0.clone().addScaledVector(Y, -T0 - 0.01), V(0.45 + 0.4 * s.s('sx', id), -0.25 + 0.35 * s.s('sy', id), 0.35 + 0.3 * s.s('sz', id)), 0.0028, s.u('sp', id), edge.clone().lerp(new Color(1, 0.95, 0.85), 0.4), 0.12);
    }
  }

  const focal = shelves.reduce((a, b) => (b.size + b.p.z > a.size + a.p.z && !b.old ? b : a));
  return {
    *draw(w, pose) {
      w.framed = false;
      w.set({ colour: s.pick('wood', [oklch(0.52, 0.035, 60), oklch(0.46, 0.05, 45), oklch(0.68, 0.015, 85), oklch(0.42, 0.035, 70)]), layer: 'bark', repeat: 0.6, grain: 1.1, gloss: 0.15, fuzz: 0, thick: 0.2, breath: 0, shy: 0, sway: 0, worn: 0, glow: 0 });
      if (stand === 'log') log(w, spine, r, 3, { rows: 110, radial: 60 });
      else w.tube(spine, () => r, { rows: 120, radial: 60, lump: (u, t) => bark(u, t) / r - 1 });
      w.framed = true;
      yield;
      const wood = woodOf(w);
      for (const q of shelves) { yield* shelf(w, q, pose, wood); w.tally++; }
    },
    skin: A, inner: edge,
    place: s.pick('place', ['birch', 'glade', 'rain', 'overcast', 'birch', 'dawn'] as const),
    focus: focal.p.clone().addScaledVector(focal.n, focal.size * 0.8),
    view: V(0.45 * s.s('viewX'), kind === 'oyster' ? s.range('view', -0.02, 0.15) : s.range('view', 0.24, 0.55), 1),
  };
};
