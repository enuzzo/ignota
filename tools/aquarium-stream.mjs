// Time-domain checks for the planted aquariums. Use actual hardscape and
// population geometry on the CPU, independent of rendering backend and frame rate.
// Usage: node tools/aquarium-stream.mjs [seconds] [--alien] [--layout ryuboku]
// The layouts are independent: run them as parallel processes to save time.
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';

globalThis.location = new URL('http://localhost/?aquarium');
const server = await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
const percentile = (values, q) => values.sort((a,b)=>a-b)[Math.floor(q*values.length)];
try {
  const {stream} = await server.ssrLoadModule('/src/aquarium/nature/stream.ts');
  const {contact} = await server.ssrLoadModule('/src/aquarium/nature/bodies.ts');
  const {garden} = await server.ssrLoadModule('/src/aquarium/nature/garden.ts');
  const {communities,defaultCount,fit}=await server.ssrLoadModule('/src/aquarium/species.ts');
  const span = Number(process.argv[2] || 90);
  const report = [];
  const only = process.argv.includes('--layout') && process.argv[process.argv.indexOf('--layout')+1];
  for (const layout of ['iwagumi','ryuboku','sanzon'].filter(l=>!only||l===only)) {
    const {nocturne}=await server.ssrLoadModule('/src/aquarium/nature/nocturne.ts');
    nocturne(process.argv.includes('--alien') ? layout : undefined);
    const {group, terrain, front} = garden(layout);
    const kind = layout === 'iwagumi' ? 'cardinal':layout === 'sanzon' ? 'ember':'rummy';
    group.traverse((o)=>{
      if (!o.geometry) return;
      for (const a of Object.values(o.geometry.attributes)) {
        const array = a.isInterleavedBufferAttribute?a.data.array:a.array;
        assert.ok(array.every(Number.isFinite), o.name+' has a nonfinite vertex');
      }
    });
    const people=process.argv.includes('--alien')?undefined:communities[layout];
    const usual=people ? Object.values(people).reduce((a,b)=>a+b) : defaultCount[layout];
    for (const n of [usual,300]) {
      const stock=people && fit(people,n);
      const {fish,update} = stream(4821,kind,terrain,front,undefined,[],stock);
      const low = stream(4821,kind,terrain,front,undefined,[],stock);
      assert.equal(fish[0].kind,kind);
      assert.equal(new Set(fish.slice(0,n).map(f=>f.specimen?.id??f.kind)).size,people ? Object.keys(people).length : 3);
      const primary=fish.slice(0,n).filter(f=>f.swarm===0);
      const size=primary.length;
      const samples=[], speeds=[], bearings=[], alignments=[], spreads=[], ms=[], lastTurn=[];
      const centroid = new Vector3(), polarization = new Vector3();
      let contacts=0, rock=0, behind=0, closest=1, turn=0, heading=1, maxYaw=0, maxPitch=0;
      const lastYaw=new Float32Array(n);
      for(let t=0;t<60*span;t++){
        const start=performance.now();
        update(1/60,n,'high',1);
        ms.push(performance.now()-start);
        if (t < 120 && t%2===1) {
          low.update(1/30,n,'low',9);
          assert.ok(fish.every((f,i)=>f.group.position.equals(low.fish[i].group.position)));
          for (let i=0;i<n;i++) {
            assert.equal(fish[i].clock.phase,low.fish[i].clock.phase);
            assert.equal(fish[i].clock.amplitude,low.fish[i].clock.amplitude);
          }
        }
        if(t%6)continue;
        centroid.setScalar(0); polarization.setScalar(0);
        for(let i=0;i<n;i++){
          const f=fish[i],p=f.group.position;
          assert.ok(f.group.visible && Number.isFinite(p.x+p.y+p.z+f.yaw+f.pitch+f.bend));
          if (t) maxYaw=Math.max(maxYaw,Math.abs(f.yaw-lastYaw[i])*10);
          lastYaw[i]=f.yaw;
          if(t<120)continue;
          maxPitch=Math.max(maxPitch,Math.abs(f.pitch));
          if(f.swarm===0) {
            centroid.add(p);
            polarization.addScaledVector(f.velocity,1/Math.max(.000001,f.velocity.length()));
          }
          const height = terrain(p.x,p.z);
          if(p.y<height)rock++;
          for(const dir of [-1,1]){
            const x=p.x+dir*f.length*.42*Math.cos(f.yaw),z=p.z-dir*f.length*.42*Math.sin(f.yaw);
            const y=p.y+dir*f.length*.42*Math.sin(f.pitch);
            if(y<terrain(x,z))behind++;
          }
          let min=Infinity,next;
          for(let j=0;j<n;j++)if(i!==j){const d=p.distanceToSquared(fish[j].group.position);if(d<min){min=d;next=fish[j];}}
          const gap=Math.sqrt(min)/f.length;
          // Cleaning and parade (acts 9 to 11) are done flank to flank: there the bodies count, not their middles.
          const close=(f.mark===next.id||next.mark===f.id)&&[f.act,next.act].some((a)=>a>=9&&a<=11);
          if(close?contact(f,next,0,0)>0:gap<.5)contacts++;
          closest = Math.min(closest,gap);
          speeds.push(f.velocity.length()/f.length);
          samples.push(gap);
        }
        if(t<120)continue;
        centroid.multiplyScalar(1/size);
        if(polarization.x*heading<-.67*size) {
          lastTurn.push(t/60);
          heading*=-1;
          turn++;
        }
        alignments.push(polarization.length()/size);
        bearings.push(centroid.x);
        let spread=0;
        for (const f of primary)spread+=f.group.position.distanceToSquared(centroid);
        spreads.push(Math.sqrt(spread/size));
      }
      assert.ok(rock === 0 && contacts <= samples.length*.001,JSON.stringify({layout,n,rock,contacts,behind}));
      // A startled fish may whip round; school statistics: aquarium-motion.mjs.
      assert.ok(maxYaw<=14,`yaw ${maxYaw}`);
      assert.ok(percentile(speeds,.95)-percentile(speeds,.05)>.75);
      report.push({layout,n,observations:samples.length,contacts,rock,behind,closest:closest.toFixed(3),
        turn,horizontal:[Math.min(...bearings),Math.max(...bearings)].map(x=>x.toFixed(2)).join(' '),
        speed:[.05,.5,.95].map(q=>percentile(speeds,q).toFixed(2)).join(' '),spacing:percentile(samples,.5).toFixed(2),
        polarization:percentile(alignments,.5).toFixed(2),radius:percentile(spreads,.5).toFixed(2),
        yaw:maxYaw.toFixed(2),pitch:maxPitch.toFixed(2),cpu95:percentile(ms,.95).toFixed(2)});
    }
  }
  console.table(report);
} finally { await server.close(); }
