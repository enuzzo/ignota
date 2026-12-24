import { Color, Vector2, DoubleSide, MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  Fn, If, abs, fwidth, attribute, mx_noise_vec3, normalLocal, normalize, transformNormalToView, dot, exp, float, floor, fract, frontFacing, hash, instanceIndex, length, mix, mx_noise_float, mx_worley_noise_float, normalView, pow,
  modelWorldMatrixInverse, positionGeometry, positionLocal, positionViewDirection, positionWorld, saturate, select, sin, smoothstep, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { FleshMaterial } from '../creature/flesh';
import { micro, relief, hollow, pool } from '../creature/micro';
import type { N } from '../tsl';
import { shared } from '../creature/wardrobe';

/** Where a fragment stands in the garden's own space, instance transform included. */
const gardenPos = (): N => (modelWorldMatrixInverse as N).mul((vec4 as N)(positionWorld, 1)).xyz;
/** The plants' glow pooled round their feet: 1 at the hero's root, fading over flora.poolReach. */
const poolAt = (p: N): N => exp(length(p.xz).div(flora.poolReach).pow(2).negate()).mul(flora.pool);

/**
 * Materials of the alien flora. One instance of each, shared by every garden: a new garden
 * changes uniforms, never shaders, so nothing compiles on "sp. nov.".
 *
 * Glow is emissive and unclamped: hearts, speckles, fringe tips and beads reach several times
 * white, so out of focus they open into discs (the depth of field spreads their energy, the
 * tone map comes after it).
 */
export const flora = shared({
  /** Seconds since the garden was born. */
  time: uniform(0),
  /** Breathing of the glow, 0..1 (follows the petals' slow opening). */
  breath: uniform(0.5),
  /** Petal or sheet body colour. */
  gel: uniform(new Color()),
  /** Colour of the glowing heart, and how strong. */
  heart: uniform(new Color()),
  heartPower: uniform(4),
  /** Speckles on petals: colour, power and how many (share of cells lit). */
  speck: uniform(new Color()),
  speckPower: uniform(6),
  speckShare: uniform(0.35),
  /** Cold rim light along thin edges. */
  rim: uniform(new Color()),
  rimPower: uniform(1),
  /** Wax (stalks, pitchers, outer jaw) and the flush towards a throat or an inside. */
  wax: uniform(new Color()),
  flush: uniform(new Color()),
  /** Inside of mouths: colour and glow. */
  maw: uniform(new Color()),
  mawPower: uniform(1.5),
  /** Leaves. */
  leaf: uniform(new Color()),
  /** Teeth and stamen heads. */
  horn: uniform(new Color()),
  /** Beads and fringe tips: two colours drawn per instance, and power. */
  beadA: uniform(new Color()),
  beadB: uniform(new Color()),
  beadPower: uniform(6),
  /** Ground: soil, moss or sand, and the colour it fades to far away. */
  soil: uniform(new Color()),
  moss: uniform(new Color()),
  far: uniform(new Color()),
  /** Radius of the lit ground (beyond it the ground melts into the backdrop colour). */
  groundReach: uniform(4),
  /** Powdery bloom on succulent leaves, 0 none to 1 chalky. */
  leafBloom: uniform(0),
  /** Frost of tiny beads on gel petals, 0 none to 1 dense. */
  frost: uniform(0.6),
  /** Light the gel gives off on its own (the petal glowing through its thickness). */
  gelGlow: uniform(0),
  /** A second moss (older, redder cushions) mixed in patches with the first. */
  moss2: uniform(new Color()),
  /** Stones and grit, and the spore stalks of the moss. */
  stone: uniform(new Color()),
  seta: uniform(new Color()),
  /** Glow the plants pour on the ground round their foot: strength and reach (garden units). */
  pool: uniform(0),
  poolReach: uniform(0.4),
  /** Height of the moss mat, world units: how far a shoot goes down under a foot. */
  mat: uniform(0.05),
  /** Glassiness of stalks: their core darkens and their edges carry the light. */
  glass: uniform(0),
  /** Light gathered at the far end of a gel blade (a tuft's strap tips), in the rim colour. */
  tipGlow: uniform(0),
  /** Night foliage catching the blooms' glow: margins and veins lit in the rim colour. */
  leafGlow: uniform(0),
  /** Tuft calyces: the colour of young heads (warm) and of mature ones (pale blue), and how many calyces a head has. */
  young: uniform(new Color()),
  mature: uniform(new Color()),
  calyxPer: uniform(1),
  /** The glowing bead band at the top of a stalk (1), or a plain stalk under a head (0). */
  stalkTip: uniform(1),
  /** Wax shapes darken to the maw colour at their far end (a throat), 0 to 1. */
  throat: uniform(0),
  /** Wax turned wet and glossy (the trumpet anemone), 0 to 1: less bloom, a clear coat, more light through. */
  gloss: uniform(0),
  /** Stalks light up towards their top in the heart's colour (the tuft's calyx), 0 to 1. */
  stalkHeart: uniform(0),
  /** Turn of the photographed flesh colours round the grey axis (cosine, sine): one plant's livery. */
  turn: uniform(new Vector2(1, 0)),
  /** Heads before this index are mature (blue); the rest young (warm), the garden sorts them so. */
  matureHeads: uniform(1),
});

/** Upper face of a slab (shapes.ts): 1 on the side the cup opens to, 0 underneath. */
const faceUp = (): N => attribute('face', 'float') as N;

/** A small per-instance shift so no two petals or leaves of a garden are the same tone. */
const tone = (salt: number): N => hash(float(instanceIndex).mul(salt).add(0.37)).sub(0.5);

/** Fresnel-like edge weight: 1 where the surface turns away from the eye. */
const edgeOn = (): N => pow(float(1).sub(abs(dot(normalView, positionViewDirection))), 2.5);

/**
 * The same pixel-filtered ridges, pits and granules as animal skin, scaled
 * for plant cells. Moving leaves use rest coordinates. The rigid stigma
 * uses one field across the crown and its many instanced papillae.
 */
function plantRelief(p: N, amount: number): N {
  // Derivatives must be evaluated before branching. At full framing the
  // result used to be computed and then multiplied by zero.
  const px = length(fwidth(p));
  return Fn(() => {
    const r = vec4(0).toVar() as N;
    If(micro.close.greaterThan(0), () => {
      r.assign(relief(p, px, float(amount)).mul(micro.close));
    });
    return r;
  })();
}

function cuticle(m: FleshMaterial, scale: number, strength: number, fixed = false) {
  const p = (fixed ? gardenPos() : positionGeometry as N).mul(scale);
  const r = plantRelief(p, .82);
  const n = normalize(normalLocal) as N;
  const slope = r.yzw.sub(n.mul(dot(n, r.yzw)));
  const bent = normalize(n.sub(slope.mul(strength)));
  const view = (transformNormalToView as N)(bent);
  m.normalNode = m.side === DoubleSide ? select(frontFacing, view, view.negate()) : view;
  m.clearcoatNormalNode = m.normalNode;
  const variation = r.x.mul(strength);
  m.colorNode = pool((m.colorNode as N).mul(variation.mul(.34).add(1)), hollow(r.x));
  m.roughnessNode = (m.roughnessNode ?? float(m.roughness) as N).sub(variation.mul(.13)).clamp(.09, .94);
}

function gelMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const v = (uv() as N).y, x = (uv() as N).x.mul(2).sub(1);
  const g = positionGeometry as N;
  // Fine radial veins the gel is thinner between, fading towards the margin.
  const veins = smoothstep(0.55, 1, sin(x.mul(Math.PI * 7).add(mx_noise_float(g.mul(6)).mul(1.4))).abs()).mul(float(1).sub(abs(x))).mul(0.12);
  // Frost: a crust of tiny beads that catch light (glitter) and lift the colour where they sit.
  const cell = mx_worley_noise_float(g.mul(150).add(float(instanceIndex).mul(3.1)));
  const bead = smoothstep(0.32, 0.12, cell).mul(flora.frost);
  // Thinner towards the margin: deeper, more saturated colour near the root, paler gel outwards.
  const body = mix((flora.gel as N).mul(0.72), (flora.gel as N).mul(1.12), smoothstep(0.05, 0.9, v));
  const shade = float(1).add(tone(7.3).mul(0.18)).sub(veins);
  m.colorNode = mix(body.mul(shade), vec3(0.85, 0.9, 1).mul(0.6), bead.mul(0.35));
  m.roughnessNode = mix(float(0.42), float(0.12), bead);
  m.clearcoat = 1;
  // The wet film thins in patches: its highlight breaks instead of running like glass.
  m.clearcoatRoughnessNode = mix(float(0.18), float(0.12).add(smoothstep(-0.3, 0.6, mx_noise_float(g.mul(9))).mul(0.22)), micro.on);
  m.radiusNode = float(0.006);
  m.glowNode = float(1.8);
  // The heart lights the petal from its root, fading outwards, stronger along the veins' gaps.
  const heart = exp(v.mul(-5.5)).mul(flora.heartPower).mul((flora.breath as N).mul(0.35).add(0.75)).mul(float(1).add(veins.mul(-2)));
  const spCell = vec2(x.mul(18), v.mul(32));
  const id = floor(spCell);
  const h = hash(id.x.add(id.y.mul(37)).add(float(instanceIndex).mul(113)));
  // One spore per cell at most, thrown anywhere inside it and sized by its own draw.
  const h2 = hash(id.x.mul(17.3).add(id.y.mul(5.1)).add(float(instanceIndex).mul(29)));
  const jitter = vec2(h.sub(0.5), h2.sub(0.5)).mul(0.55);
  const size = h2.mul(0.15).add(0.07);
  const r = length(fract(spCell).sub(0.5).sub(jitter));
  // A spore is a bead: a crisp disc, a bright core, a darker ring just inside its edge (sharp at f/8).
  const dotShape = smoothstep(size, size.mul(0.82), r).mul(smoothstep(size.mul(0.45), size.mul(0.1), r).mul(0.9).add(0.45));
  // Spores crowd towards the heart and thin out towards the margin.
  const share = (flora.speckShare as N).mul(float(1.35).sub(v.mul(0.8)));
  const spores = dotShape.mul(select(h.lessThan(share), float(1), float(0))).mul(h2.mul(0.7).add(0.3));
  // Light leaks at the rim, where the gel rounds over: brightest in a thin band at the margin.
  const rim = edgeOn().mul(0.7).add(smoothstep(0.82, 1, abs(x)).mul(0.5).add(smoothstep(0.85, 1, v).mul(0.3))).mul(flora.rimPower);
  const glitter = bead.mul(edgeOn().mul(0.6).add(0.08)).mul(flora.rimPower);
  m.emissiveNode = (vec3 as N)(flora.heart).mul(heart)
    .add((vec3 as N)(flora.gel).mul((flora.gelGlow as N).mul(smoothstep(0.1, 1, v).mul(0.6).add(0.4)).mul(shade)))
    .add((vec3 as N)(flora.speck).mul(spores.mul(flora.speckPower)))
    .add((vec3 as N)(flora.rim).mul(rim.add(glitter).add(smoothstep(0.62, 1, v).mul(flora.tipGlow))));
  cuticle(m, 2.5, .42);
  return m;
}

function waxMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const v = (uv() as N).y;
  const ribs = sin((uv() as N).x.mul(Math.PI * 2 * 14)).mul(0.5).add(0.5).mul(0.4);
  // Paler on the ribs, flushed towards the far end of the shape (the throat, the tip).
  // Glossy wax (the anemone) flushes earlier and harder, ivory only at the foot, and its pink
  // gathers in stripes along the ribs as on the specimen.
  const flushAt = mix(smoothstep(0.45, 1, v).mul(0.7), smoothstep(0.05, 0.8, v).mul(0.9).add(ribs.mul(0.4)).min(1), flora.gloss);
  const base = mix(flora.wax as N, flora.flush as N, flushAt);
  const deep = mix(base, (flora.maw as N).mul(0.7), smoothstep(0.7, 0.92, v).mul(flora.throat));
  // Bloom: a dusting of wax, paler and drier in patches, rubbed off along the rib crests.
  const bloom = smoothstep(-0.2, 0.5, mx_noise_float((positionGeometry as N).mul(60))).mul(float(1).sub(ribs.mul(0.6))).mul(micro.on);
  m.colorNode = mix(deep.mul(ribs.mul(0.12).add(0.9)).mul(float(1).add(tone(3.3).mul(0.1))), deep.mul(1.1).add(0.035), bloom.mul(0.45).mul(float(1).sub(flora.gloss)));
  m.roughnessNode = mix(float(0.5).add(bloom.mul(0.25)), float(0.2), flora.gloss);
  m.clearcoat = 1;
  m.clearcoatNode = flora.gloss as N;
  m.clearcoatRoughnessNode = mix(float(0.14), float(0.03), flora.gloss);
  m.sheen = 0.6;
  m.sheenRoughness = 0.5;
  m.radiusNode = float(0.02);
  m.glowNode = mix(float(1.2), float(2.6), flora.gloss);
  // Inner faces of an open shape (the throat seen from inside) glow a little.
  const inside = select(frontFacing, float(0), float(1));
  m.emissiveNode = (vec3 as N)(flora.maw).mul(inside.mul(smoothstep(0.2, 0.9, v)).mul(flora.mawPower).mul(0.4))
    .add((vec3 as N)(flora.rim).mul(edgeOn().mul(flora.rimPower).mul(0.4)));
  cuticle(m, 2, .5);
  return m;
}

