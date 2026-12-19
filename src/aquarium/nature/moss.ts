import {
  DoubleSide, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh,
  MeshBasicNodeMaterial, Vector3, type BufferGeometry
} from 'three/webgpu';
import { attribute, float, mix, positionGeometry, sin as wave, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { seconds } from '../light';
import { Surface, PI, cos, noise, sin, step } from './field';
import { daylight } from './daylight';

export function bryophytes(rock:BufferGeometry, wood?:BufferGeometry) {
  const thalli=new Surface(), shoots=new Surface();
  const branch = (surface:Surface, x:number, y:number, end:number, s:number, size:number) => {
    const i=surface.count;
    surface.position.push(x-size,y,0,x+size,y,0,end+size*.65,s,.078,end-size*.65,s,.078);
    surface.faces.push(i,i+1,i+2,i,i+2,i+3);
  };
  // Riccia has a bifurcating flattened thallus, not stems with leaves.
  branch(thalli,0,0,0,.46,.093);
  for (const side of [-1,1]) {
    branch(thalli,0,.39,.173*side,.78,.081);
    for(const dir of [-1,1]) branch(thalli,.155*side,.729,.233*side+.119*dir,1,.059);
  }
  // Short lateral branches of Taxiphyllum on the bark.
  branch(shoots,0,0,0,1,.026);
  for(let j=0;j<8;j++) {
    const t=.131+j*.091;
    branch(shoots,0,t,(j%2?1:-1)*(.251-.186*t),t+.216,.031);
  }

  function growth(geo:BufferGeometry, moss:boolean) {
    const records:number[]=[];
    const vertex=geo.attributes.position, normal=geo.attributes.normal;
    const spot=new Vector3(), axis=new Vector3(), local=new Vector3();
    for (let i=0;i<vertex.count;i++) {
      const r=(k:number)=>unitAt(moss?12065:51222,i,k);
      spot.fromBufferAttribute(vertex,i);
      const {x,y,z}=spot;
      if (z< -1.15 || (moss ? y>1.67 : y>-.45) || y< -2.33) continue;
      axis.fromBufferAttribute(normal,i);
      if (axis.z<-.18 || axis.y<-.36) continue;
      const field = noise(x*1.53 + 13,y*2.56-z*.91) + .41*noise(x*3.524,y*5.706+z) + .17*noise(x*11.4,y*9.4);
      const patch=step(moss?.117:.32,moss?.73:.98,field + axis.y*.281);
      if(patch<.07 || r(38) > (moss?.58:.073)*patch) continue;
      const length=(moss?.252:.147)*(.36+.68*patch)*(.56+.68*r(4));
      const dye=.36 + .661*r(6);
      for(let j=0;j< 4;j++) {
        const a=2*PI*r(j+8);
        const height=length*(.59+.54*r(16+j));
        local.copy(axis).multiplyScalar(moss?.71:.54);
        local.y+=.262+(moss?.15:.33)+.13*r(j+26);
        local.x+=.97*cos(a)+.18;
        local.z+=.76*sin(a);
        local.normalize().multiplyScalar(height);
        records.push(x-axis.x*.022,y-axis.y*.022,z-axis.z*.022,height,
          local.x,local.y,local.z,a,dye,patch,r(j+41),r(j+52));
      }
    }
    const geometry=(moss?shoots:thalli).geometry(false);
    const values=new InstancedInterleavedBuffer(new Float32Array(records),12,1);
    geometry.setAttribute('rhizoid',new InterleavedBufferAttribute(values,4,0));
    geometry.setAttribute('sprout',new InterleavedBufferAttribute(values,4,4));
    geometry.setAttribute('age',new InterleavedBufferAttribute(values,4,8));
    const p:N=positionGeometry;
    const base:N=attribute('rhizoid','vec4'),tip:N=attribute('sprout','vec4'),tone:N=attribute('age','vec4');
    const height=p.y;
    const mat=new MeshBasicNodeMaterial({side:DoubleSide});
    const flow=wave((seconds as N).mul(1.19).add(base.x.mul(2.71)).add(base.z.mul(2.732)).add(tone.z)).mul(.108);
    const spread=vec3(wave(tip.w),tone.z.sub(.5),wave(tip.w.add(1.57)));
    const lean=height.mul(height).mul(base.w);
    mat.positionNode=base.xyz.add(tip.xyz.mul(height)).add(spread.mul(base.w).mul(p.x))
      .add(vec3(flow,tone.w.mul(moss?-.61:-.21),p.z).mul(lean));
    const green=moss ? vec3(.086,.241,.022) : vec3(.263,.46,.036);
    const tissue=mix(vec3(.009,.052,.007),green,height.pow(1.4)).mul(tone.x.mul(.86).add(.37));
    const age=tone.y.mul(.44).add(.56).mul(height.mul(.78).add(.37));
    mat.colorNode=daylight(tissue,age,float(.48).add(tone.w.mul(.384)),.46);
    const mesh=new Mesh(geometry,mat);
    mesh.frustumCulled=false;
    mesh.count=records.length/12;
    mesh.name=moss?'Taxiphyllum barbieri':'Riccia fluitans';
    return mesh;
  }
  const meshes=[growth(rock,false)];
  if(wood)meshes.push(growth(wood,true));
  return meshes;
}
