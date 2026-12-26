import {
  BufferGeometry,
  DataTexture,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicNodeMaterial,
  RepeatWrapping,
  Vector3,
} from 'three/webgpu';
import { attribute, float, mix, normalWorld, positionLocal, smoothstep, texture, vec3 } from 'three/tsl';
import { unitAt } from '../genome/hash';
import type { N } from '../tsl';
import { realm } from './ignota/realm';
import { colonyLight } from './nature/nocturne';
import { illuminate } from './light';
import { grain as speckle } from './nature/daylight';
import { scallop } from './nature/scallop';

const { cos, floor, max, min, sin, sqrt } = Math;
const clamp = (x: number) => min(1, max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);

// Centre of the crown (x, y, z), horizontal radii, depth from crown to waist.
// The summits are the sockets for the colonies. The foot stones fill the
// spaces under them and stop short of the front pane to leave a sand channel.
type Stone = [number, number, number, number, number, number];
const shelves: Stone[] = [
  [-2.6, -0.42, -1.08, 1.16, 0.86, 0.85],
  [-3.9, -0.92, -0.72, 0.8, 0.79, 0.75],
  [-0.59, -0.75, -1.19, 0.84, 0.83, 0.85],
  [2.39, -0.62, -0.97, 1.27, 0.97, 0.85],
  [3.92, -1.58, -0.51, 0.97, 0.94, 0.66],
  [-2.7, -1.89, 0.36, 0.91, 0.52, 0.52],
  [2.93, -2.08, 0.42, 0.62, 0.57, 0.44],
  [1.5, -2.28, 0.67, 0.99, 0.8, 0.36],
  [-3.76, -1.92, 0.56, 0.68, 0.47, 0.43],
  [-0.93, -2.14, 0.69, 0.64, 0.38, 0.38],
  [0.29, -2.27, 0.85, 0.42, 0.45, 0.27],
  [3.85, -2.13, 0.48, 0.51, 0.48, 0.4],
  [-2.18, -0.95, 0.22, 0.75, 0.51, 0.66],
  [-0.36, -1.48, 0.13, 0.62, 0.45, 0.54],
  [1.1, -1.25, 0.1, 0.65, 0.6, 0.63],
  [2.61, -1.08, 0.05, 0.64, 0.52, 0.64],
];
const foot: Stone[] = [
  [-4.28, -1.62, -0.34, 0.79, 0.9, 0.7],
  [-3.1, -1.2, -0.38, 1.25, 0.8, 0.98],
  [-1.7, -0.98, -0.95, 0.79, 0.97, 0.98],
  [-0.2, -1.16, -1.23, 1.2, 0.82, 0.99],
  [1.35, -0.94, -1.25, 1, 0.78, 0.97],
  [2.87, -1.12, -0.65, 1.01, 0.96, 0.93],
  [-4.47, -2.18, 0.56, 0.55, 0.56, 0.32],
  [-3.04, -2.28, 0.86, 0.54, 0.51, 0.31],
  [-1.58, -2.02, 0.94, 0.92, 0.48, 0.39],
  [-1.09, -1.65, 0.14, 0.82, 0.6, 0.64],
  [-0.13, -1.99, 0.13, 0.68, 0.68, 0.43],
  [0.71, -1.84, -0.23, 0.83, 0.83, 0.66],
  [1.86, -1.63, -0.01, 0.92, 0.8, 0.63],
  [2.65, -2.14, 0.84, 0.58, 0.61, 0.35],
  [3.34, -1.68, -0.04, 0.66, 0.58, 0.56],
  [4.33, -2.22, 0.82, 0.55, 0.39, 0.34],
  [4.69, -2.08, -0.36, 0.48, 0.63, 0.43],
  [-2.25, -1.67, 0.09, 0.82, 0.55, 0.67],
  [3.23, -2.12, 0.82, 0.65, 0.51, 0.4],
  [-3.91, -1.52, -0.18, 0.64, 0.52, 0.67],
];
const stones = [...shelves, ...foot];

