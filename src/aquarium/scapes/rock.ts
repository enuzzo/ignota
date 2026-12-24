import { CatmullRomCurve3, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, cameraPosition, mix, normalWorld, normalize, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { post } from '../../render/pipeline';
import { illuminate, seconds } from '../light';
import { crag } from '../nature/crag';
import { coralline } from '../nature/coralline';
import { daylight, grain } from '../nature/daylight';
import { PI, Surface, abs, cos, max, min, noise, sin, sqrt, step, type Relief } from '../nature/field';
import { scallop } from '../nature/scallop';
import { shard, type Bed, type Stone } from '../nature/stone';
import type { RGB } from './water';

/** How one kind of rock looks. Every tank mixes its own from the same tiles. */
export interface Look {
  dark: RGB;
  pale: RGB;
  relief?: 'crag' | 'scallop';
  /** Size of the carved relief, and how deep the lamp reads it. */
  scale?: number;
  bump?: number;
  vein?: RGB;
  /** Growth on the faces that look up. */
  film?: [RGB, number];
  /** Growth in plates on every side, as coralline algae or sponge. */
  crust?: [RGB, number];
  /** Three encrusting corals that share the rock out between them, each in plates with an edge. */
  mantle?: [RGB, RGB, RGB];
  /** Light of its own in the fractures. */
  seam?: RGB;
  sea?: boolean;
  /** A lamp beside the lens, for rock no daylight reaches. It comes up only as the picture gets close. */
  torch?: number;
}

/** x, y, z, radius */
export type Ring = [number, number, number, number];
interface Sweep { flat?: number; rough?: number; sides?: number; density?: number; key?: number; closed?: boolean; lumps?: number }

/** One mass of rock, from whichever shapes the tank asks for. */
export class Rock {
  readonly surface = new Surface();
  readonly site: number[] = [];
  private serial = 0;
  /** Highest point it may reach. Only a rock that leaves the water passes the lid. */
  lid = 2.5;
  constructor(readonly bed: Bed, private readonly key = 4100) {}

  private point(x: number, y: number, z: number, phase: number, light: number) {
    // Rock that meets a pane the lid or the bottom is cut there, as if it had been scribed to the glass.
    x = max(-5.92, min(5.92, x));
    y = max(-2.69, min(this.lid, y));
    z = max(-2.42, min(2.42, z));
    this.surface.position.push(x, y, z);
    this.surface.traits.push(phase, y, light, 1);
    this.site.push(phase * 0.137, y - this.bed(x, z));
  }

  /** Broken stone: foot x and z, height, half width, half depth, lean, strike, roll. */
  shards(list: Stone[], floor?: number) {
    // At the rear pane nobody sees the smallest chips: two thirds of the mesh carry the same outline.
    for (const s of list) shard(this.surface, this.site, this.bed, s, this.key + this.serial++, floor, s[1] < -0.7 ? 0.8 : 1);
    return this;
  }

  /** Water-worn stone: x, z, half width, half height, half depth, lean, tilt. It sits a third of its height in the bed. */
  pebbles(list: [number, number, number, number, number, number, number][], lift = 0.42) {
    for (const [x, z, w, h, d, lean, tilt] of list) {
      const id = this.key + this.serial++, phase = unitAt(192, id) * 174, y0 = this.bed(x, z) + h * lift;
      const div = Math.round(min(72, (w < 0.07 ? 6 : 12) + sqrt(w * h) * 60));
      const power = (v: number, b: number) => Math.sign(v) * abs(v) ** b;
      this.surface.grid(div * 2, div, (s, t) => {
        const theta = s * PI * 2, phi = (t - 0.5) * PI;
        const a = power(cos(theta) * cos(phi), 0.86), b = power(sin(phi), 0.84), c = power(sin(theta) * cos(phi), 0.86);
        const u = a * w, v = b * h;
        const skin = 0.1 * noise(phase + a * 1.4 + c * 0.6, b * 1.5) + 0.04 * noise(phase + u * 6 + c, v * 6) + 0.012 * noise(u * 19 + c * 5, v * 19 + phase);
        const arch = 1 + skin - 0.14 * max(0, b);
        this.point(x + u * arch + lean * b, y0 + v * (1 + skin) + tilt * u, z + c * d * arch, phase, 0.94 + 2 * skin);
      }, true);
    }
    return this;
  }

  /** Reef rock: a knobbed mass around x, y, z with three half sizes. */
  blobs(list: [number, number, number, number, number, number][], rough = 1) {
    for (const [x, y, z, w, h, d] of list) {
      const id = this.key + this.serial++, phase = unitAt(193, id) * 191;
      const div = Math.round(min(64, 14 + sqrt(max(w, d) * h) * 40));
      this.surface.grid(div * 2, div, (s, t) => {
        const theta = s * PI * 2, phi = (t - 0.5) * PI;
        const a = cos(theta) * cos(phi), b = sin(phi), c = sin(theta) * cos(phi);
        const q = a + 0.7 * c, r = b + 0.5 * c - 0.3 * a, m = sqrt(w * h);
        const swell = noise(phase + 1.7 * q, 1.7 * r), knob = noise(phase + 5.2 * q * m ** 0.5, 5.2 * r * m ** 0.5), pit = abs(noise(phase + 12 * q * m, 12 * r * m));
        const f = 1 + rough * (0.25 * swell + 0.13 * knob - 0.1 * (0.4 - pit) + 0.025 * noise(33 * q * m, 33 * r * m + phase));
        this.point(x + a * w * f, y + b * h * f, z + c * d * f, phase, 0.72 + 0.6 * pit + 0.35 * knob);
      }, true);
    }
    return this;
  }

  /** A body of rock drawn along a line: arches, ribs, roots of stone, rings. */
  sweep(rings: Ring[], { flat = 0.85, rough = 1, sides = 34, density = 26, closed = false, lumps = 1.3 }: Sweep = {}) {
    const id = this.key + this.serial++, phase = unitAt(194, id) * 83;
    const curve = new CatmullRomCurve3(rings.map(([x, y, z]) => new Vector3(x, y, z)), closed, 'centripetal');
    const length = curve.getLength(), steps = max(8, Math.round(length * density)), frame = curve.computeFrenetFrames(steps, closed);
    const at = new Vector3();
    let radius = 0;
    this.surface.grid(sides, steps, (s, t) => {
      const j = Math.round(t * steps), a = s * PI * 2, c = cos(a), d = sin(a);
      if (s === 0) {
        const spans = closed ? rings.length : rings.length - 1, station = curve.getUtoTmapping(t, 0) * spans, k = min(spans - 1, Math.floor(station)), f = station - k;
        radius = rings[k][3] * (1 - f) + rings[(k + 1) % rings.length][3] * f;
        curve.getPointAt(t, at);
      }
      // A closed body must meet itself: its noise runs round a circle.
      const along = closed ? 0 : t * length, px = closed ? cos(t * PI * 2) * length * 0.16 : along, pz = closed ? sin(t * PI * 2) * length * 0.16 : 0;
      const swell = noise(phase + lumps * c + px * 0.9, lumps * d + pz * 0.9 + px * 0.4), knob = noise(phase + 3.6 * c + px * 2.4, 3.6 * d + pz * 2.4 - px);
      const chip = abs(noise(phase + 8 * c + px * 6, 8 * d + pz * 6 + px * 3)) ** 0.6;
      const f = radius * (1 + rough * (0.27 * swell + 0.15 * knob + 0.13 * (chip - 0.6)));
      const n = frame.normals[j], b = frame.binormals[j];
      this.point(at.x + f * (c * n.x + d * flat * b.x), at.y + f * (c * n.y + d * flat * b.y), at.z + f * (c * n.z + d * flat * b.z), phase, 0.66 + 0.6 * chip);
    }, true);
    return this;
  }

  /** Any sheet: a cliff, a ceiling, a shell. The rock grows along its own normal by `rough`. */
  sheet(cols: number, rows: number, shape: (s: number, t: number, out: Vector3) => void, rough = 0.1, reverse = false) {
    const id = this.key + this.serial++, phase = unitAt(195, id) * 57;
    const p = new Vector3(), u = new Vector3(), v = new Vector3();
    this.surface.grid(cols, rows, (s, t) => {
      shape(s, t, p);
      shape(s + 0.004, t, u);
      shape(s, t + 0.004, v);
      u.sub(p).cross(v.sub(p)).normalize();
      const q = p.x + 0.6 * p.z, r = p.y - 0.5 * p.z;
      const chip = abs(noise(phase + q * 5, r * 5)) ** 0.6, swell = noise(phase + q * 0.9, r * 0.9), knob = noise(phase + q * 2.6, r * 2.6);
      p.addScaledVector(u, rough * (1.3 * swell + 0.7 * knob + 0.5 * chip));
      this.point(p.x, p.y, p.z, phase, 0.66 + 0.6 * chip);
    }, reverse);
    return this;
  }

  /** What fell off a rock and lies round its foot: x, z, how far it rolled, how many. Large pieces stay close. */
  scree(spots: [x: number, z: number, reach: number, count: number][], key = 7000) {
    return this.blobs(spots.flatMap(([x, z, reach, count], s) => Array.from({ length: count }, (_, i) => {
      const q = (k: number) => unitAt(key + s * 97 + i, k), t = q(0) ** 0.7, a = 2 * PI * q(1), size = 0.3 * (1.15 - 0.85 * t) * (0.6 + 0.8 * q(2)), u = x + reach * (0.35 + 0.65 * t) * cos(a), v = Math.max(-2.1, Math.min(1.9, z + 0.75 * reach * (0.35 + 0.65 * t) * sin(a)));
      return [u, this.bed(u, v) + 0.1 * size, v, size * (1 + 0.5 * q(3)), size * 0.6, size] as [number, number, number, number, number, number];
    })), 0.7);
  }

  /** Basalt: x, z, height above the bed, radius. Six flat sides and a flat top. */
  columns(list: [number, number, number, number][]) {
    for (const [x, z, h, r] of list) {
      const id = this.key + this.serial++, turn = unitAt(196, id) * 0.5, phase = unitAt(197, id) * 91, y0 = this.bed(x, z) - 0.2;
      const tilt = 0.12 * (unitAt(198, id) - 0.5);
      for (let i = 0; i < 6; i++) {
        const a = turn + (i * PI) / 3, b = a + PI / 3, w = 1 + 0.12 * (unitAt(199, id, i) - 0.5);
        this.surface.grid(4, max(4, Math.round(h * 15)), (s, t) => {
          const e = min(1, (1 - t) * h * 14 + 0.86), joint = 0.03 * step(0.06, 0, abs(((t * h * 2.3 + phase) % 1) - 0.5));
          const px = (cos(a) * (1 - s) + cos(b) * s) * r * w * (e - joint), pz = (sin(a) * (1 - s) + sin(b) * s) * r * w * (e - joint);
          const n = 0.02 * noise(phase + px * 8 + pz * 8, t * h * 5);
          this.point(x + px + n, y0 + t * (h + 0.2) + (t > 0.99 ? tilt * px : 0), z + pz + n, phase, 0.9 + 6 * n - 7 * joint);
        }, true);
      }
      this.surface.grid(12, 3, (s, t) => {
        const a = turn + s * PI * 2, k = ((s * 6) % 1) - 0.5, edge = cos(PI / 6) / cos(k * (PI / 3)), wide = 0.875 * (1 + 0.12 * (unitAt(199, id, Math.floor(s * 6) % 6) - 0.5)), px = cos(a) * r * t * edge * wide, pz = sin(a) * r * t * edge * wide;
        this.point(x + px, y0 + h + 0.2 + tilt * px + 0.03 * (1 - t * t), z + pz, phase, 1.05);
      }, false);
    }
    return this;
  }

  geometry() {
    const geo = this.surface.geometry();
    geo.setAttribute('site', new Float32BufferAttribute(this.site, 2));
    return geo;
  }

  mesh(look: Look, relief: Relief, overhead = false) {
    const geo = this.geometry();
    if (!overhead) relief.raster(geo);
    relief.bake(geo);
    const mesh = new Mesh(geo, skin(look, overhead));
    mesh.name = 'Rock';
    return mesh;
  }
}

function skin({ dark, pale, relief = 'crag', scale = 0.64, bump = 2.7, vein, film, crust, mantle, seam, sea, torch }: Look, overhead: boolean) {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const p: N = positionWorld, flat: N = normalWorld, a: N = attribute('traits', 'vec4'), site: N = attribute('site', 'vec2');
  const axes = flat.abs().pow(5), share = axes.div(axes.x.add(axes.y).add(axes.z));
  const carve = relief === 'crag' ? crag : scallop, q = p.add(vec3(site.x)).mul(scale);
  const front = carve(vec2(q.x.mul(0.94).add(q.y.mul(0.34)), q.y.mul(0.94).sub(q.x.mul(0.34)).mul(0.72)));
  const above = carve(q.xz.mul(vec2(0.8, 1))), flank = carve(q.zy.mul(vec2(1, 0.76)));
  const carved = front.mul(share.z).add(above.mul(share.y)).add(flank.mul(share.x));
  const cut = vec3(
    front.b.sub(0.5).mul(share.z).add(above.b.sub(0.5).mul(share.y)),
    front.a.sub(0.5).mul(share.z).add(flank.a.sub(0.5).mul(share.x)),
    above.a.sub(0.5).mul(share.y).add(flank.b.sub(0.5).mul(share.x))
  );
  const wide = grain(q.xy.add(q.zx.mul(0.6)).mul(0.31)), fine: N = grain(q.xy.mul(2.3)).mul(share.z).add(grain(q.zy.mul(2.3)).mul(share.x)).add(grain(q.xz.mul(2.3)).mul(share.y));
  // The grain of the stone itself comes up as the picture gets close: over a whole stone its tile would show.
  const close = (post.macro as N).pow(1.5);
  const near = (uv: N): N => grain(uv.mul(11.7)), tiny: N = near(q.xy).mul(share.z).add(near(q.zy).mul(share.x)).add(near(q.xz).mul(share.y));
  // Under the sea nothing stays bare: plates of limestone algae, warts and pores.
  const living = sea && (crust || mantle), plates = (uv: N): N => coralline(uv.mul(1.05));
  const lime: N = living ? plates(q.xy).mul(share.z).add(plates(q.zy).mul(share.x)).add(plates(q.xz).mul(share.y)) : undefined;
  const skinned = living ? vec3(lime.b.sub(0.5), lime.a.sub(0.5), lime.a.sub(0.5).mul(share.y)).mul(1.5) : vec3(0);
  // The same water and the same breaks at a third of the size: dry stone is crisp from any distance.
  const small = q.mul(2.93), hew = !mantle ? [carve(vec2(small.x.mul(0.8).sub(small.y.mul(0.6)), small.y.mul(0.8).add(small.x.mul(0.6)).mul(0.8))), carve(small.xz), carve(small.zy.mul(vec2(1, 0.8)))] : undefined;
  const chisel: N = hew ? hew[0].mul(share.z).add(hew[1].mul(share.y)).add(hew[2].mul(share.x)) : undefined;
  const notch = hew ? vec3(chisel.b.sub(0.5), chisel.a.sub(0.5), chisel.b.sub(chisel.a)).mul(1.1) : vec3(0);
  const n: N = normalize(flat.add(cut.mul(bump)).add(notch).add(skinned).add(vec3(fine.b.sub(0.5), fine.a.sub(0.5), wide.b.sub(0.5)).mul(0.36)).add(vec3(tiny.b.sub(0.5), tiny.a.sub(0.5), tiny.b.sub(tiny.a)).mul(close.mul(1.15))));
  let colour: N = mix(vec3(...dark), vec3(...pale), smoothstep(0.28, 0.72, wide.g.mul(0.6).add(fine.r.mul(0.4))));
  colour = colour.mul(smoothstep(0.02, 0.62, carved.r).mul(0.8).add(0.42)).mul(fine.r.mul(0.7).add(0.65)).mul(tiny.r.sub(0.5).mul(2.8).clamp(-0.6, 0.2).mul(close).add(1)).mul(a.z.clamp(0.4, 1.3));
  if (hew) colour = colour.mul(smoothstep(0.08, 0.56, chisel.r).mul(0.62).add(0.5));
  if (vein) colour = mix(colour, vec3(...vein), smoothstep(0.12, 0.5, hew ? carved.g.max(chisel.g.mul(0.7)) : carved.g).mul(0.85));
  if (crust) colour = mix(colour, mix(vec3(...crust[0]), vec3(...crust[0]).mul(vec3(0.95, 0.55, 1.5)), smoothstep(0.42, 0.6, wide.b)).mul(fine.g.mul(1.1).add(0.45)).mul(carved.r.mul(0.7).add(0.5)), smoothstep(0.62 - 0.4 * crust[1], 0.72 - 0.34 * crust[1], wide.r.mul(0.58).add(fine.g.mul(0.42))).mul(0.9));
  if (mantle) {
    const plan = grain(q.xy.mul(0.83).add(q.zx.mul(0.52))), cells = front.r.mul(0.35).add(fine.r.mul(0.9)).add(0.32), edge = fine.g.sub(0.5).mul(0.1);
    const lay = (tone: RGB, where: N, from: number) => (colour = mix(colour, vec3(...tone).mul(cells).mul(smoothstep(from, from + 0.13, where.add(edge)).mul(-0.45).add(1.45)), smoothstep(from, from + 0.025, where.add(edge)).mul(0.78)));
    lay(mantle[0], plan.r, 0.52);
    lay(mantle[1], plan.g, 0.6);
    lay(mantle[2], plan.r.oneMinus(), 0.63);
  }
  if (living) {
    const rim = smoothstep(0.12, 0.4, lime.r).mul(smoothstep(0.4, 0.62, lime.r).oneMinus());
    const tint = mix(vec3(0.72, 0.8, 1.05), vec3(1.22, 0.96, 0.9), lime.g);
    colour = colour.mul(tint).mul(lime.r.mul(0.95).add(0.34)).mul(lime.g.mul(0.5).add(0.72));
    colour = mix(colour, colour.mul(1.2).add(vec3(0.05, 0.036, 0.042)), rim.mul(0.55));
  }
  // Algae and young moss keep to the crannies first, then close over the faces that look up.
  if (film) colour = mix(colour, mix(vec3(...film[0]), vec3(...film[0]).mul(vec3(1.7, 1.45, 1.1)), fine.g).mul(fine.r.mul(1.5).add(0.25)).mul(carved.r.mul(0.6).add(0.6)), smoothstep(0.98 - film[1], 1.14 - film[1], flat.y.mul(0.5).add(wide.g.mul(0.55)).add(fine.b.mul(0.42)).sub(carved.r.sub(0.5).mul(0.16))).mul(0.88));
  // The light dies where a stone meets the ground.
  const contact = overhead ? 1 : smoothstep(-0.02, 0.36, site.y.add(fine.r.sub(0.5).mul(0.2))).mul(0.6).add(0.4);
  const shade = a.w.mul(0.72).add(overhead ? 0.5 : 0.36);
  if (sea) mat.colorNode = illuminate(colour.mul(contact).mul(shade), n, true);
  else {
    const incidence = n.dot(vec3(-0.48, 0.816, 0.322)).mul(0.93).add(0.07).max(0).pow(1.15);
    mat.colorNode = daylight(colour.mul(contact), shade, incidence);
  }
  if (torch) {
    const facing = n.dot((cameraPosition as N).sub(p).normalize()).max(0);
    mat.colorNode = (mat.colorNode as N).add(colour.mul(facing.mul(0.85).add(0.15)).mul((post.macro as N).mul(torch)));
  }
  if (seam) {
    const pulse = p.x.mul(1.3).add(p.y.mul(1.7)).sub((seconds as N).mul(0.5)).sin().mul(0.25).add(0.75);
    mat.colorNode = (mat.colorNode as N).add(vec3(...seam).mul(smoothstep(0.001, 0.013, wide.r.sub(0.5).add(fine.r.sub(0.5).mul(0.022)).abs()).oneMinus().mul(1.6).add(smoothstep(0, 0.05, wide.r.sub(0.5).abs()).oneMinus().mul(0.06))).mul(smoothstep(0.44, 0.58, wide.g)).mul(smoothstep(0, 2.4, site.y).oneMinus()).mul(pulse));
  }
  return mat;
}
