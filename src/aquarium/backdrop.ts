import { night } from './nature/nocturne';
import { BackSide, PlaneGeometry, Color, Group, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  cameraPosition,
  positionGeometry,
  mix,
  normalWorld,
  normalize,
  positionWorld,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import type { N } from '../tsl';
import { lamp, ripples, seconds } from './light';
import type { Layout } from './catalog';
import { undulation } from './interface';
import { surface } from './surface';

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

export function waterTint(original: N): N {
  return mix(
    night ? vec3(0.024, 0.126, 0.236) : original,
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
  if (night) {
    const lateral = p.x.add(p.z.mul(0.21)).sub(night === 'ryuboku' ? 1.71 : 0.14);
    const arc = lateral.sub(p.y.mul(0.32)).mul(0.316);
    const pool = arc.pow2().mul(-1).exp().mul(vertical.mul(0.91).add(0.18));
    const beam = ripples.sample(vec2(arc.mul(.54).add(t.mul(.007)), p.y.mul(.033).sub(t.mul(.01)))).r;
    const streaks = shafts.mul(3.4).add(beam.mul(.37)).add(.69).mul(pool);
    const halo = night === 'sanzon' ? vec3(0.41, 0.133, 0.423)
      : night === 'iwagumi' ? vec3(0.069, 0.66, 0.65) : vec3(0.024, 0.435, 0.494);
    original = vec3(0.011, 0.021, 0.059).add(halo.mul(streaks)).mul(lamp).mul(facet);
  }
  return mix(original, print, weight);
}

// A four-sided diffusion screen, open above the waterline.
export function showcase(layout: Layout) {
  const group = new Group();
  group.name = 'Exterior reflections';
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
  for (const side of [-1, 1])
    for (const front of [true, false]) {
      const geo = new PlaneGeometry(front ? 12 : 5, 5.4, front ? 192 : 84, 1);
      const m = rear.clone();
      const edge: N = positionGeometry;
      const q = front ? vec2(edge.x.mul(side), 2.5 * side) : vec2(6 * side, edge.x.mul(-side));
      m.positionNode = edge.add(vec3(0, undulation(q).add(0.002).mul(edge.y.add(2.7).div(5.4)), 0));
      const sheet = new Mesh(geo, m);
      if (front) {
        sheet.position.z = side * 2.5;
        sheet.rotation.y = side < 0 ? Math.PI : 0;
      } else {
        sheet.position.x = side * 6;
        sheet.rotation.y = side * Math.PI * 0.5;
      }
      sheet.name = 'Far diffuser';
      group.add(sheet);
    }
  const water = surface(waterTint(base));
  group.add(water.group);
  return { group, open: water.open, under: water.under, capture: water.capture };
}
