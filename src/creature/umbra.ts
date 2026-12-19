import { Vector3, BufferAttribute, DynamicDrawUsage, type BufferGeometry } from 'three/webgpu';
import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { jet, jetTime } from '../motion/jet';
import { Body, newSample, smooth, type Part } from './parts';
import type { Plan, Ring } from './plans';

const tau = 2 * Math.PI;
const across = new Vector3(.89, .456, 0).normalize();
const axis = new Vector3(across.y, -across.x, 0);
export const umbraForward = axis.clone().negate();
const rows = 104, sides = 96, armRows = 54, armSides = 32;
const bell = (x: number) => Math.exp(-x * x);
const orbit = .39;
const lengthOf = (g: Genome) => 3.5 + g.plan.size;
const radiusOf = (g: Genome) => lengthOf(g) * (.112 + .018 * g.plan.flare);

// A single closed section per station, even at the widest part of the skirt.
// The upper and lower skins converge into thin lateral margins. All stations
// are perpendicular to the same axis, so the skirt cannot double back.
export function umbra(g: Genome, pk: number): Plan {
  const L = lengthOf(g), R = radiusOf(g);
  const centre = (u: number) => axis.clone().multiplyScalar(L * (.76 * u - .66))
    .addScaledVector(across, R * (.29 * Math.sin(u * 3.5) - .12 - .36 * (1-u)**3));
  const mantle = (u: number, a: number) => {
    const p = centre(u), x = Math.cos(a), z = Math.sin(a);
    const envelope = Math.pow(Math.sin(Math.PI * Math.min(1,u / .775)), 1.32);
    const fin = envelope * (2.05 + .42 * g.plan.skirt) * (1 + .13 * Math.sin(22*u + x) + .038 * Math.sin(34*u - x));
    const core = .77 + .165 * bell((u - .46) / .24) + .28 * bell((u - .84) / .115);
    const d = Math.hypot((u - .823) / .046, (Math.atan2(z, Math.abs(x)) - orbit) / .246);
    const brow = smooth(.771,.802,u) * (1-smooth(.91,.98,u)) * (.182 * bell(d / 1.9) + .084 * bell((d - 1.1) / .42) - .156 * bell(d));
    const tail = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, u / .415)) ** 2));
    const width = core * tail + fin;
    const skin = (.86 * tail + .12 * bell((u - .825) / .13)) *
      (.053 + .947 * bell(x * fin * .92));
    // Measure the spindle in body radii so widening a fin cannot flatten
    // the dorsal ridge. The shoulders taper into the same thin margin.
    const body = smooth(0,.22,u) * (1-smooth(.58,.77,u));
    const span = x * width / (.76 + .33 * bell((u-.42)/.26));
    // A deep section on both sides of the fin plane. Round the crown
    // gently, then turn more steeply into the thin lateral lamina.
    const girth = .92 + .88 * bell((u-.435)/.244);
    const spindle = .052 + (girth-.052) * bell(span * Math.sqrt(.58 + .49 * span * span));
    const depth = skin + body * (spindle - skin);
    p.addScaledVector(across, R * (width + brow) * x);
    // Return to a circular mouth before dividing into six sectors.
    const radialDepth = depth + (width - depth) * smooth(.89, 1, u);
    p.z = R * ((radialDepth + brow) * z - .09 * fin * x * x);
    return p;
  };
  const parts: Part[] = [];
  const origin = centre(1);
  const root = (a: number) => mantle(1, a).sub(origin);
  function loft(point: (u: number, a: number) => Vector3, spine: (u: number) => Vector3,
    n: number, m: number, radius: (u: number, a: number) => number): Part {
    return {
      role: 'body', rows: n, sides: m, bound: {x:0,y:0,z:0,r:L},
      // No scattered coat, only two explicitly placed eyes. A conservative
      // distance avoids treating a broad thin skirt as a solid cylinder.
      sd(x,y,z) {
        const from = point(0,0).dot(axis), to = point(1,0).dot(axis);
        const depth = x*axis.x + y*axis.y;
        if (depth <= from || depth >= to) return Math.max(from-depth,depth-to);
        const u = (depth-from)/(to-from), c = spine(u);
        const lateral = (x-c.x)*across.x+(y-c.y)*across.y;
        return Math.hypot(lateral,z-c.z)-radius(u,Math.atan2(z-c.z,lateral));
      },
      sample(u,a,s) {
        const p = point(u,a), c = spine(u), v = Math.max(.001,Math.min(.999,u));
        const tangent = point(v+.001,a).sub(point(v-.001,a)).multiplyScalar(500);
        const side = point(v,a+.001).sub(point(v,a-.001)).multiplyScalar(500);
        s.lu = tangent.length(); s.la = side.length();
        tangent.normalize(); side.normalize();
        const normal = side.clone().cross(tangent).normalize();
        s.px=p.x; s.py=p.y; s.pz=p.z; s.cx=c.x; s.cy=c.y; s.cz=c.z;
        s.nx=normal.x; s.ny=normal.y; s.nz=normal.z;
        s.tx=tangent.x; s.ty=tangent.y; s.tz=tangent.z;
        s.ax=side.x; s.ay=side.y; s.az=side.z;
        s.f=1; s.k=0; s.r=radius(u,a);
        return s;
      },
    };
  }
  const hood = loft(mantle, centre, rows, sides, (_u,a) => root(a).length());
  parts.push(hood);
  for (let k=0; k<6; k++) {
    const bearing = tau * (k + .5) / 6;
    const radial = across.clone().multiplyScalar(Math.cos(bearing));
    radial.z = Math.sin(bearing);
    const side = axis.clone().cross(radial);
    const long = k===1 || k===2;
    const len = L * ((long ? .47 : .21) + .098 * unitAt(pk,k,601));
    const rim = Array.from({length:33}, (_,j) => j<=16 ? root(tau*(16*k+j)/sides)
      : root(tau*(j<=24 ? k+1 : k)/6).multiplyScalar(Math.abs(j-24)/8));
    const longitude = (a: number) => (k*tau + 2*Math.min(a,tau-a))/6;
    const spine = (t: number) => origin.clone().addScaledVector(axis,len*t)
      .addScaledVector(radial,R*(.54+.24*t)).addScaledVector(across,-L*1.12*(t*len/L)**2);
    const point = (t: number, a: number) => {
      const j = ((a+tau)%tau)*32/tau, i = Math.min(31, Math.floor(j));
      const q = rim[i].clone().lerp(rim[i+1],j-i).addScaledVector(radial,-.54*R);
      const taper = R * (1-t)**(long ? .97 : .66);
      const oval = radial.clone().multiplyScalar(.285*taper*Math.sin(a))
        .addScaledVector(side,-.286*taper*Math.cos(a));
      return spine(t).add(q.lerp(oval,smooth(0,.29,t)));
    };
    const arm = loft(point, t => origin.clone().lerp(spine(t),smooth(0,.26,t)),armRows,armSides,
      (t,a) => R*.3*(1-t)*smooth(0,.27,t)+root(longitude(a)).length()*(1-smooth(0,.27,t)));
    arm.longitude = longitude;
    const sample = arm.sample;
    arm.sample = (t,a,s) => {
      sample(t,a,s);
      if (t < .09 && a<=Math.PI) {
        const h = hood.sample(1,longitude(a),newSample()), f = smooth(0,.09,t);
        s.nx=h.nx+(s.nx-h.nx)*f; s.ny=h.ny+(s.ny-h.ny)*f; s.nz=h.nz+(s.nz-h.nz)*f;
      }
      return s;
    };
    parts.push(arm);
  }
  const rings: Ring[] = [orbit,Math.PI-orbit].map(phase => ({
    part:0, u:.823, phase, count:1, kind:'bead', slot:1, tone:4,
    width:.32*R, length:.32*R, ragged:0,
    axis:(s,v)=>{v[0]=s.nx; v[1]=s.ny; v[2]=s.nz;},
  }));
  return {
    kind:'drifter', mode:'drift', body:new Body(parts,{origin:centre(0),dir:axis,length:L*1.22}),
    zones:[{kind:null,slot:0,carpet:false}], zoneAt: (_s,_u,_a,out)=>{out[0]=1;},
    rings, frills:[], budget:200, room:false, family:'umbra', oddity:'true', clear:.58, abyss:true, livery:'glass',
  };
}

