import { night } from '../nature/nocturne';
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
  Fn,
  If,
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
  const along = p.x.add(broken.mul(0.65)).sub(v.mul(0.011)).add(grade.mul(0.029));
  const cap = smoothstep(0.169, 0.193, along.add(v.mul(0.028)));
  const brim = along.sub(0.115).add(v.mul(0.026)).abs();
  const second = smoothstep(0.038, 0.046, brim.add(grade.mul(0.014)))
    .oneMinus()
    .mul(face);
  const middle = smoothstep(0.038, 0.048, along.add(0.133).sub(grade.mul(0.044)).abs().add(v.mul(0.011))).oneMinus();
  const last = smoothstep(0.031, 0.044, along.add(0.327).add(grade.mul(0.027)).abs()).oneMinus();
  const dots = cell.r.add(spot.g.mul(0.26)).sub(0.121);
  const border = cap.max(second).max(middle).max(last);
  const rough = variant.y.mul(0.221).add(0.778).mul(dots.mul(0.63).add(0.71));
  const red = mix(vec3(0.167, 0.001, 0.006), vec3(0.996, 0.01, 0.015), rough.mul(0.821));
  const white = vec3(0.71, 0.664, 0.568).mul(spot.r.mul(0.446).add(cell.r.mul(0.481)).add(0.514));
  const pigment = mix(white, red, border);
  const pleuron = u.mul(6).fract();
  const cuff = smoothstep(0.356, 0.498, pleuron.sub(0.5).abs()).mul(armor);
  const joint = a.w.mul(0.692).add(0.297).mul(cuff.mul(-0.253).add(1));
  const dust = smoothstep(0.651, 0.81, cell.r.add(spot.g.mul(0.28))).mul(0.137);
  // Break up the red bands with scattered pigment cells.
  const fleck = smoothstep(0.582, 0.72, cell.b.add(spot.g.mul(0.096)));
  const chamber = smoothstep(0.035, 0.086, p.x.sub(0.156).abs().add(v.add(0.12).abs().mul(0.056)))
    .oneMinus()
    .mul(face);
  const spots = mix(pigment, white, dust.add(fleck.mul(0.108))).mul(chamber.mul(-0.25).add(1));
  const fringe = smoothstep(-0.82, -0.16, v.add(broken)).oneMinus();
  const glazed = mix(spots, vec3(0.46, 0.221, 0.15), fringe.mul(0.48));
  const translucent = smoothstep(0.701, 0.985, v.abs()).mul(0.109);
  const clean = mix(glazed, vec3(0.831, 0.583, 0.342), translucent.add(cuff.mul(0.32))).mul(joint);
  const hand = mix(
    vec3(0.38, 0.31, 0.242),
    vec3(0.762, 0.706, 0.635),
    section(a, 4).add(dots.mul(0.53)).add(section(a, 5).mul(0.33))
  );
  const legs = mix(
    hand,
    red,
    section(a, 5)
      .mul(smoothstep(0.74, 0.99, cos(a.y.mul(6.283))))
      .mul(0.334)
      .add(
        section(a, 3)
          .mul(smoothstep(0.147, 0.263, p.y))
          .mul(0.147)
      )
  );
  const rays = sin(u.mul(35.1).add(spot.g)).mul(0.15).add(0.86);
  const mark = smoothstep(0.37, 0.58, a.z.add(broken)).mul(smoothstep(0.761, 0.943, a.z).oneMinus());
  const fin = mix(white, red, mark).mul(rays).mul(0.65);
  const colour = mix(mix(legs, fin, tail), clean, isShell);
  const throat = smoothstep(0.016, 0.23, p.y).mul(0.42).add(0.612);
  const eyeColour = mix(vec3(0.002, 0.003, 0.005), vec3(0.027, 0.009, 0.004), cell.g);
  const ink = mix(colour.mul(throat), eyeColour, eye);
  const sheen = eye.mul(0.42).add(isShell.mul(0.082)).add(0.12);
  const opacity = mix(
    a.w,
    float(0.965)
      .sub(fringe.mul(0.208))
      .sub(cuff.mul(0.13))
      .sub(face.mul(smoothstep(0.82, 1, u)).mul(0.245)),
    isShell
  );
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
  const angle = arc.add(sin(theta).mul(0.058)).add(spot.g.mul(0.057)).add(cos(theta).mul(0.085));
  const lines = cos(angle.mul(91).add(sin(arc.mul(11)).mul(2.71)));
  const ring = smoothstep(0.48, 0.97, lines)
    .mul(0.64)
    .add(sin(angle.mul(277).add(cell.r.mul(2))).mul(0.22));
  const band = cos(theta.mul(3).add(initial).add(spot.r.mul(1.26)))
    .mul(0.151)
    .add(0.844);
  const mottling = grain(
    p.xy
      .mul(0.592)
      .add(vec2(p.z.mul(0.213), arc.mul(0.0183)))
      .add(variant.xy)
  );
  const spangle = smoothstep(0.66, 0.787, spot.g.mul(0.52).add(mottling.r.mul(0.734)));
  const grainy = cell.r.sub(0.48).mul(0.683).add(spot.r.mul(0.32)).add(0.828);
  const sunlit = cos(theta).mul(0.38).add(0.62).mul(0.671).add(0.428);
  const newGrowth = smoothstep(-1.087, -0.031, arc);
  const old = vec3(0.152, 0.039, 0.024).mul(variant.y.add(0.614));
  const amber = mix(old, vec3(0.689, 0.314, 0.138), variant.x.mul(0.548).add(newGrowth.mul(0.431)));
  const spotColor = vec3(0.086, 0.022, 0.009).mul(initial.add(0.31));
  const oxide = mix(amber, spotColor, spangle.mul(0.384))
    .mul(band)
    .mul(sunlit)
    .mul(ring.mul(-0.213).add(1.12))
    .mul(a.w)
    .mul(grainy);
  const freckles = smoothstep(0.67, 0.762, mottling.g.mul(0.51).add(spot.r.mul(0.63)).add(cell.b.mul(0.058)));
  const horn = mix(oxide.mul(freckles.mul(-0.32).add(1)), vec3(0.986, 0.635, 0.326), newGrowth.pow(9).mul(0.337));
  const rim = vec3(0.851, 0.452, 0.217).mul(spot.g.mul(0.835).add(0.367));
  const dots = smoothstep(0.661, 0.785, cell.r.add(spot.r.sub(0.51).mul(0.36)));
  const peach = mix(vec3(0.286, 0.014, 0.011), vec3(0.86, 0.086, 0.059), variant.y.mul(0.71).add(spot.r.mul(0.462)));
  const stipple = smoothstep(0.574, 0.726, cell.a.mul(0.66).add(cell.r.mul(0.4)));
  const blush = smoothstep(0.44, 0.574, p.x).mul(section(a, 4)).mul(0.16);
  const flesh = mix(
    peach,
    vec3(0.995, 0.574, 0.297),
    dots.mul(0.21).add(stipple.mul(0.29)).add(blush).add(section(a, 5).mul(0.118))
  );
  const margin = smoothstep(-0.94, -0.38, a.z).oneMinus().mul(sole);
  const muscle = mix(flesh, vec3(0.986, 0.546, 0.362), margin.mul(0.868)).mul(grainy);
  const shade = smoothstep(0.07, 0.28, p.x.sub(0.085).abs()).mul(0.58).add(0.42);
  const throat = mix(muscle, vec3(0.156, 0.026, 0.01), section(a, 7).mul(a.y.oneMinus()));
  const warm = throat.mul(p.y.mul(2.1).add(0.574).clamp(0.52, 1.09)).mul(shade);
  const ink = mix(mix(mix(warm, horn, whorl), rim, lip), vec3(0.003, 0.002, 0.001), eye);
  const sheen = whorl.mul(0.228).add(eye.mul(0.71)).add(0.222);
  const opacity = mix(a.w, float(0.975).sub(newGrowth.pow(3).mul(0.087)), whorl);
  return { ink, sheen, opacity, eye };
}