/** Jaw lobes: veined meat outside, wet glowing flesh inside. */
function meatMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const p = (positionLocal as N).mul(14);
  // A net of raised veins: the ridges of a noise field.
  const n = mx_noise_float(p);
  // Thin, branching and low in contrast: a raised net seen through the skin, not drawn lines.
  const veins = smoothstep(0.045, 0.0, abs(n)).mul(0.6).add(smoothstep(0.03, 0.0, abs(mx_noise_float(p.mul(2.6)))).mul(0.35));
  // The hollow of a lobe faces the other lobe: the slab's upper face.
  const inside = faceUp();
  const v = (uv() as N).y;
  const outer = mix(flora.wax as N, flora.flush as N, saturate(veins).mul(0.12)).mul(mx_noise_float(p.mul(0.7)).mul(0.12).add(0.95));
  // Inside: wet glands in a fine pebbling, a deeper colour towards the hinge.
  const glands = smoothstep(0.3, 0.05, mx_worley_noise_float((positionGeometry as N).mul(90)));
  // Wet flesh coloured by the glow deep in it, not painted in the glow's colour.
  const flesh = mix(flora.flush as N, flora.maw as N, 0.35);
  const wet = mix(flesh.mul(0.6), flesh.mul(1.1), smoothstep(0, 0.8, v)).mul(glands.mul(0.3).add(0.8));
  m.colorNode = mix(outer.mul(float(1).add(tone(5.1).mul(0.15))), wet, inside.mul(0.9));
  m.roughnessNode = mix(float(0.62), float(0.28).add(glands.mul(0.12)), inside);
  m.clearcoat = 0.15;
  m.clearcoatRoughness = 0.3;
  m.radiusNode = float(0.015);
  m.glowNode = float(1.5);
  const throat = smoothstep(1, 0.1, v).mul(glands.mul(0.5).add(0.6));
  m.emissiveNode = (vec3 as N)(flora.maw).mul(inside.mul(throat.mul(throat)).mul(flora.mawPower).mul(0.45).mul((flora.breath as N).mul(0.4).add(0.7)))
    .add((vec3 as N)(flora.flush).mul(veins.mul(0.25).mul(flora.mawPower).mul(0.3)));
  return m;
}

function hornMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const v = (uv() as N).y;
  m.colorNode = mix((flora.horn as N).mul(0.7), flora.horn as N, v);
  m.roughnessNode = float(0.3);
  m.clearcoat = 0.8;
  m.radiusNode = float(0.006);
  m.glowNode = float(2);
  m.emissiveNode = (vec3 as N)(flora.horn).mul(smoothstep(0.5, 1, v).mul(0.25).mul(flora.mawPower));
  return m;
}

/** `shade` darkens a second set of leaves, so neighbours alternate lighter and darker. */
function leafMaterial(shade = 1): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const x = (uv() as N).x.mul(2).sub(1), v = (uv() as N).y;
  const midrib = smoothstep(0.08, 0.0, abs(x));
  // Side veins leaving the midrib towards the tip, paler and a little raised in tone, and the
  // lamina between them mottled at small scale (cells, stomata, light through thinner patches).
  const side = smoothstep(0.86, 0.97, sin(v.mul(26).sub(abs(x).mul(9)).mul(Math.PI))).mul(smoothstep(0.04, 0.12, abs(x))).mul(smoothstep(1, 0.75, abs(x)));
  const mottle = mx_noise_float((positionGeometry as N).mul(45)).mul(0.5).add(0.5);
  const fine = (micro.on as N).mul(side.mul(0.16).add(mottle.sub(0.5).mul(0.12)));
  const green = (flora.leaf as N).mul(midrib.mul(0.25).add(0.85)).mul(v.mul(0.25).add(0.8)).mul(fine.add(1)).mul(float(1).add(tone(2.9).mul(0.2)));
  // Succulents wear a chalky bloom, paler on the upper face and thinnest along the edges.
  const chalk = (flora.leafBloom as N).mul(smoothstep(0.95, 0.4, abs(x))).mul(mottle.mul(0.4).add(0.6));
  m.colorNode = mix(green, green.mul(0.6).add(vec3(0.32, 0.36, 0.34)), chalk.mul(0.6)).mul(shade);
  m.roughnessNode = float(0.55).add((micro.on as N).mul(mottle.sub(0.5).mul(0.16))).add(chalk.mul(0.3));
  m.sheen = 0.5;
  m.sheenRoughness = 0.6;
  m.radiusNode = float(0.01);
  m.glowNode = float(1);
  m.emissiveNode = (vec3 as N)(flora.rim).mul(smoothstep(0.7, 1, abs(x)).mul(0.6).add(side.mul(0.35)).add(midrib.mul(0.2)).add(0.1)).mul(flora.leafGlow);
  cuticle(m, 2.2, .54);
  return m;
}

