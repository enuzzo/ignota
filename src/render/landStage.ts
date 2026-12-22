import { Vector3 } from 'three/webgpu';
import { understory } from './understory';
import { lensUniforms } from './lens';
import { fog, rangeFogFactor, uniform } from 'three/tsl';
import type { Palette } from '../creature/palette';
import { growMoss, type Moss } from './moss';
import { buildGround, SURFACES, type Ground, type Surface } from './ground';
import { setSoilLook, type SoilColours } from './soil';
import { LAND_RIGS, aimLandBackdrop, landBackdropNode, setLandBackdrop, type LandRig } from './land';
import { fill, fitShadow, key, scene, setHabitat, setStudio } from './stage';
import type { N } from '../tsl';

/**
 * Switches the set between water and land. On land the animal stands on a ground fixed in the
 * world, the studio rig takes the land rig's numbers, the backdrop becomes the far forest floor
 * and a haze fades the ground's far edge into it. Leaving land puts every number back as the
 * studio left it, so the aquatic picture is exactly what it was.
 *
 * The studio's own switch (stage.ts setHabitat) swaps rig numbers, backdrop and shadow cover;
 * this file adds the ground, the haze, the key's colour and the ground bounce.
 */

const query = new URLSearchParams(location.search);
const forced = (['A', 'B', 'C'] as const).find((k) => k === query.get('terra'));
/** The land rig in use: B, low sun from behind (owner's choice, 2026-12-11); ?terra= forces one. */
let rigName: keyof typeof LAND_RIGS = forced ?? 'B';

let savedKeyColour: number | null = null;
let ground: Ground | null = null;
let moss: Moss | null = null;
let foliage: ReturnType<typeof understory> | null = null;
let mossShare = 1;
const fogRange = { near: uniform(10), far: uniform(40) };
let reach = 2.2;

export const land = {
  get active() { return ground !== null; },
  get ground() { return ground; },
};

/** Changes the subject asked for on top of the rig (its own hour of the day). */
let ownLight: Partial<LandRig> | undefined;

function rig(): LandRig { return { ...LAND_RIGS[rigName], ...ownLight }; }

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
export function enterLand(palette: Palette, radius: number, lowest: number, surfaceUnit: number, seed: number, shadowSize: number, rigFor?: keyof typeof LAND_RIGS, own?: { view?: Vector3; backdrop?: Partial<LandRig>; relief?: number; detail?: number; sink?: number; surface?: Surface; light?: Partial<LandRig>; soil?: Partial<SoilColours>; foliage?: [string, string, string, string] }): Surface {
  if (savedKeyColour === null) savedKeyColour = key.color.getHex();
  dropMoss();
  // A subject may ask for its own light (glowing flora at night, desert maws in low sun).
  rigName = forced ?? rigFor ?? 'B';
  ownLight = own?.light;
  reach = radius;
  lensUniforms.inverseLandRadius.value = 1 / Math.max(.01, radius);
  const r = rig();
  setStudio({ ...palette, night: false });
  setHabitat('terrestrial', {
    rig: { keyFrom: r.keyFrom, keyDistance: r.keyDistance, keySize: r.keySize, keyLight: r.keyLight, backFrom: r.backFrom, backLight: r.backLight, environment: r.environment, keySoft: 1.4, backSoft: 1.2 },
    backdrop: landBackdropNode(),
    // The contact shadow only has to reach the ground just round the foot: a tight cover keeps it crisp.
    cover: 1.6,
  });
  key.color.set(r.keyColour);
  fitShadow(radius, shadowSize);
  if (ground) { scene.remove(ground.mesh); ground.dispose(); }
  const surface = own?.surface ?? SURFACES[Math.min(Math.floor(surfaceUnit * SURFACES.length), SURFACES.length - 1)];
  const dry = surface === 'crust' || surface === 'sand';
  const night = rigName === 'N' || rigName === 'C';
  setLandBackdrop({ ...r, ...own?.backdrop }, dry, night, own?.view ?? LAND_VIEW);
  scene.fogNode = (fog as N)(landBackdropNode(), (rangeFogFactor as N)(fogRange.near, fogRange.far));

  // The ground cover's look follows the floor: dry desert on crust and sand, forest moss elsewhere.
  setSoilLook(dry ? 'desert' : 'moss', own?.soil);
  ground = buildGround(surface, radius * 7, seed, own?.relief ?? 1, own?.detail ?? 1);
  // A subject with its own ground cover sets the bed just under its feet (`sink`, world units).
  ground.mesh.position.y = own?.sink !== undefined ? lowest - own.sink : lowest + radius * 0.02;
  ground.setContact(0, 0, radius * 0.35);
  scene.add(ground.mesh);
  dropFoliage();
  foliage = understory(seed, dry, night, own?.foliage);
  foliage.mesh.scale.setScalar(radius);
  foliage.mesh.position.y = ground.mesh.position.y;
  scene.add(foliage.mesh);
  refreshLand();
  return surface;
}

/** Back to water: the studio puts its own rig and backdrop back. */
export function leaveLand(palette: Palette, radius: number, shadowSize: number) {
  dropMoss();
  dropFoliage();
  lensUniforms.inverseLandRadius.value = 0;
  if (ground) { scene.remove(ground.mesh); ground.dispose(); ground = null; }
  setHabitat('aquatic');
  if (savedKeyColour !== null) key.color.setHex(savedKeyColour);
  scene.fogNode = null;
  setStudio(palette);
  fitShadow(radius, shadowSize);
}

/** Each frame: the haze starts behind the animal and swallows the ground's far edge. */
export function updateLand(cameraDistance: number, azimuth: number, polar: number) {
  aimLandBackdrop(azimuth, polar);
  fogRange.near.value = cameraDistance + reach * 1.5;
  fogRange.far.value = cameraDistance + reach * 7;
}

function dropFoliage() {
  if (!foliage) return;
  scene.remove(foliage.mesh);
  foliage.dispose();
  foliage = null;
}

/** The camera's usual direction on land: low, at the height of a beetle, a little above the ground. */
export const LAND_VIEW = new Vector3(0.3, 0.2, 1);

function dropMoss() {
  if (!moss) return;
  scene.remove(moss.group);
  moss.dispose();
  moss = null;
}

/**
 * Lays the moss cushion (moss.ts) on the ground under a subject that brings no ground cover of
 * its own: its foot spans `footRadius`, its lowest point sits at `lowest`, `scale` its reach.
 */
export function layMoss(seed: number, scale: number, footRadius: number, lowest: number) {
  dropMoss();
  moss = growMoss(seed, scale, footRadius);
  moss.group.position.y = lowest;
  moss.setShare(mossShare);
  scene.add(moss.group);
}

/** The quality tier's share of the moss's shoots, stones and drops. */
export function setMossShare(share: number) {
  mossShare = share;
  moss?.setShare(share);
}
