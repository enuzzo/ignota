import { touchLight, veilFold } from '../motion/veil';
import { Color, DoubleSide, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { FleshMaterial, girth } from './flesh';
import { Fn, If, abs, attribute, cameraPosition, cameraViewMatrix, normalWorld, positionWorld, reflect, cos, cross, dot, exp, float, normalView, positionViewDirection, fwidth, length, max, min, mix, modelWorldMatrixInverse, mx_noise_float, normalLocal, normalize, positionGeometry, select, sin, smoothstep, uniform, varying, vec3, vec4, vertexStage } from 'three/tsl';
import { leopardAt, livery, liveryAt, pigment, setLivery, wear } from './livery';
import { bend, crest, hollow, micro, pool, relief, setMicroPattern, slopeToView } from './micro';
import { colourCells } from './cells';
import { photophoreLight, setPhotophores } from './photophores';
import { crestTone, curlerCoat, mottled } from './curlerCoat';
import { azimuth, bodyPoint, curlPoint, elementPoint, sway } from '../motion/sway';
import { underwater, water } from '../render/water';
import type { PatternGene } from '../genome/genome';
import type { Palette } from './palette';
import type { N } from '../tsl';

/**
 * Flesh: a wet, translucent material. The body and coat materials share
 * colours and patterns through uniforms, independent of the seed.
 */
export const look = {
  skin: uniform(new Color()),
  mark: uniform(new Color()),
  tip: uniform(new Color()),
  inner: uniform(new Color()),
  /** How far the tip colour reaches down each element. */
  tips: uniform(0.4),
  /** How much light crosses the flesh. */
  translucency: uniform(1),
  wet: uniform(0.4),
  /** Light the body gives off where its `aux` glow is set (a gut through clear flesh), linear. */
  lit: uniform(new Color(0, 0, 0)),
  /**
   * Frosted tissue (the abyssal look): thin margins and grazing edges of clear flesh glow pale,
   * lit from within, as in the deep-sea references. 0 for every other animal.
   */
  frost: uniform(0),
  /**
   * Clear tissue (2026-12-11, medusa and sea angel references): where the surface faces the eye
   * the water behind shows through it (`water`, the backdrop's colour), so a glassy animal reads
   * as a darker body of water edged in light. 0 opaque, up to about 0.8.
   */
  clear: uniform(0),
  water: uniform(new Color()),
};

/** A plan's clear tissue (plans.ts Plan.clear) over the backdrop's colour: set per creature. */
export function setClear(clear: number, water: Color) {
  look.clear.value = clear;
  look.water.value.copy(water);
}

/**
 * See-through: the water's colour where the surface faces the eye, less under dense pigment
 * (`solid` 0..1). Mixed into the colour before lighting, so the light still models the form.
 */
export const seeThrough = (c: N, solid: N): N => {
  const facing = abs(dot(normalView, positionViewDirection)) as N;
  const share = (look.clear as N).mul(smoothstep(0.15, 0.85, facing)).mul(float(1).sub((solid as N).mul(0.75)));
  // A deep blue body of water, not the backdrop's lit centre: half its brightness, more blue.
  return mix(c, (look.water as N).mul(vec3(0.4, 0.5, 0.75)), share);
};

/** Light of a plan's own (plans.ts Plan.glow): reset for every creature. */
export function setGlow(glow?: { lit?: [number, number, number] }) {
  const c = glow?.lit ?? [0, 0, 0];
  look.lit.value.setRGB(c[0], c[1], c[2]);
}

export function setLook(palette: Palette, pattern: PatternGene) {
  look.skin.value.copy(palette.skin);
  look.mark.value.copy(palette.mark);
  look.tip.value.copy(palette.tip);
  look.inner.value.copy(palette.inner);
  setLivery(pattern, palette.mark, palette.pale);
  // Accent in small doses: the tip colour never climbs more than a third of an element.
  look.tips.value = Math.min(pattern.tips, 0.34);
  setMicroPattern(pattern.grain, pattern.speck, pattern.warp, livery.trim.value.w > 0);
  setPhotophores(pattern.stars, palette.night, palette.tip);
  look.frost.value = palette.abyss ? (palette.night ? 0.55 : 0.3) : 0;
  // Leopard animals pale to white below (reference 36), not to the coral flush.
  if (livery.kind.value === 6) look.inner.value.copy(palette.pale);
}

/** Clear animals glow at their margins even outside the abyssal look. Call after setClear. */
export function clearFrost(night: boolean) {
  if (look.clear.value > 0) look.frost.value = Math.max(look.frost.value, night ? 0.4 : 0.25);
}

/**
 * Light of frosted tissue at a grazing view: pale, a little of the pigment's colour, strongest
 * where the surface turns away from the eye and on thin margins (`thin` 0..1). Unclamped but
 * soft: under a tenth of a photophore at its brightest.
 */
export const frosted = (base: N, thin: N): N => {
  const facing = abs(dot(normalView, positionViewDirection)) as N;
  const graze = float(1).sub(facing).pow(2.5);
  const tone = mix(base, livery.pale as N, 0.55);
  return tone.mul(graze.mul(0.8).add(thin.mul(0.6))).mul(look.frost as N).mul(underwater(float(0.7)));
};

/** Pattern-space size of a pixel, so far edges stay clean instead of shimmering. */
export const pixel = (p: N): N => length(fwidth(p)).mul(livery.shape.x).mul(1.2);

/** Slow variation over the creature (about 40 cycles across it): colour and roughness drift a
 * little, so a highlight breaks up instead of running along a perfect surface. */
export const drift = (p: N): N => mx_noise_float(p.mul(1.6)).mul(0.65).add(mx_noise_float(p.mul(3.7)).mul(0.35));

export function flesh(): FleshMaterial {
  const material = new FleshMaterial().letThrough();
  // Matte, like silicone or living tissue out of the water: a gloss reads as plastic.
  // The wet gene only adds a thin, soft coat.
  material.clearcoatNode = (look.wet as N).mul(0.12);
  material.clearcoatRoughnessNode = float(0.62);
  material.sheen = 0.08;
  material.sheenRoughness = 0.7;
  return material;
}

/**
 * The fine surface (micro.ts) laid over a material whose colour, roughness, radius, glow and
 * occlusion are already set. `r` is the relief (height, slope in rest space), `toRest` maps
 * that slope into the model's rest frame, `film` (0..1) where the wet film lies thickest.
 *
 * The tissue's normal follows the relief; the wet film over it follows only a third of it (it
 * fills the pits), so its highlight runs smooth and breaks into sparkle on the tops. Pigment
 * pools in the hollows, which also lose sky; tops are paler, thinner and let more light round.
 * A film of 0.08 to 0.2 at roughness 0.3 to 0.5 stays at the top of the reference's range: wet,
 * not glossy.
 */
export function skin(material: FleshMaterial, r: N, toRest: (slope: N) => N, film: N) {
  const on = micro.on as N;
  const slope = slopeToView(toRest(r.yzw));
  material.normalNode = bend(slope);
  material.clearcoatNormalNode = bend(slope, 0.33);
  const cav = hollow(r.x), top = crest(r.x);
  material.colorNode = layered(material.colorNode as N, girth(material.radiusNode as N));
  material.colorNode = pool(material.colorNode as N, cav);
  material.colorNode = mix(material.colorNode as N, (material.colorNode as N).mul(1.07).add(0.012), top.mul(0.6));
  material.roughnessNode = (material.roughnessNode as N).add(cav.mul(0.09)).sub(top.mul(0.07));
  material.radiusNode = (material.radiusNode as N).mul(float(1).sub(top.mul(0.3)));
  material.glowNode = (material.glowNode as N).mul(float(1).add(top.mul(0.3)).sub(cav.mul(0.2)));
  material.aoNode = (material.aoNode as N).mul(float(1).sub(cav.mul(0.25)));
  const wet = (look.wet as N);
  const coat = wet.mul(0.12).add(0.08).mul(film.mul(0.4).add(0.6));
  material.clearcoatNode = mix(wet.mul(0.12), coat, on);
  material.clearcoatRoughnessNode = mix(float(0.62), float(0.3).add(float(1).sub(film).mul(0.1)).add(cav.mul(0.1)), on);
  // In pale, shallow water (render/water.ts) tissue against water hardly reflects: the surface
  // keeps a faint broad sheen and the light that shows is what crossed the flesh.
  material.specularIntensityNode = underwater(water.specular);
  material.clearcoatNode = (material.clearcoatNode as N).mul(underwater(water.film));
  material.sheenNode = vec3(0.08).mul(underwater(water.sheen));
  material.glowNode = (material.glowNode as N).mul(underwater(water.glow));
}

/**
 * Flesh is a clear skin over dense tissue. Looking straight in, the eye goes through the whole
 * girth and the colour is deep and warm; at the outline it crosses only the skin, pale and clear.
 */
export const layered = (colour: N, dense: N): N =>
  mix(colour.mul(1.1).add((livery.pale as N).mul(0.07)), colour.max(0.0001).pow(vec3(1.16)).mul(mix(vec3(1), (look.inner as N).mul(0.9).add(0.55), 0.3)), dense);

/** Where the wet film lies thickest (0..1): a slow field over the animal, drying in patches. */
export const filmAt = (slow: N): N => smoothstep(-0.35, 0.45, slow);

/** A point of an element in its own unrolled space (world units), offset per element. */
const organPoint = (params: N): N => {
  const local = positionGeometry as N;
  return vec3(local.x.mul(params.y), local.y.mul(params.x), local.z.mul(params.y)).add(params.w.mul(53.7));
};

/**
 * The fine surface of a coat element: relief in the element's own unrolled space (world units,
 * across by its radius, along by its length), offset per element so no two match, plus fine
 * transverse wrinkles on supple organs (the contraction rings of a tentacle), spaced by the
 * element's thickness and breathing in depth along it. `params` (length, radius, u, random),
 * `own` (tone, tip reach, stiffness, freedom), `grad` root to tip, `root` its rest root.
 */
function coatSkin(material: FleshMaterial, params: N, own: N, grad: N, root: N) {
  const local = positionGeometry as N;
  const radius = params.y, long = params.x, t = local.y;
  const pe = vec3(local.x.mul(radius), t.mul(long), local.z.mul(radius));
  const px = length(fwidth(pe));
  const r0 = relief(pe.add(vec3(params.w.mul(97.3), params.w.mul(41.9), params.w.mul(13.1))), px, float(0.3));
  const spacing = radius.mul(1.25);
  const along = t.mul(long).div(spacing);
  const phase = along.mul(Math.PI * 2).add(params.w.mul(19.7));
  const breathe = sin(along.div(5.3).add(params.w.mul(6.28))).mul(0.4).add(0.6);
  const supple = float(1).sub(own.z).mul(smoothstep(0.05, 0.25, grad)).mul(breathe);
  const keepRings = float(1).sub(smoothstep(0.3, 0.6, px.div(spacing)));
  const ring = supple.mul(keepRings).mul(min((micro.detail as N).mul(2), 1)).mul(micro.on);
  // Organs are smoother than the skin they grow from: their relief at half the slope.
  const r = vec4(r0.x.mul(0.7).add(sin(phase).mul(0.45).mul(ring)), r0.y.mul(0.5), r0.z.mul(0.5).add(cos(phase).mul(radius.mul(0.03)).mul(Math.PI * 2).div(spacing).mul(ring)), r0.w.mul(0.5));
  // The cross-section frame elementPoint lays the element in (unbent: the bend is small over a
  // feature, and only the slope's part along the surface is kept).
  const axis = attribute('iAxis', 'vec3') as N;
  const ref = select(abs(axis.y).lessThan(0.95), vec3(0, 1, 0), vec3(1, 0, 0));
  const b1 = normalize(cross(axis, ref));
  const b2 = cross(axis, b1);
  skin(material, r.mul(float(1).sub(smoothstep(3.5, 3.9, own.x))), (g) => b1.mul(g.x).add(axis.mul(g.y)).add(b2.mul(g.z)), filmAt(drift(root)));
}

/** The soft box, from the subject (render/stage.ts), and two axes across it. */
const BOX = new Vector3(-4.5, 6.2, 3.2).normalize(), BOX_X = new Vector3(0, 1, 0).cross(BOX).normalize(), BOX_Y = BOX.clone().cross(BOX_X);
const v3 = (v: Vector3): N => vec3(v.x, v.y, v.z);
/**
 * What the cornea mirrors: the soft box as a small bright window and, fainter, the lit water above.
 * The blurred environment has neither sharp enough, and without them an eye does not look back.
 */
const catchlight = (): N => {
  const ray = reflect((positionWorld as N).sub(cameraPosition).normalize(), normalWorld) as N;
  const x = abs(dot(ray, v3(BOX_X))), y = abs(dot(ray, v3(BOX_Y))), front = smoothstep(0.2, 0.4, dot(ray, v3(BOX)));
  const box = float(1).sub(smoothstep(0.23, 0.31, x)).mul(float(1).sub(smoothstep(0.17, 0.25, y))).mul(front);
  const above = smoothstep(0.55, 1, ray.y).mul(0.05);
  return vec3(1, 0.97, 0.92).mul(box.mul(3.2)).add(vec3(0.5, 0.8, 1).mul(above));
};
/** The iris lies in the hollow behind the cornea: light that enters on one side gathers on the other. */
const eyeDepth = (): N => {
  const from = (cameraViewMatrix as N).mul(vec4(v3(BOX), 0)).xy as N;
  return smoothstep(-0.55, 0.75, dot((normalView as N).xy, from).negate()).mul(1.25).add(0.5);
};

/** Material of the body. Geometry attributes: `centre`, `along`, `part` (freedom, thickness). */
export function bodyMaterial(form: 'body' | 'curler' | 'glass' = 'body'): FleshMaterial {
  const curler = form === 'curler';
  const material = flesh();
  const along = attribute('along', 'vec2') as N;
  const part = attribute('part', 'vec2') as N;
  const aux = attribute('aux', 'vec4') as N;
  const centre = attribute('centre', 'vec3') as N;
  // Curler wings carry amplitude, lag and signed slope in the curl channels.
  const rest = curler ? Fn(() => {
    const phase = aux.z.sub((sway.stroke.x as N).mul(sway.finRatio));
    const n = attribute('normal', 'vec3') as N;
    normalLocal.assign(normalize(n.sub(vec3(0, 0, n.y.mul(aux.w).mul(sin(phase))))));
    return positionGeometry.add(vec3(0, aux.y.mul(sin(phase)), 0));
  })() : curlPoint(positionGeometry, centre, aux);
  material.positionNode = bodyPoint(rest, along.x, centre, part.x);
  const mottle = mx_noise_float(positionGeometry.mul(9)).mul(0.5).add(0.5);
  const slow = drift(positionGeometry);
  // How far this point stands from its part's axis against the part's thickness: near 3 at a
  // bell's rim or a disc's edge, 1 on a tube. The livery reads margins from it.
  const ratio = curler ? aux.x.add(1) : length((positionGeometry as N).sub(centre)).div(max(part.y, 1e-3));
  const up = (attribute('normal', 'vec3') as N).y;
  const edge = smoothstep(1.9, 2.85, ratio);
  const drawn = liveryAt(positionGeometry, along.y, ratio, up, pixel(positionGeometry));
  const masks = curler ? mottled(drawn, positionGeometry) : drawn;
  const worn = wear(masks, look.skin, look.mark, look.tip);
  // Thin margins carry less pigment and let more light through.
  material.colorNode = mix(worn, worn.mul(1.08).add(0.02), edge.mul(0.35)).mul(mottle.mul(0.12).add(0.9)).mul(slow.mul(0.16).add(1));
  material.roughnessNode = slow.mul(0.18).add(0.62);
  // The body is thick: little light crosses it, and the coat shades it.
  // Its local thickness: light wraps round thin parts of the body further than round the belly.
  material.radiusNode = part.y;
  material.glowNode = (look.translucency as N).mul(0.5).mul(edge.mul(0.8).add(1).add(livery.trim.w));
  // Sky the coat leaves to each point of the skin, worked out at birth.
  const open = attribute('shade', 'float') as N;
  material.aoNode = open.mul(0.85).add(0.15);
  material.colorNode = (material.colorNode as N).mul(open.mul(0.15).add(0.85));
  // Abyssal look: a coral flush on the underside, where the references glow warm through the flesh.
  const belly = smoothstep(0.25, -0.65, up).mul(float(1).sub(edge.mul(0.6))).mul(curler ? (look.frost as N).mul(1.6).max(curlerCoat.y) : (look.frost as N).mul(1.6));
  material.colorNode = mix(material.colorNode as N, look.inner as N, belly.mul(0.55).min(0.7));
  // The leopard mantle has a dense pale throat broken by pigment. Fine
  // chromatophores accumulate under its orbit and follow the neck.
  const face = smoothstep(5.5, 6, livery.kind).mul(float(1).sub(smoothstep(0.31, 0.5, along.x)));
  const dust = smoothstep(0.25, 0.48, mx_noise_float(positionGeometry.mul(76)));
  const freckles = mix(livery.pale as N, look.inner as N, 0.25).mul(0.62);
  const throat = mix(freckles, vec3(0.16, 0.047, 0.018), dust);
  const faceTint = face.mul(smoothstep(-0.5, 0.45, up)).mul(float(1).sub(smoothstep(0.45, 0.84, up)));
  material.colorNode = mix(material.colorNode as N, throat, faceTint.mul(0.53).mul(float(1).sub(masks.x)));
  material.colorNode = seeThrough(material.colorNode as N, max(pigment(masks), faceTint));
  const pixelHere = length(fwidth(positionGeometry)) as N;
  const cell = colourCells(positionGeometry, pixelHere, slow.mul(0.9).add(0.42).clamp(0, 1));
  material.colorNode = mix(material.colorNode as N, mix(look.mark as N, look.inner as N, 0.35).mul(0.55), cell.x.mul(0.5));
  // The body's rest space is the model's own: its slope needs no turning. Under a dense patch
  // of pigment the relief lies lower: the pigment and the skin it sits in are one surface.
  // Clear tissue is smooth: its relief fades with it, so it reads as a membrane, not a hide.
  const flat = float(1).sub(pigment(masks).mul(0.45)).mul(float(1).sub((look.clear as N).mul(1.1)).max(0.15));
  skin(material, relief(positionGeometry, length(fwidth(positionGeometry)), float(1)).mul(vec4(flat, flat, flat, flat)), (g) => g, filmAt(slow));
  // A gut or a lantern seen through the flesh: unclamped, so out of focus it opens into a disc.
  // In a glass body the gut is a spindle of its own along the axis: the sight line meets it only
  // where it passes near enough to the middle, and it is thickest there.
  const facing = abs(dot(normalView, positionViewDirection)) as N;
  const organ = form === 'glass' ? Fn(() => {
    // Folded as a gut is: lobes round it, darker in the furrows.
    const lobes = mx_noise_float(vec3(along.x.mul(15), sin(along.y).mul(1.3), cos(along.y).mul(1.3)).add(slow)) as N;
    const across = float(1).sub(facing.mul(facing)), wide = aux.x.mul(lobes.mul(0.16).add(0.34));
    return max(wide.sub(across), 0).sqrt().mul(1.5).mul(lobes.mul(0.45).add(0.8)).mul(smoothstep(0, 0.06, wide.sub(across)));
  })() as N : aux.x;
  if (form === 'glass') {
    material.transparent = true;
    material.glassy = true;
    // Its depth comes after the wings (glassDepth): they root inside it and must show through.
    material.depthWrite = false;
    const depth = float(0.34).add(pigment(masks).mul(0.9)).add(organ.mul(1.6)).add(cell.x.mul(1.2)) as N;
    material.opacityNode = float(1).sub(exp(depth.div(facing.max(0.14)).negate())).clamp(0.1, 1);
  }
  material.emissiveNode = (look.lit as N).mul(curler ? 0 : organ).add(photophoreLight(positionGeometry, length(fwidth(positionGeometry))))
    .add(frosted(worn, edge)).add((look.inner as N).mul(belly.mul(0.18))).add(cell.yzw.mul(open.mul(0.16)));
  return material;
}

/**
 * Material of the coat. Instanced attributes: `iRoot`, `iAxis`, `iCentre`, `iParams`, `iAlong`,
 * `iShade`, `iLook` (pattern colour share, tip reach, stiffness, unused). Vertex attribute
 * `form`: (painted shade, cavity depth in inner radii, lip, gradient root to tip).
 */
export function coatMaterial(cilia = false): FleshMaterial {
  const material = flesh();
  const params = attribute('iParams', 'vec4') as N, along = attribute('iAlong', 'vec2') as N;
  const own = attribute('iLook', 'vec4') as N;
  const form = attribute('form', 'vec4') as N;
  const pose = () => {
    const placed = elementPoint({
      local: positionGeometry,
      localNormal: attribute('normal', 'vec3'),
      root: attribute('iRoot', 'vec3'),
      axis: attribute('iAxis', 'vec3'),
      centre: attribute('iCentre', 'vec3'),
      params,
      stiff: own.z,
      free: own.w,
    });
    normalLocal.assign(placed.normal);
    return placed;
  };
  material.positionNode = Fn(() => pose().position)();
  if (cilia) {
    // Keep the original taper in both shadow maps. In the camera only,
    // extend the raster footprint across a fine hair, perpendicular to
    // the viewing ray. Fade this out for end-on views and wide sections.
    const strand = varying(vec3(0), 'vStrand') as N;
    material.castShadowPositionNode = material.positionNode;
    material.positionNode = Fn(() => {
      const { position, spine, offset, tangent } = pose();
      const eye = (modelWorldMatrixInverse as N).mul(vec4(cameraPosition, 1)).xyz;
      const across = cross(tangent, (normalize as N)(eye.sub(spine)));
      const slope = length(across);
      const side = across.div(max(slope, 0.001));
      const r = length(offset);
      const radius = r.div(sway.pixel);
      const transverse = dot(offset, side).div(max(r, 1e-8));
      const filter = smoothstep(0.12, 0.42, slope).mul(float(1).sub(smoothstep(1.4, 2.6, radius)));
      const pad = filter.mul(0.95);
      strand.assign(vec3(transverse.mul(radius.add(pad)), radius, filter));
      return position.add(side.mul(transverse.mul(pad).mul(sway.pixel)));
    })();
    // Integrate a smooth pixel footprint between the two edges. As the
    // tip approaches zero width the edges cancel, even over bright water.
    const d = abs(strand.x);
    const cover = smoothstep(-0.85, 0.85, strand.y.sub(d)).sub(smoothstep(-0.85, 0.85, strand.y.negate().sub(d)));
    // Retain some contrast after the lens and SMAA filter the strand a
    // second time. Only the last fraction of a pixel needs compensation.
    const fine = float(1).sub(smoothstep(0.08, 0.48, strand.y));
    const weight = cover.add(cover.mul(float(1).sub(cover)).mul(fine));
    material.transparent = true;
    material.opacityNode = mix(float(1), weight, strand.z);
    material.alphaTest = 0.015;
  }
  const t = (positionGeometry as N).y;
  const grad = form.w;
  // Each organ wears the livery of the skin it grows from, more gently, then a treatment of
  // its own along its length. A tone above 1 is the third colour role: from the mark towards
  // the accent (tip) colour; below, the zone leans towards the mark.
  const root = attribute('iRoot', 'vec3') as N;
  const full = vertexStage(liveryAt(root, along.y, float(1), float(0.5), float(0)));
  const masks = full.mul(vec4(0.9, 0.7, 0.55, 0.5));
  const accent = mix(look.mark as N, look.tip as N, min(own.x.sub(1), 1).max(0));
  const leaned = vec4(max(masks.x, own.x), masks.y, masks.z, masks.w);
  const own0 = select(own.x.greaterThan(1.001), accent, wear(leaned, look.skin, look.mark, look.tip));
  // An organ grows out of the skin: at its base it wears the skin's own livery, fading into its
  // own colour up its length, and on a patch of pigment it keeps some of that pigment all along.
  const skinAt = wear(full, look.skin, look.mark, look.tip);
  const base = mix(own0, skinAt, max(float(1).sub(smoothstep(0.05, 0.5, grad)).mul(0.9), pigment(full).mul(0.45)));
  // Treatments (docs/LIVERIES.md, organs): 0 tipped, 1 pale subapical ring under a small cap
  // (Flabellina), 2 irregular rings fading to the tip (anemone tentacles), 3 clear core
  // fading to translucent with no cap.
  const trim = livery.trim.x;
  const vary0 = params.w.sub(0.5);
  const place = float(1).sub(livery.trim.y).add(vary0.mul(0.06));
  const ring = smoothstep(place.sub(0.1), place.sub(0.05), grad).mul(float(1).sub(smoothstep(place.add(0.02), place.add(0.07), grad)));
  const bands = smoothstep(0.45, 0.7, sin(grad.mul(livery.trim.z).mul(Math.PI * 2).add(params.w.mul(6.28)))).mul(float(1).sub(smoothstep(0.7, 0.92, grad)));
  const capShare = select(trim.lessThan(0.5), float(1), select(trim.lessThan(1.5), float(0.45), select(trim.lessThan(2.5), float(0.6), float(0))));
  const reach = smoothstep(float(1).sub(look.tips.mul(own.y).mul(capShare)), 1, grad.add(params.w.mul(0.15))).mul(select(capShare.greaterThan(0), float(1), float(0)));
  const ringed = mix(base, livery.pale as N, ring.mul(select(trim.lessThan(0.5).or(trim.greaterThan(1.5)), float(0), float(0.9))));
  const banded = mix(ringed, livery.deep as N, bands.mul(select(trim.greaterThan(1.5).and(trim.lessThan(2.5)), float(0.75), float(0))));
  const clearing = select(trim.greaterThan(2.5), smoothstep(0.35, 1, grad), float(0));
  const toned = mix(banded, mix(banded, livery.pale as N, 0.35).mul(1.05), clearing);
  // Each element a little different, darker where it leaves the body, as in a real coat.
  const vary = params.w.sub(0.5);
  // Sky left at this height, worked out at birth at root, middle and tip.
  const baked = attribute('iShade', 'vec3') as N;
  const open = mix(mix(baked.x, baked.y, smoothstep(0, 0.5, t)), baked.z, smoothstep(0.5, 1, t));
  const rootShade = open.mul(0.15).add(0.85);
  const outside = mix(toned, look.tip, reach).mul(vary.mul(0.16).add(1)).mul(drift(attribute('iRoot', 'vec3')).mul(0.14).add(1)).mul(rootShade);
  // Down a bore the flesh turns to its deep colour and darkens (painted shade); the rounded
  // lip of a mouth catches a paler satin edge.
  const deep = (look.inner as N).mul(0.35).add(outside.mul(0.25));
  const inside = mix(deep, outside, form.x);
  material.colorNode = mix(inside, inside.mul(1.12).add(0.025), form.z.mul(0.6));
  // Abyssal look: organs leave the body coral and turn to the animal's blue within a fifth of
  // their length, as the veils and filaments of the references do.
  const flush = float(1).sub(smoothstep(0.04, 0.24, grad)).mul(look.frost as N).mul(1.1).min(0.6);
  material.colorNode = mix(material.colorNode as N, look.inner as N, flush);
  // Leopard (plan livery): spots laid in the organ's own unrolled space, so a veil carries a
  // field of them instead of one colour; skipped by every other livery.
  const plain = material.colorNode as N;
  const spotted = Fn(() => {
    const c = vec3(plain).toVar();
    If(livery.kind.greaterThan(5.5), () => {
      const q = organPoint(params).mul(livery.shape.x);
      const s3 = leopardAt(q, float(0.5), length(fwidth(q)));
      c.assign(mix(c, look.mark as N, s3.x.mul(0.9)));
      c.assign(mix(c, livery.pale as N, s3.z.mul(0.9)));
    });
    return c;
  })();
  // The eye is a recessed sphere. Its dark pupil is axial, framed by a radial
  // iris and a dark limbus. Filter the fibres before their period drops below
  // two pixels. The corneal reflection comes from the actual studio.
  const eye = smoothstep(3.5, 3.9, own.x);
  // Recover the unit sphere from bead() coordinates and rotate the iris
  // beneath the cornea. The studio reflection stays on the outer surface.
  const pEye = positionGeometry as N, gaze = sway.gaze as N;
  const height = pEye.y.mul(2).sub(.64);
  const meridian = height.mul(gaze.x).add(pEye.x.mul(gaze.y));
  const local = vec3(pEye.x.mul(gaze.x).sub(height.mul(gaze.y)),
    meridian.mul(gaze.z).add(pEye.z.mul(gaze.w)), pEye.z.mul(gaze.z).sub(meridian.mul(gaze.w)));
  // Derivatives must be evaluated outside the per-instance branch.
  const pixelEye = length(fwidth(local.xz));
  const keep = float(1).sub(smoothstep(.055,.16,pixelEye));
  const eyeColour = Fn(() => {
    const c = vec3(.002,.004,.009).toVar();
    If(own.x.greaterThan(3.5), () => {
      const close = sway.pupil as N;
      const fold = close.mul(sway.foldedIris);
      const radius = length(local.xz);
      const horizontal = float(.60).sub(close.mul(.34)).add(fold.mul(.24));
      const vertical = float(.60).sub(close.mul(.34)).sub(fold.mul(.11));
      const wave = cos(local.x.div(horizontal).clamp(-1,1).mul(5.1)).mul(.102).mul(fold);
      const y = local.z.add(wave);
      const aperture = length((vec3 as N)(local.x.div(horizontal),y.div(vertical),0)).sub(1).mul(vertical);
      const aa = pixelEye.mul(.46).clamp(.009,.1);
      const iris = smoothstep(aa.negate(),aa,aperture).mul(float(1).sub(smoothstep(.81,.96,radius)));
      // The outer rim stays fixed while tissue gathers at the moving pupil.
      const u = aperture.div(max(aperture.add(float(.93).sub(radius)),.04)).clamp(0,1);
      const spoke = normalize(vec3(local.x,.035,local.z));
      const stroma = mx_noise_float(spoke.mul(13).add(u.mul(1.8))).mul(keep);
      const grain = mx_noise_float(local.mul(31)).mul(keep);
      const fibre = mx_noise_float(spoke.mul(32).add(stroma.mul(1.2)).add(u.mul(2))).mul(keep);
      const weave = float(0).toVar();
      const resolved = float(1).sub(smoothstep(.009,.036,pixelEye)).mul(micro.detail);
      If(resolved.greaterThan(.001), () => {
        const filaments = mx_noise_float(spoke.mul(76).add(fibre.mul(1.6)).add(u.mul(4)));
        const granules = mx_noise_float(local.mul(91).add(u.mul(3)));
        weave.assign(filaments.mul(.32).add(granules.mul(.23)).mul(resolved));
      });
      const colour = mix(vec3(.47,.24,.064),mix(look.skin as N,livery.pale as N,.39),
        smoothstep(.08,.68,u.add(stroma.mul(.28)).add(grain.mul(.13))));
      const lip = float(1).sub(smoothstep(.008,.046,aperture));
      const texture = stroma.mul(.31).add(grain.mul(.18)).add(fibre.mul(.32)).add(weave).add(.47).clamp(.08,1.34);
      const rim = vec3(.64,.46,.21).mul(lip).mul(keep).mul(.39);
      c.assign(mix(c,colour.mul(texture).add(rim),iris));
    });
    return c;
  })();
  material.colorNode = mix(seeThrough(spotted, float(0)), eyeColour, eye);
  material.roughnessNode = mix(vary.mul(0.2).add(0.6).sub(form.z.mul(0.12)), float(0.12), eye);
  // Each element's own radius at this height: thin parts let the most light round and through.
  material.radiusNode = (positionGeometry as N).xz.length().mul(params.y);
  material.glowNode = min((look.translucency as N).mul(grad.mul(0.8).add(0.4)).mul(clearing.mul(0.8).add(1).add(livery.trim.w.mul(0.5))), 1.4);
  // Light reaching down a cavity falls off with its depth in inner radii.
  const cavity = float(1).div(form.y.mul(0.9).add(1));
  material.aoNode = open.mul(0.9).add(0.1).mul(cavity);
  coatSkin(material, params, own, grad, root);
  material.clearcoatNode = mix(material.clearcoatNode as N, float(0.53), eye);
  material.clearcoatRoughnessNode = mix(material.clearcoatRoughnessNode as N, float(0.085), eye);
  material.glowNode = (material.glowNode as N).mul(float(1).sub(eye));
  material.colorNode = (material.colorNode as N).mul(mix(float(1), eyeDepth(), eye));
  // Light of their own: organs of tone 3 are lanterns in the accent colour, unclamped, so out
  // of focus they open into discs.
  const lantern = smoothstep(2.5, 3, own.x).mul(float(1).sub(eye));
  material.emissiveNode = (look.tip as N).mul(lantern).mul(smoothstep(0.55, 1, grad)).mul(2.4)
    .add(photophoreLight(organPoint(params), length(fwidth(organPoint(params)))).mul(float(1).sub(eye)))
    .add(frosted(outside, smoothstep(0.4, 1, grad)).mul(float(1).sub(eye)))
    .add(catchlight().mul(eye));
  return material;
}

/** Every point of a sheet, folded. The motion is one definition for every frill (motion/veil.ts). */
const pleated = () => Fn(() => {
  const along = attribute('along', 'vec3') as N;
  const { offset, normal } = veilFold(attribute('fold', 'vec4') as N, along.y, attribute('normal', 'vec3') as N, attribute('ftan', 'vec3') as N);
  normalLocal.assign(normal);
  return bodyPoint((positionGeometry as N).add(offset), along.x, attribute('centre', 'vec3'), (attribute('part', 'vec2') as N).x);
})();

/** The depth of a glass body, drawn last of all. */
export function glassDepth(): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ transparent: true, colorWrite: false });
  const centre = attribute('centre', 'vec3') as N;
  material.positionNode = bodyPoint(curlPoint(positionGeometry, centre, attribute('aux', 'vec4')), (attribute('along', 'vec2') as N).x, centre, (attribute('part', 'vec2') as N).x);
  return material;
}

