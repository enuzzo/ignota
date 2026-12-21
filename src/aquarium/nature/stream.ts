import type { Species } from '../species';
import { Group, Vector3, Sphere, Frustum, Matrix4, type Camera } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import type { Tier } from '../../render/pacer';
import type { Tetra } from '../anatomy';
import { SwimClock } from '../fishMotion';
import { night } from './nocturne';
import { species } from '../school';
import type { Pilot } from '../pilot';
import type { Bed } from './stone';
import { abs, cos, exp, floor, min, max, sin, sqrt, PI, step } from './field';

const capacity = 300, perPod = 44;
const { tanh, atan2, sign } = Math;
const limit = (x:number,k:number) => min(k,max(-k,x));
const positive = (x:number) => max(0,x);
const tau = 2*PI;

function member(seed: number, id: number, strain: ReturnType<typeof species>, kind: Tetra, rank:number, swarm:number, specimen?:Species) {
  const r = (j:number) => unitAt(seed + 524,id,j);
  const size = night ? {ember:.35,cardinal:.48,rummy:.57} : {ember:.271,cardinal:.361,rummy:.412};
  const length = (specimen?.size ?? size[kind]) * (.8 + .31*r(0));
  const group = new Group();
  group.rotation.order = 'YZX';
  group.scale.setScalar(length);
  group.visible = false;
  return {
    group, genome:strain.genome, specimen, kind, length, rank, swarm, id,
    velocity:new Vector3(), desire:new Vector3(), pressure:new Vector3(), slip:new Vector3(),
    phase:r(2)*tau, elapsed:r(3)*.59, kick:0, interval:.65, intensity:.81, drive:.3, fin:r(7)*tau,
    clock:new SwimClock(r(6)*tau),
    tempo:(.93+.14*r(4))*(specimen?.tempo ?? (kind==='ember'?1.1:kind==='cardinal'?.94:.81))*(night?.83:1),
    cruise:.5, axial:.4, dart:0, bank:0, rise:0, rate:0, command:0, scull:.5, yaw:0, pitch:0, bend:0, curl:0, roll:0,
    first:-1, second:-1, watch:-1, score:0, runnerUp:0,
    pace:(.82 + .38*r(8)) * (specimen?.cruise ?? (kind==='rummy'?.94:kind==='ember'?.87:1)), sociable:.53+.47*r(9), latency:.035 + .23*r(10),
    lateral:r(11)-.5, vertical:r(12)-.5,
    depth:.72*r(0)+.28*r(13), hue:r(14), reflectance:r(15), iris:r(16),
  };
}

function shoal(seed:number,slot:number){
  const i = slot % 7;
  return {
    centre:new Vector3([.97,-2.49,2.97,-.6,.19,3.11,-3.48][i], [.46,-.51,1.56,1.75,-.86,-.18,.89][i], [1.16,1.49,-.13,1.49,1.19,1.44,1.2][i]),
    count:0, bearing:i%2 ? -1 : 1,
    turn:-10, width:1, depth:1.26, lift:0, energy:1,
    leading:-6, direction:1, phase:slot ? unitAt(seed,611,slot)*tau : .49,
    depthLane:[1.13,.46,-1.23,1.22,.62,1.52,-.76][i],
    level:[.11,-.526,.99,1.05,-.76,-.36,.64][i],
    rest:0, event:0, pauseAt:6.35+12.1*unitAt(seed,614,slot), resumeAt:0, field:seed+137*slot,
  };
}

type Member = ReturnType<typeof member>;
type Pod = ReturnType<typeof shoal>;

// The only shared state of a school is what its members just did. No
// path, prescribed pose or permanent leader. A fish at the glass starts
// a reversal. Rear ranks commit later than the front.
function intention(s: Pod, time:number, dt:number) {
  if (!s.count) return;
  s.centre.multiplyScalar(1/s.count);
  s.width = .59 + .176 * sqrt(s.count);
  if (s.leading > 4.87 && time - s.turn > 3.1) {
    s.turn = time;
    s.bearing *= -1;
    s.direction = s.centre.z > 1.32 ? -1 : 1;
  }
  const q = s.phase;
  s.depth = s.depthLane + .487*sin(q + time*.361) + .256*sin(2.6*q + .218*time);
  s.lift = s.level + .74*sin(q + time*.29) + .318*sin(1.96*q + time*.156) + .17*sin(time*.711 + q);
  if(time>s.pauseAt && time-s.turn>2.4 && s.leading<4.14) {
    ++s.event;
    s.resumeAt=time+1.26+2.08*unitAt(s.field,65,s.event);
    s.pauseAt=s.resumeAt+7.4+14.38*unitAt(s.field,66,s.event);
  }
  s.rest+=(Number(time<s.resumeAt)-s.rest)*(1-exp(-dt*3.67));
  const rest = step(.39,.83,sin(time*.761 + q)*.69 + .47*sin(time*1.158 + 1.43*q));
  const target = (.58 - .296 * rest + .105*cos(time*.882 + q))*(1-.89*s.rest);
  s.energy += (target - s.energy)*(1-exp(-dt*3));
}

