import { Anatomy, type Muscle, type Point, type Skin, still, strength } from './anatomy';
import { PI, sin, cos, step } from '../nature/field';

const membrane: Skin = [3, 0, 0, 0.74],
  milk: Skin = [4, 0, 0, 0.85],
  limb: Skin = [5, 0, 0, 0.79];
const beat = (a: number): Muscle => [0.47, 0.4, [0, 0.009 * a, 0.002 * a], [0, 0.003 * a, 0]];
const curl = (a: number): Muscle => [0.62, 1.14, [a * 0.018, a * 0.022, 0], [0, 0.004 * a, a * 0.019]];

// Axis points from the tail toward the rostrum. Length excludes the
// antennae. The six pleonal tergites overlap, with a deeper second skirt.
export function caridina(close: boolean) {
  const body = new Anatomy(close);
  const round = close ? 44 : 16;
  body.grid(round, close ? 28 : 12, (s, t) => {
    const a = s * PI * 2,
      v = cos(a),
      side = sin(a);
    const y = 0.202 - 0.054 * t + 0.014 * sin(PI * t);
    const base = 0.109 + 0.011 * sin(PI * t) - 0.055 * t ** 5;
    const width = 0.082 + 0.011 * sin(PI * t) - 0.046 * t ** 4;
    const lip = 0.018 * (1 - t) ** 10 + 0.009 * t ** 14;
    const x = -0.052 + 0.387 * t + 0.021 * v * t - 0.013 * side * side * (1 - t);
    const skirt = Math.max(0, -v);
    const low = skirt * 0.017 * step(0.31, 0.81, t);
    body.point(x, y + base * v + low, width * side * (0.981 - 0.119 * v), [1, t, v, 1 - lip * 19], beat(1));
  });
  // Tucked-in forebody visible between the first two pairs of legs.
  body.ellipsoid([0.163, 0.128, 0], [0.173, 0.061, 0.071], [1, 0.67, -0.84, 0.904], beat(1), 10);
  const x = [-0.008, -0.075, -0.153, -0.226, -0.286, -0.347, -0.415];
  const height = [0.211, 0.232, 0.231, 0.198, 0.157, 0.137, 0.114];
  const depth = [0.094, 0.094, 0.093, 0.083, 0.068, 0.052, 0.034];
  const width = [0.076, 0.081, 0.079, 0.068, 0.059, 0.049, 0.031];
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
      const overlap = 0.008 * t - 0.006 * (1 - t);
      const arch = sin(PI * t);
      const second = i === 1 ? 1 : 0;
      const skirt = Math.max(0, -v) * (0.026 + 0.013 * second) * step(5, 2, i);
      const flex = (i + t) / 6;
      const xx = u - overlap + v * (0.006 - 0.028 * step(1, 4, i)) - 0.009 * side * side;
      const yy = centre + v * (d + 0.008 * arch) - skirt;
      const zz = side * (w + 0.006 * arch + 0.007 * second) * (1 - 0.106 * v);
      body.point(
        xx,
        yy,
        zz,
        [2, (i + t) / 6, v, 0.749 + 0.251 * step(0.007, 0.138, t) * step(1, 0.901, t)],
        flex < 0.355 ? beat(1) : curl(0.17 + 0.83 * flex * flex)
      );
    });
  }
  body.ellipsoid([-0.387, 0.118, 0], [0.056, 0.038, 0.036], [2, 0.968, 0.02, 0.907], curl(0.978), 9);
  // Paired exopods and endopods flank the tapered telson.
  for (let blade = -2; blade <= 2; blade++) {
    const side = Math.sign(blade),
      a = side * (Math.abs(blade) === 2 ? 0.785 : 0.366);
    const length = blade ? 0.151 : 0.163;
    body.grid(close ? 8 : 3, close ? 13 : 5, (s, t) => {
      const u = s * 2 - 1;
      const w = (blade ? 0.033 : 0.024) * (0.12 + 0.9 * sin(PI * t ** 1.34) ** 0.57);
      const span = length * t;
      const xx = -0.385 - span * cos(a) + u * w * sin(a);
      const zz = sin(a) * span + cos(a) * u * w;
      const yy = 0.119 - 0.033 * t + 0.009 * side * side * t + 0.017 * u * u * sin(t * PI) - 0.01 * sin(t * PI);
      body.point(xx, yy, zz, [7, u, t, blade ? 0.66 : 0.9], curl(0.94 + 0.68 * t));
    });
  }
  // Toothed, translucent rostrum, about a third of carapace length.
  body.strand(
    [
      [0.244, 0.247, 0],
      [0.319, 0.215, 0],
      [0.383, 0.189, 0],
      [0.455, 0.183, 0],
    ],
    [0.029, 0.022, 0.011, 0.0016],
    [1, 0.9, 0.56, 0.81],
    Array(4).fill(beat(1))
  );
  if (close)
    for (let i = 0; i < 11; i++) {
      const f = i / 11,
        x = 0.297 + 0.149 * f,
        y = 0.214 + 0.041 * (1 - f) ** 2 - 0.03 * f;
      body.strand(
        [
          [x, y - 0.01, 0],
          [x + 0.016, y + 0.008, 0],
        ],
        [0.005, 0.0005],
        membrane,
        [beat(1), beat(1)],
        4
      );
    }
  for (const side of [-1, 1]) {
    const eye: Point = [0.311, 0.197, 0.064 * side];
    body.strand([[0.256, 0.187, 0.037 * side], eye], [0.026, 0.024], milk, [beat(1), beat(1)]);
    body.ellipsoid(eye, [0.024, 0.023, 0.024], [6, 0, 0, 1], beat(1), 11);
    appendages(body, side);
  }
  return body.finish();
}

