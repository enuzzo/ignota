import { DoubleSide, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, cameraPosition, mix, normalWorld, normalize, positionWorld, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { lamp } from '../light';
import { type Relief, Surface, cos, sin, PI, step, noise } from './field';
import { daylight } from './daylight';
import type { Bed } from './stone';

// The coarsest fraction projects above the fine bed. Its silhouette is
// still visible to a camera skimming the substrate at grazing incidence.
export function shards(
  bed: Bed,
  relief: Relief,
  channel: Bed,
  shadow: N,
  imprint: (x: number, z: number, a: number, b: number, h: number, c: number, s: number) => void
) {
  const surface = new Surface();
  for (let i = 0; i < 52000; i++) {
    const r = (f: number) => unitAt(49011, i, f);
    const x = r(1) * 6.97 - 2.93,
      z = r(2) * 4.97 - 2.485;
    const edge = channel(x, z);
    if (edge > -0.013) continue;
    const patch = step(-0.39, 0.714, noise(x * 6.4, z * 9) + 0.47 * noise(13 * x, z * 17));
    if (r(3) > 0.28 + 0.49 * patch + 0.33 * step(-0.82, -0.14, edge)) continue;
    const y = bed(x, z);
    if (relief.top(x, z) > y + 0.011) continue;
    const alpha = PI * 2 * r(4),
      c = cos(alpha),
      s = sin(alpha);
    const a = 0.0031 + 0.0059 * r(5) ** 1.8,
      b = a * (0.48 + 0.43 * r(6));
    const h = b * (0.41 + 0.51 * r(7));
    const quartz = r(8) > 0.137;
    const tint = r(9);
    const light = quartz ? 0.342 + 0.38 * r(10) : 0.105 + 0.196 * r(11);
    const sky = relief.access(x, y + 0.018, z);
    const start = surface.count;
    const tilt = (r(12) - 0.5) * 0.68;
    const sides = 5;
    for (let k = 0; k < sides * 2; k++) {
      const j = k % sides,
        t = (2 * PI * (j + 0.28 * r(21 + j))) / sides;
      const lower = k < sides;
      const d = (0.74 + 0.35 * r(30 + j)) * (lower ? 1 : 0.32 + 0.43 * r(42 + j));
      const dx = cos(t) * d,
        dz = sin(t) * d;
      const u = a * (dx + (lower ? 0 : tilt)),
        v = b * dz;
      surface.position.push(
        x + c * u - s * v,
        y + (lower ? -0.43 * b : h * (0.81 + 0.23 * r(51 + j) + tilt * dx)),
        z + s * u + c * v
      );
      surface.traits.push(tint, light, Number(quartz), sky * (lower ? 0.52 : 1));
      if (!lower) continue;
      const p = start + j,
        q = start + ((j + 1) % sides);
      surface.faces.push(p, p + sides, q, q, p + sides, q + sides);
    }
    for (let j = 1; j < sides - 1; j++) surface.faces.push(start + sides, start + sides + j + 1, start + sides + j);
    imprint(x, z, a * 0.88, b * 0.88, h, c, s);
  }
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  const n: N = normalWorld,
    t: N = attribute('traits', 'vec4');
  const sun = vec3(-0.35, 0.877, 0.32),
    half = normalize((cameraPosition as N).sub(positionWorld).normalize().add(sun));
  const glint = n.dot(half).max(0).pow(78).mul(t.x.mul(0.66).add(0.13));
  const key = n.dot(sun).mul(0.635).add(0.365).max(0);
  const honey = mix(vec3(0.83, 0.816, 0.769), vec3(1, 0.647, 0.282), t.x);
  const hue = mix(vec3(0.48, 0.53, 0.51), honey, t.z);
  // The upper face sees the sun above its own compressed footprint.
  const light = shadow.mul(0.31).add(0.69).mul(t.w);
  material.colorNode = daylight(hue.mul(t.y), light, key, 0.62).add(lamp.mul(glint).mul(light));
  const mesh = new Mesh(surface.geometry(), material);
  mesh.name = 'Coarse silicate grains';
  return mesh;
}
