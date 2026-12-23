import { ImageLoader, RepeatWrapping, SRGBColorSpace, Texture } from 'three/webgpu';
import { mix, mx_noise_float, smoothstep, texture, vec3 } from 'three/tsl';
import litterRelief from '../flora/floor/litter-relief.webp';
import litter from '../flora/floor/litter.webp';
import screeRelief from '../flora/floor/scree-relief.webp';
import scree from '../flora/floor/scree.webp';
import siltRelief from '../flora/floor/silt-relief.webp';
import silt from '../flora/floor/silt.webp';
import type { N } from '../tsl';

/**
 * The floors (tools/floor.py): forest litter, all crumbs, needles, splinters and rotten leaves,
 * scree, chips of rock and gravel, and silt, a desert's grains, pebbles and flakes of mud. Each is a tile read twice, the second time turned and
 * stretched, and swapped by a slow mask, so no piece is met again at the tile's own step.
 */
export type Floor = 'litter' | 'scree' | 'silt';
const FLOORS = {
  litter: { colour: litter, relief: litterRelief, tile: 1.15, mean: [0.0737, 0.0404, 0.0176], own: 0.55 },
  scree: { colour: scree, relief: screeRelief, tile: 1.7, mean: [0.1244, 0.1155, 0.0999], own: 0.75 },
  silt: { colour: silt, relief: siltRelief, tile: 1.3, mean: [0.2291, 0.133, 0.0696], own: 0.7 },
} as const;
const maps: Partial<Record<Floor, { colour: N; relief: N }>> = {};
/** A tile that shows one even tone until its picture has arrived. */
function tile(url: string, plain: string, colour: boolean): N {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 4;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = plain;
  ctx.fillRect(0, 0, 4, 4);
  const t: Texture = new Texture(canvas);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  if (colour) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  new ImageLoader().load(url, (image) => { t.dispose(); t.image = image; t.needsUpdate = true; });
  return texture(t) as N;
}
function load(kind: Floor) {
  const { colour, relief, mean } = FLOORS[kind];
  const plain = mean.map((c) => Math.round(255 * (1.055 * c ** (1 / 2.4) - 0.055)));
  return { colour: tile(colour, `rgb(${plain.join(',')})`, true), relief: tile(relief, 'rgb(128,128,128)', false) };
}
const at = (p: N, kind: Floor): N => p.div(FLOORS[kind].tile);
const turned = (p: N, kind: Floor): N => vec3(p.x.mul(0.8).add(p.y.mul(0.6)), p.y.mul(0.8).sub(p.x.mul(0.6)), 0).xy.div(FLOORS[kind].tile * 1.27).add(0.37);
const swap = (p: N): N => smoothstep(-0.12, 0.12, (mx_noise_float as N)((vec3 as N)(p.mul(1.7), 4.1)));

/** Colour of a floor, brought towards a place's own tone. */
export function floorColour(p: N, tone: N, kind: Floor): N {
  const m = (maps[kind] ??= load(kind)), [r, g, b] = FLOORS[kind].mean;
  const c: N = (mix as N)(m.colour.sample(at(p, kind)).rgb, m.colour.sample(turned(p, kind)).rgb, swap(p));
  const light = c.dot(vec3(0.3, 0.55, 0.15)).div(0.3 * r + 0.55 * g + 0.15 * b);
  return (mix as N)(tone.mul(light), c.mul(tone.div(vec3(r, g, b))), FLOORS[kind].own);
}

/** Slope of a floor (x, y) and height (z, about -1 to 1). */
export function floorRelief(p: N, kind: Floor): N {
  const m = (maps[kind] ??= load(kind));
  const a = m.relief.sample(at(p, kind)).xyz.mul(2).sub(1), b = m.relief.sample(turned(p, kind)).xyz.mul(2).sub(1);
  const back = vec3(b.x.mul(0.8).sub(b.y.mul(0.6)), b.y.mul(0.8).add(b.x.mul(0.6)), b.z);
  return (mix as N)(a, back, swap(p)).mul(vec3(0.9, 0.9, 1));
}

/** The pile of low moss that films a floor: the litter's own relief read finer (x, y slope, z height). */
export function pile(p: N): N {
  const m = (maps.litter ??= load('litter'));
  return m.relief.sample(turned(p, 'litter').mul(3.7)).xyz.mul(2).sub(1);
}
