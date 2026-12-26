import { BufferAttribute, BufferGeometry, Vector3 } from 'three/webgpu';
import type { Den } from '../motion/den';
import type { Crust } from './plans/stonecover';
import { SLICE, whole, type Slices } from '../slices';

/** Length of (x, y, z): Math.hypot is several times slower in V8, and this is a hot path. */
export function hyp(x: number, y: number, z = 0): number {
  return Math.sqrt(x * x + y * y + z * z);
}

/**
 * Body parts. A creature's body is a few parts (a tube along a curve, a surface of revolution
 * that may fold over a lip and run back down inside, a cluster of blended balls), each one a
 * surface answering "where is the skin at (u, around)?" with the same flat sample. The scatter
 * sows over all of them at once, the coat asks each sample which zone it is in, and the body
 * mesh is the parts' grids merged into one draw.
 *
 * Every part also answers a signed distance (negative inside its flesh), so a root that falls
 * inside a neighbouring part is dropped and an element growing into one is shortened.
 */

/** A surface point, flat (no allocation in the hot loops). */
export interface SurfaceSample {
  /** Point and outward normal. */
  px: number; py: number; pz: number;
  nx: number; ny: number; nz: number;
  /** The point the flesh draws towards when it contracts (axis or spine point, ball centre). */
  cx: number; cy: number; cz: number;
  /** Unit directions of growing u and of growing around. */
  tx: number; ty: number; tz: number;
  ax: number; ay: number; az: number;
  /** Local thickness of the part: elements are sized against it. */
  r: number;
  /** Length on the skin per unit of u, and per radian around. */
  lu: number; la: number;
  /** Place along the whole creature, 0 head or top to 1 tail or base (motion and pattern). */
  g: number;
  /** Freedom: 0 where the part is anchored (it does not follow the stroke), 1 free. */
  f: number;
  /** Part index, and a piece within the part (ball of a cluster, branch). */
  part: number; k: number;
}

export const newSample = (): SurfaceSample => ({
  px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 1, cx: 0, cy: 0, cz: 0, tx: 1, ty: 0, tz: 0, ax: 0, ay: 1, az: 0,
  r: 0, lu: 1, la: 1, g: 0, f: 1, part: 0, k: 0,
});

export const copySample = (s: SurfaceSample): SurfaceSample => ({ ...s });

export type Role = 'body' | 'foot' | 'column' | 'disc' | 'bell' | 'manubrium' | 'cluster' | 'neck' | 'bulbs' | 'pebble' | 'stalk';

