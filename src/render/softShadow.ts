import { Fn, Loop, int, dot, mix, float, interleavedGradientNoise, length, max, normalWorld, normalize, property, screenCoordinate, select, texture, uniform, vec2, vec3, vec4, vogelDiskSample } from 'three/tsl';
import type { N } from '../tsl';

/**
 * Soft shadows of the studio's two lamps, in world units.
 *
 * A lamp is not a point: seen from a point in its penumbra, part of it is hidden. The blocker
 * search looks round the point inside the cone that joins it to the lamp's rim (a neighbour
 * as high as the point and a hand's width away hides nothing of the lamp), estimates how far
 * the blockers stand in front of it, and the comparisons are then spread over the penumbra
 * that gap gives by similar triangles: sharp where a shadow touches what casts it, opening
 * into wide soft pools further away.
 *
 * Comparisons only: raw depth is not dependably readable from a map bound for comparison on
 * both backends, so the search asks "is there a blocker at least g in front?" at a few gaps g;
 * the share answering yes at each gives the distance. Every depth is compared against the
 * receiver's own tangent plane (from screen derivatives), not a constant depth, so a wide
 * penumbra on a slope does not shade itself.
 *
 * The key is a perspective map (a near soft box), the back light an orthographic one (a large
 * lamp far away, given by the tangent of its angular radius).
 */
interface Lamp {
  /** Shadow camera near and far, and its half-width (at distance 1 if perspective). */
  near: N;
  far: N;
  half: N;
  /** Map side, texels. */
  size: N;
  /** Half-size of the lamp in world units (perspective) or tangent of its angular radius. */
  lamp: N;
  /** Blocker search radius, widest and least penumbra half-width, depth tolerance: world units. */
  search: N;
  widest: N;
  least: N;
  tolerance: N;
  /** Thickness a leaf turned from the lamp looks past, so its own lit face does not shade it (0: none). */
  leaf: N;
  /** Blocker lookups and comparisons per fragment: set by the quality tier. */
  searchTaps: N;
  taps: N;
}

const lampUniforms = (): Lamp => ({
  near: uniform(1), far: uniform(10), half: uniform(0.5), size: uniform(2048), lamp: uniform(1),
  search: uniform(0.22), widest: uniform(0.3), least: uniform(0), tolerance: uniform(0.002), leaf: uniform(0),
  searchTaps: uniform(8, 'int'), taps: uniform(32, 'int'),
});

/**
 * Light through a shape (creature/flesh.ts). A point on the side turned from a lamp is always in
 * the shape's own shadow, so the shadow alone would say that no light can cross it. The flesh
 * writes how thick the shape is, the filter looks again from its far side and writes how much of
 * the lamp reaches it there.
 */
export const fleshThick = property('float', 'fleshThick') as N;
export const fleshFar = property('float', 'fleshFar') as N;
/** Set by materials that read `fleshFar`. */
export interface LetsLightThrough { deep?: boolean }
/** Set by a wide ground, most of it in the open: where the search finds nothing in the way, it is lit and no more is asked. */
export interface MostlyLit { open?: boolean }

export const lamps = { key: lampUniforms(), back: lampUniforms() };

