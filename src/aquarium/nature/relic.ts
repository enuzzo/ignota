import { Surface, PI, abs, cos, noise, sin, step } from './field';
import type { Bed } from './stone';

// A blade grows along a curved fault. Its cross section has a blunt
// weathered back, a narrow lip and fluting parallel to the bedding.
// Separate blades leave open water between the mineral layers.
export function relic(surface:Surface, bed:Bed, x:number, z:number, size:number,
  width:number, depth:number, tilt:number, arc:number, seed:number) {
  const y0=bed(x,z)-.26;
  const phase=21.73*seed;
  const sweep=sin(phase)*.24;
  const cuts=Math.ceil(33+size*15);
  const rows=Math.ceil(42+size*23);
  surface.grid(cuts,rows,(s,t)=>{
    const a=s*PI*2;
    const angle=tilt+arc*t;
    const along=size*(cos(tilt)-cos(angle))/arc;
    const up=size*(sin(angle)-sin(tilt))/arc;
    const c=cos(a), d=sin(a);
    const u=c*.83+d*.34+t*.47;
    const long=noise(u*5+phase,t*4.7);
    const grain=noise(phase+u*16,t*13+long*.37);
    const chip=abs(noise(phase+u*42,t*size*12));
    const joint=abs(noise(phase+t*size*3.7,u*2.4+long*.22));
    const cut=step(.14,.005,joint)*(.052+.04*grain);
    const lip=abs(sin(7*a+.74*long+2*t))**.48;
    const flank=1/Math.max(.86,abs(c),abs(.61*c+.88*d),abs(d-.25*c));
    const shell=(.88+.203*long+.077*grain+.043*chip+.103*lip-1.38*cut)*flank;
    const taper=(1-t)**.54*(1+.16*sin(6*t+phase))*(.78+.22*step(0,.09,t));
    const w=width*shell*taper*(c+.28*d*d+.11*noise(seed,t*12));
    const h=depth*shell*taper*d;
    const px=x+along+cos(angle)*w+h*sweep;
    const py=y0+up-sin(angle)*w;
    const pz=z+h+(t*size*.11)*sin(phase+2*t);
    surface.position.push(px,py,pz);
    surface.traits.push(phase+u*.57,t*size+.27*w,.55+.42*lip+.19*chip-cut,1);
  },true);
}
