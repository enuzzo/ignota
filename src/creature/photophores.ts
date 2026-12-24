import { Color } from 'three/webgpu';
import { dot, exp, floor, fract, length, max, min, smoothstep, step, uniform, vec3 } from 'three/tsl';
import { oklch } from './palette';
import type { N } from '../tsl';
import { shared } from './wardrobe';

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
export const photo = shared({
  /** Share of lattice cells holding a point: 0 for an animal without them. */
  amount: uniform(0),
  /** Cell size, world units: set per creature from its size. */
  cell: uniform(0.04),
  /** Light of a point at its core, linear, unclamped. */
  power: uniform(3),
  tint: uniform(new Color(1, 1, 1)),
});

/** Units of the gene above this carry no photophores: about two animals in five have none. */
const NONE = 0.4;
const own = shared({ reach: 2, share: 0 });

function apply() {
  // About 2 percent of the animal per cell: a few hundred points over a body.
  photo.cell.value = own.reach * 0.02;
  photo.amount.value = own.share;
}

/**
 * Per creature, from its pattern gene `stars` and its palette. In dark water they are the
 * brightest thing on the animal; in pale water they read as pale points, lit a little.
 */
export function setPhotophores(stars: number, night: boolean, tip: Color) {
  own.share = stars < NONE ? 0 : 0.4 + 0.5 * ((stars - NONE) / (1 - NONE));
  photo.power.value = night ? 2.8 + stars * 1.6 : 1;
  // Pale gold-white, as in lanternfish and the references, leaning two fifths of the way to the accent.
  const white = oklch(0.96, 0.045, 88);
  photo.tint.value.copy(white).lerp(tip, 0.42);
  apply();
}

export function setPhotoReach(r: number) {
  own.reach = r;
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
  // In drifts, not evenly: crowded here, none there.
  const drift = q.x.mul(0.31).sin().mul(q.y.mul(0.27).add(1.3).sin()).add(q.z.mul(0.29).add(q.x.mul(0.11)).sin()).mul(0.5);
  const lit = step(hash(i.add(vec3(7.1, 3.3, 1.9))), (photo.amount as N).mul(smoothstep(-0.75, 0.6, drift)));
  const centre = vec3(hash(i), hash(i.add(vec3(17.3, 5.1, 9.7))), hash(i.add(vec3(3.7, 29.1, 13.3)))).mul(0.5).add(0.25);
  const size = hash(i.add(vec3(41.9, 11.3, 23.7)));
  const d = length(f.sub(centre)).mul(cell);
  // Most are pinpoints, a few are large: 5 to 17 percent of a cell. Never under a pixel, and dimmer
  // by the area they grew.
  const r0 = cell.mul(size.pow(3).mul(0.12).add(0.05));
  const r = max(r0, (px as N).mul(1.1));
  const keep = min(r0.div(r), 1).pow(2);
  // An organ sits in the flesh, not on it: a small heart, and the tissue round it lit by it.
  const core = exp(d.div(r).pow(2).mul(-3.2)), wide = max(r0.mul(2.6), (px as N).mul(1.5));
  // It dies before the wall of its cell, where the next cell knows nothing of it.
  const side = min(f, (f as N).oneMinus()) as N, wall = min(min(side.x, side.y), side.z) as N;
  const halo = exp(d.div(wide).pow(2).negate()).mul(0.07).mul(min(r0.mul(2.6).div(wide), 1).pow(2)).mul(smoothstep(0, 0.22, wall));
  const strength = size.mul(0.6).add(0.55);
  return core.mul(keep).add(halo).mul(lit).mul(strength).mul(photo.power);
};

/** Their light as a colour, to add to a material's emissive. */
export const photophoreLight = (p: N, px: N): N => (photo.tint as N).mul(photophores(p, px));
