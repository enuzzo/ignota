import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Vector3 } from 'three/webgpu';
import { curlPlane } from '../motion/rig';
import { SLICE, whole, type Slices } from '../slices';
import { basis, hyp, newPaint, newSample, type Body, type Paint, type Part, type Role, type SurfaceSample } from './parts';

/**
 * Anatomy: parts that may be any closed surface (a keeled whorl, an overlapping scute, a pleated
 * gill, a mantle with a rolled lip), each with pigment and tissue of its own at every point.
 *
 * The older parts (parts.ts) are plain tubes, lathes and blobs that a coat of organs dresses.
 * Here the form itself is the animal, so relief lives in the mesh: a part is a function
 * (u, around) to a point, normals come from the grid, and `paint` says what the tissue is there.
 */

const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);

export interface SkinSpec {
  role?: Role;
  rows: number;
  sides: number;
  k?: number;
  at(u: number, a: number, out: number[]): void;
  /** The point the flesh draws towards, and the thickness of the part there. */
  core(u: number, a: number, out: number[]): void;
  thick(u: number, a: number): number;
  free?: number | ((u: number) => number);
  /** Place along the creature: a number holds the whole part at one place of the stroke. */
  g?: number | ((u: number) => number);
  paint?(u: number, a: number, at: SurfaceSample, out: Paint): void;
  /** Balls (x, y, z, r) that stand for the part when others ask how near it is. */
  balls: number[];
  /** Row spacing: 'even', or 'ends' to gather rows at both ends (round tips). */
  spread?: 'even' | 'ends';
  selfRoom?: boolean;
}

export function skinPart(o: SkinSpec): Part {
  const p = [0, 0, 0], q = [0, 0, 0], r = [0, 0, 0], s = [0, 0, 0], c = [0, 0, 0];
  const free = typeof o.free === 'function' ? o.free : () => (o.free as number | undefined) ?? 1;
  const g = o.g === undefined ? undefined : typeof o.g === 'function' ? o.g : () => o.g as number;
  const B = o.balls;
  let cx = 0, cy = 0, cz = 0, br = 0;
  const n = B.length / 4;
  for (let i = 0; i < B.length; i += 4) { cx += B[i] / n; cy += B[i + 1] / n; cz += B[i + 2] / n; }
  for (let i = 0; i < B.length; i += 4) br = Math.max(br, hyp(B[i] - cx, B[i + 1] - cy, B[i + 2] - cz) + B[i + 3]);
  const sample = (u: number, a: number, out: SurfaceSample) => {
    const e = 0.003, u0 = Math.max(u - e, 0), u1 = Math.min(u + e, 1), da = 0.012;
    o.at(u1, a, p); o.at(u0, a, q);
    let tx = p[0] - q[0], ty = p[1] - q[1], tz = p[2] - q[2];
    const lu = hyp(tx, ty, tz) || 1e-6;
    // Near a pole the ring shrinks to nothing: read its direction a little further in.
    const ua = clamp(u, 0.004, 0.996);
    o.at(ua, a + da, r); o.at(ua, a - da, s);
    let ax = r[0] - s[0], ay = r[1] - s[1], az = r[2] - s[2];
    const la = hyp(ax, ay, az) || 1e-6;
    let nx = ay * tz - az * ty, ny = az * tx - ax * tz, nz = ax * ty - ay * tx;
    const l = hyp(nx, ny, nz) || 1e-9;
    nx /= l; ny /= l; nz /= l;
    o.at(u, a, p); o.core(u, a, c);
    out.px = p[0]; out.py = p[1]; out.pz = p[2];
    out.nx = nx; out.ny = ny; out.nz = nz;
    out.cx = c[0]; out.cy = c[1]; out.cz = c[2];
    out.tx = tx / lu; out.ty = ty / lu; out.tz = tz / lu;
    out.ax = ax / la; out.ay = ay / la; out.az = az / la;
    out.r = Math.max(o.thick(u, a), 1e-4);
    out.lu = lu / (u1 - u0); out.la = la / (2 * da);
    out.f = free(u); out.k = o.k ?? 0;
    if (g) out.g = g(u);
    return out;
  };
  const site = (u: number, a: number, out: SurfaceSample) => {
    o.core(u, a, c);
    out.cx = c[0]; out.cy = c[1]; out.cz = c[2];
    out.r = Math.max(o.thick(u, a), 1e-4);
    out.f = free(u); out.k = o.k ?? 0;
    if (g) out.g = g(u);
  };
  const sd = (x: number, y: number, z: number) => {
    let d = Infinity;
    for (let i = 0; i < B.length; i += 4) d = Math.min(d, hyp(x - B[i], y - B[i + 1], z - B[i + 2]) - B[i + 3]);
    return d;
  };
  return {
    role: o.role ?? 'body', rows: o.rows, sides: o.sides, sample, sd, site, at: o.at, paint: o.paint, ownG: !!g, selfRoom: o.selfRoom,
    rowU: o.spread === 'ends' ? (i, rows) => 0.5 - 0.5 * Math.cos((i / rows) * Math.PI) : undefined,
    bound: { x: cx, y: cy, z: cz, r: br },
  };
}

