import {
  type BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicNodeMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cameraPosition, float, mix, normalWorld, positionWorld, reflect, smoothstep, vec2, vec3 } from 'three/tsl';
import { inlet, level, outlet, rim, studio } from './interface';
import { grain } from './nature/daylight';
import { lamp, shimmer } from './light';
import { pool } from './lamp';
import type { N } from '../tsl';

type XYZ = [number, number, number];
const half = Math.PI * 0.5;
const p: N = positionWorld,
  n: N = normalWorld;
const ray: N = p.sub(cameraPosition).normalize();
const reflection = reflect(ray, n);
const cosine = n.dot(ray).abs().min(1);
const edge = cosine.oneMinus().pow2();
const wet = smoothstep(level - 0.01, level + 0.01, p.y).oneMinus();
const caustic = shimmer(p);
const sheetLight = vec3(0.98, 0.998, 1.018);
const tint = mix(vec3(1), vec3(0.69, 0.82, 0.763).mul(caustic.mul(0.61).add(0.751)), wet);

function steel(pale: boolean) {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  const brush = grain(vec2(p.x.mul(0.39).add(p.z.mul(0.59)), p.y.mul(13.7)));
  const satin = brush.r.mul(0.188).add(0.895);
  const image = studio(reflection, p, 0.125);
  const soft = reflection.x.add(p.x.mul(0.18)).sub(0.716).mul(6.7).pow2().negate().exp();
  const groove = reflection.y.mul(6.4).add(p.y.mul(1.21)).sub(2.16).pow2().negate().exp().mul(0.49).add(0.51);
  const bevel = n.y.abs().mul(0.35).add(0.78);
  const silver = sheetLight.mul(soft.mul(0.264).add(edge.mul(0.366)).add(n.y.mul(0.071)).add(0.105)).mul(lamp);
  // The flat front of the skimmer. Brushing runs down the sheet and draws the lamp
  // into upright streaks, the metal darkens away from the bars, and film dulls its foot.
  const across = p.x.sub(inlet[0]).div(0.215);
  const panel = n.z.max(0).pow(4).mul(smoothstep(1.02, 1.12, across.abs()).oneMinus());
  const hair = grain(vec2(p.x.mul(3.1), p.y.mul(0.09))).r.mul(1.1).add(0.45);
  const streak = across.add(0.34).mul(2.5).pow2().negate().exp().mul(1.05).add(across.sub(0.72).mul(6).pow2().negate().exp().mul(0.5));
  // Before a bright pane the sheet also mirrors the lit bed and front glass.
  const fall = pool(p).pow(1.3).mul(0.6).mul(smoothstep(1.3, 2.5, p.y).mul(0.62).add(0.38));
  const stain = smoothstep(0.5, 0.72, grain(p.xy.mul(vec2(0.9, 0.55))).r).mul(smoothstep(2.3, 1.5, p.y)).mul(0.4);
  const brushed = mix(vec3(1), vec3(0.72, 0.78, 0.62), stain).mul(streak.add(0.3)).mul(hair).mul(fall).mul(stain.oneMinus()).mul(pale ? 2.7 : 1.7);
  material.colorNode = image.mul(1.028).add(silver).mul(groove).mul(satin).mul(tint).mul(bevel).mul(mix(vec3(1), brushed, panel));
  return material;
}

function resin() {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  const sky = n.y.mul(0.011).add(0.018);
  material.colorNode = vec3(0.647, 0.767, 0.716)
    .mul(sky)
    .mul(lamp)
    .add(studio(reflection).mul(edge.mul(0.137).add(0.019)))
    .mul(tint);
  return material;
}

function blownGlass(hose: boolean) {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false });
  material.forceSinglePass = true;
  const light = studio(reflection, p, 0.041);
  const peak = smoothstep(0.061, 0.196, cosine).oneMinus();
  const stripe = cosine.sub(0.476).mul(22).pow2().negate().exp();
  const silhouette = cosine.sub(0.259).mul(19).pow2().negate().exp();
  const silver = sheetLight.mul(stripe.mul(0.456).add(peak.mul(0.779))).mul(lamp);
  const teal = vec3(0.042, 0.165, 0.148).mul(lamp);
  const wetGlass = light.mul(0.81).add(silver).add(teal.mul(0.29)).mul(silhouette.mul(-0.899).add(1));
  const glass = mix(wetGlass, teal.mul(0.276).add(light.mul(0.48)).add(silver.mul(0.147)), float(hose ? 1 : 0));
  material.colorNode = glass.mul(tint);
  material.opacityNode = cosine
    .oneMinus()
    .pow(4)
    .mul(0.67)
    .add(stripe.mul(0.35))
    .add(silhouette.mul(0.54))
    .add(hose ? 0.43 : 0.163)
    .mul(wet.mul(hose ? 0 : -0.28).add(1))
    .clamp(0.025, 0.936);
  return material;
}

