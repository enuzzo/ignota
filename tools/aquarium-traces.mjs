// Compare the archived burst rig with selected, phase-aligned bouts in the
// supplementary movies. Source links and assumptions in AQUARIUM-SWIMMING.md.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

const [folder,output] = process.argv.slice(2);
if (!folder) throw Error('Usage: node tools/aquarium-traces.mjs <movie folder> [traces.json]');
const W=747, H=189, N=910;
const range=n=>Array.from({length:n},(_,i)=>i);
const mean=a=>a.reduce((v,w)=>v+w,0)/a.length;
const centered=a=>{const m=mean(a);return a.map(x=>x-m)};
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const span=a=>Math.max(...a)-Math.min(...a);

// Scan toward the tail from the dark head. Estimate the local background
// from both margins and reject disconnected contrast outside the body.
function centerline(p) {
  let head=656;
  for(;head>470;head--){
    let dark=0;
    for(let y=37;y<151;y++)if(p[y*W+head]<52)dark++;
    if(dark>=10)break;
  }
  const points=[];
  let prev=0;
  for(let x=head-4;x>62;x-=3){
    const a=mean(range(7).map(i=>p[(i+3)*W+x])), b=mean(range(7).map(i=>p[(H-6-i)*W+x]));
    let sum=0,cy=0;
    for(let y=9;y<H-9;y++){
      const contrast=a+(b-a)*y/H-(p[y*W+x]+p[y*W+x-1]+p[y*W+x+1])/3;
      if(contrast<(head-x<320?42:23) || (prev&&Math.abs(prev-y)>34))continue;
      const weight=Math.min(1,(contrast-15)/55)**2;
      sum+=weight;
      cy+=weight*y;
    }
    if(sum<.6){
      if(points.length>3)break;
      continue;
    }
    prev=cy/sum;
    points.push({y:prev});
  }
  if(!points.length) throw Error('Missing silhouette');
  let d=4;
  for(const [i,pt] of points.entries()){
    pt.v=mean(points.slice(Math.max(0,i-2),i+3).map(p=>p.y));
    if(i)d+=Math.hypot(3,pt.v-points[i-1].v);
    pt.d=d;
  }
  return points;
}

function measure(movie) {
  const file=join(folder,'tetra-'+movie+'.avi');
  const result=spawnSync('ffmpeg',['-v','error','-i',file,'-f','rawvideo','-pix_fmt','gray','-'],{maxBuffer:160e6});
  if(result.error) throw result.error;
  if(result.status || result.stdout.length!==W*H*N) throw Error(file+' unexpected footage '+result.stderr);
  const lines=range(N).map(i=>centerline(result.stdout.subarray(i*W*H,(i+1)*W*H)));
  // One length scale per film, slightly above the median to allow for
  // the transparent tip disappearing against the background.
  const length=lines.map(line=>line.at(-1).d).sort((a,b)=>a-b)[Math.floor(N*.63)];
  return lines.map(line=>range(25).map(i=>(line.find(p=>p.d>=i/24*length)??line.at(-1)).v/length));
}

const server=await createServer({server:{middlewareMode:true,ws:false,hmr:false},appType:'custom'});
try {
  const {Stroke}=await server.ssrLoadModule('/src/aquarium/nature/stroke.ts');
  const {spinalTable}=await server.ssrLoadModule('/src/aquarium/nature/spine.ts');
  const beat=new Stroke(),rig=spinalTable(1),traces=[];
  for(const [m,peaks] of [[4,[408,516,612,708,804]],[5,[763]],[6,[82,853]]]){
    const data=measure(m);
    for(const peak of peaks){
      const sign=peak===853?-1:1;
      const real=[],model=[],body=[],spine=[];
      for(let j=0;j<=76;j++){
        const y=data[peak-24+j];
        beat.sample(m-4,j/400,sign);
        rig.write(0,beat,0,0);
        body.push(y.map(v=>v-y[9]));
        spine.push(range(25).map(i=>rig.data[i*4+1]-rig.data[9*4+1]));
        real.push(y[23]-y[9]);
        model.push(rig.data[23*4+1]-rig.data[9*4+1]);
      }
      const a=centered(real),b=centered(model);
      const rms=Math.sqrt(mean(a.map((x,i)=>(x-b[i])**2)));
      const r=dot(a,b)/Math.sqrt(dot(a,a)*dot(b,b));
      // Centre each station like the measured tail point. Keep the
      // unrounded tail series above for all reported statistics.
      const stations=rows=>range(25).map(i=>centered(rows.map(y=>y[i])).map(v=>+v.toFixed(5)));
      traces.push({m,peak,r,rms,real:span(a),model:span(b),a,b,body:stations(body),spine:stations(spine)});
      console.log(m,peak,...[r,rms,span(a),span(b)].map(x=>x.toFixed(4)));
    }
  }
  if(output) writeFileSync(output,JSON.stringify(traces));
} finally {await server.close()}
