import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector3 } from 'three/webgpu';
import { cameraPosition, float, positionWorld, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { shadeAt } from './penumbra';
import type { N } from '../tsl';

export const seconds = uniform(0);
export const lamp = uniform(new Vector3(1, 1, 1));
export const sea = uniform(new Vector3(0.009, 0.132, 0.318));

// A tile of refracted light. Trace parallel rays through the slopes of a periodic
// wave field and distribute each arrival between four receivers. Fold lines
// collect many arrivals. Store the slopes beside the flux to advect it later.
function focusMap() {
  const n = 256,
    k = 3;
  const flux = new Float32Array(n * n),
    pixels = new Uint8Array(n * n * 4);
  const waves = [
    [3, 4],
    [1, -7],
    [6, 2],
    [7, -4],
    [4, 9],
    [10, -2],
    [9, 7],
    [2, -11],
    [13, 5],
    [7, -13],
  ];
  const sin = Float32Array.from({ length: n * k }, (_, i) => Math.sin((i * 2 * Math.PI) / (n * k)));
  const add = (x: number, y: number, w: number) => {
    flux[(y & 255) * n + (x & 255)] += w;
  };
  for (let y = 0; y < n * k; y++)
    for (let x = 0; x < n * k; x++) {
      let dx = 0,
        dy = 0;
      for (let i = 0; i < waves.length; i++) {
        const wave = waves[i],
          a = wave[0],
          b = wave[1];
        const slope = (sin[(a * x + b * y + 17 * n * k + i * i * 71) % (n * k)] * 15) / (a * a + b * b);
        dx += a * slope;
        dy += b * slope;
      }
      const u = x / k + dx,
        v = y / k + dy,
        ix = Math.floor(u),
        iy = Math.floor(v),
        h = u - ix,
        f = v - iy;
      add(ix, iy, (1 - h) * (1 - f));
      add(ix + 1, iy, h * (1 - f));
      add(ix, iy + 1, (1 - h) * f);
      add(ix + 1, iy + 1, h * f);
      if (x % k === 0 && y % k === 0) {
        const j = 4 * ((y / k) * n + x / k);
        pixels[j + 1] = 128 + dx * 8;
        pixels[j + 2] = 128 + dy * 8;
        pixels[j + 3] = 255;
      }
    }
  for (let i = 0; i < flux.length; i++) pixels[4 * i] = Math.min(255, (flux[i] * 49) / (k * k));
  const map = new DataTexture(pixels, n, n);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return texture(map) as N;
}

export const ripples = focusMap();
const t = seconds as N;

// Clip the segment from this point to the eye at its first water boundary.
// This is independent of lens extension, even when looking down from above.
export function wetDistance(p: N): N {
  const toEye = (cameraPosition as N).sub(p);
  const edge = vec3(6, 2.7, 2.5).sub(p.mul(toEye.sign())).max(0);
  const exit = edge.div(toEye.abs().max(.00001));
  return exit.x.min(exit.y).min(exit.z).min(1).mul(toEye.length());
}

export function shimmer(uv: N): N {
  const a = ripples.sample(uv.add(t.mul(vec2(0.018, -0.023))));
  const b = ripples.sample(
    uv.yx
      .mul(1.37)
      .add(t.mul(vec2(0.042, 0.013)))
      .add(a.gb.sub(0.5).mul(0.091))
  );
  const c = ripples.sample(uv.add(t.mul(vec2(0.018, -0.023))).add(b.gb.sub(0.5).mul(0.13)));
  return b.r.mul(0.66).add(c.r);
}

// The two light bars send down overlapping cones. Only light passing
// through water is attenuated, regardless of the lens extension.
export function illuminate(base: N, normal: N, receiver = false): N {
  const p = positionWorld as N;
  const below = float(2.7).sub(p.y);
  const uv = p.xz.add(below.mul(vec2(-0.16, 0.19))).mul(0.255);
  const light = shimmer(uv);
  const incidence = normal
    .dot(vec3(-0.31, 0.825, 0.468))
    .mul(0.77)
    .add(0.23)
    .max(0);
  const rim = normal.dot(vec3(0.48, 0.66, -0.57)).max(0);
  const field = p.x.abs().sub(2.36).mul(0.33).abs().pow(2).mul(-0.62).exp().mul(0.46).add(0.64);
  const sun = incidence.mul(light.mul(1.63).add(0.5)).mul(field);
  const direct = receiver ? sun.mul(float(1).sub(shadeAt(p))) : sun;
  const radiance = vec3(0.19, 0.238, 0.365)
    .add(direct.mul(vec3(1.19, 1.14, 1.09)))
    .add(rim.mul(vec3(0.42, 0.54, 0.69)));
  const path = wetDistance(p);
  const transmission = path.mul(vec3(-0.083, -0.037, -0.019)).exp();
  const scatter = path.mul(0.014).mul(smoothstep(-2.8, 2.7, p.y).add(0.26));
  const sheen = normal
    .dot(vec3(-0.18, 0.53, 0.828))
    .max(0)
    .pow(28)
    .mul(0.079)
    .mul(field);
  return base.mul(radiance).add(sheen).mul(transmission).mul(lamp).add(scatter.mul(sea));
}
