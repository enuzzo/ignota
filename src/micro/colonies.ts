import { Vector3 } from 'three/webgpu';
import type { Genome } from '../genome/genome';
import { mixSeeds, unitAt } from '../genome/hash';
import type { Tissue } from './tissue';

const { sin, cos, PI, exp, sqrt } = Math;
const tau = 2 * PI;
const bump = (x: number) => exp(-x * x);
const zAxis = new Vector3(0, 0, 1);

// Longitudinal sections share their perimeter, with one welded vertex at each pole.
function sections(s: Tissue, rows: number, sides: number, emit: (t: number) => (angle: number) => number) {
  let prev: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const row = emit(j / rows);
    const next = Array.from({ length: j === 0 || j === rows ? 1 : sides }, (_, i) => row(tau * i / sides));
    if (j) for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      if (j > 1) s.tri(prev[i], prev[k], next[i % next.length]);
      if (j < rows) s.tri(prev[k % prev.length], next[k], next[i]);
    }
    prev = next;
  }
}

// A shallow arc of daughters. The wrinkled septum around each one pinches
// again at the crown, opening into a ruffled funnel with a dark floor.
function chain(s: Tissue, g: Genome, key: number) {
  const p = g.plan;
  const count = 5 + Math.floor(p.count * 6);
  const r = Array.from({ length: count }, (_, i) => .16 * (.85 + .24 * unitAt(key, i)) *
    (i === count - 1 || i === 0 ? .74 + .22 * p.flare : 1));
  const centres = [new Vector3()];
  for (let i = 1; i < count; i++) {
    const t = (i - 1) / (count - 2);
    // Limit the bend per daughter so a short chain cannot fold back on itself.
    const bend = p.curve > .5 ? (i - count * .5) * (2.6 + 2.2 * p.whorl) / (count - .55)
      : (.59 + .62 * p.whorl) * Math.min(1, (count - 2) / 4.5) * cos(t * tau + p.lean * 2);
    const a = bend + .17 * unitAt(key, i, 1) - .24;
    const step = (r[i] + r[i - 1]) * .969;
    centres.push(centres[i - 1].clone().add(new Vector3(cos(a) * step, sin(a) * step, 0)));
  }
  const mean = centres.reduce((acc, v) => acc.add(v), new Vector3()).divideScalar(count);
  const folds = 5 + Math.floor(5 * p.ribs);
  for (let i = 0; i < count; i++) {
    const c = centres[i].sub(mean), size = r[i];
    const h = size * (.8 + .23 * p.tall);
    const scale = new Vector3(size, size, h);
    c.z = h * .94;
    if (i === Math.floor(count / 2)) s.focus.copy(c);
    const phase = unitAt(key, i, 3) * tau;
    const axis = new Vector3(.41 * cos(phase), .35 * sin(phase) - .23, 1).normalize();
    const x = new Vector3().crossVectors(new Vector3(0, 1, 0), axis).normalize();
    const y = new Vector3().crossVectors(axis, x);
    const offset = (a: number) => x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a));
    const seam = .45 + .07 * unitAt(key, i, 4);
    const sway = (u: number) => .14 * Math.max(0, (u - .25) / .75) ** 2;
    sections(s, 54, 48, t => {
      const u = PI * t;
      s.part(sway(-cos(u)));
      const crown = bump((t - .85) / .064), throat = bump((1 - t) / .122);
      return a => {
        const pleat = cos(folds * a + t * (2 + 4 * p.lean) + .34 * sin(3 * a));
        const q = t - seam - .033 * sin(2 * a + phase) * sin(u);
        const cleft = bump(q / .026), lip = bump((Math.abs(q) - .042) / .02);
        const width = sin(u) * (1 + .026 * pleat + .016 * sin(3 * a + phase) - .085 * cleft + .029 * lip);
        const z = -cos(u) + crown * (.14 + .076 * pleat) - (.37 + .31 * p.skirt) * throat;
        const pos = offset(a).multiplyScalar(width).addScaledVector(axis, z).multiply(scale).add(c);
        pos.z = Math.max(.001, pos.z);
        const colour = .1 + .18 * i / count + .17 * pleat * pleat + 1.69 * crown + .58 * lip;
        return s.vertex(pos, colour, Math.max(.07, 1 - .55 * cleft - .9 * throat + .13 * pleat));
      };
    });
    // Short fused papillae between the pleats.
    for (let k = 0; k < folds * 3; k++) {
      const a = tau * k / (folds * 3) + phase;
      const u = .46 + .39 * unitAt(key, 100 * i + k, 5);
      const n = offset(a).multiplyScalar(sqrt(1 - u * u)).addScaledVector(axis, u);
      const centre = n.clone().multiplyScalar(.983).multiply(scale).add(c);
      const d = size * (.037 + .065 * unitAt(key, 100 * i + k, 6));
      s.part(sway(u));
      s.ball(centre, new Vector3(d, d, d * 1.24), .6 + 1.4 * unitAt(key, 100 * i + k, 7), 7, 4, n);
    }
    s.part(0);
    // A length of shared wall between adjacent cells.
    if (i) {
      const a = centres[i - 1];
      const blend = (t: number) => a.clone().lerp(c, t);
      s.tube([blend(.29), blend(.43), blend(.5), blend(.57), blend(.71)],
        [.55, .35, .29, .35, .55].map(x => x * Math.min(size, r[i - 1])), [.16, .5, 1.6, .5, .16], 14);
    }
  }
}

