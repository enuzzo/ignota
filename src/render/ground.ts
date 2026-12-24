import { BufferAttribute, Mesh, MeshPhysicalNodeMaterial, PlaneGeometry } from 'three/webgpu';
import { abs, attribute, cameraPosition, cameraViewMatrix, dot, float, length, max, mix, mx_fractal_noise_float, normalize, normalWorldGeometry, positionGeometry, positionLocal, positionWorld, smoothstep, step, uv, varying, vec3, vec4 } from 'three/tsl';
import { SLICE, type Slices } from '../slices';
import type { N } from '../tsl';
import { mossZone, soil, zoned } from './soil';
import { retire } from './keep';
import { castSolid } from './solid';
import { planted, shelter, slime, trodden } from './shelter';
import { floorColour, floorRelief, pile, type Floor } from './floor';
import { crustRelief, cushion, cushionRise, cushions, onCarpet } from './terrain';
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
 *  - what lies on it: litter, scree or silt (floor.ts), its colour and slope from one tile, and
 *    the film of low moss that creeps over it where the cushions are full.
 * Under the animal the sky goes missing (shelter.ts): the light the body hides from the ground.
 */

export const SURFACES = ['moss', 'bark', 'leaf', 'stone', 'soil', 'sand'] as const;
/**
 * `crust` (dried, cracked mud) is not in the genome's list: only a garden asks for it by name
 * (flora desert maw), so no animal's surface moves.
 */
export type Surface = (typeof SURFACES)[number] | 'crust';

/** What lies on each surface, and its geometric relief: height in world units and feature size. */
const LOOKS: Record<Surface, { floor: Floor; relief: number; scale: number }> = {
  moss: { floor: 'litter', relief: 0.35, scale: 1.6 },
  bark: { floor: 'litter', relief: 0.28, scale: 1.2 },
  leaf: { floor: 'litter', relief: 0.08, scale: 3.5 },
  stone: { floor: 'scree', relief: 0.12, scale: 2.4 },
  soil: { floor: 'litter', relief: 0.2, scale: 1 },
  sand: { floor: 'silt', relief: 0.1, scale: 2.8 },
  crust: { floor: 'silt', relief: 0.012, scale: 0.5 },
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
 * middle. Its rim on the lens's side slides out until it passes under the lens: a tall window frames a long
 * animal from beyond seven reaches, and showed the air under the edge of the world.
 */
export function* raiseGround(surface: Surface, radius: number, key: number, reliefScale = 1): Slices<Ground> {
  const { floor } = LOOKS[surface];
  // The desert floor carries clods a few hundredths across: a finer grid, packed harder to the middle.
  const rows = surface === 'crust' ? 360 : 220;
  const warp = surface === 'crust' ? 2 : 1.6;
  const geometry = new PlaneGeometry(2 * radius, 2 * radius, rows, rows);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  // The cushions grow where the carpet put them.
  const grown = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    if (i % SLICE === SLICE - 1) yield;
    // Pull the grid towards the middle (x |x|^0.6 style warp keeps the edge where it was).
    const u = pos.getX(i) / radius, v = pos.getZ(i) / radius;
    const wu = Math.sign(u) * Math.pow(Math.abs(u), warp), wv = Math.sign(v) * Math.pow(Math.abs(v), warp);
    const x = wu * radius, z = wv * radius;
    // A subject that brings its own ground cover (flora's moss carpet) asks for a flatter bed.
    const [cx, cz] = onCarpet(x, z);
    let y = (surface === 'crust' ? reliefAt(surface, cx, cz, key) : reliefAt(surface, x, z, key)) * reliefScale;
    if (cushions.on && surface !== 'crust') {
      grown[i] = cushion(cx, cz);
      y = cushionRise(cx, cz);
    }
    pos.setXYZ(i, x, y, z);
  }
  geometry.setAttribute('grown', new BufferAttribute(grown, 1));
  yield;
  geometry.computeVertexNormals();

  const mesh = new Mesh(geometry, (materials[floor] ??= groundMaterial(floor)));
  mesh.receiveShadow = true;
  // The desert floor's swells and clods shade each other under the low sun.
  if (surface === 'crust') castSolid(mesh);
  mesh.name = 'ground';
  return { mesh, surface, dispose() { retire([mesh]); } };
}

