import { Color, SRGBColorSpace, Texture, TextureLoader, Vector3 } from 'three/webgpu';
import { abs, atan, cameraPosition, float, floor, fract, hash, length, max, mix, mx_fractal_noise_float, screenSize, screenUV, sin, smoothstep, texture, time, uniform, vec2, vec3 } from 'three/tsl';
import { sRGBTransferEOTF, sRGBTransferOETF } from 'three/tsl';
import type { N } from '../tsl';

/**
 * Light and backdrop for land. Out of water the picture is a forest floor seen at the height of
 * a beetle: a ground plane in front, the animal on it, and behind it the far ground and leaves
 * so far out of focus they are only soft blotches of colour. Three rigs to choose from (the
 * owner picks one on a SCEGLI page; the others go).
 */

export interface LandRig {
  /** Key: direction (studio frame, camera on +Z), distance, size, illuminance, colour. */
  keyFrom: Vector3;
  keyDistance: number;
  keySize: number;
  keyLight: number;
  keyColour: string;
  /** Back light (rim). */
  backFrom: Vector3;
  backLight: number;
  environment: number;
  /** Light coming back off the ground (a green or brown bounce from below) and from the sky. */
  sky: string;
  bounce: string;
  fill: number;
  /** Backdrop: low colour (the far ground, also the haze), high colour, blotch colour. */
  low: string;
  high: string;
  blot: string;
  /** Round out-of-focus discs of distant points of light in the backdrop, 0 none to 1 many. */
  discs?: number;
  /** Their size (1 as rig N), and a second, warm colour a share of them take. */
  discSize?: number;
  warm?: string;
  /** Far rock masses melted into the backdrop, 0 none to 1 (the left mass `rock`, the right `blot`). */
  rocks?: number;
  rock?: string;
  /** A big blurred shrub low on the left, in front of the rocks (desert). */
  bush?: string;
  /**
   * A forest far behind (0 none to 1): a three-stop gradient from the dark ground through `mid`
   * (emerald) to `high` (teal) at the top, soft trunks, a second, denser layer of small discs
   * low down, and all of it drifting very slowly sideways.
   */
  forest?: number;
  mid?: string;
  /**
   * A photographed backdrop (URL of a bundled image, 3:2): everything far out of focus, drawn in
   * place of the painted one and drifting slowly, a little parallax as the camera turns.
   * `plateLift` slides it up (screen heights) to set its horizon behind the ground's far edge.
   */
  plate?: string;
  plateLift?: number;
}

export const LAND_RIGS: Record<'A' | 'B' | 'C' | 'N' | 'D', LandRig> = {
  // Overcast forest floor: a big soft light from above, a green bounce, leaves behind.
  A: {
    keyFrom: new Vector3(-2.5, 8, 2.5), keyDistance: 6, keySize: 5, keyLight: 4.6, keyColour: '#f3f5fb',
    backFrom: new Vector3(2, 4, -6), backLight: 1.4, environment: 0.55,
    sky: '#d6e0e8', bounce: '#56662c', fill: 0.55,
    low: '#2f3a1c', high: '#8d9a6a', blot: '#c3c98e',
  },
  // Low sun from behind: warm light grazing the ground, glowing rims and flesh lit through.
  B: {
    keyFrom: new Vector3(-6, 2.6, -2.5), keyDistance: 7, keySize: 1.6, keyLight: 6.2, keyColour: '#ffd7a0',
    backFrom: new Vector3(3, 2, -6), backLight: 3.2, environment: 0.3,
    sky: '#9fb3c8', bounce: '#5a4a24', fill: 0.4,
    // Sun through foliage behind: green-gold, with warm discs (2026-12-11, after the owner chose B).
    low: '#2c3416', high: '#a8923e', blot: '#ffd38a', discs: 0.8, warm: '#fff0b0',
  },
  // Flash in the undergrowth: a close light near the lens, the background falling into night.
  C: {
    keyFrom: new Vector3(1.2, 4.6, 5), keyDistance: 3.4, keySize: 1.8, keyLight: 7.5, keyColour: '#fffaf2',
    backFrom: new Vector3(-2.5, 3, -6), backLight: 0.7, environment: 0.12,
    sky: '#000000', bounce: '#000000', fill: 0,
    low: '#06080a', high: '#141a12', blot: '#23301c',
  },
  // Night (2026-12-11, for glowing flora): faint cold moonlight from above and behind, the plant
  // its own lamp, the far ground a deep blue-green with soft cyan blotches of other glowing life.
  N: {
    keyFrom: new Vector3(-1.5, 6, -3), keyDistance: 6, keySize: 3, keyLight: 2, keyColour: '#9db4ff',
    backFrom: new Vector3(2.5, 3, -6), backLight: 1.6, environment: 0.14,
    sky: '#22365a', bounce: '#0c1418', fill: 0.3,
    low: '#04080c', high: '#0c1f2a', blot: '#1f6470', discs: 1,
  },
  // Dusk in the desert (2026-12-11, for the maw): the last sun about ten degrees up, behind and to
  // the side, grazing the floor so every grain and pebble has a lit and a dark side (a soft sun
  // from high up flattened it into a CG plane, Codex round 2), a pink sky and a cool blue fill.
  D: {
    keyFrom: new Vector3(-5.6, 1.2, -3.2), keyDistance: 6.5, keySize: 1.6, keyLight: 4.4, keyColour: '#ffc0a0',
    backFrom: new Vector3(2, 3, -6), backLight: 1.2, environment: 0.38,
    sky: '#a9b4d0', bounce: '#6a4a38', fill: 0.4,
    low: '#8a6f6c', high: '#f2a596', blot: '#7f8aa3',
  },
};

