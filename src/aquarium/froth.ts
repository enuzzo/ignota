import { DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicNodeMaterial, Quaternion, SphereGeometry, Vector3 } from 'three/webgpu';
import { unitAt } from '../genome/hash';
import { level } from './interface';
import { gas } from './nature/pearls';

// An animal comes out of a tuft of bubbles and goes back into one. The bubbles climb and burst
// at the surface, each in its own time.

const most = 1500;
const { min, max, exp, cos, sin, sqrt, PI } = Math;

interface Bubble { p: Vector3; r: number; wait: number; age: number; speed: number; climb: number; phase: number; stay: number; burst: number }

export function froth(seed: number, burst?: (x: number) => void) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  gas(material);
  const mesh = new InstancedMesh(new SphereGeometry(1, 12, 8), material, most);
  mesh.name = 'Bubbles';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const live: Bubble[] = [], matrix = new Matrix4(), still = new Quaternion(), size = new Vector3();
  let tufts = 0;

  return {
    mesh,
    /** Bubbles in the shape of a body: `length` long, headed `yaw`, nose up by `pitch`. */
    tuft(at: Vector3, length: number, yaw = 0, pitch = 0) {
      const n = ++tufts, room = most - live.length;
      const count = min(room, Math.ceil(min(18, 6 + 11 * length) * min(1, room / 700)));
      for (let i = 0; i < count; i++) {
        const u = (j: number) => unitAt(seed + 9043 + n, i, j);
        // The first is the big one, from the middle of the body.
        const along = i ? 0.84 * (u(0) - 0.5) * length : 0, high = i ? 0.3 * (u(1) - 0.5) * length : 0;
        const r = i ? 0.012 + 0.016 * u(3) + 0.055 * min(1, length) * u(4) ** 3 : 0.025 + 0.07 * min(1.2, length);
        live.push({
          p: new Vector3(at.x + along * cos(yaw) * cos(pitch), at.y + along * sin(pitch) + high, at.z - along * sin(yaw) * cos(pitch) + 0.16 * (u(2) - 0.5) * length),
          r, wait: 0.3 * u(5), age: 0, speed: 0,
          // Large ones outrun small ones.
          climb: (0.75 + 5.2 * sqrt(r) * 0.8) * (0.85 + 0.3 * u(6)),
          phase: 2 * PI * u(7), stay: 0.06 + 0.7 * u(8) ** 2, burst: 0,
        });
      }
    },
    update(dt: number) {
      if (!live.length) {
        mesh.count = 0;
        return;
      }
      let n = 0;
      for (let i = live.length - 1; i >= 0; i--) {
        const b = live[i], p = b.p;
        if ((b.wait -= dt) > 0) continue;
        b.age += dt;
        const top = level - 0.75 * b.r;
        let swell = 1 - exp(-b.age * 14);
        if (p.y < top) {
          // They hang for a moment where the body was, then go.
          b.speed += (b.climb - b.speed) * (1 - exp(-dt * 3.2));
          p.y = min(top, p.y + b.speed * dt);
          const sway = b.speed * 0.2 * dt;
          p.x += sway * sin(b.age * 8.5 + b.phase);
          p.z += sway * cos(b.age * 7.1 + b.phase);
        } else {
          b.stay -= dt;
          if (b.stay <= 0) {
            if (!b.burst) burst?.(p.x);
            b.burst += dt;
            swell *= b.burst < 0.04 ? 1 + 7 * b.burst : 0;
            if (b.burst >= 0.06) {
              live[i] = live[live.length - 1];
              live.pop();
              continue;
            }
          }
        }
        mesh.setMatrixAt(n++, matrix.compose(p, still, size.setScalar(max(0.0001, b.r * swell))));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
export type Froth = ReturnType<typeof froth>;
