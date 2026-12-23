import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  Quaternion,
  RepeatWrapping,
  Vector3,
} from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  normalWorld,
  positionGeometry,
  positionLocal,
  sin as wave,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { unitAt } from '../genome/hash';
import type { N } from '../tsl';
import { current, vibration } from './current';
import { illuminate, lamp, seconds } from './light';
import { rockHeight } from './rocks';
import { grain } from './nature/daylight';
import { scallop } from './nature/scallop';

const { cos, sin, PI, sqrt, pow, exp } = Math;
const tau = PI * 2,
  golden = PI * (3 - sqrt(5));
const point = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** The tank that hosts the colonies: how high its rock stands, or a frame of its own for one that grows sideways. */
let height = rockHeight, frame: Matrix4 | undefined;
export const settle = (rock: typeof rockHeight) => void (height = rock);
export const foot = (x: number, z: number) => (frame ? point(0, 0, 0) : point(x, height(x, z) - 0.09, z));
export function growAt(at: Matrix4, grow: () => void) {
  frame = at;
  grow();
  frame = undefined;
}
const placed = new Vector3(), held = new Vector3();
const bell = (x: number) => exp(-x * x);
const tint = new Color();
/** How much of its colour a coral gives back under blue light. */
const GLOW = 0.62;
type Surface = 'calices' | 'ribs' | 'skin' | 'fan';

const extension = uniform(0);
let mouths: Group;
/** `span`: height of the picture at the subject. */
export function coralDetail(span: number) {
  const x = Math.min(1, Math.max(0, (25 / span - 7) / 6));
  extension.value = x * x * (3 - 2 * x);
  if (mouths) mouths.visible = x > 0;
}