// A rod settling onto the film. The axis bends within the plane. Threads
// leave the underside and spread onto it, the loose ends curling back up.
function rod(s: Tissue, g: Genome, key: number) {
  const p = g.plan;
  const R = .2 + .117 * p.flare, L = .73 + .15 * p.tall;
  const n = 6 + Math.floor(7 * p.ribs);
  const furrow = p.oddity > .55 ? .34 + .27 * p.skirt : .048 + .066 * p.skirt;
  const seam = .34 * (p.gap - .5);
  const bend = (p.curve - .5) * .53;
  const spine = (x: number) => new Vector3(L * x, bend * (x * x - .42) + .061 * sin(3 * x + p.lean * 4), .938 * R);
  s.focus.copy(spine(0));
  const lateral = (x: number) => new Vector3(-2 * bend * x - .183 * cos(3 * x + p.lean * 4), L, 0).normalize();
  const size = (x: number) => R * sqrt(Math.max(0, 1 - x ** 6)) * (1 - .09 * x - furrow * bump((x - seam) / .085));
  const relief = (x: number, a: number) => {
    const belt = bump((Math.abs(x - seam) - .107) / .033);
    const q = a * n + .83 * sin(4 * x + 2 * a) + (5 + p.whorl * 16) * x;
    const ridge = (.5 + .5 * cos(q)) ** 4;
    const rumple = sin(17 * x + 3 * a) * cos(12 * x - 7 * a);
    return { ridge, rumple, belt, scale: 1 + .059 * ridge + .028 * rumple + .055 * belt };
  };
  sections(s, 118, 68, t => {
    const x = -cos(t * PI), c = spine(x), side = lateral(x), radius = size(x);
    return a => {
      const cleft = bump((x - seam) / .038);
      const { belt, ridge, rumple, scale } = relief(x, a);
      const d = radius * scale;
      const pos = c.clone().addScaledVector(side, cos(a) * d).addScaledVector(zAxis, sin(a) * d);
      pos.z = Math.max(.001, pos.z);
      const flush = bump((x - .84) / .18);
      const pigment = .16 + .26 * ridge + 1.45 * belt + 1.7 * flush + .15 * rumple;
      return s.vertex(pos, pigment, .87 + .13 * ridge - .51 * cleft + .075 * rumple);
    };
  });
  // Raised fields of blisters grade into fine grains towards the poles.
  for (let i = 0; i < 260; i++) {
    const x = 1.92 * (unitAt(key, i, 10) - .5);
    if (Math.abs(x - seam) < .13) continue;
    const a = tau * unitAt(key, i, 11);
    const n = lateral(x).multiplyScalar(cos(a)).addScaledVector(zAxis, sin(a));
    const v = spine(x).addScaledVector(n, size(x) * (relief(x, a).scale - .01));
    if (v.z < .045) continue;
    const d = (.006 + .018 * unitAt(key, i, 12) ** 3) * (1 - .44 * Math.abs(x));
    s.ball(v, new Vector3(d, 1.35 * d, d), .28 + .6 * unitAt(key, i, 13), 7, 4, n);
  }
  const count = 18 + Math.floor(23 * p.fringe);
  for (let i = 0; i < count; i++) {
    const x = 1.85 * ((i + unitAt(key, i, 16)) / count - .5), sign = i % 2 ? 1 : -1;
    if (Math.abs(x - seam) < .105) continue;
    const q = lateral(x).multiplyScalar(sign);
    const root = spine(x).addScaledVector(q, .77 * size(x));
    root.z -= .42 * size(x);
    const phase = tau * unitAt(key, i, 14);
    const reach = (.27 + .35 * p.reach) * (.43 + .72 * unitAt(key, i, 15));
    const sweep = .25 * x + .58 * sin(phase) - .24;
    const path = [], widths = [], colours = [];
    for (let j = 0; j <= 28; j++) {
      const t = j / 28;
      const pos = root.clone().addScaledVector(q, reach * t * (.86 - .12 * t));
      pos.x += t * reach * (sweep * (.35 + .65 * t) + .098 * sin(phase + 5 * t));
      pos.z = .009 + (root.z - .009) * (1 - t) ** 4 + .017 * (1 + cos(phase + 5 * t)) * t;
      path.push(pos);
      widths.push(j === 28 ? 0 : .0055 + .012 * (1 - t) ** 3);
      colours.push(.28 + t * (1.65 + .26 * cos(phase)));
    }
    s.tube(path, widths, colours, 6, t => .25 * t * t);
  }
  const pole = spine(-1);
  tassel(s, key, pole, -1, 4 + Math.floor(p.skirt * 6), .65 + .46 * p.reach, true);
}