// A small tile of stationary noise, sampled at independent scales for the
// silhouette, the coralline algae on the limestone, and the carbonate grit.
const size = 256;
const noise = Float32Array.from({ length: size * size }, (_, i) => unitAt(901, i) * 2 - 1);
const sample = (u: number, v: number) => noise[(u & 255) + ((v & 255) << 8)];
function field(u: number, v: number) {
  const i = floor(u),
    j = floor(v),
    a = ease(u - i),
    b = ease(v - j);
  return (1 - b) * ((1 - a) * sample(i, j) + a * sample(i + 1, j)) + b * ((1 - a) * sample(i, j + 1) + a * sample(i + 1, j + 1));
}
function relief(x: number, y: number, z: number, k: number) {
  return field(x + y * 0.71, z + k) + field(y - 0.36 * z, x - k) * 0.6;
}

// How near the foot of the rock a place of the sand is, on a grid of its own: swimmers ask for the ground all the time.
const cols = 240, lines = 100;
let near: Float32Array | undefined;
function clearance(x: number, z: number) {
  if (!near) {
    near = new Float32Array((cols + 1) * (lines + 1));
    for (let j = 0; j <= lines; j++) for (let i = 0; i <= cols; i++) {
      const u = i / 20 - 6, v = j / 20 - 2.5;
      let gap = 9;
      for (const [cx, top, cz, w, d, h] of stones) {
        const down = (-2.58 - top + h) / h, cut = 1 - down * down;
        // A stone that ends above the sand has no foot on it.
        if (cut > 0) gap = min(gap, (sqrt(((u - cx) / w) ** 2 + ((v - cz) / d) ** 2) - sqrt(cut)) * min(w, d));
      }
      near[i + j * (cols + 1)] = gap;
    }
  }
  const a = max(0, min(cols - 0.001, (x + 6) * 20)), b = max(0, min(lines - 0.001, (z + 2.5) * 20)), i = floor(a), j = floor(b), s = a - i, t = b - j, k = i + j * (cols + 1);
  return (1 - t) * ((1 - s) * near[k] + s * near[k + 1]) + t * ((1 - s) * near[k + cols + 1] + s * near[k + cols + 2]);
}

/** Sand is thrown against the rock in low drifts, and a little is dug away before them. */
function bed(x: number, z: number) {
  const gap = clearance(x, z), drift = 0.13 * ease(clamp(1 - gap / 0.42)) * (0.55 + 0.75 * clamp(0.5 + field(x * 1.3 + 9, z * 1.6))), scour = 0.035 * ease(clamp(1 - Math.abs(gap - 0.56) / 0.3));
  return -2.615 + drift - scour + 0.038 * field(x * 1.8, z * 2.1) + 0.014 * field(x * 6, z * 6) + 0.007 * sin(z * 19 + 1.7 * sin(x * 4));
}

/** What storms break off a reef and roll to its foot: stubs of branches, most of them dead long enough to be crusted pink. */
function rubble(body: Surface) {
  const unit = new IcosahedronGeometry(1, 2).getAttribute('position');
  for (let i = 0, laid = 0; i < 9000 && laid < 330; i++) {
    const q = (k: number) => unitAt(931, i, k), x = -5.7 + 11.4 * q(0), z = -1.9 + 4.2 * q(1), gap = clearance(x, z);
    const pocket = ease(clamp(0.5 + 0.9 * field(x * 1.1 + 31, z * 1.4)));
    if (gap < -0.1 || q(2) > clamp(1.05 - gap / 0.34) * (0.25 + 0.75 * pocket) + 0.12 * clamp(1 - gap / 1.1) * pocket + 0.004) continue;
    laid++;
    const size = 0.03 + 0.085 * q(3) ** 2.6 * clamp(1.3 - gap * 1.6), stub = q(4) < 0.6, long = size * (stub ? 1.7 + 1.6 * q(5) : 1.1), thick = size * (stub ? 0.5 : 0.8);
    const turn = 6.283 * q(6), c = cos(turn), s = sin(turn), rise = (q(7) - 0.4) * 0.5, y = bed(x, z) + thick * 0.35, light = exposure(x, y + 0.05, z), tone = q(8), ids = new Map<string, number>();
    // Bone white while it is fresh, grey with age, and pink where the algae have it.
    const [r, g, b] = tone < 0.24 ? [0.2, 0.2, 0.19] : tone < 0.6 ? [0.15, 0.085, 0.14] : [0.1, 0.095, 0.11];
    for (let j = 0; j < unit.count; j++) {
      const u = unit.getX(j), v = unit.getY(j), w = unit.getZ(j), key = [u, v, w].map((n) => Math.round(n * 500)).join();
      let id = ids.get(key);
      if (id === undefined) {
        const f = 1 + 0.3 * field(u * 1.7 + i, v * 1.7 + w) + 0.14 * field(u * 4 + i, w * 4 - v), a = long * u * f, h = thick * v * f + a * rise, d = thick * w * f + 0.25 * thick * sin(3 * u + i);
        const shade = light * clamp(0.62 + 0.45 * v) * (0.85 + 0.3 * q(9));
        id = body.vertex(x + a * c - d * s, max(-2.69, y + h), z + a * s + d * c, r * shade, g * shade, b * shade);
        ids.set(key, id);
      }
      body.faces.push(id);
    }
  }
}

