import { relic } from './relic';
import { night, colonyLight } from './nocturne';
import { DoubleSide, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, float, mix, normalWorld, normalize, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { Surface, PI, abs, cos, max, min, noise, sin, step, type Relief } from './field';
import { daylight, grain } from './daylight';
import { scallop } from './scallop';
import { unitAt } from '../../genome/hash';
import type { Bed } from './stone';

// x, z, half breadth, height, half depth, lean, tilt, divisions.
type Boulder = [number, number, number, number, number, number, number, number];
// The two attendants bow the way the great stone does: one current worked on all three.
const attendants: Boulder[] = [[.6,.16,.62,1.22,.5,-.54,.17,86],[3.8,.36,.5,.72,.42,-.33,.14,64]];
// What broke off them lies at their feet, up the slope behind and in the lee before them.
// The last one was thrown far out: the open lawn is its share of the picture.
const fragments: Boulder[] = [
  [1.42,.36,.27,.3,.24,-.13,.1,30],[-.3,.42,.3,.33,.25,-.12,.12,32],[1.02,.66,.17,.17,.15,-.06,.05,22],[-.02,.78,.13,.12,.12,-.04,.06,18],
  [3.16,.44,.24,.24,.2,-.09,.08,28],[4.5,.2,.32,.31,.26,-.12,.1,32],[4.14,.84,.16,.15,.14,-.05,.05,20],[3.3,.86,.12,.1,.1,-.03,.04,16],
  [1.0,-.62,.36,.52,.3,-.2,.12,34],[-3.42,.34,.42,.4,.32,-.17,.12,42],[-2.92,.62,.15,.13,.13,-.04,.05,18],
];

// Water-worn stones, each from the same river. Solution pockets
// follow the joints. Keep a broad, smooth face between eroded surfaces.
export function sanzon(bed:Bed, relief:Relief) {
  const surface=new Surface();
  function stone(id:number,x:number,z:number,w:number,h:number,depth:number,lean:number,tilt:number,divisions:number) {
    const y0=bed(x,z)+h*.26;
    const phase=unitAt(192,id)*174;
    const power=(x:number,b:number)=>Math.sign(x)*abs(x)**b;
    const pits=Array.from({length:13},(_,i)=>{
      const r=(k:number)=>unitAt(630+id,i,k);
      const width=(.056+.231*r(0))*w;
      return {x:(r(1)-.5)*w*1.64,y:(r(2)-.37)*h*1.27,
        depth:(.035+.093*r(3))*w,w:width,h:(.65+1.61*r(4))*width};
    });
    surface.grid(divisions*2,divisions,(s,t)=>{
      const theta=s*PI*2, phi=(t-.5)*PI;
      const a=power(cos(theta)*cos(phi),.784), b=power(sin(phi),.779), c=power(sin(theta)*cos(phi),.813);
      const u=a*w, v=b*h;
      const long = noise(phase+u*1.71+c*.33,v*1.25);
      const bedrock = noise(u*3.77+phase+v*.72,v*2.82-c*.44);
      const detail = noise(u*14.94+c*3.9,phase+v*15.78);
      const erosion = noise(u*7.86+phase,v*5.81+long*.48);
      let pocket=0;
      if(c > .03) {
        for(const pit of pits) {
          const dx=(u-pit.x+.059*bedrock+.012*detail)/pit.w;
          const dy=(v-pit.y+.085*erosion+.013*detail)/pit.h;
          pocket=max(pocket,step(1.31,.009,dx*dx+dy*dy)*pit.depth);
        }
        pocket*=step(.035,.42,c);
      }
      const hollow=min(1,pocket*4.7);
      const skin = .067*long+.021*bedrock+.019*erosion+(.008+.021*hollow)*detail;
      const arch = max(.73,1-.23*max(0,b)+skin);
      const px = x+u*arch+lean*b+.091*long*min(1,w*1.6);
      const py = max(-2.69,y0+v*(1+skin)+tilt*u+.056*bedrock*min(1,h*1.6));
      const pz = z+c*depth*arch - pocket;
      surface.position.push(px,py,pz);
      surface.traits.push(phase,py-bed(px,pz),1-.71*hollow,1);
    },true);
  }
  if(night) {
    // A broken whorl. The two horns are rooted independently, so the
    // sky and the far planting remain visible through the opening.
    relic(surface,bed,2.94,-.74,5.73,.72,.81,.91,-3.96,14);
    relic(surface,bed,2.03,-.61,2.77,.48,.57,-1.34,2.69,7);
    relic(surface,bed,2.69,-.46,3.38,.38,.44,.77,-2.68,8);
  } else stone(0,2.42,-.713,1.1,1.86,.86,-.56,.124,131);
  attendants.forEach((b,i)=>stone(1+i,...b));
  fragments.forEach((b,i)=>stone(3+i,...b));
  const geo=surface.geometry();
  relief.raster(geo);
  relief.bake(geo);
  const p:N=positionWorld,a:N=attribute('traits','vec4');
  const q=vec2(p.x.add(p.z.mul(.43)).add(p.y.mul(.21)).add(a.x),p.y.sub(p.z.mul(.56)));
  // River stone is smoother than ryuoh: shallow bowls, no calcite.
  const worn=scallop(q.mul(.71));
  const wash=grain(q.mul(.416)),spot=grain(q.mul(2.71).add(wash.rg.mul(.214)));
  const grains=grain(q.yx.mul(4.35));
  const hard = smoothstep(.32,.78,wash.r.add(spot.g.mul(.29)).sub(.136));
  const texture=spot.r.mul(.588).add(grains.r.mul(.42)).add(wash.g.mul(.48)).add(.19);
  const skin=mix(vec3(.054,.065,.069),vec3(.117,.136,.152),hard);
  const ore = float(1).sub(smoothstep(.004,.027,wash.g.add(spot.g.mul(.116)).sub(.57).abs()));
  const oxide = smoothstep(.44,.83,spot.g.add(wash.r.mul(.464)).sub(.092));
  const colour=mix(skin,vec3(.157,.123,.086),oxide.mul(.37)).mul(texture.pow(1.59)).mul(smoothstep(.1,.9,worn.r).mul(1.15).add(.46)).add(ore.mul(.117)).add(grains.b.pow(8).mul(.087));
  const bump=vec3(grains.a.sub(.5),spot.a.sub(.5),spot.b.sub(.5)).mul(.31).add(vec3(worn.b.sub(.5),worn.a.sub(.5),0).mul(1.5));
  const n=normalize((normalWorld as N).add(bump));
  const key=n.dot(vec3(-.376,.857,.346)).max(0);
  const glint=n.dot(vec3(-.168,.612,.771)).max(0).pow(12).mul(.119);
  const edge=n.dot(vec3(.58,.714,-.37)).max(0).pow(3).mul(.164);
  // The soil has crept up the foot, and the green film stops where the snails do.
  const damp=smoothstep(.02,.3,a.y.add(spot.r.sub(.5).mul(.34))),film=smoothstep(.95,.15,a.y.add(wash.r.sub(.5).mul(.9))).mul(smoothstep(.45,.75,grains.r.mul(.4).add(spot.g.mul(.6)))).mul(.5);
  const footed=mix(vec3(.02,.024,.012),mix(colour,vec3(.075,.108,.034).mul(texture),film),night ? 1 : damp.mul(.8).add(.2));
  const mat=new MeshBasicNodeMaterial({side:DoubleSide});
  mat.colorNode=daylight(footed.add(glint).add(edge),a.w.mul(a.z).mul(.81).add(.264),key,.73);
  if (night) mat.colorNode = (mat.colorNode as N).add(colonyLight(ore.mul(hard).mul(.83)));
  const mesh=new Mesh(geo,mat);
  mesh.name='Hakkai';
  return mesh;
}
