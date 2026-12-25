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
  /** Inverse subject radius on land. Zero in water. */
  inverseLandRadius: uniform(0),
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

/**
 * Close up the lens turns back into a literal macro lens. Framed, the ring reads on the
 * photographer's terms above (f/8 nearly all sharp). Moving closer, magnification m = f / (s - f)
 * climbs from the framing value m0 toward 2:1 or more, and the amplitude follows real optics:
 * it grows with m (the thin lens's own law, so the sharp depth shrinks as N (1 + m) / m^2), and
 * over MACRO_SPAN doublings of m past m0 it also slides, in log space, a share MACRO_SHARE of the
 * way from the photographer's amplitude to the literal one, (f / N) m on the sensor. At 2:1 and
 * f/8 that leaves well under a millimetre sharp, with the rest melting into discs, as in a real
 * macro frame; at or beyond the framing distance nothing changes.
 */
const MACRO_SPAN = 2;
const MACRO_SHARE = 0.6;

/** Magnification at `distance` world units from the subject. */
export function magnification(distance: number): number {
  const s = Math.max(distance * UNIT_MM, lens.focal * 1.05);
  return lens.focal / (s - lens.focal);
}

/** The working (effective) f-number at magnification m: the light cone narrows as the lens extends. */
export const workingStop = (m: number) => lens.stop * (1 + m);

/** How far into the macro regime magnification m is, 0 at m0 (framing) to 1 at MACRO_SPAN doublings past it, eased. */
export function macroShare(m: number, m0: number): number {
  const t = Math.min(1, Math.max(0, Math.log2(m / m0) / MACRO_SPAN));
  return t * t * (3 - 2 * t);
}

/** Last amplitude, frame height and magnification, for `depthOfField` and the readout. */
const state = { blur: 40, pixels: 1000, m: 0.5 };

export const lensState = state as Readonly<typeof state>;

/** What the blur is scaled to: the subject's radius and the distance that frames it (world units). */
export interface Subject {
  depth: number;
  framing: number;
}

/** Height of the film, in widths, from which a subject is held by the width. */
const NARROW = 1.45;

/**
 * Sets the camera's field of view for a lens focused at `focus` world units, and the lens
 * uniforms. Focused closer, the lens extends and the view narrows (focus breathing), as on
 * a real macro lens, and past the framing distance it turns macro (see MACRO_SHARE).
 */
export function applyLens(camera: PerspectiveCamera, focus: number, framePixelsHigh: number, subject: Subject = { depth: 2.5, framing: focus }) {
  const s = Math.max(focus * UNIT_MM, lens.focal * 1.05);
  const image = (lens.focal * s) / (s - lens.focal);
  const height = sensorHeight(camera.aspect);
  camera.fov = (2 * Math.atan(height / 2 / image) * 180) / Math.PI;
  camera.updateProjectionMatrix();
  // At the framing distance sf: blur R / (sf + R) = the wanted blur one radius R behind the
  // focus. Nearer than that the amplitude grows with magnification as the thin lens's does,
  // m / m0, and turns toward the literal lens (see MACRO_SHARE).
  const r = Math.max(subject.depth, 0.1);
  const sf = Math.max(subject.framing * UNIT_MM, lens.focal * 1.05);
  const m = lens.focal / (s - lens.focal);
  const m0 = lens.focal / (sf - lens.focal);
  // On a tall narrow screen the width decides how large the subject stands: the blur goes with the subject, not with the
  // height of the film, or a phone would blur the same animal half as much again as a desk.
  const stands = Math.min(1, NARROW * camera.aspect);
  const framed = blurOneRadiusBehind(lens.stop) * (framePixelsHigh * stands / 1000) * ((subject.framing + r) / r);
  // The sensor footprint is a diameter. The gather and marine snow
  // both consume a radius, including during the transition to macro.
  const literal = ((lens.focal / lens.stop) * m0 * framePixelsHigh * stands) / (2 * height);
  const towardLiteral = Math.max(1, literal / framed) ** (MACRO_SHARE * macroShare(m, m0));
  state.pixels = framePixelsHigh;
  state.m = m;
  // At extreme magnification a few micrometres of motion would lose the
  // entire plane. Limit the focus-stack slope, retaining the signed CoC.
  state.blur = Math.min(framed * (m / m0) * towardLiteral, framePixelsHigh * 0.88 / lens.stop * 8);
  lensUniforms.blur.value = state.blur;
  lensUniforms.blades.value = lens.blades;
  const preset = LENSES.find((l) => l.focal === lens.focal) ?? LENSES[1];
  // Wide open the blades are fully retracted: the opening is round. Two stops down they
  // stand straight and the highlights turn into polygons.
  lensUniforms.roundness.value = Math.min(1, Math.max(0, 1 - Math.log2(lens.stop / preset.widest) / 2));
}

/**
 * Total depth of field at `focus` world units, in world units: the depth over which the
 * circle of confusion stays under one pixel per 1000 of frame height. Uses the amplitude
 * the last `applyLens` set.
 */
export function depthOfField(focus: number): number {
  return (2 * focus * (state.pixels / 1000)) / state.blur;
}
