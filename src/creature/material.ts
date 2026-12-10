import { Color, MeshSSSNodeMaterial, Vector4 } from 'three/webgpu';
import { Fn, abs, attribute, float, mix, mx_noise_float, normalLocal, positionGeometry, select, sin, smoothstep, uniform, vec3 } from 'three/tsl';
import { bodyPoint, elementPoint } from '../motion/sway';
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
  look.tips.value = pattern.tips;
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

function flesh(): MeshSSSNodeMaterial {
  const material = new MeshSSSNodeMaterial();
  // Matte, like silicone or living tissue out of the water: a gloss reads as plastic.
  // The wet gene only adds a thin, soft coat.
  material.clearcoatNode = (look.wet as N).mul(0.2);
  material.clearcoatRoughnessNode = float(0.45);
  material.sheen = 0.08;
  material.sheenRoughness = 0.7;
  // Light crossing the flesh towards the eye (per light, three's translucency lobe).
  material.thicknessDistortionNode = float(0.42);
  material.thicknessAmbientNode = float(0.02);
  material.thicknessPowerNode = float(2.6);
  return material;
}

/** Material of the body. Geometry attributes: `centre`, `along`. */
export function bodyMaterial(): MeshSSSNodeMaterial {
  const material = flesh();
  const along = attribute('along', 'vec2') as N;
  material.positionNode = bodyPoint(positionGeometry, along.x, attribute('centre', 'vec3'));
  const mottle = mx_noise_float(positionGeometry.mul(9)).mul(0.5).add(0.5);
  const slow = drift(positionGeometry);
  material.colorNode = skinColour(patternAt(along.x, along.y)).mul(mottle.mul(0.12).add(0.9)).mul(slow.mul(0.16).add(1));
  material.roughnessNode = slow.mul(0.18).add(0.62);
  // The body is thick: little light crosses it, and the coat shades it.
  material.thicknessColorNode = (look.inner as N).mul(look.translucency).mul(0.25);
  material.thicknessAttenuationNode = float(0.4);
  material.thicknessScaleNode = float(1);
  material.aoNode = float(0.55);
  return material;
}

/** Material of the coat. Instanced attributes: `iRoot`, `iAxis`, `iCentre`, `iParams`, `iAlong`. */
export function coatMaterial(): MeshSSSNodeMaterial {
  const material = flesh();
  const params = attribute('iParams', 'vec4') as N, along = attribute('iAlong', 'vec2') as N;
  material.positionNode = Fn(() => {
    const placed = elementPoint({
      local: positionGeometry,
      localNormal: attribute('normal', 'vec3'),
      root: attribute('iRoot', 'vec3'),
      axis: attribute('iAxis', 'vec3'),
      centre: attribute('iCentre', 'vec3'),
      params,
    });
    normalLocal.assign(placed.normal);
    return placed.position;
  })();
  const t = (positionGeometry as N).y;
  const base = skinColour(patternAt(along.x, along.y));
  const reach = smoothstep(float(1).sub(look.tips), 1, t.add(params.w.mul(0.15)));
  // Each element a little different, darker where it leaves the body, as in a real coat.
  const own = params.w.sub(0.5);
  const rootShade = smoothstep(-0.05, 0.45, t).mul(0.25).add(0.75);
  material.colorNode = mix(base, look.tip, reach).mul(own.mul(0.16).add(1)).mul(drift(attribute('iRoot', 'vec3')).mul(0.14).add(1)).mul(rootShade);
  material.roughnessNode = own.mul(0.2).add(0.6);
  // Thin parts glow: the tips most, where an element is only skin.
  material.thicknessColorNode = mix(look.inner as N, look.tip as N, reach.mul(0.6)).mul(look.translucency).mul(t.mul(0.6).add(0.5));
  material.thicknessAttenuationNode = float(0.5);
  material.thicknessScaleNode = float(1.1);
  // Roots stand in each other's shade.
  material.aoNode = smoothstep(-0.15, 0.55, t).mul(0.75).add(0.25);
  return material;
}