export interface Part {
  /** Small life on the stone under an animal, not the animal: it goes where the stone goes. */
  lodger?: boolean;
  /** Which animal of a colony it belongs to, the eldest first (0). */
  who?: number;
  /** Left out when the animal was set down: the sediment covered all but a scrap of it (holdfast.ts). */
  out?: boolean;
  /** On the first stone of a colony: how that stone lies (plans/reef.ts), for the rock around it (holdfast.ts). */
  habit?: string;
  /** On a stone: the numbers its cover was painted with, for the rock poured round it. */
  crust?: Crust;
  role: Role;
  /** Mesh grid: rows along u, sides around. */
  rows: number;
  sides: number;
  /** Not a skin but a bunch of hairs (plans/kit.ts, `slivers`): each row is a triangle of its own, seen from both sides. */
  sliver?: boolean;
  /** Clear as water: it takes no light from what lies inside it or beside it. */
  glass?: boolean;
  /** Many stems in one grid (plans/kit.ts, `thicket`): how many rows each has. */
  run?: number;
  /** Its stems are born from a skin: the second row of each lies on it, and takes its normal from what is above. */
  born?: boolean;
  /** Where on its grid stem `k` is, `q` of the way along it: a place for something else to be born from. */
  along?(k: number, q: number): number;
  /** A part that was given a foot (plans/kit.ts, `grafted`): where its own `q` lies now. */
  grown?(q: number): number;
  /** The other way round: the `u` it had before its foot. */
  was?(u: number): number;
  /** Pigment longitude inherited from a parent surface at a branch. */
  longitude?(angle: number): number;
  /** u of mesh row i (default: even). */
  rowU?(i: number, rows: number): number;
  /** The fewest sides its stems are drawn with where the animal stands small (default 4). Four are square to the eye if a stem is thick. */
  least?: number;
  /** Fills `out` except `part`; `g` only if `ownG`. */
  sample(u: number, around: number, out: SurfaceSample): SurfaceSample;
  /** Signed distance to the part's skin, negative inside (approximate, exact near the skin). */
  sd(x: number, y: number, z: number): number;
  /** Bounding sphere. */
  bound: { x: number; y: number; z: number; r: number };
  /** The part sets `g` itself (the swimmer's spine coordinate). */
  ownG?: boolean;
  /** Elements on this part also measure their room against the part itself (valleys between balls). */
  selfRoom?: boolean;
  /**
   * Extra per-vertex values of the body mesh (attribute `aux`), at (u, around): light the flesh
   * gives off (a gut glowing through clear tissue), and a curl (weight along a tendril, then the
   * distance from the y axis and the height of the point it curls about). The curler material
   * reads these as rim pigment, lift, delay and signed slope instead. Zero when absent.
   */
  aux?(u: number, around: number, out: number[]): void;
  /** Position only, for parts that are any closed surface (anatomy.ts): the mesh takes its normals from the grid. */
  at?(u: number, around: number, out: number[]): void;
  /** The rest of a sample (centre, thickness, freedom, place) without the skin: what the mesh needs besides `at`. */
  site?(u: number, around: number, out: SurfaceSample): void;
  /** Threads and arms: the point the organ at u is attached at (x, y, z), and how far along it u is, world units. */
  hold?(u: number, out: number[]): void;
  /** Of a thicket: the point of stem `k` at `q` of its line, on the straight way from ring to ring as it is drawn. What stands on the true curve stands beside a stem that bends hard. */
  line?(k: number, q: number, out: Vector3): Vector3;
  /** How far along stem `k` that point is, counted as `hold` counts. */
  far?(k: number, q: number): number;
  /** Of an organ born from a skin: that place, and how far this ring still lies in it (1 on the skin, 0 from the neck on). */
  root?(u: number): { on: { host: Part; u: number; a: number }; w: number } | undefined;
  /** The tube the organ at u shoots into at a touch (motion/den.ts): one object for each tube. */
  den?(u: number): Den;
  /** Of an animal with joints (motion/rig.ts, way 1): the two bones that carry the skin here, and the share of the second. */
  joint?(u: number, around: number, out: number[]): void;
  /** What this is, for the check of joints (tools/crust-check.mjs): the organ, its place in the row, its side. */
  tag?: [organ: string, row: number, side: number];
  /** Of an animal with cirri (way 2): the root of the cirrus (3), how far along it (1), its line times its length (3), its row, how free the root is, the side it curls to (3). */
  furl?(u: number, around: number, out: number[]): void;
  /** Where the skin is shared with a neighbour: which way the common surface looks (3), and how much of that to take (0..1), or the seam would show as a crease in the light. */
  face?(u: number, around: number, out: number[]): void;
  /** Anatomical pigment and tissue at a point (anatomy.ts `Paint`), read by tissue plans only. */
  paint?(u: number, around: number, at: SurfaceSample, out: Paint): void;
}

/**
 * What a point of a body is made of, as its anatomy says (a groove between two plates, the
 * translucent edge of a gill, the band on a spine), besides the livery of the whole animal.
 */
export interface Paint {
  /** Shares of the four pigments laid over the skin colour, 0..1, in this order. */
  mark: number; deep: number; pale: number; tip: number;
  /** 0 a thick body, 1 a membrane: light crosses it, and it shows what lies behind on clear animals. */
  thin: number;
  /** 0 soft tissue, 1 mineral or horn: harder, glossier, no wrinkles. */
  shell: number;
  /** Depth in a groove or a fold, 0 open to 1 deep: loses sky, pools pigment. */
  hollow: number;
  /** Light of its own. */
  glow: number;
  /** Own movement: how far the point travels each way (creature space), and its place in the cycle, radians. */
  fx: number; fy: number; fz: number; phase: number;
  /** Growth coordinate, world units: fine lines are laid across it. 0 for none. */
  grow: number;
}

