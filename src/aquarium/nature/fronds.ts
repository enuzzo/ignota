import { night, colonyLight } from './nocturne';
import { DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, float, fwidth, mix, normalWorld, positionGeometry, sin as wave, smoothstep, varying, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { withinPanes } from './planting';
import { unitAt } from '../../genome/hash';
import { current, vibration } from '../current';
import { daylight, grain } from './daylight';
import { Surface, PI, abs, cos, sin, step, max, min } from './field';
import type { Bed } from './stone';

export type Habit = 'trident' | 'nana' | 'wendtii' | 'sword';
export type Clump = [number,number,number,number,number];
type RGB = [number,number,number];
const palette:Record<Habit,RGB> = {
  trident: [.063,.223,.023], nana:[.038,.137,.024], wendtii:[.178,.133,.048],sword:[.112,.331,.032]
};
const tau = 2*PI;

// The plant carries its age along the petiole, and a coordinate system
// down the midrib. The youngest leaves stand upright. Old ones sweep out.
export class Herbarium {
  readonly patch = new Surface();
  readonly tint:number[] = [];
  readonly support:number[] = [];
  readonly v = new Vector3();
  readonly point = new Vector3();
  readonly cross = new Vector3();
  readonly flat = new Vector3();

  leaf(base: Vector3, a:number, zenith:number, span:number, width:number, arch:number,
    colour: RGB, light:number, phase:number, age:number, habit:Habit|'rotala'|'petiole', offset = 0, plant?:[number,number,number,number,number]) {
    const small = habit==='rotala', stem=habit==='petiole';
    const broad=habit==='nana', wavy=habit==='wendtii';
    const narrow=habit==='trident';
    const petiole=stem || small ? 0 : broad ? .29 : narrow ? .196 : .18;
    const rows = stem ? 3 : small ? 4 : narrow ? 13 : wavy ? 26 : 18;
    const ribs = stem ? 1 : small || narrow ? 2 : 6;
    const twist = night && !stem ? 1.56 : broad ? .42 : .71;
    const sway = stem ? 0 : (broad?.213:narrow?.591:wavy?.517:small?.733:.446)*(.51+.68*age);
    const sx=cos(a), sz=sin(a);
    this.patch.grid(ribs,rows,(s,even)=>{
      // The rows crowd towards the tip, where the outline bends most: a leaf thins out, it is not cut off.
      const t = stem ? even : even+.38*even*(1-even);
      const m = max(0,(t-petiole)/(1-petiole));
      const q = s*2-1;
      const curl = sin(t*2.87+phase);
      const tilt = zenith + t*arch;
      // Integrate an arc to keep the blade length independent of sag.
      const reach = span*(cos(zenith)-cos(tilt))/arch;
      const lift = span*(sin(tilt)-sin(zenith))/arch;
      const turn = twist*(curl*.63 + t*sin(phase));
      // Never fewer than five rows to a wave, or a soft margin becomes a saw.
      const ripple = sin(phase+t*(wavy?29:narrow?14:21) + .82*q);
      const ridge = wavy ? .15*abs(q)*ripple : (narrow ? .057 : .038)*ripple;
      const blunt = broad ? .46 : wavy ? .66 : narrow ? .49 : .69;
      const blade = sin(PI*m)**(blunt+((broad ? .95 : 1.2)-blunt)*step(.42,1,m)) * (broad ? 1.26-.53*m : 1.12-.215*m);
      const lobes = night && !small ? .97+.49*cos(m*PI*(broad?6:9)+.31*q) : 1;
      const half = stem ? width : max(.0022, (.062*(1-m)+blade*lobes*(1+ridge))*width);
      const wave = sin(phase+6.94*t)*t*t*span*(small?.067:.041);
      this.point.set(base.x+sx*reach - sz*wave,base.y+lift,base.z+sz*reach + sx*wave);
      this.flat.set(-sx*cos(tilt),sin(tilt),-sz*cos(tilt));
      this.cross.set(sz,0,-sx);
      const fold = q*q*(.11+ridge) + abs(q)*.21;
      this.v.copy(this.point).addScaledVector(this.cross,half*q*cos(turn)).addScaledVector(this.flat,half*(fold+q*sin(turn)));
      this.patch.position.push(this.v.x,this.v.y,this.v.z);
      this.patch.traits.push(q,m,phase,light*(.29+.71*step(0,.86,t)));
      this.tint.push(...colour,sway*(span*t*t+offset));
      if(plant){
        // Each lateral starts at the same displaced node as its parent.
        const [px,pz,floor,start,end]=plant;
        const h=start+(end-start)*t;
        this.support.push(px,floor+h*.72,pz,.156*h*h/(1+.174*h));
      }else this.support.push(this.v.x,this.v.y,this.v.z,0);
    });
  }

  rosette(habit:Habit, seed:number, [x,y,z,size,count]: Clump, dye?:RGB) {
    const origin = new Vector3(x,y,z);
    const base = new Vector3();
    const colour = dye ?? palette[habit];
    const needle=habit==='trident', round=habit==='nana', sword=habit==='sword';
    const width = round ? .291 : needle ? .041 : sword ? .11 : .091;
    const axis = 6.28*unitAt(seed,39);
    for(let i=0;i<count;i++) {
      const r=(k:number)=>unitAt(seed,i,k);
      const age = (i+.3)/count;
      const a = axis + i*2.4 + .45*r(0);
      const phase = r(1)*tau;
      const span = size * (.64+.46*r(2)) * (.62+.46*step(0,.36,age));
      const breadth = span*width*(.87+.26*r(3));
      const angle = .08 + (round ? .21 : .48)*age + .187*r(4);
      const arch = (round ? .84 : .34) + (round?.86:1.49)*age + .43*r(5);
      const young = .64*(1-age);
      const tint:RGB=[colour[0]*(.71+1.56*young+.53*r(6)),colour[1]*(.72+.75*young+.33*r(7)),colour[2]*(.74+.42*r(8))];
      const shade = (.57+.56*r(9))*(.68+step(-1.69,1.4,y+span)*.48);
      base.copy(origin);
      if (round || needle) base.x += size * (age-.5)*.48;
      base.z += (r(10)-.5)*.18*size;
      this.leaf(base,a,angle,span,breadth,arch,tint,shade,phase,age,habit);
      if (!needle || r(11)<.28) continue;
      // Two lateral tips of the narrow-leaf fern share the rachis.
      const node = .48+.19*r(12);
      const lift = (sin(angle+node*arch)-sin(angle))*span/arch;
      const offset = (cos(angle)-cos(angle+node*arch))*span/arch;
      const ripple = sin(phase+6.94*node)*node*node*span*.041;
      base.add(new Vector3(cos(a)*offset-sin(a)*ripple,lift,sin(a)*offset+cos(a)*ripple));
      for (const sign of [-1,1]) {
        this.leaf(base,a+sign*(.21+.26*r(13+sign)),angle+node*arch-.135,
          span*(1-node)*(.68+.21*r(16+sign)),breadth*.623,.44*arch,tint,shade,phase,age,habit,span*node*node);
      }
    }
  }

  rotala(seed:number, bed:Bed, x:number, z:number, height:number, radius:number, count:number, russet:boolean, dye?:[RGB,RGB], leafage=1) {
    const node = new Vector3(), base = new Vector3();
    for (let i=0;i<count;i++){
      const r=(j:number)=>unitAt(seed,i,j);
      const a=r(0)*tau, d=Math.sqrt(r(1));
      const px=x+radius*d*cos(a), pz=z+.51*radius*d*sin(a);
      const floor=bed(px,pz)-.073;
      const len=min(2.73-floor,height*(1-.47*d*d)*(.851+.275*r(2)));
      const n=Math.max(7,Math.ceil(len/.088));
      const arch=.125+.54*r(3);
      base.set(px,floor,pz);
      const phase = tau*r(4);
      for (let k=0;k<n;k++){
        const t=k/n, u=1-(1-t)**1.35;
        const rise=sin(u*arch)*len/arch, reach=(1-cos(u*arch))*len/arch;
        const axis=k*1.57+phase+sin(k)*.19;
        node.set(px+reach*cos(a)+.059*sin(u*7+phase),floor+rise,pz+reach*sin(a));
        const hue = russet ? step(.51,.96,u+.16*r(5)) : 0;
        const leaf:RGB = dye ? [dye[0][0]+(dye[1][0]-dye[0][0])*u,dye[0][1]+(dye[1][1]-dye[0][1])*u,dye[0][2]+(dye[1][2]-dye[0][2])*u] : [.089+.147*u+.29*hue,.297+.136*u-.286*hue,.021+.035*hue];
        const size = leafage*(.14+.071*r(k+7))*(.47+.58*step(1,.89,u));
        const shade = max(.15,.3 + .63*u*u+.308*r(k+44));
        if(k) {
          const delta=node.clone().sub(base);
          this.leaf(base,Math.atan2(delta.z,delta.x),Math.acos(delta.y/delta.length()),delta.length()+.003,
            .006,.002,leaf,shade,phase,1,'petiole',0,[px,pz,floor,base.y-floor,rise]);
        }
        base.copy(node);
        for(let j=0;j<2;j++) {
          this.leaf(node,axis+j*PI,.39+.79*(1-t)+.18*r(k+67),size,size*.117,
            .19+.55*r(k+88),leaf,shade,phase+k*.71+j*3.19,1,'rotala',0,[px,pz,floor,rise,rise]);
        }
      }
    }
  }

  mesh() {
    const geo = this.patch.geometry();
    geo.setAttribute('folium',new Float32BufferAttribute(this.tint,4));
    geo.setAttribute('support',new Float32BufferAttribute(this.support,4));
    const support:N=attribute('support','vec4');
    const p:N = positionGeometry, a:N = attribute('traits','vec4'), tint:N = attribute('folium','vec4');
    const mat = new MeshBasicNodeMaterial({side:DoubleSide});
    const stalk=current(support.xyz), flow=current(p,false);
    const phase=a.z.add(wave(a.z.mul(3.71)));
    const twist=vibration(flow,phase,a.y,2.38,2.764);
    const flex=flow.mul(.451).add(stalk.mul(.549));
    const elastic=stalk.mul(support.w).add(flex.mul(tint.w));
    const curl=tint.w.mul(twist);
    // It rolls about its midrib, so an edge moves by its distance from it: none at the tip, or the tip would open into a cut.
    const breadth=a.y.mul(a.y.oneMinus()).mul(4).max(0).sqrt();
    const hinge=vec3(wave(phase).mul(.183),a.x.mul(breadth).mul(.712).add(.29),wave(phase.add(1.571)).mul(.37));
    const fall=elastic.xz.dot(elastic.xz).mul(.32);
    mat.positionNode=withinPanes(p.add(elastic.mul(vec3(1,.481,1))).add(hinge.mul(curl)).sub(vec3(0,fall,0)));
    const u=a.x.abs(),v=a.y;
    const noise = grain(vec2(a.x.mul(.116).add(a.z),v.mul(.284)));
    const ribs = float(1).sub(smoothstep(.022,.074,u));
    const diagonal = v.mul(11).sub(u.mul(1.81)).add(noise.g.mul(.104));
    const detail = float(1).sub(smoothstep(.21,.76,fwidth(diagonal)));
    const vein = float(1).sub(smoothstep(.025,.096,diagonal.fract().sub(.5).abs())).mul(detail);
    const tilt=vec3(flex.x.negate(),twist,flex.z.negate()).mul(tint.w.mul(2.6));
    const n:N = (normalWorld as N).add(varying(tilt)).normalize();
    const front = n.dot(vec3(-.52,.76,.396));
    const back = n.dot(vec3(.35,.86,-.373));
    const light = front.max(0).add(back.abs().mul(.57)).mul(.88).add(.116);
    const spec = n.dot(vec3(-.197,.641,.742)).max(0).pow(32).mul(.143).mul(noise.g.add(.26));
    const edge = smoothstep(.837,.997,u).mul(.192);
    // A wet leaf returns little and dull green. Held against the lamp it lets the yellow greens
    // through, and a red leaf glows. The normal always faces the lens, so the sign says which.
    const lamp = n.dot(vec3(-.27,.9,.34));
    const through = smoothstep(.1,-.22,lamp);
    const glow = mix(vec3(.8,.84,.98),vec3(1.62,1.38,.56),through);
    const pigment = tint.rgb.mul(glow).mul(noise.g.mul(.49).add(noise.r.mul(.33)).add(.576)).mul(u.mul(.18).add(.87));
    const fabric = mix(pigment,vec3(.487,.654,.151),ribs.mul(.275).add(vein.mul(.109)).add(edge)).add(spec);
    mat.colorNode = daylight(fabric,a.w,light,.351);
    if (night) {
      const pulse = smoothstep(.21,.92,wave(a.z.mul(19))).mul(.84).add(.04);
      const flare = ribs.mul(.47).add(vein.mul(.39)).add(edge.mul(3.1)).mul(v.add(.21)).mul(pulse).mul(1.76);
      mat.colorNode = (mat.colorNode as N).add(colonyLight(flare, mix(vec3(.087,1.58,.99),vec3(2.4,.12,.71),smoothstep(.17,.36,tint.r))));
    }
    const mesh = new Mesh(geo,mat);
    mesh.name='Epiphytes and stems';
    return mesh;
  }
}

// Attached to forks, leaving bare negative space between rosettes.
export function bank(bed:Bed) {
  const flora = new Herbarium();
  const groups = (habit: Habit, seed:number, clumps:Clump[]) =>
    clumps.forEach((c,i)=>flora.rosette(habit,seed+i,c));
  groups('trident',610,[
    [-4.83,-1.06,-.51,1.42,23],[-3.817,-.48,-.32,1.27,25],
    [-3.56,-.243,-.085,.88,15],[-2.592,.258,-.538,1.038,21],
    [-2.176,.32,-.633,.766,13],[-3.54,-.61,-1.002,1.776,23],
    [-1.833,-.52,-.241,1.103,21],[-1.534,-.38,-.106,.692,16],
    [-2.534,-.931,.166,.88,19],[-4.909,-.617,-.642,.709,16],
    [3.526,-.702,-.388,.71,17],[4.31,-.973,-.361,1.058,21],[4.713,-.621,-.642,.761,12],
  ]);
  groups('nana',680,[
    [-3.66,-.608,.36,.591,29],[-3.91,-.594,.47,.461,21],[-3.07,-.831,.291,.371,14],
    [-3.612,-1.08,.69,.42,19],[-2.217,-.776,.061,.29,15],[-2.55,-.913,.749,.391,20],[-2.82,-.941,.327,.37,20],[-3.48,-.864,.413,.41,14],[-3.229,-1.113,.82,.371,22],
    [-2.48,.396,-.33,.312,19],[-1.72,-.649,-.022,.318,14],[-1.88,-.78,.008,.319,18],
    [-1.407,-1.264,.592,.34,22],[-1.054,-1.379,.509,.391,14],[-1.566,-1.288,.651,.371,22],[-4.701,-1.013,.221,.419,21],
    [-4.458,-1.046,.177,.452,22],[-4.838,-1.26,.432,.333,20],
    [3.891,-.91,-.22,.29,17],[4.273,-.844,-.18,.393,21],[3.442,-1.219,-.11,.275,20],
    [4.612,-1.19,.351,.399,17],[4.27,-1.23,.321,.48,22],[4.643,-1.286,.561,.369,18],[3.133,-1.543,.113,.291,16],
  ]);
  groups('wendtii',707,[
    [-4.73,bed(-4.73,.89),.89,.817,21],[-4.98,bed(-4.98,.76),.76,.812,16],
    [-2.96,bed(-2.96,1.07),1.07,.735,15],[-2.63,bed(-2.63,1.21),1.21,.52,14],
    [4.078,bed(4.078,.761),.761,.726,19],[4.374,bed(4.374,.815),.815,.54,11],
  ]);
  flora.rotala(783,bed,-4.54,-1.764,3.37,1.21,93,false);
  flora.rotala(791,bed,-3.42,-1.69,3.25,.921,71,true);
  flora.rotala(839,bed,-2.4,-1.87,2.62,1.01,62,false);
  flora.rotala(901,bed,-1.515,-1.914,1.34,.87,56,false);
  flora.rotala(918,bed,4.617,-1.728,1.99,1.12,68,false);
  flora.rotala(926,bed,3.652,-1.72,1.67,.66,38,true);
  return flora.mesh();
}
