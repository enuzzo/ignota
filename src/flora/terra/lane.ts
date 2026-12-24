import { Vector3, Vector4 } from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Subject } from '../../creature/creature';
import type { N } from '../../tsl';
import { clamp01, ease } from './props';
import { STRIDE, type Weave } from './weave';

const { float, floor, select, uniformArray } = TSL as N;

/**
 * The hand that parts the grass. A place on land is composed for one side, its large things behind the
 * animal; walk round it and they stand between it and the lens. A photographer lying there presses down
 * what is in the way, no more than needed, and so does this: whatever stands in the lane from the lens to
 * the animal goes down into the floor until the line of sight to the feet passes over it. What stands
 * beside the lane stays, soft and near, and frames the picture.
 *
 * To the eye it is what a lens sees as it passes over things: they slide out of the bottom of the frame.
 * Nothing fades and nothing is cut. It follows from where the lens stands, so it needs no clock of its own.
 */
interface Standing {
  /** The places it is measured at, x and z in turn (weave space): one for a stone, several along a branch. */
  feet: number[];
  /** How far it reaches from there on every side, and its height. */
  wide: number;
  top: number;
}

/** Things of one place, at most: they are numbers in a uniform. */
const MOST = 256;
/** What is lower than this hides nothing: moss, pebbles, leaves that lie flat. */
const LOW = 0.07;
const depths: Vector4[] = Array.from({ length: MOST / 4 }, () => new Vector4());
let standing: Standing[] = [];

/** A new place, with nothing in it. */
export function clearLane() {
  standing = [];
  for (const d of depths) d.set(0, 0, 0, 0);
}

/**
 * All that was woven since vertex `from` goes down as one thing, by its number in the last vertex group
 * (`beat.y`, which nothing that lies round an animal uses). Without `feet` it stands on its own middle.
 */
export function stands(w: Weave, from: number, feet: number[]): number {
  if (standing.length >= MOST - 1) return 0;
  let top = 0;
  for (let i = from; i < w.count; i++) top = Math.max(top, w.data[i * STRIDE + 1]);
  if (top <= LOW) return 0;
  // Only what is high counts: the foot of a stone and the tip of a bent blade hide nothing.
  let wide = 0;
  for (let i = from; i < w.count; i++) {
    const o = i * STRIDE;
    if (w.data[o + 1] < Math.max(LOW, top * 0.6)) continue;
    let near = Infinity;
    for (let k = 0; k < feet.length; k += 2) near = Math.min(near, Math.hypot(w.data[o] - feet[k], w.data[o + 2] - feet[k + 1]));
    wide = Math.max(wide, near);
  }
  const id = standing.push({ feet, wide, top });
  for (let i = from; i < w.count; i++) w.data[i * STRIDE + 29] = id;
  return id;
}

/** How far the thing with that number has gone down now. */
export const downOf = (id: number) => (id ? depths[(id - 1) >> 2].getComponent((id - 1) & 3) : 0);

/** The same, in the vertex stage. */
export const down = (id: N): N => {
  const k = id.sub(1).max(0), v = (uniformArray(depths, 'vec4') as N).element(floor(k.div(4)).toInt()).toVar(), c = k.mod(4);
  return select(id.lessThan(0.5), float(0), select(c.lessThan(0.5), v.x, select(c.lessThan(1.5), v.y, select(c.lessThan(2.5), v.z, v.w))));
};

/**
 * Makes way for `body` seen from `eye`, both in weave space, where the floor is at height 0. `spread` is
 * how far its legs reach to each side of its length.
 */
export function makeWay(body: Subject, eye: Vector3, spread: number) {
  const x = eye.x - body.at.x, z = eye.z - body.at.z, far = Math.max(0.01, Math.hypot(x, z)), tx = x / far, tz = z / far;
  const along = Math.abs(body.ahead.x * tx + body.ahead.z * tz), across = Math.abs(body.ahead.x * tz - body.ahead.z * tx), half = body.wide / 2;
  // How far the animal reaches towards the lens and to either side, and how the line of sight to its near feet rises.
  const near = Math.hypot(along * half, across * spread), side = Math.hypot(across * half, along * spread), rise = Math.max(0, eye.y) / Math.max(1, far - near);
  for (let i = 0; i < standing.length; i++) {
    const { feet, wide, top } = standing[i];
    let deep = 0;
    for (let k = 0; k < feet.length; k += 2) {
      const u = feet[k] - body.at.x, v = feet[k + 1] - body.at.z, ahead = u * tx + v * tz;
      if (ahead <= near) continue;
      // The lane narrows towards the lens, as sight does.
      const width = side * clamp01(1 - ahead / far) + wide, aside = Math.abs(u * tz - v * tx);
      deep = Math.max(deep, Math.max(0, top - LOW - Math.max(0, ahead - wide - near) * rise) * ease(near, near + 0.35, ahead) * ease(width + 0.5, width + 0.05, aside));
    }
    depths[i >> 2].setComponent(i & 3, deep);
  }
}
