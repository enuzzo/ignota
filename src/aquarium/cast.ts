import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three/webgpu';
import { sheet, stations, type Plate, type Rib } from './specimen';
import { face, profiles } from './face';

const { sin, cos, asin, sqrt, hypot, PI, min, max, abs } = Math;
const TAU = PI * 2;
const bell = (q: number) => Math.exp(-q * q);
const step = (a: number, b: number, x: number) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const stern = 0.8;

// Monotone cubic through unevenly spaced stations.
function curve(at: number[], values: number[]) {
  const n = at.length - 1;
  const slope = at.slice(1).map((v, i) => (values[i + 1] - values[i]) / (v - at[i]));
  const tangent = values.map((_, i) => {
    if (!i || i === n) return slope[i ? n - 1 : 0];
    const a = slope[i - 1], b = slope[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (u: number) => {
    let i = 0;
    while (i < n - 1 && u > at[i + 1]) i++;
    const d = at[i + 1] - at[i], t = min(1, max(0, (u - at[i]) / d)), f = t * t * (3 - 2 * t);
    return values[i] * (1 - f) + values[i + 1] * f + d * t * (1 - t) * ((1 - t) * tangent[i] - t * tangent[i + 1]);
  };
}

// Cast a swimming body from its plate. The attributes read by the motion keep the
// meaning they have in anatomy.ts. `skin` is the place on the plate. `organ` is, on the body, the way
// aft of the gill cover; in the eye, forward and up in radii.
// `aux` holds, on the body, how far a point follows the lower jaw and how deep in the mouth it lies.
export function cast(plate: Plate, girth: number[], level: 'macro' | 'near' | 'mid' | 'far', supple = 1, thread = 1, height = 1) {
  const macro = level === 'macro', near = level === 'near', far = level === 'far', detail = macro || near;
  const res = (a: number, b: number, c: number, d: number) => (macro ? a : near ? b : far ? d : c);
  const lines = profiles(plate, curve(plate.at, plate.upper), curve(plate.at, plate.lower)), { top, bottom } = lines;
  const breadthAt = curve(stations, girth);
  const [eyeX, eyeY, radius] = plate.eye;
  const position: number[] = [], along: number[] = [], sockets: number[] = [], aux: number[] = [],
    organ: number[] = [], skin: number[] = [], index: number[] = [], seams: number[] = [];

  function grid(m: number, n: number, sample: (s: number, t: number) => number | void, web = true) {
    const base = position.length / 3;
    for (let i = 0; i <= m; i++) {
      if (!web) seams.push(base + i * (n + 1), base + i * (n + 1) + n);
      for (let j = 0; j <= n; j++) {
        // How free of the flesh this point is. What lies in the flesh does not turn about the root of its ray.
        const free = sample(i / m, j / n) ?? 1;
        const root = 3 * (base + i * (n + 1)), own = position.length - 3;
        for (let k = 0; k < 3; k++) sockets.push(position[own + k] + (position[root + k] - position[own + k]) * free);
        if (!i || !j) continue;
        const d = base + i * (n + 1) + j, a = d - n - 2, b = a + 1, c = d - 1;
        index.push(a, b, c, b, d, c);
      }
    }
  }
  const place = (u: number, y: number) => [
    (plate.snout[0] - u * plate.unit) / sheet.width,
    (plate.snout[1] - y * plate.unit) / sheet.height,
  ];
  function vertex(u: number, y: number, z: number, h: number, x: number, b: number, region: number,
    film = 0, ray = 0, flap = 0, flutter = 0, uv = place(u, y)) {
    position.push(0.5 - u, y * height, z);
    along.push(max(0, min(1, u)), h);
    aux.push(film, ray, flap, flutter);
    organ.push(x, b, region);
    skin.push(uv[0], uv[1]);
  }
  function section(u: number) {
    const high = top(u), low = bottom(u);
    return { high, low, axis: (high + low) / 2, depth: max(0.0004, (high - low) / 2), breadth: 0.001 * breadthAt(u) };
  }
  // Slab-sided fish meet at a keel. Round-bodied ones keep an elliptical section. On the head the crown is
  // broader than the throat, which narrows to the isthmus between the gills, unless the animal lies on the bed.
  const middle = section(0.36);
  const keel = 0.47 + 0.27 * step(1.5, 4.2, middle.depth / middle.breadth);
  const { crown = 0.9 * keel, throat = 1.12 * keel } = plate.skull ?? {};
  const round = (h: number, u: number) =>
    max(0, 1 - h * h) ** (keel + ((h > 0 ? crown : throat) - keel) * step(plate.gill + 0.12, plate.gill * 0.7, u));
  const [aft, tilt, bow] = plate.cover ?? [plate.gill, 0.012, 0.075];
  const gillEdge = (h: number) => aft + tilt * h - bow * h * h;
  const cheek = (u: number, y: number, h: number, breadth: number) => {
    const orbit = hypot(u - eyeX, y - eyeY) / radius;
    const socket = radius * (0.075 * bell((orbit - 1.17) / 0.17) - 0.2 * bell(orbit / 0.9));
    const plateEdge = bell((u - gillEdge(h)) / 0.007) * (1 - h * h);
    return max(0.0002, breadth * (1 - 0.055 * plateEdge) + socket);
  };
  // Along back and belly the outermost pixels of the plate hold a trace of the backdrop, most of all on the
  // bare stalk of the tail: there the skin is drawn over the edge by as much. From in front a forehead shows
  // nothing but those pixels, so on the head more of them are left out, short of the rim of the eye.
  const margin = (u: number, h: number) => {
    const lid = sqrt(max(0, (1.25 * radius) ** 2 - (u - eyeX) ** 2));
    const room = !lid ? 1 : h > 0 ? top(u) - eyeY - lid : eyeY - lid - bottom(u);
    return 0.003 + 0.0015 * step(0.715, 0.735, u) + max(0, min(0.007, 0.5 * room - 0.003)) * step(plate.gill + 0.1, plate.gill * 0.6, u);
  };
  // A round back turned to the eye of the lens would show one row of those pixels over half its breadth. On the
  // head the plate is drawn over it more evenly instead, from the upper rim of the eye to the crown.
  const skinAt = (u: number, h: number): [number, number] => {
    const { axis, depth } = section(u), w = min(1, abs(h)), sign = Math.sign(h), near = step(1.6, 1.1, abs(u - eyeX) / radius);
    const lid = ((eyeY - axis) * sign + radius * 1.2 * sqrt(max(0, 1 - ((u - eyeX) / (1.6 * radius)) ** 2))) / depth;
    const from = max(0.3, min(0.92, 0.3 + (lid - 0.3) * near)), a = asin(from);
    const even = w > from ? w + 0.62 * step(plate.gill + 0.2, plate.gill * 0.8, u) * (from + ((1 - from) * (asin(w) - a)) / (PI / 2 - a) - w) : w;
    return [u, axis + sign * depth * even - h ** 5 * margin(u, h)];
  };
  const rings = res(20, 13, 6, 3), length = res(128, 74, 28, 14), columns = res(60, 36, 20, 12);
  const head = face(plate, lines, { top, bottom, breadth: (u) => section(u).breadth, round, skin: skinAt }, rings, res(7, 5, 2, 1));
  const pace = (s: number) => 0.42 * s + 0.58 * (0.5 - 0.5 * cos(PI * s));
  let start = 0;
  while (pace(start) * stern < head.end) start += 0.001;
  grid(length, columns, (s, t) => {
    const row = Math.round(s * length), turn = sin(t * TAU), side = Math.sign(cos(t * TAU));
    if (row <= rings) {
      const p = head.spot(row, turn);
      const dent = p.round * (cheek(p.u, p.y, p.h, 1) - 1);
      vertex(p.u, p.y, side * max(0, p.z + (p.inside ? 0 : dent)), p.h, p.u - gillEdge(p.h), 0, 0, 0, p.jaw, p.inside, 0, place(...p.skin));
      return;
    }
    const first = pace(start), run = (pace(start + ((1 - start) * (row - rings)) / (length - rings)) - first) / (1 - first);
    const u = head.end + (stern - head.end) * run;
    const { axis, depth, breadth } = section(u);
    const h = head.height(turn, u), y = axis + h * depth;
    const z = side * round(h, u) * cheek(u, y, h, breadth);
    const tip = step(0.765, stern, u) * h * h * 0.012;
    vertex(u - tip, y, z, h, u - gillEdge(h), 0, 0, 0, 0, 0, 0, place(u - tip, skinAt(u, h)[1]));
  }, false);
  // Seen edge on, along forehead and throat, a flat picture gives one row of pixels to the whole breadth of
  // the animal, and that reads as streaks. Where the plate is stretched so, the skin is taken from a little to
  // either side, as it changes across the body: the marks stay and the grain runs both ways again. The broader
  // the head, the farther a row runs and the more it takes to break it.
  const orbit = section(eyeX), broad = max(1, (1.25 * orbit.breadth) / orbit.depth);
  const span = (a: number, b: number) => [
    hypot(position[3 * a] - position[3 * b], position[3 * a + 1] - position[3 * b + 1], position[3 * a + 2] - position[3 * b + 2]),
    hypot((skin[2 * a] - skin[2 * b]) * sheet.width, (skin[2 * a + 1] - skin[2 * b + 1]) * sheet.height) / plate.unit,
  ];
  const stir = (x: number, y: number, f: number, turn: number, seed: number) => {
    const c = cos(turn) * f, d = sin(turn) * f, a = x * c - y * d, b = x * d + y * c;
    return [sin(a + 1.7 * sin(1.31 * b + seed)), sin(b + 1.7 * sin(1.31 * a + seed))];
  };
  const stretched = Array.from({ length: (length + 1) * (columns + 1) }, (_, i) => {
    const row = i - (i % (columns + 1)), j = i % (columns + 1);
    const [a, b] = span(i, row + ((j + columns - 1) % columns)), [c, d] = span(i, row + ((j + 1) % columns));
    return step(0.3, 0.8, 1 - (b + d) / max(1e-6, a + c));
  });
  stretched.forEach((stretch, i) => {
    const amount = stretch * broad;
    const across = position[3 * i + 2], over = position[3 * i] - 0.7 * abs(position[3 * i + 1]);
    const coarse = stir(across, over, 95, 0.7, 5), fine = stir(across, over, 330, 2.1, 9);
    skin[2 * i] += amount * (0.0046 * coarse[0] + 0.0021 * fine[0]);
    skin[2 * i + 1] += amount * (0.0014 * coarse[1] + 0.0006 * fine[1]);
  });

  // The cornea stands proud of the cheek. Its rim is sunk into the orbit at every angle.
  const eyeH = (eyeY - orbit.axis) / orbit.depth;
  // An eye at the very top of the head, a goby's, looks sideways from its own bump.
  const turret = 0.8 * step(0.69, 0.71, eyeH);
  for (const side of [-1, 1]) {
    grid(res(12, 9, 5, 3), res(36, 22, 12, 7), (s, t) => {
      const b = t * TAU * side, r = s * 1.06;
      const x = r * cos(b), y = r * sin(b);
      const u = eyeX - radius * x, v = eyeY + radius * y;
      const local = section(u);
      const flank = max(-1, min(1, (v - local.axis) / local.depth));
      const h = flank + (eyeH - flank) * turret;
      const dome = radius * (0.31 * sqrt(max(0, 1.2 - r * r)) - 0.075 - 0.045 * step(0.9, 1.06, r));
      const flesh = u < head.end && !turret ? head.cheek(u, v) : local.breadth * round(h, u);
      vertex(u, v, side * max(0.0001, flesh + dome), eyeH, x, y, 1);
    }, false);
    if (detail) grid(res(12, 7, 0, 0), res(34, 16, 0, 0), (s, t) => {
      const h = (2 * t - 1) * 0.79, u = gillEdge(h) - 0.059 * (1 - s);
      const { axis, depth, breadth } = section(u);
      const y = axis + h * depth, mask = sin(PI * t) * s * s;
      const z = round(h, u) * cheek(u, y, h, breadth) + mask * 0.0055 - 0.0017 * (1 - s);
      vertex(u, y, side * z, h, u - gillEdge(h), 0, 0, 0, 0, 0, mask, place(...skinAt(u, h)));
    });
    if (detail) for (const [bu, by, long, dip, splay, thick] of plate.barbels ?? []) {
      const z = head.cheek(bu, by) * 0.92, [lu, ly] = plate.mouth!.upper[0], skinned = place(lu + 0.012, ly + 0.7 * (section(head.end).axis - ly));
      const away = [cos(dip) * cos(splay), -sin(dip) * cos(splay), sin(splay)];
      grid(res(12, 7, 0, 0), res(9, 6, 0, 0), (s, t) => {
        // They hang from the lip, bend down by their own weight and end in a point.
        const b = t * TAU, r = thick * (1 - 0.72 * s) * sqrt(max(0, 1 - s ** 8)), reach = long * s;
        const x = away[0] * reach - 0.42 * long * s * s, y = away[1] * reach - 0.1 * long * sin(PI * s);
        vertex(bu - x + r * cos(b) * away[1], by + y + r * cos(b) * away[0], side * (z + away[2] * reach) + r * sin(b), 0,
          -0.2, 0, 0, 0, 0, 0, s * s, skinned);
      }, false);
    }
  }
  const opaque = index.length;

  // Interpolate between authored rays. Each may bend once.
  function spread(ribs: Rib[], s: number, t: number) {
    const q = s * (ribs.length - 1), i = min(ribs.length - 2, Math.floor(q)), f = q - i;
    const point = (r: Rib) => {
      if (r.length === 4) return [r[0] + (r[2] - r[0]) * t, r[1] + (r[3] - r[1]) * t];
      const a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t;
      return [a * r[0] + b * r[2] + c * r[4], a * r[1] + b * r[3] + c * r[5]];
    };
    const a = point(ribs[i]), b = point(ribs[i + 1]);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  }
  function web(ribs: Rib[], region: number, h: number, m: number, n: number, sink: [number, number], amount: number,
    lateral: (s: number, t: number) => number = () => 0) {
    grid(m, n, (s, t) => {
      let [u, y] = spread(ribs, s, t);
      // Only the root is drawn into the flesh, where the plate shows the same skin.
      u += sink[0] * (1 - t) ** 6;
      y += sink[1] * (1 - t) ** 6;
      // The last rays of some fins lie along the stalk of the tail and wear its skin. That much of
      // the web stays with the body, or the raised fin would carry shards of it away.
      const above = region === 2 ? y - top(u) : region === 3 ? bottom(u) - y : 1;
      const free = t && region !== 4 ? step(-0.005, 0.003, above) : 1;
      const ray = s * (ribs.length + 5);
      vertex(u, y, lateral(s, t) + (detail ? 0.0009 * cos(TAU * ray) * t : 0), region === 4 ? 2 * s - 1 : h,
        s, t, region, t, ray, 0, amount * supple * t * t * free);
      return free;
    });
  }
  for (const ribs of plate.dorsal)
    web(ribs, 2, 1, res(58, 34, 18, 11), res(14, 9, 5, 3), [0, -0.012], 0.018, (s, t) => 0.004 * t * t * sin(6 * s));
  web(plate.anal, 3, -1, res(50, 30, 16, 10), res(14, 9, 5, 3), [0, 0.012], 0.018, (s, t) => 0.004 * t * t * sin(5 * s + 1));
  if (plate.adipose && !far) web(plate.adipose, 7, 1, res(14, 9, 5, 0), 3, [0, -0.008], 0.004);
  web(plate.caudal, 4, 0, res(64, 38, 20, 12), res(16, 10, 6, 4), [-0.012, 0], 0.034, (s, t) => 0.002 * sin(12 * (2 * s - 1) + 2 * t) * t * t);
  for (const side of [-1, 1]) {
    const { pectoral } = plate, rays = pectoral.rays;
    grid(res(28, 18, 10, 6), res(14, 9, 5, 3), (s, t) => {
      const q = s * (rays.length - 1), i = min(rays.length - 2, Math.floor(q)), f = q - i;
      // Plate angles run downward. Ray 0 is the leading, upper ray.
      const angle = rays[i][0] * (1 - f) + rays[i + 1][0] * f;
      const length = (rays[i][1] * (1 - f) + rays[i + 1][1] * f) * t;
      const start = (s - 0.5) * 2 * pectoral.half;
      const px = pectoral.base[0] - (cos(angle) * length * pectoral.reach) / sheet.width;
      const py = pectoral.base[1] + ((sin(angle) * length + start * (1 - t)) * pectoral.reach) / sheet.height;
      const hinge = plate.gill + 0.006, root = section(hinge), h = pectoral.at;
      const reach = length * pectoral.length, droop = angle + 0.24;
      const splay = 0.42 + 0.1 * sin(PI * t);
      const u = hinge + 0.012 * s + reach * cos(droop) * 0.92;
      const y = root.axis + h * root.depth - start * pectoral.length * (1 - t) - reach * sin(droop);
      const z = root.breadth * round(h, hinge) - 0.004 + reach * splay;
      vertex(u, y, side * z, h, s, t, 5, t, s * 13, reach * 0.17, 0.01 * supple * t * t, [px, py]);
    });
    if (plate.pelvic && (!far || thread > 1))
      web(plate.pelvic, 6, -1, res(16, 11, 6, 4), res(24, 14, 7, 5), [0, 0.012], 0.01 * thread,
        (_, t) => side * (0.014 + (thread > 1 ? 0.07 : 0.042) * t));
  }

  const geometry = new BufferGeometry();
  geometry.setIndex(index);
  geometry.addGroup(0, opaque, 0);
  geometry.addGroup(opaque, index.length - opaque, 1);
  for (const [name, values, size] of [['position', position, 3], ['socket', sockets, 3], ['along', along, 2],
    ['aux', aux, 4], ['organ', organ, 3], ['skin', skin, 2]] as [string, number[], number][])
    geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal, v = new Vector3(), w = new Vector3();
  for (let i = 0; i < seams.length; i += 2) {
    v.fromBufferAttribute(normal, seams[i]).add(w.fromBufferAttribute(normal, seams[i + 1])).normalize();
    normal.setXYZ(seams[i], v.x, v.y, v.z);
    normal.setXYZ(seams[i + 1], v.x, v.y, v.z);
  }
  return geometry;
}