// ---------------------------------------------------------------------------------------
// A section swept along a line

export interface SweepSpec extends Omit<SkinSpec, 'at' | 'core' | 'thick' | 'balls'> {
  points: Vector3[];
  /** Which way the section's first axis points (a back, a keel): one direction, or one per point. */
  dorsal?: Vector3 | ((i: number, tangent: Vector3) => Vector3);
  /** Offsets of the skin from the line at (u, around), world units: along dorsal, side, tangent. */
  section(u: number, a: number, out: number[]): void;
  /** Mean radius at u: sizes organs, tissue thickness and the balls. */
  radius(u: number): number;
  balls?: number;
  /** Place on the line (0..1) of a row at u, for skins that turn back on themselves (the inside of a mouth). */
  line?(u: number): number;
  /** Measure the line by its points instead of by length (points already spaced as the rows should be). */
  byPoint?: boolean;
}

export interface Sweep extends Part {
  /** Length of the line. */
  length: number;
  /** Point, tangent, dorsal and side of the line at a place on it (0..1). */
  frame(u: number): { point: Vector3; tangent: Vector3; dorsal: Vector3; side: Vector3 };
}

export function sweep(o: SweepSpec): Sweep {
  const n = o.points.length;
  const F = new Float64Array(n * 12), arc = new Float64Array(n);
  const t = new Vector3(), d = new Vector3(), b = new Vector3(), back = new Vector3();
  for (let i = 0; i < n; i++) {
    const p = o.points[i];
    if (i > 0) arc[i] = arc[i - 1] + p.distanceTo(o.points[i - 1]);
    t.subVectors(o.points[Math.min(i + 1, n - 1)], o.points[Math.max(i - 1, 0)]).normalize();
    if (o.dorsal) d.copy(typeof o.dorsal === 'function' ? o.dorsal(i, t) : o.dorsal);
    else if (i === 0) d.copy(basis(t)[0]);
    d.addScaledVector(t, -d.dot(t));
    if (d.lengthSq() < 1e-8) d.copy(basis(t)[0]);
    d.normalize();
    // A line that curls past the direction of its back would turn over there, and pinch to a thread between two points.
    if (i > 0 && typeof o.dorsal !== 'function' && d.dot(back) < 0) d.negate();
    back.copy(d);
    b.crossVectors(t, d);
    F.set([p.x, p.y, p.z, t.x, t.y, t.z, d.x, d.y, d.z, b.x, b.y, b.z], i * 12);
  }
  const length = arc[n - 1] || 1;
  if (o.byPoint) for (let i = 0; i < n; i++) arc[i] = i;
  const total = arc[n - 1], line = o.line ?? ((u: number) => u);
  const f = new Float64Array(12);
  let last = -1;
  const seek = (u: number) => {
    if (u === last) return;
    last = u;
    const s = clamp(u, 0, 1) * total;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arc[m] <= s) lo = m; else hi = m; }
    const k = clamp((s - arc[lo]) / Math.max(arc[hi] - arc[lo], 1e-9), 0, 1), A = lo * 12, B = hi * 12;
    for (let j = 0; j < 12; j++) f[j] = F[A + j] * (1 - k) + F[B + j] * k;
  };
  const w = [0, 0, 0];
  const at = (u: number, a: number, out: number[]) => {
    seek(line(u));
    w[2] = 0;
    o.section(u, a, w);
    for (let j = 0; j < 3; j++) out[j] = f[j] + f[6 + j] * w[0] + f[9 + j] * w[1] + f[3 + j] * w[2];
  };
  const balls: number[] = [], count = o.balls ?? Math.min(Math.max(Math.ceil(length / Math.max(o.radius(0.5), 0.02)), 4), 40);
  for (let i = 0; i <= count; i++) { seek(line(i / count)); balls.push(f[0], f[1], f[2], o.radius(i / count)); }
  last = -1;
  const part = skinPart({ ...o, at, balls, core: (u, _a, out) => { seek(line(u)); out[0] = f[0]; out[1] = f[1]; out[2] = f[2]; }, thick: (u) => o.radius(u) });
  return Object.assign(part, {
    length,
    frame(u: number) {
      seek(u);
      return { point: new Vector3(f[0], f[1], f[2]), tangent: new Vector3(f[3], f[4], f[5]).normalize(), dorsal: new Vector3(f[6], f[7], f[8]).normalize(), side: new Vector3(f[9], f[10], f[11]).normalize() };
    },
  });
}

