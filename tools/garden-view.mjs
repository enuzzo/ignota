// Verify the original index of each tuft survives spatial batching and tier changes.
// The full-density bounding sphere must include every shoot, even after zooming out.
import assert from 'node:assert/strict';
import { Matrix4, Sphere } from 'three/webgpu';
import { createServer } from 'vite';

globalThis.location ??= new URL('http://localhost/');
globalThis.window ??= globalThis;
const vite = await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try {
  const {fromSeed} = await vite.ssrLoadModule('/src/genome/genome.ts');
  const {buildGarden, FLORA_FAMILIES} = await vite.ssrLoadModule('/src/flora/garden.ts');
  const {planOf,planPlace} = await vite.ssrLoadModule('/src/genome/genome.ts');
  let tuft = 1000000;
  for (;;tuft++) {
    const g = fromSeed(tuft);
    if (planOf(g)==='flora' && FLORA_FAMILIES[Math.floor(planPlace(g.plan,g.habitat)*8)]==='tuft') break;
  }
  for (const [seed, family] of [[1972421,'lantern'],[tuft,'tuft']]) {
    const garden = buildGarden(fromSeed(seed), family);
    const tiles = garden.space.children.filter(m => m.geometry.attributes.shootRank);
    assert.ok(tiles.length > 3);
    const matrix = new Matrix4(), probe = new Sphere();
    for (const mesh of tiles) {
      assert.ok(mesh.frustumCulled && !mesh.castShadow);
      for (let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,matrix);
        probe.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix);
        assert.ok(mesh.boundingSphere.center.distanceTo(probe.center)+probe.radius <= mesh.boundingSphere.radius+1e-6);
      }
    }
    for (const density of [.42,1,.7,1]) {
      garden.setDensity(density);
      const variants = new Map();
      for (const mesh of tiles) {
        const kind = mesh.geometry.index.count;
        const limit = Math.round(density*mesh.userData.fullCount);
        if (!variants.has(kind)) variants.set(kind,new Set());
        const seen = variants.get(kind);
        for(let i=0;i<mesh.count;i++) {
          const id = mesh.geometry.attributes.shootRank.getX(i);
          assert.ok(id < limit && !seen.has(id));
          seen.add(id);
        }
      }
      assert.equal(variants.size,3);
      for (const mesh of tiles) assert.equal(variants.get(mesh.geometry.index.count).size, Math.round(density*mesh.userData.fullCount));
    }
    if (family==='lantern') {
      assert.equal(garden.landmarks.length,1);
      assert.ok(garden.bounds.containsPoint(garden.landmarks[0]));
    }
    console.log(seed,family,tiles.length,'tiles, bounds and original shoot IDs passed');
    garden.dispose();
  }
} finally {await vite.close()}