export const newPaint = (): Paint => ({ mark: 0, deep: 0, pale: 0, tip: 0, thin: 0, shell: 0, hollow: 0, glow: 0, fx: 0, fy: 0, fz: 0, phase: 0, grow: 0 });

const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Two unit vectors perpendicular to `axis` and to each other. */
export function basis(axis: Vector3): [Vector3, Vector3] {
  const ref = Math.abs(axis.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const e1 = new Vector3().crossVectors(axis, ref).normalize();
  const e2 = new Vector3().crossVectors(axis, e1).normalize();
  return [e1, e2];
}

// ---------------------------------------------------------------------------------------
// Tube along a polyline

export interface TubeOptions {
  role: Role;
  points: Vector3[];
  /** Radius at (u along the arc, around). */
  radius(u: number, around: number): number;
  free(u: number): number;
  rows?: number;
  sides?: number;
  /** Piece index reported in samples. */
  k?: number;
  /** Balls down the axis for the signed distance (default 48): long thin tubes need more. */
  balls?: number;
}

/** A tube swept along a polyline, frames carried by parallel transport, u by arc length. */
export function tubePart(o: TubeOptions): Part {
  const n = o.points.length;
  const P = new Float64Array(n * 3), T = new Float64Array(n * 3), N = new Float64Array(n * 3), B = new Float64Array(n * 3);
  const arc = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = o.points[i];
    P.set([p.x, p.y, p.z], i * 3);
    if (i > 0) arc[i] = arc[i - 1] + p.distanceTo(o.points[i - 1]);
  }
  const total = arc[n - 1] || 1;
  const t = new Vector3(), nrm = new Vector3(), tmp = new Vector3();
  for (let i = 0; i < n; i++) {
    const a = o.points[Math.max(i - 1, 0)], b = o.points[Math.min(i + 1, n - 1)];
    t.subVectors(b, a).normalize();
    if (i === 0) nrm.copy(basis(t)[0]);
    else nrm.addScaledVector(t, -nrm.dot(t)).normalize();
    tmp.crossVectors(t, nrm);
    T.set([t.x, t.y, t.z], i * 3); N.set([nrm.x, nrm.y, nrm.z], i * 3); B.set([tmp.x, tmp.y, tmp.z], i * 3);
  }
  // u (arc share) to polyline index.
  const at = (u: number): [number, number] => {
    const s = clamp(u, 0, 1) * total;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (arc[mid] <= s) lo = mid; else hi = mid; }
    const f = (s - arc[lo]) / Math.max(arc[hi] - arc[lo], 1e-9);
    return [lo, clamp(f, 0, 1)];
  };
  const k = o.k ?? 0;
  const sample = (u: number, around: number, out: SurfaceSample) => {
    const [i, f] = at(u), a = i * 3, b = Math.min(i + 1, n - 1) * 3, g = 1 - f;
    let tx = T[a] * g + T[b] * f, ty = T[a + 1] * g + T[b + 1] * f, tz = T[a + 2] * g + T[b + 2] * f;
    let l = hyp(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    let nx = N[a] * g + N[b] * f, ny = N[a + 1] * g + N[b + 1] * f, nz = N[a + 2] * g + N[b + 2] * f;
    l = hyp(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
    const co = Math.cos(around), si = Math.sin(around);
    const dx = nx * co + bx * si, dy = ny * co + by * si, dz = nz * co + bz * si;
    const r = o.radius(u, around);
    const du = 0.004;
    const slope = (o.radius(Math.min(u + du, 1), around) - o.radius(Math.max(u - du, 0), around)) / (2 * du * total);
    out.cx = P[a] * g + P[b] * f; out.cy = P[a + 1] * g + P[b + 1] * f; out.cz = P[a + 2] * g + P[b + 2] * f;
    out.px = out.cx + dx * r; out.py = out.cy + dy * r; out.pz = out.cz + dz * r;
    let mx = dx - tx * slope, my = dy - ty * slope, mz = dz - tz * slope;
    l = hyp(mx, my, mz) || 1;
    out.nx = mx / l; out.ny = my / l; out.nz = mz / l;
    out.tx = tx; out.ty = ty; out.tz = tz;
    out.ax = -nx * si + bx * co; out.ay = -ny * si + by * co; out.az = -nz * si + bz * co;
    out.r = Math.max(r, 1e-4); out.lu = total; out.la = Math.max(r, 1e-4);
    out.f = o.free(u); out.k = k;
    return out;
  };
  // Distance: a union of balls down the axis (exact enough near the skin).
  const balls: number[] = [];
  const BALLS = o.balls ?? 48;
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i <= BALLS; i++) {
    const u = i / BALLS, [j, f] = at(u), a = j * 3, b = Math.min(j + 1, n - 1) * 3;
    const x = P[a] + (P[b] - P[a]) * f, y = P[a + 1] + (P[b + 1] - P[a + 1]) * f, z = P[a + 2] + (P[b + 2] - P[a + 2]) * f;
    balls.push(x, y, z, Math.max(o.radius(u, 0), o.radius(u, Math.PI / 2), o.radius(u, Math.PI), o.radius(u, 1.5 * Math.PI)));
    cx += x; cy += y; cz += z;
  }
  cx /= BALLS + 1; cy /= BALLS + 1; cz /= BALLS + 1;
  let br = 0;
  for (let i = 0; i < balls.length; i += 4) br = Math.max(br, hyp(balls[i] - cx, balls[i + 1] - cy, balls[i + 2] - cz) + balls[i + 3]);
  // Runs of eight balls with a bounding sphere each: a query skips a run that cannot be nearer.
  const RUN = 8, runs: number[] = [];
  for (let s = 0; s < balls.length; s += RUN * 4) {
    const e = Math.min(s + RUN * 4, balls.length);
    let mx = 0, my = 0, mz = 0, k = 0;
    for (let i = s; i < e; i += 4, k++) { mx += balls[i]; my += balls[i + 1]; mz += balls[i + 2]; }
    mx /= k; my /= k; mz /= k;
    let r = 0;
    for (let i = s; i < e; i += 4) r = Math.max(r, hyp(balls[i] - mx, balls[i + 1] - my, balls[i + 2] - mz) + balls[i + 3]);
    runs.push(mx, my, mz, r, s, e);
  }
  const sd = (x: number, y: number, z: number) => {
    let d = Infinity;
    for (let g = 0; g < runs.length; g += 6) {
      if (hyp(x - runs[g], y - runs[g + 1], z - runs[g + 2]) - runs[g + 3] >= d) continue;
      for (let i = runs[g + 4]; i < runs[g + 5]; i += 4) d = Math.min(d, hyp(x - balls[i], y - balls[i + 1], z - balls[i + 2]) - balls[i + 3]);
    }
    return d;
  };
  const gather = (i: number, rows: number) => 0.5 - 0.5 * Math.cos((i / rows) * Math.PI);
  return { role: o.role, rows: o.rows ?? 64, sides: o.sides ?? 20, rowU: gather, sample, sd, bound: { x: cx, y: cy, z: cz, r: br } };
}

