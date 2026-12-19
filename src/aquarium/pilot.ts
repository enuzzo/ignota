import { Vector3, type Group } from 'three/webgpu';
import type { Animal } from './view';

const { abs, atan2, exp, cos, sin, min, max, hypot, sign } = Math;
const limit = (x:number, range:number) => max(-range, min(range,x));
const signed = (x:number) => atan2(sin(x),cos(x));
const axes = ['x','z','y'] as const;
type Axis = typeof axes[number];

export interface Habitat {
  bed: (x:number,z:number)=>number;
  gap: (x:number,y:number,z:number,radius:number)=>number;
}

// A player borrows an actual animal. Its transform, velocity and visual
// presence to other fish must survive both changes of control.
export class Pilot {
  target?: Animal;
  manual = false;
  forward = 0;
  side = 0;
  bearing = 0;
  elevation = 0;
  yaw = 0;
  pitch = 0;
  roll = 0;
  rate = 0;
  speed = 0;
  velocity = new Vector3();
  private impulse = new Vector3();
  private avoid = new Vector3();
  private phase = 0;
  private observing=true;
  private gaze=new Vector3();
  private radius = .1;

  constructor(private habitat: Habitat) {}

  get active(){return !!this.target}
  controls(group:Group) {return this.manual && this.target?.group === group;}

  board(animal?:Animal) {
    this.target=animal;
    this.school();
    if(!animal)return;
    this.yaw = animal.group.rotation.y;
    this.pitch = animal.group.rotation.z;
    this.roll = animal.group.rotation.x;
    this.radius = .041 + animal.group.scale.x*.426;
    this.rate=0;
    this.velocity.set(0,0,0);
  }

  school() {
    this.manual=false;
    this.observing=true;
    this.side=this.forward=this.elevation=this.bearing=0;
  }

  look(x:number,y:number) {
    if(!x && !y)return;
    this.observing=false;
    this.bearing=signed(this.bearing+x);
    this.elevation=limit(this.elevation+y,1.37);
  }

  take() {
    const a=this.target;
    if(!a || this.manual)return;
    this.manual=true;
    this.bearing=signed(this.yaw+this.bearing);
    this.elevation=limit(this.pitch+this.elevation,1.37);
    this.velocity.set(.33,0,0).applyQuaternion(a.group.quaternion);
  }

  get heading(){return this.manual?this.bearing:this.yaw+this.bearing}
  get inclination(){return this.manual?this.elevation:limit(this.pitch+this.elevation,1.41)}

  private clearance(p:Vector3) {
    const radius=this.radius;
    return min(radius, 6-abs(p.x),2.5-abs(p.z),2.68-p.y,p.y-this.habitat.bed(p.x,p.z),
      this.habitat.gap(p.x,p.y,p.z,radius));
  }

  // Resolve components independently to slide along the glass. A large
  // swimmer already closer than its turning radius can always move away.
  private displace(p:Vector3,axis:Axis,dt:number) {
    const value=this.velocity[axis];
    if(abs(value)<1e-6)return;
    const from=p[axis], gap=this.clearance(p);
    p[axis]+=value*dt;
    if(this.clearance(p)<gap-1e-6) {
      p[axis]=from;
      this.velocity[axis]=0;
    }
  }

  step(dt:number, animals:Animal[]) {
    if(!this.target)return;
    const g = this.target.group, a = g.rotation;
    const length=g.scale.x;
    this.phase+=dt*4.6;
    if(!this.manual) {
      this.yaw+=signed(a.y-this.yaw)*(1-exp(-dt*11));
      this.pitch+=(a.z-this.pitch)*(1-exp(-dt*7));
      this.roll+=(a.x-this.roll)*(1-exp(-dt*6));
      // Keep the school in the visual field. A distant animal subtends
      // a smaller angle than a neighbour. Let the user break fixation
      // without taking the animal out of its autonomous gait.
      if(this.observing) {
        const c=cos(this.yaw),s=sin(this.yaw);
        const p=g.position;
        const gaze=this.gaze.set(c*.88,-.224,-s*.88-.627);
        for(const other of animals) {
          if(!other.group.visible || other.group===g || !other.genome.plan.pisces)continue;
          const o=other.group.position;
          const dx=o.x-p.x,dy=o.y-p.y,dz=o.z-p.z;
          const d2=dx*dx+dy*dy+dz*dz;
          if(d2>12 || d2<.001)continue;
          const d=Math.sqrt(d2);
          const weight=max(0,.64+(dx*c-dz*s)/d)*other.group.scale.x/(d*(.42+d2));
          gaze.x+=dx*weight;gaze.y+=dy*weight;gaze.z+=dz*weight;
        }
        const seek=limit(signed(atan2(-gaze.z,gaze.x)-this.yaw),1.12);
        const vertical=limit(atan2(gaze.y,hypot(gaze.x,gaze.z))*.71-.125,.54);
        const fix=1-exp(-dt*3.85);
        this.bearing+=(seek-this.bearing)*fix;
        this.elevation+=(vertical-this.elevation)*fix;
      }
      return;
    }
    const p=g.position;
    // Saccades of the eye lead the turn. Shoulders and peduncle follow.
    const angle=signed(this.bearing-this.yaw);
    const turn=limit(angle*(1-exp(-dt*9)),dt*(4.7-1.18*length));
    this.yaw=signed(this.yaw+turn);
    this.rate+=(turn/max(.001,dt)-this.rate)*(1-exp(-dt*9));
    this.pitch+=(this.elevation*.84-this.pitch)*(1-exp(-dt*7.8));
    this.roll+=(limit(-this.rate*.061,.23)-this.side*.1-this.roll)*(1-exp(-dt*7.6));
    a.set(this.roll,this.yaw,this.pitch);
    const c=cos(this.yaw),s=sin(this.yaw);
    const span=1/max(1,hypot(this.forward,this.side));
    const pace=(.79+.81*min(.97,length))*span;
    const drive=pace*this.forward*(this.forward<0?.54:1)*(.96+.095*sin(this.phase));
    const scull=pace*this.side*.71;
    const h=drive*cos(this.elevation);
    this.impulse.set(c*h + s*scull,drive*sin(this.elevation),-s*h + c*scull);
    this.avoid.setScalar(0);
    for(const other of animals) {
      const o=other.group;
      if(g===o||!o.visible)continue;
      const r=length*.24+.245*o.scale.x;
      const d2=o.position.distanceToSquared(p);
      if(d2>=r*r) continue;
      const d=Math.sqrt(d2);
      const strength=(r-d)*4/(d+.001);
      this.avoid.x+=(p.x-o.position.x)*strength;
      this.avoid.y+=(p.y-o.position.y)*strength;
      this.avoid.z+=(p.z-o.position.z)*strength;
    }
    this.impulse.add(this.avoid.clampLength(0,.62));
    this.velocity.lerp(this.impulse, 1-exp(-dt*(this.impulse.lengthSq()>.05?5.67:6.44)));
    for(const axis of axes) this.displace(p,axis,dt);
    this.speed=this.velocity.length();
  }
}

