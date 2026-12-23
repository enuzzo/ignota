import { BufferAttribute, Color, Mesh, MeshPhysicalNodeMaterial, PlaneGeometry } from 'three/webgpu';
import {
  abs, attribute, cameraViewMatrix, clamp, float, fract, mix, mx_fractal_noise_float, mx_worley_noise_float, mx_noise_float, mx_worley_noise_vec2, normalize, positionWorld,
  normalWorldGeometry, positionLocal, sin, smoothstep, step, vec2, vec3, vec4,
} from 'three/tsl';
import type { N } from '../tsl';
import { mossZone, soil, zoned } from './soil';
import { shelter } from './shelter';
import { floorColour, floorRelief } from './floor';
import { crustRelief, cushion, cushionRise, cushions } from './terrain';
import { flora } from '../flora/materials';

/**
 * The ground a land creature stands on: a disc of moss, bark, leaf, stone, damp soil or sand,
 * fixed in the world under the animal. Shot the way a macro photographer shoots a slug or a
 * slime mould: the patch it stands on is sharp, the rest recedes into blur on its own (the depth
 * of field does that, the ground only has to be there).
 *
 * Relief at two scales:
 *  - geometry: cushions, ridges and pebbles a few millimetres high, so the silhouette and the
 *    cast shadows follow them;
 *  - shading: leaflets, grains, crumbs and veins under a millimetre, as a normal worked out
 *    from the same height function at three points (never from screen derivatives, which come
 *    per 2x2 block and draw a grid fixed to the screen at macro range).
 * Under the animal the sky goes missing (shelter.ts): the light the body hides from the ground.
 */

export const SURFACES = ['moss', 'bark', 'leaf', 'stone', 'soil', 'sand'] as const;
/**
 * `crust` (dried, cracked mud) is not in the genome's list: only a garden asks for it by name
 * (flora desert maw), so no animal's surface moves.
 */
export type Surface = (typeof SURFACES)[number] | 'crust';

interface SurfaceLook {
  /** Deep, middle and high colours (display values). */
  colours: [string, string, string];
  roughness: number;
  /** Geometric relief: height in world units and feature size. */
  relief: number;
  scale: number;
  /** Shading detail: depth of the fine relief and its feature size, world units. */
  detail: number;
  grain: number;
}

const LOOKS: Record<Surface, SurfaceLook> = {
  moss: { colours: ['#2a3c14', '#62832e', '#bccd5e'], roughness: 0.85, relief: 0.35, scale: 1.6, detail: 0.05, grain: 0.07 },
  bark: { colours: ['#33241a', '#6e533c', '#a88d70'], roughness: 0.9, relief: 0.28, scale: 1.2, detail: 0.04, grain: 0.12 },
  leaf: { colours: ['#4c5a1c', '#879a3a', '#c8d07a'], roughness: 0.55, relief: 0.08, scale: 3.5, detail: 0.01, grain: 0.3 },
  stone: { colours: ['#4e4b46', '#85827a', '#b8b4aa'], roughness: 0.7, relief: 0.12, scale: 2.4, detail: 0.016, grain: 0.11 },
  soil: { colours: ['#2a1d13', '#56402d', '#8a735a'], roughness: 0.95, relief: 0.2, scale: 1, detail: 0.05, grain: 0.09 },
  sand: { colours: ['#8d7a5c', '#c2ad86', '#e2d6b8'], roughness: 0.9, relief: 0.1, scale: 2.8, detail: 0.012, grain: 0.035 },
  crust: { colours: ['#3a2c26', '#94694b', '#c99d78'], roughness: 0.95, relief: 0.012, scale: 0.5, detail: 0.03, grain: 0.12 },
};

/** Small deterministic value noise for the geometry (CPU), smooth and tileless enough at this scale. */
function hash2(x: number, y: number, k: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(k, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 100000) / 100000;
}
function vnoise(x: number, y: number, k: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, k), b = hash2(xi + 1, yi, k), c = hash2(xi, yi + 1, k), d = hash2(xi + 1, yi + 1, k);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function fbm(x: number, y: number, k: number): number {
  let sum = 0, amp = 0.5, f = 1;
  for (let o = 0; o < 4; o++) { sum += amp * vnoise(x * f, y * f, k + o * 17); amp *= 0.5; f *= 2.03; }
  return sum;
}