// Repeating patches of hard tissue. RG store slopes, B stores self-shadow and
// calcification. Mips merge individual septa into chalk at tank distance.
function relief(surface: Surface) {
  const n = 256,
    data = new Uint8Array(n * n * 4);
  const h = new Float32Array(n * n);
  for (let i = 0; i < h.length; i++) {
    const u = (i % n) / n,
      v = Math.floor(i / n) / n;
    const grain = unitAt(812, i) - 0.5;
    let y = 0;
    if (surface === 'calices') {
      const row = v * 6 + 0.09 * sin(tau * u * 3);
      const col = u * 6 + 0.5 * Math.floor(row) + 0.09 * cos(tau * v * 2);
      const dx = col - Math.floor(col) - 0.5,
        dy = row - Math.floor(row) - 0.5;
      const a = Math.atan2(dx, dy),
        r = Math.hypot(dx, dy) * (1 + 0.12 * cos(a * 5 + row));
      const tooth = pow(0.5 + 0.5 * cos(12 * a), 3);
      y =
        0.43 * bell((r - 0.23) / 0.064) +
        0.47 * tooth * bell((r - 0.29) / 0.16) -
        0.51 * bell(r / 0.12) -
        0.13 * bell((r - 0.4) / 0.066) +
        0.33 * grain;
    } else {
      const stripes = 8 * tau * u + 0.6 * sin(tau * v);
      y =
        surface === 'ribs'
          ? 0.36 * cos(stripes) + 0.082 * cos(2 * stripes) + 0.21 * grain
          : 0.068 * sin(2 * stripes) + 0.16 * grain;
    }
    h[i] = y;
    data[4 * i + 2] = Math.min(255, Math.max(8, 119 + 155 * y));
    data[4 * i + 3] = 255;
  }
  for (let i = 0; i < h.length; i++) {
    const r = i - (i % n);
    data[4 * i] = 127 + 62 * (h[r + ((i + n - 1) % n)] - h[r + ((i + 1) % n)]);
    data[4 * i + 1] = 127 + 62 * (h[(i + h.length - n) % h.length] - h[(i + n) % h.length]);
  }
  const map = new DataTexture(data, n, n);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Each tissue uses one indexed draw. Adjacent rings share vertices, except
// at the longitude seam where the UVs wrap but the normals must still agree.
export class Colony {
  private xyz: number[] = [];
  private pigment: number[] = [];
  private uv: number[] = [];
  private faces: number[] = [];
  private seam: number[] = [];
  private columns: number[] = [];
  // Chroma of the colony being built. Healthy ones keep theirs through age and algae.
  vivid = 0.86;
  /** Tissue read from near: every cup stands out, less dirt over it, and under the moon the colours answer with light of their own. */
  crisp = false;

  vertex(p: Vector3, c: Color, light: number, u: number, v: number, flex = 0, attachment?: Vector3, seed = 0) {
    if (frame) {
      p = placed.copy(p).applyMatrix4(frame);
      if (attachment) attachment = held.copy(attachment).applyMatrix4(frame);
    }
    if (attachment) this.columns.push(attachment.x, attachment.y, attachment.z, seed);
    this.xyz.push(p.x, p.y, p.z);
    // Tissue dies back where neighbours keep the lamp away. Algae and grey
    // coralline crust take over the bare skeleton, so no colony is one colour.
    const patch = unitAt(4177, Math.round(p.x * 5) + 64, (Math.round(p.y * 5) + 32) * 64 + Math.round(p.z * 5) + 32) * 0.16;
    const x = Math.min(1, Math.max(0, (0.66 + patch - light) / 0.42));
    const dead = flex && !attachment ? 0 : 0.78 * x * x * (3 - 2 * x);
    const grey = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
    const mix = (v: number, old: number) => ((1 - dead) * Math.max(0, grey + (v - grey) * this.vivid) + dead * old) * light;
    this.pigment.push(mix(c.r, 0.3), mix(c.g, 0.25), mix(c.b, 0.21), flex);
    this.uv.push(u, v);
  }

  rings(rows: number, sides: number, sample: (row: number, a: number, u: number) => void) {
    for (let i = 0; i <= rows; i++) {
      const start = this.xyz.length / 3;
      this.seam.push(start, start + sides);
      for (let j = 0; j <= sides; j++) {
        sample(i, (tau * j) / sides, j / sides);
        if (!i || !j) continue;
        const a = start + j - 1,
          b = a - sides - 1;
        this.faces.push(b, a, a + 1, b, a + 1, b + 1);
      }
    }
  }

  geometry() {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    geo.setAttribute('pigment', new Float32BufferAttribute(this.pigment, 4));
    geo.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    if (this.columns.length) geo.setAttribute('column', new Float32BufferAttribute(this.columns, 4));
    geo.setIndex(this.faces);
    geo.computeVertexNormals();
    const normals = geo.getAttribute('normal');
    const a = new Vector3(),
      b = new Vector3();
    for (let i = 0; i < this.seam.length; i += 2) {
      const p = this.seam[i],
        q = this.seam[i + 1];
      a.fromBufferAttribute(normals, p).add(b.fromBufferAttribute(normals, q)).normalize();
      normals.setXYZ(p, a.x, a.y, a.z);
      normals.setXYZ(q, a.x, a.y, a.z);
    }
    return geo;
  }

  mesh(surface: Surface) {
    const geo = this.geometry();
    const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
    const color = attribute('pigment', 'vec4') as N;
    const p = positionGeometry as N;
    if (surface === 'skin') {
      // A tentacle bends under load and can shorten of its own accord.
      // Adjacent columns share the same surge, not their contraction clocks.
      const start: N = attribute('column', 'vec4');
      const phase = start.w.abs(),
        long = smoothstep(0, 0.019, start.w);
      const height = (uv() as N).y.div(0.64).clamp(0, 1);
      const arm = p.sub(start.xyz),
        tip = height.pow2();
      const station = start.xyz.add(vec3(0, arm.y.mul(0.72).add(0.084), 0));
      const fast = current(station, false),
        slow = current(station);
      const beat = vibration(fast, phase, height, 2.832, 3.967);
      const wake = mix(fast, slow, height.mul(0.794));
      const clock = (seconds as N).mul(wave(phase.mul(1.98)).mul(0.109).add(0.427)).add(phase.mul(2.21));
      const gather = wave(clock.add(height.mul(0.48)))
        .max(0)
        .pow(13);
      const reflex = fast.sub(slow).length().sub(0.116).max(0).mul(1.86).min(0.283);
      const retreat = gather.mul(mix(0.143, 0.213, long)).add(reflex);
      const sideways = vec3(wave(phase), 0, wave(phase.add(1.57)));
      const turn = wave(clock.mul(3.01).sub(height.mul(4.81))).mul(0.101);
      const curl = sideways.mul(beat.mul(0.987).add(turn).add(gather.mul(0.26)));
      const swing = wake
        .mul(vec3(5.95, 0.77, 5.95))
        .add(curl)
        .mul(color.w);
      const lift = swing.xz.dot(swing.xz).mul(0.666).div(arm.y.max(0.081));
      const retract = vec3(arm.x.mul(-0.101), arm.y, arm.z.mul(-0.101)).mul(retreat).mul(height);
      mat.positionNode = p
        .add(swing)
        .sub(retract)
        .sub(vec3(0, lift, 0))
        .add(sideways.mul(tip).mul(beat).mul(long).mul(0.105));
    } else if (surface === 'fan') {
      // Bending is continuous across a fork and grows from its holdfast.
      const flow = current(p);
      const sweep = flow.mul(vec3(4.031, 1.134, 5.147));
      mat.positionNode = p.add(sweep.mul(color.w));
    }
    if (surface === 'fan') {
      mat.colorNode = illuminate(color.rgb, normalWorld, true);
    } else {
      const detail = texture(relief(surface)) as N;
      const slope = detail.xy.sub(0.498).mul(2.85);
      const n = normalWorld as N;
      // Living colonies are never one colour: older tissue, grazed patches, a crust of polyps.
      const q = vec2(p.x.add(p.z.mul(0.73)), p.y.sub(p.z.mul(0.41)));
      const broad = grain(q.mul(0.53)),
        crust = grain(q.mul(2.9).add(broad.gr.mul(0.12))),
        cups = scallop(q.mul(1.9).add(broad.gr.mul(0.1)));
      const crisp = this.crisp;
      const rough = vec3(crust.b.sub(0.5), broad.b.sub(0.5), crust.a.sub(0.5)).mul(1.15).add(vec3(cups.b.sub(0.5), cups.a.sub(0.5), 0).mul(1.7)).mul(crisp ? 0.3 : 1);
      const normal = n.add(vec3(n.z.mul(slope.x), slope.y, n.x.mul(slope.x).negate()).mul(crisp ? 2 : 1)).add(rough).normalize();
      const drift = broad.r.mul(1.15).add(crust.r.mul(1.05)).sub(0.36).clamp(0.4, 1.5), age = crisp ? drift.mul(0.42).add(0.6) : drift;
      const tone = color.rgb.dot(vec3(0.3, 0.59, 0.11));
      const tissue = mix(vec3(tone).mul(vec3(1.06, 0.98, 0.84)), color.rgb, smoothstep(0.3, 0.56, crust.g).mul(0.6).add(0.72))
        .mul(crisp ? detail.b.mul(2).pow(1.35).add(smoothstep(0.62, 0.86, detail.b).mul(0.4)) : detail.b.mul(2))
        .mul(crisp ? cups.r.mul(0.36).add(0.84) : cups.r.mul(1.02).add(0.54))
        .mul(age);
      // Symbiotic algae tan the tissue in drifts, and thin out towards new growth.
      const tan = smoothstep(0.42, 0.66, broad.g).mul(crisp ? 0.16 : 0.44);
      const living = mix(tissue, vec3(tone).mul(vec3(1.22, 0.98, 0.6)).mul(cups.r.add(0.5)).mul(age), tan);
      // Thin shelves pass the overhead lamp through to the sheltered side.
      const underside = surface === 'calices' ? normal.y.min(0).mul(color.w) : 0;
      mat.colorNode = illuminate(living, normal.sub(vec3(0, underside, 0)).normalize(), true);
      if (crisp) {
        // Blue light goes in, the coral's own colour comes out: strongest under the moon, none at noon or in the evening.
        const moon = (lamp as N).z.sub((lamp as N).x).max(0), own = color.rgb.div(color.rgb.r.max(color.rgb.g).max(color.rgb.b).max(0.05));
        mat.colorNode = (mat.colorNode as N).add(living.mul(own.pow(1.6)).mul(moon.mul(GLOW)));
      }
    }
    return new Mesh(geo, mat);
  }
}

// A ring of tentacles per open polyp. A single template per colony lets
// the frustum discard whole colonies as the lens closes in. The projected
// height determines when the tentacles separate from their underlying cups.
export function polyps(limit: number, cream: Color) {
  const petals = new Colony(),
    p = new Vector3(),
    white = new Color(1, 1, 1);
  for (let j = 0; j < 8; j++) {
    const dir = (tau * j) / 8;
    petals.rings(3, 3, (row, a, u) => {
      const h = [0, 0.23, 0.51, 0.62][row] * (0.91 + 0.2 * sin(j * 4));
      const spread = [0.11, 0.29, 0.44, 0.46][row];
      const w = [0.033, 0.055, 0.057, 0.018][row];
      p.set(spread * cos(dir) + w * cos(a), h, spread * sin(dir) + w * sin(a));
      petals.vertex(p, white, 0.44 + h, u, h);
    });
  }
  const geo = petals.geometry(),
    anchors = new Float32Array(limit * 3);
  geo.setAttribute('socket', new InstancedBufferAttribute(anchors, 3));
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, opacity: 0.58 });
  mat.forceSinglePass = true;
  const at = attribute('socket', 'vec3') as N;
  const phase = at.x
    .mul(33)
    .add(at.z.mul(27))
    .add((seconds as N).mul(2.9));
  const bud = attribute('pigment', 'vec4') as N;
  const height = (uv() as N).y;
  const flow = current(at, false);
  const flutter = vec3(wave(phase), 0, wave(phase.mul(0.63))).mul(0.008);
  const breeze = flow.mul(0.064).add(flutter).mul(height.pow2());
  const feeding = float(1).sub(wave(phase.mul(0.2)).max(0).pow(15).mul(0.32));
  mat.positionNode = (positionLocal as N).sub(at).add(breeze).mul(extension).mul(feeding).add(at);
  mat.colorNode = illuminate(bud.rgb.add(0.24), normalWorld, true);
  const mesh = new InstancedMesh(geo, mat, limit);
  mesh.count = 0;
  mouths.add(mesh);
  const m = new Matrix4(),
    up = point(0, 1, 0),
    q = new Quaternion(),
    scale = new Vector3();
  return (centre: Vector3, axis: Vector3, width: number) => {
    const i = mesh.count++;
    centre.toArray(anchors, 3 * i);
    m.compose(centre, q.setFromUnitVectors(up, axis.normalize()), scale.setScalar(width));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, cream);
  };
}

