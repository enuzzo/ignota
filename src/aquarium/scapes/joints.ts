import { unitAt } from '../../genome/hash';
import { PI, cos, max, min, noise, sin, step, type Relief } from '../nature/field';
import type { Bed } from '../nature/stone';
import type { Limb } from '../nature/wood';
import type { Facade } from './anthozoa';

const W = 241, D = 101, unit = 20;
/** The joint between what stands and what lies: 1 along the foot of every solid, 0 from `reach` on and under the solid itself.
 * Whatever a stream leaves in the lee of a stone is asked for with this: gravel, dead leaves, moss, the first plants. */
export function seam(bed: Bed, relief: Relief, reach: number): Bed {
  const far = new Float32Array(W * D).fill(99), solid = new Uint8Array(W * D), near = 1 / unit, across = Math.SQRT2 / unit;
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const x = i / unit - 6, z = j / unit - 2.5;
    if (relief.top(x, z) > bed(x, z) + 0.03) far[i + W * j] = 0, solid[i + W * j] = 1;
  }
  // Two sweeps carry the distance across the floor.
  const pass = (i: number, j: number, s: number) => {
    const k = i + W * j, take = (di: number, dj: number, d: number) => { const u = i + di, v = j + dj; if (u >= 0 && v >= 0 && u < W && v < D) far[k] = min(far[k], far[u + W * v] + d); };
    take(-s, 0, near), take(0, -s, near), take(-s, -s, across), take(s, -s, across);
  };
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) pass(i, j, 1);
  for (let j = D - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) pass(i, j, -1);
  return (x, z) => {
    const k = min(W - 1, max(0, Math.round((x + 6) * unit))) + W * min(D - 1, max(0, Math.round((z + 2.5) * unit)));
    return solid[k] ? 0 : 1 - step(0, reach, far[k]);
  };
}

/** Places drawn along a mask, the likeliest first come: x, z and three numbers of their own. */
export function sown(count: number, key: number, where: Bed): [x: number, z: number, a: number, b: number, c: number][] {
  const out: [number, number, number, number, number][] = [];
  for (let i = 0; i < count * 60 && out.length < count; i++) {
    const q = (k: number) => unitAt(key, i, k), x = 11.6 * (q(0) - 0.5), z = 4.7 * (q(1) - 0.5);
    if (q(2) < where(x, z)) out.push([x, z, q(3), q(4), q(5)]);
  }
  return out;
}

/** Stones that broke or rolled off what they lie against, as pebbles for `rock.pebbles`: large ones at the foot, gravel further out. */
export const rubble = (count: number, key: number, where: Bed, size = 0.16): [number, number, number, number, number, number, number][] =>
  sown(count, key, where).map(([x, z, a, b, c]) => {
    const w = size * (0.28 + 0.9 * where(x, z) ** 2 * a ** 2.2 + 0.2 * b);
    return [x, z, w, w * (0.45 + 0.35 * b), w * (0.65 + 0.35 * c), 0, 0.5 * (c - 0.5)];
  });

/** A root that leaves the flare of a trunk, comes down, wanders over the ground half sunk in it and goes under. */
export function root(bed: Bed, key: number, [x, y, z]: [number, number, number], heading: number, length: number, girth: number, knee = 0): Limb {
  const out: Limb = [], n = 9;
  let a = heading;
  for (let i = 0; i <= n; i++) {
    const t = i / n, r = girth * (1 - t) ** 0.85 + 0.012, down = step(0, 0.32, t), ground = bed(x, z) + r * 0.25 - 0.14 * step(0.86, 1, t);
    out.push([x, y + (ground - y) * down + knee * sin(PI * step(0.2, 0.75, t)), z, r]);
    a += 0.9 * (unitAt(key, i) - 0.5);
    x = max(-5.75, min(5.75, x + (cos(a) * length) / n));
    z = max(-2.25, min(2.15, z + (sin(a) * length) / n));
  }
  return out;
}

