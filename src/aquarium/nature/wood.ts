import { night, colonyLight } from './nocturne';
import { CatmullRomCurve3, DoubleSide, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, cameraPosition, mix, normalWorld, normalize, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import { unitAt } from '../../genome/hash';
import { daylight, grain, tile } from './daylight';
import { Relief, Surface, PI, abs, cos, min, max, noise, sin, step, sqrt, saturate } from './field';

export type Ring = [number, number, number, number];
export type Limb = Ring[];

// A root mass, a long rising line, a broken counter-branch and its
// submerged return. All radii are local to a cross section, not a screen silhouette.
const crown: Limb[] = [
  [
    [-3.61, -2.06, -0.45, 0.39],
    [-3.61, -1.14, -0.45, 0.69],
    [-3.22, -0.83, -0.31, 0.617],
    [-2.98, -0.17, -0.61, 0.48],
    [-2.27, 0.251, -0.71, 0.34],
    [-1.77, 0.31, -0.54, 0.29],
    [-1.226, 0.69, -0.49, 0.233],
    [-0.21, 1.02, -0.45, 0.17],
    [0.136, 1.42, -0.57, 0.112],
    [0.823, 1.69, -0.73, 0.081],
    [1.051, 1.868, -0.78, 0.043],
    [1.54, 2.047, -0.79, 0.007],
  ],
  [
    [-3.29, -0.82, -0.43, 0.394],
    [-3.69, -0.254, -0.236, 0.368],
    [-3.87, 0.211, -0.283, 0.263],
    [-4.34, 0.571, -0.557, 0.21],
    [-4.47, 0.796, -0.621, 0.163],
    [-4.518, 1.535, -0.557, 0.126],
    [-4.41, 1.96, -0.545, 0.074],
    [-4.445, 2.347, -0.54, 0.009],
  ],
  [
    [-3.18, -0.413, -0.44, 0.331],
    [-2.68, 0.31, -0.633, 0.28],
    [-2.66, 0.966, -0.81, 0.203],
    [-2.34, 1.32, -0.902, 0.104],
    [-2.297, 1.706, -1.08, 0.078],
    [-1.962, 2.062, -1.114, 0.018],
  ],
  [
    [-3.512, -1.26, 0.05, 0.44],
    [-2.962, -0.91, 0.102, 0.403],
    [-2.133, -0.762, -0.132, 0.238],
    [-1.61, -0.413, -0.215, 0.204],
    [-1.05, -0.309, -0.125, 0.135],
    [-0.873, -0.124, -0.076, 0.104],
    [-0.476, -0.017, -0.163, 0.049],
    [-0.204, 0.19, -0.301, 0.006],
  ],
  [
    [-3.66, -0.85, -0.38, 0.341],
    [-4.26, -0.725, -0.466, 0.239],
    [-4.812, -0.386, -0.417, 0.148],
    [-5.276, -0.373, -0.708, 0.083],
    [-5.75, -0.027, -0.872, 0.016],
  ],
  [
    [-1.326, 0.643, -0.52, 0.167],
    [-0.881, 1.172, -0.721, 0.095],
    [-0.817, 1.411, -0.73, 0.053],
    [-0.411, 1.861, -0.67, 0.018],
  ],
  [
    [-2.543, 0.216, -0.711, 0.139],
    [-2.262, 0.264, -0.49, 0.183],
    [-1.442, 0.249, -0.319, 0.186],
    [-0.826, 0.553, -0.232, 0.098],
    [-0.391, 0.645, -0.082, 0.061],
    [0.296, 0.984, -0.145, 0.038],
    [0.669, 0.968, -0.092, 0.015],
    [0.872, 1.019, -0.108, 0.006],
  ],
  [
    [-4.369, 0.672, -0.546, 0.113],
    [-4.987, 0.875, -0.573, 0.097],
    [-5.359, 1.307, -0.533, 0.063],
    [-5.511, 1.673, -0.397, 0.012],
  ],
  [
    [-2.616, 0.969, -0.82, 0.102],
    [-2.791, 1.366, -0.777, 0.067],
    [-2.633, 1.948, -0.827, 0.016],
  ],
  [
    [-0.107, 1.152, -0.521, 0.081],
    [0.125, 1.197, -0.514, 0.067],
    [0.671, 1.446, -0.47, 0.047],
    [1.083, 1.457, -0.49, 0.031],
    [1.373, 1.626, -0.51, 0.007],
  ],
  [
    [4.76, -1.84, -0.62, 0.39],
    [4.19, -1.026, -0.52, 0.31],
    [3.857, -0.878, -0.533, 0.226],
    [3.656, -0.474, -0.375, 0.147],
    [3.29, -0.217, -0.552, 0.126],
    [3.085, -0.121, -0.622, 0.071],
    [2.89, 0.023, -0.711, 0.043],
    [2.653, 0.236, -0.913, 0.007],
  ],
  [
    [4.166, -1.21, -0.51, 0.23],
    [3.527, -1.031, -0.349, 0.185],
    [2.997, -0.928, -0.52, 0.137],
    [2.612, -0.917, -0.63, 0.076],
    [2.13, -1.023, -0.708, 0.063],
    [1.72, -0.989, -0.808, 0.009],
  ],
  [
    [4.23, -1.12, -0.62, 0.18],
    [4.657, -0.574, -0.763, 0.14],
    [4.712, -0.276, -0.89, 0.081],
    [5.137, 0.07, -1.116, 0.024],
  ],
];

const feet: Limb[] = [
  [
    [-3.69, -0.874, 0.099, 0.316],
    [-3.199, -1.096, 0.32, 0.297],
    [-3.012, -1.513, 0.828, 0.172],
    [-2.451, -1.692, 1.119, 0.134],
    [-1.781, -1.741, 1.141, 0.096],
    [-1.368, -2.071, 1.298, 0.044],
    [-0.848, -2.301, 1.54, 0.044],
    [-0.529, -2.519, 1.684, 0.006],
  ],
  [
    [-3.172, -1.077, 0.249, 0.331],
    [-2.44, -1.283, 0.48, 0.202],
    [-1.558, -1.266, 0.433, 0.154],
    [-1.243, -1.471, 0.72, 0.115],
    [-0.667, -1.523, 0.631, 0.084],
    [-0.344, -1.907, 0.638, 0.05],
    [0.094, -1.973, 0.841, 0.044],
    [0.454, -2.448, 0.99, 0.004],
  ],
  [
    [-3.581, -0.78, 0.051, 0.29],
    [-3.793, -1.32, 0.694, 0.239],
    [-4.272, -1.399, 0.942, 0.163],
    [-4.501, -1.921, 1.393, 0.134],
    [-4.876, -2.061, 1.793, 0.041],
    [-5.271, -2.504, 2.03, 0.004],
  ],
  [
    [-3.65, -0.891, -0.184, 0.291],
    [-4.35, -0.997, -0.158, 0.206],
    [-4.839, -1.388, 0.446, 0.132],
    [-5.391, -1.63, 0.795, 0.108],
    [-5.984, -2.134, 0.85, 0.028],
  ],
  [
    [4.22, -1.124, -0.31, 0.242],
    [3.907, -1.401, 0.051, 0.194],
    [3.228, -1.61, 0.157, 0.089],
    [2.987, -1.889, 0.29, 0.031],
    [2.53, -2.338, 0.491, 0.006],
  ],
  [
    [4.318, -1.461, 0.119, 0.171],
    [4.481, -1.56, 0.44, 0.132],
    [4.091, -1.741, 0.823, 0.106],
    [3.861, -2.266, 1.04, 0.013],
  ],
  [
    [-1.828, -0.507, -0.251, 0.105],
    [-1.277, -0.619, 0.049, 0.091],
    [-0.921, -0.817, 0.134, 0.048],
    [-0.338, -0.834, 0.174, 0.007],
  ],
  [
    [-1.449, -1.292, 0.483, 0.062],
    [-1.091, -1.372, 0.121, 0.049],
    [-0.421, -1.436, 0.048, 0.033],
    [-0.15, -1.822, 0.064, 0.005],
  ],
];

// Bending vessels follow a knot, then straighten into the grain again.
// Bake the torn dark fibres, weathering and cut channels once. Both long
// and fine samples share the same periodic material and mip chain.
function xylem() {
  const n = 512;
  const knots = Array.from({ length: 8 }, (_, i) => {
    const r = (field: number) => unitAt(13817, i, field);
    return { x: r(0) * n, y: r(1) * n, rx: 5 + 12 * r(2), ry: 12 + 28 * r(3), twist: r(4) - 0.5 };
  });
  return tile(n, (x, y, i, data) => {
    let warp = 16 * noise(x / 128, y / 128, 3) + 4 * noise(x / 32, y / 64, 7);
    let knot = 0;
    for (const o of knots) {
      const v = ((y - o.y + n * 1.5) % n) - n * 0.5;
      if (abs(v) > o.ry * 2.73) continue;
      const u = ((x - o.x + n * 1.5) % n) - n * 0.5 + o.twist * v;
      const q = (u / o.rx) ** 2 + (v / o.ry) ** 2;
      if (q > 7.4) continue;
      warp -= u * Math.exp(-q * 0.71);
      knot += Math.exp(-q * 0.76) * (0.48 + 0.39 * cos(sqrt(q) * 24) + 0.42 * step(0.64, 0.26, q));
    }
    const w = x + warp;
    const coarse = noise(w / 16, y / 64, 7);
    const fibre = noise(w / 4 + coarse, y / 32, 15);
    const split = noise(w * 0.75 + fibre * 0.73, y / 16, 31);
    const flake = noise(w / 4, y / 4, 127);
    const tooth = noise(w / 2, y / 8, 63);
    const cut = step(0.41, 0.9, fibre * 0.54 + split * 0.66 + coarse * 0.23 + flake * 0.12);
    const dot = unitAt(28261, i >> 2);
    const dust = noise(w / 16, y / 16, 31);
    const relief = 0.48 + 0.24 * coarse + 0.19 * fibre + 0.15 * split + 0.139 * tooth + 0.076 * flake + 0.085 * (dot - 0.5);
    data[i] = 255 * saturate(relief - knot * 0.63);
    data[i + 1] = 255 * saturate(cut + knot * 0.78);
    data[i + 2] = 255 * saturate(0.46 + 0.296 * dust + 0.37 * tooth + 0.22 * flake + 0.29 * (dot - 0.5));
    data[i + 3] = 255 * saturate(0.46 + 0.82 * (noise((w + 0.8) / 2, y / 8, 63) - noise((w - 0.8) / 2, y / 8, 63)));
  });
}
let bark: N;

/**
 * A limb that starts inside a thicker one leaves it as branches and roots do: it already runs along inside, comes out
 * at the flank and is widest there. Drawn from its first point alone it would only lean on the other, cut off.
 */
function rooted(limb: Limb, stems: Limb[]): Limb {
  const [first, next] = limb, p = new Vector3(first[0], first[1], first[2]), q = new Vector3(), along = new Vector3();
  let best: { stem: Limb; k: number; f: number; thick: number; depth: number } | undefined;
  for (const stem of stems) for (let k = 0; k + 1 < stem.length; k++) {
    const a = stem[k], b = stem[k + 1];
    along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const f = saturate(q.set(p.x - a[0], p.y - a[1], p.z - a[2]).dot(along) / along.lengthSq()), thick = a[3] + (b[3] - a[3]) * f, depth = q.addScaledVector(along, -f).length() / thick;
    if (depth < 1.05 && thick > 0.9 * first[3] && (!best || depth < best.depth)) best = { stem, k, f, thick, depth };
  }
  if (!best) return limb;
  const { stem, k, thick } = best, out = new Vector3(next[0] - first[0], next[1] - first[1], next[2] - first[2]).normalize();
  const back = out.dot(along.set(stem[k + 1][0] - stem[k][0], stem[k + 1][1] - stem[k][1], stem[k + 1][2] - stem[k][2])) > 0 ? -1 : 1;
  /** A ring inside the stem, `far` back along it from where the limb leaves. Its outer edge comes to `edge` of the way to the skin. */
  const inner = (far: number, edge: number, share: number): Ring => {
    let i = k, f = best!.f;
    for (let left = far; left > 0; ) {
      const whole = Math.hypot(stem[i + 1][0] - stem[i][0], stem[i + 1][1] - stem[i][1], stem[i + 1][2] - stem[i][2]), room = whole * (back > 0 ? 1 - f : f);
      if (room >= left || (back > 0 ? i + 2 >= stem.length : i === 0)) { f = saturate(f + (back * min(room, left)) / whole); break; }
      (left -= room), (i += back), (f = back > 0 ? 0 : 1);
    }
    const s = stem[i], e = stem[i + 1], at = (n: number) => s[n] + (e[n] - s[n]) * f, girth = at(3), r = min(share * girth, first[3]), side = edge * girth - r;
    along.set(e[0] - s[0], e[1] - s[1], e[2] - s[2]).normalize();
    q.copy(out).addScaledVector(along, -out.dot(along)).normalize();
    return [at(0) + side * q.x, at(1) + side * q.y, at(2) + side * q.z, r];
  };
  // First under the skin, then a low ridge on it, then the limb itself: it swells out of the stem and has no beginning.
  const gap = (u: Ring, v: Ring) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]), start: Limb = [];
  for (const [far, edge, share] of [[1.7, 0.6, 0.26], [0.85, 0.84, 0.36]]) {
    const ring = inner(far * thick, edge, share);
    if (gap(ring, first) > 0.3 * thick && (!start.length || gap(ring, start[start.length - 1]) > 0.3 * thick)) start.push(ring);
  }
  return [...start, [first[0], first[1], first[2], first[3] * 1.15], [next[0], next[1], next[2], next[3] * 1.06], ...limb.slice(2)];
}

