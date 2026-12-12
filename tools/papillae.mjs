// Independent all-pairs check on the instanced geometry in bloom space.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { Vector3 } from 'three/webgpu';

globalThis.location ??= new URL('http://localhost/');
globalThis.window ??= globalThis;
const vite = await createServer({server: { middlewareMode: true, hmr: false }, appType: 'custom'});
try {
  const { stigma, papillaGeometry } = await vite.ssrLoadModule('/src/flora/stigma.ts');
  const { lanternStamens } = await vite.ssrLoadModule('/src/flora/garden.ts');
  const { unitAt } = await vite.ssrLoadModule('/src/genome/hash.ts');
  const { creatureKey } = await vite.ssrLoadModule('/src/creature/coat.ts');
  const { fromSeed } = await vite.ssrLoadModule('/src/genome/genome.ts');
  const shape = papillaGeometry().attributes.position;
  for (let i = 0; i < shape.count; i++) {
    assert.ok(new Vector3().fromBufferAttribute(shape, i).length() <= 1.000001);
  }
  const seeds = [1972421, ...Array.from({length: 63}, (_, i) => 1000000 + 71 * i)];
  let pairs = 0, gap = Infinity;
  for (const seed of seeds) {
    const key = (creatureKey(fromSeed(seed)) ^ 0x6a09e667) >>> 0;
    const draw = (i, s) => unitAt(key, i, s);
    const { papillae, grainsM } = stigma(draw, .9);
    assert.equal(papillae.length, 840);
    assert.equal(grainsM.length, 120);
    if (seed === 1972421) assert.deepEqual(stigma(draw, .9).papillae, papillae);
    const { antherGeo, tips } = lanternStamens(draw, .9);
    const anthers = tips.map(tip => antherGeo.boundingSphere.clone().applyMatrix4(tip));
    for (const [i, sphere] of anthers.entries()) for (let j = 0; j < i; j++) {
      assert.ok(!sphere.intersectsSphere(anthers[j]), 'Anther collision on ' + seed);
    }
    const bounds = [...papillae, ...grainsM].map(m => ({
      p: new Vector3().setFromMatrixPosition(m), radius: m.getMaxScaleOnAxis()
    }));
    for (const [i, a] of bounds.entries()) for (let j = 0; j < i; j++) {
      const b = bounds[j];
      const d = a.p.distanceTo(b.p) - a.radius - b.radius;
      if (!(d > .00024)) throw new Error('Collision on ' + seed + ' between ' + i + ' and ' + j);
      gap = Math.min(gap, d);
      pairs++;
    }
  }
  console.log(seeds.length, 'crowns and stamen rings,', pairs, 'pairs, minimum clearance', gap);
} finally { await vite.close(); }
