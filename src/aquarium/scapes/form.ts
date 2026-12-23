import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three/webgpu';
import { PI, cos, max, min, sin } from '../nature/field';

/** One point of a small living thing: where it is, and what it is made of there. */
export class Dot extends Vector3 {
  /** Share of its own light, share of its tip colour. */
  light = 0;
  tip = 0;
  /** 1 is a film that light crosses, 0 a thick body. */
  thin = 0.4;
  /** How open to the sky: 0.3 deep in a fold, 1 outside. */
  open = 1;
  /** Counts the ribs that run past this point: gills, veins, rings of growth. Whole numbers are crests. */
  rib = 0;
  /** Where it goes when the animal closes. */
  readonly shut = new Vector3();
  matter(light: number, tip: number, thin = this.thin, open = this.open) { this.light = light; this.tip = tip; this.thin = thin; this.open = open; return this; }
}
type Draw = (u: number, v: number, at: Dot) => void;
/** Radius, height, light, tip, thin, open. */
export type Mark = [r: number, y: number, light: number, tip: number, thin?: number, open?: number];

const along = (p: number[], t: number) => {
  const n = p.length - 1, x = min(n, max(0, t * n)), i = min(n - 1, Math.floor(x)), f = x - i, a = p[max(0, i - 1)], b = p[i], c = p[i + 1], d = p[min(n, i + 2)];
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
};

/**
 * The mesh of one habit, drawn standing on the ground, one unit tall, in true proportions.
 * Every sheet finds its own normals and joins its own seam, so nothing round shows a corner.
 */
export class Form {
  private readonly at: number[] = [];
  private readonly facing: number[] = [];
  private readonly mark: number[] = [];
  private readonly rib: number[] = [];
  private readonly shut: number[] = [];
  private readonly faces: number[] = [];
  private moves = false;
  get count() { return this.at.length / 3; }
  get triangles() { return this.faces.length / 3; }

