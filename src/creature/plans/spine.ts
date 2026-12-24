import { CatmullRomCurve3, Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import type { Rigging } from '../../motion/rig';
import { sweep } from '../anatomy';
import type { Part } from '../parts';
import type { TissueSpec } from '../tissue';
import { clamp01, curve, type Dye, type LimbSpec } from './kit';
import { V } from './shared';
import type { MotionMode, Ring } from './types';

/** What the makers of swimming animals share: how one lies in the water, its spine, its trunk. */

export interface Make {
  parts: Part[]; rings: Ring[]; P: Genome['plan']; U(i: number, j?: number): number;
}
export interface Made { tissue: Omit<TissueSpec, 'dye'>; mode: MotionMode; dyes?: Dye[]; rig?: Rigging }

/**
 * How an animal lies in the water: its head turned `yaw` towards the lens, its back rolled `roll`
 * towards it, so that a broad animal shows its back and both its sides. `put` takes a place in the
 * animal's own terms (ahead, up, to its side) to the picture.
 */
export function lie(yaw: number, roll: number) {
  const ahead = V(Math.cos(yaw), 0, Math.sin(yaw)), up = V(0, Math.cos(roll), 0).addScaledVector(V(-Math.sin(yaw), 0, Math.cos(yaw)), Math.sin(roll)), back = ahead.clone().negate(), side = new Vector3().crossVectors(back, up);
  return { up, back, side, put: (x: number, y: number, z: number) => ahead.clone().multiplyScalar(x).addScaledVector(up, y).addScaledVector(side, z) };
}

/** A spine from head to tail with its half height and half width, and a place on or off it. `even`: equal steps of u are equal lengths, which a row of plates needs. */
export function spineOf(points: Vector3[], high: (u: number) => number, wide: (u: number) => number, over = V(0, 1, 0), even = false) {
  const line = even ? new CatmullRomCurve3(points, false, 'centripetal').getSpacedPoints(60) : curve(points, 60), n = line.length - 1;
  const at = (u: number) => {
    const k = clamp01(u) * n, i = Math.min(Math.floor(k), n - 1), f = k - i;
    const p = line[i].clone().lerp(line[i + 1], f), t = line[Math.min(i + 1, n)].clone().sub(line[Math.max(i - 1, 0)]).normalize();
    const side = new Vector3().crossVectors(t, over).normalize(), up = new Vector3().crossVectors(side, t);
    return { p, t, side, up };
  };
  return {
    line, high, wide, at, over,
    /** Off the spine at u: across and up in half widths and heights, back along it in world units. */
    off(u: number, across: number, up: number, back = 0) {
      const f = at(u);
      return f.p.addScaledVector(f.side, across * wide(u)).addScaledVector(f.up, up * high(u)).addScaledVector(f.t, back);
    },
    /** A direction in the frame at u: across, up, back. */
    dir(u: number, across: number, up: number, back: number) {
      const f = at(u);
      return f.side.multiplyScalar(across).addScaledVector(f.up, up).addScaledVector(f.t, back);
    },
  };
}
export type Spine = ReturnType<typeof spineOf>;

/** The trunk on a spine: `form` shapes its section (a is 0 on the back, a quarter turn on one side). */
export function trunk(s: Spine, o: Partial<LimbSpec> & { rows: number; sides: number; lift?: (u: number, a: number) => [number, number] }): Part {
  const L = s.line.reduce((sum, p, i) => (i ? sum + p.distanceTo(s.line[i - 1]) : 0), 0);
  const end = (u: number) => Math.min(1, Math.sqrt(1 - (1 - clamp01((u * L) / (s.high(0.02) * 0.9))) ** 2)) * Math.sqrt(1 - (1 - clamp01(((1 - u) * L) / (s.high(0.98) * 0.9 + 1e-3))) ** 2);
  return sweep({
    ...o, points: s.line, dorsal: s.over, spread: o.spread ?? 'even', g: o.g ?? ((u) => u),
    rowU: undefined,
    radius: (u) => Math.min(s.high(u), s.wide(u)),
    section: (u, a, w) => {
      const k = end(u) * (o.form ? o.form(u, a) : 1), e = o.lift ? o.lift(u, a) : [0, 0];
      w[0] = Math.cos(a) * s.high(u) * k + e[0]; w[1] = Math.sin(a) * s.wide(u) * k + e[1];
    },
  } as Parameters<typeof sweep>[0]);
}