// Bake contact and a wider cool penumbra once. A shelf casts the shade
// of the colony that grows from it as well as the shade of its own mass.
function exposure(x: number, y: number, z: number, self = -1) {
  let direct = 1,
    fill = 1;
  for (let i = 0; i < stones.length; ++i) {
    const [cx, top, cz, w, d, h] = stones[i];
    const dx = (x - cx) / w,
      dz = (z - cz) / d;
    const r = dx * dx + dz * dz;
    if (r > 5 || top + 0.39 < y) continue;
    if (i < shelves.length) {
      const dy = (y - top) / h;
      fill *= 1 - 0.64 * clamp(1 - r * 0.88 - dy * dy * 0.75);
    }
    if (i === self) continue;
    const dy = (y - top + h) / h;
    const gap = max(0, sqrt(r + dy * dy) - 0.94);
    direct = min(direct, 0.13 + 0.87 * ease(clamp(gap * 1.95)));
    fill *= 1 - 0.31 * clamp(1 - r * 0.26) * clamp(0.62 - dy * 0.5);
  }
  return direct * max(0.2, fill);
}

class Surface {
  p: number[] = [];
  rgb: number[] = [];
  faces: number[] = [];

  vertex(x: number, y: number, z: number, r: number, g: number, b: number) {
    this.p.push(x, y, z);
    this.rgb.push(r, g, b);
    return this.p.length / 3 - 1;
  }

  geometry() {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    geo.setAttribute('mineral', new Float32BufferAttribute(this.rgb, 3));
    geo.setIndex(this.faces);
    geo.computeVertexNormals();
    return geo;
  }
}

function limestone() {
  const body = new Surface();
  // Fine enough for the smallest pits, a sixth of a stone: with fewer faces they turned into straight ridges.
  const templates = [new IcosahedronGeometry(1, 15), new IcosahedronGeometry(1, 11)];
  stones.forEach(([cx, top, cz, w, d, h], index) => {
    const unit = templates[index < shelves.length ? 0 : 1].getAttribute('position');
    const ids = new Map<number, number>();
    for (let j = 0; j < unit.count; j++) {
      const u = unit.getX(j),
        v = unit.getY(j),
        t = unit.getZ(j);
      const key = Math.round(1000 * u) + 2048 * Math.round(1000 * v) + 4194304 * Math.round(1000 * t);
      let id = ids.get(key);
      if (id === undefined) {
        const swell = relief(2 * u, 2 * v, 2 * t, 43 * index);
        const knobs = relief(6 * u, 6 * v, 6 * t, 17 * index);
        const pits = relief(11 * u, 11 * v, 11 * t, 13 * index);
        const scale = 1 + swell * 0.17 + knobs * 0.095 + pits * 0.068;
        const x = cx + w * (scale * u + 0.082 * knobs * (1 - v));
        const z = cz + d * (scale * t + 0.072 * swell * (1 - v));
        const y = max(-2.69, top - h + h * v * (1 + (scale - 1) * clamp((1 - v) * 7)));
        const cream = clamp(0.41 + relief(x * 5, y * 5, z * 5, 71) * 0.55 + knobs * 0.2);
        const pink = clamp(0.46 + relief(x * 3, y * 3, z * 3, 13) * 0.77);
        const light =
          exposure(x, y, z, index) *
          (0.58 + cream * 0.75) *
          clamp((y + 2.66) * 3.5 + 0.28) *
          // Sand lies on what looks up near the ground.
          (1 + 1.1 * clamp(1 - (y + 2.5) / 0.4) * clamp(v * 1.6 + 0.2)) *
          clamp(0.68 + (scale - 1) * 1.5 + v * 0.24);
        id = body.vertex(
          x,
          y,
          z,
          (0.122 + 0.106 * pink) * light,
          (0.084 + 0.045 * cream) * light,
          (0.189 + 0.075 * cream + 0.025 * pink) * light
        );
        ids.set(key, id);
      }
      body.faces.push(id);
    }
  });
  templates.forEach((t) => t.dispose());
  rubble(body);
  return body;
}

