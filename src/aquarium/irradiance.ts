import {
  AdditiveBlending,
  Color,
  DoubleSide,
  HalfFloatType,
  QuadMesh,
  InstancedBufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
  OrthographicCamera,
  PlaneGeometry,
  RenderTarget,
  Scene,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  attribute,
  dFdx,
  dFdy,
  float,
  mix,
  normalize,
  positionGeometry,
  refract,
  screenUV,
  texture,
  uniform,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import type { N } from '../tsl';
import type { Tier } from '../render/pacer';

// A receiver is indexed by the point where the undisturbed light ray
// entered the water. One RGB texel describes three horizontal sections
// of that ray bundle in a 1.4 m by 0.7 m light field.
const size = vec2(14, 7);
const drift = vec2(0.127, -0.097);
const target = new RenderTarget(512, 256, { type: HalfFloatType, depthBuffer: false });
const raw = target.clone();
const atlas: N = texture(target.texture);
const samples = uniform(512 * 256);
export function irradiance(p: N): N {
  const depth = float(2.7).sub(p.y).clamp(0, 5.4);
  const entry = p.xz.sub(drift.mul(depth));
  const field = atlas.sample(entry.div(size).add(0.5));
  const shallow = mix(1, field.r, depth.div(1.18).min(1));
  const middle = mix(shallow, field.g, depth.sub(1.18).div(1.99).clamp());
  const energy = mix(middle, field.b, depth.sub(3.17).div(2.02).clamp());
  // A diffuse bar contributes direct light even in the gaps between
  // folds. Keep the bright core, compress the very rare singularity.
  const excess = energy.sub(1.7).max(0);
  return energy.min(1.7).add(excess.div(excess.mul(0.65).add(1)));
}

export function causticProjector(renderer: WebGPURenderer, slope: (q: N) => N) {
  const scene = new Scene();
  scene.background = new Color(0);
  const eye = new OrthographicCamera(-7, 7, 3.5, -3.5, 0.1, 2);
  eye.position.z = 1;
  const material = new MeshBasicNodeMaterial({
    side: DoubleSide,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  material.forceSinglePass = true;
  const landing: N = attribute('landing', 'vec4');
  const p: N = positionGeometry;
  const q = p.xy.mul(vec2(1, -1));
  const gradient = slope(q);
  const normal = normalize(vec3(gradient.x.negate(), 1, gradient.y.negate()));
  const incident = normalize(vec3(0.1706, -1, -0.1303));
  const ray: N = refract(incident, normal, 1 / 1.333);
  const offset = ray.xz.div(ray.y.negate().max(0.1)).sub(drift).mul(landing.w);
  material.positionNode = p.add(vec3(offset.x, offset.y.negate(), 0));
  // The change of coordinates from a receiver pixel back to the source
  // gives the incoming energy per unit area. Two overlapping triangles
  // contribute independently, including where the mapping has folded.
  const src: N = varying(q.div(size));
  const dx: N = dFdx(src),
    dy: N = dFdy(src);
  const flux = dx.x.mul(dy.y).sub(dx.y.mul(dy.x)).abs().mul(samples).min(5.8);
  material.colorNode = landing.xyz.mul(flux);
  const grids = [214, 160, 112].map((n) => {
    const geo = new PlaneGeometry(14, 7, n, n / 2);
    geo.setAttribute(
      'landing',
      new InstancedBufferAttribute(new Float32Array([1, 0, 0, 1.18, 0, 1, 0, 3.17, 0, 0, 1, 5.19]), 4)
    );
    return geo;
  });
  const lens = new Mesh(grids[0], material);
  lens.frustumCulled = false;
  lens.count = 3;
  lens.name = 'Refracted light';
  scene.add(lens);
  // Prefilter energy in light space without offscreen multisampling.
  // The bar has finite width, so it softens very narrow focal lines.
  const capture: N = texture(raw.texture),
    blur = new MeshBasicNodeMaterial({ toneMapped: false });
  const uv: N = screenUV;
  const offsetA = vec2(0.00071, 0.00256),
    offsetB = vec2(0.00128, -0.00142);
  blur.colorNode = capture
    .sample(uv.add(offsetA))
    .rgb.add(capture.sample(uv.sub(offsetA)).rgb)
    .add(capture.sample(uv.add(offsetB)).rgb)
    .add(capture.sample(uv.sub(offsetB)).rgb)
    .mul(0.25);
  const iris = new QuadMesh(blur);
  let previous: Tier | undefined;
  return function expose(tier: Tier) {
    if (previous !== tier) {
      previous = tier;
      const i = tier === 'high' ? 0 : tier === 'medium' ? 1 : 2;
      lens.geometry = grids[i];
      const n = [576, 400, 272][i];
      raw.setSize(n, n / 2);
      target.setSize(n, n / 2);
      samples.value = (n * n) / 2;
    }
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(raw);
    renderer.render(scene, eye);
    renderer.setRenderTarget(target);
    iris.render(renderer);
    renderer.setRenderTarget(old);
  };
}
