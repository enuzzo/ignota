import { Color, DoubleSide, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  abs, attribute, cos, max, exp, float, hash, instanceIndex, length, mix, modelWorldMatrix, modelWorldMatrixInverse, mx_fractal_noise_float, mx_noise_float, mx_worley_noise_float,
  mx_noise_vec3, normalGeometry, normalLocal, vertexStage, normalize, positionGeometry, positionLocal, sin, transformNormalToView, positionWorld, saturate, smoothstep, uniform, userData, uv, vec3, vec4,
} from 'three/tsl';
import { FleshMaterial } from '../creature/flesh';
import { flora } from '../flora/materials';
import { pressed, shelter } from './shelter';
import type { N } from '../tsl';

/**
 * Materials of the ground cover (owner, 2026-12-11: "the soil still looks cheap and CG"): moss
 * shoots, stones and grit, leaf litter and twigs, the crumbled soil round a stem, and the soft
 * contact shadow under every stone. One set for every land scene; a scene picks a look (cool
 * forest moss or dry desert) by changing uniforms, never shaders.
 *
 * Colours follow a macro photograph of a forest floor: the moss is a cool, slightly blue green
 * (never olive or brown), its tips paler and lit through, its feet nearly black where no light
 * reaches; the light a glowing plant pours on it is that light times the moss's own green, so a
 * blue lantern turns the moss teal, never orange.
 */

export type SoilLook = 'moss' | 'desert';

export const soil = {
  /** Moss colours for the floor's bed only (the shoots take the garden's flora.moss and flora.moss2). */
  moss: uniform(new Color()),
  tip: uniform(new Color()),
  dry: uniform(new Color()),
  /** Humus and peat between the cushions, and the crumbled soil round a stem. */
  peat: uniform(new Color()),
  /** Stones: three mineral tones a stone draws from, and lichen on the moss floor (0 none). */
  stoneA: uniform(new Color()),
  stoneB: uniform(new Color()),
  stoneC: uniform(new Color()),
  /** Silt settled on the stones' upper faces (desert 1, moss 0). */
  dust: uniform(0),
  lichen: uniform(0),
  /** Leaf litter and twigs. */
  litter: uniform(new Color()),
  /** Share of the floor that is wet (darker, glossier), 0..1. */
  wet: uniform(0.4),
};

export interface SoilColours { moss: string; tip: string; dry: string; peat: string; stones: [string, string, string]; lichen: number; litter: string; wet: number; dust?: number }
const LOOKS: Record<SoilLook, SoilColours> = {
  // Cool forest moss (hue about 150 to 165): deep green, teal-leaning tips, a little yellow in the drier cushions.
  moss: { moss: '#17483a', tip: '#58a884', dry: '#4f7a3e', peat: '#120f0b', stones: ['#5e6668', '#8a8378', '#34464b'], lichen: 1, litter: '#5a3a22', wet: 0.45 },
  // Dry desert: neutral brown silt and paler dust (the dusk light brings the warmth, not the
  // ground), stones ferrous red, pale quartz and a cool dark rock.
  desert: { moss: '#7a6a4a', tip: '#aa8a6c', dry: '#8a6c55', peat: '#5e4a3c', stones: ['#7a5444', '#a39581', '#4d504e'], dust: 1, lichen: 0, litter: '#9a8466', wet: 0 },
};

/** Dresses the floor; a subject may bring some colours of its own (`own`). */
export function setSoilLook(look: SoilLook, own?: Partial<SoilColours>) {
  const l = { ...LOOKS[look], ...own };
  soil.moss.value.set(l.moss);
  soil.tip.value.set(l.tip);
  soil.dry.value.set(l.dry);
  soil.peat.value.set(l.peat);
  soil.stoneA.value.set(l.stones[0]);
  soil.stoneB.value.set(l.stones[1]);
  soil.stoneC.value.set(l.stones[2]);
  soil.lichen.value = l.lichen;
  soil.litter.value.set(l.litter);
  soil.wet.value = l.wet;
  soil.dust.value = l.dust ?? 0;
}
setSoilLook('moss');

