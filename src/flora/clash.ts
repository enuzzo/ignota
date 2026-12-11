// Do two sheets pass through each other? A plain triangle-triangle test, run on the CPU over posed
// geometry (tools/petals.mjs drives it through `?bench`). Two triangles cross when an edge of one
// pierces the other; triangles are binned in a uniform grid so only near pairs are tested.
import { BufferGeometry, Matrix4, Vector3 } from 'three';

export interface Sheet {
  geometry: BufferGeometry;
  matrix: Matrix4;
}

type Tri = { a: Vector3; b: Vector3; c: Vector3; sheet: number; lo: Vector3; hi: Vector3 };

const e1 = new Vector3(), e2 = new Vector3(), p = new Vector3(), s = new Vector3(), qv = new Vector3(), d = new Vector3();

/** Does the segment p0-p1 pierce triangle t (strictly inside, not grazing an edge)? */
function pierces(p0: Vector3, p1: Vector3, t: Tri): boolean {
  d.subVectors(p1, p0);
  e1.subVectors(t.b, t.a);
  e2.subVectors(t.c, t.a);
  p.crossVectors(d, e2);
  const det = e1.dot(p);
  if (Math.abs(det) < 1e-14) return false;
  const inv = 1 / det;
  s.subVectors(p0, t.a);
  const u = s.dot(p) * inv;
  if (u < 1e-6 || u > 1 - 1e-6) return false;
  qv.crossVectors(s, e1);
  const v = d.dot(qv) * inv;
  if (v < 1e-6 || u + v > 1 - 1e-6) return false;
  const k = e2.dot(qv) * inv;
  return k > 1e-6 && k < 1 - 1e-6;
}

function crosses(x: Tri, y: Tri): boolean {
  return pierces(x.a, x.b, y) || pierces(x.b, x.c, y) || pierces(x.c, x.a, y)
    || pierces(y.a, y.b, x) || pierces(y.b, y.c, x) || pierces(y.c, y.a, x);
}

/**
 * Pairs of crossing triangles between different sheets. `skip` drops triangles that lie wholly in a
 * region nobody sees (under a boss, say), tested on their three corners.
 */
export function crossings(sheets: Sheet[], cell: number, skip?: (v: Vector3) => boolean, found?: { a: number; b: number; at: Vector3 }[]): number {
  const tris: Tri[] = [];
  sheets.forEach((sh, i) => {
    const pos = sh.geometry.getAttribute('position');
    const index = sh.geometry.getIndex();
    const n = index ? index.count : pos.count;
    const at = (k: number) => new Vector3().fromBufferAttribute(pos, index ? index.getX(k) : k).applyMatrix4(sh.matrix);
    for (let k = 0; k + 2 < n; k += 3) {
      const a = at(k), b = at(k + 1), c = at(k + 2);
      if (skip && skip(a) && skip(b) && skip(c)) continue;
      const lo = a.clone().min(b).min(c), hi = a.clone().max(b).max(c);
      tris.push({ a, b, c, sheet: i, lo, hi });
    }
  });
  const grid = new Map<string, number[]>();
  tris.forEach((t, i) => {
    for (let x = Math.floor(t.lo.x / cell); x <= Math.floor(t.hi.x / cell); x++)
      for (let y = Math.floor(t.lo.y / cell); y <= Math.floor(t.hi.y / cell); y++)
        for (let z = Math.floor(t.lo.z / cell); z <= Math.floor(t.hi.z / cell); z++) {
          const key = `${x},${y},${z}`;
          const list = grid.get(key);
          if (list) list.push(i); else grid.set(key, [i]);
        }
  });
  const seen = new Set<number>();
  let count = 0;
  for (const list of grid.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const x = tris[list[i]], y = tris[list[j]];
        if (x.sheet === y.sheet) continue;
        const key = Math.min(list[i], list[j]) * 4194304 + Math.max(list[i], list[j]);
        if (seen.has(key)) continue;
        seen.add(key);
        if (x.hi.x < y.lo.x || y.hi.x < x.lo.x || x.hi.y < y.lo.y || y.hi.y < x.lo.y || x.hi.z < y.lo.z || y.hi.z < x.lo.z) continue;
        if (crosses(x, y)) {
          count++;
          found?.push({ a: x.sheet, b: y.sheet, at: x.a.clone().add(x.b).add(x.c).add(y.a).add(y.b).add(y.c).divideScalar(6) });
        }
      }
    }
  }
  return count;
}
