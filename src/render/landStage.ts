import { Color, Vector3 } from 'three/webgpu';
import { lensUniforms } from './lens';
import { Fn, distance, dot, fog, normalWorld, positionWorld, rangeFogFactor, saturate, smoothstep, uniform } from 'three/tsl';
import type { Palette } from '../creature/palette';
import type { Moss } from './moss';
import type { Ground, Surface } from './ground';
import type { Bed, Plot } from './plot';
import { setSoilLook } from './soil';
import { LAND_RIGS, aimLandBackdrop, exposeLandBackdrop, landBackdropNode, plateOf, setLandBackdrop, type LandRig } from './land';
import { fill, fitShadow, key, renderer, rim, scene, setHabitat, setStudio } from './stage';
import { spreadCanopy } from './canopy';
import { settled } from './rehearse';
import { drawShelter, newShelter } from './shelter';
import { softShadowFilter } from './softShadow';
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
let mossShare = 1;
const fogRange = { near: uniform(10), far: uniform(40) };
// Places differ by uniforms only. A new node per specimen would have every shader of the land written again.
let air: { backdrop: N; haze: N } | null = null;
let reach = 2.2;

/**
 * The card a photographer holds beside the lens when the sun stands behind the animal: it sends a little of
 * that sun back into the face, and only there. It is part of the sky's fill, so it costs no lamp and no shadow.
 */
const card = { at: uniform(new Vector3()), toward: uniform(new Vector3(0, 0, 1)), wide: uniform(1), light: uniform(new Color(0, 0, 0)) };
/** Share of the sun a card gives back when the sun is right behind the animal. */
const CARD = 0.55;
const sky = (uniform(new Color()) as N).onRenderUpdate((_: unknown, self: N) => { self.value.copy(fill.color).multiplyScalar(fill.intensity); });
(fill as unknown as { colorNode: N }).colorNode = Fn(() => {
  const turned = saturate(dot(normalWorld as N, card.toward as N).mul(0.6).add(0.4));
  return sky.add((card.light as N).mul(turned.mul(turned)).mul(smoothstep(card.wide, (card.wide as N).mul(0.25), distance(positionWorld as N, card.at as N))));
})();

/** Holds the card to a face at `face`, seen from `eye`; it lights a ball `wide` across round it. */
export function holdCard(face: Vector3, eye: Vector3, wide: number) {
  const toward = card.toward.value.subVectors(eye, face).normalize();
  card.at.value.copy(face);
  card.wide.value = wide;
  // Nothing to give back when the sun already stands on the lens's side.
  const from = key.position, behind = -(from.x * toward.x + from.z * toward.z) / Math.max(1e-3, Math.hypot(from.x, from.z));
  card.light.value.copy(key.color).multiplyScalar(CARD * rig().keyLight * Math.min(1, Math.max(0, 0.5 + behind)));
}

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
  // The shade is lit by the sky and by the floor, in their hues: `fill` is their share of the sun.
  hueOf(fill.color.set(r.sky), 1);
  hueOf(fill.groundColor.set(r.bounce), 0.75);
  fill.intensity = r.fill * r.keyLight;
  // The studio's offsets were set for an animal in open water: on land they lifted every shadow
  // off the ground under a foot, and shaded each petal with its own far side.
  const s = reach / 2.2;
  key.shadow.normalBias = 0.022 * s;
  rim.shadow.normalBias = 0.022 * s;
  softShadowFilter.setLeaf(0.11 * s);
  // Sharp where a foot touches, open further off: the studio's least penumbra swallowed thin legs whole.
  softShadowFilter.setLeast(0.03 * s);
  spreadCanopy(r.leaves ?? 0, r.keyFrom, reach * 4.5);
}

/** The land's far world and its haze: made once, so that they can be asked for before the first visit. */
export const landAir = () => (air ??= { backdrop: landBackdropNode(), haze: (fog as N)(landBackdropNode(5), (rangeFogFactor as N)(fogRange.near, fogRange.far)) });

const lampsOf = (plot: Plot): LandRig => ({ ...LAND_RIGS[forced ?? plot.rig ?? 'B'], ...plot.light });
const isDry = (surface: Surface) => surface === 'crust' || surface === 'sand';

const isNight = (plot: Plot) => { const name = forced ?? plot.rig; return name === 'N' || name === 'C'; };

