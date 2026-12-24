import { DataArrayTexture, Vector3, Vector4, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping, type Texture, UnsignedByteType } from 'three/webgpu';
import { Fn, If, abs, attribute, cos, cross, dFdx, dFdy, dot, exp, float, fwidth, length, max, mix, normalLocal, normalView, positionGeometry, positionView, positionViewDirection, pow, select, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { organ } from '../motion/organ';
import { WING, wingPoint } from '../motion/wings';
import { bonePoint, curlPoint2, rig } from '../motion/rig';
import { bodyPoint, sway } from '../motion/sway';
import { shadeOf, site, underwater, water } from '../render/water';
import type { N } from '../tsl';
import { FleshMaterial, girth } from './flesh';
import { livery, liveryAt, wear } from './livery';
import { colourCells } from './cells';
import { drift, filmAt, frosted, layered, look, pixel } from './material';
import { bend, crest, hollow, pool, relief, slopeToView } from './micro';
import type { Palette } from './palette';
import { photophoreLight } from './photophores';
import { shared } from './wardrobe';

/**
 * Tissue: the skin of animals whose body is modelled part by part (anatomy.ts).
 *
 * Three layers, as in a real animal. The livery of the seed (livery.ts) and the pigment of the
 * anatomy (a band on a spine, a dark groove, a pale lip) colour it; a photographed skin gives
 * the fine relief and the flecks of pigment no formula has (tools/skins.mjs: only relief and
 * density are photographed, the colours stay the animal's own); a wet film lies over it. Thin
 * tissue lets light through and, on clear animals, shows the organs behind it.
 */

/** Order of the tiles in public/skins.webp, and how deep the relief of each is. */
const SKINS = { mantle: 0.8, carapace: 0.8, stereom: 1, nacre: 0.6, jelly: 0.3, leather: 1, cephalopod: 0.25, sponge: 1.2 };
export type SkinName = keyof typeof SKINS;
const ORDER = Object.keys(SKINS) as SkinName[];

export interface TissueSpec {
  /** Skin of the soft parts, and of the mineral ones (Paint.shell). */
  soft: SkinName;
  hard?: SkinName;
  /** Size of one tile on the animal, world units (default 0.7). */
  scale?: number;
  hardScale?: number;
  /** How much of the seed's livery shows (default 0.6; 0 leaves only the pigment of the anatomy). */
  print?: number;
  /** Depth of the photographed relief (default 1), and share of its pigment (default 0.5). */
  relief?: number;
  stain?: number;
  /** How far thin tissue is see-through, 0..1 (default 0). */
  clear?: number;
  /** Interference colours of mineral parts, 0..1. */
  nacre?: number;
  /** Pace of the parts' own movement (Paint.fx), radians per second (default 0.9). */
  rate?: number;
  /** Tiles round a part, where the skin follows its growth (Paint.grow). Whole number, default 2. */
  turns?: number;
  /** Suture lines across a chambered shell: how many per unit of growth, lobes round it, strength. */
  suture?: [number, number, number];
  /**
   * Canals of a bell whose Paint.grow runs from apex (0) to margin (1) and back up inside it (2):
   * how many, where each forks in two, where each half forks again (2 for never), half width, all
   * but the first in bell radii.
   */
  canals?: [number, number, number, number];
  /** Colours of the species, over those of the seed. */
  dye?(palette: Palette): void;
}

const N_TILE = 512;
/** One layer a skin. The sampler is made once, for the first texture seen: the stand-in and the real one agree. */
function sheet(data: Uint8Array<ArrayBuffer>, n: number): DataArrayTexture {
  const t = new DataArrayTexture(data, n, n, 8);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.colorSpace = NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
const empty = sheet(new Uint8Array(8 * 4).fill(128).map((v, i) => (i % 4 === 3 ? 0 : v)), 1);
/** Relief (height, its two slopes) and pigment of each skin of SKINS, one a layer. */
export const skins = texture(empty as unknown as Texture) as N;

export const own = shared({
  layer: uniform(0), hardLayer: uniform(0), scale: uniform(0.7), hardScale: uniform(0.7),
  relief: uniform(1), hardRelief: uniform(1), stain: uniform(0.5), print: uniform(0.6), clear: uniform(0), nacre: uniform(0),
  rate: uniform(0.9), turns: uniform(2), suture: uniform(new Vector3()), canals: uniform(new Vector4()),
});

let asked = false;
/** One file for all the skins, fetched with the first animal that wears one: relief above, pigment below. */
async function loadSkins() {
  if (asked) return;
  asked = true;
  try {
    const reply = await fetch(`${import.meta.env.BASE_URL}skins.webp`);
    if (!reply.ok) throw new Error(`skins ${reply.status}`);
    const image = await createImageBitmap(await reply.blob());
    const n = N_TILE, wide = n * 8;
    const canvas = document.createElement('canvas');
    canvas.width = wide; canvas.height = n * 2;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0);
    image.close();
    const data = new Uint8Array(n * n * 4 * 8);
    for (let k = 0; k < 8; k++) {
      const src = ctx.getImageData(k * n, 0, n, n * 2).data;
      const h = (x: number, y: number) => src[(((y + n) % n) * n + ((x + n) % n)) * 4];
      let o = k * n * n * 4;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
        data[o] = src[(y * n + x) * 4];
        // Rows run down in the picture: v grows with them, so both slopes point the way uv grows.
        data[o + 1] = 128 + (h(x + 1, y) - h(x - 1, y)) * 0.9;
        data[o + 2] = 128 + (h(x, y + 1) - h(x, y - 1)) * 0.9;
        data[o + 3] = src[((y + n) * n + x) * 4];
      }
      // One skin a task: no frame waits for all eight.
      await new Promise((done) => setTimeout(done));
    }
    skins.value = sheet(data, n);
  } catch (error) {
    // The animal keeps its own relief (micro.ts); the next one asks again.
    asked = false;
    console.warn('Skins not loaded', error);
  }
}

