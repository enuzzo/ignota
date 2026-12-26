import { Vector3 } from 'three/webgpu';
import { crust, LOBE_LAG, radiodontRig, type CrustSpec, type Feeler, type Lobe, type RadiodontSpec, type Trunk, type Walker } from '../../motion/crust';
import { sweep } from '../anatomy';
import type { Part } from '../parts';
import { bump, clamp01, curve, ease, eye, jointed, lerp, limb, thicket, tied, turnTo, type Podomere, type Stem } from './kit';
import { TAU, V } from './shared';
import { lie, spineOf, trunk, type Made, type Make, type Spine } from './spine';

/**
 * The armoured swimmers of Natantia: isopods, trilobites, radiodonts. Hard pieces stay hard: each
 * is carried by a bone of its own, and the animal bends only where two of them meet
 * (motion/crust.ts moves them, motion/rig.ts takes them to the shader).
 */

/** Ties a part whose bones change along it: `share` says where between which two each place is. */
function strung<T extends Part>(part: T, share: (u: number, out: number[]) => void): T {
  part.joint = (u, _a, out) => share(u, out);
  return part;
}
const tagged = <T extends Part>(part: T, organ: string, row = 0, side = 0): T => { part.tag = [organ, row, side]; return part; };
/** A feeler bends over a short way round each of its joints. */
const threaded = (joints: number[], body: number, bones: number[]) => (u: number, out: number[]) => {
  let k = 0;
  while (k < joints.length && u > joints[k] + 0.06) k++;
  out[0] = k ? bones[k - 1] : body; out[1] = k < joints.length ? bones[k] : out[0];
  out[2] = k < joints.length ? ease(joints[k] - 0.06, joints[k] + 0.06, u) : 0;
};

/** The row of plates, its hinges at the seams `us`, low on the flanks where the real ones are. */
function platesOn(s: Spine, us: number[], bones: number[], still: number, low: number): Trunk {
  return { bones, still, hinges: us.map((u) => { const f = s.at(u); return { at: s.off(u, 0, low), side: f.side.clone().negate(), up: f.up }; }) };
}