// ---------------------------------------------------------------------------------------
// Surface of revolution

export interface RevolveOptions {
  role: Role;
  origin: Vector3;
  axis: Vector3;
  /** Profile in (x along the axis, r from it), from the axis back to the axis. Walked so the
   * outside is on the left: up the outside, over a lip, down an inner wall. */
  profile: { x: number; r: number }[];
  /** Radial relief (ribs, ripples) at (u, around), world units. */
  relief?(u: number, around: number, x: number): number;
  /** Thickness for sizing elements, and freedom, at (u, x along the axis). */
  thick(u: number, x: number): number;
  free(u: number, x: number): number;
  rows?: number;
  sides?: number;
}

export interface RevolvePart extends Part {
  /** u (arc share) of profile point i. */
  uOf(i: number): number;
  /** Axial and radial coordinates of a point. */
  local(x: number, y: number, z: number): [number, number];
}

export function revolvePart(o: RevolveOptions): RevolvePart {
  const pts = o.profile, n = pts.length;
  const arc = new Float64Array(n);
  for (let i = 1; i < n; i++) arc[i] = arc[i - 1] + hyp(pts[i].x - pts[i - 1].x, pts[i].r - pts[i - 1].r);
  const total = arc[n - 1] || 1;
  const A = o.axis.clone().normalize(), [E1, E2] = basis(A), O = o.origin;
  const at = (u: number): [number, number] => {
    const s = clamp(u, 0, 1) * total;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (arc[mid] <= s) lo = mid; else hi = mid; }
    return [lo, clamp((s - arc[lo]) / Math.max(arc[hi] - arc[lo], 1e-9), 0, 1)];
  };
  const relief = o.relief ?? (() => 0);
  const sample = (u: number, around: number, out: SurfaceSample) => {
    const [i, f] = at(u), p = pts[i], q = pts[Math.min(i + 1, n - 1)];
    const x = p.x + (q.x - p.x) * f, r0 = p.r + (q.r - p.r) * f;
    let dx = q.x - p.x, dr = q.r - p.r;
    const l = hyp(dx, dr) || 1; dx /= l; dr /= l;
    const rel = relief(u, around, x), rho = Math.max(r0 + rel, 0);
    const co = Math.cos(around), si = Math.sin(around);
    const Dx = E1.x * co + E2.x * si, Dy = E1.y * co + E2.y * si, Dz = E1.z * co + E2.z * si;
    const Wx = -E1.x * si + E2.x * co, Wy = -E1.y * si + E2.y * co, Wz = -E1.z * si + E2.z * co;
    out.cx = O.x + A.x * x; out.cy = O.y + A.y * x; out.cz = O.z + A.z * x;
    out.px = out.cx + Dx * rho; out.py = out.cy + Dy * rho; out.pz = out.cz + Dz * rho;
    // Profile tangent and normal (outside on the left), tilted by the relief's slopes.
    const tx = A.x * dx + Dx * dr, ty = A.y * dx + Dy * dr, tz = A.z * dx + Dz * dr;
    let nx = -A.x * dr + Dx * dx, ny = -A.y * dr + Dy * dx, nz = -A.z * dr + Dz * dx;
    if (o.relief) {
      const da = 0.01, du = 0.002;
      const sa = (relief(u, around + da, x) - relief(u, around - da, x)) / (2 * da * Math.max(rho, 0.02));
      const su = (relief(Math.min(u + du, 1), around, x + dx * du * total) - relief(Math.max(u - du, 0), around, x - dx * du * total)) / (2 * du * total);
      nx -= Wx * sa + tx * su; ny -= Wy * sa + ty * su; nz -= Wz * sa + tz * su;
    }
    const m = hyp(nx, ny, nz) || 1;
    out.nx = nx / m; out.ny = ny / m; out.nz = nz / m;
    out.tx = tx; out.ty = ty; out.tz = tz;
    out.ax = Wx; out.ay = Wy; out.az = Wz;
    out.r = o.thick(u, x); out.lu = total; out.la = Math.max(rho, 1e-3);
    out.f = o.free(u, x); out.k = 0;
    return out;
  };
  const local = (x: number, y: number, z: number): [number, number] => {
    const qx = x - O.x, qy = y - O.y, qz = z - O.z;
    const xa = qx * A.x + qy * A.y + qz * A.z;
    return [xa, hyp(qx - A.x * xa, qy - A.y * xa, qz - A.z * xa)];
  };
  let lo = Infinity, hi = -Infinity, rmax = 0;
  for (const p of pts) { lo = Math.min(lo, p.x); hi = Math.max(hi, p.x); rmax = Math.max(rmax, p.r); }
  const mid = (lo + hi) / 2;
  const bound = { x: O.x + A.x * mid, y: O.y + A.y * mid, z: O.z + A.z * mid, r: hyp((hi - lo) / 2, rmax) * 1.05 };
  const sd = (x: number, y: number, z: number) => {
    const far = hyp(x - bound.x, y - bound.y, z - bound.z) - bound.r;
    if (far > 0.05) return far;
    const [xa, ra] = local(x, y, z);
    let d = Infinity, inside = false;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const ex = q.x - p.x, er = q.r - p.r, L = ex * ex + er * er;
      const t = L > 1e-12 ? clamp(((xa - p.x) * ex + (ra - p.r) * er) / L, 0, 1) : 0;
      d = Math.min(d, hyp(xa - p.x - ex * t, ra - p.r - er * t));
      if ((p.r > ra) !== (q.r > ra) && xa < p.x + ((ra - p.r) / (q.r - p.r)) * ex) inside = !inside;
    }
    return inside ? -d : d;
  };
  return {
    role: o.role, rows: o.rows ?? 120, sides: o.sides ?? 72, sample, sd, bound, local,
    uOf: (i) => arc[clamp(i, 0, n - 1)] / total,
  };
}

