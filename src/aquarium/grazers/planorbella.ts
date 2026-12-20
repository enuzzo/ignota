import { Anatomy, type Muscle, type Point, type Skin, strength } from './anatomy';
import { PI, sin, cos, step } from '../nature/field';

// A nearly planar left-handed coil. The section expands exponentially,
// and each successive whorl just laps the last one. The displaced axis
// leaves the umbilicus deeper on one side of the adult shell.
export function planorbella(close: boolean) {
  const body = new Anatomy(close);
  const breath: Muscle = [0.218, 0.46, [0.004, 0.0023, 0.0017], [0, 0, 0.0027]];
  const end = -1.014;
  const turns = 3.88;
  const tau = 2 * PI;
  const point = (theta: number, ang: number, lip = 1): Point => {
    const growth = Math.exp((theta - end) * 0.1811);
    const flared = step(end - 0.612, end, theta);
    const stria = 0.997 + 0.0024 * sin(63 * theta + 1.74 * sin(theta * 7.3) + cos(ang));
    const flare = lip * (1 + 0.057 * flared) * stria;
    const radial = growth * (0.416 + 0.222 * cos(ang) * flare);
    const depth = 0.207 * growth ** 0.769 * sin(ang) * flare;
    const x = -0.106 + radial * cos(theta);
    const y = 0.562 + radial * sin(theta);
    const z = depth - 0.052 * (1 - growth) + 0.013 * sin(theta) * growth + 0.02 * flared * cos(ang);
    return [x, y, z];
  };
  const sweep = close ? 524 : 119;
  const rings = close ? 34 : 12;
  body.grid(
    rings,
    sweep,
    (s, t) => {
      const angle = s * tau,
        theta = end - tau * turns * (1 - t) ** 1.377;
      const size = Math.exp((theta - end) * 0.1811);
      const position = point(theta, angle);
      body.point(...position, [1, theta - end, s, Math.min(1, 0.33 + 0.83 * size ** 0.437)], breath);
    },
    true
  );
  body.grid(
    rings,
    close ? 9 : 3,
    (s, t) => {
      const taper = 1 - 0.087 * t + 0.04 * sin(t * PI);
      const pos = point(end + 0.035 * sin(PI * t), s * tau, taper);
      body.point(...pos, [2, t, s, 0.897], breath);
    },
    true
  );

  // Pedal folds alternate contact at the sole. Taller tissue is carried
  // forward with a slightly smaller excursion than the foot margin.
  body.grid(close ? 23 : 11, close ? 62 : 19, (s, t) => {
    const a = s * tau;
    const alpha = sin(PI * t) ** 0.558;
    const edge = 0.009 + 0.027 * step(0.73, 0.97, t);
    const x = -0.42 + 0.966 * t;
    const width = alpha * (0.079 + 0.083 * t) + edge;
    const thickness = 0.017 + 0.034 * alpha + 0.049 * step(0.51, 0.83, t);
    const y = 0.006 + thickness * (1 + cos(a));
    const pulse: Muscle = [-1, -t * 22, [-0.017, 0.002, 0], [0.006, 0.007, 0.008 * sin(a)]];
    body.point(x, y, width * sin(a) * (1 - 0.221 * cos(a)), [3, t, cos(a), 0.945], pulse);
  });
  const head: Muscle = [0.315, 1.86, [0.012, 0.023, 0.009], [0.011, 0.002, 0.038]];
  const neck: Skin = [4, 0.54, 0.42, 0.963];
  body.ellipsoid([0.144, 0.205, 0], [0.237, 0.154, 0.152], neck, breath, 16);
  body.ellipsoid([0.341, 0.156, 0], [0.176, 0.131, 0.141], neck, strength(head, 0.46), 15);
  body.ellipsoid([0.46, 0.131, 0], [0.134, 0.101, 0.143], [4, 0.92, 0.67, 0.931], head, 15);
  for (const side of [-1, 1]) {
    // Eyes sit by the bases of the two tactile tentacles.
    const stalk: Point = [0.426, 0.198, side * 0.119];
    const ocular: Point = [0.439, 0.209, side * 0.139];
    body.ellipsoid([0.513, 0.092, side * 0.074], [0.093, 0.053, 0.082], [5, 0.83, 0.23, 0.926], head, 11);
    body.ellipsoid(stalk, [0.043, 0.038, 0.036], [4, 0.86, 0.57, 0.938], head, 9);
    body.ellipsoid(ocular, [0.017, 0.018, 0.017], [6, 0, 0, 1], head, 9);
    const points: Point[] = [],
      radii: number[] = [],
      poses: Muscle[] = [];
    const n = close ? 32 : 10;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const reach = side > 0 ? 0.336 : 0.268;
      points.push([
        0.452 + reach * t + 0.041 * sin(PI * t),
        0.187 + 0.226 * t + 0.028 * sin(4.88 * t + side),
        side * (0.091 + 0.193 * t),
      ]);
      radii.push(0.0024 + 0.0176 * (1 - t) ** 1.48);
      poses.push([
        0.315,
        1.86 - 0.937 * t + side * 0.692 * t,
        [0.012 - 0.091 * t * t, 0.023 + 0.138 * t * t, 0.009 + 0.103 * side * t],
        [0.011 + 0.024 * t, 0.002 + 0.078 * side * t, 0.038 + 0.093 * side * t * t],
      ]);
    }
    body.strand(points, radii, [5, 0.72, 0.61, 0.851], poses, 8);
  }
  return body.finish();
}
