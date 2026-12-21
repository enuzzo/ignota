import { DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, type BufferGeometry } from 'three/webgpu';
import { attribute, mix, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import type { Graft } from './batch';

// Local specimen study. Each atlas is two 256px orthographic flanks, front then back.
// RGB stores square-root linear pigment. A stores outward depth at 500 units per unit
// in the reconstruction's normalized coordinates. Zero marks empty space.
const size = 256;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
function ramp(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

async function read(id: string) {
  const response = await fetch('/review/flito/' + id + '.bin');
  const data = new Uint8Array(await response.arrayBuffer());
  if (!response.ok || data.length !== 8 * size * size) throw new Error('Missing flank atlas for ' + id);
  const map = new DataTexture(data, size, size * 2);
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return { data, map };
}

// Smooth over a small patch so a stray antenna in the donor cannot pull out a spike.
function relief(data: Uint8Array, u: number, v: number, back: boolean) {
  const x = (u + 1) * 128, y = (v + 1) * 128;
  let weight = 0, sum = 0;
  for (let j = Math.floor(y) - 2; j <= y + 2; j++) {
    for (let i = Math.floor(x) - 2; i <= x + 2; i++) {
      const w = Math.max(0, 4 - (x - i) ** 2 - (y - j) ** 2);
      const depth = data[4 * ((back ? 65536 : 0) + j * size + i) + 3];
      if (depth && w) {
        sum += depth * w;
        weight += w;
      }
    }
  }
  return weight ? sum / (500 * weight) : 0;
}

function register(geo: BufferGeometry, shrimp: boolean, data: Uint8Array) {
  const { position: pos, traits } = geo.attributes;
  const coords = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const part = traits.getX(i);
    if (shrimp ? part !== 1 && part !== 2 && part !== 7 : part !== 1 && part !== 2) continue;
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let u: number, v: number, side: number, amount: number;
    if (shrimp) {
      // Register the eye, the pleural joint and the telson. Follow the bend of
      // the abdomen instead of stamping the donor's straight axis on the fan.
      const end = ramp(-0.13, -0.39, x);
      u = x * 1.73 - 0.108;
      v = part === 7 ? -0.07 + z * .26 : -0.152 + 0.095 * end + traits.getZ(i) * (0.134 - 0.092 * end);
      side = ramp(-0.025, 0.025, z);
      amount = part === 7 ? .39 : .73;
      if (part !== 7) {
        const d = relief(data, u, v, z < 0);
        const taper = ramp(-.38, -.27, x) * ramp(.302, .222, x);
        const ratio = clamp((d / 1.73 - Math.abs(z) + .019) / .038) - .5;
        const arch = ramp(.125, .245, y);
        const swell = taper * (.085 + .27 * ratio);
        pos.setXYZ(i, x, y + taper * arch * (.009 - end * .005) - .006 * end, z * (1 + swell));
      }
    } else {
      // Remove shell lean to locate each side. Inner whorls retain the recessed
      // centre, and the rolled lip and its mantle keep their common boundary.
      const arc = traits.getY(i);
      const s = Math.sin(traits.getZ(i) * Math.PI * 2);
      side = ramp(-.38, .38, -s);
      u = -.335 + (x + .133) * 1.52;
      const lateral = y - .561 + .148 * (z - .148 * (y - .29));
      const aperture = ramp(-2.9, 0, arc);
      v = .182 + lateral * 1.39 - .134 * aperture;
      u -= .112 * aperture;
      amount = part === 2 ? .32 : (.25 + .50 * ramp(-11, -3, arc)) * (.6 + .4 * ramp(0, -.68, arc));
      if (part === 1 && arc < -.04) {
        const outer = ramp(-9, -3.4, arc) * ramp(-.04, -1, arc);
        const d = relief(data, u, v, s > 0);
        const shape = outer * (clamp((d - .16) / .25) - .28);
        const radius = 1 + .07 * shape;
        pos.setXYZ(i, -.133 + (x + .133) * radius, .561 + (y - .561) * radius,
          z - s * (.032 * shape + .012 * outer));
      }
    }
    coords.set([clamp((u + 1) * .5 + .5 / size), clamp((v + 1) * .5 + .5 / size) * .5, side, amount], i * 4);
  }
  geo.setAttribute('flank', new Float32BufferAttribute(coords, 4));
  geo.computeVertexNormals();
}

export async function loadGraft(): Promise<Graft> {
  const [gravel, amber] = await Promise.all([read('gravel'), read('amber')]);
  return (geo, shrimp) => {
    const { data, map } = shrimp ? gravel : amber;
    register(geo, shrimp, data);
    return (ink: N, cell: N, spot: N) => {
      const uv: N = attribute('flank', 'vec4');
      const front: N = texture(map, uv.xy);
      const rear: N = texture(map, uv.xy.add(vec2(0, .5)));
      const sample: N = mix(rear, front, uv.z);
      const donor = sample.rgb.pow2();
      const grit = cell.r.mul(.36).add(spot.g.mul(.28)).add(.71);
      const live = uv.w.mul(smoothstep(.003, .03, sample.a));
      if (shrimp) {
        // Preserve nacre between the red markings. Chromatic contrast in
        // the donor controls breaks in the cuticle and the saddle edges.
        const red = smoothstep(.061, .252, donor.r.sub(donor.g.mul(1.35)).add(cell.g.sub(.5).mul(.09)));
        const calcium = vec3(.89, .818, .688).mul(donor.g.mul(1.7).add(.59));
        const crimson = donor.mul(vec3(1.82, .29, .34)).add(vec3(.073, .001, .002));
        const overlay = mix(calcium, crimson, red).mul(grit);
        const saddle = smoothstep(.05, .24, ink.g);
        return mix(ink, overlay, live.mul(saddle.mul(-.78).add(1)));
      }
      // Compress the highlights already present in the photograph. Let the
      // aquarium light supply the wet reflection as the viewing angle changes.
      const base = donor.mul(vec3(1.49, 1.25, 1.01)).div(donor.r.mul(1.68).add(.68));
      const honey = base.mul(grit).mul(spot.r.mul(.41).add(.83));
      return mix(ink, honey.mul(ink.r.mul(.47).add(.86)), live);
    };
  };
}