// A spatial index on the actual triangles keeps every colony rooted even
// on a steep shoulder, and is also available to the swimmers.
let terrain: ReturnType<typeof mapTerrain> | undefined;
function mapTerrain() {
  const body = limestone();
  const bins = new Map<number, number[]>();
  const { p, faces } = body;
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i] * 3,
      b = faces[i + 1] * 3,
      c = faces[i + 2] * 3;
    const x0 = floor(8 * min(p[a], p[b], p[c])),
      x1 = floor(8 * max(p[a], p[b], p[c]));
    const z0 = floor(8 * min(p[a + 2], p[b + 2], p[c + 2])),
      z1 = floor(8 * max(p[a + 2], p[b + 2], p[c + 2]));
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const key = x + z * 128;
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key)!.push(a, b, c);
      }
  }
  return { body, bins };
}

export function rockHeight(x: number, z: number): number {
  const { body, bins } = (terrain ??= mapTerrain());
  const p = body.p,
    bin = bins.get(floor(x * 8) + floor(z * 8) * 128);
  let y = bed(x, z);
  if (bin)
    for (let i = 0; i < bin.length; i += 3) {
      const a = bin[i],
        b = bin[i + 1],
        c = bin[i + 2];
      const dx = x - p[a],
        dz = z - p[a + 2];
      const ux = p[b] - p[a],
        uz = p[b + 2] - p[a + 2],
        vx = p[c] - p[a],
        vz = p[c + 2] - p[a + 2];
      const det = ux * vz - uz * vx;
      if (det >= 0) continue;
      const u = (dx * vz - dz * vx) / det,
        v = (dz * ux - dx * uz) / det;
      if (u >= 0 && v >= 0 && u + v <= 1) y = max(y, (1 - u - v) * p[a + 1] + u * p[b + 1] + v * p[c + 1]);
    }
  return y;
}

function sediment() {
  const sand = new Surface();
  const nx = 192,
    nz = 80;
  for (let k = 0; k <= nz + 1; k++)
    for (let i = 0; i <= nx; i++) {
      const x = (i * 12) / nx - 6,
        z = (min(k, nz) * 5) / nz - 2.5;
      const apron = k > nz;
      const y = apron ? -2.7 : bed(x, z);
      const light = exposure(x, y, z) * (apron ? 0.47 : 1) * (0.94 + field(x * 3, z * 4) * 0.06);
      const a = sand.vertex(x, y, z, 0.62 * light, 0.61 * light, 0.58 * light + 0.024 * (1 - light));
      if (i && k) sand.faces.push(a - nx - 2, a - 1, a, a - nx - 2, a, a - nx - 1);
    }
  // Close the soil apron on the other three panes for the rotating view.
  for (const side of [-1,0,1]) {
    const n=side?nz:nx;
    for (let i=0;i<=n;i++) {
      const x=side?side*6:6-i*12/n, z=side?side*(2.5-5*i/n):-2.5;
      const light=.24*exposure(x,bed(x,z),z);
      const a=sand.vertex(x,bed(x,z),z,light,light*.978,light*.921);
      sand.vertex(x,-2.708,z,.024,.021,.018);
      if(i)sand.faces.push(a-2,a-1,a,a-1,a+1,a);
    }
  }
  // Small broken shells and grains of basalt, each with its own silhouette.
  for (let k = 0; k < 1250; k++) {
    const x = unitAt(12, k) * 11.93 - 5.965,
      z = unitAt(21, k) * 4.93 - 2.465;
    if (rockHeight(x, z) > -2.51) continue;
    const y = bed(x, z),
      radius = 0.007 + unitAt(22, k) ** 2 * 0.023;
    const tone = unitAt(23, k);
    const b = (tone < 0.39 ? 0.058 : 0.35 + tone * 0.53) * exposure(x, y, z);
    const a = sand.vertex(x + radius * 0.21, y + radius * 0.85, z, b, b, b);
    for (let j = 0; j < 5; j++) {
      const angle = (j * 2 * Math.PI) / 5 + k,
        r = radius * (0.67 + 0.75 * unitAt(73, k, j));
      sand.vertex(x + r * cos(angle), y - 0.006, z + r * sin(angle), b * 0.42, b * 0.45, b * 0.47);
      sand.faces.push(a, a + 1 + ((j + 1) % 5), a + 1 + j);
    }
  }
  return sand.geometry();
}

