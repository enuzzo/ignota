import type { Plate } from './specimen';

type Point = [u: number, y: number];
type Line = (u: number) => number;
const { sin, sqrt, hypot, PI, min, max, abs } = Math;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const bell = (q: number) => Math.exp(-q * q);
const step = (a: number, b: number, x: number) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// A curve through a few points, measured by its own length: 0 at the first, 1 at the last.
function path(points: Point[]) {
  const line: Point[] = [points[0]], length = [0];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[max(0, i - 1)], points[i], points[i + 1], points[min(points.length - 1, i + 2)]];
    const n = max(2, Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) / 0.0008));
    for (let j = 1; j <= n; j++) {
      const t = j / n, at = (k: 0 | 1) => b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])));
      const p: Point = [at(0), at(1)], last = line[line.length - 1];
      length.push(length[length.length - 1] + hypot(p[0] - last[0], p[1] - last[1]));
      line.push(p);
    }
  }
  const total = length[length.length - 1];
  return { total, at: (q: number): Point => {
    const goal = min(1, max(0, q)) * total;
    let a = 0, b = line.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (length[m] <= goal) a = m; else b = m; }
    const f = (goal - length[a]) / max(1e-9, length[b] - length[a]);
    return [lerp(line[a][0], line[b][0], f), lerp(line[a][1], line[b][1], f)];
  } };
}

/** The two profiles of the trunk, led into the lips as the plate shows them. */
export function profiles(plate: Plate, top: Line, bottom: Line) {
  const tip: Point = [0, plate.upper[0]], { mouth } = plate;
  const upper = mouth?.upper ?? [tip], lower = mouth?.lower ?? [tip];
  const led = (line: Line, [u, y]: Point): Line => {
    const off = y - line(u);
    return (v) => line(v) + off * step(u + 0.014, u, v);
  };
  return { upper, lower, top: led(top, upper[upper.length - 1]), bottom: led(bottom, lower[lower.length - 1]) };
}

export interface Trunk {
  top: Line;
  bottom: Line;
  breadth: Line;
  round: (h: number, u: number) => number;
  /** Where the plate shows the skin of the trunk. */
  skin: (u: number, h: number) => Point;
}
export interface Spot { u: number; y: number; z: number; round: number; h: number; jaw: number; inside: number; skin: Point }

