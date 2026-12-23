import {
  AddEquation, BufferGeometry, Color, CustomBlending, DoubleSide, Float32BufferAttribute, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial,
  NodeMaterial, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, QuadMesh, RenderTarget, RepeatWrapping, Scene, Texture, Vector2, type WebGPURenderer,
} from 'three/webgpu';
import { Fn, Loop, attribute, dot, exp, float, int, length, mix, mx_noise_float, smoothstep, texture, uniform, uv, vec2, vec3, vec4, vogelDiskSample } from 'three/tsl';
import { unitAt } from '../genome/hash';
import type { N } from '../tsl';

/**
 * What stands behind a land specimen, as a macro lens sees it: layers of foliage each melted by
 * its own distance, and between them the bright points of the wood opened into discs.
 *
 * Nothing here moves against the subject (the camera only walks round it), so the far world is
 * exposed once, when a specimen arrives, into a map wrapped round the set, and costs one reading
 * a pixel ever after. Shapes are drawn sharp and in unclamped light, then every layer goes
 * through a real circle of confusion: points at one depth share one size of disc, a nearer leaf
 * eats into the discs behind it.
 */
export type Wood = 'wood' | 'fog' | 'cave' | 'rock' | 'dune' | 'night';

export interface Distance {
  wood: Wood;
  low: Color;
  high: Color;
  /** Dark to light: the foliage from its shade to the leaves the sun comes through. */
  foliage: [Color, Color, Color, Color];
  sun: Color;
  /** Where the sun stands round the set (0 to 1 across the map) and how high. */
  sunAt: Vector2;
  /** The green wash of the forest photograph. */
  wash: number;
}

interface Recipe {
  trunks: number; blades: number; near: number; mounds: number;
  discs: number; size: number; power: number; shaft: number; plate: number;
}
const RECIPES: Record<Wood, Recipe> = {
  wood: { trunks: 9, blades: 70, near: 16, mounds: 5, discs: 320, size: 0.0135, power: 1.5, shaft: 0.42, plate: 0.8 },
  fog: { trunks: 14, blades: 26, near: 8, mounds: 5, discs: 90, size: 0.014, power: 0.5, shaft: 0.3, plate: 0.8 },
  cave: { trunks: 0, blades: 0, near: 0, mounds: 12, discs: 50, size: 0.009, power: 0.7, shaft: 0.5, plate: 0.8 },
  rock: { trunks: 0, blades: 10, near: 4, mounds: 14, discs: 40, size: 0.012, power: 0.4, shaft: 0.1, plate: 0.9 },
  dune: { trunks: 0, blades: 8, near: 3, mounds: 14, discs: 30, size: 0.011, power: 0.4, shaft: 0.25, plate: 0.9 },
  night: { trunks: 7, blades: 50, near: 12, mounds: 4, discs: 130, size: 0.012, power: 0.8, shaft: 0.25, plate: 0.8 },
};

