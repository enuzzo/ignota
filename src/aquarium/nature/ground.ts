import { DoubleSide, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, float, mix, normalWorld, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import type { Fresh } from '../catalog';
import type { N } from '../../tsl';
import { unitAt } from '../../genome/hash';
import { Relief, Surface, abs, hill, min, max, noise, sin, step, sqrt } from './field';
import { daylight, grain, tile } from './daylight';
import type { Bed } from './stone';

export function channel(x: number,z: number) {
  const centre = 1.25 + .62 * sin(z * 1.61 + .55) - .47 * z;
  return abs(x - centre + noise(x*6,z*6)*.08) - (.33 + max(0,z + 2.45)**1.48 * .32);
}

export function slope(layout: Fresh): Bed {
  return (x,z) => {
    const rear = (2.5 - z) * .2;
    const swell = .057 * noise(x*1.19,z*1.71) + .027 * noise(x*3.86,z*2.7) + .009 * noise(x*12,z*16);
    const mounds = layout === 'sanzon'
      ? .96 * hill(x,z,2.32,-.96,2.36,2.06) + .38 * hill(x,z,-2.21,-.35,2.25,1.66)
        + .17 * hill(x,z,-4.96,.81,1.86,.77) + .13 * hill(x,z,.06,1.16,1.76,.77)
      : layout === 'iwagumi'
      ? .99 * hill(x,z,-2.86,-.89,2.32,1.69) + .76 * hill(x,z,3.98,-1,2.1,1.82)
        + .29 * hill(x,z,-.9,.27,1.13,1.01) + .25 * hill(x,z,1.54,.79,1.01,1.23)
        + .12 * hill(x,z,-3.85,1.63,1.08,.52)
      : (.53 * hill(x,z,-3.63,-.31,2.1,1.5) + .35 * hill(x,z,4.6,-.82,2,1.6)
        + .46 * step(.02,.91,channel(x,z))) * step(2.4,.7,z);
    return -2.455 + .48 * rear + .28 * rear**2 + mounds*step(2.56,1.72,z) + swell*(.17 + .83*step(2.5,2.07,z));
  };
}

// A seamless layer of irregular soil pellets. The same surface works for
// the cut through the substrate and for the isolated grains seen from above.
function gravel() {
  const n = 512, cells = 32;
  return tile(n,(x,y,i,data) => {
    const u = x * cells / n, v = y * cells / n;
    let high = -1, light = 0, tint = 0;
    for (let j = Math.floor(v)-1; j <= Math.floor(v)+1; j++) for (let k = Math.floor(u)-1; k <= Math.floor(u)+1; k++) {
      const id = (j & 31)*32 + (k & 31);
      const r = .38 + .32 * unitAt(440,id);
      const a = (u - k - .12 - .76 * unitAt(441,id))/r;
      const b = (v - j - .1 - .81 * unitAt(442,id)) / (r * (.69 + .33 * unitAt(443,id)));
      const d = 1 - a*a - b*b;
      if (d < 0) continue;
      const c = sqrt(d);
      const top = c + unitAt(444,id) * .43;
      if (top < high) continue;
      high = top;
      tint = unitAt(445,id);
      light = min(1,max(0,c*.58 + .53*b - .26*a));
    }
    data[i] = 255 * light;
    data[i+1] = 255 * tint;
    data[i+2] = 255 * min(1,max(0,high));
    data[i+3] = 255 * unitAt(346,i);
  });
}

export function ground(layout: Fresh, bed: Bed, relief: Relief) {
  const floor = new Surface();
  const vertex = (x: number, z: number, drop: number) => {
    const top = bed(x,z), y = top * (1-drop) - 2.701*drop;
    floor.position.push(x,y,z);
    floor.traits.push(layout !== 'ryuboku' ? 1 : step(-.02,.21, channel(x,z)),top-y,noise(x,z),1);
  };
  floor.grid(276,120,(s,t)=>vertex((s-.5)*12, 2.5-t*5, 0));
  floor.grid(276,3,(s,t)=>vertex((s-.5)*12, 2.5, 1-t));
  const geo = floor.geometry();
  relief.bake(geo);
  const mat = new MeshBasicNodeMaterial({side:DoubleSide});
  const p:N = positionWorld, a:N = attribute('traits','vec4'), n:N = normalWorld;
  const wall = n.z.max(0).pow(4);
  const uv = vec2(p.x,mix(p.z.negate(),p.y,wall));
  const pellets = gravel();
  const loam = pellets.sample(uv.mul(1.18));
  const sand = pellets.sample(uv.mul(3.67));
  const grit = grain(uv.mul(1.23));
  const seed = loam.r.mul(.65).add(.2).mul(loam.b.mul(.76).add(.24)).mul(loam.g.add(.41));
  const soil = mix(vec3(.094,.058,.04),vec3(.216,.183,.152), smoothstep(.79,1,loam.g)).mul(seed);
  const carpet = vec3(.064,.164,.011).mul(grit.r.pow(2).mul(2.3).add(.24));
  const turf = smoothstep(.12,.36,float(2.5).sub(p.z).add(grit.g.mul(.27)));
  const earth = mix(soil,carpet,float(1).sub(wall).mul(a.x).mul(turf).mul(.72));
  const gritLight = sand.r.mul(.83).add(sand.g.mul(.73)).add(grit.r.mul(.45)).add(.07);
  const quartz = vec3(.69,.568,.418).mul(gritLight).mul(grit.g.mul(.59).add(.71));
  const base = mix(quartz,earth,a.x).mul(grit.a.mul(.4).add(.8));
  const shade = a.w.mul(float(1).sub(smoothstep(.012,.38,a.y).mul(.74)));
  mat.colorNode = daylight(base,shade,n.dot(vec3(-.25,.961,.119)).max(0),.62).add(soil.mul(wall).mul(.19).mul(a.x));
  const mesh = new Mesh(geo,mat);
  mesh.name = 'Substrate';
  return mesh;
}
