import { Color } from 'three/webgpu';
import { dot, float, floor, fract, length, max, min, smoothstep, step, uniform, vec3 } from 'three/tsl';
import { oklch } from './palette';
import type { N } from '../tsl';

/**
 * Photophores: the fine bright points that stud the skin and veils of deep-water animals
 * (lanternfish, hatchetfish, firefly squid, the owner's deep-sea references of 2026-12-11).
 * Each is a tiny light organ a fraction of a millimetre across, scattered loosely, a little
 * different in size and strength from its neighbours. Being light, not pigment, they are
 * unclamped: out of focus each opens into a small disc of its own.
 *
 * One point at most per cell of a 3D lattice laid over rest coordinates (they never slide),
 * jittered inside the cell so the lattice never shows; the surface cuts each point's small
 * sphere, so points near the skin show whole and the rest show smaller or not at all, which is
 * the scatter of sizes a real field of photophores has. A point smaller than a pixel grows to the
 * pixel and dims by the same area, so a far animal shows a soft glitter, never a flicker.
 */
export const photo = {
  /** Share of lattice cells holding a point: 0 for an animal without them. */
  amount: uniform(0),
  /** Cell size, world units: set per creature from its size. */
  cell: uniform(0.04),
  /** Light of a point at its core, linear, unclamped. */
  power: uniform(3),
  tint: uniform(new Color(1, 1, 1)),
  /** Review switch: 0 draws the animals as before (`?fauna=prima`). */
  on: uniform(1),
};

const review = new URLSearchParams(location.search).get('fauna');
let refsOn = review !== 'prima';
photo.on.value = refsOn ? 1 : 0;

/** Whether the deep-sea round of 2026-12-11 is drawn (review pages switch it on a frozen pose). */
export const abyssOn = () => refsOn;
export function setFaunaRefs(on: boolean) {
  refsOn = on;
  photo.on.value = on ? 1 : 0;
}

/** Units of the gene above this carry no photophores: about two animals in five have none. */
const NONE = 0.4;
let reach = 2;
let share = 0;

function apply() {
  // About 2 percent of the animal per cell: a few hundred points over a body.
  photo.cell.value = reach * 0.02;
  photo.amount.value = share;
}

/**
 * Per creature, from its pattern gene `stars` and its palette. In dark water they are the
 * brightest thing on the animal; in pale water they read as pale points, lit a little.
 */
export function setPhotophores(stars: number, night: boolean, tip: Color) {
  share = stars < NONE ? 0 : 0.4 + 0.5 * ((stars - NONE) / (1 - NONE));
  photo.power.value = night ? 3.2 + stars * 2 : 1.1;
  // Pale gold-white, as in lanternfish and the references, leaning a fifth of the way to the accent.
  const white = oklch(0.96, 0.045, 88);
  photo.tint.value.copy(white).lerp(tip, 0.2);
  apply();
}

export function setPhotoReach(r: number) {
  reach = r;
  apply();
}

/** Hash of a lattice point without sine, 0..1 (as in micro.ts). */
const hash = (p: N): N => {
  const q0 = fract((p as N).mul(0.1031)) as N;
  const q = q0.add(dot(q0, q0.zyx.add(31.32))) as N;
  return fract(q.x.add(q.y).mul(q.z));
};

/** Light of the photophores at rest point `p` (world units), `px` a pixel there: 0 to `power`. */
export const photophores = (p: N, px: N): N => {
  const cell = photo.cell as N;
  const q = (p as N).div(cell);
  const i = floor(q);
  const f = fract(q);
  const lit = step(hash(i.add(vec3(7.1, 3.3, 1.9))), photo.amount as N);
  const centre = vec3(hash(i), hash(i.add(vec3(17.3, 5.1, 9.7))), hash(i.add(vec3(3.7, 29.1, 13.3)))).mul(0.5).add(0.25);
  const size = hash(i.add(vec3(41.9, 11.3, 23.7)));
  const d = length(f.sub(centre)).mul(cell);
  // Radius 7 to 17 percent of a cell; never under a pixel, and dimmer by the area it grew.
  const r0 = cell.mul(size.mul(0.1).add(0.07));
  const r = max(r0, (px as N).mul(0.9));
  const keep = min(r0.div(r), 1).pow(2);
  const core = float(1).sub(smoothstep(r.mul(0.35), r, d));
  // Each point a little brighter or dimmer than its neighbours.
  const strength = size.mul(0.6).add(0.55);
  return core.mul(keep).mul(lit).mul(strength).mul(photo.power).mul(photo.on);
};

/** Their light as a colour, to add to a material's emissive. */
export const photophoreLight = (p: N, px: N): N => (photo.tint as N).mul(photophores(p, px));