// A colony divides above a buried holdfast. Mature branches bear spiral
// lateral cups. New growth forms a bleached rim around an open axial pore.
function acropora(
  bed: Colony,
  x: number,
  z: number,
  span: number,
  crest: number,
  base: string,
  top: string,
  seed: number,
  count: number,
  habit: 'brush' | 'table' | 'horn'
) {
  const root = foot(x, z),
    dark = new Color(base),
    pale = new Color(top);
  const height = Math.max(0.57, crest - root.y);
  const flat = habit === 'table',
    horn = habit === 'horn';
  const buds = flat ? 14 : horn ? 16 : 34, sides = 8;
  const open = polyps(count * (buds + 1), pale);
  const p = new Vector3();
  for (let i = 0; i < count; i++) {
    const r = (k: number) => unitAt(seed, i, k);
    const d = sqrt((i + 0.45) / count),
      phi = golden * i + r(0) * 0.27;
    const dx = d * span * cos(phi),
      dz = d * span * sin(phi) * 0.66;
    const width = span * (0.049 + 0.036 * r(1)) * (flat ? 0.77 : 1);
    const length = height * (flat ? 0.91 + 0.14 * r(2) : (1.04 - 0.33 * d * d) * (0.69 + 0.35 * r(2)));
    const lean = 0.64 + 0.22 * sin(seed + phi) + 0.2 * r(5);
    const hue = dark.clone().lerp(pale, 0.12 * r(3));
    const pointOn = (t: number) => {
      const f = 0.135 + 0.865 * t * (1 + (1 - t) * (flat ? 1.18 : lean));
      const bend = horn ? 0.084 : 0.032;
      return p.set(
        root.x + f * dx + bend * sin(9 * t + i) + t * 0.1 * sin(seed),
        root.y + length * t,
        root.z + f * dz + bend * sin(10 * t + i * 3)
      );
    };
    const tilt = point(0.43 * cos(phi), 1, 0.48 + 0.31 * sin(phi));
    bed.rings(14, 12, (row, a, u) => {
      const t = Math.min(1, row / 10);
      const rad =
        width *
        (row >= 10 ? [0.6, 0.56, 0.44, 0.25, 0.03][row - 10] : 1.31 - 0.79 * t) *
        (1 + 0.094 * sin(a * 3 + row * 2 + i) + 0.097 * cos(a * 4 + row));
      pointOn(t);
      const end = row < 10 ? 0 : width * [-0.48, -0.19, -0.046, -0.12, -0.54][row - 10];
      p.x += rad * cos(a) + tilt.x * end;
      p.y += end - rad * (0.16 * cos(a * 4 + i + row) + t * (tilt.z * sin(a) + tilt.x * cos(a)));
      p.z += rad * sin(a) + tilt.z * end;
      tint.copy(hue).lerp(pale, 0.09 * t + 0.9 * t ** 9);
      bed.vertex(p, tint, row === 14 ? 0.08 : 0.21 + 0.98 * t, u, t * 3.4 + end);
    });
    // The axial pore sits just above the last ring of smaller open cups.
    if (horn) open(pointOn(1).addScaledVector(tilt, -0.27 * width), tilt, width * 1.12);
    for (let j = 0; j < buds; j++) {
      const t = 0.27 + (0.714 * j) / buds,
        dir = j * golden + phi + r(10 + j) * 0.5;
      const start = pointOn(t).clone(),
        dx = cos(dir),
        dz = sin(dir);
      if (dz < -0.61 || (dz < -0.23 && t < 0.6)) continue;
      const bud = width * (0.77 + 0.4 * r(52 + j)) * (horn ? 1 : 0.84);
      const shoot = horn && j % 4 === 1 ? 3.8 * (1 - t) + 1 : 1;
      tint.copy(hue).lerp(pale, 0.047 + 0.57 * t ** 6);
      const distance = width * (0.91 - 0.51 * t);
      const lip = bud * (shoot > 1 ? 1.82 : 0.85);
      bed.rings(5, sides, (row, a, u) => {
        const h = [0, 0.51, 0.88, 1, 0.96, 0.72][row],
          w = [0.31, 0.51, 0.475, 0.39, 0.26, 0.035][row];
        const reach = distance + h * lip;
        const groove = bud * w * (1 + 0.071 * sin(3 * a + j));
        p.set(
          start.x + dx * reach + groove * cos(a),
          start.y + bud * h * 0.93 * shoot - 0.58 * groove * cos(a - dir),
          start.z + dz * reach + groove * sin(a)
        );
        bed.vertex(p, tint, [0.42, 0.72, 1.07, 1.59, 1.2, 0.16][row] * (0.47 + 0.69 * t), u, h * 0.26);
      });
      if (dz > -0.28 && t > 0.32) {
        const d = distance + 0.91 * lip;
        p.set(start.x + dx * d, start.y + 0.89 * bud * shoot, start.z + dz * d);
        open(p, point(0.68 * dx, 1, 0.68 * dz), bud * (0.88 + 0.41 * r(j + 91)));
      }
    }
  }
}

