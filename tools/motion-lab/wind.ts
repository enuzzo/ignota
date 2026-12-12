import { unitAt } from '../../src/genome/hash';

export interface Vec { x: number; y: number; z: number }
export interface Branch {
  stemIndex: number;
  /** Starts on the current stem, ends at the base of the blade. */
  path: Vec[];
  tip: Vec;
  width: number;
  /** Radians about the blade axis. */
  roll: number;
}
export interface Plant { stem: Vec[]; branches: Branch[]; wind: number }

const seed = 2102206390;
const tau = 2 * Math.PI;
const cycle = tau / 20;
const depth = -1.35;
const smooth = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

/** Dimensionless air speed along +X. The same travelling front drives the arrows and plants.
 * A light opening breeze, a strong gust at 9 seconds and a shorter gust near 16 seconds.
 * The field is periodic even at negative times, so the motion can be sampled in any order. */
export function wind(x: number, z: number, t: number): number {
  const u = t - x / 2.2 - .14 * Math.sin((z - depth) * 1.35);
  const phase = u - 20 * Math.floor(u / 20);
  const pulse = (peak: number, rise: number, fall: number) =>
    smooth(1 - Math.abs(phase - peak) / (phase < peak ? rise : fall));
  return .08 + .026 * Math.sin(cycle * 7 * u + z) + .012 * Math.sin(cycle * 13 * u - z * 2)
    + .28 * pulse(2.6, 1.25, 1.6) + .88 * pulse(9, 1.45, 1.92) + .67 * pulse(16, 1.06, 1.5);
}

// Causal impulse response of a damped oscillator, sampled every 1/24 s. Normalise
// for unit static gain. Cascading two responses models the petiole's extra lag
// without delaying its attachment point or storing any previous frame.
const rate = 24;
function response(hz: number, damping: number, seconds: number) {
  const curve = Array.from({ length: rate * seconds }, (_, i) => {
    const a = tau * hz * i / rate;
    return Math.exp(-damping * a) * Math.sin(a * Math.sqrt(1 - damping * damping));
  });
  const sum = curve.reduce((a, b) => a + b);
  return curve.map(x => x / sum);
}

function cascade(parent: number[], child: number[]) {
  const curve = new Float64Array(parent.length + child.length - 1);
  parent.forEach((x, i) => child.forEach((y, j) => { curve[i + j] += x * y; }));
  return curve;
}

// Node, signed reach, elevation, depth angle, full blade width.
type Shoot = [number, number, number, number, number];
function herb(x: number, length: number, bow: number, hz: number, shoots: Shoot[]) {
  const stem = response(hz, .54, 3);
  return {
    x, length, bow, stem,
    petiole: cascade(stem, response(1.2 + hz * .38, .67, 1)),
    shoots: shoots.map(([node, reach, elevation, depthAngle, width]) => {
      const key = node + 100 * Math.round(x);
      const phase = tau * unitAt(seed, key, 1);
      const beats = 48 + Math.floor(29 * unitAt(seed, key, 2));
      const side = Math.sign(reach);
      return {
        node, side, reach: Math.abs(reach), width, phase, beats,
        bearing: side * (90 - elevation) * tau / 360,
        skew: depthAngle * tau / 360,
        roll: .72 * (unitAt(seed, key, 3) - .5),
      };
    }),
  };
}

const bed = [
  herb(-2.85, 1.97, -.13, .78, [
    [4, .86, 5, -16, .36], [6, -.96, 12, 12, .44], [9, 1, 28, 11, .43],
    [12, -.85, 31, -9, .37], [16, .64, 59, -14, .28],
  ]),
  herb(0, 2.22, .09, .61, [
    [3, -.87, 7, -13, .37], [5, .95, 5, 11, .44], [7, -1.04, 21, 8, .47],
    [9, .88, 26, -7, .4], [11, -.92, 36, -17, .41], [14, .79, 41, 14, .32],
    [16, -.59, 66, 6, .26],
  ]),
  herb(2.85, 2.02, -.08, .69, [
    [4, -.94, 5, 14, .4], [6, 1.01, 17, -13, .47], [9, -.97, 23, -10, .42],
    [11, .9, 36, 6, .38], [13, -.72, 42, 11, .34], [16, .68, 57, -7, .28],
  ]),
];

/** Advance a fixed distance along a tangent. Bearing turns +Y towards +X. */
function advance(p: Vec, distance: number, bearing: number, skew = 0): Vec {
  const span = distance * Math.cos(skew);
  return {
    x: p.x + span * Math.sin(bearing),
    y: p.y + span * Math.cos(bearing),
    z: p.z + distance * Math.sin(skew),
  };
}

export function plants(t: number): Plant[] {
  return bed.map(plant => {
    let bend = 0, lag = 0;
    for (let i = 0; i < plant.petiole.length; i++) {
      const speed = wind(plant.x, depth, t - i / rate);
      // Branch buffeting grows much faster than leaf flutter with air speed.
      const load = speed ** (11 / 6);
      if (i < plant.stem.length) bend += load * plant.stem[i];
      lag += load * plant.petiole[i];
    }
    const stem = [{ x: plant.x, y: 0, z: depth }];
    // Integrate the slope of a quadratic + quartic bend in arc length. A rigid
    // foot, supple tip and constant segment lengths even at the crest.
    const tangent = (s: number) => plant.bow * Math.sin(tau * s) + .46 * bend * s * (.58 + .42 * s * s);
    for (let i = 0; i < 16; i++) stem.push(advance(stem[i], plant.length / 16, tangent((i + .5) / 16)));

    const branches = plant.shoots.map(leaf => {
      const { node, side, phase, width, skew, reach } = leaf;
      const path = [stem[node]];
      const parent = tangent(node / 16);
      const flex = lag * (side < 0 ? .18 : .26) * reach;
      const direction = (s: number) => parent + leaf.bearing - side * .44 * (1 - s) + flex * s * s;
      for (let i = 0; i < 5; i++) path.push(advance(path[i], .06 * reach, direction((i + .5) / 5), skew));

      // Wind at the actual petiole, independent of the camera. Individual leaves
      // start fluttering at different loads, then fold and quiet in strong gusts.
      const base = path[5];
      const speed = wind(base.x, base.z, t);
      const flutter = smooth((speed - .09 - .32 * Math.abs(skew)) / .2) * (1 - .68 * smooth((speed - .5) / .4));
      const beat = cycle * t * leaf.beats + phase + .48 * Math.sin(11 * cycle * t + phase);
      const roll = leaf.roll + side * .32 * speed + .43 * flutter * Math.sin(beat);
      const tip = advance(base, .7 * reach, direction(1) + .065 * flutter * Math.cos(beat), skew);
      return { stemIndex: node, path, tip, width, roll };
    });
    return { stem, branches, wind: wind(plant.x, depth, t) };
  });
}
