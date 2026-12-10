import { Vector3, type Node } from 'three/webgpu';
import { fog, rangeFogFactor, uniform } from 'three/tsl';
import type { Palette } from '../creature/palette';
import { buildGround, SURFACES, type Ground, type Surface } from './ground';
import { LAND_RIGS, landBackdrop, landBackdropNode, setLandBackdrop, type LandRig } from './land';
import { fill, fitShadow, key, scene, setStudio, studio } from './stage';
import type { N } from '../tsl';

/**
 * Switches the set between water and land. On land the animal stands on a ground fixed in the
 * world, the studio rig takes the land rig's numbers, the backdrop becomes the far forest floor
 * and a haze fades the ground's far edge into it. Leaving land puts every number back as the
 * studio left it, so the aquatic picture is exactly what it was.
 *
 * Kept out of stage.ts (the studio session's file): it only sets what stage.ts exports.
 */

const query = new URLSearchParams(location.search);
const forced = (['A', 'B', 'C'] as const).find((k) => k === query.get('terra'));
/** The land rig in use. 'A' until the owner's choice lands; ?terra= forces one to compare. */
let rigName: keyof typeof LAND_RIGS = forced ?? 'A';

type StudioNumbers = Pick<typeof studio, 'keyFrom' | 'keyDistance' | 'keySize' | 'keyLight' | 'backFrom' | 'backLight' | 'environment' | 'keySoft' | 'backSoft'>;
let saved: { studio: StudioNumbers; keyColour: number; background: Node | null } | null = null;
let ground: Ground | null = null;
const fogRange = { near: uniform(10), far: uniform(40) };
let reach = 2.2;

export const land = {
  get active() { return ground !== null; },
  get ground() { return ground; },
};

function rig(): LandRig { return LAND_RIGS[rigName]; }

/** Applies the land rig's lamps (again after anything that re-placed the rig, such as a tier change). */
export function refreshLand() {
  if (!ground) return;
  const r = rig();
  fill.color.set(r.sky);
  fill.groundColor.set(r.bounce);
  fill.intensity = r.fill;
}

/**
 * Puts the set on land for a creature of radius `radius` whose lowest point at rest is at
 * `lowest` (group space, upright). `surfaceUnit` picks the ground; `key` seeds its relief.
 */
export function enterLand(palette: Palette, radius: number, lowest: number, surfaceUnit: number, seed: number, shadowSize: number): Surface {
  if (!saved) {
    saved = {
      studio: { keyFrom: studio.keyFrom.clone(), keyDistance: studio.keyDistance, keySize: studio.keySize, keyLight: studio.keyLight, backFrom: studio.backFrom.clone(), backLight: studio.backLight, environment: studio.environment, keySoft: studio.keySoft, backSoft: studio.backSoft },
      keyColour: key.color.getHex(),
      background: scene.backgroundNode ?? null,
    };
  }
  reach = radius;
  const r = rig();
  setStudio({ ...palette, night: false });
  Object.assign(studio, { keyFrom: r.keyFrom.clone(), keyDistance: r.keyDistance, keySize: r.keySize, keyLight: r.keyLight, backFrom: r.backFrom.clone(), backLight: r.backLight, environment: r.environment, keySoft: 1.4, backSoft: 1.2 });
  key.color.set(r.keyColour);
  fitShadow(radius, shadowSize);
  setLandBackdrop(r);
  scene.backgroundNode = landBackdropNode();
  scene.fogNode = (fog as N)(landBackdrop.low, (rangeFogFactor as N)(fogRange.near, fogRange.far));

  if (ground) { scene.remove(ground.mesh); ground.dispose(); }
  const surface = SURFACES[Math.min(Math.floor(surfaceUnit * SURFACES.length), SURFACES.length - 1)];
  ground = buildGround(surface, radius * 7, seed);
  ground.mesh.position.y = lowest + radius * 0.02;
  ground.setContact(0, 0, radius * 0.35);
  scene.add(ground.mesh);
  refreshLand();
  return surface;
}

/** Back to water: every studio number as it was. */
export function leaveLand(palette: Palette, radius: number, shadowSize: number) {
  if (ground) { scene.remove(ground.mesh); ground.dispose(); ground = null; }
  if (!saved) return;
  Object.assign(studio, { ...saved.studio, keyFrom: saved.studio.keyFrom.clone(), backFrom: saved.studio.backFrom.clone() });
  key.color.setHex(saved.keyColour);
  scene.backgroundNode = saved.background;
  scene.fogNode = null;
  setStudio(palette);
  fitShadow(radius, shadowSize);
}

/** Each frame: the haze starts behind the animal and swallows the ground's far edge. */
export function updateLand(cameraDistance: number) {
  if (!ground) return;
  fogRange.near.value = cameraDistance + reach * 1.5;
  fogRange.far.value = cameraDistance + reach * 7;
}

/** The camera's usual direction on land: low, at the height of a beetle, a little above the ground. */
export const LAND_VIEW = new Vector3(0.3, 0.2, 1);
