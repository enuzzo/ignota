import { post, print } from '../render/pipeline';

/**
 * The print of a tank. Measured against 26 grand prizes of the IAPLC contest and 11 of ADA's own
 * plates: they differ from a flat picture by near contrast, by a fifth of the frame close to black
 * and by a paper white screen, hardly by saturation.
 */
export function darkroom(fresh: boolean, strange: boolean, clear: boolean, distance: number) {
  post.grain.value = clear ? 0.006 : 0.009;
  post.vignette.value = clear ? 0.071 : 0.16;
  post.occlusion.value = 1.7;
  post.occlusionReach.value = 0.18 / distance;
  print.contrast.value = fresh ? 1.26 : 1.34;
  print.density.value = strange ? 1 : fresh ? 1.12 : 1.1;
  print.pivot.value = fresh ? 0.45 : 0.42;
  print.rolloff.value = strange ? 0.4 : 0.2;
  print.knee.value = 0.72;
  print.saturation.value = fresh ? (strange ? 1.035 : 0.9) : strange ? 1 : 0.97;
  print.black.value = -0.022;
  print.aberration.value = clear ? 0.00021 : 0.0003;
}
