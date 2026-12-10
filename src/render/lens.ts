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
  fill: 0.86,
};

/** What the shaders need to compute a circle of confusion. */
export const lensUniforms = {
  /** f squared over N, mm. */
  f2n: uniform(1250),
  /** Focal length, mm. */
  focal: uniform(100),
  /** Pixels of the full-resolution frame per mm of sensor. */
  pixelsPerMm: uniform(40),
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
 * Sets the camera's field of view for a lens focused at `focus` world units, and the lens
 * uniforms. Focused closer, the lens extends and the view narrows (focus breathing), as on
 * a real macro lens.
 */
export function applyLens(camera: PerspectiveCamera, focus: number, framePixelsHigh: number) {
  const s = Math.max(focus * UNIT_MM, lens.focal * 1.05);
  const image = (lens.focal * s) / (s - lens.focal);
  const height = sensorHeight(camera.aspect);
  camera.fov = (2 * Math.atan(height / 2 / image) * 180) / Math.PI;
  camera.updateProjectionMatrix();
  lensUniforms.f2n.value = (lens.focal * lens.focal) / lens.stop;
  lensUniforms.focal.value = lens.focal;
  lensUniforms.pixelsPerMm.value = framePixelsHigh / height;
  lensUniforms.blades.value = lens.blades;
  const preset = LENSES.find((l) => l.focal === lens.focal) ?? LENSES[1];
  // Wide open the blades are fully retracted: the opening is round.
  lensUniforms.roundness.value = Math.max(0, 1 - Math.log2(lens.stop / preset.widest) / 1.6);
}
