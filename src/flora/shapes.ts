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
function seamNormals(g: BufferGeometry, a: number, b: number) {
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
