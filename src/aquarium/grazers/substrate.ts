import type { BufferGeometry } from 'three/webgpu';
import type { Fresh } from '../catalog';
import type { Bed } from '../nature/stone';
import { channel } from '../nature/ground';
import { unitAt } from '../../genome/hash';

const { min, max, abs, ceil, floor, cos, sin } = Math;

// A millimetre sample under a foot is quite different from the padded
// surface seen by a fish. Project only the actual indexed stone faces.
function rockDepth(geometry: BufferGeometry): Bed {
  const pitch = 96,
    w = 12 * pitch + 1,
    h = 5.5 * pitch + 1,
    field = new Float32Array(w * h).fill(-4);
  const p = geometry.attributes.position,
    faces = geometry.index!;
  for (let k = 0; k < faces.count; k += 3) {
    const a = faces.getX(k),
      b = faces.getX(k + 1),
      c = faces.getX(k + 2);
    const x = (p.getX(a) + 6) * pitch,
      y = (p.getY(a) + 2.75) * pitch,
      z = p.getZ(a);
    const ux = (p.getX(b) - p.getX(a)) * pitch,
      uy = (p.getY(b) - p.getY(a)) * pitch,
      uz = p.getZ(b) - z;
    const vx = (p.getX(c) - p.getX(a)) * pitch,
      vy = (p.getY(c) - p.getY(a)) * pitch,
      vz = p.getZ(c) - z;
    const area = ux * vy - uy * vx;
    if (abs(area) < 1e-6) continue;
    const left = max(0, ceil(x + min(0, ux, vx))),
      right = min(w - 1, floor(x + max(0, ux, vx)));
    const base = max(0, ceil(y + min(0, uy, vy))),
      top = min(h - 1, floor(y + max(0, uy, vy)));
    for (let j = base; j <= top; j++)
      for (let i = left; i <= right; i++) {
        const u = ((i - x) * vy - (j - y) * vx) / area,
          v = ((j - y) * ux - (i - x) * uy) / area;
        if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
        const hit = z + uz * u + vz * v;
        const pixel = i + j * w;
        field[pixel] = max(hit, field[pixel]);
      }
  }
  return (x, y) => {
    const i = min(w - 1.00001, max(0, (x + 6) * pitch)),
      j = min(h - 1.00001, max(0, (y + 2.75) * pitch));
    const a = i | 0,
      b = j | 0,
      t = i - a,
      s = j - b,
      k = a + w * b;
    return (1 - s) * ((1 - t) * field[k] + t * field[k + 1]) + s * ((1 - t) * field[k + w] + t * field[k + w + 1]);
  };
}

export interface Site {
  kind: 'sand' | 'rock' | 'glass';
  height: Bed;
  x: number;
  y: number;
  radius: number;
}
export function grazingSites(layout: Fresh, rock: BufferGeometry, bed: Bed, seed: number) {
  const stone = rockDepth(rock);
  const sites: Site[] = [];
  const onSand = layout === 'ryuboku';
  const flat = () => -5.998;
  function make(shrimp: boolean, index: number, length: number): Site {
    const sand = onSand && (index < 3 || index % 3 !== 1);
    const glass = !shrimp && (index === 1 || index % 4 === 3);
    const surface = sand ? bed : stone;
    const travel = sand ? (shrimp ? 0.166 : 0.117) : shrimp ? 0.065 : 0.049;
    let x = 0,
      y = 0,
      best = Infinity;
    const id = (shrimp ? 1 : 2) * 73181 + seed;
    if (!glass)
      for (let k = 0; k < 2300; k++) {
        const u = unitAt(id, k, index * 2),
          v = unitAt(id, k, index * 2 + 1);
        const X = sand ? (index === 0 ? (shrimp ? 1.81 : -0.38) + (u - 0.5) * 0.584 : 7.296 * u - 0.971) : 11.462 * u - 5.731;
        const Y = sand ? (index === 0 ? 1.987 + 0.2 * v : 0.095 + 2.097 * v) : -1.948 + 3.284 * v;
        const depth = surface(X, Y);
        const r = travel + length * 0.57;
        if (sand ? Y + r >= 2.497 || channel(X, Y) > -r - 0.033 : depth < -1.59 || Y < bed(X, depth) + 0.291) continue;
        const gap = travel * 1.76 + length;
        if (sites.some((p) => p.kind === (sand ? 'sand' : 'rock') && (p.x - X) ** 2 + (p.y - Y) ** 2 < gap * gap)) continue;
        const dx = (surface(X + r, Y) - surface(X - r, Y)) * 0.5;
        const dy = (surface(X, Y + r) - surface(X, Y - r)) * 0.5;
        const slope = Math.hypot(dx, dy) / r;
        if (slope > 1.18) continue;
        let error = 0;
        for (let j = 0; j < 21; j++) {
          const radius = j < 13 ? 1 : 0.48;
          const a = cos(j * 2.4) * radius,
            b = sin(j * 2.4) * radius;
          const diff = surface(X + a * r, Y + b * r) - depth - a * dx - b * dy;
          error = max(error, abs(diff));
        }
        const score = error + 0.0064 * slope + (sand ? 0.005 * (2.319 - Y) : 0.0026 * abs(Y) + 0.004 * max(0, 0.18 - depth));
        if (score < best) {
          best = score;
          x = X;
          y = Y;
        }
      }
    if (glass || !Number.isFinite(best) || best > 0.163) {
      // On the right pane A is height, B runs front to back.
      const a = index + Number(shrimp) * 13;
      const p = {
        kind: 'glass' as const,
        height: flat,
        x: (a % 7) * 0.567 - 1.813,
        y: 1.934 - 0.59 * floor(a / 7) - 0.124 * (a % 2),
        radius: 0.123,
      };
      sites.push(p);
      return p;
    }
    const site: Site = { kind: sand ? 'sand' : 'rock', height: surface, x, y, radius: travel };
    sites.push(site);
    return site;
  }
  return make;
}
