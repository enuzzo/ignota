import { Color, Vector2 } from 'three/webgpu';
import { length, mix, screenSize, screenUV, smoothstep, uniform, vec2, vec3 } from 'three/tsl';
import type { N } from '../tsl';

/**
 * `?cutout`: the animal alone, over whatever page stands behind the canvas. The page that tells how
 * a creature is made (how/) shows it this way on a flat colour, and opens the photograph from there:
 * inside a growing circle the water, its dust and its light come back.
 * Without the parameter nothing here enters the picture's shaders.
 */
export const cutout = new URLSearchParams(location.search).has('cutout');

export const sheet = {
  /** Colour of the page, so that soft edges are mixed with it. */
  colour: uniform(new Color('#888')),
  /** Radius of the opened photograph, in heights of the frame, and its centre (0..1, y down). */
  open: uniform(0),
  at: uniform(new Vector2(0.5, 0.5)),
  /** 1 when only the opened circle is shown: an animal of the land stays in its place, and is seen through the hole. */
  porthole: uniform(0),
};

/** 1 inside the opened photograph. */
export const opened = (at: N): N => {
  const from = at.sub(sheet.at).mul(vec2((screenSize as N).x.div((screenSize as N).y), 1));
  return smoothstep((sheet.open as N).sub(0.004), sheet.open as N, length(from)).oneMinus();
};

/** What stands behind the animal: the page, or the water where the photograph is open. */
export const sheetNode = (water: N): N => mix(vec3(sheet.colour as N), water, opened(screenUV as N));
