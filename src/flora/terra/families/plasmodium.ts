import { plasmodiumCount } from '../../../genome/landCounts';
import { Color, Vector3 } from 'three/webgpu';
import { oklch } from '../../../creature/palette';
import { clamp01, ease, lerp, log, logSkin, stone, stoneSkin, TAU, V, wob } from '../props';
import { born, woven, type Body } from '../born';
import type { Builder } from '../specimen';
import { along } from '../../shapes';
import { UP, type Weave } from '../weave';

/**
 * Plasmodia: a slime mould on the move. Veins fork from a trunk towards a thick lobed front, all
 * on the skin of what it crawls over (a log, a stone, a bed of leaves); a swell runs along every
 * vein, the pulse that carries it. Behind it, where it starved, it turned into stalked cases.
 */
const LIVERIES = [
  { flesh: [0.83, 0.17, 95], deep: [0.68, 0.17, 72], case: [0.5, 0.1, 285], stalk: [0.3, 0.06, 40] },
  { flesh: [0.7, 0.19, 38], deep: [0.52, 0.19, 28], case: [0.55, 0.12, 200], stalk: [0.78, 0.1, 90] },
  { flesh: [0.93, 0.03, 100], deep: [0.8, 0.06, 85], case: [0.42, 0.1, 330], stalk: [0.85, 0.03, 90] },
  { flesh: [0.7, 0.17, 355], deep: [0.52, 0.19, 5], case: [0.6, 0.1, 150], stalk: [0.35, 0.08, 20] },
  { flesh: [0.8, 0.14, 135], deep: [0.6, 0.15, 145], case: [0.5, 0.16, 45], stalk: [0.3, 0.05, 60] },
  { flesh: [0.62, 0.13, 255], deep: [0.42, 0.14, 270], case: [0.78, 0.11, 80], stalk: [0.25, 0.04, 280] },
] as const;

