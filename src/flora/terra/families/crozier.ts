import { crozierCount } from '../../../genome/landCounts';
import { Color, Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { blade, clamp01, dew, ease, lerp, TAU, V, wob } from '../props';
import { born, spot as perch, woven } from '../born';
import type { Builder } from '../specimen';
import { UP, type Weave } from '../weave';
import type { Slices } from '../../../slices';

/**
 * Circinata: ferns that uncoil. The rachis is a curve of given curvature, straight at the foot
 * and wound at the tip, so a frond can stand at any hour of its opening: a fist, a crook, an
 * arch. Leaflets repeat the gesture, each a small crook of its own until it flattens.
 */
interface Frond { root: Vector3; heading: number; length: number; open: number; lean: number; thick: number; hand: number; dead: boolean; arch: number; salt: number; coil: number }

const LIVERIES = [
  // rachis, leaflet, leaflet edge, scale, inner
  { stem: [0.5, 0.1, 128], leaf: [0.62, 0.17, 132], edge: [0.42, 0.14, 15], scale: [0.5, 0.11, 48], vein: 0.45 },
  { stem: [0.38, 0.12, 12], leaf: [0.52, 0.17, 18], edge: [0.72, 0.15, 95], scale: [0.86, 0.025, 85], vein: 0.5 },
  { stem: [0.34, 0.04, 60], leaf: [0.68, 0.15, 112], edge: [0.6, 0.16, 60], scale: [0.27, 0.05, 40], vein: 0.4 },
  { stem: [0.56, 0.1, 100], leaf: [0.58, 0.11, 190], edge: [0.45, 0.13, 300], scale: [0.72, 0.09, 65], vein: 0.55 },
  { stem: [0.66, 0.09, 110], leaf: [0.78, 0.13, 115], edge: [0.62, 0.17, 42], scale: [0.44, 0.13, 38], vein: 0.3 },
  { stem: [0.44, 0.13, 350], leaf: [0.44, 0.12, 335], edge: [0.74, 0.13, 350], scale: [0.62, 0.05, 30], vein: 0.6 },
] as const;

export const crozier: Builder = (s) => {
  const P = s.genome.plan;
  const livery = s.livery(LIVERIES), hue = 14 * s.s('hue');
  const c = (k: readonly [number, number, number] | readonly number[], l = 0) => oklch(clamp01(k[0] + l), k[1], k[2] + hue);
  const stem = c(livery.stem), leaf = c(livery.leaf), edge = c(livery.edge), scale = c(livery.scale);
  const { habit, pup, crew, dead } = crozierCount(s);
  const woolly = s.u('wool') ** 1.5, broad = s.range('broad', 0.7, 1.5), pairs = s.int('pairs', 13, 24);
  const crowded = s.range('crowd', 0.75, 1.2);
  const fronds: Frond[] = [];
  const add = (i: number, x: number, z: number, length: number, open: number, more: Partial<Frond> = {}) => fronds.push({
    root: V(x, -0.03, z), heading: s.range('heading', -0.5, 0.5, i) + (s.chance('face', 0.5, i) ? Math.PI : 0), length, open,
    lean: s.range('lean', -0.12, 0.22, i), thick: length * s.range('thick', 0.02, 0.031, i) * (0.7 + 0.6 * P.size), hand: 1, dead: false, arch: s.range('arch', 0.1, 0.7, i), salt: i * 7.3 + s.u('salt') * 9,
    coil: s.range('coil', 0.75, 1.25, i), ...more,
  });
  const big = lerp(1.25, 1.9, P.tall);
  if (habit === 'fist') add(0, 0, 0, big, 0, { thick: big * 0.033, coil: 1.4 });
  else if (habit === 'crook') { add(0, 0, 0, big * 1.15, 0.35); if (pup) add(1, 0.2, -0.16, big * 0.55, 0.02); }
  else if (habit === 'arch') { add(0, -0.18, 0, big * 1.25, 0.86, { arch: 1.15, heading: 0.15 }); add(1, 0.12, 0.08, big * 0.7, 0.08, { coil: 0.9 }); }
  else if (habit === 'mother') {
    add(0, 0, -0.05, big * 1.05, 0.55, { arch: 0.8 });
    for (let i = 1; i < 4; i++) add(i, 0.17 * Math.cos(i * 2.3), 0.15 * Math.sin(i * 2.3) + 0.06, big * s.range('kid', 0.34, 0.6, i), 0);
  } else {
    for (let i = 0; i < crew; i++) {
      const a = (i / crew) * TAU + s.u('ring', i), r = 0.1 + 0.11 * s.u('ringR', i);
      add(i, Math.cos(a) * r, Math.sin(a) * r, big * s.range('size', 0.5, 1, i), s.u('open', i) ** 2 * 0.55, { heading: a > Math.PI ? a : a, lean: 0.1 + 0.16 * s.u('out', i) });
    }
  }
  if (dead) add(9, -0.12, -0.14, big * 0.85, 0.7, { dead: true, arch: 1.9, thick: big * 0.014 });

  /** The rachis at a pose: points, and the angle of its tangent from the vertical. */
  const wind = (f: Frond, pose: number, steps: number) => {
    const open = clamp01(f.open - 0.1 * pose), L = f.length;
    const coil = L * lerp(0.62, 0.07, open ** 0.8), start = 1 - coil / L;
    const R0 = lerp(0.115, 0.04, open) * f.coil * L * (1 - 0.06 * pose), R1 = 0.012 * L;
    const d = V(Math.cos(f.heading), 0, Math.sin(f.heading)), p = f.root.clone();
    const points: Vector3[] = [], tangents: Vector3[] = [], normals: Vector3[] = [];
    let angle = f.lean;
    const side = V(-d.z, 0, d.x);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = clamp01((t - start) / (1 - start));
      const k = t < start ? (f.arch * (t / Math.max(start, 0.01)) * 1.6) / (L * start) : 1 / lerp(R0, R1, x ** 0.85);
      const T = UP.clone().multiplyScalar(Math.cos(angle)).addScaledVector(d, Math.sin(angle));
      const N = UP.clone().multiplyScalar(Math.sin(angle)).addScaledVector(d, -Math.cos(angle));
      points.push(p.clone().addScaledVector(side, 0.05 * L * Math.sin(t * 2.5) * Math.sin(f.salt) + 0.02 * L * x * f.hand));
      tangents.push(T); normals.push(N);
      // Half the step before, half after: the coil stays round.
      const h = L / steps;
      angle += k * h;
      p.addScaledVector(UP, Math.cos(angle - k * h * 0.5) * h).addScaledVector(d, Math.sin(angle - k * h * 0.5) * h);
    }
    return { points, tangents, normals, side, start };
  };

  function* frond(w: Weave, f: Frond, pose: number, index: number): Slices<void> {
    const steps = 130, g = wind(f, pose, steps);
    const phase = index * 1.9;
    const brown = oklch(0.42, 0.07, 58);
    const body = f.dead ? brown : stem, blushing = f.dead ? brown.clone().multiplyScalar(0.6) : edge;
    const radius = (t: number) => f.thick * lerp(1.25, 0.3, t ** 0.8);
    w.set({ phase, sway: 0, breath: 0.6, shy: 1, pace: 1, layer: 'velvet', repeat: 0.3, grain: 0.7, gloss: 0.35, fuzz: 0.5, thick: f.thick, worn: 0, glow: 0, swell: 0, bone: -1 });
    w.tube(g.points, radius, {
      rows: steps, radial: 12, up: g.normals[0],
      dye: (ink, u, v) => {
        const groove = Math.max(0, Math.cos((u - 0.5) * TAU));
        ink.colour.copy(body).lerp(blushing, 0.55 * ease(0.15, 0.9, v) * (0.4 + 0.6 * groove)).multiplyScalar(lerp(0.35, 1, ease(0, 0.08, v)));
        ink.sway = 0.05 * v * v * f.open;
      },
    });
    const stalk = woven(w), rachis = w.nets.length - 3;
    const spot = (t: number) => {
      const i = Math.min(steps, Math.max(0, Math.round(t * steps)));
      return { p: g.points[i], T: g.tangents[i], N: g.normals[i], r: radius(t) };
    };

    // Leaflets, in pairs, from a third of the way up into the coil. Those the coil has let go are flat.
    const from = lerp(0.42, 0.24, f.open);
    for (let i = 0; i < pairs; i++) for (const side of [-1, 1]) {
      if (w.due()) yield;
      const x = (i + 0.25 * (side + 1) * 0.5) / pairs, t = from + (0.985 - from) * x ** 0.9;
      const { p, T, N, r } = spot(t);
      const ripe = f.dead ? 0.55 : clamp01(ease(g.start + 0.16, g.start - 0.34, t) * (0.35 + 0.75 * f.open) + 0.05 * s.s('ripe', i));
      const size = f.length * 0.21 * broad * (0.35 + 0.65 * Math.sin(Math.PI * clamp01(0.12 + 0.86 * x ** 0.8))) * lerp(0.52, 1.25, ripe);
      const out = g.side.clone().multiplyScalar(side);
      // Winds from flat to a small crook of about one turn and a half.
      const turns = lerp(1.55, 0.1, ripe) + 0.12 * pose;
      const spine: Vector3[] = [];
      const q = p.clone().addScaledVector(out, r * 0.75);
      let angle = lerp(0.5, 0.05, ripe) - 0.3;
      const steps1 = 13;
      for (let j = 0; j <= steps1; j++) {
        spine.push(q.clone());
        const v = j / steps1;
        // Out from the stem, forward to the tip, then back in: towards the middle of the coil.
        const dir = out.clone().multiplyScalar(Math.cos(angle)).addScaledVector(T, Math.sin(angle) * 0.75).addScaledVector(N, Math.sin(angle) * -0.5 - 0.12);
        q.addScaledVector(dir.normalize(), size / steps1);
        angle += (turns * TAU * (0.35 + 1.75 * v ** 1.6)) / steps1;
      }
      const wid = size * lerp(0.105, 0.2, ripe) * crowded, lobes = 5 + Math.floor(5 * broad);
      const pale = leaf.clone().lerp(edge, 0.25 + 0.55 * (1 - ripe) * s.range('blush', 0.4, 1, i));
      if (f.dead) pale.copy(brown).multiplyScalar(0.7 + 0.5 * s.u('deadTone', i));
      w.set({ phase: phase + x * 1.4, sway: 0.02 * ripe, breath: 0.75, shy: 1, layer: 'vein', repeat: size * 0.8, grain: 0.75, gloss: f.dead ? 0.15 : 0.5, fuzz: 0.25, thick: 0.008, worn: f.dead ? 0.6 : ripe > 0.5 && s.chance('eaten', 0.16, i * 2 + side) ? 0.5 : 0 });
      blade(w, spine, N.clone().multiplyScalar(-1).addScaledVector(T, 0.35), (v) => wid * Math.sin(Math.PI * clamp01(0.1 + 0.9 * v ** 0.85)) ** 0.65 * lerp(0.62, 1, ease(0, 0.22, v)), {
        columns: 8, rows: 26, cup: () => lerp(0.75, 0.2, ripe), ruffle: 0.16 * ripe, waves: 9, salt: i + side,
        // Pinnules: the margin cut into rounded lobes, deeper as it opens.
        margin: (e, v) => 1 - Math.abs(e) ** 2 * lerp(0.16, 0.42, ripe) * Math.abs(Math.cos(v * Math.PI * lobes)) ** 1.4,
        dye: (ink, u, v) => {
          const e = Math.abs(u * 2 - 1), rib = Math.exp(-((e * 7) ** 2)), fork = Math.max(0, 1 - Math.abs(((v * lobes + e * 0.5) % 1) - 0.5) * 9) * (0.25 + 0.5 * e);
          ink.colour.copy(pale).lerp(edge, 0.75 * ease(0.55, 1, e) + 0.25 * ease(0.6, 1, v)).multiplyScalar(1 - livery.vein * Math.max(rib, fork * 0.7));
          ink.thick = 0.006 + 0.02 * rib;
        },
      });
      born(w, stalk, { wide: 1.5, reach: wid * 1.1, blush: 3 });
      // A few drops caught in the crooks.
      if (!f.dead && s.chance('dew', 0.2, i * 2 + (side + 1) / 2 + index * 60)) { const crook = perch(w, 0.5, Math.floor(lerp(4, 11, s.u('dewAt', i))) / steps1, undefined, N.clone().negate()); w.set({ ...crook.moves }); dew(w, crook.at, crook.n, size * s.range('dewR', 0.03, 0.075, i), crook.skin); }
    }

    // Chaffy scales: overlapping, papery, pressed to the stem and thick on the back of the coil.
    const n = Math.round(lerp(150, 430, s.u('chaff')) * clamp01(f.length));
    for (let i = 0; i < n; i++) {
      if (w.due()) yield;
      const t = 0.02 + 0.93 * ((i + s.u('scaleT', i)) / n) ** 1.05;
      const { p, T, N, r } = spot(t);
      const a = lerp(0.25, 0.75, s.u('scaleA', i)) * TAU - Math.PI, dir = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(g.side, Math.sin(a));
      const L = f.thick * s.range('scaleL', 1.2, 3.1, i), loose = 0.25 + 0.65 * s.u('scaleO', i) ** 2;
      const base = p.clone().addScaledVector(dir, r * 0.95);
      // Chaff dries as it likes: each scale leans to a side and turns its point over a little.
      const aside = new Vector3().crossVectors(T, dir), lean = s.s('scaleLean', i), curl = s.s('scaleCurl', i);
      const e1 = base.clone().addScaledVector(T, L * 0.5).addScaledVector(dir, L * 0.22 * loose).addScaledVector(aside, L * 0.1 * lean), e2 = base.clone().addScaledVector(T, L * 0.95).addScaledVector(dir, L * (loose * 0.75 + 0.16 * curl) + 0.002).addScaledVector(aside, L * (0.3 * lean + 0.12 * curl));
      const tone = scale.clone().multiplyScalar(s.range('scaleC', 0.6, 1.25, i));
      w.set({ phase, sway: 0, breath: 0.6, layer: 'paper', repeat: 0.08, grain: 0.8, gloss: 0.42, fuzz: 0.1, thick: 0.003, worn: 0 });
      blade(w, [base, e1, e2], dir, (v) => L * 0.2 * (0.5 + 1.9 * v) * (1 - v) ** 1.15, { columns: 2, rows: 4, cup: () => -0.5, dye: (ink, u, v) => { ink.colour.copy(tone).lerp(scale, v).multiplyScalar(1 + 0.3 * Math.abs(u - 0.5)); } });
      born(w, stalk, { wide: 1.2, reach: L * 0.16, blush: 1.6, stain: 0.7 });
    }
    // Wool.
    const hairs = Math.round(420 * woolly);
    w.set({ colour: scale.clone().lerp(new Color(1, 1, 1), 0.55), layer: 'wax', grain: 0, gloss: 0.3, thick: 0.002, fuzz: 0.6 });
    for (let i = 0; i < hairs; i++) {
      const t = 0.1 + 0.88 * s.u('woolT', i), { p, T, N, r } = spot(t);
      const a = s.u('woolA', i) * TAU, dir = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(g.side, Math.sin(a));
      // Wool goes with the stalk it stands on.
      w.set({ ...perch(w, 0.5, t, rachis).moves });
      w.hair(p.clone().addScaledVector(dir, r * 0.9), dir.clone().addScaledVector(T, 0.8 * s.s('woolD', i)), f.thick * s.range('woolL', 0.5, 1.3, i), 0.0011, T.clone().multiplyScalar(f.thick * 0.6 * s.s('woolB', i)));
    }
  }

  const hero = fronds.reduce((a, b) => (b.length * (b.dead ? 0 : 1) > a.length * (a.dead ? 0 : 1) ? b : a));
  const eye = wind(hero, 0, 60);
  void wob;
  return {
    *draw(w, pose) { for (const [i, f] of fronds.entries()) { yield* frond(w, f, pose, i); w.tally++; } },
    skin: leaf, inner: edge, place: s.pick('place', ['glade', 'rain', 'birch', 'dawn', 'overcast', 'rain'] as const),
    open: 0.16,
    roots: fronds.map((f) => ({ at: f.root.clone().setY(0), radius: f.thick * 1.3 })),
    focus: eye.points[Math.round(60 * Math.max(eye.start + 0.1, 0.55))].clone(),
    view: V(0.3, s.range('view', 0.06, 0.3), 1),
  };
};