// ---------------------------------------------------------------------------------------
// Blended balls (metaballs), ray-marched from a centre

export interface Lobe { c: Vector3; r: number; pole: Vector3 }

export interface LobesOptions {
  role: Role;
  /** A point inside, from which the whole surface is visible (star-shaped about it). */
  centre: Vector3;
  lobes: Lobe[];
  /** Squash along y (a pebble), 1 round. */
  flat?: number;
  /** Small lumps, as a share of the radius. */
  lumps?: number;
  lumpSeed?: number;
  free(k: number): number;
  rows?: number;
  sides?: number;
}

export interface LobesPart extends Part {
  lobes: Lobe[];
  /** The field: 1 on the skin, more inside. */
  field(x: number, y: number, z: number): number;
}

export function lobesPart(o: LobesOptions): LobesPart {
  const lobes = o.lobes, L = lobes.length, flat = o.flat ?? 1, iflat2 = 1 / (flat * flat);
  const C = new Float64Array(L * 4);
  lobes.forEach((b, i) => C.set([b.c.x, b.c.y, b.c.z, b.r], i * 4));
  const field = (x: number, y: number, z: number) => {
    let F = 0;
    for (let i = 0; i < L * 4; i += 4) {
      const dx = x - C[i], dy = y - C[i + 1], dz = z - C[i + 2];
      const q = (C[i + 3] * C[i + 3]) / (dx * dx + dy * dy * iflat2 + dz * dz + 1e-9);
      F += q * q;
    }
    return F;
  };
  const rows = o.rows ?? 64, sides = o.sides ?? 96;
  const NP = rows + 1, NA = sides;
  const O = o.centre;
  let far = 0, rmin = Infinity;
  for (const b of lobes) { far = Math.max(far, b.c.distanceTo(O) + b.r * Math.max(1, flat)); rmin = Math.min(rmin, b.r); }
  far *= 1.25;
  const lumps = o.lumps ?? 0, ls = (o.lumpSeed ?? 0) * 0.001;
  const radius = new Float64Array(NP * NA);
  const dir = (u: number, a: number, out: number[]) => {
    const th = u * Math.PI, s = Math.sin(th);
    out[0] = s * Math.cos(a); out[1] = Math.cos(th); out[2] = s * Math.sin(a);
    return out;
  };
  const d = [0, 0, 0];
  const step = 0.18 * rmin * Math.min(flat, 1);
  for (let i = 0; i < NP; i++) for (let j = 0; j < NA; j++) {
    dir(i / rows, (j / NA) * TAU, d);
    let t = far, hit = 0;
    while (t > 0) {
      if (field(O.x + d[0] * t, O.y + d[1] * t, O.z + d[2] * t) >= 1) { hit = t; break; }
      t -= step;
    }
    let a = Math.max(hit, 0), b = Math.min(hit + step, far);
    for (let k = 0; k < 10; k++) {
      const m = (a + b) / 2;
      if (field(O.x + d[0] * m, O.y + d[1] * m, O.z + d[2] * m) >= 1) a = m; else b = m;
    }
    const bump = lumps ? 1 + lumps * (0.6 * Math.sin(5.1 * d[0] + 3.3 * d[1] + ls) * Math.sin(4.3 * d[2] - 2.7 * d[0] + 2 * ls) + 0.4 * Math.sin(9.7 * d[1] + 7.9 * d[2] + 3 * ls)) : 1;
    radius[i * NA + j] = ((a + b) / 2) * bump;
  }
  const radiusAt = (u: number, a: number) => {
    const x = clamp(u, 0, 1) * rows, i = Math.min(Math.floor(x), rows - 1), fi = x - i;
    let y = ((a / TAU) % 1) * NA; if (y < 0) y += NA;
    const j = Math.floor(y) % NA, fj = y - Math.floor(y), j1 = (j + 1) % NA;
    const r0 = radius[i * NA + j] * (1 - fj) + radius[i * NA + j1] * fj;
    const r1 = radius[(i + 1) * NA + j] * (1 - fj) + radius[(i + 1) * NA + j1] * fj;
    return r0 * (1 - fi) + r1 * fi;
  };
  const sample = (u: number, around: number, out: SurfaceSample) => {
    dir(u, around, d);
    const R = radiusAt(u, around);
    const x = O.x + d[0] * R, y = O.y + d[1] * R, z = O.z + d[2] * R;
    out.px = x; out.py = y; out.pz = z;
    // Normal from the field's gradient; the piece is the ball that dominates here.
    let gx = 0, gy = 0, gz = 0, best = -1, kb = 0;
    for (let i = 0; i < L; i++) {
      const dx = x - C[i * 4], dy = y - C[i * 4 + 1], dz = z - C[i * 4 + 2], r = C[i * 4 + 3];
      const d2 = dx * dx + dy * dy * iflat2 + dz * dz + 1e-9;
      const w = (r * r * r * r) / (d2 * d2 * d2);
      gx += w * dx; gy += w * dy * iflat2; gz += w * dz;
      const q = (r * r) / d2;
      if (q > best) { best = q; kb = i; }
    }
    const l = hyp(gx, gy, gz) || 1;
    out.nx = gx / l; out.ny = gy / l; out.nz = gz / l;
    out.cx = C[kb * 4]; out.cy = C[kb * 4 + 1]; out.cz = C[kb * 4 + 2];
    const th = u * Math.PI;
    out.tx = Math.cos(th) * Math.cos(around); out.ty = -Math.sin(th); out.tz = Math.cos(th) * Math.sin(around);
    out.ax = -Math.sin(around); out.ay = 0; out.az = Math.cos(around);
    out.r = C[kb * 4 + 3]; out.lu = Math.PI * R; out.la = Math.max(R * Math.sin(th), 1e-3);
    out.f = o.free(kb); out.k = kb;
    return out;
  };
  const sd = (x: number, y: number, z: number) => {
    const F = field(x, y, z);
    if (F < 1e-6) return far;
    // A lone ball's field is (r / d)^4: its distance to the skin is r (F^-1/4 - 1).
    let best = 0, rb = rmin;
    for (let i = 0; i < L; i++) {
      const dx = x - C[i * 4], dy = y - C[i * 4 + 1], dz = z - C[i * 4 + 2], r = C[i * 4 + 3];
      const q = (r * r) / (dx * dx + dy * dy * iflat2 + dz * dz + 1e-9);
      if (q > best) { best = q; rb = r; }
    }
    return rb * Math.min(flat, 1) * (F ** -0.25 - 1);
  };
  return {
    role: o.role, rows, sides, sample, sd, lobes, field,
    bound: { x: O.x, y: O.y, z: O.z, r: far / 1.2 },
  };
}

