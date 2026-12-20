import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicNodeMaterial,
  RedFormat,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cos as cosine,
  sin as sine,
  float,
  mix,
  normalWorld,
  normalize,
  positionWorld,
  smoothstep,
  texture,
  vec2,
  vec3,
} from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { lamp } from '../light';
import { daylight, grain } from './daylight';
import { PI, Surface, type Relief, abs, cos, exp, floor, max, min, noise, sin, step } from './field';
import type { Bed } from './stone';
import { shards } from './shards';

// Deposit grains at the toe of each bank. The finer fraction reaches
// the middle of the channel. Shadows share a filtered contact sheet so
// a distant pebble dissolves into its bed without a draw per shadow.
export function alluvium(bed: Bed, relief: Relief, channel: Bed) {
  const surface = new Surface();
  const width = 2304,
    height = 960,
    pitch = width / 12;
  const contact = new Uint8Array(width * height).fill(255);
  // In local stone coordinates, convolve the occlusion at the waterline
  // with the larger soft footprint of a strip light above the water.
  // The shadow trails away from the light, the contact stays at the foot.
  function imprint(x: number, z: number, length: number, breadth: number, rise: number, c: number, s: number) {
    const u = (x + 6) * pitch - 0.5,
      v = (z + 2.5) * pitch - 0.5;
    const rx = length * pitch + 0.21,
      rz = breadth * pitch + 0.21;
    const shiftX = rise * 0.47 * pitch,
      shiftZ = -rise * 0.428 * pitch;
    const boundX = 2.62 * Math.hypot(rx * c, rz * s) + shiftX;
    const boundZ = 2.62 * Math.hypot(rx * s, rz * c) - shiftZ;
    const biasX = (c * shiftX + s * shiftZ) / rx,
      biasZ = (c * shiftZ - s * shiftX) / rz;
    for (let j = max(0, floor(v - boundZ)); j <= v + boundZ && j < height; j++) {
      for (let i = max(0, floor(u - boundX)); i <= u + boundX && i < width; i++) {
        const dx = i - u,
          dz = j - v;
        const a = (c * dx + s * dz) / rx,
          b = (c * dz - s * dx) / rz;
        const edge = a * a + b * b;
        const umbra = (a - biasX) ** 2 + (b - biasZ) ** 2;
        const ambient = (1 - 0.296 * exp(-0.74 * edge)) * (1 - 0.54 * step(1.235, 0.43, edge));
        const direct = 1 - 0.67 * step(1.708, 0.43, umbra);
        const k = i + j * width;
        contact[k] = Math.round(contact[k] * ambient * direct);
      }
    }
  }
  function roll(x: number, z: number, r: number, k: number, bank: number) {
    if (abs(x) > 5.97 - r || abs(z) > 2.491 - r) return;
    const y = bed(x, z);
    if (relief.top(x, z) > y + r * 0.46) return;
    const random = (field: number) => unitAt(186430, k, field);
    const length = r * (0.83 + 0.43 * random(0)),
      breadth = r * (0.46 + 0.52 * random(1)),
      rise = r * (0.24 + 0.68 * random(2));
    const angle = random(3) * PI,
      c = cos(angle),
      s = sin(angle);
    const leaning = 0.45 * (random(4) - 0.5);
    const tone = random(5);
    const dark = tone < 0.091 + 0.31 * bank;
    const warmth = random(6);
    const albedo = dark ? 0.165 + 0.249 * random(7) : tone > 0.936 ? 0.595 : 0.212 + 0.387 * random(7);
    const sunlight = relief.access(x, y + 0.7 * rise, z);
    const [segments, rings] = r > 0.042 ? [26, 11] : r > 0.024 ? [19, 8] : r > 0.013 ? [13, 6] : r > 0.006 ? [10, 4] : [7, 3];
    const phase = random(8) * 2 * PI;
    const vein = random(9) * 2 * PI;
    const flat = 0.81 + 0.43 * random(10);
    const hardness = 0.021 + 0.087 * random(11);
    const drift = (random(12) - 0.5) * 0.36;
    const slopeX = max(-0.51, min(0.51, (bed(x + r, z) - bed(x - r, z)) / (2 * r)));
    const slopeZ = max(-0.51, min(0.51, (bed(x, z + r) - bed(x, z - r)) / (2 * r)));
    const start = surface.count;
    const face = (a: number, b: number, c: number) => surface.faces.push(a, b, c);
    function vertex(a: number, latitude: number) {
      const cap = sin(latitude);
      const shoulder = max(0, cos(latitude)) ** flat;
      // Three low harmonics change the outline smoothly. The final
      // term chips an isolated lip, leaving the other side water-polished.
      const shape =
        1 +
        hardness * (sin(3 * a + phase) + 0.51 * cos(4 * a + vein) + 0.31 * sin(7 * a + 2.3 * latitude)) +
        0.098 * cap * cos(2 * a + vein) +
        0.063 * sin(a + phase) -
        0.097 * step(0.66, 0.99, sin(a + vein)) * step(0.49, 0.98, cos(4 * a + 0.24));
      const across = length * (cos(a) * shape * shoulder + drift * cap);
      const deep = breadth * sin(a) * shape * shoulder;
      const h = rise * (cap - 0.076 + hardness * shoulder * cap * cos(4 * a + phase)) + across * leaning * 0.72;
      const dx = c * across - s * deep,
        dz = s * across + c * deep;
      surface.position.push(x + dx, y + h + dx * slopeX + dz * slopeZ, z + dz);
      surface.traits.push(albedo, warmth, Number(dark), sunlight * (0.53 + 0.47 * step(-0.12, 0.47, cap)));
    }
    // One welded circumference and a common pole. A duplicated UV seam
    // otherwise shows up as a vertical scar on each stone under macro.
    for (let ring = 0; ring < rings; ring++) {
      const latitude = -0.695 + ((0.695 + PI * 0.5) * ring) / rings;
      for (let i = 0; i < segments; i++) {
        vertex((2 * PI * i) / segments, latitude);
        const k = start + ring * segments + i,
          other = start + ring * segments + ((i + 1) % segments);
        if (ring + 1 < rings) {
          face(k, k + segments, other);
          face(other, k + segments, other + segments);
        } else face(k, start + rings * segments, other);
      }
    }
    vertex(0, PI * 0.5);
    imprint(x, z, length, breadth, rise, c, s);
  }
  for (let i = 0; i < 6100; i++) {
    const r = (j: number) => unitAt(18932, i, j);
    const x = 8.2 * r(0) - 3.14,
      z = 4.99 * r(1) - 2.5;
    const edge = channel(x, z);
    if (edge > 0.078) continue;
    const bank = step(-0.78, 0.035, edge);
    const patch = step(-0.65, 0.62, noise(x * 3.5, z * 2.56) + 0.34 * noise(x * 7, z * 9.5));
    if (r(2) > 0.26 + 0.56 * bank + 0.29 * patch) continue;
    const radius = 0.0032 + 0.012 * r(3) ** 2 + 0.039 * bank * patch * r(4) ** 3 + 0.014 * patch * r(6) ** 6;
    roll(x, z, radius, i, bank);
    if (bank > 0.55 && patch > 0.54 && r(5) > 0.85) {
      // Coarse fragments tend to occur in pockets at the outside bend.
      const size = 0.033 + 0.058 * r(7) ** 2;
      roll(x, z, size, 8000 + i, bank);
      for (let j = 0; j < 6; j++) {
        const a = r(9 + j) * 2 * PI,
          d = size * (1.16 + 1.41 * r(19 + j));
        roll(x + d * cos(a), z + d * sin(a), size * (0.12 + 0.32 * r(29 + j)), 15000 + 6 * i + j, bank);
      }
    }
  }
  // Small isolated lenses of heavier sediment left along the current.
  for (const [i, [x, z, extent]] of [
    [0.75, 1.51, 0.034],
    [-0.26, 1.09, 0.044],
    [1.46, 0.57, 0.063],
    [2.15, 1.98, 0.041],
    [-1.27, 2.29, 0.078],
    [2.18, -0.28, 0.059],
  ].entries()) {
    roll(x, z, extent, 77000 + i, 0.68);
    for (let j = 0; j < 19; j++) {
      const r = (k: number) => unitAt(66000 + i, j, k);
      const d = extent * (1.06 + 6 * r(1) ** 2),
        a = 2 * PI * r(2);
      roll(x + cos(a) * d * 0.76, z + sin(a) * d, extent * (0.083 + 0.439 * r(3) ** 2), 77100 + 32 * i + j, 0.46);
    }
  }
  const map = new DataTexture(contact, width, height, RedFormat);
  map.anisotropy = 4;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  const attr: N = attribute('traits', 'vec4'),
    n: N = normalWorld,
    p: N = positionWorld;
  const a = attr.y.mul(6.283).add(attr.x.mul(3.11));
  const tangent = vec2(cosine(a), sine(a));
  const uv = vec2(p.xz.dot(tangent), p.xz.dot(vec2(tangent.y, tangent.x.negate())));
  const striation = uv.add(p.y.mul(vec2(0.532, 0.74))).mul(6.79);
  // Rotate the stone's fabric, then blend its three projections in
  // the same frame. A stripe on a nearly tangent facet cannot stretch
  // into a brush stroke, even from the back of the aquarium.
  const basis = vec3(n.xz.dot(tangent), n.y, n.xz.dot(vec2(tangent.y, tangent.x.negate())));
  const powers = basis.mul(basis);
  const mineral = grain(uv.mul(6.79))
    .mul(powers.y)
    .add(grain(vec2(uv.y, p.y).mul(6.31)).mul(powers.x))
    .add(grain(vec2(uv.x, p.y).mul(6.51)).mul(powers.z));
  const chip = grain(uv.add(p.y.mul(vec2(-0.82, 0.58))).mul(12.21));
  const speck = grain(p.xy.add(p.zy.mul(vec2(0.72, 0.41))).mul(39.51));
  const warm = attr.y.mul(0.68).add(0.196);
  const soil = mix(vec3(0.497, 0.511, 0.497), vec3(1.014, 0.645, 0.338), warm);
  const chalcedony = mix(vec3(0.83, 0.795, 0.676), vec3(1.133, 0.957, 0.831), mineral.g);
  const base = mix(soil, chalcedony, smoothstep(0.517, 0.718, attr.x));
  const shale = mix(vec3(0.164, 0.194, 0.202), vec3(0.406, 0.367, 0.291), attr.y);
  const rock = mix(base, shale, attr.z);
  const bedding = striation.x.mul(attr.y.add(0.19)).add(striation.y.mul(2.61)).add(mineral.g.mul(0.365)).add(chip.r.mul(0.082));
  const thread = smoothstep(0.019, 0.084, bedding.fract().sub(0.5).abs())
    .oneMinus()
    .mul(smoothstep(0.35, 0.68, mineral.r));
  const faults = smoothstep(0.553, 0.716, mineral.g.add(chip.g.sub(0.5).mul(0.31))).mul(attr.z.mul(0.39).add(0.32));
  const vein = thread.mul(0.142).add(faults.mul(0.31));
  const variation = mineral.r.mul(0.68).add(chip.r.mul(0.495)).add(speck.r.mul(0.384)).add(0.25);
  const freckles = smoothstep(0.22, 0.369, speck.g.mul(0.71).add(chip.g.mul(0.29)));
  const pigment = rock
    .mul(attr.x)
    .mul(variation)
    .add(vein.mul(vec3(0.73, 0.665, 0.534)))
    .mul(freckles.mul(0.47).add(0.53));
  const sun = vec3(-0.35, 0.877, 0.32);
  const normal = normalize(n.add(vec3(chip.a, chip.b, speck.b).sub(0.5).mul(0.274)));
  const incidence = normal.dot(sun).mul(0.8).add(0.216).max(0);
  const half = normalize((cameraPosition as N).sub(p).normalize().add(sun));
  const sheen = normal.dot(half).max(0).pow(39).mul(speck.b).mul(0.354);
  const rim = normal
    .dot((cameraPosition as N).sub(p).normalize())
    .abs()
    .oneMinus()
    .pow(4)
    .mul(incidence)
    .mul(0.063);
  material.colorNode = daylight(pigment, attr.w, incidence, 0.68).add(lamp.mul(sheen.add(rim)).mul(attr.w).mul(0.71));
  const mesh = new Mesh(surface.geometry(), material);
  mesh.name = 'Quartz and shale';
  const sheet = p.xz.div(vec2(12, 5)).add(0.5);
  const shadow = (texture(map, sheet) as N).r;
  mesh.add(shards(bed, relief, channel, shadow, imprint));
  return { mesh, shadow: mix(float(1), shadow, smoothstep(-2.64, -2.52, p.y)) };
}
