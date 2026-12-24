import { cos, normalize, sin, smoothstep, vec3 } from 'three/tsl';
import type { N } from '../tsl';

/**
 * The two winglets of a sea angel (docs/library/soft-bodies.md). They row up and down, and both strokes push:
 * the front edge leads each of them, so the blade turns over at every reversal and always drives water
 * towards the tail. The tip comes after the root, so the wing bends against the way it goes, and seen
 * from the side it writes a figure of eight, fore and aft twice in a beat.
 *
 * A point keeps its distance from the line it hinges on, along the flank, and never swings past the
 * upright: so no wing can enter the trunk it grows from, nor the wing on the other side.
 */

/** The animal hangs in the water with its head up by this angle. Its side is z, always. */
export const LEAN = 0.6;
/** A point of a wing says so in the slot that tells the place along a body: WING plus how far back it is on the blade (0..1, one more for a second pair). */
export const WING = 10;
/** Half the arc, a little more of it above; how late the tip and the back edge come (radians of the beat); the eight. */
const ARC = 0.92, LIFT = 0.1, TIP = 0.95, BACK = 0.85, EIGHT = 0.15;

const ahead = vec3(Math.cos(LEAN), Math.sin(LEAN), 0), above = vec3(-Math.sin(LEAN), Math.cos(LEAN), 0);

/** Where a point of a wing is, and which way its skin looks. `root`: its place on the hinge, `v`: 0 there, 1 at the tip, `clock` in radians. */
export function wingPoint(p: N, normal: N, u: N, root: N, v: N, clock: N): { point: N; normal: N } {
  const d = p.sub(root).toVar() as N, side = root.z.sign() as N, r = d.z.mul(side).toVar() as N, back = u.sub(WING) as N;
  // What lies in the flank stays there: the blade bends over the first tenth of its length, it has no pin.
  const hinge = smoothstep(0, 0.1, v).toVar() as N;
  const beat = clock.sub(v.mul(TIP)).sub(back.mul(BACK)).toVar() as N, turn = sin(beat).mul(ARC).add(LIFT).mul(hinge).toVar() as N;
  const c = cos(turn).toVar() as N, s = sin(turn).toVar() as N;
  const out = vec3(0, 0, side).mul(c).add((above as N).mul(s)).toVar() as N, up = (above as N).mul(c).sub(vec3(0, 0, side).mul(s)).toVar() as N;
  const eight = sin(beat.mul(2)).mul(EIGHT).mul(r).mul(hinge) as N;
  const point = root.add(out.mul(r)).add(up.mul(dot3(d, above as N))).add((ahead as N).mul(dot3(d, ahead as N).add(eight))) as N;
  // The blade twists because its back edge comes late: its skin turns with it, the more the further out.
  const twist = cos(beat).mul(ARC * 0.9).mul(v).mul(smoothstep(0, 0.2, v)) as N;
  const face = normalize(up.sub((ahead as N).mul(twist)).add(out.mul(twist.mul(TIP)))) as N;
  const way = dot3(normal, above as N) as N;
  const skin = normalize(face.mul(way).add(out.mul(normal.z.mul(side))).add((ahead as N).mul(dot3(normal, ahead as N)))) as N;
  return { point, normal: skin };
}
const dot3 = (a: N, b: N): N => a.x.mul(b.x).add(a.y.mul(b.y)).add(a.z.mul(b.z)) as N;

/** What the strokes do to the animal that beats: it rises a little on each of them, so twice in a beat. */
export const heave = (clock: N): N => (ahead as N).mul(sin(clock.mul(2).sub(0.8)).mul(0.05)) as N;
