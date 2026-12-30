import type { Species } from '../species';
import { Group, Vector3, Sphere, Frustum, Matrix4, type Camera } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import type { Tier } from '../../render/pacer';
import type { Tetra } from '../anatomy';
import { breed } from '../shoal';
import { SwimClock } from '../fishMotion';
import { mannerOf } from '../gaits';
import { night } from './nocturne';
import { lamp } from '../light';
import { levels, species } from '../school';
import { freshwater, linesOf, marine } from '../species';
import { capacity, type Population } from '../population';
import { plateId, proportions } from '../anatomy';
import { apart, buildOf, contact, yields, type Build } from './bodies';
import { skinReady } from '../specimen';
import type { Pilot } from '../pilot';
import type { Bed } from './stone';
import { again, appetite, drop, hunt, mouthOf, sense, tell } from './appetite';
import type { Food } from '../feed';
import type { Froth } from '../froth';
import { attend, begin, scatter, decide, homeOf, joinClan, makePod, openPods, podStep, pursue, roomOf, witness, FEED, FLEE, PECK, ROAM, HOVER, REST, TRAVEL, CHASE, STRAY, POSE, SHOW, GULP, type Act, type Pod } from './manners';
import { part, relay, rites, trespass } from './rites';
import { closes, copies, HEEDS, regard, SIGHT } from './regard';
import { abs, cos, exp, floor, min, max, sin, sqrt, PI, step } from './field';

const perPod = 44;
const { tanh, atan2, sign } = Math;
const limit = (x:number,k:number) => min(k,max(-k,x));
const positive = (x:number) => max(0,x);
const wrap = (x:number) => atan2(sin(x),cos(x));
const tau = 2*PI;

// Every fish of a kind has the same outline. It is read once.
const builds=new WeakMap<object,Build>();
function shapeOf(genome:ReturnType<typeof species>['genome'],kind:Tetra,specimen?:Species) {
  const key=specimen ?? genome;
  let build=builds.get(key);
  if(!build) builds.set(key,build=buildOf(proportions(genome,kind,specimen).form));
  return build;
}

function member(seed: number, id: number, strain: Pick<ReturnType<typeof species>,'genome'>, kind: Tetra, rank:number, swarm:number, specimen?:Species, group = new Group()) {
  const r = (j:number) => unitAt(seed + 524,id,j);
  const size = night ? {ember:.35,cardinal:.48,rummy:.57} : {ember:.271,cardinal:.361,rummy:.412};
  const length = (specimen?.size ?? size[kind]) * (.8 + .31*r(0));
  const manner = mannerOf(specimen?.id ?? kind,!!night);
  group.rotation.order = 'YZX';
  group.scale.setScalar(length);
  group.visible = false;
  return {
    group, position:group.position, genome:strain.genome, specimen, kind, length, rank, swarm, id,
    build:shapeOf(strain.genome,kind,specimen), steered:false,
    manner, border:(manner.guard ?? 0)*length, berth:.008+.05*unitAt(seed+5519,id), temperament:unitAt(seed+5521,id), zone:specimen?.zone ?? 'open',
    velocity:new Vector3(), desire:new Vector3(), pressure:new Vector3(), slip:new Vector3(),
    // The mind: see manners.ts.
    act:HOVER as Act, count:0, since:0, until:2.4*r(17), goal:new Vector3(), urge:0, heed:0, gaze:0, glance:3*r(18),
    // Left and right pectoral, median fins, tail fan: see poise().
    fins:[0,0,.4,.5], twitch:3*r(19), organ:0,
    // Came at this time, called away at that one, and for how long it has been going.
    born:-Infinity, leaving:Infinity, gone:0,
    ...rites, ...appetite, hunger:.72+.28*r(21), roof:0, rove:0,
    clan:-1, company:0, hush:0, under:.03+.43*r(20)**1.5,
    place:0, adopt:Infinity, mark:-1, fright:Infinity, calm:0, scare:0, wave:0, nod:0, back:0,
    // The engine: effort of the tail, and whether this bout is still pushing.
    phase:r(2)*tau, drive:.3, pushing:r(3)<.5, vigour:.9, fin:r(7)*tau, clock:new SwimClock(r(6)*tau),
    tempo:(.86+.28*r(4))*(specimen?.tempo ?? (kind==='ember'?1.1:kind==='cardinal'?1:.93)),
    speed:0, hx:1, hz:0, room:.5*length*(.8+.4*r(11)), rate:0, command:0, scull:.5, yaw:0, pitch:0, droop:0, bend:0, curl:0, roll:0, bob:0,
    first:-1, second:-1, score:0, runnerUp:0,
    pace:.82 + .38*r(8), sociable:.5+.5*r(9), latency:.035 + .23*r(10),
    depth:.72*r(0)+.28*r(13), hue:r(14), reflectance:r(15), iris:r(16),
  };
}

type Member = ReturnType<typeof member>;

