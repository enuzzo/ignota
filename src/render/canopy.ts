import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector3 } from 'three/webgpu';
import { Fn, If, dot, float, mix, positionWorld, sin, texture, uniform, vec2 } from 'three/tsl';
import { sway } from '../motion/sway';
import type { N } from '../tsl';

/**
 * The leaves over a land specimen. Sunlight reaches a forest floor through gaps, and every gap
 * throws a round soft image of the sun: overlapping ellipses of light, slowly stirred by the
 * wind. Read along the key lamp's rays, so a patch of light climbs from the ground onto what
 * stands in it. The middle of the pattern is an opening: the subject stands in the sun.
 */
const canopy = {
  /** Share of the light the leaves take, 0 in the open. */
  share: uniform(0),
  across: uniform(new Vector3(1, 0, 0)),
  up: uniform(new Vector3(0, 1, 0)),
  /** World units the pattern repeats over. */
  cell: uniform(6),
};

const SIZE = 256;
function pattern(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, SIZE, SIZE);
  g.globalCompositeOperation = 'lighter';
  let n = 91;
  const rand = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const spot = (x: number, y: number, r: number, level: number) => {
    for (const ox of [-SIZE, 0, SIZE]) for (const oy of [-SIZE, 0, SIZE]) {
      const fade = g.createRadialGradient(x + ox, y + oy, r * 0.35, x + ox, y + oy, r);
      fade.addColorStop(0, `rgba(255,255,255,${level})`);
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fade;
      g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r);
    }
  };
  spot(SIZE / 2, SIZE / 2, 46, 0.7);
  spot(SIZE / 2 + 16, SIZE / 2 - 14, 34, 0.5);
  for (let i = 0; i < 90; i++) spot(rand() * SIZE, rand() * SIZE, 5 + 17 * rand() ** 1.5, 0.25 + 0.55 * rand());
  const t = new CanvasTexture(canvas);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  return t;
}

let map: N | null = null;
/** Light that gets through at a point: the key's own colour is multiplied by it. */
export const throughLeaves = (): N => Fn(() => {
  const light = float(1).toVar();
  If(canopy.share.greaterThan(0), () => {
    map ??= texture(pattern()) as N;
    const p = positionWorld as N;
    const t = (sway.time as N).mul(0.21);
    const stir = vec2(sin(t).add(sin(t.mul(2.3).add(1)).mul(0.4)), sin(t.mul(0.8).add(2))).mul(0.012);
    const at = vec2(dot(p, canopy.across), dot(p, canopy.up)).div(canopy.cell).add(0.5).add(stir);
    light.assign(mix(float(1), map.sample(at).level(0).r.mul(1.25), canopy.share));
  });
  return light;
})();

/** Lays the pattern across the lamp's rays. */
export function spreadCanopy(share: number, from: Vector3, cell: number) {
  canopy.share.value = share;
  canopy.cell.value = cell;
  const ray = from.clone().normalize();
  canopy.across.value.set(ray.z, 0, -ray.x).normalize();
  canopy.up.value.crossVectors(ray, canopy.across.value);
}
