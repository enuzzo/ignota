import {
  HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NearestFilter, OrthographicCamera, RenderTarget, DepthTexture, UnsignedIntType, WebGPUCoordinateSystem,
  Vector3, type Object3D,
} from 'three/webgpu';
import { Loop, cos, float, fract, int, max, mix, screenCoordinate, select, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import type { N } from '../tsl';
import type { Tier } from '../render/pacer';
import { renderer } from '../render/stage';
import { settled } from '../render/rehearse';
import { relight } from '../render/pipeline';
import { irradiance } from './irradiance';
import { canopy } from './nature/canopy';
import { own } from './scapes/water';

/**
 * The tank photographed from its own lamp. That one picture says three things about any point
 * in the water: whether something stands between it and the bar (depth), what colour the light
 * took on its way through a thin leaf (colour), and what the things around it throw back
 * (the same colour, out of focus). It is read once per pixel of the finished frame, so a
 * thousand overlapping leaves cost no more than a bare floor.
 */
// The bar hangs a little in front and to the left. Its rays move this far for each step down.
const SLANT = { x: 0.24, z: 0.34 };
const TOP = 3.6, BOTTOM = -2.9, MID = 0.2;
const WIDE = 13.6, DEEP = 7.2;
/** Half extent of the source over its distance: the bar is long, and narrow. */
const SPREAD = vec2(0.13, 0.065);

const eye = new OrthographicCamera();
eye.position.set(0, 10, 0);
eye.up.set(0, 0, -1);
eye.lookAt(0, 0, 0);
eye.updateMatrixWorld();
// A sheared box: the lens looks straight down, the light does not.
eye.updateProjectionMatrix = () => {
  const a = 2 / WIDE, b = 2 / DEEP, c = 1 / (TOP - BOTTOM), gl = eye.coordinateSystem !== WebGPUCoordinateSystem;
  eye.projectionMatrix.set(
    a, 0, a * SLANT.x, a * SLANT.x * (10 - MID),
    0, b, b * SLANT.z, b * SLANT.z * (10 - MID),
    0, 0, gl ? -2 * c : -c, gl ? 2 * c * (TOP - 10) - 1 : c * (TOP - 10),
    0, 0, 0, 1
  );
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
};
eye.updateProjectionMatrix();

const plate = new RenderTarget(4, 2, { type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true });
plate.depthTexture = new DepthTexture(4, 2, UnsignedIntType);
plate.depthTexture.minFilter = plate.depthTexture.magFilter = NearestFilter;
const colours = texture(plate.texture) as N, heights = texture(plate.depthTexture) as N;
const texel = uniform(1 / 2048), looks = uniform(6, 'int'), taps = uniform(12, 'int'), wide = uniform(2048);

const onPlate = (p: N): N => vec2(
  p.x.sub(float(MID).sub(p.y).mul(SLANT.x)).div(WIDE).add(0.5),
  p.z.add(float(MID).sub(p.y).mul(SLANT.z)).div(DEEP).add(0.5)
);
const heightAt = (uv: N): N => float(TOP).sub((heights.sample(uv).r as N).mul(TOP - BOTTOM));
const inside = (p: N): N => {
  const a = p.abs();
  return smoothstep(0, 0.03, float(5.985).sub(a.x).min(float(2.485).sub(a.z)).min(p.y.add(2.74))).mul(smoothstep(0, 0.12, float(2.56).sub(p.y)));
};
const footprint = vec2(1 / WIDE, 1 / DEEP);

/** How much of the bar a point of the water sees, from one look: for the haze. */
export const beam = (p: N): N => smoothstep(-0.02, 0.05, p.y.sub(heightAt(onPlate(p))).add(0.05));

const hue = uniform(new Vector3());
/** Settings a study page can move. */
export const sunprint = { shade: uniform(0.36), sun: uniform(1.7), bounce: uniform(0.6), leaf: uniform(0.62), caustic: uniform(0.7), roof: uniform(1.55), blue: uniform(0), on: uniform(1) };

function factor(p: N, n: N): N {
  const pixel = (screenCoordinate as N).xy;
  const turn = fract(fract(pixel.x.mul(0.06711056).add(pixel.y.mul(0.00583715))).mul(52.9829189)).mul(Math.PI * 2);
  // Lift the point off its own surface, further where the light grazes it.
  const towards = vec3(-SLANT.x, 1, SLANT.z).normalize();
  const facing: N = n.dot(towards);
  const from = p.add(n.mul(select(facing.greaterThan(0), 0.018, -0.006))).toVar();
  const uv0 = onPlate(from).toVar();
  const disc = (i: N, count: N, phase: number): N => {
    const r = float(i).add(0.5).div(float(count)).sqrt(), a = turn.add(float(i).mul(2.39996323)).add(phase);
    return vec2(cos(a), sin(a)).mul(r);
  };
  const gap = float(0).toVar(), met = float(0).toVar();
  Loop({ start: int(0), end: looks, type: 'int', condition: '<' }, ({ i }: { i: N }) => {
    const o = disc(i, looks, 0).mul(SPREAD).mul(1.1);
    const over = heightAt(uv0.add(o.mul(footprint))).sub(from.y);
    // A neighbour as near as this hides the bar only if it stands higher than it stands aside.
    const hides = select(over.greaterThan(o.div(SPREAD).length().mul(0.16).add(0.02)), 1, 0);
    gap.addAssign(over.mul(hides));
    met.addAssign(hides);
  });
  const height = gap.div(max(met, 1));
  const radius = SPREAD.mul(height).max(vec2(texel.mul(1.6 * WIDE))).min(vec2(0.75, 0.3)).mul(footprint);
  const clear = float(0).toVar(), stained = vec3(0).toVar();
  Loop({ start: int(0), end: taps, type: 'int', condition: '<' }, ({ i }: { i: N }) => {
    const at = uv0.add(disc(i, taps, 1.7).mul(radius));
    const over = heightAt(at).sub(from.y);
    const free = float(1).sub(smoothstep(0.012, 0.03, over));
    clear.addAssign(free);
    const c: N = colours.sample(at).level(int(1)).rgb;
    stained.addAssign(c.mul(float(1).sub(free)));
  });
  const lit = clear.div(float(taps)), veil: N = stained.div(max(float(taps).sub(clear), 0.5)).toVar();
  // A saturated thing is a leaf or living tissue, thin enough to let its own colour through.
  const most = veil.r.max(veil.g).max(veil.b), least = veil.r.min(veil.g).min(veil.b);
  const thin = smoothstep(0.42, 0.85, most.sub(least).div(most.max(0.02))).mul(float(1.15).sub(height.mul(0.5)).clamp(0.25, 1));
  const through = veil.div(most.max(0.05)).mul(thin).mul(sunprint.leaf);
  // What the neighbourhood sends back, by its colour more than by its strength.
  const level = wide.mul(0.052).log2();
  const near: N = colours.sample(uv0.add(n.xz.mul(0.35).mul(footprint))).level(level).rgb;
  const strength = near.dot(vec3(0.3, 0.55, 0.15));
  const above = from.y.sub(heightAt(uv0)).max(0);
  const bounce = mix(vec3(1), near.div(strength.max(0.04)).min(2.2), (sunprint.bounce as N).mul(smoothstep(0.02, 0.3, strength)).mul(above.mul(-1.3).exp()));
  const open = canopy(p).toVar();
  // The bodies already dim under a roof of leaves: there the edge of a shadow has less left to take.
  const floor: N = mix((sunprint.shade as N).mul(sunprint.roof), sunprint.shade, smoothstep(0.1, 0.75, open))
    // In the sea a shadow is lit by the water around it: it turns blue, it does not turn black.
    .mul(mix(vec3(1), hue, sunprint.blue));
  const net = irradiance(p).sub(1).mul(sunprint.caustic).mul(n.y.max(0).mul(0.8).add(0.2)).add(1).max(0.4);
  const direct = vec3(lit).add(through.mul(float(1).sub(lit)));
  return bounce.mul(floor).add(direct.mul(net.mul(sunprint.sun).sub(floor).max(0)));
}

let taken = 0, last: Tier | undefined;
/** Hands the picture to the darkroom. Call before the first frame. */
export function printFrom(sitters: Object3D[], fresh: boolean) {
  // Plants stand in the open. A reef lives under its own roofs, and needs more light from below them.
  sunprint.sun.value = fresh ? 1.4 : 1.6;
  sunprint.shade.value = fresh ? 0.3 : 0.5;
  sunprint.roof.value = fresh ? 1.55 : 2.6;
  // A world of its own keeps its own colour in the dark, and its lamp has given most of it already.
  const cast = own?.cast, level = cast ? cast[0] * 0.3 + cast[1] * 0.55 + cast[2] * 0.15 : 1;
  if (cast) hue.value.fromArray(cast).divideScalar(level).clampScalar(0.4, 1.7); else hue.value.set(0.62, 1.02, 1.6);
  sunprint.blue.value = fresh ? 0 : cast ? 0.35 : 0.7;
  relight((p, n) => mix(vec3(1), factor(p, n), inside(p).mul(sunprint.on)));
  /** Takes the photograph again when it is due: the leaves lean with the current, slowly. */
  return (tier: Tier, due = false) => {
    if (last !== tier) {
      last = tier;
      const w = tier === 'high' ? 3072 : tier === 'medium' ? 2048 : 1280;
      plate.setSize(w, w / 2);
      texel.value = 1 / w;
      wide.value = w;
      looks.value = tier === 'high' ? 6 : tier === 'medium' ? 4 : 3;
      taps.value = tier === 'high' ? 14 : tier === 'medium' ? 9 : 5;
      due = true;
    }
    if (!settled()) due = true;
    if (!due && taken++ % 8) return;
    const old = renderer.getRenderTarget(), clear = renderer.autoClear;
    renderer.setRenderTarget(plate);
    sitters.forEach((o, i) => {
      renderer.autoClear = i === 0;
      renderer.render(o as never, eye);
    });
    renderer.autoClear = clear;
    renderer.setRenderTarget(old);
  };
}