/** Radius share that rounds an end of a line: `u` from that end, over `r` of a length `L`. */
export const round = (u: number, L: number, r: number) => {
  const q = clamp(1 - (u * L) / Math.max(r, 1e-5), 0, 1);
  return Math.sqrt(1 - q * q);
};

// ---------------------------------------------------------------------------------------
// The mesh

const STRIDE = 26;
const LAYOUT: [string, number, number][] = [
  ['position', 3, 0], ['normal', 3, 3], ['centre', 3, 6], ['along', 2, 9], ['part', 2, 11],
  ['tint', 4, 13], ['tissue', 4, 17], ['flex', 4, 21], ['grow', 1, 25],
];

/**
 * All parts in one mesh, in the order given: on a clear animal the organs inside come before the
 * mantle that covers them. One interleaved buffer, because WebGPU takes eight vertex buffers a draw.
 * `rigged`: the skin is tied to the joints of the animal (motion/rig.ts) instead of its flex.
 */
export const tissueMesh = (body: Body, rigged = false): BufferGeometry => whole(meshTissue(body, rigged));

export function* meshTissue(body: Body, rigged = false): Slices<BufferGeometry> {
  let count = 0, indices = 0;
  for (const p of body.parts) { count += (p.rows + 1) * (p.sides + 1); indices += p.rows * p.sides * 6; }
  const data = new Float32Array(count * STRIDE), index = new Uint32Array(indices);
  const s = newSample(), paint = newPaint(), blank = newPaint(), x = [0, 0, 0], tie = new Array<number>(12), line = new Vector3(), curls = new Vector3();
  let v = 0, w = 0, rested = 0;
  for (const [pi, p] of body.parts.entries()) {
    const base = v, R = p.rows, S = p.sides, row = S + 1;
    const rowU = (i: number) => (p.rowU ? p.rowU(i, R) : i / R);
    const pos = new Float64Array((R + 1) * row * 3);
    if (p.at) for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) {
      p.at(rowU(i), ((j % S) / S) * TAU, x);
      pos.set(x, (i * row + j) * 3);
    }
    const ring = (i: number, j: number, out: number[]) => {
      const a = (i * row + ((j + 1) % S)) * 3, b = (i * row + ((j - 1 + S) % S)) * 3;
      out[0] = pos[a] - pos[b]; out[1] = pos[a + 1] - pos[b + 1]; out[2] = pos[a + 2] - pos[b + 2];
      return hyp(out[0], out[1], out[2]);
    };
    const da = [0, 0, 0];
    for (let i = 0; i <= R; i++) {
      if (v - rested > SLICE) { yield; rested = v; }
      const u = rowU(i);
      for (let j = 0; j <= S; j++, v++) {
        const around = (j / S) * TAU, o = v * STRIDE;
        if (!p.at || !p.site) body.sample(pi, u, around, s);
        if (p.at) {
          const k = (i * row + j) * 3, a = (Math.min(i + 1, R) * row + j) * 3, b = (Math.max(p.born && i % p.run! === 1 ? i : i - 1, 0) * row + j) * 3;
          if (ring(i, j, da) < 1e-5) ring(i === 0 ? 1 : i === R ? R - 1 : i, j, da);
          const tx = pos[a] - pos[b], ty = pos[a + 1] - pos[b + 1], tz = pos[a + 2] - pos[b + 2];
          const nx = da[1] * tz - da[2] * ty, ny = da[2] * tx - da[0] * tz, nz = da[0] * ty - da[1] * tx, l = hyp(nx, ny, nz);
          s.px = pos[k]; s.py = pos[k + 1]; s.pz = pos[k + 2];
          if (p.site) { p.site(u, around, s); s.part = pi; if (!p.ownG) s.g = body.place(s.px, s.py, s.pz); }
          if (l > 1e-14) { s.nx = nx / l; s.ny = ny / l; s.nz = nz / l; }
          if (p.face) {
            p.face(u, around, tie); const q = tie[3];
            if (q > 0) { const fx = s.nx * (1 - q) + tie[0] * q, fy = s.ny * (1 - q) + tie[1] * q, fz = s.nz * (1 - q) + tie[2] * q, f = hyp(fx, fy, fz) || 1; s.nx = fx / f; s.ny = fy / f; s.nz = fz / f; }
          }
        }
        Object.assign(paint, blank);
        p.paint?.(u, around, s, paint);
        // Written one by one: a short array for each vertex cost more than the vertex.
        data[o] = s.px; data[o + 1] = s.py; data[o + 2] = s.pz; data[o + 3] = s.nx; data[o + 4] = s.ny; data[o + 5] = s.nz;
        data[o + 6] = s.cx; data[o + 7] = s.cy; data[o + 8] = s.cz; data[o + 9] = s.g; data[o + 10] = around; data[o + 11] = s.f; data[o + 12] = s.r;
        data[o + 13] = paint.mark; data[o + 14] = paint.deep; data[o + 15] = paint.pale; data[o + 16] = paint.tip;
        data[o + 17] = paint.thin; data[o + 18] = paint.shell; data[o + 19] = paint.hollow; data[o + 20] = paint.glow;
        data[o + 21] = paint.fx; data[o + 22] = paint.fy; data[o + 23] = paint.fz; data[o + 24] = paint.phase; data[o + 25] = paint.grow;
        if (rigged && p.joint) { p.joint(u, around, tie); for (let k = 0; k < 3; k++) data[o + 6 + k] = tie[k]; }
        else if (rigged && p.furl) {
          // The root rides on the body, whatever the cirrus does: its place there goes with the row, its freedom with the plane.
          p.furl(u, around, tie);
          const plane = curlPlane(line.fromArray(tie, 4), curls.fromArray(tie, 9));
          for (let k = 0; k < 3; k++) { data[o + 6 + k] = tie[k]; data[o + 21 + k] = tie[4 + k]; }
          data[o + 9] = tie[3]; data[o + 24] = tie[7] + 0.99 * Math.min(Math.max(body.place(tie[0], tie[1], tie[2]), 0), 1); data[o + 11] = plane + 0.99 * Math.min(Math.max(tie[8], 0), 1);
        }
      }
    }
    // A point where a whole ring meets takes one normal, so round tips carry no star.
    for (const i of [0, R]) {
      const a = (i * row) * 3, b = (i * row + (S >> 1)) * 3;
      if (!p.at || hyp(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]) > 1e-4) continue;
      let nx = 0, ny = 0, nz = 0;
      for (let j = 0; j < S; j++) { const o = (base + i * row + j) * STRIDE + 3; nx += data[o]; ny += data[o + 1]; nz += data[o + 2]; }
      const l = hyp(nx, ny, nz) || 1;
      for (let j = 0; j <= S; j++) data.set([nx / l, ny / l, nz / l], (base + i * row + j) * STRIDE + 3);
    }
    if (p.sliver) {
      for (let i = 0, a = base; i <= R; i++, a += row) { index.set([a, a + 1, a + 2, a, a + 2, a + 1], w); w += 6; }
      continue;
    }
    // A ring that is one point has no side to draw: a thicket is a third such rings, two at every stem.
    const point = (i: number) => {
      const a = (base + i * row) * STRIDE, b = a + STRIDE, c = a + (S >> 1) * STRIDE;
      return data[a] === data[b] && data[a + 1] === data[b + 1] && data[a + 2] === data[b + 2] && data[a] === data[c] && data[a + 1] === data[c + 1] && data[a + 2] === data[c + 2];
    };
    for (let i = 0, shut = point(0); i < R; i++) {
      const next = point(i + 1);
      // What closes the foot of a stem lies inside the body it is born from.
      if (p.born && i % p.run! === 0) { shut = next; continue; }
      if (!shut || !next) for (let j = 0; j < S; j++) {
        const a = base + i * row + j, b = a + row;
        if (!shut) { index[w++] = a; index[w++] = a + 1; index[w++] = b; }
        if (!next) { index[w++] = a + 1; index[w++] = b + 1; index[w++] = b; }
      }
      shut = next;
    }
  }
  const geometry = new BufferGeometry(), buffer = new InterleavedBuffer(data, STRIDE);
  for (const [name, size, offset] of LAYOUT) geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, size, offset));
  geometry.setIndex(new BufferAttribute(index.slice(0, w), 1));
  return geometry;
}

