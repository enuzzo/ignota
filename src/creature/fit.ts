import { capsuleRadius, type ElementDef, type ElementKind } from './elements';
import type { Site } from './scatter';

/**
 * One placed element, before it becomes instance data. Its collision shape is a segment along
 * its axis over the def's [from, to] share of the length, with a radius that may swell to a
 * head (capsuleRadius).
 */
export interface Element {
  kind: ElementKind;
  variant: number;
  def: ElementDef;
  site: Site;
  root: [number, number, number];
  axis: [number, number, number];
  /** Normal of the skin at the root: leaning never takes an element below it. */
  normal: [number, number, number];
  length: number;
  radius: number;
  /** Per-element variety (0..1) for the shader. */
  rand: number;
  /** Explicitly placed by the body plan, independent of coat density. */
  structural?: boolean;
  /** Stable random rank for thinning the scattered coat. */
  rank: number;
  /** (pattern colour share, tip reach, stiffness, unused). */
  look: [number, number, number, number];
  /** How it moves of its own accord (motion/sway.ts ORGAN_MOTION): 0 only with the water. */
  motion: number;
  alive: boolean;
}

const LEAN_STEPS = [0.14, 0.28, 0.42, 0.56];

/** Closest parameters (s on p + s d1, t on q + t d2), both in [0, 1]. */
function closest(p: number[], d1: number[], q: number[], d2: number[]): [number, number] {
  const rx = p[0] - q[0], ry = p[1] - q[1], rz = p[2] - q[2];
  const a = d1[0] * d1[0] + d1[1] * d1[1] + d1[2] * d1[2];
  const e = d2[0] * d2[0] + d2[1] * d2[1] + d2[2] * d2[2];
  const f = d2[0] * rx + d2[1] * ry + d2[2] * rz;
  if (a < 1e-12 && e < 1e-12) return [0, 0];
  if (a < 1e-12) return [0, Math.min(Math.max(f / e, 0), 1)];
  const c = d1[0] * rx + d1[1] * ry + d1[2] * rz;
  if (e < 1e-12) return [Math.min(Math.max(-c / a, 0), 1), 0];
  const b = d1[0] * d2[0] + d1[1] * d2[1] + d1[2] * d2[2];
  const den = a * e - b * b;
  let s = den > 1e-9 * a * e ? Math.min(Math.max((b * f - c * e) / den, 0), 1) : 1;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = Math.min(Math.max(-c / a, 0), 1); } else if (t > 1) { t = 1; s = Math.min(Math.max((b - c) / a, 0), 1); }
  return [s, t];
}

/** Segment of an element: start point and direction (end minus start). */
function segment(e: Element): [number[], number[]] {
  const c = e.def.capsule, L = e.length;
  const p = [e.root[0] + e.axis[0] * L * c.from, e.root[1] + e.axis[1] * L * c.from, e.root[2] + e.axis[2] * L * c.from];
  const k = L * (c.to - c.from);
  return [p, [e.axis[0] * k, e.axis[1] * k, e.axis[2] * k]];
}

const radiusAt = (e: Element, s: number) => e.radius * capsuleRadius(e.def, e.def.capsule.from + (e.def.capsule.to - e.def.capsule.from) * s);

/**
 * Whether two elements cross, and where on `a` (0..1 along its segment), or -1. Near their
 * tips elements must keep a wider berth: the current sways them, and neighbours do not sway
 * quite alike.
 */
function clash(a: Element, b: Element): number {
  const [p, d1] = segment(a), [q, d2] = segment(b);
  const [s, t] = closest(p, d1, q, d2);
  const dx = p[0] + d1[0] * s - q[0] - d2[0] * t, dy = p[1] + d1[1] * s - q[1] - d2[1] * t, dz = p[2] + d1[2] * s - q[2] - d2[2] * t;
  const ra = radiusAt(a, s), rb = radiusAt(b, t);
  const gap = Math.hypot(dx, dy, dz) - ra - rb;
  const high = Math.max(s, t);
  // High up, room for the sway too: a share of the shorter length, less for stiff elements.
  const sway = high > 0.6 ? 0.06 * Math.min(a.length, b.length) * (1 - Math.min(a.def.stiff, b.def.stiff)) * (high - 0.6) / 0.4 : 0;
  const margin = (ra + rb) * (high > 0.6 ? 0.3 : 0.06) + sway;
  return gap < margin ? s : -1;
}

