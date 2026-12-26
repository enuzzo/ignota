import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { sweep, type Sweep } from '../anatomy';
import { Body, type Part } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, bare, blooms, born, bump, clamp01, curve, dyed, ease, flank, grafted, inlaid, lerp, limb, nearest, rooted, spot, sprung, thicket, type Dye, type Place, type Seat, type Stem } from './kit';
import { perch } from './reef';
import { TAU, V } from './shared';
import type { Plan } from './types';

/**
 * Frondes: colonies that stand in the current (docs/FAUNA-NOTES.md, part 7). A sea pen, a soft
 * coral swollen with water, a sea fan grown towards its food, a stand of feather hydroids, a
 * spiral wire coral. Every one is many small animals on a common stem, each kind its own polyp.
 */
type Form = 'pen' | 'soft' | 'fan' | 'plume' | 'wire' | 'harp';
const FORMS: Form[] = ['pen', 'soft', 'fan', 'plume', 'wire', 'harp'];
const DYES: Record<Form, Dye[]> = {
  // Ptilosarcus gurneyi, Pennatula phosphorea, Virgularia.
  pen: [
    [[0.76, 0.14, 55], [0.6, 0.17, 40], [0.96, 0.03, 85], [0.93, 0.04, 90], [0.68, 0.17, 40]],
    [[0.62, 0.14, 15], [0.42, 0.15, 12], [0.94, 0.03, 40], [0.95, 0.02, 60], [0.55, 0.17, 15]],
    [[0.8, 0.05, 300], [0.5, 0.11, 300], [0.96, 0.02, 300], [0.86, 0.1, 100], [0.62, 0.13, 330]],
  ],
  // Dendronephthya: clear pale trunks, burning polyps.
  soft: [
    [[0.9, 0.03, 40], [0.7, 0.13, 20], [0.98, 0.01, 60], [0.62, 0.21, 22], [0.72, 0.13, 20]],
    [[0.88, 0.05, 330], [0.62, 0.15, 325], [0.98, 0.01, 320], [0.52, 0.2, 325], [0.7, 0.13, 335]],
    [[0.92, 0.05, 90], [0.78, 0.13, 75], [0.98, 0.02, 95], [0.74, 0.18, 60], [0.78, 0.12, 60]],
    [[0.87, 0.04, 250], [0.62, 0.11, 285], [0.98, 0.01, 240], [0.55, 0.17, 295], [0.68, 0.12, 320]],
  ],
  fan: [
    [[0.48, 0.17, 25], [0.36, 0.14, 22], [0.96, 0.02, 70], [0.95, 0.03, 80], [0.5, 0.18, 25]],
    [[0.72, 0.15, 65], [0.55, 0.15, 45], [0.97, 0.02, 90], [0.62, 0.19, 28], [0.65, 0.16, 45]],
    [[0.5, 0.14, 310], [0.36, 0.12, 305], [0.95, 0.02, 320], [0.9, 0.08, 100], [0.5, 0.15, 330]],
    [[0.85, 0.05, 60], [0.65, 0.1, 40], [0.97, 0.01, 80], [0.66, 0.16, 15], [0.7, 0.13, 25]],
  ],
  plume: [
    [[0.72, 0.09, 70], [0.42, 0.08, 45], [0.95, 0.03, 90], [0.88, 0.09, 95], [0.6, 0.1, 50]],
    [[0.82, 0.04, 220], [0.4, 0.06, 260], [0.97, 0.01, 220], [0.8, 0.12, 200], [0.6, 0.12, 280]],
    [[0.78, 0.07, 15], [0.46, 0.12, 5], [0.96, 0.02, 40], [0.88, 0.07, 60], [0.62, 0.15, 10]],
  ],
  // Chondrocladia lyra, the harp sponge: ivory, amber, glass grey.
  harp: [
    [[0.88, 0.05, 85], [0.66, 0.09, 65], [0.98, 0.01, 90], [0.82, 0.12, 75], [0.75, 0.1, 60]],
    [[0.8, 0.04, 200], [0.52, 0.07, 215], [0.97, 0.01, 200], [0.78, 0.14, 45], [0.65, 0.08, 220]],
    [[0.82, 0.07, 10], [0.6, 0.13, 15], [0.97, 0.02, 40], [0.9, 0.09, 85], [0.66, 0.15, 15]],
  ],
  wire: [
    [[0.55, 0.12, 40], [0.36, 0.09, 30], [0.95, 0.04, 95], [0.88, 0.14, 95], [0.55, 0.13, 40]],
    [[0.45, 0.07, 150], [0.28, 0.05, 160], [0.95, 0.04, 120], [0.9, 0.12, 125], [0.5, 0.1, 140]],
    [[0.6, 0.13, 350], [0.38, 0.12, 345], [0.97, 0.01, 350], [0.95, 0.04, 50], [0.58, 0.16, 5]],
  ],
};

interface Make { P: Genome['plan']; U(i: number, j?: number): number; parts: Part[] }
type Made = Omit<TissueSpec, 'dye'>;