/** Only the depth of the sheets, drawn once their colours have all blended: the lens focuses by it. */
export function veilDepth(): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, colorWrite: false });
  material.forceSinglePass = true;
  material.positionNode = pleated();
  return material;
}

/**
 * Material of frills: a flat strip pleated here. Attributes: `fold` (amplitude, phase, slope of
 * the pleat along, slope of the amplitude across), `ftan` (along the strip), and the body's
 * `centre`, `along` (place, share across), `part`, `shade`. The pleats breathe slowly.
 */
export function frillMaterial(form: 'veil' | 'curler' = 'veil'): FleshMaterial {
  const crest = form === 'curler';
  const material = flesh();
  material.side = DoubleSide;
  const along = attribute('along', 'vec3') as N, part = attribute('part', 'vec2') as N;
  material.positionNode = pleated();
  const slow = drift(positionGeometry);
  // The frill's free edge reads as a margin; lines run across it, round the creature's axis.
  const p = positionGeometry as N;
  const drawn = liveryAt(p, azimuth(p), along.y.mul(1.7).add(1.2), float(0.5), pixel(p));
  const masks = crest ? mottled(drawn, p) : drawn;
  const base = wear(masks, look.skin, look.mark, look.tip);
  // Paler towards the free edge, where the sheet is thinnest.
  // Opaque sheets pale towards the free edge, where they are thinnest. Clear veils go the other
  // way (reference 36): milky at the root, deepening to cobalt towards the tip, where the light
  // that crosses them has gone through more blue tissue.
  const opaqueTone = mix(base.mul(0.82), base.mul(1.12).add(0.03), along.y);
  const clearTone = mix(mix(base, livery.pale as N, 0.55), mix(base, look.mark as N, 0.35), smoothstep(0.05, 0.8, along.y));
  material.colorNode = mix(opaqueTone, clearTone, min((look.clear as N).mul(2), 1)).mul(slow.mul(0.12).add(1));
  // Abyssal opaque sheets blush pink towards the free edge, over the last third (owner, sp. 4).
  const blush = smoothstep(0.55, 1, along.y).mul(look.frost as N).mul(float(1).sub(min((look.clear as N).mul(2), 1))).mul(1.1).min(0.55);
  material.colorNode = mix(material.colorNode as N, look.tip as N, crest ? max(blush, crestTone(along.y)) : blush);
  // Fine rays root to tip (fin rays, the fibres of a veil): across the root line, about 120 to
  // the length of a body, a few percent deep, faded where they would shimmer.
  // Arc distance on the actual root line avoids the sign flips and compressed
  // frequencies that dot(position, tangent) introduces at a bend.
  const blade = smoothstep(5.5, 6, livery.kind);
  const across = mix(along.z, along.y.mul(0.48).add(along.z.mul(0.21)), blade);
  const rayPx = fwidth(across.mul(120));
  const wander = mx_noise_float(p.mul(6)) as N;
  const rays = sin(across.mul(120).add(wander.mul(2))).mul(float(1).sub(smoothstep(0.8, 2.9, rayPx)));
  // The struts of the sheet: each leaves the root as one and forks in two on its way to the edge.
  // They are thicker than the membrane between them, so they hold more light and more colour.
  const strut = across.mul(11).add(wander.mul(0.22)), fork = smoothstep(0.3, 0.75, along.y).mul(0.25);
  const off = abs(abs(strut.fract().sub(0.5)).sub(fork)) as N, strutPx = fwidth(strut) as N;
  const wide = float(0.075).sub(along.y.mul(0.045));
  const ribs = float(1).sub(smoothstep(wide.mul(0.3), wide.add(strutPx), off)).mul(float(1).sub(smoothstep(0.25, 0.6, strutPx))).mul(float(1).sub(blade)) as N;
  material.colorNode = (material.colorNode as N).mul(rays.mul(0.09).add(1));
  material.colorNode = mix(material.colorNode as N, mix(base.mul(1.25), livery.pale as N, 0.3), ribs.mul(0.6));
  material.colorNode = seeThrough(material.colorNode as N, pigment(masks));
  material.roughnessNode = slow.mul(0.15).add(0.55);
  material.radiusNode = part.y.mul(float(1).sub(along.y.mul(0.7))).mul(ribs.mul(0.8).add(1));
  material.glowNode = along.y.mul(0.6).add(0.4).mul(float(1).sub(ribs.mul(0.35))).mul(look.translucency as N);
  const open = attribute('shade', 'float') as N;
  material.aoNode = open;
  const film = float(1).sub((look.clear as N).mul(1.3)).max(0.1);
  skin(material, relief(p, length(fwidth(p)), float(1)).mul(vec4(film, film, film, film)), (g) => g, filmAt(slow));
  // Veil fibres emerge from a milky stalk, vanish under the pigmented
  // distal blade, then catch light again along the thin, curled free margin.
  const root = float(1).sub(smoothstep(0.04, 0.79, along.z));
  const vein = rays.mul(0.5).add(0.5).pow(4).mul(root);
  const lip = smoothstep(0.97, 1, along.y);
  const filament = vein.mul(0.45).add(root.mul(0.16)).add(lip.mul(0.09)).mul(blade);
  material.emissiveNode = photophoreLight(p, length(fwidth(p))).add(frosted(base, along.y.pow(5))).add((livery.pale as N).mul(filament))
    .add((look.tip as N).mul(touchLight(p).mul(along.y.mul(0.7).add(0.5))));
  // Thin sheets of clear animals let what lies behind them show: the body, the backdrop, and
  // (drawn before them) other veils. Thinner towards the free edge, solid under pigment. The
  // depth is written after them (veilDepth), so no fold cuts the one behind it out of the picture.
  material.transparent = true;
  material.depthWrite = false;
  // What the eye crosses is the membrane's thickness over the cosine of its tilt: a pleat seen
  // edge on is dense, the flat of the sheet is a veil. The root is as solid as the body.
  const facing = abs(dot(normalView, positionViewDirection)) as N;
  const veil = mix(float(2.2), float(0.42), smoothstep(0, 0.5, along.y)).mul(float(1).sub((look.clear as N).mul(0.55)))
    .add(ribs.mul(0.75)).add(pigment(masks).mul(0.7)).add(rays.mul(0.06)).add(lip.mul(0.35)) as N;
  // A rowing wing is one clear film that grows out of the flank: nothing at the root, a bright edge.
  const wing = smoothstep(0.08, 0.6, along.y).mul(0.07).add(ribs.mul(0.09)).add(smoothstep(0.94, 1, along.y).mul(0.6)).mul(smoothstep(0.02, 0.3, along.y)) as N;
  const row = sway.rowing as N, depth = mix(veil, wing, row) as N;
  material.opacityNode = float(1).sub(exp(depth.div(facing.max(mix(float(0.16), float(0.42), row))).negate())).clamp(mix(float(0.12), float(0), row), 1);
  material.glassy = true;
  material.forceSinglePass = true;
  return material;
}

