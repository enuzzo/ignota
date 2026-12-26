import {
  AddEquation, CustomBlending, DynamicDrawUsage, Float32BufferAttribute, BufferGeometry, DoubleSide, HalfFloatType,
  InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, NodeMaterial, OneFactor, OrthographicCamera,
  QuadMesh, RenderTarget, Scene, Uint32BufferAttribute, Vector2, type BufferAttribute,
} from 'three/webgpu';
import { attribute, cos, exp, float, hash, length, max, min, mix, mx_noise_float, positionGeometry, screenCoordinate, sin,
  smoothstep, texture, tanh, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import type { N } from '../tsl';
import { renderer } from '../render/stage';

/**
 * A light microscope in two steps, as in the instrument.
 *
 * 1. The specimen. Every structure adds two things to one floating point picture: how much it delays
 *    the light (r, the optical path) and what its pigment or stain does (gba). Transparent matter adds
 *    up whatever the order, so nothing is sorted. Each structure is blurred by its own distance from
 *    the plane of focus: that is where the depth of a cell comes from.
 * 2. The technique. One pass forms the image from that field: interference contrast shows the slope of
 *    the path, phase contrast the path against its blurred surroundings (hence the halo), dark field
 *    only what scatters, fluorescence only what glows.
 */
export type Technique = 'DIC' | 'PC' | 'DF' | 'FL' | 'CLSM' | 'ET';
export type Ink = readonly [number, number, number];

/** Constants of one preparation: chosen by the family, varied by the seed. */
export interface Illumination {
  technique: Technique;
  /** DIC: retardation of the empty field in micrometres, which sets the colour of the background. */
  bias?: number;
  /** DIC: how far the slopes move along the interference colours. */
  relief?: number;
  /** Filter in the light path (DIC, PC), or tint of the scattered light (DF). */
  tint?: Ink;
  /** Patch stop of Rheinberg illumination: colour of the empty dark field. */
  stop?: Ink;
  gain?: number;
}

const dynamic = <T extends BufferAttribute>(a: T): T => { a.setUsage(DynamicDrawUsage); return a; };

/** Everything adds up. */
function additive(output: N, position: N): NodeMaterial {
  const m = new NodeMaterial();
  m.fragmentNode = output;
  m.positionNode = position;
  m.transparent = true;
  m.depthTest = m.depthWrite = false;
  m.side = DoubleSide;
  m.blending = CustomBlending;
  m.blendEquation = m.blendEquationAlpha = AddEquation;
  m.blendSrc = m.blendDst = m.blendSrcAlpha = m.blendDstAlpha = OneFactor;
  m.toneMapped = false;
  return m;
}

/** Depth in focus, blur per unit of distance from it, world size of a pixel. */
export class Focus {
  readonly plane = uniform(0);
  readonly spread = uniform(.12);
  readonly pixel = uniform(.003);
  /** Radius of the blur at depth z, with half a pixel for clean edges. */
  blur(z: N): N { return z.sub(this.plane).abs().mul(this.spread).add(this.pixel.mul(.6)); }
}

/**
 * Round matter: droplets, vacuoles, nuclei, plastids, specks. Written afresh each frame, in any order.
 * `shell` 0 is a solid body, 1 a hollow one that shows its membrane. `rough` mottles the inside.
 */
export class Grains {
  readonly mesh: Mesh;
  count = 0;
  private a: InstancedBufferAttribute;
  private b: InstancedBufferAttribute;
  private c: InstancedBufferAttribute;
  private geometry = new InstancedBufferGeometry();
  constructor(private limit: number, focus: Focus, rough: boolean) {
    const g = this.geometry;
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const make = () => dynamic(new InstancedBufferAttribute(new Float32Array(limit * 4), 4));
    g.setAttribute('ga', this.a = make());
    g.setAttribute('gb', this.b = make());
    g.setAttribute('gc', this.c = make());
    const a = attribute('ga', 'vec4') as N, b = attribute('gb', 'vec4') as N, c = attribute('gc', 'vec4') as N;
    const axes = vec2(a.w, a.w.mul(b.x)) as N;
    const blur = focus.blur(a.z);
    const q = (positionGeometry as N).xy.mul(vec2(1).add(vec2(blur.mul(1.9)).div(axes)));
    const e = q.mul(axes), s = sin(b.y), k = cos(b.y);
    const position = vec3(a.x.add(e.x.mul(k)).sub(e.y.mul(s)), a.y.add(e.x.mul(s)).add(e.y.mul(k)), 0);
    const at = varying(q) as N, ink = varying(c) as N;
    const soft = varying(blur.div(a.w.mul(b.x.sqrt()))) as N;
    const look = varying(vec2(b.z, b.w)) as N;
    const r = length(at);
    // A sphere delays light by its chord. Out of focus the chord spreads out and keeps its total.
    const wide = soft.add(1), p = min(soft.mul(1.1), 2).add(.5);
    const solid = max(float(1).sub(r.mul(r).div(wide.mul(wide))), 0).pow(p).mul(p.add(1).div(1.5)).div(wide.mul(wide));
    const wall = soft.mul(.62).add(.085);
    const ring = exp(r.sub(.92).div(wall).pow(2).negate()).mul(float(.13).div(wall));
    let body: N = mix(solid, ring, look.y);
    // Rings of diffraction open round a drop that is well out of focus: two or three soft ones, however far it is.
    const spreadOut = max(wide.div(2.2), 1);
    body = body.mul(cos(r.mul(7.5).div(spreadOut)).mul(min(soft, .55)).mul(float(.4).div(spreadOut.sqrt())).add(1));
    if (rough) {
      const id = varying(vec2(a.w.mul(977), c.w)) as N;
      const n = (mx_noise_float as N)(vec3(at.mul(2.3), id.x)).add((mx_noise_float as N)(vec3(at.mul(6.1), id.x.add(9))).mul(.7));
      body = body.mul(n.mul(id.y).mul(float(1).div(soft.mul(4).add(1))).add(1).max(.05));
      this.mesh = new Mesh(g, additive(vec4(body.mul(look.x), ink.rgb.mul(body)), position));
    } else this.mesh = new Mesh(g, additive(vec4(body.mul(look.x), ink.rgb.mul(body)), position));
    this.mesh.frustumCulled = false;
  }
  begin() { this.count = 0; }
  /** Depth of the largest body under a point, if there is one. */
  depthAt(x: number, y: number): number | undefined {
    const a = this.a.array;
    let best = 0, depth: number | undefined;
    for (let i = 0; i < this.count * 4; i += 4) {
      if (a[i + 3] > best && Math.hypot(a[i] - x, a[i + 1] - y) < a[i + 3]) { best = a[i + 3]; depth = a[i + 2]; }
    }
    return depth;
  }
  /** `path` is the delay: positive for dense matter, negative for watery vacuoles. */
  put(x: number, y: number, z: number, r: number, path: number, ink: Ink, shell = 0, aspect = 1, angle = 0, rough = 0, light = 1) {
    if (this.count >= this.limit || r <= 0) return;
    const i = this.count++ * 4, a = this.a.array, b = this.b.array, c = this.c.array;
    a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = r;
    b[i] = aspect; b[i + 1] = angle; b[i + 2] = path; b[i + 3] = shell;
    c[i] = ink[0] * light; c[i + 1] = ink[1] * light; c[i + 2] = ink[2] * light; c[i + 3] = rough;
  }
  end() {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
}

/** One turn of a cilium: a stiff power stroke, then a curled recovery close to the surface. */
export class Cilia {
  readonly mesh: Mesh;
  count = 0;
  private a: InstancedBufferAttribute;
  private b: InstancedBufferAttribute;
  private geometry = new InstancedBufferGeometry();
  readonly ink = uniform(vec4(.05, 0, 0, 0) as N) as N;
  constructor(private limit: number, focus: Focus) {
    const g = this.geometry, steps = 9;
    const xyz: number[] = [], index: number[] = [];
    for (let j = 0; j <= steps; j++) {
      xyz.push(-1, j / steps, 0, 1, j / steps, 0);
      if (j) index.push(2 * j - 2, 2 * j - 1, 2 * j, 2 * j - 1, 2 * j + 1, 2 * j);
    }
    g.setAttribute('position', new Float32BufferAttribute(xyz, 3));
    g.setIndex(index);
    const make = () => dynamic(new InstancedBufferAttribute(new Float32Array(limit * 4), 4));
    g.setAttribute('ca', this.a = make());
    g.setAttribute('cb', this.b = make());
    const a = attribute('ca', 'vec4') as N, b = attribute('cb', 'vec4') as N;
    const side = (positionGeometry as N).x, s = (positionGeometry as N).y;
    const beat = sin(b.y);
    const start = a.w.add(cos(b.y.add(beat.mul(.38))).mul(b.z));
    const bend = max(beat, 0).mul(.5).sub(max(beat.negate(), 0).mul(2.3)).mul(b.z.mul(1.15));
    // The arc of a constant bend, in closed form.
    const half = bend.mul(s).mul(.5), chord = b.x.mul(s).mul(half.mul(half).div(-6).add(1).add(half.pow(4).div(120)));
    const heading = start.add(half), tangent = start.add(half.mul(2));
    const blur = focus.blur(a.z);
    const thin = b.x.mul(.022).mul(float(1.15).sub(s)).add(.0012);
    const width = thin.add(blur);
    const position = vec3(a.x.add(cos(heading).mul(chord)).sub(sin(tangent).mul(side).mul(width)),
      a.y.add(sin(heading).mul(chord)).add(cos(tangent).mul(side).mul(width)), 0);
    const strength = varying(thin.div(width).mul(b.w).mul(float(1).sub(s.pow(3).mul(.6)))) as N;
    const across = varying(side) as N;
    const body = float(1).sub(across.mul(across)).max(0).mul(strength);
    this.mesh = new Mesh(g, additive(this.ink.mul(body), position));
    this.mesh.frustumCulled = false;
  }
  begin() { this.count = 0; }
  put(x: number, y: number, z: number, angle: number, length: number, phase: number, sweep = .9, strength = 1) {
    if (this.count >= this.limit) return;
    const i = this.count++ * 4, a = this.a.array, b = this.b.array;
    a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = angle;
    b[i] = length; b[i + 1] = phase % 6.283185; b[i + 2] = sweep; b[i + 3] = strength;
  }
  end() {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
}

/** Threads of any shape: flagella, stalks, spines, microtubules, silica ribs. */
export class Threads {
  readonly mesh: Mesh;
  private n = 0;
  private position: Float32BufferAttribute;
  private look: Float32BufferAttribute;
  private geometry = new BufferGeometry();
  private x: number[] = [];
  private y: number[] = [];
  private z: number[] = [];
  private w: number[] = [];
  private k: number[] = [];
  private room: number[] = [];
  private path = 0;
  private ink: Ink = [0, 0, 0];
  constructor(private limit: number, private focus: Focus) {
    const g = this.geometry;
    g.setAttribute('position', this.position = dynamic(new Float32BufferAttribute(new Float32Array(limit * 6), 3)));
    g.setAttribute('ta', this.look = dynamic(new Float32BufferAttribute(new Float32Array(limit * 8), 4)));
    const index: number[] = [];
    for (let i = 0; i + 1 < limit; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    g.setIndex(new Uint32BufferAttribute(index, 1));
    // The third coordinate carries the side of the ribbon: the scene has no depth.
    const side = varying((positionGeometry as N).z) as N;
    const body = float(1).sub(side.mul(side)).max(0).pow(1.7).mul(1.25);
    this.mesh = new Mesh(g, additive((attribute('ta', 'vec4') as N).mul(body), vec3((positionGeometry as N).xy, 0)));
    this.mesh.frustumCulled = false;
  }
  begin() { this.n = 0; }
  start(path: number, ink: Ink) {
    this.path = path; this.ink = ink;
    this.x.length = this.y.length = this.z.length = this.w.length = this.k.length = 0;
  }
  /** `k` is how much stain or matter there is at this point: real fibres are never even. */
  to(x: number, y: number, z: number, w: number, k = 1) { this.x.push(x); this.y.push(y); this.z.push(z); this.w.push(w); this.k.push(k); }
  private write(i: number, nx: number, ny: number, w: number, power: number) {
    const p = this.position.array, l = this.look.array, k = this.n * 6, j = this.n * 8;
    p[k] = this.x[i] - nx * w; p[k + 1] = this.y[i] - ny * w; p[k + 2] = -1;
    p[k + 3] = this.x[i] + nx * w; p[k + 4] = this.y[i] + ny * w; p[k + 5] = 1;
    for (let s = 0; s < 8; s += 4) {
      l[j + s] = this.path * power; l[j + s + 1] = this.ink[0] * power; l[j + s + 2] = this.ink[1] * power; l[j + s + 3] = this.ink[2] * power;
    }
    this.n++;
  }
  /**
   * Ends the line. `winds`: it bends back on itself and in and out of focus. Its blur then changes without a kink where
   * it crosses the plane of focus, and is never wider than the bend, or the inner side would fold into a fan.
   */
  stop(winds = false) {
    const { x, y, z, w } = this, last = x.length - 1;
    if (last < 1 || this.n + last + 3 > this.limit) return;
    this.write(0, 0, 0, 0, 0);
    const plane = this.focus.plane.value, spread = this.focus.spread.value, px = this.focus.pixel.value;
    for (let i = 0; i <= last; i++) { const far = Math.abs(z[i] - plane); z[i] = w[i] + (winds ? Math.hypot(far, .15) - .15 : far) * spread + px * .75; }
    if (winds) {
      const step = (i: number) => Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]), room = this.room;
      room.length = last + 1; room.fill(1);
      for (let i = 1; i < last; i++) {
        const turn = 2 * Math.abs((x[i] - x[i - 1]) * (y[i + 1] - y[i]) - (y[i] - y[i - 1]) * (x[i + 1] - x[i]));
        if (turn) room[i] = Math.min(1, .9 * step(i) * step(i + 1) * Math.hypot(x[i + 1] - x[i - 1], y[i + 1] - y[i - 1]) / turn);
      }
      // It narrows towards the bend little by little: a coil is as soft on the open side of a turn as on the tight one.
      for (let i = 1; i <= last; i++) room[i] = Math.min(room[i], room[i - 1] + .06 * step(i));
      for (let i = last; i > 0; i--) room[i - 1] = Math.min(room[i - 1], room[i] + .06 * step(i));
      for (let i = 0; i <= last; i++) z[i] = Math.min(z[i], Math.max(room[i], w[i] * .3 + px * .75));
    }
    for (let i = 0; i <= last; i++) {
      const a = Math.max(0, i - 1), b = Math.min(last, i + 1);
      const dx = x[b] - x[a], dy = y[b] - y[a], d = Math.hypot(dx, dy) || 1;
      this.write(i, -dy / d, dx / d, z[i], Math.min(1, w[i] / z[i]) * this.k[i]);
    }
    this.write(last, 0, 0, 0, 0);
  }
  end() {
    this.geometry.setDrawRange(0, Math.max(0, this.n - 1) * 6);
    this.mesh.visible = this.n > 1;
    this.position.needsUpdate = this.look.needsUpdate = true;
  }
}

/** Look of one body of cytoplasm. */
export interface Matter {
  /** Delay per unit of thickness, and that of the membrane seen edge on. */
  path: number;
  rim: number;
  /** Width of the membrane, as a share of the half width. */
  edge?: number;
  ink?: Ink;
  rimInk?: Ink;
  /** Granular texture of the cytoplasm: strength and scale. */
  rough?: number;
  grain?: number;
  /** Half length and half width at rest, so that the texture belongs to the body and not to the slide. */
  sx?: number;
  sy?: number;
  /** The texture slides with the stream. */
  flowX?: number;
  flowY?: number;
  /** Rows of cilia roots along the body, and the roll that carries them. */
  roll?: number;
  seed?: number;
  /** The shape says itself where in the body the texture is read (s and t): for outlines far from a disc, where it would be combed. */
  own?: boolean;
  /** A slice of even thickness: it does not thin out towards the rim of the disc, so two of them side by side are one. */
  even?: boolean;
}
/** Writes the place of the point (u, v) of the unit disc and returns the half thickness of the body there. */
export type Shape = (u: number, v: number, out: { x: number; y: number; s: number; t: number }) => number;

const circles = new Map<number, Float64Array>();
/** Cosine and sine of each sector, worked out once. */
function circle(sectors: number) {
  let c = circles.get(sectors);
  if (!c) { c = new Float64Array(sectors * 2); for (let i = 0; i < sectors; i++) { c[2 * i] = Math.cos(2 * Math.PI * i / sectors); c[2 * i + 1] = Math.sin(2 * Math.PI * i / sectors); } circles.set(sectors, c); }
  return c;
}

/** Bodies: any smooth picture of the unit disc, with a thickness. */
export class Skins {
  readonly mesh: Mesh;
  private n = 0;
  private triangles = 0;
  private key = '';
  private last = '';
  private index: Uint32BufferAttribute;
  private list: Float32BufferAttribute[];
  private geometry = new BufferGeometry();
  constructor(private limit: number, focus: Focus, rows = 0) {
    const g = this.geometry;
    const make = (name: string, size: number) => {
      const a = dynamic(new Float32BufferAttribute(new Float32Array(limit * size), size));
      g.setAttribute(name, a);
      return a;
    };
    this.list = [make('position', 3), make('sk', 4), make('sc', 4), make('se', 4), make('sn', 4)];
    g.setIndex(this.index = dynamic(new Uint32BufferAttribute(new Uint32Array(limit * 6), 1)));
    const k = attribute('sk', 'vec4') as N, c = attribute('sc', 'vec4') as N, e = attribute('se', 'vec4') as N, n = attribute('sn', 'vec4') as N;
    const edge = varying((positionGeometry as N).z) as N;
    const r2 = k.x.mul(k.x).add(k.y.mul(k.y)), r = r2.sqrt();
    const inner = float(1).sub(r).max(0);
    let chord: N = float(1).sub(r2).max(0).sqrt().mul(k.z).mul(2);
    const noise = (p: N): N => (mx_noise_float as N)(p);
    const near = float(1).sub(focus.pixel.mul(110).smoothstep(.25, .8).mul(.6));
    const fine = noise(n.xyz).mul(.55).add(noise(n.xyz.mul(vec3(2.9, 2.9, 1)).add(vec3(3, 7, 2))).mul(.6)).add(noise(n.xyz.mul(vec3(8.3, 8.3, 1))).mul(.5).mul(near));
    chord = chord.mul(fine.mul(n.w).add(1).max(.1));
    if (rows) {
      // Rows on the near side slide one way as the body rolls, those on the far side the other.
      const phi = k.y.div(float(1).sub(k.x.mul(k.x)).max(.0004).sqrt()).clamp(-1, 1).asin();
      const fade = float(1).sub(k.x.abs().pow(4)).mul(inner.smoothstep(0, .12));
      const lines = cos(phi.add(k.w).mul(rows)).mul(.62).add(cos(phi.sub(k.w).mul(rows)).mul(.25));
      const beads = cos(k.x.mul(rows * 2.4)).mul(.4).add(.8);
      chord = chord.add(lines.mul(beads).mul(fade).mul(e.w).mul(.05));
    }
    const x = inner.div(edge);
    const rim = x.mul(exp(float(1).sub(x)));
    this.mesh = new Mesh(g, additive(vec4(chord.mul(c.w).add(rim.mul(e.w)), c.rgb.mul(chord).add(e.rgb.mul(rim))),
      vec3((positionGeometry as N).xy, 0)));
    this.mesh.frustumCulled = false;
  }
  begin() { this.n = this.triangles = 0; this.key = ''; }
  add(shape: Shape, m: Matter, rings = 18, sectors = 120) {
    const start = this.n, total = rings * sectors + 1;
    if (start + total > this.limit) return;
    const [p, k, c, e, s] = this.list.map(a => a.array as Float32Array);
    const ink = m.ink ?? [0, 0, 0], rimInk = m.rimInk ?? ink, grain = m.grain ?? 7;
    const o = { x: 0, y: 0, s: 0, t: 0 }, ring = circle(sectors);
    const write = (u: number, v: number) => {
      const i = this.n++, h = shape(u, v, o), i3 = i * 3, i4 = i * 4;
      p[i3] = o.x; p[i3 + 1] = o.y; p[i3 + 2] = m.edge ?? .05;
      k[i4] = m.even ? 0 : u; k[i4 + 1] = m.even ? 0 : v; k[i4 + 2] = h; k[i4 + 3] = m.roll ?? 0;
      c[i4] = ink[0]; c[i4 + 1] = ink[1]; c[i4 + 2] = ink[2]; c[i4 + 3] = m.path;
      e[i4] = rimInk[0]; e[i4 + 1] = rimInk[1]; e[i4 + 2] = rimInk[2]; e[i4 + 3] = m.rim;
      s[i4] = (m.own ? o.s : u * (m.sx ?? .8)) * grain - (m.flowX ?? 0); s[i4 + 1] = (m.own ? o.t : v * (m.sy ?? m.sx ?? .8)) * grain - (m.flowY ?? 0); s[i4 + 2] = m.seed ?? 0; s[i4 + 3] = m.rough ?? .5;
    };
    write(0, 0);
    for (let j = 1; j <= rings; j++) {
      // Rings gather towards the rim, where the thickness changes fastest.
      const r = Math.sin(.5 * Math.PI * j / rings);
      for (let i = 0; i < sectors; i++) write(r * ring[2 * i], r * ring[2 * i + 1]);
    }
    this.key += rings + 'x' + sectors + ';';
    this.triangles += sectors * (2 * rings - 1) * 3;
  }
  end() {
    if (this.key !== this.last) {
      this.last = this.key;
      const id = this.index.array as Uint32Array;
      let at = 0, start = 0;
      for (const part of this.key.split(';')) {
        if (!part) continue;
        const [rings, sectors] = part.split('x').map(Number);
        for (let i = 0; i < sectors; i++) {
          const next = (i + 1) % sectors;
          id[at++] = start; id[at++] = start + 1 + i; id[at++] = start + 1 + next;
          for (let j = 1; j < rings; j++) {
            const a = start + 1 + (j - 1) * sectors, b = a + sectors;
            id[at++] = a + i; id[at++] = b + i; id[at++] = a + next;
            id[at++] = a + next; id[at++] = b + i; id[at++] = b + next;
          }
        }
        start += rings * sectors + 1;
      }
      this.index.needsUpdate = true;
    }
    this.geometry.setDrawRange(0, this.triangles);
    this.mesh.visible = this.n > 0;
    for (const a of this.list) a.needsUpdate = true;
  }
}

/** Turns the field of the specimen into the picture seen through one technique. */
export class Eyepiece {
  readonly scene = new Scene();
  readonly focus = new Focus();
  private field = new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
  private soft = [0, 1].map(() => new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }));
  private passes: [QuadMesh, QuadMesh];
  private image: QuadMesh;
  private size = new Vector2();
  private texel = uniform(new Vector2()) as N;
  private softTexel = uniform(new Vector2()) as N;
  /** Pixels per world unit, for contrasts that depend on real slopes. */
  private scale = uniform(300);
  readonly clock = uniform(0);
  readonly veil = uniform(0);

  constructor(readonly light: Illumination) {
    const blur = (from: RenderTarget, axis: N) => {
      const m = new NodeMaterial();
      const at = uv() as N;
      let sum: N = texture(from.texture, at).mul(.18);
      for (const [d, w] of [[1.4, .24], [3.3, .12], [5.2, .05]]) {
        sum = sum.add(texture(from.texture, at.add(axis.mul(d))).add(texture(from.texture, at.sub(axis.mul(d)))).mul(w));
      }
      m.fragmentNode = sum;
      m.depthTest = m.depthWrite = false;
      return new QuadMesh(m);
    };
    this.passes = [blur(this.field, vec2(this.softTexel.x, 0)), blur(this.soft[0], vec2(0, this.softTexel.y))];
    const m = new NodeMaterial();
    m.fragmentNode = vec4(this.develop(), 1);
    m.depthTest = m.depthWrite = false;
    m.toneMapped = false;
    this.image = new QuadMesh(m);
  }

  private develop(): N {
    const { technique } = this.light;
    const at = uv() as N;
    const f = (o: N): N => texture(this.field.texture, at.add(o.mul(this.texel)));
    const here = f(vec2(0)), haze: N = texture(this.soft[1].texture, at);
    const centre = at.sub(.5).mul(vec2(this.texel.y.div(this.texel.x), 1));
    const pixel = (screenCoordinate as N).floor();
    const noise = hash(pixel.x.add(pixel.y.mul(4099)).add(this.clock.mul(131))).sub(.5);
    const tint = vec3(...(this.light.tint ?? [1, 1, 1])) as N;
    const gain = this.light.gain ?? 1;
    // Shear and slopes are measured over a fixed length of specimen, never under a pixel or so.
    const reach = this.scale.mul(.0042).clamp(1, 7);
    const slope = this.scale.div(reach.mul(2));
    const uneven = float(1).sub(centre.sub(vec2(-.12, .08)).length().smoothstep(.15, 1.2).mul(.5));
    if (technique === 'DIC') {
      const d = vec2(.707, -.707).mul(reach) as N;
      const g: N = f(d).x.sub(f(d.negate()).x).mul(slope).mul(this.light.relief ?? .1);
      const path = tanh(g.mul(1.6)).mul(.19).add(this.light.bias ?? .16).add(centre.x.mul(.012));
      const wave = vec3(.62, .54, .455);
      const pure = sin(vec3(path).div(wave).mul(Math.PI)).pow(2) as N;
      // The camera is balanced on the empty field, which takes the edge off the pure spectral colours.
      const fringe = mix(vec3(pure.dot(vec3(.3, .55, .15))), pure, .68);
      return fringe.mul(tint).mul(exp(here.yzw.negate())).mul(uneven).mul(gain).mul(noise.mul(.045).add(1)).add(this.dirt(centre, .05));
    }
    if (technique === 'PC') {
      const c = here.x.sub(haze.x.mul(.94));
      const fine = here.x.sub(f(vec2(reach.mul(1.6), 0)).x.add(f(vec2(reach.mul(-1.6), 0)).x).add(f(vec2(0, reach.mul(1.6))).x).add(f(vec2(0, reach.mul(-1.6))).x).mul(.25));
      const level = float(1).sub(tanh(c.mul(1.9).add(fine.mul(3))).mul(.93));
      return level.pow(1.35).mul(tint).mul(exp(here.yzw.negate())).mul(uneven).mul(gain).mul(noise.mul(.05).add(1)).add(this.dirt(centre, .035));
    }
    if (technique === 'DF') {
      const dx = f(vec2(reach, 0)).x.sub(f(vec2(reach.negate(), 0)).x), dy = f(vec2(0, reach)).x.sub(f(vec2(0, reach.negate())).x);
      const edge = length(vec2(dx, dy)).mul(slope);
      const lit = tanh(edge.mul(.16)).mul(.85).add(edge.mul(.012));
      const stop = vec3(...(this.light.stop ?? [.004, .008, .013])) as N;
      const glow = lit.mul(tint).add(here.yzw).add(haze.yzw.mul(.55)).add(tint.mul(haze.x.abs().mul(.035)));
      const field = stop.mul(uneven).mul(float(1).sub(tanh(here.x.abs().mul(.35)).mul(.5)));
      return float(1).sub(exp(glow.mul(-1.25 * gain))).add(field).mul(noise.mul(.1).add(1)).add(noise.mul(.006));
    }
    if (technique === 'ET') {
      // Density in grey, with the grain of a low dose, and a soft light from the upper left on what is coloured.
      const coarse = hash(pixel.x.div(2).floor().add(pixel.y.div(2).floor().mul(4099)).add(this.clock.mul(37))).sub(.5);
      const relief = f(vec2(reach.negate(), reach.negate())).x.sub(f(vec2(reach, reach)).x).mul(slope);
      const dense = tanh(here.x.sub(haze.x.mul(.35)).mul(.62)).mul(.56);
      // Ice and unlabelled protein: a mottle a few nanometres across that belongs to the slide.
      const place = centre.mul(this.texel.y.reciprocal().div(this.scale)) as N;
      const mottle = (mx_noise_float as N)(vec3(place.mul(38), this.clock.mul(.02))).mul(.055).add((mx_noise_float as N)(vec3(place.mul(11), 3)).mul(.035));
      const grey = float(.33).sub(dense.mul(.42)).add(tanh(relief.mul(.045)).mul(.11)).add(mottle).add(coarse.mul(.06)).add(noise.mul(.04));
      return grey.max(.006).mul(tint).mul(exp(here.yzw.min(3.2).mul(-.72))).mul(uneven).add(here.yzw.negate().exp().mul(tanh(here.y.add(here.z).add(here.w).mul(.6))).mul(.07));
    }
    if (technique === 'CLSM') {
      // A point of light never gives a point: the lens spreads it, and the pinhole lets a little of the other planes through.
      const wide = this.scale.mul(.0042).clamp(.55, 3.4), slant = wide.mul(1.25);
      const ring = f(vec2(wide, 0)).add(f(vec2(wide.negate(), 0))).add(f(vec2(0, wide))).add(f(vec2(0, wide.negate())));
      const far = f(vec2(slant, slant)).add(f(vec2(slant.negate(), slant))).add(f(vec2(slant, slant.negate()))).add(f(vec2(slant.negate(), slant.negate())));
      const stain = here.mul(.2).add(ring.mul(.12)).add(far.mul(.08)).yzw.max(0).add(haze.yzw.max(0).mul(.3));
      // Few photons in each pixel of the scan, counted apart in each channel: the grain grows as the root of the light.
      const spot = (screenCoordinate as N).div(Math.max(1, Math.round(renderer.getPixelRatio() * .75))).floor();
      const seed = spot.x.add(spot.y.mul(4099)).add(this.clock.mul(131)) as N;
      const shot = vec3(hash(seed), hash(seed.add(7e5)), hash(seed.add(14e5))).add(vec3(hash(seed.add(21e5)), hash(seed.add(28e5)), hash(seed.add(35e5)))).sub(1) as N;
      const counts = stain.mul(gain).mul(uneven).add(.005);
      return float(1).sub(exp(counts.add(counts.sqrt().mul(shot).mul(.155)).max(0).mul(-1.15)));
    }
    // Widefield fluorescence keeps the glow of what is out of focus.
    const counts = here.yzw.max(0).add(haze.yzw.max(0).mul(.5)).mul(gain).mul(noise.mul(.14).add(1));
    return float(1).sub(exp(counts.mul(-1.3))).add(vec3(.0025, .0035, .006)).add(noise.mul(.008)).max(0);
  }

  /** Dust on the condenser: out of focus, fixed while the slide moves. */
  private dirt(centre: N, strength: number): N {
    let sum: N = float(0);
    for (const [x, y, r] of [[.61, .28, .05], [-.52, -.31, .034], [-.21, .37, .022], [.3, -.42, .06]]) {
      const d = centre.sub(vec2(x, y)).length().div(r);
      sum = sum.add(smoothstep(1.1, .8, d).mul(cos(d.mul(9)).mul(.3).add(.5)));
    }
    return sum.mul(-strength * .4);
  }

  render(camera: OrthographicCamera) {
    renderer.getDrawingBufferSize(this.size);
    const { x, y } = this.size, w = Math.max(1, Math.round(x / 4)), h = Math.max(1, Math.round(y / 4));
    if (this.field.width !== x || this.field.height !== y) {
      this.field.setSize(x, y);
      this.soft.forEach(t => t.setSize(w, h));
      this.texel.value.set(1 / x, 1 / y);
      this.softTexel.value.set(1 / w, 1 / h);
    }
    this.scale.value = y / ((camera.top - camera.bottom) / camera.zoom);
    this.focus.pixel.value = 1 / this.scale.value;
    const colour = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(this.field);
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(this.soft[0]);
    this.passes[0].render(renderer);
    renderer.setRenderTarget(this.soft[1]);
    this.passes[1].render(renderer);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(colour);
    this.image.render(renderer);
  }

  dispose() {
    this.field.dispose();
    this.soft.forEach(t => t.dispose());
    for (const q of [...this.passes, this.image]) (q.material as NodeMaterial).dispose();
    for (const child of this.scene.children as Mesh[]) { child.geometry.dispose(); (child.material as NodeMaterial).dispose(); }
  }
}