function pen({ P, U, parts }: Make): Made {
  const L = 2.5 + 0.7 * P.tall, lean = (U(1) - 0.5) * 0.7, n = 17 + Math.round(12 * P.count), W = 0.55 + 0.45 * P.flare, r = 0.085 + 0.035 * P.size, yaw = (U(2) - 0.5) * 1.1;
  parts.push(...perch(0.44, Math.floor(U(3) * 97), 0.36));
  const front = V(Math.sin(yaw), 0, Math.cos(yaw));
  const line = curve([V(0, 0, 0), V(0.05 * lean, L * 0.3, 0.05), V(lean * 0.4, L * 0.66, 0), V(lean, L, 0.18 + 0.2 * U(4))], 50);
  const stem = limb({
    points: line, dorsal: front, rows: 90, sides: 20, r: (u) => r * (1 + 1.1 * bump(u - 0.13, 0.1) - 0.5 * ease(0.4, 1, u)), form: (u, a) => 1 + 0.04 * Math.sin(u * 160) * (1 - ease(0.25, 0.35, u)) + 0.06 * Math.cos(4 * a),
    paint: (u, a, _s, p) => { p.pale = 0.5 * (1 - ease(0.2, 0.4, u)); p.mark = 0.65 * ease(0.3, 0.5, u) * ease(-0.2, 0.7, Math.cos(a)); p.thin = 0.25; },
  });
  parts.push(stem);
  const seats: Seat[] = [], ruffle = 2 + Math.floor(3 * U(5));
  for (let i = 0; i < n; i++) for (const z of [-1, 1]) {
    const t = (i + (z > 0 ? 0.25 : -0.25)) / (n - 1), u = lerp(0.33, 0.985, clamp01(t)), f = stem.frame(u), l = W * Math.sin(Math.PI * clamp01(0.1 + 0.86 * t) ** 0.8) ** 0.65, chord = ((L * 0.66) / n) * (1.25 + 0.5 * U(6));
    const out = f.side.clone().multiplyScalar(z), p0 = f.point.clone().addScaledVector(out, r * 0.5);
    const p1 = p0.clone().addScaledVector(out, l * 0.55).addScaledVector(f.tangent, l * 0.12).addScaledVector(f.dorsal, 0.1 * l), p2 = p0.clone().addScaledVector(out, l * 0.86).addScaledVector(f.tangent, l * 0.48).addScaledVector(f.dorsal, 0.34 * l);
    const leaf = sweep({
      points: curve([p0, p1, p2], 12), dorsal: f.dorsal, rows: 24, sides: 18, radius: () => chord * 0.4,
      section: (q, a, w) => { const c = chord * (0.35 + 0.85 * Math.sin(Math.PI * clamp01(0.12 + 0.8 * q)) ** 0.7) * (q > 0.8 ? Math.sqrt(Math.max(0, 1 - ((q - 0.8) / 0.2) ** 2)) : 1), s = Math.sin(a); w[1] = s * c; w[0] = Math.cos(a) * (0.028 - 0.012 * q) + 0.3 * c * s * s * Math.sin(q * TAU * ruffle + i) * 0.4 + 0.25 * c * s * z; },
      paint: (q, a, _s, p) => { const edge = Math.abs(Math.sin(a)) ** 6; p.thin = 0.55 + 0.3 * q; p.mark = 0.55 * (1 - q) + 0.3 * Math.max(0, Math.cos(q * 40)); p.pale = 0.4 * edge; p.hollow = 0.3 * bump(q, 0.15); const m = 0.05 * l * q * q; p.fx = m * f.dorsal.x; p.fy = m * 0.4; p.fz = m * f.dorsal.z; p.phase = -u * 7; },
    });
    grafted(leaf, flank(stem, u, out), { rings: 3, flare: 0.5, blend: 0.22, from: clamp01((r * 0.62) / leaf.length) }); parts.push(leaf);
    const up = spot(leaf, 0.5, Math.PI / 2).p.y > spot(leaf, 0.5, Math.PI * 1.5).p.y ? Math.PI / 2 : Math.PI * 1.5, count = Math.max(4, Math.round((l / 0.62) * 11));
    for (let k = 0; k < count; k++) { const q = 0.16 + 0.8 * ((k + 0.5) / count), s = spot(leaf, leaf.grown!(q), up); seats.push({ on: s.on, p: s.p, n: s.p.clone().sub(leaf.frame(q).point).normalize().addScaledVector(f.dorsal, 0.45).normalize(), r: 0.024 + 0.01 * U(7), phase: -u * 7 - q }); }
  }
  parts.push(blooms(seats, { lobes: 8, sides: 8, fillet: 1, cut: 0, lift: 2.1, paint: (row, _a, _k, p) => { p.thin = 0.6; p.tip = row >= 3 ? 0.9 : 0.2; p.mark = row === 6 ? 0.8 : row < 2 ? 0.3 : 0; }, move: (k, p) => { p.fx = 0.012; p.fy = 0.012; p.phase = seats[k].phase!; } }));
  rooted(parts, 0.1, L * 0.9);
  return { soft: 'jelly', hard: 'stereom', scale: 0.5, hardScale: 0.4, print: 0.05, stain: 0.35, clear: 0.2, relief: 0.8, rate: 0.9 };
}