export const landBackdrop = {
  low: uniform(new Color()),
  high: uniform(new Color()),
  blot: uniform(new Color()),
  discs: uniform(0),
  discSize: uniform(1),
  warm: uniform(new Color()),
  rocks: uniform(0),
  rock: uniform(new Color()),
  bush: uniform(new Color()),
  bushAmount: uniform(0),
  forest: uniform(0),
  mid: uniform(new Color()),
  plate: uniform(0),
  plateLift: uniform(0),
};

// The plate: one texture node whose image is swapped when a rig asks for another plate.
const blank = new Texture();
const plateMap = texture(blank);
const plates = new Map<string, Texture>();
function loadPlate(url: string): Texture {
  let t = plates.get(url);
  if (!t) {
    t = new TextureLoader().load(url);
    t.colorSpace = SRGBColorSpace;
    plates.set(url, t);
  }
  return t;
}

/** Where this screen point falls on the plate: cover-fitted, drifting, with parallax. */
function plateUV(): N {
  const uv = screenUV as N;
  const aspect = (screenSize as N).x.div((screenSize as N).y);
  const turn = (atan as N)((cameraPosition as N).x, (cameraPosition as N).z);
  const drift = (time as N).mul(0.0025).sin().mul(0.03);
  // Cropped to 85% so the drift and parallax never show its edge.
  const zoom = 0.85;
  const x = uv.x.sub(0.5).mul(aspect.div(1.5)).mul(zoom).add(0.5).add(drift).add(turn.mul(0.05));
  const y = float(0.5).sub(uv.y.sub(0.5).mul(zoom)).sub(landBackdrop.plateLift);
  return vec2(x, y);
}

/**
 * The plate as a long lens sees it far behind the focus: softer and more graduated than the
 * photograph (owner, 2026-12-11: "the background must be more blurred, softer, graduated"). A
 * mip level already averaged, then seven taps on a ring smooth its blocks into a round falloff.
 */
function plateSoft(): N {
  const at = plateUV();
  const r = 0.018;
  let sum = (plateMap as N).sample(at).level(2.5).rgb;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    sum = sum.add((plateMap as N).sample(at.add(vec2(Math.cos(a) * r, Math.sin(a) * r * 1.5))).level(2.5).rgb);
  }
  return sum.div(8);
}

/** The plate's colour for the haze: one tap at a blurred level (it runs on every fogged fragment). */
function plateAt(): N {
  return (plateMap as N).sample(plateUV()).level(3).rgb;
}

/**
 * Out-of-focus points of light as a real lens draws them over a photographed backdrop (owner,
 * 2026-12-11: "irregular like a real forest's, not only round discs"). Each is the diaphragm's
 * shape (nine blades, a little rounded), clipped towards the frame's edges by the lens barrel into
 * a cat's eye whose long side runs round the centre, its rim a touch brighter than its middle,
 * faint onion rings inside. They take their colour and their existence from the plate itself:
 * only where the plate is bright (light through leaves) does a point open into a disc, tinted
 * with what lies there. Two layers, large and sparse, small and dense, drifting with the plate.
 */