// Time in seconds. The same phase drives the fin wave and the body's recoil.
export const umbraPhase = (time: number) => time * .83 + .17 * Math.sin(.38 * time);

export function animateUmbra(mesh: BufferGeometry, genome: Genome) {
  const pos = mesh.getAttribute('position') as BufferAttribute;
  const normal = mesh.getAttribute('normal') as BufferAttribute;
  const rest = pos.clone();
  mesh.setAttribute('rest',rest);
  pos.setUsage(DynamicDrawUsage);
  normal.setUsage(DynamicDrawUsage);
  const R = radiusOf(genome);
  const profile = new Float32Array(pos.count * 3);
  const tip = (rows+1)*(sides+1);
  const block = (armRows+1)*(armSides+1);
  const initial = normal.array.slice();
  for (let i=0;i<pos.count;i++) {
    const arm = i>=tip;
    const u = arm ? Math.floor(((i-tip)%block)/(armSides+1))/armRows : Math.floor(i/(sides+1))/rows;
    const side = Math.cos(tau*(i%(sides+1))/sides);
    const fin = Math.sin(Math.PI*Math.min(1,u/.775))**.76;
    profile[3*i] = arm ? 1 : u;
    profile[3*i+1] = arm ? 0 : side * Math.abs(side) * fin;
    profile[3*i+2] = arm ? u : 0;
  }
  mesh.setAttribute('region',new BufferAttribute(profile,3));
  const p=pos.array, n=normal.array, base=rest.array;
  // Central differences in the posed grid, including the periodic seam.
  // Preserve the shared rim normal where each arm divides from the head.
  function normals(start:number, height:number, width:number) {
    const stride=width+1;
    for(let i=1;i<height;i++) {
      if(start===0 && i>rows*.79) break;
      for(let j=0;j<=width;j++) {
        const v=3*(start+i*stride+j);
        const a=v+(j===width?1-width:1)*3, b=v+(j===0?width-1:-1)*3;
        const c=v+stride*3,d=v-stride*3;
        const x=p[a]-p[b], y=p[a+1]-p[b+1], z=p[a+2]-p[b+2];
        const h=p[c]-p[d], k=p[c+1]-p[d+1], l=p[c+2]-p[d+2];
        const nx=y*l-z*k, ny=z*h-x*l, nz=x*k-y*h;
        const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-24);
        const f=start!==0 && j<=width/2 ? smooth(0,5,i) : 1;
        n[v]=f*nx*inv+(1-f)*initial[v];
        n[v+1]=f*ny*inv+(1-f)*initial[v+1];
        n[v+2]=f*nz*inv+(1-f)*initial[v+2];
      }
    }
  }
  const lateral = Float32Array.from({length:sides+1}, (_,j) =>
    smooth(.23,.95,Math.abs(Math.cos(tau*j/sides))));
  // The rhythmic, small swimming wave rides on a slower roll of the whole
  // skirt. Use the same clock across a fin so a changing rate cannot shear
  // it. A positive turn brings the +across margin inside the aquarium turn.
  const finHz=.84+.52*genome.move.rate;
  return (time:number, yawRate=0) => {
    const phase=umbraPhase(time);
    const clock=jetTime(time, genome.move);
    const turn=Math.tanh(yawRate*.72);
    const finPhase=tau*(finHz*time+.079*Math.sin(.58*time+genome.plan.lean*tau));
    for(let i=0;i<rows*.78;i++) {
      const u=i/rows, wave=phase+u*13.2;
      const flex=R*(1-smooth(.48,.77,u));
      const stiffness=.9*smooth(.02,.24,u);
      const bend=flex*(.21+.52*(1-u)**3)*Math.sin(wave-.8);
      const heave=-flex*.36*Math.sin(wave-.54);
      const ripple=finPhase-tau*u/(.775*1.22);
      const left=.74*Math.sin(wave-.34)*.98+.26*Math.sin(ripple+.42*turn)*(1+.17*turn);
      const right=.74*Math.sin(wave+.34)+.26*Math.sin(ripple-.42*turn)*(1-.17*turn);
      // The paired margins unfurl just before ejection and fold against the
      // spindle as the mantle closes. Keep the keel and the eye sockets fixed.
      const t=clock-.16*u, stroke=jet(t);
      const close=(.164*stroke.squeeze-.042*stroke.intake)
        * smooth(.01,.19,u)*(1-smooth(.53,.77,u));
      const flutter=1-.53*stroke.coast;
      const first=3*i*(sides+1), opposite=first+3*sides/2;
      const mx=(base[first]+base[opposite])*.5, my=(base[first+1]+base[opposite+1])*.5;
      for(let j=0;j<=sides;j++) {
        const v=3*(i*(sides+1)+j), weight=profile[v+1];
        const breadth=(base[v]-mx)*across.x+(base[v+1]-my)*across.y;
        const carry = 1 - stiffness * (1 - lateral[j]);
        const fold=carry*(bend+R*.33*weight*Math.cos(wave+weight*.41)*flutter)-close*breadth;
        p[v]=base[v]+across.x*fold;
        p[v+1]=base[v+1]+across.y*fold;
        p[v+2]=base[v+2]+carry*(heave+R*1.22*weight*weight*(weight<0?left:right)*flutter);
      }
    }
    normals(0,rows,sides);
    for(let k=0;k<6;k++) {
      const a=tau*(k+.5)/6, ca=Math.cos(a), sa=Math.sin(a);
      const start=tip+block*k;
      const inside=Math.max(0,ca*turn);
      for(let i=1;i<=armRows;i++) {
        const t=i/armRows, sweep=time*(.68+.041*k)+2.4*k-3.4*t;
        // A shared downstream bend plus a radial reach. Each arm stays on
        // its own side of both sector planes, even at maximum lateral probe.
        // Drag gathers the bundle from the base out. The two long feelers
        // trail through the glide and resume probing after the shorter arms.
        const late=clock-t*(k===1 || k===2 ? .61 : .36);
        const drag=jet(late);
        const loosen=(1-.87*drag.coast)*(1-.55*inside);
        const reach=R*t*t*((.66+.72*Math.sin(sweep))*loosen+.14*drag.intake+.14*jet(late-.99).drive);
        const feel=R*t*t*.29*Math.sin(sweep*1.35+.8)*loosen;
        const x=ca*reach-sa*feel, z=sa*reach+ca*feel;
        for(let j=0;j<=armSides;j++) {
          const v=3*(start+i*(armSides+1)+j);
          p[v]=base[v]+across.x*x;
          p[v+1]=base[v+1]+across.y*x;
          p[v+2]=base[v+2]+z;
        }
      }
      normals(start,armRows,armSides);
    }
    pos.needsUpdate=true;
    normal.needsUpdate=true;
  };
}
