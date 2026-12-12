import { BufferGeometry, Float32BufferAttribute } from 'three/webgpu';
import type { Genome } from '../genome/genome';
import { mixSeeds, unitAt } from '../genome/hash';

const tau = Math.PI * 2;

// One valve radius is one world unit. The chamber walls share their outer hexagon
// with neighbours. Below the rolled foramen each well narrows to a second screen.
export function valve(g: Genome) {
  const [a, b] = g.seeds;
  const key = b === undefined ? a : mixSeeds(a, b);
  const pitch = 1 / (14 + Math.floor(g.plan.ribs * 6));
  const crown = 0.09 + 0.14 * g.plan.tall;
  const points: number[] = [], tones: number[] = [], indices: number[] = [];
  function point(x: number, y: number, z: number, response: number, pigment = 0) {
    const r = Math.hypot(x, y);
    const wave = 0.006 * Math.sin(17*x + 8*y) + 0.004 * Math.cos(26*y - 5*x) + 0.0016 * Math.sin(207*x + 31*y)*Math.cos(174*y);
    points.push(x + 0.005 * Math.sin(8*y), y + 0.006 * Math.cos(11*x),
      z + crown * (1 - r*r) + wave);
    tones.push(response, pigment);
  }
  function join(n: number) {
    const start = points.length / 3 - n;
    for (let i = 0; i < n; i++) {
      const j = start + i, k = start + (i + 1) % n;
      indices.push(j-n, k-n, j, j, k-n, k);
    }
  }
  const sides = 30;
  for (let row = -24; row <= 24; row++) for (let col = -22; col <= 22; col++) {
    const x = (col + row % 2 * 0.5) * pitch, y = row * pitch * Math.sqrt(0.75);
    const r = Math.hypot(x,y);
    if (r > 0.99) continue;
    const id = (row+24)*50 + col+22;
    const bore = 0.31 + unitAt(key,id)*0.101 - Math.max(0, r-0.85)*0.45;
    const dx = (unitAt(key,id,1)-0.5)*0.075, dy = (unitAt(key,id,2)-0.5)*0.075;
    const rim = 0.042 + unitAt(key,id,3)*0.04;
    const wear = unitAt(key,id,4) < 0.045 ? 0.52 : 1;
    const profile = [[0,0,0.65],[bore+0.055,rim*0.71,0.62],[bore+0.02,rim,1.25],[bore,0,1.45],[bore*0.94,-0.12,0.21],[bore*0.9,-0.49,0.042]];
    for(let k=0;k<profile.length;k++) {
      const [radius,h,tone] = profile[k];
      for(let i=0;i<sides;i++) {
        const t = tau*(i+2.5)/sides;
        const d = k ? radius*(0.92+0.16*unitAt(key,id,8+i)) : 0.5/Math.cos((i%5-2.5)*tau/sides);
        point(x+pitch*(Math.cos(t)*d+(k?dx:0)),y+pitch*(Math.sin(t)*d+(k?dy:0)),(h+(k===2 ? 0.06*unitAt(key,id,i+80)**5:0))*pitch,tone*wear);
      }
      if(k) join(sides);
    }
  }
  // Overlapping girdle bands, with fine corrugations across the mantle.
  const bands = [[1.04,-0.17],[1.047,-0.16],[1.04,-0.15],[1.033,-0.143],[1.042,-0.138],[1.04,-0.12],[1.032,-0.116],[1.035,-0.1],[1.032,0],[1.026,0.008],[1.012,0.017],[0.985,0.009],[0.962,-0.008],[0.962,-0.1]];
  for(const [k,[radius,z]] of bands.entries()) {
    for(let i=0;i<768;i++) {
      const t=tau*i/768, d=radius+0.002*Math.sin(151*t)+0.006*unitAt(key,i,37)+0.008*Math.sin(9*t);
      point(d*Math.cos(t),d*Math.sin(t),z+0.009*Math.cos(6*t+k*0.4), (k===3||k===6?0.16:0.58)*(0.72+0.38*unitAt(key,i,k)), k>8?0.45:0.15);
    }
    if(k) join(768);
  }
  const count = 40 + Math.floor(g.plan.count*60);
  for(let j=0;j<count;j++) {
    if(unitAt(key,j,50)<0.12) continue;
    const t=tau*(j+unitAt(key,j,51)*0.35)/count, c=Math.cos(t),s=Math.sin(t);
    const length=0.01+0.046*unitAt(key,j,52)**3;
    for(let k=0;k<=7;k++) {
      const f=k/7, d=1.006+f*f*length+Math.sin(4*f)*0.006, width=0.017*(1-f)**2+0.004;
      for(let i=0;i<10;i++) {
        const u=tau*i/10, p=d+width*Math.cos(u), q=width*Math.sin(u)+0.022*f*f;
        point(c*p-s*q,s*p+c*q,0.003+f*length,0.88,0.6);
      }
      if(k) join(10);
    }
  }
  // Flocculated fines around the valve. Uneven, partly embedded fragments.
  for (let i=0;i<1550;i++) {
    const group = Math.floor(i/22);
    const t = tau * unitAt(key,group,133);
    const r = 1.035 + 0.82 * unitAt(key,group,134)**3;
    const x = r*Math.cos(t) + 0.13*(unitAt(key,i,136)-0.5);
    const y = r*Math.sin(t) + 0.13*(unitAt(key,i,137)-0.5);
    const size = 0.003 + 0.021*unitAt(key,i,138)**5;
    for (let k=0;k<3;k++) {
      for (let j=0;j<7;j++) {
        const a = j*tau/7, d = size*(0.55+unitAt(key,i,140+j))*(1-0.47*k);
        points.push(x+d*Math.cos(a),y+d*Math.sin(a)*0.66,-0.194+size*k*0.65);
        tones.push(0.19+unitAt(key,i,152)*0.31,0.65);
      }
      if(k) join(7);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(points,3));
  geometry.setAttribute('signal',new Float32BufferAttribute(tones,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