function makeFilter(lamp: Lamp, perspective: boolean, levels: number) {
  const { near: n, far: f, half, size, lamp: L } = lamp;
  // Distance along the lamp's axis from a stored depth, and back.
  const toDistance = (d: N): N => (perspective ? n.mul(f).div(f.sub(d.mul(f.sub(n)))) : n.add(d.mul(f.sub(n))));
  const toDepth = (z: N): N => (perspective ? f.mul(z.sub(n)).div(z.mul(f.sub(n))) : z.sub(n).div(f.sub(n)));

  return Fn(({ depthTexture, shadowCoord, shadow }: N, builder: N) => {
    const lit = (at: N, z: N): N => texture(depthTexture, at).compare(toDepth(z));
    const uv0 = shadowCoord.xy;
    const view = uniform(shadow.camera.matrixWorldInverse) as N;
    const ndc = (at: N): N => vec2(at.x.mul(2).sub(1), float(1).sub(at.y.mul(2)));
    const toLamp = perspective ? (normalize as N)(vec3(ndc(uv0).mul(half), -1)).negate() : vec3(0, 0, 1);
    const raw = (normalize as N)(view.mul(vec4(normalWorld, 0)).xyz);
    const facing = (dot as N)(raw, toLamp).toVar();
    const z0 = toDistance(shadowCoord.z).sub(lamp.leaf.mul(facing.mul(-6).clamp(0, 1))).toVar();
    // World units per unit of the map's uv at this distance.
    const span = perspective ? z0.mul(half).mul(2) : half.mul(2);
    const texelWorld = span.div(size);

    // Receiver plane from the surface's own normal, in the lamp's frame: where the lamp's ray
    // through a texel meets the tangent plane. (Screen derivatives gave it per 2x2 block of
    // pixels: on facets and at every edge it jumped, and each jump showed as a dark speck.)
    // Shadow uv has y flipped from the lamp's view (three follows the WebGPU convention).
    // Not followed past 81 degrees from the lamp: the plane would run away over a penumbra
    // (and a face turned from the lamp has no use for it).
    const side = raw.sub(toLamp.mul(facing));
    const tilted = (normalize as N)(side).mul(0.9887).add(toLamp.mul(0.15));
    const nl: N = select(facing.lessThan(0.15), select(length(side).greaterThan(1e-4), tilted, toLamp), raw);
    const planeAt0 = perspective
      ? (o: N): N => {
          const dir0 = vec3(ndc(uv0).mul(half), -1);
          const dir = vec3(ndc(uv0.add(o)).mul(half), -1);
          return z0.mul(dot(dir0, nl)).div(dot(dir, nl));
        }
      : (o: N): N => z0.add(dot(nl.xy, ndc(uv0.add(o)).sub(ndc(uv0)).mul(half)).div(nl.z));
    // The mesh is flat between its vertices and the normal is not: at a grazing angle the two
    // part by about a texel's worth times the slope.
    const slope = float(1).div(max((dot as N)(nl, toLamp), 0.15)).sub(1);
    const tol = lamp.tolerance.add(texelWorld.mul(slope.mul(1.5).add(1.5)));
    // Bounded: far out on a wide disc the ray can run nearly along the plane and its depth
    // would leap (black specks in concave mouths). At most four times the offset (76 degrees).
    const planeAt = (o: N): N => {
      const reach = length(o).mul(span).mul(4);
      return z0.add(planeAt0(o).sub(z0).clamp(reach.negate(), reach)).sub(tol);
    };

    const phi = interleavedGradientNoise((screenCoordinate as N).xy).mul(6.28318530718);
    // A blocker this far in front of the point already hides the lamp's whole width.
    const gapMost = perspective ? lamp.widest.mul(z0).div(L) : lamp.widest.div(L);
    const searchUv = lamp.search.div(span);

    const found = float(0).toVar();
    const gaps = float(0).toVar();
    Loop({ start: int(0), end: lamp.searchTaps, type: 'int', condition: '<' }, ({ i }: { i: N }) => {
      const o = (vogelDiskSample as N)(i, lamp.searchTaps, phi).mul(searchUv);
      const at = uv0.add(o);
      const plane = planeAt(o);
      // Inside the cone from the point to the lamp's rim only.
      const cone = perspective ? length(o).mul(span).mul(z0).div(L) : length(o).mul(span).div(L);
      const first = max(cone, 0.002);
      const here = float(1).sub(lit(at, plane.sub(first)));
      found.addAssign(here);
      // Gap estimate: the share of levels the blocker still stands in front of.
      let gap: N = here.mul(first);
      let previous = 0;
      for (let k = 1; k <= levels; k++) {
        const share = (k / levels) ** 2;
        const g = max(gapMost.mul(share), first);
        gap = gap.add(float(1).sub(lit(at, plane.sub(g))).mul(gapMost.mul(share - previous)));
        previous = share;
      }
      gaps.addAssign(gap);
    });
    const gap = gaps.div(max(found, 1));
    const width = perspective ? L.mul(gap).div(max(z0.sub(gap), 0.05)) : L.mul(gap);
    const radius = max(width.clamp(lamp.least, lamp.widest).div(span), float(1).div(size));
    // Where the search finds nothing the disc keeps the least penumbra, and it widens with the
    // share of blockers found: a pixel that found none next to one that found a few must not
    // drop to a single texel (black or white) beside a soft grey, which read as specks.
    const least = max(lamp.least.div(span), float(1).div(size));
    const near = mix(least, radius, found.mul(0.5).clamp(0, 1));

    const sum = float(0).toVar(), open = (builder?.material as MostlyLit | undefined)?.open, hidden = found.greaterThan(0);
    Loop({ start: int(0), end: open ? select(hidden, lamp.taps, int(0)) : lamp.taps, type: 'int', condition: '<' }, ({ i }: { i: N }) => {
      const o = (vogelDiskSample as N)(i, lamp.taps, phi.add(1.9)).mul(near);
      sum.addAssign(lit(uv0.add(o), planeAt(o)));
    });
    if ((builder?.material as LetsLightThrough | undefined)?.deep) {
      const beyond = z0.sub(fleshThick).sub(tol), far = float(0).toVar();
      Loop({ start: int(0), end: int(4), type: 'int', condition: '<' }, ({ i }: { i: N }) => {
        far.addAssign(lit(uv0.add((vogelDiskSample as N)(i, int(4), phi.add(0.7)).mul(least)), beyond));
      });
      fleshFar.assign(far.mul(0.25));
    }
    return open ? select(hidden, sum.div(float(lamp.taps)), float(1)) : sum.div(float(lamp.taps));
  });
}