function soft({ P, U, parts }: Make): Made {
  const L = 1.5 + 0.7 * P.tall, r = 0.17 + 0.07 * P.size, n = 12 + Math.round(6 * P.count), bush = 0.62 + 0.4 * P.flare, bend = (U(1) - 0.5) * 0.6;
  parts.push(...perch(0.5, Math.floor(U(2) * 97), 0.5));
  const swell = (u: number, a: number) => 1 + 0.05 * Math.cos(9 * a + 2 * Math.sin(u * 5)) + 0.05 * Math.sin(u * 13 + a);
  const flesh = (deep: number) => (_u: number, a: number, _s: unknown, p: import('../parts').Paint) => { p.thin = 0.85; p.mark = deep * ease(0.5, 1, Math.cos(9 * a)); p.pale = 0.15; };
  const trunk = limb({ points: curve([V(0, 0.1, 0), V(bend * 0.3, L * 0.45, 0.04), V(bend, L, 0)], 24), rows: 60, sides: 32, r: (u) => r * (1.15 - 0.55 * u) * (1 + 0.25 * bump(u - 0.32, 0.15)), form: swell, paint: flesh(0.35) });
  parts.push(trunk);
  const polyps: Seat[] = [], needles: Stem[] = [], beds: Place[] = [];
  const armour = (part: Part, count: number, id: number, size: number) => { for (let i = 0; i < count; i++) { const s = spot(part, 0.06 + 0.86 * U(200 + id, i), U(201 + id, i) * TAU), d = s.t.clone().addScaledVector(s.a, (U(202 + id, i) - 0.5) * 1.6).normalize().multiplyScalar(size * (0.6 + 0.7 * U(203 + id, i))); const c = s.p.clone().addScaledVector(s.n, 0.002);
    // It lies in the skin and bends with it: a straight one stood off a thin branch at both ends.
    const [from, to] = [-1, 1].map((z) => { const e = nearest(part, c.clone().addScaledVector(d, z)), q = spot(part, e.u, e.a); return q.p.addScaledVector(q.n, -0.013); }); beds.push(s.on); needles.push({ from, via: c.clone().multiplyScalar(2).addScaledVector(from, -0.5).addScaledVector(to, -0.5), to, r: 0.0065 }); } };
  armour(trunk, 170, 0, 0.055);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, u = lerp(0.3, 0.99, t), f = trunk.frame(u), a = i * 2.399 + U(3), l = bush * (0.55 + 0.45 * Math.sin(Math.PI * (0.25 + 0.7 * t))) * (0.75 + 0.4 * U(10, i)), out = f.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a));
    const b0 = f.point.clone().addScaledVector(out, r * 0.25), b1 = b0.clone().addScaledVector(out, l * 0.5).addScaledVector(f.tangent, l * 0.12), b2 = b0.clone().addScaledVector(out, l * (0.88 - 0.4 * t)).addScaledVector(f.tangent, l * (0.45 + 0.4 * t));
    const limbB = limb({ points: curve([b0, b1, b2], 12), rows: 16, sides: 12, r: (q) => r * (0.52 - 0.25 * q), form: swell, paint: flesh(0.6) });
    grafted(limbB, flank(trunk, u, out), { rings: 3, flare: 0.55, blend: 0.3, from: clamp01((r * 0.85) / limbB.length) }); parts.push(limbB); armour(limbB, 13, 10 + i * 4, 0.045);
    const twigs = 4 + Math.round(2 * U(11, i));
    for (let k = 0; k < twigs; k++) {
      const y = 0.4 + 0.58 * ((k + 0.6) / twigs), g = limbB.frame(y), b = k * 2.2 + i, d = g.dorsal.clone().multiplyScalar(Math.cos(b)).addScaledVector(g.side, Math.sin(b)).addScaledVector(g.tangent, 0.5 + 0.5 * (k / twigs)).add(V(0, 0.35, 0)).normalize(), tl = l * (0.24 + 0.12 * U(12 + k, i)), end = g.point.clone().addScaledVector(d, tl);
      const twig = limb({ points: [g.point, g.point.clone().addScaledVector(d, tl * 0.5), end], rows: 5, sides: 8, r: (q) => r * 0.24 * (1 - 0.35 * q), paint: flesh(0.7) });
      grafted(twig, { ...flank(limbB, y, d), u: limbB.grown!(y) }, { rings: 2, flare: 0.5, blend: 0.3, from: clamp01((r * (0.52 - 0.25 * y) * 0.9) / tl) }); parts.push(twig);
      for (let j = 0; j < 7; j++) { const y = 1 - (j + 0.3) / 6, rr = Math.sqrt(Math.max(0, 1 - y * y)), c = j * 2.399 + k, x = Math.abs(d.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0); x.addScaledVector(d, -x.dot(d)).normalize(); const z = new Vector3().crossVectors(d, x), dir = d.clone().multiplyScalar(y).addScaledVector(x, Math.cos(c) * rr).addScaledVector(z, Math.sin(c) * rr); const at = end.clone().addScaledVector(dir, 0.02), on = nearest(twig, at); polyps.push({ on, p: at, n: dir, r: 0.045 * (0.8 + 0.4 * U(13, i * 90 + k * 10 + j)), phase: i + k + j }); if (j % 2) beds.push(on), needles.push({ from: end.clone().addScaledVector(dir, 0.02), to: end.clone().addScaledVector(dir, 0.115), r: 0.006 }); }
    }
  }
  // Eight tentacles, as every octocoral has: a point and a notch each, on sixteen sides.
  parts.push(blooms(polyps, { lobes: 8, sides: 16, fillet: 1, cut: 0.42, lift: 1.9, deep: 0.1, paint: (row, a, _k, p) => { p.tip = row >= 2 ? 0.95 : 0.6; p.pale = row === 3 ? 0.35 * (0.5 + 0.5 * Math.cos(4 * a)) : 0; p.deep = row === 6 ? 0.5 : 0; p.thin = 0.4; }, move: (k, p) => { p.fx = 0.008; p.fy = 0.006; p.phase = polyps[k].phase!; } }));
  parts.push(inlaid(thicket(needles, { rows: 2, sides: 4, r: (q) => 0.5 + 0.9 * Math.sin(Math.PI * q), paint: (_q, _a, _k, p) => { p.shell = 1; p.pale = 0.95; } }), beds));
  rooted(parts, 0.2, L * 1.2);
  return { soft: 'jelly', hard: 'stereom', scale: 0.6, hardScale: 0.4, print: 0, stain: 0.15, clear: 0.62, relief: 0.6, rate: 0.7 };
}

