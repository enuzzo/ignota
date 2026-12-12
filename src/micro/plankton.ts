import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4,
  Mesh, MeshBasicNodeMaterial, MeshBasicMaterial, SphereGeometry, Vector3,
} from 'three/webgpu';
import { attribute, float, mix, mx_noise_float, mx_worley_noise_float, normalView, positionGeometry, vec3 } from 'three/tsl';
import type { Genome } from '../genome/genome';
import { microForm } from '../genome/collection';
import { unitAt } from '../genome/hash';
import type { N } from '../tsl';

const tau = Math.PI * 2;
const { sin, cos } = Math;

// A translucent cortex, a suspended core and an equatorial band of beating cilia.
// All three use the same material coordinates, even during a contraction.
export function plankton(g: Genome) {
  const kind = microForm(g);
  const p = g.plan;
  const root = new Group();
  const hues = [
    [0x169c96, 0xbffff0, 0xff9f42], [0x934675, 0xffc5ae, 0xffdf75],
    [0x3956b5, 0x9bd6ff, 0xfe6f4b], [0x758733, 0xe6fa90, 0x59e3c3],
    [0xb55626, 0xffd791, 0xe9a9fb],
  ];
  const [tissue, edge, yolk] = hues[Math.floor(g.palette.hue / 72)];
  const lobes = kind === 'lobe' ? 4 + Math.floor(5*p.count) : kind === 'corona' ? 10 + Math.floor(11*p.count) : 3;
  const stretch = kind === 'lance' ? .29 + .19*p.flare : .77 + .22*p.tall;
  const r = new Vector3();
  function surface(a: number, z: number, t: number, out: Vector3) {
    const u = Math.sqrt(Math.max(0,1-z*z));
    const fold = cos(lobes*a + .65*z + .21*sin(3*a));
    const drift = sin(3*a - 1.5*t + p.lean*6);
    let radius = .83 + .03*drift;
    if (kind === 'lobe') radius = .71 + (.21+.065*drift)*fold + .045*sin(2*a+t);
    if (kind === 'corona') radius += .067*fold + .08*sin(2.4*t+z*1.7);
    if (kind === 'lance') radius = 1.01 + .025*fold;
    const x = u*radius*cos(a);
    const bend = kind === 'lance' ? .19*sin(4*x-2.2*t)*(.25+x*x) : .02*drift*u;
    return out.set(x, bend+stretch*u*radius*sin(a)*(1+.23*x),
      z*(.19+.12*p.rise+.035*sin(2.2*t+4*x)) + .055*fold*u*u + .042*drift*u);
  }

  // The rest-space pigment field must not swim across the moving membrane.
  const cols = 192, rows = 48;
  const skin = new BufferGeometry();
  const coords = new Float32BufferAttribute(new Float32Array(3*cols*(rows+1)),3);
  const triangles: number[] = [];
  for (let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
    const a = j*cols+i, b = j*cols+(i+1)%cols;
    triangles.push(a,b,a+cols,b,b+cols,a+cols);
  }
  skin.setIndex(triangles);
  skin.setAttribute('position', coords);
  function pose(t: number) {
    for (let j=0;j<=rows;j++) {
      const z = sin(Math.PI*(j/rows-.5));
      for (let i=0;i<cols;i++) {
        surface(i*tau/cols,z,t,r);
        coords.setXYZ(j*cols+i,r.x,r.y,r.z);
      }
    }
    coords.needsUpdate = true;
    skin.computeVertexNormals();
  }
  pose(0);
  skin.setAttribute('rest',coords.clone());
  const cell = new MeshBasicNodeMaterial({transparent:true, depthWrite:false, toneMapped:false});
  const q = attribute('rest','vec3') as N;
  const noise = (scale:number):N => (mx_noise_float as N)(q.mul(scale));
  const rim = float(1).sub((normalView as N).z.abs()).pow(1.5);
  const bodies = (mx_worley_noise_float as N)(q.mul(17+24*p.ribs).add(noise(7).mul(.43)),1);
  const granules = float(1).sub(bodies.smoothstep(.12,.29));
  const fine = noise(204).mul(.22).add(noise(46).mul(.45)).add(1);
  const shade = noise(5).mul(.45).add(.6).mul(fine);
  cell.colorNode = mix(vec3(...new Color(tissue).toArray()),vec3(...new Color(edge).toArray()),rim.add(granules.mul(.51)))
    .mul(shade).add(rim.pow(3).mul(.52));
  cell.opacityNode = rim.mul(.67).add(granules.mul(.36)).add(shade.mul(.37)).add(.13);
  const mantle = new Mesh(skin,cell);
  mantle.renderOrder = 3;
  root.add(mantle);

  const vesicles = new MeshBasicNodeMaterial({toneMapped:false});
  const v = normalView as N;
  const mottling = (mx_noise_float as N)((positionGeometry as N).mul(9));
  vesicles.colorNode = vec3(...new Color(yolk).toArray()).mul(mottling.mul(.35).add(.48))
    .mul(v.z.abs().mul(.75).add(.29)).add(v.dot(vec3(-.54,.63,.55)).max(0).pow(16).mul(.72));
  const count = 56 + Math.floor(90*p.ribs);
  const core = new InstancedMesh(new SphereGeometry(1,16,10),vesicles,count);
  const m = new Matrix4();
  root.add(core);

  // Narrow tapered ribbons. Neighbours lag one another along the margin.
  const beatRate = .4 * (6 + 3*p.curve); // radians per second, independent of body drift
  const hairs = new BufferGeometry();
  const n = 180 + Math.floor(p.fringe*140), steps = 9;
  const points = new Float32BufferAttribute(new Float32Array(n*(steps+1)*6),3);
  const faces: number[] = [];
  for (let i=0;i<n;i++) for(let j=0;j<steps;j++) {
    const a = 2*(i*(steps+1)+j);
    faces.push(a,a+1,a+2,a+1,a+3,a+2);
  }
  hairs.setAttribute('position',points);
  hairs.setIndex(faces);
  const threads = new MeshBasicMaterial({color:edge,transparent:true,opacity:.58,side:DoubleSide,depthWrite:false,toneMapped:false});
  const fringe = new Mesh(hairs,threads);
  fringe.renderOrder = 2;
  root.add(fringe);
  const key = g.seeds[0];
  const centres = Array.from({length:count}, () => new Vector3());
  const sizes = centres.map((_,i) => .007+.029*unitAt(key,i,50)**3);
  function animate(seconds:number) {
    const t = seconds * .32;
    pose(t);
    root.rotation.z = .34*sin(.42*t) + (kind==='corona' ? .18*t : .52);
    root.rotation.x = .22*sin(.73*t);
    root.position.set(.059*sin(.8*t),.048*cos(.67*t),0);
    // Space the moving inclusions in 3D. The nucleus stays anchored while
    // neighbours yield along the line of centres, including during a bend.
    sizes[0] = .108+.018*sin(2.4*t);
    centres[0].set(0,kind === 'lance' ? -.0475*sin(2.2*t) : 0,.01);
    for (let i=1;i<count;i++) {
      const a = tau*unitAt(key,i,52) + .19*t + .1*sin(t+i);
      surface(a,0,t,r);
      const d = .27+.54*unitAt(key,i,51);
      const bend = kind==='lance' ? .19*d*(.25+r.x*r.x)*sin(4*r.x-2.2*t) : 0;
      const x = r.x*d;
      const local = kind==='lance' ? .19*(.25+x*x)*sin(4*x-2.2*t) : 0;
      centres[i].set(x,r.y*d-bend+local,r.z*d+.045*sin(t+i));
    }
    for (let pass=0;pass<3;pass++) for (let i=1;i<count;i++) {
      const here = centres[i];
      for (let j=0;j<i;j++) {
        const there = centres[j], min = sizes[i]+sizes[j]+.006;
        const sq = here.distanceToSquared(there);
        if (sq>=min*min) continue;
        r.subVectors(here,there).multiplyScalar((min/Math.sqrt(sq)-1)*(j ? .5 : 1));
        here.add(r);
        if (j) there.sub(r);
      }
    }
    for (let i=0;i<count;i++) {
      const size = sizes[i];
      core.setMatrixAt(i,m.makeScale(size,size*(i ? .86 : .72),size*.82).setPosition(centres[i]));
    }
    core.instanceMatrix.needsUpdate = true;
    for(let i=0;i<n;i++) {
      const a = tau*i/n, x = cos(a), y = sin(a);
      surface(a,0,t,r);
      const phase = seconds*beatRate-a*(kind==='lance'?5:9);
      const length = (.085+.125*p.reach)*(.48+.52*unitAt(key,i,62))*(1+.3*cos(lobes*a));
      let px=r.x-.008*x, py=r.y-.008*y, pz=r.z;
      for(let j=0;j<=steps;j++) {
        const u=j/steps, w=.0034*(1-.91*u);
        const index=2*(i*(steps+1)+j);
        points.setXYZ(index,px-y*w,py+x*w,pz);
        points.setXYZ(index+1,px+y*w,py-x*w,pz);
        const angle=a+.54*sin(phase-1.85*u)+.29*u, ds=length/steps;
        px+=cos(angle)*ds; py+=sin(angle)*ds; pz+=.45*cos(phase-2*u)*ds;
      }
    }
    points.needsUpdate = true;
  }
  animate(0);
  return { root, animate, dispose() {
    for(const mesh of [mantle,core,fringe]) {mesh.geometry.dispose();mesh.material.dispose();}
    core.dispose();
  }};
}
