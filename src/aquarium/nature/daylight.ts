import { night } from './nocturne';
import { evening, hearthlight } from './nightfall';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three/webgpu';
import { cameraPosition, float, mix, normalWorld, normalize, positionWorld, texture, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { lamp } from '../light';
import { irradiance } from '../irradiance';
import { pool } from '../lamp';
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

// Broad skylight plus moving refracted light from the bars. The water in
// front of the subject is added later for the whole picture, in medium.ts.
export function daylight(colour: N, sky: N, incidence: N, caustic = 0.48): N {
  const p: N = positionWorld;
  const beam = pool(p);
  const light = irradiance(p)
    .sub(1)
    .mul(caustic * 0.85)
    .add(1)
    .mul(beam);
  // A fish overhead takes most of the direct light and some of the sky.
  const clear = float(1).sub(shadeAt(p));
  const exposure = canopy(p);
  const direct = incidence.mul(light).mul(clear).mul(exposure.mul(0.93).add(0.17));
  const cast = direct
    .mul(vec3(2.05, 1.98, 1.86))
    .add(vec3(0.15, 0.185, 0.21).mul(exposure.mul(0.75).add(0.3)).mul(beam.mul(0.6).add(0.4)).mul(clear.mul(0.45).add(0.55)))
    .mul(sky);
  if (night) {
    // Reflect blue light from leaf tissue, retain warm mineral inclusions.
    const { focus, shade, hearth } = evening()!, own = colour;
    const spot = p.x.sub(p.y.mul(0.42)).sub(focus).mul(hearth ? 0.4 : 0.49).pow2().negate().exp();
    // Without a lantern the tank keeps one blue. Beside one, whole beds lean to violet, others to teal.
    const lean = hearth ? p.x.mul(0.83).add(p.z.mul(1.9)).sin().add(p.x.mul(-1.7).add(p.z.mul(0.9)).sin().mul(0.6)).mul(0.31).add(0.5).clamp(0, 1) : undefined;
    colour = vec3(colour.r.mul(0.93).add(colour.b.mul(0.34)), colour.g.mul(0.81),
      colour.b.mul(0.61).add(colour.g.mul(night === 'sanzon' ? 0.74 : 0.33)).add(colour.r.mul(0.27)))
      .mul(spot.mul(hearth ? 1.05 : 0.76).add(shade))
      .max(0)
      .pow(night === 'sanzon' ? 0.95 : 0.87);
    if (lean) colour = mix(colour, vec3(colour.r.add(colour.b.mul(0.52)), colour.g.mul(0.5), colour.b.mul(0.92)), lean.mul(0.75));
    // The lit water stands behind and around everything. It outlines wood and
    // leaves, and the bed returns some of it to the undersides.
    const n: N = normalWorld;
    const turn = normalize((cameraPosition as N).sub(p)).dot(n).abs().oneMinus();
    const rim = turn.pow(3).mul(n.y.mul(0.35).add(0.65)).mul(exposure.mul(0.6).add(0.4));
    const bounce = n.y.mul(-0.5).add(0.5).mul(p.y.mul(-0.16).add(0.55));
    const glow = vec3(0.07, 0.2, 0.34).mul(rim).add(vec3(0.2, 0.3, 0.36).mul(bounce).mul(colour));
    const seen = colour.mul(cast).add(glow.mul(beam.mul(0.5).add(0.5))).mul(lamp);
    return hearth ? seen.add(hearthlight(p, own).mul(sky.mul(0.6).add(0.4))) : seen;
  }
  return colour.mul(cast).mul(lamp);
}
