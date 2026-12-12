// Geometry, contact, colour and slow movement. No browser, external assets or GPU.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';
import { Raycaster, Vector3 } from 'three/webgpu';
import { float } from 'three/tsl';

const server = await createServer({server: {middlewareMode: true, hmr: false}, appType: 'custom'});
try {
  const {fromSeed, MICROBE_FIRST} = await server.ssrLoadModule('/src/genome/genome.ts');
  const {microForm} = await server.ssrLoadModule('/src/genome/collection.ts');
  const {specimen} = await server.ssrLoadModule('/src/micro/specimen.ts');
  const {imprint} = await server.ssrLoadModule('/src/micro/relief.ts');
  const groups = new Map();
  const checksum = mesh => {
    const h = createHash('sha256');
    for (const a of [mesh.index, ...Object.values(mesh.attributes)]) h.update(a.array);
    return h.digest('hex');
  };
  for (let i = 0; i < 240; i++) {
    const g = fromSeed(MICROBE_FIRST + i), form = microForm(g);
    const data = groups.get(form) ?? {colours: new Set(), shapes: new Set(), triangles: 0};
    if (data.shapes.size >= 12) continue;
    groups.set(form, data);
    const model = specimen(g, form, float(1));
    const {root, floor, diameter} = model;
    const geometry = root.children[0].geometry;
    const {position, normal, stain} = geometry.attributes;
    const fixed = ['chain', 'rod', 'phage'].includes(form);
    assert.equal(floor !== undefined, fixed);
    assert.equal(diameter < 1, ['capsid', 'spindle', 'phage'].includes(form));
    assert.equal(stain.count, position.count);
    assert.ok(geometry.index.array.every(j => j < position.count));
    assert.ok(Math.abs(geometry.boundingSphere.radius - 1.19) < .00001);
    for (const a of [position, normal, stain]) assert.ok(a.array.every(Number.isFinite));
    let lowest = Infinity, motion = 0;
    for (let j = 0; j < position.count; j++) {
      lowest = Math.min(lowest, position.getZ(j));
      motion = Math.max(motion, stain.getZ(j));
      assert.ok(normal.getX(j)**2 + normal.getY(j)**2 + normal.getZ(j)**2 > .99);
    }
    assert.equal(motion > 0, ['chain', 'rod', 'helix'].includes(form));
    if (fixed) {
      assert.ok(lowest >= floor - 1e-6 && lowest < floor + .003, form + ' contact');
      const {map} = imprint(geometry, floor);
      const {data: mask, width} = map.image;
      assert.ok(mask.some(b => b > 160));
      assert.ok(mask.every((b, i) => !b || (i >= width && i < mask.length - width && i % width && i % width !== width - 1)));
      map.dispose();
    }
    // Aim from several tilts at the same piece of tissue. Zooming to a
    // chain's bounding-box centre used to leave just a patch of membrane.
    const ray = new Raycaster();
    for (const direction of [[1.8,-3.2,6.8], [1,2,1], [-1,-2,1], [0,0,1]]) {
      const eye = new Vector3(...direction).normalize().multiplyScalar(4);
      ray.set(eye.clone().add(model.focus), eye.normalize().negate());
      assert.ok(ray.intersectObject(root.children[0]).length, form + ' misses the close-up');
    }
    const hash = checksum(geometry);
    if (!data.shapes.size) {
      const repeat = specimen(fromSeed(g.seeds[0]), form, float(1));
      assert.equal(checksum(repeat.root.children[0].geometry), hash);
      repeat.dispose();
    }
    data.shapes.add(hash);
    data.colours.add(Math.floor(g.palette.hue / 30));
    data.triangles = Math.max(data.triangles, geometry.index.count / 3);
    model.animate(0);
    const position0 = root.position.clone(), q = root.quaternion.clone();
    let travel = 0;
    for (let step = 1; step <= 600; step++) {
      model.animate(step / 30);
      const distance = root.position.distanceTo(position0);
      const angle = q.angleTo(root.quaternion);
      assert.ok(distance < .001 && angle < .011, form + ' motion');
      if (fixed) assert.ok(distance === 0 && angle < 1e-7);
      travel += distance;
      position0.copy(root.position);
      q.copy(root.quaternion);
    }
    assert.equal(travel > .05, !fixed);
    model.dispose();
  }
  assert.equal(groups.size, 6);
  for (const [form, data] of groups) {
    assert.equal(data.shapes.size, 12);
    assert.ok(data.colours.size >= 4);
    assert.ok(data.triangles < 70000);
    console.log(form, data.shapes.size, 'shapes,', data.colours.size, 'hue bands, max', data.triangles, 'triangles');
  }
} finally { await server.close(); }