  sheet(cols: number, rows: number, draw: Draw) {
    const from = this.count, wide = cols + 1, p = new Dot(), sum = new Float64Array(wide * (rows + 1) * 3), a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      p.rib = 0; p.thin = 0.4; p.open = 1; p.shut.set(NaN, 0, 0);
      draw(i / cols, j / rows, p);
      this.at.push(p.x, p.y, p.z);
      this.mark.push(p.light, p.tip, p.thin, p.open);
      this.rib.push(p.rib);
      if (Number.isNaN(p.shut.x)) this.shut.push(0, 0, 0); else { this.shut.push(p.shut.x - p.x, p.shut.y - p.y, p.shut.z - p.z); this.moves = true; }
    }
    const read = (v: Vector3, k: number) => v.fromArray(this.at, (from + k) * 3);
    const face = (i: number, j: number, k: number) => {
      read(a, i); read(b, j).sub(a); read(c, k).sub(a); b.cross(c);
      if (b.lengthSq() < 1e-16) return;
      this.faces.push(from + i, from + j, from + k);
      for (const q of [i, j, k]) { sum[q * 3] += b.x; sum[q * 3 + 1] += b.y; sum[q * 3 + 2] += b.z; }
    };
    for (let j = 1; j <= rows; j++) for (let i = 1; i <= cols; i++) { const d = j * wide + i, l = d - 1, u = d - wide, k = u - 1; face(k, l, u); face(u, l, d); }
    const same = (i: number, j: number) => read(a, i).distanceToSquared(read(b, j)) < 1e-12;
    const join = (list: number[]) => { for (let k = 0; k < 3; k++) { let s = 0; for (const q of list) s += sum[q * 3 + k]; for (const q of list) sum[q * 3 + k] = s; } };
    for (let j = 0; j <= rows; j++) {
      const row = j * wide;
      if (cols > 1 && same(row, row + 1) && same(row, row + (cols >> 1))) join(Array.from({ length: wide }, (_, i) => row + i));
      else if (same(row, row + cols)) join([row, row + cols]);
    }
    for (let i = 0; i < sum.length; i += 3) { a.fromArray(sum, i).normalize(); this.facing.push(a.x, a.y, a.z); }
    return this;
  }

  /** Turned on a lathe, smooth between the marks. `cut` is how many rings between two marks. `shape` bends what the lathe made. */
  lathe(marks: Mark[], cols: number, cut: number, shape?: (at: Dot, angle: number, t: number) => void) {
    const line = [0, 1, 2, 3, 4, 5].map((k) => marks.map((m) => m[k] ?? (k === 4 ? 0.4 : 1)));
    return this.sheet(cols, max(2, Math.round((marks.length - 1) * cut)), (u, v, at) => {
      const a = u * 2 * PI, r = max(0, along(line[0], v));
      at.set(r * cos(a), along(line[1], v), r * sin(a)).matter(along(line[2], v), along(line[3], v), along(line[4], v), along(line[5], v));
      shape?.(at, a, v);
    });
  }

  /** A round limb along a line. `skin` gives its radius and its matter at a place along it. */
  limb(cols: number, rows: number, line: (t: number, at: Vector3) => void, skin: (t: number, at: Dot, angle: number) => number, shut?: (t: number, at: Vector3) => void) {
    const here = new Vector3(), ahead = new Vector3(), side = new Vector3(), over = new Vector3(), way = new Vector3(), fold = new Vector3();
    let row = -1;
    return this.sheet(cols, rows, (u, t, at) => {
      if (t !== row) {
        row = t;
        line(t, here); line(min(1, t + 0.004), ahead); line(max(0, t - 0.004), way);
        way.subVectors(ahead, way).normalize();
        // One frame for the whole limb: it turns with the line and never flips.
        if (!t) side.set(1, 0, 0).addScaledVector(way, -way.x).normalize(); else side.addScaledVector(way, -side.dot(way)).normalize();
        if (side.lengthSq() < 0.5) side.set(0, 0, 1);
        over.crossVectors(side, way);
        shut?.(t, fold);
      }
      const a = u * 2 * PI, r = skin(t, at, a);
      if (shut) at.shut.copy(fold).addScaledVector(side, r * cos(a)).addScaledVector(over, r * sin(a));
      at.copy(here).addScaledVector(side, r * cos(a)).addScaledVector(over, r * sin(a));
    });
  }

  /** A ball, or an egg with `tall`. */
  ball(x: number, y: number, z: number, r: number, cols: number, light: number, tip: number, thin = 0.7, tall = 1) {
    return this.sheet(cols, max(2, cols >> 1), (u, v, at) => {
      const a = u * 2 * PI, b = (v - 0.5) * PI;
      at.set(x + r * cos(a) * cos(b), y + r * tall * sin(b), z + r * sin(a) * cos(b)).matter(light, tip, thin, 0.75 + 0.25 * v);
    });
  }

  /** Everything drawn since `first`, moved, turned round the vertical and scaled: one of a cluster. */
  place(first: number, x: number, y: number, z: number, size = 1, turn = 0, tilt = 0) {
    const c = cos(turn), s = sin(turn), k = cos(tilt), q = sin(tilt);
    const spin = (a: number[], i: number, scale: number) => { const u = a[i] * k + a[i + 1] * q, v = a[i + 1] * k - a[i] * q, w = a[i + 2]; a[i] = (u * c - w * s) * scale; a[i + 1] = v * scale; a[i + 2] = (u * s + w * c) * scale; };
    for (let i = first * 3; i < this.at.length; i += 3) { spin(this.at, i, size); spin(this.facing, i, 1); spin(this.shut, i, size); this.at[i] += x; this.at[i + 1] += y; this.at[i + 2] += z; }
    return this;
  }

  /** `width` is what one unit across stands for: the instance stretches it back. */
  geometry(width: number) {
    const g = new BufferGeometry(), wide = (list: number[], k: number) => list.map((v, i) => (i % 3 === 1 ? v : v * k));
    g.setAttribute('position', new Float32BufferAttribute(wide(this.at, 1 / width), 3));
    g.setAttribute('facing', new Float32BufferAttribute(this.facing, 3));
    g.setAttribute('mark', new Float32BufferAttribute(this.mark, 4));
    g.setAttribute('rib', new Float32BufferAttribute(this.rib, 1));
    if (this.moves) g.setAttribute('shut', new Float32BufferAttribute(wide(this.shut, 1 / width), 3));
    g.setIndex(this.faces);
    return g;
  }
}