/** Height of the geometry at (x, z), world units. */
function reliefAt(surface: Surface, x: number, z: number, key: number): number {
  const L = LOOKS[surface], s = 1 / L.scale;
  switch (surface) {
    case 'moss': {
      // Cushions with a soft crown, and creases between them.
      const n = fbm(x * s, z * s, key);
      return L.relief * (Math.pow(Math.max(n - 0.25, 0) / 0.75, 0.7) + 0.15 * fbm(x * s * 4, z * s * 4, key + 5));
    }
    case 'bark': {
      // Long ridges and furrows along x, broken every so often.
      const n = fbm(x * s * 0.25, z * s * 2.2, key);
      return L.relief * Math.pow(Math.abs(Math.sin(z * s * 2.4 + 3 * n)), 0.6) * (0.6 + 0.4 * n);
    }
    case 'leaf': {
      const n = fbm(x * s, z * s, key);
      return L.relief * (n + 0.3 * Math.cos(z * 0.5));
    }
    case 'crust':
      // The desert floor's own shape, shared with what lies on it (terrain.ts).
      return crustRelief(x, z);
    default:
      return L.relief * fbm(x * s, z * s, key);
  }
}

export interface Ground {
  mesh: Mesh;
  surface: Surface;
  dispose(): void;
}

/**
 * A disc of `radius` world units (a square grid, its far corners lost in blur and haze). The
 * patch under the subject is the densest part of the grid: rows are spaced closer near the
 * middle.
 */
