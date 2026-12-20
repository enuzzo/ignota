import {
  DoubleSide,
  DynamicDrawUsage,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
  type BufferGeometry,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cos,
  float,
  mix,
  normalize,
  positionGeometry,
  positionWorld,
  sin,
  smoothstep,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import type { N } from '../../tsl';
import { lamp } from '../light';
import { daylight, grain } from '../nature/daylight';

export interface GrazerPose {
  forward: { x: number; y: number; z: number };
  up: { x: number; y: number; z: number };
  right: { x: number; y: number; z: number };
  point: { x: number; y: number; z: number };
  length: number;
  time: number;
  gait: number;
  pace: number;
  forage: number;
  variant: number;
  dye: number;
}

const section = (a: N, part: number) => a.x.sub(part).abs().oneMinus().clamp(0, 1);
function shell(a: N, p: N, spot: N, cell: N, variant: N) {
  const v = a.z,
    u = a.y;
  const tail = section(a, 7);
  const eye = section(a, 6);
  const face = section(a, 1);
  const armor = section(a, 2);
  const isShell = face.add(armor);
  const broken = cell.g.sub(0.5).mul(0.028).add(spot.r.sub(0.5).mul(0.097));
  // An irregular white saddle, a broad red mask and two broken bands.
  // Pattern extent follows the individual. Widening the white saddle
  // leaves a few red chromatophores visible at the pleural margin.
  const grade = variant.x.sub(0.5);
  const along = p.x.add(broken).sub(v.mul(0.026)).add(grade.mul(0.029));
  const cap = smoothstep(0.191, 0.205, along);
  const brim = along.sub(0.111).add(v.mul(0.042)).abs();
  const second = smoothstep(0.031, 0.038, brim.add(grade.mul(0.014)))
    .oneMinus()
    .mul(face);
  const middle = smoothstep(0.044, 0.055, along.add(0.133).sub(grade.mul(0.044)).abs().add(v.mul(0.027))).oneMinus();
  const last = smoothstep(0.033, 0.041, along.add(0.327).add(grade.mul(0.027)).abs()).oneMinus();
  const dots = cell.r.add(spot.g.mul(0.26)).sub(0.121);
  const border = cap.max(second).max(middle).max(last);
  const rough = variant.y.mul(0.221).add(0.778).mul(dots.mul(0.63).add(0.71));
  const red = mix(vec3(0.331, 0.001, 0.002), vec3(1.12, 0.016, 0.017), rough.mul(0.821));
  const white = vec3(0.869, 0.804, 0.679).mul(spot.r.mul(0.446).add(cell.r.mul(0.481)).add(0.514));
  const pigment = mix(white, red, border);
  const pleuron = u.mul(6).fract();
  const cuff = smoothstep(0.356, 0.498, pleuron.sub(0.5).abs()).mul(armor);
  const joint = a.w.mul(0.692).add(0.297).mul(cuff.mul(-0.253).add(1));
  const dust = smoothstep(0.651, 0.81, cell.r.add(spot.g.mul(0.28))).mul(0.137);
  const spots = mix(pigment, white, dust);
  const fringe = smoothstep(-0.98, -0.793, v).oneMinus();
  const glazed = mix(spots, vec3(0.746, 0.394, 0.261), fringe.mul(0.35));
  const translucent = smoothstep(0.701, 0.985, v.abs()).mul(0.109);
  const clean = mix(glazed, vec3(0.831, 0.583, 0.342), translucent.add(cuff.mul(0.32))).mul(joint);
  const hand = mix(vec3(0.667, 0.547, 0.412), vec3(0.967, 0.85, 0.691), section(a, 4).add(dots.mul(0.53)));
  const legs = mix(
    hand,
    red,
    section(a, 5)
      .mul(smoothstep(0.013, 0.122, p.y))
      .mul(0.714)
      .add(
        section(a, 3)
          .mul(smoothstep(0.147, 0.263, p.y))
          .mul(0.388)
      )
  );
  const rays = sin(u.mul(35.1).add(spot.g)).mul(0.15).add(0.86);
  const mark = smoothstep(0.37, 0.58, a.z.add(broken)).mul(smoothstep(0.761, 0.943, a.z).oneMinus());
  const fin = mix(white, red, mark).mul(rays);
  const colour = mix(mix(legs, fin, tail), clean, isShell);
  const throat = smoothstep(0.016, 0.23, p.y).mul(0.42).add(0.612);
  const ink = mix(colour.mul(throat), vec3(0.0041, 0.007, 0.009), eye);
  const sheen = eye.mul(0.65).add(isShell.mul(0.144)).add(0.165);
  const opacity = mix(a.w, float(0.977).sub(fringe.mul(0.25)).sub(cuff.mul(0.184)), isShell);
  return { ink, sheen, opacity, eye };
}

function snailInk(a: N, p: N, spot: N, cell: N, variant: N) {
  const eye = section(a, 6),
    whorl = section(a, 1),
    lip = section(a, 2),
    sole = section(a, 3);
  const arc = a.y,
    theta = a.z.mul(6.2831853);
  const initial = variant.y.mul(1.28);
  const angle = arc.add(sin(theta).mul(0.091)).add(spot.g.mul(0.087));
  const lines = cos(angle.mul(91).add(sin(arc.mul(11)).mul(2.71)));
  const ring = smoothstep(0.46, 0.97, lines);
  const band = cos(theta.mul(3.1).add(initial).add(spot.r.mul(1.26)))
    .mul(0.17)
    .add(0.84);
  const mottling = grain(
    p.xy
      .mul(0.244)
      .add(vec2(p.z.mul(0.213), arc.mul(0.0183)))
      .add(variant.xy)
  );
  const spangle = smoothstep(0.603, 0.692, spot.g.mul(0.52).add(mottling.r.mul(0.734)));
  const grainy = cell.r.sub(0.48).mul(0.683).add(spot.r.mul(0.32)).add(0.828);
  const sunlit = cos(theta).mul(0.38).add(0.62).mul(0.671).add(0.428);
  const newGrowth = smoothstep(-1.087, -0.031, arc);
  const old = vec3(0.213, 0.056, 0.016).mul(variant.y.add(0.614));
  const amber = mix(old, vec3(0.833, 0.312, 0.071), variant.x.mul(0.548).add(newGrowth.mul(0.431)));
  const spotColor = vec3(0.086, 0.022, 0.009).mul(initial.add(0.31));
  const oxide = mix(amber, spotColor, spangle.mul(0.582))
    .mul(band)
    .mul(sunlit)
    .mul(ring.mul(-0.213).add(1.12))
    .mul(a.w)
    .mul(grainy);
  const horn = mix(oxide, vec3(0.977, 0.582, 0.284), newGrowth.pow(9).mul(0.37));
  const rim = vec3(0.851, 0.452, 0.217).mul(spot.g.mul(0.835).add(0.367));
  const dots = smoothstep(0.578, 0.67, cell.r.add(spot.r.sub(0.51).mul(0.36)));
  const peach = mix(vec3(0.451, 0.039, 0.019), vec3(0.931, 0.219, 0.089), variant.y.mul(0.71).add(spot.r.mul(0.462)));
  const flesh = mix(peach, vec3(1, 0.684, 0.41), dots.mul(0.514).add(section(a, 5).mul(0.327)));
  const margin = smoothstep(-0.94, -0.38, a.z).oneMinus().mul(sole);
  const muscle = mix(flesh, vec3(0.986, 0.546, 0.362), margin.mul(0.868)).mul(grainy);
  const warm = muscle.mul(p.y.mul(2.1).add(0.581).clamp(0.52, 1.136));
  const ink = mix(mix(mix(warm, horn, whorl), rim, lip), vec3(0.003, 0.002, 0.001), eye);
  const sheen = whorl.mul(0.416).add(eye.mul(0.71)).add(0.222);
  const opacity = mix(a.w, float(0.991).sub(newGrowth.mul(0.112)), whorl);
  return { ink, sheen, opacity, eye };
}

export function batch(geo: BufferGeometry, limit: number, shrimp: boolean) {
  const buffer = new InstancedInterleavedBuffer(new Float32Array(limit * 20), 20);
  buffer.setUsage(DynamicDrawUsage);
  const names = ['site', 'forwardStep', 'groundStep', 'sideStep', 'individual'];
  for (let i = 0; i < 5; i++) geo.setAttribute(names[i], new InterleavedBufferAttribute(buffer, 4, i * 4));
  const material = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: true });
  material.forceSinglePass = true;
  const base: N = attribute('site', 'vec4'),
    x: N = attribute('forwardStep', 'vec4'),
    y: N = attribute('groundStep', 'vec4');
  const z: N = attribute('sideStep', 'vec4'),
    individual: N = attribute('individual', 'vec4');
  const p: N = positionGeometry,
    a: N = attribute('traits', 'vec4');
  const pull: N = attribute('pull', 'vec4'),
    swing: N = attribute('swing', 'vec4');
  const stride = swing.w.add(1).abs().oneMinus().clamp(0, 1);
  const feed = swing.w.add(2).abs().oneMinus().clamp(0, 1);
  const rad = x.w.mul(6.2831853).mul(swing.w.max(0)).add(pull.w).add(stride.mul(y.w)).add(feed.mul(individual.z));
  const amplitude = mix(float(1), z.w, stride);
  const rise = mix(cos(rad), cos(rad).mul(-1).max(0), stride);
  const delta = pull.xyz.mul(sin(rad)).add(swing.xyz.mul(rise)).mul(amplitude);
  const basis = (u: N) => x.xyz.mul(u.x).add(y.xyz.mul(u.y)).add(z.xyz.mul(u.z));
  material.positionNode = base.xyz.add(basis(p.add(delta)).mul(base.w));
  const n: N = normalize(varying(basis(attribute('normal', 'vec3'))));
  const view: N = normalize((cameraPosition as N).sub(positionWorld));
  const uv = p.xy
    .add(p.zy.mul(vec2(0.413, 0.641)))
    .add(p.zy.mul(0.177))
    .add(individual.xy);
  const spot = grain(uv.mul(0.537));
  const cell = grain(uv.mul(2.178));
  const incident = vec3(-0.327, 0.856, 0.394);
  const key = n.dot(incident).mul(0.726).add(0.35).max(0.089);
  const { ink, sheen, opacity, eye } = (shrimp ? shell : snailInk)(a, p, spot, cell, individual);
  const lit = daylight(ink, individual.w, key, 0.544);
  const spec = n.dot(normalize(view.add(incident))).max(0);
  const rim = n.dot(view).abs().oneMinus().max(0).pow(3);
  const gloss = spec.pow(59).mul(0.473).add(spec.pow(179).mul(1.53)).add(rim.mul(0.38));
  const catchlight = n
    .dot(normalize(view.add(vec3(0.533, 0.602, 0.595))))
    .max(0)
    .pow(123)
    .mul(eye);
  material.colorNode = lit.add(lamp.mul(gloss.mul(sheen).add(catchlight)).mul(individual.w));
  material.opacityNode = opacity.add(eye).add(rim.mul(0.118)).clamp(0.09, 1);
  const mesh = new Mesh(geo, material);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.name = shrimp ? 'Caridina' : 'Planorbella';
  return {
    mesh,
    reset() {
      mesh.count = 0;
    },
    append(o: GrazerPose, shade: number) {
      const i = mesh.count++ * 20;
      const buf = buffer.array;
      const { point: b, forward: x, up: y, right: z } = o;
      buf[i] = b.x;
      buf[i + 1] = b.y;
      buf[i + 2] = b.z;
      buf[i + 3] = o.length;
      buf[i + 4] = x.x;
      buf[i + 5] = x.y;
      buf[i + 6] = x.z;
      buf[i + 7] = o.time;
      buf[i + 8] = y.x;
      buf[i + 9] = y.y;
      buf[i + 10] = y.z;
      buf[i + 11] = o.gait;
      buf[i + 12] = z.x;
      buf[i + 13] = z.y;
      buf[i + 14] = z.z;
      buf[i + 15] = o.pace;
      buf[i + 16] = o.variant;
      buf[i + 17] = o.dye;
      buf[i + 18] = o.forage;
      buf[i + 19] = shade;
    },
    send() {
      mesh.visible = !!mesh.count;
      if (mesh.count) buffer.needsUpdate = true;
    },
  };
}
