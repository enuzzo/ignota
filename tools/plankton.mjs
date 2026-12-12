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
  const seeds = [...Array.from({length:12}, (_,i) => 2100000000+i), 2102206390, 1000000000];
  for (const id of seeds) {
    const genome = fromSeed(id);
    const model = plankton(genome);
    const [cortex, core, fringe] = model.root.children;
    const points = Array.from({length:core.count},()=>new Vector3());
    const radii = [];
    const sample = mesh => mesh.geometry.attributes.position.array.slice();
    const skin = sample(cortex), cilia = sample(fringe);
    // Measure a tip relative to its moving root. One beat should return
    // the strand to its initial bend even as the membrane changes shape.
    const strand = fringe.geometry.attributes.position;
    const tip = 2*9; // two vertices per sample, nine segments
    const bend = () => new Vector3().fromBufferAttribute(strand,tip)
      .sub(new Vector3().fromBufferAttribute(strand,0));
    const start = bend(), period = 2*Math.PI/(2.4+1.2*genome.plan.curve);
    model.animate(period/2);
    assert.ok(bend().distanceTo(start) > .01);
    model.animate(period);
    assert.ok(bend().distanceTo(start) < 1e-6);
    assert.notDeepEqual(sample(cortex),skin);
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
  console.log({poses:seeds.length*38,gap});
  assert.ok(gap>0);
} finally { await server.close(); }