/** One material per floor: a place differs by uniforms and relief only. */
const materials: Partial<Record<Floor, MeshPhysicalNodeMaterial>> = {};

function groundMaterial(floor: Floor): MeshPhysicalNodeMaterial {
  const material = new MeshPhysicalNodeMaterial();
  const flat = (positionGeometry as N).xz, eye = (cameraPosition as N).xz, off = length(eye), side = dot(flat, eye).div(max(length(flat).mul(off), 1e-4));
  // Whatever its radius: one material serves every bed of this floor.
  const edge = max(abs(flat.x), abs(flat.y)), sheet = abs((uv() as N).sub(0.5)) as N, rim = step(0.4999, max(sheet.x, sheet.y));
  const slid: N = rim.mul(smoothstep(0, 0.6, side)), out: N = float(1).add(slid.mul(off).div(max(edge, 1e-4)));
  material.positionNode = (vec3 as N)(flat.x.mul(out), (positionLocal as N).y, flat.y.mul(out));
  // A floor is a tangle of tiny facets: no sheet of light at grazing angles. A plain plane kept a
  // full Fresnel sheen there and drew a pale grey band behind the subject.
  material.specularIntensity = floor === 'scree' ? 0.7 : 0.3;
  const p = (positionWorld as N).xz;
  const slope = floorRelief(p, floor), fuzz = pile(p);
  // Moss creeps over the floor where the cushions are full, first in the gaps between the pieces.
  const patch = (mx_fractal_noise_float as N)((vec3 as N)(p.mul(0.35), 9.1), 3).mul(0.5).add(0.5);
  // On the rim that slid out no cushion was grown: it follows the slow patchiness, or the last ones would draw stripes.
  const full: N = mix(attribute('grown', 'float') as N, smoothstep(0.4, 0.66, patch).mul(0.7), smoothstep(0, 0.12, (varying as N)(slid)));
  const film: N = floor === 'silt' ? float(0) : floor === 'scree' ? smoothstep(0.4, 0.8, full.sub(slope.z.mul(0.5))) : smoothstep(0.12, 0.62, full.sub(slope.z.mul(0.28)));
  const lean: N = mix(slope.xy, fuzz.xy.mul(1.3), film.mul(0.75));
  const tilted: N = (normalize as N)((normalWorldGeometry as N).add((vec3 as N)(lean.x.negate(), 0, lean.y.negate())));
  material.normalNode = (normalize as N)((cameraViewMatrix as N).mul((vec4 as N)(tilted, 0)).xyz);

  // Colour: the floor in the place's own tones, with a slow patchiness, damp in the low parts.
  const y = (positionLocal as N).y;
  const tone: N = floor === 'scree' ? mix(soil.stoneA as N, soil.stoneB as N, patch).mul(0.5)
    // Crowns of the clods bleached paler by the sun, hollows in their own shade.
    : floor === 'silt' ? mix(mix((soil.dry as N).mul(0.85), soil.tip as N, smoothstep(-0.004, 0.018, y).mul(0.6).add(patch.mul(0.3))), (soil.peat as N).mul(0.8), smoothstep(0.002, -0.014, y).mul(0.4))
      : (soil.peat as N).mul(2.6).add((soil.litter as N).mul(0.45));
  const green = zoned(flora.moss as N, undefined, false, mossZone(float(0), true)).mul(fuzz.z.mul(0.75).add(0.5).clamp(0.12, 1.3)).mul(0.72);
  const damp = smoothstep(0.5, 0.8, patch.add(soil.wet.mul(0.35)).sub(slope.z.mul(0.25))).mul(floor === 'silt' ? 0 : 1);
  // A faint track where something walked: the crumbs pressed flat and darker; after a slug, a film that shines.
  const trail = trodden(positionWorld).mul(floor === 'silt' ? 0.24 : 0.15), wake = trail.mul(slime).mul(4);
  material.colorNode = mix(floorColour(p, tone, floor), green, film.mul(0.92)).mul(float(1).sub(damp.mul(0.35))).mul(float(1).sub(trail)).mul(planted(positionWorld));
  material.roughnessNode = mix(mix(float(0.92), float(0.5), damp.mul(float(1).sub(film))), float(0.22), wake);
  // The sky the subject's body hides from the ground.
  material.aoNode = shelter(positionWorld);
  return material;
}
