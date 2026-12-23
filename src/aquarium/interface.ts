import { cameraPosition, cos, float, mix, positionWorld, reflect, sin, smoothstep, vec2, vec3 } from 'three/tsl';
import { lamp, ripples, seconds } from './light';
import type { N } from '../tsl';

// World units are decimetres. The swimming volume ends at the liquid
// surface. The exposed walls and polished end faces continue above it.
export const level = 2.7,
  rim = 2.956,
  gauge = 0.12,
  base = -2.701;
export const inlet = [5.517, -2.18] as const;
export const outlet = [-5.12, -1.49] as const;
const t: N = seconds;
export function distanceToPane(q: N): N {
  return float(6).sub(q.x.abs()).min(float(2.5).sub(q.y.abs())).max(0);
}

// The outflow is a low, broad jet. Adjacent wavelets shear as they
// cross it and align briefly with the lip of the lily pipe.
function returnWake(origin: N, d: N, phase: N): N {
  const bend = sin(origin.x.mul(4.31).add(origin.y.mul(3.93)).add(t.mul(1.165))).mul(0.847);
  const breaker = cos(origin.x.mul(6.641).sub(origin.y.mul(8.12)).sub(t.mul(1.69))).mul(0.563);
  return d.mul(20.46).sub(t.mul(5.26)).add(phase.mul(0.183)).add(bend).add(breaker);
}

// All elevations use the same surface. A return jet spreads along the
// short side, a small drawdown follows the skimmer at the opposite end.
export function undulation(q: N): N {
  const a = q.x.mul(3.617).add(q.y.mul(2.489)).add(t.mul(2.119));
  const b = q.y.mul(6.19).sub(q.x.mul(1.57)).sub(t.mul(2.547));
  const c = q.x.mul(6.818).sub(q.y.mul(3.364)).add(t.mul(2.874));
  const wind = sin(a).mul(0.0069).add(sin(b).mul(0.0038)).add(cos(c).mul(0.0029));
  const sink = q.sub(vec2(...inlet)).length();
  const suction = sin(sink.mul(29.6).add(t.mul(6.4)))
    .mul(0.0091)
    .sub(0.0078)
    .mul(sink.mul(-2.189).exp());
  const origin = q.sub(vec2(...outlet));
  const d = origin.mul(vec2(1, 0.81)).length();
  const wake = sin(returnWake(origin, d, a))
    .mul(0.013)
    .mul(d.mul(-1.27).exp());
  const capillary = distanceToPane(q).mul(-43).exp().mul(0.024);
  return wind.add(suction).add(wake).add(capillary);
}

// Differentiate the same long waves that displace the mesh. The
// unresolved capillary waves carry extra slope, but no change in level.
export function slopeField(q: N): N {
  const first = q.x.mul(3.617).add(q.y.mul(2.489)).add(t.mul(2.119));
  const second = q.y.mul(6.19).sub(q.x.mul(1.57)).sub(t.mul(2.547));
  const third = q.x.mul(6.818).sub(q.y.mul(3.364)).add(t.mul(2.874));
  const rolls = vec2(0.02496, 0.01717)
    .mul(cos(first))
    .add(vec2(-0.00597, 0.02352).mul(cos(second)))
    .add(vec2(-0.01977, 0.00976).mul(sin(third)));
  const a = ripples.sample(q.mul(0.173).add(t.mul(vec2(0.012, -0.016)))).gb.sub(0.5);
  const b = ripples
    .sample(
      q.yx
        .mul(0.315)
        .add(t.mul(vec2(-0.021, 0.013)))
        .add(a.mul(0.067))
    )
    .bg.sub(0.5);
  const c = ripples
    .sample(
      q
        .mul(0.534)
        .add(t.mul(vec2(0.039, -0.018)))
        .add(b.mul(0.058))
    )
    .gb.sub(0.5);
  const inFlow = q.sub(vec2(...inlet)),
    outFlow = q.sub(vec2(...outlet)).mul(vec2(1, 0.81));
  const dist = inFlow.length(),
    r = outFlow.length();
  const sink = cos(dist.mul(29.6).add(t.mul(6.4)))
    .mul(dist.mul(-2.189).exp())
    .mul(0.185);
  const wake = cos(returnWake(q.sub(vec2(...outlet)), r, first))
    .mul(r.mul(-1.27).exp())
    .mul(0.217);
  const perturbed = rolls.add(a.mul(0.146)).add(b.mul(0.089)).add(c.mul(0.061));
  return perturbed.add(inFlow.div(dist.max(0.16)).mul(sink)).add(outFlow.div(r.max(0.17)).mul(wake));
}

/** The smallest wavelets, a finger wide: too fine to bend a picture, enough to break a reflected lamp. */
export function wavelets(q: N): N {
  const a = ripples.sample(q.mul(0.71).add(t.mul(vec2(0.031, 0.023)))).gb.sub(0.5);
  return a.add(ripples.sample(q.yx.mul(1.57).add(t.mul(vec2(-0.043, 0.037))).add(a.mul(0.21))).bg.sub(0.5));
}

// A pair of strip lights and a large vertical softbox. The polished
// corners, water surface, glass plumbing and steel see the same room.
export function studio(ray: N, point: N = positionWorld, roughness = 0.025, broken: N = float(1)): N {
  const spread = ray.y.max(0.064);
  const at = point.xz.add(ray.xz.mul(float(4.38).sub(point.y).div(spread)));
  const cut = smoothstep(4.328 - roughness * 2, 4.414 + roughness * 2, at.x.abs()).oneMinus();
  const band = at.y.abs().sub(0.658).abs();
  const rail = smoothstep(0.092 - roughness, 0.119 + roughness, band)
    .oneMinus()
    .mul(1.96)
    .add(band.mul(3.57).pow2().negate().exp().mul(0.52))
    .mul(cut)
    .mul(broken)
    .mul(smoothstep(0.08, 0.226, ray.y));
  const across = ray.x.add(point.x.mul(0.049)),
    forward = ray.z.add(point.z.mul(0.061));
  const soft = across
    .sub(0.536)
    .abs()
    .mul(6.1)
    .pow2()
    .negate()
    .exp()
    .add(across.add(0.751).abs().mul(11).pow2().negate().exp().mul(0.79))
    .add(forward.add(0.769).abs().mul(9.68).pow2().negate().exp().mul(0.37));
  const sky = smoothstep(-0.47, 0.94, ray.y);
  const diffuse = mix(vec3(0.019, 0.029, 0.027), vec3(0.198, 0.257, 0.302), sky);
  const light = soft.mul(sky.mul(0.37).add(0.176)).add(rail);
  return diffuse.add(vec3(0.947, 1, 1.024).mul(light)).mul(lamp);
}

export function reflectedRoom(n: N, blur = 0.028): N {
  const ray = (positionWorld as N).sub(cameraPosition).normalize();
  return studio(reflect(ray, n), positionWorld, blur);
}