/**
 * Share of the sky each point of a part sees past the other parts (and past itself, where it is
 * coiled): what darkens the joint where a limb leaves the body and the gap between two plates.
 */
export function skyPast(body: Body, own: number, reach: number): (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number {
  const me = body.parts[own], far = reach * 1.05;
  const near = body.parts.filter((p, i) => !p.sliver && !(p.glass && i !== own) && (i === own ? p.selfRoom : hyp(p.bound.x - me.bound.x, p.bound.y - me.bound.y, p.bound.z - me.bound.z) < p.bound.r + me.bound.r + far));
  return (x, y, z, nx, ny, nz) => {
    let shut = 0;
    for (let s = 1; s <= 3; s++) {
      const h = reach * s * s * 0.11, px = x + nx * h, py = y + ny * h, pz = z + nz * h;
      let d = h;
      for (const p of near) {
        const b = p.bound;
        const q = d + b.r, ex = px - b.x, ey = py - b.y, ez = pz - b.z;
        if (ex * ex + ey * ey + ez * ez >= q * q) continue;
        d = Math.min(d, p.sd(px, py, pz));
      }
      shut += clamp((h - Math.max(d, 0)) / h, 0, 1) * (s === 1 ? 0.45 : s === 2 ? 0.33 : 0.22);
    }
    return Math.max(1 - shut * 0.95, 0.06);
  };
}