// Two bytes of tangent slopes, one of mineral value, one of pore depth.
// Mipmaps filter the fine relief when the camera pulls back to the full tank.
function grain(rock: boolean) {
  const pixels = new Uint8Array(size * size * 4);
  const relief = new Float32Array(noise.length);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = j * size + i;
      const f = noise[k] * 0.2 + 0.38 * field(i * 0.5, j * 0.5) + 0.6 * field(i * 0.25, j * 0.25);
      const v = rock
        ? 0.58 * field(i * 0.0625, j * 0.0625) + 0.55 * field(i * 0.125, j * 0.125) + f * 0.56
        : noise[k] * 0.66 + f * 0.31;
      const pit = rock ? ease(clamp((-f - 0.32) * 3.7)) : ease(clamp((v - 0.44) * 3.8));
      relief[k] = v + (rock ? -0.63 : 0.15) * pit;
      pixels[k * 4 + 2] = 255 * clamp(0.5 + 0.425 * v);
      pixels[k * 4 + 3] = 255 * pit;
    }
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = j * size + i;
      pixels[k * 4] = 255 * clamp(0.5 + (relief[j * size + ((i - 1) & 255)] - relief[j * size + ((i + 1) & 255)]) * 0.52);
      pixels[k * 4 + 1] = 255 * clamp(0.5 + (relief[((j - 1) & 255) * size + i] - relief[((j + 1) & 255) * size + i]) * 0.52);
    }
  const tile = new DataTexture(pixels, size, size);
  tile.wrapS = tile.wrapT = RepeatWrapping;
  tile.magFilter = LinearFilter;
  tile.minFilter = LinearMipmapLinearFilter;
  tile.generateMipmaps = tile.needsUpdate = true;
  return tile;
}

// Two tanks share this rock: its body is the same, its skin is not (see `realm`).
function mineral(rock: boolean) {
  const mat = new MeshBasicNodeMaterial();
  const tile = grain(rock);
  const n: N = normalWorld,
    p: N = positionLocal.mul(rock ? 0.85 : 1.38);
  const weights = n.mul(n);
  const xy: N = texture(tile, p.xy),
    xz: N = texture(tile, p.xz),
    zy: N = texture(tile, p.zy);
  const s = xy.mul(weights.z).add(xz.mul(weights.y)).add(zy.mul(weights.x));
  const base: N = attribute('mineral', 'vec3');
  const value = rock ? s.b.mul(1.32).add(0.37).mul(s.a.mul(-0.77).add(1)) : s.b.mul(0.66).add(0.66).add(s.a.mul(0.33));
  const coat: N = texture(tile, (positionLocal as N).xy.add((positionLocal as N).z.mul(0.7)).mul(0.23)).b;
  const growth: N = rock ? speckle((positionLocal as N).xy.add((positionLocal as N).zy.mul(0.63)).mul(0.6)) : float(0);
  const pits: N = rock ? scallop((positionLocal as N).xy.add((positionLocal as N).zx.mul(0.7)).mul(0.75)) : float(0);
  const slope = vec3(
    xy.r.sub(0.5).mul(weights.z).add(xz.r.sub(0.5).mul(weights.y)),
    xy.g.sub(0.5).mul(weights.z).add(zy.g.sub(0.5).mul(weights.x)),
    zy.r.sub(0.5).mul(weights.x).add(xz.g.sub(0.5).mul(weights.y))
  );
  // Coralline crust over bare limestone. Sand stays a mid grey: the lamp makes it white,
  // and the ripples keep room to show.
  const bare = smoothstep(0.44, 0.7, xy.b.mul(weights.z).add(xz.b.mul(weights.y)).add(zy.b.mul(weights.x)).mul(0.5).add(coat.mul(0.5)));
  // Purple crust grows in plates between bare grey stone, turf and a little rust.
  const turf = rock ? smoothstep(0.4, 0.62, growth.g) : float(0);
  const plate = rock ? smoothstep(0.38, 0.52, growth.r.mul(0.7).add(coat.mul(0.3))) : float(0);
  const stony = base.g.mul(vec3(2.75, 2.45, 2.05));
  const encrusted = mix(stony, base.mul(vec3(1.5, 1.2, 1.12)), plate.mul(0.82));
  const rust = rock ? smoothstep(0.6, 0.72, coat) : float(0);
  // The twin's rock is dark glassy basalt with a violet crust, and light lives in its seams.
  const seam: N = rock && realm ? smoothstep(0.42, 0.66, growth.g).mul(smoothstep(0.66, 0.3, pits.r)).mul(plate.mul(0.6).add(0.4)) : float(0);
  const albedo = realm
    ? rock
      ? mix(base.g.mul(vec3(0.85, 0.75, 1.5)), base.g.mul(vec3(1.55, 0.42, 1.5)), plate.mul(0.75)).mul(pits.r.mul(1.7).add(0.25))
      : base.g.mul(vec3(0.3, 0.24, 0.4))
    : rock
    ? mix(mix(mix(encrusted, base.g.mul(vec3(3.1, 1.25, 1)), rust.mul(0.55)), base.g.mul(vec3(1.35, 1.32, 0.62)), turf.mul(0.62)), stony.mul(1.35), bare.mul(0.62)).mul(pits.r.mul(1.5).add(0.3))
    : base.mul(vec3(0.66, 0.635, 0.58));
  mat.colorNode = illuminate(albedo.mul(value), n.add(slope.mul(rock ? 1.34 : 0.42)).add(rock ? vec3(pits.b.sub(0.5), pits.a.sub(0.5), 0).mul(2) : vec3(0)).normalize(), true);
  if (rock && realm) mat.colorNode = (mat.colorNode as N).add(colonyLight(seam, vec3(0.06, 0.95, 1.15)));
  mat.addEventListener('dispose', () => tile.dispose());
  return mat;
}