// ---------------------------------------------------------------------------------------
// The body: parts together

export interface BodyAxis { origin: Vector3; dir: Vector3; length: number }

export class Body {
  /** Radius of the sphere about the origin that holds every part. */
  readonly reach: number;

  constructor(readonly parts: Part[], private axis: BodyAxis) {
    let reach = 0;
    for (const p of parts) reach = Math.max(reach, hyp(p.bound.x, p.bound.y, p.bound.z) + p.bound.r);
    this.reach = reach;
  }

  sample(part: number, u: number, around: number, out: SurfaceSample): SurfaceSample {
    const p = this.parts[part];
    p.sample(u, around, out);
    out.part = part;
    if (!p.ownG) out.g = this.place(out.px, out.py, out.pz);
    return out;
  }

  /** Place of a point along the creature's own axis, 0..1. */
  place(x: number, y: number, z: number): number {
    const a = this.axis;
    return clamp(((x - a.origin.x) * a.dir.x + (y - a.origin.y) * a.dir.y + (z - a.origin.z) * a.dir.z) / a.length, 0, 1);
  }

  /** True if the point lies deeper than `margin` inside a part other than `own`. */
  buried(x: number, y: number, z: number, own: number, margin: number): boolean {
    for (let i = 0; i < this.parts.length; i++) {
      if (i === own) continue;
      const b = this.parts[i].bound;
      if (hyp(x - b.x, y - b.y, z - b.z) > b.r + margin) continue;
      if (this.parts[i].sd(x, y, z) < -margin) return true;
    }
    return false;
  }