/** Numeric key of a grid cell. */
const cellKey = (x: number, y: number, z: number) => ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024);

/** Elements registered in every grid cell their padded box covers. */
class ElementGrid {
  private cells = new Map<number, number[]>();
  constructor(private elements: Element[], private size: number, pad: (e: Element) => number, part: (e: Element) => number = () => 1) {
    elements.forEach((e, i) => {
      if (!e.alive) return;
      const L = e.length * part(e), r = pad(e);
      const bx = e.root[0] + e.axis[0] * L, by = e.root[1] + e.axis[1] * L, bz = e.root[2] + e.axis[2] * L;
      const x0 = Math.floor((Math.min(e.root[0], bx) - r) / size), x1 = Math.floor((Math.max(e.root[0], bx) + r) / size);
      const y0 = Math.floor((Math.min(e.root[1], by) - r) / size), y1 = Math.floor((Math.max(e.root[1], by) + r) / size);
      const z0 = Math.floor((Math.min(e.root[2], bz) - r) / size), z1 = Math.floor((Math.max(e.root[2], bz) + r) / size);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
        const k = cellKey(x, y, z);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, (list = []));
        list.push(i);
      }
    });
  }

  /** Indices registered in the cells of a box. */
  inBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, visit: (i: number) => void) {
    const s = this.size;
    for (let x = Math.floor(x0 / s); x <= Math.floor(x1 / s); x++)
      for (let y = Math.floor(y0 / s); y <= Math.floor(y1 / s); y++)
        for (let z = Math.floor(z0 / s); z <= Math.floor(z1 / s); z++) {
          const list = this.cells.get(cellKey(x, y, z));
          if (list) for (const i of list) visit(i);
        }
  }

  /** Every other live element whose box shares a cell with `e`'s. */
  around(i: number, stamp: Int32Array, mark: number, visit: (k: number) => void) {
    const e = this.elements[i];
    const r = e.radius * 1.2;
    const bx = e.root[0] + e.axis[0] * e.length, by = e.root[1] + e.axis[1] * e.length, bz = e.root[2] + e.axis[2] * e.length;
    stamp[i] = mark;
    this.inBox(Math.min(e.root[0], bx) - r, Math.min(e.root[1], by) - r, Math.min(e.root[2], bz) - r,
      Math.max(e.root[0], bx) + r, Math.max(e.root[1], by) + r, Math.max(e.root[2], bz) + r, (k) => {
        if (stamp[k] === mark || !this.elements[k].alive) return;
        stamp[k] = mark;
        visit(k);
      });
  }
}

/** Rotates `v` about the root of `e` by `angle` towards `away` (unit, perpendicular to the axis). */
function leant(e: Element, away: number[], angle: number): [number, number, number] {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [e.axis[0] * c + away[0] * s, e.axis[1] * c + away[1] * s, e.axis[2] * c + away[2] * s];
}

/**
 * Construction-time clean-up of crossings the shader could never undo (roots are fixed). For
 * each crossing pair the smaller element gives way: it leans aside a little, or failing that
 * is cut shorter, or failing that is removed. A second pass removes any element that, having
 * moved, now crosses another.
 */
export function untangle(elements: Element[], cell: number) {
  const size = Math.max(cell, 1e-3);
  const pad = (e: Element) => e.radius * 1.2;
  let grid = new ElementGrid(elements, size, pad);
  const stamp = new Int32Array(elements.length).fill(-1);
  const changed = new Uint8Array(elements.length);
  let mark = 0;
  const weight = (e: Element) => e.length * e.radius;

  for (let i = 0; i < elements.length; i++) {
    if (!elements[i].alive) continue;
    grid.around(i, stamp, ++mark, (k) => {
      const a = elements[i];
      if (!a.alive || !elements[k].alive) return;
      const b = elements[k];
      const at = clash(a, b);
      if (at < 0) return;
      const [victim, other, where] = weight(a) <= weight(b) ? [a, b, at] : [b, a, clash(b, a)];
      changed[victim === a ? i : k] = 1;
      giveWay(victim, other, where);
    });
  }
  // Second pass on the ones that moved, against a fresh grid.
  grid = new ElementGrid(elements, size, pad);
  for (let i = 0; i < elements.length; i++) {
    if (!changed[i] || !elements[i].alive) continue;
    grid.around(i, stamp, ++mark, (k) => {
      if (elements[i].alive && clash(elements[i], elements[k]) >= 0) elements[i].alive = false;
    });
  }
}