// Plating Montipora: lifted, scalloped edges interrupt a stack of spirals.
// Only the newest band is white. The sheltered undersides show old pigment.
function plates(bed: Colony, x: number, z: number, span: number, base: string, top: string) {
  const root = foot(x, z),
    dark = new Color(base),
    pale = new Color(top);
  const p = new Vector3();
  bed.rings(7, 18, (row, a, u) => {
    const r = span * (0.22 - row * 0.021);
    p.set(root.x + r * cos(a), root.y + 0.089 * span * row, root.z + r * sin(a));
    bed.vertex(p, dark, 0.28, u, row * 0.33);
  });
  for (let i = 0; i < 5; i++) {
    bed.rings(11, 78, (row, a, u) => {
      const t = row / 11,
        lobe = sin(a * 5 + 2 * t + 0.64 * i + x) + sin(7 * a + i * 0.7) * 0.5 + 0.41 * cos(a * 11 + t);
      const r = span * (0.028 + 0.98 * t) * (0.98 - i * 0.046) * (1 + 0.069 * lobe);
      const y = 0.022 * i * sin(a + i) + 0.047 * lobe + 0.02 * sin(18 * a + i) - 0.064 * sin(a);
      p.set(
        root.x + r * cos(a) + 0.059 * i * cos(i * 2 + x) * t,
        root.y + span * (0.154 * i + 0.35 * t ** 1.26 + t * y),
        root.z + 0.82 * r * sin(a)
      );
      tint.copy(dark).lerp(pale, 0.19 * t + 0.8 * t ** 24);
      bed.vertex(p, tint, 0.34 + 0.77 * t + 0.16 * sin(26 * t + lobe * 0.26), u * 11, t * 3.6, 1.35);
    });
  }
}