function lensDiscs(size: number, salt: number, density: number): N {
  const uv = screenUV as N;
  const aspect = (screenSize as N).x.div((screenSize as N).y);
  const turn = (atan as N)((cameraPosition as N).x, (cameraPosition as N).z);
  const drift = (time as N).mul(0.0025).sin().mul(0.03).add(turn.mul(0.05));
  const cells = float(9 / size);
  const p = vec2(uv.x.mul(aspect).add(drift.mul(aspect).mul(1.0 / 0.85)), uv.y).mul(cells);
  const id = floor(p), f = fract(p).sub(0.5);
  const h = hash(id.x.mul(13.1).add(id.y.mul(71.7)).add(salt));
  const h2 = hash(id.x.mul(5.3).add(id.y.mul(19.9)).add(3.1 + salt));
  const h3 = hash(id.x.mul(3.7).add(id.y.mul(41.3)).add(7.7 + salt));
  const r = h2.mul(0.2).add(0.22);
  const centre = vec2(h.sub(0.5), h2.sub(0.5)).mul(0.35);
  const v = f.sub(centre).div(r);
  // Nine blades, a little rounded: the polygon's distance, eased towards the circle's.
  const blades = 9, sector = (2 * Math.PI) / blades;
  const a = (atan as N)(v.y, v.x).add(0.3);
  const local = a.sub(floor(a.div(sector)).mul(sector)).sub(sector / 2);
  const poly = length(v).mul(mix(float(Math.cos(sector / 2)).div(local.cos()), float(1), 0.35));
  // The barrel's clip: a second circle shifted towards the frame's centre, more the farther out.
  const at = uv.add(f.sub(centre).div(cells).mul(vec2(float(1).div(aspect), 1)));
  const ecc = at.sub(0.5).mul(vec2(aspect, 1)).div(length(vec2(aspect, 1)).mul(0.5));
  const clip = length(v.add(vec2(ecc.x, ecc.y.negate()).mul(0.75)));
  const d = max(poly, clip);
  const body = smoothstep(1, 0.55, d);
  const rim = smoothstep(0.5, 0.9, d).mul(0.2);
  const rings = sin(d.mul(24)).mul(0.05);
  // Lit only where the plate itself is bright at the disc's middle, and tinted by it.
  const middle = vec2(at.x, at.y);
  const zoom = 0.85;
  const sx = middle.x.sub(0.5).mul(aspect.div(1.5)).mul(zoom).add(0.5).add((time as N).mul(0.0025).sin().mul(0.03)).add(turn.mul(0.05));
  const sy = float(0.5).sub(middle.y.sub(0.5).mul(zoom)).sub(landBackdrop.plateLift);
  const under = (plateMap as N).sample((vec2 as N)(sx, sy)).rgb;
  const weights = (vec3 as N)(0.3, 0.55, 0.15);
  const lum = (under as N).dot(weights);
  // A point of light is brighter than what is round it: a smooth sky or a lit wall opens no discs.
  const o = 0.05;
  const around = (plateMap as N).sample((vec2 as N)(sx.add(o), sy)).rgb.add((plateMap as N).sample((vec2 as N)(sx.sub(o), sy)).rgb)
    .add((plateMap as N).sample((vec2 as N)(sx, sy.add(o))).rgb).add((plateMap as N).sample((vec2 as N)(sx, sy.sub(o))).rgb).dot(weights).mul(0.25);
  const peak = smoothstep(1.3, 1.8, lum.div(max(around, 0.004))).mul(smoothstep(0.03, 0.08, lum));
  const on = smoothstep(float(1).sub(density), float(1.02).sub(density), h3).mul(smoothstep(0.02, 0.09, lum)).mul(peak);
  return under.mul(body.mul(rim.add(0.75).add(rings))).mul(on).mul(h.mul(1.2).add(0.8));
}

