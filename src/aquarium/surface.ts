import {
  BackSide,
  Color,
  FramebufferTexture,
  Frustum,
  Matrix4,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
} from 'three/webgpu';
import {
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  float,
  mix,
  normalize,
  positionGeometry,
  positionWorld,
  reflect,
  refract,
  screenUV,
  smoothstep,
  vec2,
  vec3,
  vec4,
  viewportTexture,
} from 'three/tsl';
import { distanceToPane, level, slopeField, studio, undulation } from './interface';
import { camera, renderer, scene } from '../render/stage';
import { reflection } from './mirrors';
import { lamp } from './light';
import type { N } from '../tsl';

export function surface(colour: N) {
  const q: N = positionGeometry,
    p: N = positionWorld;
  const group = new Group(),
    grid = new PlaneGeometry(12, 5, 192, 84);
  group.position.y = level;
  group.rotation.x = -Math.PI / 2;
  group.name = 'Open air-water interface';
  const height = undulation(vec2(q.x, q.y.negate()));
  const shape = q.add(vec3(0, 0, height));
  const slope = slopeField(p.xz);
  const shore = distanceToPane(p.xz);
  const steep = vec2(float(6).sub(p.x.abs()), float(2.5).sub(p.z.abs())).max(0).mul(-52).exp();
  const bend = slope.add(p.xz.sign().mul(steep).mul(0.354));
  const n: N = normalize(vec3(bend.x.negate(), 1, bend.y.negate()));
  const ray: N = normalize(p.sub(cameraPosition));
  const light = studio(reflect(ray, n), p, 0.056);
  const sight = n.dot(ray).negate().clamp(0.001, 1);
  // Exact unpolarised dielectric reflectance. k is n2 cos(theta2).
  const k = sight
    .mul(sight)
    .add(1.333 ** 2 - 1)
    .sqrt();
  const s = sight.sub(k).div(sight.add(k)).pow2();
  const parallel = sight.mul(1.333 ** 2);
  const r = parallel.sub(k).div(parallel.add(k)).pow2();
  const fresnel = s.add(r).mul(0.5);

  // A GPU-only copy made just as the surface is drawn. Refract the
  // actual frame including moving fish, instead of warping the sky alone.
  // The flat-water approximation tapers at the rim to avoid borrowing
  // a sample from outside the wet aperture.
  const target = new FramebufferTexture(1, 1);
  target.type = HalfFloatType;
  target.minFilter = target.magFilter = LinearFilter;
  const direction: N = refract(ray, n, 1 / 1.333);
  const flat: N = refract(ray, vec3(0, 1, 0), 1 / 1.333);
  const offset = direction.sub(flat).mul(2.26).add(flat.sub(ray).mul(0.355));
  const projected: N = (cameraProjectionMatrix as N).mul(cameraViewMatrix).mul(vec4(p.add(offset), 1));
  const through = projected.xy.div(projected.w).mul(vec2(0.5, -0.5)).add(0.5);
  const uv: N = screenUV;
  const projectedOffset = through.sub(uv);
  const bound = projectedOffset.length().mul(16).add(1);
  const fade = smoothstep(0.009, 0.4, shore).mul(smoothstep(0.03, 0.253, sight));
  const lookup = uv.add(projectedOffset.div(bound).mul(fade)).clamp(0.0003, 0.9997);
  const transmission = (viewportTexture(lookup, null, target) as N).rgb;
  const glancing = smoothstep(0.041, 0.44, sight).oneMinus();
  const transmitted = transmission.mul(vec3(0.97, 0.986, 0.977));
  const wash = colour
    .mul(0.036)
    .add(vec3(0.006, 0.011, 0.012))
    .mul(lamp);
  const glint = slope.x.sub(slope.y.mul(0.61)).abs().mul(3.69).pow(3).min(0.61);
  const gloss = light.mul(glint.mul(3.3).add(1.565)).add(lamp.mul(glint).mul(0.314));
  const reflected = gloss.add(wash);
  const water = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  water.positionNode = shape;
  water.colorNode = mix(transmitted, reflected, fresnel.add(0.036).add(glancing.mul(0.142)).min(0.976)).add(wash.mul(0.185));
  water.opacityNode = float(1);
  const open = new Mesh(grid, water);
  open.renderOrder = 18;
  group.add(open);
  // When the observer is below the waterline, rays through the front
  // pane see the underside, not an opaque bright cap.
  const mirror = reflection('y', level, true);
  const material = new MeshBasicNodeMaterial({ side: BackSide });
  material.positionNode = shape;
  const virtual = vec2(uv.x.oneMinus(), uv.y);
  // Project angular ripple offsets into the actual screen basis. Turn
  // the camera by a quarter turn and the striations turn with the tank.
  const along = (cameraViewMatrix as N).mul(vec4(bend.x, 0, bend.y, 0));
  const distort = vec2(along.x.mul(0.158), along.z.mul(0.684).sub(along.y.mul(0.24)));
  const boundary = smoothstep(0.014, 0.523, shore);
  const seen = mirror.sample(virtual.add(distort.mul(boundary)).clamp(0.002, 0.998));
  const echo = seen.rgb.add(colour.mul(lamp).mul(seen.a.oneMinus()).mul(0.71));
  const inside = n.dot(ray).abs();
  const window = smoothstep(0.633, 0.711, inside);
  const outside = studio(refract(ray, n.negate(), 1.333), p, 0.121);
  const tint = colour
    .mul(vec3(0.117, 0.156, 0.149))
    .add(vec3(0.008, 0.013, 0.016))
    .mul(lamp);
  const ripple = bend.y.mul(0.962).add(bend.x.mul(0.745)).add(0.893).clamp(0.48, 1.463);
  material.colorNode = mix(
    echo
      .mul(ripple)
      .mul(vec3(0.842, 0.911, 0.925))
      .add(tint),
    outside.add(tint.mul(1.84)),
    window
  ).add(lamp.mul(glint.mul(0.23)));
  const under = new Mesh(grid, material);
  group.add(under);
  const clip = new Matrix4(),
    view = new Frustum(),
    saved = new Color();
  return {
    group,
    open,
    under,
    capture(high: boolean) {
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      view.setFromProjectionMatrix(clip, camera.coordinateSystem);
      const previous = renderer.getRenderTarget();
      const bg = scene.background,
        alpha = renderer.getClearAlpha();
      renderer.getClearColor(saved);
      scene.background = null;
      renderer.setClearColor(0, 0);
      group.visible = false;
      try {
        mirror.draw(view, high);
      } finally {
        renderer.setRenderTarget(previous);
        renderer.setClearColor(saved, alpha);
        scene.background = bg;
        group.visible = true;
      }
    },
  };
}