/** Where a fragment stands in its group's own space, instance transform included. */
const localPos = (): N => (modelWorldMatrixInverse as N).mul((vec4 as N)(positionWorld, 1)).xyz;
/** A per-instance number, 0..1. */
const pick = (salt: number): N => hash(float(instanceIndex).mul(salt).add(0.37));
/** Wet patches of the floor: 1 wet, 0 dry, slow and irregular. */
const wetAt = (p: N): N => smoothstep(0.55, 0.75, (mx_fractal_noise_float as N)(vec3(p.xz.mul(2.3), 4.2), 3).mul(0.5).add(0.5).add(soil.wet.mul(0.5).sub(0.25)));
/**
 * A moss colour pulled from yellow-olive towards emerald (owner, 2026-12-11, on the tuft: "more
 * emerald green, less yellow", like the specimen). Teal and blue-green mosses pass unchanged.
 */
export const emerald = (c: N): N => {
  const yellow = saturate(c.x.sub(c.z).div(max(c.y, 0.001)).mul(1.6));
  return mix(c, vec3(c.x.mul(0.62), c.y.mul(0.92), c.z.add(c.y.mul(0.17))), yellow.mul(0.55));
};

/**
 * A warmer moss: the same green turned to gold-olive, as moss in drier light (the tuft's first
 * soils round, which the owner found too orange alone and too uniform once all emerald).
 */
const amber = (c: N): N => {
  // Only a true green warms: teal and blue-green mosses (the lantern's night floor) stay cool.
  const green = saturate(c.y.sub(c.z).div(max(c.y, 0.001)).sub(0.27).mul(5));
  return mix(c, vec3(c.y.mul(0.66).add(c.x.mul(0.25)), c.y.mul(0.8), c.z.mul(0.6)), green.mul(0.7));
};
/**
 * Where the moss is emerald (1) and where it is gold-olive (0): broad zones with soft gradients
 * between them, a third of the floor warm (owner, 2026-12-11, round 2: "mix the two, in zones
 * and gradients"). Read in world space, so carpet and bed agree.
 */
export const mossZone = (dither: N = float(0), perVertex = false): N => {
  const xz = (positionWorld as N).xz;
  const zone = smoothstep(0.32, 0.62, (mx_fractal_noise_float as N)(vec3(xz.mul(1.6), 7.7), 3).mul(0.5).add(0.5).add(dither));
  // Far off the zones settle to one mostly-emerald tone (foreshortened, they drew stripes).
  const z = mix(float(0.7), zone, smoothstep(2.4, 0.9, xz.length()));
  // Shoots are a few pixels wide: their zone is read once per vertex, not per pixel (the fractal
  // noise on every moss fragment halved the WebGL fallback's frame rate).
  return perVertex ? (vertexStage as N)(z) : z;
};
/** A moss colour in its zone: emerald, gold-olive, or between. */
export const zoned = (c: N, dither?: N, perVertex = false, zone?: N): N => {
  const t = mix(amber(c), emerald(c), zone ?? mossZone(dither, perVertex)) as N;
  // Under a strong sun the print pushes a pure green to neon: living moss keeps some grey.
  return mix(t, vec3(t.y.mul(0.84), t.y.mul(0.84), t.y.mul(0.62)), 0.3);
};

/**
 * Light a glowing plant pours on the floor: mostly its heart's colour (owner, 2026-12-11: the
 * lantern was better "more lit", with its orange on the moss, which also keeps the pale leaves apart).
 */
const poolLight = (): N => {
  const c = mix(flora.rim as N, flora.heart as N, 0.95) as N;
  // Saturated: a pale heart pours a coloured light, never a white one.
  const grey = c.dot(vec3(0.3, 0.55, 0.15));
  return max(mix(vec3(grey), c, 1.7), 0);
};
/** The glow pooled round the subject's foot, which stands at the world's origin. */
const poolAt = (_p: N): N => exp(length((positionWorld as N).xz).div((flora.poolReach as N).mul(1.1)).pow(2).negate()).mul(flora.pool);

function shootMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const h = saturate((positionGeometry as N).y);
  const p = localPos();
  // Cushions differ a little: a slow patchiness of drier, yellower moss, and each shoot its own shade.
  const dry = smoothstep(0.1, 0.7, (mx_noise_float as N)(p.mul(2.7)));
  // The garden (or the animals' moss) names its two mosses in flora.moss and flora.moss2; tips are paler.
  // Each shoot draws its own threshold: where zones meet, gold and emerald shoots mix one by one.
  const shootTone = (salt: number): N => hash((attribute('shootRank', 'float') as N).mul(salt).add(.37));
  const dither = shootTone(5.3).sub(0.5).mul(0.3);
  const zone = mossZone(dither, true);
  const moss = zoned(flora.moss as N, dither, true, zone), moss2 = zoned(flora.moss2 as N, dither, true, zone);
  // Pressed by what walks on it, a shoot goes down and splays its own way; it gets up slowly.
  const down = pressed((modelWorldMatrix as N).mul((vec4 as N)(positionLocal, 1)).xyz).mul(h).mul(flora.mat), way = shootTone(3.1).mul(6.283);
  m.positionNode = (positionLocal as N).add((vec3 as N)(cos(way).mul(down).mul(0.55), down.mul(-0.62).sub(userData('sunk', 'float') as N), sin(way).mul(down).mul(0.55)));
  const body = mix(moss, moss2, dry.mul(0.6)).mul(shootTone(1.9).mul(0.35).add(0.7));
  // Tips paler and a touch yellower than the body, as new growth is.
  const tip = mix(moss.mul(1.3), moss2.mul(1.15), dry.mul(0.4)).add(vec3(0.008, 0.01, 0.002));
  // Dark at the foot (no light gets down into the carpet), green along the stem, pale lit tips.
  const along = mix((soil.peat as N).mul(1.4), body, smoothstep(0.0, 0.45, h));
  const colour = mix(along, tip, smoothstep(0.55, 1, h).mul(0.8));
  const wet = wetAt(p);
  m.colorNode = colour.mul(float(1).sub(wet.mul(0.3)));
  m.roughnessNode = mix(float(0.75), float(0.35), wet);
  m.sheen = 0.3;
  m.sheenRoughness = 0.5;
  (m as unknown as { sheenNode: N }).sheenNode = tip.mul(0.6);
  // Thin leaflets: light comes through them, the more the nearer the tip.
  m.radiusNode = float(0.002);
  m.glowNode = h.mul(1.2).add(0.2);
  m.sheetNode = h.mul(0.8);
  // Little sky gets down between the shoots, less still under the subject.
  m.aoNode = (vertexStage as N)(shelter(positionWorld)).mul(h.mul(0.75).add(0.25));
  const pool = poolAt(p).mul(h.mul(h).mul(0.9).add(0.1));
  // Light falls on the moss and comes back in the moss's own colour, part tinted by the heart:
  // the pool warms the green, it does not paint it the heart's colour (a pink patch under the
  // tuft read as wrong). Compressed so a strong pool saturates instead of burning to white.
  const lit = mix(colour.mul(1.5), vec3(0.22), 0.3);
  m.emissiveNode = poolLight().mul(lit).mul(float(1).sub(exp(pool.mul(-0.7))).mul(0.7)).add(tip.mul(pool.mul(0.08)));
  return m;
}