class Parts {
  private surfaces: BufferGeometry[] = [];
  add(g: BufferGeometry, x: number, y: number, z: number) {
    g.translate(x, y, z);
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    this.surfaces.push(geo);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, r = 0.005) {
    this.add(new RoundedBoxGeometry(w, h, d, 2, r), x, y, z);
  }
  disc(x: number, y: number, z: number, r: number, d: number, axis: 'x' | 'y' | 'z' = 'z') {
    const g = new CylinderGeometry(r, r, d, 32);
    if (axis === 'z') g.rotateX(half);
    if (axis === 'x') g.rotateZ(half);
    this.add(g, x, y, z);
  }
  ring(x: number, y: number, z: number, r: number, w: number, horizontal = false) {
    const g = new TorusGeometry(r, w, 9, 48);
    if (horizontal) g.rotateX(half);
    this.add(g, x, y, z);
  }
  tube(r: number, points: XYZ[], segments = 52) {
    const path = new CatmullRomCurve3(points.map((v) => new Vector3(...v)));
    this.add(new TubeGeometry(path, segments, r, 20), 0, 0, 0);
  }
  make(name: string, material: MeshBasicNodeMaterial) {
    const mesh = new Mesh(mergeGeometries(this.surfaces), material);
    mesh.name = name;
    if (material.transparent) mesh.renderOrder = 11;
    return mesh;
  }
}

function extractor(metal: Parts, black: Parts) {
  const [x, z] = inlet;
  // Bent sheet, open central float chamber, a removable inlet guard
  // and a short pump return just clear of the planting.
  metal.box(x, 2.006, z, 0.43, 0.957, 0.43, 0.029);
  metal.box(x, 2.82, z, 0.43, 0.096, 0.43, 0.019);
  metal.box(x, 2.629, z - 0.172, 0.395, 0.324, 0.08, 0.01);
  black.box(x, 2.634, z, 0.384, 0.307, 0.362, 0.022);
  black.box(x, 1.513, z, 0.419, 0.032, 0.417, 0.018);
  metal.box(x, 1.475, z, 0.397, 0.05, 0.4, 0.021);
  for (const sign of [-1, 1]) {
    metal.box(x + 0.207 * sign, 2.628, z, 0.017, 0.306, 0.433, 0.008);
    metal.box(x + 0.171 * sign, 2.628, z + 0.204, 0.057, 0.31, 0.021, 0.007);
  }
  metal.box(x, 2.556, z + 0.204, 0.336, 0.154, 0.022, 0.007);
  for (let i = -6; i <= 6; i++) metal.box(x + i * 0.0227, 2.701, z + 0.204, 0.0063, 0.145, 0.012, 0.0024);
  // The intake overflows just underneath the lip of the moving water.
  metal.box(x, 2.644, z + 0.204, 0.303, 0.018, 0.029, 0.006);
  metal.box(x, 2.774, z + 0.204, 0.33, 0.018, 0.032);
  black.ring(x, 2.87, z, 0.152, 0.009, true);
  black.disc(x, 2.868, z, 0.151, 0.014, 'y');
  metal.disc(x, 2.879, z, 0.134, 0.015, 'y');
  metal.ring(x, 2.886, z, 0.132, 0.004, true);
  black.disc(x, 2.886, z, 0.043, 0.009, 'y');
  metal.disc(x, 2.894, z, 0.033, 0.013, 'y');
  black.ring(x, 1.719, z + 0.212, 0.092, 0.0116);
  metal.ring(x, 1.719, z + 0.24, 0.074, 0.013);
  black.disc(x, 1.719, z + 0.227, 0.079, 0.037);
  metal.ring(x, 1.719, z + 0.249, 0.052, 0.0049);
  // Clamp with a rubber shim and a knurled thumb screw.
  metal.box(x, 2.754, -2.427, 0.189, 0.487, 0.081, 0.013);
  black.box(x, 2.81, -2.483, 0.142, 0.274, 0.028);
  metal.box(x, rim + 0.022, -2.558, 0.193, 0.043, 0.33, 0.015);
  metal.box(x, 2.849, -2.701, 0.193, 0.287, 0.044, 0.012);
  black.box(x, 2.814, -2.633, 0.121, 0.124, 0.024);
  metal.disc(x, 2.813, -2.723, 0.032, 0.184);
  black.disc(x, 2.813, -2.827, 0.079, 0.068);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    black.disc(x + 0.077 * Math.cos(a), 2.813 + 0.077 * Math.sin(a), -2.827, 0.0061, 0.059);
  }
  black.tube(
    0.017,
    [
      [x - 0.143, 2.293, z - 0.19],
      [x - 0.141, 2.619, -2.424],
      [x - 0.146, 2.935, -2.449],
      [x - 0.148, 3.041, -2.57],
      [x - 0.146, 2.937, -2.712],
      [x - 0.116, 2.129, -2.773],
      [x - 0.273, 0.343, -2.819],
      [x - 0.301, -1.823, -2.754],
      [x - 0.348, -2.65, -2.72],
      [x - 0.341, -2.849, -2.625],
    ],
    92
  );
}

