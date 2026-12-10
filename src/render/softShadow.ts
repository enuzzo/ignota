import { Fn, float, interleavedGradientNoise, screenCoordinate, texture, uniform, vec2, vogelDiskSample } from 'three/tsl';
import type { N } from '../tsl';

/**
 * Shadows from a large soft box: sharp where the shadow touches what casts it, wider as the
 * gap grows (percentage-closer soft shadows).
 *
 * The usual blocker search reads raw depth from the shadow map, which is not dependable on
 * both backends (the map is bound for comparison). Here the search asks comparison questions
 * only: for each of a few taps, "is there a blocker at least k steps in front of me?" for
 * k = 0..3. The share answering yes at each k gives the distance to the blockers, and the
 * filter widens with it. 8 taps x 4 levels, then 12 filter taps, rotated per pixel.
 */
export const softShadow = {
  /** One depth step of the blocker search, in shadow-map depth units. */
  step: uniform(0.01),
  /** Filter radius in texels per depth step of gap (size of the soft box). */
  spread: uniform(2.6),
  /** Smallest filter radius, texels: contact shadows stay crisp but not aliased. */
  least: uniform(1.2),
  /** Largest filter radius, texels. */
  most: uniform(14),
};

const SEARCH = 8, LEVELS = 4, FILTER = 12;

export const softShadowFilter = Fn(({ depthTexture, shadowCoord, shadow }: N) => {
  const lit = (at: N, depth: N): N => texture(depthTexture, at).compare(depth);
  const texel = vec2(1).div((shadow as N).mapSize);
  const phi = interleavedGradientNoise((screenCoordinate as N).xy).mul(6.28318530718);
  const z = shadowCoord.z;

  // Blocker search: a wide disc, the most the penumbra could ever need.
  const searchRadius = texel.mul(softShadow.most);
  const gapSteps = float(0).toVar();
  const blocked0 = float(0).toVar();
  for (let i = 0; i < SEARCH; i++) {
    const at = shadowCoord.xy.add((vogelDiskSample as N)(i, SEARCH, phi).mul(searchRadius));
    blocked0.addAssign(float(1).sub(lit(at, z)));
    for (let k = 1; k < LEVELS; k++) {
      gapSteps.addAssign(float(1).sub(lit(at, z.sub(softShadow.step.mul(k)))));
    }
  }
  // Mean gap between receiver and blockers, in steps (0 when nothing blocks).
  const gap = gapSteps.div(blocked0.max(0.5)).add(0.5);
  const radius = gap.mul(softShadow.spread).clamp(softShadow.least, softShadow.most);

  const sum = float(0).toVar();
  for (let i = 0; i < FILTER; i++) {
    sum.addAssign(lit(shadowCoord.xy.add((vogelDiskSample as N)(i, FILTER, phi.add(1.7)).mul(texel.mul(radius))), z));
  }
  return sum.div(FILTER);
});