// The first input takes over the animal, while looking alone leaves its
// own swimming decisions intact. The pad and keyboard use the same axes.
export function swimInput(canvas:HTMLCanvasElement, pilot:Pilot, manual:(on:boolean)=>void) {
  const keys=new Set<string>();
  const bindings=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'];
  const touch=document.createElement('div');
  touch.id='swim-pad';
  touch.innerHTML='<i></i>';
  document.body.append(touch);
  let pad=-1, gaze=-1, px=0,py=0, ox=0,oy=0;
  let anchor=false, edge=0;
  const knob=touch.querySelector('i')!;
  const clear=()=>{
    keys.clear();
    pilot.side=pilot.forward=edge=0;
    pad=gaze=-1;
    anchor=false;
    touch.classList.remove('active');
    knob.style.transform='';
  };
  function take() {
    if(!pilot.manual){pilot.take();manual(true)}
  }
  function key(e:KeyboardEvent,on:boolean){
    if(!pilot.active || e.metaKey||e.ctrlKey||e.altKey || !bindings.includes(e.code))return;
    e.preventDefault();e.stopPropagation();
    if(on){keys.add(e.code);take()}else keys.delete(e.code);
    const axis=(k:string,a:string)=>Number(keys.has('Key'+k)||keys.has('Arrow'+a));
    pilot.forward=axis('W','Up')-axis('S','Down');
    pilot.side=axis('D','Right')-axis('A','Left');
  }
  addEventListener('keydown',e=>key(e,true),true);
  addEventListener('keyup',e=>key(e,false),true);
  addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  function down(e:PointerEvent) {
    if(!pilot.active)return;
    e.stopImmediatePropagation();e.preventDefault();
    const x=e.clientX,y=e.clientY;
    canvas.setPointerCapture(e.pointerId);
    if(e.pointerType!=='mouse' && x<innerWidth*.46 && pad===-1) {
      pad=e.pointerId;ox=x;oy=y;
      touch.style.left=x+'px';touch.style.top=y+'px';
      touch.classList.add('active');
    } else {
      gaze=e.pointerId;
      px=x;py=y;anchor=true;
    }
  }
  function move(e:PointerEvent) {
    if(!pilot.active)return;
    e.stopImmediatePropagation();
    const x=e.clientX,y=e.clientY;
    if(e.pointerId===pad) {
      const dx=x-ox,dy=y-oy,r=hypot(dx,dy);
      if(r>4)take();
      const amp=max(0,min(1,(r-4)/39))/max(1,r);
      pilot.forward=-dy*amp;pilot.side=dx*amp;
      knob.style.transform='translate('+dx*amp*39+'px,'+dy*amp*39+'px)';
      return;
    }
    const mouse=e.pointerType==='mouse';
    if(!mouse && e.pointerId!==gaze)return;
    if(anchor) {
      const k=(mouse?4.3:4.97)/max(360,min(innerWidth,innerHeight*1.46));
      pilot.look((px-x)*k,(py-y)*k*.88);
    }
    px=x;py=y;anchor=true;
    const dist=min(x,innerWidth-x);
    edge=mouse&&dist<24 ? sign(innerWidth/2-x)*(1-dist/24)**2 : 0;
  }
  function up(e:PointerEvent) {
    if(!pilot.active)return;
    e.stopImmediatePropagation();
    if(e.pointerId===pad){
      pad=-1;pilot.forward=pilot.side=0;
      touch.classList.remove('active');knob.style.transform='';
    }
    if(e.pointerId===gaze){gaze=-1;anchor=e.pointerType==='mouse'}
  }
  canvas.addEventListener('pointerdown',down,true);
  canvas.addEventListener('pointermove',move,true);
  canvas.addEventListener('pointerup',up,true);
  canvas.addEventListener('pointercancel',up,true);
  canvas.addEventListener('pointerleave',()=>{edge=0;if(gaze===-1)anchor=false});
  canvas.addEventListener('wheel',e=>{
    if(pilot.active){e.preventDefault();e.stopImmediatePropagation()}
  },{capture:true,passive:false});
  return {clear,step(dt:number){if(edge && pilot.active)pilot.look(edge*dt*1.93,0)}};
}