function fan({ P, U, parts }: Make): Made {
  // Grown, not drawn: food is scattered over the outline of the fan, and every tip bends to the nearest.
  const W = 1 + 0.5 * P.flare, H = 1.9 + 0.6 * P.tall, yaw = (U(1) - 0.5) * 0.9, cup = 0.25 + 0.5 * U(2), dense = U(3), step = 0.075, whip = U(5) < 0.35, bushy = U(6) < 0.35, meal = Math.round(lerp(90, 520, dense)), fat = lerp(1.7, 0.7, dense);
  parts.push(...perch(0.42, Math.floor(U(4) * 97), 0.5));
  const food: number[] = [];
  for (let i = 0; i < meal; i++) { const y = 0.1 + 0.9 * U(20, i), x = (U(21, i) * 2 - 1) * Math.sqrt(Math.max(0, 1 - ((y - 0.56) / 0.47) ** 2)) * (1 - 0.12 * Math.sin(y * 9 + i % 3)); food.push(x * W, 0.35 + y * H); }
  const nx: number[] = [0], ny: number[] = [0.1], from: number[] = [-1];
  while (ny[ny.length - 1] < 0.42) { from.push(nx.length - 1); nx.push(0.02 * Math.sin(nx.length)); ny.push(ny[ny.length - 1] + step); }
  const alive = new Array(food.length / 2).fill(true), near = new Int32Array(alive.length).fill(0), dist = new Float64Array(alive.length).fill(1e9);
  let seen = 0;
  for (let turn = 0; turn < 60 && nx.length < 900; turn++) {
    for (let k = 0; k < alive.length; k++) if (alive[k]) for (let j = seen; j < nx.length; j++) { const d = Math.hypot(food[2 * k] - nx[j], food[2 * k + 1] - ny[j]); if (d < dist[k]) { dist[k] = d; near[k] = j; if (d < step * 1.1) { alive[k] = false; break; } } }
    seen = nx.length;
    const pull = new Map<number, [number, number]>();
    for (let k = 0; k < alive.length; k++) if (alive[k]) { const j = near[k], d = dist[k] || 1, v = pull.get(j) ?? [0, 0]; v[0] += (food[2 * k] - nx[j]) / d; v[1] += (food[2 * k + 1] - ny[j]) / d; pull.set(j, v); }
    if (!pull.size) break;
    for (const [j, v] of pull) { const l = Math.hypot(v[0], v[1] + 0.25) || 1; from.push(j); nx.push(nx[j] + (v[0] / l) * step); ny.push(ny[j] + ((v[1] + 0.25) / l) * step); }
  }
  const load = new Float64Array(nx.length).fill(1), kids: number[][] = nx.map(() => []), lean = new Float64Array(nx.length);
  for (let j = nx.length - 1; j > 0; j--) { load[from[j]] += load[j]; kids[from[j]].push(j); }
  // A bush is a fan whose side branches also lean to and from the eye.
  const deepAt = new Float64Array(nx.length);
  for (let j = 1; j < nx.length; j++) { const i = from[j], b = kids[i].length > 1 ? kids[i].indexOf(j) : -1; lean[j] = b > 0 ? (j % 2 ? 1 : -1) * 0.055 : lean[i] * 0.96; deepAt[j] = deepAt[i] + lean[j]; }
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (j: number) => { const z = cup * nx[j] * nx[j] * 0.35 + 0.05 * Math.sin(ny[j] * 3 + nx[j] * 2) + (bushy ? deepAt[j] : 0); return V(nx[j] * c + z * s, ny[j], z * c - nx[j] * s); };
  const thickAt = (j: number) => fat * (0.0125 + 0.0062 * Math.sqrt(load[j]) ** 0.95) * (0.8 + 0.4 * P.size);
  const seats: Seat[] = [], flat = V(s, 0, c);
  const woods: { twig: Sweep; own: number[]; stock?: { twig?: Sweep } }[] = [];
  const chain = (start: number, j: number, stock?: { twig?: Sweep }) => {
    const own: number[] = [], here: { twig?: Sweep } = {};
    const pts = [at(start)], r = [Math.min(thickAt(start), thickAt(j) * 1.35)];
    for (;;) {
      pts.push(at(j)); r.push(thickAt(j));
      const d = pts[pts.length - 1].clone().sub(pts[pts.length - 2]).normalize(), side = new Vector3().crossVectors(d, flat).normalize();
      for (const z of [-1, 1]) if (load[j] < 160 && (!whip || j % 2)) own.push(seats.length), seats.push({ p: pts[pts.length - 1].clone().addScaledVector(side, z * r[r.length - 1] * 0.8).addScaledVector(d, z * step * 0.25), n: side.clone().multiplyScalar(z).addScaledVector(flat, 0.35).normalize(), r: (whip ? 0.05 : 0.04) * (0.8 + 0.4 * U(23, seats.length)), phase: j });
      const next = kids[j]; if (!next.length) break;
      let main = next[0]; for (const k of next) if (load[k] > load[main]) main = k;
      for (const k of next) if (k !== main) chain(j, k, here);
      j = main;
    }
    const twig = limb({ points: curve(pts, Math.max(4, pts.length * 2)), rows: Math.max(5, Math.round(pts.length * 1.6)), sides: r[0] > 0.04 ? 14 : 7, close: 'end', balls: Math.min(pts.length, 12), r: (u) => { const x = u * (r.length - 1), i = Math.min(Math.floor(x), r.length - 2); return lerp(r[i], r[i + 1], x - i); }, form: (u, a) => 1 + 0.08 * Math.sin(u * pts.length * 5) * Math.sin(3 * a), paint: (u, a, _s, p) => { p.mark = 0.5 * ease(0.2, 0.9, Math.abs(Math.cos(a))) * (1 - 0.6 * u); p.pale = 0.12; p.shell = 1; } });
    parts.push(twig); here.twig = twig; woods.push({ twig, own, stock });
  };
  chain(0, 1);
  // From the trunk outwards: a branch leaves the skin of its stock, then its polyps find their places on it.
  for (const { twig, own, stock } of woods.reverse()) { if (stock?.twig) sprung(twig, stock.twig, { rings: 2, flare: 0.5, blend: 0.2, most: 0.8 }); for (const i of own) seats[i].on = nearest(twig, seats[i].p); }
  const kept = seats.length > 440 ? seats.filter((_x, i) => (i * 440) % seats.length < 440) : seats;
  parts.push(blooms(kept, { lobes: 8, sides: 16, fillet: 1, cut: 0.62, curl: -0.08, lift: whip ? 2 : 1.7, paint: (row, a, _k, p) => { p.tip = row === 3 || row === 4 ? 0.35 : row === 6 ? 0.8 : 0; p.pale = row >= 2 ? 0.6 + 0.3 * Math.cos(8 * a) : 0.35; p.thin = row >= 2 ? 0.92 : 0.6; }, move: (k, p) => { p.fx = 0.006 * flat.x; p.fz = 0.006 * flat.z; p.phase = kept[k].phase!; } }));
  rooted(parts, 0.25, H, 0.55);
  return { soft: 'jelly', hard: 'leather', scale: 0.4, hardScale: 0.22, print: 0, stain: 0.4, relief: 1.1, rate: 1.1 };
}

