import type { MeshBasicNodeMaterial } from 'three/webgpu';
import {
  Fn, If, abs, attribute, cameraPosition, cameraWorldMatrix, cos, cross, dFdx, dFdy, dot, float, floor, fract, fwidth, inverseSqrt, mix, mod,
  modelWorldMatrix, normalView, positionGeometry, positionView, positionWorld, reflect, sin, smoothstep, varying, vec2, vec3, vec4,
} from 'three/tsl';
import type { N } from '../tsl';
import { lamp, sea, seconds, shimmer } from './light';
import { canopy } from './nature/canopy';
import { night } from './nature/nocturne';
import { skinOf, type Plate } from './specimen';
import { ventilation, type Pulse } from './breath';

// What a mirror in the water sees: the bed below, open water at eye level, and the
// lamp through the surface above. Silver fish are mostly this, not pigment.
function surroundings(up: N, blur: N): N {
  const open = (sea as N).mul(0.62).add((lamp as N).mul(0.1));
  const bed = (lamp as N).mul(vec3(0.1, 0.105, 0.075)).add(open.mul(0.2));
  const window = (lamp as N).mul(vec3(1.5, 1.56, 1.6));
  const low = mix(bed, open, smoothstep(blur.negate().sub(0.3), blur.sub(0.05), up));
  return mix(low, window, smoothstep(float(0.42).sub(blur), blur.add(0.62), up));
}

// Tubes over the tank, as a wet dome shows them: two bright lines with soft ends.
function tubes(ray: N): N {
  const up = ray.y.max(0.05), across = ray.z.div(up), along = ray.x.div(up).add(0.2).abs();
  const line = (at: number, half: number): N => smoothstep(half * 1.5, half * 0.6, across.sub(at).abs());
  return line(0.6, 0.1).add(line(0.25, 0.05).mul(0.3)).add(smoothstep(0.75, 0.05, across.sub(0.45).abs()).mul(0.07)).mul(smoothstep(1.05, 0.45, along)).mul(smoothstep(0.1, 0.4, ray.y));
}

// Scales along the flank of the fish whose plate shows a smooth skin. Everywhere else the relief of the
// plate knows where each scale lies.
const rows: Record<string, number> = { clown: 50 };

