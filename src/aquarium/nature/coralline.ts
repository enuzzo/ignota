import type { N } from '../../tsl';
import { unitAt } from '../../genome/hash';
import { tile } from './daylight';
import { noise, saturate } from './field';

/**
 * Limestone crusts seen close: plates that grew until they met, each with a paler rim, and over
 * them the warts and pores of the living layer. Red holds the height, green the tone of the plate,
 * blue and alpha the slope. Drawn once, only for a tank that has sea rock.
 */
function crusts() {
  const n = 512, height = new Float32Array(n * n), tone = new Uint8Array(n * n);
  // The two nearest seeds of a wrapped, shaken grid.
  const cells = (x: number, y: number, k: number, key: number) => {
    const u = (x * k) / n, v = (y * k) / n, i = Math.floor(u), j = Math.floor(v);
    let one = 9, two = 9, id = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const c = ((i + a + k) % k) + ((j + b + k) % k) * k;
      const d = Math.hypot(i + a + 0.1 + 0.8 * unitAt(key, c, 0) - u, j + b + 0.1 + 0.8 * unitAt(key, c, 1) - v);
      if (d < one) { two = one; one = d; id = c; } else if (d < two) two = d;
    }
    return [one, two - one, id];
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = x + y * n, wx = x + 9 * noise(x / 32, y / 32, 15) + 4 * noise(x / 8, y / 8, 63), wy = y + 9 * noise(y / 32 + 5, x / 32, 15);
    const [, seam, plate] = cells(wx, wy, 9, 7411), [wart, gap] = cells(x, y, 46, 7412);
    const rim = Math.min(1, seam * 5.5), lift = 0.5 + 0.5 * unitAt(7413, plate);
    const bump = Math.max(0, 1 - wart * wart * 3.4) * (0.35 + 0.65 * lift);
    height[i] = 0.42 * Math.sqrt(rim) + 0.4 * bump * rim + 0.1 * Math.min(1, gap * 4) + 0.1 * noise(x / 2, y / 2, 255);
    tone[i] = 255 * saturate(0.72 * unitAt(7414, plate) + 0.28 * lift + 0.12 * noise(x / 16, y / 16, 31));
  }
  const at = (x: number, y: number) => height[(x & 511) + (y & 511) * n];
  return tile(n, (x, y, i, data) => {
    data[i] = 255 * saturate(height[i >> 2]);
    data[i + 1] = tone[i >> 2];
    data[i + 2] = 255 * saturate(0.5 + 1.1 * (at(x - 1, y) - at(x + 1, y)));
    data[i + 3] = 255 * saturate(0.5 + 1.1 * (at(x, y - 1) - at(x, y + 1)));
  });
}
let lime: N;
export const coralline = (uv: N): N => (lime ??= crusts()).sample(uv);
