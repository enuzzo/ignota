import { Color, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader, Vector2, Vector3 } from 'three/webgpu';
import { cameraProjectionMatrixInverse, cameraWorldMatrix, float, mix, screenUV, smoothstep, texture, uniform, vec2, vec4 } from 'three/tsl';
import forestPlate from '../flora/plates/forest.jpg';
import desertPlate from '../flora/plates/desert.jpg';
import nightPlate from '../flora/plates/night.jpg';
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
  /** Legacy palette hints accepted from the garden presets. */
  discs?: number;
  discSize?: number;
  warm?: string;
  forest?: number;
  mid?: string;
  /** Distant photograph and horizon offset. */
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
    // Green-gold sun through foliage.
    low: '#2c3416', high: '#a8923e', blot: '#ffd38a',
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
    low: '#04080c', high: '#0c1f2a', blot: '#1f6470',
  },
  // A broad dusk key at 37 degrees reaches into the trumpet throats. Keep
  // the other light low to pick out the chipped edges of the gravel.
  D: {
    keyFrom: new Vector3(-5.6, 4.8, -3.2), keyDistance: 6.5, keySize: 2.8, keyLight: 3.6, keyColour: '#ffe3d7',
    backFrom: new Vector3(5, 2.1, 2.9), backLight: 1.14, environment: 0.51,
    sky: '#b7c6d9', bounce: '#82624c', fill: 1.05,
    low: '#8a6f6c', high: '#f2a596', blot: '#7f8aa3',
  },
};

const floorTint = uniform(new Color());
const skyTint = uniform(new Color());
const daylight = uniform(0);
const plateCentre = uniform(new Vector2());
const period = 7 / 8;
const tiltShare = .14;
let horizon = 0;
let heading = 0;
const plateMap = texture(new Texture());
const plates = new Map<string, Texture>();

// The photographs are not panoramas. Blend the final eighth over the
// first once, before mip generation, so even fogged surfaces need one tap.
function closePanorama(plate: Texture) {
  const photo = plate.image as HTMLImageElement;
  const strip = document.createElement('canvas');
  strip.width = Math.round(photo.width * period);
  strip.height = photo.height;
  const ctx = strip.getContext('2d');
  if (!ctx) return;
  const fade = ctx.createLinearGradient(0, 0, photo.width - strip.width, 0);
  fade.addColorStop(0, '#000');
  fade.addColorStop(1, 'transparent');
  ctx.drawImage(photo, -strip.width, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, strip.width, strip.height);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(photo, 0, 0);
  plate.image = strip;
}

export function setLandBackdrop(rig: LandRig, dry: boolean, night: boolean, view: Vector3) {
  const url = rig.plate ?? (dry ? desertPlate : night ? nightPlate : forestPlate);
  let plate = plates.get(url);
  if (!plate) {
    plate = new TextureLoader().load(url, closePanorama);
    plate.wrapS = RepeatWrapping;
    plate.colorSpace = SRGBColorSpace;
    plates.set(url, plate);
  }
  plateMap.value = plate;
  // Keep the opening crop for each garden, including the lower desert view.
  heading = Math.atan2(view.x, view.z);
  horizon = 1.06 - (rig.plateLift ?? 0) - 2.12 * (1 - tiltShare) * view.y / view.length();
  floorTint.value.set(rig.low);
  skyTint.value.set(rig.high);
  // The green wash belongs to the forest photograph; a plate of its own keeps its own colours.
  daylight.value = !dry && !night && !rig.plate ? 1 : 0;
}

// One continuous lap per orbit. Use absolute angles so returning to a view
// always restores the same crop, even after several turns or a seed change.
export function aimLandBackdrop(azimuth: number, polar: number) {
  plateCentre.value.set(.512 / period + (azimuth - heading) / (2 * Math.PI),
    horizon - 2.12 * tiltShare * Math.cos(polar));
}

// The lens controls the crop, independently of the orbit. The real world
// ray still governs the fade to the floor in both the sky and the ground fog.
export function landBackdropNode(): N {
  const uv = screenUV as N;
  const view = (cameraProjectionMatrixInverse as N).mul(vec4(uv.x.mul(2).sub(1), float(1).sub(uv.y.mul(2)), 1, 1)).xyz.normalize();
  const ray = (cameraWorldMatrix as N).mul(vec4(view, 0));
  const across = plateCentre.x.sub(view.x.mul(2));
  const height = plateCentre.y.add(view.y.mul(2.12)).clamp(.03, .97);
  const image = (plateMap as N).sample(vec2(across, height)).level(3.8).rgb;
  // Daylight through the same trees, preserving the leaf gaps in the photo.
  const sun = image.g.mul(1.8).add(image.b.mul(.8)).add(.035);
  const woods = mix(image, skyTint.mul(sun).add(floorTint.mul(.36)), daylight);
  return mix(floorTint, woods, smoothstep(-.42, -.12, ray.y));
}