// Polar tufts share a sweep but diverge, each taking a different helical path.
function tassel(s: Tissue, key: number, c: Vector3, sign: number, count: number, reach: number, grounded = false) {
  for (let i = 0; i < count; i++) {
    const phase = tau * i / count + .27 * unitAt(key, i, 21);
    const path = [], widths = [], colours = [];
    const length = reach * (.64 + .39 * unitAt(key, i, 22));
    const twist = 3.7 + unitAt(key, i, 23) * 3.4;
    for (let j = 0; j <= 46; j++) {
      const t = j / 46;
      const a = phase + t * twist;
      const wave = sin(t * 8 + .38 * cos(phase));
      const spread = .013 + .134 * t;
      const v = new Vector3(sign * (length * t - (grounded ? .032 : 0)),
        spread * cos(a) + .096 * wave * t, spread * sin(a) + .046 * t * cos(t * 8));
      v.add(c);
      if (grounded) v.z = Math.max(.018, v.z - .1 * t);
      path.push(v);
      widths.push(j === 46 ? 0 : .005 + .007 * (1 - t) ** 3);
      colours.push(1.89 + .48 * sin(phase + 3 * t));
    }
    s.tube(path, widths, colours, 7, t => t * t);
  }
}

// A spiral cell. A second, shallow ridge follows the exposed outer
// bend. Each tuft starts just inside the rounded end of the cell.
function helix(s: Tissue, g: Genome, key: number) {
  const p = g.plan;
  const turns = 1.52 + 1.66 * p.whorl, amplitude = .19 + .131 * p.flare;
  const phase = tau * p.lean, hand = p.rise > .5 ? 1 : -1;
  const r = (.093 + .056 * p.tall) * Math.min(1, 2.37 / turns);
  const ribs = 5 + Math.floor(6 * p.ribs);
  const angle = (t: number) => phase + tau * turns * t + .2 * sin(tau * t);
  const path = (t: number) => {
    const a = angle(t);
    const d = amplitude * (.52 + .48 * sin(PI * t)) * (1 + .077 * sin(4 * PI * t));
    return new Vector3(1.87 * (t - .5), d * cos(a), hand * d * sin(a));
  };
  s.focus.copy(path(.5));
  sections(s, 347, 52, t => {
    const v = path(t), a = angle(t);
    const axis = path(t + .0001).sub(path(t - .0001)).normalize();
    const radial = new Vector3(0, cos(a), hand * sin(a));
    const binormal = new Vector3().crossVectors(axis, radial).normalize();
    radial.crossVectors(binormal, axis);
    const end = Math.min(t, 1 - t);
    const radius = r * (.7 + .3 * sin(PI * t)) * sqrt(1 - Math.max(0, 1 - end / .033) ** 2);
    const flute = .44 * sin(tau * t * 3) + .13 * sin(tau * t * 7 + phase);
    const wave = .5 + .5 * sin(44 * a / turns);
    return u => {
      const crest = (.5 + .5 * cos(u - flute)) ** 15;
      const rib = (.5 + .5 * cos(ribs * u + 4 * a + .6 * sin(48 * t))) ** 4;
      const d = radius * (1 + .066 * rib + (.09 + .19 * p.skirt) * crest + .016 * wave);
      const pos = v.clone().addScaledVector(radial, d * cos(u)).addScaledVector(binormal, d * sin(u));
      const pigment = .1 + .33 * rib + 1.86 * crest + .26 * wave + 1.35 * bump(end / .052);
      return s.vertex(pos, Math.min(2.86, pigment), .85 + .19 * rib + .1 * wave);
    };
  });
  const n = 5 + Math.floor(5 * p.count);
  tassel(s, key, path(.027), -1, n, .57 + .32 * p.reach);
  if (p.fringe > .5) tassel(s, key, path(.973), 1, n, .41 + .28 * p.gap);
}

export function colony(s: Tissue, g: Genome, kind: 'chain' | 'rod' | 'helix') {
  const [a, b] = g.seeds;
  const key = b === undefined ? a : mixSeeds(a, b);
  if (kind === 'chain') chain(s, g, key);
  else if (kind === 'rod') rod(s, g, key);
  else helix(s, g, key);
}
