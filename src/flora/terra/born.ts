import { Color, Vector3 } from 'three/webgpu';
import { HAIR, type Ink, STRIDE, type Weave } from './weave';

/**
 * Where a part comes out of a body.
 *
 * A stalk drawn into a stem is two shapes that cross: a hard line, two colours, and a gap as soon as they move
 * differently. In a living thing the skin of the one is the skin of the other. So the part, once drawn, is given a foot:
 * its first rows open along the skin of the body and lie down on it, take its normals there, and over a little more than
 * that length its colour and its way of moving pass from the body's to its own. No triangle is added: the rows nearest to
 * the foot are only moved closer to it.
 *
 * Both poses call it at the same place, after the surface it is about.
 */

/** A stretch of the weave a part can be born from: first vertex, and the one after the last. */
export type Body = [number, number];

export interface Foot {
  /** Width of the foot, as a multiple of the part's own just above it. */
  wide?: number;
  /** Length of the foot, world units. Two widths of the part if left out. */
  reach?: number;
  /** Length over which the colour passes, as a multiple of `reach`. */
  blush?: number;
  /** Share of the body's colour at the very foot. */
  stain?: number;
  /** The part goes on from a whole ring of the body (a flower from its stalk, a twig from the twig before), instead of leaving its flank. */
  ring?: boolean;
}

const p = new Vector3(), q = new Vector3(), m = new Vector3(), a = new Vector3(), b = new Vector3(), away = new Vector3();

/** Middle and half width of one row of a net. */
function row(d: Float32Array, start: number, columns: number, j: number): { at: Vector3; girth: number } {
  const at = new Vector3(), w = columns + 1, o = (start + j * w) * STRIDE;
  // The seam of a closed shape is there twice.
  const shut = p.fromArray(d, o).distanceToSquared(q.fromArray(d, o + columns * STRIDE)) < 1e-14, n = shut ? columns : w;
  for (let i = 0; i < n; i++) at.addScaledVector(p.fromArray(d, o + i * STRIDE), 1 / n);
  let girth = 0;
  for (let i = 0; i < n; i++) girth = Math.max(girth, p.fromArray(d, o + i * STRIDE).distanceTo(at));
  return { at, girth };
}

type Row = ReturnType<typeof row>;

/**
 * The rows of every body asked so far, by its first vertex. Hundreds of hairs ask the same stem where they stand: with
 * the middle and the girth of each row, nearly all of its vertices need no look.
 */
const known = new WeakMap<Weave, Map<number, Row[]>>();
function rowsOf(w: Weave, net: number): Row[] {
  let nets = known.get(w);
  if (!nets) known.set(w, nets = new Map());
  const [start, columns, rows] = [w.nets[net], w.nets[net + 1], w.nets[net + 2]];
  let lines = nets.get(start);
  if (!lines) nets.set(start, lines = Array.from({ length: rows + 1 }, (_, j) => row(w.data, start, columns, j)));
  return lines;
}

/**
 * Which way the flesh of a closed surface looks: 1 when its normals leave it, -1 when they enter it. Asked of the volume it
 * holds, because a cup has two walls, and on the inner one "away from the middle" is into the flesh.
 */
const sides = new WeakMap<Weave, Map<number, number>>();
function facing(w: Weave, net: number): number {
  let seen = sides.get(w);
  if (!seen) sides.set(w, seen = new Map());
  const [start, columns, rows] = [w.nets[net], w.nets[net + 1], w.nets[net + 2]], d = w.data, W = columns + 1;
  let side = seen.get(start);
  if (side !== undefined) return side;
  const heart = new Vector3(), lines = rowsOf(w, net);
  for (const l of lines) heart.addScaledVector(l.at, 1 / lines.length);
  let hold = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const c = (start + j * W + i) * STRIDE, up = c + W * STRIDE;
    // The face of a quad, from its two diagonals, turned as its own normal is.
    a.fromArray(d, up + STRIDE).sub(p.fromArray(d, c)); b.fromArray(d, up).sub(q.fromArray(d, c + STRIDE)); m.crossVectors(a, b);
    if (m.dot(q.fromArray(d, c + 6)) < 0) m.negate();
    hold += m.dot(p.sub(heart));
  }
  seen.set(start, side = hold < 0 ? -1 : 1);
  return side;
}

