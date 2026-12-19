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
import { PI, Surface, type Relief, abs, cos, exp, floor, max, noise, sin, step } from './field';
import type { Bed } from './stone';

// Deposit grains at the toe of each bank. The finer fraction reaches
// the middle of the channel. Shadows share a filtered contact sheet so
// a distant pebble dissolves into its bed without a draw per shadow.
export function alluvium(bed: Bed, relief: Relief, channel: Bed) {
  const surface = new Surface();
  const width = 1536,
    height = 640,
    pitch = width / 12;
  const contact = new Uint8Array(width * height).fill(255);
  function imprint(x: number, z: number, rx: number, rz: number) {
    const u = (x + 6) * pitch + 0.21 * rx * pitch - 0.5,
      v = (z + 2.5) * pitch - 0.085 * rz * pitch - 0.5;
    const a = rx * pitch * 1.12 + 0.33,
      b = rz * pitch * 1.08 + 0.33;
    for (let j = max(0, floor(v - 2 * b)); j <= v + 2 * b && j < height; j++) {
      for (let i = max(0, floor(u - 2 * a)); i <= u + 2 * a && i < width; i++) {
        const t = ((i - u) / a) ** 2 + ((j - v) / b) ** 2;
        const offset = j * width + i;
        contact[offset] = Math.round(contact[offset] * (1 - 0.86 * exp(-1.08 * t)));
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
    const albedo = dark ? 0.067 + 0.191 * random(7) : tone > 0.89 ? 0.923 : 0.31 + 0.48 * random(7);
    const sunlight = relief.access(x, y + 0.7 * rise, z);
    const segments = r > 0.028 ? 9 : 6,
      rings = r > 0.026 ? 4 : 2;
    const edgeTaper = random(8) * 0.44;
    surface.grid(
      segments,
      rings,
      (u, t) => {
        const i = Math.round(u * segments) % segments;
        const a = ((i + random(12 + i) * 0.33 + t * edgeTaper) * 2 * PI) / segments;
        const radius = 1 + 0.36 * (random(i + 28) - 0.5) + 0.21 * (random(i + 48 + 11 * Math.round(t * rings)) - 0.5);
        const shoulder = t === 0 ? 0.837 : t === 1 ? 0 : cos((t - 0.1) * PI * 0.55);
        const across = length * (cos(a) * radius * shoulder + 0.32 * t * t * leaning);
        const deep = breadth * sin(a) * radius * shoulder;
        const h = rise * (t === 0 ? -0.58 : sin(t * 1.56) * (0.88 + 0.12 * random(i + 89) * (1 - t))) + across * leaning;
        surface.position.push(x + c * across - s * deep, y + h, z + s * across + c * deep);
        surface.traits.push(albedo, warmth, Number(dark), sunlight * (0.27 + 0.73 * step(-0.17, 0.69, t)));
      },
      true
    );
    imprint(x, z, Math.hypot(length * c, breadth * s), Math.hypot(length * s, breadth * c));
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
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  const attr: N = attribute('traits', 'vec4'),
    n: N = normalWorld,
    p: N = positionWorld;
  const mineral = grain(p.xz.add(p.y.mul(0.44)).mul(1.91));
  const base = mix(vec3(0.745, 0.789, 0.824), vec3(0.996, 0.658, 0.382), attr.y);
  const rock = mix(base, vec3(0.374, 0.411, 0.425), attr.z);
  const vein = smoothstep(0.671, 0.739, mineral.g).mul(0.15).mul(attr.z);
  const variation = mineral.r.mul(0.61).add(0.692);
  const pigment = rock.mul(attr.x).mul(variation).add(vein);
  const sun = vec3(-0.35, 0.877, 0.32);
  const incidence = n.dot(sun).max(0);
  const half = normalize((cameraPosition as N).sub(p).normalize().add(sun));
  const sheen = n.dot(half).max(0).pow(47).mul(mineral.b).mul(0.56);
  material.colorNode = daylight(pigment, attr.w, incidence, 0.68).add(lamp.mul(sheen).mul(attr.w).mul(0.73));
  const mesh = new Mesh(surface.geometry(), material);
  mesh.name = 'Quartz and shale';
  const uv = p.xz.div(vec2(12, 5)).add(0.5);
  const shadow = (texture(map, uv) as N).r;
  return { mesh, shadow: mix(float(1), shadow, smoothstep(-2.64, -2.52, p.y)) };
}
