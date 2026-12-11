import { Color, DoubleSide, MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  abs, dot, exp, float, floor, fract, frontFacing, hash, instanceIndex, length, mix, mx_noise_float, normalView, pow,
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
};

/** Fresnel-like edge weight: 1 where the surface turns away from the eye. */
const edgeOn = (): N => pow(float(1).sub(abs(dot(normalView, positionViewDirection))), 2.5);

function gelMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const v = (uv() as N).y, x = (uv() as N).x.mul(2).sub(1);
  // Beaded, frosted surface: fine noise in the roughness and a faint darker grain in colour.
  const grain = mx_noise_float((positionLocal as N).mul(80)).mul(0.5).add(0.5);
  m.colorNode = (flora.gel as N).mul(grain.mul(0.25).add(0.8));
  m.roughnessNode = grain.mul(0.25).add(0.22);
  m.clearcoat = 1;
  // The wet film thins in patches: its highlight breaks instead of running like glass.
  m.clearcoatRoughnessNode = mix(float(0.18), float(0.12).add(smoothstep(-0.3, 0.6, mx_noise_float((positionGeometry as N).mul(9))).mul(0.22)), micro.on);
  m.radiusNode = float(0.006);
  m.glowNode = float(1.6);
  // The heart lights the petal from its root, fading outwards; speckles are spores in the gel.
  const heart = exp(v.mul(-7)).mul(flora.heartPower).mul((flora.breath as N).mul(0.35).add(0.75));
  const cell = vec2(x.mul(16), v.mul(30));
  const id = floor(cell);
  const h = hash(id.x.add(id.y.mul(37)).add(float(instanceIndex).mul(113)));
  // One spore per cell at most, thrown anywhere inside it and sized by its own draw.
  const h2 = hash(id.x.mul(17.3).add(id.y.mul(5.1)).add(float(instanceIndex).mul(29)));
  const jitter = vec2(h.sub(0.5), h2.sub(0.5)).mul(0.55);
  const size = h2.mul(0.12).add(0.08);
  const dotShape = smoothstep(size, size.mul(0.35), length(fract(cell).sub(0.5).sub(jitter)));
  const spores = dotShape.mul(select(h.lessThan(flora.speckShare), float(1), float(0))).mul(v.mul(0.7).add(0.3));
  const rim = edgeOn().add(smoothstep(0.75, 1, abs(x)).mul(0.6)).mul(flora.rimPower);
  m.emissiveNode = (vec3 as N)(flora.heart).mul(heart).add((vec3 as N)(flora.speck).mul(spores.mul(flora.speckPower))).add((vec3 as N)(flora.rim).mul(rim));
  return m;
}

function waxMaterial(): FleshMaterial {
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const v = (uv() as N).y;
  const ribs = sin((uv() as N).x.mul(Math.PI * 2 * 14)).mul(0.5).add(0.5);
  // Paler on the ribs, flushed towards the far end of the shape (the throat, the tip).
  const base = mix(flora.wax as N, flora.flush as N, smoothstep(0.45, 1, v).mul(0.7));
  // Bloom: a dusting of wax, paler and drier in patches, rubbed off along the rib crests.
  const bloom = smoothstep(-0.2, 0.5, mx_noise_float((positionGeometry as N).mul(60))).mul(float(1).sub(ribs.mul(0.6))).mul(micro.on);
  m.colorNode = mix(base.mul(ribs.mul(0.12).add(0.9)), base.mul(1.1).add(0.035), bloom.mul(0.45));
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
  const veins = smoothstep(0.1, 0.0, abs(n)).add(smoothstep(0.06, 0.0, abs(mx_noise_float(p.mul(2.3)))).mul(0.5));
  // The hollow of a lobe faces the other lobe; seen from there it is the sheet's back face.
  const inside = select(frontFacing, float(0), float(1));
  const v = (uv() as N).y;
  const outer = mix(flora.wax as N, flora.flush as N, saturate(veins));
  m.colorNode = mix(outer, flora.maw as N, inside.mul(0.85));
  m.roughnessNode = mix(float(0.55), float(0.18), inside);
  m.clearcoat = 0.6;
  m.clearcoatRoughness = 0.2;
  m.radiusNode = float(0.015);
  m.glowNode = float(1.5);
  const throat = smoothstep(1, 0.1, v);
  m.emissiveNode = (vec3 as N)(flora.maw).mul(inside.mul(throat).mul(flora.mawPower).mul((flora.breath as N).mul(0.4).add(0.7)))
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
  m.colorNode = (flora.leaf as N).mul(midrib.mul(0.25).add(0.85)).mul(v.mul(0.25).add(0.8)).mul(fine.add(1));
  m.roughnessNode = float(0.55).add((micro.on as N).mul(mottle.sub(0.5).mul(0.16)));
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
  };
}

let shared: FloraMaterials | null = null;
export const floraMaterials = (): FloraMaterials => (shared ??= makeMaterials());
