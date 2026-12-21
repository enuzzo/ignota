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
  cross,
  dot,
  float,
  fract,
  fwidth,
  length,
  mix,
  normalLocal,
  normalView,
  normalWorld,
  normalize,
  positionGeometry,
  positionViewDirection,
  sin,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import { proportions, silhouette, type Tetra } from './anatomy';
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

// Lateral translation, pivot, travelling wave and axial twist.
// The motion study can isolate each contribution on the actual mesh.
export const swimWeights = uniform(new Vector4(1, 1, 1, 1));

// Distances are in body lengths. Lag and roll are in radians.
const cruisingWave = { onset: .205, lag: 4.35, displacement: .166, roll: .167 };
const petitellaWave = { onset: .16, lag: 5.18, displacement: .186, roll: .182 };
type WaveShape = typeof cruisingWave & { reference?: boolean };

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
  const body = region(0),
    eye = region(1),
    web = smoothstep(1, 2, organ.z);
  const tail = region(4),
    paddle = region(5),
    ventral = region(6);

  // Local fin motion precedes the shared swimming transform.
  m.positionNode = Fn(() => {
    const p: N = positionGeometry;
    const socket:N = attribute('socket','vec3');
    const side = p.z.sign();
    const bank = side.mul(phase.z);
    const reach = phase.y;
    const sweep = cos(phase.x).mul(swim.x).mul(.48);
    // The margins start to open before the middle. A phase gradient
    // along each ray cups the web and feathers it on the return stroke.
    const chord = organ.x.sub(.5).mul(2);
    const cycle = phase.w.add(bank.mul(.83))
      .add(side.mul(specimen?.zone==='hover' ? 1.33 : specimen?.zone==='surface' ? 0 : .38)).sub(film.mul(.98))
      .add(chord.pow2().mul(.67)).add(chord.mul(.38));
    const outward = sin(cycle).mul(.5).add(.5);
    const recoil = specimen?.id==='hatchet' ? sweep.abs().mul(.21) : 0;
    const spread = outward.mul(reach).mul(bank.mul(.34).add(1)).add(recoil);
    const row = specimen?.rowing ?? 1;
    const open = spread.mul(specimen?.id==='hatchet' ? .41 : .98*row)
      .sub(specimen?.id==='hatchet' ? .08 : tetra ? .21*row : .16);
    const trailing = specimen?.id==='betta' || specimen?.id==='guppy';
    const finAngle = phase.w.mul(trailing ? .46 : .63).sub(u.mul(trailing ? 13 : 9.5)).sub(film.mul(trailing ? 3.5 : 2.3));
    const sway = sin(finAngle);
    const median = region(2).sub(region(3));
    const thread = specimen?.id==='angel'||specimen?.id==='honey';
    const yaw = paddle.mul(open).add(ventral.mul(sway.mul(thread ? .085 : .21))).mul(side);
    const pitch = paddle.mul(cos(cycle).mul(reach).mul(specimen?.id==='hatchet' ? .216 : .47)
      .add(chord.mul(spread.sub(.5)).mul(.31)))
      .add(median.mul(sway.mul(specimen?.zone==='hover' ? .184 : .11).sub(reach.mul(.24)).add(.23)))
      .add(ventral.mul(cos(finAngle).mul(.19)));
    const cy=cos(yaw), sy=sin(yaw), cp=cos(pitch), sp=sin(pitch);
    const rotateRay=(v:N)=>{
      const x=v.x.mul(cp).sub(v.y.mul(sp));
      return vec3(x.mul(cy).add(v.z.mul(sy)),v.x.mul(sp).add(v.y.mul(cp)),v.z.mul(cy).sub(x.mul(sy)));
    };
    // The paired fins pivot at the shoulder. Along the back the base
    // follows the spine, while the distal edge yields to the water.
    const bind=mix(u,float(.5).sub(socket.x),paddle);
    const localPoint=socket.add(rotateRay(p.sub(socket)));
    const n:N=rotateRay(attribute('normal','vec3'));
    const flutter=sway.mul(.7).sub(sweep.mul(1.2)).add(phase.z.mul(.37))
      .mul(aux.w).mul(web).mul(tail.mul(-.68).add(1));
    const ventilation = sin(tetra ? breath.x.add(phase.w.mul(.06)).add(attribute('fishCentre','vec4').w.mul(54)) : breath.x).mul(0.5).add(0.5);
    const jaw = below(0.068, 0.009, u)
      .mul(ventilation)
      .mul(0.0043)
      .mul(below(0.002, -0.003, organ.y))
      .mul(body);
    const lift = jaw.negate().sub(tail.mul(film).mul(p.y).mul(sweep.pow2()).mul(.38));
    const trail = flutter.add(side.mul(aux.w).mul(body).mul(ventilation).mul(.008));
    const lean = n.y.mul(flutter).mul(3.8);
    const lip = below(0.039, 0.005, u).mul(body).mul(ventilation).mul(0.28);
    const adult:N = tetra ? attribute('individual','vec4').x.sub(.5) : float(0);
    const abdomen = smoothstep(.135,.309,u).mul(below(.759,.435,u)).mul(adult);
    const shape = vec3(lip.mul(-.009),p.y.mul(abdomen).mul(h.mul(-.21).add(.245)).add(lift),
      p.z.mul(abdomen).mul(.29).add(trail));
    const local=localPoint.add(shape);

    // Godot's four motions in our local axes (+X nose, Y up, Z lateral).
    // Use the resting longitudinal coordinate so the mask cannot slide
    // over the scales. Beyond the fork the same phase continues into streamers.
    const station=bind.add(float(-.5).sub(p.x).max(0).mul(tail));
    const bodyAxis=station.oneMinus();
    const strength=swim.x;
    const released = waveShape.reference;
    const beat=cos(phase.x).mul(strength);
    const pivot=beat.mul(released ? .098 : .055).mul(swimWeights.y);
    const ca=cos(pivot),sa=sin(pivot);
    const offset=local.z.sub(beat.mul(released ? .024 : .015).mul(swimWeights.x));
    const axial=local.x.mul(ca).sub(offset.mul(sa));
    const lateral=offset.mul(ca).add(local.x.mul(sa));
    // Increase the delay behind the shoulder without accelerating the
    // beat, moving the snout farther or restarting the stroke on turns.
    const { onset, lag, displacement, roll } = waveShape;
    const angle=phase.x.add(bodyAxis.mul(lag));
    const wave=cos(angle).mul(strength);
    const end = released ? 1.04 : 1.19;
    const mask=smoothstep(onset,end,station);
    const height=local.y;
    const amplitude=swimWeights.z.mul(displacement);
    // Carry the specular frame through pivot, longitudinal shear, twist
    // and steering. Use the derivative of the same smoothstep as the mask.
    const width=end-onset;
    const ramp=station.sub(onset).div(width).clamp(0,1);
    const slope=ramp.mul(ramp.oneMinus()).mul(6/width).mul(wave)
      .sub(sin(angle).mul(lag).mul(strength).mul(mask)).mul(amplitude);
    // Project the two half-interval chords onto X to compensate for
    // lateral travel. The tail follows the last bend through the fork.
    const half = station.add(onset).mul(.5);
    const rise = wave.mul(mask).mul(amplitude);
    const mid = cos(phase.x.add(half.oneMinus().mul(lag))).mul(strength)
      .mul(smoothstep(onset,end,half)).mul(amplitude);
    const shortening = released ? float(0) : mid.pow2().add(rise.sub(mid).pow2())
      .div(station.sub(onset).max(.05)).mul(1.13);
    const twist=wave.mul(roll).mul(swimWeights.w);
    const ct=mix(float(1),cos(twist),mask), st=sin(twist).mul(mask);
    const transverse=released ? lateral.add(rise) : lateral;
    const z=transverse.mul(ct).add(height.mul(st)).add(released ? 0 : rise);
    const y=height.mul(ct).sub(transverse.mul(st));

    // Superimpose a steering arc, independent of tail timing. The
    // shoulder initiates the turn, the distal part follows with lag.
    const arc=station.sub(.38);
    const turn=arc.mul(mix(phase.z,swim.y,mask)).mul(.98);
    const c=cos(turn),s=sin(turn);
    const dx=axial.add(shortening).sub(.12);
    const pos=vec3(dx.mul(c).add(z.mul(s)).add(.12),y,z.mul(c).sub(dx.mul(s)));

    const nz=n.z.mul(ca).add(n.x.mul(sa)).sub(lean);
    const nx=n.x.mul(ca).sub(n.z.mul(sa)).add(nz.mul(slope));
    const tz=nz.mul(ct).add(n.y.mul(st));
    const normal=normalize(vec3(nx.mul(c).add(tz.mul(s)),n.y.mul(ct).sub(nz.mul(st)),tz.mul(c).sub(nx.mul(s))));
    if (!batch) {
      normalLocal.assign(normal);
      return pos;
    }
    const root: N = attribute('fishCentre', 'vec4');
    const q: N = attribute('fishRotation', 'vec4');
    const rotate = (v: N): N => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
    normalLocal.assign(rotate(normal));
    return rotate(pos).mul(root.w).add(root.xyz);
  })();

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
