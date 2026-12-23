import { Color, Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import { foot, polyps, type Colony } from '../coral';
import { PI, abs, cos, exp, max, min, sin, sqrt } from '../nature/field';

/**
 * Stony corals as a reef keeper sees them: many thin branches, each covered with cups. A branch has a size of its own,
 * whatever the size of the colony, so a large one has more of them, not thicker ones.
 */
const golden = PI * (3 - sqrt(5)), tau = 2 * PI;
const p = new Vector3(), q = new Vector3(), side = new Vector3(), other = new Vector3(), way = new Vector3(), tint = new Color();
type Open = ReturnType<typeof polyps>;

/** A branch through three points, bent as a parabola. `lit` is the light at its foot and at its tip. */
function finger(bed: Colony, a: Vector3, b: Vector3, c: Vector3, r0: number, r1: number, dark: Color, pale: Color, lit: [number, number], key: number, open?: Open, rows = 5, sides = 6, bleach = 1) {
  const length = a.distanceTo(b) + b.distanceTo(c), turn = 6.28 * unitAt(key, 3), tall = length / (tau * (r0 + r1) * 0.5);
  way.subVectors(c, a).normalize();
  side.set(0.21, 0.13, 1).cross(way).normalize();
  other.crossVectors(way, side);
  bed.rings(rows + 1, sides, (row, w, u) => {
    // The last ring closes the tip.
    const end = row > rows, t = min(1, row / rows), s = 1 - t, r = end ? r1 * 0.12 : (r0 + (r1 - r0) * t) * (1 + 0.1 * sin(3 * w + row * 2.1 + key)) * (row === rows ? 0.78 : 1);
    p.copy(a).multiplyScalar(s * s).addScaledVector(b, 2 * s * t).addScaledVector(c, t * t).addScaledVector(way, end ? r1 * 0.45 : 0);
    p.addScaledVector(side, r * cos(w + turn)).addScaledVector(other, r * sin(w + turn));
    tint.copy(dark).lerp(pale, bleach * (0.12 * t + 0.78 * t ** 6));
    bed.vertex(p, tint, lit[0] + (lit[1] - lit[0]) * t, u, tall * t);
  });
  if (open) open(q.copy(c), way.clone(), r1 * 2.1);
}

/**
 * A head whose branches all end on one surface. `dome` is a cushion: short branches stand all round a dead, dark middle
 * and fork before the tip. `table` is a shelf of upright shoots on a short foot. A larger head has more branches.
 */
export function bush(bed: Colony, x: number, z: number, span: number, crest: number, base: string, top: string, seed: number, habit: 'dome' | 'table' = 'dome', pitch = 0.135) {
  const root = foot(x, z), dark = new Color(base), pale = new Color(top), height = max(0.34, crest - root.y), flat = habit === 'table', deep = 0.8;
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), m = new Vector3(), tip = new Vector3(), lean = 0.12 * span * sin(seed * 1.3);
  const count = Math.round(max(16, (flat ? 2.26 : 3.5 * (0.45 + 0.55 * height / span)) * (span / pitch) ** 2)), open = polyps(count, pale);
  const swell = (w: number, k: number) => 1 + 0.09 * sin(3 * w + seed + k) + 0.07 * sin(5 * w + seed * 2 - 2 * k);
  for (let i = 0; i < count; i++) {
    const r = (k: number) => unitAt(seed, i, k), t = (i + 0.5) / count, w = golden * i + 0.4 * r(0), thick = pitch * (0.235 + 0.07 * r(3)), hue = dark.clone().lerp(pale, 0.14 * r(4));
    // Nobody sees the far side.
    if (sin(w) < -0.5 && t > 0.4) continue;
    let from = 0.3;
    if (flat) {
      const d = sqrt(t), out = span * d * swell(w, 0), up = height * (0.9 + 0.1 * d + 0.05 * sin(2 * w + seed)) * (0.93 + 0.12 * r(1)), foot = max(0, d - 0.16), low = up - (0.24 + 0.1 * r(2)) * min(height, 0.6) - 0.16 * (1 - d) * height;
      c.set(root.x + lean + out * cos(w), root.y + up, root.z + 0.74 * out * sin(w));
      a.set(root.x + lean * 0.3 + out * foot * cos(w), root.y + low * (0.45 + 0.55 * d), root.z + 0.74 * out * foot * sin(w));
      b.set(c.x + (a.x - c.x) * 0.12, a.y + (c.y - a.y) * 0.42, c.z + (a.z - c.z) * 0.12);
    } else {
      // From the crown down to the foot, shorter below, where little light arrives.
      const y = 1 - 1.72 * t, d = sqrt(max(0, 1 - y * y)), size = swell(w, 3 * y) * (0.86 + 0.2 * r(1)) * (y < 0 ? 1 + 0.22 * y : 1), core = 0.6;
      const X = d * cos(w) * span, Y = y * height * 0.66, Z = d * sin(w) * span * deep, mid = 0.36 * height;
      c.set(root.x + lean + X * size, root.y + mid + Y * size + 0.05 * height, root.z + Z * size);
      a.set(root.x + lean + X * core, root.y + mid + Y * core - 0.05 * height, root.z + Z * core);
      // Branches leave sideways and turn up towards the lamp.
      b.lerpVectors(a, c, 0.55).add(q.set(X * 0.05, -0.06 * height * d, Z * 0.05));
      from = 0.36 + 0.14 * y;
    }
    finger(bed, a, b, c, thick * 1.1, thick * 0.72, hue, pale, [from, (0.92 + 0.22 * r(5)) * (from < 0.36 ? 0.62 + from : 1)], seed * 31 + i, sin(w) > -0.5 ? open : undefined, 4, 6);
    // Shoots leave the upper half at a wide angle and turn up again beside their parent.
    for (let j = 0; j < 2; j++) {
      const e = w + j * 2.9 + 2 * r(6 + j), at = 0.42 + 0.2 * j, s = 1 - at, long = pitch * (0.66 + 0.55 * r(8 + j)) * (1.15 - 0.3 * at);
      m.copy(a).multiplyScalar(s * s).addScaledVector(b, 2 * s * at).addScaledVector(c, at * at);
      way.subVectors(c, a).normalize();
      tip.copy(m).addScaledVector(way, long * 0.85).add(q.set(cos(e) * long * 0.66, long * 0.24, sin(e) * long * 0.66));
      finger(bed, m, new Vector3().copy(m).addScaledVector(way, long * 0.2).add(q.set(cos(e) * long * 0.56, 0, sin(e) * long * 0.56)), tip, thick * 0.82, thick * 0.56, hue, pale, [from + 0.4 * at, 1], seed * 57 + i * 3 + j, undefined, 3, 5);
    }
  }
  if (flat) {
    // The plate that carries them, and its foot. Seen from below it is a fan of branches grown together: they fork on the way out.
    const spokes = Math.round(13 + 7 * span);
    bed.rings(16, 132, (row, w, u) => {
      const t = row / 16, r = span * (0.13 + 0.78 * max(0, t - 0.2) ** 0.8) * (1 + 0.1 * sin(3 * w + seed) + 0.07 * sin(5 * w + seed * 2));
      const turn = w + 0.09 * sin(4 * w + 5 * t + seed) + 0.045 * sin(9 * w - 7 * t + 2 * seed), fork = min(1, max(0, (t - 0.42) / 0.3));
      const back = (1 - fork) * abs(cos(turn * spokes * 0.5)) + fork * abs(cos(turn * spokes)), rib = back * min(1, t * 2.5) * (0.68 + 0.32 * sin(7 * w + 9 * t + seed * 3));
      p.set(root.x + lean * t + r * cos(w), root.y + height * (0.5 * t ** 0.6 + 0.2 * t * t) - 0.055 * rib * (1 - 0.45 * t) * min(1, span * 1.4), root.z + 0.74 * r * sin(w));
      tint.copy(dark).lerp(pale, 0.1 * rib + 0.35 * t ** 9);
      bed.vertex(p, tint, (0.24 + 0.4 * t) * (0.5 + 0.62 * rib), u * 34 * span, t * 6 * span, 1.35);
    });
  } else {
    // What the living branches have grown over.
    bed.rings(9, 20, (row, w, u) => {
      const y = -1 + (2 * row) / 9, d = sqrt(max(0.08 * (1 - y), 1 - y * y)) * 0.62;
      p.set(root.x + lean + d * span * cos(w), root.y + 0.33 * height + 0.66 * y * height * (y < 0 ? 0.5 : 0.62), root.z + d * span * deep * sin(w));
      bed.vertex(p, dark, 0.3 + 0.16 * y, u * 5, row * 0.4);
    });
  }
}

