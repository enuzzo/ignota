import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Sphere, Vector3 } from 'three/webgpu';
import { attribute, cameraPosition, float, mix, normalWorld, normalize, positionGeometry, positionWorld, sin as wave, smoothstep, varying, vec2, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { Tier } from '../../render/pacer';
import type { N } from '../../tsl';
import { current } from '../current';
import { illuminate, lamp, seconds } from '../light';
import { canopy } from '../nature/canopy';
import { grain } from '../nature/daylight';
import { PI, Surface, abs, cos, max, min, noise, sin, sqrt } from '../nature/field';

const W = 480, H = 220, unit = 40;
/** What a visitor sees of the rock: for each point of the front pane, how near the first solid is and where it faces. */
export class Facade {
  private readonly depth = new Float32Array(W * H).fill(-9);
  private readonly face = new Float32Array(W * H * 3);
  add(geometry: BufferGeometry) {
    const p = geometry.attributes.position, ids = geometry.index!, a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), e = new Vector3();
    for (let k = 0; k < ids.count; k += 3) {
      a.fromBufferAttribute(p, ids.getX(k)), b.fromBufferAttribute(p, ids.getX(k + 1)), c.fromBufferAttribute(p, ids.getX(k + 2));
      n.subVectors(b, a).cross(e.subVectors(c, a)).normalize();
      if (n.z < 0) n.negate();
      const x = (a.x + 6) * unit, y = (a.y + 2.75) * unit, u = (b.x - a.x) * unit, v = (b.y - a.y) * unit, s = (c.x - a.x) * unit, t = (c.y - a.y) * unit, det = u * t - v * s;
      if (abs(det) < 1e-7) continue;
      for (let j = max(0, Math.ceil(y + min(0, v, t))); j <= min(H - 1, y + max(0, v, t)); j++) for (let i = max(0, Math.ceil(x + min(0, u, s))); i <= min(W - 1, x + max(0, u, s)); i++) {
        const l = ((i - x) * t - (j - y) * s) / det, r = ((j - y) * u - (i - x) * v) / det, at = i + W * j;
        if (l < -1e-6 || r < -1e-6 || l + r > 1.000001) continue;
        const z = a.z + (b.z - a.z) * l + (c.z - a.z) * r;
        if (z <= this.depth[at]) continue;
        this.depth[at] = z;
        this.face.set([n.x, n.y, n.z], at * 3);
      }
    }
  }
  /** How far forward the rock reaches at each point, with room for a body round it. A swimmer stays in front. */
  front(body = 0.36) {
    const step = 4, w = W / step, h = H / step, r = Math.ceil((body * unit) / step), near = new Float32Array(w * h).fill(-9), envelope = new Float32Array(w * h).fill(-2.5);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = Math.floor(i / step) + w * Math.floor(j / step); near[k] = max(near[k], this.depth[i + W * j]); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const X = x + i, Y = y + j, room = body * body - ((i * i + j * j) * step * step) / (unit * unit);
      if (room < 0 || X < 0 || Y < 0 || X >= w || Y >= h || near[X + w * Y] < -8) continue;
      envelope[x + w * y] = max(envelope[x + w * y], near[X + w * Y] + sqrt(room));
    }
    return (x: number, y: number) => envelope[min(w - 1, max(0, Math.floor(((x + 6) * unit) / step))) + w * min(h - 1, max(0, Math.floor(((y + 2.75) * unit) / step)))];
  }
  /** The point of rock seen at x, y, and its outward direction, or nothing where the water is open. */
  at(x: number, y: number) {
    const i = Math.round((x + 6) * unit), j = Math.round((y + 2.75) * unit), k = i + W * j;
    if (i < 1 || j < 1 || i > W - 2 || j > H - 2 || this.depth[k] < -8) return undefined;
    const n = new Vector3();
    for (const o of [0, 1, -1, W, -W]) if (abs(this.depth[k + o] - this.depth[k]) < 0.2) n.x += this.face[(k + o) * 3], n.y += this.face[(k + o) * 3 + 1], n.z += this.face[(k + o) * 3 + 2];
    return { p: new Vector3(x, y, this.depth[k]), n: n.normalize() };
  }
}