/** Stones; `desert` adds the mineral skins, silt and the pitted normal (the moss floor's stones go without). */
function stoneMaterial(desert: boolean): FleshMaterial {
  const m = new FleshMaterial();
  const g = positionGeometry as N;
  const k = pick(4.7);
  // Each stone its mineral: mostly the first tone, some the second, a few the dark third.
  const base = mix(mix(soil.stoneA as N, soil.stoneB as N, smoothstep(0.62, 0.66, k)), soil.stoneC as N, smoothstep(0.8, 0.84, k));
  // Grain of the rock: specks and a slow mottling, darker veins.
  const speck = smoothstep(0.25, 0.05, (mx_worley_noise_float as N)(g.mul(14).add(k.mul(9))));
  const mottle = (mx_fractal_noise_float as N)(g.mul(3.2).add(k.mul(5)), 3);
  const vein = smoothstep(0.03, 0, abs((mx_noise_float as N)(g.mul(2.1).add(k.mul(3)))));
  let colour: N = base.mul(mottle.mul(0.3).add(1)).mul(float(1).sub(vein.mul(0.35))).add(speck.mul(0.06));
  // Each mineral its own skin (Codex specimen study, 2026-12-11): the dark rock is vesicular
  // basalt, pocked with round holes; the pale is granular quartzite, a salt of light and dark
  // crystals; the rust is a blotched sandstone.
  const dark = smoothstep(0.8, 0.84, k), pale = smoothstep(0.62, 0.66, k).mul(float(1).sub(dark));
  const holes: N = desert ? smoothstep(0.16, 0.08, (mx_worley_noise_float as N)(g.mul(7).add(k.mul(21)))).mul(dark) : float(0);
  if (desert) {
    const crystals = (mx_noise_float as N)(g.mul(40).add(k.mul(3))).mul(pale);
    const blotch = smoothstep(0.1, 0.6, (mx_fractal_noise_float as N)(g.mul(4.5).add(k.mul(29)), 2)).mul(float(1).sub(dark).sub(pale));
    colour = colour.mul(float(1).sub(holes.mul(0.65))).mul(crystals.mul(0.35).add(1)).mul(float(1).sub(blotch.mul(0.3)));
  }
  // Lichen on the upper face of forest stones: pale grey-green crusts in rosettes.
  const top = saturate((normalGeometry as N).y);
  const lichen = smoothstep(0.55, 0.7, (mx_fractal_noise_float as N)(g.mul(5).add(k.mul(11)), 2).mul(0.5).add(0.5)).mul(top).mul(soil.lichen).mul(smoothstep(0.35, 0.4, k));
  colour = mix(colour, vec3(0.42, 0.47, 0.36), lichen.mul(0.75));
  // Desert: silt settled on the upper faces and in the pits, so each stone belongs to its floor.
  const dusted: N = desert ? smoothstep(0.2, 0.75, top.add((mx_fractal_noise_float as N)(g.mul(6).add(k.mul(13)), 2).mul(0.6))).mul(soil.dust) : float(0);
  colour = mix(colour, (soil.dry as N).mul(1.05), dusted.mul(0.32));
  // The buried foot of the stone is dark and damp: the soil's contact, seen on the stone.
  const buried = smoothstep(-0.15, -0.55, g.y);
  const wet = wetAt(localPos()).mul(smoothstep(0.6, 0.62, pick(2.3)).mul(0.6).add(0.4));
  m.colorNode = colour.mul(float(1).sub(buried.mul(0.6))).mul(float(1).sub(wet.mul(0.35)));
  // Dull rock; the pale stones are quartz, glassier.
  const quartz = smoothstep(0.62, 0.66, k).mul(smoothstep(0.84, 0.8, k));
  // Dry rock has almost no sheen (F0 near 0.02): a bright lobe read as glazed ceramic.
  m.specularIntensity = 0.5;
  m.roughnessNode = mix(mix(float(0.9), float(0.65), quartz), float(0.22), wet).add(lichen.mul(0.1)).add(dusted.mul(0.1));
  // A pitted, grained skin: the normal stirred by a fine noise (a smooth stone read as plastic).
  if (desert) {
    const pits = (mx_noise_vec3 as N)(g.mul(12).add(k.mul(17))).mul(0.5).add((normalLocal as N).mul(holes.mul(-0.6)));
    m.normalNode = (transformNormalToView as N)(normalize((normalLocal as N).add(pits)));
  }
  m.clearcoatNode = wet.mul(0.6);
  m.clearcoatRoughness = 0.18;
  // Rock is opaque: only quartz lets a little light in (more read as wax).
  m.radiusNode = mix(float(0.003), float(0.012), quartz);
  m.glowNode = quartz.mul(0.15);
  m.aoNode = shelter(positionWorld);
  m.emissiveNode = poolLight().mul(colour).mul(poolAt(localPos()).mul(0.12));
  return m;
}