export function isopod({ parts, rings, P, U }: Make): Made {
  // Bathynomus and the trilobites: plates that overlap from head to tail, seven pairs of legs, a
  // tail shield, large eyes of many facets seen as one dark shine.
  const tri = U(1) < 0.45, n = tri ? 9 + Math.round(4 * P.count) : 7, L = 2.1 + 0.3 * P.size, broad = tri ? 0.82 + 0.16 * P.flare : 0.68 + 0.14 * P.flare, Q = lie(0.25 + 0.3 * U(10), 0.72 + 0.25 * U(11)), sw = 0.2 * (U(12) - 0.5), spiny = U(2) < 0.45 ? 0.35 + 0.5 * U(3) : 0;
  const w = (u: number) => broad * (0.74 + 0.28 * Math.sin(Math.PI * clamp01(0.08 + 0.9 * u))) * (1 - (tri ? 0.55 : 0.3) * ease(0.55, 1, u)), h = (u: number) => w(u) * (tri ? 0.34 : 0.5);
  const bend = 0.18 * U(4), s = spineOf([Q.put(L / 2, -bend, sw), Q.put(L / 6, bend, -sw * 0.5), Q.put(-L / 6, bend, -sw * 0.5), Q.put(-L / 2, -bend * 1.3, sw)], h, w, Q.up, true);
  const headU = tri ? 0.27 : 0.17, tailU = tri ? 0.8 : 0.72, seam = (j: number) => lerp(headU, tailU, j / n), pitch = (s.at(tailU).p.distanceTo(s.at(headU).p)) / n;
  // Bones: 0 the head, 1 to n the plates, n + 1 the tail, then limbs as they come.
  let count = n + 2;
  const bone = () => count++;
  const joints = platesOn(s, Array.from({ length: n + 1 }, (_, j) => seam(j)), Array.from({ length: n + 2 }, (_, i) => i), 1 + Math.floor(n * 0.4), 0.05);
  const spec: CrustSpec = { count: 0, tri, seed: U(30), trunk: joints, walkers: [], paddles: [], feelers: [], gills: [], fans: [], lag: tri ? 0.085 : 0.17, eyeBone: () => 0 };

  // Soft body under the plates: it bends evenly, half way between two seams it follows one plate.
  parts.push(tagged(strung(trunk(s, { rows: 60, sides: 24, form: (u) => 0.8 * lerp(0.3, 1, ease(0, 0.19, u)), paint: (u, a, _s, p) => { const k = Math.abs(Math.sin(((u - headU) / (tailU - headU)) * n * Math.PI)); p.pale = 0.5; p.hollow = 0.3 + 0.35 * (1 - k) ** 2 + 0.45 * (1 - ease(0.03, 0.17, u)); p.mark = 0.2 * ease(0, 1, Math.cos(a)); } }), (u, out) => {
    const x = ((u - headU) / (tailU - headU)) * n + 0.5, i = Math.min(Math.max(Math.floor(x), 0), n);
    out[0] = i; out[1] = i + 1; out[2] = ease(0.2, 0.8, Math.min(Math.max(x - i, 0), 1));
  }), 'trunk'));

  /** Height of the hem of the plates over a place `x` half widths from the middle, half heights. */
  const drop = tri ? 1.75 : 1.5, roof = (x: number) => 1.05 * Math.sqrt(Math.max(0, 1 - (x * 0.97) ** 2)) ** (tri ? 0.8 : 1) - drop * 0.462 * x ** 4;
  /** Room between a point and the inside of the plates, world units. Beyond their edge there is no end of it. */
  const line = s.line, q0 = V(0, 0, 0);
  const room = (p: Vector3): number => {
    let best = Infinity, at = 0;
    for (let i = 0; i < line.length; i++) { const d = line[i].distanceToSquared(p); if (d < best) { best = d; at = i; } }
    const u = at / (line.length - 1), f = s.at(u), x = Math.abs(q0.subVectors(p, f.p).dot(f.side)) / (w(u) * 1.06), y = q0.dot(f.up);
    return x > 1.03 ? 9 : h(u) * roof(Math.min(x, 1)) - 0.075 - y;
  };

  const ll = 0.85 + 0.35 * P.reach, spines: (Stem & { bone: number })[] = [], combs: (Stem & { bone: number })[] = [];
  // Legs: seven pairs, or one pair under each plate of a trilobite. Every leg has its plane; the planes fan out from front to back.
  for (let j = 0; j < n; j++) for (const z of [-1, 1]) {
    const u = (seam(j) + seam(j + 1)) / 2, W = w(u), t = j / (n - 1), f = s.at(u), fan = lerp(tri ? -0.35 : -0.5, tri ? 0.62 : 0.72, t);
    const grow = tri ? 0.8 + 0.22 * Math.sin(Math.PI * clamp01(0.2 + 0.7 * t)) : 0.74 + 0.34 * t, r = Math.min(W * 0.058, pitch * 0.27);
    const across = V(0, 0, 0), e = f.side.clone().multiplyScalar(z * Math.cos(fan)).addScaledVector(f.t, Math.sin(fan));
    across.crossVectors(e, f.up).normalize();
    const root = s.off(u, z * 0.5, -0.6);
    const reach = W * ll * grow, out = (0.62 * W) / Math.cos(fan);
    // Pieces: basis, ischium, merus, carpus, propodus, claw (a trilobite has one fewer). [length, angle over the level]
    const lens = tri ? [out * 0.62, out * 0.46, reach * 0.3, reach * 0.24, reach * 0.17] : [out * 0.6, out * 0.24, out * 0.24, reach * 0.24, reach * 0.3, reach * 0.2];
    const poses = (lift: number) => (tri ? [lift, lift - 0.04, -0.72, -1.02, -1.35] : [lift, lift + 0.02, lift + 0.02, -0.95, -1.05, -1.5]);
    const build = (lift: number, yaw = 0): Vector3[] => {
      const d = e.clone().applyAxisAngle(f.up, z * yaw), pts = [root.clone()];
      poses(lift).forEach((a, k) => pts.push(pts[k].clone().addScaledVector(d, Math.cos(a) * lens[k]).addScaledVector(f.up, Math.sin(a) * lens[k])));
      return pts;
    };
    // The beat stays inside the gap to the next leg, and the root is never lifted past the hem.
    const step = (tri ? 0.97 : 1.22) / (n - 1), span = lens[0] + lens[1] + reach * 0.3, swing = Math.min(Math.max((pitch * Math.cos(fan) * 0.85 + span * step * 0.8 - (tri ? 4.2 : 2.5) * r) / (span * 2 * Math.sin(Math.PI * spec.lag)), 0.06), tri ? 0.34 : 0.26);
    const clear = (lift: number) => {
      let least = Infinity;
      for (const yaw of [-swing, 0, swing + (tri ? 0 : 0.2)]) {
        const pts = build(lift, yaw), k1 = tri ? 2 : 3;
        for (let k = 0; k < k1; k++) for (let i = 0; i < 4; i++) least = Math.min(least, room(pts[k].clone().lerp(pts[k + 1], (i + 1) / 4)));
      }
      return least - r * 1.25;
    };
    let lo = -1.1, hi = 0.5;
    for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (clear(mid) > 0.015) lo = mid; else hi = mid; }
    const high = lo, rest = high - 0.17, pts = build(rest);
    const bones = tri ? [bone(), bone(), bone()] : [bone(), bone(), bone(), bone()], of = tri ? [0, 0, 1, 2, 2] : [0, 1, 1, 2, 2, 3], thick = tri ? [1, 0.95, 0.86, 0.72, 0.6, 0.4] : [1.12, 1, 0.98, 0.9, 0.76, 0.52, 0.3];
    const coxa: Podomere = { a: s.off(u, z * 0.36, -0.42), b: root, r0: r * 1.5, r1: r * 1.42, bone: 1 + j };
    const pieces: Podomere[] = [coxa, ...lens.map((_, k) => ({ a: pts[k], b: pts[k + 1], r0: r * thick[k], r1: r * thick[k + 1] * 1.06, bone: bones[of[k]] }))];
    parts.push(tagged(jointed({
      pieces, across, sides: tri ? 8 : 10, g: u, claw: 0.22,
      paint: (k, q, a, p) => {
        const tip = k === pieces.length - 1;
        p.mark = 0.55 * ease(0.35, 0.8, q) * (1 - ease(0.88, 0.97, q)); p.deep = 0.35 * bump(q - 0.62, 0.13) * ease(0.2, 0.9, -Math.sin(a)); p.tip = Math.max(p.tip, tip ? 0.85 * ease(0.35, 0.9, q) : 0.12); p.pale = Math.max(p.pale, 0.35 * ease(0.3, 1, Math.sin(a)) * (1 - q));
      },
    }), 'leg', j, z));
    const at = tri ? [pts[0], pts[2], pts[3]] : [pts[0], pts[1], pts[3], pts[5]];
    const walker: Walker = { plate: 1 + j, bones, z, row: j, at, across, up: f.up.clone(), ceiling: high - rest, swing };
    spec.walkers.push(walker);
    // Spines at the end of each piece, on the inner side, where the leg rakes and holds.
    const inner = new Vector3();
    for (let k = tri ? 2 : 3; k < lens.length - 1; k++) {
      const a = pts[k], b = pts[k + 1], d = b.clone().sub(a).normalize();
      inner.crossVectors(across, d).negate();
      for (let i = 0; i < 3; i++) { const c = a.clone().lerp(b, 0.4 + 0.27 * i).addScaledVector(inner, r * 0.5), l = r * (1.2 + 0.7 * i); spines.push({ from: c, to: c.clone().addScaledVector(inner, l * 0.8).addScaledVector(d, l * 0.75), r: r * 0.16, bone: bones[of[k]] }); }
    }
    if (tri) {
      // The upper branch: a shaft with a comb of flat blades, held under the pleura and trailing out behind the leg.
      const b0 = s.off(u, z * 0.56, -0.5), g = bone(), low = Math.min(high - 0.02, 0), dir = (yaw: number, lift: number) => f.side.clone().multiplyScalar(z * Math.cos(yaw)).addScaledVector(f.t, Math.sin(yaw)).multiplyScalar(Math.cos(lift)).addScaledVector(f.up, Math.sin(lift)), d = dir(fan * 0.6 + 0.35, low), long = W * (0.62 + 0.1 * P.reach);
      combs.push({ from: b0, to: b0.clone().addScaledVector(d, long), r: r * 0.42, dorsal: f.up, bone: g });
      for (let i = 0; i < 10; i++) { const c = b0.clone().addScaledVector(d, long * (0.36 + 0.066 * i)), y = dir(fan * 0.6 + 1.1 - 0.05 * i, low - 0.3), l = W * 0.27 * (1 - 0.45 * (i / 9)); combs.push({ from: c, to: c.clone().addScaledVector(y, l), r: r * 0.23, dorsal: f.up, bone: g }); }
      spec.gills.push({ bone: g, walker: spec.walkers.length - 1, at: b0, across, up: f.up.clone() });
    }
  }
  const stemBones = (part: Part, stems: { bone: number }[]) => { const o = [0, 0, 0, 0, 0], hold = part.hold!; part.joint = (u, _a, out) => { hold(u, o); out[0] = out[1] = stems[o[4]].bone; out[2] = 0; }; return part; };
  parts.push(stemBones(thicket(spines, { rows: 3, sides: 5, r: (q) => 1 - 0.8 * q, paint: (q, _a, _k, p) => { p.shell = 1; p.tip = 0.35 + 0.5 * q; } }), spines));
  if (tri) parts.push(stemBones(thicket(combs, { rows: 5, sides: 6, oval: [0.34, 1.5], r: (q) => 1 - 0.55 * q * q, paint: (q, _a, k, p) => { p.pale = 0.75; p.thin = 0.5; p.tip = k % 11 ? 0.45 * q : 0; p.mark = 0.3 * (1 - q); } }), combs));

  if (!tri) {
    // Five pairs of swimming plates under the tail, two leaves each, fringed with hair: they swim and they breathe.
    const hairs: (Stem & { bone: number })[] = [];
    for (let i = 0; i < 5; i++) {
      const u = tailU + 0.028 + 0.037 * i, f = s.at(u), W = w(u), l = 0.2 * W * (1.24 - 0.09 * i), d = f.up.clone().multiplyScalar(-Math.cos(0.5)).addScaledVector(f.t, Math.sin(0.5)), bones: [number, number] = [bone(), bone()], y = new Vector3().crossVectors(f.side, d);
      const hinge = s.off(u, 0, -0.62), elbow = hinge.clone().addScaledVector(d, l * 0.55);
      spec.paddles.push({ body: n + 1, bones, row: i, at: [hinge, elbow], side: f.side.clone() });
      for (const z of [-1, 1]) {
        const c = f.side.clone().multiplyScalar(z * W * 0.27);
        parts.push(tied(limb({ points: [hinge.clone().add(c).addScaledVector(d, -l * 0.12), hinge.clone().add(c).addScaledVector(d, l * 0.24), elbow.clone().add(c).addScaledVector(d, l * 0.05)], dorsal: y, oval: [0.2, 1], rows: 9, sides: 12, g: u, r: () => W * 0.12, paint: (q, _a, _s, p) => { p.shell = 1; p.mark = 0.4 * q; p.pale = 0.4; p.hollow = 0.6 * (1 - ease(0, 0.3, q)); } }), bones[0]));
        for (const leaf of [0, 1]) {
          const away = c.clone().addScaledVector(f.side, z * W * (leaf ? 0.085 : -0.06)).addScaledVector(y, leaf ? 0.006 : -0.006), long = l * (leaf ? 1.1 : 0.92), wide = W * (leaf ? 0.115 : 0.09), d2 = d.clone().addScaledVector(f.side, z * (leaf ? 0.16 : -0.05)).normalize(), b0 = elbow.clone().add(away);
          parts.push(tagged(tied(limb({ points: [elbow.clone().add(c).lerp(b0, 0.6).addScaledVector(d2, -0.015 - 0.16 * l), b0.clone().addScaledVector(d2, long * 0.5), b0.clone().addScaledVector(d2, long)], dorsal: y, oval: [0.07, 1], rows: 12, sides: 14, g: u, r: (q) => wide * (0.62 + 0.42 * Math.sin(Math.PI * (0.12 + 0.7 * q))), paint: (q, a, _s, p) => { p.shell = 1; p.pale = 0.55 + 0.3 * ease(0.7, 1, Math.max(q, Math.abs(Math.sin(a)))); p.thin = 0.75; p.mark = 0.35 * bump(Math.sin(a), 0.25) * (1 - q); } }), bones[1]), 'leaf', i, z * (1 + leaf)));
          const m = 11;
          for (let k = 0; k < m; k++) { const x = lerp(-1, 1, k / (m - 1)), c2 = b0.clone().addScaledVector(d2, long * (0.7 + 0.26 * Math.sqrt(1 - x * x))).addScaledVector(f.side, x * wide * 0.72); hairs.push({ from: c2, to: c2.clone().addScaledVector(d2, l * 0.42 * (1 - 0.35 * x * x)).addScaledVector(f.side, x * l * 0.22), r: 0.0052, dorsal: y, bone: bones[1] }); }
        }
      }
    }
    // As flat as the leaf at its edge: a round hair would be thicker than what it grows from.
    parts.push(stemBones(thicket(hairs, { rows: 2, sides: 3, oval: [0.4, 1], r: (q) => 1 - 0.7 * q, paint: (q, _a, _k, p) => { p.pale = 0.8; p.tip = 0.4 * q; p.thin = 0.6; } }), hairs));
  }

  // The plates. Each is an arch whose hind edge lies over the next one, and slides on it.
  const plate = (u0: number, u1: number, o: { rise?: number; spine?: number; head?: number; tail?: number; id: number; bone: number }) => {
    const pts: Vector3[] = [];
    for (let k = 0; k <= 12; k++) { const u = lerp(u0, u1, k / 12), f = s.at(u); pts.push(f.p.addScaledVector(f.t, Math.min(u, 0) * L)); }
    const um = (u0 + u1) / 2;
    parts.push(tagged(tied(sweep({
      points: pts, dorsal: s.over, rows: o.tail || o.head ? 44 : 24, sides: 64, g: um, radius: (q) => h(lerp(u0, u1, q)) * 0.9,
      section: (q, a, o3) => {
        const u = lerp(u0, u1, q), t = a < Math.PI ? a / Math.PI : (TAU - a) / Math.PI;
        // Around runs over the back from one edge to the other and returns inside: an open arch.
        const x = lerp(-1, 1, t), over = a < Math.PI ? 1 : 0;
        const end = o.head ? Math.sqrt(1 - (1 - clamp01(q * 1.2)) ** 2.4) : o.tail ? Math.sqrt(1 - clamp01(q * 1.01 - 0.01) ** 2.6) : 1;
        const lobe = tri ? 0.14 * bump(x, 0.2) - 0.09 * bump(Math.abs(x) - 0.36, 0.07) : 0, W2 = w(u) * end * (1.05 + 0.05 * q);
        // The hind margin rolls into a thin lip; a furrow in front of it, and fine lines of growth.
        const lip = o.tail || o.head ? 0 : 0.055 * ease(0.8, 0.93, q) - 0.045 * bump(q - 0.76, 0.05), grown = 0.007 * Math.max(0, Math.sin(q * 44 + 2.2 * Math.sin(Math.abs(x) * 7 + o.id))) * ease(0.2, 0.5, q);
        const rise = 1.05 + (o.rise ?? 0) + 0.12 * q + lip + grown + lobe * 1.6 + (o.tail ? 0.13 * Math.max(0, Math.cos(x * 21)) ** 2 * ease(0.1, 0.5, q) + 0.22 * bump(x, 0.09) * (1 - q) : 0) + (o.tail || o.head ? 0 : 0.1 * bump(x, 0.08) + 0.07 * bump(Math.abs(x) - 0.5, 0.05)) * ease(0.1, 0.6, q);
        const y = h(u) * (rise * Math.sqrt(Math.max(0, 1 - (x * 0.97) ** 2)) ** (tri ? 0.8 : 1) * (0.35 + 0.65 * end) - drop * 0.42 * Math.abs(x) ** 4 * 1.1) * (o.head ? end ** 0.7 : 1) - (o.head ? 0.22 * h(u) * (1 - end) : 0);
        // Thin at every edge that shows: a plate is a shell, not a slab.
        const thin = over ? 0 : (0.05 + 0.02 * (1 - Math.abs(x))) * (1 - 0.72 * ease(0.72, 1, Math.max(q, Math.abs(x))));
        o3[0] = y - thin; o3[1] = x * W2 * (over ? 1 : 0.985);
        o3[2] = (o.tail ? 0.16 * Math.max(0, Math.cos(x * 21)) * ease(0.7, 1, q) : o.head ? 0.5 * Math.abs(x) ** 5 : (0.42 + 0.35 * (o.spine ?? 0)) * Math.abs(x) ** 4 + 0.05 * x * x) * w(u) * (q > 0.4 ? (q - 0.4) / 0.6 : 0) * 1.3;
      },
      paint: (q, a, _s, p) => {
        const t = a < Math.PI ? a / Math.PI : (TAU - a) / Math.PI, x = lerp(-1, 1, t);
        p.shell = 1; if (a > Math.PI) { p.pale = 0.4; p.hollow = 0.6; return; }
        const body = !o.tail && !o.head, line2 = Math.max(0, Math.sin(q * 44 + 2.2 * Math.sin(Math.abs(x) * 7 + o.id))) ** 3 * ease(0.2, 0.5, q);
        p.hollow = 0.6 * bump(q, 0.1) + (tri ? 0.55 * bump(Math.abs(x) - 0.36, 0.06) : 0) + (body ? 0.5 * bump(q - 0.76, 0.05) + 0.16 * (1 - line2) * ease(0.3, 0.6, q) * (1 - ease(0.8, 0.9, q)) : 0);
        p.mark = o.tail ? 0.85 * ease(0.2, 0.8, 0.5 - 0.5 * Math.cos(x * 21)) * ease(0, 0.2, q) : 0.85 * ease(0.25, 0.8, q) * (1 - ease(0.85, 0.97, q)) * (0.6 + 0.4 * Math.sin(Math.abs(x) * 11 + 0.6 * o.id)) + (o.head ? 0.7 * bump(Math.abs(x) - 0.62, 0.22) * ease(0.2, 0.6, q) : 0); p.deep = o.tail || o.head ? 0 : 0.7 * bump(Math.abs(x) - 0.5, 0.045) * bump(q - 0.72, 0.12); p.pale = 0.75 * ease(0.86, 0.98, q) + 0.5 * ease(0.86, 1, Math.abs(x)); p.tip = 0.5 * bump(Math.abs(x) - 0.62, 0.1) * bump(q - 0.5, 0.25); p.thin = 0.45 * ease(0.8, 1, Math.max(q, Math.abs(x)));
      },
    }), o.bone), 'plate', o.bone));
    if (o.spine && !o.head) { const b = s.off(u1, 0, 1.12), l = h(um) * (0.5 + 0.9 * o.spine); parts.push(tied(limb({ points: curve([b.clone().add(V(0.06, -0.03, 0)), b.clone().addScaledVector(s.dir(u1, 0, 0.7, 0.5), l * 0.5), b.clone().addScaledVector(s.dir(u1, 0, 1, 1.4), l)], 8), rows: 12, sides: 9, close: 'end', g: um, r: (q) => 0.045 * (1 - 0.85 * q) + 0.03 * bump(q, 0.15), paint: (q, _a, _s, p) => { p.shell = 1; p.tip = 0.7 * q; p.mark = 0.5 * (1 - q); } }), o.bone)); }
  };
  plate(tailU, 1, { tail: 1, id: 0, bone: n + 1 });
  for (let j = n - 1; j >= 0; j--) plate(seam(j) - 0.012, seam(j + 1) + 0.025, { spine: spiny, id: j, bone: 1 + j });
  plate(-0.045, headU + 0.03, { head: 1, rise: 0.1, id: 3, bone: 0 });
  // Under the head the mouth is closed by two pairs of plates, the hinder ones like a pair of hands.
  for (const z of [-1, 1]) for (const k of [0, 1]) parts.push(tied(limb({ points: curve([s.off(0.15 - 0.03 * k, z * (0.3 - 0.08 * k), -0.5), s.off(0.1 - 0.03 * k, z * (0.27 - 0.08 * k), -0.62 + 0.12 * k), s.off(0.045 - 0.025 * k, z * (0.1 - 0.02 * k), -0.4 + 0.16 * k)], 8), dorsal: Q.up, oval: [0.34, 1], rows: 16, sides: 14, g: 0.08, r: (u) => w(0.1) * (0.13 - 0.03 * k) * (0.75 + 0.45 * Math.sin(Math.PI * u)), form: (u) => 1 - 0.13 * bump(u - 0.45, 0.04), paint: (u, _a, _s, p) => { p.shell = 0.35; p.mark = 0.75 * ease(0, 0.5, u); p.tip = 0.6 * ease(0.8, 1, u); p.hollow = 0.55 * bump(u - 0.45, 0.06) + 0.45; } }), 0));
  const er = w(0.12) * (tri ? 0.12 : 0.13);
  for (const z of [-1, 1]) parts.push(tied(eye(rings, parts.length, s.off(tri ? 0.15 : 0.09, z * (tri ? 0.56 : 0.72), tri ? 0.92 : 0.66), s.dir(0.1, z * 0.8, 0.7, -0.3), er, { g: 0.1, stalk: tri ? 0.8 : 0.35, paint: (_u, _a, _s, p) => { p.shell = 1; p.mark = 0.6; } }), 0));
  // Antennae, and the fan of swimming plates beside the tail of an isopod.
  const al = tri ? 1.1 : 0.9 + 0.8 * U(6);
  for (const z of [-1, 1]) for (const k of tri ? [1] : [1, 0.45]) {
    const at = [0.1, 0.36, 0.62], bones = at.map(bone), feeler = limb({ points: curve([s.off(0.11, z * 0.12, 0), s.off(0.03, z * 0.3, 0), s.off(0, z * (0.6 + 0.3 * k), 0.25, -al * 0.35 * k), s.off(0, z * (1.3 + k), 0.7 * k, -al * 0.75 * k + 0.1), s.off(0.1, z * (1.9 + k), 0.6 * k, -al * 0.4 * k)]), rows: 84, sides: 8, g: 0.02, r: (u) => 0.034 * k ** 0.4 * (1 - 0.8 * u) * (1 + 0.35 * (1 - ease(0.05, 0.3, u))), form: (u) => 0.9 + 0.2 * Math.abs(Math.sin(u * 50)), paint: (u, _a, _s, p) => { p.shell = 1; p.mark = 0.7 * ease(0, 0.6, Math.sin(u * 32)); p.hollow = 0.5 * (1 - Math.abs(Math.sin(u * 50))) ** 3; } });
    parts.push(tagged(strung(feeler, threaded(at, 0, bones)), 'feeler', k, z));
    const f = s.at(0.03);
    spec.feelers.push({ body: 0, bones, at: at.map((u) => feeler.frame(u).point), up: f.up, side: f.side, z, k: z + k * 2 } satisfies Feeler);
  }
  if (!tri) for (const z of [-1, 1]) [[0.55, 0.42], [0.95, 0.34]].forEach(([q, l], k) => {
    const b = s.off(0.9, z * 0.6, -0.5), d = s.dir(0.95, z * q, -0.16, 0.9).normalize(), g = bone(), f = s.at(0.9);
    parts.push(tied(limb({ points: [b, b.clone().addScaledVector(d, l * 0.5), b.clone().addScaledVector(d, l)], dorsal: s.over, oval: [0.1, 1], rows: 16, sides: 20, g: 0.95, r: (u) => 0.07 + 0.06 * u, paint: (u, a, _s, p) => { p.shell = 1; p.mark = 0.6 * (1 - u); p.pale = 0.7 * ease(0.8, 1, Math.max(u, Math.abs(Math.sin(a)) - 0.05)); p.hollow = 0.3 * bump(Math.sin(a), 0.12) * (1 - u); p.thin = 0.4; } }), g));
    spec.fans.push({ bone: g, body: n + 1, at: b, up: f.up, side: f.side, z, k: k ? 1 : 0.45 });
  });
  spec.count = count;
  return { mode: 'swim', rig: crust(spec), tissue: { soft: 'mantle', hard: 'carapace', scale: 0.4, hardScale: 0.6, print: 0.25, stain: 0.55, rate: 2.2, relief: 1 } };
}

