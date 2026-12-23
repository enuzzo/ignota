import { RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three/webgpu';
import { mix, mx_noise_float, smoothstep, texture, vec3 } from 'three/tsl';
import litterUrl from '../flora/floor/litter.webp';
import reliefUrl from '../flora/floor/relief.webp';
import type { N } from '../tsl';

/**
 * Forest litter (tools/floor.py): crumbs, needles, splinters and rotten leaves on a tile. Read
 * twice, the second time turned and stretched, and swapped by a slow mask, so no piece is met
 * again at the tile's own step.
 */
const TILE = 1.15;
let maps: { colour: N; relief: N } | null = null;
function load() {
  const loader = new TextureLoader();
  const dress = (t: Texture) => { t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; return t; };
  const colour = dress(loader.load(litterUrl)), relief = dress(loader.load(reliefUrl));
  colour.colorSpace = SRGBColorSpace;
  return { colour: texture(colour) as N, relief: texture(relief) as N };
}
const at = (p: N): N => p.div(TILE);
const turned = (p: N): N => vec3(p.x.mul(0.8).add(p.y.mul(0.6)), p.y.mul(0.8).sub(p.x.mul(0.6)), 0).xy.div(TILE * 1.27).add(0.37);
const swap = (p: N): N => smoothstep(-0.12, 0.12, (mx_noise_float as N)((vec3 as N)(p.mul(1.7), 4.1)));

/** Colour of the litter, brought towards a floor's own tone. */
export function floorColour(p: N, tone: N): N {
  const m = (maps ??= load());
  const c: N = (mix as N)(m.colour.sample(at(p)).rgb, m.colour.sample(turned(p)).rgb, swap(p));
  const light = c.dot(vec3(0.3, 0.55, 0.15)).div(0.047);
  return (mix as N)(c.mul(tone.div(vec3(0.0737, 0.0404, 0.0176))), tone.mul(light), 0.45);
}

/** Slope of the litter (x, y) and height (z, about -1 to 1). */
export function floorRelief(p: N): N {
  const m = (maps ??= load());
  const a = m.relief.sample(at(p)).xyz.mul(2).sub(1), b = m.relief.sample(turned(p)).xyz.mul(2).sub(1);
  const back = vec3(b.x.mul(0.8).sub(b.y.mul(0.6)), b.y.mul(0.8).add(b.x.mul(0.6)), b.z);
  return (mix as N)(a, back, swap(p)).mul(vec3(0.9, 0.9, 1));
}
