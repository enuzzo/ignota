import {
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
  SphereGeometry,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  float,
  mix,
  normalWorld,
  normalize,
  positionGeometry,
  positionWorld,
  reflect,
  sin,
  smoothstep,
  vec3,
} from 'three/tsl';
import type { N } from '../../tsl';
import { current, sproutMotion } from '../current';
import { lamp, seconds } from '../light';

/** Air under water: how a bubble is lit, whoever moves it. */
export function gas(material: MeshBasicNodeMaterial) {
  // At a water-air boundary the reflective annulus begins at about
  // three quarters of the projected radius. Keep the centre transmissive.
  const n: N = normalWorld;
  const ray: N = normalize((positionWorld as N).sub(cameraPosition));
  const incident = n.dot(ray).negate().clamp(0, 1);
  const outside = smoothstep(0.579, 0.727, incident).oneMinus();
  const rim = incident.oneMinus().pow(6);
  const spec: N = reflect(ray, n);
  const lampImage = spec
    .dot(vec3(-0.345, 0.912, 0.22))
    .max(0)
    .pow(23);
  const glint = spec
    .dot(vec3(0.29, 0.922, -0.257))
    .max(0)
    .pow(37);
  const flare = lampImage.add(glint);
  const horizon = smoothstep(-0.24, 0.44, spec.y);
  const water = mix(vec3(0.011, 0.033, 0.012), vec3(0.726, 0.93, 0.903), horizon);
  const inverted = smoothstep(0.72, 0.93, incident).mul(smoothstep(-0.48, 0.05, n.y).oneMinus());
  material.colorNode = water
    .mul(outside.mul(0.72).add(0.066))
    .add(flare.mul(2.06))
    .add(rim.mul(0.69))
    .add(inverted.mul(0.36))
    .mul(lamp);
  material.opacityNode = outside.mul(0.77).add(0.12).add(inverted.mul(0.49)).add(flare.mul(2.77)).min(0.99);
}

// Attached gas beads share the motion of the supporting thallus. A few
// tips have a clear path to the surface. Those bubbles grow, break free
// and lose their tether velocity as the vertical current takes over.
export function pearls(records: number[]) {
  const shape = new SphereGeometry(1, 12, 8);
  const buffer = new InstancedInterleavedBuffer(new Float32Array(records), 12, 1);
  shape.setAttribute('attachment', new InterleavedBufferAttribute(buffer, 4, 0));
  shape.setAttribute('cycle', new InterleavedBufferAttribute(buffer, 4, 4));
  shape.setAttribute('drift', new InterleavedBufferAttribute(buffer, 4, 8));
  const tip: N = attribute('attachment', 'vec4'),
    cycle: N = attribute('cycle', 'vec4'),
    drift: N = attribute('drift', 'vec4');
  const time: N = seconds;
  const age = time.div(cycle.x).add(cycle.y).fract();
  const elapsed = age.mul(cycle.x).sub(cycle.x).add(cycle.z);
  const free = smoothstep(0, 0.21, elapsed).mul(drift.z);
  const rise = elapsed.max(0).div(cycle.z).mul(drift.z);
  const run = rise.mul(rise.mul(-0.38).add(1.38));
  const lift: N = float(2.65).sub(tip.y).mul(run);
  const volume: N = smoothstep(0, 0.43, age)
    .mul(drift.z)
    .add(drift.z.oneMinus())
    .mul(smoothstep(0.979, 1, run).oneMinus())
    .max(0.0001);
  const sway = sproutMotion(tip.xyz, drift.y, drift.x, false);
  const stream = current(tip.xyz.add(vec3(0, lift.mul(0.46), 0)))
    .mul(free)
    .mul(rise)
    .mul(cycle.z);
  const weave: N = sin(time.mul(5.48).add(drift.w)).mul(0.017).mul(free);
  const adrift = sway.add(vec3(weave, lift, weave.mul(0.76))).add(stream.mul(vec3(0.56, 0, 0.56)));
  const scale = volume.mul(tip.w);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.positionNode = tip.xyz
    .add(adrift)
    .add((positionGeometry as N).mul(scale))
    .add(vec3(0, scale.mul(0.73), 0));

  gas(material);
  const mesh = new Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.count = records.length / 12;
  mesh.name = 'Riccia gas exchange';
  mesh.renderOrder = 2;
  return mesh;
}
