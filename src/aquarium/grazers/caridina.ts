import { Anatomy, type Muscle, type Point, type Skin, still, strength } from './anatomy';
import { PI, sin, cos, step } from '../nature/field';
import { chela, FEELER, heel, hip, socket, sole, type Spot } from './limbs';

const membrane: Skin = [3, 0, 0, 0.74],
  limb: Skin = [5, 0, 0, 0.79];
const beat = (a: number): Muscle => [0.47, 0.4, [0, 0.009 * a, 0.002 * a], [0, 0.003 * a, 0]];
const curl = (a: number): Muscle => [0.62, 1.14, [a * 0.018, a * 0.022, 0], [0, 0.004 * a, a * 0.019]];

// Axis points from the tail toward the rostrum. Length excludes the
// antennae. The six pleonal tergites overlap, with a deeper second skirt.
export function caridina(close: boolean) {
  const body = new Anatomy(close);
  const round = close ? 56 : 16;
  // Lateral landmarks in body lengths. Keep a low back, sloping
  // branchiostegite and a notch below the eye at the antennal spine.
  body.grid(round, close ? 46 : 12, (s, t) => {
    const a = 2 * PI * s,
      v = cos(a),
      side = sin(a);
    const front = step(0.66, 1, t),
      lip = step(0.91, 1, t);
    const upper = 0.254 + 0.012 * sin(PI * t) - 0.017 * front;
    const lower = 0.111 - 0.024 * sin(PI * t) + 0.063 * front;
    const fold = Math.exp(-((v + 0.33) ** 2) * 26);
    const gill = sin(t * PI) ** 2 * fold;
    const x = 0.011 + 0.298 * t + 0.016 * v * t - 0.019 * side * side * (1 - t) - 0.014 * lip * fold;
    const y = lower + (upper - lower) * (0.5 + 0.5 * v);
    const width = (0.061 + 0.017 * sin(PI * t) - 0.024 * front - 0.009 * lip) * (1 - 0.09 * v - 0.056 * gill);
    body.point(x, y, width * side, [1, t, v, 0.985 - 0.26 * lip - 0.12 * gill], beat(0.53));
  });
  body.ellipsoid([0.163, 0.142, 0], [0.101, 0.043, 0.042], [3, 0, 0, 0.84], beat(0.45), 12);
  // Join and shade the six overlapping abdominal plates independently.
  const x = [0.043, -0.021, -0.107, -0.178, -0.237, -0.292, -0.377];
  const height = [0.181, 0.176, 0.18, 0.182, 0.174, 0.16, 0.139];
  const depth = [0.069, 0.067, 0.073, 0.075, 0.063, 0.048, 0.028];
  const width = [0.058, 0.063, 0.066, 0.059, 0.043, 0.032, 0.019];
  for (let i = 0; i < 6; i++) {
    body.grid(round, close ? 10 : 4, (s, f) => {
      const a = s * PI * 2,
        v = cos(a),
        side = sin(a);
      const t = 1 - f;
      const u = (1 - t) * x[i] + t * x[i + 1];
      const centre = (1 - t) * height[i] + t * height[i + 1];
      const d = depth[i] * (1 - t) + t * depth[i + 1];
      const w = width[i] * (1 - t) + t * width[i + 1];
      const overlap = 0.006 * t - 0.006 * (1 - t) + 0.009 * (i === 1 ? 2 * t - 1 : 0) * side * side;
      const arch = sin(PI * t);
      const second = i === 1 ? 1 : 0;
      const skirt = Math.max(0, -v) * (0.009 + 0.008 * second) * step(5, 2, i);
      const flex = (i + t) / 6;
      const xx = u - overlap + v * (0.002 - 0.013 * step(1, 4, i)) - 0.006 * side * side + 0.008 * step(-0.5, -1, v);
      const yy = centre + v * (d + 0.003 * arch) - skirt;
      const zz = side * (w + 0.003 * arch + 0.003 * second) * (1 - 0.106 * v);
      body.point(
        xx,
        yy,
        zz,
        [2, (i + t) / 6, v, 0.749 + 0.251 * step(0.007, 0.138, t) * step(1, 0.901, t)],
        curl(0.64 * flex ** 2)
      );
    });
  }
  body.ellipsoid([-0.363, 0.14, 0], [0.031, 0.024, 0.018], [2, 0.968, 0.02, 0.907], curl(0.61), 9);
  // Paired exopods and endopods flank the tapered telson.
  for (let blade = -2; blade <= 2; blade++) {
    const side = Math.sign(blade),
      a = side * (Math.abs(blade) === 2 ? 0.703 : 0.321);
    const length = blade ? 0.143 : 0.146;
    body.grid(close ? 16 : 3, close ? 24 : 5, (s, t) => {
      const u = s * 2 - 1;
      const w = (blade ? 0.032 : 0.018) * (0.12 + 0.9 * sin(PI * t ** 1.34) ** 0.57);
      const span = length * t;
      const xx = -0.361 - span * cos(a) + u * w * sin(a);
      const zz = sin(a) * span + cos(a) * u * w;
      const yy = 0.14 - 0.082 * t + 0.036 * side * side * t + 0.033 * u * u * sin(t * PI) + 0.014 * sin(PI * t);
      body.point(xx, yy, zz, [7, u, t, blade ? 0.66 : 0.9], curl(0.61 + 0.73 * t));
    });
    if (close)
      for (let i = 0; i < 13; i++) {
        const u = i / 6 - 1,
          w = (blade ? 0.032 : 0.018) * 0.35;
        const x = -0.361 - length * 0.975 * cos(a) + u * w * sin(a);
        const y =
          0.14 - 0.082 * 0.975 + 0.036 * side * side * 0.975 + 0.033 * u * u * sin(PI * 0.975) + 0.014 * sin(PI * 0.975);
        const z = sin(a) * length * 0.975 + cos(a) * u * w;
        const hair = curl(1.34);
        body.strand(
          [
            [x, y, z],
            [x - 0.011 * cos(a), y - 0.005, z + 0.011 * sin(a) + 0.004 * u],
          ],
          [0.00072, 0.00012],
          [4, 0, 0, 0.58],
          [hair, hair],
          3
        );
      }
  }
  // Laterally compressed rostral keel and dorsal teeth.
  const keel = (t: number): Point => [0.217 + 0.215 * t, 0.237 - 0.028 * t + 0.006 * sin(t * 2 * PI), 0];
  body.grid(close ? 16 : 6, close ? 30 : 8, (s, t) => {
    const p = keel(t),
      a = s * 2 * PI;
    body.point(p[0], p[1] + cos(a) * (0.016 - 0.015 * t), sin(a) * (0.006 - 0.005 * t), [3, t, 0, 0.53], beat(0.53));
  });
  if (close)
    for (let i = 0; i < 14; i++) {
      const t = 0.13 + i * 0.059,
        p = keel(t);
      p[1] += 0.014 * (1 - t);
      body.strand([p, [p[0] + 0.009, p[1] + 0.007 - 0.003 * t, 0]], [0.0024, 0.00021], membrane, [beat(0.53), beat(0.53)], 5);
    }
  for (const side of [-1, 1]) {
    const eye: Point = [0.311, 0.23, 0.052 * side];
    body.strand([[0.266, 0.214, 0.018 * side], eye], [0.014, 0.011], [3, 0, 0, 0.44], [beat(0.53), beat(0.53)], 17);
    body.ellipsoid(eye, [0.0135, 0.013, 0.013], [6, 0, 0, 1], beat(0.53), 15);
    // The translucent antennal scale lies underneath the eyestalk.
    body.grid(close ? 14 : 4, close ? 26 : 7, (s, t) => {
      const a = s * 2 * PI,
        w = sin(PI * t) ** 0.76;
      body.point(
        0.275 + 0.149 * t,
        0.187 + 0.008 * sin(PI * t) + 0.007 * w * cos(a),
        side * (0.036 + 0.029 * t) + 0.018 * w * sin(a),
        [3, t, 0, 0.36],
        beat(0.6)
      );
    });
    if (close)
      for (let i = 0; i < 3; i++) {
        const base: Point = [0.234 - i * 0.019, 0.139, 0.028 * side];
        const m: Muscle = [3.6, i * 1.9 + side, [0.008, 0.01, 0], [0.004, 0, side * 0.006]];
        body.strand(
          [base, [0.295, 0.123 - i * 0.006, 0.036 * side], [0.334 + i * 0.013, 0.137 - 0.018 * i, 0.041 * side]],
          [0.008, 0.006, 0.00081],
          membrane,
          [beat(0.53), strength(m, 0.62), m]
        );
      }
    appendages(body, side);
  }
  return body.finish();
}

