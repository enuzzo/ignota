import { night } from './nature/nocturne';
import {
  CustomBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Vector3,
  ZeroFactor,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cos,
  float,
  mix,
  normalize,
  positionGeometry,
  screenSize,
  screenUV,
  sin,
  smoothstep,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { N } from '../tsl';
import { unitAt } from '../genome/hash';
import { moteField, particulateOptics } from '../render/pipeline';
import type { Tier } from '../render/pacer';
import type { Bed } from './nature/stone';
import type { pump } from './current';
import { irradiance } from './irradiance';
import { inlet } from './interface';
import { lamp, seconds, wetDistance } from './light';

const capacity = 2016;
const { sin: sine, min, max, abs, hypot } = Math;

// Settling detritus, tiny suspended particles and a few tumbling flakes
// skimmed up by the return flow. Each tracks a material point in the
// tank, so moving the lens neither creates nor recentres the cloud.
export function suspension(seed: number, marine: boolean, flow: ReturnType<typeof pump>, floor: Bed) {
  const sites = new Float32Array(capacity * 4),
    traits = new Float32Array(capacity * 4);
  const events = new Uint32Array(capacity);
  function renew(i: number, first = false) {
    const k = i * 4;
    const epoch = events[i]++,
      key = seed + 51157 + 2411 * epoch;
    const r = (n: number) => unitAt(key, i, n);
    const floc = i % 8 === 0;
    const x = (r(0) - 0.5) * 11.63,
      z = (r(1) - 0.5) * 4.68;
    const bottom = floor(x, z);
    const y = floc ? bottom + 0.005 + 0.156 * r(2) : bottom + 0.061 + (2.522 - bottom) * (first ? r(2) : 0.89 + 0.11 * r(2));
    const radius = floc ? 0.0021 + r(3) ** 3 * 0.0054 : 0.00087 + 0.00069 * r(3) + r(4) ** 7 * 0.0021;
    sites[k] = x;
    sites[k + 1] = y;
    sites[k + 2] = z;
    sites[k + 3] = first ? 1 : 0;
    traits[k] = radius;
    traits[k + 1] = 6.283 * r(5);
    traits[k + 2] = r(6);
    traits[k + 3] = floc ? 1 : r(7) * 0.49;
  }
  for (let i = 0; i < capacity; i++) renew(i, true);
  const shape = new PlaneGeometry(2, 2);
  const cloud = new InstancedBufferAttribute(sites, 4).setUsage(DynamicDrawUsage);
  const sizes = new InstancedBufferAttribute(traits, 4).setUsage(DynamicDrawUsage);
  shape.setAttribute('grainSite', cloud);
  shape.setAttribute('speck', sizes);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false });
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = ZeroFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;

  const p: N = attribute('grainSite', 'vec4'),
    a: N = attribute('speck', 'vec4');
  const view: N = (cameraViewMatrix as N).mul(vec4(p.xyz, 1)),
    depth = view.z.negate();
  const projection: N = cameraProjectionMatrix,
    clip = projection.mul(view);
  const pixels = projection[1][1]
    .mul((screenSize as N).y)
    .mul(0.5)
    .div(depth.max(0.01));
  const radius = a.x.mul(pixels);
  const coc = particulateOptics.cocRadius(depth.max(0.048)).abs().min(25);
  const sharp = radius.max(0.781).min(15);
  const disc = sharp.pow2().add(coc.pow2()).sqrt();
  const edge = disc.add(1.32);
  const corner = (positionGeometry as N).xy;
  const point = corner.mul(edge);
  const shift = point.mul(2).div(screenSize).mul(clip.w);
  const show = smoothstep(0.08, 0.47, depth);
  material.vertexNode = mix(vec4(2, 2, 2, 1), vec4(clip.xy.add(shift), clip.zw), smoothstep(0, 0.06, depth));
  const q: N = varying(point.div(disc));
  const roll = (seconds as N).mul(a.z.mul(1.49).add(0.39)).add(a.y);
  const ellipse = mix(float(1), a.w.mul(-0.434).add(0.859), sharp.div(disc));
  const twist: N = varying(vec3(cos(roll), sin(roll), ellipse));
  const d = vec2(q.x.mul(twist.x).add(q.y.mul(twist.y)), q.y.mul(twist.x).sub(q.x.mul(twist.y)).div(twist.z));
  const density = d.dot(d).mul(-2.13).exp();
  const sceneZ = particulateOptics.distanceFromDepth(particulateOptics.sceneDepth.sample(screenUV).r);
  const visible = smoothstep(0, 0.027, sceneZ.sub(varying(depth)));
  const amount = radius
    .div(disc)
    .min(1)
    .pow(1.65)
    .mul(show)
    .mul(p.w)
    .mul(marine ? 0.461 : 0.318);
  const eye = normalize((cameraPosition as N).sub(p.xyz));
  const angle = eye.dot(vec3(0.124, -0.987, -0.098));
  const forward = float(1.178).sub(angle.mul(0.851)).max(0.27).pow(-1.5);
  const glint = cos(roll.mul(1.939)).max(0).pow(23).mul(a.z);
  const path = wetDistance(p.xyz);
  const lit = irradiance(p.xyz).mul(0.541).add(0.416).mul(forward.mul(0.444).add(0.79)).add(glint.mul(1.47));
  const fibre = smoothstep(0.41, 0.711, a.w);
  const light = mix(vec3(0.916, 0.968, 1), vec3(0.573, 0.379, 0.211), fibre)
    .mul(lit)
    .mul(lamp);
  const warm = mix(float(0.19), float(0.976), fibre);
  const alpha = density.mul(visible).mul(varying(amount.mul(path.mul(-0.075).exp())));
  const motes = night ? light.add(vec3(0.18, 1.51, 2.64).mul(smoothstep(0.81, 0.98, a.z)).mul(glint.add(0.56))) : light;
  material.colorNode = varying(motes).mul(alpha);
  material.opacityNode = alpha.mul(warm);

  const mesh = new Mesh(shape, material);
  mesh.name = 'Suspended matter';
  mesh.frustumCulled = false;
  moteField.setCount(0);
  moteField.scene.add(mesh);
  const velocity = new Vector3();
  function update(dt: number, time: number, tier: Tier) {
    mesh.count = tier === 'high' ? capacity : tier === 'medium' ? 1320 : 652;
    let changed = false;
    for (let i = 0; i < mesh.count; i++) {
      const k = i * 4,
        x = sites[k],
        y = sites[k + 1],
        z = sites[k + 2],
        floc = traits[k + 3] > 0.5;
      flow.at(x, y, z, velocity);
      const slip = sine(traits[k + 1] + time * (0.69 + traits[k + 2] * 1.36));
      const fall = 0.0023 + traits[k] * 2.16;
      let vx = velocity.x,
        vy = velocity.y - fall,
        vz = velocity.z;
      if (floc) {
        // Bed shear lifts loose fragments only. Heavy mineral grains stay put.
        const bed = floor(x, z),
          speed = hypot(vx, vz);
        const shear = max(0, speed - 0.049);
        const loft = max(0, 1 - 6 * (y - bed)) * (0.21 + 0.73 * max(0, slip));
        vy += loft * shear * 0.73;
        vx += slip * 0.009;
        vz -= slip * 0.006;
        if (y < bed + 0.012) {
          vy = max(vy, 0) + (bed + 0.009 - y) * 6;
          vx *= 0.416;
          vz *= 0.416;
        }
      }
      const X = x + dt * vx,
        Y = y + dt * vy,
        Z = z + dt * vz;
      const room = min(5.969 - abs(X), 2.47 - abs(Z), 2.66 - Y, Y + 2.56);
      const sink = (X - inlet[0]) ** 2 + (Z - inlet[1]) ** 2 + (Y - 2.62) ** 2;
      const end = min(room * 8, (sink - 0.046) * 7);
      if (end <= 0) {
        renew(i);
        changed = true;
        continue;
      }
      sites[k] = X;
      sites[k + 1] = Y;
      sites[k + 2] = Z;
      sites[k + 3] = min(1, sites[k + 3] + dt * 1.55, end);
    }
    cloud.needsUpdate = true;
    if (changed) sizes.needsUpdate = true;
  }
  return { update, mesh };
}