/** Glassy stalks and threads lit along their length, the tip beads burning. */
function stalkMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const v = (uv() as N).y;
  const bead = smoothstep(0.84, 0.9, v).mul(flora.stalkTip);
  const pick = hash(float(instanceIndex).mul(7.31));
  const tipColour = mix(flora.beadA as N, flora.beadB as N, select(pick.lessThan(0.7), float(0), float(1)));
  m.colorNode = mix((flora.wax as N).mul(float(1).sub((flora.glass as N).mul(0.75))), tipColour, bead);
  m.roughnessNode = float(0.28).sub((flora.glass as N).mul(0.15));
  m.clearcoat = 1;
  m.radiusNode = float(0.004);
  m.glowNode = float(2);
  // Glass: the core of a clear stalk lets the dark through; its edges and a thin inner line carry the light.
  const along = v.mul(0.6).add(0.15).mul(flora.rimPower).mul(0.6).mul(float(1).sub((flora.glass as N).mul(0.6)))
    .add(edgeOn().mul(flora.glass).mul(flora.rimPower).mul(1.4));
  const twinkle = sin((flora.time as N).mul(0.7).add(pick.mul(40))).mul(0.25).add(0.85);
  // Towards the top the stalk takes the head's own glow, so stalk, calyx and the rays' feet read as one.
  const rise = smoothstep(0.55, 1, v).mul(flora.stalkHeart);
  m.colorNode = mix(m.colorNode as N, (flora.heart as N).mul(0.5), rise.mul(0.6));
  m.emissiveNode = (vec3 as N)(flora.rim).mul(along).mul(float(1).sub(rise.mul(0.7))).add((vec3 as N)(tipColour).mul(bead.mul(flora.beadPower).mul(twinkle)))
    .add((vec3 as N)(flora.heart).mul(rise.mul(rise).mul(flora.heartPower).mul(0.55)));
  return m;
}

/** Pure light: seed beads, stamen heads, spores floating near the ground. */
function beadMaterial(): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  const pick = hash(float(instanceIndex).mul(3.7));
  const colour = mix(flora.beadA as N, flora.beadB as N, select(pick.lessThan(0.6), float(0), float(1)));
  const twinkle = sin((flora.time as N).mul(0.9).add(pick.mul(50))).mul(0.3).add(0.8);
  m.colorNode = (vec3 as N)(colour).mul(flora.beadPower).mul(twinkle);
  return m;
}

/** The ground: soil or sand with moss in patches, melting into the backdrop far away. */
function groundMaterial(): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial();
  const p = positionLocal as N;
  const patches = smoothstep(-0.1, 0.35, mx_noise_float(p.xz.mul(1.3)));
  const grain = mx_noise_float(p.mul(38)).mul(0.5).add(0.5);
  const near = mix(flora.soil as N, flora.moss as N, patches).mul(grain.mul(0.35).add(0.75));
  const away = smoothstep((flora.groundReach as N).mul(0.45), flora.groundReach as N, length(p.xz));
  m.colorNode = mix(near, flora.far as N, away);
  m.roughnessNode = mix(float(0.92), float(0.7), patches);
  m.emissiveNode = (vec3 as N)(flora.far).mul(away.mul(0.6));
  return m;
}

/** Anthers and pollen: waxy grains lit by the light around them, burning a little of their own. */
function antherMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const pick = hash(float(instanceIndex).mul(5.3));
  const colour = mix(flora.beadA as N, flora.beadB as N, pick.mul(pick));
  m.colorNode = (vec3 as N)(colour).mul(0.8);
  m.roughnessNode = float(0.38);
  m.sheen = 0.4;
  m.radiusNode = float(0.01);
  m.glowNode = float(2.5);
  const twinkle = sin((flora.time as N).mul(0.8).add(pick.mul(60))).mul(0.18).add(0.9);
  m.emissiveNode = (vec3 as N)(colour).mul((flora.beadPower as N).mul(0.35).mul(twinkle));
  return m;
}

/**
 * Pollen grains of the lantern's centre: glistening red-orange beads that catch the light, each a
 * little different, glowing only faintly (round 7: the old glowing boss read as lava, a sun).
 */
function pollenMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const pick = hash(float(instanceIndex).mul(3.7));
  const colour = mix(flora.beadA as N, flora.beadB as N, pick);
  m.colorNode = (vec3 as N)(colour).mul(float(0.7).add(pick.mul(0.3)));
  m.roughnessNode = float(0.22);
  m.clearcoat = 1;
  m.clearcoatRoughness = 0.08;
  m.radiusNode = float(0.004);
  m.glowNode = float(1.4);
  m.emissiveNode = (vec3 as N)(colour).mul((flora.beadPower as N).mul(0.16));
  return m;
}

/**
 * Moss shoots (carpet.ts): dark and brownish at the foot, where little light reaches, greener and
 * paler towards the tip; two mosses mixed in patches; the plants' glow pooled round their foot.
 */
function mossMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const h = saturate((positionGeometry as N).y);
  const where = gardenPos();
  const patch = smoothstep(-0.25, 0.35, mx_noise_float(where.mul(3.1)));
  const green = mix(flora.moss as N, flora.moss2 as N, patch);
  const shade = float(1).add(tone(1.9).mul(0.35));
  m.colorNode = mix(green.mul(0.25).add(vec3(0.02, 0.015, 0.008)), green.mul(1.35), smoothstep(0.05, 0.9, h)).mul(shade);
  m.roughness = 0.7;
  m.sheen = 0.8;
  m.sheenRoughness = 0.35;
  m.radiusNode = float(0.003);
  m.glowNode = float(1.6);
  // The tips catch the glow of the plants above them; the foot of the carpet stays in shade.
  const pool = poolAt(where).mul(h.mul(h).mul(0.9).add(0.1));
  m.emissiveNode = (vec3 as N)(flora.heart).mul(pool.mul(0.3)).add(green.mul(pool.mul(0.5)));
  return m;
}

/** Stones and grit: dull mineral, a tone of their own each, a faint glow pooled near the plants. */
function stoneMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const grain = mx_noise_float((positionGeometry as N).mul(9)).mul(0.5).add(0.5);
  // Each its own tone; about one in seven a cold charcoal (burnt or wet crust, flint).
  const charcoal = smoothstep(0.84, 0.86, hash(float(instanceIndex).mul(9.1).add(0.3)));
  m.colorNode = mix((flora.stone as N).mul(float(1).add(tone(4.7).mul(0.5))), vec3(0.11, 0.105, 0.11), charcoal).mul(grain.mul(0.35).add(0.75));
  m.roughness = 0.85;
  m.radiusNode = float(0.01);
  m.glowNode = float(0.3);
  m.emissiveNode = (vec3 as N)(flora.heart).mul(poolAt(gardenPos()).mul(0.1));
  return m;
}

/** Soil pushed up round a stem: darker and damper than the bed, crumbly. */
function soilMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const crumbs = mx_worley_noise_float((positionGeometry as N).mul(260));
  const lump = smoothstep(0.45, 0.1, crumbs);
  m.colorNode = (flora.soil as N).mul(lump.mul(0.5).add(0.55));
  m.roughness = 0.95;
  m.radiusNode = float(0.01);
  m.glowNode = float(0.3);
  m.emissiveNode = (vec3 as N)(flora.heart).mul(poolAt(gardenPos()).mul(lump).mul(0.15));
  return m;
}

/** Spore stalks and their capsules: glossy red-brown. */
function setaMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.colorNode = (flora.seta as N).mul(float(1).add(tone(6.1).mul(0.3)));
  m.roughness = 0.35;
  m.clearcoat = 0.5;
  m.radiusNode = float(0.003);
  m.glowNode = float(1.5);
  return m;
}

// ---------------------------------------------------------------------------------------
// The lantern's centre, rebuilt from the reference (round 11, docs/flora-specs/lantern.txt): a low
// lobed cushion of dark red flesh dusted with pale papillae, on an olive ribbed column, ringed by
// hair-thin rose filaments carrying flattened orange anthers. Lit by the scene, never a lamp: the
// round 10 centre glowed like "a ball of fire". Colours are the spec's sRGB targets.

const hex = (h: string): N => { const c = new Color(h); return (vec3 as N)(c.r, c.g, c.b); };

/**
 * The night rig lights the garden from behind, so a small opaque part facing the lens falls to
 * black. The reference's centre is lit from the upper left: this stands in for that key, a soft
 * wrapped lobe on the part's own albedo (shape and colour, never a lamp's glow).
 */
const keyLit = (albedo: N, amount: number): N => {
  const key = dot(normalView, (vec3 as N)(-0.45, 0.62, 0.64).normalize());
  return albedo.mul(saturate(key.mul(0.6).add(0.4)).pow(1.6).mul(amount).add(amount * 0.12));
};

/** Stigma cushion: deep red underneath, coral on the shoulder, rose on the dome (uv.y up the profile). */
function crownMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const v = (uv() as N).y;
  const folds = mx_noise_float((positionGeometry as N).mul(40)).mul(0.5).add(0.5);
  const low = mix(hex('#7a1f27'), hex('#a32b32'), folds);
  const body = mix(mix(low, hex('#f45648'), smoothstep(0.2, 0.55, v)), hex('#f98a9b'), smoothstep(0.62, 1, v));
  // Mottled blush and isolated films of exudate break up the specular lobe.
  const pigment = mx_noise_float((positionGeometry as N).mul(vec3(128, 72, 128)));
  const wet = smoothstep(-.12, .48, pigment).mul(smoothstep(.33, .82, v));
  const skin = body.mul(pigment.mul(.24).add(.94)).mul(folds.mul(.3).add(.83));
  m.colorNode = skin.mul(.86);
  m.roughnessNode = mix(float(.48), float(.28), wet);
  m.clearcoat = .3;
  m.clearcoatRoughnessNode = mix(float(.36), float(.17), wet);
  m.sheen = 0.4;
  m.sheenRoughness = 0.4;
  m.radiusNode = float(0.02);
  m.glowNode = float(1.4);
  // A faint warmth of its own on the upper half and the folds under the rim, below the bloom threshold.
  m.emissiveNode = keyLit(skin, 0.42).add(hex('#f45648').mul(folds.mul(0.025)));
  cuticle(m, 4.7, 1, true);
  return m;
}

/** Style column: olive, its ribs catching a warm rose towards the crown. */
function styleMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const v = (uv() as N).y, x = (uv() as N).x;
  const rib = sin(x.mul(Math.PI * 2 * 10)).mul(0.5).add(0.5);
  const streak = mx_noise_float(vec2(x.mul(90), v.mul(3))).mul(0.5).add(0.5);
  const body = mix(mix(hex('#5f7a4c'), hex('#b4bc6e'), smoothstep(0, 0.6, v)), hex('#e0906a'), smoothstep(0.8, 1, v));
  m.colorNode = body.mul(rib.mul(0.25).add(0.8)).mul(streak.mul(0.2).add(0.9));
  m.roughness = 0.48;
  m.clearcoat = 0.1;
  m.radiusNode = float(0.012);
  m.glowNode = float(1.2);
  m.emissiveNode = keyLit(body, 0.4).add(body.mul(rib.mul(0.2).add(0.25)));
  cuticle(m, 3.8, .65, true);
  return m;
}

