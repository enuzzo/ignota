import {
  Box3,
  Color,
  DoubleSide,
  Frustum,
  Group,
  HalfFloatType,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RenderTarget,
  Vector3,
} from 'three/webgpu';
import {
  abs,
  cameraPosition,
  dot,
  float,
  fog,
  mix,
  normalize,
  positionWorld,
  reflect,
  screenUV,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import { camera, renderer, scene } from '../render/stage';
import { lamp, ripples, seconds } from './light';
import type { N } from '../tsl';
import type { Layout } from './catalog';
import { waterTint } from './backdrop';

const t: N = seconds,
  p: N = positionWorld;
const waterColour = (layout: Layout) =>
  waterTint(
    layout === 'reef' ? vec3(0.016, 0.187, 0.34) : layout === 'sanzon' ? vec3(0.018, 0.094, 0.092) : vec3(0.217, 0.461, 0.463)
  );
const immersion = uniform(0);

// Integrate incident light along the line of sight at three depths.
// Samples live in light space, so the fine bands remain in the water
// when the camera turns and the far side fades into the lamp colour.
export function column(layout: Layout) {
  const v = p.sub(cameraPosition);
  const length = v.length();
  const shaft = (s: number) => {
    const q = v.mul(s).add(cameraPosition);
    const uv = q.xz.sub(q.y.mul(vec2(-0.136, 0.192))).mul(0.15);
    const trace = ripples.sample(uv.add(t.mul(vec2(0.013, -0.012))));
    return trace.r
      .mul(0.49)
      .add(trace.b.mul(0.62))
      .mul(smoothstep(-3, 2.63, q.y).mul(0.61).add(0.49));
  };
  const beam = shaft(0.211).add(shaft(0.493)).add(shaft(0.783));
  const fogColour = waterColour(layout).mul(beam.mul(0.362).add(0.284)).mul(lamp);
  const density = length
    .sub(0.16)
    .max(0)
    .mul(layout === 'reef' ? -0.127 : -0.102)
    .exp()
    .oneMinus();
  scene.fogNode = fog(fogColour, density.mul(immersion));
}

type Axis = 'x' | 'y' | 'z';

// Plane mirrors have a moving virtual viewpoint. For each visible
// pane, reflect the eye, its gaze and up vector. The image has opposite
// parity so only the horizontal texture coordinate is reversed.
function reflection(axis: Axis, position: number) {
  const eye = new PerspectiveCamera();
  const target = new RenderTarget(2, 2, { type: HalfFloatType });
  const hit = new Box3(new Vector3(-6, -2.7, -2.5), new Vector3(6, 2.7, 2.5));
  hit.min[axis] = position - 0.024;
  hit.max[axis] = position + 0.024;
  const gaze = new Vector3();
  const map = texture(target.texture) as N;
  return {
    sample(uv: N) {
      return map.sample(uv);
    },
    draw(frustum: Frustum, high: boolean) {
      if (!frustum.intersectsBox(hit)) return;
      const size = high ? 497 : 294;
      target.setSize(Math.round(size * Math.sqrt(camera.aspect)), Math.round(size / Math.sqrt(camera.aspect)));
      eye.aspect = camera.aspect;
      eye.fov = camera.fov;
      eye.near = 0.015;
      eye.far = 29;
      eye.updateProjectionMatrix();
      eye.position.copy(camera.position);
      eye.position[axis] = 2 * position - eye.position[axis];
      eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      eye.up[axis] *= -1;
      camera.getWorldDirection(gaze);
      gaze[axis] *= -1;
      eye.lookAt(gaze.add(eye.position));
      renderer.setRenderTarget(target);
      renderer.render(scene, eye);
    },
  };
}

export function interior(layout: Layout) {
  const group = new Group();
  group.name = 'Immersed glass';
  const water = waterColour(layout);
  const toward: N = normalize(p.sub(cameraPosition));
  const air = (threshold: N) => smoothstep(0.632, 0.694, threshold);
  const mask = (x: N, r: number, blur: number) => float(1).sub(smoothstep(r, r + blur, abs(x)));
  const uv = vec2(float(1).sub((screenUV as N).x), (screenUV as N).y);
  const mirrors: ReturnType<typeof reflection>[] = [];
  function pane(w: number, h: number, x: number, y: number, z: number, rX: number, rY: number, colour: N) {
    const material = new MeshBasicNodeMaterial({ side: DoubleSide });
    material.colorNode = colour;
    const panel = new Mesh(new PlaneGeometry(w, h), material);
    panel.rotation.set(rX, rY, 0);
    panel.position.set(x, y, z);
    group.add(panel);
  }
  const beyond = (ray: N) => {
    const glow = smoothstep(-0.5, 0.46, ray.y);
    return water
      .mul(glow.mul(0.89).add(0.247))
      .add(vec3(0.09, 0.11, 0.107).mul(glow.pow(2)))
      .mul(lamp);
  };
  for (const side of [1, -1, 0]) {
    const normal = side ? vec3(-side, 0, 0) : vec3(0, 0, -1);
    const incidence = abs(dot(toward, normal));
    const ray = reflect(toward, normal);
    const mirror = reflection(side ? 'x' : 'z', side ? 6 * side : 2.5);
    mirrors.push(mirror);
    const reflected = mirror.sample(uv);
    const image = reflected.rgb.add(beyond(ray).mul(reflected.a.oneMinus()));
    // A tall, diffused source beyond low-iron glass.
    const u = side ? p.z.add(toward.z.mul(4.7)) : p.x.add(toward.x.mul(5.2));
    const v = p.y.add(toward.y.mul(5.2));
    const light = mask(u.add(side ? 2.9 : 4.7), 1.15, 1.42).mul(mask(v.sub(0.83), 1.92, 2.12));
    const blinds = mask(u.add(side ? 2.9 : 4.7), 0.03, 0.28).mul(0.34);
    const edge = side ? p.z.mul(0.4) : p.x.mul(0.166);
    const seam = smoothstep(0.989, 0.999, abs(edge));
    const room = water
      .mul(
        v
          .mul(0.132)
          .clamp(-0.27, 0.54)
          .add(side ? 0.63 : 0.421)
      )
      .add(
        vec3(0.61, 0.79, 0.74)
          .mul(light)
          .mul(float(1).sub(blinds))
          .mul(layout === 'sanzon' ? 0.12 : 0.416)
      );
    const line = smoothstep(2.656, 2.685, p.y).mul(0.33).add(seam.mul(0.034));
    const glass = mix(
      image.mul(0.87).add(water.mul(lamp).mul(0.093)),
      room.mul(lamp).add(image.mul(0.131)),
      air(incidence)
    ).add(lamp.mul(line));
    pane(side ? 5.02 : 12.02, 5.425, side * 6, 0, side ? 0 : 2.502, 0, side ? Math.PI / 2 : 0, glass);
  }
  // Beyond the critical angle the underside is a mirror. Through
  // Snell's window the fish sees a pair of diffused light bars.
  const rip = ripples.sample(p.xz.mul(0.213).add(t.mul(vec2(-0.012, 0.021)))).gb.sub(0.5);
  const swell = ripples
    .sample(
      p.zx
        .mul(0.423)
        .add(t.mul(vec2(0.038, 0.021)))
        .add(rip.mul(0.115))
    )
    .bg.sub(0.5);
  const normal = normalize(vec3(rip.x.add(swell.x).mul(0.197), -1, rip.y.add(swell.y).mul(0.234)));
  const sight = abs(dot(toward, normal));
  const roof = reflection('y', 2.7);
  mirrors.push(roof);
  const reflected = roof.sample(uv.add(normal.xz.mul(0.32)));
  const mirror = reflected.rgb.add(beyond(reflect(toward, normal)).mul(reflected.a.oneMinus()));
  const distorted = p.xz.add(normal.xz.mul(2.41)).add(toward.xz.mul(1.38));
  const bars = abs(distorted.y).sub(0.654);
  const lampImage = mask(distorted.x, 4.17, 0.685).mul(
    mask(bars, 0.164, 0.18)
      .mul(1.88)
      .add(mask(bars, 0.24, 1.35).mul(0.53))
  );
  const dome = vec3(0.483, 0.731, 0.84).add(lampImage);
  const sky = mix(mirror.mul(0.862).add(water.mul(lamp).mul(0.13)), dome.mul(lamp), air(sight));
  pane(12.04, 5.04, 0, 2.698, 0, Math.PI / 2, 0, sky);
  scene.add(group);
  const clear = new Color(),
    frustum = new Frustum(),
    clip = new Matrix4();
  return (submerged: boolean, high: boolean) => {
    group.visible = false;
    immersion.value = Number(submerged);
    if (!submerged) return;
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(clip, camera.coordinateSystem);
    const old = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha(),
      background = scene.background;
    renderer.getClearColor(clear);
    scene.background = null;
    renderer.setClearColor(0, 0);
    for (const pane of mirrors) pane.draw(frustum, high);
    renderer.setRenderTarget(old);
    renderer.setClearColor(clear, alpha);
    scene.background = background;
    group.visible = true;
  };
}
