import { DataTexture, LinearFilter } from 'three/webgpu';
import { mix, texture, vec2 } from 'three/tsl';
import type { N } from '../tsl';
import type { Animal } from './view';

// Project each swimmer onto four horizontal planes. A long bar light
// gives a soft shadow which grows and fades with height. Pack the planes
// into a single filtered lookup, without another draw of each animal.
const width = 192,
  height = 96;
const image = new Uint8Array(width * height * 4);
const map = new DataTexture(image, width, height);
map.magFilter = map.minFilter = LinearFilter;
map.needsUpdate = true;
const occlusion = texture(map) as N;
export function shadeAt(p: N): N {
  const field = occlusion.sample(p.xz.mul(vec2(1 / 12, 1 / 6)).add(0.5));
  const layer = p.y.add(2.7).div(1.35).clamp(0, 4);
  const floor = mix(field.x, field.y, layer.min(1));
  const reef = mix(floor, field.z, layer.sub(1).clamp(0, 1));
  const crown = mix(reef, field.w, layer.sub(2).clamp(0, 1));
  return crown.mul(layer.mul(-1).add(4).min(1));
}

export function shadows(animals: Animal[]) {
  image.fill(0);
  for (const a of animals) {
    const { position: p, rotation, visible, scale } = a.group;
    if (!visible) continue;
    const length = scale.x;
    const c = Math.cos(rotation.y),
      s = Math.sin(rotation.y);
    for (let plane = 0; plane < 4; plane++) {
      const gap = p.y + 2.7 - plane * 1.35;
      if (gap < 0) break;
      const u = (p.x + 0.12 * gap + 6) * 16,
        v = (p.z - 0.075 * gap + 3) * 16;
      const penumbra = gap * 0.094;
      const radius = length * 0.53 + penumbra;
      const r = radius * 16,
        w = 1 / (r * r),
        l = 1 / ((length * 0.21 + penumbra) * 16) ** 2;
      const strength = 172 * (length / radius) ** 1.65 * Math.min(1, gap * 2.4) * 0.43;
      const x1 = Math.min(width, u + r),
        y1 = Math.min(height, v + r);
      for (let y = Math.max(0, Math.floor(v - r)); y < y1; y++)
        for (let x = Math.max(0, Math.floor(u - r)); x < x1; x++) {
          const dx = x + 0.5 - u,
            dy = y + 0.5 - v;
          const f = 1 - (dx * c - dy * s) ** 2 * w - (dx * s + dy * c) ** 2 * l;
          if (f <= 0) continue;
          const k = (y * width + x) * 4 + plane;
          image[k] = Math.min(184, image[k] + strength * f * f);
        }
    }
  }
  map.needsUpdate = true;
}
