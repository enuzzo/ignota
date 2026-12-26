import { BufferGeometry, Color, InterleavedBuffer, InterleavedBufferAttribute, Quaternion, Uint32BufferAttribute, Vector3 } from 'three/webgpu';
import { along } from '../shapes';
import { SLICE } from '../../slices';

/**
 * One specimen, one mesh. Every part of a land specimen (stem, leaf, hair, drop, log) is woven
 * into a single vertex stream that carries its own colour, matter and way of moving, so a plant
 * of a hundred parts is one draw call with one shader.
 *
 * A builder draws the specimen twice, at rest and drawn in. The same calls in the same order give
 * the same vertices, and the shader travels between the two poses: breathing is a short trip,
 * a touch is the whole way. Animals add bones (bones.ts) on top.
 */

/** Photographed tissues, in the order of their layers (tissue.ts). */
export const LAYERS = ['vein', 'velvet', 'skin', 'bark', 'paper', 'thallus', 'stone', 'wax', 'shell'] as const;
export type Layer = (typeof LAYERS)[number];
/** A gloss above one: a wall of clear mineral. The one towards the lens is left out, those behind are seen through it. */
export const CLEAR = 2;

/** Floats per vertex: two positions, two normals, and five groups of four. */
export const STRIDE = 32;
/** The pace of what is swept away once the dew has fallen (Weave.sweep). */
export const SWEPT = -7;

export interface Ink {
  colour: Color;
  /** Thickness of the tissue here, world units: thin parts let the light through. */
  thick: number;
  /** 0 dry, 1 wet. */
  gloss: number;
  /** Light of its own, as a multiple of the colour. Negative: a thin film with structural colours. */
  glow: number;
  /** Down that catches the light at the edges. */
  fuzz: number;
  /** Strength of the photographed relief. */
  grain: number;
  layer: Layer;
  /** Size of one repeat of the tissue, world units. */
  repeat: number;
  /** Share of the tissue eaten or rotted away. */
  worn: number;
  /** Where in its slow cycle the part is, radians. */
  phase: number;
  /** How far the breeze carries it, world units. */
  sway: number;
  /** Bone index; the fraction blends into the next one. -1 none, -2 a spore on its way. */
  bone: number;
  /** Share of the trip to the drawn-in pose made while breathing. */
  breath: number;
  /** Travelling swell: height (world units) and place along the wave, radians. */
  swell: number;
  along: number;
  /** How much a touch draws the part in. */
  shy: number;
  /** Speed of the slow cycle, against 1. */
  pace: number;
}

export const ink = (): Ink => ({
  colour: new Color(1, 1, 1), thick: 0.02, gloss: 0.3, glow: 0, fuzz: 0, grain: 0.6, layer: 'wax', repeat: 0.25, worn: 0,
  phase: 0, sway: 0, bone: -1, breath: 0.2, swell: 0, along: 0, shy: 1, pace: 1,
});

/**
 * Tissue y of what is too thin to have a tissue (living.ts): a hair of the down, whose place in the queue is taken off it
 * (0 to 1), and a bristle drawn as a tube. Tissue x is half their width.
 */
export const HAIR = -99, BRISTLE = -109;

/** Copies an ink field by field: this runs once per vertex. */
function refill(to: Ink, from: Ink) {
  to.colour.copy(from.colour);
  to.thick = from.thick; to.gloss = from.gloss; to.glow = from.glow; to.fuzz = from.fuzz; to.grain = from.grain; to.layer = from.layer;
  to.repeat = from.repeat; to.worn = from.worn; to.phase = from.phase; to.sway = from.sway; to.bone = from.bone; to.breath = from.breath;
  to.swell = from.swell; to.along = from.along; to.shy = from.shy; to.pace = from.pace;
}

/** Changes the ink for one vertex: u across or around, v along, p its place. */
export type Dye = (ink: Ink, u: number, v: number, p: Vector3) => void;

