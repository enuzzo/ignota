import { MeshPhysicalNodeMaterial, PhysicalLightingModel } from 'three/webgpu';
import { diffuseContribution, dot, exp, float, max, normalView, positionViewDirection, pow, saturate, uniform, vec3 } from 'three/tsl';
import { Vector3 } from 'three';
import type { N } from '../tsl';
import { setMicroReach } from './micro';
import { setPhotoReach } from './photophores';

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
  /** Mean free path per channel, in world units (10 mm): set per creature from its flesh. */
  path: uniform(new Vector3(0.04, 0.03, 0.025)),
  /** Colour of light that has crossed the flesh. */
  through: uniform(new Vector3(1, 0.8, 0.7)),
  /** Strength of light crossing thin parts from behind. */
  transmit: uniform(0.5),
};

/**
 * Light travels furthest in the colours the flesh does not absorb, which are the colours it
 * shows: a green animal scatters green. A fixed red-heavy path put orange halos on every
 * creature. The base path is about one percent of the animal's size.
 */
export function setFlesh(skin: { r: number; g: number; b: number }, inner: { r: number; g: number; b: number }, reach: number) {
  const top = Math.max(skin.r, skin.g, skin.b, 1e-4);
  const base = reach * 0.02;
  const share = (c: number) => Math.max(0.3, (c / top) ** 1.5);
  scatter.path.value.set(base * share(skin.r), base * share(skin.g), base * share(skin.b));
  const deep = Math.max(inner.r, inner.g, inner.b, 1e-4);
  const glow = (c: number, d: number) => 0.7 * share(c) + 0.3 * (d / deep);
  scatter.through.value.set(glow(skin.r, inner.r), glow(skin.g, inner.g), glow(skin.b, inner.b));
  setMicroReach(reach);
  setPhotoReach(reach);
}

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
    // Normalised so the wrapped light carries no more energy than Lambert's: the plain form
    // added about a third to the shadow side.
    const wrapped = pow(saturate(vec3(x).add(w).div(w.add(1))), w.add(1)).mul(w.add(2).div(w.add(1).mul(2)));
    const albedo = (diffuseContribution as N).mul(1 / Math.PI);
    (reflectedLight.directDiffuse as N).addAssign(wrapped.mul(lightColor).mul(albedo));

    // From behind: what crosses the full thickness of the shape towards the eye.
    const back = lightDirection.add(normalView.mul(0.35)).normalize().negate();
    const lobe = pow(saturate(dot(positionViewDirection, back)), 3);
    const crossing = exp(radius.mul(-2).div(scatter.path as N));
    (reflectedLight.directDiffuse as N).addAssign(
      lobe.mul(crossing).mul(scatter.through).mul(diffuseContribution as N).mul(lightColor).mul(scatter.transmit).mul(material.glowNode as N),
    );
    // A petal or a leaflet is a diffuser: lit from behind, its whole face glows, whatever the angle
    // it is seen from, in a deeper colour than the light it sends back.
    if (material.sheetNode) {
      const deep = pow(diffuseContribution as N, vec3(1.35));
      (reflectedLight.directDiffuse as N).addAssign(saturate(x.negate()).mul(lightColor).mul(deep).mul(material.sheetNode).mul(1 / Math.PI));
    }
  }
}

/** Physical material whose diffuse comes from FleshLightingModel. */
export class FleshMaterial extends MeshPhysicalNodeMaterial {
  /** Radius of the shape at this fragment, in world units. */
  radiusNode: N = float(0.1);
  /** Extra weight of light crossing from behind (tips glow more than roots). */
  glowNode: N = float(1);
  /** Share of light that crosses a thin sheet and leaves it diffused, 0 to 1 (land's petals and leaves). */
  sheetNode: N | null = null;

  setupLightingModel() {
    const self = this as unknown as Record<string, boolean>;
    return new FleshLightingModel(self.useClearcoat, self.useSheen, self.useIridescence, self.useAnisotropy, self.useTransmission, self.useDispersion) as N;
  }
}
