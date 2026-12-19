import { Box3, BufferGeometry, Sphere, Vector3, DoubleSide, Group, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, float, mix, positionGeometry, sin as wave, smoothstep, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { Fresh } from '../catalog';
import type { Tier } from '../../render/pacer';
import type { N } from '../../tsl';
import { seconds, sea } from '../light';
import { Surface, Relief, PI, abs, cos, sin, step, noise, hill, min } from './field';
import { channel } from './ground';
import type { Bed } from './stone';
import { daylight } from './daylight';

type Habit = 'mini' | 'vivipara' | 'monteCarlo';
function carpet(name: Habit, records: number[], shadow = false) {
  const tall = name === 'vivipara', round = name === 'monteCarlo';
  const values = new InstancedInterleavedBuffer(new Float32Array(records), 12,1);
  const form = (near:boolean) => {
    const strip = new Surface();
    strip.grid(round && near ? 4 : 1,tall ? near ? 19 : 9 : round ? near ? 9 : 4 : near ? 6 : 2,(s,t)=>{
      const width = round ? .05 + .95 * sin(PI*t)**.57 : (1-t**(tall ? 5 : 2))**.66;
      const edge = (s*2-1)*width;
      strip.position.push(edge,t,round ? (edge*edge*.21 - .31*sin(t*PI)) : 0);
    });
    const geo = strip.geometry(false);
    geo.setAttribute('root',new InterleavedBufferAttribute(values,4,0));
    geo.setAttribute('gesture',new InterleavedBufferAttribute(values,4,4));
    geo.setAttribute('green',new InterleavedBufferAttribute(values,4,8));
    return geo;
  };
  const full = form(true), distant = form(false);
  const mat = new MeshBasicNodeMaterial({side: DoubleSide});
  const p:N = positionGeometry, root:N = attribute('root','vec4');
  const g:N = attribute('gesture','vec4'), green:N = attribute('green','vec4');
  const h = p.y, end = h.mul(h);
  const drift = wave((seconds as N).mul(.55).add(root.x.mul(1.46)).sub(root.z.mul(2.2)).sub(h.mul(2.14)))
    .add(wave((seconds as N).mul(.946).add(root.z.mul(3.91)).add(green.z).add(h.mul(1.6))).mul(.31));
  const flex = end.mul(root.w).mul(drift).mul(tall ? .065 : round ? .022 : .092);
  const side = p.x.mul(g.z);
  const radial = (round ? h : end).mul(g.w);
  const lean = root.w.mul(tall ? .21 : round ? .021 : .23).mul(end).mul(wave(root.x.mul(4.61).add(root.z.mul(2.29))).mul(.59).add(.56));
  const dx = g.x.mul(radial).add(g.y.mul(side)).add(flex).add(lean);
  const dz = g.y.mul(radial).sub(g.x.mul(side)).sub(flex.mul(.32));
  const dy = root.w.mul(h).add(p.z.mul(g.z)).sub(end.mul(green.w));
  mat.positionNode = root.xyz.add(vec3(dx,dy,dz));
  const stem = tall ? vec3(.008,.055,.016) : round ? vec3(.032,.134,.002) : vec3(.005,.044,.002);
  const tip = tall ? vec3(.178,.374,.076) : round ? vec3(.217,.485,.041) : vec3(.219,.575,.039);
  const fade = round ? h.mul(.44).add(.44) : smoothstep(.06,1,h);
  const hue = mix(stem,tip,fade.mul(.76).add(green.y.mul(.28)));
  const variation = vec3(green.y.mul(.92).add(.41), green.y.mul(.83).add(.62),green.y.mul(-.33).add(1.36));
  const ridge = float(1).sub(smoothstep(.02,.12,p.x.abs()));
  const glow = p.x.mul(.24).add(ridge.mul(.19)).add(.98).mul(green.z.mul(.076).add(.7));
  const access = green.x.mul(round ? float(.76).add(h.mul(.24)) : h.pow(1.51).mul(.86).add(.14));
  const colour = daylight(hue.mul(variation).mul(glow),access, float(.66).add(g.y.mul(.18)), .52);
  mat.colorNode = tall ? colour.add(sea.mul(shadow ? vec3(.012,.015,.013) : vec3(.28,.361,.32)).mul(h.pow(3.6)).mul(green.y.add(.47))) : colour;
  const count = records.length / 12;
  const mesh = new Mesh(distant,mat);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.count = count;
  // Geometry is shared in the establishing shot. In macro only the
  // occupied cells inside the lens are sent to the GPU.
  const lens = new Group();
  const bins = Array.from({length:36},()=>[] as number[]);
  for(let i=0;i<records.length;i+=12){
    const col = Math.max(0,min(11,Math.floor(records[i]+6)));
    const row = Math.max(0,min(2,Math.floor((records[i+2]+2.5)*.6)));
    const b = bins[row*12+col];
    for(let j=0;j<12;j++) b.push(records[i+j]);
  }
  for(const bin of bins) {
    if(!bin.length)continue;
    const geo = new BufferGeometry();
    geo.setAttribute('position',full.attributes.position);
    geo.setIndex(full.index);
    const data = new InstancedInterleavedBuffer(new Float32Array(bin),12,1);
    geo.setAttribute('root',new InterleavedBufferAttribute(data,4,0));
    geo.setAttribute('gesture',new InterleavedBufferAttribute(data,4,4));
    geo.setAttribute('green',new InterleavedBufferAttribute(data,4,8));
    const bounds = new Box3();
    const point = new Vector3();
    for(let i=0;i<bin.length;i+=12) {
      point.fromArray(bin,i);
      bounds.expandByPoint(point);
      point.y+=bin[i+3];
      bounds.expandByPoint(point);
    }
    geo.boundingSphere=bounds.expandByScalar(tall ? 1.23 : .39).getBoundingSphere(new Sphere());
    const patch = new Mesh(geo,mat);
    patch.count=bin.length/12;
    lens.add(patch);
  }
  lens.visible=false;
  return {mesh, lens, density(tier: Tier) {
    mesh.count = Math.floor(count * (tier === 'high' ? 1 : tier === 'medium' ? .76 : .47));
  }, focus(zoom: number, tier:Tier) {
    const detail = zoom > (tier==='high' ? 4.18 : 6.2) - (lens.visible ? .63 : 0);
    lens.visible=detail;
    mesh.visible=!detail;
  }};
}

export function meadow(layout: Fresh, bed: Bed, relief: Relief) {
  const grass:number[] = [], high:number[] = [], leaves:number[] = [];
  const group = new Group();
  for (let i = 0; i < 23500; i++) {
    const r = (slot: number) => unitAt(1266,i,slot);
    const x = 11.965 * (r(0)-.5), z = 4.947*(r(1)-.5);
    const y = bed(x,z);
    if (relief.top(x,z) > y + .055) continue;
    const bank = layout !== 'ryuboku' ? 1 : step(-.07,.28,channel(x,z));
    if (r(2) > bank) continue;
    const sky = relief.access(x,y+.116,z);
    const patch = noise(x*1.21,z*1.6);
    const tufts = noise(3.58*x,3.07*z);
    const length = (.16 + .075*patch + .057*tufts + r(6)*.122) * (.54 + .56*step(2.5,1.79,z))
      * (layout === 'sanzon' ? 1.32 + .49*patch : 1);
    const colour = .47 + patch*.27 + tufts*.16 + .39*(r(9)-.5);
    const coin = layout === 'ryuboku' || (layout === 'iwagumi' && .77*patch + .52*tufts + .22*r(8) > .382);
    const n = coin ? 6 : 7;
    for (let j=0;j<n;j++) {
      const a = 2.4*j + r(4)*PI*2 + r(10+j)*.75, u = cos(a), v = sin(a);
      const t = r(20+j), rb = r(30+j);
      const h = length * (.48+.65*t);
      const lx = x + .016*u, lz = z + .016*v;
      if (lz > 2.473 || abs(lx) > 5.96) continue;
      if (coin) {
        const size = .019 + .018*rb;
        const height = length*(.34+.19*t);
        leaves.push(lx,y+height-.022,lz,.023+.033*t, u,v,size,size*1.94,sky,colour + .26*rb,t*6.28,.025*rb);
        if (j % 2 === 0) grass.push(lx,y-.024,lz,height+.017,u,v,.005,.016,sky,colour,t*5,.001);
      } else {
        const lean = h*(.13+.62*rb);
        grass.push(lx,y-.026,lz,h, u,v,.004+.003*r(60+j),lean,sky,colour+.12*t,rb*6.28,lean*.31);
      }
    }
  }
  for (let i=0;i<3400;i++) {
    const r = (slot:number) => unitAt(1590,i,slot);
    const x = (r(0)-.5)*11.8, z = -2.44 + 1.6*r(1);
    const depth = step(-.86,-2.21,z), y = bed(x,z);
    const left = hill(x,z,-4.1,-1.97,2.64,2.17);
    const right = hill(x,z,4.89,-1.88,1.65,2.04);
    const mass = layout === 'sanzon' ? .59*hill(x,z,2.3,-1.93,2.68,1.49)
      : layout === 'iwagumi' ? left + .48*right : .86*left + .477*right;
    if (mass < .05 || r(3) > .16+.59*mass || relief.top(x,z) > y+.16) continue;
    const h = (.22+mass*2.22) * (.51+.49*depth)*(.59+.53*r(4)) + .23*noise(x*2,z*2);
    for(let j=0;j<4;j++) {
      const a = r(6+j)*2*PI;
      const len = min(2.69-y,h*(.68+.44*r(10+j)));
      high.push(x,y-.034,z,len,cos(a),sin(a),.005+.006*r(15+j),len*(.07+.195*r(20+j)),
        .44 + .83*r(31),.29 + .55*r(34+j),r(40+j)*6.28,len*r(51+j)*.11);
    }
  }
  const layers = [carpet('mini',grass),carpet('monteCarlo',leaves),carpet('vivipara',high,layout==='sanzon')];
  for (const l of layers) if (l.mesh.count) group.add(l.mesh,l.lens);
  return {group, quality(tier: Tier) { for (const l of layers) l.density(tier); },
    focus(zoom:number,tier:Tier) { for (const l of layers) l.focus(zoom,tier); }};
}