export const softShadowFilter = {
  key: makeFilter(lamps.key, true, 3),
  back: makeFilter(lamps.back, false, 2),
  /** Sizes of the lamps: the key's half-size (world) and the back light's angular tangent. `s`:
   * scale of the subject against the size the rig was set for. */
  setLamps(keyHalf: number, backTangent: number, s: number, keySoft = 1, backSoft = 1) {
    lamps.key.lamp.value = keyHalf;
    lamps.back.lamp.value = backTangent;
    for (const [l, soft] of [[lamps.key, keySoft], [lamps.back, backSoft]] as const) {
      l.search.value = 0.22 * s * soft;
      l.widest.value = 0.3 * s * soft;
      l.tolerance.value = 0.0015 * s;
      l.least.value = 0.12 * s;
    }
  },
  /** Land's thin sheets let the lamps through (world units; 0 in water). */
  setLeaf(thickness: number) { lamps.key.leaf.value = lamps.back.leaf.value = thickness; },
  setLeast(width: number) { lamps.key.least.value = lamps.back.least.value = width; },
  /** Shadow cameras: key near, far, tangent of its half field; back near, far, half-width. */
  setFrusta(kn: number, kf: number, kHalf: number, bn: number, bf: number, bHalf: number) {
    lamps.key.near.value = kn;
    lamps.key.far.value = kf;
    lamps.key.half.value = kHalf;
    lamps.back.near.value = bn;
    lamps.back.far.value = bf;
    lamps.back.half.value = bHalf;
  },
  setSizes(key: number, back: number) {
    lamps.key.size.value = key;
    lamps.back.size.value = back;
    // Cost follows the tier (map 2048 high, 1024 medium, 512 low): fewer comparisons give a
    // coarser grain in wide penumbrae, never specks (the least penumbra holds).
    const tier = key >= 2048 ? 0 : key >= 1024 ? 1 : 2;
    lamps.key.searchTaps.value = [8, 6, 4][tier];
    lamps.key.taps.value = [32, 16, 8][tier];
    lamps.back.searchTaps.value = [6, 4, 3][tier];
    lamps.back.taps.value = [16, 8, 4][tier];
  },
};
