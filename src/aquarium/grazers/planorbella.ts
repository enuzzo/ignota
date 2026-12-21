import { Anatomy, type Muscle, type Point, strength } from './anatomy';
import { PI, sin, cos, step } from '../nature/field';

// The outer whorl passes over the head and descends towards the
// substrate. The aperture opens down the tangent, around the mantle.
export function planorbella(close: boolean) {
  const body = new Anatomy(close);
  const tau = 2 * PI,
    rings = close ? 64 : 16;
  const end = -2.697;
  const head: Muscle = [0.297, 1.86, [0.014, 0.016, 0.01], [0.007, 0.006, 0.032]];
  const shell = (arc: number, angle: number, lip = 1): Point => {
    const v = cos(angle),
      side = -sin(angle);
    const edge = step(-0.94, 0, arc);
    const theta = end - arc + 0.068 * v + 0.022 * sin(2 * angle) - 0.19 * side * side * edge + 0.052 * side * edge;
    const growth = Math.exp(arc * 0.12);
    const bulge = 1 + 0.032 * edge;
    const radial = growth * (0.36 + 0.232 * v * lip * bulge);
    const thickness = 0.202 * growth ** 0.72 * (1 + 0.056 * v) * lip * bulge;
    // The two faces of a ramshorn have different recess depths.
    const z = side * thickness - 0.058 * (1 - growth) + 0.013 * edge;
    const x = -0.133 - radial * cos(theta);
    const y = 0.561 + radial * sin(theta);
    return [x, y - 0.148 * z, z + 0.148 * (y - 0.29)];
  };
  body.grid(rings, close ? 588 : 138, (s, t) => {
    const arc = -tau * 4.31 * (1 - t) ** 1.46;
    const relief = 1 + 0.0013 * sin(arc * 103 + sin(s * tau) * 2.6);
    body.point(...shell(arc, s * tau, relief), [1, arc, s, 0.3 + 0.7 * Math.exp(0.13 * arc)]);
  });
  body.grid(rings, close ? 14 : 4, (s, t) => {
    const p = shell(0.018 * sin(t * PI), s * tau, 1 - 0.025 * t + 0.012 * sin(t * PI));
    body.point(...p, [2, t, s, 0.88]);
  });
  // A dark mantle skirt lies beneath the lip. Recess it into the
  // aperture, letting the flexible neck emerge through its centre.
  body.grid(rings, close ? 18 : 5, (s, t) => {
    const p = shell(-0.025, s * tau, 0.966);
    const r = 1 - t;
    body.point(0.176 + (p[0] - 0.176) * r, 0.289 + (p[1] - 0.289) * r, 0.006 + (p[2] - 0.006) * r, [
      7,
      0.08 * t,
      cos(s * tau),
      1,
    ]);
  });
  // Rolled mantle margin linking the flexible neck to the rigid lip.
  body.grid(close ? 15 : 6, rings, (u, t) => {
    const a = t * tau,
      p = shell(-0.038, a, 0.889 + 0.073 * cos(tau * u));
    body.point(p[0] + 0.014 * sin(tau * u), p[1] - 0.009 * sin(tau * u), p[2], [7, 0.52 + 0.4 * sin(tau * u), cos(a), 0.975]);
  });
  // Continuous mantle, neck and bilobed snout. The travelling flexion
  // fades to zero inside the aperture.
  body.grid(close ? 54 : 18, close ? 80 : 26, (s, t) => {
    const a = s * tau,
      v = cos(a),
      side = sin(a);
    const neck = step(0.2, 0.64, t),
      cheek = step(0.58, 0.84, t);
    const taper = Math.sqrt(Math.max(0, 1 - t ** 14));
    const fullness = step(0, 0.3, t) ** 0.49;
    const w = (0.129 - 0.044 * neck + 0.044 * cheek + 0.086 * sin(PI * t) ** 3) * taper * fullness;
    const top = 0.08 + 0.395 * fullness - 0.25 * step(0.532, 0.804, t) - 0.11 * step(0.78, 1, t);
    const low = 0.048 - 0.024 * cheek;
    const y = low + (top - low) * (0.5 + 0.5 * v * taper);
    const lobes = 0.022 * sin(PI * side) ** 2 * step(0.86, 0.99, t) * taper;
    const x = -0.249 + 0.817 * t - 0.027 * side * side * cheek * taper + 0.012 * v * (1 - neck) * fullness + lobes;
    const folded = 1 + 0.02 * sin(46 * t + 2 * v) * sin(PI * t);
    body.point(x, y, side * w * folded, [4, t, v, 0.958], strength(head, step(0.38, 0.84, t)));
  });
  body.grid(close ? 44 : 14, close ? 86 : 23, (s, t) => {
    const a = tau * s,
      v = cos(a),
      l = sin(a);
    const x = -0.36 + 0.897 * t;
    const w = (0.046 + 0.116 * t) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 8));
    const margin = 0.002 * sin(42 * t + l) * l * l * sin(t * PI);
    const thickness = 0.018 * sin(t * PI) ** 0.4 + 0.035 * sin(PI * t) ** 0.7;
    const y = 0.002 + thickness * (1 + v) ** 1.7 * 0.56;
    const pulse: Muscle = [-1, -t * 25, [-0.008, 0.001, 0], [0.004, 0.0014, 0.003 * l]];
    body.point(x, y, (w + margin) * l * (1 - 0.28 * v), [3, t, v, 0.949], pulse);
  });
  for (const side of [-1, 1]) {
    // Low oral lobes and the small eyes just medial to each feeler.
    // The snout is part of the neck surface so the mouth has no seam.
    const base: Point = [0.421, 0.156, side * 0.103];
    body.ellipsoid(base, [0.029, 0.021, 0.022], [4, 0.84, 0.6, 0.94], head, 11);
    body.ellipsoid([0.418, 0.169, side * 0.119], [0.009, 0.009, 0.008], [6, 0, 0, 1], head, 10);
    const points: Point[] = [],
      radii: number[] = [],
      poses: Muscle[] = [];
    const n = close ? 41 : 12;
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      points.push([
        0.412 + (0.34 + 0.036 * side) * t + 0.026 * sin(PI * t),
        0.152 + 0.216 * t + 0.042 * sin(4 * t + side * 0.83) * t,
        side * (0.101 + 0.236 * t + 0.045 * sin(PI * t)),
      ]);
      radii.push(0.0015 + 0.014 * (1 - t) ** 1.64);
      poses.push([
        0.297,
        1.86 - t * (1.13 + 0.81 * side),
        [0.014 - 0.052 * t * t, 0.016 + 0.105 * t * t, 0.01 + 0.101 * side * t * t],
        [0.007 + 0.031 * t, 0.006 + 0.073 * side * t, 0.032 + 0.081 * side * t * t],
      ]);
    }
    body.strand(points, radii, [5, 0.78, 0.46, 0.79], poses, 10);
  }
  return body.finish();
}