function giveWay(v: Element, o: Element, where: number) {
  const supple = v.def.stiff < 0.8;
  if (supple) {
    // Away from the other's closest point, across v's own axis.
    const L = v.length;
    const mx = v.root[0] + v.axis[0] * L * Math.max(where, 0.3), my = v.root[1] + v.axis[1] * L * Math.max(where, 0.3), mz = v.root[2] + v.axis[2] * L * Math.max(where, 0.3);
    const [q, d] = segment(o);
    const dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-12;
    const t = Math.min(Math.max(((mx - q[0]) * d[0] + (my - q[1]) * d[1] + (mz - q[2]) * d[2]) / dd, 0), 1);
    let ax = mx - (q[0] + d[0] * t), ay = my - (q[1] + d[1] * t), az = mz - (q[2] + d[2] * t);
    const along = ax * v.axis[0] + ay * v.axis[1] + az * v.axis[2];
    ax -= v.axis[0] * along; ay -= v.axis[1] * along; az -= v.axis[2] * along;
    const len = Math.hypot(ax, ay, az);
    if (len > 1e-9) {
      const away = [ax / len, ay / len, az / len];
      const rest = v.axis;
      for (const angle of LEAN_STEPS) {
        const axis = leant(v, away, angle);
        if (axis[0] * v.normal[0] + axis[1] * v.normal[1] + axis[2] * v.normal[2] < 0.35) break;
        v.axis = axis;
        if (clash(v, o) < 0) return;
        v.axis = rest;
      }
    }
  }
  // Shorter (round things smaller, whole), down to a share of the first size.
  const length = v.length, radius = v.radius;
  const uniform = v.def.stretch === null;
  const least = uniform ? 0.5 * length : Math.max(0.3 * length, 2.2 * radius);
  for (let f = 0.85; length * f >= least; f *= 0.85) {
    v.length = length * f;
    if (uniform) v.radius = radius * f;
    if (clash(v, o) < 0) return;
  }
  v.length = length;
  v.radius = radius;
  v.alive = false;
}

/**
 * Free room near the skin: for a point, the distance to the nearest element's surface, less
 * the room that element needs to sway at that height. Only the lower part of each element
 * (within `low` of its root) counts: the carpet lies on the skin.
 */
export class Room {
  private grid: ElementGrid;
  constructor(private elements: Element[], cell: number, low: number) {
    this.grid = new ElementGrid(elements, cell, (e) => e.radius * 1.2 + 0.25 * low * (1 - e.def.stiff), (e) => Math.min(1, low / Math.max(e.length, 1e-6)));
  }

  free(x: number, y: number, z: number, want: number): number {
    let room = want;
    const elements = this.elements;
    this.grid.inBox(x - want, y - want, z - want, x + want, y + want, z + want, (i) => {
      const e = elements[i];
      if (!e.alive) return;
      const c = e.def.capsule, L = e.length, k = L * (c.to - c.from);
      const px = e.root[0] + e.axis[0] * L * c.from, py = e.root[1] + e.axis[1] * L * c.from, pz = e.root[2] + e.axis[2] * L * c.from;
      const s = k > 1e-9 ? Math.min(Math.max(((x - px) * e.axis[0] + (y - py) * e.axis[1] + (z - pz) * e.axis[2]) / k, 0), 1) : 0;
      const dx = x - px - e.axis[0] * k * s, dy = y - py - e.axis[1] * k * s, dz = z - pz - e.axis[2] * k * s;
      const t = c.from + (c.to - c.from) * s;
      const free = Math.sqrt(dx * dx + dy * dy + dz * dz) - e.radius * capsuleRadius(e.def, t) - 0.25 * t * L * (1 - e.def.stiff);
      if (free < room) room = free;
    });
    return room;
  }
}