/** Staghorn: open antlers that fork again and again and turn towards the surface. `rise` is where up is, seen from the foot. */
export function stag(bed: Colony, x: number, z: number, span: number, crest: number, base: string, top: string, seed: number, stems = 7, rise = new Vector3(0, 1, 0)) {
  const root = foot(x, z), dark = new Color(base), pale = new Color(top), height = max(0.34, crest - root.y), open = polyps(stems * 16, pale), size = sqrt(span * span + height * height);
  const limb = (from: Vector3, dir: Vector3, long: number, thick: number, level: number, key: number) => {
    const r = (k: number) => unitAt(seed, key, k), bend = dir.clone().addScaledVector(rise, 0.42).normalize(), b = from.clone().addScaledVector(dir, long * 0.5), c = b.clone().addScaledVector(bend, long * 0.5), last = level === 2, t = level / 3;
    finger(bed, from, b, c, thick, thick * (last ? 0.62 : 0.8), dark, pale, [0.34 + 0.45 * t, 0.62 + 0.4 * (level / 2)], seed * 13 + key, last ? open : undefined, last ? 4 : 3, 6, last ? 1 : 0.12);
    // Short shoots between one fork and the next.
    for (let j = 0; j < 2; j++) {
      const at = 0.35 + 0.35 * j, e = key * 1.7 + j * 2.4, m = from.clone().addScaledVector(dir, long * at), o = new Vector3(cos(e), 0.3, sin(e)).addScaledVector(rise, 0.5).normalize(), tip = m.clone().addScaledVector(o, thick * (2.6 + 1.6 * r(8 + j)));
      finger(bed, m, m.clone().lerp(tip, 0.5), tip, thick * 0.62, thick * 0.42, dark, pale, [0.4 + 0.4 * t, 0.95], seed * 17 + key * 3 + j, undefined, 2, 5, 0.8);
    }
    if (last) return;
    const kids = level ? 2 : 3;
    for (let j = 0; j < kids; j++) {
      const e = (tau * j) / kids + 5 * r(1), open = 0.5 + 0.28 * r(2 + j);
      side.set(0.3, 0.2, 1).cross(bend).normalize();
      other.crossVectors(bend, side);
      const next = bend.clone().addScaledVector(side, open * cos(e)).addScaledVector(other, open * sin(e)).normalize();
      limb(c.clone(), next, long * (0.74 + 0.16 * r(5 + j)), thick * 0.84, level + 1, key * 4 + j + 1);
    }
  };
  for (let i = 0; i < stems; i++) {
    const d = sqrt((i + 0.35) / stems), w = golden * i + seed, dir = new Vector3(span * d * cos(w) * 1.25, height * (1.05 - 0.45 * d), 0.8 * span * d * sin(w) * 1.25).normalize();
    limb(root.clone().add(q.set(0.1 * span * cos(w), 0, 0.1 * span * sin(w))), dir, size * 0.42 * (0.85 + 0.3 * unitAt(seed, i, 90)), 0.036 + 0.012 * min(1, size), 0, i + 1);
  }
}

