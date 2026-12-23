import { DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, type BufferAttribute } from 'three/webgpu';
import { attribute, cameraPosition, cos as swing, float, mix, normalize, positionWorld, sin as wave, smoothstep, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { illuminate, seconds } from '../light';
import { grain } from '../nature/daylight';
import { PI, Surface, abs, cos, exp, max, min, noise, sin, step, type Relief } from '../nature/field';
import { since, type Moment } from './moment';
import { dusk } from './pulse';
import type { RGB } from './water';

/** A coiled shell: every turn is the last one, grown by the same share, and lies against it. */
export interface Coil {
  at: [number, number, number];
  /** Radius at angle zero and growth per radian; the angles where it begins and where its mouth is; how it is turned. */
  start: number;
  growth: number;
  first: number;
  last: number;
  turn: number;
  /** Ribs in one whole turn. */
  ribs: number;
  dark: RGB;
  pale: RGB;
  band: RGB;
  glow: RGB;
  moment: Moment;
}

/** Distance along the spiral at which a rib stands: they lean forward on the flank and arch over the back. */
const lean = (f: number) => 0.13 * sin(2 * f) - 0.1 * cos(f);

export function coil(spec: Coil, relief: Relief) {
  const { at, start, growth, first, last, turn, ribs } = spec, body = new Surface(), grown: number[] = [];
  const size = (a: number) => start * exp(growth * a);
  /** `f` goes round the tube: 0 on the back, half a turn where it lies on the turn before. */
  const skin = (a: number, f: number, inside: number) => {
    const c = cos(f), s = sin(f), q = size(a), b = a + lean(f), back = 0.5 + 0.5 * c, flank = abs(s);
    // Each rib splits in two on its way to the back, with a knot where it does.
    const wave1 = cos(b * ribs), wave2 = cos(b * ribs * 2 + 1.1), ridge = (w: number) => (0.5 + 0.5 * w) ** 1.5;
    const knot = ridge(wave1) ** 3 * exp(-(((c - 0.22) / 0.2) ** 2)) * step(0.3, 0.8, flank);
    const rib = ridge(wave1) * step(-0.95, -0.2, c) * (1 - 0.75 * step(0.2, 0.75, c)) + 0.72 * ridge(wave2) * step(0.1, 0.7, c);
    const worn = 0.018 * noise(a * 3.1 + 7, 2.1 * s + 5) + 0.012 * noise(a * 9, 6 * s + 11) + 0.006 * noise(a * 41, 9 * f);
    const lip = step(last - 0.3, last, a + 0.3 * s * step(last - 1.7, last, a)), keel = 0.05 * exp(-((f > PI ? f - 2 * PI : f) ** 2) / 0.02) * (0.75 + 0.25 * cos(b * ribs * 4));
    const k = inside ? 0.96 - 0.05 * inside + 0.17 * lip ** 3 + 0.02 * ridge(wave1) : 1 + 0.085 * rib + 0.07 * knot + keel + worn + 0.17 * lip ** 3;
    // The side that lies on the last turn is hollowed by it.
    const wide = 0.4 * q * (1 + 0.1 * back), r = q * (0.9 + (c > 0 ? 0.42 : 0.43) * c * k), z = wide * s * (0.86 + 0.14 * flank) * k;
    return { r, z, rib: min(1, rib + 0.6 * knot), q, b };
  };
  const point = (a: number, f: number, inside: number, dark: number) => {
    // The side towards the visitor stops short, so one looks a little way into the mouth.
    a -= 0.3 * sin(f) * step(last - 1.7, last, a);
    const p = skin(a, f, inside), w = a + turn;
    const x = at[0] + p.r * cos(w), y = at[1] + p.r * sin(w), z = max(-2.44, at[2] + p.z);
    body.position.push(x, y, z);
    body.traits.push(p.b, y, p.rib, 1);
    grown.push(a, cos(f), p.q, dark);
  };
  const sides = 72, count = Math.round(((last - first) / (2 * PI)) * ribs * 7.5);
  body.grid(sides, count, (s, t) => point(first + (last - first) * t, PI + s * 2 * PI, 0, 0));
  // Round the lip and back into the dark: the room it lived in.
  body.grid(sides, 26, (s, t) => { const b = max(0, t - 0.04) / 0.96; point(last - 1.9 * b ** 1.3 + (t < 0.04 ? 0.012 * sin(t * 25 * PI) : 0), PI + s * 2 * PI, 0.35 * step(0, 0.04, t) + 0.65 * step(0, 0.35, b) + 5 * b ** 7, 0.02 + b); });
  const geo = body.geometry(), n = geo.attributes.normal as BufferAttribute, row = sides + 1;
  // The tube closes on itself along a line.
  for (let j = 0; j < body.count; j += row) { const k = j + sides, x = n.getX(j) + n.getX(k), y = n.getY(j) + n.getY(k), z = n.getZ(j) + n.getZ(k), l = Math.hypot(x, y, z) || 1; n.setXYZ(j, x / l, y / l, z / l); n.setXYZ(k, x / l, y / l, z / l); }
  geo.setAttribute('grown', new Float32BufferAttribute(grown, 4));
  relief.bake(geo);
  const mesh = new Mesh(geo, matter(spec));
  mesh.name = 'stone';
  return mesh;
}

function matter({ dark, pale, band, glow, last, moment, at: seat }: Coil) {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide }), p: N = positionWorld, a: N = attribute('traits', 'vec4'), g: N = attribute('grown', 'vec4');
  const flat: N = normalize(attribute('normal', 'vec3') as N), eye = normalize((cameraPosition as N).sub(p));
  const outer = g.w.lessThan(0.01).select(float(1), float(0)) as N, face = flat.mul(flat.dot(eye).sign()) as N;
  // Everything on it is drawn along its growth, in the measure of the turn it is on.
  const across = g.y, uv = vec2(a.x.mul(0.9), across.mul(0.42)), scale = g.z;
  const wide = grain(uv.mul(0.33).add(vec2(0.1, 0.37))), mid = grain(uv.mul(vec2(0.7, 1.7))), fine: N = grain(vec2(p.x, p.y).mul(1.6).add(p.z)), tiny: N = grain(vec2(p.x.add(p.z.mul(0.6)), p.y.sub(p.z.mul(0.4))).mul(6.3));
  // Lines of growth: hair fine, close together where it grew slowly.
  const lines = wave(a.x.mul(260).add(wide.g.mul(40))) as N, hair = lines.mul(0.5).add(0.5).mul(smoothstep(0.12, 0.5, scale));
  const along = normalize(vec3(p.y.sub(seat[1]).negate(), p.x.sub(seat[0]), 0)) as N;
  const n = normalize(face.add(vec3(fine.b.sub(0.5), fine.a.sub(0.5), tiny.b.sub(0.5)).mul(0.34)).add(vec3(tiny.b.sub(0.5), tiny.a.sub(0.5), 0).mul(0.3)).add(along.mul(swing(a.x.mul(260).add(wide.g.mul(40))) as N).mul(outer.mul(0.09)))) as N;
  let colour: N = mix(vec3(...dark), vec3(...pale), smoothstep(0.02, 0.75, a.z.mul(0.62).add(mid.r.mul(0.32)).add(across.mul(0.12)).add(0.08)));
  // Bands of colour laid down season after season, and a flame on every rib.
  const flame = smoothstep(0.5, 0.62, wave(a.x.mul(5.5).add(across.mul(2.2)).add(mid.g.mul(3))).mul(0.3).add(wide.r.mul(0.7)).add(0.1) as N);
  colour = mix(colour, vec3(...band).mul(mid.r.mul(0.8).add(0.55)), flame.mul(0.5)).mul(hair.mul(-0.16).add(1.05)).mul(tiny.r.mul(0.55).add(0.72));
  // Where the outer coat has gone the mother of pearl shows, with the seams of the old rooms in it.
  const bare = smoothstep(0.55, 0.6, wide.b.mul(0.35).add(mid.b.mul(0.1)).add(wide.g.mul(0.5)).add(across.mul(0.035)).add(0.045)).mul(outer);
  const turnOf = flat.dot(eye).abs(), hue = turnOf.mul(9).add(a.x.mul(1.7)).add(mid.r.mul(5)).add(across.mul(2));
  const pearl = mix(vec3(0.62, 0.52, 0.42), (vec3(0, 2.1, 4.2).add(hue) as N).cos().mul(0.3).add(0.55), 0.62) as N;
  const lobes = wave(across.mul(9).add(1)).mul(0.1).add((wave(across.mul(31)) as N).mul(0.045)).add((wave(across.mul(83)) as N).mul(0.02)) as N;
  const seam = smoothstep(0.035, 0.09, a.x.add(lobes).mul(3.1).fract().sub(0.5).abs()).oneMinus().mul(bare);
  const inner = outer.oneMinus();
  colour = mix(colour, pearl.mul(mid.r.mul(0.5).add(0.6)).mul((g.w.mul(-9).exp() as N).mul(inner).mul(1.5).add(1)), bare.max(inner));
  colour = mix(colour, vec3(...dark).mul(0.55), seam.mul(0.8));
  const edge = smoothstep(0.55, 0.6, wide.b.mul(0.35).add(mid.b.mul(0.1)).add(wide.g.mul(0.5)).add(across.mul(0.035)).add(0.06)).mul(outer).sub(bare).max(0);
  colour = colour.mul(edge.mul(-0.35).add(1));
  // Dust and a brown film lie in the furrows and where turn meets turn.
  const crease = smoothstep(-0.98, -0.35, across), low = smoothstep(0, 1, a.z);
  colour = mix(vec3(...dark).mul(0.6), colour, crease.mul(low.mul(0.6).add(0.4)).max(inner)).mul(outer.mul(crease.mul(0.35).add(0.65)).add(inner));
  const deep = (g.w.mul(-5.8).exp() as N).mul((wave(g.x.mul(46).add(wide.g.mul(9))) as N).mul(0.16).add((wave(g.x.mul(171)) as N).mul(0.08)).add(0.86)), shade = a.w.mul(0.6).add(0.5);
  const gleam = n.dot(normalize(eye.add(vec3(-0.27, 0.87, 0.41)))).max(0);
  const wet = gleam.pow(60).mul(0.35).add(gleam.pow(9).mul(0.12)).mul(bare.max(inner).mul(1.3).add(0.25)).mul(outer.mul(0.7).add(0.3));
  mat.colorNode = illuminate(colour.mul(shade).mul(mix(float(1), deep, inner)), n, true).add(illuminate(vec3(0.95, 0.9, 0.82), n, true).mul(wet));
  // Once in a while a light leaves the heart of it and walks the whole spiral, slow in the small turns, and comes out of the mouth.
  const t = since(moment), head = (t.mul(moment.speed).add(4)).min(last + 9), gap = head.sub(g.x), front = smoothstep(0, 0.5, gap).mul(gap.max(0).mul(-0.42).exp());
  const rest = (wave(g.x.mul(0.8).sub((seconds as N).mul(0.35))) as N).mul(0.5).add(0.5).pow(4).mul(0.1);
  // The light is under the skin: it shows through the furrows, the seams and the bare pearl, not through the ribs.
  const through = low.oneMinus().mul(0.55).add(bare.mul(0.3)).add(seam.mul(1.2)).add(0.1).mul(crease.mul(0.5).add(0.5)).mul(mid.r.mul(0.8).add(0.5));
  const mouth = smoothstep(last - 1, last + 1.5, head).mul(smoothstep(last + 1, last + 9, head).oneMinus()).mul(2.2).add(0.1);
  mat.colorNode = (mat.colorNode as N).add(vec3(...glow).mul(outer.mul(through).mul(front.add(rest)).add(inner.mul(smoothstep(0.06, 0.95, g.w).pow(1.4)).mul(mid.r.mul(0.7).add(0.5)).mul(mouth))).mul(dusk(0.45)));
  return mat;
}
