import { Loop, float, fract, int, mix, screenCoordinate, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import { camera } from '../render/stage';
import { develop, setVeil } from '../render/pipeline';
import type { Tier } from '../render/pacer';
import type { N } from '../tsl';
import type { Layout } from './catalog';
import { waterTint } from './backdrop';
import { irradiance } from './irradiance';
import { lamp } from './light';
import { pool } from './lamp';
import { beam } from './sunprint';
import { canopy } from './nature/canopy';
import { night } from './nature/nocturne';
import { flank, realm, seas } from './ignota/realm';
import { own } from './scapes/water';

const inverse = uniform(camera.projectionMatrixInverse),
  world = uniform(camera.matrixWorld);
/** How much of the haze stands in the light of the lamp alone. */
const SHAFT = 0.6;
const steps = uniform(4, 'int'),
  wet = uniform(1);

interface Water {
  /** Share of light lost per decimetre, by channel. */
  loss: [number, number, number];
  /** Colour of the light the water sends to the lens. */
  glow: [number, number, number];
  /** Contrast of the shafts under the ripples. */
  shafts: number;
}
const waters: Record<Exclude<Layout, 'galene'>, Water> = {
  iwagumi: { loss: [0.02, 0.0136, 0.012], glow: [0.72, 0.86, 0.93], shafts: 0.3 },
  ryuboku: { loss: [0.0208, 0.0136, 0.016], glow: [0.66, 0.8, 0.7], shafts: 0.3 },
  sanzon: { loss: [0.085, 0.058, 0.062], glow: [0.05, 0.13, 0.12], shafts: 0.55 },
  reef: { loss: [0.12, 0.06, 0.044], glow: [0.012, 0.17, 0.36], shafts: 0.85 },
};
const nocturnal: Water = { loss: [0.1, 0.062, 0.05], glow: [0.06, 0.34, 0.55], shafts: 0.9 };

// Water between the front pane and whatever a pixel shows, resolved once per
// pixel after the scene. Fish, leaves, stone and the rear pane fade by the same
// law, and overlapping blades of grass cost nothing extra.
export function medium(layout: Layout) {
  const { loss, glow, shafts } = own ?? (realm ? seas[realm] : night ? nocturnal : waters[layout as keyof typeof waters]);
  const sigma = vec3(...loss);
  /** Where the line of sight runs through the body of water: its start, its span, its length. */
  const crossing = (at: N, distance: N) => {
    const lens: N = (inverse as N).mul(vec4(at.x.mul(2).sub(1), at.y.mul(2).oneMinus(), 0.5, 1));
    const ray: N = lens.xyz.div(lens.z.negate());
    const eye: N = (world as N).mul(vec4(0, 0, 0, 1)).xyz;
    const reach: N = (world as N).mul(vec4(ray.mul(distance), 0)).xyz.toVar();
    const safe = reach.add(reach.sign().mul(1e-5)).add(1e-6);
    const a = vec3(-6, -2.7, -2.5).sub(eye).div(safe),
      b = vec3(6, 2.7, 2.5).sub(eye).div(safe);
    const near = a.min(b),
      far = a.max(b);
    const enter = near.x.max(near.y).max(near.z).clamp(0, 1).toVar();
    const leave = far.x.min(far.y).min(far.z).clamp(0, 1);
    const share = leave.sub(enter).max(0).toVar();
    return { eye, reach, enter, share, path: share.mul(reach.length()).toVar() };
  };
  develop((colour: N, at: N, distance: N, light: N) => {
    const { path } = crossing(at, distance);
    const through = sigma.mul(path).negate().exp();
    const haze = waterTint(vec3(...glow)).mul(lamp).mul(light);
    const seen = colour.mul(through).add(haze.mul(float(1).sub(through)));
    return mix(colour, seen, (wet as N).mul(smoothstep(0, 0.01, path)));
  }, (at: N, distance: N) => {
    const { eye, reach, enter, share, path } = crossing(at, distance);
    const light = vec3(0).toVar() as N,
      weight = float(1e-4).toVar();
    // Every pixel starts its steps elsewhere: a few of them draw a shaft without bands.
    const pixel = (screenCoordinate as N).xy;
    const start = fract(fract(pixel.x.mul(0.06711056).add(pixel.y.mul(0.00583715))).mul(52.9829189));
    Loop({ start: int(0), end: steps, type: 'int', condition: '<' }, ({ i }: { i: N }) => {
      const s = float(i).add(start).div(float(steps));
      const q: N = eye.add(reach.mul(enter.add(share.mul(s)))).toVar();
      const w = path.mul(s).mul(-0.06).exp();
      if (realm === 'galene') {
        const { left, right } = flank(q);
        light.addAssign(left.add(right).mul(0.85).add(pool(q).mul(0.32)).mul(w));
      } else {
        const ripple = irradiance(q).sub(1).mul(shafts).add(1).max(0.05);
        const open = canopy(q).mul(0.62).add(0.38).mul(beam(q).mul(SHAFT).add(1 - SHAFT * 0.62));
        light.addAssign(ripple.mul(open).mul(pool(q)).mul(w));
      }
      weight.addAssign(w);
    });
    return light.div(weight);
  });
  return (submerged: boolean, tier: Tier) => {
    wet.value = submerged ? 0 : 1;
    steps.value = tier === 'high' ? 9 : tier === 'medium' ? 6 : 4;
    setVeil(submerged || tier === 'low' ? 0 : 0.07);
  };
}