/** Moves one line of a foot by `m` where it stands, and less and less above. */
function settle(d: Float32Array, start: number, W: number, i: number, last: number, stand: number[], reach: number) {
  for (let j = 0; j < last; j++) {
    const c = (start + j * W + i) * STRIDE;
    q.fromArray(d, c).addScaledVector(m, (1 - Math.min(1, stand[j] / reach)) ** 3).toArray(d, c);
  }
}

const hit = { u: 0, v: 0 };
/** How far `x` is over the triangle a b c (offsets in the weave), along `way`; Infinity if the line misses it. `hit` gets the place in it. */
function above(d: Float32Array, a: number, b: number, c: number, x: Vector3, way: Vector3): number {
  const e1x = d[b] - d[a], e1y = d[b + 1] - d[a + 1], e1z = d[b + 2] - d[a + 2], e2x = d[c] - d[a], e2y = d[c + 1] - d[a + 1], e2z = d[c + 2] - d[a + 2];
  const px = way.y * e2z - way.z * e2y, py = way.z * e2x - way.x * e2z, pz = way.x * e2y - way.y * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-16) return Infinity;
  const tx = x.x - d[a], ty = x.y - d[a + 1], tz = x.z - d[a + 2], u = (tx * px + ty * py + tz * pz) / det;
  if (u < -1e-3 || u > 1.001) return Infinity;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (way.x * qx + way.y * qy + way.z * qz) / det;
  hit.u = u; hit.v = v;
  return v < -1e-3 || u + v > 1.001 ? Infinity : -(e2x * qx + e2y * qy + e2z * qz) / det;
}

/** Everything woven since vertex `first` as a body, or the surface drawn last. */
export const woven = (w: Weave, first = w.nets.at(-3)!): Body => [first, w.count];

/** A place on a surface already woven: where it is, the way out of it, and how it moves there. */
export interface Spot { at: Vector3; n: Vector3; skin: Color; moves: Pick<Ink, 'phase' | 'sway' | 'bone' | 'breath' | 'swell' | 'along' | 'shy' | 'pace'> }

/**
 * The place at u across or round a surface and v along it, both 0 to 1, in the one drawn last or in `net`. A drop or a
 * bristle put there with its `moves` never leaves it: worked out a second time, from the shape as it was meant, it stands off
 * wherever the surface is cupped, lumpy or ruffled.
 */
export function spot(w: Weave, u: number, v: number, net = w.nets.length - 3, face?: Vector3): Spot {
  const [start, columns, rows] = [w.nets[net], w.nets[net + 1], w.nets[net + 2]], d = w.data;
  const i = Math.min(columns - 1, Math.max(0, Math.floor(u * columns))), j = Math.min(rows - 1, Math.max(0, Math.floor(v * rows))), x = Math.min(1, Math.max(0, u * columns - i)), y = Math.min(1, Math.max(0, v * rows - j)), first = start + j * (columns + 1) + i;
  // The two triangles of a mesh: the skin is there, not on the curve they stand for.
  const share: [number, number][] = x + y <= 1 ? [[first, 1 - x - y], [first + 1, x], [first + columns + 1, y]] : [[first + columns + 2, x + y - 1], [first + columns + 1, 1 - x], [first + 1, 1 - y]];
  const mix = (at: number) => share.reduce((sum, [k, s]) => sum + d[k * STRIDE + at] * s, 0), way = new Vector3(mix(6), mix(7), mix(8)).normalize();
  if (face && way.dot(face) < 0) way.negate();
  return { at: new Vector3(mix(0), mix(1), mix(2)), n: way, skin: new Color(mix(16), mix(17), mix(18)), moves: { phase: mix(24), sway: mix(25), bone: d[first * STRIDE + 26], breath: mix(27), swell: mix(28), along: mix(29), shy: mix(30), pace: mix(31) } };
}