export function setTissue(o: TissueSpec) {
  void loadSkins();
  const hard = o.hard ?? o.soft;
  own.layer.value = ORDER.indexOf(o.soft);
  own.hardLayer.value = ORDER.indexOf(hard);
  own.scale.value = o.scale ?? 0.7;
  own.hardScale.value = o.hardScale ?? own.scale.value;
  own.relief.value = (o.relief ?? 1) * SKINS[o.soft];
  own.hardRelief.value = (o.relief ?? 1) * SKINS[hard];
  own.stain.value = o.stain ?? 0.5;
  own.print.value = o.print ?? 0.6;
  own.clear.value = o.clear ?? 0;
  own.nacre.value = o.nacre ?? 0;
  own.rate.value = o.rate ?? 0.9;
  own.suture.value.set(...(o.suture ?? [0, 0, 0]));
  own.canals.value.set(...(o.canals ?? [0, 2, 2, 0.004]));
  own.turns.value = Math.round(o.turns ?? 2);
}

/**
 * Material of a body with anatomy: attributes of anatomy.ts tissueMesh, and `shade`. An animal
 * with no clear tissue is drawn opaque: a thicket of spines hides most of itself, and only
 * opaque pixels let the GPU skip what is hidden.
 */
export function tissueMaterial(clear: boolean): FleshMaterial {
  const m = new FleshMaterial().letThrough();
  const along = attribute('along', 'vec2') as N, part = attribute('part', 'vec2') as N, centre = attribute('centre', 'vec3') as N;
  const tint = attribute('tint', 'vec4') as N, tissue = attribute('tissue', 'vec4') as N, flex = attribute('flex', 'vec4') as N;
  const grow = attribute('grow', 'float') as N, open = attribute('shade', 'float') as N, normal = attribute('normal', 'vec3') as N;
  const pose = (shadow: boolean) => Fn(() => {
    const moved = vec3(0).toVar() as N;
    // Named here first: three declares it where it is first met, and a turn given inside a branch would be lost after it.
    normalLocal.assign(normal);
    // Animals with joints: hinges, or cirri that roll and unroll on a body like any other.
    If((rig.way as N).equal(1), () => {
      const { point, normal: turned } = bonePoint(positionGeometry as N, normal, centre);
      moved.assign(point); normalLocal.assign(turned);
    }).ElseIf((rig.way as N).equal(2).and(part.x.greaterThan(0.999)), () => {
      const { point, normal: turned } = curlPoint2(positionGeometry as N, normal, centre, flex, along.x, part.x);
      moved.assign(point.add(bodyPoint(centre, flex.w.fract(), centre, part.x.fract())).sub(centre)); normalLocal.assign(turned);
    }).Else(() => {
    const own3 = (flex.xyz as N).mul(organ(flex.w, (sway.time as N).mul(own.rate)));
    // A thread is never drawn thinner than a pixel: it pales instead (opacity below).
    // Opaque it cannot pale, so it keeps a pixel's width: thinner, it breaks into dots on a small screen.
    const pad = (sway.pixel as N).mul(clear ? 0.7 : 0.45).sub(part.y).max(0);
    moved.assign(bodyPoint((positionGeometry as N).add(own3).add((normal as N).mul(pad)), along.x, centre, part.x));
    // A wing turns its skin with every stroke (motion/wings.ts).
    If((sway.armsAxis as N).w.lessThan(-2.5), () => {
      const turned = wingPoint(positionGeometry as N, normal, along.x, centre, part.x, (sway.stroke as N).x.mul(sway.finRatio)).normal;
      normalLocal.assign(select(along.x.greaterThan(WING - 0.5), turned, normal));
    });
    });
    return moved
      // A glass bell, or any clear wall, throws no shade on what is in it: it is folded away in the lamps' view.
      .mul(shadow ? select(own.clear.greaterThan(1).and(grow.greaterThan(1e-4).or(tissue.x.greaterThan(0.9))), float(0), float(1)) : float(1));
  })();
  m.positionNode = pose(false);
  if (clear) m.castShadowPositionNode = pose(true);

  const p = positionGeometry as N;
  const thin = tissue.x, shell = tissue.y, groove = tissue.z;
  const facing = abs(dot(normalView, positionViewDirection)) as N;
  const slow = drift(p).toVar() as N;
  const px = length(fwidth(p));

  const bellPx = clear ? fwidth(grow) as N : float(0);

  // The photographed skin, laid from three sides in rest space, or along the growth of a part.
  // Paint.grow below zero marks the stone an animal stands on: dry-looking, colours of its own.
  const stone = grow.lessThan(-0.5);
  const isHard = shell.greaterThan(0.5);
  const layer = select(stone, float(ORDER.indexOf('sponge')), select(isHard, own.hardLayer, own.layer)).toInt(), size = select(stone, float(0.36), select(isHard, own.hardScale, own.scale));
  const q = p.div(size), w0 = pow(abs(normal), vec3(5)), w = w0.div(max(w0.x.add(w0.y).add(w0.z), 1e-4)).toVar() as N;
  const tap = (uv: N): N => skins.sample(uv).depth(layer);
  const a = tap(q.zy) as N, b = tap(q.xz.add(vec2(0.37, 0.11))) as N, c = tap(q.xy.add(vec2(0.71, 0.53))) as N;
  const suv = vec2(along.y.mul(own.turns).div(Math.PI * 2), grow);
  const s = tap(suv) as N;
  const grown = grow.greaterThan(1e-4);
  const flat3 = a.mul(w.x).add(b.mul(w.y)).add(c.mul(w.z));
  const skin = select(grown, s, flat3).toVar() as N;
  const deepness = select(stone, float(1.9), select(isHard, own.hardRelief, own.relief)).mul(float(1).sub(thin.mul(0.6)));
  const h = skin.x.mul(2).sub(1).mul(deepness).toVar() as N;
  const d = (t: N): N => t.yz.mul(2).sub(1);
  const da = d(a) as N, db = d(b) as N, dc = d(c) as N, ds = d(s) as N;
  const rest = vec3(0, da.y, da.x).mul(w.x).add(vec3(db.x, 0, db.y).mul(w.y)).add(vec3(dc.x, dc.y, 0).mul(w.z));
  // Along the growth there is no frame at hand: take it from how the point and its place change
  // from pixel to pixel (the cotangent frame).
  const dpx = dFdx(positionView), dpy = dFdy(positionView), dux = dFdx(suv), duy = dFdy(suv);
  const c1 = cross(dpy, normalView), c2 = cross(normalView, dpx);
  const tu = c1.mul(dux.x).add(c2.mul(duy.x)) as N, tv = c1.mul(dux.y).add(c2.mul(duy.y)) as N;
  const scale2 = max(max(dot(tu, tu), dot(tv, tv)), 1e-12).sqrt();
  const grownSlope = tu.mul(ds.x).add(tv.mul(ds.y)).div(scale2);
  const fine = relief(p, px, float(1)) as N;
  const soft = float(1).sub(shell);
  const bellSkin = clear ? own.clear.greaterThan(1).and(grown) as N : grown.and(false) as N;
  const slope = select(grown, grownSlope, slopeToView(rest)).mul(deepness).mul(select(bellSkin, float(0.22), float(0.8)))
    .add(slopeToView(fine.yzw).mul(select(stone, float(1.3), soft.mul(0.45).add(0.1)))) as N;
  m.normalNode = bend(slope);
  m.clearcoatNormalNode = bend(slope, 0.45);

  // Colour, mixed in the eye's own scale: the seed's livery, then what the anatomy says.
  const g = (v: N): N => max(v, 0).pow(vec3(0.45));
  const raw = liveryAt(p, along.y, float(1), normal.y, pixel(p)).mul(own.print).mul(float(1).sub(max(max(tint.x, tint.y), max(tint.z, tint.w)).mul(0.65)));
  const worn = wear(raw, look.skin, look.mark, look.tip) as N;
  const fleck = skin.w.mul(own.stain).mul(slow.mul(0.6).add(0.75).clamp(0.15, 1.2)).clamp(0, 1).toVar() as N;
  // The edge of each chamber wall where it meets the shell: a frilled line, finer frills on
  // coarser ones, as an ammonite's (docs/FAUNA-NOTES.md).
  const lobe = along.y.mul(own.suture.y) as N;
  const frill = cos(lobe).mul(0.3).add(cos(lobe.mul(3).add(0.7)).mul(0.13)).add(cos(lobe.mul(8).add(cos(lobe.mul(2)))).mul(0.06));
  const place = grow.mul(own.suture.x).add(frill) as N, wide = fwidth(place) as N;
  const seam = float(1).sub(smoothstep(float(0.02), wide.mul(1.2).add(0.05), abs(place.fract().sub(0.5))))
    .mul(shell).mul(select(grown, float(1), float(0))).mul(own.suture.z).mul(float(1).sub(smoothstep(0.25, 0.6, wide))) as N;
  const cell = colourCells(p, px, slow.mul(1.5).add(0.5).clamp(0, 1)).mul(soft).mul(select(stone, float(0), float(1))).mul(float(1).sub(max(tint.z, tint.w).mul(0.6))) as N;
  // Canals of a clear bell, drawn here so they stay hair-fine at any distance: from the stomach
  // each runs out, forks, forks again; the fork opens over a short way.
  const bell = clear ? grown.and(own.canals.x.greaterThan(0.5)).select(float(1), float(0)) as N : float(0);
  const inside = smoothstep(1, 1.02, grow), t0 = mix(grow, float(2).sub(grow), inside) as N;
  const canal = clear ? Fn(() => {
    const line = float(0).toVar();
    If(bell.greaterThan(0.5), () => {
      const angle = along.y.add(sin(t0.mul(11).add(along.y.mul(3))).mul(0.012)).add(slow.mul(0.02));
      const x = angle.mul(own.canals.x).div(Math.PI * 2), one = smoothstep(own.canals.y, own.canals.y.add(0.16), t0), two = smoothstep(own.canals.z, own.canals.z.add(0.12), t0);
      const u1 = abs(x.fract().sub(0.5)), d1 = abs(u1.sub(one.mul(0.25)));
      const u2 = abs(x.mul(2).fract().sub(0.5)), d2 = abs(u2.sub(two.mul(0.25))).mul(0.5);
      const d = select(t0.lessThan(own.canals.z), d1, d2).mul(t0).mul(Math.PI * 2).div(own.canals.x);
      const wide = own.canals.w.mul(float(1.35).sub(t0.mul(0.75))), aa = bellPx.mul(1.1).max(wide.mul(0.35));
      const radial = float(1).sub(smoothstep(wide.sub(aa), wide.add(aa), d)).mul(wide.div(max(wide, bellPx)).min(1)).mul(smoothstep(0.3, 0.36, t0));
      const ring = float(1).sub(smoothstep(0, wide.mul(1.6).add(bellPx), abs(t0.sub(0.972))));
      line.assign(max(radial, ring.mul(0.8)).mul(float(1).sub(inside.mul(0.75))));
    });
    return line;
  })().toVar() as N : float(0);
  // Rings of muscle under the bell.
  const muscle = clear ? sin(t0.mul(230).add(slow.mul(5))).mul(0.5).add(0.5).mul(inside).mul(bell).mul(float(1).sub(smoothstep(0.004, 0.012, bellPx))) as N : float(0);
  const colour = Fn(() => {
    const t = g(worn).toVar() as N;
    // Flesh is never one colour: blood and gut tint it from inside, in slow clouds.
    t.assign(mix(t, g(look.inner), smoothstep(-0.05, 0.5, slow).mul(soft).mul(0.24)));
    t.assign(mix(t, g(look.mark), tint.x));
    t.assign(mix(t, g(livery.deep), tint.y));
    t.assign(mix(t, g(livery.pale), tint.z));
    t.assign(mix(t, g(look.tip), tint.w));
    const pigmented = mix(g(look.mark), g(livery.deep), tint.x.mul(0.6).add(0.25));
    t.assign(mix(t, pigmented, fleck.mul(float(1).sub(tint.z.mul(0.6))).mul(float(1).sub(tint.w.mul(0.5)))));
    t.assign(mix(t, pigmented, cell.x.mul(0.45)));
    if (clear) t.assign(mix(t, mix(g(livery.pale), g(look.tip), 0.35), canal.mul(0.8)));
    t.mulAssign(h.mul(0.2).add(slow.mul(0.09)).add(1));
    t.mulAssign(float(1).sub(seam.mul(0.6)));
    // Hollows pool pigment, thin edges pale as light crosses them.
    t.assign(mix(t, t.mul(1.1).add(0.03), thin.mul(0.6)));
    const l = pool(t.pow(vec3(2.2)), hollow(fine.x)).toVar() as N;
    l.assign(l.pow(vec3(groove.mul(0.45).add(1))).mul(float(1).sub(groove.mul(0.5))));
    l.assign(mix(layered(l, girth(part.y.mul(float(1).sub(thin.mul(0.88))))), l, shell));
    // Light between the layers of a shell: hues that turn with the view.
    const hue = facing.mul(1.35).add(slow.mul(0.5)).add(h.mul(0.12)).add(vec3(0, 0.33, 0.67)).mul(Math.PI * 2);
    l.assign(mix(l, l.mul(cos(hue).mul(0.42).add(1)).add(cos(hue).mul(0.02).add(0.02)), shell.mul(own.nacre)));
    // Stone: limestone that weathers from buff to basalt grey (how dark, below grow -1), with pink
    // coralline plates, olive turf, rust and lime. The texture bites into the edges of each.
    const age = grow.negate().sub(1).clamp(0, 1), bite = (v: N, from: number): N => smoothstep(from, from + 0.3, v.add(h.mul(0.22)));
    const bed = mix(vec3(0.05, 0.042, 0.036), vec3(0.3, 0.255, 0.2), h.mul(0.42).add(slow.mul(0.3)).add(0.42).clamp(0, 1)).toVar() as N;
    bed.assign(mix(bed, bed.mul(vec3(0.4, 0.44, 0.5)), age));
    bed.assign(mix(bed, vec3(0.27, 0.105, 0.045).mul(h.mul(0.4).add(0.8)), bite(tint.y, 0.3).mul(0.7)));
    bed.assign(mix(bed, vec3(0.46, 0.4, 0.31).mul(h.mul(0.35).add(0.8)), bite(tint.z, 0.35).mul(0.85)));
    bed.assign(mix(bed, mix(vec3(0.075, 0.08, 0.026), vec3(0.17, 0.16, 0.05), h.add(0.5).clamp(0, 1)), bite(tint.w, 0.35).mul(0.85)));
    bed.assign(mix(bed, mix(vec3(0.2, 0.062, 0.1), vec3(0.46, 0.2, 0.27), h.mul(0.6).add(slow.mul(0.35)).add(0.4).clamp(0, 1)), bite(tint.x, 0.35).mul(0.9)));
    // Silt pales the tops of its grain, the pits stay dark, and turf swallows light at the outline.
    bed.assign(mix(bed, bed.mul(1.25).add(vec3(0.03, 0.028, 0.022)), crest(fine.x).mul(0.7)));
    bed.mulAssign(float(1).sub(hollow(fine.x).mul(0.45)));
    bed.mulAssign(smoothstep(0, 0.55, facing).mul(0.75).add(0.25));
    bed.mulAssign(float(1).sub(groove.mul(0.5)));
    // On a rock of its own the stone keeps quieter than the animal (render/reefRock.ts).
    bed.assign(mix(vec3(dot(bed, vec3(0.3, 0.59, 0.11))), bed, float(1).sub(site.hush.mul(0.28))).mul(float(1).sub(site.hush.mul(0.18))));
    // Living white is cream and water, not paint: over about half, a skin sends back less and less of the light, and
    // what bounces in its folds comes out in its own colour, not in grey.
    const bright = dot(l, vec3(0.3, 0.55, 0.15)) as N;
    l.assign(l.mul(float(1).sub(bright.sub(0.4).max(0).mul(0.42).div(max(bright, 0.01)))));
    l.assign(l.pow(vec3(float(1).sub(open).mul(0.4).add(1))));
    l.assign(select(stone, bed, l));
    return l.mul(open.mul(0.2).add(0.8));
  })().toVar() as N;
  m.colorNode = colour;

  const film = filmAt(slow) as N, top = crest(fine.x).mul(soft);
  m.roughnessNode = mix(slow.mul(0.14).add(0.55), slow.mul(0.12).add(0.42), shell).sub(h.mul(0.08)).sub(top.mul(0.05)).clamp(0.2, 0.9).max(select(stone, float(0.9), float(0)));
  m.radiusNode = part.y.mul(float(1).sub(thin.mul(0.88)));
  m.glowNode = select(stone, float(0), float(1)).mul(min1((look.translucency as N).mul(thin.mul(1.3).add(0.5)).mul(float(1).sub(shell.mul(0.6))))).mul(underwater(water.glow));
  m.aoNode = open.mul(0.92).add(0.08).mul(float(1).sub(groove.mul(0.6))).mul(float(1).sub(h.negate().max(0).mul(0.3)));
  // Wet: a film that fills the pits, broken by the relief, never a coat of varnish.
  const wet = mix(film.mul(0.3).add(0.14), film.mul(0.25).add(0.3), shell).add((look.wet as N).mul(0.12));
  m.clearcoatNode = wet.mul(open.mul(0.7).add(0.3)).mul(underwater(float(0.5))).mul(select(stone, float(0), float(1)));
  m.clearcoatRoughnessNode = mix(float(0.3), float(0.2), film).add(h.negate().max(0).mul(0.2));
  if (clear) {
    // A bell gleams. A wing carries canals as a bell does, but it is a membrane, and a gleam as broad as the blade reads as plastic.
    const wing = select((sway.armsAxis as N).w.lessThan(-2.5), float(1), float(0)) as N, gleam = bell.mul(float(1).sub(wing));
    m.clearcoatRoughnessNode = mix(m.clearcoatRoughnessNode as N, float(0.13), gleam).add(wing.mul(0.15));
    m.roughnessNode = mix(m.roughnessNode as N, float(0.34), gleam);
    m.clearcoatNode = (m.clearcoatNode as N).mul(float(1).sub(wing.mul(0.55)));
  }
  m.sheenNode = vec3(0.08).mul(select(stone, float(0), float(1))).mul(underwater(water.sheen));
  m.sheenRoughness = 0.7;
  m.specularIntensityNode = underwater(float(0.35)).mul(select(stone, float(0.12), float(1)));

  // Clear tissue shows what was drawn before it: the organs come first in the mesh.
  if (clear) {
    m.transparent = true;
    m.glassy = true;
    const dense = max(max(tint.x, tint.y), tint.z).mul(0.7).max(fleck.mul(0.45)).max(tint.w.mul(0.5));
    const through = own.clear.mul(thin).mul(facing.mul(0.72).add(0.12)).mul(float(1).sub(dense));
    // Jelly is nearly all water: what the eye crosses veils the picture a little, more at the outline,
    // and the canals, the muscle and the lip are what one sees.
    const depth = float(0.045).add(float(1).sub(thin).mul(1.6)).add(muscle.mul(0.05)).add(skin.w.mul(0.05));
    const gel = float(1).sub(exp(depth.div(max(facing, 0.07)).negate()));
    const jelly = max(gel, float(1).sub(float(1).sub(gel).mul(float(1).sub(max(dense.mul(0.9), canal.mul(0.62))))));
    const solid = select(stone, float(1), mix(float(1).sub(through), jelly, smoothstep(0.95, 1.15, own.clear)).clamp(0.02, 1));
    m.opacityNode = solid.mul(part.y.div((sway.pixel as N).mul(0.7)).clamp(0.12, 1));
  }

  const lit = mix(look.tip as N, look.lit as N, smoothstep(0, 0.02, dot(look.lit as N, vec3(1, 1, 1)))) as N;
  m.emissiveNode = lit.mul(tissue.w).add(photophoreLight(p, px).mul(soft).mul(select(stone, float(0), float(1)))).add(frosted(worn, thin).mul(select(stone, float(0), float(0.8)))).add(cell.yzw.mul(open.mul(0.14)))
    // The water's light from below and behind, broad and soft: the stone's lower edge ends in it.
    .add(select(stone, (colour as N).mul(vec3(0.7, 1.5, 2.3)).add(vec3(0.004, 0.016, 0.034)).mul(float(0.5).sub(normal.y.mul(0.5)).pow(1.5)).mul(float(1.3).sub(facing.mul(0.6))).mul(open).add(shadeOf(colour as N, open).mul(site.hush)), vec3(0)));
  return m;
}

const min1 = (v: N): N => v.clamp(0, 1.6);