// Small mats of fluorescent button polyps at the water-facing edge of
// a shelf. Their oral discs tilt towards the water column as they open.
function polyps() {
  const buttons = new Surface();
  const centres = [
    [-4.39, 0.69],
    [-1.76, 1.03],
    [3.19, 0.96],
    [4.4, 0.92],
    [-0.73, 0.86],
  ];
  centres.forEach(([cx, cz], k) => {
    for (let j = 0; j < 33; j++) {
      const phase = 2.4 * j + k,
        spread = sqrt(j) * 0.063;
      const x = cx + spread * cos(phase),
        z = cz + spread * sin(phase) * 0.7;
      const y = rockHeight(x, z);
      if (y < -2.47 || y > -1.66) continue;
      const axis = new Vector3(3 * (x - cx), 1, 0.67 + 2 * (z - cz)).normalize();
      const tangent = new Vector3(0, 0, 1).cross(axis).normalize();
      const bitangent = axis.clone().cross(tangent);
      const radius = 0.034 + 0.033 * unitAt(81, k, j);
      const light = 0.65 + 0.49 * unitAt(62, k, j);
      const centre = buttons.vertex(x + axis.x * 0.048, y + axis.y * 0.048, z + axis.z * 0.048, 0.35, 0.57, 0.23);
      const sides = 10;
      for (let ring = 0; ring < 3; ring++)
        for (let l = 0; l < sides; l++) {
          const angle = (2 * Math.PI * l) / sides;
          const r = radius * [0.48, 1, 0.51][ring];
          const point = new Vector3(x, y, z)
            .addScaledVector(axis, [0.059, 0.067, -0.041][ring])
            .addScaledVector(tangent, r * cos(angle))
            .addScaledVector(bitangent, r * sin(angle));
          buttons.vertex(
            point.x,
            point.y,
            point.z,
            light * [0.017, 0.17, 0.012][ring],
            light * [0.078, 0.42, 0.033][ring],
            light * [0.045, 0.17, 0.044][ring]
          );
          const a = centre + 1 + ring * sides + l,
            b = centre + 1 + ring * sides + ((l + 1) % sides);
          if (!ring) buttons.faces.push(centre, a, b);
          else buttons.faces.push(a - sides, a, b, a - sides, b, b - sides);
        }
    }
  });
  const material = new MeshBasicNodeMaterial();
  material.colorNode = illuminate(attribute('mineral', 'vec3'), normalWorld, true);
  return new Mesh(buttons.geometry(), material);
}

export function makeRocks(): Group {
  const bank = new Group();
  const { body } = (terrain ??= mapTerrain());
  bank.add(new Mesh(body.geometry(), mineral(true)), new Mesh(sediment(), mineral(false)), polyps());
  return bank;
}
