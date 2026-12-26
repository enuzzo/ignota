import { Color, DoubleSide, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, cameraPosition, float, fract, mix, normalWorld, normalize, positionGeometry, positionWorld, smoothstep, uniform, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { current } from '../current';
import { illuminate, lamp } from '../light';
import { grain } from '../nature/daylight';
import { PI, Surface, abs, cos, max, min, sin, step } from '../nature/field';
import type { Kit } from './kit';

/**
 * The skin of the mantle. Crystals under it throw back blue and green, algae between them drink the rest:
 * fine lines that run from the slit to the rim and break into spots, a pale hem, and a row of eyes along it.
 */
function mantle(middle: string, margin: string) {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const dark: N = uniform(new Color(middle)), pale: N = uniform(new Color(margin));
  const a: N = attribute('traits', 'vec4'), p: N = positionGeometry, u: N = a.x, t: N = a.y, hole: N = a.z;
  mat.positionNode = p.add(current(p).mul(vec3(4, 1.1, 5.1)).mul(a.w));
  const lie = vec2(u.mul(2.4), t.mul(0.55)), warp = grain(lie.mul(1.7)), drift: N = warp.rg.sub(0.5);
  const rays: N = grain(vec2(u.mul(9), t.mul(0.36)).add(drift.mul(0.16))), net: N = grain(vec2(u.mul(5.2), t.mul(1.2)).add(drift.mul(0.3))), dust: N = grain(vec2(u.mul(17), t.mul(3.9)));
  // Dark channels between bright ribs, cut across into dashes and spots further out.
  const rib = smoothstep(0.4, 0.62, rays.r.mul(0.62).add(net.g.mul(0.38))), dash = smoothstep(0.43, 0.6, net.r.mul(0.55).add(dust.r.mul(0.45)).add(t.mul(0.05)));
  const thread = smoothstep(0.075, 0.015, net.g.sub(0.5).abs());
  const n: N = normalize((normalWorld as N).add(vec3(rays.b.sub(0.5), dust.b.sub(0.5), dust.a.sub(0.5)).mul(0.9)));
  const facing = n.dot((cameraPosition as N).sub(positionWorld).normalize()).abs();
  // The crystals are thin films: seen aslant their colour slides from green to blue to violet.
  const film = mix(pale.mul(vec3(0.62, 0.7, 1.5)).add(vec3(0.05, 0, 0.12)), pale, smoothstep(0.25, 0.85, facing));
  let skin: N = mix(dark.mul(0.34), dark, dust.g.mul(0.8).add(0.3));
  skin = mix(skin, film, rib.mul(dash).mul(smoothstep(-0.1, 0.75, t)).mul(0.95));
  skin = mix(skin, film.mul(1.25).add(0.03), thread.mul(0.55).mul(smoothstep(0.05, 0.3, t)));
  skin = mix(skin, vec3(0.62, 0.5, 0.2), smoothstep(0.57, 0.66, net.b.mul(0.5).add(warp.r.mul(0.5))).mul(smoothstep(0.2, 0.6, t)).mul(0.5));
  const hem = smoothstep(0.86, 0.93, t).mul(smoothstep(1.01, 0.97, t));
  skin = mix(skin, film.mul(0.8).add(vec3(0.16, 0.2, 0.17)), hem.mul(0.6));
  const bead = vec2(fract(u.mul(74)).sub(0.5).mul(0.52), t.sub(0.8).mul(9)).length();
  skin = mix(skin, vec3(0.62, 0.95, 0.85), smoothstep(0.2, 0.15, bead).mul(0.75));
  skin = mix(skin, vec3(0.004, 0.008, 0.016), smoothstep(0.13, 0.08, bead));
  skin = skin.mul(float(1).sub(hole.mul(0.97)));
  // Wet and velvety: a soft sheen from the lamp, none in the dark of a mouth.
  const half = (cameraPosition as N).sub(positionWorld).normalize().add(vec3(-0.27, 0.87, 0.41)).normalize();
  mat.colorNode = illuminate(skin, n, true).add((lamp as N).mul(n.dot(half).max(0).pow(9).mul(0.03)).mul(hole.oneMinus()));
  return mat;
}

/** Folds of the rim: five waves that both valves share, so that they would close. */
const mouths = [[-0.16, 0.034, 0.014, 2.9], [0.14, 0.021, 0.05, 1.15]];
const fold = (s: number) => cos(s * PI * 9);
/** The rim of one valve, -1 to 1 along the hinge line; `side` is -1 or 1. Lengths in shell lengths. */
const rim = (s: number, side: number, out: Vector3) => {
  const a = PI * s, belly = max(0, sin(a)) ** 0.62, f = fold(s) * belly;
  return out.set(-0.5 * cos(a), 0.4 + 0.04 * f + 0.06 * belly, side * (0.13 * belly + 0.042 * f + 0.004));
};

/**
 * A giant clam as it lives: hinge down in the sand, valves open to the sun, the mantle spread over both rims.
 * `turn` is round the vertical and `lean` towards the glass, in radians. The two colours are those of the mantle, middle and margin.
 */
export function clam(kit: Kit, x: number, z: number, size: number, turn: number, middle: string, margin: string, key = 6100, lean = 0.62) {
  const y = kit.bed(x, z) + (0.1 * sin(lean) - 0.09) * size, c = cos(turn), d = sin(turn), e = cos(lean), f = sin(lean), p = new Vector3();
  const put = (v: Vector3) => { const up = v.y * e - v.z * f, out = v.z * e + v.y * f; return v.set(x + size * (v.x * c - out * d), y + size * up, z + size * (v.x * d + out * c)); };
  // Dead white is for shells in a shop: a living one is cream and rose, grown over with crusts.
  kit.rock({ dark: [0.36, 0.31, 0.26], pale: [0.66, 0.59, 0.5], relief: 'scallop', scale: 0.34, bump: 1.1, sea: true, film: [[0.36, 0.2, 0.27], 0.42] }, (r) => {
    for (const side of [-1, 1]) r.sheet(size > 2 ? 200 : 110, size > 2 ? 96 : 44, (s, t, out) => {
      rim(s, side, out);
      // From the hinge the shell swells outwards, then climbs. Its five folds grow with it.
      const q = max(0, t) ** 0.85, crest = fold(s), swell = max(0, sin(PI * s)) ** 0.8;
      const bulge = sin(PI * (0.08 + 0.75 * t)) * 0.17 * swell * (1 + 0.3 * crest * t);
      // Each season left a lip that stands off the shell: broad on the back of a fold, almost nothing in a furrow.
      const row = t * 8 + 0.22 * crest + 0.12 * sin(s * 61) + 0.1 * sin(s * 23), lip = (row - Math.floor(row)) ** 2.4;
      const scute = 0.034 * lip * step(-0.75, 0.8, crest) * swell * min(1, t * 2.4) * step(1, 0.93, t);
      out.set(out.x * (0.42 + 0.58 * q), out.y * q + scute * 0.35, out.z * (0.25 + 0.75 * t) + side * (bulge + scute));
      put(out);
    }, 0.012, side > 0);
  }, false, key);
  const flesh = new Surface(), large = size > 2, along = (px: number) => Math.acos(max(-1, min(1, -px / 0.5))) / PI;
  const at = (v: Vector3, u: number, t: number, hole: number, flex: number) => { put(v); flesh.position.push(v.x, v.y, v.z); flesh.traits.push(u, t, hole, flex); };
  for (const side of [-1, 1]) flesh.grid(large ? 360 : 150, large ? 44 : 22, (u, t) => {
    const wave = fold(u);
    rim(u, side, p);
    // From the slit in the middle over the rim, and a little down the outside, in ruffles.
    const wide = p.z * side, reach = t * 1.42, ruffle = 0.02 * sin(u * PI * 34 + side) * t * t;
    // The hem is a living edge: it hangs lower here than there, in lobes of no two sizes, and turns up at its very end.
    const hem = step(0.72, 1, t) * max(0, sin(PI * u)) ** 0.5, lobe = 0.5 * sin(u * PI * 13 + 1.3 * side) + 0.32 * sin(u * PI * 29 + 2 * side) + 0.18 * sin(u * PI * 53);
    p.z = side * (wide * reach + ruffle + hem * (0.012 * sin(u * PI * 53 + 1) + 0.016 * step(0.93, 1, t)));
    p.x *= 0.96 + 0.05 * t;
    // The folds belong to the rim. Along the middle the flesh lies flat.
    p.y -= 0.04 * wave * max(0, sin(PI * u)) ** 0.62 * (1 - min(1, t * 1.4)) ** 1.5;
    p.y += -0.035 * (1 - t) - 0.055 * step(0.68, 1, t) ** 2 + 0.018 * sin(PI * t) + 0.012 * wave * t + ruffle * 0.6 - hem * (0.03 * lobe + 0.012) + 0.012 * step(0.94, 1, t) * hem;
    // Where a mouth opens, the flesh goes down into the dark.
    let hole = 0;
    for (const [x0, r, , long] of mouths) hole = max(hole, step(1.05, 0.5, Math.hypot((p.x - x0) / (r * long), p.z / (r * 0.85))));
    p.y -= 0.16 * hole;
    at(p, u, t, hole, 0.012 * t);
  }, side > 0);
  // The halves of the mantle are grown together but for two mouths. The long one takes the water in between
  // lips with a fringe, the other is a low chimney that gives it back. Both wear the same skin and go dark inside.
  for (const [x0, r, h, long] of mouths) flesh.grid(large ? 64 : 34, 18, (s, t) => {
    const a = s * PI * 2, out = min(1, t / 0.6), into = max(0, (t - 0.6) / 0.4), lip = sin(PI * step(0.4, 0.85, t));
    const wobble = 1 + 0.09 * sin(a * 3 + x0 * 40) + 0.05 * sin(a * 7), q = r * wobble * (1 + 1.6 * (1 - out) ** 2.2 - 0.62 * into ** 0.7);
    const up = h * (out ** 1.7 - 1.5 * into ** 1.4) + 0.2 * r * lip, fringe = 0.09 * r * sin(a * 19) * lip * (long > 2 ? 1 : 0.3);
    const px = x0 + q * cos(a) * long, belly = max(0, sin(PI * (0.5 + px * 0.8))) ** 0.62;
    p.set(px, 0.366 + 0.06 * belly + up, (q + fringe) * sin(a) * 0.85);
    at(p, along(px), 0.05 + 0.16 * out * (1 - into) + 0.1 * abs(sin(a)), step(0.6, 0.9, t), 0.003 * out);
  });
  kit.flesh(new Mesh(flesh.geometry(), mantle(middle, margin)));
}