/** `bark` cuts long fissures into living trunks, 0 to 1, and lets their colour run with the grain.
 * `own` replaces the limbs. `twigs` is how readily they fork, `shadow` keeps hanging wood out of the height map. */
export function driftwood(relief: Relief, own?: { limbs: Limb[]; roots?: Limb[]; twigs?: number; hanging?: boolean; tone?: [number, number, number]; key?: number; bark?: number }) {
  const surface = new Surface();
  const upper = own ? own.limbs.map((l, i) => rooted(l, own.limbs.slice(0, i))) : crown, lower = own ? (own.roots ?? []).map((l) => rooted(l, own.limbs)) : feet, lush = own?.twigs ?? 1, wood0 = own?.key ?? 617, rind0 = own?.bark ?? 0;
  const tau = 2 * PI;
  function limb(rings: Limb, id: number, twig = false) {
    const r = (k: number) => unitAt(wood0, id, k);
    const points = rings.map(([x, y, z]) => new Vector3(x, y, z));
    const curve = new CatmullRomCurve3(points, false, 'centripetal');
    const length = curve.getLength();
    const steps = max(9, Math.round(length * (twig ? 22 : 38)));
    // As it was drawn, before it was rooted in its trunk: the part inside asks for no finer mesh.
    const drawn = own && !twig ? own.limbs[id] ?? own.roots![id - upper.length] : rings, inside = rings.length - drawn.length;
    const girth = max(...drawn.map((r) => r[3])), sides = twig ? 7 : rind0 && girth > 0.1 ? Math.round(min(96, 26 + girth * 130)) : drawn[0][3] > 0.22 ? 37 : 22;
    const turns = twig ? 1 : rind0 ? max(1, Math.round(girth * 5.2)) : drawn[0][3] > 0.25 ? 2 : 1;
    const kept = Array.from({ length: steps + 1 }, (_, j) => j).filter((j) => j % 3 === 0 || j === steps || curve.getUtoTmapping(j / steps, 0) * (rings.length - 1) >= inside);
    const frame = curve.computeFrenetFrames(steps, false);
    const phase = r(0) * 31;
    const b = new Vector3();
    // Dead limbs end where they broke, unless they were drawn to a point.
    const broke = 0.019 + 0.049 * r(51), tear = twig || id >= upper.length ? 0.004 : own ? min(broke, 0.006 + 0.9 * rings[rings.length - 1][3]) : broke;
    const shut = own ? min(0.083, (0.7 * rings[0][3]) / length) : 0.083;
    let radius = 0;
    const axis = new Vector3(),
      lateral = new Vector3();
    surface.grid(sides, kept.length - 1, (s, row) => {
      const j = kept[Math.round(row * (kept.length - 1))], t = j / steps;
      if (s === 0) {
        const station = curve.getUtoTmapping(t, 0) * (rings.length - 1);
        const start = min(rings.length - 2, Math.floor(station));
        const fraction = station - start;
        radius = rings[start][3] * (1 - fraction) + rings[start + 1][3] * fraction;
        radius = max(tear * (1 + 0.27 * noise(phase, t * 19)), radius);
        curve.getPointAt(t, b);
        const ripple = noise(t * length * (rind0 ? 1.5 : 6), phase) * min(0.014, radius * 0.25);
        b.addScaledVector(frame.normals[j], ripple);
        b.addScaledVector(frame.binormals[j], min(0.024, radius * 0.29) * noise(phase, t * length * (rind0 ? 2 : 8)));
      }
      // Living trunks grow straight: only dead wood shows its twist.
      const calm = twig ? 1 : 1 - 0.85 * rind0;
      const a = s * tau + calm * (1.7 * t + 0.74 * sin(phase + t * 5));
      const x = cos(a),
        y = sin(a);
      const strand = 0.087 * sin(3 * a + calm * t * 8.2) + 0.062 * cos(6 * a - calm * t * 6) + 0.037 * sin(11 * a + phase + calm * t * 11);
      const cleavage = abs(sin(2.5 * a + calm * cos(phase + t * 7))) ** 0.46;
      const warp = noise(phase + 3 * x + t, 3 * y + length * t * (rind0 ? 0.9 : 3.6));
      const broken = step(0.89, 1, t) * noise(phase + x * 6, y * 6);
      const torn = step(0.51, 0.937, noise(x * 4 + phase + t * 1.3, y * 4 + t * length * 0.89));
      const open = 0.057 * noise(13 * x + phase, 11 * y + t * length * (rind0 ? 1.6 : 8)) - 0.187 * torn * calm;
      const flake = step(0.932, 1, t) * step(0.6, 0.91, noise(3.41 * x + phase, 4.26 * y + t * 1.37));
      // Plates of bark, long with the trunk, part along narrow cracks.
      const run = t * length, plate = rind0 && !twig ? min(1, abs(noise(phase + x * radius * 9, y * radius * 9 + run * 0.55) + 0.35 * noise(phase + x * radius * 21, y * radius * 21 + run * 1.3)) * 4.2) ** 0.7 : 0.72;
      const size = rind0 * 0.075 * min(1, radius * 6) * (plate - 0.72) +
        radius *
        (1 + strand * 1.16 + 0.135 * warp + 0.55 * (cleavage - 0.82) + open) *
        (1 - step(0.981, 1, t)) *
        (0.015 + 0.985 * step(0, twig ? 0.133 : shut, t));
      axis
        .copy(frame.normals[j])
        .multiplyScalar(x)
        .addScaledVector(frame.binormals[j], y * 0.87);
      lateral
        .copy(b)
        .addScaledVector(axis, size)
        .addScaledVector(frame.tangents[j], broken * (0.024 + tear * 1.69) - flake * (0.035 + tear * 0.87));
      surface.position.push(lateral.x, lateral.y, lateral.z);
      surface.traits.push(
        s * turns + phase,
        t * length * 0.862 + 0.12 * id,
        max(0.21, 0.63 + strand + cleavage * 0.38 + warp * 0.136 - 0.36 * torn * calm) * (1 + rind0 * 0.62 * (plate - 0.72)),
        1
      );
    });
    // Short broken twigs fork away from the main grain. Fewer at the
    // base, where epiphytes attach to the oldest, thickest wood.
    if (twig || length < 1.36 || !lush) return;
    const branches = Math.ceil(length * 0.84 * lush);
    for (let i = 0; i < branches; i++) {
      const K = (k: number) => r(10 + i * 9 + k);
      const t = 0.21 + ((i + K(0) * 0.81) * 0.713) / branches;
      const a = curve.getPointAt(t),
        tip = curve.getTangentAt(t);
      const f = curve.getUtoTmapping(t, 0) * (rings.length - 1),
        k = Math.floor(f);
      const size = min(0.096, (rings[k][3] * (1 - f + k) + rings[k + 1][3] * (f - k)) * (0.26 + 0.14 * K(3)));
      if (size < 0.019 || (id < upper.length && K(7) < 0.34)) continue;
      const reach = (0.39 + 0.91 * K(1)) * min(1, sqrt(size * 14));
      const down = id >= upper.length;
      const side = K(2) < 0.57 ? 1 : -1;
      const dir = new Vector3(-tip.y * side, tip.x * side, K(4) - 0.5).normalize();
      const fork: Limb = [];
      for (let j = 0; j <= 5; j++) {
        const u = j * 0.2;
        const pos = a
          .clone()
          .addScaledVector(tip, u * reach * 0.69)
          .addScaledVector(dir, (u * 0.58 + sin(3.9 * u) * 0.166 + (noise(i + id, u * 4) - noise(i + id, 0)) * 0.084) * reach);
        pos.y += (down ? -0.51 : 0.24) * u * u * reach;
        if (abs(pos.x) > 5.92 || pos.y > 2.58 || pos.y < -2.53 || pos.z > 1.93) break;
        fork.push([pos.x, pos.y, pos.z, size * (1 - 0.93 * u)]);
      }
      if (fork.length > 2) limb(fork, 144 + id * 13 + i, true);
    }
  }
  [...upper, ...lower].forEach((branch, i) => limb(branch, i));
  const geo = surface.geometry();
  if (!own?.hanging) relief.raster(geo);
  relief.bake(geo);
  const attr: N = attribute('traits', 'vec4');
  const wood = (bark ??= xylem());
  const barkUV = attr.xy;
  const coarse = wood.sample(barkUV);
  const uv = vec2(barkUV.x.mul(3).add(coarse.r.sub(0.5).mul(0.012)), barkUV.y.mul(2.371));
  const inner = wood.sample(uv);
  const p: N = positionWorld;
  const stains = grain(rind0 ? vec2(barkUV.x.mul(1.9), barkUV.y.mul(0.24)) : p.xy.add(p.zx.mul(0.67)).mul(1.416));
  const speck = grain(p.xy.add(p.zx.mul(0.43)).mul(7.83));
  // The grain at a hand's distance: threads of dead fibre, and the cracks between them.
  const thread = wood.sample(vec2(barkUV.x.mul(8.7).add(coarse.r.mul(0.03)).add(0.37), barkUV.y.mul(4.6)));
  const round: N = normalize((normalWorld as N).cross(vec3(0.17, 1, 0.12)).add(vec3(0.001, 0, 0)));
  const ridge = coarse.a.sub(0.5).mul(1.1).add(inner.a.sub(0.5).mul(1.15)).add(thread.a.sub(0.5).mul(0.95));
  const n: N = normalize((normalWorld as N).add(round.mul(ridge)).add(speck.ba.sub(0.5).dot(vec2(1, 1)).mul(vec3(0, 0.3, 0))));
  const worn = smoothstep(0.24, 0.66, thread.r.mul(0.55).add(inner.r.mul(0.45))).mul(0.78).add(0.42).mul(thread.g.mul(-0.45).add(1));
  const facing: N = normalize((cameraPosition as N).sub(p));
  const key = vec3(-0.36, 0.804, 0.473);
  const sky = n.dot(key).mul(0.91).add(0.09).max(0);
  const warp = coarse.r.mul(0.72).add(inner.r.mul(0.36)).add(stains.r.sub(0.5).mul(0.32));
  const burn = coarse.g.mul(0.91).add(inner.g.mul(0.68)).min(1);
  const split = warp.sub(burn.mul(0.32)).add(speck.r.sub(0.5).mul(0.53));
  const heart = mix(vec3(0.037, 0.013, 0.005), vec3(0.249, 0.119, 0.043), smoothstep(0.21, 0.918, split));
  const exposed = smoothstep(0.13, 0.86, n.y.add(stains.g.sub(0.56)).add(inner.b.sub(0.5).mul(0.21)));
  const rind = mix(heart, vec3(0.319, 0.221, 0.133), exposed.mul(0.46).mul(coarse.b.add(0.48)));
  const bloom = smoothstep(0.36, 0.91, stains.g.mul(0.63).add(stains.r.mul(0.36)).add(n.y.mul(0.16)).add(coarse.b.mul(0.13)));
  const rot = mix(rind, vec3(0.089, 0.108, 0.034), bloom.mul(0.58));
  const fibre = split.mul(0.92).add(0.554).max(0.076).pow(1.63).mul(burn.mul(-0.68).add(1));
  const half: N = normalize(facing.add(key));
  const glint = n.dot(half).max(0).pow(38).mul(0.039).mul(inner.b).mul(coarse.b.add(0.35));
  const plain = rot.mul(fibre).mul(worn).mul(attr.z.pow(1.74)).add(glint);
  const base = own?.tone ? plain.mul(vec3(...own.tone)) : plain;
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  // At night the bark keeps a violet cast that sets it apart from water and leaves.
  const lit = night ? base.mul(1.25).add(vec3(0.05, 0.03, 0.075).mul(split.mul(0.8).add(0.35).max(0.1)).mul(attr.z)) : base;
  mat.colorNode = daylight(lit, attr.w.mul(0.43).add(0.62), sky, 0.51);
  if (night) {
    const sap = smoothstep(.67,.92,warp).mul(smoothstep(.42,.76,stains.r)).mul(attr.z);
    mat.colorNode = (mat.colorNode as N).add(colonyLight(sap, vec3(.09,1.25,.89)));
  }
  const mesh = new Mesh(geo, mat);
  mesh.name = 'Branch wood';
  return mesh;
}
