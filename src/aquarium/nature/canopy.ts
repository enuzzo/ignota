import { Data3DTexture, LinearFilter, RedFormat, type BufferGeometry } from 'three/webgpu';
import { texture3D, vec3 } from 'three/tsl';
import type { N } from '../../tsl';

const unit=16, w=12*unit, d=5*unit, h=88;
const area=w*d;
let volume:Data3DTexture;

// Bake transmittance once, in the volume of water. This gives a shadow
// to an overhang and lets a fish enter the shade. It costs one filtered
// texture sample at run time, and no readback or per-frame shadow pass.
function lightVolume() {
  if(!volume) {
    volume=new Data3DTexture(new Uint8Array(area*h),w,d,h);
    volume.format=RedFormat;
    volume.minFilter=volume.magFilter=LinearFilter;
    volume.needsUpdate=true;
  }
  return volume;
}
export function canopy(p:N):N {
  const uv=p.xzy.mul(vec3(1/12,1/5,unit/h)).add(vec3(.5,.5,.5+1.16/h));
  return (texture3D as N)(lightVolume(),uv).r;
}

// A shared voxel grid for light transport and navigation. The grid
// preserves gaps below branches that a single height field would seal.
export function enclosure(hard:BufferGeometry[], leaves:BufferGeometry[] = []) {
  const {abs,max,ceil,floor}=Math;
  const density=new Uint8Array(area*h);
  // Sample large triangles more often so thin oblique sheets remain
  // continuous. A leaf absorbs only a fraction of the incident light.
  function raster(geo:BufferGeometry,opacity:number){
    const p=geo.attributes.position, ids=geo.index!;
    for(let k=0;k<ids.count;k+=3) {
      const a=ids.getX(k),b=ids.getX(k+1),c=ids.getX(k+2);
      const x=(p.getX(a)+6)*unit, y=p.getY(a)*unit+h/2, z=(p.getZ(a)+2.5)*unit;
      const u=(p.getX(b)-p.getX(a))*unit, v=(p.getY(b)-p.getY(a))*unit, t=(p.getZ(b)-p.getZ(a))*unit;
      const l=(p.getX(c)-p.getX(a))*unit, m=(p.getY(c)-p.getY(a))*unit, n=(p.getZ(c)-p.getZ(a))*unit;
      const samples=max(1,ceil(max(abs(u),abs(v),abs(t),abs(l),abs(m),abs(n))*1.7));
      for(let j=0;j<=samples;j++) for(let i=0;i<=samples-j;i++){
        const s=i/samples, q=j/samples;
        const X=floor(x+s*u+q*l),Y=floor(y+s*v+q*m),Z=floor(z+s*t+q*n);
        if(X<0||X>=w||Y<0||Y>=h||Z<0||Z>=d)continue;
        const offset=X+Z*w+Y*area;
        density[offset]=max(density[offset],opacity);
      }
    }
  }
  for(const geo of hard) raster(geo,232);
  for(const geo of leaves) raster(geo,38);
  // Minimise the gap to the nearest solid voxel centre. Only points
  // within the clearance radius can affect the proposed displacement.
  function gap(x:number,y:number,z:number,limit:number) {
    const X = (x+6)*unit-.5, Y = y*unit+h/2-.5, Z=(z+2.5)*unit-.5;
    const r = limit*unit;
    let d2=r*r;
    for(let j=max(0,ceil(Y-r));j<h && j<=Y+r;j++) {
      const dy=(j-Y)**2;
      if(dy>=d2)continue;
      for(let k=max(0,ceil(Z-r));k<d && k<=Z+r;k++) {
        const dt=dy+(k-Z)**2;
        if(dt>=d2)continue;
        const start=j*area+k*w;
        for(let i=max(0,ceil(X-r));i<w && i<=X+r;i++) {
          if(density[start+i]<128)continue;
          d2=Math.min(d2,dt+(i-X)**2);
        }
      }
    }
    return Math.sqrt(d2)/unit;
  }
  return {density,gap};
}
export function skylight(hard:BufferGeometry[], leaves:BufferGeometry[]) {
  const {min,round,abs}=Math;
  const {density,gap}=enclosure(hard,leaves);
  // A large diffused luminaire above and to the left. Each horizontal
  // slice receives the filtered flux transmitted by the preceding slice.
  const store=new Float32Array(area*h);
  const curl=new Float32Array(area*h);
  const lights=[
    [-.67,.39,.19], [-.47,.25,.21], [-.36,.11,.15], [-.18,-.13,.14],
    [.04,.32,.13], [.31,.23,.108], [.52,-.21,.072],
  ];
  for(const [dx,dz,power] of lights) {
    const sx=dx<0?-1:1, sz=dz<0?-w:w;
    const a=abs(dx),b=abs(dz);
    curl.fill(1,area*(h-1));
    for(let y=h-1;y>=0;y--) {
      const plane=y*area;
      for(let j=0;j<d;j++) for(let i=0;i<w;i++){
        const k=plane+j*w+i;
        const ix=i===0||i===w-1?0:sx,iz=j===0||j===d-1?0:sz;
        const above=k+area;
        const energy=y===h-1?1:
          (1-b)*((1-a)*curl[above]+a*curl[above+ix]) + b*((1-a)*curl[above+iz]+a*curl[above+ix+iz]);
        store[k]+=power*energy;
        curl[k]=energy*(1-density[k]/255);
      }
    }
  }
  const volume=lightVolume();
  const image=volume.image.data as Uint8Array;
  for(let i=0;i<store.length;i++) image[i]=round(255*min(1,store[i]));
  volume.needsUpdate=true;
  return gap;
}
