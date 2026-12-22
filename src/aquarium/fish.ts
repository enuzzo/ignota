import type { Species } from './species';
import {
  DoubleSide,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  Vector4,
} from 'three/webgpu';
import {
  Fn,
  abs,
  attribute,
  cos,
  dot,
  float,
  fract,
  fwidth,
  length,
  mix,
  normalView,
  normalWorld,
  positionGeometry,
  positionViewDirection,
  sin,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import { plateId, proportions, silhouette, type Tetra } from './anatomy';
import { plateOf } from './specimen';
import { pelt } from './pelt';
import { circuli, irisFibres } from './integument';
import { characin } from './nature/tetra';
export { silhouette } from './anatomy';
import { fishPalette } from '../creature/pisces';
import { buildPalette, oklch } from '../creature/palette';
import { fishForm } from '../genome/collection';
import type { Genome } from '../genome/genome';
import type { N } from '../tsl';
import { unitAt } from '../genome/hash';
import { fishMotion } from './fishMotion';
import { cruisingWave, petitellaWave, swimVertex, type WaveShape } from './swimVertex';
export { swimWeights } from './swimVertex';
import { illuminate } from './light';

// Granular pigment, irregularities in the reflective layer, and freckles.
// The channels tile independently of anatomy, and disappear into their
// local mean at tank distance. All members share the same mip chain.
function tissueMap() {
  const size = 256,
    pixels = new Uint8Array(size * size * 4);
  const noise = Float32Array.from({ length: size * size }, (_, i) => unitAt(9471, i));
  const field = (x: number, y: number, scale: number) => {
    const u = x / scale,
      v = y / scale,
      i = Math.floor(u),
      j = Math.floor(v);
    const r = u - i,
      t = v - j;
    const read = (x: number, y: number) => noise[((x * scale) & 255) + 256 * ((y * scale) & 255)];
    return (1 - t) * (read(i, j) * (1 - r) + read(i + 1, j) * r) + t * (read(i, j + 1) * (1 - r) + read(i + 1, j + 1) * r);
  };
  for (let i = 0; i < noise.length; i++) {
    const x = i & 255,
      y = i >> 8;
    const grain = noise[i],
      fine = field(x, y, 2),
      coarse = field(x, y, 8);
    pixels[i * 4] = 255 * (0.54 * coarse + 0.29 * field(x, y, 4) + 0.17 * grain);
    pixels[i * 4 + 1] = 255 * (0.63 * grain + 0.37 * fine);
    pixels[i * 4 + 2] = 255 * Math.max(fine ** 7, grain ** 19);
    pixels[i * 4 + 3] = 255 * field(x, y, 16);
  }
  const map = new DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return texture(map) as N;
}
const freckles = tissueMap();

// Defining both edges in increasing order is required by GLSL and WGSL.
const below = (hi: N, lo: N, x: N): N => float(1).sub(smoothstep(lo, hi, x));

export function fishSkin(g: Genome, phase: N, breath: N, batch: boolean, swim: N, tetra?: Tetra, waveShape: WaveShape = tetra === 'rummy' ? petitellaWave : cruisingWave, specimen?: Species) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: true, side: DoubleSide });
  m.forceSinglePass = true;
  const along: N = attribute('along', 'vec2'),
    aux: N = attribute('aux', 'vec4'),
    organ: N = attribute('organ', 'vec3');
  const u = along.x,
    h = along.y,
    film = aux.x;
  const pigment = buildPalette(g.palette);
  fishPalette(pigment, g);
  const kind = fishForm(g);
  const warm = kind === 'sail',
    lunar = kind === 'moon';
  const h0 = g.palette.hue;
  const { eyeX, eyeY, radius } = proportions(g,tetra,specimen);
  const skin: N = uniform(oklch(lunar ? 0.515 : warm ? 0.658 : 0.713, 0.2, h0));
  const edge: N = uniform(oklch(lunar ? 0.696 : 0.82, 0.137, h0 + (lunar ? -33 : 18)));
  const tip: N = uniform(lunar ? oklch(0.885, 0.174, h0 - 167) : warm ? oklch(0.74, 0.194, h0 + 8) : pigment.tip);
  const pearl: N = uniform(pigment.pale);
  const shadow: N = uniform(new Color(0.003, 0.006, 0.017));
  const style: N = uniform(new Vector4(g.pattern.lines, g.pattern.warp, g.pattern.grain, g.move.waves));
  const orbit: N = uniform(new Vector4(eyeX, eyeY, radius, g.pattern.speck));
  const region = (i: number) =>
    float(1)
      .sub(abs(organ.z.sub(i)))
      .clamp(0, 1);
  const eye = region(1),
    web = smoothstep(1, 2, organ.z);
  const tail = region(4),
    paddle = region(5),
    ventral = region(6);

  m.positionNode = swimVertex({ phase, breath, swim, batch, tetra, waveShape, specimen });

  const plate = plateOf(plateId(tetra, specimen));
  if (plate) return pelt(m, plateId(tetra, specimen), plate);
  if (tetra) return characin(m,tetra,orbit,freckles,specimen);

  // Sub-pixel ribs fade into their local mean as the camera pulls back.
  const ribDetail = below(0.61, 0.16, fwidth(aux.y));
  const rays = smoothstep(0.46, 0.999, cos(aux.y.mul(6.283))).mul(ribDetail);
  const rim = smoothstep(0.84, 0.962, film);
  const gauze = smoothstep(0.04, 0.78, film).mul(web);
  m.opacityNode = float(1).sub(
    gauze.mul(
      float(0.22)
        .add(paddle.mul(0.21))
        .add(ventral.mul(0.12))
        .sub(rays.mul(0.118))
        .sub(rim.mul(0.105))
        .add(smoothstep(0.963, 1, film).mul(0.21))
    )
  );

  m.colorNode = Fn(() => {
    const p: N = positionGeometry;
    const uv = vec2(u.mul(1.21).add(h.mul(0.044)), h.mul(0.079).add(p.y.mul(1.39))).add(style.xy);
    const grain: N = freckles.sample(uv);
    const dust = grain.g.sub(0.5),
      patch = grain.r.sub(0.5),
      wear = grain.a.sub(0.5);
    const wiggle = patch
      .mul(0.043)
      .add(wear.mul(0.048))
      .add(
        sin(u.mul(34).add(h.mul(2)))
          .mul(style.y)
          .mul(0.037)
      );
    const v = h.add(wiggle);
    const belly = smoothstep(0.12, 0.97, v.negate());
    const mask = smoothstep(0.12, 0.285, u).mul(below(0.798, 0.69, u));
    const trunk = mix(skin, edge, belly.mul(0.67).add(wear.mul(0.145)).clamp(0, 1)).mul(
      float(1).sub(smoothstep(0.5, 0.99, h).mul(0.35))
    );
    const distance = length(vec2(u.sub(orbit.x), p.y.sub(orbit.y))).div(orbit.z);
    const gill = abs(organ.x);
    const shoulder = p.y.sub(orbit.y).add(u.sub(orbit.x).mul(0.16)).add(wiggle.mul(0.12));
    let flank: N, wingTone: N;
    if (lunar) {
      // A dorsal saddle runs through the eye, leaving islands of reflected blue.
      const mid = u.sub(0.425);
      const path = p.y.sub(0.069).add(mid.mul(mid).mul(0.79)).add(mid.mul(0.19)).add(wiggle.mul(0.11));
      const width = sin(u.sub(0.084).mul(4.48)).max(0).mul(0.065).add(0.009);
      const belt = below(width.add(0.007), width.sub(0.002), abs(path)).mul(smoothstep(0.073, 0.152, u));
      const window = length(vec2(u.sub(0.41).mul(8.6), path.sub(0.008).add(mid.mul(0.165)).mul(28)));
      const paint = belt.mul(smoothstep(0.87, 1.06, window));
      const spine = below(0.054, 0.023, abs(p.y.sub(0.018).add(wiggle.mul(0.17)))).mul(smoothstep(0.54, 0.715, u));
      flank = mix(trunk, shadow, paint.max(spine).mul(0.9));
      const spot = length(vec2(u.sub(0.554).mul(56), path.sub(0.011).mul(79)));
      flank = mix(flank, edge, below(1.1, 0.82, spot).mul(0.86));
      const wedge = smoothstep(0.73, 0.755, u.sub(abs(h).mul(0.085)).add(wiggle.mul(0.23)));
      flank = mix(flank, tip, wedge);
      wingTone = mix(skin, edge, 0.34);
    } else if (warm) {
      // Arcs follow the cheek, deep midbody and tail stalk independently.
      const a = abs(u.sub(0.212).add(v.mul(0.023)).add(v.mul(v).mul(0.044))).sub(0.039);
      const b = abs(
        u
          .sub(0.51)
          .add(v.mul(0.027))
          .add(below(0.62, 0.04, abs(v.sub(0.22))).mul(style.y.mul(0.071).add(0.022)))
      )
        .sub(0.048)
        .sub(v.mul(0.009));
      const c = abs(u.sub(0.736).add(v.mul(0.006))).sub(0.024);
      const line = a.min(b).min(c).add(patch.mul(0.008)).add(dust.mul(0.002));
      const ink = below(0.016, 0.008, line);
      flank = mix(mix(trunk, shadow, ink), pearl, below(0.003, -0.003, line).mul(0.97));
      wingTone = mix(skin, tip, 0.57);
    } else if (kind === 'wing') {
      // The stripe from the orbit ends at the pectoral hinge.
      const band = abs(shoulder.add(u.sub(orbit.x).mul(0.363)).add(0.024));
      const flash = below(0.011, 0.003, band)
        .mul(smoothstep(0.078, 0.117, u))
        .mul(below(0.297, 0.192, u));
      const crown = smoothstep(0.6, 0.95, v).mul(mask);
      flank = mix(mix(trunk, pearl, belly.mul(0.44)), tip, flash.mul(0.83).add(crown.mul(0.75)));
      wingTone = mix(skin, tip, 0.36);
    } else {
      const scale = p.y.add(u.sub(0.336).pow2().mul(0.075)).add(wiggle.mul(0.081));
      const belt = below(0.025, 0.013, abs(scale.sub(0.016))).mul(smoothstep(0.031, 0.16, u));
      const filament = below(0.008, 0.002, abs(scale.sub(0.037))).mul(mask);
      const bars = below(0.003, 0.0008, abs(fract(scale.mul(24).add(0.31)).sub(0.5)).mul(0.044)).mul(mask);
      flank = mix(mix(mix(trunk, pearl, belly.mul(0.58)), shadow, belt.mul(0.71)), edge, filament.add(bars.mul(0.73)));
      wingTone = mix(edge, tip, 0.29);
    }

    // Pigment on a wet surface. The flank has curved scale rows that
    // pack more tightly near the lateral line and fade into the face.
    const row = p.y.mul(64).add(u.mul(1.36)).add(h.mul(1.29)).add(wear.mul(0.158));
    const r = fract(row).sub(0.5);
    const col = u.mul(66).add(h.mul(0.63)).add(row.floor().mul(0.5)).add(patch.mul(0.156));
    const lobe = fract(col.add(r.mul(r).mul(1.48)));
    const detail = below(0.95, 0.28, fwidth(u).mul(66)).mul(smoothstep(0.075, 0.31, u));
    const facing = abs(dot(normalView, positionViewDirection)).clamp(0, 1);
    const fresnel = float(1).sub(facing).pow(3);
    const reflect = dot(normalView, vec3(-0.14, 0.4, 0.906))
      .max(0)
      .pow(20);
    const rimLight = dot(normalView, vec3(0.47, 0.41, 0.782))
      .max(0)
      .pow(48);
    const shade = smoothstep(0.82, 0.985, lobe).mul(detail).mul(0.167);
    const nacre = below(0.16, 0.015, abs(lobe.sub(0.754)))
      .mul(detail)
      .mul(grain.r)
      .mul(reflect.mul(0.3).add(0.057));
    const fleck = grain.b.mul(orbit.w.mul(0.127).add(0.076)).mul(mask);
    const gillMask = below(0.82, 0.29, abs(h)).mul(smoothstep(0.068, 0.121, u));
    const cut = below(0.006, 0.0002, gill).mul(gillMask);
    const cover = below(0.009, 0.0003, abs(organ.x.add(0.012))).mul(gillMask);
    const mouth = below(0.0043, 0.0013, abs(organ.y)).mul(below(0.062, 0.029, u));
    const lip = below(0.003, 0.0005, abs(abs(organ.y).sub(0.006))).mul(below(0.051, 0.021, u));
    const pore = length(vec2(u.sub(orbit.x.mul(0.565)).mul(201), p.y.sub(orbit.y.mul(0.52)).mul(270)));
    const mid = below(1.28, 0.72, pore);
    const orbitShade = below(1.46, 0.94, distance);
    const brow = below(0.28, 0.06, abs(distance.sub(1.2))).mul(smoothstep(0.01, 0.067, p.y));
    const dark = mouth.mul(0.98).add(mid.mul(0.71)).add(cut.mul(0.63)).add(orbitShade.mul(0.79)).clamp(0, 1);
    const canal = v
      .sub(0.26)
      .add(u.sub(0.33).mul(0.59))
      .sub(sin(u.mul(8)).mul(0.063));
    const pores = below(0.035, 0.002, abs(canal))
      .mul(mask)
      .mul(smoothstep(0.67, 0.99, cos(col.mul(6.283))))
      .mul(detail);
    const fine = flank.mul(patch.mul(0.365).add(dust.mul(0.271)).add(0.99).sub(shade).sub(pores.mul(0.37)).add(circuli(u,lobe,66,dust).mul(detail)));
    const tone = mix(fine, shadow, dark);
    const sheen = nacre.add(fleck).add(cover.mul(0.097)).add(lip.mul(0.134)).add(brow.mul(0.059));
    const bodyColor = mix(tone, mix(pearl, edge, 0.53), sheen);

    // Fin stripes are intrinsic to the membranes and follow each ray.
    const s = organ.x;
    const trim = film.add(wiggle.mul(0.59));
    const margin = smoothstep(0.78, 0.857, trim).mul(below(0.997, 0.947, trim));
    const outer = smoothstep(0.408, 0.485, abs(s.sub(0.5)));
    const outline = margin.max(outer.mul(tail));
    const amber = lunar ? tip : mix(wingTone, tip, 0.57);
    const stem = mix(flank, wingTone, smoothstep(0.02, 0.44, film).mul(float(1).sub(tail)));
    const end = mix(stem, amber, tail.mul(smoothstep(0.095, 0.415, film)));
    const pigment = mix(end, shadow, outline.mul(warm ? 0.95 : lunar ? 0.85 : 0.59));
    const blade = mix(pigment, pearl, rays.mul(0.047).add(smoothstep(0.979, 1, film).mul(0.135)));
    const fin = mix(blade, tip, paddle.mul(smoothstep(0.78, 0.93, film)).mul(lunar ? 0.89 : 0.044));
    const rib = sin(aux.y.mul(6.283)).mul(ribDetail).mul(0.083);
    const fins = fin.mul(rib.add(dust.mul(0.237)).add(patch.mul(0.26)).add(0.938));

    const iris = organ.xy.sub(vec2(breath.y, breath.z));
    const radius = length(iris);
    const fibre = irisFibres(iris,radius,dust);
    const ring = smoothstep(0.54, 0.602, radius).mul(below(0.952, 0.824, radius));
    const bronze = mix(tip, skin, 0.57).mul(fibre).mul(iris.y.mul(-0.35).add(0.43));
    const stroma = mix(vec3(0.001, 0.001, 0.004), bronze, ring);
    const glint = dot(normalView, vec3(-0.29, 0.43, 0.854))
      .max(0)
      .pow(118);
    const dome = dot(normalView, vec3(0.045, 0.48, 0.876))
      .max(0)
      .pow(23);
    const tissue = mix(mix(bodyColor, fins, web), stroma, eye);
    const glimmer = mix(
      reflect.mul(0.015).add(rimLight.mul(0.011)).add(fresnel.mul(0.042)),
      glint.mul(1.57).add(dome.mul(0.074)),
      eye
    );
    return illuminate(tissue, normalWorld).add(vec3(0.72, 0.87, 1).mul(glimmer));
  })();
  return m;
}

export function makeFish(genome: Genome) {
  const group = new Group();
  const { motion, phase, breath, beat } = fishMotion(genome.move);
  const skin = fishSkin(genome, uniform(phase), uniform(breath), false, uniform(motion));
  group.add(new Mesh(silhouette(genome), skin));
  return { group, genome, beat };
}