  /**
   * How far an element can grow from (p) along unit (d) before it nears another part, or, on
   * a part with `selfRoom`, before its own skin closes in (a valley between balls): `h` if free.
   */
  room(px: number, py: number, pz: number, dx: number, dy: number, dz: number, h: number, own: number, clear: number): number {
    const STEPS = 4;
    for (let s = 1; s <= STEPS; s++) {
      const t = (h * s) / STEPS, x = px + dx * t, y = py + dy * t, z = pz + dz * t;
      for (let i = 0; i < this.parts.length; i++) {
        const part = this.parts[i], self = i === own;
        if (self && !part.selfRoom) continue;
        const b = part.bound;
        if (hyp(x - b.x, y - b.y, z - b.z) > b.r + clear + t) continue;
        const d = part.sd(x, y, z);
        if (self ? d < 0.55 * t : d < clear) return (h * (s - 1)) / STEPS;
      }
    }
    return h;
  }
}

/**
 * The body mesh: every part's grid, merged. Attributes: position, normal, `centre` (the point
 * the flesh contracts towards), `along` (place along the creature, angle round the part),
 * `part` (freedom, thickness), `aux` (see Part.aux).
 */
export const bodyMesh = (body: Body): BufferGeometry => whole(meshBody(body));

export function* meshBody(body: Body): Slices<BufferGeometry> {
  let count = 0, indices = 0;
  for (const p of body.parts) { count += (p.rows + 1) * (p.sides + 1); indices += p.rows * p.sides * 6; }
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), centre = new Float32Array(count * 3);
  const along = new Float32Array(count * 2), part = new Float32Array(count * 2), aux = new Float32Array(count * 4);
  const index = new Uint32Array(indices);
  const s = newSample();
  const extra = [0, 0, 0, 0];
  let v = 0, w = 0, rested = 0;
  for (const [pi, p] of body.parts.entries()) {
    const base = v;
    for (let i = 0; i <= p.rows; i++) {
      if (v - rested > SLICE) { yield; rested = v; }
      const u = p.rowU ? p.rowU(i, p.rows) : i / p.rows;
      for (let j = 0; j <= p.sides; j++) {
        const around = (j / p.sides) * TAU;
        body.sample(pi, u, around, s);
        // Written one by one: a short array for each vertex cost more than the vertex.
        const a = v * 3, b = v * 2;
        position[a] = s.px; position[a + 1] = s.py; position[a + 2] = s.pz;
        normal[a] = s.nx; normal[a + 1] = s.ny; normal[a + 2] = s.nz;
        centre[a] = s.cx; centre[a + 1] = s.cy; centre[a + 2] = s.cz;
        along[b] = s.g; along[b + 1] = p.longitude?.(around) ?? around;
        part[b] = s.f; part[b + 1] = s.r;
        if (p.aux) { p.aux(u, around, extra); aux.set(extra, v * 4); }
        v++;
      }
    }
    for (let i = 0; i < p.rows; i++) for (let j = 0; j < p.sides; j++) {
      const a = base + i * (p.sides + 1) + j, b = a + p.sides + 1;
      index[w++] = a; index[w++] = a + 1; index[w++] = b;
      index[w++] = a + 1; index[w++] = b + 1; index[w++] = b;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('centre', new BufferAttribute(centre, 3));
  geometry.setAttribute('along', new BufferAttribute(along, 2));
  geometry.setAttribute('part', new BufferAttribute(part, 2));
  geometry.setAttribute('aux', new BufferAttribute(aux, 4));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}