// A head drawn in cross sections ends in a point, with the mouth as a scratch across it. Here the rings of
// the mesh start inside the mouth instead: throat, rim, lips, then wider and wider until they are the
// first cross section of the trunk. The rim runs from the front of the mouth back to its two corners.
// `s` is the sine round the ring: 1 along the forehead, 0 at the corner of the mouth, -1 along the chin.
export function face(plate: Plate, lines: { upper: Point[]; lower: Point[] }, trunk: Trunk, rows: number, rolls: number) {
  const { upper, lower } = lines, { top, bottom, breadth, round } = trunk;
  const front = upper[0], open = plate.mouth && rolls > 1;
  const corner: Point = plate.mouth?.corner ?? [front[0] + 0.012, front[1] - 0.001];
  const lips = plate.mouth?.lips ?? [0.004, 0.004], gape = plate.skull?.gape;
  const joined = max(upper[upper.length - 1][0], lower[lower.length - 1][0]);
  const end = max(0.046, corner[0] + 0.016, joined + 0.012);
  const edge = (points: Point[], line: Line) => {
    const [from] = points[points.length - 1], n = Math.ceil((end - from) / 0.003), rest: Point[] = [];
    for (let i = 1; i <= n; i++) { const u = lerp(from, end, i / n); rest.push([u, line(u)]); }
    return path([...points, ...rest]);
  };
  const brow = edge(upper, top), chin = edge(lower, bottom);
  const axis = (top(end) + bottom(end)) / 2, depth = (top(end) - bottom(end)) / 2;
  const rise = (u: number, y: number) => max(-1, min(1, (2 * y - top(u) - bottom(u)) / max(0.002, top(u) - bottom(u))));
  const half = gape || !plate.mouth ? (gape ?? 0.06) * breadth(plate.eye[0]) : max(breadth(corner[0]) * round(rise(...corner), corner[0]), 0.42 * breadth(plate.eye[0]));
  const reach = [min(0.55, (lips[0] * 1.25) / brow.total), min(0.55, (lips[1] * 1.25) / chin.total)];
  const first = open ? 1 : 0;
  // The meridians run back from the line of the mouth. Under a low mouth they would else climb over its corner.
  const level = plate.mouth ? max(-0.8, min(0.8, rise(end, corner[1] + 0.25 * (corner[1] - front[1])))) : 0;
  const height = (s: number, u: number) => {
    const c = level * step(end + 0.2, end, u);
    return c + (s < 0 ? 1 + c : 1 - c) * s;
  };

  // Where a point of the mesh lies on the plate.
  function lay(f: number, s: number): Point {
    // The two lips meet in a fold at the corner of the mouth. Farther out the cheek is one smooth sheet.
    const fold = 0.4 * step(0, 0.3, f), w = (sqrt(s * s + fold * fold) - fold) / (sqrt(1 + fold * fold) - fold);
    const side = s < 0 ? chin : brow;
    const out = side.at(f), root = side.at(0), far = side.at(1);
    const at = (k: 0 | 1, rim: number, ring: number) => lerp(rim, ring, f) + w * (out[k] - lerp(root[k], far[k], f));
    return [at(0, lerp(corner[0], front[0], w), end), at(1, lerp(corner[1], front[1], w), axis + height(s, end) * depth)];
  }
  function spot(row: number, s: number): Spot {
    const w = abs(s), across = sqrt(max(0, 1 - s * s));
    const lip = lerp((reach[0] + reach[1]) / 2, reach[s < 0 ? 1 : 0], step(0, 0.5, w));
    const k = max(0, row - first), q = k / rolls;
    const rest = (k - rolls) / (rows - first - rolls);
    const f = q < 1 ? lip * q : lerp(lip, 1, rest ** 1.12);
    let [u, y] = lay(f, s);
    const ring = lerp(0.84, 1, f), bend = lerp(across, round(height(s, end), end), step(0.2, 0.9, f)) ** ring;
    const hold = step(joined - 0.008, end, u);
    // A sucker mouth lies out of sight under a closed, rounded snout.
    let z = lerp(bend * lerp(half, breadth(end), plate.mouth ? f : sqrt(f * (2 - f))), breadth(u) * round(rise(u, y), u), hold);
    // Lips are two soft rolls with a crease behind them, fullest in front.
    const swell = (s < 0 ? lips[1] : lips[0]) * 0.18 * (0.4 + 0.6 * w);
    const roll = open ? swell * ((q < 1 ? sin(PI * q) ** 0.75 : 0) - 0.3 * bell((q - 1.08) / 0.24) - 0.45 * bell(q / 0.18)) : 0;
    z += roll * across;
    // The outermost pixels of the plate hold a trace of the backdrop, and so does the painted slit.
    // Where the plate shows feelers instead of the lower lip, that lip wears the skin of the upper one.
    const hung = !!plate.barbels && s < 0, along = open && q < 1 ? lip * lerp(0.7, 1, q) : f;
    const inner = lay(hung ? min(lip, along) : along, (hung ? -s : s) * (1 - 0.19 * w ** 6)), outer = trunk.skin(u, rise(u, y)), flush = step(0.5, 1, f);
    // At the corner of such a mouth the plate has the pale root of a feeler: the skin comes from just above it.
    if (plate.barbels) inner[1] += 0.02 * (1 - w) ** 2 * (hung ? 1 : step(1.6, 0.6, q));
    u -= roll * 1.6 * w * across;
    let inside = 0;
    if (open && !row) {
      const deep = min(0.02, 0.004 + 0.5 * (corner[0] - front[0]));
      const hollow = step(0.12, 0.55, w);
      u += deep * (0.3 + 0.7 * w) * hollow;
      z *= 1 - 0.4 * hollow;
      inside = hollow;
    }
    // Under an overhanging snout the lower lip lies in shade.
    if (hung && q < 1.2) inside = max(inside, 0.2 - 0.1 * q);
    // The lower jaw swings on its joint, a little behind the corner of the mouth.
    const jaw = s < 0 || (open && !row) ? step(corner[0] + 0.02, front[0], u) * (row || !open ? 1 : 0.5) * step(0, 0.35, open && !row ? 1 : -s) : 0;
    return { u, y, z, round: bend, h: height(s, end) * step(0, 0.55, f), jaw: plate.mouth ? jaw : 0, inside,
      skin: [lerp(inner[0], outer[0], flush), lerp(inner[1], outer[1], flush)] };
  }

  // Height of the cheek at a place of the plate in front of the first cross section, for what is set into it.
  const net: Spot[][] = [];
  for (let i = first; i <= rows; i++) net.push(Array.from({ length: 25 }, (_, j) => spot(i, sin((j / 24 - 0.5) * PI))));
  function cheek(u: number, y: number) {
    for (let i = net.length - 1; i; i--) for (let j = 0; j < 24; j++) {
      const quad = [net[i - 1][j], net[i - 1][j + 1], net[i][j], net[i][j + 1]];
      for (const [a, b, c] of [[quad[0], quad[1], quad[2]], [quad[1], quad[3], quad[2]]]) {
        const area = (b.u - a.u) * (c.y - a.y) - (c.u - a.u) * (b.y - a.y);
        if (abs(area) < 1e-12) continue;
        const p = ((u - a.u) * (c.y - a.y) - (c.u - a.u) * (y - a.y)) / area, q = ((b.u - a.u) * (y - a.y) - (u - a.u) * (b.y - a.y)) / area;
        if (p > -1e-6 && q > -1e-6 && p + q < 1 + 1e-6) return a.z + (b.z - a.z) * p + (c.z - a.z) * q;
      }
    }
    return 0;
  }
  return { end, spot, cheek, height };
}
