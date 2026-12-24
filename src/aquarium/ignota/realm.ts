import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3 } from 'three/webgpu';
import { exp, float, mix, positionWorld, sin, smoothstep, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { illuminate, lamp, seconds } from '../light';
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
    lighting: [[v(0.86, 0.84, 1.12), v(0.07, 0.12, 0.42)], [v(1.02, 0.6, 0.78), v(0.24, 0.1, 0.3)], [v(0.17, 0.21, 0.5), v(0.014, 0.036, 0.18)]],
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
  return left.mul(vec3(0.018, 0.045, 0.075)).add(right.mul(vec3(0.046, 0.013, 0.045))).mul(gloss).mul(lamp);
}

export function floor() {
  const material = new MeshBasicNodeMaterial();
  material.colorNode = deck(positionWorld as N);
  const mesh = new Mesh(new PlaneGeometry(12, 5).rotateX(-Math.PI / 2).translate(0, -2.69, 0), material);
  mesh.name = 'Deck';
  return mesh;
}

/** A great bell so far behind the drum that only its light arrives: middle, radius, phase. */
function ghost(p: N, x: number, y: number, r: number, k: number): N {
  const t = seconds as N, beat = sin(t.mul(0.42 / r).add(k * 2)).mul(0.07) as N;
  const way = vec2(sin(t.mul(0.023).add(k)).mul(0.5).add(x), sin(t.mul(0.031).add(k * 1.7)).mul(0.32).add(y).add(beat.mul(0.4 * r))) as N;
  const q = (p.xy as N).sub(way).div(r) as N, u = q.x.add(q.y.mul(0.16 * Math.sin(k * 3))) as N;
  const d = vec2(u.mul(beat.add(1)), q.y.mul(beat.mul(-1.4).add(1.35))).length() as N;
  const cap = smoothstep(0.78, 1.14, d).oneMinus().mul(smoothstep(-0.3, -0.04, q.y)) as N;
  const ribs = sin(u.mul(d.mul(d).mul(5).add(7)).mul(2.2)).mul(0.14).add(0.86) as N;
  const strand = sin(u.mul(17).add(sin(q.y.mul(2.6).add(t.mul(0.21)).add(k)).mul(1.5))).mul(0.5).add(0.5) as N;
  const trail = smoothstep(0.42, 0.86, u.add(sin(q.y.mul(1.9).add(t.mul(0.17))).mul(0.1)).abs()).oneMinus().mul(smoothstep(-0.4, -0.02, q.y).oneMinus()).mul(q.y.mul(0.95).min(0).exp()) as N;
  return cap.mul(smoothstep(0.1, 1, d).mul(0.75).add(0.3)).mul(ribs).add(trail.mul(strand.mul(0.5).add(0.18)).mul(0.6)) as N;
}

/** The rear pane: the drum's light dies towards the middle, the reef's towards the corners. */
export function pane(p: N): N {
  const [r, g, b] = seas[realm!].wall, base = vec3(r, g, b);
  if (realm === 'galene') {
    const { left, right } = flank(p);
    const far = vec3(0.03, 0.1, 0.26).mul(ghost(p, -4.1, 0.5, 1.15, 1)).add(vec3(0.05, 0.06, 0.24).mul(ghost(p, 0.9, 1.15, 0.72, 2.3))).add(vec3(0.17, 0.04, 0.19).mul(ghost(p, 4.7, -0.75, 0.95, 4.1))).add(vec3(0.02, 0.06, 0.2).mul(ghost(p, -1.9, -1.35, 0.5, 5.2)));
    return base.mul(smoothstep(-3.4, 3.2, p.y).mul(0.9).add(0.2)).mul(exp(p.x.add(1.6).mul(0.26).pow2().negate()).mul(1.5).add(0.35)).add(left.mul(vec3(0.01, 0.045, 0.1))).add(right.mul(vec3(0.035, 0.008, 0.045))).add(far).mul(lamp);
  }
  const depth = smoothstep(-2.7, 2.7, p.y);
  return mix(base.mul(0.35), base.mul(vec3(0.9, 1.7, 1.35)), depth).mul(pool(p).pow(1.4).mul(0.9).add(0.15)).mul(float(0.6).add(canopy(p.mul(vec3(0.985, 1, 0.96))).mul(0.4))).mul(lamp);
}
