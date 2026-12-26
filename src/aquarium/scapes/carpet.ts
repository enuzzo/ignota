import { Box3, BufferGeometry, Group, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, Sphere, Vector3, type Material } from 'three/webgpu';
import type { Tier } from '../../render/pacer';
import { frameHeight } from '../../render/pipeline';
import { camera } from '../../render/stage';

/** Numbers of one plant, in this order: root(4), gesture(4), temper(4). */
const STRIDE = 12, LABELS = ['root', 'gesture', 'temper'];
/** Pixels across one plant from which it is drawn as seen from a hand away, and as seen under the lens. */
const NEAR = 26, MACRO = 86;
/** Vertices one carpet may spend on a rounder form when its plants are as large as that from the room. */
const PURSE = 120000;
const FACTOR: Record<Tier, number> = { high: 1, medium: 1.5, low: 2.6 };

/**
 * Many of one plant. From the room they are one draw of the plainest form. From near the same roots
 * stand in cells, and each cell takes the form its size on the screen deserves.
 */
export function carpet(name: string, records: number[], material: Material, forms: [BufferGeometry, BufferGeometry, BufferGeometry], size: number, margin = 0.6, rounder = true) {
  const instance = (base: BufferGeometry, data: InstancedInterleavedBuffer) => {
    const g = new BufferGeometry();
    for (const [label, attr] of Object.entries(base.attributes)) g.setAttribute(label, attr);
    g.setIndex(base.index);
    LABELS.forEach((label, i) => g.setAttribute(label, new InterleavedBufferAttribute(data, 4, i * 4)));
    return g;
  };
  const buffer = (values: number[]) => new InstancedInterleavedBuffer(new Float32Array(values), STRIDE, 1);
  const n = records.length / STRIDE, all = buffer(records), plain = instance(forms[0], all), mesh = new Mesh(plain, material);
  // The larger ones decide: a carpet of small plants with a few tall ones still shows corners on the tall.
  const tops = Array.from({ length: n }, (_, i) => Math.abs(records[i * STRIDE + 3])).sort((a, b) => b - a), large = (tops[Math.floor(n * 0.15)] ?? 0) * size;
  const round = rounder && n * forms[1].attributes.position.count <= PURSE ? instance(forms[1], all) : plain;
  mesh.frustumCulled = false;
  mesh.name = name;
  mesh.count = n;

  const bins = new Map<number, number[]>();
  for (let i = 0; i < records.length; i += STRIDE) {
    const id = Math.floor((records[i] + 6) / 0.8) + 32 * Math.floor((records[i + 2] + 2.5) / 0.84);
    let bin = bins.get(id);
    if (!bin) bins.set(id, (bin = []));
    for (let k = 0; k < STRIDE; k++) bin.push(records[i + k]);
  }
  const lens = new Group(), point = new Vector3();
  lens.name = name + ' detail';
  const cells = Array.from(bins.values(), (bin) => {
    const box = new Box3(), data = buffer(bin);
    let tall = 0;
    for (let i = 0; i < bin.length; i += STRIDE) {
      box.expandByPoint(point.fromArray(bin, i));
      point.y += bin[i + 3];
      box.expandByPoint(point);
      tall = Math.max(tall, Math.abs(bin[i + 3]));
    }
    const steps = forms.map((f) => instance(f, data)), volume = box.clone().expandByScalar(margin).getBoundingSphere(new Sphere());
    for (const g of steps) g.boundingSphere = volume;
    const patch = new Mesh(steps[0], material);
    patch.count = bin.length / STRIDE;
    lens.add(patch);
    return { patch, steps, box, wide: tall * size, at: 0 };
  });
  lens.visible = false;
  return {
    mesh,
    lens,
    density(tier: Tier) { mesh.count = Math.floor(n * (tier === 'high' ? 1 : tier === 'medium' ? 0.72 : 0.38)); },
    focus(zoom: number, tier: Tier, _eye?: Vector3) {
      const close = zoom > (tier === 'high' ? 1.45 : tier === 'medium' ? 2.2 : 3.4) - (lens.visible ? 0.15 : 0);
      mesh.visible = !close;
      lens.visible = close;
      const scale = (frameHeight() * camera.projectionMatrix.elements[5]) / 2 / FACTOR[tier];
      if (!close) {
        const px = (scale * large) / Math.max(0.05, camera.position.length());
        mesh.geometry = px > NEAR * (mesh.geometry === round ? 0.86 : 1) ? round : plain;
        return;
      }
      for (const c of cells) {
        const px = (scale * c.wide) / Math.max(0.05, c.box.distanceToPoint(camera.position));
        // A step is taken back later than it was taken, so a slow lens never flickers between two forms.
        const next = px > MACRO * (c.at === 2 ? 0.86 : 1) ? 2 : px > NEAR * (c.at >= 1 ? 0.86 : 1) ? 1 : 0;
        if (next !== c.at) c.patch.geometry = c.steps[(c.at = next)];
      }
    },
  };
}