function plume({ P, U, parts }: Make): Made {
  parts.push(...perch(0.5, Math.floor(U(1) * 97), 0.42));
  const n = 5 + Math.round(4 * P.count), H = 1.6 + 0.8 * P.tall, wide = 0.3 + 0.24 * P.flare, tint = U(2) < 0.5, pods: Seat[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + U(3) * TAU, rad = 0.3 * Math.sqrt((i + 0.4) / n), l = H * (0.6 + 0.5 * U(10, i)), out = V(Math.cos(a), 0, Math.sin(a)), tilt = 0.12 + 0.5 * (rad / 0.3) * (0.4 + 0.6 * P.lean), b = out.clone().multiplyScalar(rad).setY(0.1);
    const face = V(Math.sin(a) * 0.9 + 0.5 * (U(12, i) - 0.5), 0.1, 1).normalize(), nod = 0.3 + 0.5 * U(11, i);
    const stem = limb({ points: curve([b, b.clone().add(V(out.x * tilt * l * 0.35, l * 0.45, out.z * tilt * l * 0.35)), b.clone().add(V(out.x * tilt * l * 0.8, l * 0.85, out.z * tilt * l * 0.8)), b.clone().add(V(out.x * tilt * l * (1 + nod * 0.4), l * (1 - 0.05 * nod), out.z * tilt * l * (1 + nod * 0.4)))], 30), dorsal: face, rows: 90, sides: 8, r: (u) => 0.026 * (1.2 - 0.75 * u), form: (u) => 1 + 0.28 * Math.max(0, Math.cos(u * TAU * 30)) ** 3, paint: (u, _a, _s, p) => { p.shell = 1; p.mark = 0.8 * (1 - 0.6 * u); p.deep = 0.25 * (1 - u); } });
    parts.push(stem);
    const pin: Stem[] = [], us: number[] = [], m = 27;
    for (let k = 0; k < m; k++) for (const z of [-1, 1]) {
      // No comb: a pinna stands a little off its place, has its own length and bow, and one in sixteen was bitten and grows again.
      const id = k * 2 + (z > 0 ? 1 : 0), own = (j: number) => U(50 + 8 * i + j, id) - 0.5, t = clamp01((k + (z > 0 ? 0.5 : 0) + 0.5 * own(0)) / m), u = 0.17 + 0.82 * t, f = stem.frame(u), d = f.side.clone().multiplyScalar(z);
      const pl = wide * Math.sin(Math.PI * clamp01(0.1 + 0.87 * t) ** 0.75) ** 0.8 * (1 + 0.26 * own(1)) * (U(56 + 8 * i, id) < 0.06 ? 0.55 : 1), rise = 0.5 + 0.3 * own(2), bow = 0.02 + 0.2 * own(3), out = 0.36 + 0.4 * own(4);
      pin.push({ on: flank(stem, u, d), from: f.point, via: f.point.clone().addScaledVector(d, pl * 0.62).addScaledVector(f.tangent, pl * bow).addScaledVector(f.dorsal, pl * 0.1 * own(5)), to: f.point.clone().addScaledVector(d, pl * 0.9).addScaledVector(f.tangent, pl * (rise + 0.1)).addScaledVector(f.dorsal, pl * out), r: 0.0115 * (1 + 0.24 * own(5)), dorsal: f.tangent }); us.push(u);
      if (tint && k > 3 && k < 15 && k % 3 === 0) pods.push({ on: flank(stem, u, f.dorsal.clone().addScaledVector(d, 0.8)), p: f.point.clone().addScaledVector(d, 0.03).addScaledVector(f.dorsal, 0.03), n: f.dorsal.clone().addScaledVector(d, 0.6).normalize(), r: 0.05 });
    }
    parts.push(thicket(pin, { rows: 24, sides: 6, foot: { rings: 2, flare: 1, rise: 1.2, blend: 0.12 }, sway: 0.05, r: (q, k) => (1.2 - 0.75 * q) * (0.95 + 0.42 * (0.5 + 0.5 * Math.cos(q * TAU * 6 + 0.7 * Math.sin(k * 2.4))) ** 1.5), paint: (q, _a, k, p) => { p.pale = 0.35 + 0.4 * q; p.tip = 0.6 * Math.max(0, Math.cos(q * TAU * 6)); p.mark = 0.5 * (1 - ease(0, 0.2, q)); p.thin = 0.45; p.phase = us[k] * 6 + i; } }));
  }
  if (pods.length) parts.push(thicket(pods.map((s) => ({ from: s.p, to: s.p.clone().addScaledVector(s.n, 0.16), r: s.r, on: s.on })), { rows: 8, sides: 10, r: (q) => Math.sin(Math.PI * clamp01(0.08 + 0.84 * q)) * 0.75, form: (q, a) => 1 + 0.14 * Math.cos(a * 5 + q * 6), paint: (q, a, _k, p) => { p.thin = 0.7; p.mark = 0.5 * ease(0.3, 1, Math.cos(a * 5 + q * 6)); p.tip = 0.4; } }));
  rooted(parts, 0.15, H * 0.9);
  return { soft: 'jelly', hard: 'carapace', scale: 0.4, hardScale: 0.3, print: 0, stain: 0.2, clear: 0.15, relief: 0.6, rate: 1 };
}