function circulation(glass: Parts, hose: Parts, metal: Parts, black: Parts) {
  const [x, z] = outlet;
  for (const supply of [true, false]) {
    const axis = supply ? x : x - 0.51;
    const r = supply ? 0.073 : 0.084;
    const bottom = supply ? 2.438 : 0.18;
    const path: XYZ[] = [
      [axis, 1.575, -2.843],
      [axis, 2.743, -2.843],
      [axis, 2.953, -2.838],
    ];
    for (let i = 0; i <= 12; i++) {
      const a = (i * Math.PI) / 12;
      path.push([axis, 2.979 + 0.284 * Math.sin(a), -2.54 - 0.296 * Math.cos(a)]);
    }
    path.push([axis, 2.714, -2.244]);
    if (supply) path.push([axis, 2.514, -2.202], [axis, bottom, -2.094], [axis, bottom, -1.935]);
    else path.push([axis, 1.32, -2.244], [axis, bottom, -2.244]);
    glass.tube(r, path, 96);
    hose.tube(r + 0.017, [
      [axis, 1.648, -2.843],
      [axis, 1.282, -2.85],
      [axis + 0.014, -0.23, -2.889],
      [axis - 0.06, -2.02, -2.889],
      [axis - 0.072, -2.661, -2.817],
      [axis - 0.05, -2.862, -2.621],
    ]);
    metal.ring(axis, 1.614, -2.843, r + 0.016, 0.009, true);
    glass.ring(axis, 1.667, -2.843, r + 0.015, 0.009, true);
    for (const y of supply ? [2.627] : [2.119, 0.823]) {
      const suction = new LatheGeometry(
        [
          new Vector2(0.051, 0),
          new Vector2(0.069, 0.069),
          new Vector2(0.124, 0.12),
          new Vector2(0.168, 0.137),
          new Vector2(0.168, 0.144),
        ],
        32
      ).rotateX(-half);
      glass.add(suction, axis, y, -2.346);
      glass.ring(axis, y, -2.486, 0.161, 0.007);
      glass.ring(axis, y, -2.244, r + 0.021, 0.024, true);
    }
    if (!supply) {
      // Fine guard over the intake, removable at the lower end.
      metal.ring(axis, 0.693, -2.244, r + 0.003, 0.008, true);
      black.disc(axis, 0.412, -2.244, 0.064, 0.49, 'y');
      for (let i = 0; i < 16; i++) glass.ring(axis, 0.193 + 0.031 * i, -2.244, r, 0.008, true);
      glass.disc(axis, 0.152, -2.244, 0.086, 0.043, 'y');
      metal.ring(axis, 0.178, -2.244, r, 0.009, true);
    }
  }
  const bell = new LatheGeometry(
    [
      [0.072, 0],
      [0.075, 0.046],
      [0.087, 0.123],
      [0.11, 0.18],
      [0.153, 0.26],
      [0.219, 0.338],
      [0.273, 0.397],
      [0.297, 0.445],
      [0.299, 0.454],
      [0.289, 0.458],
      [0.281, 0.442],
      [0.254, 0.404],
      [0.199, 0.349],
      [0.126, 0.26],
      [0.084, 0.18],
      [0.063, 0.078],
      [0.058, 0],
    ].map(([a, b]) => new Vector2(a, b)),
    56
  );
  bell.rotateX(half);
  glass.add(bell, x, 2.438, z - 0.453);
  glass.ring(x, 2.438, z, 0.297, 0.011);
}

export function filtration(fresh: boolean, pale: boolean) {
  const group = new Group();
  const inox = new Parts(),
    rubber = new Parts(),
    glass = new Parts(),
    hose = new Parts();
  group.name = 'Surface intake and closed filter loop';
  extractor(inox, rubber);
  if (fresh) circulation(glass, hose, inox, rubber);
  group.add(inox.make('Satin metal', steel(pale)), rubber.make('Pump, gaskets and cable', resin()));
  if (fresh)
    group.add(glass.make('Glass inlet and lily return', blownGlass(false)), hose.make('Flexible lines', blownGlass(true)));
  return group;
}

// Signed separation from the equipment. Use the same envelope for a
// moving eye and for the far edge of a school in an upper corner.
export function fittings(x: number, y: number, z: number, fresh: boolean) {
  const gap = Math.hypot(Math.max(0, Math.abs(x - inlet[0]) - 0.224), Math.max(0, 1.445 - y), Math.max(0, z + 1.907));
  if (!fresh || x > -4.39) return gap;
  return Math.min(
    gap,
    Math.hypot(x + 5.63, Math.max(0, 0.124 - y), z + 2.244) - 0.096,
    Math.hypot(x - outlet[0], y - 2.438, Math.max(0, z + 1.45, -2.061 - z)) - 0.31,
    Math.hypot(x - outlet[0], Math.max(0, 2.349 - y), z + 2.244) - 0.104
  );
}
