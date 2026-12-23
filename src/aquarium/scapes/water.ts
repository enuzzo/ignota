import type { Vector3 } from 'three/webgpu';
import type { Far } from './horizon';

export type RGB = [number, number, number];
/** The water, the wall and the lamp of one tank. */
export interface Water {
  /** Share of light lost per decimetre, by channel. */
  loss: RGB;
  /** Colour of the light the water sends to the lens. */
  glow: RGB;
  /** Contrast of the shafts under the ripples. */
  shafts: number;
  /** Colour behind the rear pane, at the floor and at the waterline. */
  wall: [RGB, RGB];
  /** A bright place on that wall: x, y, width, height, colour. */
  sun?: [number, number, number, number, RGB];
  /** A wall that keeps its light in the corners, as a lit panel does. */
  pale?: boolean;
  /** Colour of the light left in a shadow, where the water is not blue. */
  cast?: RGB;
  /** What stands far behind that wall. */
  far?: Far;
  /** Lamp and surface at each of the three settings. */
  lighting: [Vector3, Vector3][];
}
/** The water of the open tank, when it brings its own. */
export let own: Water | undefined;
export const fill = (water?: Water) => void (own = water);
