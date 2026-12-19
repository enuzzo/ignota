import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three/webgpu';
import { float, positionWorld, texture, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { lamp, sea, shimmer } from '../light';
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
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = x + y * n;
    const broad = noise(x / 128, y / 128, 3);
    const bend = noise(x / 32, y / 32, 15);
    const fine = noise(x / 8, y / 8, 63);
    const u = x + bend * 5 + fine * 2, v = y + 15 * broad + fine * 1.4;
    const grain = unitAt(8357, k);
    const strata = noise(u / 64, v / 64, 7) + .36 * noise(u / 16, v / 16, 31);
    const pores = noise(u / 2, v / 2, 255);
    const flakes = noise(u / 4, v / 4, 127);
    values[k] = .37 * strata + .28 * bend + .24 * fine + .15 * flakes + .119 * pores + .121 * (grain - .5);
    warps[k] = .4 * broad + .27 * bend + .16 * fine + .09 * flakes + .05 * pores + .035 * (grain - .5);
  }
  return tile(n, (x, y, i, data) => {
    const at = (x: number, y: number) => values[(x & 511) + (y & 511) * n];
    data[i] = 255 * saturate(.5 + .62 * values[i >> 2]);
    data[i + 1] = 255 * saturate(.5 + .67 * warps[i >> 2]);
    data[i + 2] = 255 * saturate(.5 + 1.72 * (at(x+1,y) - at(x-1,y)));
    data[i + 3] = 255 * saturate(.5 + 1.72 * (at(x,y+1) - at(x,y-1)));
  });
}
let mineral: N;
export const grain = (uv: N): N => (mineral ??= mineralMap()).sample(uv);

// Broad skylight plus a subdued trace of moving refracted sunlight.
// The scatter term depends only on the path in water.
export function daylight(colour: N, sky: N, incidence: N, caustic = .48): N {
  const p: N = positionWorld;
  const path = float(2.5).sub(p.z).max(0);
  const beam = p.x.mul(.119).pow2().mul(-.43).exp();
  const flux = shimmer(p.xz.sub(vec2(-.09,.16).mul(p.y)).mul(.219));
  const light = flux.sub(.318).mul(caustic).add(1).mul(beam).mul(float(1).sub(shadeAt(p)));
  const exposure = canopy(p);
  const direct = incidence.mul(light).mul(exposure.mul(.93).add(.17));
  const cast = direct.mul(1.28).add(vec3(.185,.228,.26).mul(exposure.mul(.53).add(.615))).mul(sky);
  const absorption = vec3(-.039,-.015,-.024).mul(path).exp();
  const mist = vec3(.005,.009,.008).mul(path.pow2()).mul(.18);
  return colour.mul(cast).mul(absorption).mul(lamp).add(mist.mul(sea));
}