/** Plating coral: leaves that grow out over one another, each towards a side of its own, thin at a pale rim. */
export function shelves(bed: Colony, x: number, z: number, span: number, base: string, top: string, seed = x * 3.1 + z * 1.7, leaves = 7, steep = 0.3) {
  const root = foot(x, z), dark = new Color(base), pale = new Color(top);
  for (let i = 0; i < leaves; i++) {
    const r = (k: number) => unitAt(seed, i, k), to = i * golden + seed, reach = span * (1.12 - 0.07 * i) * (0.9 + 0.2 * r(0)), lift = span * (0.03 + 0.125 * i + 0.05 * r(1));
    bed.rings(10, 54, (row, w, u) => {
      const t = row / 10, lean = 0.5 + 0.5 * cos(w - to), wave = sin(5 * w + i * 2 + seed) + 0.6 * sin(8 * w + i) + 0.35 * sin(13 * w + seed), d = reach * (0.46 + 0.54 * lean ** 0.8) * t * (1 + 0.06 * wave * t);
      p.set(root.x + d * cos(w), root.y + lift + span * (steep * lean * t ** 1.5 + 0.035 * wave * t * t) + 0.03 * span * sin(t * 9 + i), root.z + 0.86 * d * sin(w));
      tint.copy(dark).lerp(pale, 0.16 * t + 0.8 * t ** 16);
      // Only the edge stands clear of the leaf above.
      bed.vertex(p, tint, (0.3 + 0.76 * t ** 0.8) * (1 + 0.09 * sin(t * 34 + 2 * wave)), u * 34 * span, t * 6 * span, 1.35);
    });
  }
}

