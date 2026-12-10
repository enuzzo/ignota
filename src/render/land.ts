import { Color, Vector3 } from 'three/webgpu';
import { float, mix, mx_fractal_noise_float, screenUV, smoothstep, uniform, vec3 } from 'three/tsl';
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
}

export const LAND_RIGS: Record<'A' | 'B' | 'C', LandRig> = {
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
    low: '#2a2012', high: '#b88a46', blot: '#ffd38a',
  },
  // Flash in the undergrowth: a close light near the lens, the background falling into night.
  C: {
    keyFrom: new Vector3(1.2, 4.6, 5), keyDistance: 3.4, keySize: 1.8, keyLight: 7.5, keyColour: '#fffaf2',
    backFrom: new Vector3(-2.5, 3, -6), backLight: 0.7, environment: 0.12,
    sky: '#000000', bounce: '#000000', fill: 0,
    low: '#06080a', high: '#141a12', blot: '#23301c',
  },
};

export const landBackdrop = {
  low: uniform(new Color()),
  high: uniform(new Color()),
  blot: uniform(new Color()),
};

export function setLandBackdrop(rig: LandRig) {
  landBackdrop.low.value.set(rig.low);
  landBackdrop.high.value.set(rig.high);
  landBackdrop.blot.value.set(rig.blot);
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
  const base = mix(low, high, up.mul(float(0.85)));
  return (sRGBTransferEOTF as N)(mix(base, blot, blots));
}
