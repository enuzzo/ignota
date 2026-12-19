import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three/webgpu';
import { texture } from 'three/tsl';
import type { N } from '../../tsl';

export const joints=24;
const { PI, sin, cos, sqrt, max, min }=Math;
const ds=1/joints;
// Interpolate a length-normalised excursion envelope. Keep the skull
// stiff, and spread a late steering impulse along the posterior trunk.
const envelope=new Float64Array(joints+1);
const hinge=new Float64Array(joints+1);
const lag=new Float64Array(joints+1);
for(let i=0;i<=joints;i++) {
  const u=i*ds;
  const t=min(1,max(0,(u-.185)/.33));
  envelope[i]=.5*(.05-.13*u+.28*u*u)*t*t*(3-2*t);
  lag[i]=max(0,(u-.17)/.83);
  hinge[i]=1.13*lag[i]**1.21;
}

// Each row is an inextensible spine. Store a centre and a local frame
// at each joint. The GPU then skins every density of the same fish from
// the same row, including the separate transparent pass for the fins.
export function spinalTable(capacity:number, wavelength:number) {
  const row=(joints+1)*4;
  const data=new Float32Array(capacity*row);
  const map=new DataTexture(data,joints+1,capacity,RGBAFormat,FloatType);
  map.minFilter=map.magFilter=NearestFilter;
  const uv=texture(map) as N;
  const stride=2*PI/wavelength;
  const xSin=Float64Array.from(envelope,(a,i)=>a*sin(i*ds*stride));
  const xCos=Float64Array.from(envelope,(a,i)=>a*cos(i*ds*stride));
  function write(id:number, phase:number, effort:number, bend:number, curl:number) {
    const start=id*row;
    const c=cos(phase)*effort,s=sin(phase)*effort;
    let x=0,z=0,last=0,mid=0;
    for(let i=1;i<=joints;i++) {
      const lateral=c*xSin[i]-s*xCos[i];
      const dz=(lateral-last)*joints;
      last=lateral;
      const dx=sqrt(max(0,1-dz*dz));
      const yaw=hinge[i]*(bend+(curl-bend)*lag[i]);
      const a=cos(yaw),b=sin(yaw);
      const tx=dx*a-dz*b,tz=dz*a+dx*b;
      x-=tx*ds; z+=tz*ds;
      const k=start+4*i;
      data[k]=x;data[k+1]=z;
      data[k+2]=tx;data[k+3]=tz;
      if(i===joints/2)mid=lateral;
    }
    data[start]=0;data[start+1]=0;data[start+2]=1;data[start+3]=0;
    const mx=data[start+joints*2],mz=data[start+joints*2+1]-mid;
    for(let i=0;i<=joints;i++) {
      const k=start+i*4;
      data[k]-=mx;data[k+1]-=mz;
      if(i===joints)break;
      const tx=data[k+2]+data[k+6],tz=data[k+3]+data[k+7];
      const gain=1/sqrt(tx*tx+tz*tz);
      data[k+2]=tx*gain;data[k+3]=tz*gain;
    }
  }
  return {data,uv,write,upload(){map.needsUpdate=true}};
}