export type Graft = (geo: BufferGeometry, shrimp: boolean) => (ink: N, cell: N, spot: N) => N;

export function batch(geo: BufferGeometry, limit: number, shrimp: boolean, graft?: Graft) {
  const colour = graft?.(geo, shrimp);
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
  material.positionNode = Fn(() => {
    const local = p.add(delta).toVar();
    if (shrimp)
      If(swing.w.lessThan(-2.5), () => {
        // Two-link inverse kinematics. During stance the tip travels
        // backwards at the walking speed. Lift is confined to recovery.
        const phase = y.w.add(pull.w).div(6.2831853).fract();
        const recover = phase.sub(0.61).div(0.39).clamp(0, 1);
        const slide = phase
          .mul(-0.144)
          .add(0.04392)
          .add(smoothstep(0, 1, recover).mul(0.144));
        const lift: N = sin(recover.mul(3.14159265)).pow2();
        const root = pull.xyz;
        const toe = swing.xyz.add(vec3(slide, lift.mul(0.024), lift.mul(0.008).mul(a.z)).mul(z.w));
        const d = toe.sub(root),
          dist = d.length(),
          axis = d.div(dist);
        const along = dist
          .pow2()
          .add(0.083 ** 2 - 0.113 ** 2)
          .div(dist.mul(2));
        const pole: N = vec3(0, 1, a.z.mul(0.084));
        const up: N = normalize(pole.sub(axis.mul(pole.dot(axis))));
        const joint = root.add(axis.mul(along)).add(
          up.mul(
            along
              .pow2()
              .negate()
              .add(0.083 ** 2)
              .max(0)
              .sqrt()
          )
        );
        const rest = vec3(root.x.add(swing.x).mul(0.5), 0.103, a.z.mul(0.103));
        const offset = joint.sub(rest);
        local.assign(p.add(offset.mul(a.y.sub(1).abs().oneMinus())).add(toe.sub(swing.xyz).mul(a.y.sub(1).max(0))));
      });
    return base.xyz.add(basis(local).mul(base.w));
  })();
  const normal: N = varying(basis(attribute('normal', 'vec3')));
  const view: N = normalize((cameraPosition as N).sub(positionWorld));
  // A single planar projection smears pigment into long streaks
  // on the back of the neck. Blend in two orthogonal projections.
  const surface: N = attribute('normal', 'vec3');
  const uv = p.xy.add(individual.xy);
  const flank = surface.z.pow2();
  const spot: N = mix(grain(p.xz.add(individual.xy).mul(0.64)), grain(uv.mul(0.64)), flank);
  const side = mix(grain(p.yz.add(individual.xy).mul(1.87)), grain(p.xz.add(individual.xy).mul(1.87)), surface.y.abs());
  const cell: N = mix(side, grain(uv.mul(1.87)), flank);
  const n: N = normalize(normal.add(vec3(cell.b, spot.a, cell.a).sub(0.5).mul(0.058)));
  const incident = vec3(-0.327, 0.856, 0.394);
  const key = n.dot(incident).mul(0.726).add(0.35).max(0.089);
  const { ink, sheen, opacity, eye } = (shrimp ? shell : snailInk)(a, p, spot, cell, individual);
  const lit = daylight(colour ? colour(ink, cell, spot) : ink, individual.w, key, 0.544);
  const spec = n.dot(normalize(view.add(incident))).max(0);
  const rim = n.dot(view).abs().oneMinus().max(0).pow(3);
  const gloss = spec.pow(59).mul(0.473).add(spec.pow(179).mul(1.53)).add(rim.mul(0.38));
  const catchlight = n
    .dot(normalize(view.add(vec3(0.533, 0.602, 0.595))))
    .max(0)
    .pow(123)
    .mul(eye);
  material.colorNode = lit.add(lamp.mul(gloss.mul(sheen).add(catchlight)).mul(individual.w));
  if (night) {
    const flecks = smoothstep(0.61, 0.78, cell.r).mul(spot.r).add(rim.mul(0.13)).mul(eye.oneMinus());
    material.colorNode = (material.colorNode as N).add((shrimp ? vec3(1.67, 0.21, 0.49) : vec3(0.16, 1.03, 1.56)).mul(flecks));
  }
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
