import { Color, DoubleSide, MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  abs, attribute, dot, exp, float, floor, fract, frontFacing, hash, instanceIndex, length, mix, mx_noise_float, mx_worley_noise_float, normalView, pow,
  positionGeometry, positionLocal, positionViewDirection, saturate, select, sin, smoothstep, uniform, uv, vec2, vec3,
} from 'three/tsl';
import { FleshMaterial } from '../creature/flesh';
import { micro } from '../creature/micro';
import type { N } from '../tsl';

/**
 * Materials of the alien flora. One instance of each, shared by every garden: a new garden
 * changes uniforms, never shaders, so nothing compiles on "sp. nov.".
 *
 * Glow is emissive and unclamped: hearts, speckles, fringe tips and beads reach several times
 * white, so out of focus they open into discs (the depth of field spreads their energy, the
 * tone map comes after it).
 */
export const flora = {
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
};

/** Upper face of a slab (shapes.ts): 1 on the side the cup opens to, 0 underneath. */
const faceUp = (): N => attribute('face', 'float') as N;

/** A small per-instance shift so no two petals or leaves of a garden are the same tone. */
const tone = (salt: number): N => hash(float(instanceIndex).mul(salt).add(0.37)).sub(0.5);

/** Fresnel-like edge weight: 1 where the surface turns away from the eye. */
const edgeOn = (): N => pow(float(1).sub(abs(dot(normalView, positionViewDirection))), 2.5);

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
  const size = h2.mul(0.13).add(0.06);
  const dotShape = smoothstep(size, size.mul(0.3), length(fract(spCell).sub(0.5).sub(jitter)));
  // Spores crowd towards the heart and thin out towards the margin.
  const share = (flora.speckShare as N).mul(float(1.35).sub(v.mul(0.8)));
  const spores = dotShape.mul(select(h.lessThan(share), float(1), float(0))).mul(h2.mul(0.7).add(0.3));
  // Light leaks at the rim, where the gel rounds over: brightest in a thin band at the margin.
  const rim = edgeOn().mul(0.7).add(smoothstep(0.82, 1, abs(x)).mul(0.5).add(smoothstep(0.85, 1, v).mul(0.3))).mul(flora.rimPower);
  const glitter = bead.mul(edgeOn().mul(0.6).add(0.08)).mul(flora.rimPower);
  m.emissiveNode = (vec3 as N)(flora.heart).mul(heart)
    .add((vec3 as N)(flora.gel).mul((flora.gelGlow as N).mul(smoothstep(0.1, 1, v).mul(0.6).add(0.4)).mul(shade)))
    .add((vec3 as N)(flora.speck).mul(spores.mul(flora.speckPower)))
    .add((vec3 as N)(flora.rim).mul(rim.add(glitter)));
  return m;
}

function waxMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const v = (uv() as N).y;
  const ribs = sin((uv() as N).x.mul(Math.PI * 2 * 14)).mul(0.5).add(0.5).mul(0.4);
  // Paler on the ribs, flushed towards the far end of the shape (the throat, the tip).
  const base = mix(flora.wax as N, flora.flush as N, smoothstep(0.45, 1, v).mul(0.7));
  // Bloom: a dusting of wax, paler and drier in patches, rubbed off along the rib crests.
  const bloom = smoothstep(-0.2, 0.5, mx_noise_float((positionGeometry as N).mul(60))).mul(float(1).sub(ribs.mul(0.6))).mul(micro.on);
  m.colorNode = mix(base.mul(ribs.mul(0.12).add(0.9)).mul(float(1).add(tone(3.3).mul(0.1))), base.mul(1.1).add(0.035), bloom.mul(0.45));
  m.roughnessNode = float(0.5).add(bloom.mul(0.25));
  m.sheen = 0.6;
  m.sheenRoughness = 0.5;
  m.radiusNode = float(0.02);
  m.glowNode = float(1.2);
  // Inner faces of an open shape (the throat seen from inside) glow a little.
  const inside = select(frontFacing, float(0), float(1));
  m.emissiveNode = (vec3 as N)(flora.maw).mul(inside.mul(smoothstep(0.2, 0.9, v)).mul(flora.mawPower).mul(0.4))
    .add((vec3 as N)(flora.rim).mul(edgeOn().mul(flora.rimPower).mul(0.4)));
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
  const outer = mix(flora.wax as N, flora.flush as N, saturate(veins).mul(0.7)).mul(mx_noise_float(p.mul(0.7)).mul(0.12).add(0.95));
  // Inside: wet glands in a fine pebbling, a deeper colour towards the hinge.
  const glands = smoothstep(0.3, 0.05, mx_worley_noise_float((positionGeometry as N).mul(90)));
  // Wet flesh coloured by the glow deep in it, not painted in the glow's colour.
  const flesh = mix(flora.flush as N, flora.maw as N, 0.35);
  const wet = mix(flesh.mul(0.6), flesh.mul(1.1), smoothstep(0, 0.8, v)).mul(glands.mul(0.3).add(0.8));
  m.colorNode = mix(outer.mul(float(1).add(tone(5.1).mul(0.15))), wet, inside.mul(0.9));
  m.roughnessNode = mix(float(0.5), float(0.28).add(glands.mul(0.12)), inside);
  m.clearcoat = 0.35;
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