function wire({ P, U, parts }: Make): Made {
  parts.push(...perch(0.42, Math.floor(U(1) * 97), 0.5));
  const n = 1 + Math.floor(U(2) * 2.6), seats: Seat[] = [], open = 0.045 + 0.02 * P.size;
  for (let i = 0; i < n; i++) {
    const turns = (1.6 + 3 * P.whorl) * (i ? 0.7 : 1), H = (2.3 + 0.7 * P.tall) * (i ? 0.72 : 1), R = (0.16 + 0.36 * P.flare) * (0.8 + 0.4 * U(4, i)), hand = i % 2 ? -1 : 1, a0 = U(5, i) * TAU, dx = i ? (i % 2 ? 1 : -1) * 0.55 : 0, pts: Vector3[] = [];
    for (let k = 0; k <= 90; k++) { const t = k / 90, rr = R * ease(0, 0.25, t) * (1 + 0.35 * Math.sin(t * 5 + i)), a = a0 + hand * turns * TAU * t; pts.push(V(Math.cos(a) * rr + dx * ease(0, 0.5, t), 0.12 + H * t, Math.sin(a) * rr)); }
    const w = 0.032 + 0.014 * P.size, stem = limb({ points: pts, rows: 150, sides: 10, r: (u) => w * (1.25 - 0.7 * u), form: (u, a) => 1 + 0.07 * Math.sin(u * 300 + a * 2), paint: (u, _a, _s, p) => { p.shell = 1; p.mark = 0.7 * (1 - u); p.deep = 0.3 * (1 - ease(0, 0.2, u)); } });
    parts.push(stem);
    const count = Math.round((stem.length / (open * 2.2)) * 1.25), tilt = 0.5 + 0.9 * U(6);
    for (let k = 0; k < count && seats.length < 230; k++) { const u = 0.05 + 0.945 * (k / count), f = stem.frame(u), a = ((k % 3) - 1) * tilt + 0.2 * Math.sin(k), d = f.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a) * (k % 2 ? 1 : -1)); seats.push({ on: flank(stem, u, d), p: f.point.clone().addScaledVector(d, w * 0.5), n: d, r: open * (0.8 + 0.4 * U(7, k)) * (1 - 0.4 * ease(0.8, 1, u)), phase: u * 20 }); }
  }
  parts.push(blooms(seats, { lobes: U(8) < 0.5 ? 6 : 8, sides: 24, lift: 1.5, cut: 0.72, curl: -0.12, paint: (row, a, k, p) => { p.tip = row === 3 || row === 4 ? 0.9 : row === 5 ? 0.5 : 0.1; p.pale = row === 6 ? 0.8 : row === 5 ? 0.4 : 0; p.mark = row < 2 ? 0.5 : 0; p.thin = 0.6; void a; void k; }, move: (k, p) => { p.fx = 0.01; p.fy = 0.01; p.fz = 0.01; p.phase = seats[k].phase!; } }));
  rooted(parts, 0.15, 2.4);
  return { soft: 'jelly', hard: 'carapace', scale: 0.4, hardScale: 0.25, print: 0, stain: 0.3, clear: 0.2, relief: 0.8, rate: 1 };
}

