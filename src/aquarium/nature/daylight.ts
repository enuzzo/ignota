import { night } from './nocturne';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three/webgpu';
import { float, positionWorld, texture, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { lamp, sea, shimmer, wetDistance } from '../light';
import { shadeAt } from '../penumbra';
import { noise, saturate } from './field';
import { unitAt } from '../../genome/hash';
import { canopy } from './canopy';

// Multi-scale variation. Red stores a weathered surface, green is the
// underlying vein field, blue and alpha carry the fine slope.
export function tile(n: number, sample: (x: number, y: number, i: number, data: Uint8Array) => void) {
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) sample(x, y, (x + y * n) * 4, data);
  const map = new DataTexture(data, n, n);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return texture(map) as N;
}

function mineralMap() {
  const n = 512;
  const values = new Float32Array(n * n);
  const warps = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = x + y * n;
      const broad = noise(x / 128, y / 128, 3);
      const bend = noise(x / 32, y / 32, 15);
      const fine = noise(x / 8, y / 8, 63);
      const u = x + bend * 5 + fine * 2,
        v = y + 15 * broad + fine * 1.4;
      const grain = unitAt(8357, k);
      const strata = noise(u / 64, v / 64, 7) + 0.36 * noise(u / 16, v / 16, 31);
      const pores = noise(u / 2, v / 2, 255);
      const flakes = noise(u / 4, v / 4, 127);
      values[k] = 0.37 * strata + 0.28 * bend + 0.24 * fine + 0.15 * flakes + 0.119 * pores + 0.121 * (grain - 0.5);
      warps[k] = 0.4 * broad + 0.27 * bend + 0.16 * fine + 0.09 * flakes + 0.05 * pores + 0.035 * (grain - 0.5);
    }
  return tile(n, (x, y, i, data) => {
    const at = (x: number, y: number) => values[(x & 511) + (y & 511) * n];
    data[i] = 255 * saturate(0.5 + 0.62 * values[i >> 2]);
    data[i + 1] = 255 * saturate(0.5 + 0.67 * warps[i >> 2]);
    data[i + 2] = 255 * saturate(0.5 + 1.72 * (at(x + 1, y) - at(x - 1, y)));
    data[i + 3] = 255 * saturate(0.5 + 1.72 * (at(x, y + 1) - at(x, y - 1)));
  });
}
let mineral: N;
export const grain = (uv: N): N => (mineral ??= mineralMap()).sample(uv);

// Broad skylight plus a subdued trace of moving refracted sunlight.
// The scatter term depends only on the path in water.
export function daylight(colour: N, sky: N, incidence: N, caustic = 0.48): N {
  const p: N = positionWorld;
  const path = wetDistance(p);
  const beam = p.x.mul(0.119).pow2().mul(-0.43).exp();
  const flux = shimmer(p);
  const light = flux
    .sub(0.318)
    .mul(caustic)
    .add(1)
    .mul(beam)
    .mul(float(1).sub(shadeAt(p)));
  const exposure = canopy(p);
  const direct = incidence.mul(light).mul(exposure.mul(0.93).add(0.17));
  const cast = direct
    .mul(1.28)
    .add(vec3(0.185, 0.228, 0.26).mul(exposure.mul(0.53).add(0.615)))
    .mul(sky);
  const absorption = vec3(-0.039, -0.015, -0.024).mul(path).exp();
  // The longest rays travel along the tank. Bound in-scatter at depth.
  const mist = vec3(0.057, 0.103, 0.091).mul(path.pow2().mul(-0.019).exp().oneMinus());
  if (night) {
    // Reflect blue light from leaf tissue, retain warm mineral inclusions.
    const pool = p.x.sub(p.y.mul(0.42)).sub(night === 'ryuboku' ? 1.04 : 0).mul(0.49).pow2().negate().exp();
    colour = vec3(colour.r.mul(0.93).add(colour.b.mul(0.34)), colour.g.mul(0.81),
      colour.b.mul(0.61).add(colour.g.mul(night === 'sanzon' ? 0.74 : 0.33)).add(colour.r.mul(0.27)))
      .mul(pool.mul(0.76).add(0.77));
  }
  return colour.mul(cast).mul(absorption).mul(lamp).add(mist.mul(sea));
}