const TAU = Math.PI * 2;
const a = new Vector3(), b = new Vector3(), n = new Vector3(), side = new Vector3(), t = new Vector3(), b1 = new Vector3();

export class Weave {
  data = new Float32Array(STRIDE * 4096);
  index: number[] = [];
  /** Every surface as a net of quads (first vertex, columns, rows), for `thrifty` and for what is born from it (born.ts). */
  readonly nets: number[] = [];
  count = 0;
  /** Where each foot stands (born.ts): three vertices of the body and two weights for each vertex of its first ring, by its own first vertex. */
  readonly feet = new Map<number, Float64Array>();
  /** The same specimen in its other pose, if it is woven already. */
  twin?: Weave;
  /** Parts the field note counts (genome/landCounts.ts), as drawn: tools/specimen-labels.mjs compares them. */
  tally = 0;
  /** The current ink: set it, then draw. */
  readonly ink = ink();
  /** Points that frame the specimen. Scenery is drawn with `framed` off. */
  framed = true;
  outline: Vector3[] = [];
  private pen = ink();
  /** Surfaces large enough to carry down and dew (`dress`). */
  private skins: { start: number; columns: number; rows: number; wrap: boolean; area: number }[] = [];
  private spots: Vector3[] = [];
  /** How each round part was held when it was woven, by its first vertex: along itself, and towards its first column. */
  private readonly held = new Map<number, [Vector3, Vector3]>();

  /**
   * A round part takes its first column from a fixed direction of the world. Where the trip to the drawn-in pose crosses
   * that direction the column would jump to the other side, and half way the part would be flat as a leaf: there it is
   * carried over from the first pose instead.
   */
  private hold(way: Vector3, x: Vector3): Vector3 {
    const before = this.twin?.held.get(this.count);
    if (!this.twin) this.held.set(this.count, [way.clone(), x.clone()]);
    if (!before) return x;
    const carried = before[1].clone().applyQuaternion(new Quaternion().setFromUnitVectors(before[0], way));
    return carried.dot(x) < 0.25 ? carried.addScaledVector(way, -carried.dot(way)).normalize() : x;
  }

  /** Sets part of the current ink. */
  set(change: Partial<Ink>): this {
    const { colour, ...rest } = change;
    Object.assign(this.ink, rest);
    if (colour) this.ink.colour.copy(colour);
    return this;
  }

  /** Room for that many vertices to come: growing by doubling copies megabytes. */
  room(vertices: number) {
    const need = (this.count + vertices) * STRIDE;
    if (need <= this.data.length) return;
    const next = new Float32Array(Math.max(need, this.data.length * 2));
    next.set(this.data);
    this.data = next;
  }

  private rested = 0;

  /** True when a few milliseconds' worth has been woven since it last was: time for a pause, if the caller can make one. */
  due(): boolean {
    if (this.count - this.rested < SLICE) return false;
    this.rested = this.count;
    return true;
  }