/** The point of a limb that lies across the tank at `x`, and how thick it is there: what hangs begins inside it. */
export function across(limb: Limb, x: number): Limb[0] {
  const k = max(0, limb.findIndex((_, i) => i > limb.length - 3 || (limb[i][0] - x) * (limb[i + 1][0] - x) <= 0)), a = limb[k], b = limb[k + 1];
  const f = max(0, min(1, (x - a[0]) / (b[0] - a[0])));
  return a.map((v, i) => v + (b[i] - v) * f) as Limb[0];
}

/** Side branches of a dead bough, and theirs: they leave it the way it grew, on alternate sides, each thinner than what carries it. */
export function spray(parent: Limb, key: number, levels = 2, each = 5): Limb[] {
  const out: Limb[] = [], at = (t: number) => { const f = t * (parent.length - 1), k = min(parent.length - 2, Math.floor(f)); return parent[k].map((v, j) => v + (parent[k + 1][j] - v) * (f - k)) as Limb[0]; };
  const long = parent.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - parent[i][0], p[1] - parent[i][1], p[2] - parent[i][2]), 0);
  for (let i = 0; i < each; i++) {
    const q = (k: number) => unitAt(key, i, k), t = 0.3 + (0.62 * (i + 0.8 * q(0))) / each, from = at(t), on = at(min(1, t + 0.06)), side = i % 2 ? 1 : -1;
    const way = [on[0] - from[0], on[1] - from[1], on[2] - from[2]], w = Math.hypot(...way) || 1, reach = long * (0.2 + 0.3 * q(1)) * (1.15 - 0.6 * t), open = 0.55 + 0.5 * q(2), deep = 1.3 * (q(3) - 0.5);
    const dx = way[0] / w - side * open * (way[1] / w), dy = way[1] / w + side * open * (way[0] / w), dz = way[2] / w + deep, r = from[3] * (0.5 + 0.2 * q(4));
    if (r < 0.012) continue;
    // It begins inside the wood that carries it, a little further back, and runs with it before it leaves.
    const back = at(max(0, t - min(0.1, (0.11 * reach) / long)));
    const twig = Array.from({ length: 6 }, (_, k) => {
      const u = k / 5, bend = 0.16 * reach * (noise(key + i * 3.1, u * 2.4) - noise(key + i * 3.1, 0)), l = reach * u;
      // The tips turn up to the light they grew in, and stop short of the air.
      const y = from[1] + dy * l + 0.16 * reach * u * u, over = max(0, y - 1.6);
      return [from[0] + dx * l * (1 - 0.15 * u) + bend, y - over + (0.6 * over) / (0.6 + over), max(-2.3, min(2.2, from[2] + dz * l + bend)), max(0.007, r * (1 - 0.85 * u) * (1 + 0.35 * (1 - u) ** 6))] as Limb[0];
    });
    twig.unshift([back[0], back[1], back[2], r * 1.2]);
    out.push(twig, ...(levels > 1 ? spray(twig, key + 31 * (i + 1), levels - 1, 3) : []));
  }
  return out;
}

/** Soft crusts and cushions that sit on a rock where a visitor sees it, as `rock.blobs`: each sinks half into the stone. */
export function cushions(face: Facade, count: number, key: number, where: Bed, size = 0.13): [number, number, number, number, number, number][] {
  const out: [number, number, number, number, number, number][] = [];
  for (let i = 0; i < count * 40 && out.length < count; i++) {
    const q = (k: number) => unitAt(key, i, k), x = 11.4 * (q(0) - 0.5), y = -2.4 + 4.7 * q(1), at = q(2) < where(x, y) ? face.at(x, y) : undefined, s = size * (0.45 + 1.1 * q(3) ** 2);
    if (at && at.p.z < 1.9) out.push([at.p.x - 0.3 * s * at.n.x, at.p.y - 0.3 * s * at.n.y, at.p.z - 0.3 * s * at.n.z, s * (1 + 0.5 * q(4)), s * (0.7 + 0.5 * q(5)), s]);
  }
  return out;
}
