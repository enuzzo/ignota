import {
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
  Vector3,
} from 'three/webgpu';
import { attribute, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import type { Grazer } from './walk';

// Draped contact patches follow the actual triangles. The wider lobe
// represents source penumbra. The tight lobe stays under the sole.
export function contacts(capacity: number) {
  const w = 18,
    h = 10;
  const locations = new Float32BufferAttribute(new Float32Array((w + 1) * (h + 1) * capacity * 3), 3);
  locations.setUsage(DynamicDrawUsage);
  const field: number[] = [],
    ids: number[] = [];
  for (let row = 0; row < capacity; row++)
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= w; i++) {
        const k = field.length / 2;
        field.push((i / w) * 2 - 1, (j / h) * 2 - 1);
        if (!j || !i) continue;
        ids.push(k - w - 2, k - 1, k, k, k - w - 1, k - w - 2);
      }
  const geo = new BufferGeometry();
  geo.setAttribute('position', locations);
  geo.setAttribute('falloff', new Float32BufferAttribute(field, 2));
  geo.setIndex(ids);
  const material = new MeshBasicNodeMaterial({
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  material.forceSinglePass = true;
  const q: N = attribute('falloff', 'vec2');
  const tight = q.x.mul(1.97).pow2().pow2().add(q.y.mul(3.17).pow2()).negate().exp();
  const broad = q.dot(q).mul(-3.961).exp();
  material.colorNode = vec3(0.008, 0.005, 0.002);
  material.opacityNode = tight.mul(0.421).add(broad.mul(0.426));
  const mesh = new Mesh(geo, material);
  mesh.renderOrder = 1;
  mesh.name = 'Foot shadows';
  mesh.frustumCulled = false;
  let count = 0;
  const at = new Vector3();
  return {
    mesh,
    reset() {
      count = 0;
    },
    add(o: Grazer) {
      if (o.site.kind === 'glass') return;
      const across = o.length * (o.shrimp ? 0.326 : 0.443);
      const along = o.length * (o.shrimp ? 0.751 : 0.883);
      for (let j = 0; j <= h; j++)
        for (let i = 0; i <= w; i++) {
          at.copy(o.point)
            .addScaledVector(o.forward, ((i / w) * 2 - 1) * along)
            .addScaledVector(o.right, ((j / h) * 2 - 1) * across);
          if (o.site.kind === 'rock') {
            const d = o.site.height(at.x, at.y);
            at.z = Math.abs(d - at.z) > 0.052 ? at.z - 0.123 : d + 0.0019;
          } else at.y = o.site.height(at.x, at.z) + 0.00137;
          locations.setXYZ(count++, at.x, at.y, at.z);
        }
    },
    send() {
      mesh.visible = !!count;
      if (!count) return;
      geo.setDrawRange(0, (count / (w + 1) / (h + 1)) * w * h * 6);
      locations.clearUpdateRanges();
      locations.addUpdateRange(0, 3 * count);
      locations.needsUpdate = true;
    },
  };
}
