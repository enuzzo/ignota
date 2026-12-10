import { MeshPhysicalNodeMaterial, PhysicalLightingModel } from 'three/webgpu';
import { diffuseContribution, dot, exp, float, max, normalView, positionViewDirection, pow, saturate, uniform, vec3 } from 'three/tsl';
import { Vector3 } from 'three';
import type { N } from '../tsl';

/**
 * Light inside flesh.
 *
 * Plain Lambert lighting ends in a hard line where a surface turns from the light: that line
 * is what makes skin look like plastic. In living tissue light enters, wanders a little and
 * leaves further on, so the lit side bleeds round into the shade, more where the surface is
 * tightly curved and more for red light, which travels furthest. Here each fragment knows the
 * radius of the shape it belongs to (an element's own radius, the body's local radius), and
 * the light wraps round by the share of that radius it can cross: a pre-integrated profile,
 * evaluated in closed form instead of read from a table.
 *
 * Thin parts also let light through from behind, attenuated by their real thickness.
 */
export const scatter = {
  /** Mean free path per channel, in world units (10 mm): red goes furthest. */
  path: uniform(new Vector3(0.11, 0.05, 0.03)),
  /** Colour of light that has crossed the flesh. */
  through: uniform(new Vector3(1, 0.6, 0.45)),
  /** Strength of light crossing thin parts from behind. */
  transmit: uniform(1.2),
};

class FleshLightingModel extends PhysicalLightingModel {
  direct(input: N, builder: N) {
    const { lightDirection, lightColor, reflectedLight } = input;
    // Let three do the specular, sheen and clearcoat; its Lambert diffuse goes to a sink.
    const sink = vec3(0).toVar();
    super.direct({ ...input, reflectedLight: { ...reflectedLight, directDiffuse: sink } }, builder);

    const material = builder.material as FleshMaterial;
    const radius = max(material.radiusNode as N, 0.004);
    const x = dot(normalView, lightDirection);
    // How far round the shape each colour reaches: the share of the radius it can cross.
    const w = saturate((scatter.path as N).div(radius).mul(1.6)).mul(1.4);
    const wrapped = pow(saturate(vec3(x).add(w).div(w.add(1))), w.add(1));
    const albedo = (diffuseContribution as N).mul(1 / Math.PI);
    (reflectedLight.directDiffuse as N).addAssign(wrapped.mul(lightColor).mul(albedo));

    // From behind: what crosses the full thickness of the shape towards the eye.
    const back = lightDirection.add(normalView.mul(0.35)).normalize().negate();
    const lobe = pow(saturate(dot(positionViewDirection, back)), 3);
    const crossing = exp(radius.mul(-2).div(scatter.path as N));
    (reflectedLight.directDiffuse as N).addAssign(
      lobe.mul(crossing).mul(scatter.through).mul(diffuseContribution as N).mul(lightColor).mul(scatter.transmit).mul(material.glowNode as N),
    );
  }
}

/** Physical material whose diffuse comes from FleshLightingModel. */
export class FleshMaterial extends MeshPhysicalNodeMaterial {
  /** Radius of the shape at this fragment, in world units. */
  radiusNode: N = float(0.1);
  /** Extra weight of light crossing from behind (tips glow more than roots). */
  glowNode: N = float(1);

  setupLightingModel() {
    const self = this as unknown as Record<string, boolean>;
    return new FleshLightingModel(self.useClearcoat, self.useSheen, self.useIridescence, self.useAnisotropy, self.useTransmission, self.useDispersion) as N;
  }
}