/** One limb of two links. Traits: how far along it (0 the root, 1 the joint, 2 the tip) and its side. */
function link(body: Anatomy, side: number, row: number, root: Spot, tip: Spot, pivot: Point, r: [number, number, number, number]): Muscle {
  const bind: Muscle = [-3, row, [...root] as Point, [...tip] as Point], c = body.count, samples = body.close ? 12 : 4;
  const points: Point[] = [], radii: number[] = [], poses: Muscle[] = [];
  for (let j = 0; j <= 2 * samples; j++) {
    const s = j / samples, a = s < 1 ? root : pivot, b = s < 1 ? pivot : tip, t = s < 1 ? s : s - 1;
    points.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t) as Point);
    // A lip at the joint, a waist after it, and the ring of the next joint half way down the second link.
    const ring = 0.0011 * cos(2 * PI * t) - 0.0009 * Math.exp(-((s - 1.1) ** 2) * 180) + (s > 1 ? 0.0009 * Math.exp(-((s - 1.52) ** 2) * 300) : 0);
    radii.push(Math.max((s < 1 ? r[0] + (r[1] - r[0]) * s : r[2] + (r[3] - r[2]) * t) + ring * (s < 1 ? 1 : 1 - t), 0.0006));
    poses.push(bind);
  }
  const sides = body.close ? 9 : 3;
  body.strand(points, radii, limb, poses, sides);
  // The shader moves the centre line and keeps the section: pigment and normals stay as at rest.
  for (let j = c; j < body.count; j++) {
    body.traits[j * 4 + 1] = Math.floor((j - c) / sides) / samples;
    body.traits[j * 4 + 2] = side;
  }
  if (body.close) {
    body.ellipsoid(pivot, [0.0057, 0.0052, 0.0057], [5, 1, side, 0.745], bind, 7);
    for (let j = 0; j < 6; j++) {
      const at = Math.round((1.2 + 0.116 * j) * samples) / samples, p = points[Math.round(at * samples)];
      body.strand([p, [p[0] - 0.007, p[1] - 0.004, p[2] + side * 0.008]], [0.00084, 0.00012], [5, at, side, 0.57], [bind, bind], 4);
    }
  }
  return bind;
}

