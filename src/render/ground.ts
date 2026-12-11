import { Color, Mesh, MeshStandardNodeMaterial, PlaneGeometry, Vector2 } from 'three/webgpu';
import {
  abs, cameraViewMatrix, clamp, exp, float, fract, mix, mx_fractal_noise_float, mx_worley_noise_float, mx_worley_noise_vec2, normalize, positionWorld,
  sin, smoothstep, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import type { N } from '../tsl';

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
 * Under the animal a soft contact darkening: the light the body hides from the ground.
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
  stone: { colours: ['#4e4b46', '#85827a', '#b8b4aa'], roughness: 0.7, relief: 0.12, scale: 2.4, detail: 0.012, grain: 0.05 },
  soil: { colours: ['#2a1d13', '#56402d', '#8a735a'], roughness: 0.95, relief: 0.2, scale: 1, detail: 0.05, grain: 0.09 },
  sand: { colours: ['#8d7a5c', '#c2ad86', '#e2d6b8'], roughness: 0.9, relief: 0.1, scale: 2.8, detail: 0.012, grain: 0.035 },
  crust: { colours: ['#2e2422', '#a8683f', '#d9a06a'], roughness: 0.95, relief: 0.012, scale: 0.5, detail: 0.03, grain: 0.12 },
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
    default:
      return L.relief * fbm(x * s, z * s, key);
  }
}

export interface Ground {
  mesh: Mesh;
  surface: Surface;
  /** Where the animal touches the ground (world x, z) and how wide its footprint is. */
  setContact(x: number, z: number, radius: number): void;
  dispose(): void;
}

const contact = { at: uniform(new Vector2()), radius: uniform(1) };

/**
 * A disc of `radius` world units (a square grid, its far corners lost in blur and haze). The
 * patch under the subject is the densest part of the grid: rows are spaced closer near the
 * middle.
 */
export function buildGround(surface: Surface, radius: number, key: number, reliefScale = 1, detailScale = 1): Ground {
  const L = { ...LOOKS[surface], detail: LOOKS[surface].detail * detailScale };
  const rows = 220;
  const geometry = new PlaneGeometry(2 * radius, 2 * radius, rows, rows);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    // Pull the grid towards the middle (x |x|^0.6 style warp keeps the edge where it was).
    const u = pos.getX(i) / radius, v = pos.getZ(i) / radius;
    const wu = Math.sign(u) * Math.pow(Math.abs(u), 1.6), wv = Math.sign(v) * Math.pow(Math.abs(v), 1.6);
    const x = wu * radius, z = wv * radius;
    // A subject that brings its own ground cover (flora's moss carpet) asks for a flatter bed.
    pos.setXYZ(i, x, reliefAt(surface, x, z, key) * reliefScale, z);
  }
  geometry.computeVertexNormals();

  const material = new MeshStandardNodeMaterial();
  const [deep, mid, high] = L.colours.map((c) => new Color(c));
  const p = (positionWorld as N).xz;
  // Fine relief: one height function, read at three points for its slope.
  const fine = (q: N): N => {
    const g = 1 / L.grain;
    switch (surface) {
      case 'moss': {
        // Leaflets: worley cells, each a rounded scale, over a slow fractal.
        const w = (mx_worley_noise_float as N)(vec3(q.mul(g), 0.37));
        return float(1).sub(w).mul(0.7).add((mx_fractal_noise_float as N)(vec3(q.mul(g * 0.25), 1.3), 3).mul(0.5));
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
        // Plates of dried mud: flat cells, dark cracks where two cells meet, a fine grain on top.
        const w = (mx_worley_noise_vec2 as N)(q.mul(g));
        const plate = smoothstep(0.03, 0.12, w.y.sub(w.x));
        return plate.mul(0.8).add((mx_fractal_noise_float as N)(vec3(q.mul(g * 5), 8.8), 2).mul(0.25));
      }
    }
  };
  const e = L.grain * 0.25;
  const h0 = fine(p), hx = fine(p.add(vec2(e, 0))), hz = fine(p.add(vec2(0, e)));
  const depth = float(L.detail / e);
  const worldNormal = normalize(vec3(h0.sub(hx).mul(depth), 1, h0.sub(hz).mul(depth)));
  material.normalNode = normalize((cameraViewMatrix as N).mul(vec4(worldNormal, 0)).xyz);

  // Colour: high places and fine crests lighter, hollows deep; a slow patchiness on top.
  const patch = (mx_fractal_noise_float as N)(vec3(p.mul(0.15), 9.1), 3).mul(0.5).add(0.5);
  const crest = clamp(h0.mul(0.8).add((positionWorld as N).y.mul(1 / Math.max(L.relief, 0.01)).mul(0.5)), 0, 1);
  const tone = clamp(crest.mul(0.75).add(patch.mul(0.35)).sub(0.1), 0, 1);
  const lin = (c: Color) => vec3(c.r, c.g, c.b);
  let colour: N = mix(mix(lin(deep), lin(mid), smoothstep(0, 0.5, tone)), lin(high), smoothstep(0.5, 1, tone));
  // The light the animal's body keeps off the ground: a soft darkening under its footprint.
  const d2 = p.sub(contact.at).dot(p.sub(contact.at));
  const shade = float(1).sub(exp(d2.div(contact.radius.mul(contact.radius)).negate()).mul(0.55));
  colour = colour.mul(shade);
  // Dried mud: cold charcoal patches over part of it (about a sixth), as burnt or wet ground.
  if (surface === 'crust') {
    // Plate tops take the warm mid and high tones by patch, the cracks between them go deep.
    const w = (mx_worley_noise_vec2 as N)(p.mul(1 / L.grain));
    const plate = smoothstep(0.02, 0.09, w.y.sub(w.x));
    const top = mix(lin(mid), lin(high), patch.mul(0.8).add(h0.mul(0.2)));
    colour = mix(lin(deep), top, plate).mul(shade);
  }
  if (surface === 'crust') colour = mix(colour, vec3(0.044, 0.046, 0.056), smoothstep(0.66, 0.74, (mx_fractal_noise_float as N)(vec3(p.mul(0.6), 2.2), 3).mul(0.5).add(0.5)).mul(0.7));
  material.colorNode = colour;
  material.roughnessNode = float(L.roughness).sub(crest.mul(0.1));
  material.aoNode = shade;

  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'ground';
  return {
    mesh,
    surface,
    setContact(x, z, r) { contact.at.value.set(x, z); contact.radius.value = r; },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}

/** Height of the relief under (x, z): where a foot or a stalk meets the ground. */
export function groundHeight(surface: Surface, x: number, z: number, key: number): number {
  return reliefAt(surface, x, z, key);
}
