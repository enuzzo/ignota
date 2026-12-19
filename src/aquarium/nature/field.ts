import { BufferGeometry, Float32BufferAttribute, type BufferAttribute } from 'three/webgpu';
import { unitAt } from '../../genome/hash';

export const { sin, cos, exp, abs, sqrt, floor, max, min, PI } = Math;
export const saturate = (v: number) => min(1, max(0, v));
export const fade = (v: number) => v * v * (3 - 2 * v);
export const step = (a: number, b: number, x: number) => fade(saturate((x - a) / (b - a)));
export const hill = (x: number, z: number, u: number, v: number, w: number, d: number) =>
  exp(-(((x - u) / w) ** 2 + ((z - v) / d) ** 2));

const field = Float32Array.from({ length: 256 * 256 }, (_, i) => unitAt(7873, i) * 2 - 1);
export function noise(x: number, y: number, mask = 255) {
  const i = floor(x), j = floor(y), u = fade(x - i), v = fade(y - j);
  const a = i & mask, b = (i + 1) & mask, c = (j & mask) * 256, d = ((j + 1) & mask) * 256;
  return (1 - v) * ((1 - u) * field[a + c] + u * field[b + c]) + v * ((1 - u) * field[a + d] + u * field[b + d]);
}

// Independent surfaces can share an indexed draw without sharing their perimeter.
export class Surface {
  position: number[] = [];
  traits: number[] = [];
  faces: number[] = [];
  get count() { return this.position.length / 3; }
  grid(cols: number, rows: number, vertex: (s: number, t: number) => void, reverse = false) {
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const d = this.count;
      vertex(i / cols, j / rows);
      if (!i || !j) continue;
      const a = d - cols - 2, b = a + 1, c = d - 1;
      if (reverse) this.faces.push(a,c,b,b,c,d);
      else this.faces.push(a,b,c,b,d,c);
    }
  }
  geometry(normals = true) {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    if (this.traits.length) geo.setAttribute('traits', new Float32BufferAttribute(this.traits, 4));
    geo.setIndex(this.faces);
    if (normals) geo.computeVertexNormals();
    return geo;
  }
}

const W = 480, D = 200, unit = W / 12;

// An orthographic depth map looking down at the hardscape. Used by the
// planting brush, the school and the static sky visibility bake.
export class Relief {
  readonly height = new Float32Array(W * D).fill(-3);
  raster(geometry: BufferGeometry) {
    const p = geometry.attributes.position, ids = geometry.index!;
    for (let k = 0; k < ids.count; k += 3) {
      const a = ids.getX(k), b = ids.getX(k + 1), c = ids.getX(k + 2);
      const x = (p.getX(a) + 6) * unit, z = (p.getZ(a) + 2.5) * unit;
      const u = (p.getX(b) + 6) * unit, v = (p.getZ(b) + 2.5) * unit;
      const s = (p.getX(c) + 6) * unit, t = (p.getZ(c) + 2.5) * unit;
      const endX = min(W - 1, max(x, u, s)), endZ = min(D - 1, max(z, v, t));
      const det = (u - x) * (t - z) - (v - z) * (s - x);
      if (abs(det) < 1e-7) continue;
      const y = p.getY(a), dy = p.getY(b) - y, ey = p.getY(c) - y;
      for (let j = max(0, Math.ceil(min(z, v, t))); j <= endZ; j++) {
        for (let i = max(0, Math.ceil(min(x, u, s))); i <= endX; i++) {
          const l = ((i - x) * (t - z) - (j - z) * (s - x)) / det;
          const r = ((j - z) * (u - x) - (i - x) * (v - z)) / det;
          if (l < -1e-6 || r < -1e-6 || l + r > 1.000001) continue;
          this.height[i + W * j] = max(this.height[i + W * j], y + dy * l + ey * r);
        }
      }
    }
  }
  top(x: number, z: number) {
    return this.height[min(W - 1, max(0, Math.round((x+6)*unit))) + min(D - 1, max(0, Math.round((z+2.5)*unit))) * W];
  }
  // Maximum forward extent at each height, expanded by a body radius.
  // A swimmer approaching sideways needs to see the face before its nose
  // crosses a thin outcrop. Bake once, query in constant time.
  front() {
    const h = 112, field = new Float32Array(W*h).fill(-2.5);
    const envelope = new Float32Array(W*h);
    for (let x=0;x<W;x++) {
      for (let z=0;z<D;z++) {
        const i = min(h-1,Math.ceil((this.height[z*W+x]+2.8)*20));
        if (i>=0) field[i*W+x] = (z+1)/unit-2.5;
      }
      for (let y=h-2;y>=0;y--) field[y*W+x] = max(field[y*W+x],field[(y+1)*W+x]);
    }
    for (let y=0;y<h;y++) for(let x=0;x<W;x++) {
      let depth=-2.5;
      for (let i=-14;i<=14;i++) {
        const z=field[max(0,y-3)*W + min(W-1,max(0,x+i))];
        depth=max(depth,z+sqrt(.36*.36-(i/unit)**2));
      }
      envelope[y*W+x]=depth;
    }
    return (x:number,y:number) => envelope[min(W-1,max(0,Math.round((x+6)*unit)))+W*max(0,min(h-1,floor((y+2.8)*20)))];
  }
  access(x: number, y: number, z: number) {
    let sky = 0;
    for (let j = 0; j < 8; j++) {
      const dx = directions[j * 2], dz = directions[j * 2 + 1];
      let horizon = 0;
      for (let r = .074; r < 1.8; r *= 2.24) {
        const rise = this.top(x + dx * r, z + dz * r) - y;
        horizon = max(horizon, (rise - .019) / (r + max(0, rise) + .036));
      }
      sky += (1 - horizon) ** 2;
    }
    return .09 + .91 * sky / 8;
  }
  bake(geo: BufferGeometry) {
    const p = geo.attributes.position, n = geo.attributes.normal, traits = geo.attributes.traits as BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const sky = this.access(p.getX(i) + .051 * n.getX(i), p.getY(i) + .028, p.getZ(i) + .051 * n.getZ(i));
      traits.setW(i, sky);
    }
  }
}
const directions = Array.from({ length: 16 }, (_, i) => (i % 2 ? sin : cos)(floor(i/2) * PI / 4));