/** A stained root, then violet-pink flesh under a droplet of secretion. */
function papillaMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const pick = hash(float(instanceIndex).mul(2.71));
  const top = smoothstep(-.29, .94, (positionGeometry as N).y);
  const blush = mix(hex('#ec5946'), hex('#ffacb2'), pick);
  const pale = mix(blush, hex('#ffe9e9'), smoothstep(.57, .98, pick));
  const tissue = mix(hex('#c73e45'), pale, top);
  m.colorNode = tissue;
  m.roughnessNode = mix(float(.46), float(.24), top);
  m.clearcoat = 1;
  m.clearcoatNode = top.mul(pick.mul(.6).add(.31));
  m.clearcoatRoughnessNode = mix(float(.28), float(.13), pick);
  m.radiusNode = float(.002);
  m.glowNode = float(1.35);
  const flare = smoothstep(.94, .99, hash(float(instanceIndex).mul(7.7).add(.2)));
  m.emissiveNode = keyLit(tissue, .5).add(pale.mul(flare.mul(top).mul(.58)));
  cuticle(m, 9, .47, true);
  return m;
}

/** Coarse grains on the crown's underside: rougher, red to orange. */
function grainMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const pick = hash(float(instanceIndex).mul(4.13));
  m.colorNode = mix(mix(hex('#8f2523'), hex('#dd462d'), smoothstep(0, 0.6, pick)), hex('#ff8150'), smoothstep(0.7, 1, pick));
  m.roughness = 0.42;
  m.clearcoat = 0.3;
  m.radiusNode = float(0.004);
  m.glowNode = float(1.4);
  m.emissiveNode = keyLit(m.colorNode as N, 0.4);
  cuticle(m, 8, .8, true);
  return m;
}

/** Filaments: brown-rose at the root, rose in the middle, vermilion at the tip; each its own bias (`tone`). */
function filamentMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const v = (uv() as N).y;
  const bias = attribute('tone', 'float') as N;
  const mid = mix(hex('#ad5377'), hex('#e55534'), bias);
  m.colorNode = mix(mix(hex('#9a5a48'), mid, smoothstep(0, 0.35, v)), hex('#f08060'), smoothstep(0.6, 1, v)).mul(1.25);
  m.roughness = 0.4;
  m.clearcoat = 0.15;
  m.radiusNode = float(0.003);
  m.glowNode = float(2.2);
  m.emissiveNode = keyLit(m.colorNode as N, 0.55).add(mid.mul(smoothstep(0.2, 1, v).mul(0.1)));
  return m;
}

/** Anthers: a flattened orange capsule, red where the filament holds it, a bright amber upper lip. */
function antherCapMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const y = (positionGeometry as N).y;
  const pick = hash(float(instanceIndex).mul(3.3));
  const body = mix(mix(hex('#cf4d18'), hex('#ff6a19'), smoothstep(-0.6, 0.1, y)), hex('#ffab49'), smoothstep(0.35, 0.9, y));
  m.colorNode = body.mul(pick.mul(0.2).add(0.85));
  m.roughness = 0.35;
  m.clearcoat = 0.25;
  m.clearcoatRoughness = 0.24;
  m.radiusNode = float(0.004);
  m.glowNode = float(2);
  m.emissiveNode = keyLit(body, 0.45).add(body.mul(float(0.05).add(smoothstep(0.45, 0.95, y).mul(0.35))));
  cuticle(m, 5.2, .76, true);
  return m;
}

// ---------------------------------------------------------------------------------------
// The tuft's head, rebuilt from the reference (round 11, docs/flora-specs/tuft.txt). One instance
// per head: instance 0 is the tall main head (white-pink throat, violet-blue rays), the others are
// coral, as the reference's smaller heads.

/** Rays: a thin glassy channel; warm light from the throat dies out along it, a cyan rolled lip. */
function rayMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const n = (uv() as N).y, u = (uv() as N).x.mul(2).sub(1);
  const main = select(float(instanceIndex).lessThan(0.5), float(1), float(0));
  // Instance 5, the smallest head, is the pale cream one of the reference.
  const pale = select(abs(float(instanceIndex).sub(5)).lessThan(0.5), float(1), float(0));
  const tipCool = mix(mix(hex('#ff9a86'), hex('#98dff2'), pale), hex('#6fb4ff'), main);
  const midCool = mix(mix(hex('#ff8fa0'), hex('#fff0db'), pale), hex('#b4a8ff'), main);
  const body = mix(mix(mix(hex('#ff91c1'), hex('#fff0f0'), pale), midCool, smoothstep(0.1, 0.55, n)), tipCool, smoothstep(0.5, 0.95, n));
  // A faint central rib and two side striations, and sparse pinprick grain in the outer half.
  const rib = smoothstep(0.08, 0, abs(u)).mul(0.25).add(smoothstep(0.06, 0, abs(abs(u).sub(0.45))).mul(0.12));
  const grain = smoothstep(0.25, 0.08, mx_worley_noise_float((positionGeometry as N).mul(900))).mul(smoothstep(0.4, 0.8, n));
  // Thin glass: little albedo of its own, the dark behind it showing through.
  m.colorNode = body.mul(0.16).mul(rib.add(1));
  m.roughnessNode = float(0.24).sub(grain.mul(0.1));
  m.clearcoat = 0.45;
  m.clearcoatRoughness = 0.2;
  m.radiusNode = float(0.002);
  m.glowNode = float(2.4);
  const lip = smoothstep(0.9, 0.97, n);
  const margin = smoothstep(0.8, 0.98, abs(u)).mul(smoothstep(0.45, 0.9, n));
  // The main head's light dies faster from its white core and turns cool: violet-blue rays.
  const warm = exp(n.mul(mix(float(-3.4), float(-5.5), main))).mul(1.8).mul((flora.breath as N).mul(0.2).add(0.9));
  const throat = mix(mix(hex('#ff6a9a'), hex('#ffc0e8'), main), hex('#fff1f8'), exp(n.mul(mix(float(-6), float(-3.5), main))));
  m.emissiveNode = throat.mul(warm)
    .add(body.mul(edgeOn().mul(0.5).add(mix(float(0.12), float(0.38), main))).mul(float(1).sub(lip)))
    .add(hex('#65e8ff').mul(lip.mul(0.9).add(margin.mul(0.35)).add(edgeOn().mul(lip).mul(0.8))))
    .add(hex('#d8f6ff').mul(grain.mul(0.4)));
  return m;
}