// Rank candidates by angular area, bearing and persistence of attention.
// A fish can respond to a close follower, but it mostly watches ahead.
function notice(f: Member, other: Member, x:number,y:number,z:number,d:number) {
  if (other.rank !== f.rank || d > f.length*5.2) return;
  const gaze = (x*f.velocity.x+y*f.velocity.y+z*f.velocity.z) / (d*f.cruise + .0001);
  if (gaze < -.969) return;
  const aspect = abs(x*other.velocity.x+y*other.velocity.y+z*other.velocity.z)/(d*other.cruise+.0001);
  const weight = (1-.55*aspect) * (1+.66*gaze) * (other.id===f.watch?1.32:1) * (f.swarm===other.swarm?1.54:.8);
  const score = weight * other.length**2/(d*d + .047);
  if (score > f.score) {
    f.runnerUp = f.score;
    f.second = f.first;
    f.score = score;
    f.first = other.id;
  } else if (score > f.runnerUp) {
    f.runnerUp = score;
    f.second = other.id;
  }
}

function touch(f:Member, other:Member) {
  const p = f.group.position, q = other.group.position;
  let x = p.x-q.x, y = p.y-q.y, z = p.z-q.z;
  const d2 = x*x+y*y+z*z;
  if (d2 > 4) return;
  const d = sqrt(d2);
  // Pectorals can push sideways without turning the whole fish. Keep
  // this near-contact response separate from the steering command.
  const space=.65*max(f.length,other.length);
  if(d<space) {
    const impulse=(11+13*step(.95,.76,d/space))*(space-d)/(d+.001);
    f.slip.x+=x*impulse; f.slip.y+=y*impulse; f.slip.z+=z*impulse;
    other.slip.x-=x*impulse; other.slip.y-=y*impulse; other.slip.z-=z*impulse;
  }
  notice(f,other,-x,-y,-z,d);
  notice(other,f,x,y,z,d);
  const reach = .621*(f.length+other.length);
  if (d > reach+.42) return;
  // Closest approach over the next fraction of a kick. A narrow lateral
  // turning radius allows adjacent fish to swim shoulder to shoulder.
  const vx = f.velocity.x - other.velocity.x, vy = f.velocity.y - other.velocity.y, vz = f.velocity.z - other.velocity.z;
  const lead = min(.27,positive(-(x*vx+y*vy+z*vz)/(vx*vx+vy*vy+vz*vz+.00001)));
  const predicted = .81*lead;
  x += vx*predicted; y += vy*predicted; z += vz*predicted;
  const axial = abs(x*f.velocity.x+y*f.velocity.y+z*f.velocity.z) / (f.cruise*d+.0001);
  const gap = sqrt(x*x + y*y*1.33 + z*z);
  const radius = reach*(.886+.314*min(1,axial));
  if (gap >= radius) return;
  const force = (4.1 + 6.8*step(.837,.36,gap/radius))*(radius-gap)/(.007+gap);
  f.pressure.x += x*force; f.pressure.y += y*force; f.pressure.z += z*force;
  other.pressure.x -= x*force; other.pressure.y -= y*force; other.pressure.z -= z*force;
}

// Heading, separation and speed are coupled. A lagging animal makes a
// stronger burst and the response to a bend travels from front to rear.
const delta = new Vector3();
function respond(f: Member, n: Member, weight: number) {
  delta.subVectors(n.group.position,f.group.position);
  const gap = delta.length() + .001;
  const ahead = delta.dot(f.velocity) / (f.cruise * gap + .001);
  const strength = weight * (.89+.39*ahead);
  const align = strength * (.24+.36*positive(ahead));
  const pull = strength * .253 * tanh((gap-.78*(f.length+n.length))*3.75);
  f.desire.addScaledVector(delta,pull/gap).addScaledVector(n.velocity,align).addScaledVector(f.velocity,-align);
}

