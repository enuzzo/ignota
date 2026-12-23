import { night } from './nature/nocturne';
import { BackSide, PlaneGeometry, Color, Group, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  cameraPosition,
  float,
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
import { lamp } from './light';
import type { Layout } from './catalog';
import { inlet, undulation } from './interface';
import { pool } from './lamp';
import { canopy } from './nature/canopy';
import { surface } from './surface';
import { pane, realm } from './ignota/realm';
import { own } from './scapes/water';
import { horizon } from './scapes/horizon';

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
const p: N = positionWorld;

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

// The vertical glass transmits only the wall colour. Keep the same
// colour field in tracking, orbit and underwater views. No scene UVs.
export function wall(layout: Layout) {
  if (realm && !own) return mix(pane(p), mix(nadir, zenith, smoothstep(-2.7, 2.7, p.y)).mul(pool(p).pow(1.7).add(.12)).mul(lamp), weight);
  const daylight = layout === 'reef' ? vec3(.012,.094,.214)
    : layout === 'sanzon' ? vec3(.006,.024,.034)
    : layout === 'ryuboku' ? vec3(.6,.78,.71) : vec3(.68,.88,1);
  const height = smoothstep(-2.7,2.7,p.y);
  const base = own ? mix(vec3(...own.wall[0]), vec3(...own.wall[1]), height) : night ? vec3(.009,.053,.113) : daylight;
  // The lamp grazes the pane: brightest under the bars, dying towards the
  // lower corners, dimmed where plants and stone stand in its way.
  const fall = own ? (own.pale ? pool(p).pow(1.35).mul(.86).add(.24) : pool(p).pow(1.7).mul(1.05).add(.12)) : layout === 'reef' || layout === 'sanzon' || night ? pool(p).pow(1.7).mul(1.05).add(.12) : pool(p).pow(1.35).mul(.86).add(.24);
  const graze = fall.mul(canopy(p.mul(vec3(.985,1,.96))).mul(.5).add(.5));
  // The skimmer hangs a finger away from two panes and shades them.
  const off = vec3(p.x.sub(inlet[0]).abs().sub(.2).max(0), float(1.36).sub(p.y).max(0).mul(.62), p.z.sub(inlet[1]).abs().sub(.22).max(0)).length();
  const berth = off.mul(3).pow2().negate().exp().mul(.42).oneMinus();
  if (own?.far) {
    // The bright place is part of the water behind the far shapes, so they stand against it.
    const { wall, light } = horizon(own.far, own.sun ? base.mul(graze).add(sunOf(own.sun)) : base.mul(graze));
    return mix(wall.mul(lamp).add(light), mix(nadir,zenith,height).mul(graze).mul(lamp), weight);
  }
  const plain = mix(base,mix(nadir,zenith,height),weight).mul(graze).mul(own ? 1 : berth);
  if (!own?.sun) return plain.mul(lamp);
  return plain.add(sunOf(own.sun)).mul(lamp);
}
function sunOf([x, y, w, h, colour]: NonNullable<NonNullable<typeof own>['sun']>): N {
  return vec3(...colour).mul(vec2(p.x.sub(x).div(w), p.y.sub(y).div(h)).length().pow2().negate().exp());
}

export function showcase(layout: Layout) {
  const group = new Group();
  group.name = 'Clear vertical glass';
  const ray: N = normalize(p.sub(cameraPosition));
  const n: N = normalWorld;
  const angle = n.dot(ray).abs();
  const side = angle.mul(0.22).add(0.76);
  const rear = new MeshBasicNodeMaterial({ side: BackSide });
  rear.colorNode = wall(layout).mul(side);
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
  const water = surface(waterTint(vec3(.23,.46,.51)));
  group.add(water.group);
  return { group, open: water.open, under: water.under, capture: water.capture };
}