function leafMaterial(): FleshMaterial {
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
  m.colorNode = mix(green, green.mul(0.6).add(vec3(0.32, 0.36, 0.34)), chalk.mul(0.6));
  m.roughnessNode = float(0.55).add((micro.on as N).mul(mottle.sub(0.5).mul(0.16))).add(chalk.mul(0.3));
  m.sheen = 0.5;
  m.sheenRoughness = 0.6;
  m.radiusNode = float(0.01);
  m.glowNode = float(1);
  return m;
}

/** Glassy stalks and threads lit along their length, the tip beads burning. */
function stalkMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const v = (uv() as N).y;
  const bead = smoothstep(0.84, 0.9, v);
  const pick = hash(float(instanceIndex).mul(7.31));
  const tipColour = mix(flora.beadA as N, flora.beadB as N, select(pick.lessThan(0.7), float(0), float(1)));
  m.colorNode = mix(flora.wax as N, tipColour, bead);
  m.roughnessNode = float(0.28);
  m.clearcoat = 1;
  m.radiusNode = float(0.004);
  m.glowNode = float(2);
  const along = v.mul(0.6).add(0.15).mul(flora.rimPower).mul(0.6);
  const twinkle = sin((flora.time as N).mul(0.7).add(pick.mul(40))).mul(0.25).add(0.85);
  m.emissiveNode = (vec3 as N)(flora.rim).mul(along).add((vec3 as N)(tipColour).mul(bead.mul(flora.beadPower).mul(twinkle)));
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

/** Moss and lichen cushions: a felt of tiny leaflets, never shiny, lit warmly by what grows on it. */
function mossMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  const g = positionGeometry as N;
  const felt = mx_worley_noise_float(g.mul(220));
  const clump = mx_noise_float(g.mul(18)).mul(0.5).add(0.5);
  const tip = smoothstep(0.5, 0.1, felt);
  m.colorNode = mix((flora.moss as N).mul(0.45), (flora.moss as N).mul(1.25), tip.mul(0.6).add(clump.mul(0.4)));
  m.roughness = 0.95;
  m.sheen = 1;
  m.sheenRoughness = 0.35;
  m.radiusNode = float(0.03);
  m.glowNode = float(0.6);
  // The glow of the plants on it: warm light pooled at the top of the cushion.
  m.emissiveNode = (vec3 as N)(flora.heart).mul(tip.mul(smoothstep(-0.02, 0.12, (positionLocal as N).y)).mul(0.08).mul(flora.heartPower));
  return m;
}

export type FloraMaterials = ReturnType<typeof makeMaterials>;

function makeMaterials() {
  return {
    gel: gelMaterial(),
    wax: waxMaterial(),
    meat: meatMaterial(),
    horn: hornMaterial(),
    leaf: leafMaterial(),
    stalk: stalkMaterial(),
    bead: beadMaterial(),
    ground: groundMaterial(),
    anther: antherMaterial(),
    moss: mossMaterial(),
  };
}

let shared: FloraMaterials | null = null;
export const floraMaterials = (): FloraMaterials => (shared ??= makeMaterials());
