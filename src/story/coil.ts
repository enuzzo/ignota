import { clamp, mix, smooth, still, TAU, type Pen } from './flat';

/** Raup's three numbers: how much a shell grows with each turn, how open it stays, how high it climbs. */
export interface Coil { W: number; D: number; T: number }
/** One ring of a shell: where it stands in the growth, its middle, and its points as x, y and whether they face us. */
export interface Ring { born: number; x: number; y: number; points: number[] }

const turnsOf = (c: Coil) => clamp(Math.log(16) / Math.log(c.W), 2.1, 7);
/** One that climbs is looked at from the side. */
const leanOf = (c: Coil) => smooth(0.2, 1.8, c.T) * Math.PI / 2;

/**
 * The rings of a shell, oldest first, in radii of the circle they fill. The page draws these by itself while the engine is on its
 * way, or if it never comes; the engine's own (matter.ts, `wire`) take their place when it is there.
 */
export function raup(c: Coil, count: number, yaw = 0): Ring[] {
  const turns = turnsOf(c), lean = leanOf(c), cl = Math.cos(lean), sl = Math.sin(lean), cy = Math.cos(yaw), sy = Math.sin(yaw);
  let l = 9, r = -9, t = 9, b = -9;
  const see = (x: number, y: number, z: number): [number, number, number] => {
    const up = y * cl - z * sl, deep = y * sl + z * cl;
    return [x * cy + deep * sy, up, deep * cy - x * sy];
  };
  const rings = Array.from({ length: count + 1 }, (_v, i) => {
    const born = i / count, th = (born - 1) * turns * TAU, s = c.W ** (th / TAU), a = Math.PI / 2 - th;
    const ax = Math.cos(a), ay = Math.sin(a), far = s * (1 + c.D) / 2, wide = s * (1 - c.D) / 2, high = c.T * (1 - s) * (1 + c.D) / 2;
    const points: number[] = [], [x, y] = see(ax * far, ay * far, high);
    for (let j = 0; j <= 20; j++) {
      const f = j / 20 * TAU, out = Math.cos(f), side = Math.sin(f);
      const [px, py] = see(ax * (far + out * wide), ay * (far + out * wide), high + side * wide), facing = see(ax * out, ay * out, side)[2];
      l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py);
      points.push(px, py, facing > 0 ? 1 : 0);
    }
    return { born, x, y, points };
  });
  const k = 1.02 / Math.max(r - l, b - t), mx = (l + r) / 2, my = (t + b) / 2;
  for (const ring of rings) {
    ring.x = (ring.x - mx) * k; ring.y = (ring.y - my) * k;
    for (let j = 0; j < ring.points.length; j += 3) { ring.points[j] = (ring.points[j] - mx) * k; ring.points[j + 1] = (ring.points[j + 1] - my) * k; }
  }
  return rings;
}

/** From radii of a circle to where that circle stands. */
export const placed = (rings: Ring[], cx: number, cy: number, r: number): Ring[] =>
  rings.map((q) => ({ born: q.born, x: cx + q.x * r, y: cy + q.y * r, points: q.points.map((v, i) => (i % 3 === 0 ? cx + v * r : i % 3 === 1 ? cy + v * r : v)) }));

/**
 * The point, the line and the rings, in the ink the pen holds: how far each has come (0 to 1), and from where on the body hides
 * them. `slim` thins the strokes on a small drawing, `more` widens them all: drawn first in the colour of the page, it clears the
 * ground under the drawing.
 */
export function bare(x: Pen, rings: Ring[], slim: number, line: number, thread: number, clay = 0, swell = 0, more = 0) {
  if (!rings.length) return;
  x.lineCap = x.lineJoin = 'round';
  // The point, then the line it draws as it goes: thin where the shell is young.
  const end = line * (rings.length - 1), stop = Math.floor(end);
  let tip = rings[0];
  const bend = (o: Ring, a: Ring, tx: number, ty: number) => {
    x.lineWidth = slim * mix(3, 9, a.born) * (1 - 0.6 * thread) + more;
    x.beginPath(); x.moveTo((o.x + a.x) / 2, (o.y + a.y) / 2); x.quadraticCurveTo(a.x, a.y, tx, ty); x.stroke();
  };
  if (line > 0) {
    for (let i = 1; i < stop; i++) if (rings[i + 1].born >= clay) bend(rings[i - 1], rings[i], (rings[i].x + rings[i + 1].x) / 2, (rings[i].y + rings[i + 1].y) / 2);
    const a = rings[stop], b = rings[Math.min(stop + 1, rings.length - 1)];
    tip = { ...a, x: mix(a.x, b.x, end - stop), y: mix(a.y, b.y, end - stop) };
    if (stop > 0 && a.born >= clay) bend(rings[stop - 1], a, tip.x, tip.y);
  }
  if (swell > 0) { x.beginPath(); x.arc(tip.x, tip.y, (13 + (!line && !still ? 5 * Math.sin(performance.now() / 260) : 0) + 9 * line) * swell * mix(1, slim, line) + more / 2, 0, TAU); x.fill(); }
  // The rings, each opening as its turn comes; the body covers them again.
  const upto = thread * (rings.length + 5);
  rings.forEach((r, i) => {
    const wide = smooth(0, 1, (upto - i) / 5);
    if (!wide || r.born < clay) return;
    for (const near of [0, 1]) {
      x.lineWidth = (near ? 2.4 : 1) * slim + more;
      x.beginPath();
      let on = false;
      for (let j = 0; j < r.points.length; j += 3) {
        const px = mix(r.x, r.points[j], wide), py = mix(r.y, r.points[j + 1], wide);
        if (r.points[j + 2] !== near) { if (on) x.lineTo(px, py); on = false; continue; }
        if (on) x.lineTo(px, py); else x.moveTo(px, py);
        on = true;
      }
      x.stroke();
    }
  });
}

/** A shell as a sign: Raup's coil from its axis, or from the side when it climbs. */
export function sign(x: Pen, w: number, c: Coil) {
  const pts: [number, number, number][] = [], lean = leanOf(c);
  for (let i = Math.ceil(turnsOf(c) * 26); i >= 0; i--) {
    const th = i / 26 * TAU, r = c.W ** (-th / TAU), a = -Math.PI / 2 - th;
    pts.push([r * Math.cos(a), r * Math.sin(a) * Math.cos(lean) - c.T * (1 - r) * Math.sin(lean), r * (1 - c.D) / (1 + c.D)]);
  }
  const l = Math.min(...pts.map((p) => p[0] - p[2])), r = Math.max(...pts.map((p) => p[0] + p[2])), t = Math.min(...pts.map((p) => p[1] - p[2])), b = Math.max(...pts.map((p) => p[1] + p[2])), k = w * 0.66 / Math.max(r - l, b - t);
  for (const [px, py, pr] of pts) { x.beginPath(); x.arc(w / 2 + (px - (l + r) / 2) * k, w / 2 + (py - (t + b) / 2) * k, Math.max(0.7, pr * k * 0.86), 0, TAU); x.fill(); }
}

/** The coil a number would draw if it had to draw one: never the same twice, always the same for that number. */
export function coilOf(n: number): Coil {
  const roll = (k: number) => { let h = Math.imul(n ^ Math.imul(k, 0x9e3779b1), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const climbs = roll(3) > 0.62;
  return { W: climbs ? mix(1.4, 1.9, roll(1)) : mix(1.6, 2.7, roll(1)), D: mix(0.08, climbs ? 0.45 : 0.62, roll(2)), T: climbs ? mix(1.6, 3.4, roll(4)) : 0 };
}