function harp({ P, U, parts }: Make): Made {
  // Vanes: stolons that arch out from the foot, a row of upright strings on each, a ball on every tip.
  parts.push(...perch(0.4, Math.floor(U(1) * 97), 0.45));
  const vanes = 2 + Math.floor(P.count * 3.999), W = 1 + 0.55 * P.flare, H = 1 + 0.7 * P.tall, n = 13 + Math.round(6 * U(2)), arch = 0.1 + 0.3 * U(3), strings: Stem[] = [], balls: Stem[] = [], foot = V(0, 0.45, 0), a0 = U(4) * 0.8;
  parts.push(limb({ points: curve([V(0, 0.05, 0), V(0.03, 0.25, 0), foot]), rows: 24, sides: 16, close: 'end', r: (u) => 0.1 - 0.035 * Math.sin(Math.PI * u), form: (u, a) => 1 + 0.1 * Math.cos(7 * a + u * 5), paint: (u, _a, _s, p) => { p.mark = 0.6 * (1 - u); p.thin = 0.3; } }));
  for (let v = 0; v < vanes; v++) {
    const a = a0 + ((v + 0.3 * (U(70, v) - 0.5)) / vanes) * TAU, d = V(Math.cos(a), 0, Math.sin(a)), aside = V(-d.z, 0, d.x), l = W * (0.85 + 0.3 * U(10, v)), wind = 0.16 * l * (U(71, v) - 0.5), sag = 0.12 * l * (U(72, v) - 0.3), lift = H * (0.3 + 0.16 * U(73, v)), crown = 0.12 + 0.4 * U(74, v);
    // The stolon winds a little, thins out and turns up at its end into the last string: it has no cut end.
    const go = (x: number, y: number, z: number) => foot.clone().addScaledVector(d, l * x).add(V(0, y, 0)).addScaledVector(aside, wind * z);
    const rail = limb({ points: curve([foot.clone().add(V(0, -0.13, 0)), go(0.035, -0.03, 0), go(0.2, arch * 0.5 + sag * 0.5, 0.6), go(0.46, arch * 0.85 + sag, 1), go(0.74, arch + sag * 0.3, 0.1), go(0.95, arch + 0.05 * H, -0.7), go(1.04, arch + 0.45 * lift, -0.8), go(1.09, arch + lift, -0.6)], 60), rows: 64, sides: 12, r: (u) => (0.058 + 0.02 * ease(0.2, 0.08, u)) * lerp(0.3, 1, ease(0, 0.1, u)) * (1 - 0.72 * ease(0, 0.86, u) ** 0.8) * (1 + 0.07 * Math.sin(u * 23 + v)), form: (u) => 1 + 0.06 * Math.sin(u * 61 + 2 * Math.sin(u * 9)), paint: (u, _a, _s, p) => { p.mark = 0.5 * (1 - u); p.thin = 0.45; p.pale = 0.5 * ease(0.6, 1, u); } });
    parts.push(rail);
    const cap = (top: Vector3, way: Vector3, size: number, phase: number): void => { const w = way.clone().normalize(); balls.push({ from: top.clone().addScaledVector(w, -0.06 * size), to: top.clone().addScaledVector(w, 0.12 * size), r: 0.062 * size, phase }); };
    cap(rail.frame(1).point, rail.frame(1).tangent, 0.8 * (0.85 + 0.3 * U(75, v)), v + 5);
    for (let k = 0; k < n; k++) {
      // No comb and no harp: strings crowd and part, lean outwards the farther they stand, bend each its own way, and some are young.
      const t = clamp01((k + 0.6 + 0.62 * (U(76 + v, k) - 0.5)) / n), f = rail.frame(0.1 + 0.63 * t), young = U(40 + v, k) < 0.16 ? 0.4 + 0.35 * U(44 + v, k) : 1, h = H * (1 - 0.5 * Math.abs(t - crown) ** 1.4 / 0.6) * (0.84 + 0.26 * U(20 + v, k)) * young, sway = (j: number, by: number) => by * h * (U(48 + 4 * j + v, k) - 0.5);
      const lean = (0.06 + 0.34 * t) * h, bow = 0.55 + 0.5 * U(80 + v, k), top = f.point.clone().addScaledVector(d, lean + sway(0, 0.12)).addScaledVector(aside, sway(1, 0.24)).add(V(0, h, 0)), via = f.point.clone().addScaledVector(d, lean * bow * 1.1 + sway(2, 0.2)).addScaledVector(aside, sway(3, 0.24)).add(V(0, 0.52 * h, 0));
      strings.push({ on: flank(rail, 0.1 + 0.63 * t, V(0, 1, 0)), from: f.point, via, to: top, r: 0.019 * (0.8 + 0.4 * U(64 + v, k)) * (0.5 + 0.5 * young), phase: v + t * 5 });
      cap(top, top.clone().sub(via), (0.72 + 0.5 * U(30 + v, k)) * (0.45 + 0.55 * young), v + t * 5);
    }
  }
  // Hooks that catch copepods stand in tiers on every string.
  const wires = thicket(strings, { rows: 16, sides: 7, foot: { rings: 3, flare: 1.1, rise: 1.6, blend: 0.4 }, r: (q, k) => 1.2 - 0.6 * q + 0.16 * bump(q - 0.35 - 0.3 * (0.5 + 0.5 * Math.sin(k * 2.4)), 0.12), form: (q, a) => 1 + 0.06 * Math.sin(q * 23 + 2 * a), paint: (q, _a, _k, p) => { p.thin = 0.5; p.pale = 0.35 + 0.3 * q; p.mark = 0.35 * (1 - q); } });
  const hooks: Stem[] = strings.flatMap((s, i) => Array.from({ length: 9 }, (_, j): Stem => { const l = 0.05 + 0.03 * U(60 + j, i); return born({ host: wires, u: wires.along!(i, 0.12 + 0.76 * (j / 9)), a: j * 2.4 + i }, 0.0075, (o, n) => [o.clone().addScaledVector(n, l * 0.6), o.clone().addScaledVector(n, l).add(V(0, l * 0.3, 0))], { phase: s.phase }); }));
  parts.push(wires);
  parts.push(thicket(hooks, { rows: 2, sides: 4, foot: { rings: 1 }, r: (q) => 1.2 - 0.9 * q, paint: (_q, _a, _k, p) => { p.pale = 0.7; p.thin = 0.5; } }));
  // The ball swells out of its string by a short neck.
  parts.push(thicket(balls, { rows: 13, sides: 14, solid: true, r: (q) => 0.24 * (1 - q) ** 2 + 0.96 * ease(-0.03, 0.56, q) * Math.sqrt(Math.max(0, 1 - (Math.max(q - 0.56, 0) / 0.44) ** 2 * 0.985)), form: (q, a) => 1 + 0.035 * Math.cos(8 * a) * Math.sin(Math.PI * q), paint: (q, a, _k, p) => { p.thin = 0.75; p.tip = 0.75 * ease(0.35, 0.95, q); p.pale = 0.4 * ease(0.3, 1, Math.cos(8 * a)); p.glow = 0.05; } }));
  rooted(parts, 0.2, H * 1.4, 0.6);
  return { soft: 'jelly', hard: 'stereom', scale: 0.5, hardScale: 0.3, print: 0, stain: 0.25, clear: 0.4, relief: 0.7, rate: 0.7 };
}

const MAKE: Record<Form, (m: Make) => Made> = { pen, soft, fan, plume, wire, harp };

export function coral(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 700 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)], parts: Part[] = [];
  const made = MAKE[form]({ P: genome.plan, U: (i, j) => U(10 + i, j), parts });
  return {
    kind: 'frond', mode: 'rooted', body: new Body(parts, { origin: V(0, 2.8, 0), dir: V(0, -1, 0), length: 3 }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false,
    family: `frond ${form}`, oddity: form, tissue: { ...made, dye: dyed(DYES[form], U(1), [U(2), U(3)], 0.2) },
  };
}
