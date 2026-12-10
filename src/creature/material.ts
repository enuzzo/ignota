import { Color, DoubleSide, Vector4 } from 'three/webgpu';
import { FleshMaterial } from './flesh';
import { Fn, abs, attribute, cos, cross, float, max, min, mix, mx_noise_float, normalLocal, normalize, positionGeometry, select, sin, smoothstep, uniform, vec3 } from 'three/tsl';
import { bodyPoint, elementPoint, sway } from '../motion/sway';
import type { PatternGene } from '../genome/genome';
import type { Palette } from './palette';
import type { N } from '../tsl';

/**
 * Flesh: a wet, translucent material. Two instances (body, coat) share their colours and
 * pattern through uniforms, so a new creature changes values, never shaders: "sp. nov."
 * compiles nothing.
 */
export const look = {
  skin: uniform(new Color()),
  mark: uniform(new Color()),
  tip: uniform(new Color()),
  inner: uniform(new Color()),
  /** (kind index, repeats along the body, contrast, softness). */
  pattern: uniform(new Vector4()),
  /** How far the tip colour reaches down each element. */
  tips: uniform(0.4),
  /** How much light crosses the flesh. */
  translucency: uniform(1),
  wet: uniform(0.4),
};

const PATTERN_INDEX: Record<PatternGene['kind'], number> = { bands: 0, spots: 1, veins: 2, dip: 3 };

export function setLook(palette: Palette, pattern: PatternGene) {
  look.skin.value.copy(palette.skin);
  look.mark.value.copy(palette.mark);
  look.tip.value.copy(palette.tip);
  look.inner.value.copy(palette.inner);
  look.pattern.value.set(PATTERN_INDEX[pattern.kind], pattern.frequency, pattern.contrast, pattern.soft);
  // Accent in small doses: the tip colour never climbs more than a third of an element.
  look.tips.value = Math.min(pattern.tips, 0.34);
}

/** The pattern at (u along the body, angle around it): 0 skin, 1 mark. One gene, shared by body and coat. */
const patternAt = Fn(([u, around]: N[]) => {
  const kind = look.pattern.x, repeats = look.pattern.y, soft = look.pattern.w;
  const turns = u.mul(repeats).mul(Math.PI * 2);
  const bands = smoothstep(soft.negate(), soft, sin(turns));
  const cells = sin(turns).mul(sin(around.mul(repeats.mul(0.5).add(2).floor())));
  const spots = smoothstep(float(0.4).sub(soft.mul(0.35)), float(0.4).add(soft.mul(0.35)), cells);
  const line = abs(sin(turns.mul(0.5).add(sin(around.mul(3)).mul(1.3))));
  const veins = float(1).sub(smoothstep(0.06, soft.mul(0.3).add(0.12), line));
  const dip = smoothstep(float(0.5).sub(soft.mul(0.5)), float(0.5).add(soft.mul(0.5)), u);
  const value = select(kind.lessThan(0.5), bands, select(kind.lessThan(1.5), spots, select(kind.lessThan(2.5), veins, dip)));
  return value.mul(look.pattern.z);
});

/** Slow variation over the creature (about 40 cycles across it): colour and roughness drift a
 * little, so a highlight breaks up instead of running along a perfect surface. */
const drift = (p: N): N => mx_noise_float(p.mul(1.6)).mul(0.65).add(mx_noise_float(p.mul(3.7)).mul(0.35));

/** Skin colour: mixed in a gamma-like space so patterns keep their edge under the lights. */
const skinColour = (mask: N): N => {
  const a = (look.skin as N).pow(vec3(0.45)), b = (look.mark as N).pow(vec3(0.45));
  return mix(a, b, mask).pow(vec3(2.2));
};

function flesh(): FleshMaterial {
  const material = new FleshMaterial();
  // Matte, like silicone or living tissue out of the water: a gloss reads as plastic.
  // The wet gene only adds a thin, soft coat.
  material.clearcoatNode = (look.wet as N).mul(0.12);
  material.clearcoatRoughnessNode = float(0.62);
  material.sheen = 0.08;
  material.sheenRoughness = 0.7;
  return material;
}

/** Material of the body. Geometry attributes: `centre`, `along`, `part` (freedom, thickness). */
export function bodyMaterial(): FleshMaterial {
  const material = flesh();
  const along = attribute('along', 'vec2') as N;
  const part = attribute('part', 'vec2') as N;
  material.positionNode = bodyPoint(positionGeometry, along.x, attribute('centre', 'vec3'), part.x);
  const mottle = mx_noise_float(positionGeometry.mul(9)).mul(0.5).add(0.5);
  const slow = drift(positionGeometry);
  material.colorNode = skinColour(patternAt(along.x, along.y)).mul(mottle.mul(0.12).add(0.9)).mul(slow.mul(0.16).add(1));
  material.roughnessNode = slow.mul(0.18).add(0.62);
  // The body is thick: little light crosses it, and the coat shades it.
  // Its local thickness: light wraps round thin parts of the body further than round the belly.
  material.radiusNode = part.y;
  material.glowNode = (look.translucency as N).mul(0.5);
  // Sky the coat leaves to each point of the skin, worked out at birth.
  const open = attribute('shade', 'float') as N;
  material.aoNode = open.mul(0.85).add(0.15);
  material.colorNode = (material.colorNode as N).mul(open.mul(0.15).add(0.85));
  return material;
}

