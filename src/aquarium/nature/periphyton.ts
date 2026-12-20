import { normalWorld, vec2, vec3, smoothstep, mix } from 'three/tsl';
import type { N } from '../../tsl';
import { unitAt } from '../../genome/hash';
import { tile } from './daylight';
import { cos, floor, max, min, noise, sin, sqrt, step } from './field';

// Pools of green film with irregular colonies and new growth on older
// rims. Keep all frequencies filtered by the same mip chain at a distance.
function colonies() {
  const n = 512;
  const dots = new Float32Array(n * n),
    fringe = new Float32Array(n * n),
    age = new Float32Array(n * n);
  for (let i = 0; i < 110; i++) {
    const r = (k: number) => unitAt(43811, i, k);
    const x = n * r(0),
      y = n * r(1);
    const falloff = 6 + 31 * r(2);
    const count = 4 + floor(r(3) * 31);
    for (let j = 0; j < count; j++) {
      const f = (k: number) => r(4 + 7 * j + k);
      const a = 6.283 * f(0),
        d = falloff * f(1);
      const cx = x + d * cos(a),
        cy = y + d * sin(a);
      const radius = (1.12 + 5.4 * f(2) ** 2) * (1 - d * 0.015);
      const stain = 0.28 + 0.69 * f(3);
      for (let v = floor(cy - radius - 2); v < cy + radius + 2; v++)
        for (let u = floor(cx - radius - 2); u < cx + radius + 2; u++) {
          const index = (u & 511) + ((v & 511) << 9);
          const dx = u - cx,
            dy = (v - cy) * (1.02 + 0.24 * sin(a));
          const edge = sqrt(dx * dx + dy * dy) - radius + 0.56 * noise(u * 0.617, v * 0.634) + 0.32 * noise(u * 0.21, v * 0.21);
          const mask = step(0.56, -0.45, edge);
          if (mask > dots[index]) {
            dots[index] = mask;
            fringe[index] = step(-1.65, 0, edge) * mask;
            age[index] = stain * mask;
          }
        }
    }
  }
  return tile(n, (x, y, i, data) => {
    const p = i >> 2;
    data[i] = 255 * dots[p];
    data[i + 1] = 255 * fringe[p];
    data[i + 2] = 255 * age[p];
    data[i + 3] = 255 * max(0, min(1, 0.49 + 0.59 * noise(x / 32, y / 32, 15) + 0.18 * noise(x / 8, y / 8, 63)));
  });
}

let print: N;
// Keep the high faces clean and dry-looking. The mottled fringe is
// heaviest near the foot of the stone where the height field is broken.
export function periphyton(colour: N, p: N, ridge: N, weather: N, sky: N): N {
  const axes = (normalWorld as N).abs().pow(5);
  const weights = axes.div(axes.x.add(axes.y).add(axes.z).max(0.001));
  const tile = (print ??= colonies());
  const offset = weather.rg
    .sub(0.5)
    .mul(0.008)
    .add(ridge.mul(vec2(0.026, 0.022)));
  const spot = (uv: N) => tile.sample(uv.mul(1.11).add(offset));
  const cover = spot(p.xy).mul(weights.z).add(spot(p.xz).mul(weights.y)).add(spot(p.zy).mul(weights.x));
  const belt = smoothstep(-2.31, -1.67, p.y).mul(smoothstep(-0.62, 0.62, p.y).oneMinus());
  const exposed = belt.mul(sky.mul(0.55).add(0.66));
  const settled = cover.a.mul(0.61).add(weather.g.mul(0.47));
  const film = smoothstep(0.37, 0.85, settled).mul(exposed);
  const stain = vec3(0.068, 0.125, 0.023).mul(weather.r.mul(0.93).add(0.42));
  const pore = mix(vec3(0.026, 0.063, 0.011), vec3(0.119, 0.187, 0.027), cover.b.mul(0.81).add(cover.g.mul(0.51)));
  const base = mix(colour, stain, film.mul(0.386));
  const marks = cover.r.mul(exposed).mul(cover.a.mul(0.32).add(0.65));
  return mix(base, pore.mul(weather.r.mul(0.95).add(0.56)), marks.min(0.86));
}
