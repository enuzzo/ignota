import type { N } from '../../tsl';
import { unitAt } from '../../genome/hash';
import { tile } from './daylight';
import { PI, abs, floor, max, noise, saturate, sin, step } from './field';

// Seiryu limestone. Beds of uneven hardness step along the dip, a few fractures
// cross them, and water has opened hollows here and there. A hollow fades out
// at its own radius, so neighbours never close into a net. Red is height, green
// calcite, blue and alpha carry the slope: the lamp draws the relief.
const n = 512;
function hollows(x: number, y: number, cells: number, key: number, present: number) {
  const s = n / cells, u = x / s, v = y / s;
  const i = floor(u), j = floor(v);
  let depth = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const p = (((i + a) % cells) + cells) % cells, q = (((j + b) % cells) + cells) % cells;
    if (unitAt(key, p, q) > present) continue;
    const r = 0.38 + 0.6 * unitAt(key + 1, p, q) ** 2;
    const dx = i + a + unitAt(key + 2, p, q) - u, dy = j + b + unitAt(key + 3, p, q) - v;
    const d = (dx * dx * 0.55 + dy * dy * 1.5) / (r * r);
    if (d < 1) depth += r * (0.3 + 0.7 * unitAt(key + 4, p, q)) * (1 - d) ** 2;
  }
  return depth;
}
function quarried() {
  const h = new Float32Array(n * n), veins = new Float32Array(n * n);
  const turn = (2 * PI) / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = x + y * n;
    const broad = noise(x / 128, y / 128, 3), bend = noise(x / 64, y / 64, 7), wave = noise(x / 16, y / 16, 31);
    const rough = noise(x / 4, y / 4, 127), chips = noise(x / 8, y / 8, 63);
    const u = x + 24 * bend + 7 * wave, v = y + 30 * broad + 9 * noise(y / 32, x / 32, 15) + 3 * wave;
    // Each bed ends in a worn lip. Hard and soft areas show it unevenly.
    const bed = (f: number, a: number) => { const t = (v * f) / n + a; return t - floor(t); };
    const lip = (t: number) => t * step(1, 0.86, t);
    const strata = 0.46 * lip(bed(5, 0.1)) * step(-0.35, 0.3, bend) + 0.2 * lip(bed(13, 0.4 * sin(turn * x))) * step(-0.2, 0.35, noise(x / 64 + 5, y / 64, 7));
    const open = step(-0.12, 0.38, noise(x / 128 + 2, y / 128 + 1, 3) + 0.35 * bend);
    const pits = (0.62 * hollows(u, v, 6, 911, 0.62) + 0.24 * hollows(v, u, 17, 923, 0.4)) * open;
    const crack = abs(noise(u / 128 + 1, v / 128, 3) + 0.16 * wave + 0.05 * chips);
    const split = step(0.035, 0, crack) * step(-0.2, 0.25, noise(x / 64, y / 64 + 3, 7));
    h[k] = 0.42 + strata - pits + 0.16 * bend + 0.1 * wave + 0.1 * chips + 0.075 * rough
      + 0.06 * (unitAt(937, k) - 0.5) - 0.4 * split;
    const thread = abs(noise(u / 128, v / 128 + 1, 3) + 0.22 * bend + 0.09 * wave + 0.03 * rough);
    veins[k] = step(0.04, 0.008, thread) * step(-0.16, 0.06, noise(x / 128 + 1, y / 128 + 3, 3) + 0.12 * wave);
  }
  const at = (x: number, y: number) => h[(x & 511) + (y & 511) * n];
  return tile(n, (x, y, i, data) => {
    data[i] = 255 * saturate(h[i >> 2]);
    data[i + 1] = 255 * max(0, veins[i >> 2]);
    data[i + 2] = 255 * saturate(0.5 + 3 * (at(x - 1, y) - at(x + 1, y)));
    data[i + 3] = 255 * saturate(0.5 + 3 * (at(x, y - 1) - at(x, y + 1)));
  });
}
let face: N;
export const crag = (uv: N): N => (face ??= quarried()).sample(uv);