export function buildGround(surface: Surface, radius: number, key: number, reliefScale = 1, detailScale = 1): Ground {
  const L = { ...LOOKS[surface], detail: LOOKS[surface].detail * detailScale };
  // The desert floor carries clods a few hundredths across: a finer grid, packed harder to the middle.
  const rows = surface === 'crust' ? 360 : 220;
  const warp = surface === 'crust' ? 2 : 1.6;
  const geometry = new PlaneGeometry(2 * radius, 2 * radius, rows, rows);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  // The litter of a wood lies on moss, soil, bark and leaf; the cushions grow where the carpet put them.
  const wood = surface === 'moss' || surface === 'soil' || surface === 'bark' || surface === 'leaf';
  const grown = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    // Pull the grid towards the middle (x |x|^0.6 style warp keeps the edge where it was).
    const u = pos.getX(i) / radius, v = pos.getZ(i) / radius;
    const wu = Math.sign(u) * Math.pow(Math.abs(u), warp), wv = Math.sign(v) * Math.pow(Math.abs(v), warp);
    const x = wu * radius, z = wv * radius;
    // A subject that brings its own ground cover (flora's moss carpet) asks for a flatter bed.
    let y = reliefAt(surface, x, z, key) * reliefScale;
    if (cushions.on && surface !== 'crust') {
      const cx = x + cushions.x, cz = z + cushions.z;
      grown[i] = cushion(cx, cz);
      y = cushionRise(cx, cz);
    }
    pos.setXYZ(i, x, y, z);
  }
  geometry.setAttribute('grown', new BufferAttribute(grown, 1));
  geometry.computeVertexNormals();

  const material = new MeshPhysicalNodeMaterial();
  // Moss and dry silt are a tangle of tiny facets: no sheet of light at grazing angles. A plain
  // plane kept a full Fresnel sheen there and drew a pale grey band behind the subject.
  if (surface === 'moss' || surface === 'crust' || surface === 'sand') material.specularIntensity = 0.3;
  const [deep, mid, high] = L.colours.map((c) => new Color(c));
  const p = (positionWorld as N).xz;
  // Slow masks of the desert floor, read once here (inside the height function they ran three
  // times a pixel and halved the WebGL fallback's frame rate): where the crust is, where gravel lies.
  const crustMask: N = surface === 'crust'
    ? smoothstep(0.62, 0.72, (mx_fractal_noise_float as N)(vec3(p.mul(0.9), 3.3), 3).mul(0.5).add(0.5)) : float(0);
  const gravelPatch: N = surface === 'crust'
    ? smoothstep(0.45, 0.65, (mx_fractal_noise_float as N)(vec3(p.mul(1.7), 5.9), 2).mul(0.5).add(0.5)) : float(0);
  // Fine relief: one height function, read at three points for its slope.
  const fine = (q: N): N => {
    const g = 1 / L.grain;
    switch (surface) {
      case 'moss': {
        // Seen from above, far off: a pile of fine shoots, tufts within tufts (no round scales,
        // which read as warts), over a slow fractal of cushions.
        const tufts = float(1).sub((mx_worley_noise_float as N)(vec3(q.mul(g * 2.5), 0.37))).mul(0.45);
        const fibre = (mx_fractal_noise_float as N)(vec3(q.mul(g * 6), 2.1), 2).mul(0.3);
        return tufts.add(fibre).add((mx_fractal_noise_float as N)(vec3(q.mul(g * 0.25), 1.3), 3).mul(0.5));
      }
      case 'bark': {
        const n = (mx_fractal_noise_float as N)(vec3(q.x.mul(g * 0.3), q.y.mul(g * 2), 2.1), 3);
        return abs(n).mul(1.2).add((mx_worley_noise_float as N)(vec3(q.mul(g * 3), 0.7)).mul(0.25));
      }
      case 'leaf': {
        // Veins: a midrib along x and side veins leaning forward, as raised lines.
        const side = abs(fract(q.y.mul(g).add(abs(q.x).mul(g * 0.35))).sub(0.5));
        const rib = abs(q.x).mul(g * 3);
        return smoothstep(0.06, 0, side).mul(0.6).add(smoothstep(0.25, 0, rib)).add((mx_fractal_noise_float as N)(vec3(q.mul(g * 4), 3.3), 2).mul(0.15));
      }
      case 'stone':
        return (mx_fractal_noise_float as N)(vec3(q.mul(g), 4.4), 3).add((mx_worley_noise_float as N)(vec3(q.mul(g * 4), 0.1)).mul(0.3));
      case 'soil':
        return float(1).sub((mx_worley_noise_float as N)(vec3(q.mul(g), 5.5))).add((mx_fractal_noise_float as N)(vec3(q.mul(g * 0.3), 5.1), 2).mul(0.6));
      case 'sand':
        return float(1).sub((mx_worley_noise_float as N)(vec3(q.mul(g), 6.6))).mul(0.6).add(sin(q.x.mul(0.9).add(q.y.mul(0.4))).mul(0.4));
      case 'crust': {
        // Dry desert floor: silt and coarse grains everywhere, sand drifted in low waves, and
        // only in patches a thin crust broken into plates (a floor cracked all over read as tiles).
        // (The slow drift is added once, after the slope: at this spacing it tilts nothing.)
        // Grains at two sizes: coarse (cells of about 0.03) and fine grit (about 0.005).
        const grains = float(1).sub((mx_worley_noise_float as N)(vec3(q.mul(g * 4), 8.1))).mul(0.6)
          .add((mx_noise_float as N)(vec3(q.mul(g * 22), 2.7)).abs().mul(0.5));
        const w = (mx_worley_noise_vec2 as N)(q.mul(g));
        const plate = smoothstep(0.02, 0.1, w.y.sub(w.x));
        return grains.add(plate.sub(1).mul(0.6).mul(crustMask));
      }
    }
  };
  // The desert floor carries fine grit (cells of about 0.005): its slope is read over 0.004.
  const e = surface === 'crust' ? 0.004 : L.grain * 0.25;
  const f0 = fine(p), hx = fine(p.add(vec2(e, 0))), hz = fine(p.add(vec2(0, e)));
  const depth = float(L.detail / e);
  // The fine slope tilts the geometry's own normal (clods and hollows keep their light).
  const worldNormal: N = normalize((normalWorldGeometry as N).add(vec3(f0.sub(hx).mul(depth), 0, f0.sub(hz).mul(depth))));
  const h0 = surface === 'crust' ? f0.add((mx_fractal_noise_float as N)(vec3(p.mul(0.35 / L.grain), 8.8), 3).mul(0.5)) : f0;
  const slope: N = wood ? floorRelief(p) : float(0);
  if (wood) {
    const tilted: N = (normalize as N)((normalWorldGeometry as N).add(vec3(slope.x.negate(), 0, slope.y.negate())));
    material.normalNode = (normalize as N)((cameraViewMatrix as N).mul(vec4(tilted, 0)).xyz);
  } else material.normalNode = (normalize as N)((cameraViewMatrix as N).mul(vec4(worldNormal, 0)).xyz);

  // Colour: high places and fine crests lighter, hollows deep; a slow patchiness on top.
  const patch = (mx_fractal_noise_float as N)(vec3(p.mul(0.15), 9.1), 3).mul(0.5).add(0.5);
  // The desert's relief is absolute (terrain.ts, about +-0.02): its crests read against 0.02.
  const reliefSpan = surface === 'crust' ? 0.02 : Math.max(L.relief, 0.01);
  const crest = clamp(h0.mul(0.8).add((positionLocal as N).y.mul(1 / reliefSpan).mul(0.5)), 0, 1);
  let tone: N = clamp(crest.mul(0.75).add(patch.mul(0.35)).sub(0.1), 0, 1);
  // Far moss settles to an even middle tone: seen at a grazing angle its cushions foreshorten into
  // thin horizontal blotches, and the blur drew them out into stripes across the frame.
  // Bare rock: broad weathering first, the grain only a whisper over it, and even in the distance.
  if (surface === 'stone') tone = mix(float(0.42), patch.mul(0.75).add(crest.mul(0.3)).sub(0.08).clamp(0, 1), smoothstep(3.2, 0.8, p.length()).mul(0.75).add(0.25));
  if (surface === 'moss') tone = mix(float(0.45), tone, smoothstep(2.4, 0.9, p.length()));
  const lin = (c: Color) => vec3(c.r, c.g, c.b);
  // Moss and the desert follow the ground cover's look (soil.ts), so the carpet and the bed it
  // fades into are one floor.
  // The bed's moss zone, read once per vertex (the grid is dense where it is seen sharp).
  const bedMoss: N = surface === 'moss' ? zoned(flora.moss as N, undefined, false, mossZone(float(0), true)) : float(0);
  const own = surface === 'moss'
    // The bed between the cushions is humus with old moss on it: where shoots part, dark earth shows.
    ? [(soil.peat as N).mul(1.6), mix((soil.peat as N).mul(2.4), bedMoss.mul(0.5), 0.45), bedMoss.mul(0.85)]
    : surface === 'crust'
      ? [(soil.peat as N).mul(0.8), (soil.dry as N), (soil.tip as N)]
      : surface === 'stone'
        ? [(soil.stoneC as N).mul(0.5), (soil.stoneA as N).mul(0.72), mix(soil.stoneA as N, soil.stoneB as N, 0.6).mul(0.8)]
        : [lin(deep), lin(mid), lin(high)];
  let colour: N = mix(mix(own[0], own[1], smoothstep(0, 0.5, tone)), own[2], smoothstep(0.5, 1, tone));
  // Peat and old moss gather in the rock's hollows.
  if (surface === 'stone') colour = mix(colour, mix((soil.peat as N).mul(1.5), (flora.moss as N).mul(0.35), smoothstep(0.35, 0.6, patch)), smoothstep(0.46, 0.2, crest).mul(smoothstep(0.62, 0.3, patch)).mul(0.8));
  // The dry desert floor.
  if (surface === 'crust') {
    // Plate tops take the warm mid and high tones by patch, the cracks between them go deep.
    // Cracks dark only where the crust is; elsewhere grains, paler where the sand drifted.
    const w = (mx_worley_noise_vec2 as N)(p.mul(1 / L.grain));
    const crusted = crustMask;
    const crack = float(1).sub(smoothstep(0.01, 0.035, w.y.sub(w.x))).mul(crusted);
    const grain = (mx_worley_noise_float as N)(vec3(p.mul(4 / L.grain), 8.1));
    // The silt's tone follows the floor's shape: crowns of the clods and swells bleached paler,
    // hollows and the gaps between clods in their own shade (colour with no relief under it read
    // as paint scattered on a plane).
    const y = (positionLocal as N).y;
    const crown = smoothstep(-0.004, 0.018, y);
    const hollow = smoothstep(0.002, -0.014, y);
    const sand = mix(own[1], own[2], crown.mul(0.75).add(patch.mul(0.25)));
    // Sparse pale quartz grains and dark mineral specks among the silt, few and small.
    // One cell noise for both: each speck pale or dark by a number drawn from its cell.
    const fw = (mx_worley_noise_vec2 as N)(p.mul(10 / L.grain));
    const speck = smoothstep(0.08, 0.03, fw.x);
    const pale = step(0.55, fract(fw.y.sub(fw.x).mul(53.1)));
    const quartz = speck.mul(pale).mul(0.25);
    const dark = speck.mul(float(1).sub(pale)).mul(0.12);
    // Gravel in patches, lying in the hollows (where the wind leaves the heavy grains).
    const gw = (mx_worley_noise_vec2 as N)(p.mul(2.2 / L.grain));
    const lie = gravelPatch.mul(hollow.mul(0.7).add(0.3));
    const pebble = smoothstep(0.3, 0.18, gw.x).mul(lie);
    const pick = fract(gw.x.mul(91.7).add(gw.y.mul(37.3)));
    const stoneTone = mix(mix(soil.stoneA as N, soil.stoneB as N, smoothstep(0.4, 0.45, pick)), soil.stoneC as N, smoothstep(0.75, 0.8, pick));
    const pebbleRim = smoothstep(0.24, 0.32, gw.x).mul(smoothstep(0.4, 0.3, gw.x)).mul(lie).mul(0.3);
    let floor: N = sand.mul(grain.mul(0.35).add(0.8)).mul(float(1).sub(dark)).add(quartz.mul(0.1));
    floor = mix(floor, mix(stoneTone, sand, 0.35).mul(grain.mul(0.3).add(0.8)), pebble.mul(0.6)).mul(float(1).sub(pebbleRim));
    // Cracks are grooves in the relief only (drawn dark lines read as paint); the silt a third less
    // saturated than its tone (warmth comes from the light); the hollows a third darker.
    floor = mix(vec3(floor.dot(vec3(0.3, 0.55, 0.15))), floor, 0.65).mul(float(1).sub(hollow.mul(0.32)));
    colour = mix(floor, own[0].mul(0.6), crack.mul(0.12));
  }
  if (wood) {
    // Moss creeps over the litter where the cushions are full, first in the gaps between the pieces.
    const litter = floorColour(p, (soil.peat as N).mul(2.6).add((soil.litter as N).mul(0.45)));
    const full = attribute('grown', 'float') as N;
    const film = smoothstep(0.12, 0.62, full.sub(slope.z.mul(0.28)));
    const green = zoned(flora.moss as N, undefined, false, mossZone(float(0), true)).mul(slope.z.mul(0.35).add(0.42));
    colour = mix(litter, green, film.mul(0.9));
    const damp = smoothstep(0.5, 0.8, patch.add(soil.wet.mul(0.35)).sub(slope.z.mul(0.25)));
    material.colorNode = colour.mul(float(1).sub(damp.mul(0.35)));
    material.roughnessNode = mix(float(0.92), float(0.38), damp.mul(float(1).sub(film)));
  } else {
    material.colorNode = colour;
    material.roughnessNode = float(L.roughness).sub(crest.mul(0.1));
  }
  // The sky the subject's body hides from the ground.
  material.aoNode = shelter(positionWorld);

  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  // The desert floor's swells and clods shade each other under the low sun.
  mesh.castShadow = surface === 'crust';
  mesh.name = 'ground';
  return {
    mesh,
    surface,
    dispose() { geometry.dispose(); material.dispose(); },
  };
}

/** Height of the relief under (x, z): where a foot or a stalk meets the ground. */
export function groundHeight(surface: Surface, x: number, z: number, key: number): number {
  return reliefAt(surface, x, z, key);
}
