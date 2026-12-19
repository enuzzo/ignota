import { BackSide, BoxGeometry, Color, Group, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  cameraPosition,
  float,
  fwidth,
  mix,
  normalWorld,
  normalize,
  positionWorld,
  reflect,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import type { N } from '../tsl';
import { lamp, ripples, seconds } from './light';
import type { Layout } from './catalog';

import { screens, type Screen } from './screens';

const weight = uniform(0);
const zenith = uniform(new Color());
const nadir = uniform(new Color());
export let currentScreen: Screen = 'natural';
export function setScreen(value: Screen) {
  currentScreen = value;
  const [upper, lower] = screens[value];
  zenith.value.set(upper);
  nadir.value.set(lower);
  weight.value = Number(value !== 'natural');
}
const p: N = positionWorld,
  t: N = seconds;
const white = vec3(0.9, 1, 1.04);

export function waterTint(original: N): N {
  return mix(
    original,
    mix(nadir, zenith, 0.54)
      .mul(0.72)
      .add(vec3(0.006, 0.014, 0.018)),
    weight
  );
}

export function surfaceLight(original: N, reflection: N): N {
  return mix(original, reflection, weight);
}

export function paper(original: N, facet = 1): N {
  const vertical = smoothstep(-2.36, 2.85, p.y);
  const falloff = p.x.mul(0.105).pow2().mul(-0.74).exp();
  const ray = vec2(p.x.add(p.z.mul(0.47)).mul(0.113).mul(p.y.mul(0.052).add(0.87)), p.y.mul(0.032));
  const ripple = ripples.sample(ray.add(t.mul(vec2(0.009, -0.011)))).g;
  const returnLight = ripples.sample(ray.mul(1.73).add(t.mul(vec2(-0.022, 0.018)))).b;
  const shafts = ripple.sub(0.51).mul(0.232).add(returnLight.sub(0.52).mul(0.146));
  const diffusion = falloff.mul(0.47).add(0.73).mul(shafts.mul(vertical).add(1));
  const print = mix(nadir, zenith, vertical).mul(diffusion).mul(lamp).mul(facet);
  return mix(original, print, weight);
}

// A closed rimless tank for a moving exterior eye. Render the distant
// diffuser on the back faces and only the glass reflections on the front.
export function showcase(layout: Layout) {
  const group = new Group();
  group.name = 'Rimless glass';
  const shell = new BoxGeometry(12.024, 5.424, 5.024);
  const base =
    layout === 'reef'
      ? vec3(0.005, 0.059, 0.155)
      : layout === 'sanzon'
        ? vec3(0.008, 0.028, 0.032)
        : layout === 'ryuboku'
          ? vec3(0.46, 0.627, 0.505)
          : vec3(0.52, 0.743, 0.876);
  const haze =
    layout === 'reef' || layout === 'sanzon'
      ? smoothstep(-2.45, 2.96, p.y).mul(1.1).add(0.22)
      : p.y.add(0.59).mul(0.526).pow2().mul(-1).exp().mul(0.55).add(0.73);
  const ray: N = normalize(p.sub(cameraPosition));
  const n: N = normalWorld;
  const angle = n.dot(ray).abs();
  const side = angle.mul(0.22).add(0.76);
  const rear = new MeshBasicNodeMaterial({ side: BackSide });
  rear.colorNode = paper(base.mul(haze).mul(lamp)).mul(side).mul(n.y.abs().mul(-0.45).add(1));
  group.add(new Mesh(shell, rear));
  const front = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const d = vec3(6.012, 2.712, 2.512).sub(p.abs()).add(n.abs().mul(12));
  const edge = d.x.min(d.y).min(d.z);
  const pixel = (fwidth(edge) as N).max(0.003).mul(0.65);
  const band = (x: N, r: number, aa: N = pixel) =>
    smoothstep(float(r).sub(aa), aa.add(r), x.abs()).oneMinus().mul(float(r).div(aa).min(1));
  const rim = band(edge, 0.033);
  const score = band(edge.sub(0.006), 0.008);
  const light = p.x.mul(0.91).add(p.z.mul(0.42)).add(ray.x.mul(6.4)).add(p.y.mul(0.14));
  const softbox = light
    .abs()
    .sub(3.79)
    .mul(1.54)
    .pow2()
    .negate()
    .exp()
    .mul(smoothstep(-0.53, 2.6, p.y));
  const fresnel = float(1).sub(angle).pow(5);
  const flow = p.xz.mul(0.249).add(t.mul(vec2(0.021, -0.016)));
  const wave = ripples.sample(flow).gb.sub(0.5);
  const cross = ripples
    .sample(
      p.zx
        .mul(0.472)
        .add(t.mul(vec2(-0.029, 0.018)))
        .add(wave.mul(0.092))
    )
    .bg.sub(0.5);
  const swell = wave.add(cross.mul(0.72));
  const waterY = p.y.add(swell.x.mul(0.029)).add(swell.y.mul(0.013)).sub(2.637);
  const waterline = smoothstep(-0.013, 0.016, waterY);
  const meniscus = band(waterY, 0.01, (fwidth(waterY) as N).max(0.005).mul(0.79));
  const sky = n.y.max(0);
  // The surface is open. Aim each perturbed reflection at the two light
  // bars above it. Their apparent shape depends on the observer's angle.
  const slope = normalize(vec3(swell.x.mul(0.195), 1, swell.y.mul(0.195)));
  const reflected: N = reflect(ray, slope);
  const atLamp = p.xz.add(reflected.xz.mul(float(1.58).div(reflected.y.max(0.08))));
  const bar = atLamp.y.abs().sub(0.654).abs();
  const footprint = smoothstep(4.06, 4.47, atLamp.x.abs()).oneMinus();
  const gleam = footprint.mul(
    smoothstep(0.018, 0.107, bar).oneMinus().mul(0.61).add(bar.mul(2.24).pow2().negate().exp().mul(0.22))
  );
  const low = reflected.y.max(0).oneMinus().pow(5);
  const skyImage = vec3(0.192, 0.364, 0.494)
    .mul(low.mul(0.49).add(0.18).add(swell.y.mul(0.18)))
    .add(white.mul(gleam.mul(1.19).add(low.mul(0.142))));
  const studio = mix(white.mul(softbox.mul(0.35).add(0.09)), skyImage, sky);
  const fresnelGlass = fresnel.mul(0.38).add(0.018).add(softbox.mul(0.06)).add(waterline.mul(0.043));
  const fresnelWater = low.mul(0.57).add(0.042).add(gleam.mul(0.27)).add(swell.x.mul(0.043));
  front.colorNode = mix(studio.mul(lamp), vec3(0.031, 0.129, 0.118).add(score.mul(0.71)), rim).add(
    meniscus.mul(0.62).mul(lamp)
  );
  front.opacityNode = mix(fresnelGlass, fresnelWater, sky).add(rim.mul(0.88)).add(meniscus.mul(0.73)).clamp(0.012, 0.98);
  const cover = new Mesh(shell, front);
  cover.renderOrder = 20;
  group.add(cover);
  return group;
}