function appendages(body: Anatomy, side: number) {
  // Long tactile flagella and shorter, forked antennules. The bend
  // propagates out along each strand with increasing amplitude.
  for (let i = 0; i < (body.close ? 4 : 2); i++) {
    const points: Point[] = [],
      radii: number[] = [],
      poses: Muscle[] = [];
    const n = body.close ? 61 : 9;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const reach = [0.727, 0.403, 0.292, 0.259][i];
      const h = [0.014, 0.123, 0.046, -0.051][i];
      const spread = [0.307, 0.132, 0.076, 0.181][i];
      points.push([
        0.291 + reach * t,
        0.18 + h * t + (0.059 - 0.009 * i) * sin(PI * t * 0.937),
        side * (0.042 + spread * t * (1.158 - 0.158 * t)),
      ]);
      radii.push(0.00149 * (1 - 0.61 * t) + 0.0048 * step(0.216, 0.051, t) * (0.86 + 0.14 * cos(t * 124)));
      // Turned about its socket by the shader, the far end later than the near one (limbs.ts).
      poses.push([-4, FEELER + (side > 0 ? 0 : 1), [[1, 0.62, 0.5, 0.34][i], t, side], [...socket(side)] as Point]);
    }
    body.strand(points, radii, [3, 1, 0, 0.64], poses, body.close ? 5 : 3);
  }
  // Two pairs of chelae and three of walking legs: two links each, set by the shader between
  // the joint at the body and the tip that limbs.ts gives.
  const right = side > 0 ? 0 : 1;
  for (let i = 0; i < 2; i++) {
    const root = heel(i, side), tip = chela(i, side);
    const bind = link(body, side, 6 + i * 2 + right, root, tip, [(root[0] + tip[0]) * 0.5, 0.075, side * 0.06], [0.0068, 0.0056, 0.0044, 0.0029]);
    // Two spoon-shaped fingers with a brush of hair.
    for (let j = 0; j < (body.close ? 9 : 2); j++) {
      const s = (j - (body.close ? 4 : 0.5)) / (body.close ? 4 : 0.5), finger = Math.abs(s) > 0.95 || Math.abs(s) < 0.1;
      body.strand(
        [tip as Point, [tip[0] + 0.008 + 0.005 * s, tip[1] - 0.007, tip[2] + 0.004 * s], [tip[0] + 0.014 + 0.009 * s, tip[1] - 0.018 - 0.003 * sin(j * 4.61), tip[2] + 0.006 * s]],
        finger ? [0.0024, 0.002, 0.0004] : [0.0009, 0.0007, 0.0002],
        [4, 2, side, 0.85],
        [bind, bind, bind],
        4
      );
    }
  }
  for (let i = 0; i < 3; i++) {
    const root = hip(i, side), foot = sole(i, side);
    body.strand([[root[0], 0.141, 0.027 * side], root as Point], [0.011, 0.007], limb, [still, still], 8);
    link(body, side, i * 2 + right, root, foot, [(root[0] + foot[0]) * 0.5, 0.103, side * 0.103], [0.0064, 0.0049, 0.0053, 0.001]);
  }
  // Five paired swimmerets fan from the abdomen in a travelling wave.
  for (let i = 0; i < 5; i++) {
    const x = 0.003 - i * 0.062,
      y = 0.135 - i * 0.003;
    // The hindmost pair strikes first, each a sixth of a beat before the one ahead of it.
    const pulse: Muscle = [-5, 1.05 * i + side * 0.12, [-0.03, 0.002, 0], [0, 0.017, 0.007 * side]];
    const a: Point = [x, y, (0.038 - i * 0.004) * side];
    const b: Point = [x - 0.028, y - 0.024, (0.041 - i * 0.004) * side];
    const c: Point = [x - 0.059, y - 0.056, (0.032 - i * 0.003) * side];
    body.strand([a, b, c], [0.009, 0.013, 0.0033], [3, 0, 0, 0.485], [still, strength(pulse, 0.48), pulse], 7);
    if (body.close)
      for (let j = 0; j < 5; j++) {
        body.strand(
          [b, [c[0] + 0.008 * (j - 2), c[1] - 0.009, c[2] + side * 0.004 * j]],
          [0.0021, 0.0006],
          membrane,
          [strength(pulse, 0.48), pulse],
          3
        );
      }
  }
}
