import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MirroredRepeatWrapping } from 'three/webgpu';
import { cameraPosition, float, mix, positionWorld, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { seconds } from '../light';
import { dusk } from './pulse';
import type { RGB } from './water';

/** The brush of one plane: decimetres, y up, the tank's own origin. Grey is how much of the shape the water lets through. */
export type Brush = CanvasRenderingContext2D;
/** What stands behind the rear pane: three planes, each further away and softer, and small lights among them. */
export interface Far {
  paint(brush: Brush, plane: 0 | 1 | 2, random: (i: number, k?: number) => number): void;
  lights?(brush: Brush, random: (i: number, k?: number) => number): void;
  /** Colour of each plane, near to far. Brighter than the wall in a dark tank, darker in a pale one. */
  tone: [RGB, RGB, RGB];
  /** How much of the wall each plane hides. */
  cover?: [number, number, number];
  glow?: RGB;
  /** Sideways sway of the nearest plane, in decimetres: rock does not move, weed does. */
  sway?: number;
}

const unit = 64, W = 24 * unit, H = 7 * unit, left = -12, low = -3.1;
/** How far behind the pane each plane stands. */
const depth = [1.6, 5, 12];

function plane(draw: (brush: Brush) => void, blur: number) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const brush = canvas.getContext('2d', { willReadFrequently: true })!;
  brush.fillStyle = '#000';
  brush.fillRect(0, 0, W, H);
  brush.setTransform(unit, 0, 0, -unit, -left * unit, H + low * unit);
  brush.fillStyle = brush.strokeStyle = '#fff';
  brush.lineCap = brush.lineJoin = 'round';
  draw(brush);
  const pixels = brush.getImageData(0, 0, W, H).data, a = new Float32Array(W * H), b = new Float32Array(W * H);
  for (let i = 0; i < a.length; i++) a[i] = pixels[i * 4];
  // Three passes of a box are close to what a depth of water does to an edge.
  for (let pass = 0; pass < 3 && blur; pass++) {
    for (const [from, to, stride, run, lines, jump] of [[a, b, 1, W, H, W], [b, a, W, H, W, 1]] as [Float32Array, Float32Array, number, number, number, number][])
      for (let l = 0; l < lines; l++) {
        let sum = 0;
        const at = (i: number) => l * jump + Math.min(run - 1, Math.max(0, i)) * stride;
        for (let i = -blur; i <= blur; i++) sum += from[at(i)];
        for (let i = 0; i < run; i++) {
          to[at(i)] = sum / (2 * blur + 1);
          sum += from[at(i + blur + 1)] - from[at(i - blur)];
        }
      }
  }
  return a;
}

let kept: { far: Far; map: DataTexture } | undefined;
function picture(far: Far) {
  if (kept?.far === far) return kept.map;
  const r = (row: number) => (i: number, k = 0) => unitAt(9100 + row, i, k);
  const layers = [
    plane((c) => far.paint(c, 0, r(0)), 1),
    plane((c) => far.paint(c, 1, r(1)), 2),
    plane((c) => far.paint(c, 2, r(2)), 4),
    plane((c) => far.lights?.(c, r(3)), 1),
  ];
  const data = new Uint8Array(W * H * 4);
  // The first row of a texture is its lowest one.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) data[(y * W + x) * 4 + k] = layers[k][(H - 1 - y) * W + x];
  const map = new DataTexture(data, W, H);
  map.wrapS = MirroredRepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  kept = { far, map };
  return map;
}

/** The wall as it was, with the far world on it, and the light of that world apart. */
export function horizon(far: Far, wall: N): { wall: N; light: N } {
  const p: N = positionWorld, ray: N = p.sub(cameraPosition), map = texture(picture(far)) as N;
  const away = ray.z.sign(), level = smoothstep(0.03, 0.22, ray.normalize().z.abs());
  const at = (d: number, sway = 0): N => {
    const q: N = p.xy.add(ray.xy.mul(away.mul(2.5 + d).sub(p.z).div(ray.z.abs().max(1e-3).mul(away))));
    const x = sway ? q.x.add((seconds as N).mul(0.31).add(q.x.mul(1.3)).add(q.y.mul(0.7)).sin().mul(sway).mul(smoothstep(-2.4, 2, q.y))) : q.x;
    return vec2(x.sub(left).mul(1 / 24), q.y.sub(low).mul(1 / 7).clamp(0.002, 0.998));
  };
  const cover = far.cover ?? [0.85, 0.62, 0.42];
  let seen = wall;
  const near = map.sample(at(depth[0], far.sway)), middle = map.sample(at(depth[1], (far.sway ?? 0) * 0.5)), deep = at(depth[2]);
  // Hills may repeat past the edge of the picture, seen from a corner. What hangs in the last plane is one of a kind.
  const last = map.sample(deep).mul(smoothstep(0, 0.03, deep.x).mul(smoothstep(0.97, 1, deep.x).oneMinus()));
  seen = mix(seen, vec3(...far.tone[2]), last.b.mul(cover[2]).mul(level));
  seen = mix(seen, vec3(...far.tone[1]), middle.g.mul(cover[1]).mul(level));
  seen = mix(seen, vec3(...far.tone[0]), near.r.mul(cover[0]).mul(level));
  if (!far.glow) return { wall: seen, light: float(0) };
  // The nearer plane of lights hangs before the shapes, a fainter one behind them.
  const spark = (q: N, k: number) => q.x.mul(61 + k).sin().add(q.y.mul(47).sin()).mul(2.1).add((seconds as N).mul(0.55 + 0.2 * k)).sin().mul(0.42).add(0.58);
  const a = at(depth[0]), b = at(depth[1]).add(vec2(0.31, 0.03));
  const light = map.sample(a).a.mul(spark(a, 0)).add(map.sample(b).a.mul(spark(b, 1)).mul(0.45).mul(near.r.mul(cover[0]).oneMinus()));
  return { wall: seen, light: vec3(...far.glow).mul(light).mul(level).mul(dusk(0.4)) };
}