// The sinuous walls are level sets on the sphere. The transverse ribs
// take their phase from longitude, so each long ridge has many septa.
function brain(bed: Colony, x: number, z: number, radius: number, base: string, top: string) {
  const root = foot(x, z),
    dark = new Color(base),
    pale = new Color(top);
  const p = new Vector3();
  const rings = radius < 0.42 ? 39 : 50;
  bed.rings(rings, radius < 0.42 ? 66 : 88, (row, a, u) => {
    const b = PI * (row / rings - 0.5) * 0.995;
    const sx = cos(a) * cos(b),
      sy = sin(b),
      sz = sin(a) * cos(b);
    const folds =
      19 * sy + 4.4 * sin(4 * sx + 2 * sz + x) + 2.75 * cos(6 * sy - 4 * sz + x) + 1.8 * sin(8 * sx + 7 * sy + 5 * sz);
    const ridge = 0.5 + 0.5 * cos(folds);
    const r = radius * (0.84 + 0.052 * cos(4 * sx + 2 * sy) + 0.149 * sqrt(0.13 + ridge));
    p.set(root.x + sx * r, root.y + radius * 0.46 + sy * r * 0.8, root.z + sz * r);
    tint.copy(dark).lerp(pale, (1 - ridge) ** 3);
    bed.vertex(p, tint, (0.56 + 0.48 * ridge) * (0.8 + 0.29 * sy), u * 17 + 0.014 * sin(folds), folds / tau);
  });
}