  /**
   * A surface over [0, 1]^2, (columns + 1) x (rows + 1) vertices. `size` is its extent in world
   * units across and along, so the tissue keeps its scale. `wrap` closes it round u. `lay` places the
   * tissue itself (world units), where rows and columns would pinch it.
   */
  grid(columns: number, rows: number, size: [number, number], at: (u: number, v: number, out: Vector3) => void, wrap = false, dye?: Dye, lay?: (u: number, v: number) => [number, number]) {
    const w = columns + 1, start = this.count, total = w * (rows + 1);
    this.room(total);
    while (this.spots.length < total) this.spots.push(new Vector3());
    const p = this.spots;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) at(i / columns, j / rows, p[j * w + i]);
    // Lumps rarely come back to where they began: the last quarter of the turn is led home, or a slit runs down the side.
    const home = (i: number) => { const x = Math.max(0, (i / columns - 0.75) * 4); return x * x * (3 - 2 * x); };
    if (wrap) for (let j = 0; j <= rows; j++) {
      a.subVectors(p[j * w], p[j * w + columns]);
      if (a.lengthSq() > 1e-14) for (let i = Math.ceil(columns * 0.75); i <= columns; i++) p[j * w + i].addScaledVector(a, home(i));
    }
    const aspect = [size[0] / this.ink.repeat, size[1] / this.ink.repeat];
    // A closed shape needs a whole number of repeats, or a seam shows.
    if (wrap) aspect[0] = Math.max(1, Math.round(aspect[0]));
    const shift = (this.index.length * 0.137) % 1;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
      const k = j * w + i;
      const left = wrap ? p[j * w + (i === 0 ? columns - 1 : i - 1)] : p[j * w + Math.max(i - 1, 0)];
      const right = wrap ? p[j * w + (i === columns ? 1 : i + 1)] : p[j * w + Math.min(i + 1, columns)];
      a.subVectors(right, left);
      b.subVectors(p[Math.min(j + 1, rows) * w + i], p[Math.max(j - 1, 0) * w + i]);
      n.crossVectors(a, b);
      if (n.lengthSq() < 1e-20) {
        // A pole: every column meets here. The fan of triangles round it gives the direction, on the same side as the rest.
        const near = (j === 0 ? Math.min(1, rows) : j - 1) * w, way = j === 0 ? 1 : -1;
        n.set(0, 0, 0);
        for (let q = 0; q < columns; q++) n.add(a.subVectors(p[near + q + 1], p[near + q]).cross(b.subVectors(p[near + q], p[k]).multiplyScalar(way)));
        if (n.lengthSq() < 1e-24) n.set(0, 1, 0);
      }
      n.normalize();
      const u = i / columns, v = j / rows;
      let pen = this.ink;
      if (dye) {
        pen = this.pen;
        refill(pen, this.ink);
        dye(pen, u, v, p[k]);
      }
      const own = lay?.(u, v);
      this.write(p[k], n, own ? own[0] / this.ink.repeat + shift : u * aspect[0] + shift, own ? own[1] / this.ink.repeat + shift * 3.1 : v * aspect[1] + shift * 3.1, pen);
    }
    // The same for its colour and its matter (`write`: worn to grain, but not the glow, which is a sign as much as a value).
    if (wrap && dye) for (let j = 0; j <= rows; j++) for (const field of [15, 16, 17, 18, 19, 20, 22, 23]) {
      const first = (start + j * w) * STRIDE + field, off = this.data[first] - this.data[first + columns * STRIDE];
      if (Math.abs(off) > 1e-4) for (let i = Math.ceil(columns * 0.75); i <= columns; i++) this.data[first + i * STRIDE] += off * home(i);
    }
    this.nets.push(start, columns, rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
      const k = start + j * w + i;
      this.index.push(k, k + 1, k + w, k + 1, k + w + 1, k + w);
    }
    if (columns > 3 && rows > 5) this.skins.push({ start, columns, rows, wrap, area: size[0] * size[1] });
    if (this.framed) for (let k = 0; k < total; k += Math.max(1, Math.floor(total / 9))) this.outline.push(p[k].clone());
  }

  private write(p: Vector3, m: Vector3, u: number, v: number, s: Ink) {
    const o = this.count++ * STRIDE, d = this.data;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z;
    d[o + 3] = p.x; d[o + 4] = p.y; d[o + 5] = p.z;
    d[o + 6] = m.x; d[o + 7] = m.y; d[o + 8] = m.z;
    d[o + 9] = m.x; d[o + 10] = m.y; d[o + 11] = m.z;
    // Bark, paper and velvet were photographed with the grain across: turn it to run along the part.
    const turned = s.layer === 'bark' || s.layer === 'paper' || s.layer === 'velvet';
    d[o + 12] = turned ? v : u; d[o + 13] = turned ? u : v; d[o + 14] = LAYERS.indexOf(s.layer); d[o + 15] = s.worn;
    d[o + 16] = s.colour.r; d[o + 17] = s.colour.g; d[o + 18] = s.colour.b; d[o + 19] = s.thick;
    d[o + 20] = s.gloss; d[o + 21] = s.glow; d[o + 22] = s.fuzz; d[o + 23] = s.grain;
    d[o + 24] = s.phase; d[o + 25] = s.sway; d[o + 26] = s.bone; d[o + 27] = s.breath;
    d[o + 28] = s.swell; d[o + 29] = s.along; d[o + 30] = s.shy; d[o + 31] = s.pace;
  }

  /** A tube along control points (smoothed). `radius` runs over t; `flat` squashes it along the frame's normal. */
  tube(control: Vector3[], radius: (t: number) => number, o: { rows?: number; radial?: number; flat?: number; dye?: Dye; lump?: (u: number, t: number) => number; up?: Vector3 } = {}) {
    const rows = o.rows ?? 16, radial = o.radial ?? 8;
    const points: Vector3[] = [], normals: Vector3[] = [], sides: Vector3[] = [];
    let length = 0, wide = 0;
    for (let j = 0; j <= rows; j++) {
      points.push(along(control, j / rows, new Vector3()));
      if (j) length += points[j].distanceTo(points[j - 1]);
      wide = Math.max(wide, radius(j / rows));
    }
    t.subVectors(points[1], points[0]).normalize();
    let last = o.up ?? (Math.abs(t.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0));
    if (!o.up) last = this.hold(t, last.addScaledVector(t, -last.dot(t)).normalize());
    for (let j = 0; j <= rows; j++) {
      t.subVectors(points[Math.min(j + 1, rows)], points[Math.max(j - 1, 0)]).normalize();
      const m = last.clone().addScaledVector(t, -last.dot(t)).normalize();
      normals.push(m);
      sides.push(new Vector3().crossVectors(m, t));
      last = m;
    }
    const flat = o.flat ?? 1, radii = points.map((_, j) => Math.max(radius(j / rows), 1e-5));
    this.grid(radial, rows, [TAU * wide, length], (u, v, out) => {
      const j = Math.round(v * rows), angle = u * TAU;
      const r = radii[j] * (o.lump ? 1 + o.lump(u, v) : 1);
      out.copy(points[j]).addScaledVector(normals[j], Math.cos(angle) * r * flat).addScaledVector(sides[j], Math.sin(angle) * r);
    }, true, o.dye);
  }

  /** Closes both ends of the tube drawn last, from its own rim to its heart: `skew` lifts the face along the tube. */
  close(skew: (u: number, v: number) => number, o: { rows?: number; dye?: Dye } = {}) {
    const [start, columns, rows] = this.nets.slice(-3), at = (k: number, out: Vector3) => out.fromArray(this.data, k * STRIDE);
    for (const end of [0, 1]) {
      const rim = Array.from({ length: columns + 1 }, (_, i) => at(start + (end ? rows : 0) * (columns + 1) + i, new Vector3()));
      const heart = new Vector3(), way = new Vector3();
      for (let i = 0; i < columns; i++) heart.addScaledVector(rim[i], 1 / columns);
      way.crossVectors(at(start + (end ? rows : 0) * (columns + 1), a).sub(heart), at(start + (end ? rows : 0) * (columns + 1) + Math.round(columns / 4), b).sub(heart)).normalize();
      // Outwards: away from the next ring in.
      if (way.dot(at(start + (end ? rows - 1 : 1) * (columns + 1), a).sub(rim[0])) > 0) way.negate();
      const wide = rim[0].distanceTo(heart);
      // It goes on where the tube ends, or comes before where it begins, so both faces look out.
      this.grid(columns, o.rows ?? 14, [wide * 2, wide * 2], (u, q, out) => {
        const v = end ? q : 1 - q;
        out.copy(rim[Math.round(u * columns)]).lerp(heart, v).addScaledVector(way, skew(u, v) * wide * Math.min(1, v * 8));
      }, true, o.dye && ((ink, u, q, p) => o.dye!(ink, u, end ? q : 1 - q, p)), (u, q) => { const r = (end ? 1 - q : q) * wide; return [Math.cos(u * TAU) * r, Math.sin(u * TAU) * r]; });
    }
  }

  /** A turned shape about `axis` from `at`: profile of (radius, height) pairs. `mould` has the last word on where a vertex goes. */
  turn(at: Vector3, axis: Vector3, profile: [number, number][], o: { rows?: number; radial?: number; dye?: Dye; lump?: (u: number, v: number) => number; spin?: number; lift?: (u: number, v: number) => number; mould?: (p: Vector3) => void } = {}) {
    const rows = o.rows ?? 14, radial = o.radial ?? 16;
    const y = axis.clone().normalize();
    let x = new Vector3(Math.abs(y.y) > 0.9 ? 1 : 0, Math.abs(y.y) > 0.9 ? 0 : 1, 0);
    x = this.hold(y, x.addScaledVector(y, -x.dot(y)).normalize());
    const z = new Vector3().crossVectors(x, y);
    const ctrl = profile.map(([r, h]) => new Vector3(r, h, 0));
    let wide = 0, tall = 0;
    profile.forEach(([r, h], i) => { wide = Math.max(wide, r); if (i) tall += Math.hypot(r - profile[i - 1][0], h - profile[i - 1][1]); });
    const line = Array.from({ length: rows + 1 }, (_, j) => along(ctrl, j / rows, new Vector3()));
    this.grid(radial, rows, [TAU * wide, tall], (u, v, out) => {
      const q = line[Math.round(v * rows)];
      const angle = u * TAU + (o.spin ?? 0), r = Math.max(q.x, 1e-5) * (o.lump ? 1 + o.lump(u, v) : 1);
      out.copy(at).addScaledVector(x, Math.cos(angle) * r).addScaledVector(z, Math.sin(angle) * r).addScaledVector(y, q.y + (o.lift ? o.lift(u, v) : 0));
      o.mould?.(out);
    }, true, o.dye);
  }

  /** A ball, or an egg along `axis` when `long` is not 1. */
  ball(at: Vector3, r: number, o: { detail?: number; axis?: Vector3; long?: number; dye?: Dye } = {}) {
    const rows = o.detail ?? 5, long = (o.long ?? 1) * r;
    const axis = o.axis ?? UP;
    side.set(1, 0, 0);
    if (Math.abs(axis.x) > 0.9 * axis.length()) side.set(0, 0, 1);
    const y = axis.clone().normalize(), x = this.hold(y, side.clone().addScaledVector(y, -side.dot(y)).normalize()), z = new Vector3().crossVectors(x, y);
    this.grid(rows + 3, rows, [TAU * r, Math.PI * long], (u, v, out) => {
      const e = v * Math.PI, s = Math.sin(e) * r;
      out.copy(at).addScaledVector(x, Math.cos(u * TAU) * s).addScaledVector(z, Math.sin(u * TAU) * s).addScaledVector(y, -Math.cos(e) * long);
    }, true, o.dye);
  }

  /** A hair: three sides, bending towards `bend` (world units at the tip). */
  hair(root: Vector3, dir: Vector3, length: number, r: number, bend?: Vector3, rows = 3) {
    const d = dir.clone().normalize();
    side.set(d.y, d.z, d.x).cross(d);
    if (side.lengthSq() < 1e-9) side.set(1, 0, 0);
    const x = side.clone().normalize(), z = new Vector3().crossVectors(x, d);
    this.grid(3, rows, [r * 6, length], (u, v, out) => {
      const w = r * (1 - 0.82 * v), angle = u * TAU;
      out.copy(root).addScaledVector(d, length * v).addScaledVector(x, Math.cos(angle) * w).addScaledVector(z, Math.sin(angle) * w);
      if (bend) out.addScaledVector(bend, v * v);
    }, true);
    for (let k = this.count - 4 * (rows + 1), j = 0; j <= rows; j++) for (let i = 0; i < 4; i++, k++) { this.data[k * STRIDE + 12] = r * (1 - 0.82 * j / rows); this.data[k * STRIDE + 13] = BRISTLE; }
  }

  /**
   * Sends every vertex woven since `first` on a journey as one rigid thing: its centre leaves
   * `from` and ends at `to` (living.ts, bone -2). Kept through `join`.
   */
  drift(first: number, from: Vector3, to: Vector3) {
    for (let i = first; i < this.count; i++) {
      const o = i * STRIDE;
      this.data[o + 3] = to.x; this.data[o + 4] = to.y; this.data[o + 5] = to.z;
      this.data[o + 9] = from.x; this.data[o + 10] = from.y; this.data[o + 11] = from.z;
    }
  }

  /** Joins the drawn-in pose of the same specimen, drawn by the same calls. */
  join(closed: Weave): this {
    if (closed.count !== this.count) throw new Error(`Poses differ: ${this.count} and ${closed.count} vertices`);
    for (let i = 0; i < this.count; i++) {
      const o = i * STRIDE;
      if (this.data[o + 26] < -1.5) continue;
      for (let k = 0; k < 3; k++) {
        this.data[o + 3 + k] = closed.data[o + k];
        this.data[o + 9 + k] = closed.data[o + 6 + k];
      }
    }
    return this;
  }

  /**
   * What a macro lens finds on any living surface: down where the ink is fuzzy, and dew, on the
   * tips of the hairs and lying on the skin. Grown after `join`, so both poses carry it. `wet` is
   * the share of dew the place has, `scale` the specimen's reach over 1.
   */
  dress(salt: number, wet: number, scale: number): this {
    const room = 9000, drops = Math.round(190 * wet);
    const live = this.skins.filter((k) => { const o = k.start * STRIDE; return this.data[o + 26] > -1.5 && this.data[o + 21] < 8 && LAYERS[this.data[o + 14]] !== 'stone' && LAYERS[this.data[o + 14]] !== 'bark'; });
    const mid = (k: (typeof live)[number], at: number) => this.data[(k.start + ((k.rows >> 1) * (k.columns + 1)) + (k.columns >> 1)) * STRIDE + at];
    const wool = live.map((k) => k.area * Math.max(0, mid(k, 22) - 0.12)), skin = live.map((k) => k.area);
    const woolly = wool.reduce((x, y) => x + y, 0), whole = skin.reduce((x, y) => x + y, 0);
    let seed = Math.floor(salt * 1e6) | 0;
    const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let q = Math.imul(seed ^ (seed >>> 15), 1 | seed); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
    const p0 = new Vector3(), p1 = new Vector3(), n0 = new Vector3(), n1 = new Vector3(), m = new Vector3(), out = new Vector3(), x = new Vector3();
    /** A place on a skin, in both poses, with its normals turned outwards. Returns the vertex it copies. */
    const find = (k: (typeof live)[number]): number => {
      const w = k.columns + 1, i = Math.min(k.columns - 1, Math.floor(rand() * k.columns)), j = Math.min(k.rows - 1, Math.floor(rand() * k.rows)), f = rand(), g = rand();
      const o = (k.start + j * w + i) * STRIDE, d = this.data, right = o + STRIDE, up = o + w * STRIDE;
      const mix = (to: Vector3, at: number) => to.set(...[0, 1, 2].map((q) => d[o + at + q] * (1 - f - g + f * g) + d[right + at + q] * f * (1 - g) + d[up + at + q] * (1 - f) * g + d[up + STRIDE + at + q] * f * g) as [number, number, number]);
      mix(p0, 0); mix(p1, 3); mix(n0, 6).normalize(); mix(n1, 9).normalize();
      let sign = 1;
      if (k.wrap) {
        m.set(0, 0, 0);
        for (let q = 0; q < k.columns; q++) { const r = (k.start + j * w + q) * STRIDE; m.x += d[r]; m.y += d[r + 1]; m.z += d[r + 2]; }
        sign = out.copy(p0).addScaledVector(m, -1 / k.columns).dot(n0) < 0 ? -1 : 1;
      } else if (n0.y < 0) sign = -1;
      n0.multiplyScalar(sign); n1.multiplyScalar(sign);
      return o;
    };
    const vertex = (from: number, a0: Vector3, a1: Vector3, change: (d: Float32Array, o: number) => void) => {
      this.room(1);
      const o = this.count++ * STRIDE;
      this.data.copyWithin(o, from, from + STRIDE);
      a0.toArray(this.data, o); a1.toArray(this.data, o + 3); n0.toArray(this.data, o + 6); n1.toArray(this.data, o + 9);
      change(this.data, o);
      return this.count - 1;
    };
    const bead = (from: number, r: number, lying: boolean) => {
      // On a skin water spreads into a dome, the flatter the larger; a ball there would be an eye.
      const low = lying ? 0.7 - 0.22 * Math.min(1, r / (0.022 * scale)) : 0.84, sink = lying ? 0.3 * low : 0;
      const c0 = p0.clone().addScaledVector(n0, r * sink), c1 = p1.clone().addScaledVector(n1, r * sink), rows = r > 0.012 * scale ? 7 : 4, around = rows + 3;
      const e = n0.clone(), y0 = new Vector3(Math.abs(e.y) > 0.9 ? 1 : 0, Math.abs(e.y) > 0.9 ? 0 : 1, 0).cross(e).normalize(), z0 = new Vector3().crossVectors(e, y0), first = this.count;
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= around; i++) {
        const b = j / rows * Math.PI, q = i / around * TAU;
        n0.copy(e).multiplyScalar(Math.cos(b)).addScaledVector(y0, Math.sin(b) * Math.cos(q)).addScaledVector(z0, Math.sin(b) * Math.sin(q));
        n1.copy(n0);
        x.copy(n0).multiplyScalar(r).addScaledVector(e, (low - 1) * r * Math.cos(b));
        if (lying) { n0.addScaledVector(e, (1 / low - 1) * Math.cos(b)).normalize(); n1.copy(n0); }
        vertex(from, a.copy(c0).add(x), b1.copy(c1).add(x), (d, o) => {
          for (let c = 16; c < 19; c++) d[o + c] = lying ? d[o + c] * 0.9 + 0.025 : 0.12 + 0.88 * d[o + c];
          d[o + 15] = 0; d[o + 19] = r; d[o + 20] = 1; d[o + 21] = lying ? 11 : 10; d[o + 22] = 0; d[o + 23] = 0; d[o + 28] = 0;
        });
        if (i && j) { const k = first + j * (around + 1) + i; this.index.push(k - around - 2, k - 1, k, k - around - 2, k, k - around - 1); }
      }
    };
    const total = Math.min(room, Math.round(woolly / scale ** 2 * 5200));
    let hairs = 0;
    if (woolly > 0) live.forEach((k, at) => {
      const share = Math.round(total * wool[at] / woolly);
      for (let q = 0; q < share; q++) {
        const from = find(k), fuzz = this.data[from + 22];
        if (this.data[from + 15] > 0.1 || fuzz < 0.12) continue;
        const l = scale * (0.012 + 0.032 * rand() ** 2) * (0.6 + fuzz), r = scale * 0.0011;
        const thin = !k.wrap && rand() < 0.5 ? -1 : 1;
        m.set(rand() - 0.5, rand() - 0.62, rand() - 0.5).multiplyScalar(1.1);
        const tip = (p: Vector3, e: Vector3) => p.clone().addScaledVector(out.copy(e).multiplyScalar(thin).add(m).normalize(), l);
        // Both feet stand on the root: the vertex stage opens them across the line of sight, by half the width in tissue x.
        const t0 = tip(p0, n0), t1 = tip(p1, n1), turn = (++hairs * 0.618034) % 1, pale = (side: number) => (d: Float32Array, o: number) => {
          for (let c = 16; c < 19; c++) d[o + c] = d[o + c] * 0.75 + 0.2;
          d[o + 12] = side * r; d[o + 13] = HAIR - turn;
          d[o + 15] = 0; d[o + 19] = 0.002; d[o + 20] = 0.35; d[o + 21] = 0; d[o + 22] = 0; d[o + 23] = 0;
        };
        const i0 = vertex(from, a.copy(p0), b1.copy(p1), pale(1)), i1 = vertex(from, a.copy(p0), b1.copy(p1), pale(-1)), i2 = vertex(from, t0, t1, pale(0));
        this.index.push(i0, i1, i2);
        if (rand() < 0.035 * wet) { p0.copy(t0); p1.copy(t1); bead(from, scale * (0.004 + 0.005 * rand()), false); }
      }
    });
    for (let q = 0; q < drops; q++) {
      let r = rand() * whole, at = 0;
      while (at < live.length - 1 && (r -= skin[at]) > 0) at++;
      if (!live[at]) break;
      const from = find(live[at]);
      if (this.data[from + 15] > 0.1 || n0.y < 0.1) continue;
      bead(from, scale * (0.0045 + 0.018 * rand() ** 5), true);
    }
    return this;
  }

  /**
   * Takes away what was woven at the pace SWEPT, with the drops that fell on it. Dew and down are shared out among all
   * that lies there: leaves that were simply left out would leave theirs to the plant, and it would no longer be the same.
   */
  sweep() {
    const stays = (vertex: number) => this.data[vertex * STRIDE + 31] !== SWEPT, thin = (list: number[]) => {
      let n = 0;
      for (let q = 0; q < list.length; q += 3) if (stays(list[q])) { list[n] = list[q]; list[n + 1] = list[q + 1]; list[n + 2] = list[q + 2]; n += 3; }
      list.length = n;
    };
    thin(this.index); thin(this.nets);
    return this;
  }

  /**
   * The same surfaces from every second row and column, where there are enough of them, and without
   * down and dew: for small maps and low tiers. It asks for no vertex of its own.
   */
  private thrifty(): number[] {
    const out: number[] = [];
    for (let q = 0; q < this.nets.length; q += 3) {
      const start = this.nets[q], columns = this.nets[q + 1], rows = this.nets[q + 2], w = columns + 1, tiny = columns === 2 && rows === 3, x = columns >= 12 || tiny ? 2 : 1, y = rows >= 12 || tiny ? 2 : 1;
      for (let j = 0; j < rows; j += y) for (let i = 0; i < columns; i += x) {
        const k = start + j * w + i, r = Math.min(x, columns - i), up = Math.min(y, rows - j) * w;
        out.push(k, k + r, k + up, k + r, k + r + up, k + up);
      }
    }
    return out;
  }

  /** `thrift` keeps the thrifty triangles behind the full ones: `userData.full` and `userData.thrifty` are the two draw ranges. */
  geometry(thrift = false): BufferGeometry {
    const g = new BufferGeometry();
    const buffer = new InterleavedBuffer(this.data.slice(0, this.count * STRIDE), STRIDE);
    const parts: [string, number, number][] = [
      ['position', 3, 0], ['closed', 3, 3], ['normal', 3, 6], ['closedNormal', 3, 9],
      ['tissue', 4, 12], ['ink', 4, 16], ['matter', 4, 20], ['motion', 4, 24], ['beat', 4, 28],
    ];
    for (const [name, size, offset] of parts) g.setAttribute(name, new InterleavedBufferAttribute(buffer, size, offset));
    const full = this.index.length, less = thrift ? this.thrifty() : [], index = new Uint32Array(full + less.length);
    index.set(this.index); index.set(less, full);
    g.setIndex(new Uint32BufferAttribute(index, 1));
    // How it was woven, for tools/joined.mjs: which rows are the two ends of a part.
    g.userData.nets = this.nets; g.userData.woven = full;
    if (thrift) {
      g.userData.full = [0, full]; g.userData.thrifty = [full, less.length];
      g.setDrawRange(0, full);
    }
    return g;
  }
}

export const UP = new Vector3(0, 1, 0);
