import { Color, DoubleSide, Frustum, Group, Matrix4, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';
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
  refract,
  screenUV,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import { camera, renderer, scene } from '../render/stage';
import { lamp } from './light';
import { reflection } from './mirrors';
import { slopeField, studio } from './interface';
import { irradiance } from './irradiance';
import type { N } from '../tsl';
import type { Layout } from './catalog';
import { waterTint } from './backdrop';

const p: N = positionWorld;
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
    const trace = irradiance(q);
    return trace
      .mul(0.48)
      .add(0.52)
      .mul(smoothstep(-3, 2.63, q.y).mul(0.61).add(0.49));
  };
  const beam = shaft(0.211).add(shaft(0.493)).add(shaft(0.783));
  // Forward scattering peaks when the eye turns toward the light.
  const cosine = normalize(v).dot(vec3(-0.126, 0.987, 0.096));
  const phase = float(1.123).sub(cosine.mul(0.702)).max(0.16).pow(-1.5);
  const fogColour = waterColour(layout)
    .mul(beam.mul(0.19).add(0.36))
    .mul(lamp)
    .add(
      lamp
        .mul(vec3(0.014, 0.023, 0.025))
        .mul(phase)
        .mul(beam)
    );
  const density = length
    .sub(0.16)
    .max(0)
    .mul(layout === 'reef' ? -0.127 : -0.102)
    .exp()
    .oneMinus();
  scene.fogNode = fog(fogColour, density.mul(immersion));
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
  const slope = slopeField(p.xz);
  const normal = normalize(vec3(slope.x, -1, slope.y));
  const sight = abs(dot(toward, normal));
  const roof = reflection('y', 2.7);
  mirrors.push(roof);
  const reflected = roof.sample(uv.add(normal.xz.mul(0.32)));
  const mirror = reflected.rgb.add(beyond(reflect(toward, normal)).mul(reflected.a.oneMinus()));
  const through: N = refract(toward, normal, 1.333);
  const dome = studio(through, p, 0.083)
    .add(lamp.mul(vec3(0.225, 0.343, 0.375)))
    .mul(1.136);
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
