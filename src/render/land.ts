import { Color, Vector3 } from 'three/webgpu';
import { float, floor, fract, hash, length, mix, mx_fractal_noise_float, screenSize, screenUV, smoothstep, uniform, vec2, vec3 } from 'three/tsl';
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
  // Dusk in the desert (2026-12-11, for the maw): the sun gone, a big soft pink sky behind and
  // above, a cool blue fill, no hard shadows, only the cracks dark.
  D: {
    keyFrom: new Vector3(-3, 4, -4), keyDistance: 6, keySize: 5, keyLight: 3.2, keyColour: '#ffc9b0',
    backFrom: new Vector3(2, 3, -6), backLight: 1.6, environment: 0.5,
    sky: '#a9b4d0', bounce: '#7a4a30', fill: 0.6,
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
};

export function setLandBackdrop(rig: LandRig) {
  landBackdrop.low.value.set(rig.low);
  landBackdrop.high.value.set(rig.high);
  landBackdrop.blot.value.set(rig.blot);
  landBackdrop.discs.value = rig.discs ?? 0;
  landBackdrop.discSize.value = rig.discSize ?? 1;
  landBackdrop.warm.value.set(rig.warm ?? rig.blot);
  landBackdrop.rocks.value = rig.rocks ?? 0;
  landBackdrop.rock.value.set(rig.rock ?? rig.low);
}

/**
 * The far ground and leaves: a gradient from the haze at the horizon up to brighter leaves, with
 * large soft blotches (out-of-focus leaves and gaps of light). Mixed in display values like a
 * painted card, then back to linear light. Its low colour is the haze the ground fades into.
 */
export function landBackdropNode(): N {
  const uv = screenUV as N;
  const low = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.low));
  const high = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.high));
  const blot = (sRGBTransferOETF as N)((vec3 as N)(landBackdrop.blot));
  const up = smoothstep(0.75, 0.0, uv.y);
  const n = (mx_fractal_noise_float as N)(vec3(uv.x.mul(2.2), uv.y.mul(1.6), 7.7), 2).mul(0.5).add(0.5);
  const blots = smoothstep(0.55, 0.85, n).mul(up).mul(0.6);
  let base = mix(low, high, up.mul(float(0.85)));
  // Far rocks: two soft masses rising from the horizon, a gap between them where the sky shows.
  const rockTone = mix((sRGBTransferOETF as N)((vec3 as N)(landBackdrop.rock)), blot, smoothstep(0.4, 0.62, uv.x));
  const ridge = float(0.22).add((mx_fractal_noise_float as N)(vec3(uv.x.mul(1.3), 0.5, 3.3), 2).mul(0.3))
    .add(smoothstep(0.38, 0.52, uv.x).mul(smoothstep(0.75, 0.6, uv.x)).mul(0.3));
  base = mix(base, rockTone, smoothstep(ridge.sub(0.08), ridge.add(0.08), uv.y).mul(landBackdrop.rocks));
  // Discs: one at most per cell of a loose grid, each a soft-edged circle a little brighter at its
  // rim (the way a lens draws a far point of light), dimmer and larger towards the top.
  const aspect = (screenSize as N).x.div((screenSize as N).y);
  const p = vec2(uv.x.mul(aspect), uv.y).mul(float(7).div(landBackdrop.discSize));
  const id = floor(p), f = fract(p).sub(0.5);
  const h = hash(id.x.mul(13.1).add(id.y.mul(71.7)));
  const h2 = hash(id.x.mul(5.3).add(id.y.mul(19.9)).add(3.1));
  const r = h2.mul(0.18).add(0.16);
  const d = length(f.sub(vec2(h.sub(0.5), h2.sub(0.5)).mul(0.4)));
  const disc = smoothstep(r, r.mul(0.86), d).mul(smoothstep(r.mul(0.5), r, d).mul(0.25).add(0.75));
  // Only whole discs: a cell whose middle sits low enough for the ground's far edge to cut it stays dark.
  const middle = id.y.add(0.5).div(float(7).div(landBackdrop.discSize));
  const lit = disc.mul(smoothstep(0.4, 0.8, h)).mul(landBackdrop.discs).mul(h2.mul(0.5).add(0.5)).mul(smoothstep(0.15, 0.09, middle));
  const h3 = hash(id.x.mul(3.7).add(id.y.mul(41.3)).add(7.7));
  const tint = mix((vec3 as N)(landBackdrop.blot), (vec3 as N)(landBackdrop.warm), smoothstep(0.82, 0.86, h3));
  return (sRGBTransferEOTF as N)(mix(base, blot, blots)).add(tint.mul(lit.mul(2.4)));
}
