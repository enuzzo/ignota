/**
 * What covers reef limestone: coralline plates with an edge, turf in what they leave bare, lime where nothing
 * holds. Numbers only, no three.js: the stone an animal grew on (reef.ts) and the rock poured round it in a worker
 * (render/reefShape.ts) ask the same function at the same place, so no colour changes where one passes into the other.
 */
export const lattice = (x: number, y: number, z: number, s: number) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(s, 982451653); n = Math.imul(n ^ (n >>> 15), 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, x: number) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
/** Smooth lattice noise, 0 to 1. */
export function noise(x: number, y: number, z: number, s: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const e = (b: number, c: number) => lerp(lattice(i, j + b, k + c, s), lattice(i + 1, j + b, k + c, s), u);
  return lerp(lerp(e(0, 0), e(1, 0), v), lerp(e(0, 1), e(1, 1), v), w);
}

/** The crusts of one stone. `fine`: how much smaller than on a reef they are drawn. */
export interface Crust { seed: number; pink: number; turf: number; rust: number; dark: number; roof: boolean; fine: number }
export interface Cover { mark: number; tip: number; deep: number; pale: number; hollow: number }

/**
 * The cover at a point. `step` is the distance between two vertices there: what is finer is left to the texture, and
 * edges are drawn no harder than the mesh can follow (0: as drawn).
 */
export function coverAt(c: Crust, px: number, py: number, pz: number, ny: number, nz: number, pore: number, step: number, out: Cover): void {
  const { seed, fine } = c, x = px * fine, y = py * fine, z = pz * fine, up = ny * 0.5 + 0.5, far = step * fine;
  const n = (f: number, k: number) => { const seen = far > 0 ? 1 - ease(0.3, 0.9, far * f) : 1; return seen > 0 ? lerp(0.5, noise(x * f, y * f, z * f, seed + k), seen) : 0.5; };
  const wide = n(1.5, 7), mid = n(4.5, 8), small = n(12, 9), tiny = n(26, 10), v = 0.42 * wide + 0.3 * mid + 0.18 * small + 0.1 * tiny, w = 0.3 * n(2.4, 11) + 0.3 * n(7, 12) + 0.25 * small + 0.15 * tiny;
  const soft = Math.min(far * 0.8, 0.09);
  out.mark = ease(-soft, 0.07 + soft, v - lerp(0.62, 0.47, c.pink)) * (0.6 + 0.4 * mid);
  out.tip = (1 - out.mark) * 0.85 * ease(-soft, 0.1 + soft, w - lerp(0.62, 0.52, c.turf));
  out.deep = 0.7 * (1 - out.mark) * ease(-soft, 0.12 + soft, 0.6 * noise(x * 1.6, y * 5, z * 1.6, seed + 13) + 0.4 * small - lerp(0.68, 0.56, c.rust));
  out.pale = (1 - out.mark) * (1 - out.tip) * ease(0.52 - soft, 0.66 + soft, 0.5 * n(3.6, 14) + 0.3 * n(10, 15) + 0.2 * tiny) * 0.9;
  out.hollow = Math.min(Math.max(0.75 * ease(0.46, 0.24, pore) * 0.5 + (c.roof ? 0.1 : 0.4 * ease(0.4, 0.05, up)) + 0.2 * ease(0.2, -0.5, nz), 0), 1);
}