// The four fins and the caudal fan are regions of the same skin. The
// thickness and the wave envelope both vanish smoothly into the flank.
export function fishMaterial(): FleshMaterial {
  const material = flesh();
  const along = attribute('along', 'vec2') as N;
  const part = attribute('part', 'vec2') as N;
  const aux = attribute('aux', 'vec4') as N;
  const centre = attribute('centre', 'vec3') as N;
  const u = along.x, lat = along.y, membrane = aux.x;
  const rest = Fn(() => {
    const phase = u.mul(10.3).sub(sway.stroke.x).add(membrane.mul(1.4));
    const flap: N = sin(phase).mul(aux.z);
    const ripple: N = sin(phase.add(1.3)).mul(aux.w);
    const n = attribute('normal', 'vec3') as N;
    const slope = flap.mul(1.7).mul((positionGeometry as N).z.sign());
    normalLocal.assign(normalize(n.sub(vec3(0, n.z.mul(ripple.mul(1.9)).mul(lat), n.y.mul(slope)))));
    return positionGeometry.add(vec3(0, flap, ripple));
  })();
  material.positionNode = bodyPoint(rest, u, centre, part.x);
  const p = positionGeometry as N;
  const coarse = drift(positionGeometry);
  const grain = mx_noise_float(p.mul(56)) as N;
  const px = length(fwidth(p));
  const facing = abs(dot(normalView, positionViewDirection));
  const fresnel = float(1).sub(facing).pow(2);
  const flank = float(1).sub(membrane);
  const waist = smoothstep(.12,.33,u).mul(float(1).sub(smoothstep(.63,.8,u)));
  // Irregular transverse bars break into two chains of pearl ocelli.
  const high = p.y.mul(1.75);
  const longitude = u.mul(9.6).add(high.mul(.56)).sub(high.mul(high).mul(.41)).add(coarse.mul(.32));
  const stripe = cos(longitude.mul(6.283));
  const bar = smoothstep(.1,.83,stripe).mul(waist);
  const chain = waist.mul(smoothstep(.44,.582,u));
  const eyelets = vec3(longitude.fract().sub(.5), high.add(.183).mul(1.62).add(coarse.mul(.16)), 0).length();
  const ring = smoothstep(.12,.17,eyelets).mul(float(1).sub(smoothstep(.18,.239,eyelets))).mul(chain);
  const bead = float(1).sub(smoothstep(.052,.112,eyelets)).mul(chain);
  const scales = sin(u.mul(317).add(high.mul(4)).add(cos(high.mul(55).add(coarse.mul(12))).mul(.89)));
  const shell = smoothstep(.73,.99,scales).mul(float(1).sub(smoothstep(.011,.038,px)));
  const rays = cos(aux.y.mul(Math.PI*2));
  // Soft rays: one at the root, two beyond the middle of the fin, with clear skin between.
  const split = smoothstep(.35, .85, membrane).mul(.25), offRay = abs(abs(aux.y.fract().sub(.5)).sub(split)) as N, rayPx = fwidth(aux.y) as N;
  const spine = float(1).sub(smoothstep(.02, float(.075).add(rayPx), offRay)).mul(float(1).sub(smoothstep(.3, .7, rayPx))) as N;
  const thread = smoothstep(.53,.97,rays).mul(float(1).sub(smoothstep(.24,.55,fwidth(aux.y))));
  const rim = smoothstep(.957,.998,membrane);
  const pearl = livery.pale as N;
  const belly = smoothstep(.14,.94,lat.negate()).mul(.63);
  const flankTone = mix(look.skin as N, look.mark as N, bar.mul(.51).add(belly).clamp(0,1));
  const stars = smoothstep(.412,.626,mx_noise_float(p.mul(39).add(coarse))).mul(.5);
  const spots = mix(flankTone, look.tip as N, ring.mul(.86).add(stars));
  const glass = mix(look.mark as N, look.water as N, float(.46).add(membrane.mul(.37)));
  const silk = mix(glass, look.tip as N, rim.mul(.57));
  const pigment = mix(spots, silk, smoothstep(.035,.83,membrane));
  const silver = spine.mul(membrane).mul(.42).add(bead.mul(flank)).add(shell.mul(waist).mul(flank).mul(.112));
  const base = mix(pigment, pearl, silver.clamp(0,1));
  const cheek = smoothstep(.057,.203,u).mul(float(1).sub(smoothstep(.197,.301,u)));
  const flecks = smoothstep(.31,.62,grain).mul(cheek);
  const tinge = mix(base, pearl, flecks.mul(.79));
  material.colorNode = seeThrough(tinge, flank).mul(grain.mul(.22).add(coarse.mul(.27)).add(.88));
  material.roughnessNode = coarse.mul(.14).add(.49);
  material.radiusNode = part.y;
  material.glowNode = (look.translucency as N).mul(membrane.mul(.84).add(.59));
  material.aoNode = (attribute('shade', 'float') as N).mul(.85).add(.15);
  // The upright fins and the tail let the water show through; the paired ones lie over the flank,
  // drawn in the same mesh, and stay whole.
  const upright = smoothstep(.55, .8, abs(lat)).max(smoothstep(.8, .86, u)) as N;
  const film = smoothstep(.3, .95, membrane).mul(upright) as N;
  const depthOf = mix(float(6), float(.42), film).add(spine.mul(1.1)).add(rim.mul(.6)) as N;
  material.transparent = true;
  material.glassy = true;
  material.opacityNode = float(1).sub(exp(depthOf.div(facing.max(.2)).negate())).max(float(1).sub(film)).clamp(.2, 1);
  const luminous = (look.tip as N).mul(rim.mul(.124).add(ring.mul(.12)))
    .add(pearlescence(pearl, bead.mul(flank), membrane, thread, fresnel));
  material.emissiveNode = luminous.add(photophoreLight(positionGeometry, px).mul(.46));
  skin(material, relief(positionGeometry, px, float(1)).mul(.64), g => g, filmAt(coarse));
  return material;
}

function pearlescence(pearl: N, bead: N, membrane: N, thread: N, fresnel: N) {
  return pearl.mul(bead.mul(.85).add(thread.mul(membrane).mul(.05)).add(fresnel.mul(.085)));
}