function appendages(body: Anatomy, side: number) {
  const pair = side === 1 ? 0 : PI;
  // Long tactile flagella and shorter, forked antennules. The bend
  // propagates out along each strand with increasing amplitude.
  for (let i = 0; i < (body.close ? 4 : 2); i++) {
    const points: Point[] = [],
      radii: number[] = [],
      poses: Muscle[] = [];
    const n = body.close ? 25 : 9;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const reach = [0.727, 0.403, 0.292, 0.259][i];
      const h = [0.014, 0.123, 0.046, -0.051][i];
      const spread = [0.307, 0.132, 0.076, 0.181][i];
      points.push([
        0.304 + reach * t,
        0.156 + h * t + (0.125 - 0.022 * i) * sin(PI * t * 0.937),
        side * (0.042 + spread * t * (1.158 - 0.158 * t)),
      ]);
      radii.push(0.00206 * (1 - 0.56 * t) + 0.0067 * step(0.184, 0.04, t));
      const q = t ** 1.36;
      poses.push([
        0.34 + 0.093 * i + 0.034 * side,
        side * 0.937 + 1.52 * i - t * 1.37,
        [0, 0.103 * q + 0.006, 0.034 * q],
        [0.035 * q, 0.029 * q, side * 0.176 * q],
      ]);
    }
    body.strand(points, radii, [3, 1, 0, 0.854], poses, body.close ? 5 : 3);
  }
  // Two pairs of feeding chelae. Tips sweep the film, then return to
  // the mouth faster than the three walking pairs advance the animal.
  for (let i = 0; i < 2; i++) {
    const reach = 0.313 + 0.045 * i;
    const z = (0.041 + 0.024 * i) * side;
    const cycle: Muscle = [-2, pair + i * 2.88, [0.043, 0.05, -z * 0.28], [0.027, -0.014, 0.019 * side]];
    const heel: Point = [0.248 - i * 0.045, 0.091, 0.039 * side];
    const tip: Point = [reach, 0.067, z];
    body.strand(
      [heel, [0.227 - i * 0.038, 0.067, z], [0.284 + i * 0.009, 0.047, z * 1.07], tip],
      [0.012, 0.009, 0.009, 0.0055],
      limb,
      [beat(1), strength(cycle, 0.24), strength(cycle, 0.642), cycle]
    );
    for (let j = 0; j < (body.close ? 6 : 2); j++) {
      const s = (j - 2.5) / 3;
      body.strand(
        [tip, [reach + 0.018 + 0.009 * s, 0.051 + 0.004 * sin(j * 4.61), z + 0.006 * s]],
        [0.0033, 0.0012],
        milk,
        [cycle, cycle],
        4
      );
    }
  }
  for (let i = 0; i < 3; i++) {
    const start = 0.147 - i * 0.073;
    const reach = 0.203 - i * 0.151;
    const width = (0.116 + 0.012 * i) * side;
    const knee: Point = [start + 0.036 - 0.044 * i, 0.104 + 0.009 * i, width];
    const stepper: Muscle = [-1, pair + i * 2.69, [-0.059, 0, 0], [0, 0.023, side * 0.01]];
    const nodes: Point[] = [
      [start, 0.095, 0.042 * side],
      [start + 0.009, 0.067, 0.077 * side],
      knee,
      [reach - 0.007, 0.025, width * 1.521],
      [reach + 0.003, 0.003, width * 1.69],
    ];
    const joints = [beat(1), strength(stepper, 0.083), strength(stepper, 0.47), strength(stepper, 0.82), stepper];
    body.strand(nodes, [0.012, 0.0088, 0.0081, 0.0045, 0.0017], limb, joints, 7);
    if (body.close) {
      body.ellipsoid(knee, [0.009, 0.009, 0.009], milk, joints[2], 5);
      body.ellipsoid(nodes[3], [0.0055, 0.0054, 0.0057], milk, joints[3], 4);
    }
  }
  // Five paired swimmerets fan from the abdomen in a travelling wave.
  for (let i = 0; i < 5; i++) {
    const x = -0.048 - i * 0.059,
      y = 0.124 - i * 0.009;
    const pulse: Muscle = [2.14, 1.71 * i + side * 0.22, [0.028, 0.001, 0], [0, 0.011, 0.009 * side]];
    const a: Point = [x, y, 0.046 * side];
    const b: Point = [x - 0.028, y - 0.024, 0.056 * side];
    const c: Point = [x - 0.059, y - 0.056, 0.039 * side];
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
