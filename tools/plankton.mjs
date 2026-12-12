// Sample rest, flexion and recovery and check that every rendered inclusion fits.
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three/webgpu';
import { createServer } from 'vite';
const server = await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
try {
  const {fromSeed} = await server.ssrLoadModule('/src/genome/genome.ts');
  const {plankton} = await server.ssrLoadModule('/src/micro/plankton.ts');
  const m = new Matrix4();
  let gap = Infinity;
  for (let id=2100000000;id<2100000012;id++) {
    const model = plankton(fromSeed(id));
    const [cortex, core, fringe] = model.root.children;
    const points = Array.from({length:core.count},()=>new Vector3());
    const radii = [];
    const sample = mesh => mesh.geometry.attributes.position.array.slice();
    const skin = sample(cortex), cilia = sample(fringe);
    for(let i=1;i<=36;i++) {
      model.animate(i*.31);
      for (let k=0;k<points.length;k++) {
        core.getMatrixAt(k,m);
        points[k].setFromMatrixPosition(m);
        radii[k] = m.getMaxScaleOnAxis();
        for(let j=0;j<k;j++) gap = Math.min(gap,points[k].distanceTo(points[j])-radii[k]-radii[j]);
      }
    }
    assert.notDeepEqual(sample(cortex),skin);
    assert.notDeepEqual(sample(fringe),cilia);
    model.animate(0);
    assert.deepEqual(sample(cortex),skin);
    assert.deepEqual(sample(fringe),cilia);
    model.dispose();
  }
  console.log({poses:432,gap});
  assert.ok(gap>0);
} finally { await server.close(); }
