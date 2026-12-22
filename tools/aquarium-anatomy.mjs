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
  // Cross a full pectoral phase wrap on each large fish. The median
  // fins must also arrive at the same phase on either side of the wrap.
  const {fishMotion} = await vite.ssrLoadModule('/src/aquarium/fishMotion.ts');
  for(const {genome} of stock.slice(0,6)){
    const {phase,beat}=fishMotion(genome.move);
    let wrapped=false;
    for(let i=0;i<9000;i++){
      const before=phase.w;
      beat(1/60,.5,0);
      if(phase.w>=before)continue;
      const delta=(phase.w-before)*.63;
      assert(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<.35);
      wrapped=true;
      break;
    }
    assert(wrapped);
  }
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
      const socket=variant.attributes.socket;
      assert(socket.count===position.count && socket.array.every(Number.isFinite));
      for(let i=0;i<position.count;i++) if(organ.getZ(i)===5 && organ.getY(i)===0) {
        assert.equal(position.getX(i),socket.getX(i));
        assert.equal(position.getY(i),socket.getY(i));
        assert.equal(position.getZ(i),socket.getZ(i));
      }
      assert(variant.index.array.every(i=>i<position.count));
      assert(variant.attributes.normal.array.every(Number.isFinite));
      assert(position.array.every(Number.isFinite));
      let extension = 0, depth=0, ordinary=0, crest=0, usualExtension=0, usualCrest=0;
      for (let i = 0; i < position.count; i++) {
        const part = organ.getZ(i);
        if (part === 4) extension = Math.max(extension, -position.getX(i) - .5);
        if (part === 2) crest=Math.max(crest,position.getY(i));
        if (part === 0) {
          depth=Math.max(depth,Math.abs(position.getY(i)));
          ordinary=Math.max(ordinary,Math.abs(day.attributes.position.getY(i)));
        }
        assert(along.getX(i) >= 0 && along.getX(i) <= 1);
      }
      const { position: usual, organ: parts } = day.attributes;
      for (let i = 0; i < usual.count; i++) {
        if (parts.getZ(i) === 4) usualExtension = Math.max(usualExtension, -usual.getX(i) - .5);
        if (parts.getZ(i) === 2) usualCrest = Math.max(usualCrest, usual.getY(i));
      }
      // Day and night fish are cast from different plates: the silhouettes must differ clearly
      // in tail, crest or body depth, and every night fish keeps a raised crest.
      assert(crest > .15);
      assert(Math.max(Math.abs(extension - usualExtension), Math.abs(crest - usualCrest), Math.abs(depth - ordinary)) > .04);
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
    assert.ok(eyeX - radius > 0 && eyeX + radius < form.hinge && eyeY > -radius);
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
  // Verify the actual instance data sent to the shader. Vary LOD and
  // check that no swim clock jumps, reverses or locks to a neighbour.
  for(const layout of [undefined,'ryuboku']){
    nocturne(layout);
    const school=stream(seed,'rummy',()=>-2.7,()=>-2.5);
    let peak=0;
    for(let frame=0;frame<600;frame++){
      const before=school.fish[0].clock.phase;
      school.update(1/60,48,frame%2?'low':'high',frame%2?1:6);
      const clock=school.fish[0].clock;
      const d=Math.atan2(Math.sin(clock.phase-before),Math.cos(clock.phase-before));
      assert(d>0 && d<.30);
      peak=Math.max(peak,d);
      const phases=[];
      for (const mesh of school.group.children) {
        const {fishPulse,fishSwim}=mesh.geometry.attributes;
        assert.equal(fishSwim.itemSize,2);
        for(let i=0;i<mesh.count;i++){
          phases.push(fishPulse.getX(i));
          assert(fishSwim.getX(i)>=0 && fishSwim.getX(i)<=1);
          assert(Math.abs(fishSwim.getY(i))<=1);
        }
      }
      assert.equal(phases.length,48);
      assert(phases.includes(Math.fround(clock.phase)));
      assert(new Set(phases).size>45);
    }
    console.log({layout:layout||'day',peakPhaseStep:peak});
  }
  console.table(profiles.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) =>
    [key, typeof value === 'number' ? value.toFixed(3) : value]))));
} finally {
  await vite.close();
}