export function setLandBackdrop(rig: LandRig) {
  landBackdrop.low.value.set(rig.low);
  landBackdrop.high.value.set(rig.high);
  landBackdrop.blot.value.set(rig.blot);
  landBackdrop.discs.value = rig.discs ?? 0;
  landBackdrop.discSize.value = rig.discSize ?? 1;
  landBackdrop.warm.value.set(rig.warm ?? rig.blot);
  landBackdrop.rocks.value = rig.rocks ?? 0;
  landBackdrop.rock.value.set(rig.rock ?? rig.low);
  landBackdrop.bush.value.set(rig.bush ?? rig.low);
  landBackdrop.bushAmount.value = rig.bush ? 1 : 0;
  landBackdrop.forest.value = rig.forest ?? 0;
  landBackdrop.mid.value.set(rig.mid ?? rig.high);
  landBackdrop.plate.value = rig.plate ? 1 : 0;
  landBackdrop.plateLift.value = rig.plateLift ?? 0;
  (plateMap as unknown as { value: Texture }).value = rig.plate ? loadPlate(rig.plate) : blank;
}

/**
 * The far ground and leaves: a gradient from the haze at the horizon up to brighter leaves, with
 * large soft blotches (out-of-focus leaves and gaps of light). Mixed in display values like a
 * painted card, then back to linear light. Its low colour is the haze the ground fades into.
 */
/**
 * The haze the far ground melts into when the backdrop has a forest or rocks: the backdrop's
 * gradient only, at the same screen point (no noise, no discs: it runs on every fogged fragment
 * of the moss, and the full backdrop there cost the WebGL fallback half its frame rate).
 */
export function landHazeNode(): N {
  return mix(paintedHaze(), plateAt(), landBackdrop.plate);
}

function paintedHaze(): N {
  const uv = screenUV as N;
  const low = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.low));
  const high = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.high));
  const mid = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.mid));
  let base = mix(low, high, smoothstep(0.75, 0.0, uv.y).mul(0.85));
  const woods = mix(mix(low, mid, smoothstep(0.78, 0.42, uv.y)), high, smoothstep(0.45, 0.02, uv.y));
  base = mix(base, woods.mul(0.85), landBackdrop.forest);
  const rock = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.rock));
  base = mix(base, mix(rock, low, 0.4), (landBackdrop.rocks as N).mul(smoothstep(0.3, 0.55, uv.y)));
  return (sRGBTransferEOTF as N)(base);
}