function swim(f: Member,s: Pod,bed:Bed, time:number, dt:number,seed:number) {
  const p = f.group.position, v = f.velocity, wish = f.desire;
  f.elapsed+=dt;
  if(f.elapsed>=f.interval) {
    f.elapsed-=f.interval;
    ++f.kick;
    f.watch=f.first;
    const draw=(j:number)=>unitAt(seed+f.id,f.kick,j);
    const demand=.6*f.axial+.4*f.desire.length()/f.length;
    f.dart=draw(35)<(f.kind==='ember'?.13:.072) ? 1 : 0;
    // A bout changes the swimming effort, never the phase of the tail.
    f.interval=(.56+.48*draw(33)+.31*s.rest)/f.tempo;
    f.intensity=(.72+.28*draw(34))*(.12+.88*step(.05,.92,demand));
    f.bank=(2*draw(36)-1)*(.086+.43*f.dart);
    f.rise=(2*draw(37)-1)*(.057+.24*f.dart);
  }
  const envelope=sin(PI*min(1,f.elapsed/f.interval));
  const thrust=envelope*envelope*f.intensity;
  const trail = (p.x-s.centre.x)*s.bearing;
  const wait = f.latency + .214*max(0, s.width + trail);
  const turn = step(0,.71,time-s.turn-wait);
  const drive = s.bearing*(2*turn-1);
  const bank = sin(PI*turn);
  const pace = s.energy * f.pace * (1+.24*f.dart*thrust) - .043*trail + .082*sin(.96*time + 3*f.phase);
  const gather = (.021+.176*step(.68,1.57,abs(trail)/s.width))*f.sociable;
  const dx = (s.centre.x-p.x)*gather;
  const breeze = sin(time*1.873 + f.phase);
  const browse = s.rest*(1-f.sociable*.64);
  const dz = (s.depth - p.z + f.lateral*(.73+.67*browse))*.486 + (s.centre.z-p.z)*.131;
  const dy = (s.lift - p.y + f.vertical*(.62+.514*browse))*.377 + (s.centre.y-p.y)*.204 - .087*trail*cos(s.phase+time*.54)
    - browse*(.28+.377*sin(f.phase+time*1.553));
  wish.set(drive*pace+dx,dy+.113*breeze+thrust*f.rise-.32*v.y, dz + thrust*f.bank + .127*cos(time*1.37+f.phase) + .71*s.direction*bank);
  // The coast retains some of the last velocity. Course changes favour a kick.
  f.drive += (min(1,1.12*thrust+.34*bank)-f.drive)*(1-exp(-dt*6.8));
  const nose = p.z + .52*v.z;
  const ahead = p.x + .52*v.x;
  const clearance = bed(ahead,nose) + .34 - p.y;
  if (clearance > 0) {
    wish.z += min(1.16,.84*clearance);
    wish.y += min(.81,.73*clearance);
  }
  wish.z += positive(-1.82-nose)*2.89 - positive(nose-2.06)*3.9;
  wish.y += positive(-1.38-p.y-.28*v.y)*3.6 - positive(p.y+.34*v.y-2.16)*3.4;
  wish.x -= sign(p.x)*positive(abs(ahead)-5.18)*4.2;
  const model=f.specimen;
  if (model) {
    const pulse=sin(time*.97+f.phase);
    const surface=model.zone==='surface';
    const search=model.zone==='bottom'||model.zone==='graze';
    if (surface) {
      // Keep the straight dorsal contour just below the meniscus.
      wish.y=2.3*(2.235+.064*breeze+.076*f.vertical-p.y)-.46*v.y;
      wish.x*=.77+.32*thrust;
    } else if(search) {
      const floor=max(bed(p.x,p.z),bed(ahead,nose));
      const lift=model.id==='cory' ? 1.08*step(-.12,.83,sin(.55*time+s.phase)) : 0;
      const reach=f.length*(model.zone==='graze'?.119:.2);
      const target=min(1.6,floor+reach+.055+.037*pulse+lift);
      wish.y=limit(2.63*(target-p.y)-.42*v.y,1.02);
      wish.x*=.28+.63*thrust+.31*lift;
      wish.z+=positive(1.27-p.z)*1.61;
    } else if(model.zone==='hover') {
      wish.multiplyScalar(.32+.52*thrust+.19*(1+pulse));
      wish.y+=.056*sin(f.phase+time*1.37);
    }
  }
}