/** The collar: pink flesh flaring from the neck, the throat's light coming through its rolled lip. */
function collarMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const v = (uv() as N).y;
  const body = mix(mix(hex('#cb5379'), hex('#f772a2'), smoothstep(0, 0.55, v)), hex('#ffb6d1'), smoothstep(0.7, 1, v));
  m.colorNode = body.mul(0.8);
  m.roughness = 0.35;
  m.clearcoat = 0.3;
  m.clearcoatRoughness = 0.25;
  m.radiusNode = float(0.004);
  m.glowNode = float(2);
  m.emissiveNode = keyLit(body, 0.25).add(body.mul(mix(float(0.1), float(0.7), smoothstep(0.3, 1, v))));
  return m;
}

/** The throat: a white-hot floor fading to pink at its edge, three pink tongues standing in it. */
function throatMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const g = positionGeometry as N;
  const r = length(g.xz), y = g.y;
  const main = select(float(instanceIndex).lessThan(0.5), float(1), float(0));
  // The floor sits at y 0.073 to 0.115 D in head space (unit D); tongues stand above it.
  const tongue = smoothstep(0.11, 0.13, y.sub(r.mul(0.5)));
  const core = mix(hex('#ffd2a8'), hex('#fff2e9'), main);
  const floorTone = mix(mix(hex('#ff5c9d'), hex('#ffc7db'), smoothstep(0.0, 0.03, r)), core, smoothstep(0.02, 0.06, r).mul(smoothstep(0.1, 0.07, r)));
  const tongueTone = mix(hex('#ff507e'), hex('#ffd0e6'), smoothstep(0.11, 0.2, y));
  const tone = mix(floorTone, tongueTone, tongue);
  m.colorNode = tone.mul(0.6);
  m.roughness = 0.36;
  m.clearcoat = 0.15;
  m.radiusNode = float(0.004);
  m.glowNode = float(2);
  const peak = smoothstep(0.015, 0.045, r).mul(smoothstep(0.1, 0.06, r)).mul(3.2).add(0.8);
  m.emissiveNode = tone.mul(mix(peak, float(0.5), tongue)).mul((flora.breath as N).mul(0.25).add(0.85));
  return m;
}

/** Tuft stalks: waxy, tan at the moss, rose up the middle, pink under the head, lit a little from it. */
function peduncleMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const v = (uv() as N).y, x = (uv() as N).x;
  const ridge = sin(x.mul(Math.PI * 2 * 7)).mul(0.5).add(0.5);
  // Its last stretch is already the collar's flesh: no line where the one becomes the other.
  const body = mix(mix(mix(hex('#f4d18a'), hex('#ecd2c8'), smoothstep(0.02, 0.45, v)), hex('#d77799'), smoothstep(0.55, 0.82, v)), hex('#f06d9b'), smoothstep(0.8, 0.98, v));
  m.colorNode = body.mul(ridge.mul(0.12).add(0.88));
  m.roughness = 0.5;
  m.clearcoat = 0.12;
  m.clearcoatRoughness = 0.3;
  m.radiusNode = float(0.004);
  m.glowNode = float(1.6);
  m.emissiveNode = keyLit(body, 0.3).add(body.mul(smoothstep(0.8, 1, v).mul(0.12).add(0.03)));
  return m;
}

export type FloraMaterials = ReturnType<typeof makeMaterials>;

/**
 * A tuft's calyx (owner's reference, 2026-12-11): a small elongated flask of clear gel, open at
 * its truncated top. Lit from inside at the foot (the head's hot centre), clear and dim along the
 * body, a ring of light where it widens and opens. Young heads are warm orange-pink, mature ones
 * pale and blue: heads are sorted, the first `matureHeads` mature.
 */
function calyxMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const v = (uv() as N).y;
  const head = floor(float(instanceIndex).div(flora.calyxPer));
  const age = select(head.lessThan(flora.matureHeads), float(1), hash(head.mul(7.13).add(0.5)).mul(0.35));
  const tint = mix(flora.young as N, flora.mature as N, smoothstep(0.25, 0.75, age));
  // Glass flutes (round 8, owner: "remember the transparency"): the body takes almost no colour of
  // its own, so where it faces the lens the dark behind it shows through; the light lives in the
  // walls seen edge on, in the fluted rim, and in a pink-white glow rising from the heart.
  const body = mix((flora.heart as N).mul(0.6).add(0.25), tint, smoothstep(0.78, 0.98, v));
  m.colorNode = body.mul(0.05);
  m.roughnessNode = float(0.12);
  m.clearcoat = 1;
  m.clearcoatRoughness = 0.06;
  m.radiusNode = float(0.004);
  m.glowNode = float(1.8);
  const foot = exp(v.mul(-3.2)).mul(flora.heartPower).mul((flora.breath as N).mul(0.3).add(0.8));
  const lip = smoothstep(0.9, 0.995, v).mul(flora.tipGlow).mul(1.3);
  const skin = edgeOn().mul(edgeOn()).mul(3).mul(flora.rimPower);
  m.emissiveNode = (vec3 as N)(flora.heart).mul(0.5).add(0.5).mul(foot)
    .add(body.mul(skin.add(lip).add((flora.gelGlow as N).mul(0.42))));
  return m;
}