export const plasmodium: Builder = (s) => {
  const P = s.genome.plan, L = s.livery(LIVERIES), hue = 10 * s.s('hue');
  const c = (k: readonly number[]) => oklch(k[0], k[1], k[2] + hue);
  const flesh = c(L.flesh), deep = c(L.deep), shell = c(L.case), stalk = c(L.stalk);
  const seat = s.pick('seat', ['log', 'stone', 'log', 'stump', 'stone'] as const);
  const cases = s.pick('cases', ['pearls', 'goblets', 'plumes', 'pearls', 'eggs'] as const);
  const tilt = 0.22 * s.s('tilt'), radius = s.range('girth', 0.26, 0.4);
  const spine = [V(-1.7, radius * 0.62 - tilt * 1.6, -0.1), V(-0.55, radius * 0.66 - tilt * 0.5, 0.04), V(0.5, radius * 0.66 + tilt * 0.5, 0), V(1.7, radius * 0.62 + tilt * 1.6, -0.16)];
  const dome = V(s.range('sx', 0.62, 0.85), s.range('sy', 0.42, 0.72), s.range('sz', 0.55, 0.75));
  const stumpR = 0.52, stumpH = s.range('sh', 0.5, 0.85);

  const rockSalt = s.u('rockShape') * 9, rock = stoneSkin(rockSalt), bark = logSkin(radius, 4);
  /** The skin of the seat: (x, y) in units along and up over it, to a point and its normal. */
  const skin = (x: number, y: number, p: Vector3, n: Vector3) => {
    if (seat === 'log') {
      along(spine, 0.5 + x / 3.4, p);
      const a = -0.55 + y / radius; // from the front face, over the top
      n.set(0, Math.cos(-1.05 + a * 1), 0);
      const th = 1.15 - a;
      n.set(0, Math.cos(th), Math.sin(th));
      p.addScaledVector(n, bark((1 - th / TAU) % 1, 0.5 + x / 3.4));
    } else if (seat === 'stump') {
      const a = x / stumpR + Math.PI / 2;
      const wall = Math.min(y, stumpH), over = Math.max(0, y - stumpH);
      n.set(Math.cos(a), over > 0 ? 6 * over : 0, Math.sin(a)).normalize();
      p.set(Math.cos(a) * (stumpR * 1.03 - over), wall + 0.012, Math.sin(a) * (stumpR * 1.03 - over));
    } else {
      const lat = y / dome.y * 0.85, a = Math.PI / 2 - x / dome.x / Math.max(0.35, Math.cos(Math.min(lat, 1.2)));
      n.set(Math.cos(a) * Math.cos(lat), Math.sin(lat), Math.sin(a) * Math.cos(lat));
      p.copy(n).multiplyScalar(rock(n)).multiply(dome);
      n.divide(dome).normalize();
    }
  };

  // The net, grown on the flat skin and then laid over the seat.
  interface Vein { points: [number, number][]; r0: number; r1: number; far: number }
  const veins: Vein[] = [], tips: { x: number; y: number; r: number; far: number; dir: number }[] = [];
  const height = seat === 'log' ? radius * 1.9 : seat === 'stump' ? stumpH : dome.y * 1.5;
  const start: [number, number] = [0.55 * s.s('startX'), height * (s.chance('fromTop', 0.6) ? 0.92 : 0.1)];
  const aim = start[1] > height / 2 ? -Math.PI / 2 : Math.PI / 2, fan = s.range('fan', 0.75, 1.25), wander = s.range('wander', 0.15, 0.5);
  const grow = (x: number, y: number, dir: number, r: number, far: number, depth: number, id: number) => {
    const len = height * s.range('len', 0.17, 0.34, id) * (depth === 0 ? 0.8 : 1), points: [number, number][] = [[x, y]];
    let a = dir;
    for (let k = 1; k <= 5; k++) {
      a += wander * s.s('bend', id * 7 + k) + (aim - a) * 0.08;
      x += Math.cos(a) * len / 5 * 1.35; y += Math.sin(a) * len / 5;
      points.push([x, y]);
    }
    const next = r * 0.7;
    veins.push({ points, r0: r, r1: next, far });
    const out = y < height * -0.05 || y > height * 1.05 || Math.abs(x) > (seat === 'log' ? 1.15 : seat === 'stump' ? 1.1 : 0.75);
    if (depth >= 5 || out) { tips.push({ x, y, r: next, far: far + len, dir: a }); return; }
    const split = 0.42 * fan * s.range('split', 0.6, 1.35, id);
    grow(x, y, a - split, next, far + len, depth + 1, id * 2 + 1);
    grow(x, y, a + split * s.range('split2', 0.7, 1.2, id), next, far + len, depth + 1, id * 2 + 2);
    if (depth < 3 && s.chance('three', 0.4, id)) grow(x, y, a + 0.1 * s.s('mid', id), next * 0.8, far + len, depth + 2, id * 2 + 300);
  };
  const trunks = s.int('trunks', 1, 3);
  for (let i = 0; i < trunks; i++) grow(start[0] + (i - (trunks - 1) / 2) * 0.24, start[1], aim + (i - (trunks - 1) / 2) * 0.55, s.range('vein', 0.018, 0.032) * lerp(0.85, 1.25, P.size), 0, 0, i * 977 + 1);

  // How far the front has come in each direction from the start: a soft envelope of the tips.
  const ahead = (a: number) => {
    let sum = 0, weight = 1e-6;
    for (const t of tips) {
      const dx = t.x - start[0], dy = t.y - start[1], d = Math.hypot(dx, dy);
      let off = Math.atan2(dy, dx) - a;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      const k = Math.exp(-((off / 0.13) ** 2)) * d ** 3;
      sum += k * d; weight += k;
    }
    return sum / weight;
  };

  return {
    *draw(w: Weave, pose) {
      w.framed = false;
      w.set({ breath: 0, shy: 0, sway: 0, worn: 0, glow: 0, fuzz: 0.05 });
      if (seat === 'log') { w.set({ colour: oklch(0.34, 0.045, 55), layer: 'bark', repeat: 0.55, grain: 1.1, gloss: 0.35, thick: 0.2 }); log(w, spine, radius, 4, { rows: 110, radial: 64 }); }
      else if (seat === 'stump') {
        w.set({ colour: oklch(0.4, 0.05, 60), layer: 'bark', repeat: 0.5, grain: 1.1, gloss: 0.3, thick: 0.2 });
        w.turn(V(0, 0, 0), UP, [[stumpR * 1.2, -0.05], [stumpR * 1.02, 0.1], [stumpR, stumpH * 0.6], [stumpR * 0.99, stumpH], [stumpR * 0.9, stumpH + 0.012], [0.001, stumpH - 0.01]], { rows: 60, radial: 90, lump: (u, v) => 0.022 * Math.abs(Math.sin(u * TAU * 11 + Math.sin(v * 7))) - 0.02, dye: (ink, u, v) => { if (v > 0.78) ink.colour.lerp(oklch(0.55, 0.06, 70), 0.6 + 0.3 * Math.sin((1 - v) * 260 + wob(u * TAU, v, 2))); } });
      } else { w.set({ colour: s.pick('rock', [oklch(0.6, 0.015, 250), oklch(0.62, 0.035, 60), oklch(0.52, 0.02, 120)]), layer: 'stone', repeat: 0.6, grain: 0.9, gloss: 0.25, thick: 0.3 }); stone(w, V(0, 0, 0), dome, rockSalt, 60); }
      w.framed = true;
      const ground: Body = [0, w.count];

      // Veins: half sunk, swollen in turn by the pulse.
      const p = new Vector3(), n = new Vector3();
      const surge = s.range('surge', 0.12, 0.26);
      w.set({ colour: flesh, layer: 'skin', repeat: 0.18, grain: 0.35, gloss: 0.92, fuzz: 0, thick: 0.02, breath: 0.3, shy: 0.7, pace: 0.9 });
      // Each opens out of the end of the one before it, so a fork is one skin.
      const ends = new Map<string, Body>(), key = ([x, y]: readonly number[]) => `${x.toFixed(5)} ${y.toFixed(5)}`;
      const forks = new Set(veins.map((v) => key(v.points[0])));
      for (const vein of veins) {
        if (w.due()) yield;
        const splits = forks.has(key(vein.points[vein.points.length - 1])), first = vein.far === 0;
        const pts = vein.points.map(([x, y]) => { skin(x, y, p, n); return p.clone().addScaledVector(n, 0.004); });
        skin(vein.points[2][0], vein.points[2][1], p, n);
        const up = n.clone();
        w.tube(pts, (t) => lerp(vein.r0, vein.r1, t) * (splits ? 1 + 0.5 * ease(0.55, 1, t) : 1) * (first ? Math.sqrt(clamp01(t * 7 + 0.002)) : 1) * (1 - 0.22 * pose) * (1 + 0.14 * Math.sin(t * 9 + vein.far * 30)), {
          rows: 18, radial: 10, up, flat: 0.8,
          dye: (ink, u, v) => { ink.along = (vein.far + v * 0.2) * 9; ink.swell = lerp(vein.r0, vein.r1, v) * surge; ink.colour.lerp(deep, 0.6 * (0.5 - 0.5 * Math.cos(u * TAU))); },
        });
        const before = ends.get(key(vein.points[0]));
        if (before) born(w, before, { ring: true, reach: vein.r0 * 1.8, blush: 1.5 });
        ends.set(key(vein.points[vein.points.length - 1]), woven(w));
      }
      // The sheet behind the front: whole at the lip, dissolving into the net it leaves.
      const q0 = new Vector3(), n0 = new Vector3(), open = 1.15 * fan + 0.2 * (trunks - 1);
      w.set({ colour: flesh, layer: 'vein', repeat: 0.3, grain: 0.95, gloss: 0.74, fuzz: 0, thick: 0.006, breath: 0.3, shy: 0.7 });
      w.grid(120, 16, [1.6, 0.4], (u, v, out) => {
        const a = aim + (u - 0.5) * 2 * open, R = ahead(a) * (1 + 0.05 * Math.sin(a * 23 + rockSalt) + 0.03 * Math.sin(a * 51)) + 0.02, r = R * lerp(0.42, 1.04 - 0.03 * pose, v);
        const y = Math.min(height * 1.08, Math.max(-height * 0.04, start[1] + Math.sin(a) * r));
        skin(start[0] + Math.cos(a) * r, y, q0, n0);
        out.copy(q0).addScaledVector(n0, 0.003 + 0.012 * Math.sin(Math.PI * clamp01(v * 0.98)) ** 0.5 * ease(0.3, 0.9, v) + 0.004 * wob(a * 14, r * 30, 5) * v);
      }, false, (ink, u, v) => {
        ink.worn = lerp(1.35, 0, ease(0, 0.72, v)) + 0.9 * ease(0.08, 0, Math.min(u, 1 - u));
        ink.colour.lerp(deep, 0.55 * ease(0.9, 0.3, v) + 0.4 * ease(0.1, 0.6, wob(u * 60, v * 9, 4))); ink.thick = lerp(0.006, 0.02, v);
        ink.along = v * 5; ink.swell = 0.004 * v * (1 - v) * 4;
      });
      // The front: thick wet lobes, joined, with a paler advancing lip.
      for (let i = 0; i < tips.length; i++) {
        if (w.due()) yield;
        const tip = tips[i], R = tip.r * s.range('lobe', 1.7, 3.1, i) * (1 - 0.12 * pose), salt = i * 3.1;
        skin(tip.x + Math.cos(tip.dir) * R * 0.5, tip.y + Math.sin(tip.dir) * R * 0.5, p, n);
        const cx = tip.x + Math.cos(tip.dir) * R * 0.5, cy = tip.y + Math.sin(tip.dir) * R * 0.5, q = new Vector3(), m = new Vector3();
        w.set({ colour: flesh, gloss: 0.82, thick: 0.02, repeat: 0.2, layer: 'skin', grain: 0.8 });
        w.grid(30, 9, [TAU * R, R], (u, v, out) => {
          const a = u * TAU, ahead = Math.max(0, Math.cos(a - tip.dir)), edge = R * (1 + 0.24 * ahead + 0.16 * Math.sin(a * 5 + salt) + 0.09 * Math.sin(a * 9 - salt));
          const d = edge * v;
          skin(cx + Math.cos(a) * d * 1.1, cy + Math.sin(a) * d, q, m);
          out.copy(q).addScaledVector(m, (1 - v ** 3.2) * tip.r * (0.9 + 0.75 * ahead * v + 0.2 * wob(Math.cos(a) * v * 5, Math.sin(a) * v * 5, salt)) - 0.002);
        }, true, (ink, _u, v) => { ink.colour.lerp(deep, 0.65 * ease(0.75, 0.1, v)); ink.along = (tip.far + v * 0.1) * 9; ink.swell = tip.r * 0.22 * (1 - v); ink.thick = 0.03 - 0.02 * v; });
      }

      // What it left behind: stalked cases, some broken and smoking.
      const count = plasmodiumCount(s), cx = 0.6 * s.s('crowdX'), cy = height * s.range('crowdY', 0.72, 1.02);
      for (let i = 0; i < count; i++) {
        if (w.due()) yield;
        const a = i * 2.4, r = 0.036 * Math.sqrt(i) * s.range('crowd', 0.9, 1.5);
        skin(cx + Math.cos(a) * r * 1.5, cy + Math.sin(a) * r, p, n);
        const dir = n.clone().add(V(0.22 * s.s('cx', i), 0.75, 0.22 * s.s('cz', i))).normalize();
        const h = s.range('caseH', 0.05, 0.19, i) * lerp(0.8, 1.5, P.tall), R = s.range('caseR', 0.02, 0.034, i) * lerp(0.9, 1.25, P.flare), top = p.clone().addScaledVector(dir, h);
        const broken = s.chance('broken', 0.22, i);
        w.tally++;
        w.set({ colour: stalk, glow: 0, layer: 'paper', repeat: 0.07, grain: 0.6, gloss: 0.6, fuzz: 0, thick: 0.006, sway: 0, breath: 0.2, shy: 0.4, swell: 0, phase: i * 0.7, pace: 1 });
        w.tube([p.clone().addScaledVector(n, -0.004), p.clone().lerp(top, 0.5).add(V(0.008 * s.s('kink', i), 0, 0.008)), top], (t) => 0.0052 * (1.7 - t), { rows: 9, radial: 9, dye: (ink, _u, v) => { ink.sway = 0.006 * v; } });
        born(w, ground, { wide: 1.9, reach: 0.02, stain: 0.6 });
        const foot = woven(w);
        w.set({ colour: shell.clone().multiplyScalar(s.range('caseC', 0.7, 1.2, i)), layer: 'skin', repeat: 0.05, grain: 0.35, gloss: 0.9, glow: -0.85, thick: 0.008, sway: 0.006 });
        if (cases === 'plumes') w.tube([top, top.clone().addScaledVector(dir, 0.1).add(V(0.01, 0, 0)), top.clone().addScaledVector(dir, 0.21).add(V(0.03 * s.s('plume', i), -0.01, 0.02))], (t) => 0.021 * Math.sin(Math.PI * clamp01(0.12 + 0.83 * t)) ** 0.6, { rows: 16, radial: 10, lump: (u, t) => 0.12 * wob(u * 12, t * 24, i) , dye: (ink) => { ink.glow = 0; ink.fuzz = 0.9; ink.gloss = 0.1; ink.layer = 'velvet'; } });
        else if (cases === 'goblets' || broken) w.turn(top.clone().addScaledVector(dir, -R * 0.4), dir, [[0.002, 0], [R * 0.8, R * 0.35], [R, R * 1.2], [R * 1.12, R * 1.9], [R * 0.98, R * 1.85], [R * 0.85, R * 1.1], [0.002, R * 0.6]], { rows: 14, radial: 14, lump: (u, v) => (v > 0.4 && v < 0.62 ? 0.14 * Math.sin(u * TAU * 6 + i) : 0), dye: (ink, _u, v) => { if (v > 0.6) { ink.colour.lerp(new Color(0.5, 0.36, 0.16), 0.8); ink.glow = 0; ink.gloss = 0.1; } } });
        else w.ball(top.clone().addScaledVector(dir, R * 0.7), R, { detail: 11, axis: dir, long: cases === 'eggs' ? 1.75 : 1 });
        born(w, foot, { ring: true, reach: R * 0.5, blush: 1.3 });
        // Spores: a thread of smoke from the open ones.
        if (cases === 'plumes' || cases === 'goblets' || broken) for (let k = 0; k < 7; k++) spore(w, top.clone().addScaledVector(dir, R * 1.4), V(0.45 * s.s('sx', i * 9 + k) + 0.3, 0.5 + 0.7 * s.u('sy', i * 9 + k), 0.4 * s.s('sz', i * 9 + k)), 0.0034, s.u('sp', i * 9 + k), stalk.clone().lerp(new Color(1, 0.9, 0.7), 0.5));
      }
    },
    skin: flesh, inner: deep,
    place: s.pick('place', ['rain', 'birch', 'cave', 'glade', 'dawn', 'night'] as const),
    carpet: seat === 'log' ? {} : { shoots: 9000 },
    roots: [],
    focus: (() => { const p = new Vector3(), n = new Vector3(); skin(start[0] * 0.6, height * 0.5, p, n); return p; })(),
    view: V(0.22 * s.s('viewX'), s.range('view', 0.14, 0.5), 1),
  };
};

/** One spore: it leaves `from` and fades out at `from + path` (living.ts reads the drift). */
export function spore(w: Weave, from: Vector3, path: Vector3, r: number, phase: number, colour: Color, wander = 0.09, pace = 1) {
  const framed = w.framed;
  w.framed = false;
  w.set({ colour, layer: 'wax', grain: 0, gloss: 0.2, glow: 0.25, fuzz: 0.4, thick: r, bone: -2, sway: wander, phase, pace, breath: 0, shy: 0, swell: 0, worn: 0 });
  const first = w.count;
  w.ball(from, r, { detail: 3 });
  w.drift(first, from, from.clone().add(path));
  w.framed = framed;
  w.set({ bone: -1, glow: 0, sway: 0 });
}
void UP;