// Fingers sprout along a recumbent trunk and bend upwards into the light.
// Side shoots grow out from a point on the parent, even at steep angles.
function fingers(bed: Colony, x: number, z: number, span: number, height: number, base: string, top: string, seed: number) {
  const root = foot(x, z),
    dark = new Color(base),
    pale = new Color(top);
  const p = new Vector3();
  for (let i = 0; i < 17; i++) {
    const r = (k: number) => unitAt(seed, i, k);
    const a = i * golden,
      d = sqrt((i + 0.4) / 17);
    const dx = span * d * cos(a),
      dz = span * d * sin(a) * 0.65;
    const length = height * (1.14 - 0.41 * d * d) * (0.75 + 0.37 * r(0));
    const width = span * (0.063 + 0.047 * r(1));
    const axis = (t: number) =>
      p.set(
        root.x + dx * (1 - (1 - t) ** 3) + 0.065 * t * sin(t * 5 + i),
        root.y + length * t,
        root.z + dz * (1 - (1 - t) ** 2)
      );
    bed.rings(6, 6, (row, b, u) => {
      const t = [0, 0.17, 0.39, 0.63, 0.84, 0.96, 1][row];
      const rad = width * [1.45, 1.34, 1.07, 0.89, 0.97, 0.71, 0.055][row];
      axis(t);
      p.x += rad * cos(b);
      p.z += rad * sin(b);
      tint.copy(dark).lerp(pale, t ** 4);
      bed.vertex(p, tint, 0.27 + 0.73 * t, u, 2.1 * t);
    });
    for (let j = 0; j < 2; j++) {
      const q = axis(0.42 + 0.16 * j).clone(),
        theta = i + j * PI;
      bed.rings(3, 5, (row, b, u) => {
        const t = [0, 0.54, 0.92, 1][row],
          rad = width * [0.68, 0.82, 0.55, 0.025][row];
        p.set(
          q.x + cos(theta) * t * span * 0.19 + rad * cos(b),
          q.y + t * length * 0.32,
          q.z + sin(theta) * t * span * 0.19 + rad * sin(b)
        );
        tint.copy(dark).lerp(pale, t * t * 0.57);
        bed.vertex(p, tint, 0.36 + 0.54 * t, u, t);
      });
    }
  }
}