/** Gives the surface drawn last a foot on `body`. */
export function born(w: Weave, body: Body, o: Foot = {}) {
  const d = w.data, [start, columns, rows] = w.nets.slice(-3), W = columns + 1;
  const lines = Array.from({ length: rows + 1 }, (_, j) => row(d, start, columns, j));
  const far = [0];
  for (let j = 1; j <= rows; j++) far.push(far[j - 1] + lines[j].at.distanceTo(lines[j - 1].at));
  const own = Math.max(lines[Math.min(1, rows)].girth, lines[Math.min(2, rows)].girth), whole = far[rows];
  if (whole < 1e-6 || own < 1e-7) return;

  // The place on the body.
  let near = -1, best = Infinity, net = 0;
  const { x: footX, y: footY, z: footZ } = lines[0].at;
  for (let n = 0; n < w.nets.length && w.nets[n] < body[1]; n += 3) {
    if (w.nets[n] < body[0]) continue;
    const wide = w.nets[n + 1] + 1, all = rowsOf(w, n);
    // From the row whose middle is nearest outwards, a row that cannot hold a nearer vertex is passed over.
    let first = 0, low = Infinity;
    for (let j = 0; j < all.length; j++) { const gap = all[j].at.distanceToSquared(lines[0].at); if (gap < low) { low = gap; first = j; } }
    for (let i = -1; i < all.length; i++) {
      const j = i < 0 ? first : i;
      if (i === first || Math.max(0, all[j].at.distanceTo(lines[0].at) - all[j].girth * 1.0001) ** 2 > best) continue;
      for (let k = w.nets[n] + j * wide, end = k + wide; k < end; k++) {
        const at = k * STRIDE;
        if (d[at + 13] < HAIR + 0.5 || d[at + 26] < -1.5) continue;
        const far2 = (d[at] - footX) ** 2 + (d[at + 1] - footY) ** 2 + (d[at + 2] - footZ) ** 2;
        if (far2 < best) { best = far2; near = k; net = n; }
      }
    }
  }
  if (near < 0) return;
  const [bodyStart, bodyColumns, bodyRows] = [w.nets[net], w.nets[net + 1], w.nets[net + 2]], line = Math.floor((near - bodyStart) / (bodyColumns + 1));
  const hull = rowsOf(w, net), ring = hull[line];
  if (o.ring && ring.at.distanceTo(lines[0].at) > (ring.girth + own) * 1.5) return;
  const first = (bodyStart + line * (bodyColumns + 1)) * STRIDE, shut = p.fromArray(d, first).distanceToSquared(q.fromArray(d, first + bodyColumns * STRIDE)) < 1e-14;
  const out = new Vector3().fromArray(d, near * STRIDE + 6);
  p.fromArray(d, near * STRIDE);
  if (shut) out.multiplyScalar(facing(w, net));
  else if (a.copy(lines[Math.min(rows, Math.ceil(rows / 3))].at).sub(p).dot(out) < 0) out.negate();
  p.fromArray(d, near * STRIDE);
  const sign = Math.sign(out.dot(a.fromArray(d, near * STRIDE + 6))) || 1;

  // The skin round it, as a smooth sheet: every vertex near by says how high a point is over it, the nearest the loudest.
  const step = Math.max(p.distanceTo(q.fromArray(d, (near + (line < bodyRows ? bodyColumns + 1 : -bodyColumns - 1)) * STRIDE)), p.distanceTo(q.fromArray(d, ((near - bodyStart) % (bodyColumns + 1) < bodyColumns ? near + 1 : near - 1) * STRIDE)));
  let wide = (o.wide ?? 1.7) * own;
  if (shut && !o.ring) wide = Math.min(wide, Math.max(ring.girth * 0.92, own * 0.4));
  const about = (wide * 1.6 + step * 2.2) ** 2, skin: number[] = [];
  if (!o.ring) for (let j = 0; j <= bodyRows; j++) if (Math.max(0, hull[j].at.distanceTo(p) - hull[j].girth * 1.0001) ** 2 < about) for (let k = bodyStart + j * (bodyColumns + 1), i = 0; i <= bodyColumns; i++, k++) {
    const at = k * STRIDE;
    if ((d[at] - p.x) ** 2 + (d[at + 1] - p.y) ** 2 + (d[at + 2] - p.z) ** 2 < about && (d[at + 6] * out.x + d[at + 7] * out.y + d[at + 8] * out.z) * sign > -0.2) skin.push(at);
  }
  const soft = (step * 0.35) ** 2 + 1e-12;
  /** Height over the skin; `m` gets the way out of it there. */
  const over = (x: Vector3): number => {
    let sum = 0, high = 0;
    m.set(0, 0, 0);
    for (const at of skin) {
      const dx = x.x - d[at], dy = x.y - d[at + 1], dz = x.z - d[at + 2], near2 = dx * dx + dy * dy + dz * dz + soft, much = 1 / (near2 * near2);
      sum += much; high += much * sign * (dx * d[at + 6] + dy * d[at + 7] + dz * d[at + 8]);
      m.x += much * d[at + 6]; m.y += much * d[at + 7]; m.z += much * d[at + 8];
    }
    m.multiplyScalar(sign).normalize();
    return high / sum;
  };

  // A part drawn from the heart of the body begins where it comes out of it.
  let from = 0, gap = 0;
  if (!o.ring) {
    gap = over(lines[0].at);
    for (let j = 0, low = gap; low < 0 && j < rows >> 1; j++) {
      const high = over(lines[j + 1].at);
      if (high >= 0) {
        // A leaf has no heart: a hair that leaves its margin sideways and a little under it still starts at the margin.
        const come = far[j] + (far[j + 1] - far[j]) * (low / (low - high));
        // Out of the open end of a stalk it leaves without passing its skin: what grows there starts where it was drawn, in the end itself.
        q.copy(lines[j].at).lerp(lines[j + 1].at, low / (low - high));
        const skirt = (step * 1.3 + own * 0.5) ** 2, beside = skin.some((at) => (d[at] - q.x) ** 2 + (d[at + 1] - q.y) ** 2 + (d[at + 2] - q.z) ** 2 < skirt);
        if (beside && (shut || come < own * 3)) from = come;
        gap = 0; break;
      }
      low = high;
    }
  }
  const reach = Math.min(Math.max(o.reach ?? own * 2.2, gap * 1.5), (whole - from) * 0.7), end = from + reach;
  let last = 1;
  while (last < rows && far[last] < end) last++;
  last = Math.min(Math.max(last, Math.min(4, rows - 1)), rows);

  // The rows up to there are drawn together towards the foot.
  const size = W * STRIDE, old = d.slice(start * STRIDE, start * STRIDE + size * (last + 1)), stand: number[] = [];
  for (let j = 0; j <= last; j++) {
    const go = from + (far[last] - from) * (j / last) ** 1.7;
    let k = 0;
    while (k < last - 1 && far[k + 1] < go) k++;
    const f = Math.min(1, Math.max(0, (go - far[k]) / Math.max(1e-9, far[k + 1] - far[k])));
    stand.push(go - from);
    const lower = k * size, upper = lower + size, to = start * STRIDE + j * size, g = 1 - f, nearer = f < 0.5 ? lower : upper;
    for (let c = 0; c < size; c++) d[to + c] = old[lower + c] * g + old[upper + c] * f;
    // A layer and a bone are numbers of things: there is nothing between two of them.
    for (let c = 0; c < size; c += STRIDE) { d[to + c + 14] = old[nearer + c + 14]; d[to + c + 26] = old[nearer + c + 26]; }
  }
  const lead = lines[last], round = Math.max(lead.girth, 1e-7);
  const spread = Array.from({ length: W }, (_, i) => new Vector3().fromArray(d, (start + last * W + i) * STRIDE).sub(lead.at).divideScalar(round));
  // Is its own skin turned out or in?
  let turned = 0;
  const closed = spread[0].distanceToSquared(spread[columns]) < 1e-10;
  for (let i = 0; i < columns; i++) turned += closed ? a.fromArray(d, (start + last * W + i) * STRIDE + 6).dot(spread[i]) : a.fromArray(d, (start + last * W + i) * STRIDE + 6).dot(out);
  turned = turned < 0 ? -1 : 1;

  // It opens, and lies down on the skin.
  const lies = Array.from({ length: W }, () => new Vector3()), at0 = lines[0].at.clone();
  // A sheet starts inside the stalk it goes on from; a tube starts round it.
  const stop = o.ring ? ring.girth * (closed ? 1.02 : 0.9) : wide;
  // Between two vertices of a round body the skin is a flat facet, a little under the curve the foot is laid on.
  const sink = 0.1 * Math.min(wide, step) + (shut ? 1.1 * ring.girth * (1 - Math.cos(Math.PI / bodyColumns)) : 0);
  for (let j = 0; j < last; j++) {
    const x = Math.min(1, stand[j] / reach), k = (1 - x) ** 2, down = (1 - x) ** 3, now = row(d, start, columns, j);
    for (let i = 0; i < W; i++) {
      const c = (start + j * W + i) * STRIDE;
      p.fromArray(d, c).addScaledVector(spread[i], (stop - now.girth) * k);
      if (o.ring) p.addScaledVector(a.copy(ring.at).sub(at0), k);
      else {
        const high = over(p), want = high * (1 - down) - sink * down;
        p.addScaledVector(m, want - high);
        // From high up the sheet is only guessed: rough bark is asked again from close by.
        if (down > 0.3) for (let again = 0; again < 2; again++) { const off = want - over(p); if (Math.abs(off) < 0.02 * own) break; p.addScaledVector(m, off); }
        if (j === 0) lies[i].copy(m);
      }
      p.toArray(d, c);
    }
  }
  // At the very tip of a blade its normals swirl, and a foot laid by them would slide off into the air: it is called back.
  if (!o.ring) {
    const slid = row(d, start, columns, 0).at.sub(at0), most = Math.abs(gap) + from + own * (shut ? 0.8 : 0.25) + sink, far2 = slid.length();
    if (far2 > most) for (let j = 0; j < last; j++) {
      const k = (1 - Math.min(1, stand[j] / reach)) ** 2 * (1 - most / far2);
      for (let i = 0; i < W; i++) { const c = (start + j * W + i) * STRIDE; p.fromArray(d, c).addScaledVector(slid, -k).toArray(d, c); }
    }
  }
  // The sheet above is a guess between vertices, and where the net of the body is wide a foot laid on it hovers over a ridge:
  // the first ring is let down to the very facets, and the rows over it follow.
  // In the other pose it stands on the same places of the same facets: on others it would lift between the two.
  const n = near * STRIDE, under = Array.from({ length: W }, () => [n, n, n, 0, 0]);
  if (!o.ring) {
    const before = w.twin?.feet.get(start), places = new Float64Array(W * 5);
    w.feet.set(start, places);
    const B = bodyColumns + 1, close = (step * 2.5) ** 2, deep = (shut ? 0.1 : 0.03) * Math.min(wide, step);
    for (let i = 0; i < W; i++) {
      p.fromArray(d, (start + i) * STRIDE);
      const l = lies[i];
      let high = Infinity;
      if (before) {
        const [f0, f1, f2, fu, fv] = under[i] = Array.from(before.subarray(i * 5, i * 5 + 5));
        a.fromArray(d, f0).multiplyScalar(1 - fu - fv).addScaledVector(q.fromArray(d, f1), fu).addScaledVector(q.fromArray(d, f2), fv);
        if (a.distanceTo(p) < (wide + step) * 1.5) { m.copy(a).sub(p).addScaledVector(l, -deep); settle(d, start, W, i, last, stand, reach); places.set(under[i], i * 5); continue; }
      }
      for (const at of skin) {
        const k = at / STRIDE - bodyStart;
        if (k % B === bodyColumns || k >= bodyRows * B || (d[at] - p.x) ** 2 + (d[at + 1] - p.y) ** 2 + (d[at + 2] - p.z) ** 2 > close) continue;
        for (let half = 0; half < 2; half++) {
          const from = half ? at + (B + 1) * STRIDE : at, h = above(d, from, at + STRIDE, at + B * STRIDE, p, l);
          if (Math.abs(h) < Math.abs(high)) { high = h; under[i] = [from, at + STRIDE, at + B * STRIDE, hit.u, hit.v]; }
        }
      }
      if (high === Infinity) {
        // Past the margin of a leaf there is nothing under it: it is called back to the margin.
        let far2 = (wide + step) ** 2;
        for (const at of skin) {
          const k = at / STRIDE - bodyStart;
          for (const to of [k % B < bodyColumns ? at + STRIDE : at, k < bodyRows * B ? at + B * STRIDE : at]) {
            a.fromArray(d, at); b.fromArray(d, to).sub(a);
            const t = Math.min(1, Math.max(0, q.copy(p).sub(a).dot(b) / Math.max(b.lengthSq(), 1e-16))), gone = a.addScaledVector(b, t).distanceToSquared(p);
            if (gone < far2) { far2 = gone; m.copy(a); under[i] = [at, to, to, t, 0]; }
          }
        }
        if (far2 < (wide + step) ** 2) { m.sub(p); settle(d, start, W, i, last, stand, reach); }
      } else if ((high > -deep || !shut) && Math.abs(high) < wide + step) { m.copy(l).multiplyScalar(-high - deep); settle(d, start, W, i, last, stand, reach); }
      places.set(under[i], i * 5);
    }
  }
  // Normals of the new shape, and on the skin the skin's own.
  for (let j = 0; j < last; j++) {
    const k = Math.max(0, 1 - stand[j] / reach) ** 2;
    for (let i = 0; i < W; i++) {
      const c = (start + j * W + i) * STRIDE, l = closed && i === 0 ? columns - 1 : Math.max(0, i - 1), r = closed && i === columns ? 1 : Math.min(columns, i + 1);
      a.fromArray(d, (start + j * W + r) * STRIDE).sub(p.fromArray(d, (start + j * W + l) * STRIDE));
      b.fromArray(d, (start + (j + 1) * W + i) * STRIDE).sub(p.fromArray(d, (start + Math.max(0, j - 1) * W + i) * STRIDE));
      m.crossVectors(a, b);
      if (m.lengthSq() < 1e-22) m.fromArray(d, c + 6);
      m.normalize();
      if (!o.ring) m.lerp(away.copy(lies[i]).multiplyScalar(turned), j === 0 ? 1 : k * 0.7).normalize();
      m.toArray(d, c + 6); m.toArray(d, c + 9);
      d[c + 3] = d[c]; d[c + 4] = d[c + 1]; d[c + 5] = d[c + 2];
      if (d[c + 13] < HAIR - 5) d[c + 12] = Math.max(d[c + 12], stop * k);
    }
  }
  known.get(w)?.delete(start);
  // Colour and movement come up from the body, from the very place each side of the foot stands on. Glass and water keep their own.
  const long = reach * (o.blush ?? 2.4), stain = o.stain ?? 0.92;
  for (let j = 0; j <= rows; j++) {
    const s = j <= last ? stand[j] : far[j] - from;
    if (s >= long) break;
    const c1 = stain * (1 - s / long) ** 1.6, c2 = Math.max(0, 1 - s / reach) ** 2;
    for (let i = 0; i < W; i++) {
      const c = (start + j * W + i) * STRIDE, [f0, f1, f2, fu, fv] = under[i], to = (at: number, k: number) => { d[c + at] += (d[f0 + at] * (1 - fu - fv) + d[f1 + at] * fu + d[f2 + at] * fv - d[c + at]) * k; };
      if (d[c + 21] < 8 && d[f0 + 21] < 8 && d[f1 + 21] < 8 && d[f2 + 21] < 8) { for (let e = 16; e < 19; e++) to(e, c1); for (let e = 20; e < 24; e++) to(e, c1); }
      d[c + 15] *= 1 - c2;
      to(24, c2); to(25, c2); for (let e = 27; e < 32; e++) to(e, c2);
    }
  }
}