export function radiodont({ parts, rings, P, U }: Make): Made {
  // Anomalocaris and Peytoia: a row of swimming lobes on each flank that overlap like shingles,
  // blades of gill along the back, a head shield, eyes on
  // stalks, a pair of jointed grasping limbs, a fan of blades at the tail.
  const n = 9 + Math.round(7 * P.count), L = 2 + 0.25 * P.size, broad = 1.05 + 0.55 * P.flare, Q = lie(0.2 + 0.3 * U(10), 0.8 + 0.25 * U(11)), sw = 0.24 * (U(12) - 0.5);
  const w = (u: number) => 0.3 * broad * (0.62 + 0.45 * Math.sin(Math.PI * clamp01(0.15 + u * 0.75))) * (1 - 0.65 * ease(0.5, 1, u)), h = (u: number) => w(u) * 0.62;
  const s = spineOf([Q.put(L / 2, 0.02, sw), Q.put(L / 5, 0.12, -sw * 0.4), Q.put(-L / 5, 0.06, -sw), Q.put(-L / 2, 0.16, sw)], h, w, Q.up, true);
  const seg = (u: number) => (u - 0.2) / 0.76 * n, station = (j: number) => 0.2 + (0.76 * (j + 0.35)) / n, pitch = (L * 0.76) / n;
  // Bones: 0 the head, 1 to n the segments, then limbs.
  let count = n + 1;
  const bone = () => count++;
  const seams = [0.18, ...Array.from({ length: n - 1 }, (_, j) => (station(j) + station(j + 1)) / 2)];
  const joints = platesOn(s, seams, Array.from({ length: n + 1 }, (_, i) => i), 1 + Math.floor(n * 0.25), 0), axis = s.at(0.03);
  const heads = [-1, 1].map(() => bone());
  const spec: RadiodontSpec = { count: 0, seed: U(30), trunk: joints, lobes: [], feelers: [], arms: [], stalks: [], blades: [], eyeBone: (at) => { q0.fromArray(at as number[]).sub(s.at(0.1).p); return heads[q0.dot(s.at(0.1).side) < 0 ? 0 : 1]; } }, q0 = V(0, 0, 0);
  parts.push(tagged(strung(trunk(s, {
    rows: 150, sides: 36,
    form: (u) => 1 + (u > 0.2 ? 0.09 * (1 - ((seg(u) % 1 + 1) % 1)) - 0.03 : 0),
    paint: (u, a, _s, p) => {
      const k = u > 0.2 ? ((seg(u) % 1) + 1) % 1 : 0.4, back = ease(0, 0.8, Math.cos(a));
      p.hollow = 0.8 * bump(k - 1, 0.12) + 0.5 * bump(k, 0.06); p.mark = (0.75 * ease(0.45, 0.95, k) + 0.3) * back; p.pale = 0.6 * ease(0.2, 0.9, -Math.cos(a)) + 0.35 * bump(k - 0.12, 0.09) * back;
      p.deep = 0.5 * back * bump(Math.abs(turnTo(a, 0)), 0.2) * bump(k - 0.5, 0.25); p.shell = back > 0.4 ? 1 : 0;
    },
  }), (u, out) => {
    const x = seg(u) - 0.35, i = Math.floor(x);
    if (u < station(0)) { out[0] = 0; out[1] = 1; out[2] = ease(0.13, station(0), u); } else { out[0] = Math.min(1 + i, n); out[1] = Math.min(2 + i, n); out[2] = i >= n - 1 ? 0 : x - i; }
  }), 'trunk'));
  // Head shield and mouth cone.
  parts.push(tied(limb({ points: curve([s.off(0.2, 0, 0.5), s.off(0.1, 0, 1), s.off(0, 0, 0.75, -0.06)]), dorsal: s.over, oval: [0.25, 1], rows: 26, sides: 26, g: 0.08, r: (u) => w(0.1) * (0.92 - 0.25 * u),
    paint: (u, a, _s, p) => { p.shell = 1; p.mark = 0.8 * (1 - bump(u - 0.5, 0.25) * 0.7); p.pale = 0.8 * bump(Math.abs(Math.sin(a)) - 1, 0.12); } }), 0));
  const long = 0.75 + 0.75 * P.reach;
  for (let j = 0; j < n; j++) for (const z of [-1, 1]) {
    const u = station(j), t = j / (n - 1), len = 0.86 * long * Math.sin(Math.PI * (0.2 + 0.7 * t) ** 0.9) ** 0.7, f = s.at(u), ph = -j * LOBE_LAG, out = f.side.clone().multiplyScalar(z);
    const p0 = s.off(u, z * 0.8, -0.12), mid = V(0, 0, 0);
    /** Half the lobe from its front edge to its hind one, at q of its span. */
    const half = (q: number) => pitch * 0.92 * (0.72 + 0.5 * Math.sin(Math.PI * clamp01(q * 0.86 + 0.06)) ** 0.8) * Math.sqrt(1 - (q * 0.995) ** 3.4) * (1 - 0.28 * q * q);
    const place = (q: number, c: number, o: Vector3) => { const k = half(q) * c; return o.copy(p0).addScaledVector(out, len * q * (1 - 0.08 * q) - 0.02).addScaledVector(f.t, len * 0.4 * q * q + k).addScaledVector(f.up, -0.06 * len * q * q - k * (0.09 + 0.46 * ease(0, 0.8, q))); };
    const lobe = sweep({
      points: Array.from({ length: 13 }, (_, i) => place(i / 12, 0, V(0, 0, 0))), dorsal: f.up, rows: 26, sides: 22, g: u, radius: () => pitch * 0.5, byPoint: true,
      section: () => {},
      paint: (q, a, _s, p) => {
        const trail = 0.5 - 0.5 * Math.cos(a), m = len * 0.34 * q * q, rib = Math.max(0, Math.cos(q * 34));
        p.thin = 0.35 + 0.6 * q; p.mark = 0.5 * rib * (1 - q) + 0.35 * (1 - q) + 0.25 * bump(trail - 0.2, 0.12) * (1 - q); p.tip = 0.85 * ease(0.82, 1, q) + 0.5 * ease(0.86, 1, trail) * ease(0.1, 0.5, q); p.pale = 0.35 * trail; p.hollow = 0.5 * bump(q, 0.1);
        // The tanks have no joints: there the lobes ride a plain wave.
        p.fx = s.over.x * m; p.fy = s.over.y * m; p.fz = s.over.z * m; p.phase = ph - q * 1.1;
      },
    });
    const flat = (q: number, a: number, o: number[]) => {
      // Round from the front edge over the top to the hind edge and back below. Rays stiffen it from the front edge.
      const c = -Math.cos(a), over = -z * Math.sin(a); place(q, c, mid);
      const thick = (0.034 * (1 - q) ** 1.5 + 0.007) * (1 - 0.6 * c) * Math.sqrt(Math.max(0, 1 - q ** 8)), ray = 0.007 * Math.max(0, Math.cos(q * 34 - c * 1.2)) * (1 - q) * (1 - c * c);
      mid.addScaledVector(f.up, over * thick * 0.7 + (over > 0 ? ray : 0)); o[0] = mid.x; o[1] = mid.y; o[2] = mid.z;
    };
    lobe.at = flat;
    const own = lobe.sample; lobe.sample = (q, a, o) => { own(q, a, o); const x = [0, 0, 0]; flat(q, a, x); o.px = x[0]; o.py = x[1]; o.pz = x[2]; return o; };
    const b1 = bone(), b2 = bone();
    parts.push(tagged(strung(lobe, (q, o) => { if (q < 0.2) { o[0] = 1 + j; o[1] = b1; o[2] = ease(-0.02, 0.2, q); } else { o[0] = b1; o[1] = b2; o[2] = ease(0.28, 0.95, q); } }), 'lobe', j, z));
    const m0 = place(0, 0, V(0, 0, 0)), m1 = place(0.5, 0, V(0, 0, 0));
    spec.lobes.push({ body: 1 + j, bones: [b1, b2], row: j, z, at: [m0, m1], back: f.t.clone(), side: f.side.clone(), out: [place(0.4, 0, V(0, 0, 0)).sub(m0).normalize(), place(0.8, 0, V(0, 0, 0)).sub(m1).normalize()], steep: (len * 0.55) / pitch } satisfies Lobe);
    // Setal blades (gills) laid over the root of each lobe.
    if (z > 0 && j < n - 1) parts.push(tied(sweep({
      points: curve([s.off(u, -0.89, 0.38), s.off(u, -0.5, 0.88), s.off(u, 0, 1.03), s.off(u, 0.5, 0.88), s.off(u, 0.89, 0.38)], 20), dorsal: f.t, rows: 88, sides: 8, g: u, radius: () => 0.03,
      section: (q, a, o) => { const k = 0.5 + 0.5 * Math.cos(q * 22 * TAU), e = Math.sin(Math.PI * q) ** 0.4; o[0] = (Math.cos(a) * 0.5 + 0.35) * pitch * 1.3 * e * lerp(0.55, 1, k); o[1] = Math.sin(a) * (0.012 + 0.012 * k) * e; },
      paint: (q, a, _s, p) => { p.pale = 0.75 * (0.5 + 0.5 * Math.cos(q * 22 * TAU)); p.hollow = 0.5 * (0.5 - 0.5 * Math.cos(q * 22 * TAU)); p.tip = 0.5 * ease(0.3, 1, Math.cos(a)); p.thin = 0.5; },
    }), 1 + j));
  }
  // Tail fan: three pairs of upright blades, and sometimes two long streamers.
  const fan = 0.5 + 0.35 * U(3), end = s.at(0.95);
  for (let j = 0; j < 3; j++) for (const z of [-1, 1]) {
    const b = s.off(0.93 + 0.02 * j, z * 0.5, 0.2), d = s.dir(0.95, z * (0.55 - 0.1 * j), 0.75 - 0.32 * j, 0.7 + 0.3 * j).normalize(), g = bone();
    parts.push(tied(limb({ points: curve([b, b.clone().addScaledVector(d, fan * 0.5), b.clone().addScaledVector(d, fan).addScaledVector(s.dir(0.95, 0, 0, 1), 0.14)], 10), dorsal: s.dir(0.95, z, -0.6, 0), oval: [0.08, 1], rows: 18, sides: 14, g: 1, r: (u) => 0.035 + 0.1 * Math.sin(Math.PI * clamp01(u * 0.8 + 0.1)),
      paint: (u, _a, _s, p) => { p.thin = 0.6; p.mark = 0.8 * ease(0.35, 0.5, u) * (1 - ease(0.62, 0.75, u)); p.tip = 0.9 * ease(0.8, 1, u); } }), g));
    spec.blades.push({ bone: g, at: b, up: end.up, side: end.side, z, k: j });
  }
  if (U(4) < 0.55) for (const z of [-1, 1]) {
    const at = [0.08, 0.36, 0.64], bones = at.map(bone), thread = limb({ points: curve([s.off(0.98, z * 0.3, 0.3), s.off(1, z * 1.4, 0.8, 0.5), s.off(1, z * 1.9, -0.4, 1.1 + 0.5 * U(5))]), rows: 40, sides: 8, g: 1, r: (u) => 0.022 * (1 - 0.75 * u), form: (u) => 1 + 0.25 * Math.sin(u * 160), paint: (u, _a, _s, p) => { p.mark = 0.5 + 0.4 * Math.sin(u * 40); p.fy = 0.12 * u * u; p.phase = z - u * 3; } });
    parts.push(strung(thread, threaded(at, n, bones)));
    spec.feelers.push({ body: n, bones, at: at.map((u) => thread.frame(u).point), up: end.up, side: end.side, z, k: z });
  }
  // Eyes on stalks: the stalk swells into the bulb that carries the eye and closes under its lid, with no edge of its own.
  const er = 0.09 + 0.03 * U(6), st = 0.2 + 0.25 * U(7), brow = s.at(0.1);
  [-1, 1].forEach((z, i) => {
    const b = s.off(0.1, z * 0.7, 0.45), d = s.dir(0.1, z, 0.55, -0.25).normalize(), e = b.clone().addScaledVector(d, st);
    parts.push(tied(limb({ points: curve([b.clone().addScaledVector(d, -0.08), b.clone().addScaledVector(d, st * 0.5), e]), rows: 24, sides: 28, g: 0.1, close: 'start', r: (u) => { const d = ((1 - u) * (st + 0.08)) / er; return er * (0.62 + 0.5 * bump(u, 0.25) + 0.8 * ease(2.6, 0.6, d) - 0.36 * (1 - Math.sqrt(1 - clamp01((0.5 - d) / 0.36) ** 2))); }, form: (u) => 1 + 0.06 * Math.sin(u * 40) * ease(0.6, 0.4, u), paint: (u, _a, _s, p) => { p.mark = 0.5; p.pale = 0.5 * u; } }), heads[i]));
    parts.push(tied(eye(rings, parts.length, e, d, er, { g: 0.1, stalk: 0.8, paint: (u, _a, _s, p) => { const w = ease(0, 0.5, u); p.mark = 0.5 - 0.1 * w; p.pale = 0.5 * (1 - w); } }), heads[i]));
    spec.stalks.push({ bone: heads[i], at: b, up: brow.up, side: brow.side, z });
  });
  // The great appendages: rings that taper, a blade of spines under each.
  const nr = 11, al = 0.8 + 0.5 * P.lean, hook = 0.7 + 0.9 * U(8), anchors = [0, 3, 6, 9];
  for (const z of [-1, 1]) {
    const pts: Vector3[] = [], bones = anchors.map(bone);
    let q = s.off(0.03, z * 0.42, -0.35), an = 0.15;
    for (let k = 0; k <= nr; k++) { pts.push(q.clone()); q = q.clone().addScaledVector(s.dir(0.02, z * 0.12 * (1 - k / nr), Math.sin(an), -Math.cos(an)), al / nr); an -= (hook * 2.2 * (k / nr)) / nr * 1.4 - (k < 3 ? 0.12 : 0); }
    // A ring is one hard piece: all of it turns by the same share.
    const held = (u: number, o: number[]) => { const k = Math.min(Math.floor(u * nr + 1e-6), nr - 1), i = Math.min(Math.floor(k / 3), 3); o[0] = bones[i]; o[1] = bones[Math.min(i + 1, 3)]; o[2] = i < 3 ? (k - i * 3) / 3 : 0; };
    const line = curve(pts, 66), arm = limb({
      points: line, dorsal: s.over, rows: 121, sides: 16, spread: 'even', g: 0.02, r: (u) => 0.105 * (1 - 0.72 * u), form: (u) => { const k = (u * nr) % 1; return 0.8 + 0.27 * ease(0, 0.75, k) - 0.24 * ease(0.86, 1, k); },
      paint: (u, a, _s, p) => { const k = (u * nr) % 1; p.shell = 1; p.mark = 0.75 * ease(0.5, 0.95, k) * ease(-0.4, 0.4, Math.cos(a)); p.hollow = 0.85 * Math.max(bump(k, 0.07), bump(k - 1, 0.07)); p.pale = 0.5 * ease(0, 0.9, -Math.cos(a)); p.fy = 0.06 * u * u; p.phase = z * 0.6; },
    });
    parts.push(tagged(strung(arm, held), 'arm', 0, z));
    spec.arms.push({ bones, at: anchors.map((k) => arm.frame(k / nr).point), side: axis.side, up: axis.up, z });
    for (let k = 1; k < nr; k++) for (const e of [-1, 1]) {
      const f = arm.frame((k + 0.5) / nr), len = (k % 2 ? 0.2 : 0.13) * (1 - 0.45 * (k / nr)) * (0.8 + 0.6 * U(9)), d = f.dorsal.clone().negate().addScaledVector(f.side, e * 0.35).addScaledVector(f.tangent, 0.5).normalize(), b = f.point.clone().addScaledVector(f.dorsal, -0.05 * (1 - 0.7 * k / nr));
      parts.push(strung(limb({ points: [b, b.clone().addScaledVector(d, len * 0.5), b.clone().addScaledVector(d, len).addScaledVector(f.tangent, len * 0.25)], rows: 7, sides: 7, close: 'end', g: 0.02, r: (u) => 0.02 * (1 - 0.85 * u), paint: (u, _a, _s, p) => { p.shell = 1; p.tip = 0.6 * u; p.pale = 0.5; p.fy = 0.06 * (k / nr) ** 2; p.phase = z * 0.6; } }), (_u, o) => held((k + 0.5) / nr, o)));
    }
  }
  spec.count = count;
  return { mode: 'swim', rig: radiodontRig(spec), tissue: { soft: 'jelly', hard: 'carapace', scale: 0.6, hardScale: 0.45, print: 0.15, stain: 0.5, clear: 0.35, rate: 3.1, relief: 0.75, nacre: 0.25 } };
}