/** Leaf litter and twigs: dull brown, veins, a few blackened. */
function litterMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const k = pick(7.7);
  const v = uv() as N;
  const vein = smoothstep(0.04, 0, abs(v.x.sub(0.5))).mul(0.25);
  const rot = (mx_fractal_noise_float as N)(vec3(v.mul(6), k.mul(13)), 2).mul(0.25);
  const base = (soil.litter as N).mul(k.mul(0.7).add(0.55)).mul(float(1).add(rot).add(vein));
  m.colorNode = mix(base, (soil.peat as N).mul(0.8), smoothstep(0.85, 0.9, k));
  m.roughness = 0.8;
  m.radiusNode = float(0.004);
  m.glowNode = float(0.8);
  m.sheetNode = float(0.45);
  m.aoNode = shelter(positionWorld);
  m.emissiveNode = poolLight().mul(base).mul(poolAt(localPos()).mul(0.3));
  return m;
}

/**
 * Clods of dry crust: the silt's own colour, paler on the crown the sun bleached, darker and
 * finer-grained underneath where they broke from the floor, with crumbs and a few grains on them.
 */
function crustMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const g = positionGeometry as N;
  const top = smoothstep(-0.45, 0.45, g.y);
  const grain = (mx_fractal_noise_float as N)(g.mul(22).add(pick(3.1).mul(7)), 2).mul(0.16);
  const crumbs = smoothstep(0.18, 0.04, (mx_worley_noise_float as N)(g.mul(9).add(pick(5.2).mul(5))));
  const sand = mix(soil.dry as N, soil.tip as N, top.mul(0.7).add(pick(3.3).mul(0.3)));
  let colour: N = mix((soil.peat as N).mul(0.95), sand, top.mul(0.8).add(0.2)).mul(grain.add(1)).mul(float(1).sub(crumbs.mul(0.12)));
  // A fifth less saturated, as the floor round it.
  colour = mix(vec3(colour.dot(vec3(0.3, 0.55, 0.15))), colour, 0.8);
  const pits = (mx_noise_vec3 as N)(g.mul(15).add(pick(2.2).mul(11))).mul(.45);
  m.normalNode = (transformNormalToView as N)(normalize((normalLocal as N).add(pits)));
  m.colorNode = colour.mul(crumbs.mul(-.25).add(.97));
  m.roughness = 0.95;
  m.radiusNode = float(0.006);
  m.glowNode = float(0.1);
  return m;
}

/** Soil pushed up round a stem: crumbs of humus, darker and damper than the moss. */
function crumbMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const g = positionGeometry as N;
  const crumbs = (mx_worley_noise_float as N)(g.mul(220));
  const lump = smoothstep(0.5, 0.1, crumbs);
  const fleck = smoothstep(0.92, 0.97, (mx_noise_float as N)(g.mul(90)).mul(0.5).add(0.5));
  const colour = (soil.peat as N).mul(lump.mul(0.8).add(0.7)).add((soil.stoneB as N).mul(fleck.mul(0.4)));
  m.colorNode = colour;
  m.roughnessNode = mix(float(0.95), float(0.55), smoothstep(0.3, 0.1, crumbs).mul(soil.wet));
  m.radiusNode = float(0.01);
  m.glowNode = float(0.2);
  m.aoNode = shelter(positionWorld);
  m.emissiveNode = poolLight().mul(colour).mul(poolAt(localPos()).mul(0.2));
  return m;
}

/**
 * The shade a stone keeps off the floor round its foot: a dark soft disc laid flat under it,
 * darkest at the middle. Multiplies what lies beneath; writes no depth.
 */
function contactMaterial(): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  m.transparent = true;
  m.depthWrite = false;
  const r = length((uv() as N).sub(0.5)).mul(2);
  const a = exp(r.mul(r).mul(-4.5)).mul(smoothstep(1, 0.8, r)).mul(0.75);
  m.colorNode = vec3(0.01, 0.008, 0.006);
  m.opacityNode = a;
  return m;
}

function make() {
  return { shoot: shootMaterial(), stone: stoneMaterial(false), stoneDesert: stoneMaterial(true), litter: litterMaterial(), crumb: crumbMaterial(), crust: crustMaterial(), contact: contactMaterial() };
}
let shared: ReturnType<typeof make> | null = null;
export const soilMaterials = () => (shared ??= make());
