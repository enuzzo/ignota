import { PerspectiveCamera } from 'three/webgpu';
import { uniform } from 'three/tsl';

/**
 * A physical lens: focal length, f-number and focus distance on a 36 x 24 mm sensor.
 * Everything optical in the picture (field of view, blur, bokeh size) follows from these
 * numbers through the thin-lens equations; there is no "blur" slider.
 *
 * Units: the world is in units of 10 mm, lens data in mm.
 */
export const UNIT_MM = 10;
export const SENSOR_LONG = 36;
export const SENSOR_SHORT = 24;

/** Macro lenses: focal length (mm), widest aperture, diaphragm blades. */
export const LENSES = [
  { focal: 60, widest: 2.8, blades: 7 },
  { focal: 100, widest: 2.8, blades: 9 },
  { focal: 180, widest: 3.5, blades: 8 },
] as const;

/** Full stops offered on the aperture ring. */
export const STOPS = [2.8, 4, 5.6, 8, 11, 16, 22] as const;

export const lens = {
  focal: 100,
  stop: 8,
  blades: 9,
  /** Share of the short side of the frame that the subject fills when framed. */
  fill: 1.2,
};

/** What the shaders need to compute a circle of confusion. */
export const lensUniforms = {
  /**
   * Radius of the circle of confusion, in full-resolution pixels, that a point at infinity
   * would get: a surface at distance d is blurred by `blur * (d - s) / d` with s the focus
   * distance (the thin lens's own shape, with its amplitude set by `applyLens`).
   */
  blur: uniform(40),
  blades: uniform(9),
  /** 0 a clean polygon (stopped down), 1 a circle (wide open). */
  roundness: uniform(0.3),
};

/** Height of the sensor as the frame is held: the long side stands up on a portrait screen. */
const sensorHeight = (aspect: number) => (aspect >= 1 ? SENSOR_SHORT : SENSOR_LONG);

/**
 * Camera distance (world units) at which a subject of radius `reach` fills the frame as
 * `lens.fill` asks. Magnification m = image size / subject size, and the subject stands at
 * f (1 + 1/m) from the lens.
 */
export function framingDistance(reach: number): number {
  const m = (SENSOR_SHORT * lens.fill) / (2 * reach * UNIT_MM);
  return (lens.focal * (1 + 1 / m)) / UNIT_MM;
}

/**
 * How the aperture ring reads, in the photographer's terms rather than the literal optics of
 * a 1:2 macro (where even f/22 keeps only a few millimetres sharp and the ring barely shows).
 * The amplitude is set by one number: the blur of a surface one subject radius behind the
 * focus, in pixels per 1000 pixels of frame height, with the animal framed. At f/8 nearly
 * all of the animal is crisp and only its far edge softens (1.0); every stop changes that
 * blur by 2^1.125 (about 2.2x, a literal lens gives 1.41x), so f/22 is sharp throughout
 * (0.1) and f/2.8 keeps a thin slice with the rest melting (10.6). The shape in depth stays
 * the thin lens's, so the far backdrop still goes to discs, more with a longer lens (the
 * camera stands farther back).
 */
const BLUR_AT_F8 = 1.0;
const STOP_POWER = 2.25;

export function blurOneRadiusBehind(stop: number): number {
  return BLUR_AT_F8 * (8 / stop) ** STOP_POWER;
}

/** Last amplitude and frame height, for `depthOfField`. */
const state = { blur: 40, pixels: 1000 };

/** What the blur is scaled to: the subject's radius and the distance that frames it (world units). */
export interface Subject {
  depth: number;
  framing: number;
}

/**
 * Sets the camera's field of view for a lens focused at `focus` world units, and the lens
 * uniforms. Focused closer, the lens extends and the view narrows (focus breathing), as on
 * a real macro lens. `stack` below 1 deepens the sharp zone as a focus stack would.
 */
export function applyLens(camera: PerspectiveCamera, focus: number, framePixelsHigh: number, stack = 1, subject: Subject = { depth: 2.5, framing: focus }) {
  const s = Math.max(focus * UNIT_MM, lens.focal * 1.05);
  const image = (lens.focal * s) / (s - lens.focal);
  const height = sensorHeight(camera.aspect);
  camera.fov = (2 * Math.atan(height / 2 / image) * 180) / Math.PI;
  camera.updateProjectionMatrix();
  // At the framing distance sf: blur R / (sf + R) = the wanted blur one radius R behind the
  // focus. Nearer than that the amplitude grows as the thin lens's does, 1 / (s - f), so
  // a close look magnifies the blur with the subject (and the stack tames it).
  const r = Math.max(subject.depth, 0.1);
  const sf = Math.max(subject.framing * UNIT_MM, lens.focal * 1.05);
  state.pixels = framePixelsHigh;
  state.blur = blurOneRadiusBehind(lens.stop) * (framePixelsHigh / 1000)
    * ((subject.framing + r) / r) * ((sf - lens.focal) / (s - lens.focal)) * stack;
  lensUniforms.blur.value = state.blur;
  lensUniforms.blades.value = lens.blades;
  const preset = LENSES.find((l) => l.focal === lens.focal) ?? LENSES[1];
  // Wide open the blades are fully retracted: the opening is round. Two stops down they
  // stand straight and the highlights turn into polygons.
  lensUniforms.roundness.value = Math.min(1, Math.max(0, 1 - Math.log2(lens.stop / preset.widest) / 2));
}

/**
 * Close up, a real macro lens keeps only a sliver sharp: at 2:1 and f/8 less than a
 * millimetre. Macro photographers answer with focus stacking, several frames at stepped
 * focus merged into one deep sharp picture. Closer than the framing distance, the picture
 * behaves like such a stack: the blur shrinks with `zoom` (camera distance over framing
 * distance), so a close look shows detail instead of fog. Returns the factor on the circle
 * of confusion (1 at or beyond framing).
 */
export function stackFactor(zoom: number): number {
  return Math.min(1, zoom) ** 1.6;
}

/**
 * Total depth of field at `focus` world units, in world units: the depth over which the
 * circle of confusion stays under one pixel per 1000 of frame height. Uses the amplitude
 * the last `applyLens` set.
 */
export function depthOfField(focus: number): number {
  return (2 * focus * (state.pixels / 1000)) / state.blur;
}