const SIZE = 1024;
const TAU = Math.PI * 2;
const target = new RenderTarget(SIZE, SIZE, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
target.texture.wrapS = RepeatWrapping;
const layer = new RenderTarget(SIZE / 2, SIZE / 2, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
layer.texture.wrapS = RepeatWrapping;

/** The far world, by turn round the set (x) and height (y, up). */
const map = texture(target.texture) as N;
export const farWorld = (across: N, height: N, level: N | number = 0): N => map.sample(vec2(across, float(1).sub(height))).level(level).rgb;

const flat = new OrthographicCamera(0, 1, 1, 0, -1, 1);
const plate = texture(new Texture()) as N;
const look = {
  low: uniform(new Color()), high: uniform(new Color()), sun: uniform(new Color()), wash: uniform(0), share: uniform(1),
  sunAt: uniform(new Vector2()), shaft: uniform(0), radius: uniform(0.02), haze: uniform(0), hazeTint: uniform(new Color()),
};

const add = <T extends NodeMaterial>(m: T, over: boolean): T => {
  m.transparent = true;
  m.depthTest = m.depthWrite = false;
  m.fog = false;
  m.toneMapped = false;
  m.blending = CustomBlending;
  m.blendEquation = AddEquation;
  m.blendSrc = OneFactor;
  m.blendDst = over ? OneMinusSrcAlphaFactor : OneFactor;
  return m;
};

let quads: { ground: QuadMesh; melt: QuadMesh; air: QuadMesh; shape: Mesh; disc: Mesh } | null = null;
function make() {
  // The photograph, through its own disc, washed in the place's light.
  const ground = new NodeMaterial();
  ground.depthTest = ground.depthWrite = false;
  ground.fragmentNode = Fn(() => {
    const at = uv() as N;
    const sum = vec3(0).toVar();
    Loop({ start: int(0), end: int(56), type: 'int', condition: '<' }, ({ i }: { i: N }) => {
      const o = (vogelDiskSample as N)(i, int(56), 0.4).mul(0.035);
      // A photograph has two ends: its last eighth is laid over the first, so it closes into a ring.
      const x = at.x.add(o.x).fract().mul(0.875).toVar(), y = float(1).sub(at.y).add(o.y).clamp(0.02, 0.98);
      const from = (u: N) => plate.sample(vec2(u, y)).level(2.5).rgb;
      sum.addAssign(mix(from(x), from(x.add(0.875)), float(1).sub(x.mul(8)).clamp(0, 1)));
    });
    const image = sum.div(56);
    const light = image.g.mul(1.8).add(image.b.mul(0.8)).add(0.035);
    const woods = mix(image, (look.high as N).mul(light).add((look.low as N).mul(0.36)), look.wash);
    const plain = mix(look.low as N, look.high as N, smoothstep(0.95, 0.35, at.y));
    return vec4(mix(plain, woods, look.share), 1);
  })();
  // A layer drawn sharp, spread over its circle of confusion and laid over what is behind it.
  const melt = add(new NodeMaterial(), true);
  const source = texture(layer.texture) as N;
  melt.fragmentNode = Fn(() => {
    const at = uv() as N;
    const sum = vec4(0).toVar();
    Loop({ start: int(0), end: int(80), type: 'int', condition: '<' }, ({ i }: { i: N }) => {
      sum.addAssign(source.sample(at.add((vogelDiskSample as N)(i, int(80), 1.1).mul(look.radius))).level(1));
    });
    const s = sum.div(80);
    return vec4(mix(s.rgb, (look.hazeTint as N).mul(s.a), look.haze), s.a);
  })();
  // Sun in the air: a glow round where it stands, and shafts that fall away from it, gone where the two sides meet.
  const air = add(new NodeMaterial(), false);
  air.fragmentNode = Fn(() => {
    const at = uv() as N;
    const d = vec2(at.x.sub(look.sunAt.x).add(0.5).fract().sub(0.5), at.y.sub(look.sunAt.y)).toVar();
    const r = length(d.mul(vec2(1, 0.8)));
    const angle = d.x.div(d.y.abs().add(0.12));
    const rays = (mx_noise_float as N)(vec3(angle.mul(5.5), 3.7, r.mul(0.6))).mul(0.5).add((mx_noise_float as N)(vec3(angle.mul(13), 9.1, r.mul(0.5))).mul(0.25)).add(0.42).clamp(0, 1);
    const glow = exp(r.mul(-4.6)).mul(0.55).add(exp(r.mul(-2.4)).mul(rays.mul(rays)).mul(0.75).mul(smoothstep(0.5, 0.36, d.x.abs())));
    return vec4((look.sun as N).mul(glow).mul(look.shaft), 0);
  })();
  const shape = new MeshBasicNodeMaterial();
  shape.side = DoubleSide;
  shape.depthTest = shape.depthWrite = false;
  shape.fog = false;
  shape.toneMapped = false;
  shape.colorNode = attribute('color', 'vec3') as N;
  // One point of light through the open aperture: flat, a little brighter at its edge, now and then veiled by a leaf.
  const disc = add(new NodeMaterial(), false);
  disc.side = DoubleSide;
  disc.fragmentNode = Fn(() => {
    const q = (uv() as N).mul(2).sub(1), id = (attribute('color', 'vec4') as N).a;
    const r = length(q);
    const cut = smoothstep(-0.5, 0.15, (mx_noise_float as N)(vec3(q.mul(0.9), id.mul(61))).add(dot(q, vec2(0.12, -0.1))));
    return vec4((attribute('color', 'vec4') as N).rgb.mul(smoothstep(1, 0.93, r)).mul(r.pow(5).mul(0.4).add(0.78)).mul(cut.mul(0.3).add(0.7)), 0);
  })();
  // One mesh for all shapes and one for all discs, for good: a new one each time would order its shader again,
  // so a rehearsal would never end, and the renderer would keep every one of them.
  const hand = (m: NodeMaterial) => { const mesh = new Mesh(new BufferGeometry(), m); mesh.frustumCulled = false; return mesh; };
  return { ground: new QuadMesh(ground), melt: new QuadMesh(melt), air: new QuadMesh(air), shape: hand(shape), disc: hand(disc) };
}

/** Shapes in the map's own square: x round the set, y up. */
class Sketch {
  position: number[] = [];
  colour: number[] = [];
  uv: number[] = [];
  index: number[] = [];
  constructor(private four = false) {}
  point(x: number, y: number, c: Color, light: number, a = 0) {
    this.position.push(x, y, 0);
    this.colour.push(c.r * light, c.g * light, c.b * light);
    if (this.four) this.colour.push(a);
    return this.position.length / 3 - 1;
  }
  /** A ribbon along a bent line, one side in the light. */
  ribbon(x: number, y: number, lean: number, bow: number, height: number, width: (t: number) => number, c: Color, light: (t: number, side: number) => number, steps = 12) {
    for (const wrap of x < 0.35 ? [0, 1] : x > 0.65 ? [0, -1] : [0]) {
      for (let j = 0; j <= steps; j++) {
        const t = j / steps, w = width(t), cx = x + wrap + lean * t + bow * t * t, slope = (lean + 2 * bow * t) / height;
        const cy = y + height * (t - 0.35 * Math.abs(bow / height) * t * t);
        const nx = 1 / Math.hypot(1, slope), ny = -slope * nx;
        for (const s of [-1, 0, 1]) {
          const k = this.point(cx + nx * w * s, cy + ny * w * s, c, light(t, s));
          if (j && s > -1) this.index.push(k - 4, k - 1, k, k - 4, k, k - 3);
        }
      }
    }
  }
  disc(x: number, y: number, r: number, c: Color, light: number, id: number) {
    for (const wrap of x < 0.1 ? [0, 1] : x > 0.9 ? [0, -1] : [0]) {
      const k = this.position.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { this.point(x + wrap + (2 * u - 1) * r, y + (2 * v - 1) * r, c, light, id); this.uv.push(u, v); }
      this.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }
  /** Gives the shapes to the mesh that draws them; false when there are none. */
  lend(mesh: Mesh): boolean {
    if (!this.index.length) return false;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.colour, this.four ? 4 : 3));
    if (this.uv.length) g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    mesh.geometry = g;
    return true;
  }
}

const scene = new Scene();
/** Exposes the far world for one specimen, outside a frame's own passes. */
export function expose(renderer: WebGPURenderer, photo: Texture | null, d: Distance, seed: number) {
  const q = (quads ??= make());
  const recipe = RECIPES[d.wood];
  const key = seed ^ 0x51c7e3;
  const rand = (i: number, slot: number) => unitAt(key, i, slot);
  if (photo) plate.value = photo;
  look.low.value.copy(d.low);
  look.high.value.copy(d.high);
  look.sun.value.copy(d.sun);
  look.sunAt.value.set(d.sunAt.x, 1 - d.sunAt.y);
  look.wash.value = d.wash;
  look.share.value = photo ? recipe.plate : 0;
  look.shaft.value = recipe.shaft;

  const saved = renderer.getRenderTarget(), clear = renderer.autoClear, tint = renderer.getClearColor(new Color() as never).clone(), alpha = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  const draw = (to: RenderTarget, fresh: boolean, mesh: Mesh | null) => {
    renderer.setRenderTarget(to);
    renderer.autoClear = fresh;
    if (mesh) scene.add(mesh);
    renderer.render(scene, flat);
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
  };
  const quad = (mesh: QuadMesh) => { renderer.setRenderTarget(target); renderer.autoClear = false; mesh.render(renderer); };
  const layOver = (sketch: Sketch, radius: number, haze: number, hazeTint: Color) => {
    if (!sketch.lend(q.shape)) return;
    draw(layer, true, q.shape);
    look.radius.value = radius;
    look.haze.value = haze;
    look.hazeTint.value.copy(hazeTint);
    quad(q.melt);
  };
  const [shade, leaf, lit, gold] = d.foliage;
  /** How far a place in the map looks into the sun: 1 towards it, 0 away. */
  const toSun = (x: number) => 0.5 + 0.5 * Math.cos((x - d.sunAt.x) * TAU);
  renderer.setRenderTarget(target);
  renderer.autoClear = true;
  q.ground.render(renderer);

  // Farthest: trunks, or the mounds of a rock floor, deep in the haze.
  const far = new Sketch();
  for (let i = 0; i < recipe.trunks; i++) {
    const x = rand(i, 1), w = 0.012 + 0.034 * rand(i, 2) ** 2;
    far.ribbon(x, 0.3, (rand(i, 3) - 0.5) * 0.12, (rand(i, 4) - 0.5) * 0.08, 0.9, (t) => w * (1.25 - 0.4 * t), d.wood === 'fog' && rand(i, 5) > 0.4 ? gold : shade, (_, s) => (0.8 + 0.7 * toSun(x) * Math.max(0, s * Math.sign(d.sunAt.x - x) || 0)) * (d.wood === 'fog' ? 0.75 : 1.3));
  }
  for (let i = 0; i < recipe.mounds; i++) {
    const x = rand(i, 11), h = 0.06 + 0.2 * rand(i, 12) ** 1.6, w = 0.06 + 0.14 * rand(i, 13), tone = shade.clone().lerp(leaf, rand(i, 14));
    far.ribbon(x, 0.4, (rand(i, 15) - 0.5) * 0.1, 0, 0.16 + h, (t) => w * Math.sqrt(Math.max(0, 1 - t * t)), tone, (t, s) => 0.5 + 0.7 * t + 0.4 * s * Math.sign(d.sunAt.x - x));
  }
  layOver(far, 0.03, d.wood === 'fog' ? 0.55 : 0.35, d.low.clone().lerp(d.high, 0.5));

  const lights = (from: number, count: number, radius: number, power: number) => {
    const s = new Sketch(true);
    for (let i = from; i < from + count; i++) {
      // Points come in handfuls: gaps of one crown, drops along one stem.
      const group = Math.floor(i / 7), gx = rand(group, 21), gy = 0.52 + 0.45 * rand(group, 22) ** 0.7;
      const x = (gx + (rand(i, 23) - 0.5) * 0.17 + 1) % 1, y = Math.max(0.64, gy + (rand(i, 24) - 0.5) * 0.2);
      // Low ones hang behind the haze of the floor: a disc is never cut by the horizon.
      const low = Math.min(1, Math.max(0, (y - 0.64) / 0.08));
      const bright = (0.05 + 0.95 * rand(i, 25) ** 4) * (0.35 + 1.05 * toSun(x) ** 2) * power * low;
      const hue = (rand(i, 26) < 0.55 ? lit : gold).clone().lerp(d.sun, 0.25 + 0.6 * rand(i, 27) * toSun(x));
      s.disc(x, y, radius * (0.88 + 0.24 * rand(group, 28)), hue, bright, rand(i, 29));
    }
    draw(target, false, s.lend(q.disc) ? q.disc : null);
  };
  lights(0, Math.round(recipe.discs * 0.7), recipe.size, recipe.power);

  // Middle distance: blades and stems, dark where they stand in their own shade, burning where the sun comes through.
  const middle = new Sketch();
  for (let i = 0; i < recipe.blades; i++) {
    const clump = Math.floor(i / 6), x = (rand(clump, 31) + (rand(i, 32) - 0.5) * 0.13 + 1) % 1;
    const h = 0.12 + 0.4 * rand(clump, 33) * (0.45 + 0.55 * rand(i, 34)), w = 0.004 + 0.016 * rand(i, 35) ** 2;
    const glow = rand(i, 36) * toSun(x);
    const tone = shade.clone().lerp(leaf, 0.3 + 0.7 * rand(i, 37)).lerp(lit, glow * 0.75);
    middle.ribbon(x, 0.44, (rand(i, 38) - 0.5) * 0.14, (rand(i, 39) - 0.5) * 0.34, h, (t) => w * Math.sin(Math.PI * (0.1 + 0.9 * t)) ** 0.6, tone, (t, s) => (0.35 + 0.9 * t) * (1 + 0.5 * s) * (0.75 + 0.9 * glow));
  }
  layOver(middle, 0.021, 0.22, d.low.clone().lerp(d.high, 0.3));
  lights(400, Math.round(recipe.discs * 0.3), recipe.size * 0.62, recipe.power * 0.75);
  quad(q.air);

  // Nearer than all that, a few broad leaves so soft they are only a change in the light.
  const near = new Sketch();
  for (let i = 0; i < recipe.near; i++) {
    const x = rand(i, 41), h = 0.25 + 0.4 * rand(i, 42);
    near.ribbon(x, 0.4, (rand(i, 43) - 0.5) * 0.3, (rand(i, 44) - 0.5) * 0.5, h, (t) => (0.012 + 0.03 * rand(i, 45)) * Math.sin(Math.PI * (0.08 + 0.92 * t)), shade.clone().lerp(leaf, 0.6 * rand(i, 46)), (t) => 0.5 + 0.8 * t * toSun(x));
  }
  layOver(near, 0.085, 0.25, d.low);

  renderer.setRenderTarget(saved);
  renderer.autoClear = clear;
  renderer.setClearColor(tint, alpha);
}
