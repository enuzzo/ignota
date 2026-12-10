import { Fn, abs, dFdx, dFdy, float, interleavedGradientNoise, length, max, min, screenCoordinate, select, texture, uniform, vec2, vec3, vogelDiskSample } from 'three/tsl';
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
}

const lampUniforms = (): Lamp => ({
  near: uniform(1), far: uniform(10), half: uniform(0.5), size: uniform(2048), lamp: uniform(1),
  search: uniform(0.22), widest: uniform(0.3), least: uniform(0), tolerance: uniform(0.002),
});

export const lamps = { key: lampUniforms(), back: lampUniforms() };

function makeFilter(lamp: Lamp, perspective: boolean, searchTaps: number, levels: number, taps: number) {
  const { near: n, far: f, half, size, lamp: L } = lamp;
  // Distance along the lamp's axis from a stored depth, and back.
  const toDistance = (d: N): N => (perspective ? n.mul(f).div(f.sub(d.mul(f.sub(n)))) : n.add(d.mul(f.sub(n))));
  const toDepth = (z: N): N => (perspective ? f.mul(z.sub(n)).div(z.mul(f.sub(n))) : z.sub(n).div(f.sub(n)));

  return Fn(({ depthTexture, shadowCoord }: N) => {
    const lit = (at: N, z: N): N => texture(depthTexture, at).compare(toDepth(z));
    const uv0 = shadowCoord.xy;
    const z0 = toDistance(shadowCoord.z);
    // World units per unit of the map's uv at this distance.
    const span = perspective ? z0.mul(half).mul(2) : half.mul(2);
    const texelWorld = span.div(size);

    // Receiver plane: how the distance changes across the map here. Bounded: at a grazing
    // angle the plane would run away over the width of a penumbra.
    const dx = (vec3 as N)(dFdx(uv0), dFdx(z0)), dy = (vec3 as N)(dFdy(uv0), dFdy(z0));
    const det = dx.x.mul(dy.y).sub(dx.y.mul(dy.x));
    const safe = select(abs(det).greaterThan(1e-12), det, 1e12);
    const slope = vec2(dx.z.mul(dy.y).sub(dy.z.mul(dx.y)), dy.z.mul(dx.x).sub(dx.z.mul(dy.x))).div(safe);
    const most = span.mul(4);
    const grad = slope.mul(min(float(1), most.div(max(length(slope), 1e-6))));
    // The mesh is flat between its vertices and the plane is not: at a grazing angle they part
    // by a texel's worth times the slope.
    const steep = min(length(grad).div(span), 10);
    const tol = lamp.tolerance.add(texelWorld.mul(steep.mul(2.5).add(2)));
    const planeAt = (o: N): N => z0.add(grad.dot(o)).sub(tol);

    const phi = interleavedGradientNoise((screenCoordinate as N).xy).mul(6.28318530718);
    // A blocker this far in front of the point already hides the lamp's whole width.
    const gapMost = perspective ? lamp.widest.mul(z0).div(L) : lamp.widest.div(L);
    const searchUv = lamp.search.div(span);

    const found = float(0).toVar();
    const gaps = float(0).toVar();
    for (let i = 0; i < searchTaps; i++) {
      const o = (vogelDiskSample as N)(i, searchTaps, phi).mul(searchUv);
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
    }
    const gap = gaps.div(max(found, 1));
    const width = perspective ? L.mul(gap).div(max(z0.sub(gap), 0.05)) : L.mul(gap);
    const radius = max(width.clamp(lamp.least, lamp.widest).div(span), float(1).div(size));
    const near = select(found.greaterThan(0.5), radius, float(1).div(size));

    const sum = float(0).toVar();
    for (let i = 0; i < taps; i++) {
      const o = (vogelDiskSample as N)(i, taps, phi.add(1.9)).mul(near);
      sum.addAssign(lit(uv0.add(o), planeAt(o)));
    }
    return sum.div(taps);
  });
}

export const softShadowFilter = {
  key: makeFilter(lamps.key, true, 10, 4, 16),
  back: makeFilter(lamps.back, false, 6, 3, 12),
  /** Sizes of the lamps: the key's half-size (world) and the back light's angular tangent. `s`:
   * scale of the subject against the size the rig was set for. */
  setLamps(keyHalf: number, backTangent: number, s: number, keySoft = 1, backSoft = 1) {
    lamps.key.lamp.value = keyHalf;
    lamps.back.lamp.value = backTangent;
    for (const [l, soft] of [[lamps.key, keySoft], [lamps.back, backSoft]] as const) {
      l.search.value = 0.22 * s * soft;
      l.widest.value = 0.3 * s * soft;
      l.tolerance.value = 0.0015 * s;
    }
  },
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
  },
};