type Form = 'star' | 'cup';
export interface Species {
  form: Form;
  /** Tissue between the polyps, the polyp itself, and the tips of its tentacles. */
  tissue: string;
  polyp: string;
  tip: string;
  /** Light that reaches it from the front, where the lamp does not. */
  fill?: number;
}
interface Seat { p: Vector3; up: Vector3; width: number; flex: number; tone: number }

/** The outline of one polyp, open. `part` is how far along the tentacle, and whether it is one. */
function template(form: Form, fine: boolean) {
  const xyz: number[] = [], part: number[] = [], faces: number[] = [];
  const put = (x: number, y: number, z: number, h: number, arm: number) => (xyz.push(x, y, z), part.push(h, arm), part.length / 2 - 1);
  const ring = (sides: number, rows: [number, number, number, number][]) => rows.forEach(([r, y, h, arm], j) => {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * 2 * PI, lobe = form === 'cup' ? 1 + 0.05 * cos(a * 6) : 1, d = put(r * lobe * cos(a), y, r * lobe * sin(a), h, arm);
      if (!j) continue;
      const b = d - sides, n = i === sides - 1 ? 1 - sides : 1;
      faces.push(b, d, b + n, b + n, d, d + n);
    }
  });
  const arm = (a: number, line: [number, number, number][], id: number) => line.forEach(([r, y, w], j) => {
    const swing = a + 0.1 * sin(id * 5) * (j / line.length), c = cos(swing), s = sin(swing), h = j / (line.length - 1);
    // A shallow gutter: three points across catch the light as a round arm would.
    const l = put(r * c - w * s, y, r * s + w * c, h, 1), m = put(r * c, y + w * 0.9, r * s, h, 1), q = put(r * c + w * s, y, r * s - w * c, h, 1);
    if (j) faces.push(l - 3, m - 3, l, m - 3, m, l, m - 3, q - 3, m, q - 3, q, m);
  });
  if (form === 'star') {
    if (fine) {
      ring(7, [[0.2, -0.1, 0, 0], [0.19, 0.14, 0, 0], [0.12, 0.3, 0, 0], [0.02, 0.27, 0, 0.5]]);
      for (let i = 0; i < 8; i++) arm((i / 8) * 2 * PI, [[0.1, 0.27, 0.05], [0.28, 0.43, 0.085], [0.44, 0.49, 0.07], [0.55, 0.44, 0.012]], i);
    } else for (let i = 0; i < 5; i++) {
      // Seen from afar a polyp is a fleck, wider than its tentacles.
      const a = (i / 5) * 2 * PI, l = put(0.34 * cos(a + 0.8), 0.08, 0.34 * sin(a + 0.8), 0, 0.6), r = put(0.34 * cos(a - 0.8), 0.08, 0.34 * sin(a - 0.8), 0, 0.6);
      faces.push(l, r, put(0.62 * cos(a), 0.36, 0.62 * sin(a), 0.8, 1));
    }
  } else {
    ring(fine ? 18 : 9, fine ? [[0.36, -0.7, 0, 0], [0.33, -0.2, 0, 0], [0.36, 0.16, 0, 0], [0.4, 0.36, 0, 0], [0.37, 0.44, 0, 0.25], [0.24, 0.41, 0, 0.45], [0.1, 0.46, 0, 0.5], [0.015, 0.4, 0, 0.2]] : [[0.36, -0.7, 0, 0], [0.36, 0.12, 0, 0], [0.38, 0.42, 0, 0.25], [0.02, 0.41, 0, 0.45]]);
    const n = fine ? 26 : 11;
    for (let i = 0; i < n; i++) {
      const outer = i % 2, k = 0.86 + 0.24 * unitAt(6110, i);
      if (fine) arm((i / n) * 2 * PI, (outer ? [[0.35, 0.42, 0.036], [0.55, 0.58, 0.032], [0.76, 0.62, 0.026], [0.93, 0.53, 0.02], [1, 0.44, 0.004]] : [[0.31, 0.43, 0.036], [0.42, 0.68, 0.032], [0.56, 0.86, 0.026], [0.7, 0.95, 0.02], [0.79, 0.95, 0.004]]).map(([r, y, w]) => [0.33 + (r - 0.33) * k, 0.42 + (y - 0.42) * k, w]), i);
      else {
        const a = (i / n) * 2 * PI, l = put(0.37 * cos(a + 0.17), 0.42, 0.37 * sin(a + 0.17), 0, 1), r = put(0.37 * cos(a - 0.17), 0.42, 0.37 * sin(a - 0.17), 0, 1);
        faces.push(l, r, put((outer ? 0.95 : 0.72) * cos(a), outer ? 0.55 : 0.88, (outer ? 0.95 : 0.72) * sin(a), 1, 1));
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geo.setAttribute('part', new Float32BufferAttribute(part, 2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}
const templates = new Map<string, BufferGeometry>();
const shape = (form: Form, fine: boolean) => {
  const key = form + fine;
  if (!templates.has(key)) templates.set(key, template(form, fine));
  return templates.get(key)!;
};

/** Bending of a whole colony. Its polyps follow the branch they sit on. */
const sway = (p: N, flex: N): N => current(p).mul(vec3(4, 1.1, 4)).mul(flex);
const rgb = (c: string): N => { const k = new Color(c); return vec3(k.r, k.g, k.b); };
/** Soft tissue: the lamp goes some way through it, and a little light comes back from the open water in front. */
function flesh(colour: N, n: N, fill: number): N {
  const eye = (cameraPosition as N).sub(positionWorld).normalize(), face = n.mul(n.dot(eye).sign());
  return illuminate(colour, face, true).add(colour.mul(canopy(positionWorld as N).mul(0.42).add(fill * 0.9)).mul(face.dot(eye).max(0).mul(0.7).add(0.3)).mul(lamp));
}

/** Colonies of one species. Each is drawn by itself, so the lens discards what it does not see. */
export class Anthozoa {
  readonly group = new Group();
  private readonly body = new Surface();
  private readonly colonies: { coarse: InstancedBufferGeometry; fine: InstancedBufferGeometry; mesh: Mesh; centre: Vector3; count: number }[] = [];
  private readonly material: MeshBasicNodeMaterial;
  constructor(readonly species: Species, private readonly facade: Facade, private readonly key: number) {
    this.material = this.living();
  }

  private cord(points: Vector3[], radii: number[], flex: number[], sides: number, tone: number) {
    const along = new Vector3(), u = new Vector3(), v = new Vector3(), rows = points.length - 1;
    this.body.grid(sides, rows, (s, t) => {
      const i = Math.round(t * rows), a = s * 2 * PI, p = points[i], r = radii[i] * (1 + 0.12 * sin(3 * a + i * 1.7) * cos(i * 0.9));
      along.subVectors(points[min(rows, i + 1)], points[max(0, i - 1)]).normalize();
      u.set(0.13, 0.2, 1).cross(along).normalize();
      v.crossVectors(along, u);
      this.body.position.push(p.x + r * (cos(a) * u.x + sin(a) * v.x), p.y + r * (cos(a) * u.y + sin(a) * v.y), p.z + r * (cos(a) * u.z + sin(a) * v.z));
      this.body.traits.push(s, i, tone, flex[i]);
    });
  }

  /** x axis across the fan, y along `up`, z to the visitor, turned by `turn` round `up`. */
  private frame(up: Vector3, turn: number) {
    const y = up.clone().normalize(), z = new Vector3(0, 0, 1).addScaledVector(y, -y.z).normalize(), x = new Vector3().crossVectors(y, z);
    z.multiplyScalar(cos(turn)).addScaledVector(x, sin(turn));
    x.crossVectors(y, z);
    return { x, y, z };
  }

  /** A gorgonian: branches seek the open water between them, all in one curtain across the current. */
  fan(foot: Vector3, up: Vector3, height: number, turn = 0, { spread = 0.62, mesh = 0.056, thick = 1, polyp = 0.05 } = {}) {
    const id = this.colonies.length, d = mesh * 0.62, r = (i: number, k: number) => unitAt(this.key + 17 * id + 1, i, k), { x, y, z } = this.frame(up, turn);
    const targets: [number, number][] = [], wide = spread * height, wanted = Math.round((2.2 * wide * height) / (mesh * mesh));
    for (let i = 0; i < wanted; i++) {
      const u = r(i, 0) * 2 - 1, v = 0.1 + 0.9 * r(i, 1), edge = min(1, 1.35 * v ** 0.7) * sqrt(max(0, 1 - max(0, (v - 0.42) / 0.6) ** 2.4)) * (0.86 + 0.3 * noise(u * 2 + id * 3, v * 2.4));
      if (abs(u) < edge) targets.push([u * wide, v * height]);
    }
    const nx = [0, 0], ny = [0, d], parent = [-1, 0], nearest = targets.map(() => 1), gap = targets.map(([a, b]) => Math.hypot(a, b - d)), alive = targets.map(() => true);
    for (let round = 0; round < 110; round++) {
      const pull = new Map<number, [number, number]>();
      targets.forEach(([a, b], i) => {
        if (!alive[i]) return;
        const n = nearest[i], sum = pull.get(n) ?? [0, 0], g = gap[i] || 1;
        sum[0] += (a - nx[n]) / g;
        sum[1] += (b - ny[n]) / g;
        pull.set(n, sum);
      });
      if (!pull.size) break;
      const before = nx.length;
      for (const [n, [a, b]] of pull) {
        const q = parent[n], g = Math.hypot(a, b) || 1, px = q < 0 ? 0 : (nx[n] - nx[q]) / d, py = q < 0 ? 1 : (ny[n] - ny[q]) / d;
        const e = a / g + 0.55 * px + 0.5 * (r(nx.length, 5) - 0.5), f = b / g + 0.55 * py + 0.14 + 0.5 * (r(nx.length, 6) - 0.5), k = Math.hypot(e, f) || 1;
        nx.push(nx[n] + (e / k) * d), ny.push(ny[n] + (f / k) * d), parent.push(n);
      }
      targets.forEach(([a, b], i) => {
        if (!alive[i]) return;
        for (let n = before; n < nx.length; n++) { const g = Math.hypot(a - nx[n], b - ny[n]); if (g < gap[i]) gap[i] = g, nearest[i] = n; }
        if (gap[i] < mesh * 0.72) alive[i] = false;
      });
    }
    // A branch is as thick as what it carries. The heaviest child carries on, the others leave it.
    const load = nx.map(() => 1), heir = nx.map(() => -1);
    for (let n = nx.length - 1; n > 0; n--) load[parent[n]] += load[n];
    for (let n = 1; n < nx.length; n++) if (heir[parent[n]] < 0 || load[n] > load[heir[parent[n]]]) heir[parent[n]] = n;
    for (let pass = 0; pass < 3; pass++) for (let n = 1; n < nx.length; n++) if (heir[n] > 0) nx[n] += 0.4 * ((nx[parent[n]] + nx[heir[n]]) / 2 - nx[n]), ny[n] += 0.4 * ((ny[parent[n]] + ny[heir[n]]) / 2 - ny[n]);
    const place = (n: number) => {
      const bow = 0.11 * height * noise(nx[n] * 1.5 + id * 5, ny[n] * 1.3) + 0.02 * noise(nx[n] * 9, ny[n] * 9 + id) - 0.16 * nx[n] * nx[n] / height;
      return foot.clone().addScaledVector(x, nx[n]).addScaledVector(y, ny[n]).addScaledVector(z, bow);
    };
    const radius = (n: number) => thick * (0.0115 + 0.0026 * load[n] ** 0.4), bend = (n: number) => 0.3 * (ny[n] / height) ** 2 * height, tone = 0.8 + 0.4 * r(1, 9), seats: Seat[] = [];
    for (let n = 1; n < nx.length; n++) {
      if (heir[parent[n]] === n && parent[n] !== 0) continue;
      const line = [parent[n]];
      for (let m = n; m > 0; m = heir[m]) line.push(m);
      const points = line.map(place);
      const radii = line.map((m, i) => (i === line.length - 1 ? 0.7 : 1) * radius(i ? m : n)), flex = line.map(bend);
      // The holdfast goes into the rock and spreads there.
      const base = parent[n] === 0;
      this.cord(base ? [foot.clone().addScaledVector(y, -0.1).addScaledVector(z, -0.2), ...points] : points, base ? [radii[0] * 2.2, radii[0] * 1.5, ...radii.slice(1)] : radii, base ? [0, ...flex] : flex, base ? 10 : 6, tone);
      for (let i = 1; i < line.length; i++) for (let k = 0; k < 3; k++) {
        const s = seats.length, f = (k + r(s, 20)) / 3, a = s * 2.4 + r(s, 21), p = points[i - 1].clone().lerp(points[i], f), out = z.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a)), way = points[i].clone().sub(points[i - 1]).normalize();
        out.addScaledVector(way, -out.dot(way)).normalize();
        if (load[line[i]] > nx.length * 0.4) continue;
        seats.push({ p: p.addScaledVector(out, radius(line[i]) * 0.7), up: out.addScaledVector(way, 0.35).normalize(), width: polyp * (0.75 + 0.5 * r(s, 22)), flex: bend(line[i - 1]) * (1 - f) + bend(line[i]) * f, tone: tone * (0.75 + 0.5 * r(s, 23)) });
      }
    }
    this.colony(seats, 0.45);
    return this;
  }

  /** A carpet or a cushion on the rock seen at x, y. The middle stands higher and opens outwards. */
  patch(x: number, y: number, size: number, width: number, { count = 60, dome = 0.5, spacing = 0.72 } = {}) {
    const id = this.colonies.length, r = (i: number, k: number) => unitAt(this.key + 31 * id + 3, i, k), centre = this.facade.at(x, y), seats: Seat[] = [];
    if (!centre) return this;
    for (let i = 0; i < count * 9 && seats.length < count; i++) {
      const a = 2 * PI * r(i, 0), q = sqrt(r(i, 1)), reach = size * (0.8 + 0.35 * sin(2 * a + id) + 0.2 * sin(5 * a + id * 2)), at = this.facade.at(x + cos(a) * q * reach, y + sin(a) * q * reach * 0.85);
      if (!at || at.p.distanceTo(centre.p) > size * 1.5) continue;
      const w = width * (0.72 + 0.5 * r(i, 2)) * (1 - 0.25 * q);
      if (seats.some((s) => s.p.distanceToSquared(at.p) < (spacing * (w + s.width) * 0.5) ** 2)) continue;
      const out = at.p.clone().sub(centre.p).multiplyScalar(1 / size), up = at.n.addScaledVector(out, 0.7 * dome).add(new Vector3(r(i, 3) - 0.5, r(i, 4) - 0.3, r(i, 5) - 0.3).multiplyScalar(0.55)).normalize();
      seats.push({ p: at.p, up, width: w, flex: 0, tone: 0.72 + 0.56 * r(i, 6) });
    }
    for (const s of seats) {
      const lift = s.width * 0.45 + dome * size * 0.42 * max(0, 1 - (s.p.distanceTo(centre.p) / size) ** 2), root = s.p.clone().addScaledVector(s.up, -0.06);
      s.p.addScaledVector(s.up, lift);
      if (lift > s.width * 0.6) this.cord([root, root.clone().lerp(s.p, 0.5), s.p.clone().addScaledVector(s.up, -s.width * 0.4)], [s.width * 0.42, s.width * 0.36, s.width * 0.35], [0, 0, 0], 8, s.tone);
    }
    this.colony(seats, 1);
    return this;
  }

  /** A soft coral: a swollen trunk that divides, and a bunch of polyps at the end of every branch. */
  soft(foot: Vector3, up: Vector3, height: number, polyp = 0.05) {
    const id = this.colonies.length, r = (i: number, k: number) => unitAt(this.key + 43 * id + 7, i, k), seats: Seat[] = [], tone = 0.85 + 0.3 * r(0, 0);
    let serial = 1;
    const grow = (from: Vector3, way: Vector3, length: number, radius: number, level: number, base: number) => {
      const n = serial++, side = new Vector3(r(n, 1) - 0.5, r(n, 2) - 0.5, r(n, 3) - 0.5), points = Array.from({ length: 7 }, (_, i) => from.clone().addScaledVector(way, (length * i) / 6).addScaledVector(side, length * 0.32 * (i / 6) ** 2)), flex = points.map((_, i) => 0.34 * (base + (length * i) / 6) ** 2 / height);
      this.cord(points, points.map((_, i) => radius * (1 - 0.42 * (i / 6)) * (1 + 0.16 * sin(i * 2 + n))), flex, level ? 7 : 12, tone * 1.1);
      const last = points[6], end = base + length;
      if (level === 2) {
        const bunch = height * (0.036 + 0.026 * r(n, 4)), shade = 0.7 + 0.6 * r(n, 9);
        for (let i = 0; i < 24; i++) {
          const h = 1 - (2 * (i + 0.5)) / 24, a = i * 2.4 + n, w = sqrt(1 - h * h), out = new Vector3(w * cos(a), h, w * sin(a));
          if (out.dot(way) < -0.55) continue;
          seats.push({ p: last.clone().addScaledVector(out, bunch), up: out, width: polyp * (0.8 + 0.45 * r(n * 40 + i, 5)), flex: 0.34 * end ** 2 / height, tone: tone * shade * (0.8 + 0.35 * r(n * 40 + i, 6)) * (0.8 + 0.3 * h) });
        }
        return;
      }
      const kids = level ? 5 : 8;
      for (let i = 0; i < kids; i++) {
        const t = level ? 0.35 + (0.65 * (i + 1)) / kids : 0.3 + (0.7 * (i + 1)) / kids, a = i * 2.4 + 6.28 * r(n, 7), { x, z } = this.frame(way, 0), open = 1.05 - 0.55 * t;
        const next = way.clone().addScaledVector(x, open * 1.1 * cos(a)).addScaledVector(z, open * sin(a)).normalize(), at = points[Math.round(t * 6)];
        grow(at, next, length * (level ? 0.52 : 0.5) * (0.8 + 0.4 * r(n * 9 + i, 8)), radius * 0.5, level + 1, base + length * t);
      }
    };
    grow(foot.clone().addScaledVector(up, -0.06), up.clone().normalize(), height * 0.62, height * 0.085, 0, 0);
    // The heart of the tree lies in its own shade: that is what gives it depth from afar.
    const heart = seats.reduce((c, s) => c.add(s.p), new Vector3()).divideScalar(seats.length || 1), reach = Math.max(...seats.map((s) => s.p.distanceTo(heart)));
    for (const s of seats) s.tone *= 0.3 + 0.85 * (s.p.distanceTo(heart) / reach) ** 1.4;
    this.colony(seats, 0.7);
    return this;
  }

  private colony(seats: Seat[], share: number) {
    if (!seats.length) return;
    // In a drawn order of their own, so that any first part of them is an even sample.
    const order = seats.map((s, i) => [unitAt(this.key + 5, i), s] as const).sort((a, b) => a[0] - b[0]).map(([, s]) => s);
    const seat = new InstancedBufferAttribute(new Float32Array(order.flatMap(({ p, width }) => [p.x, p.y, p.z, width])), 4), way = new InstancedBufferAttribute(new Float32Array(order.flatMap(({ up, flex }) => [up.x, up.y, up.z, flex])), 4), own = new InstancedBufferAttribute(new Float32Array(order.flatMap(({ tone }, i) => [tone, 6.283 * unitAt(this.key + 6, i)])), 2);
    const sphere = new Sphere().setFromPoints(order.map((s) => s.p));
    sphere.radius += 0.25;
    const [coarse, fine] = [false, true].map((detail) => {
      const base = shape(this.species.form, detail), geo = new InstancedBufferGeometry();
      geo.index = base.index;
      for (const name of ['position', 'normal', 'part']) geo.setAttribute(name, base.getAttribute(name));
      geo.setAttribute('seat', seat).setAttribute('way', way).setAttribute('own', own);
      geo.instanceCount = Math.ceil(order.length * (detail ? 1 : share));
      geo.boundingSphere = sphere;
      return geo;
    });
    const mesh = new Mesh(coarse, this.material);
    mesh.name = 'Polyps';
    this.group.add(mesh);
    this.colonies.push({ coarse, fine, mesh, centre: sphere.center, count: order.length });
  }

  private living() {
    const { tissue, polyp, tip, fill = 0.05, form } = this.species, mat = new MeshBasicNodeMaterial({ side: DoubleSide });
    const l: N = positionGeometry, part: N = attribute('part', 'vec2'), seat: N = attribute('seat', 'vec4'), way: N = attribute('way', 'vec4'), own: N = attribute('own', 'vec2'), n: N = attribute('normal', 'vec3');
    const up = way.xyz, side = normalize(up.cross(up.yzx.add(vec3(0.11, 0.23, 0)))), other = up.cross(side);
    // Polyps feel their neighbours: they close in drifts that cross the colony, and open again slowly.
    const clock = (seconds as N).mul(0.31).add(seat.x.mul(2.1)).add(seat.y.mul(1.3)), shut = wave(clock).max(0).pow(9).mul(0.55).add(wave(own.y.add((seconds as N).mul(0.9))).mul(0.06)).add(0.06);
    const reach = part.x.mul(part.y), open = float(1).sub(shut.mul(reach));
    const q = vec3(l.x.mul(open), l.y.add(shut.mul(reach).mul(0.1)), l.z.mul(open));
    const turn = (v: N): N => side.mul(v.x).add(up.mul(v.y)).add(other.mul(v.z));
    const drift = current(seat.xyz, false).mul(reach.mul(reach)).mul(form === 'cup' ? 1.6 : 0.5).add(turn(vec3(wave(clock.mul(5).add(own.y)), 0, wave(clock.mul(4).add(own.y.mul(2))))).mul(reach.mul(0.05)));
    mat.positionNode = seat.xyz.add(turn(q).add(drift).mul(seat.w)).add(sway(seat.xyz, way.w));
    const facing: N = (varying(turn(n)) as N).normalize();
    const arm = smoothstep(0.1, 0.4, part.y), colour = mix(mix(rgb(tissue), rgb(polyp), arm), rgb(tip), reach.mul(0.85)).mul(own.x);
    mat.colorNode = flesh(colour.mul(mix(float(0.62), float(1.12), part.x.max(part.y.mul(0.5)))), facing, fill);
    return mat;
  }

  /** Branches and trunks, one mesh for all the colonies. */
  mesh() {
    if (!this.body.count) return undefined;
    const geo = this.body.geometry(), a: N = attribute('traits', 'vec4'), p: N = positionGeometry, mat = new MeshBasicNodeMaterial({ side: DoubleSide });
    mat.positionNode = p.add(sway(p, a.w));
    const fine = grain(vec2(p.x.add(p.z).mul(5), p.y.mul(5))), pore = grain(vec2(p.x.add(p.z.mul(0.7)).mul(13), p.y.mul(13)));
    const n: N = normalize((normalWorld as N).add(vec3(fine.b.sub(0.5), fine.a.sub(0.5), pore.b.sub(0.5)).mul(0.9)));
    mat.colorNode = flesh(rgb(this.species.tissue).mul(fine.r.mul(0.7).add(0.65)).mul(pore.g.mul(0.5).add(0.75)).mul(a.z), n, this.species.fill ?? 0.05);
    const mesh = new Mesh(geo, mat);
    mesh.name = 'Coenenchyme';
    this.group.add(mesh);
    return geo;
  }

  focus(zoom: number, tier: Tier, eye?: Vector3) {
    for (const c of this.colonies) {
      const near = eye ? eye.distanceTo(c.centre) < 1.6 + c.fine.boundingSphere!.radius : zoom > 2.1;
      c.mesh.geometry = near ? c.fine : c.coarse;
      c.fine.instanceCount = Math.ceil(c.count * (tier === 'low' ? 0.6 : 1));
    }
  }
}