export function landBackdropNode(): N {
  const uv = screenUV as N;
  const low = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.low));
  const high = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.high));
  const blot = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.blot));
  const up = smoothstep(0.75, 0.0, uv.y);
  const n = (mx_fractal_noise_float as N)(vec3(uv.x.mul(2.2), uv.y.mul(1.6), 7.7), 2).mul(0.5).add(0.5);
  const blots = smoothstep(0.55, 0.85, n).mul(up).mul(0.6);
  let base = mix(low, high, up.mul(float(0.85)));
  // Rocks (desert, round 4): layers that slide against each other as the camera turns round the
  // plant (parallax), each farther one paler and bluer. Far: a long range of cool blue-grey cliffs
  // with a jagged top. Near: a warm red-brown mass on the left, a gap where the pink sky shows.
  // In front, low on the left, a big round shrub, the most blurred and the fastest to slide.
  const turn = (atan as N)((cameraPosition as N).x, (cameraPosition as N).z);
  const farX = uv.x.add(turn.mul(0.05)), nearX = uv.x.add(turn.mul(0.14)), bushX = uv.x.add(turn.mul(0.3));
  const farRidge = float(0.3).add((mx_fractal_noise_float as N)(vec3(farX.mul(5), 0.5, 1.1), 3).mul(0.09))
    .add(abs(fract(farX.mul(9)).sub(0.5)).mul(0.04));
  const farRock = smoothstep(farRidge.sub(0.015), farRidge.add(0.015), uv.y).mul(landBackdrop.rocks);
  base = mix(base, mix(base, blot, 0.55), farRock);
  const nearRidge = float(0.16).add((mx_fractal_noise_float as N)(vec3(nearX.mul(1.6), 0.5, 3.3), 2).mul(0.22))
    .add(smoothstep(0.36, 0.52, nearX).mul(smoothstep(0.86, 0.66, nearX)).mul(0.42));
  const rockTone = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.rock))
    .mul((mx_fractal_noise_float as N)(vec3(nearX.mul(6), uv.y.mul(9), 4.4), 2).mul(0.18).add(1));
  base = mix(base, rockTone, smoothstep(nearRidge.sub(0.04), nearRidge.add(0.04), uv.y).mul(landBackdrop.rocks));
  const bushAt = vec2(bushX.sub(0.1).mul((screenSize as N).x.div((screenSize as N).y)), uv.y.sub(0.5).mul(1.25));
  const bushEdge = length(bushAt).add((mx_fractal_noise_float as N)(vec3(bushAt.mul(4), 6.1), 2).mul(0.03));
  // Far out of focus: only big soft clumps of light and shade are left of its leaves.
  const bushTone = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.bush))
    .mul((mx_fractal_noise_float as N)(vec3(bushAt.mul(7), 2.7), 2).mul(0.22).add(1).sub(uv.y.sub(0.35).mul(0.6)));
  base = mix(base, bushTone, smoothstep(0.25, 0.15, bushEdge).mul(landBackdrop.bushAmount));
  // Forest: dark ground at the horizon, emerald in the middle, teal at the top, darker soft trunks.
  const drift = (time as N).mul(0.0035).mul(landBackdrop.forest);
  const mid = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.mid));
  const woods = mix(mix(low, mid, smoothstep(0.78, 0.42, uv.y)), high, smoothstep(0.45, 0.02, uv.y));
  const trunks = smoothstep(0.58, 0.78, (mx_fractal_noise_float as N)(vec3(uv.x.add(drift.mul(0.6)).mul(7), uv.y.mul(0.35), 5.5), 2).mul(0.5).add(0.5));
  base = mix(base, woods.mul(float(1).sub(trunks.mul(0.45))), landBackdrop.forest);
  const aspect = (screenSize as N).x.div((screenSize as N).y);
  // Discs: one at most per cell of a loose grid, each a soft-edged circle a little brighter at its
  // rim (the way a lens draws a far point of light), dimmer and larger towards the top.
  const discs = (size: N, shift: N, salt: number, floorAt: N, colour: N): N => {
    const cells = float(7).div(size);
    const p = vec2(uv.x.mul(aspect).add(shift), uv.y).mul(cells);
    const id = floor(p), f = fract(p).sub(0.5);
    const h = hash(id.x.mul(13.1).add(id.y.mul(71.7)).add(salt));
    const h2 = hash(id.x.mul(5.3).add(id.y.mul(19.9)).add(3.1 + salt));
    const r = h2.mul(0.18).add(0.16);
    const d = length(f.sub(vec2(h.sub(0.5), h2.sub(0.5)).mul(0.4)));
    const disc = smoothstep(r, r.mul(0.86), d).mul(smoothstep(r.mul(0.5), r, d).mul(0.25).add(0.75));
    // Only whole discs: a cell whose middle sits low enough for the ground's far edge to cut it stays dark.
    const middle = id.y.add(0.5).div(cells);
    const lit = disc.mul(smoothstep(0.4, 0.8, h)).mul(h2.mul(0.5).add(0.5)).mul(smoothstep(floorAt, floorAt.sub(0.06), middle));
    const h3 = hash(id.x.mul(3.7).add(id.y.mul(41.3)).add(7.7 + salt));
    return mix(colour, (vec3 as N)(landBackdrop.warm), smoothstep(0.82, 0.86, h3)).mul(lit);
  };
  const near = discs(landBackdrop.discSize as N, drift, 0, float(0.15).add((landBackdrop.forest as N).mul(0.15)), (vec3 as N)(landBackdrop.blot)).mul(landBackdrop.discs);
  // The forest's second layer: smaller, denser discs, emerald, reaching lower, drifting slower.
  const far = discs((landBackdrop.discSize as N).mul(0.5), drift.mul(0.5), 17, float(0.5), (vec3 as N)(landBackdrop.mid).mul(1.6)).mul(landBackdrop.forest).mul(0.7);
  const painted = (sRGBTransferEOTF as N)(mix(base, blot, blots)).add(near.add(far).mul(2.4));
  const plated = plateSoft().add(lensDiscs(1.6, 0, 0.32).add(lensDiscs(0.7, 17, 0.18)).mul(1.6));
  return mix(painted, plated, landBackdrop.plate);
}