/** Brain coral: one long wall that folds over the whole head, brown on its crest and pale in the valley. */
export function maze(bed: Colony, x: number, z: number, radius: number, base: string, top: string, seed = x + 2 * z) {
  const root = foot(x, z), wall = new Color(base), floor = new Color(top), rows = Math.round(min(110, 190 * radius)), sides = rows * 2, k = 2.6 + 15 * radius;
  bed.rings(rows, sides, (row, a, u) => {
    const b = PI * (row / rows - 0.5) * 0.99, X = cos(a) * cos(b), Y = sin(b), Z = sin(a) * cos(b);
    const u0 = k * X + 1.1 * sin(k * 0.45 * Y + seed), v0 = k * Y + 1.1 * sin(k * 0.45 * Z + 2 * seed), w0 = k * Z + 1.1 * sin(k * 0.45 * X + 3 * seed);
    const g = sin(u0) * cos(v0) + sin(v0) * cos(w0) + sin(w0) * cos(u0), crest = exp(-((g / 0.5) ** 2)), swell = 1 + 0.07 * sin(3 * X + 2 * Y + seed);
    const r = radius * (0.88 * swell) + 0.034 * crest;
    p.set(root.x + X * r, root.y + radius * 0.5 + Y * r * 0.84, root.z + Z * r);
    tint.copy(floor).lerp(wall, min(1, crest * 1.5) ** 1.5);
    bed.vertex(p, tint, (0.74 + 0.34 * crest) * (0.84 + 0.26 * Y), u * 9, (b * 3) / PI * 1.5);
  });
}

/** Any of the three habits. `size` thins or thickens a staghorn. */
export function thicket(bed: Colony, x: number, z: number, span: number, crest: number, base: string, top: string, seed: number, size: number, habit: 'brush' | 'table' | 'horn', rise?: Vector3) {
  if (habit === 'horn') stag(bed, x, z, span, crest, base, top, seed, Math.round(size * 0.55), rise);
  else bush(bed, x, z, span, crest, base, top, seed, habit === 'table' ? 'table' : 'dome');
}
