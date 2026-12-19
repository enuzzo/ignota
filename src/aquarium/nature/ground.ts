import { DoubleSide, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, float, mix, normalWorld, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import type { Fresh } from '../catalog';
import type { N } from '../../tsl';
import { unitAt } from '../../genome/hash';
import { Relief, Surface, abs, hill, min, max, noise, sin, step, sqrt } from './field';
import { daylight, grain, tile } from './daylight';
import { alluvium } from './alluvium';
import type { Bed } from './stone';

export function channel(x: number, z: number) {
  const centre = 1.25 + 0.62 * sin(z * 1.61 + 0.55) - 0.47 * z;
  return abs(x - centre + noise(x * 6, z * 6) * 0.08) - (0.33 + max(0, z + 2.45) ** 1.48 * 0.32);
}

export function slope(layout: Fresh): Bed {
  return (x, z) => {
    const rear = (2.5 - z) * 0.2;
    const swell = 0.057 * noise(x * 1.19, z * 1.71) + 0.027 * noise(x * 3.86, z * 2.7) + 0.009 * noise(x * 12, z * 16);
    const mounds =
      layout === 'sanzon'
        ? 0.96 * hill(x, z, 2.32, -0.96, 2.36, 2.06) +
          0.38 * hill(x, z, -2.21, -0.35, 2.25, 1.66) +
          0.17 * hill(x, z, -4.96, 0.81, 1.86, 0.77) +
          0.13 * hill(x, z, 0.06, 1.16, 1.76, 0.77)
        : layout === 'iwagumi'
          ? 0.99 * hill(x, z, -2.86, -0.89, 2.32, 1.69) +
            0.76 * hill(x, z, 3.98, -1, 2.1, 1.82) +
            0.29 * hill(x, z, -0.9, 0.27, 1.13, 1.01) +
            0.25 * hill(x, z, 1.54, 0.79, 1.01, 1.23) +
            0.12 * hill(x, z, -3.85, 1.63, 1.08, 0.52)
          : (0.53 * hill(x, z, -3.63, -0.31, 2.1, 1.5) +
              0.35 * hill(x, z, 4.6, -0.82, 2, 1.6) +
              0.46 * step(0.02, 0.91, channel(x, z))) *
            step(2.4, 0.7, z);
    return -2.455 + 0.48 * rear + 0.28 * rear ** 2 + mounds * step(2.56, 1.72, z) + swell * (0.17 + 0.83 * step(2.5, 2.07, z));
  };
}

// A seamless layer of irregular soil pellets. The same surface works for
// the cut through the substrate and for the isolated grains seen from above.
function gravel() {
  const n = 512,
    cells = 32;
  return tile(n, (x, y, i, data) => {
    const u = (x * cells) / n,
      v = (y * cells) / n;
    let high = -1,
      light = 0,
      tint = 0;
    for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++)
      for (let k = Math.floor(u) - 1; k <= Math.floor(u) + 1; k++) {
        const id = (j & 31) * 32 + (k & 31);
        const r = 0.38 + 0.32 * unitAt(440, id);
        const a = (u - k - 0.12 - 0.76 * unitAt(441, id)) / r;
        const b = (v - j - 0.1 - 0.81 * unitAt(442, id)) / (r * (0.69 + 0.33 * unitAt(443, id)));
        const d = 1 - a * a - b * b;
        if (d < 0) continue;
        const c = sqrt(d);
        const top = c + unitAt(444, id) * 0.43;
        if (top < high) continue;
        high = top;
        tint = unitAt(445, id);
        light = min(1, max(0, c * 0.58 + 0.53 * b - 0.26 * a));
      }
    data[i] = 255 * light;
    data[i + 1] = 255 * tint;
    data[i + 2] = 255 * min(1, max(0, high));
    data[i + 3] = 255 * unitAt(346, i);
  });
}