// Skin photographed flat, lit in the tank. Pigment absorbs. Guanine platelets reflect
// the surroundings, scale by scale. Red light travels furthest through the flesh.
// A crossed fish wears the plate of its body plan in the hue of its own genes.
interface Cross { dye: N; height: number; batch: boolean; seed: number }
export function pelt(material: MeshBasicNodeMaterial, id: string, plate: Plate, pulse: Pulse, hybrid?: Cross) {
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
  // The eye turns in its socket: it holds a point, jumps to the next, and makes up for
  // about six tenths of the pitch of the body. x forward, y up, in radii; z in radians.
  const own: N = hybrid ? vec4(hybrid.seed, 0.4, 0.6, 0.5) : attribute('individual', 'vec4');
  const pace = (seconds as N).mul(own.y.mul(0.32).add(0.34)).add(own.x.mul(31)), look = floor(pace);
  const aim = (n: N): N => fract(sin(vec2(n.mul(12.99).add(own.z.mul(78)), n.mul(39.35).add(own.w.mul(51)))).mul(437.6)).sub(0.5);
  const q: N = pulse.batch ? attribute('fishRotation', 'vec4') : undefined;
  const ahead: N = varying(pulse.batch ? vec3(q.y.mul(q.y).add(q.z.mul(q.z)).mul(-2).add(1), q.x.mul(q.y).add(q.w.mul(q.z)).mul(2), q.x.mul(q.z).sub(q.w.mul(q.y)).mul(2))
    : (modelWorldMatrix as N).mul(vec4(1, 0, 0, 0)).xyz.normalize());
  // Packed with the breath: phones carry few values from the vertices to the pixels.
  const pulsed: N = varying(vec3(mix(aim(look.sub(1)), aim(look), smoothstep(0, 0.05, fract(pace)))
    .mul(vec2(p.z.sign().mul(0.42), 0.2)), ventilation(pulse).y));
  const gaze = pulsed.xy, breathing = pulsed.z;
  const radial = organ.xy.length(), held = smoothstep(1, 0.74, radial);
  const turn = ahead.y.mul(0.6).mul(held), ct = cos(turn), st = sin(turn);
  const seen = vec2(organ.x.mul(ct).sub(organ.y.mul(st)), organ.x.mul(st).add(organ.y.mul(ct))).sub(gaze.mul(held));
  // The pupil is a little longer in front: light enters there past the edge of the lens.
  const rolled = vec2(seen.x.mul(float(1).sub(smoothstep(0, 0.36, seen.x).mul(smoothstep(0.78, 0.4, seen.x)).mul(0.1))), seen.y);
  const orb = rolled.sub(organ.xy).mul(vec2((eyeR * plate.unit) / 1536, (-eyeR * plate.unit) / 1024)).mul(eye);

  // Seen edge on, a flat picture gives one row of pixels to the whole breadth of a forehead or a throat, and
  // that reads as streaks. There the skin is looked up a little to either side, as it changes across the
  // animal: what the plate knows of the marks stays, and its grain runs both ways again.
  const stretch = organ.y.mul(body), grain: N = vec2(p.z, p.x.sub(p.y.mul(p.y.sign()).mul(0.7)));
  const stir = (f: number, a: number, b: number): N => {
    const c = Math.cos(a) * f, d = Math.sin(a) * f, g = vec2(grain.x.mul(c).sub(grain.y.mul(d)), grain.x.mul(d).add(grain.y.mul(c))).add(traits.xy.mul(b));
    return sin(g.add(sin(g.yx.mul(1.31).add(b)).mul(1.7)));
  };
  const loose: N = Fn(() => {
    const by = vec2(0).toVar();
    If(stretch.greaterThan(0.01), () => { by.assign(stir(95, 0.7, 5).mul(0.0036).add(stir(330, 2.1, 9).mul(0.0011)).mul(stretch).mul(vec2(1, 0.4))); });
    return by;
  })();
  const uv = flat.add(shift).add(loose).add(orb);
  const surface: N = relief.sample(uv).bias(stretch.mul(0.7));
  // Side on, an open pectoral lies over a flank of its own colour. Its membrane must dim what
  // is behind it, or the fin vanishes.
  const paddle = region(5);
  let cover: N = smoothstep(0.02, mix(float(0.86), float(0.5), paddle), surface.b).mul(plate.dense ? 1 : 0.985);
  // Some pectorals are clear as glass, and on a silver flank pale rays vanish too. The film then
  // quietens the scales behind it, and the rays and the thick leading edge stand on that.
  const { glass } = plate.pectoral;
  const strut = smoothstep(film.mul(-0.2).add(0.42), film.mul(-0.26).add(0.8), surface.b), brow = smoothstep(0.085, 0.025, organ.x);
  const hem = smoothstep(0.9, 0.97, film).mul(0.5);
  // Between its rays a fin is a film of skin.
  if (!plate.dense) cover = cover.mul(mix(float(1), smoothstep(0.35, 0.85, surface.b).mul(0.2).add(0.8), film.mul(paddle.oneMinus())));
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
    // The nostrils are pits. The plate shows where, or they open between the eye and the lip.
    const [nu, ny] = plate.nostril ?? [eyeX - 1.55 * eyeR, eyeY + 0.35 * eyeR];
    const nare: N = uv.sub(vec2((plate.snout[0] - nu * plate.unit) / 1536, (plate.snout[1] - ny * plate.unit) / 1024)).mul(vec2(1536, 1024).div(plate.unit * 0.0038));
    const pit = nare.dot(nare).negate().exp().mul(body).mul(plate.mouth ? 1 : 0).toVar();
    const slope = surface.rg.sub(0.5).mul(mix(float(0.34), float(0.5), web)).mul(float(1).sub(eye)).add(nare.mul(vec2(-0.7, 0.7)).mul(pit));
    const normal = world(smooth.add(T.mul(size).mul(slope.x)).sub(B.mul(size).mul(slope.y))).toVar();
    const base = world(smooth).toVar();
    const facing = dot(base, toEye).abs().clamp(0, 1);
    const fore = world(T).toVar(), aloft = world(B.negate()).toVar();
    // Every scale is set in the skin at an angle of its own, a few degrees off its neighbours, and is
    // brightest towards its free edge. It shows only as light, while a scale is a few pixels wide.
    const count = rows[id];
    let plateN = world(smooth.add(T.mul(size).mul(slope.x)).sub(B.mul(size).mul(slope.y)).add(T.mul(size).mul(slope.x).sub(B.mul(size).mul(slope.y)).mul(body.mul(0.5))));
    let mail: N = float(1);
    if (count) {
      const n = (count * 1536) / (plate.unit * 0.79);
      const row = flat.y.mul(n * (1024 / 1536) * 1.12), line = floor(row), bow = fract(row).sub(0.5);
      const course = flat.x.mul(-n).add(mod(line, 2).mul(0.5)).add(bow.mul(bow).mul(1.7)), cell = vec2(floor(course), line);
      const near = smoothstep(0.42, 0.14, fwidth(flat.x).add(fwidth(flat.y).mul(0.67)).mul(n)).mul(smoothstep(0, 0.03, organ.x)).mul(body);
      const own = fract(sin(vec2(cell.dot(vec2(12.7, 31.17)), cell.dot(vec2(26.95, 18.33)))).mul(4375.85)).sub(0.5).mul(0.2);
      plateN = plateN.add(fore.mul(own.x.add(fract(course).sub(0.5).mul(-0.1))).add(aloft.mul(own.y.sub(bow.mul(0.12)))).mul(near)).normalize();
      // The free edge of a scale is a little paler and lies in relief: the next one starts in its shade.
      const at = fract(course), edge = smoothstep(0.62, 0.9, at).mul(smoothstep(1, 0.95, at));
      mail = edge.mul(0.08).sub(smoothstep(0.34, 0, at).mul(own.x.add(0.15))).mul(near).add(1).toVar();
    }
    plateN = plateN.toVar();

    // The iris lies behind the cornea: shift it against the line of sight.
    const view: N = toEye.transformDirection((cameraWorldMatrix as N).inverse());
    const depth = float(1).sub(organ.xy.dot(organ.xy)).max(0).mul(eyeR * plate.unit * 0.24);
    const tilt = vec2(dot(view, T.mul(size)).div(1536), dot(view, B.mul(size)).div(1024)).mul(depth).mul(eye);
    const albedo: N = pigment.sample(uv.sub(tilt)).bias(stretch.mul(0.7)).rgb.toVar();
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

    // With the lamp down a fish that rests loses its colours: darker, and least in the blue.
    if (!night) albedo.assign(albedo.mul(mix(vec3(0.74, 0.8, 0.88), vec3(1), smoothstep(0.38, 0.58, (lamp as N).y))));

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
    // A face turned forward is lit as it stands: the surface alone decides there.
    const form = normal.add(vec3(0, along.y.mul(0.8).mul((web as N).oneMinus()).mul(smoothstep(0.004, 0.07, along.x)).mul(smoothstep(0.75, 0.3, base.dot(ahead))), 0)).normalize().toVar();
    const volume = mix(float(0.44), float(1.3), smoothstep(-0.85, 0.85, form.y));
    const front = lit(form).toVar();
    const through = front.add(lit(normal.negate())).mul(0.5).add((lamp as N).mul(glow).mul(0.1));
    // Creases: around the orbit, under the gill cover and beneath the belly.
    const orbit = smoothstep(0.0, 0.26, socket.sub(1.05).abs()).mul(0.3).add(0.7);
    const gill = float(1).sub(smoothstep(0, 0.011, organ.x.sub(0.002).abs()).oneMinus().mul(0.3)
      .mul(smoothstep(0.95, 0.55, along.y.abs())));
    // Behind the cover runs the slit of the gills. It widens and darkens with every breath.
    const flank = smoothstep(0.86, 0.5, along.y.abs()).mul(body).mul(plate.cover ? 1 : 0);
    const slit = smoothstep(-0.0005, 0.0015, organ.x).mul(smoothstep(breathing.mul(0.008).add(0.004), 0.001, organ.x)).mul(flank).toVar();
    // Between the lips no light comes in, and it is redder the deeper it goes.
    const cleft = smoothstep(0.02, 0.42, aux.z).mul(body).toVar();
    // An open pectoral stands between its flank and the lamp. Fins are darker where they leave the back.
    const oar = along.x.sub(plate.gill + plate.pectoral.length * 0.36).div(plate.pectoral.length * 0.36), lee = along.y.sub(plate.pectoral.at - 0.14).div(0.26);
    const lees = oar.mul(oar).add(lee.mul(lee)).negate().exp().mul(body).mul(0.26);
    const root = smoothstep(0.2, 0, film).mul(web).mul(paddle.oneMinus()).mul(0.3);
    const crease = mix(float(1), orbit.mul(gill), body).mul(lees.add(root).oneMinus()).mul(slit.mul(breathing.mul(0.25).add(0.3)).oneMinus()).mul(cleft.mul(0.6).oneMinus()).mul(pit.mul(0.62).oneMinus()).toVar();
    // Light that has crossed a fin, or the thin stalk of the tail, went through the pigment twice.
    const thin = web.mul(film.mul(0.5).add(0.5)).mul(float(1).sub(ribs.mul(0.5))).mul(0.42)
      .add(body.mul(smoothstep(0.42, 0.76, along.x)).mul(0.16));
    const crossed = albedo.mul(hue).mul(lit(normal.negate())).mul(thin).mul(plate.dense ? 0.4 : 1);
    const flesh = albedo.mul(mix(front, through, web)).add(crossed).mul(crease).mul(mail).mul(body.mul(-0.2 * (plate.matte ?? 0)).add(1));

    const ray: N = reflect(toEye.negate(), normal);
    const gleam = surroundings(ray.y, float(0.2)).mul(shade);
    // A stack of platelets reflects a shorter wave the more it is seen from the side: 490 nm of a
    // tetra's stripe falls to 440 at thirty degrees. Green goes to blue, blue to violet, scale by scale.
    const angle = float(1).sub(facing);
    const aslant = dot((mix(base, plateN, float(0.7)) as N).normalize(), toEye).clamp(0, 1);
    const shorter = float(1).sub(aslant.mul(aslant)).toVar();
    const film0 = mix(hue, vec3(hue.r.mul(0.6).add(hue.b.mul(0.24)), hue.g.mul(0.42), hue.b.max(hue.g.mul(0.9)).mul(1.08)), smoothstep(0.06, 0.85, shorter).mul(0.85));
    const mirror = gleam.mul(film0).mul(crease);
    // Platelets lie almost parallel to the skin: whole rows flash and go dark together
    // as the animal turns, and the strongest flashes lose their hue.
    const half: N = toEye.add(vec3(-0.27, 0.83, 0.49)).normalize();
    const lean: N = mix(base, plateN, float(0.55));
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
    // Rows of scales that happen to face the lamp, in the light of their own pigment.
    wet = wet.add(plateN.dot(half).max(0).pow(22).mul(body).mul(albedo.mul(0.75).add(0.06)).mul(crystal.mul(0.35).add(count ? 0.55 : 0.3)));
    const rim = angle.pow(3).mul(0.09);
    const skin = coat.add((lamp as N).mul(glow).mul(wet)).add((sea as N).mul(rim).mul(float(1).sub(web)));

    // The cornea is a strong dome, whatever the density of the mesh. It mirrors the tubes above.
    // The iris behind it is a shallow funnel of guanine: the lamp crosses the dome and lights the far side.
    const r = radial;
    const swell = ahead.mul(organ.x).add(vec3(0, 1, 0).sub(ahead.mul(ahead.y)).mul(organ.y));
    const dome: N = reflect(toEye.negate(), base.add(swell.mul(0.42)).normalize());
    const funnel = base.sub(swell.mul(0.62)).normalize();
    const ring = smoothstep(0.03, 0.2, albedo.r.max(albedo.g).max(albedo.b)).mul(smoothstep(0.98, 0.86, r));
    const sheen = funnel.dot(half).max(0).pow(9).mul(ring).mul(0.62);
    const iris = albedo.mul(lit(mix(base, funnel, ring)).mul(0.92).add(0.07)).add(mix(hue, vec3(1), 0.25).mul(lamp as N).mul(glow).mul(sheen).mul(albedo.add(0.12)))
      .mul(smoothstep(1.08, 0.84, r).mul(0.66).add(0.34));
    const cornea = iris.add((lamp as N).mul(tubes(dome)).mul(shade).mul(0.8))
      .add(surroundings(dome.y, float(0.3)).mul(angle.pow(4).mul(0.35).add(0.03)));
    const colour = mix(skin, cornea, eye).toVar();
    colour.assign(mix(colour, albedo.mul(vec3(0.1, 0.045, 0.04)), cleft));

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
