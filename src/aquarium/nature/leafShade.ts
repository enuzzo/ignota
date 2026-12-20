import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat } from 'three/webgpu';
import { positionWorld, smoothstep, texture, vec2 } from 'three/tsl';
import type { N } from '../../tsl';
import { cos, sin, floor, max, min } from './field';

// The hardscape's coarse transmittance volume covers large branches.
// Resolve the shadows of the small opposing leaf pairs separately in
// a single slanted height field along the most intense incident ray.
export function leafShade(shoots: number[]) {
  const scale = 76,
    w = 14 * scale,
    h = 7 * scale;
  const top = new Uint8Array(w * h);
  function arch(x: number, y: number, z: number, r: number) {
    // Shift at the reference height of the meadow, including the camera's
    // view of the shaded side of the bank through the front pane.
    const u = (7 + x + 0.37 * (y + 1.78)) * scale - 0.5,
      v = (3.5 + z - 0.31 * (y + 1.78)) * scale - 0.5;
    const limit = r * scale,
      falloff = 1 / (limit * limit);
    for (let j = max(0, floor(v - limit)); j <= v + limit && j < h; j++)
      for (let k = max(0, floor(u - limit)); k <= u + limit && k < w; k++) {
        const d = ((j - v) ** 2 + (k - u) ** 2) * falloff;
        if (d >= 1) continue;
        const height = (2.72 + y - 0.038 * d) * 85;
        const id = j * w + k;
        if (top[id] < height) top[id] = min(255, height);
      }
  }
  for (let i = 0; i < shoots.length; i += 12) {
    const x = shoots[i],
      y = shoots[i + 1],
      z = shoots[i + 2];
    const h = shoots[i + 3],
      c = shoots[i + 4],
      s = shoots[i + 5],
      size = shoots[i + 6],
      advance = shoots[i + 7];
    const bend = sin(shoots[i + 10] * 0.79) * 0.25;
    for (let j = 2; j < 4; j++) {
      const t = j === 3 ? 0.998 : 0.771;
      const a = 0.36 + j * 1.48,
        u = cos(a),
        v = sin(a);
      for (const side of [-1, 1]) {
        const delta = side * size * (j === 3 ? 0.415 : 0.547);
        const along = (0.64 + 0.36 * t) * t * advance + u * delta;
        const across = sin(t * 3.87) * bend * advance + v * delta;
        const up = y + h * t * (1.158 - 0.158 * t) + size * 0.16 + u * delta * shoots[i + 11];
        arch(x + along * c + across * s, up, z + along * s - across * c, (j === 3 ? 0.357 : 0.481) * size);
      }
    }
  }
  const sheet = new DataTexture(top, w, h, RedFormat);
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.magFilter = LinearFilter;
  sheet.generateMipmaps = true;
  sheet.needsUpdate = true;
  const p: N = positionWorld;
  const uv = p.xz
    .add(vec2(0.37, -0.31).mul(p.y.add(1.78)))
    .div(vec2(14, 7))
    .add(0.5);
  const cover = (texture(sheet, uv) as N).r.mul(3).sub(2.72).sub(p.y);
  return smoothstep(0.002, 0.068, cover).mul(-0.62).add(1) as N;
}
