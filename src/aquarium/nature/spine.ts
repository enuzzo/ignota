// Historical motion study for tools/aquarium-traces.mjs only. Live fish use fish.ts.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three/webgpu';
import { texture } from 'three/tsl';
import type { N } from '../../tsl';

import { joints, type Stroke } from './stroke';
export { joints } from './stroke';
const { sin, cos, sqrt, max } = Math;
const ds=1/joints;

// A change of heading recruits the shoulder first, then the peduncle.
// Weight the front and back in opposite directions around the viscera.
const lag=Float64Array.from({length:joints},(_,i)=>max(0,((i+.5)*ds-.18)/.82));
const hinge=lag.map(t=>t*t*(3-2*t));
// Each row is an inextensible spine. Store a centre and a local frame
// at each joint. The GPU then skins every density of the same fish from
// the same row, including the separate transparent pass for the fins.
export function spinalTable(capacity:number) {
  const row=(joints+1)*4;
  const data=new Float32Array(capacity*row);
  const map=new DataTexture(data,joints+1,capacity,RGBAFormat,FloatType);
  map.minFilter=map.magFilter=NearestFilter;
  const uv=texture(map) as N;
  function write(id:number, stroke:Stroke, bend:number, curl:number) {
    const start=id*row;
    let x=0,z=0;
    for(let i=0;i<joints;i++) {
      const t=hinge[i];
      const steer=(1.46*t-.32)*(bend+(curl-bend)*t);
      const angle=steer+stroke.angle(i)*(1-.48*Math.abs(steer));
      const tx=cos(angle),tz=sin(angle);
      x-=tx*ds; z+=tz*ds;
      const k=start+4*(i+1);
      data[k]=x;data[k+1]=z;
      data[k+2]=tx;data[k+3]=tz;
    }
    data[start]=0;data[start+1]=0;
    data[start+2]=data[start+6];data[start+3]=data[start+7];
    // Keep the visual centre of mass near 3/8 length. A tail stroke
    // must not drag the skull back and forth by shortening the body.
    const mx=data[start+36]+.125,mz=data[start+37];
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