// A fine silicate bed has filled interstices, angular flakes, occasional
// dark grains and pale quartz faces. Rasterise several layers once, then
// use mip derivatives to integrate them when seen from the far glass.
function quartzLight(uv: N, grit: N) {
  const size = 512,
    field = new Uint8Array(size * size);
  for (let i = 0; i < field.length; i++) field[i] = 73 + unitAt(748, i) * 97;
  for (let k = 0; k < 30400; k++) {
    const r = (f: number) => unitAt(302389, k, f);
    const x = r(1) * size,
      z = r(2) * size,
      a = r(3) * Math.PI;
    const u = sin(a),
      v = Math.cos(a);
    const breadth = 1.13 + 3.14 * r(4) ** 1.64,
      step = breadth * (0.48 + 0.5 * r(5));
    const edge = (r(6) - 0.5) * 0.48;
    const albedo = r(7) < 0.024 ? 0.22 + 0.17 * r(8) : 0.656 + 0.54 * r(8);
    const facet = (r(9) - 0.5) * 0.36;
    for (let j = Math.floor(z - breadth); j <= z + breadth; j++)
      for (let i = Math.floor(x - breadth); i <= x + breadth; i++) {
        const dx = i - x,
          dz = j - z;
        const tx = (dx * u + dz * v) / breadth,
          ty = (dx * v - dz * u) / step;
        const h = 1 - tx * tx - ty * ty;
        if (h < 0 || tx + ty > 1.02 + edge || ty - 0.76 * tx > 0.926 - edge) continue;
        const l = 0.39 + 0.41 * sqrt(h) + (0.29 * (dz - dx * 0.31)) / breadth + (ty > edge ? facet : 0);
        const offset = (i & 511) + (j & 511) * 512;
        field[offset] = min(255, max(0, 169 * (l * albedo + 0.087 * unitAt(35330, k, offset))));
      }
  }
  const map = tile(size, (x, y, i, data) => {
    data[i] = field[x + y * size];
  });
  const warped = uv.add(grit.gr.sub(0.5).mul(0.018));
  const a = map.sample(warped.mul(1.63)).r;
  const b = map.sample(vec2(uv.x.sub(uv.y.mul(0.76)), uv.y.add(uv.x.mul(0.76))).mul(2.19)).r;
  return a.mul(0.83).add(b.mul(0.58)).add(grit.r.mul(0.36)).add(0.156);
}

export function ground(layout: Fresh, bed: Bed, relief: Relief) {
  const gravelBed = layout === 'ryuboku' ? alluvium(bed, relief, channel) : undefined;
  const floor = new Surface();
  const vertex = (x: number, z: number, drop: number) => {
    const top = bed(x, z),
      y = top * (1 - drop) - 2.701 * drop;
    floor.position.push(x, y, z);
    floor.traits.push(layout !== 'ryuboku' ? 1 : step(-0.02, 0.21, channel(x, z)), top - y, noise(x, z), 1);
  };
  floor.grid(276, 120, (s, t) => vertex((s - 0.5) * 12, 2.5 - t * 5, 0));
  floor.grid(276, 3, (s, t) => vertex((s - 0.5) * 12, 2.5, 1 - t));
  floor.grid(276, 3, (s, t) => vertex((0.5 - s) * 12, -2.5, 1 - t));
  for (const side of [-1, 1]) floor.grid(120, 3, (s, t) => vertex(side * 6, side * (0.5 - s) * 5, 1 - t));
  const geo = floor.geometry();
  relief.bake(geo);
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const p: N = positionWorld,
    a: N = attribute('traits', 'vec4'),
    n: N = normalWorld;
  const wall: N = float(1).sub(smoothstep(0.018, 0.23, n.y.abs()));
  const uv = vec2(mix(p.x, p.z, wall.mul(n.x.abs())), mix(p.z.negate(), p.y, wall));
  const pellets = gravel();
  const loam = pellets.sample(uv.mul(1.18));
  const grit = grain(uv.mul(1.23));
  const seed = loam.r.mul(0.65).add(0.2).mul(loam.b.mul(0.76).add(0.24)).mul(loam.g.add(0.41));
  const soil = mix(vec3(0.094, 0.058, 0.04), vec3(0.216, 0.183, 0.152), smoothstep(0.79, 1, loam.g)).mul(seed);
  const carpet = vec3(0.064, 0.164, 0.011).mul(grit.r.pow(2).mul(2.3).add(0.24));
  const turf = smoothstep(0.12, 0.36, float(2.5).sub(p.z).add(grit.g.mul(0.27)));
  const earth = mix(soil, carpet, float(1).sub(wall).mul(a.x).mul(turf).mul(0.72));
  const gritLight = layout === 'ryuboku' ? quartzLight(uv, grit) : float(1);
  const contact = gravelBed ? mix(gravelBed.shadow, 1, wall) : float(1);
  const quartz = vec3(0.62, 0.528, 0.407).mul(gritLight).mul(grit.g.mul(0.46).add(0.76)).mul(contact);
  const base = mix(quartz, earth, a.x).mul(grit.a.mul(0.4).add(0.8));
  const shade = a.w.mul(float(1).sub(smoothstep(0.012, 0.38, a.y).mul(0.74)));
  const rim = soil.mul(wall).mul(a.x).mul(0.68).mul(shade.mul(0.69).add(0.31));
  mat.colorNode = daylight(base, shade, n.dot(vec3(-0.25, 0.961, 0.119)).max(0), 0.62).add(rim);
  const mesh = new Mesh(geo, mat);
  mesh.name = 'Substrate';
  if (gravelBed) mesh.add(gravelBed.mesh);
  return mesh;
}