/**
 * Material of the coat. Instanced attributes: `iRoot`, `iAxis`, `iCentre`, `iParams`, `iAlong`,
 * `iShade`, `iLook` (pattern colour share, tip reach, stiffness, unused). Vertex attribute
 * `form`: (painted shade, cavity depth in inner radii, lip, gradient root to tip).
 */
export function coatMaterial(): FleshMaterial {
  const material = flesh();
  const params = attribute('iParams', 'vec4') as N, along = attribute('iAlong', 'vec2') as N;
  const own = attribute('iLook', 'vec4') as N;
  const form = attribute('form', 'vec4') as N;
  material.positionNode = Fn(() => {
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
    return placed.position;
  })();
  const t = (positionGeometry as N).y;
  const grad = form.w;
  // Each kind of element may lean towards the pattern colour: zones read as different tissue.
  // A tone above 1 is the third colour role: from the mark towards the accent (tip) colour.
  const accent = mix(look.mark as N, look.tip as N, min(own.x.sub(1), 1).max(0));
  const base = select(own.x.greaterThan(1.001), accent, skinColour(max(patternAt(along.x, along.y), own.x)));
  const reach = smoothstep(float(1).sub(look.tips.mul(own.y)), 1, grad.add(params.w.mul(0.15)));
  // Each element a little different, darker where it leaves the body, as in a real coat.
  const vary = params.w.sub(0.5);
  // Sky left at this height, worked out at birth at root, middle and tip.
  const baked = attribute('iShade', 'vec3') as N;
  const open = mix(mix(baked.x, baked.y, smoothstep(0, 0.5, t)), baked.z, smoothstep(0.5, 1, t));
  const rootShade = open.mul(0.15).add(0.85);
  const outside = mix(base, look.tip, reach).mul(vary.mul(0.16).add(1)).mul(drift(attribute('iRoot', 'vec3')).mul(0.14).add(1)).mul(rootShade);
  // Down a bore the flesh turns to its deep colour and darkens (painted shade); the rounded
  // lip of a mouth catches a paler satin edge.
  const deep = (look.inner as N).mul(0.35).add(outside.mul(0.25));
  const inside = mix(deep, outside, form.x);
  material.colorNode = mix(inside, inside.mul(1.12).add(0.025), form.z.mul(0.6));
  material.roughnessNode = vary.mul(0.2).add(0.6).sub(form.z.mul(0.12));
  // Each element's own radius at this height: thin parts let the most light round and through.
  material.radiusNode = (positionGeometry as N).xz.length().mul(params.y);
  material.glowNode = min((look.translucency as N).mul(grad.mul(0.8).add(0.4)), 1);
  // Light reaching down a cavity falls off with its depth in inner radii.
  const cavity = float(1).div(form.y.mul(0.9).add(1));
  material.aoNode = open.mul(0.9).add(0.1).mul(cavity);
  return material;
}

/**
 * Material of frills: a flat strip pleated here. Attributes: `fold` (amplitude, phase, slope of
 * the pleat along, slope of the amplitude across), `ftan` (along the strip), and the body's
 * `centre`, `along` (place, share across), `part`, `shade`. The pleats breathe slowly.
 */
export function frillMaterial(): FleshMaterial {
  const material = flesh();
  material.side = DoubleSide;
  const fold = attribute('fold', 'vec4') as N, T = attribute('ftan', 'vec3') as N, S = attribute('normal', 'vec3') as N;
  const along = attribute('along', 'vec2') as N, part = attribute('part', 'vec2') as N;
  material.positionNode = Fn(() => {
    const phase = fold.y.add(sin(sway.time.mul(0.6).add(fold.y.mul(0.37))).mul(0.25));
    const folded = (positionGeometry as N).add(S.mul(fold.x.mul(sin(phase))));
    const O = cross(S, T);
    normalLocal.assign(normalize(S.sub(T.mul(fold.z.mul(cos(phase)))).sub(O.mul(fold.w.mul(sin(phase))))));
    return bodyPoint(folded, along.x, attribute('centre', 'vec3'), part.x);
  })();
  const slow = drift(positionGeometry);
  const base = skinColour(patternAt(along.x, float(0)).mul(0.6));
  // Paler towards the free edge, where the sheet is thinnest.
  material.colorNode = mix(base, base.mul(1.15).add(0.04), along.y).mul(slow.mul(0.12).add(1));
  material.roughnessNode = slow.mul(0.15).add(0.55);
  material.radiusNode = part.y.mul(float(1).sub(along.y.mul(0.7)));
  material.glowNode = along.y.mul(0.6).add(0.4).mul(look.translucency as N);
  const open = attribute('shade', 'float') as N;
  material.aoNode = open;
  return material;
}