function integrate(f: Member, dt:number, pilot?:Pilot){
  const p = f.group.position, v = f.velocity;
  const effort = .86*f.drive+.31;
  if(pilot?.controls(f.group)) {
    f.cruise = pilot.speed;
    v.copy(pilot.velocity);
    f.yaw=pilot.yaw; f.roll=pilot.roll; f.pitch=pilot.pitch; f.rate=pilot.rate; f.command=f.rate;
    f.bend = -tanh(pilot.rate*.37);
    f.curl += (f.bend-f.curl)*(1-exp(-dt*13));
    f.drive = min(1,.053 + pilot.speed*.86);
  } else {
    // The head aims into the turn before momentum catches up. Resolve
    // the horizontal command into thrust and limited lateral sculling.
    const wish=f.desire;
    const speed=sqrt(wish.x*wish.x+wish.z*wish.z);
    const error=atan2(-wish.z,wish.x)-f.yaw;
    const turn=atan2(sin(error),cos(error));
    const gain=step(.065,.31,speed);
    // A brief change in neighbour ranking must not whip the nose
    // through a new heading. Dampen the angular command before banking.
    const rate=limit(turn*4.4*gain,min(4.5,(3.4+.82*effort)*f.pace));
    f.command+=(rate-f.command)*(1-exp(-dt*11));
    f.rate+=(f.command-f.rate)*(1-exp(-dt*9));
    f.yaw+=dt*f.rate;
    const response=1-exp(-dt*19);
    f.bend+=(-tanh(.26*f.command)-f.bend)*response;
    f.curl+=(f.bend-f.curl)*(1-exp(-dt*7.8));
    const c=cos(f.yaw), h=sin(f.yaw);
    // Integrate drag throughout the glide. The fast tail sweeps pay
    // back the lost speed. At low speed, paired fins can hold station.
    const target=positive(c*wish.x-h*wish.z);
    const forward=positive(c*v.x-h*v.z);
    const water=step(.12,.57,f.axial);
    const activation=(.3+.7*f.drive)*water;
    const braking=step(.03,.42,forward-target);
    const thrust=forward*exp(-dt*(1.28*water+3.1*braking))+
      (target*(1.06+.2*water)-forward)*(1-exp(-dt*(8*(1-water)+14*activation+6*braking)));
    const side=(h*wish.x+c*wish.z)*(.19+.62*(1-gain));
    const lateral=h*v.x+c*v.z;
    const slip=lateral+(side-lateral)*(1-exp(-dt*(11+5*abs(f.bend))));
    v.x=c*thrust+h*slip;
    v.z=-h*thrust+c*slip;
    v.y+=(wish.y-v.y)*(1-exp(-dt*6.6));
    f.cruise=v.length();
    p.addScaledVector(v,dt).addScaledVector(f.slip,dt);
    p.x=limit(p.x,5.7); p.y=limit(p.y,2.35); p.z=limit(p.z,2.26);
    f.pitch+=(.48*tanh(v.y*3.1)-f.pitch)*(1-exp(-dt*6));
    f.roll+=(.38*f.bend-f.roll)*(1-exp(-dt*7));
    f.group.rotation.set(f.roll,f.yaw,f.pitch);
  }
  f.axial+=(f.cruise/f.length-f.axial)*(1-exp(-dt*7.8));
  f.clock.advance(dt,f.axial,f.drive,abs(f.bend),f.tempo);
  const brake=positive(f.cruise-f.desire.length());
  const opening=min(1,.22+.55*(1-f.drive)+.15*(1-step(.37,1.28,f.axial))+.51*abs(f.bend)+.8*brake);
  f.scull+=(opening-f.scull)*(1-exp(-dt*10));
  const row=f.specimen?.rowing ?? 1;
  f.fin+=dt*((8.7+3.7*f.pace)*row+4.6*abs(f.bend)+1.3*sin(f.phase+f.fin*.143));

}

