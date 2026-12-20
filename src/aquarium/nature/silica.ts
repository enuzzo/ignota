import { cameraPosition, dFdx, dFdy, mix, normalize, positionWorld, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { unitAt } from '../../genome/hash';
import { PI, cos, floor, max, min, saturate, sin, sqrt } from './field';
import { tile } from './daylight';

// A periodic, tightly packed layer, 35 mm across. Each grain is a
// water-worn chip with a broken upper face. Higher faces displace lower
// ones, so the colour, light and relief always describe the same grains.
function deposit() {
  const n = 512;
  const high = new Float32Array(n * n);
  const tint = new Float32Array(n * n);
  const albedo = new Float32Array(n * n);
  const id = (x: number, z: number) => (x & 511) + (z & 511) * 512;
  for (let k = 0; k < high.length; k++) {
    high[k] = 0.67 * unitAt(302390, k);
    albedo[k] = 0.44 + 0.25 * unitAt(302391, k);
    tint[k] = 0.24;
  }
  for (let i = 0; i < 11000; i++) {
    const r = (field: number) => unitAt(302389, i, field);
    const x = n * r(0),
      z = n * r(1),
      a = r(2) * PI;
    const c = cos(a),
      s = sin(a);
    const length = 2.34 + 4.19 * r(3) ** 1.51,
      breadth = length * (0.47 + 0.51 * r(4));
    const h = 0.49 + 2.1 * r(5) + 0.13 * length;
    const slope = (r(6) - 0.5) * 0.86,
      tilt = (r(7) - 0.5) * 0.93;
    const cut = 0.73 + 0.58 * r(8),
      lip = 0.56 + 0.51 * r(9);
    const mineral = r(10);
    const brightness = mineral < 0.029 ? 0.168 + 0.3 * r(13) : mineral < 0.114 ? 0.492 + 0.31 * r(14) : 0.66 + 0.485 * r(12);
    const amber = mineral < 0.029 ? 0.04 : r(11);
    for (let row = floor(z - length); row <= z + length; row++)
      for (let col = floor(x - length); col <= x + length; col++) {
        const dx = col - x,
          dz = row - z;
        const u = (dx * c + dz * s) / length,
          v = (dz * c - dx * s) / breadth;
        const round = 1 - u * u - v * v;
        if (round <= 0) continue;
        const facet = min(
          0.43 + 0.57 * sqrt(round),
          0.96 + slope * u + tilt * v,
          1.71 * (cut - u - 0.64 * v),
          1.36 * (lip + 0.67 * u - v)
        );
        if (facet <= 0) continue;
        const y = h + 2.7 * facet + 0.17 * unitAt(302392, i, id(col, row));
        const j = id(col, row);
        if (high[j] >= y) continue;
        high[j] = y;
        tint[j] = amber;
        albedo[j] = brightness * (0.87 + 0.13 * facet);
      }
  }
  const map = tile(n, (x, z, k, data) => {
    const j = id(x, z),
      h = high[j];
    const left = high[id(x - 1, z)],
      right = high[id(x + 1, z)];
    const top = high[id(x, z - 1)],
      bottom = high[id(x, z + 1)];
    const shadow = max(0, high[id(x - 2, z - 2)] - h - 0.63, high[id(x - 3, z - 1)] - h - 1.27);
    const cavity = max(0, 0.25 * (left + right + top + bottom) - h);
    const dx = (right - left) * 0.54,
      dz = (bottom - top) * 0.54;
    const energy = max(0, (0.877 + 0.35 * dx + 0.32 * dz) / sqrt(1 + dx * dx + dz * dz));
    const light = (0.34 + 0.83 * energy) / (1 + cavity * 0.39 + shadow * 0.39);
    data[k] = 255 * saturate(albedo[j] * light * 0.73);
    data[k + 1] = 255 * tint[j];
    data[k + 2] = 255 * saturate(h * 0.15);
    data[k + 3] = 255 * saturate(0.5 + dx * 0.31);
  });
  map.value.anisotropy = 8;
  return map;
}

export function silica(uv: N, grit: N) {
  const map = deposit();
  const view: N = normalize((cameraPosition as N).sub(positionWorld));
  const across = vec2(view.x, view.z.negate()).mul(0.0084).div(view.y.abs().max(0.39));
  const start = uv.add(grit.gr.sub(0.5).mul(0.008)).mul(1 / 0.35);
  // Two relaxed depth estimates avoid the discontinuity that a single
  // steep parallax step would introduce when passing over a grain edge.
  const at = map.sample(start).b.sub(0.617);
  const dx = dFdx(start),
    dz = dFdy(start);
  const h = map
    .sample(start.add(across.mul(at)))
    .grad(dx, dz)
    .b.sub(0.617);
  const grain = map.sample(start.add(across.mul(at.add(h).mul(0.5)))).grad(dx, dz);
  const warm = vec3(0.608, 0.429, 0.271),
    clear = vec3(0.542, 0.525, 0.463);
  const quartz = mix(clear, warm, grain.g);
  const mica = grain.a.sub(view.x.mul(0.43).add(0.5)).abs().mul(17).min(1).oneMinus().pow2();
  const spark = mica.mul(grain.g.sub(0.74).max(0)).mul(grain.b).mul(0.93);
  const patch = grit.r.mul(0.45).add(0.772);
  return quartz.mul(grain.r.mul(1.354).add(0.142)).mul(patch).add(spark);
}
