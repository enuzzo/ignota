import { night, colonyLight } from './nocturne';
import { DoubleSide, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cos as cosine,
  mix,
  normalize,
  positionGeometry,
  positionWorld,
  sin as wave,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import type { N } from '../../tsl';
import { current, vibration } from '../current';
import { lamp } from '../light';
import { grain, daylight } from './daylight';
import { PI, Surface, cos, sin } from './field';
import { planting, withinPanes } from './planting';
import { leafShade } from './leafShade';

// Four pairs of obovate leaves share a curving shoot. Store each node's
// position on its runner separately from the blade's local coordinates.
function shoot(near: boolean) {
  const strip = new Surface();
  strip.grid(near ? 5 : 1, near ? 9 : 4, (s, h) => {
    const radius = 0.041 * (1.22 - 0.37 * h) * (1 - 0.931 * h ** 32);
    strip.position.push(near ? cos(2 * PI * s) * radius : (2 * s - 1) * radius, 0, near ? sin(2 * PI * s) * radius : 0);
    strip.traits.push(s, 0, h, -1);
  });
  for (let i = 0; i < 4; i++)
    for (const side of [0, 1]) {
      const node = [0.285, 0.542, 0.771, 0.998][i];
      const theta = (0.36 + i * 1.48 + PI * side) % (2 * PI);
      const length = (i === 3 ? 0.78 : i === 0 ? 0.894 : 1.075) * (side ? 0.93 : 1.04);
      const yaw = cos(theta),
        across = sin(theta);
      const blade = (s: number, f: number) => {
        const t = near ? 0.5 - 0.5 * cos(PI * f) : f;
        const u = s * 2 - 1;
        const shape = sin(PI * t ** 1.171) ** 0.518;
        const width = u * (0.028 + 0.402 * shape) * (1 - 0.89 * t ** 22);
        const along = t * (1 + 0.016 * sin(u * 3.62) * shape);
        const rise =
          t * (0.154 + 0.074 * i) -
          0.099 * sin(t * PI) +
          0.417 * width * width -
          0.083 * width +
          0.025 * Math.abs(u) * shape +
          0.084 * t * t * side;
        strip.position.push((along * yaw - across * width) * length, rise * length, (across * along + width * yaw) * length);
        strip.traits.push(u, t, node, theta);
      };
      if (near) strip.grid(4, 9, blade);
      else {
        // At full width each blade spans a few pixels. Keep the same
        // insertion, bend and tip. Omit the line of subpixel triangles.
        const first = strip.count;
        blade(0.5, 0);
        blade(0, 0.393);
        blade(1, 0.393);
        blade(0.092, 0.824);
        blade(0.908, 0.824);
        blade(0.5, 1);
        strip.faces.push(
          first,
          first + 1,
          first + 2,
          first + 1,
          first + 3,
          first + 2,
          first + 2,
          first + 3,
          first + 4,
          first + 3,
          first + 5,
          first + 4
        );
      }
    }
  return strip.geometry(false);
}

export function creepingMat(records: number[]) {
  const p: N = positionGeometry,
    root: N = attribute('root', 'vec4');
  const g: N = attribute('gesture', 'vec4'),
    colour: N = attribute('green', 'vec4'),
    b: N = attribute('traits', 'vec4');
  const t = b.z,
    leaf = smoothstep(-0.9, -0.1, b.w);
  const drift = current(root.xyz.add(vec3(0, 0.147, 0)), false);
  const phase = t.mul(t).mul(0.36).add(t.mul(0.64));
  const curl = wave(colour.z.mul(0.79)).mul(0.25);
  const run = phase.mul(g.w).add(p.x.mul(g.z));
  const flank = wave(t.mul(3.87)).mul(curl).mul(g.w).add(p.z.mul(g.z));
  const lift = root.w.mul(t.mul(1.158).sub(t.mul(t).mul(0.158)));
  const flex = drift.mul(root.w).mul(t.mul(t)).mul(0.526);
  const tremor = vibration(drift, colour.z.add(b.w), b.y, 2.991, 1.72).mul(g.z).mul(b.y.mul(b.y));
  const pair = wave(colour.z.mul(3.172).add(b.w.mul(3)))
    .mul(0.16)
    .mul(b.y.mul(b.y))
    .mul(g.z);
  const height = lift
    .add(pair)
    .add(p.y.mul(g.z))
    .add(p.x.mul(g.z).mul(colour.w))
    .add(tremor.mul(b.x.mul(0.615).add(0.427)))
    .add(flex.y);
  const sway = flex.x.add(t.mul(0.004));
  const offset = vec3(g.x.mul(run).add(g.y.mul(flank)).add(sway), height, g.y.mul(run).sub(g.x.mul(flank)).add(flex.z));
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  material.positionNode = withinPanes(root.xyz.add(offset));
  // A fine midrib dies out before the apex. Oblique light grazes the
  // folded margins. The youngest pair is lighter and less expanded.
  const speck = grain(vec2(root.x.add(b.x.mul(0.055)), root.z.add(b.y.mul(0.156))));
  const lamina = grain(vec2(b.x.mul(0.217).add(colour.z), b.y.mul(0.417).add(t)));
  const cells = speck.r.sub(0.5).add(lamina.r.sub(0.5).mul(0.594));
  const vein = smoothstep(0.013, 0.086, b.x.abs())
    .oneMinus()
    .mul(smoothstep(0.54, 0.933, b.y).oneMinus());
  const rib = b.y.mul(3.7).sub(b.x.abs().pow(1.365).mul(0.915)).add(cells.mul(0.158)).fract().sub(0.5).abs();
  const second = smoothstep(0.013, 0.082, rib)
    .oneMinus()
    .mul(smoothstep(0.082, 0.85, b.x.abs()).oneMinus());
  const edge = smoothstep(0.78, 0.989, b.x.abs()).mul(0.111);
  const pore = smoothstep(0.672, 0.796, lamina.g.add(cells.mul(0.138))).mul(smoothstep(0.169, 0.63, lamina.r).oneMinus());
  const detail = vein.mul(0.318).add(second.mul(0.156)).add(cells.mul(0.398)).add(edge).add(0.917);
  const pigment = mix(
    vec3(0.021, 0.162, 0.042),
    vec3(0.289, 0.585, 0.062),
    colour.y.mul(0.798).add(t.mul(0.46)).sub(0.221).clamp(0, 1)
  );
  const age = wave(colour.z.mul(1.36).add(b.w)).mul(0.5).add(0.5);
  const chlorophyll = mix(pigment, vec3(0.473, 0.421, 0.074), age.pow(6).mul(t.oneMinus()).mul(0.72).add(pore.mul(0.386)));
  const rind = cosine(b.x.mul(6.283).add(colour.z)).mul(0.239).add(0.914);
  const tint = mix(vec3(0.265, 0.46, 0.092).mul(rind), chlorophyll.mul(detail), leaf);
  const axial = colour.w.add(t.mul(0.24)).add(b.y.mul(0.37).sub(0.17)).negate();
  const ribTilt = b.x.mul(-0.417).add(cells.mul(0.152)).add(b.x.mul(0.22).clamp(-0.031, 0.031));
  const c: N = cosine(b.w),
    s: N = wave(b.w);
  const slopeX = axial.mul(c).sub(ribTilt.mul(s)),
    slopeZ = axial.mul(s).add(ribTilt.mul(c));
  const n: N = normalize(vec3(slopeX.mul(g.x).add(slopeZ.mul(g.y)), 1, slopeX.mul(g.y).sub(slopeZ.mul(g.x))));
  const incoming = vec3(-0.46, 0.837, 0.289);
  const key = n.dot(incoming).mul(0.777).add(0.196).mul(leaf.mul(0.22).add(0.78));
  const eye: N = normalize((cameraPosition as N).sub(positionWorld));
  const gleam = n
    .dot(normalize(eye.add(incoming)))
    .max(0)
    .pow(38)
    .mul(0.187)
    .mul(lamina.g)
    .mul(leaf);
  const shelter = leafShade(records);
  const shade = colour.x
    .mul(t.mul(0.412).add(0.641))
    .mul(b.y.mul(0.231).add(0.821))
    .mul(speck.g.mul(0.369).add(0.825))
    .mul(shelter);
  material.colorNode = daylight(tint, shade, key, 0.58).add(lamp.mul(gleam.mul(shade)));
  if (night) material.colorNode = (material.colorNode as N).add(colonyLight(leaf.mul(pore.add(b.x.abs().pow(6).mul(0.63))).mul(shade)));
  return planting('Micranthemum tweediei', records, material, shoot(false), shoot(true), ['root', 'gesture', 'green'], 0.195);
}
