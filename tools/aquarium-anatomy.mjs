// Static measurements of the nine crosses and three freshwater species at each meshing density.
// This catches broken eyes, missing fins and LOD errors independently of the GPU.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  globalThis.location = new URL('http://localhost/?aquarium');
  const { makeSchool } = await vite.ssrLoadModule('/src/aquarium/school.ts');
  const { makeShoal } = await vite.ssrLoadModule('/src/aquarium/shoal.ts');
  const { proportions, silhouette } = await vite.ssrLoadModule('/src/aquarium/anatomy.ts');
  const { fishForm } = await vite.ssrLoadModule('/src/genome/collection.ts');
  const { fromHash, toHash } = await vite.ssrLoadModule('/src/genome/genome.ts');
  const seed = 4821;
  const stock = [...makeShoal(seed).fish, ...makeSchool(seed).fish.slice(0, 3)];
  const {stream} = await vite.ssrLoadModule('/src/aquarium/nature/stream.ts');
  for(const kind of ['cardinal','rummy','ember']){
    const {fish} = stream(seed,kind,()=>-2.7,()=>-2.5);
    stock.push({genome:fish[0].genome,tetra:kind});
  }
  const { nocturne } = await vite.ssrLoadModule('/src/aquarium/nature/nocturne.ts');
  const layouts = { cardinal: 'iwagumi', rummy: 'ryuboku', ember: 'sanzon' };
  for (const {genome, tetra} of stock.filter(entry => entry.tetra)) {
    for (const level of ['macro', 'near', 'mid', 'far']) {
      const day = silhouette(genome, level, tetra);
      nocturne(layouts[tetra]);
      const variant = silhouette(genome, level, tetra);
      nocturne();
      const {position, organ, along} = variant.attributes;
      assert.equal(position.count, day.attributes.position.count);
      assert(position.array.every(Number.isFinite));
      let extension = 0;
      for (let i = 0; i < position.count; i++) {
        const part = organ.getZ(i);
        if (part === 4) extension = Math.max(extension, day.attributes.position.getX(i) - position.getX(i));
        if (part < 2) assert.equal(position.getX(i), day.attributes.position.getX(i));
        assert(along.getX(i) >= 0 && along.getX(i) <= 1);
      }
      assert(extension > .15);
      day.dispose();
      variant.dispose();
    }
  }
  const profiles = [];
  for (const { genome,tetra } of stock) {
    const id = tetra || toHash(genome);
    const repeated = fromHash(toHash(genome));
    assert.ok(repeated);
    assert.deepEqual(proportions(genome,tetra), proportions(repeated,tetra));
    const { eyeX, eyeY, radius, form } = proportions(genome,tetra);
    assert.ok(eyeX - radius > 0 && eyeX + radius < form.hinge && eyeY > 0);
    let lastTriangles = Infinity;
    let baseline;
    for (const level of ['macro', 'near', 'mid', 'far']) {
      const mesh = silhouette(genome, level,tetra);
      const { position, organ, along, aux } = mesh.attributes;
      for (const attribute of Object.values(mesh.attributes)) {
        assert.equal(attribute.count, position.count);
        assert.ok(attribute.array.every(Number.isFinite));
      }
      assert.ok(mesh.index.array.every(i => i < position.count));
      assert.ok(mesh.index.count / 3 < lastTriangles);
      lastTriangles = mesh.index.count / 3;
      const seen = new Set();
      const side = new Set();
      let high = -Infinity, low = Infinity, width = 0, fin = 0, stalk = 0;
      for (let i = 0; i < position.count; i++) {
        const region = organ.getZ(i), z = position.getZ(i), y = position.getY(i);
        const u = along.getX(i);
        assert.ok(u >= 0 && u <= 1);
        seen.add(region);
        if (region === 0) {
          high = Math.max(high, y);
          low = Math.min(low, y);
          width = Math.max(width, 2 * Math.abs(z));
          if (u > 0.765) stalk = Math.max(stalk, Math.abs(y));
        }
        if (region === 1 || region === 5) side.add(region * Math.sign(z));
        if (region === 5) fin = Math.max(fin, Math.abs(aux.getZ(i)));
      }
      for (const region of [0, 1, 2, 3, 4, 5]) assert.ok(seen.has(region));
      if (level !== 'far') assert.ok(seen.has(6));
      if(tetra){
        assert.equal(seen.has(7),level!=='far');
        const [body,webs]=mesh.groups;
        assert.equal(body.start,0);
        assert.equal(body.count,webs.start);
        assert.equal(body.count+webs.count,mesh.index.count);
        for(let j=0;j<mesh.index.count;j++)assert.equal(organ.getZ(mesh.index.array[j])<2,j<body.count);
      }
      assert.deepEqual(side, new Set([-1, 1, -5, 5]));
      assert.ok(fin > .01 && stalk < (high - low) * .31);
      const depth = high - low;
      if (level === 'macro') {
        baseline = depth;
        profiles.push({ id, form: tetra || fishForm(genome), depth, width, eyeX, eyeY, diameter: 2 * radius });
      }
      assert.ok(Math.abs(depth - baseline) < .023);
      mesh.dispose();
    }
  }
  const {spinalTable,joints}=await vite.ssrLoadModule('/src/aquarium/nature/spine.ts');
  let strain=0, frameError=0;
  const costs=[];
  for(const wave of [.935, .972, 1.025]){
    const spine=spinalTable(300,wave);
    for(let j=0;j<90;j++){
      const time=performance.now();
      for(let i=0;i<300;i++){
        const t=j*.126+i*.65;
        spine.write(i,t,Math.cos(t*.58)*.46+.52,Math.sin(t*.43),Math.sin(t*.43-.259));
      }
      costs.push(performance.now()-time);
      const a=spine.data;
      for(let i=0;i<300;i++){
        let length=0;
        for(let k=0;k<=joints;k++){
          const id=(i*(joints+1)+k)*4;
          if(k)length+=Math.hypot(a[id]-a[id-4],a[id+1]-a[id-3]);
          frameError=Math.max(frameError,Math.abs(1-Math.hypot(a[id+2],a[id+3])));
        }
        strain=Math.max(strain,Math.abs(1-length));
      }
    }
  }
  assert.ok(strain<1e-6 && frameError<1e-6);
  console.log({strain,frameError,msFor300P95:costs.sort((a,b)=>a-b)[Math.floor(costs.length*.95)]});
  console.table(profiles.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) =>
    [key, typeof value === 'number' ? value.toFixed(3) : value]))));
} finally {
  await vite.close();
}
