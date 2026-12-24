import { night } from './nature/nocturne';
import { evening } from './nature/nightfall';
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
import { pane, realm, seas } from './ignota/realm';
import { own } from './scapes/water';
import { horizon } from './scapes/horizon';

import { screens, type Screen } from './screens';

const weight = uniform(0);
const zenith = uniform(new Color());
const nadir = uniform(new Color());
export function setScreen(value: Screen) {
  const [upper, lower] = screens[value];
  zenith.value.set(upper);
  nadir.value.set(lower);
  weight.value = Number(value !== 'natural');
}
const p: N = positionWorld;

export function waterTint(original: N): N {
  return mix(
    night ? vec3(...evening()!.tint) : original,
    mix(nadir, zenith, 0.54)
      .mul(0.72)
      .add(vec3(0.006, 0.014, 0.018)),
    weight
  );
}

/** The light a tank gives to the room: its lit wall and what swims before it, as one colour. */
export function glow(layout: Layout): N {
  const [low, high] = own ? own.wall
    : realm ? [seas[realm].wall, seas[realm].glow]
    : night ? evening()!.wall.map(([r, g, b]) => [1.6 * r + 0.008, 1.4 * g + 0.006, 1.3 * b])
    : layout === 'reef' ? [[0.012, 0.094, 0.214], [0.02, 0.12, 0.25]]
    : layout === 'sanzon' ? [[0.012, 0.03, 0.036], [0.02, 0.05, 0.055]]
    : layout === 'ryuboku' ? [[0.6, 0.78, 0.71], [0.6, 0.78, 0.71]] : [[0.68, 0.88, 1], [0.68, 0.88, 1]];
  const [r, g, b] = low.map((c, i) => 0.36 * c + 0.36 * high[i] + 0.035);
  return mix(vec3(r, g, b), mix(nadir, zenith, 0.5).mul(0.7).add(0.02), weight);
}

// The vertical glass transmits only the wall colour. Keep the same
// colour field in tracking, orbit and underwater views. No scene UVs.
export function wall(layout: Layout) {
  const plain = panel(layout, p);
  const far = own ? own.far : evening()?.far;
  if (realm && !own || !far) return plain;
  // The bright place is part of the water behind the far shapes, so they stand against it.
  const { wall, light } = horizon(far, plain.div(lamp));
  return mix(wall.mul(lamp).add(light), plain, weight);
}

/** What the scape takes from the light on the screen: each step into the tank throws a wider, softer shade. */
function shade(p: N): N {
  const near = canopy(p.mul(vec3(.985,1,.96)));
  const middle = canopy(vec3(p.x.mul(.96).add(.12), p.y.add(.16), p.z.mul(.62)));
  const far = canopy(vec3(p.x.mul(.93).add(.26), p.y.add(.38), p.z.mul(.22)));
  return near.mul(.42).add(middle.mul(.34)).add(far.mul(.24));
}

/** The light of the wall at a point of it, without what stands far behind. A mirror needs no fine shade. */
export function panel(layout: Layout, p: N, fine = true): N {
  if (realm && !own) return mix(pane(p), mix(nadir, zenith, smoothstep(-2.7, 2.7, p.y)).mul(pool(p).pow(1.7).add(.12)).mul(lamp), weight);
  const daylight = layout === 'reef' ? vec3(.012,.094,.214)
    : layout === 'sanzon' ? vec3(.006,.024,.034)
    : layout === 'ryuboku' ? vec3(.6,.78,.71) : vec3(.68,.88,1);
  const height = smoothstep(-2.7,2.7,p.y), dark = own ? undefined : evening(), sun = own ? own.sun : dark?.sun;
  const base = own ? mix(vec3(...own.wall[0]), vec3(...own.wall[1]), height) : dark ? mix(vec3(...dark.wall[0]), vec3(...dark.wall[1]), height) : daylight;
  // The lamp grazes the pane: brightest under the bars, dying towards the
  // lower corners, dimmed where plants and stone stand in its way.
  const fall = own ? (own.pale ? pool(p).pow(1.35).mul(.86).add(.24) : pool(p).pow(1.7).mul(1.05).add(.12)) : layout === 'reef' || layout === 'sanzon' || night ? pool(p).pow(1.7).mul(1.05).add(.12) : pool(p).pow(1.35).mul(.86).add(.24);
  // A lamp behind the diffuser: a wide soft heart, a little above the middle, that dies towards the corners.
  const pale = own ? own.pale : layout !== 'reef' && layout !== 'sanzon' && !night;
  const heart = vec2(p.x.add(p.z.add(2.5).mul(p.x.sign())).div(5.2), p.y.sub(.55).div(2.9)).length().pow2().negate().exp();
  const hot = heart.mul(pale ? .24 : .46).add(pale ? .61 : .74);
  const graze = fall.mul(hot).mul((fine ? shade(p) : canopy(p.mul(vec3(.985,1,.96)))).mul(.56).add(.44));
  // The skimmer hangs a finger away from two panes and shades them.
  const off = vec3(p.x.sub(inlet[0]).abs().sub(.2).max(0), float(1.36).sub(p.y).max(0).mul(.62), p.z.sub(inlet[1]).abs().sub(.22).max(0)).length();
  const berth = off.mul(3).pow2().negate().exp().mul(.42).oneMinus();
  const plain = mix(base,mix(nadir,zenith,height),weight).mul(graze).mul(own ? 1 : berth);
  if (!sun) return plain.mul(lamp);
  return plain.add(sunOf(sun, p).mul(weight.mul(own?.far || dark ? -1 : 0).add(1))).mul(lamp);
}
function sunOf([x, y, w, h, colour]: NonNullable<NonNullable<typeof own>['sun']>, p: N): N {
  // Through a coloured screen the bright place is a brighter place of that colour: left as it was, a dark blue stayed pale.
  return mix(vec3(...colour), mix(nadir, zenith, 0.35).mul(1.5), weight).mul(vec2(p.x.sub(x).div(w), p.y.sub(y).div(h)).length().pow2().negate().exp());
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
      m.positionNode = edge.add(vec3(0, undulation(q).add(0.02).mul(edge.y.add(2.7).div(5.4)), 0));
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
  const water = surface(waterTint(vec3(.23,.46,.51)), layout);
  group.add(water.group);
  return { group, open: water.open, under: water.under, capture: water.capture };
}