const hangFar = (plot: Plot) => setLandBackdrop({ ...lampsOf(plot), ...plot.backdrop }, isDry(plot.surface), isNight(plot), plot.view ?? LAND_VIEW, plot.seed, plot.foliage);

/** The photograph of the far world of a plot, asked for a little ahead. */
export const farPlate = (plot: Plot) => plateOf({ ...lampsOf(plot), ...plot.backdrop }, isDry(plot.surface), isNight(plot));

/** From the water nobody sees the land: its far world can be exposed before anyone goes there. */
export function exposeAhead(plot: Plot) {
  if (ground) return;
  hangFar(plot);
  exposeLandBackdrop(renderer, settled);
}

/** Puts the set on land for the creature that stands on this plot, on the bed laid for it (render/plot.ts). */
export function enterLand(palette: Palette, plot: Plot, bed: Bed, shadowSize: number) {
  if (savedKeyColour === null) savedKeyColour = key.color.getHex();
  clearBed();
  card.light.value.setScalar(0);
  // A subject may ask for its own light (glowing flora at night, desert maws in low sun).
  rigName = forced ?? plot.rig ?? 'B';
  ownLight = plot.light;
  reach = plot.reach;
  lensUniforms.inverseLandRadius.value = 1 / Math.max(.01, reach);
  const r = rig();
  setStudio({ ...palette, night: false });
  setHabitat('terrestrial', {
    rig: { keyFrom: r.keyFrom, keyDistance: r.keyDistance, keySize: r.keySize, keyLight: r.keyLight, backFrom: r.backFrom, backLight: r.backLight, environment: r.environment, keySoft: 1.4, backSoft: 1.2, keyAngle: 1.15 },
    backdrop: landAir().backdrop,
    // Room on the ground for the long shadow of a low sun.
    cover: 2.1,
  });
  key.color.set(r.keyColour);
  fitShadow(reach, shadowSize);
  const dry = isDry(plot.surface);
  hangFar(plot);
  scene.fogNode = landAir().haze;

  // The ground cover's look follows the floor: dry desert on crust and sand, forest moss elsewhere.
  setSoilLook(dry ? 'desert' : 'moss', plot.soil);
  ({ ground, moss } = bed);
  scene.add(ground.mesh);
  newShelter(reach, plot.lowest);
  refreshLand();
  if (!moss) return;
  moss.setShare(mossShare);
  scene.add(moss.group);
}

function clearBed() {
  if (moss) { scene.remove(moss.group); moss.dispose(); moss = null; }
  if (ground) { scene.remove(ground.mesh); ground.dispose(); ground = null; }
}

/** Back to water: the studio puts its own rig and backdrop back. */
export function leaveLand(palette: Palette, radius: number, shadowSize: number) {
  card.light.value.setScalar(0);
  clearBed();
  lensUniforms.inverseLandRadius.value = 0;
  key.shadow.normalBias = 0.1;
  rim.shadow.normalBias = 0.04;
  softShadowFilter.setLeaf(0);
  spreadCanopy(0, key.position, 1);
  setHabitat('aquatic');
  if (savedKeyColour !== null) key.color.setHex(savedKeyColour);
  scene.fogNode = null;
  setStudio(palette);
  fitShadow(radius, shadowSize);
}

/** Each frame: the haze starts behind the animal and swallows the ground's far edge. */
export function updateLand(cameraDistance: number, azimuth: number, polar: number) {
  aimLandBackdrop(azimuth, polar);
  exposeLandBackdrop(renderer, settled);
  drawShelter(renderer, scene, (o) => o === ground?.mesh);
  fogRange.near.value = cameraDistance + reach * 1.5;
  fogRange.far.value = cameraDistance + reach * 7;
}

/** The camera's usual direction on land: low, at the height of a beetle, a little above the ground. */
export const LAND_VIEW = new Vector3(0.3, 0.2, 1);

/** Keeps a colour's hue, softened by a third towards grey, at a given brightness. */
function hueOf(c: Color, level: number) {
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (l < 1e-4) return c.setScalar(level);
  return c.multiplyScalar(0.67 / l).addScalar(0.33).multiplyScalar(level);
}

/** The quality tier's share of the moss's shoots, stones and drops. */
export function setMossShare(share: number) {
  mossShare = share;
  moss?.setShare(share);
}

if (import.meta.env.DEV) Object.assign(window, { __land: { key, rim, fill, scene, refreshLand, softShadowFilter, spreadCanopy } });
