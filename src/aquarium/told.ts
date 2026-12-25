import { Vector2, Vector3, Vector4 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { N } from '../tsl';

/**
 * A number that sets one species apart, told to the shader instead of written in it. Two shaders that differ only in
 * their numbers are two for the graphics card, and each takes a good part of a second to build on a first visit:
 * told this way, sixty species of fish share one.
 */
export const told = (x: number, y?: number, z?: number, w?: number): N =>
  (uniform as (v: unknown) => N)(w !== undefined ? new Vector4(x, y, z, w) : z !== undefined ? new Vector3(x, y, z) : y !== undefined ? new Vector2(x, y) : x);