// The anemone has mobile muscular columns bent by the passing swell.
// The shorter button polyps below other species share the same anatomy.
function tuft(bed: Colony, x: number, z: number, span: number, base: string, top: string, seed: number, long = false) {
  const root = foot(x, z),
    dark = new Color(base),
    pale = new Color(top);
  const p = new Vector3();
  const count = long ? 158 : span < 0.47 ? 27 : 51;
  const profile = long ? [1, 0.77, 0.73, 0.82, 1.15, 1.3, 0.99, 0.56, 0.001] : [1.4, 1, 1.06, 1.4, 1.34, 0.56, 0.001];
  for (let i = 0; i < count; i++) {
    const d = sqrt((i + 0.33) / count),
      a = golden * i + unitAt(seed, i) * 0.24;
    const dx = cos(a) * span * d,
      dz = sin(a) * span * d * 0.77;
    const width = span * (long ? 0.052 : 0.086) * (0.76 + 0.43 * unitAt(seed, i, 1));
    const h = span * (long ? 1.06 : 0.94) * (1 - 0.32 * d * d) * (0.75 + 0.31 * unitAt(seed, i, 2));
    // Neighbouring polyps differ in age: some tan, some bleached, a few closed and dark.
    const hue = pale.clone().lerp(dark, 0.55 * unitAt(seed, i, 3));
    hue.lerp(tint.set(unitAt(seed, i, 5) < 0.4 ? '#8d7a55' : '#d9d2c0'), 0.3 * unitAt(seed, i, 6));
    const start = point(root.x + dx * (long ? 0.58 : 0.16), root.y, root.z + dz * (long ? 0.58 : 0.16));
    const phase = (long ? 1 : -1) * (0.137 + tau * unitAt(seed, i, 8));
    bed.rings(profile.length - 1, long ? 11 : 8, (row, b, u) => {
      const t = long ? [0, 0.24, 0.52, 0.72, 0.81, 0.88, 0.95, 0.984, 1][row] : [0, 0.49, 0.76, 0.91, 0.981, 1, 0.94][row];
      const f = long ? 0.58 + 0.46 * t * t : 0.16 + 0.82 * t * (1.65 - 0.65 * t);
      const w = width * profile[row] * (1 + 0.076 * cos(b * 4 + row));
      p.set(
        root.x + dx * f + w * cos(b) + 0.054 * t * sin(i + 5 * t),
        root.y + h * t - 0.54 * w * t * cos(b - a),
        root.z + dz * f + w * sin(b) + 0.039 * t * cos(i + 4 * t)
      );
      tint.copy(dark).lerp(hue, t ** (long ? 2 : 4));
      bed.vertex(
        p,
        tint,
        !long && row === 6 ? 0.19 : 0.16 + 0.94 * t,
        u * 2,
        t * 0.64,
        t * t * (long ? 0.143 : 0.027),
        start,
        phase
      );
    });
  }
}

function fan(bed: Colony, x: number, z: number, height: number, seed: number, ochre = false) {
  const root = foot(x, z),
    p = new Vector3();
  const stem = new Color(ochre ? '#984525' : '#803042');
  const bud = new Color(ochre ? '#ff963e' : '#ff4355'),
    tip = new Color(ochre ? '#fff7ce' : '#ffc6ac');
  function twig(origin: Vector3, angle: number, scale: number, level: number, key: number) {
    const r = (i: number) => unitAt(seed, key, i);
    const length = height * scale * (0.74 + 0.46 * r(1));
    const spread = sin(angle) * length * (ochre ? 0.72 : 1);
    const axis = point(spread, length * cos(angle), length * (r(2) - 0.5) * 0.93);
    const end = origin.clone().add(axis);
    const w = height * ((ochre ? 0.0052 : 0.0038) + 0.0008 * level * level);
    const arc = point(cos(angle), -sin(angle), 0).multiplyScalar(length * (r(3) - 0.5) * 0.29);
    const center = (t: number) =>
      p
        .copy(origin)
        .addScaledVector(axis, t)
        .addScaledVector(arc, sin(t * PI));
    const segments = level > 1 ? 3 : 2;
    bed.rings(segments, level > 1 ? 4 : 3, (row, a, u) => {
      const t = row / segments;
      const rad = w * (1 - t * 0.47);
      center(t);
      p.x += rad * cos(a) * cos(angle);
      p.y -= rad * cos(a) * sin(angle);
      p.z += rad * sin(a);
      tint.copy(stem).lerp(bud, 1 - level * 0.15);
      bed.vertex(p, tint, 0.58 + 0.53 * r(4), u, t, 0.034 * (p.y - root.y));
    });
    if (level === 0) {
      bed.rings(2, 4, (row, a, u) => {
        const rad = w * [0.8, 1.41, 0.33][row];
        p.set(end.x + rad * cos(a + angle), end.y + (row - 1) * 1.34 * w, end.z + rad * sin(a + angle));
        bed.vertex(p, tip, 0.45 + 0.32 * row, u, row, 0.034 * (p.y - root.y));
      });
      return;
    }
    twig(end, angle * 0.86 + (r(5) - 0.5) * 0.82, scale * 0.83, level - 1, key * 3);
    twig(center(0.65).clone(), angle * 0.61 + 0.25 + 0.78 * r(6), scale * 0.78, level - 1, key * 3 + 1);
    if (level > 1 || r(7) > 0.26) {
      twig(center(0.49).clone(), angle * 0.61 - 0.25 - 0.78 * r(8), scale * 0.74, level - 1, key * 3 + 2);
    }
  }
  const stems = ochre ? 5 : 8;
  for (let i = 0; i < stems; i++) twig(root, ((i - (stems - 1) / 2) * 2.88) / stems, 0.33, 4, i + 10);
}

