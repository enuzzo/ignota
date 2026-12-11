import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { buildFringe, type Fringe } from './fringe';
import { fog, rangeFogFactor, uniform } from 'three/tsl';
import type { Palette } from '../creature/palette';
import { growMoss, type Moss } from './moss';
import { buildGround, SURFACES, type Ground, type Surface } from './ground';
import { setSoilLook } from './soil';
import { LAND_RIGS, landBackdropNode, landHazeNode, setLandBackdrop, type LandRig } from './land';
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
let fringe: Fringe | null = null;
let mossShare = 1;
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
export function enterLand(palette: Palette, radius: number, lowest: number, surfaceUnit: number, seed: number, shadowSize: number, rigFor?: keyof typeof LAND_RIGS, own?: { backdrop?: Partial<LandRig>; relief?: number; detail?: number; sink?: number; surface?: Surface }): Surface {
  if (savedKeyColour === null) savedKeyColour = key.color.getHex();
  dropMoss();
  // A subject may ask for its own light (glowing flora at night, desert maws in low sun).
  rigName = forced ?? rigFor ?? 'B';
  reach = radius;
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
  setLandBackdrop({ ...r, ...own?.backdrop });
  // The haze is the backdrop itself, seen through the air: the far ground melts into exactly what
  // lies behind it, with no line where the bed ends. A forest or rock backdrop (flora tuft, maw) is
  // too dear to run on every fogged moss fragment (it halved the WebGL frame rate): there the haze
  // is its gradient only, read at the same screen point.
  const haze = own?.backdrop?.forest || own?.backdrop?.rocks || own?.backdrop?.plate ? landHazeNode() : landBackdropNode();
  scene.fogNode = (fog as N)(haze, (rangeFogFactor as N)(fogRange.near, fogRange.far));

  if (ground) { scene.remove(ground.mesh); ground.dispose(); }
  const surface = own?.surface ?? SURFACES[Math.min(Math.floor(surfaceUnit * SURFACES.length), SURFACES.length - 1)];
  // The ground cover's look follows the floor: dry desert on crust and sand, forest moss elsewhere.
  setSoilLook(surface === 'crust' || surface === 'sand' ? 'desert' : 'moss');
  ground = buildGround(surface, radius * 7, seed, own?.relief ?? 1, own?.detail ?? 1);
  // A subject with its own ground cover sets the bed just under its feet (`sink`, world units).
  ground.mesh.position.y = own?.sink !== undefined ? lowest - own.sink : lowest + radius * 0.02;
  ground.setContact(0, 0, radius * 0.35);
  scene.add(ground.mesh);
  // The blurred floor between the lens and the subject.
  dropFringe();
  fringe = buildFringe(seed, surface === 'crust' || surface === 'sand', radius * 1.2);
  fringe.setShare(mossShare);
  scene.add(fringe.group);
  refreshLand();
  return surface;
}

/** Back to water: the studio puts its own rig and backdrop back. */
export function leaveLand(palette: Palette, radius: number, shadowSize: number) {
  dropMoss();
  dropFringe();
  if (ground) { scene.remove(ground.mesh); ground.dispose(); ground = null; }
  setHabitat('aquatic');
  if (savedKeyColour !== null) key.color.setHex(savedKeyColour);
  scene.fogNode = null;
  setStudio(palette);
  fitShadow(radius, shadowSize);
}

/** Each frame: the haze starts behind the animal and swallows the ground's far edge. */
export function updateLand(cameraDistance: number, camera?: PerspectiveCamera, target?: Vector3) {
  if (!ground) return;
  fogRange.near.value = cameraDistance + reach * 1.5;
  fogRange.far.value = cameraDistance + reach * 7;
  if (fringe && camera && target) fringe.place(camera, target, ground.mesh.position.y);
}

function dropFringe() {
  if (!fringe) return;
  scene.remove(fringe.group);
  fringe.dispose();
  fringe = null;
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
  fringe?.setShare(share);
}
