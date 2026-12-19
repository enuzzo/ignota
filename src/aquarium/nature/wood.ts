import { CatmullRomCurve3, DoubleSide, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, float, mix, normalWorld, normalize, smoothstep, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { unitAt } from '../../genome/hash';
import { daylight, grain } from './daylight';
import { Relief, Surface, PI, abs, cos, min, max, noise, sin, step, sqrt } from './field';

type Ring = [number,number,number,number];
type Limb = Ring[];

// A root mass, a long rising line, a broken counter-branch and its
// submerged return. All radii are local to a cross section, not a screen silhouette.
const crown: Limb[] = [
  [[-3.61,-2.06,-.45,.39],[-3.61,-1.14,-.45,.69],[-3.22,-.83,-.31,.617],[-2.98,-.17,-.61,.48],
   [-2.27,.251,-.71,.34],[-1.77,.31,-.54,.29],[-1.226,.69,-.49,.233],[-.21,1.02,-.45,.17],
   [.136,1.42,-.57,.112],[.823,1.69,-.73,.081],[1.051,1.868,-.78,.043],[1.54,2.047,-.79,.007]],
  [[-3.29,-.82,-.43,.394],[-3.69,-.254,-.236,.368],[-3.87,.211,-.283,.263],[-4.34,.571,-.557,.21],
   [-4.47,.796,-.621,.163],[-4.518,1.535,-.557,.126],[-4.41,1.96,-.545,.074],[-4.445,2.347,-.54,.009]],
  [[-3.18,-.413,-.44,.331],[-2.68,.31,-.633,.28],[-2.66,.966,-.81,.203],[-2.34,1.32,-.902,.104],
   [-2.297,1.706,-1.08,.078],[-1.962,2.062,-1.114,.018]],
  [[-3.512,-1.26,.05,.44],[-2.962,-.91,.102,.403],[-2.133,-.762,-.132,.238],[-1.61,-.413,-.215,.204],
   [-1.05,-.309,-.125,.135],[-.873,-.124,-.076,.104],[-.476,-.017,-.163,.049],[-.204,.19,-.301,.006]],
  [[-3.66,-.85,-.38,.341],[-4.26,-.725,-.466,.239],[-4.812,-.386,-.417,.148],[-5.276,-.373,-.708,.083],[-5.75,-.027,-.872,.016]],
  [[-1.326,.643,-.52,.167],[-.881,1.172,-.721,.095],[-.817,1.411,-.73,.053],[-.411,1.861,-.67,.018]],
  [[-2.543,.216,-.711,.139],[-2.262,.264,-.49,.183],[-1.442,.249,-.319,.186],[-.826,.553,-.232,.098],[-.391,.645,-.082,.061],
   [.296,.984,-.145,.038],[.669,.968,-.092,.015],[.872,1.019,-.108,.006]],
  [[-4.369,.672,-.546,.113],[-4.987,.875,-.573,.097],[-5.359,1.307,-.533,.063],[-5.511,1.673,-.397,.012]],
  [[-2.616,.969,-.82,.102],[-2.791,1.366,-.777,.067],[-2.633,1.948,-.827,.016]],
  [[-.107,1.152,-.521,.081],[.125,1.197,-.514,.067],[.671,1.446,-.47,.047],[1.083,1.457,-.49,.031],[1.373,1.626,-.51,.007]],
  [[4.76,-1.84,-.62,.39],[4.19,-1.026,-.52,.31],[3.857,-.878,-.533,.226],[3.656,-.474,-.375,.147],
   [3.29,-.217,-.552,.126],[3.085,-.121,-.622,.071],[2.89,.023,-.711,.043],[2.653,.236,-.913,.007]],
  [[4.166,-1.21,-.51,.23],[3.527,-1.031,-.349,.185],[2.997,-.928,-.52,.137],[2.612,-.917,-.63,.076],
   [2.13,-1.023,-.708,.063],[1.72,-.989,-.808,.009]],
  [[4.23,-1.12,-.62,.18],[4.657,-.574,-.763,.14],[4.712,-.276,-.89,.081],[5.137,.07,-1.116,.024]],
];

const feet: Limb[] = [
  [[-3.69,-.874,.099,.316],[-3.199,-1.096,.32,.297],[-3.012,-1.513,.828,.172],[-2.451,-1.692,1.119,.134],
   [-1.781,-1.741,1.141,.096],[-1.368,-2.071,1.298,.044],[-.848,-2.301,1.54,.044],[-.529,-2.519,1.684,.006]],
  [[-3.172,-1.077,.249,.331],[-2.44,-1.283,.48,.202],[-1.558,-1.266,.433,.154],[-1.243,-1.471,.72,.115],
   [-.667,-1.523,.631,.084],[-.344,-1.907,.638,.05],[.094,-1.973,.841,.044],[.454,-2.448,.99,.004]],
  [[-3.581,-.78,.051,.29],[-3.793,-1.32,.694,.239],[-4.272,-1.399,.942,.163],[-4.501,-1.921,1.393,.134],
   [-4.876,-2.061,1.793,.041],[-5.271,-2.504,2.03,.004]],
  [[-3.65,-.891,-.184,.291],[-4.35,-.997,-.158,.206],[-4.839,-1.388,.446,.132],[-5.391,-1.63,.795,.108],
    [-5.984,-2.134,.85,.028]],
  [[4.22,-1.124,-.31,.242],[3.907,-1.401,.051,.194],[3.228,-1.61,.157,.089],[2.987,-1.889,.29,.031],
   [2.53,-2.338,.491,.006]],
  [[4.318,-1.461,.119,.171],[4.481,-1.56,.44,.132],[4.091,-1.741,.823,.106],[3.861,-2.266,1.04,.013]],
  [[-1.828,-.507,-.251,.105],[-1.277,-.619,.049,.091],[-.921,-.817,.134,.048],[-.338,-.834,.174,.007]],
  [[-1.449,-1.292,.483,.062],[-1.091,-1.372,.121,.049],[-.421,-1.436,.048,.033],[-.15,-1.822,.064,.005]],
];

export function driftwood(relief:Relief) {
  const surface = new Surface();
  const tau = 2*PI;
  function limb(rings:Limb,id:number,twig=false) {
    const r = (k:number) => unitAt(617,id,k);
    const points = rings.map(([x,y,z])=>new Vector3(x,y,z));
    const curve = new CatmullRomCurve3(points,false,'centripetal');
    const length = curve.getLength();
    const steps = max(9,Math.round(length*(twig ? 22 : 38)));
    const sides = twig ? 7 : rings[0][3] > .22 ? 37 : 22;
    const frame = curve.computeFrenetFrames(steps,false);
    const phase = r(0)*31;
    const b = new Vector3();
    const tear = twig || id >= crown.length ? .004 : .019 + .049 * r(51);
    let radius = 0;
    const axis = new Vector3(), lateral = new Vector3();
    surface.grid(sides,steps,(s,t)=>{
      const j = Math.round(t*steps);
      if(s === 0) {
        const station = curve.getUtoTmapping(t,0)*(rings.length-1);
        const start = min(rings.length-2,Math.floor(station));
        const fraction = station-start;
        radius = rings[start][3] * (1-fraction) + rings[start+1][3]*fraction;
        radius = max(tear*(1+.27*noise(phase, t*19)), radius);
        curve.getPointAt(t,b);
        const ripple = noise(t*length*6,phase) * min(.014,radius*.25);
        b.addScaledVector(frame.normals[j], ripple);
        b.addScaledVector(frame.binormals[j], min(.024,radius*.29)*noise(phase,t*length*8));
      }
      const a = s*tau + 1.7*t + .74*sin(phase+t*5);
      const x = cos(a), y = sin(a);
      const strand = .087*sin(3*a + t*8.2) + .062*cos(6*a - t*6) + .037*sin(11*a + phase + t*11);
      const cleavage = abs(sin(2.5*a + cos(phase + t*7)))**.46;
      const warp = noise(phase+3*x+t,3*y+length*t*3.6);
      const broken = step(.89,1,t)*noise(phase+x*6,y*6);
      const open = .033*noise(13*x + phase,11*y+t*length*8);
      const size = radius * (1+strand+.102*warp+.39*(cleavage-.82)+open)*(1-step(.981,1,t))*(.015+.985*step(0,twig?.133:.083,t));
      axis.copy(frame.normals[j]).multiplyScalar(x).addScaledVector(frame.binormals[j],y*.87);
      lateral.copy(b).addScaledVector(axis,size).addScaledVector(frame.tangents[j],broken*(.015+tear*1.47));
      surface.position.push(lateral.x,lateral.y,lateral.z);
      surface.traits.push(s*2+phase, t*length*.37 + .12*id, max(.21,.58+strand+cleavage*.377+warp*.136),1);
    });
    // Short broken twigs fork away from the main grain. Fewer at the
    // base, where epiphytes attach to the oldest, thickest wood.
    if(twig || length<1.36) return;
    const branches = Math.ceil(length*.84);
    for(let i=0;i<branches;i++) {
      const K = (k:number)=>r(10+i*9+k);
      const t = .21 + (i + K(0)*.81)*.713/branches;
      const a = curve.getPointAt(t), tip = curve.getTangentAt(t);
      const f = curve.getUtoTmapping(t,0)*(rings.length-1), k = Math.floor(f);
      const size = min(.096,(rings[k][3]*(1-f+k)+rings[k+1][3]*(f-k))*(.26+.14*K(3)));
      if(size < .019 || (id < crown.length && K(7)<.34)) continue;
      const reach = (.39+.91*K(1))*min(1,sqrt(size*14));
      const down = id >= crown.length;
      const side = (K(2)<.57 ? 1:-1);
      const dir = new Vector3(-tip.y*side, tip.x*side, K(4)-.5).normalize();
      const fork:Limb=[];
      for(let j=0;j<=5;j++) {
        const u = j*.2;
        const pos = a.clone().addScaledVector(tip,u*reach*.69)
          .addScaledVector(dir,(u*.58+sin(3.9*u)*.166+noise(i+id,u*4)*.084)*reach);
        pos.y += (down?-.51:.24)*u*u*reach;
        if(abs(pos.x)>5.92 || pos.y>2.58 || pos.y < -2.53 || pos.z>1.93) break;
        fork.push([pos.x,pos.y,pos.z, size*(1-.93*u)]);
      }
      if (fork.length>2) limb(fork, 144+id*13+i,true);
    }
  }
  [...crown,...feet].forEach((branch,i)=>limb(branch,i));
  const geo=surface.geometry();
  relief.raster(geo);
  const attr:N=attribute('traits','vec4');
  // Long opened fibres follow the branch. Short end grain breaks
  // up the dark compression wood where the root has split.
  const burl = grain(attr.xy.mul(vec2(1,1.14)));
  const track = attr.x.add(burl.g.sub(.5).mul(.063)).add(burl.r.sub(.5).mul(.018));
  const strands = grain(vec2(track.mul(2),attr.y.mul(.86)));
  const hair = grain(vec2(track.mul(7),attr.y.mul(2.36)));
  const form = normalize((normalWorld as N).add(vec3(strands.a.sub(.5),hair.a.sub(.5),strands.b.sub(.5)).mul(.46)));
  const sky = form.dot(vec3(-.36,.804,.473)).max(0);
  const fibre = strands.g.mul(.52).add(strands.r.mul(.39)).add(hair.r.mul(.39)).add(burl.g.mul(.52));
  const varnish = smoothstep(.94,1.27,fibre).mul(.63);
  const heart = mix(vec3(.046,.015,.006),vec3(.193,.084,.037),varnish);
  const colour = mix(heart,vec3(.245,.19,.137),smoothstep(.031,.935,form.y).mul(.52).mul(burl.r.add(.5)));
  const sheen = form.dot(vec3(-.209,.566,.797)).max(0).pow(22).mul(.124).mul(strands.r);
  const mat = new MeshBasicNodeMaterial({side:DoubleSide});
  mat.colorNode=daylight(colour.mul(fibre.pow(3.17)).mul(attr.z.pow(2)).add(sheen), float(.89), sky);
  const mesh = new Mesh(geo,mat);
  mesh.name='Branch wood';
  return mesh;
}
