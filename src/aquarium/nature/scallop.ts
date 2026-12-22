import type { N } from '../../tsl';
import { unitAt } from '../../genome/hash';
import { tile } from './daylight';
import { abs, floor, max, min, noise, saturate, sqrt, step } from './field';

// Water dissolves limestone into shallow bowls that meet in sharp crests.
// The same field, much smaller, reads as the cups of a coral. Red is height,
// green the calcite that fills old cracks, blue and alpha carry the slope.
const n = 512;
function bowls(x: number, y: number, cells: number, key: number) {
  const s = n / cells, u = x / s, v = y / s;
  const i = floor(u), j = floor(v);
  let near = 9, next = 9;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const p = (((i + a) % cells) + cells) % cells, q = (((j + b) % cells) + cells) % cells;
    const dx = i + a + unitAt(key, p, q) - u, dy = j + b + unitAt(key + 1, p, q) - v;
    const d = dx * dx + dy * dy;
    if (d < near) { next = near; near = d; } else if (d < next) next = d;
  }
  // 1 on a crest, 0 at the bottom of a bowl.
  return 1 - min(1, 1.35 * (sqrt(next) - sqrt(near)));
}
function weathered() {
  const h = new Float32Array(n * n), veins = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = x + y * n;
    const bend = noise(x / 64, y / 64, 7), wave = noise(x / 16, y / 16, 31), rough = noise(x / 4, y / 4, 127);
    const u = x + 13 * bend + 5 * wave, v = y + 11 * noise(y / 64, x / 64, 7) - 4 * wave;
    const large = bowls(u, v, 13, 811), small = bowls(u + 2 * rough, v, 42, 823);
    const crack = abs(noise(u / 64 + 3, v / 64, 7) + 0.23 * wave);
    h[k] = 0.5 * large ** 1.8 + 0.26 * small ** 1.4 + 0.2 * bend + 0.13 * rough
      + 0.1 * (unitAt(829, k) - 0.5) - 0.3 * step(0.05, 0, crack);
    const thread = abs(noise(u / 128, v / 128 + 5, 3) + 0.3 * bend + 0.09 * wave + 0.03 * rough);
    veins[k] = step(0.05, 0.012, thread) * step(-0.45, 0.05, noise(x / 32, y / 32 + 9, 15) + 0.5 * bend);
  }
  const at = (x: number, y: number) => h[(x & 511) + (y & 511) * n];
  return tile(n, (x, y, i, data) => {
    data[i] = 255 * saturate(0.24 + h[i >> 2]);
    data[i + 1] = 255 * max(0, veins[i >> 2]);
    data[i + 2] = 255 * saturate(0.5 + 1.1 * (at(x - 1, y) - at(x + 1, y)));
    data[i + 3] = 255 * saturate(0.5 + 1.1 * (at(x, y - 1) - at(x, y + 1)));
  });
}
let face: N;
export const scallop = (uv: N): N => (face ??= weathered()).sample(uv);
