import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector3 } from 'three/webgpu';
import { cameraPosition, float, mix, positionWorld, texture, uniform, vec3 } from 'three/tsl';
import { irradiance } from './irradiance';
import { shadeAt } from './penumbra';
import { pool } from './lamp';
import { canopy } from './nature/canopy';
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


// Clip the segment from this point to the eye at its first water boundary.
// This is independent of lens extension, even when looking down from above.
export function wetDistance(p: N): N {
  const toEye = (cameraPosition as N).sub(p);
  const edge = vec3(6, 2.7, 2.5).sub(p.mul(toEye.sign())).max(0);
  const exit = edge.div(toEye.abs().max(.00001));
  return exit.x.min(exit.y).min(exit.z).min(1).mul(toEye.length());
}

// Refracted light on a swimmer or a fitting, .318 on average at mid height.
// It carries the falloff of the lamp, so a fish near the surface is brighter
// than one over the sand. Skins read it as .62 of itself plus .8.
export function shimmer(p:N):N{
  return irradiance(p).sub(1).mul(.42).mul(pool(p).min(1.4)).add(pool(p).clamp(.5,1.55).sub(1).mul(.85)).add(.318);
}

// Reef scenery. The lamp comes from above through ripples, colonies shade one
// another, sand and rock return a little light upwards. The water between the
// subject and the lens is added later, in medium.ts.
export function illuminate(base: N, normal: N, receiver = false): N {
  const p = positionWorld as N;
  const open = canopy(p.add(normal.mul(0.09)));
  const beam = pool(p);
  const facing = normal.dot(vec3(-0.27, 0.87, 0.41));
  // Tissue and algae scatter inside: the terminator is soft and warm.
  const wrap = vec3(0.36, 0.25, 0.22);
  const incidence = facing.add(wrap).div(wrap.add(1)).max(0).pow(1.25);
  const ripple = irradiance(p).sub(1).mul(facing.max(0).mul(1.1).add(0.15)).add(1).max(0.12);
  const shade = receiver ? float(1).sub(shadeAt(p)) : float(1);
  const sun = incidence.mul(ripple).mul(beam).mul(open.mul(0.9).add(0.1)).mul(shade);
  const up = normal.y.mul(0.5).add(0.5);
  const sky = mix(vec3(0.21, 0.22, 0.25), vec3(0.32, 0.46, 0.7), up).mul(open.mul(0.65).add(0.35)).mul(beam.mul(0.6).add(0.4)).mul(shade.mul(0.45).add(0.55));
  const radiance = sun.mul(vec3(3, 2.9, 2.85)).add(sky);
  // Polyps and films stand off the skeleton and catch light at the silhouette.
  const view = (cameraPosition as N).sub(p).normalize();
  const fuzz = float(1).sub(normal.dot(view).abs()).pow(2.6).mul(0.42);
  const nap = base.mul(0.8).add(0.03).mul(fuzz).mul(sky.add(sun.mul(0.5)));
  return base.mul(radiance).add(nap).mul(lamp);
}