/** uv.x goes from the lip to the tip. uv.y measures distance from the lip
 * down the tube, negative on the inside. All gradients meet at the same rim. */
function corollaMaterial() {
  const m = new FleshMaterial();
  const tip = (uv() as N).x, wall = (uv() as N).y;
  const p = positionGeometry as N;
  // The fused edge stays still. Phase travels around the lip, with a
  // delayed return in each hanging tip. Wall vertices have tip weight zero.
  const clock = flora.time as N;
  const phase = wall.mul(3).sub(tip.mul(1.45));
  const flex = sin(clock.mul(1.37).add(phase)).add(sin(clock.mul(.74).sub(wall.mul(2))).mul(.52));
  const travel = tip.mul(tip).mul(.0033);
  m.positionNode = (positionLocal as N).add(vec3(sin(phase.add(clock)).mul(.38), flex,
    sin(clock.mul(.93).sub(phase)).mul(.6)).mul(travel));
  const grain = mx_noise_float(p.mul(1450));
  const fibres = mx_noise_float(p.mul(vec3(490, 27, 490)));
  // Small slopes break up the reflected highlight without moving the contour.
  const cells = (mx_noise_vec3 as N)(p.mul(970));
  const pores = plantRelief(p, .7);
  const rough = normalize((normalLocal as N).add(cells.mul(.16)).sub(pores.yzw.mul(.25)));
  m.normalNode = (transformNormalToView as N)(rough);
  m.clearcoatNormalNode = m.normalNode;
  const flecks = smoothstep(.28, .55, grain).mul(.35);
  const wet = smoothstep(.0, .26, tip);
  // Keep the throat opaque and the grazing contour dense. Only a thin
  // distal lobe transmits the scene behind it, retaining its focus depth.
  m.transparent = true;
  m.opacityNode = float(1).sub(smoothstep(.2, .94, tip).mul(.22).mul(abs(dot(normalView, positionViewDirection))));
  const dry = smoothstep(.0, .9, abs(wall)).mul(float(1).sub(wet));
  m.colorNode = (attribute('pigment', 'vec3') as N).mul(fibres.mul(.29).add(1)).add(flecks.mul(wet)).add(edgeOn().mul(.08).mul(wet));
  m.colorNode = pool(m.colorNode as N, hollow(pores.x));
  m.emissiveNode = (attribute('pigment','vec3') as N).mul(wet.mul(.17).add(.036)).mul(fibres.mul(.32).add(1));
  m.roughnessNode = float(.31).add(dry.mul(.16)).sub(wet.mul(.08)).add(grain.mul(.12));
  m.clearcoat = 1;
  m.clearcoatNode = float(.23).add(wet.mul(.55)).sub(dry.mul(.08));
  m.clearcoatRoughnessNode = float(.15).add(grain.mul(.09));
  m.radiusNode = mix(float(.005), float(.0015), smoothstep(.1, .82, tip));
  m.glowNode = float(1.3).add(smoothstep(.25, .92, tip).mul(2.1));
  return m;
}

function feltMaterial() {
  const m = new FleshMaterial();
  m.radiusNode = float(.005);
  m.glowNode = float(.2);
  m.sheen = .6;
  m.sheenRoughness = .85;
  m.side = DoubleSide;
  const p = positionGeometry as N;
  const grain = mx_noise_float(p.mul(1500));
  const lit = smoothstep(.002, .05, p.y).mul(.55).add(.45);
  m.colorNode = (attribute('pigment', 'vec3') as N).mul(grain.mul(.56).add(1)).mul(lit)
    .add(edgeOn().mul(lit).mul(.18));
  m.emissiveNode = (attribute('pigment','vec3') as N).mul(edgeOn().mul(.12).add(.18));
  m.roughness = .86;
  return m;
}

/** Rodrigues' turn about the grey axis: hue moves, brightness and texture stay. */
const turnHue = (c: N): N => {
  const t = flora.turn as N, k = float(0.57735);
  const across = (vec3 as N)(c.z.sub(c.y), c.x.sub(c.z), c.y.sub(c.x)).mul(k);
  return c.mul(t.x).add(across.mul(t.y)).add((vec3 as N)(c.x.add(c.y).add(c.z).div(3)).mul(float(1).sub(t.x))).max(0);
};
function liveried<T extends FleshMaterial>(m: T): T {
  m.colorNode = turnHue((vec3 as N)(m.colorNode as N));
  if (m.emissiveNode) m.emissiveNode = turnHue((vec3 as N)(m.emissiveNode as N));
  return m;
}

function makeMaterials() {
  return {
    corolla: corollaMaterial(),
    felt: feltMaterial(),
    calyx: calyxMaterial(),
    gel: gelMaterial(),
    wax: waxMaterial(),
    meat: meatMaterial(),
    horn: hornMaterial(),
    leaf: leafMaterial(),
    leafDark: leafMaterial(0.6),
    stalk: stalkMaterial(),
    bead: beadMaterial(),
    ground: groundMaterial(),
    anther: antherMaterial(),
    pollen: pollenMaterial(),
    moss: mossMaterial(),
    stone: stoneMaterial(),
    soil: soilMaterial(),
    seta: setaMaterial(),
    crown: liveried(crownMaterial()),
    style: liveried(styleMaterial()),
    papilla: liveried(papillaMaterial()),
    grain: liveried(grainMaterial()),
    filament: liveried(filamentMaterial()),
    antherCap: liveried(antherCapMaterial()),
    ray: liveried(rayMaterial()),
    collar: liveried(collarMaterial()),
    throat: liveried(throatMaterial()),
    peduncle: liveried(peduncleMaterial()),
  };
}

let made: FloraMaterials | null = null;
export const floraMaterials = (): FloraMaterials => (made ??= makeMaterials());
