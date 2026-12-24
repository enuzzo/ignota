import { Vector3 } from 'three/webgpu';
import { crustRelief, cushion, cushionRise, cushions } from '../../render/terrain';
import type { CarpetOptions } from '../carpet';
import { sharedBy } from '../../creature/wardrobe';
import { STRIDE, type Weave } from './weave';

/**
 * The ground under an animal's feet: one height for every place of the floor, in weave space (the
 * space the animal and its bones live in). It is the floor's own relief, the moss as far as a
 * light foot sinks into it, and the top of every solid thing woven on it (stones, bark, twigs,
 * leaves), taken from the woven triangles themselves, so what is stood on is what is seen.
 *
 * There is one ground, as there is one set of bones: that of the last specimen built. It is laid
 * after the family's builder has run and before `draw`, so read it in `draw` or `animate`, never
 * in the builder's own body.
 */
const HALF = 2.8, CELL = 0.02, SIDE = Math.round((2 * HALF) / CELL) + 1;
/** Heights at the lattice points. NaN: not asked for yet. */
let heights = new Float32Array(SIDE * SIDE).fill(NaN);
/** 1 where something woven was laid over the lattice point. */
let laid = new Uint8Array(SIDE * SIDE);

/** Something that stands on the floor and cannot be stepped on: a circle to keep clear of, and how high it reaches. */
export interface Obstacle { x: number; z: number; r: number; top: number }
/** All of them, in weave space. None lies where the animal says it walks (`Species.way`). */
export let obstacles: Obstacle[] = [];

let floor: (x: number, z: number) => number = () => 0;

sharedBy({ keep: () => ({ heights, laid, obstacles, floor }), wear: (kept) => { ({ heights, laid, obstacles, floor } = kept); } });

/** A new floor, bare: the carpet's numbers, and the salt its moss grows by. */
export function layGround(o: Pick<CarpetOptions, 'shoots' | 'reach' | 'height' | 'plates'>, salt: number) {
  heights = new Float32Array(SIDE * SIDE).fill(NaN);
  laid = new Uint8Array(SIDE * SIDE);
  obstacles = [];
  Object.assign(cushions, { on: !o.plates && o.shoots > 0, x: 0, z: 0, turn: 0, salt, reach: o.reach, height: o.height });
  const mat = 0.4 * o.height * Math.min(1, o.shoots / 3000);
  floor = o.plates ? crustRelief : o.shoots > 0 ? (x, z) => cushionRise(x, z) + mat * Math.min(1, Math.max(0, (cushion(x, z) - 0.28) * 4)) : () => 0;
}

const known = (i: number, j: number) => {
  const k = j * SIDE + i, h = heights[k];
  return h === h ? h : (heights[k] = floor(i * CELL - HALF, j * CELL - HALF));
};

/** Height of the ground at (x, z): where a foot comes to rest. Cheap: a lookup, no allocation. */
export function groundAt(x: number, z: number): number {
  const u = (x + HALF) / CELL, v = (z + HALF) / CELL, i = Math.floor(u), j = Math.floor(v);
  if (!(i >= 0 && j >= 0 && i < SIDE - 1 && j < SIDE - 1)) return floor(x, z);
  const f = u - i, g = v - j;
  return (known(i, j) * (1 - f) + known(i + 1, j) * f) * (1 - g) + (known(i, j + 1) * (1 - f) + known(i + 1, j + 1) * f) * g;
}

/** True where something woven lies on the floor: nothing small grows or rests there. */
export function covered(x: number, z: number): boolean {
  const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL), k = j * SIDE + i;
  if (!(i >= 0 && j >= 0 && i < SIDE - 1 && j < SIDE - 1) || !(laid[k] || laid[k + 1] || laid[k + SIDE] || laid[k + SIDE + 1])) return false;
  return groundAt(x, z) > floor(x, z) + 0.004;
}

/** The ground's normal there, taken over `span` either way: a claw feels less than a belly. */
export function groundNormal(x: number, z: number, out: Vector3, span = 0.03): Vector3 {
  return out.set(groundAt(x - span, z) - groundAt(x + span, z), 2 * span, groundAt(x, z - span) - groundAt(x, z + span)).normalize();
}

/** The highest ground within `r` of a place: what a body must clear. */
export function groundOver(x: number, z: number, r: number): number {
  let top = groundAt(x, z);
  for (let i = 0; i < 8; i++) top = Math.max(top, groundAt(x + r * Math.cos(i * Math.PI / 4), z + r * Math.sin(i * Math.PI / 4)));
  return top;
}

/**
 * Takes the top of what was woven since index `from` into the ground: from now on it is stood on.
 * What a bone carries (the animal itself) never counts.
 */
export function treadOn(w: Weave, from: number) {
  const d = w.data;
  const raise = (i: number, j: number, y: number) => { if (i >= 0 && j >= 0 && i < SIDE && j < SIDE) { const k = j * SIDE + i; heights[k] = Math.max(known(i, j), y); laid[k] = 1; } };
  for (let q = from; q < w.index.length; q += 3) {
    const a = w.index[q] * STRIDE;
    if (d[a + 26] !== -1) continue;
    const b = w.index[q + 1] * STRIDE, c = w.index[q + 2] * STRIDE;
    const ax = (d[a] + HALF) / CELL, az = (d[a + 2] + HALF) / CELL, bx = (d[b] + HALF) / CELL, bz = (d[b + 2] + HALF) / CELL, cx = (d[c] + HALF) / CELL, cz = (d[c + 2] + HALF) / CELL;
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-9) continue;
    const i0 = Math.ceil(Math.min(ax, bx, cx)), i1 = Math.floor(Math.max(ax, bx, cx)), j0 = Math.ceil(Math.min(az, bz, cz)), j1 = Math.floor(Math.max(az, bz, cz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const g = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / area, h = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / area;
      if (g < -1e-6 || h < -1e-6 || g + h > 1 + 1e-6) continue;
      raise(i, j, d[a + 1] + (d[b + 1] - d[a + 1]) * g + (d[c + 1] - d[a + 1]) * h);
    }
  }
}
