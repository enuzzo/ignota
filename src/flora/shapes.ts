import { BufferAttribute, BufferGeometry, Vector3 } from 'three/webgpu';

/**
 * Geometry of the alien flora (docs/ALIEN-FLORA.md): swept tubes for stalks, hooks and teeth,
 * a cupped and ruffled sheet for petals, leaves and jaw lobes, and a lathe for pitchers and
 * cups. Every shape carries `uv` (x across or around, y from root to tip), which the
 * materials read to place glow, speckles and rims.
 */

/** Indexed grid of (a + 1) x (b + 1) vertices from a point function over [0, 1]^2. */
function grid(a: number, b: number, at: (s: number, t: number, out: Vector3) => void, wrap = false): BufferGeometry {
  const positions = new Float32Array((a + 1) * (b + 1) * 3);
  const uvs = new Float32Array((a + 1) * (b + 1) * 2);
  const p = new Vector3();
  for (let j = 0; j <= b; j++) {
    for (let i = 0; i <= a; i++) {
      const k = j * (a + 1) + i;
      at(i / a, j / b, p);
      positions.set([p.x, p.y, p.z], k * 3);
      uvs.set([i / a, j / b], k * 2);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < b; j++) {
    for (let i = 0; i < a; i++) {
      const k = j * (a + 1) + i;
      index.push(k, k + a + 1, k + 1, k + 1, k + a + 1, k + a + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(positions, 3));
  g.setAttribute('uv', new BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  if (wrap) seamNormals(g, a, b);
  return g;
}

/** Averages the normals of the first and last column of a wrapped grid, so no seam shows. */
export function seamNormals(g: BufferGeometry, a: number, b: number) {
  const n = g.getAttribute('normal') as BufferAttribute;
  for (let j = 0; j <= b; j++) {
    const k0 = j * (a + 1), k1 = k0 + a;
    const x = n.getX(k0) + n.getX(k1), y = n.getY(k0) + n.getY(k1), z = n.getZ(k0) + n.getZ(k1);
    const l = Math.hypot(x, y, z) || 1;
    n.setXYZ(k0, x / l, y / l, z / l);
    n.setXYZ(k1, x / l, y / l, z / l);
  }
}

/**
 * A tube swept along a polyline with parallel-transport frames, radius per point. The ends are
 * closed by shrinking the last ring to the axis (a rounded tip when the radii taper).
 */
export function sweep(points: Vector3[], radii: number[], radial = 10): BufferGeometry {
  const n = points.length;
  const tangents = points.map((_, i) => points[Math.min(i + 1, n - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize());
  const normals: Vector3[] = [];
  const t0 = tangents[0];
  const seed = Math.abs(t0.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  normals.push(seed.clone().sub(t0.clone().multiplyScalar(seed.dot(t0))).normalize());
  for (let i = 1; i < n; i++) {
    const prev = normals[i - 1], t = tangents[i];
    normals.push(prev.clone().sub(t.clone().multiplyScalar(prev.dot(t))).normalize());
  }
  const side = new Vector3();
  return grid(radial, n - 1, (s, v, out) => {
    const i = Math.round(v * (n - 1));
    const angle = s * Math.PI * 2;
    side.crossVectors(normals[i], tangents[i]);
    out.copy(points[i])
      .addScaledVector(normals[i], Math.cos(angle) * radii[i])
      .addScaledVector(side, Math.sin(angle) * radii[i]);
  }, true);
}

/** Points of a curve from `from` along `dir`, bending by `bend` (a direction added with the square of t). */
export function curve(from: Vector3, dir: Vector3, length: number, bend: Vector3, steps: number): Vector3[] {
  const out: Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    out.push(from.clone().addScaledVector(dir, length * t).addScaledVector(bend, length * t * t));
  }
  return out;
}

export interface SheetShape {
  length: number;
  width: number;
  /** Depth of the cup across the sheet, as a share of its width. */
  cup: number;
  /** Curl along the sheet: positive bends the tip outwards (+z), as a share of the length. */
  curl: number;
  /** Waves along the margin: amplitude (share of width) and count. */
  ruffle: number;
  waves: number;
  /** Where the sheet is widest, 0..1 along it. */
  belly: number;
  /** Width kept at the root (0 pointed, 1 square). */
  root: number;
  /** Tip: 0 rounded, 1 pointed. */
  point: number;
}

/**
 * A point of a petal, leaf or jaw lobe at (u across, v along), both 0..1: a sheet growing along
 * +y from a hinge at the origin, width along x. A positive cup lifts the margins towards +z, a
 * positive curl bends the tip towards +z.
 */
export function sheetPoint(s: SheetShape, u: number, v: number, out: Vector3): Vector3 {
  const x = u * 2 - 1;
  const rise = Math.sin(Math.PI * Math.min(1, v / (2 * s.belly)) * 0.5);
  // Past its widest the outline closes as an ellipse (round tip) or a cosine (pointed tip).
  const f = Math.min((v - s.belly) / (1 - s.belly), 1);
  const round = Math.sqrt(Math.max(0, 1 - f * f)), pointed = Math.cos(f * Math.PI * 0.5) ** 1.4;
  const fall = v <= s.belly ? 1 : round + (pointed - round) * s.point;
  const w = s.width * Math.max(s.root * 0.5, rise) * Math.max(fall, 0.01) * 0.5;
  const edge = Math.abs(x);
  const curlAngle = s.curl * v * v * 1.6;
  const y = s.length * v;
  let z = s.cup * s.width * x * x * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(v, 0.9)));
  z += s.ruffle * s.width * edge ** 3 * Math.sin(v * s.waves * Math.PI * 2 + x * 2.2) * Math.min(1, v * 3);
  // Curl: turn the sheet about the x axis, more towards the tip.
  const c = Math.cos(curlAngle * 0.5), sn = Math.sin(curlAngle * 0.5);
  return out.set(x * w, y * c - z * sn, y * sn + z * c);
}

/** The sheet as a mesh; uv.x runs across, uv.y from root to tip. */
export function sheet(s: SheetShape, across = 12, along = 18): BufferGeometry {
  return grid(across, along, (u, v, out) => sheetPoint(s, u, v, out));
}

/** A surface of revolution about +y from a profile of (radius, height) pairs; uv.y follows the profile. */
export function lathe(profile: [number, number][], radial = 24): BufferGeometry {
  const n = profile.length;
  return grid(radial, n - 1, (s, v, out) => {
    const f = v * (n - 1);
    const i = Math.min(Math.floor(f), n - 2), t = f - i;
    const r = profile[i][0] + (profile[i + 1][0] - profile[i][0]) * t;
    const y = profile[i][1] + (profile[i + 1][1] - profile[i][1]) * t;
    const a = s * Math.PI * 2;
    out.set(Math.cos(a) * r, y, Math.sin(a) * r);
  }, true);
}

/** A thin tapering thread along +y with a slight bow, ending in a bead (uv.y above 0.86 is the bead). */
export function thread(length: number, radius: number, bow: number, bead: number): BufferGeometry {
  const steps = 10;
  const pts: Vector3[] = [], radii: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 0.86;
    pts.push(new Vector3(0, length * t, bow * length * t * t));
    radii.push(radius * (1 - 0.55 * t));
  }
  // The bead: a sphere sitting on the tip.
  const top = pts[pts.length - 1].clone();
  for (let i = 1; i <= 6; i++) {
    const a = (i / 6) * Math.PI;
    pts.push(top.clone().add(new Vector3(0, bead * (1 - Math.cos(a)), 0)));
    radii.push(Math.max(bead * Math.sin(a), 1e-4));
  }
  const g = sweep(pts, radii, 8);
  // Make uv.y mark the bead from 0.86.
  const uvs = g.getAttribute('uv') as BufferAttribute;
  const rows = pts.length - 1;
  for (let k = 0; k < uvs.count; k++) {
    const j = Math.round(uvs.getY(k) * rows);
    uvs.setY(k, j <= steps ? (j / steps) * 0.86 : 0.86 + ((j - steps) / 6) * 0.14);
  }
  return g;
}

/** A curved tooth along +y from a root of `radius`, hooking towards +z. */
export function tooth(length: number, radius: number, hook: number): BufferGeometry {
  const pts: Vector3[] = [], radii: number[] = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push(new Vector3(0, length * t, hook * length * t * t));
    radii.push(Math.max(radius * (1 - t) ** 1.2, radius * 0.06));
  }
  return sweep(pts, radii, 7);
}

// ---------------------------------------------------------------------------------------
// Second generation (2026-12-11): shapes with real thickness and smooth curvature. A petal
// photographed at macro range is never a sheet of paper: it has a body that rounds over at
// every margin, and that rounded rim is where light leaks and the edge glows.

/** A smooth point along a polyline by Catmull-Rom, t in 0..1 over the whole path. */
export function along(points: Vector3[], t: number, out: Vector3): Vector3 {
  const n = points.length - 1;
  const f = Math.min(Math.max(t, 0), 1) * n;
  const i = Math.min(Math.floor(f), n - 1), s = f - i;
  const p0 = points[Math.max(i - 1, 0)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(i + 2, n)];
  const s2 = s * s, s3 = s2 * s;
  const w0 = -0.5 * s3 + s2 - 0.5 * s, w1 = 1.5 * s3 - 2.5 * s2 + 1, w2 = -1.5 * s3 + 2 * s2 + 0.5 * s, w3 = 0.5 * s3 - 0.5 * s2;
  return out.set(
    p0.x * w0 + p1.x * w1 + p2.x * w2 + p3.x * w3,
    p0.y * w0 + p1.y * w1 + p2.y * w2 + p3.y * w3,
    p0.z * w0 + p1.z * w1 + p2.z * w2 + p3.z * w3,
  );
}

/** A tube through control points, resampled smoothly to `rows` rings, radius by a profile of t. */
export function smoothTube(control: Vector3[], radius: (t: number) => number, rows = 32, radial = 14): BufferGeometry {
  const pts: Vector3[] = [], radii: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    pts.push(along(control, t, new Vector3()));
    radii.push(Math.max(radius(t), 1e-5));
  }
  return sweep(pts, radii, radial);
}

/**
 * A twig out of a stem: `from` is on the stem's heart and `bark` is its radius there. Where the twig comes through the
 * skin it is twice its own width, and narrows along a curve, so it is born from the stem instead of leaning on it
 * (terra/born.ts does the same for woven parts). Its first rings are gathered there.
 */
export function twig(control: Vector3[], radius: (t: number) => number, bark: number, rows = 18, radial = 10): BufferGeometry {
  const at = control[0], p = new Vector3(), pts: Vector3[] = [], radii: number[] = [];
  let out = 0;
  while (out < 0.6 && along(control, out, p).distanceTo(at) < bark * 0.8) out += 0.01;
  for (let j = 0; j <= rows; j++) {
    const t = out + (1 - out) * (j / rows) ** 1.6, own = Math.max(radius(t), 1e-5);
    pts.push(along(control, t, new Vector3()));
    radii.push(own * (1 + 1.1 * Math.max(0, 1 - (pts[j].distanceTo(at) - bark * 0.8) / (own * 3.2)) ** 2));
  }
  return sweep(pts, radii, radial);
}

/** Extra shape of a second-generation sheet: an irregular margin and a lopsided outline. */
export interface SlabShape extends SheetShape {
  /** Thickness at the middle, world units at scale 1. */
  thick: number;
  /** Seed of this variant's own irregularity, and how strong it is (0 none). */
  seed?: number;
  jitter?: number;
  /** Ribs along the sheet (grooves under the surface), count and depth as a share of the thickness. */
  grooves?: number;
  groove?: number;
  /** Swell of the middle away from the cup (a shell rather than a folded leaf), share of the length. */
  dome?: number;
  /** Strength of the short ripple along the margin (0.55 unless given); low for soft, fluid petals. */
  ripple?: number;
  /** Keep the full thickness at the root (a part whose foot is sunk inside another body). */
  openRoot?: boolean;
}

/** sheetPoint with a variant's irregularity: a margin that rises and falls, an outline a little lopsided. */
function slabMid(s: SlabShape, u: number, v: number, out: Vector3): Vector3 {
  const j = s.jitter ?? 0;
  if (j === 0) {
    sheetPoint(s, u, v, out);
    if (s.dome) out.z -= s.dome * s.length * Math.sin(Math.PI * v) * (1 - (u * 2 - 1) ** 2);
    return out;
  }
  const k = s.seed ?? 0;
  const x = u * 2 - 1;
  // Lopsided: one half a little wider, the tip a little off the middle.
  const lop = 0.08 * j * Math.sin(k * 3.7);
  const u2 = Math.min(Math.max(0.5 + (x + lop * (1 - x * x)) * 0.5, 0), 1);
  sheetPoint(s, u2, v, out);
  // A margin that rises and falls irregularly (two incommensurate waves), only near the edge.
  const edge = Math.abs(x) ** 2.2 * Math.min(1, v * 2.5);
  const wave = Math.sin(v * (5.3 + 2 * Math.sin(k)) * Math.PI + k * 5.1 + x * 1.3) + (s.ripple ?? 0.55) * Math.sin(v * 13.1 * Math.PI + k * 2.3 - x * 2);
  out.z += j * s.width * 0.06 * edge * wave;
  // The whole blade warps gently, so no two petals lie in the same surface.
  out.z += j * s.width * 0.05 * Math.sin(v * Math.PI * 1.3 + k) * x;
  if (s.dome) out.z -= s.dome * s.length * Math.sin(Math.PI * v) * (1 - x * x);
  return out;
}

/**
 * A sheet with a body: the mid surface of `sheetPoint` thickened along its normal, the thickness
 * falling off as a half-ellipse towards each margin and the tip, so the edge rounds over instead
 * of cutting. Built as one ring per row (top face across, then back underneath), so the rim is
 * smooth-shaded. uv.x runs across (0..1 on both faces), uv.y from root to tip; the attribute
 * `face` is 1 on the upper face (the side the cup opens to, +z) and 0 underneath.
 */
export function slab(s: SlabShape, across = 22, along_ = 28): BufferGeometry {
  const ring = across * 2;
  const rows = along_;
  const count = (ring + 1) * (rows + 1);
  const positions = new Float32Array(count * 3), uvs = new Float32Array(count * 2), face = new Float32Array(count);
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), n = new Vector3();
  const e = 1e-3;
  for (let j = 0; j <= rows; j++) {
    // Rows denser towards the tip, where the outline closes.
    const v = Math.sin((j / rows) * Math.PI * 0.5) * 0.999 + 0.0005;
    for (let i = 0; i <= ring; i++) {
      const top = i <= across;
      const k = top ? i : ring - i;
      // Columns denser at the margins, where the rim turns.
      const u = 0.5 - 0.5 * Math.cos((k / across) * Math.PI);
      slabMid(s, u, v, p);
      slabMid(s, Math.min(u + e, 1), v, a); slabMid(s, Math.max(u - e, 0), v, b);
      slabMid(s, u, Math.min(v + e, 1), c); slabMid(s, u, Math.max(v - e, 0), d);
      n.crossVectors(a.sub(b), c.sub(d));
      if (n.lengthSq() < 1e-14) n.set(0, 0, 1);
      n.normalize();
      const x = u * 2 - 1;
      const grooves = s.grooves ?? 0;
      const groove = grooves > 0 ? 1 - (s.groove ?? 0) * (0.5 + 0.5 * Math.cos(x * grooves * Math.PI)) : 1;
      const h = s.thick * 0.5 * Math.sqrt(Math.max(0, 1 - x * x)) * Math.sqrt(Math.max(0, 1 - v ** 6)) * (s.openRoot ? 1 : Math.min(1, Math.sqrt(v * 12))) * groove * (1 - 0.35 * v);
      p.addScaledVector(n, top ? h : -h);
      const q = j * (ring + 1) + i;
      positions.set([p.x, p.y, p.z], q * 3);
      uvs.set([u, v], q * 2);
      face[q] = top ? 1 : 0;
    }
  }
  const index: number[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < ring; i++) {
    const q = j * (ring + 1) + i;
    index.push(q, q + 1, q + ring + 1, q + 1, q + ring + 2, q + ring + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(positions, 3));
  g.setAttribute('uv', new BufferAttribute(uvs, 2));
  g.setAttribute('face', new BufferAttribute(face, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  seamNormals(g, ring, rows);
  return g;
}

/**
 * A smooth surface of revolution: the profile interpolated by Catmull-Rom to `rows` rings,
 * with optional ribs (`ribs` lobes, `depth` as a share of the radius) that fade at both ends.
 */
export function smoothLathe(profile: [number, number][], rows = 40, radial = 48, ribs = 0, depth = 0): BufferGeometry {
  const ctrl = profile.map(([r, y]) => new Vector3(r, y, 0));
  const q = new Vector3();
  return grid(radial, rows, (s, v, out) => {
    along(ctrl, v, q);
    const a = s * Math.PI * 2;
    const rib = ribs > 0 ? 1 + depth * Math.cos(a * ribs) * Math.sin(Math.PI * Math.min(Math.max(v, 0), 1)) ** 0.5 : 1;
    out.set(Math.cos(a) * q.x * rib, q.y, Math.sin(a) * q.x * rib);
  }, true);
}

/**
 * An open channel (round 11, the tuft's rays, docs/flora-specs/tuft.txt): a thin shell swept along
 * a centreline, its section a U whose sides rise more towards the tip, so it ends in a little open
 * scoop; the wall thickens into a rolled lip over the last stretch and the end closes in two round
 * shoulders. Nothing tubular: it is a strap with a body, never open at both ends.
 *
 * `up` is the side the channel opens to (the concave face), kept perpendicular to the centreline.
 * width(n), rise(n) (side height as a share of the width) and thick(n) run along n = 0..1.
 * uv.x runs across (0..1 on both faces), uv.y along; the `face` attribute is 1 on the open face.
 */
export function channel(control: Vector3[], up: Vector3, width: (n: number) => number, rise: (n: number) => number, thick: (n: number) => number, rows = 16, across = 10): BufferGeometry {
  const ring = across * 2;
  const count = (ring + 1) * (rows + 1);
  const positions = new Float32Array(count * 3), uvs = new Float32Array(count * 2), face = new Float32Array(count);
  const c = new Vector3(), t = new Vector3(), a = new Vector3(), b = new Vector3(), side = new Vector3(), nrm = new Vector3(), p = new Vector3();
  for (let j = 0; j <= rows; j++) {
    // A quarter of the rows go to the last fifth, spaced as round a circle.
    const late = Math.round(rows / 4), n = j <= rows - late ? 0.8 * j / (rows - late) : 0.8 + 0.2 * Math.sin(Math.PI / 2 * (j - rows + late) / late);
    along(control, n, c);
    along(control, Math.min(n + 0.01, 1), a);
    along(control, Math.max(n - 0.01, 0), b);
    t.subVectors(a, b).normalize();
    nrm.copy(up).addScaledVector(t, -up.dot(t)).normalize();
    side.crossVectors(t, nrm).normalize();
    // The end closes in two rounded shoulders: the width falls as a quarter ellipse over the last fifth.
    const end = n > 0.8 ? Math.sqrt(Math.max(0, 1 - ((n - 0.8) / 0.2) ** 2)) : 1;
    const w = width(n) * Math.max(end, 0.05);
    for (let i = 0; i <= ring; i++) {
      const top = i <= across;
      const k = top ? i : ring - i;
      const u = -Math.cos((k / across) * Math.PI);
      // A U: the sides rise with the square of the distance from the floor, and come down where the end closes, or it folds into a beak.
      const lift = rise(n) * w * u * u;
      const h = thick(n) * 0.5 * Math.sqrt(Math.max(0, 1 - u * u)) * Math.max(Math.sqrt(end), 0.3) + 1e-5;
      p.copy(c).addScaledVector(side, u * w * 0.5).addScaledVector(nrm, lift + (top ? h : -h));
      const q = j * (ring + 1) + i;
      positions.set([p.x, p.y, p.z], q * 3);
      uvs.set([0.5 + 0.5 * u, n], q * 2);
      face[q] = top ? 1 : 0;
    }
  }
  const index: number[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < ring; i++) {
    const q = j * (ring + 1) + i;
    index.push(q, q + ring + 1, q + 1, q + 1, q + ring + 1, q + ring + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(positions, 3));
  g.setAttribute('uv', new BufferAttribute(uvs, 2));
  g.setAttribute('face', new BufferAttribute(face, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  seamNormals(g, ring, rows);
  return g;
}

/** A thin filament along +y with a gentle bow, tapering, its tip rounded (no bead: heads are their own mesh). */
export function filament(length: number, radius: number, bow: number, radial = 6): BufferGeometry {
  const ctrl = [0, 0.33, 0.66, 1].map((t) => new Vector3(0, length * t, bow * length * t * t));
  return smoothTube(ctrl, (t) => radius * (1 - 0.5 * t) * (t > 0.96 ? Math.sqrt(Math.max(0, 1 - ((t - 0.96) / 0.04) ** 2)) : 1), 14, radial);
}
