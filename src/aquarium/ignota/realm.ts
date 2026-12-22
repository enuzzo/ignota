import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3 } from 'three/webgpu';
import { exp, float, mix, positionWorld, smoothstep, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { illuminate, lamp } from '../light';
import { pool } from '../lamp';
import { canopy } from '../nature/canopy';
import type { Lighting } from './flesh';

/** The two marine tanks of impossible life. Each has water and light of its own. */
export type Realm = 'thalassa' | 'galene';
export let realm: Realm | undefined;
export const enter = (next?: Realm) => void (realm = next);

type RGB = [number, number, number];
interface Sea {
  /** Light lost per decimetre, colour of the haze, contrast of the shafts (see medium.ts). */
  loss: RGB; glow: RGB; shafts: number;
  /** Colour behind the rear pane. */
  wall: RGB;
  /** Lamp and surface at each of the three settings. */
  lighting: [Vector3, Vector3][];
}
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const seas: Record<Realm, Sea> = {
  thalassa: {
    loss: [0.085, 0.062, 0.04], glow: [0.05, 0.1, 0.4], shafts: 1.1, wall: [0.024, 0.042, 0.19],
    lighting: [[v(0.86, 0.84, 1.12), v(0.07, 0.12, 0.42)], [v(1.02, 0.6, 0.78), v(0.24, 0.1, 0.3)], [v(0.13, 0.17, 0.42), v(0.012, 0.03, 0.15)]],
  },
  galene: {
    loss: [0.075, 0.05, 0.034], glow: [0.012, 0.05, 0.17], shafts: 0.35, wall: [0.005, 0.024, 0.11],
    lighting: [[v(1, 1, 1), v(0.012, 0.05, 0.17)], [v(1.24, 0.66, 0.86), v(0.12, 0.035, 0.12)], [v(0.24, 0.36, 0.66), v(0.004, 0.018, 0.07)]],
  },
};

/** Two lamps outside the end panes, as behind a public aquarium's jellyfish drum: one cold, one rose. */
export function flank(p: N): { left: N; right: N } {
  const beam = exp(p.y.sub(0.35).mul(0.36).pow2().negate());
  return {
    left: vec3(0.42, 0.82, 1.5).mul(exp(p.x.add(6).mul(-0.19))).mul(beam),
    right: vec3(1.5, 0.5, 0.86).mul(exp(p.x.sub(6).mul(0.24))).mul(beam),
  };
}

const across: Lighting = (base, normal, thin) => {
  const p = positionWorld as N, { left, right } = flank(p);
  const wrap = thin.mul(0.6).add(0.22);
  const side = (from: N) => normal.dot(from).add(wrap).div(wrap.add(1)).max(0);
  const lit = left.mul(side(vec3(-0.9, 0.24, 0.36))).add(right.mul(side(vec3(0.91, 0.12, 0.38)))).mul(4.2);
  const above = vec3(0.07, 0.13, 0.24).mul(normal.y.mul(0.5).add(0.5)).mul(pool(p));
  // Light that entered on the far side comes out through thin tissue.
  const within = left.add(right).mul(thin).mul(1.15);
  return base.mul(lit.add(above).add(within)).mul(lamp);
};
const beneath: Lighting = (base, normal, thin) => {
  const p = positionWorld as N;
  const within = base.mul(thin.mul(0.75)).mul(canopy(p).mul(pool(p))).mul(lamp);
  return illuminate(base, normal, true).add(within);
};
export const lightingOf = (r: Realm): Lighting => (r === 'galene' ? across : beneath);

/** Bottom of the drum: black acrylic that gives a little of the side light back. */
function deck(p: N): N {
  const { left, right } = flank(p);
  const gloss = smoothstep(-2.5, 2.5, p.z).mul(0.7).add(0.3);
  return left.mul(vec3(0.012, 0.03, 0.05)).add(right.mul(vec3(0.03, 0.008, 0.03))).mul(gloss).mul(lamp);
}

export function floor() {
  const material = new MeshBasicNodeMaterial();
  material.colorNode = deck(positionWorld as N);
  const mesh = new Mesh(new PlaneGeometry(12, 5).rotateX(-Math.PI / 2).translate(0, -2.69, 0), material);
  mesh.name = 'Deck';
  return mesh;
}

/** The rear pane: the drum's light dies towards the middle, the reef's towards the corners. */
export function pane(p: N): N {
  const [r, g, b] = seas[realm!].wall, base = vec3(r, g, b);
  if (realm === 'galene') {
    const { left, right } = flank(p);
    return base.mul(smoothstep(-3.4, 3.2, p.y).mul(0.9).add(0.2)).mul(exp(p.x.add(1.6).mul(0.26).pow2().negate()).mul(1.5).add(0.35)).add(left.mul(vec3(0.01, 0.045, 0.1))).add(right.mul(vec3(0.035, 0.008, 0.045))).mul(lamp);
  }
  const depth = smoothstep(-2.7, 2.7, p.y);
  return mix(base.mul(0.35), base.mul(vec3(0.9, 1.7, 1.35)), depth).mul(pool(p).pow(1.4).mul(0.9).add(0.15)).mul(float(0.6).add(canopy(p.mul(vec3(0.985, 1, 0.96))).mul(0.4))).mul(lamp);
}
