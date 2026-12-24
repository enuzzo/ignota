import { Vector3 } from 'three/webgpu';
import { abs, float, mix, mx_noise_float, positionWorld, pow, uniform, vec3 } from 'three/tsl';
import { sway } from '../motion/sway';
import type { N } from '../tsl';
import { shared } from '../creature/wardrobe';

/**
 * Shallow, sunlit water: what the pale (day) studio becomes (docs/SHALLOW-LIGHT.md).
 *
 * Under water a wet surface barely reflects: tissue (refractive index about 1.36 to 1.40) against
 * sea water (1.34) sends back well under a tenth of a percent at normal incidence, against 2 to 3
 * percent in air. What a macro photographer sees on a pale anemone in two metres of water is
 * coloured, translucent flesh lit from above by the sun through the surface, a blue-cyan fill from
 * the water column all round, and at most a faint, broad sheen; the sun's light wanders over it
 * in slow caustic dapples. The dark (night) studio and land keep their own look: `shallow` is 0
 * there, and every term below falls back to what it was.
 */
export const water = {
  /** The sun's share of the key in pale water: the water column carries more of the fill. */
  key: 0.9,
  /** 1 in pale water (aquatic and not night), 0 elsewhere. Set by the stage. */
  shallow: uniform(0),
  /** Size of a caustic cell, world units: set from the subject's size. */
  cell: uniform(3),
  /** What a surface keeps of its reflections in shallow water: specular, wet film, sheen. */
  specular: uniform(0.2),
  film: uniform(0.12),
  sheen: uniform(0.35),
  /** Extra light through thin flesh (forward scattering of the sun from above). */
  glow: uniform(1.3),
  /** Contrast of the caustic dapples. */
  dapple: uniform(1.4),
};

/** Where an anchored animal lives, for its rock (reefRock.ts) and for its own stone. Set by `settle` (anchorage.ts). */
export const site = shared({
  /** 1 when it stands on its rock: the stone it grew on goes quiet with the rock. */
  hush: uniform(0),
  /** Where it holds on, in the world, and how large it is. */
  foot: uniform(new Vector3()), reach: uniform(1),
  sponge: uniform(new Vector3(0.42, 0.15, 0.04)), sand: uniform(new Vector3(0.36, 0.31, 0.24)),
});

/** Gain that is `inWater` in pale water and 1 elsewhere. */
export const underwater = (inWater: N): N => mix(float(1), inWater, water.shallow);

/**
 * What the water sends into the shade of stone: no rock under the sea is black, least of all in front of pale water.
 * `stone` is its colour before any shadow, `open` how much of the water it sees. The second part is the water between
 * the lens and the stone, which lights up even where the stone is dark.
 */
export const shadeOf = (stone: N, open: N): N => stone.mul(vec3(0.42, 0.8, 1)).mul(open.mul(0.6).add(0.4)).mul(underwater(float(2.3)).mul(0.34))
  .add(vec3(0.002, 0.0044, 0.0058).mul(underwater(float(2))));

/**
 * Where the key's soft box stands from the subject (from above, left and in front), and two axes across it.
 * The dapples are the surface's pattern projected along the light, so they slide over the animal as a whole;
 * an eye mirrors the box (creature/material.ts). The bracket of the lamps turns with the photographer.
 */
export const box = { toward: uniform(new Vector3()), across: uniform(new Vector3()), up: uniform(new Vector3()) };
export function aimBox(from: Vector3, turn: number) {
  const toward = box.toward.value.copy(from).applyAxisAngle(Y, turn).normalize();
  box.across.value.crossVectors(Y, toward).normalize();
  box.up.value.crossVectors(toward, box.across.value);
}
const Y = new Vector3(0, 1, 0);
aimBox(new Vector3(-4.5, 6.2, 3.2), 0);

/**
 * Caustic dapples on the sun's light, a gain from 0.85 in the troughs to about 1.5 on the lines.
 * In two metres of water the caustic network has cells of 5 to 20 cm, so across a macro frame a
 * few centimetres wide it is
 * one or two soft bright bands drifting slowly, never a fine net. Ridges of two slow noise fields
 * moving against each other make a net of soft lines.
 */
export function caustics(p: N = positionWorld): N {
  const u = p.dot(box.across).div(water.cell);
  const v = p.dot(box.up).div(water.cell);
  const t = (sway.time as N).mul(0.07);
  const a = mx_noise_float(vec3(u, v, t));
  const b = mx_noise_float(vec3(u.mul(1.7).add(3.1), v.mul(1.7).sub(1.3), t.mul(1.4).add(5)));
  const ridge = pow(float(1).sub(abs(a.add(b.mul(0.5)))).clamp(0, 1), 4);
  // Bright lines over a floor a little under 1: real caustics gather light into lines and leave
  // shallow troughs, and a close-up that falls in a trough must not go dark.
  return mix(float(1), ridge.mul(water.dapple).mul(0.45).add(0.85), water.shallow);
}