// Rank candidates by angular area, bearing and persistence of attention.
// A fish can respond to a close follower, but it mostly watches ahead.
function notice(f: Member, other: Member, x:number,z:number,d:number) {
  if (other.kind !== f.kind || other.specimen?.id !== f.specimen?.id || d > f.length*SIGHT) return;
  const score = regard(x,z,d,f.hx,f.hz,other,f.swarm===other.swarm);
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

function touch(f:Member, other:Member, time:number) {
  const p = f.group.position, q = other.group.position;
  let x = p.x-q.x, y = p.y-q.y, z = p.z-q.z;
  const d2 = x*x+y*y+z*z;
  if (d2 > 4) return;
  const d = sqrt(d2);
  // Pectorals can push sideways without turning the whole fish. Keep
  // this near-contact response separate from the steering command.
  // A cleaner and its client, or two in parade, come as close as their bodies allow. A chaser does not.
  const engaged=f.mark===other.id || other.mark===f.id;
  const close=engaged && (f.act>=POSE && f.act<=SHOW || other.act>=POSE && other.act<=SHOW);
  const parade=close && (f.act===SHOW || other.act===SHOW);
  const space=close ? 0 : .6*max(f.length,other.length);
  if(d<space) {
    const impulse=(11+13*step(.95,.76,d/space))*(space-d)/(d+.001);
    f.slip.x+=x*impulse; f.slip.y+=y*impulse; f.slip.z+=z*impulse;
    other.slip.x-=x*impulse; other.slip.y-=y*impulse; other.slip.z-=z*impulse;
  }
  const both=f.length+other.length;
  if(d<.66*both) {
    const rests=f.act===REST, idle=other.act===REST;
    const give=other.steered ? 1 : f.steered ? 0 : yields(f,other,rests,idle), take=f.steered ? 1 : other.steered ? 0 : 1-give;
    const deep=d<.52*both ? contact(f,other,0,close && !parade ? .004 : .022) : 0;
    if(deep>0) {
      // Out of each other's way at once, and no further in.
      const {x:nx,y:ny,z:nz}=apart, n=nx*nx+ny*ny+nz*nz;
      const closing=((f.velocity.x-other.velocity.x)*nx+(f.velocity.y-other.velocity.y)*ny+(f.velocity.z-other.velocity.z)*nz)/n;
      const rate=min(2.2,24*deep)-min(0,closing)*min(1,deep*30);
      f.slip.x+=nx*rate*give; f.slip.y+=ny*rate*give; f.slip.z+=nz*rate*give;
      other.slip.x-=nx*rate*take; other.slip.y-=ny*rate*take; other.slip.z-=nz*rate*take;
    }
    // A quarter of a second ahead there is still time to steer past, some wide and some close.
    const a=f.velocity, b=other.velocity;
    const nearing=x*(a.x-b.x)+y*(a.y-b.y)+z*(a.z-b.z)<0;
    const soon=close && !parade || !nearing ? 0 : contact(f,other,.26,.5*(f.berth+other.berth));
    if(soon>0) {
      const push=11*soon;
      f.pressure.x+=apart.x*push*give; f.pressure.y+=apart.y*push*give; f.pressure.z+=apart.z*push*give;
      other.pressure.x-=apart.x*push*take; other.pressure.y-=apart.y*push*take; other.pressure.z-=apart.z*push*take;
    }
  }
  notice(f,other,-x,-z,d);
  notice(other,f,x,z,d);
  if (f.act===FLEE) witness(f,other,-x,-z,d,time);
  if (other.act===FLEE) witness(other,f,x,z,d,time);
  if (f.steered || f.length>2.1*other.length) part(f,other,other.pressure,-x,-y,-z,d,time);
  else if (other.steered || other.length>2.1*f.length) part(other,f,f.pressure,x,y,z,d,time);
  if (d<f.border) trespass(f,other);
  if (d<other.border) trespass(other,f);
  if (f.tide!==other.tide && f.swarm===other.swarm) { relay(f,other,d,time); relay(other,f,d,time); }
  if (f.act===FEED) tell(f,other,d,time);
  if (other.act===FEED) tell(other,f,d,time);
  // Personal space is small and uneven. A chaser ignores its quarry's.
  if (engaged) return;
  // Some two get on and some do not: the room between them is a matter of the pair.
  const reach = (f.room+other.room)*(.8+.6*abs(f.temperament-other.temperament));
  if (d > reach+.42) return;
  // Closest approach over the next fraction of a kick. A narrow lateral
  // turning radius allows adjacent fish to swim shoulder to shoulder.
  const vx = f.velocity.x - other.velocity.x, vy = f.velocity.y - other.velocity.y, vz = f.velocity.z - other.velocity.z;
  const lead = min(.27,positive(-(x*vx+y*vy+z*vz)/(vx*vx+vy*vy+vz*vz+.00001)));
  const predicted = .81*lead;
  x += vx*predicted; y += vy*predicted; z += vz*predicted;
  const axial = abs(x*f.hx+z*f.hz) / (d+.0001);
  const gap = sqrt(x*x + y*y*1.33 + z*z);
  // A school under way opens along its course and closes up across it.
  const order = .5*(f.order+other.order);
  const radius = reach*(.886-.1*order+(.314+.26*order)*min(1,axial));
  if (gap >= radius) return;
  const force = (4.1 + 6.8*step(.837,.36,gap/radius))*(radius-gap)/(.007+gap);
  f.pressure.x += x*force; f.pressure.y += y*force; f.pressure.z += z*force;
  other.pressure.x -= x*force; other.pressure.y -= y*force; other.pressure.z -= z*force;
}

// Copying a neighbour is a matter of degree. A roaming fish mostly minds
// its own business, a travelling one keeps the course of those ahead.
const delta = new Vector3();
function respond(f: Member, n: Member, weight: number) {
  if (f.act===REST || f.act>=POSE) return;
  delta.subVectors(n.position,f.position);
  const gap = delta.length() + .001;
  const ahead = (delta.x*f.hx+delta.z*f.hz) / gap;
  const align = copies(weight,f.heed,f.order,ahead);
  const near = f.length+n.length;
  const pull = closes(weight,f.heed,f.length,gap,near) * (f.act===TRAVEL ? .5 : 1);
  f.desire.addScaledVector(delta,pull/gap).addScaledVector(n.velocity,align).addScaledVector(f.velocity,-align);
}

// Green is what the eye and the lamp have in common: under 0.6 it is dusk, at 0.35 the moon.
const dusk=()=>step(.58,.38,lamp.value.y);
const sleepy=(f:Member)=>dusk()*(1-2*(f.manner.owl??0));

// Called away: it comes to rest where it is, and is bubbles before it has.
const fading = .34;
function dissolve(f: Member, dt:number, time:number) {
  const calm=1-exp(-dt*5);
  f.gone+=dt;
  // Whoever had business with it is free: a pair may still have formed since it was called.
  f.mark=-1;
  f.velocity.multiplyScalar(1-calm);
  f.slip.y=0;
  f.position.addScaledVector(f.velocity,dt);
  f.speed=f.velocity.length()/f.length;
  f.rate*=1-calm; f.command*=1-calm; f.bend*=1-calm; f.curl*=1-calm;
  f.fin+=dt*tau*1.5;
  f.clock.stroke(dt,1.6,.3);
  poise(f,dt,time,0,false,3);
}

function swim(f: Member, bed:Bed, time:number) {
  const p = f.position, v = f.velocity, wish = f.desire, L = f.length;
  const nose = p.z + .52*v.z;
  const ahead = p.x + .52*v.x;
  const model=f.specimen;
  const breathing=f.act===GULP;
  const search=(f.zone==='bottom'||f.zone==='graze') && !breathing;
  if (!search && !breathing) {
    const clearance = bed(ahead,nose) + .34 - p.y;
    if (clearance > 0 && f.act!==FEED || clearance > .14) {
      wish.z += min(1.16,.84*clearance);
      wish.y += min(.81,.73*clearance);
    }
    // Climbing and diving cost more than swimming level.
    const run=sqrt(wish.x*wish.x+wish.z*wish.z);
    wish.y=limit(wish.y,f.act===FEED ? 1.1*run+.9*L : (f.act===FLEE?.6:.36)*run+.16*L);
  }
  wish.z += positive(-1.82-nose)*2.89 - positive(nose-2.06)*3.9;
  wish.y += positive(-1.38-p.y-.28*v.y)*3.6 - positive(p.y+.34*v.y-2.16-2*f.roof)*3.4;
  wish.x -= sign(p.x)*positive(abs(ahead)-5.18)*4.2;
  if (f.zone==='surface' && f.act!==FEED) {
    // Under the meniscus, each at a depth of its own that drifts slowly.
    // A snap at food takes it right up, a dash may dip a little.
    const under=f.act===PECK ? .02 : f.under*(1+.35*sin(time*.21+f.phase))+.02*sin(time*1.3+f.phase);
    wish.y=2.3*(2.235-under-p.y)-.46*v.y-(f.act===FLEE?.5:0);
  } else if (search) {
    const floor=max(bed(p.x,p.z),bed(ahead,nose));
    const cling=f.manner.mode==='cling', crawl=f.manner.mode==='crawl';
    const moving=step(.2,1.2,f.speed);
    const reach=L*(model?.zone==='graze'?.119:.2);
    const hop=(cling?.04:crawl?.09+.05*sin(time*1.1+f.phase):.05+(f.manner.mode==='hop'?.5*L:.2)*moving);
    const target=min(2.1,floor+reach+(f.act===REST||f.act===FEED?.012:hop));
    wish.y=limit(3*(target-p.y)-.42*v.y,1.02);
    wish.z+=positive(1.05-p.z)*(f.act===REST||f.act===FEED?.1:.9);
  }
}

// Muscles, water and momentum. The tail produces the thrust: the speed a
// fish reaches is the stride of its species times its beat frequency, so
// the body never slides along faster or slower than the stroke explains.
function integrate(f: Member, dt:number, time:number, pilot?:Pilot){
  const p = f.position, v = f.velocity, m=f.manner, L=f.length;
  if(pilot?.controls(f.group)) {
    v.copy(pilot.velocity);
    f.speed = pilot.speed/L;
    f.yaw=pilot.yaw; f.roll=pilot.roll; f.pitch=pilot.pitch; f.rate=pilot.rate; f.command=f.rate;
    f.bend = -tanh(pilot.rate*.37);
    f.curl += (f.bend-f.curl)*(1-exp(-dt*13));
    f.drive = min(1,.12 + f.speed*.5);
    f.act = HOVER; f.until = 0; f.goal.copy(p); f.gaze = f.yaw;
    f.clock.stroke(dt,max(m.beat*.6,f.speed/m.stride*1.1),.2+.45*f.drive);
    f.scull += (min(1,.75-.5*f.drive+.5*abs(f.bend))-f.scull)*(1-exp(-dt*8));
    f.fin += dt*(9+3*f.drive);
    poise(f,dt,time,0,f.speed<.2,f.speed);
    return;
  }
  const wish=f.desire, fleeing=f.act===FLEE||f.bite>0;
  const planar=sqrt(wish.x*wish.x+wish.z*wish.z);
  const still=(f.act===HOVER||f.act===REST||f.act>=POSE&&!(f.act===GULP&&f.back<=0)) && planar<.5*L;
  const show=f.act===SHOW && still;
  // Steering. When holding station the fish looks around on its paired
  // fins; when swimming the head goes first and the body follows.
  let error = still ? wrap(f.gaze-f.yaw) : atan2(-wish.z,wish.x)-f.yaw;
  error=wrap(error);
  // Close to an about-face keep turning the way already begun.
  if (abs(error)>2.5 && error*f.command<0 && abs(f.command)>.4) error=-error;
  const calm=positive(f.hush);
  const most=fleeing ? min(13,2.6*m.turn) : (1-.4*calm)*m.turn*(still?.34:.62+.38*min(1,f.speed));
  const gate=still?1:step(.04,.3,planar/L);
  const wanted=most*tanh(error*(fleeing?3:1.55))*gate*(f.back>0?.1:1);
  f.command+=(wanted-f.command)*(1-exp(-dt*(fleeing?34:8+m.turn)));
  f.rate+=(f.command-f.rate)*(1-exp(-dt*(fleeing?30:9)));
  f.yaw+=dt*f.rate;
  const c=cos(f.yaw), h=sin(f.yaw);
  // Speeds along and across the body, in body lengths per second.
  const forward=(c*v.x-h*v.z)/L, lateral=(h*v.x+c*v.z)/L;
  const facing=positive(cos(error));
  const along=(c*wish.x-h*wish.z)/L;
  const target=still ? limit(along,.3) : f.back>0 ? -.4 : planar/L*(.16+.84*facing*facing);
  // The current body curvature costs speed: fish brake into a turn.
  const oars=m.mode==='row'||m.mode==='crawl';
  const crossover=oars?2.1:0;
  const byTail=!still && target>crossover;
  if (byTail) {
    if (f.pushing) { if (forward>target*1.16) f.pushing=false; }
    else if (forward<target*(.74+.1*f.vigour) || fleeing) {
      f.pushing=true;
      f.vigour=.82+.3*unitAt(f.id+31,floor(time*60));
    }
  } else f.pushing=false;
  const waddle=m.mode==='waddle';
  const steady=target>1.9 || waddle&&byTail;
  // A clownfish never quite stops wriggling, even over its own anemone.
  const pushing=byTail&&(f.pushing||steady);
  f.drive+=((pushing?f.vigour:0)-f.drive)*(1-exp(-dt*(pushing?15:6)));
  const wantBeat=show ? 2.4*f.tempo : pushing ? max(m.beat*f.tempo,target*1.24/m.stride) : m.beat*(waddle?.8:.5)*(1-.35*calm)*f.tempo;
  // Two rivals beat water at each other without going anywhere.
  const strength=show ? .3+.16*sin(time*1.7+f.id) : pushing ? min(1,(fleeing?.98:.53)*(.8+.2*f.vigour)+.05*min(3,target)) : waddle?.36+.1*sin(time*.7+f.id):byTail?.16:oars?.09:.07;
  f.clock.stroke(dt,min(6.6,wantBeat),strength*(1-.3*min(1,abs(f.bend))));
  const push=m.stride*f.clock.frequency*min(1.1,1.16*f.drive);
  // Pectoral oars: a power stroke and a recovery, felt as a small surge.
  const power=positive(sin(f.fin));
  let u=forward;
  if (byTail) {
    if (push>u) u+=(push-u)*(1-exp(-dt*(fleeing?16:5.5)));
  } else {
    const gain=oars ? 1.1+4.6*power : 3.4;
    if (target>u || still || f.back>0) u+=(target-u)*(1-exp(-dt*gain));
  }
  // Drag: a slim fish glides on, spread fins and a bent body stop it.
  const brake=positive(u-target-.12);
  const deep=m.mode==='disc'?.5:0;
  u-=u*(1-exp(-dt*(.55+deep+.32*abs(u)+1.9*min(1.4,brake)+1.1*abs(f.bend))));
  // Paired fins can slide the body sideways, but only a little.
  const across=limit((h*wish.x+c*wish.z)/L*(still?1:.16),still?.3:.55);
  const w=lateral+(across-lateral)*(1-exp(-dt*(4.5+2.4*abs(u))));
  v.x=(c*u+h*w)*L; v.z=(-h*u+c*w)*L;
  v.y+=(wish.y-v.y)*(1-exp(-dt*(fleeing?9:4.6)));
  f.speed=v.length()/L;
  p.addScaledVector(v,dt).addScaledVector(f.slip,dt);
  // The bed carries it: no sinking left in the body, or the nose would dip.
  if(f.slip.y>0) v.y=max(v.y,0);
  p.x=limit(p.x,5.7); p.z=limit(p.z,2.26);
  // The sand lies lower towards the glass: those who live on it follow it down.
  p.y=min(2.35+f.roof,max(f.zone==='bottom'||f.zone==='graze'?-2.8:-2.35,p.y));
  // Bending follows the path: tight and slow means a stronger curve.
  const bow=show && f.specimen?.id==='guppy' ? .85*sin(2.1*(time-f.since)) : 0;
  const curve=bow-tanh(f.command*(.17+.2/(.7+positive(u))));
  f.bend+=(curve-f.bend)*(1-exp(-dt*(fleeing?30:15)));
  // A courting guppy bends into an S: the tail goes the other way.
  f.curl+=((bow?-bow:f.bend)-f.curl)*(1-exp(-dt*(fleeing?16:5+1.5*f.clock.frequency)));
  // A slow fish changes depth level, on its fins and swim bladder. Only a
  // swimming one points its nose where it goes, and never very steeply.
  const climb=atan2(v.y,abs(u)*L+.42*L)*(.3+.7*step(.3,1.6,u));
  const rest=f.act===REST&&m.mode!=='cling'?.06:0;
  // On the way to the air the nose points at it.
  const steep=f.act===GULP ? (f.urge>2?1.1:.75) : .42;
  f.pitch+=(.8*limit(climb,steep)+f.nod+rest-f.pitch)*(1-exp(-dt*(f.act===POSE?1.6:f.nod?13:5)));
  const lean=(m.mode==='disc'?.2:.34)*f.bend+(f.act===POSE?.55*f.nod:0)+(waddle?.1*sin(f.clock.phase+.7)*f.clock.amplitude:0);
  f.roll+=(lean-f.roll)*(1-exp(-dt*8));
  // Each pull of the oars lifts the shoulders a little: labriform swimmers
  // bob along. The recovery stroke lets them down again.
  const bob=oars ? f.scull*(1-.6*f.drive)*min(1,.3+u)*(night?.6:1) : 0;
  p.y+=dt*.085*L*bob*cos(f.fin);
  // Neon tetras filmed at rest hang a little head down, each at an angle
  // of its own, for seconds on end. Only the picture tilts: steering and
  // spacing never see it.
  // Hatchetfish see-saw a few degrees either way as they hang.
  const droop=m.mode==='hang' ? (still?1:.4)*(1.3*(f.latency-.15)+.07*sin(time*.37+2*f.phase))
    : still&&m.mode==='tail' ? .03+3.4*f.latency*f.latency : 0;
  f.droop+=(droop-f.droop)*(1-exp(-dt*3));
  f.group.rotation.set(f.roll,f.yaw,f.pitch-f.droop+.045*bob*sin(f.fin-.5));
  // Paired fins: busy when hovering, turning and braking, folded at speed.
  const opening=min(1,(oars?.62:.1)+(still?.42:0)+.5*abs(f.bend)+.6*min(1,brake)+(f.back>0?.5:0)-(oars&&byTail?.5:0));
  f.scull+=(opening-f.scull)*(1-exp(-dt*9));
  poise(f,dt,time,min(1,brake),still,positive(u));
  const row=f.specimen?.rowing ?? 1;
  // Bluegill row at 1.2 Hz at 0.3 lengths per second and 2.1 Hz at 1.
  const cadence=oars ? .82+1.28*min(2.1,abs(u)) : m.mode==='disc' ? 1.5+.5*abs(f.command) : 2.1+.8*abs(f.command);
  f.fin+=dt*tau*cadence*(oars?1:.7+.3*row)*(.72+.28*f.tempo)*(f.act===REST?.28:1)*(night?.55:1)*(1-.4*calm);
}

// Every fin has its own muscles. They spread to brake, the inner one
// digs in on a turn, all fold for speed, and now and then a single fin
// flicks for no visible reason. Displays raise the back fins fully.
function poise(f:Member, dt:number, time:number, brake:number, still:boolean, u:number) {
  const slow=step(2.3,.5,u), a=f.fins, w=f.id*1.9;
  const inner=min(1,1.15*abs(f.command)/f.manner.turn)*(.35+.65*slow);
  const stop=min(1,1.2*brake+(f.back>0?.75:0));
  // Asleep, the back fins lie down.
  const calm=positive(f.hush);
  const idle=still?.16:.03, beat=time*(.7+.6*f.latency);
  let left=stop+(f.command<0?inner:0)+idle*(1+sin(beat+w));
  let right=stop+(f.command>0?inner:0)+idle*(1+sin(beat*1.13+2.2*w));
  const display=f.act===CHASE||f.act===SHOW||f.act===POSE||f.act===STRAY&&time-f.since<1.4;
  let back=display?1:.12+.4*slow*(1-.7*calm)*(.6+.4*sin(beat*.6+w))+.6*stop+.45*abs(f.bend);
  let fan=display?.95:.34+.5*stop+.4*abs(f.bend)+.24*f.drive*slow;
  const beatTime=night?.95:.34, t=(time-f.twitch)/beatTime;
  if (t>=0) {
    const pulse=sin(PI*min(1,t));
    if (f.organ===0) left+=.75*pulse;
    else if (f.organ===1) right+=.75*pulse;
    else if (f.organ===2) back+=(back>.6?-1:.9)*pulse;
    else fan+=.6*pulse;
    if (t>=1) {
      const k=floor(time*60);
      f.organ=floor(4*unitAt(f.id+87,k));
      f.twitch=time+(night?1.7:.5+2.5*calm)+(u<1.2?2.8:6)*unitAt(f.id+88,k);
    }
  }
  const quick=1-exp(-dt*(night?6:17)), ease=1-exp(-dt*(night?2.6:7));
  a[0]+=(min(1,left)-a[0])*(left>a[0]?quick:ease);
  a[1]+=(min(1,right)-a[1])*(right>a[1]?quick:ease);
  a[2]+=(max(0,min(1,back))-a[2])*(back>a[2]?quick:ease);
  a[3]+=(min(1,fan)-a[3])*(fan>a[3]?quick:ease);
}

interface Strain { id:string; kind:Tetra; model?:Species; batch:ReturnType<typeof species>; ready:boolean }
/** Compiles what a mesh needs in the passes that will draw it, before it is shown. */
export type Warm = (mesh:Strain['batch']['mesh']) => Promise<unknown>;

const tetras:readonly string[]=['cardinal','rummy','ember'] satisfies Tetra[];
const modelOf=(id:string)=>freshwater.find(f=>f.id===id) ?? marine.find(f=>f.id===id);
/** Whether a tank can hold a species by this name. */
export const swims=(id:string)=>tetras.includes(id) || !!modelOf(id);

export function stream(seed: number, kind:Tetra, bed:Bed, front:Bed, specimen?:Species, community:Species[]=[], population?:Population, warm?:Warm, food?:Food, tuft?:Froth['tuft']) {
  const group = new Group();
  // Each species navigates its own lane, but all see one another for
  // separation. Keep individual slots stable when the count changes.
  const core:Tetra[]=[kind,...(['cardinal','rummy','ember'] as const).filter(k=>k!==kind)];
  const models:(Species|undefined)[]=population ? [] : specimen ? [specimen] :
    community.length===6 ? community : [undefined,undefined,undefined,...community];
  const ranks=[0,0,0,1,0,2,0,1,0,0,2,0];
  if(community.length) ranks.push(3,4,0,3,4,5,0,3,0,4,3,0);
  const strains:Strain[]=[];
  function strain(id:string, whole:boolean, model=modelOf(id)) {
    const kind=(model?'rummy':id) as Tetra;
    const batch=species(seed,kind==='ember'?7:kind==='rummy'?6:4,group,kind,model,whole);
    const s:Strain={id,kind,model,batch,ready:whole};
    strains.push(s);
    return s;
  }
  // A species with several lines has a batch for each, and they shoal together.
  function family(id:string, whole:boolean) {
    const model=modelOf(id);
    return model ? linesOf(model).map(line=>strain(id,whole,line)) : [strain(id,whole)];
  }
  // The next to come is of the line with the fewest in the water.
  function lineOf(id:string) {
    const lines=strains.filter(s=>s.id===id&&s.ready);
    if(lines.length<2) return lines[0];
    const n=(s:Strain)=>roster.reduce((sum,f)=>sum+Number(f.leaving===Infinity&&strains[f.rank]===s),0);
    return lines.reduce((a,b)=>n(b)<n(a)?b:a);
  }
  if(specimen&&!population) for(const line of specimen.plate ? [specimen] : linesOf(specimen)) strain(specimen.id,true,line);
  else models.forEach((m,i)=>strain(m?.id ?? core[i],true));
  const pods:Pod[]=[];
  const pod=(swarm:number,slot:number,s:Strain)=>pods[swarm]??=
    makePod(seed,slot,s.id,s.model?.zone ?? 'open',mannerOf(s.id,!!night).mode==='waddle');
  // The slots are fixed for life, so whoever holds an animal keeps a valid one.
  // A slot is used again only after its fish has left the water.
  const numbers=strains.map(()=>0);
  // An empty slot still has a body plan, for whoever asks what kind of animal it is.
  const idle=population && breed(seed,36,{form:'ribbon',hue:32});
  const fish=Array.from({length:capacity},(_,i)=>{
    if(idle) return member(seed,i,{genome:idle},'rummy',-1,0);
    const rank=specimen ? i%strains.length : ranks[i%ranks.length], s=strains[rank];
    const swarm=specimen ? floor(i/perPod) : rank+models.length*floor(numbers[rank]++/perPod);
    const f=member(seed,i,s.batch,s.kind,rank,swarm,s.model);
    const p=pod(swarm,swarm,s);
    joinClan(f,p);
    p.members.push(f);
    return f;
  });
  let activePods=pods.filter(Boolean);
  // Who is in the water, by slot.
  let roster:Member[]=[];
  let wanted:Population|undefined, settled=true, pour=0;
  const freed=new Float64Array(capacity).fill(-Infinity);
  function enrol(list:Member[]) {
    roster=list.sort((a,b)=>a.id-b.id);
    for(const s of activePods) { s.members.length=0; }
    for(const f of roster) if(f.leaving===Infinity) pods[f.swarm].members.push(f);
    for(const s of activePods) { s.count=s.members.length; if(wanted&&!s.count) s.open=false; }
  }

  // A species nobody has seen yet: fetch its skin, build its body a level at
  // a time and compile it, all before the first fish touches the water.
  const frame=()=>new Promise<void>(done=>typeof requestAnimationFrame==='function' ? requestAnimationFrame(()=>done()) : done());
  const preparing=new Map<string,Promise<void>>();
  function prepare(id:string):Promise<void> {
    if(!swims(id) || strains.some(s=>s.id===id&&s.ready)) return Promise.resolve();
    const busy=preparing.get(id);
    if(busy) return busy;
    const work=(async()=>{
      const lines=family(id,false), able:Strain[]=[];
      for(const s of lines) s.batch.mesh.visible=false;
      for(const s of lines) {
        try {
          await skinReady(plateId(s.batch.genome,s.kind,s.model));
          for(let i=0;i<levels.length;i++) if(!s.batch.meshes[i]) { await frame(); s.batch.shape(i); }
          await frame();
          await warm?.(s.batch.mesh);
          able.push(s);
        } catch(error) {
          // No skin, no fish. Forget the attempt, so that asking again tries again.
          group.remove(s.batch.mesh);
          s.id='';
          console.warn('Species '+id+' could not be prepared',error);
        }
      }
      // All lines at once, or the first to load would fill the shoal.
      for(const s of able) s.ready=true;
      if(!able.length && wanted) delete wanted[id];
      preparing.delete(id);
    })();
    preparing.set(id,work);
    return work;
  }

  const present=(id:string)=>roster.filter(f=>f.leaving===Infinity && strains[f.rank].id===id);
  function admit(s:Strain,live:boolean) {
    const free=fish.filter(f=>!roster.includes(f));
    if(!free.length) return;
    const slot=free.reduce((a,b)=>freed[b.id]<freed[a.id]?b:a);
    const rank=strains.indexOf(s);
    let swarm=pods.findIndex(p=>p && p.members.length<perPod && p.kind===s.id);
    if(swarm<0) {
      swarm=pods.length;
      const key=[...s.id].reduce((n,c)=>(n*31+c.charCodeAt(0))%997,7);
      pod(swarm,key+5*pods.filter(p=>p?.kind===s.id).length,s);
      activePods=pods.filter(Boolean);
    }
    Object.assign(slot,member(seed,slot.id,s.batch,s.kind,rank,swarm,s.model,slot.group));
    slot.born=live?age:-Infinity;
    joinClan(slot,pods[swarm]);
    enrol([...roster,slot]);
  }
  // Compare who is here with who should be, a little every frame. Nothing is
  // queued, so the wish may change again while fish are still coming and going.
  function reconcile(dt:number) {
    if(!wanted||settled) return;
    let missing=0;
    const short:[Strain,number][]=[];
    for(const id of Object.keys(wanted)) {
      let lack=wanted[id]-present(id).length;
      if(lack<=0) continue;
      // Call back whoever has not begun to go.
      for(const f of roster) if(lack>0 && f.leaving<Infinity && strains[f.rank].id===id && !f.gone) {
        f.leaving=Infinity; f.until=0; lack--;
      }
      const s=lineOf(id);
      missing+=lack;
      if(s&&lack>0) short.push([s,lack]);
    }
    enrol(roster);
    if(!missing) { settled=!roster.some(f=>f.leaving<Infinity); pour=0; return; }
    if(!short.length || roster.length>=capacity) return;
    pour=min(6,pour+dt*max(7,missing/1.7));
    while(pour>=1 && short.length && roster.length<capacity) {
      pour--;
      const next=short.reduce((a,b)=>b[1]>a[1]?b:a);
      admit(lineOf(next[0].id)!,true);
      if(--next[1]<=0) short.splice(short.indexOf(next),1);
    }
  }
  function census():Population {
    const people:Population={};
    for(const f of roster) if(f.leaving===Infinity) people[strains[f.rank].id]=(people[strains[f.rank].id]??0)+1;
    return people;
  }
  function stock(next:Population,keep?:unknown):Promise<void> {
    wanted={};
    let room=capacity;
    for(const [id,n] of Object.entries(next)) if(swims(id)) {
      const k=min(room,max(0,floor(n)||0));
      if(k) { wanted[id]=k; room-=k; }
    }
    settled=false;
    let turn=0;
    for(const id of Object.keys(census())) {
      const here=present(id);
      // The last to come are the first to go, but never the one being watched.
      if(keep) here.sort((a,b)=>Number(b===keep)-Number(a===keep)||a.id-b.id);
      for(const f of here.slice(wanted[id]??0)) f.leaving=age+min(1.4,.045*turn++)*(.6+.8*unitAt(seed+63,f.id));
    }
    const gone=new Set(roster.filter(f=>f.leaving<Infinity).map(f=>f.id));
    for(const f of roster) if(gone.has(f.mark)) { f.mark=-1; f.until=0; }
    for(const f of roster) if(f.leaving<Infinity) { drop(f); f.act=HOVER; }
    enrol(roster);
    return Promise.all(Object.keys(wanted).map(prepare)).then(()=>{});
  }
  if(population) {
    for(const id of Object.keys(population)) if(swims(id)) family(id,true);
    wanted={...population};
  }
  const clip = new Matrix4(), frustum = new Frustum(), body = new Sphere();
  const head = new Int16Array(17), next = new Int16Array(capacity);
  const visible:Member[] = [];
  const viewing = new Vector3(0,0,-1);
  const byDepth = (a:Member,b:Member) => b.group.position.dot(viewing)-a.group.position.dot(viewing);
  let age = 0, lod = 2, tick = 0;
  if(population) for(const id of new Set(strains.map(s=>s.id))) for(let i=0;i<(population[id]??0);i++) admit(lineOf(id)!,false);
  // Born from bubbles anywhere in the water its kind swims in, then off to the others.
  let births=0;
  function arrive(f:Member,s:Pod) {
    const n=births++, r=(j:number)=>unitAt(seed+742,n,j), p=f.position;
    f.hush=sleepy(f);
    const home=homeOf(f,s,bed).clone(), room=roomOf(f,s);
    const low=f.zone==='bottom'||f.zone==='graze';
    p.copy(home);
    for(let k=0;k<16;k++) {
      const x=10*(r(40+3*k)-.5), z=low ? 1+r(41+3*k) : -1.3+3.1*r(41+3*k), floor=bed(x,z);
      const y=low ? floor+.2+.3*r(42+3*k) : f.zone==='surface' ? 2.235-f.under : home.y+(r(42+3*k)-.5)*1.9;
      if(y>2.04 && f.zone!=='surface' || y<floor+.3*f.length+.15 || z<front(x,y)+.1) continue;
      p.set(x,y,z);
      break;
    }
    f.place=s.place;
    f.yaw=tau*r(3);
    f.velocity.set(.3*f.length*cos(f.yaw),0,-.3*f.length*sin(f.yaw));
    f.pitch=0;
    f.group.rotation.set(0,f.yaw,0);
    f.group.scale.setScalar(.001);
    scatter(f,home,.8*room,j=>r(10+j),bed,front);
    begin(f,TRAVEL,age,9,f.manner.travel*(.62+.3*r(4)),.3);
    f.calm=age+6;
    f.gaze=f.yaw;
    f.group.visible=true;
    tuft?.(p,f.length,f.yaw);
  }
  function spawn(f: Member,s:Pod) {
    const r = (j:number)=>unitAt(seed+741,f.id,j);
    const p = f.group.position;
    const specimen=f.specimen;
    f.hush=sleepy(f);
    const home=homeOf(f,s,bed).clone();
    const room=min(1,.42*roomOf(f,s)+.08), loose=f.sociable<.56 ? 1.6 : 1;
    let best = -1;
    // Best-candidate initial packing, discarded after the first step.
    for (let k=0;k<14;k++){
      const x = limit(home.x+(r(3*k)+r(3*k+60)-1)*3.6*room*loose,5.3);
      const taper = 1-.16*abs(home.x-x);
      let y = limit(home.y + (r(3*k+1)-.5)*2*room*loose*taper,2.04);
      const bottom=specimen?.zone==='bottom'||specimen?.zone==='graze';
      const z = max(bottom?1.01:-1.73,min(2.06,(bottom?1.58:home.z) + (r(3*k+2)-.5)*1.5*min(1,room*1.3)*taper));
      if (specimen?.zone==='surface') y=2.235-f.under;
      if (bottom) y=bed(x,z)+.19+.31*r(3*k+1);
      if (y < bed(x,z)+.15 || z < front(x,y)) continue;
      let gap = 10;
      for(let j=0;j<f.id;j++) {
        const o = fish[j].group.position;
        gap = min(gap,(o.x-x)**2 + (o.y-y)**2 + (o.z-z)**2);
      }
      if(gap>best) { p.set(x,y,z); best = gap; }
      // Close company in the core, room at the edge.
      const near=(.62+.75*r(51))*f.length;
      if (gap > near*near) break;
    }
    if(best < 0) p.set(home.x,1.25,1.92);
    f.yaw = tau*r(50);
    f.group.rotation.set(0,f.yaw,0);
    f.velocity.set(cos(f.yaw),0,-sin(f.yaw)).multiplyScalar(.3*f.length);
    f.place = s.place;
    f.goal.copy(p);
    f.gaze = f.yaw;
    f.group.visible = true;
  }

  function advance(dt:number,large:{group:Group}[],pilot?:Pilot) {
    age += dt;
    tick++;
    head.fill(-1);
    for(const s of activePods) s.dark=dusk();
    for (const f of roster){
      const p=f.group.position, i=f.id;
      f.hx=cos(f.yaw); f.hz=-sin(f.yaw);
      f.steered=!!pilot?.controls(f.group);
      // Each drops off in its own time. Waking is quicker.
      const hush=sleepy(f);
      f.hush+=(hush-f.hush)*(1-exp(-dt/(hush>f.hush ? 4+26*f.latency : 3+6*f.latency)));
      const order=f.act===TRAVEL ? 1 : age<f.turned+2.4 && f.act===ROAM ? .9 : f.act===FLEE ? .7 : 0;
      f.order+=(order-f.order)*(1-exp(-dt*(order>f.order ? 3 : f.act===FEED||f.act===REST ? 2.5 : .24)));
      f.slip.setScalar(0); f.pressure.setScalar(0); f.first=f.second=f.intruder=-1; f.score=f.runnerUp=0;
      const cell = floor(p.x+8);
      for (let k=cell-2;k<=cell+2;k++) for(let j=head[k];j>=0;j=next[j]) touch(f,fish[j],age);
      next[i]=head[cell];head[cell]=i;
    }
    for(const s of activePods) podStep(s,age,bed,front,activePods);
    for(const f of roster){
      const s=pods[f.swarm];
      const awake=age<f.leaving && !pilot?.controls(f.group);
      const busy=!!food && awake && sense(f,s,food,age,tick,dt,bed,front);
      if(awake) attend(f,s,fish,age,seed,bed,front,busy);
      // Room under the film for a fish that feeds there, given back slowly.
      const film=f.act===FEED||f.act===GULP;
      f.roof+=((film?.25:0)-f.roof)*(1-exp(-dt*(film?6:1.6)));
      // Bottom fish go in among the stones for a crumb, over ground they have looked at (appetite.ts),
      // and come out again at their ease.
      f.rove=(f.zone==='bottom'||f.zone==='graze') && f.act===FEED ? min(1.1,f.rove+3*dt) : max(0,f.rove-.35*dt);
      const done=f.act===FEED ? hunt(f,food!,f.desire,age,dt) : pursue(f,fish,f.desire,age,dt,seed);
      if(done && age<f.leaving) { if(busy) again(f,s,food!,age,bed,front); else decide(f,s,fish,age,seed,bed,front); }
      if(f.first>=0) respond(f,fish[f.first],HEEDS[0]);
      if(f.second>=0) respond(f,fish[f.second],HEEDS[1]);
      swim(f,bed,age);
      for(const a of large) {
        if(!a.group.visible) continue;
        delta.subVectors(f.group.position,a.group.position);
        const safe = .55*a.group.scale.x + f.length, d = delta.length();
        if(d<safe) f.pressure.addScaledVector(delta,(3*(safe-d))/(d+.003));
      }
      // Who lies on the bed is not moved by a passer-by, only by a real shove. The other one goes round.
      if(f.act===REST || f.act>=POSE && f.act!==GULP) f.pressure.multiplyScalar(step(.8*f.length,2*f.length,f.pressure.length()));
      f.desire.add(f.pressure.clampLength(0,2.6*f.length));
      const p=f.group.position, v=f.velocity;
      const current=front(p.x,p.y);
      const middle=front(p.x+v.x*.438,p.y+v.y*.438);
      const future=front(p.x+v.x*.875,p.y+v.y*.875);
      // Check both ends even while turning in place. Clearance is
      // measured in front of the stone, along the depth axis.
      const reach=.48*f.length;
      const dx=reach*cos(f.yaw),dy=reach*sin(f.pitch),dz=-reach*sin(f.yaw);
      const envelope=max(current,front(p.x+dx,p.y+dy)-dz,front(p.x-dx,p.y-dy)+dz)-f.rove;
      const obstacle=max(envelope,middle-f.rove,future-.088-f.rove);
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
        const ground=bed(p.x,p.z);
        let nose=bed(p.x+dx,p.z+dz), tail=bed(p.x-dx,p.z-dz), next=bed(p.x+dx+.28*v.x,p.z+dz+.28*v.z);
        if(f.rove>0) {
          // In among the stones a steep one turns a fish aside. It does not lift it over.
          const sill=ground+.12+.3*f.length;
          const shove=min(1,positive(tail-sill)*6)-min(1,positive(max(nose,next)-sill)*6);
          f.slip.x+=shove*cos(f.yaw); f.slip.z-=shove*sin(f.yaw);
          nose=min(nose,sill); tail=min(tail,sill); next=min(next,sill);
        }
        const height = max(ground,nose-dy,tail+dy);
        next-=dy;
        f.desire.y+=min(.8,positive(next+reach+.04-p.y)*3.1);
        f.desire.y+=positive(height+reach+.035-p.y)*4-positive(p.y+reach-2.44-f.roof)*5;
        f.slip.y+=positive(height+reach-p.y)*9-positive(p.y+reach-2.48-f.roof)*6;
      }
      f.desire.clampLength(0,f.act===FLEE?3:f.act===FEED?1.75:1.29);
    }
    // The fish somebody steers eats what it swims into.
    if(food?.open && pilot?.active) for(const f of roster) if(pilot.controls(f.group)) {
      mouthOf(f,delta);
      for(const m of food.flakes) if(m.position.distanceTo(delta)<.12*f.length+m.size) food.take(m,delta);
    }
    for(const f of roster) if(age<f.leaving || pilot?.controls(f.group)) integrate(f,dt,age,pilot); else {
      if(!f.gone) tuft?.(f.position,f.length,f.yaw,f.pitch);
      dissolve(f,dt,age);
    }
  }

  /** Everybody moves. Nothing here asks where the camera is: it may be on one of them, and has to see where they got to. */
  function swimOn(dt:number,count:number,large:{group:Group}[]=[],pilot?:Pilot){
    count = max(0, min(capacity, floor(count)));
    if(wanted) reconcile(dt);
    else if(count!==roster.length) {
      enrol(fish.slice(0,count));
      for (let i=count;i<capacity;i++) fish[i].group.visible = false;
    }
    openPods(activePods,bed,front);
    for (const f of roster) if(!f.group.visible) (f.born>=0?arrive:spawn)(f,pods[f.swarm]);
    // Resolve short thrust impulses even if a display frame runs long.
    // Geometry and the pose texture still update once per render.
    const steps=max(1,Math.ceil(dt*60-1e-6));
    for(let i=0;i<steps;i++) advance(dt/steps,large,pilot);
    let out=false;
    for(const f of roster) {
      // Out of its bubbles or into them is the only time a fish changes size.
      const inward=f.born>=0 ? step(.12,.62,age-f.born) : 1;
      const outward=step(fading,.04,f.gone);
      f.group.scale.setScalar(max(.001,f.length*inward*outward));
      if(f.gone>=fading) { f.group.visible=false; freed[f.id]=age; out=true; }
    }
    if(out) enrol(roster.filter(f=>f.group.visible));
  }

  /** Those the camera sees are handed to the renderer, from the furthest to the nearest. */
  function show(tier:Tier,zoom:number,camera?:Camera,pilot?:Pilot){
    if(camera){
      camera.getWorldDirection(viewing);
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(clip,camera.coordinateSystem);
    }
    for(const {batch} of strains) {
      batch.mesh.count=0;
      batch.breath.value.x=age*5.38;
    }
    visible.length=0;
    for (const f of roster){
      const p=f.group.position;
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
      const {batch}=strains[f.rank];
      const start = batch.mesh.count++ * batch.poses.stride, a = batch.poses.array;
      p.toArray(a,start);a[start+3]=f.group.scale.x;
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
      a[start+18]=f.fins[0]; a[start+19]=f.fins[1]; a[start+20]=f.fins[2]; a[start+21]=f.fins[3];
    }
    const n=visible.length, budget = tier==='high'?56:tier==='medium'?36:21;
    lod = zoom>=3 && n < budget + (lod===0?8:0) ? 0 : zoom>1.53 || n<=2*budget ? 1 : 2;
    for(const {batch,ready} of strains) {
      if(!ready) continue;
      batch.mesh.geometry=batch.meshes[zoom>=4.3&&n<=8&&tier!=='low'?3:lod];
      batch.mesh.visible=batch.mesh.count>0;
      if(batch.mesh.visible) { batch.poses.needsUpdate=true; }
    }
  }
  function update(dt:number,count:number,tier:Tier,zoom:number,camera?:Camera,large:{group:Group}[]=[],pilot?:Pilot){
    swimOn(dt,count,large,pilot);
    show(tier,zoom,camera,pilot);
  }
  return {
    group,fish,update,swim:swimOn,show,
    /** Who should be in the water from now on. `keep` is an animal that must not be the one to go. */
    stock,
    /** Who is in the water, without those already leaving. */
    census,
    /** Get a species ready ahead of time, for example when its portrait comes into view. */
    prepare,
    /** A pinch of food over a point of the surface, or where the tank decides. More mouths, more flakes. */
    ...(food && { feed(x?: number, z?: number) { food.pinch(x, z, Math.round(Math.min(72, 26 + .2*fish.filter(f => f.group.visible).length))); } }),
  };
}
