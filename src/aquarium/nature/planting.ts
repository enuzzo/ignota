import {
  Box3,
  BufferGeometry,
  Group,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  Sphere,
  Vector3,
  type Material,
} from 'three/webgpu';
import type { Tier } from '../../render/pacer';
import type { N } from '../../tsl';
import { vec3 } from 'three/tsl';

// Tips are deflected back into the tank over the last centimetres.
export function withinPanes(p: N): N {
  const zone = vec3(5.794, 2.49, 2.294);
  const a = p.abs(),
    over = a.sub(zone).max(0);
  return a
    .min(zone)
    .add(over.div(over.mul(5.16).add(1)))
    .mul(p.sign());
}

// Use a single draw from the gallery. Under a close lens the same anchors
// occupy bounded cells. Only cells visible in this camera need full blades.
export function planting(
  name: string,
  records: number[],
  material: Material,
  distant: BufferGeometry,
  near: BufferGeometry,
  labels: [string, string, string],
  margin: number,
  vertical = false
) {
  function instance(base: BufferGeometry, data: InstancedInterleavedBuffer) {
    const g = new BufferGeometry();
    for (const [label, attr] of Object.entries(base.attributes)) g.setAttribute(label, attr);
    g.setIndex(base.index);
    for (let i = 0; i < 3; i++) g.setAttribute(labels[i], new InterleavedBufferAttribute(data, 4, i * 4));
    return g;
  }
  const buffer = (values: number[]) => new InstancedInterleavedBuffer(new Float32Array(values), 12, 1);
  const mesh = new Mesh(instance(distant, buffer(records)), material);
  const n = records.length / 12;
  mesh.frustumCulled = false;
  mesh.name = name;
  mesh.count = n;

  const bins = new Map<number, number[]>();
  for (let i = 0; i < records.length; i += 12) {
    const col = Math.floor(records[i] + 6),
      row = Math.floor((records[i + 2] + 2.5) * 0.6);
    const h = vertical ? Math.floor(records[i + 1] + 2.7) : 0;
    const id = col + 16 * row + 64 * h;
    const bin = bins.get(id) ?? [];
    if (!bin.length) bins.set(id, bin);
    for (let k = 0; k < 12; k++) bin.push(records[i + k]);
  }
  const lens = new Group();
  lens.name = name + ' detail';
  const point = new Vector3();
  const cells = Array.from(bins.values(), (bin) => {
    const box = new Box3(),
      data = buffer(bin);
    for (let i = 0; i < bin.length; i += 12) {
      point.fromArray(bin, i);
      box.expandByPoint(point);
      point.y += bin[i + 3];
      box.expandByPoint(point);
    }
    const full = instance(near, data),
      coarse = instance(distant, data);
    const volume = box.clone().expandByScalar(margin).getBoundingSphere(new Sphere());
    full.boundingSphere = coarse.boundingSphere = volume;
    const patch = new Mesh(full, material);
    patch.count = bin.length / 12;
    lens.add(patch);
    return { patch, full, coarse, box };
  });
  lens.visible = false;
  return {
    mesh,
    lens,
    density(tier: Tier) {
      // Bark growth is ordered by limb. Thinning the start of that list
      // would leave some branches bare.
      mesh.count = Math.floor(n * (vertical || tier === 'high' ? 1 : tier === 'medium' ? 0.76 : 0.47));
    },
    focus(zoom: number, tier: Tier, eye?: Vector3) {
      const close = zoom > (tier === 'high' ? 4.18 : 6.2) - (lens.visible ? 0.63 : 0);
      mesh.visible = !close;
      lens.visible = close;
      if (!close) return;
      for (const c of cells) {
        const full = !eye || c.box.distanceToPoint(eye) < 1.18 + (c.patch.geometry === c.full ? 0.34 : 0);
        c.patch.geometry = full ? c.full : c.coarse;
      }
    },
  };
}
