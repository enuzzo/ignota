import { MeshPhysicalNodeMaterial, PhysicalLightingModel } from 'three/webgpu';
import { Fn, abs, clearcoat, diffuseColor, diffuseContribution, dot, exp, float, max, mix, normalView, positionViewDirection, pow, property, saturate, smoothstep, uniform, vec3 } from 'three/tsl';
import { Vector3 } from 'three';
import type { N } from '../tsl';
import { setMicroReach } from './micro';
import { cells } from './cells';
import { setPhotoReach } from './photophores';
import { fleshFar, fleshThick } from '../render/softShadow';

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
  transmit: uniform(0.45),
  /** How many mean free paths light crosses before it is spent (forward scattering). */
  reach: uniform(5),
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
  // Flesh without pigment still holds blood and water: white skin that scatters every colour alike is chalk.
  // The paler it is, the further red goes and the less blue does, by a third at most.
  const pale = Math.min(1, Math.max(0, (Math.min(skin.r, skin.g, skin.b) / top - 0.35) / 0.45));
  const warm = [1 + 0.4 * pale, 1, 1 - 0.32 * pale];
  scatter.path.value.set(base * share(skin.r) * warm[0], base * share(skin.g) * warm[1], base * share(skin.b) * warm[2]);
  const deep = Math.max(inner.r, inner.g, inner.b, 1e-4);
  const glow = (c: number, d: number) => 0.7 * share(c) + 0.3 * (d / deep);
  scatter.through.value.set(glow(skin.r, inner.r), glow(skin.g, inner.g) * (1 - 0.1 * pale), glow(skin.b, inner.b) * (1 - 0.3 * pale));
  setMicroReach(reach);
  setPhotoReach(reach);
  cells.size.value = reach * 0.0095;
}

/** How deep the eye looks into a shape of this radius: 0 through the outline, 1 through its girth. */
export const girth = (radius: N): N => {
  const facing = abs(dot(normalView, positionViewDirection)) as N;
  return float(1).sub(exp(max(radius, 0.004).mul(facing).div((scatter.path as N).y.mul(2)).add(facing.mul(facing).mul(0.9)).negate()));
};

/** What the shadow filter found, kept apart from the lamp's colour. */
const fleshLit = property('float', 'fleshLit') as N;

class FleshLightingModel extends PhysicalLightingModel {
  start(builder: N) {
    const material = builder.material as FleshMaterial;
    if (material.deep) fleshThick.assign(max(material.radiusNode as N, 0.004).mul(2.2));
    (super.start as (b: N) => void)(builder);
  }

  finish(builder: N) {
    (super.finish as (b: N) => void)(builder);
    if (!(builder.material as FleshMaterial).glassy) return;
    // Glass reflects as much where it is clear: undo what blending will take from the reflections.
    const { outgoingLight, reflectedLight } = builder.context;
    const self = this as unknown as { clearcoatSpecularDirect: N; clearcoatSpecularIndirect: N };
    const coat = self.clearcoatSpecularDirect ? self.clearcoatSpecularDirect.add(self.clearcoatSpecularIndirect).mul(clearcoat) : vec3(0);
    outgoingLight.addAssign((reflectedLight.directSpecular as N).add(reflectedLight.indirectSpecular).add(coat)
      .mul(float(1).div(max((diffuseColor as N).a, 0.03)).sub(1).min(5)));
  }

  direct(input: N, builder: N) {
    const material = builder.material as FleshMaterial;
    const { lightDirection, reflectedLight } = input;
    let lightColor = input.lightColor as N, whole = lightColor;
    if (material.deep) {
      fleshLit.assign(1);
      fleshFar.assign(1);
      whole = lightColor.toVar();
      lightColor = whole.mul(fleshLit).toVar();
    }
    // Let three do the specular, sheen and clearcoat; its Lambert diffuse goes to a sink.
    const sink = vec3(0).toVar();
    super.direct({ ...input, lightColor, reflectedLight: { ...reflectedLight, directDiffuse: sink } }, builder);

    const radius = max(material.radiusNode as N, 0.004);
    const x = dot(normalView, lightDirection);
    // How far round the shape each colour reaches: the share of the radius it can cross.
    const w = saturate((scatter.path as N).div(radius).mul(1.6)).mul(1.1);
    // Normalised so the wrapped light carries no more energy than Lambert's: the plain form
    // added about a third to the shadow side.
    const wrapped = pow(saturate(vec3(x).add(w).div(w.add(1))), w.add(1)).mul(w.add(2).div(w.add(1).mul(2)));
    const albedo = (diffuseContribution as N).mul(1 / Math.PI);
    (reflectedLight.directDiffuse as N).addAssign(wrapped.mul(lightColor).mul(albedo));

    if (material.deep) {
      // Along the lamp's ray a round shape is 2 r |n.l| thick at this point: nothing at the outline,
      // where the light comes through clear and bright, the whole girth in the middle.
      const chord = radius.mul(2).mul(saturate(x.negate()));
      const crossing = exp(chord.negate().div((scatter.path as N).mul(scatter.reach)));
      // Most of it goes straight on, the rest leaves every way.
      const ahead = saturate(dot(positionViewDirection, lightDirection.negate()));
      // What is only a few paths thick (a tip, a hair, a margin) has no straight on: it lights up whole.
      const slight = exp(radius.negate().div((scatter.path as N).y.mul(3)));
      const lobe = pow(ahead, 3).mul(0.9).add(slight.mul(0.24).add(0.07));
      // It leaves by the side turned from the lamp; the lit side is the wrapped light above.
      const side = smoothstep(0.3, -0.15, x);
      const tone = mix(diffuseContribution as N, scatter.through as N, 0.35);
      (reflectedLight.directDiffuse as N).addAssign(
        whole.mul(fleshFar).mul(crossing).mul(lobe).mul(side).mul(tone).mul(scatter.transmit).mul(material.glowNode as N),
      );
      return;
    }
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
  /** Light crosses the shape although the shape stands in its own shadow (render/softShadow.ts). */
  deep = false;
  /** Clear tissue drawn by blending: its reflections keep their full strength. */
  glassy = false;

  /** For the animals of the sea: call it before the first render. */
  letThrough(): this {
    this.deep = true;
    this.receivedShadowNode = ((shadow: N) => Fn(() => {
      fleshLit.assign(shadow);
      return float(1);
    })()) as N;
    return this;
  }

  /** Share of light that crosses a thin sheet and leaves it diffused, 0 to 1 (land's petals and leaves). */
  sheetNode: N | null = null;

  setupLightingModel() {
    const self = this as unknown as Record<string, boolean>;
    return new FleshLightingModel(self.useClearcoat, self.useSheen, self.useIridescence, self.useAnisotropy, self.useTransmission, self.useDispersion) as N;
  }
}
