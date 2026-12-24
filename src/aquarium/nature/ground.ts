import { DoubleSide, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, float, mix, normalWorld, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import type { Fresh } from '../catalog';
import type { N } from '../../tsl';
import { unitAt } from '../../genome/hash';
import { Relief, Surface, abs, hill, min, max, noise, sin, step, sqrt } from './field';
import { daylight, grain, tile } from './daylight';
import { alluvium } from './alluvium';
import { silica } from './silica';
import type { Bed } from './stone';

export function channel(x: number, z: number) {
  const centre = 1.25 + 0.62 * sin(z * 1.61 + 0.55) - 0.47 * z;
  return abs(x - centre + noise(x * 6, z * 6) * 0.08) - (0.33 + max(0, z + 2.45) ** 1.48 * 0.32);
}

/** Where the current turns round the great stone of a sanzon it keeps the ground bare: negative over that gravel. */
export function eddy(x: number, z: number) {
  const centre = 2.3 - 0.36 * z + 0.2 * sin(z * 1.7), wide = 0.42 * step(-0.05, 0.75, z) * (0.62 + 0.16 * z) - 0.12;
  return abs(x - centre + noise(x * 3.1, z * 2.7) * 0.13 + noise(x * 9, z * 9) * 0.05) - wide;
}

export function slope(layout: Fresh): Bed {
  return (x, z) => {
    const rear = (2.5 - z) * 0.2;
    const swell = 0.057 * noise(x * 1.19, z * 1.71) + 0.027 * noise(x * 3.86, z * 2.7) + 0.009 * noise(x * 12, z * 16);
    const mounds =
      layout === 'sanzon'
        ? 0.96 * hill(x, z, 2.32, -0.96, 2.36, 2.06) +
          0.46 * hill(x, z, -3.9, -0.6, 1.7, 1.3) +
          0.22 * hill(x, z, -5.3, 0.7, 1.2, 0.8) +
          0.16 * hill(x, z, 0.2, 0.9, 1.1, 0.6) +
          0.15 * hill(x, z, 4.6, 0.9, 1.1, 0.6) -
          0.27 * hill(x, z, -1.75, 0.5, 0.95, 1.2) -
          0.12 * step(0.3, -0.25, eddy(x, z))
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

/** `edge` is negative over bare sand, `tint` colours that sand, `turf` is how green the soil between plants looks. */
export interface Floor {
  edge?: Bed;
  tint?: [number, number, number];
  turf?: number;
  /** Ground that is neither soil nor turf: its colour, dark and pale. */
  soil?: [[number, number, number], [number, number, number]];
  /** Light of its own, by place and by how much of it is planted. */
  light?: (at: N, planted: N) => N;
}
export function ground(layout: Fresh, bed: Bed, relief: Relief, own?: Floor) {
  const edge = own ? own.edge : layout === 'ryuboku' ? channel : undefined;
  const floor = new Surface();
  // Behind the front pane the soil runs on under the sand, as when one is poured beside the other.
  const under = (x: number, d: number) => d * (0.5 + 0.17 * noise(x * 1.9 + 3, 41)) + 0.05 * noise(x * 7, d * 3 + 9) * step(0, 0.3, d);
  const vertex = (x: number, z: number, drop: number) => {
    const top = bed(x, z),
      y = top * (1 - drop) - 2.701 * drop;
    floor.position.push(x, y, z);
    floor.traits.push(edge ? step(-0.02, 0.21, edge(x, z) + (z === 2.5 ? under(x, drop) : 0)) : 1, top - y, noise(x, z), 1);
  };
  const cols = 276,
    rows = 120;
  floor.grid(cols, rows, (s, t) => vertex((s - 0.5) * 12, 2.5 - t * 5, 0));
  // The sand mesh is piecewise linear. Land each small grain on its
  // actual triangle. Evaluating the procedural hill between vertices
  // instead could suspend a chip above a convex patch.
  const triangle: Bed = (x, z) => {
    const u = min(cols - 0.00001, max(0, ((x + 6) * cols) / 12));
    const v = min(rows - 0.00001, max(0, ((2.5 - z) * rows) / 5));
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j;
    const k = 3 * (i + j * (cols + 1)),
      row = 3 * (cols + 1),
      p = floor.position;
    const left = p[k + 1],
      right = p[k + 4],
      inner = p[k + row + 1],
      diagonal = p[k + row + 4];
    return a + b < 1
      ? left + (right - left) * a + (inner - left) * b
      : diagonal + (inner - diagonal) * (1 - a) + (right - diagonal) * (1 - b);
  };
  const gravelBed = edge ? alluvium(triangle, relief, edge) : undefined;
  floor.grid(276, edge ? 12 : 3, (s, t) => vertex((s - 0.5) * 12, 2.5, 1 - t));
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
  pellets.value.anisotropy = 4;
  const loam = pellets.sample(uv.mul(1.18));
  const grit = grain(uv.mul(1.23));
  const seed = loam.r.mul(0.65).add(0.2).mul(loam.b.mul(0.76).add(0.24)).mul(loam.g.add(0.41));
  const soil = mix(vec3(0.094, 0.058, 0.04), vec3(0.216, 0.183, 0.152), smoothstep(0.79, 1, loam.g)).mul(seed);
  const carpet = vec3(0.064, 0.164, 0.011).mul(grit.r.pow(2).mul(2.3).add(0.24));
  const turf = smoothstep(0.12, 0.36, float(2.5).sub(p.z).add(grit.g.mul(0.27)));
  const strange = own?.soil && mix(vec3(...own.soil[0]), vec3(...own.soil[1]), smoothstep(0.3, 0.75, grit.r.mul(0.6).add(loam.g.mul(0.4)))).mul(loam.r.mul(0.7).add(0.5));
  const earth = strange ?? mix(soil, carpet, float(1).sub(wall).mul(a.x).mul(turf).mul(0.72 * (own?.turf ?? 1)));
  const sand = edge ? silica(uv, grit).mul(vec3(...(own?.tint ?? [1, 1, 1]))) : vec3(1);
  const contact = gravelBed ? mix(gravelBed.shadow, 1, wall) : float(1);
  const quartz = sand.mul(grit.g.mul(0.276).add(0.862)).mul(contact);
  // Grain by grain along the seam.
  const seam = smoothstep(0.38, 0.62, a.x.add(loam.b.mul(0.62).add(grit.a.mul(0.3)).sub(0.46)));
  const base = mix(quartz, earth, edge ? mix(a.x, seam, wall) : a.x).mul(grit.a.mul(0.4).add(0.8));
  const shade = a.w.mul(float(1).sub(smoothstep(0.012, 0.38, a.y).mul(0.74)));
  const rim = soil.mul(wall).mul(edge ? seam : a.x).mul(0.68).mul(shade.mul(0.69).add(0.31));
  mat.colorNode = daylight(base, shade, n.dot(vec3(-0.25, 0.961, 0.119)).max(0), 0.62).add(rim);
  if (own?.light) mat.colorNode = (mat.colorNode as N).add(own.light(p.xz, a.x).mul(wall.oneMinus()).mul(grit.g.mul(0.8).add(0.5)));
  const mesh = new Mesh(geo, mat);
  mesh.name = 'Substrate';
  if (gravelBed) mesh.add(gravelBed.mesh);
  return { mesh, surface: triangle };
}
