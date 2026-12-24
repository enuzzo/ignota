import { Vector4 } from 'three/webgpu';
import { float, sin, uniform, vec3 } from 'three/tsl';
import { drawFor } from '../genome/hash';
import type { N } from '../tsl';
import { shared } from '../creature/wardrobe';

/**
 * The ambient wave field: the water (or air) the creature lives in. A handful of long
 * travelling waves, each pushing along its own axis. It is defined once, as data, and read
 * both by the vertex shaders (fieldNode) and by the CPU (fieldAt), so the two can never drift.
 *
 * The waves are long on purpose (about half a wavelength across the body): the body then
 * sways as a whole with a lag between its ends, instead of looking like a sine pushed
 * through a mesh. Each creature draws its own directions, rates and phases from its movement
 * gene, so no two breathe to the same clock.
 */
export const WAVE_COUNT = 5;

export interface Wave {
  /** Direction of travel times wave number (radians per world unit). */
  kx: number; ky: number; kz: number;
  /** Radians per second. */
  rate: number;
  /** Axis pushed, times amplitude. */
  ax: number; ay: number; az: number;
  phase: number;
}

/** The waves of a creature, drawn from its field seed. `size` is the body length. */
export function drawWaves(fieldSeed: number, size: number): Wave[] {
  const d = drawFor(fieldSeed, 'field');
  const waves: Wave[] = [];
  for (let i = 0; i < WAVE_COUNT; i++) {
    const sphere = (name: string): [number, number, number] => {
      const z = d.range(`${name}${i}.z`, -1, 1), a = d.range(`${name}${i}.a`, 0, Math.PI * 2);
      const r = Math.sqrt(1 - z * z);
      return [r * Math.cos(a), r * Math.sin(a), z];
    };
    const dir = sphere('dir'), axis = sphere('axis');
    // Wavelengths from 1.4 to 3 body lengths; slower waves are larger.
    const wavelength = size * d.range(`len${i}`, 1.4, 3);
    const k = (Math.PI * 2) / wavelength;
    // Calm: the body drifts over seconds, not in quivers (same draw, scaled down 2026-12-10).
    const rate = d.range(`rate${i}`, 0.5, 1.5) * (i < 2 ? 1 : 1.6) * 0.55;
    const amp = (i < 2 ? 1 : 0.4) / WAVE_COUNT;
    waves.push({
      kx: dir[0] * k, ky: dir[1] * k, kz: dir[2] * k, rate,
      ax: axis[0] * amp, ay: axis[1] * amp, az: axis[2] * amp,
      phase: d.range(`phase${i}`, 0, Math.PI * 2),
    });
  }
  return waves;
}

/** Uniforms holding the current creature's waves: (k.xyz, rate) and (axis.xyz, phase). */
const waveK = shared(Array.from({ length: WAVE_COUNT }, () => uniform(new Vector4())));
const waveA = shared(Array.from({ length: WAVE_COUNT }, () => uniform(new Vector4())));

export function setWaves(waves: Wave[]) {
  waves.forEach((w, i) => {
    waveK[i].value.set(w.kx, w.ky, w.kz, w.rate);
    waveA[i].value.set(w.ax, w.ay, w.az, w.phase);
  });
}

/** Field displacement (unit amplitude) at point `p` and time `t`, on the GPU. */
export function fieldNode(p: N, t: N): N {
  let sum: N = vec3(0);
  for (let i = 0; i < WAVE_COUNT; i++) {
    const k = waveK[i] as N, a = waveA[i] as N;
    sum = sum.add(a.xyz.mul(sin(p.dot(k.xyz).sub(float(t).mul(k.w)).add(a.w))));
  }
  return sum;
}

/** The same field on the CPU. */
export function fieldAt(waves: Wave[], x: number, y: number, z: number, t: number, out: { x: number; y: number; z: number }) {
  let ox = 0, oy = 0, oz = 0;
  for (const w of waves) {
    const s = Math.sin(x * w.kx + y * w.ky + z * w.kz - t * w.rate + w.phase);
    ox += w.ax * s; oy += w.ay * s; oz += w.az * s;
  }
  out.x = ox; out.y = oy; out.z = oz;
  return out;
}