/** The open polyps, drawn only under a close lens. Needed before the first colony. */
export function polypLayer() {
  mouths = new Group();
  mouths.visible = false;
  return mouths;
}
export const forms = { acropora, plates, brain, fingers, tuft, fan };
export function makeCoral(): Group {
  const group = new Group();
  group.add(polypLayer());
  const hard = new Colony(),
    soft = new Colony(),
    maze = new Colony(),
    branches = new Colony();
  // A few colonies are in full colour among older, duller neighbours.
  const vivid = (bed: Colony, chroma: number, grow: () => void) => {
    const usual = bed.vivid;
    bed.vivid = chroma;
    grow();
    bed.vivid = usual;
  };
  vivid(hard, 1.2, () => acropora(hard, -2.6, -1.08, 1.03, 0.94, '#ee6d77', '#ffe1db', 184, 41, 'brush'));
  acropora(hard, -3.9, -0.72, 0.82, 0.035, '#536878', '#c3e7e5', 354, 28, 'horn');
  acropora(hard, 2.39, -0.97, 1.18, 0.47, '#b06a30', '#fff1bd', 817, 48, 'table');
  acropora(hard, 3.92, -0.51, 0.79, -0.36, '#c03250', '#ffd1d1', 362, 32, 'brush');
  fingers(hard, -3.48, -0.27, 0.74, 0.68, '#6e633a', '#e8d798', 60);
  fingers(hard, -1.53, -0.41, 0.57, 0.74, '#4e8978', '#cbffcf', 61);
  fingers(hard, -0.87, -0.48, 0.61, 0.84, '#364449', '#96d9ad', 62);
  fingers(hard, 1.42, -0.87, 0.74, 0.92, '#b35837', '#ffc9aa', 63);
  fingers(hard, 2.02, -0.25, 0.47, 0.62, '#a15332', '#ffe6b0', 64);
  fingers(hard, 3.51, -0.34, 0.5, 0.87, '#6e4147', '#ddaf74', 65);
  fingers(hard, -4.24, 0.16, 0.52, 0.68, '#29454c', '#64c9d9', 66);
  fingers(hard, -4.79, -0.09, 0.82, 1.04, '#453869', '#bfa4df', 67);
  fingers(hard, 4.77, 0.04, 0.83, 0.91, '#625630', '#e8e8ac', 68);
  fingers(hard, 4.56, 0.24, 0.56, 0.83, '#743437', '#fb998a', 69);
  vivid(hard, 1.08, () => plates(hard, -2.7, 0.65, 0.98, '#d6728a', '#ffe2cf'));
  plates(hard, 2.93, 0.65, 0.83, '#8b7c8f', '#dbf5e1');
  brain(maze, -3.76, 0.56, 0.49, '#756069', '#d7ebe0');
  brain(maze, -0.93, 0.85, 0.39, '#705266', '#ce9cee');
  vivid(maze, 1.3, () => brain(maze, 0.29, 0.85, 0.44, '#9b6878', '#44d8ee'));
  brain(maze, 3.85, 0.48, 0.37, '#436140', '#b2da5b');
  tuft(soft, 1.5, 0.67, 0.87, '#702e48', '#ffb7ac', 1, true);
  vivid(soft, 1.15, () => tuft(soft, -2.18, 0.22, 0.69, '#283950', '#62aae8', 2));
  vivid(soft, 1.15, () => tuft(soft, -0.36, 0.13, 0.51, '#1b5663', '#55e0ca', 3));
  tuft(soft, 1.1, 0.1, 0.55, '#4d5068', '#b9cdd6', 4);
  vivid(soft, 1.1, () => tuft(soft, 2.61, 0.05, 0.56, '#2a4160', '#62bfe2', 5));
  vivid(soft, 1.1, () => tuft(soft, 4.73, 0.78, 0.45, '#234c52', '#66d2b2', 6));
  tuft(soft, -4.76, 0.76, 0.45, '#38425b', '#e2ccb4', 7);
  tuft(soft, -1.53, 0.55, 0.44, '#463651', '#ffdcf4', 8);
  fan(branches, -0.59, -1.19, 1.49, 472);
  fan(branches, -4.68, -0.85, 1.48, 510, true);
  fan(branches, 4.5, -0.85, 1.83, 925, true);
  group.add(hard.mesh('calices'), soft.mesh('skin'), maze.mesh('ribs'), branches.mesh('fan'));
  return group;
}
