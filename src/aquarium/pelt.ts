import type { MeshBasicNodeMaterial } from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cameraWorldMatrix, cross, dFdx, dFdy, dot, float, fract, inverseSqrt, mix, normalView,
  positionGeometry, positionView, positionWorld, reflect, sin, smoothstep, varying, vec2, vec3, vec4,
} from 'three/tsl';
import type { N } from '../tsl';
import { lamp, sea, seconds, shimmer } from './light';
import { canopy } from './nature/canopy';
import { night } from './nature/nocturne';
import { skinOf, type Plate } from './specimen';

// What a mirror in the water sees: the bed below, open water at eye level, and the
// lamp through the surface above. Silver fish are mostly this, not pigment.
function surroundings(up: N, blur: N): N {
  const open = (sea as N).mul(0.62).add((lamp as N).mul(0.1));
  const bed = (lamp as N).mul(vec3(0.1, 0.105, 0.075)).add(open.mul(0.2));
  const window = (lamp as N).mul(vec3(1.5, 1.56, 1.6));
  const low = mix(bed, open, smoothstep(blur.negate().sub(0.3), blur.sub(0.05), up));
  return mix(low, window, smoothstep(float(0.42).sub(blur), blur.add(0.62), up));
}

// Skin photographed flat, lit in the tank. Pigment absorbs. Guanine platelets reflect
// the surroundings, scale by scale. Red light travels furthest through the flesh.
// A crossed fish wears the plate of its body plan in the hue of its own genes.
interface Cross { dye: N; height: number; batch: boolean; seed: number }
export function pelt(material: MeshBasicNodeMaterial, id: string, plate: Plate, hybrid?: Cross) {
  const { pigment, relief } = skinOf(id);
  const organ: N = attribute('organ', 'vec3'), aux: N = attribute('aux', 'vec4'), along: N = attribute('along', 'vec2');
  // Schools of crosses upload no traits: their size, unique to each animal, tells them apart.
  const traits: N = !hybrid ? varying(attribute('individual', 'vec4') as N)
    : hybrid.batch ? varying(fract((attribute('fishCentre', 'vec4') as N).w.mul(vec4(911, 577, 313, 743)))) : vec4(hybrid.seed, 0.5, 0.5, hybrid.seed);
  const region = (i: number) => float(1).sub(abs(organ.z.sub(i))).clamp(0, 1);
  const eye = region(1), web = smoothstep(1, 2, organ.z), film = aux.x;
  const flat: N = varying(attribute('skin', 'vec2') as N);
  const body = float(1).sub(web).mul(float(1).sub(eye));
  const p: N = positionGeometry;
  const [eyeX, eyeY, eyeR] = plate.eye;
  const socket = vec2(float(0.5).sub(p.x).sub(eyeX), p.y.div(hybrid?.height ?? 1).sub(eyeY)).length().div(eyeR);
  // No two animals wear their markings in exactly the same place.
  const shift = vec2(sin(flat.y.mul(27).add(traits.x.mul(6.3))), sin(flat.x.mul(21).add(traits.y.mul(6.3))))
    .mul(0.0042).mul(body).mul(smoothstep(1.2, 2.6, socket));
  const uv = flat.add(shift);
  const surface: N = relief.sample(uv);
  // Side on, an open pectoral lies over a flank of its own colour. Its membrane must dim what
  // is behind it, or the fin vanishes.
  const paddle = region(5);
  let cover: N = smoothstep(0.02, mix(float(0.86), float(0.5), paddle), surface.b).mul(plate.dense ? 1 : 0.985);
  // Some pectorals are clear as glass, and on a silver flank pale rays vanish too. The film then
  // quietens the scales behind it, and the rays and the thick leading edge stand on that.
  const { glass } = plate.pectoral;
  const strut = smoothstep(film.mul(-0.2).add(0.42), film.mul(-0.26).add(0.8), surface.b), brow = smoothstep(0.085, 0.025, organ.x);
  const hem = smoothstep(0.9, 0.97, film).mul(0.5);
  if (glass) cover = mix(cover, strut.max(brow).max(hem).mul(1 - glass[3]).mul(0.92).add(glass[3]).mul(smoothstep(0, 0.1, surface.b)), paddle);
  // Glass flesh: the plate says where the animal lets the tank show through.
  material.opacityNode = mix(plate.clear ? mix(surface.b, float(1), eye) : float(1), cover, web);

  // Empty water between the rays must not write depth, or the backdrop turns sharp there.
  material.alphaTest = 0.09;

  material.colorNode = Fn(() => {
    const smooth: N = normalView;
    const toEye: N = (cameraPosition as N).sub(positionWorld).normalize();
    // Cotangent frame of the plate on the moving body.
    const px = dFdx(positionView), py = dFdy(positionView), sx: N = dFdx(flat), sy: N = dFdy(flat);
    const qx = cross(py, smooth), qy = cross(smooth, px);
    const T = qx.mul(sx.x).add(qy.mul(sy.x)).toVar(), B = qx.mul(sx.y).add(qy.mul(sy.y)).toVar();
    const size = inverseSqrt(dot(T, T).max(dot(B, B)).max(1e-20));
    const world = (v: N): N => (cameraWorldMatrix as N).mul((v as N).toVec4(0)).xyz.normalize();
    const slope = surface.rg.sub(0.5).mul(mix(float(0.34), float(0.5), web)).mul(float(1).sub(eye));
    const normal = world(smooth.add(T.mul(size).mul(slope.x)).sub(B.mul(size).mul(slope.y))).toVar();
    const base = world(smooth).toVar();
    const facing = dot(base, toEye).abs().clamp(0, 1);

    // The iris lies behind the cornea: shift it against the line of sight.
    const view: N = toEye.transformDirection((cameraWorldMatrix as N).inverse());
    const depth = float(1).sub(organ.xy.dot(organ.xy)).max(0).mul(eyeR * plate.unit * 0.24);
    const tilt = vec2(dot(view, T.mul(size)).div(1536), dot(view, B.mul(size)).div(1024)).mul(depth).mul(eye);
    const albedo: N = pigment.sample(uv.sub(tilt)).rgb.toVar();
    if (hybrid) {
      // Silver keeps its faint cast. Turned with the rest, a warm belly would go green.
      const top = albedo.r.max(albedo.g).max(albedo.b), low = albedo.r.min(albedo.g).min(albedo.b);
      const stain = smoothstep(0.18, 0.5, top.sub(low).div(top.max(0.02)));
      albedo.assign(mix(albedo, hybrid.dye.mul(albedo).max(0), stain));
    }
    // No two animals share a tone. In a shoal of one plain colour this is what tells them apart.
    const vary = plate.vary ?? 1, cast = traits.z.sub(0.5).mul(vary);
    const tone = traits.y.sub(0.5).mul(0.24 + 0.1 * vary).add(1);
    albedo.assign(albedo.mul(tone)
      .mul(vec3(cast.mul(0.1).add(1), cast.mul(0.05).add(1), cast.mul(-0.16).add(1))));

    // Pale rays and a pale margin on a duskier membrane.
    const ribs = smoothstep(0.3, 0.8, surface.b).max(smoothstep(0.86, 0.95, film).mul(0.6));
    if (glass) albedo.assign(mix(albedo, mix(vec3(glass[0], glass[1], glass[2]), albedo.mul(0.5).add(0.42), strut.max(brow).max(hem)), paddle));
    else albedo.assign(albedo.mul(mix(float(1), mix(float(0.5), float(1.22), ribs), paddle)));

    // Structural colour is what reflects short wavelengths in a fish.
    const crystal = smoothstep(0.05, 0.62, albedo.b.max(albedo.g.mul(0.72))).mul(body).mul(1 - (plate.matte ?? 0)).toVar();
    const hue = albedo.div(albedo.r.max(albedo.g).max(albedo.b).max(0.04));
    const water: N = positionWorld;
    const open = (canopy(water) as N).toVar();
    const shade = open.mul(0.72).add(0.28);
    const fall = shimmer(water).toVar();
    const glow = fall.mul(0.62).add(0.8).mul(shade).toVar();

    // The bars hang overhead, so a flank gets less than a back and a belly gets only what the
    // bed returns. Diffuse light obeys the same shade and falloff as in the scenery.
    const wrap = vec3(0.42, 0.29, 0.23);
    const sun = (n: N): N => {
      const s = n.dot(vec3(-0.27, 0.87, 0.41)).add(wrap).div(wrap.add(1)).max(0);
      return s.mul(s.mul(0.22).add(0.78));
    };
    const ambient = open.mul(0.55).add(0.45).mul(fall.mul(0.5).add(0.84)).toVar();
    const bounce = water.y.add(2.1).max(0).mul(-0.9).exp().mul(0.17).add(0.09);
    const sky = (n: N): N => {
      const up = n.y.mul(0.5).add(0.5);
      return mix((lamp as N).mul(vec3(1, 0.97, 0.86)).mul(bounce), (lamp as N).mul(0.44).add((sea as N).mul(0.12)), up).mul(ambient);
    };
    const lit = (n: N): N => (lamp as N).mul(sun(n)).mul(glow).mul(1.5).add(sky(n));
    // Light also travels inside the flesh, so the whole trunk shades as one round volume,
    // even where the flank itself is flat.
    const form = normal.add(vec3(0, along.y.mul(0.8).mul((web as N).oneMinus()), 0)).normalize().toVar();
    const volume = mix(float(0.44), float(1.3), smoothstep(-0.85, 0.85, form.y));
    const front = lit(form).toVar();
    const through = front.add(lit(normal.negate())).mul(0.5).add((lamp as N).mul(glow).mul(0.1));
    // Creases: around the orbit, under the gill cover and beneath the belly.
    const orbit = smoothstep(0.0, 0.26, socket.sub(1.05).abs()).mul(0.3).add(0.7);
    const gill = float(1).sub(smoothstep(0, 0.011, organ.x.sub(0.002).abs()).oneMinus().mul(0.3)
      .mul(smoothstep(0.95, 0.55, along.y.abs())));
    const crease = mix(float(1), orbit.mul(gill), body);
    const flesh = albedo.mul(mix(front, through, web)).mul(crease).mul(body.mul(-0.2 * (plate.matte ?? 0)).add(1));

    const ray: N = reflect(toEye.negate(), normal);
    const gleam = surroundings(ray.y, float(0.2)).mul(shade);
    // Platelets thin towards grazing light, so blue turns violet at the turn of the flank.
    const angle = float(1).sub(facing);
    const film0 = mix(hue, hue.mul(vec3(0.62, 0.7, 1.12)).add(vec3(0.05, 0, 0.08)), angle.mul(angle));
    const mirror = gleam.mul(film0).mul(crease);
    // Platelets lie almost parallel to the skin: whole rows flash and go dark together
    // as the animal turns, and the strongest flashes lose their hue.
    const half: N = toEye.add(vec3(-0.27, 0.83, 0.49)).normalize();
    const lean: N = mix(base, normal, float(0.55));
    const stack = lean.normalize().dot(half).max(0);
    const flash = smoothstep(0.42, 0.98, stack.add(sin(traits.w.mul(6.3).add(flat.x.mul(9))).mul(0.05)));
    const plume = mirror.mul(0.4).add(mix(film0, vec3(1), flash.mul(flash).mul(0.42)).mul(lamp as N).mul(glow).mul(flash.mul(0.6))).mul(volume).mul(tone);
    const coat = mix(flesh, flesh.mul(0.46).add(plume), crystal.mul(0.8));
    // One wet layer of mucus lies over all the scales, so its shine ignores them.
    const slick: N = reflect(toEye.negate(), base);
    const mucus = slick.dot(vec3(-0.27, 0.83, 0.49)).max(0).pow(7).mul(0.075).mul(body);
    let wet: N = ray.dot(vec3(-0.27, 0.83, 0.49)).max(0).pow(26).mul(0.09).mul(crystal.mul(0.7).add(0.3)).mul(float(1).sub(eye)).add(mucus);
    // A wet film flashes as one sheet when the stroke turns it to the lamp.
    if (glass) wet = wet.add(lean.normalize().dot(half).abs().pow(18).mul(strut.mul(0.5).add(brow).add(0.16)).mul(0.9).mul(paddle));
    const rim = angle.pow(3).mul(0.09);
    const skin = coat.add((lamp as N).mul(glow).mul(wet)).add((sea as N).mul(rim).mul(float(1).sub(web)));

    // Cornea: a dark pupil under a clear dome that mirrors the lamp.
    const r = organ.xy.length();
    const dome: N = reflect(toEye.negate(), base);
    const iris = albedo.mul(lit(base).mul(0.85).add(0.1)).mul(smoothstep(1.08, 0.82, r).mul(0.62).add(0.38));
    const pane = smoothstep(0.72, 0.8, dome.y).mul(smoothstep(-0.05, 0.12, dome.x.mul(0.6).add(dome.z.mul(0.45))));
    const cornea = iris.add((lamp as N).mul(pane).mul(0.5)).add(surroundings(dome.y, float(0.3)).mul(angle.pow(4).mul(0.35).add(0.018)));
    const colour = mix(skin, cornea, eye).toVar();

    if (plate.neon) {
      // Blue lines of a wrasse return more light than any pigment: they keep their colour in the shade.
      const blue = smoothstep(0.12, 0.5, albedo.b.sub(albedo.r)).mul(float(1).sub(eye));
      colour.addAssign(albedo.mul(lamp as N).mul(glow).mul(blue).mul(plate.neon));
    }

    if (night) {
      // Photophores and luminous ray tips. Their light also soaks into the skin around them.
      const amber = id === 'alien-ember';
      const lamps = (c: N): N => amber ? smoothstep(0.72, 1.02, c.r.add(c.g).sub(c.b))
        : smoothstep(0.2, 0.52, c.g.sub(c.r.mul(0.5)).sub(c.b.mul(0.35)));
      const spark = amber ? vec3(1.1, 0.42, 0.08) : id === 'alien-rummy' ? vec3(0.16, 0.8, 1.1) : vec3(0.3, 1, 0.62);
      const halo: N = pigment.sample(flat).level(4.4).rgb;
      const wave = sin((seconds as N).mul(1.1).sub(along.x.mul(6.4)).add(traits.x.mul(6.3))).mul(0.32).add(0.72);
      // Few organs burn at full strength, and some are asleep.
      const mood = sin(flat.x.mul(211).add(flat.y.mul(157)).add(traits.z.mul(6.3))).mul(0.42).add(0.62);
      const tips = web.mul(smoothstep(0.6, 0.95, film)).mul(smoothstep(0.24, 0.6, albedo.r.min(albedo.g)));
      const light = lamps(albedo).mul(body).mul(mood).mul(1.9).add(tips.mul(mood.sub(0.55).max(0)).mul(1.5)).add((amber ? smoothstep(0.1, 0.3, halo.r.sub(halo.g.mul(1.6))) : smoothstep(0.03, 0.2, halo.g.sub(halo.r))).mul(body).mul(0.09));
      colour.addAssign(mix(albedo, spark, 0.45).mul(light).mul(wave));
      colour.addAssign(albedo.mul(mix(mix(float(0.42), float(0.75), eye), float(0.2), web)));
    }
    return colour;
  })();
  return material;
}