export function stream(seed: number, kind:Tetra, bed:Bed, front:Bed, specimen?:Species, community:Species[]=[]) {
  const group = new Group();
  // Each species navigates its own lane, but all see one another for
  // separation. Keep individual slots stable when the count changes.
  const core:Tetra[]=[kind,...(['cardinal','rummy','ember'] as const).filter(k=>k!==kind)];
  const models:(Species|undefined)[]=specimen ? [specimen] :
    community.length===6 ? community : [undefined,undefined,undefined,...community];
  const kinds:Tetra[]=models.map((f,i)=>f?'rummy':core[i]);
  const ranks=[0,0,0,1,0,2,0,1,0,0,2,0];
  if(community.length) ranks.push(3,4,0,3,4,5,0,3,0,4,3,0);
  const numbers=models.map(()=>0);
  const batches=kinds.map((k,i)=>species(seed,k==='ember'?7:k==='rummy'?6:4,group,k,models[i]));
  const pods:Pod[]=[];
  const fish=Array.from({length:capacity},(_,i)=>{
    const rank=specimen ? 0 : ranks[i%ranks.length];
    const swarm=rank+models.length*floor(numbers[rank]++/perPod);
    pods[swarm]??=shoal(seed,swarm);
    return member(seed,i,batches[rank],kinds[rank],rank,swarm,models[rank]);
  });
  const activePods=pods.filter(Boolean);
  if(kind==='ember') {
    pods[0].centre.x=-1.89;
    pods[0].bearing=-1;
  }
  const clip = new Matrix4(), frustum = new Frustum(), body = new Sphere();
  const head = new Int16Array(17), next = new Int16Array(capacity);
  const visible:Member[] = [];
  const viewing = new Vector3(0,0,-1);
  const byDepth = (a:Member,b:Member) => b.group.position.dot(viewing)-a.group.position.dot(viewing);
  let age = 0, lod = 2;
  function spawn(f: Member,s:Pod) {
    const r = (j:number)=>unitAt(seed+741,f.id,j);
    const p = f.group.position;
    const specimen=f.specimen;
    let best = -1;
    // Best-candidate initial packing, discarded after the first step.
    for (let k=0;k<14;k++){
      const x = limit(s.centre.x+(r(3*k)-.5)*3.7,5.3);
      const taper = 1-.22*abs(s.centre.x-x);
      let y = limit(s.centre.y + (r(3*k+1)-.5)*1.38*taper-.119*(x-s.centre.x),2.04);
      const bottom=specimen?.zone==='bottom'||specimen?.zone==='graze';
      const z = max(bottom?1.01:-1.73,min(2.06,(bottom?1.58:s.centre.z) + (r(3*k+2)-.5)*1.29*taper));
      if (specimen?.zone==='surface') y=2.21+.18*(r(3*k+1)-.5);
      if (bottom) y=bed(x,z)+.19+.31*r(3*k+1);
      if (y < bed(x,z)+.15 || z < front(x,y)) continue;
      let gap = 10;
      for(let j=0;j<f.id;j++) {
        const o = fish[j].group.position;
        gap = min(gap,(o.x-x)**2 + (o.y-y)**2 + (o.z-z)**2);
      }
      if(gap>best) { p.set(x,y,z); best = gap; }
      if (gap > .39**2) break;
    }
    if(best < 0) p.set(s.centre.x,1.25,1.92);
    f.yaw = s.bearing===1 ? 0 : PI;
    f.group.rotation.set(0,f.yaw,0);
    f.velocity.set(.48*f.pace*s.bearing,.042*sin(f.phase),.064*cos(f.phase));
    f.group.visible = true;
  }

  function advance(dt:number,count:number,large:{group:Group}[],pilot?:Pilot) {
    age += dt;
    head.fill(-1);
    for (const s of activePods) { s.count=0; s.leading=-6; }
    for (let i=0;i<count;i++){
      const f=fish[i],p=f.group.position,s=pods[f.swarm];
      if (!s.count++) s.centre.setScalar(0);
      s.centre.add(p); s.leading=max(s.leading,p.x*s.bearing);
      f.slip.setScalar(0); f.pressure.setScalar(0); f.first=f.second=-1; f.score=f.runnerUp=0;
      const cell = floor(p.x+8);
      for (let k=cell-2;k<=cell+2;k++) for(let j=head[k];j>=0;j=next[j]) touch(f,fish[j]);
      next[i]=head[cell];head[cell]=i;
    }
    for(const s of activePods) intention(s,age,dt);
    for(let i=0;i<count;i++){
      const f=fish[i];
      swim(f,pods[f.swarm],bed,age,dt,seed);
      if(f.first>=0) respond(f,fish[f.first],.75);
      if(f.second>=0) respond(f,fish[f.second],.39);
      for(const a of large) {
        if(!a.group.visible) continue;
        delta.subVectors(f.group.position,a.group.position);
        const safe = .55*a.group.scale.x + f.length, d = delta.length();
        if(d<safe) f.pressure.addScaledVector(delta,(3*(safe-d))/(d+.003));
      }
      f.desire.add(f.pressure.clampLength(0,1.61));
      const p=f.group.position, v=f.velocity;
      const current=front(p.x,p.y);
      const middle=front(p.x+v.x*.438,p.y+v.y*.438);
      const future=front(p.x+v.x*.875,p.y+v.y*.875);
      // Check both ends even while turning in place. Clearance is
      // measured in front of the stone, along the depth axis.
      const reach=.48*f.length;
      const dx=reach*cos(f.yaw),dy=reach*sin(f.pitch),dz=-reach*sin(f.yaw);
      const envelope=max(current,front(p.x+dx,p.y+dy)-dz,front(p.x-dx,p.y-dy)+dz);
      const obstacle=max(envelope,middle,future-.088);
      f.slip.z+=min(1.3,positive(envelope+.038-p.z)*5.3);
      const warning=step(.483,-.071,p.z+min(0,.48*v.z)-obstacle);
      if(warning>0) {
        f.desire.z+=warning*(1.53-min(0,f.desire.z));
        f.desire.y+=.19*warning;
        f.desire.x*=1-.57*warning;
      }
      const specimen=f.specimen;
      if(specimen){
        const reach=f.length*(specimen.id==='angel'?.73:specimen.id==='discus'?.43:.28);
        // Check both ends and look ahead over uneven gravel. The head
        // starts to rise before the barbels reach the next ridge.
        const height = max(bed(p.x,p.z),bed(p.x+dx,p.z+dz)-dy,bed(p.x-dx,p.z-dz)+dy);
        const next = bed(p.x+dx+.28*v.x,p.z+dz+.28*v.z)-dy;
        f.desire.y+=min(.8,positive(next+reach+.04-p.y)*3.1);
        f.desire.y+=positive(height+reach+.035-p.y)*4-positive(p.y+reach-2.44)*5;
        f.slip.y+=positive(height+reach-p.y)*9-positive(p.y+reach-2.48)*6;
      }
      f.desire.clampLength(0,1.29);
    }
    for(let i=0;i<count;i++) integrate(fish[i],dt,pilot);
  }

  function update(dt:number,count:number,tier:Tier,zoom:number,camera?:Camera,large:{group:Group}[]=[],pilot?:Pilot){
    count = max(0, min(capacity, floor(count)));
    if(camera){
      camera.getWorldDirection(viewing);
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(clip,camera.coordinateSystem);
    }
    for (let i=0;i<count;i++) if(!fish[i].group.visible) spawn(fish[i],pods[fish[i].swarm]);
    for (let i=count;i<capacity;i++) fish[i].group.visible = false;
    // Resolve short thrust impulses even if a display frame runs long.
    // Geometry and the pose texture still update once per render.
    const steps=max(1,Math.ceil(dt*60-1e-6));
    for(let i=0;i<steps;i++) advance(dt/steps,count,large,pilot);
    for(const batch of batches) {
      batch.mesh.count=0;
      batch.breath.value.x=age*5.38;
    }
    visible.length=0;
    for (let i=0;i<count;i++){
      const f=fish[i],p=f.group.position;
      if (pilot?.target===f)continue;
      if(camera) {
        body.center.copy(p);body.radius=f.length*.9;
        if(!frustum.intersectsSphere(body)) continue;
      }
      visible.push(f);
    }
    visible.sort(byDepth);
    for (const f of visible) {
      const p=f.group.position;
      const batch=batches[f.rank];
      const start = batch.mesh.count++ * batch.poses.stride, a = batch.poses.array;
      p.toArray(a,start);a[start+3]=f.length;
      f.group.quaternion.toArray(a,start+4);
      a[start+8]=f.clock.phase;
      a[start+9]=f.scull;
      a[start+16]=f.clock.amplitude;
      a[start+17]=f.curl;
      a[start+10]=f.bend;
      a[start+11]=f.fin;
      a[start+12]=f.depth;
      a[start+13]=f.hue;
      a[start+14]=f.reflectance;
      a[start+15]=f.iris;
    }
    const n=visible.length, budget = tier==='high'?56:tier==='medium'?36:21;
    lod = zoom>=3 && n < budget + (lod===0?8:0) ? 0 : zoom>1.53 || n<=2*budget ? 1 : 2;
    for(const batch of batches) {
      batch.mesh.geometry=batch.meshes[zoom>=4.3&&n<=8&&tier!=='low'?3:lod];
      batch.mesh.visible=batch.mesh.count>0;
      if(batch.mesh.visible) { batch.poses.needsUpdate=true; }
    }
  }
  return {group,fish,update};
}
