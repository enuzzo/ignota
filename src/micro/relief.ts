import { type BufferGeometry, DataTexture, LinearFilter, RedFormat } from 'three/webgpu';

// Four small depth maps sampled once at birth. The six axial views (near
// and far on each axis) measure how much of the detector reaches a crease.
// The oblique projection is the stain cast on the supporting membrane.
const size = 192;
const span = 3.6;
const scale = size / span;

function project(geometry: BufferGeometry, axis: number, floor = 0) {
  const position = geometry.attributes.position.array;
  const ids = geometry.index!.array;
  const z = axis % 3, x = (z + 1) % 3, y = (z + 2) % 3;
  const points = new Float32Array(position.length);
  const far = new Float32Array(size * size).fill(Infinity);
  const near = new Float32Array(size * size).fill(-Infinity);
  for (let i = 0; i < position.length; i += 3) {
    const h = position[i + z] - floor;
    const shift = axis === 5 ? Math.min(.45, h * .36) : 0;
    points[i] = (position[i + x] + shift) * scale + size / 2;
    points[i + 1] = (position[i + y] - shift * .32) * scale + size / 2;
    points[i + 2] = h;
  }
  for (let i = 0; i < ids.length; i += 3) {
    const a = ids[i] * 3, b = ids[i + 1] * 3, c = ids[i + 2] * 3;
    const ax = points[a], ay = points[a + 1], az = points[a + 2];
    const bx = points[b] - ax, by = points[b + 1] - ay;
    const cx = points[c] - ax, cy = points[c + 1] - ay;
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 1e-6) continue;
    const x0 = Math.ceil(ax + Math.min(0, bx, cx)), x1 = ax + Math.max(0, bx, cx);
    const y0 = Math.ceil(ay + Math.min(0, by, cy)), y1 = ay + Math.max(0, by, cy);
    for (let v = y0; v <= y1; v++) for (let u = x0; u <= x1; u++) {
      const l = ((u - ax) * cy - (v - ay) * cx) / det;
      const r = ((v - ay) * bx - (u - ax) * by) / det;
      if (l < 0 || r < 0 || l + r > 1) continue;
      const h = az + l * (points[b + 2] - az) + r * (points[c + 2] - az);
      const j = v * size + u;
      near[j] = Math.max(h, near[j]);
      far[j] = Math.min(h, far[j]);
    }
  }
  return { points, near, far };
}

export function shadeFolds(geometry: BufferGeometry) {
  const stain = geometry.attributes.stain, normal = geometry.attributes.normal;
  const shadow = new Float32Array(stain.count);
  for (let axis = 0; axis < 3; axis++) {
    const { points, near, far } = project(geometry, axis);
    for (let i = 0; i < stain.count; i++) {
      const p = i * 3, n = normal.array[p + axis];
      const j = Math.round(points[p + 1]) * size + Math.round(points[p]);
      const depth = n > 0 ? near[j] - points[p + 2] : points[p + 2] - far[j];
      shadow[i] += n * n * Math.min(1, Math.max(0, (depth - .018) * 22));
    }
  }
  for (let i = 0; i < stain.count; i++) {
    stain.setY(i, stain.getY(i) * (1 - .76 * shadow[i]));
  }
}

export function imprint(geometry: BufferGeometry, floor: number) {
  const { far } = project(geometry, 5, floor);
  const data = new Uint8Array(far.length);
  const blur = (input: Float32Array, stride: number, radius: number) => {
    const out = new Float32Array(input.length);
    for (let i = radius * stride; i < input.length - radius * stride; i++) {
      let sum = 0;
      for (let d = -radius; d <= radius; d++) sum += input[i + d * stride];
      out[i] = sum / (2 * radius + 1);
    }
    return out;
  };
  // Contact shadows stay sharp at the feet and spread out with height.
  const mask = far.map(h => 1 / (1 + 4 * Math.max(0, h)));
  const contact = blur(blur(mask, 1, 1), size, 1);
  const broad = blur(blur(contact, 1, 6), size, 6);
  for (let i = 0; i < data.length; i++) data[i] = Math.min(255, 150 * contact[i] + 180 * broad[i]);
  const map = new DataTexture(data, size, size, RedFormat);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return { map, span };
}
