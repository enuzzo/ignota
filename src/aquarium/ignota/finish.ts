import type { Paint, Part, SurfaceSample } from '../../creature/parts';
import type { Plan } from '../../creature/plans';

/**
 * The last hand on a specimen before it moves into a tank. The studio shows one animal from its own
 * distance; here a visitor may put the lens on a single flower. Nothing of the genome changes: the same
 * surfaces are read at more places, and a trunk gets the bark that only shows from near.
 */
/** What a level keeps of a part whose rings each have a meaning: which rows of every run, and how many sides. */
export type Finished = Part & { run?: number; rings?: number[][]; corners?: number[] };

const { sin, cos, abs, exp, max, min, round } = Math;
type At = NonNullable<Part['at']>;
const ease = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** More corners round anything that is thick enough to show them. Threads and spines keep theirs. */
function rounder(part: Part) {
  const { sides, rows } = part;
  if (sides < 6 || sides > 14 || rows * sides > 60000) return;
  part.sides = sides < 9 ? sides * 2 : round(sides * 1.6);
}

/** Moves the skin along the line from its middle: `k` is a factor on the radius, `sink` how dark the place is. */
function carve(part: Part, rows: number, sides: number, relief: (u: number, a: number, p: number[], out: { k: number; sink: number }) => void) {
  const at = part.at as At, site = part.site!, paint = part.paint, s = { cx: 0, cy: 0, cz: 0 } as SurfaceSample, r = { k: 1, sink: 0 }, p = [0, 0, 0];
  part.rows = rows;
  part.sides = sides;
  part.at = (u, a, out) => {
    at(u, a, out);
    site(u, a, s);
    r.k = 1; r.sink = 0;
    relief(u, a, out, r);
    out[0] = s.cx + (out[0] - s.cx) * r.k; out[1] = s.cy + (out[1] - s.cy) * r.k; out[2] = s.cz + (out[2] - s.cz) * r.k;
  };
  part.paint = (u, a, here: SurfaceSample, out: Paint) => {
    paint?.(u, a, here, out);
    at(u, a, p);
    r.k = 1; r.sink = 0;
    relief(u, a, p, r);
    out.hollow = max(out.hollow, r.sink);
    out.thin *= 1 - 0.6 * r.sink;
  };
}

/** Folds that run up a limb, meet and part again, with pores on their backs. */
const bark = (folds: number, deep: number, foot = 0) => (u: number, a: number, p: number[], out: { k: number; sink: number }) => {
  const wander = 1.1 * sin(p[1] * 5.3 + 2 * sin(a)) + 0.5 * sin(p[1] * 13 + a * 3), furrow = (1 - abs(sin((folds * a) / 2 + wander))) ** 3;
  const ring = 0.5 + 0.5 * sin(p[1] * 46 + 2.2 * sin(a * 3 + p[1] * 9)), pore = max(0, sin(a * folds * 1.5 + 3 * sin(p[1] * 21)) * sin(p[1] * 57 + a * 2)) ** 5;
  const root = foot * exp(-u * 11) * (0.5 + 0.5 * cos(5 * a + 1.2));
  out.k = 1 - deep * furrow - deep * 0.22 * ring * (1 - furrow) - deep * 0.55 * pore + root;
  out.sink = min(1, 0.85 * furrow + 0.7 * pore + 0.12 * ring);
};

/** The tree of Leuke: a soft coral with a trunk that has stood there for a long time, and flowers with five petals. */
function tree(parts: Part[]) {
  // Its spicules read as straw stuck to the bark.
  const straw = parts.findIndex((p) => p.sides === 4);
  if (straw >= 0) parts.splice(straw, 1);
  for (const part of parts) {
    if (part.rows > 1000) bloom(part);
    else if (part.sides === 32) carve(part, 104, 66, bark(9, 0.17, 0.75));
    else if (part.sides === 12) carve(part, 30, 26, bark(6, 0.15));
    else if (part.sides === 8) carve(part, 6, 12, bark(4, 0.12));
  }
}

/** Rows of one flower in the studio's grid: two ends, then foot, neck, cup, rim, lip, throat, mouth. */
const FLOWER = 9;
function bloom(part: Finished) {
  const at = part.at as At, site = part.site!, paint = part.paint, last = part.rows, s = { cx: 0, cy: 0, cz: 0 } as SurfaceSample, t = { ...s };
  const row = (u: number) => min(last, max(0, round(u * last)));
  const petal = (a: number, k: number) => abs(cos((5 * a) / 2 + k)) ** 0.55;
  part.sides = 30;
  part.run = FLOWER;
  part.rings = [[0, 1, 2, 3, 4, 5, 6, 7, 8], [0, 1, 3, 4, 5, 6, 8], [0, 1, 3, 4, 6, 8]];
  part.corners = [30, 15, 10];
  part.at = (u, a, out) => {
    at(u, a, out);
    const i = row(u), j = (i % FLOWER) - 1, k = Math.floor(i / FLOWER);
    if (j < 2 || j > 5) return;
    site(u, a, s);
    site((i - j + 1) / last, a, t);
    // The way the flower looks: from its foot to its mouth.
    let x = s.cx - t.cx, y = s.cy - t.cy, z = s.cz - t.cz;
    const l = Math.hypot(x, y, z) || 1, lobe = petal(a, k * 1.7), rim = j === 3 ? 1 : j === 4 ? 0.92 : 0.3, r = Math.hypot(out[0] - s.cx, out[1] - s.cy, out[2] - s.cz);
    x /= l; y /= l; z /= l;
    const wide = 1 + rim * (0.42 * lobe - 0.3), down = r * rim * (0.3 * lobe - 0.34 * (1 - lobe) + 0.07 * sin(a * 11 + k)) * (j === 4 ? 0.7 : 1);
    out[0] = s.cx + (out[0] - s.cx) * wide - x * down; out[1] = s.cy + (out[1] - s.cy) * wide - y * down; out[2] = s.cz + (out[2] - s.cz) * wide - z * down;
  };
  part.paint = (u, a, here, out) => {
    paint?.(u, a, here, out);
    const i = row(u), j = (i % FLOWER) - 1, k = Math.floor(i / FLOWER), lobe = petal(a, k * 1.7), age = 0.5 + 0.5 * sin(k * 2.7), vein = 0.5 + 0.5 * cos(15 * a + k * 5.1);
    if (j >= 3 && j <= 4) { out.thin = 0.85; out.pale = 0.5 * ease(0.75, 1, lobe) * age + 0.18 * vein; out.tip *= 0.82 + 0.18 * age; out.deep = 0.28 * (1 - lobe); }
    if (j === 2) { out.thin = 0.7; out.deep = 0.12 + 0.2 * vein; }
    if (j >= 5) { out.pale = 0.75 * (j === 5 ? 1 : 0.3); out.hollow = j === 6 ? 0.6 : 0.2; }
  };
}

export function finish(plan: Plan): Plan {
  const parts = plan.body.parts as Part[];
  // The stone of the studio stays behind, and what lives on it.
  for (let i = parts.length; i--; ) if (parts[i].lodger) parts.splice(i, 1);
  if (plan.family === 'frond soft') tree(parts);
  else parts.forEach(rounder);
  return plan;
}
