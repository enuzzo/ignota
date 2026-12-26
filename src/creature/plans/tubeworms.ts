import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import type { Den } from '../../motion/den';
import { Body, type Paint, type Part } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, ODD, along, bare, blooms, bump, clamp01, curve, denned, dyed, ease, flank, grafted, housed, lerp, limb, nearest, rooted, spot, sprung, thicket, turned, type Dye, type Place, type Seat, type Stem } from './kit';
import { bed, colony, type Grow, type Reef, standing, type Settle } from './reef';
import { TAU, V } from './shared';
import type { Plan } from './types';

/**
 * Serpula: animals that build the tube they live in and show the water only a crown
 * (docs/FAUNA-NOTES.md, part 7). The Christmas tree worm in its coral, the banded fan of a
 * feather duster, the spiral crown of Sabella, a red Serpula with its stopper, a worm snail,
 * the lacework of Filograna.
 */
type Form = 'tree' | 'fan' | 'twist' | 'stopper' | 'snail' | 'lace';
const FORMS: Form[] = ['tree', 'fan', 'twist', 'stopper', 'snail', 'lace'];
const DYES: Record<Form, Dye[]> = {
  tree: [
    [[0.62, 0.16, 250], [0.42, 0.17, 262], [0.97, 0.01, 240], [0.82, 0.13, 210], [0.55, 0.17, 260]],
    [[0.8, 0.16, 88], [0.62, 0.17, 60], [0.98, 0.02, 95], [0.95, 0.06, 95], [0.7, 0.17, 65]],
    [[0.55, 0.2, 28], [0.38, 0.16, 25], [0.97, 0.01, 60], [0.92, 0.06, 60], [0.55, 0.2, 28]],
    [[0.5, 0.16, 310], [0.34, 0.14, 305], [0.96, 0.02, 320], [0.78, 0.15, 55], [0.52, 0.17, 330]],
  ],
  fan: [
    [[0.88, 0.04, 70], [0.42, 0.11, 30], [0.98, 0.01, 90], [0.6, 0.15, 30], [0.68, 0.13, 35]],
    [[0.82, 0.06, 310], [0.42, 0.14, 310], [0.98, 0.01, 320], [0.88, 0.1, 90], [0.62, 0.15, 330]],
    [[0.9, 0.05, 95], [0.55, 0.15, 55], [0.98, 0.01, 95], [0.4, 0.09, 35], [0.7, 0.15, 60]],
    [[0.72, 0.1, 190], [0.32, 0.07, 220], [0.97, 0.02, 180], [0.9, 0.09, 110], [0.55, 0.1, 190]],
  ],
  twist: [
    [[0.92, 0.04, 85], [0.6, 0.15, 50], [0.98, 0.01, 90], [0.72, 0.16, 60], [0.72, 0.13, 50]],
    [[0.86, 0.05, 340], [0.5, 0.15, 345], [0.98, 0.01, 350], [0.42, 0.14, 330], [0.65, 0.16, 350]],
    [[0.8, 0.07, 215], [0.42, 0.11, 240], [0.97, 0.01, 210], [0.9, 0.08, 160], [0.58, 0.11, 230]],
    [[0.66, 0.18, 35], [0.38, 0.14, 25], [0.96, 0.04, 70], [0.86, 0.14, 80], [0.6, 0.2, 35]],
    [[0.84, 0.12, 105], [0.45, 0.1, 130], [0.97, 0.04, 105], [0.7, 0.14, 150], [0.62, 0.13, 120]],
    [[0.6, 0.17, 320], [0.34, 0.15, 310], [0.96, 0.02, 330], [0.88, 0.08, 350], [0.56, 0.18, 330]],
  ],
  stopper: [
    [[0.55, 0.21, 28], [0.94, 0.02, 60], [0.96, 0.02, 80], [0.66, 0.2, 35], [0.55, 0.21, 28]],
    [[0.68, 0.18, 48], [0.94, 0.03, 80], [0.95, 0.025, 90], [0.88, 0.1, 80], [0.62, 0.19, 40]],
    [[0.6, 0.16, 345], [0.94, 0.02, 350], [0.93, 0.03, 330], [0.86, 0.08, 20], [0.58, 0.19, 5]],
    [[0.45, 0.12, 265], [0.9, 0.05, 220], [0.94, 0.02, 220], [0.75, 0.13, 200], [0.5, 0.14, 270]],
  ],
  snail: [
    [[0.42, 0.07, 45], [0.6, 0.17, 45], [0.9, 0.03, 75], [0.72, 0.18, 50], [0.5, 0.14, 35]],
    [[0.34, 0.05, 330], [0.5, 0.12, 320], [0.88, 0.03, 330], [0.6, 0.19, 15], [0.45, 0.15, 350]],
    [[0.6, 0.12, 80], [0.42, 0.09, 60], [0.92, 0.03, 90], [0.4, 0.08, 40], [0.55, 0.14, 60]],
  ],
  lace: [
    [[0.95, 0.02, 80], [0.8, 0.07, 50], [0.98, 0.01, 90], [0.62, 0.2, 28], [0.8, 0.1, 40]],
    [[0.93, 0.02, 330], [0.76, 0.08, 340], [0.98, 0.01, 330], [0.68, 0.16, 350], [0.78, 0.1, 350]],
    [[0.92, 0.03, 200], [0.74, 0.07, 210], [0.98, 0.01, 200], [0.8, 0.15, 75], [0.75, 0.08, 220]],
  ],
};

type Make = Grow;
type Made = Omit<TissueSpec, 'dye'>;

/** The feathers of a crown: radioles, and on each two rows of pinnules turned to its inner face. */
class Radioles {
  private rods: Stem[] = []; private feathers: { k: number; face: Vector3; pins: number; long: number }[] = []; private pins: Stem[] = []; private at: [number, number][] = []; private band: number[] = [];
  constructor(private bands: number, private edge = 0.15, private rows = 10) {}
  /** `face` is the side the pinnules open to. */
  add(from: Vector3, via: Vector3, to: Vector3, face: Vector3, r: number, pins: number, long: number, phase: number, offset = 0, on?: Place) {
    const k = this.rods.length;
    this.rods.push({ on, from, via, to, r, phase, dorsal: face }); this.band.push(offset); this.feathers.push({ k, face, pins, long });
  }
  private comb(rods: Part, { k, face, pins, long }: { k: number; face: Vector3; pins: number; long: number }) {
    const t = new Vector3(), side = new Vector3(), rod = this.rods[k], r = rod.r;
    // Every ray sets its pinnules at a pace of its own: in step with its neighbours' they would join up into rings, and the crown into a doily.
    const ahead = unitAt(ODD + 2, k, 9), pace = 0.9 + 0.24 * unitAt(ODD + 2, k, 10);
    for (let i = 0; i < pins; i++) {
      const x = clamp01((i + ahead + 0.5 * (unitAt(ODD + 2, k * 128 + i, 11) - 0.5)) / pins), q = 0.1 + 0.89 * x ** pace, p = new Vector3();
      along(rod, q, p, t); rods.line!(k, q, p); side.crossVectors(t, face).normalize();
      const n = new Vector3().crossVectors(side, t), l = long * Math.min(1.25, 0.5 + 1.1 * q) * (1 - 0.7 * ease(0.74, 1, q));
      // Each curls in over the groove at its own pace: a comb of equal teeth is not a feather.
      for (const z of [-1, 1]) {
        const odd = (j: number) => unitAt(ODD + 2, k * 128 + i, z > 0 ? j : j + 4) - 0.5, s = l * (1 + 0.35 * odd(0)), up = n.clone().multiplyScalar(0.55 + 0.35 * odd(1)).addScaledVector(t, 0.45 + 0.35 * odd(2));
        this.pins.push({ from: p, via: p.clone().addScaledVector(side, z * s * 0.62).addScaledVector(up, s * 0.22), to: p.clone().addScaledVector(side, z * s * 0.8).addScaledVector(up, s * 1.05), r: r * 0.36, dorsal: n }); this.at.push([k, q]);
      }
    }
  }
  private colour(q: number, k: number, p: Paint) { const b = this.bands ? ease(-this.edge, this.edge, Math.sin(q * TAU * this.bands + this.band[k])) : 0; p.mark = 0.95 * b; p.pale = 0.5 * (1 - b); return b; }
  private move(q: number, k: number, p: Paint) { const s = this.rods[k], m = 0.07 * q * q; p.fx = (s.to.x - s.from.x) * m; p.fy = m * 0.3; p.fz = (s.to.z - s.from.z) * m; p.phase = s.phase! - q * 1.2; }
  finish(parts: Part[]) {
    const rods = thicket(this.rods, { rows: this.rows, sides: 5, foot: { rings: 2, flare: 0.7, rise: 1.1, blend: 0.12 }, r: (q) => 1.25 - 0.9 * q, paint: (q, _a, k, p) => { const b = this.colour(q, k, p); p.tip = 0.35 * (1 - b) * q; p.thin = 0.3; this.move(q, k, p); } });
    parts.push(rods);
    for (const f of this.feathers) this.comb(rods, f);
    parts.push(thicket(this.pins, { rows: 3, sides: 3, r: (q) => 1.25 - 0.9 * q, paint: (q, _a, i, p) => { const [k, w] = this.at[i], b = this.colour(w, k, p); p.pale *= 1 - q; p.tip = 0.45 * q * (1 - b); p.thin = 0.65; this.move(w, k, p); } }));
  }
}

/** A frame across an axis. */
const across = (d: Vector3) => { const x = V(1, 0, 0).addScaledVector(d, -d.x).normalize(); return { x, y: new Vector3().crossVectors(d, x) }; };

/** A tube: chalky with flanges and keels, or a soft sleeve of mud and mucus. */
function tube(parts: Part[], pts: Vector3[], r0: number, r1: number, o: { chalk: boolean; growth: number; keels: number; flare: number; seed: number; rows?: number; sides?: number }): ReturnType<typeof limb> {
  const s = o.seed, collar = (u: number) => { const k = (((u * o.growth + 0.3 * Math.sin(u * 17 + s)) % 1) + 1) % 1; return k ** 5; };
  const part = limb({
    points: pts, rows: o.rows ?? 150, sides: o.sides ?? 26, close: 'none', balls: 30, selfRoom: true, r: (u) => lerp(r0, r1, u) * (1 + o.flare * ease(0.965, 1, u)),
    form: (u, a) => 1 + (o.chalk ? 0.17 : 0.07) * collar(u) + (o.keels ? 0.13 * Math.max(0, Math.cos((o.keels * (a + 0.25 * Math.sin(u * 9 + s))) / 1)) ** 5 : 0) + 0.02 * Math.sin(u * 180 + 3 * a + s) + 0.03 * Math.sin(3 * a + u * 14 + s),
    paint: (u, a, _s, p) => { const c = collar(u); if (o.chalk) { p.shell = 1; p.pale = 0.85 - 0.25 * Math.sin(u * 31 + a + s); p.hollow = 0.55 * bump(c - 0.02, 0.05) * ease(0.3, 1, 1 - c); p.deep = 0.25 * (1 - ease(0, 0.3, u)); } else { p.deep = 0.45 + 0.25 * Math.sin(u * 60 + 2 * Math.sin(3 * a)); p.pale = 0.35 * ease(0.4, 0.9, Math.sin(u * 23 + 4 * a + s) * Math.sin(7 * a + s)); p.hollow = 0.35 * (1 - c); } },
  });
  parts.push(part);
  return part;
}
/** A cork is a feather of the crown that grew into a stopper: the foot of its stalk goes down with the others. */
function stalked(cork: Part, home: Den): void { const lid = cork.den!; cork.den = (u) => (u < 0.12 ? home : lid(u)); }
/** The front of the worm in its door: a collar of flesh that every radiole of the crown grows from. It goes in with them. */
function front(parts: Part[], at: Vector3, d: Vector3, r: number): Part {
  const part = turned({
    base: at.clone().addScaledVector(d, -1.5 * r), axis: d, rows: 24, sides: 32, thick: r * 0.6,
    ring: (u, a, q) => { const side = Math.min(u / 0.6, 1), i = clamp01((u - 0.6) / 0.4); q[0] = r * (0.8 * ease(0, 0.12, u) + 0.2 * ease(0.7, 0.95, side)) * (1 - i) * (1 + 0.03 * Math.cos(6 * a)); q[1] = r * (1.5 * side + 0.16 * Math.sin((Math.PI / 2) * i) + 0.05 * bump(u - 0.6, 0.06)); },
    paint: (u, _a, _s, p) => { p.thin = 0.5; p.mark = 0.35; p.pale = 0.45 * bump(u - 0.62, 0.08); },
  });
  parts.push(part);
  return part;
}
/** The dark throat of a tube, with the worm's collar in it. */
function throat(parts: Part[], at: Vector3, d: Vector3, r: number, chalk: boolean) {
  parts.push(turned({ base: at.clone().addScaledVector(d, -r * 0.5), axis: d, rows: 12, sides: 26, ring: (u, a, q) => { const t = Math.min(u / 0.35, 1), i = clamp01((u - 0.35) / 0.65); q[0] = r * (1.14 - 0.05 * t) * (1 - 0.72 * i); q[1] = r * (0.5 * t + 0.08 * Math.sin(Math.PI * t)) - r * 0.35 * i ** 0.6 + 0.02 * r * Math.sin(5 * a); }, paint: (u, _a, _s, p) => { p.shell = chalk && u < 0.42 ? 1 : 0; p.pale = u < 0.42 ? 0.9 : 0.2; p.mark = 0.5 * ease(0.45, 0.7, u); p.deep = 0.6 * ease(0.6, 1, u); } }));
}

function tree({ P, U, parts, D }: Make): Made {
  // Spirobranchus giganteus: two crowns wound like firs, a stopper with antlers between them, the
  // tube sunk in living coral.
  const crown = new Radioles(U(2) < 0.5 ? 0 : 1.5, 0.3, 5), turns = 4 + Math.round(2 * P.whorl), each = Math.max(Math.round((230 * D ** 0.6) / (turns * 2)), 9);
  let home!: Den, first = 0, cork = 0;
  {
    const s = 1.12, w = 0, a0 = U(10) * TAU, o = V(Math.cos(a0), 0, Math.sin(a0) * 0.8), seat = V(0, 0.02, 0), d = o.clone().multiplyScalar(0.12).add(V(0, 1, 0)).normalize(), face = V(Math.sin(a0 * 3) * 0.6, 0, 1).normalize(), side = new Vector3().crossVectors(d, face).normalize(), H = (0.72 + 0.5 * P.tall) * s, wide = (0.3 + 0.13 * P.flare) * s;
    tube(parts, [seat.clone().addScaledVector(d, -0.25), seat, seat.clone().addScaledVector(d, 0.14)], 0.12 * s, 0.12 * s, { chalk: true, growth: 5, keels: 1, flare: 0.25, seed: w * 3, rows: 34 });
    const mouth = seat.clone().addScaledVector(d, 0.14); throat(parts, mouth, d, 0.12 * s, true); home = { at: mouth, dir: d, bore: 0.11 * s, deep: H * 1.22 }; first = parts.length;
    for (const z of [-1, 1]) {
      const ax = d.clone().addScaledVector(side, z * 0.34).normalize(), { x, y } = across(ax), c = mouth.clone().addScaledVector(side, z * 0.05 * s);
      parts.push(limb({ points: curve([c.clone().addScaledVector(d, -0.05), c.clone().addScaledVector(ax, H * 0.5), c.clone().addScaledVector(ax, H * 1.05)]), rows: 50, sides: 10, r: (u) => 0.05 * s * (1.2 - 0.95 * u), form: (u, a) => 1 + 0.25 * Math.max(0, Math.cos(u * turns * TAU - z * a)), paint: (u, a, _s, p) => { p.pale = 0.65 * Math.max(0, Math.cos(u * turns * TAU - z * a)); p.mark = 0.35; } }));
      const m = turns * each;
      for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, a = z * t * turns * TAU, r = wide * (1.02 - t) ** 0.85 * ease(-0.03, 0.05, t), out = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), b = c.clone().addScaledVector(ax, H * (0.12 + 0.88 * t)); crown.add(b, b.clone().addScaledVector(out, r * 0.55).addScaledVector(ax, -r * 0.05), b.clone().addScaledVector(out, r).addScaledVector(ax, r * 0.16), ax, 0.0145 * s, D > 0.4 ? 4 : 3, 0.095 * s, a * 0.3 + w, 0); }
    }
    cork = parts.length;
    const oc = mouth.clone().addScaledVector(face, 0.11 * s), od = d.clone().addScaledVector(face, 0.5).normalize();
    parts.push(turned({ base: oc, axis: od, rows: 26, sides: 28, ring: (u, a, q) => { const t = Math.min(u / 0.8, 1); q[0] = 0.1 * s * (0.35 + 0.75 * ease(0.45, 0.95, t)) * (u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1) * (1 + 0.03 * Math.cos(8 * a)); q[1] = 0.26 * s * t; }, paint: (u, a, _s, p) => { p.shell = u > 0.7 ? 1 : 0; p.pale = 0.8 * ease(0.65, 0.8, u); p.tip = 0.4 * ease(0.2, 0.9, Math.cos(8 * a)) * ease(0.7, 0.9, u); p.mark = 0.5 * (1 - ease(0.4, 0.7, u)); } }));
    const antlers: Stem[] = []; for (const z of [-1, 0, 1]) { const b = oc.clone().addScaledVector(od, 0.25 * s), e = b.clone().addScaledVector(od, 0.13 * s).addScaledVector(side, z * 0.08 * s); antlers.push({ from: b, to: e, r: 0.012 * s }); for (const q of [-1, 1]) antlers.push({ from: b.clone().lerp(e, 0.55), to: e.clone().addScaledVector(side, q * 0.05 * s).addScaledVector(od, 0.02 * s), r: 0.009 * s }); }
    parts.push(thicket(antlers, { rows: 3, sides: 5, r: (q) => 1.1 - 0.6 * q, paint: (_q, _a, _k, p) => { p.tip = 0.7; } }));
  }
  denned(parts.slice(first, cork), home); denned(parts.slice(cork), { ...home, deep: 0.27, lid: true }); stalked(parts[cork], home);
  const feathers = parts.length; crown.finish(parts); denned(parts.slice(feathers), home); rooted(parts, 0.1, 1.8, 0.6);
  return { soft: 'mantle', hard: 'stereom', scale: 0.35, hardScale: 0.3, print: 0, stain: 0.3, relief: 0.9, rate: 1.1 };
}

function fan({ P, U, parts, D }: Make): Made {
  // Sabellastarte and its kin: soft tubes, wide funnels in two lobes, bands that run right round.
  const crown = new Radioles(2 + Math.floor(5 * U(2)), 0.2), m = 2 * Math.round(30 * D ** 0.45), open = 0.55 + 0.5 * P.flare, pins = Math.round(18 * D ** 0.4);
  // No two rays of a crown bend or end alike.
  const pk0 = ODD + 5;
  let home!: Den, first = 0;
  {
    const w = 0, a0 = U(10) * TAU, k = 0.25, s = 1, L = 0.75 + 0.75 * P.tall, o = V(Math.cos(a0), 0, Math.sin(a0) * 0.75), b = V(0, -0.06, 0), top = o.clone().multiplyScalar(0.55 * k).setY(L), rt = 0.085 * s;
    const t = tube(parts, curve([b, b.clone().lerp(top, 0.5).add(V(0.09 * Math.sin(a0 * 5), 0, 0.09 * Math.cos(a0 * 3))), top], 30), rt * 0.85, rt, { chalk: false, growth: 11, keels: 0, flare: 0.12, seed: w * 5 + 1 }), d = t.frame(1).tangent.clone().addScaledVector(V(0, 0, 1), 0.45).normalize(), { x, y } = across(d);
    throat(parts, top, d, rt, false); first = parts.length;
    const R = (0.62 + 0.4 * P.reach) * s; home = { at: top, dir: d, bore: rt, deep: R * 1.12 }; const flesh = front(parts, top, d, rt);
    for (let i = 0; i < m; i++) { const z = i < m / 2 ? 0 : 1, f = ((i % (m / 2)) + 0.5) / (m / 2), a = (z + 0.035 + 0.93 * f) * Math.PI, out = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), own = (j: number) => unitAt(pk0, i, j) - 0.5, l = R * (0.9 + 0.1 * Math.sin(f * Math.PI)) * (1 + 0.2 * own(0)), way = new Vector3().crossVectors(d, out), c = top.clone().addScaledVector(out, rt * 0.55); crown.add(c, c.clone().addScaledVector(d, l * (0.68 + 0.14 * own(1))).addScaledVector(out, l * 0.24 * open).addScaledVector(way, l * 0.16 * own(2)), c.clone().addScaledVector(d, l * (0.84 - 0.5 * open + 0.2 * own(3))).addScaledVector(out, l * (0.42 + 0.72 * open)).addScaledVector(way, l * 0.2 * own(4)), d.clone().addScaledVector(out, -0.5), 0.0165 * s, pins, 0.1 * s, a * 1.5 + w, 0, nearest(flesh, c)); }
    // The lips: a pair of pleated folds round the mouth, inside the funnel.
    parts.push(turned({ base: top.clone().addScaledVector(d, -rt * 0.1), axis: d, dorsal: x, rows: 22, sides: 60, ring: (u, a, q) => { const v = Math.min(u / 0.7, 1), i = clamp01((u - 0.7) / 0.3); q[0] = rt * (0.75 + 1.1 * v * v) * (1 - 0.85 * i) * (1 + 0.09 * v * Math.cos(16 * a)); q[1] = rt * 1.7 * v * (0.75 + 0.25 * Math.abs(Math.sin(a))) - rt * 1.2 * i; }, paint: (u, a, _s, p) => { p.thin = 0.6; p.tip = 0.6 * bump(u - 0.7, 0.12); p.mark = 0.45 * ease(0, 1, Math.cos(16 * a)); p.deep = 0.7 * ease(0.8, 1, u); } }));
  }
  crown.finish(parts); denned(parts.slice(first), home); rooted(parts, 0.1, 1.9);
  return { soft: 'leather', scale: 0.3, print: 0, stain: 0.4, relief: 1, rate: 1 };
}

function twist({ P, U, parts, D }: Make): Made {
  // Sabella spallanzanii: one lobe of the crown keeps growing and climbs in a spiral.
  const L = 0.8 + 0.7 * P.tall, lean = 0.5 * (U(10) - 0.5), rt = 0.09, top = V(lean, L, 0.05), t = tube(parts, curve([V(0, -0.06, 0), V(lean * 0.1, L * 0.5, -0.04), top], 30), rt * 0.8, rt, { chalk: false, growth: 14, keels: 0, flare: 0.1, seed: 3 }), d = t.frame(1).tangent.clone().addScaledVector(V(0.1, 0, 1), 0.14).normalize(), { x, y } = across(d);
  throat(parts, top, d, rt, false); const first = parts.length;
  const crown = new Radioles(2 + Math.floor(4 * U(3)), 0.25), turns = 1.3 + 3.6 * P.whorl, m = Math.round(110 * D ** 0.5), pins = Math.round(10 * D ** 0.4), H = 0.25 + 1.25 * U(5), R = 0.36 + 0.5 * P.reach, hand = U(4) < 0.5 ? 1 : -1, ramp: Vector3[] = [];
  const base = (q: number) => { const a = hand * q * turns * TAU, r = rt * lerp(0.75, 0.4, q); return top.clone().addScaledVector(d, H * q).addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r); };
  for (let i = 0; i <= 80; i++) ramp.push(base(i / 80));
  const flesh = front(parts, top, d, rt), rail = limb({ points: ramp, rows: 120, sides: 9, r: (u) => 0.036 * (1 - 0.4 * u), paint: (_u, a, _s, p) => { p.pale = 0.5; p.mark = 0.4 * ease(0, 1, Math.cos(a)); } });
  parts.push(grafted(rail, nearest(flesh, ramp[0]), { rings: 3, flare: 0.4, blend: 0.05, from: 0 }));
  for (let i = 0; i < m; i++) { const q = (i + 0.5) / m, a = hand * q * turns * TAU, out = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), l = R * (1.08 - 0.5 * q) * (0.75 + 0.25 * ease(0, 0.15, q)), b = base(q); crown.add(b, b.clone().addScaledVector(out, l * 0.5).addScaledVector(d, l * 0.12), b.clone().addScaledVector(out, l * 0.95).addScaledVector(d, l * (0.38 + 0.3 * P.flare)), d.clone().addScaledVector(out, -0.4), 0.0145, pins, 0.085, a * 0.5, 0, { ...flank(rail, q, out), u: rail.grown!(q) }); }
  crown.finish(parts); denned(parts.slice(first), { at: top, dir: d, bore: rt, deep: H + R * 1.12 }); rooted(parts, 0.1, 2.2);
  return { soft: 'leather', scale: 0.3, print: 0, stain: 0.4, relief: 1, rate: 0.9 };
}

/** A tube that wanders over the stone, winds up on itself and lifts its mouth. */
function wander(id: number, U: Make['U'], ground: Make['ground'], r0: number, turns: number, R: number, rise: number, lift: number, away: Vector3): Vector3[] {
  const pts: Vector3[] = [], a0 = U(40, id) * TAU, hand = U(41, id) < 0.5 ? 1 : -1, n = 60;
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + hand * turns * TAU * t, r = R * lerp(0.35, 1, t) * (1 + 0.12 * Math.sin(3 * a + id)); let x = away.x + Math.cos(a) * r, z = away.z + Math.sin(a) * r, y = ground(x, z); for (let k = 0; k < 5 && (Math.abs(y) > 0.16 || (ground.off?.(x, z) ?? 0) > 0.3 * r0); k++) { x *= 0.8; z *= 0.8; y = ground(x, z); } y = Math.min(Math.max(y, -0.3), 0.3); pts.push(V(x, y + r0 * lerp(0.3, 0.75, t) + rise * t ** 1.5 + 0.02 * Math.sin(5 * a) - 1.3 * r0 * (1 - ease(0, 0.12, t)), z)); }
  for (let k = 0; k < 4; k++) for (let i = 1; i < n; i++) pts[i].lerp(pts[i - 1].clone().add(pts[i + 1]).multiplyScalar(0.5), 0.5);
  const d = pts[n].clone().sub(pts[n - 1]).normalize(), p = pts[n].clone();
  for (let i = 1; i <= 16; i++) { const t = i / 16; d.addScaledVector(V(0, 1, 0), 0.24).addScaledVector(V(0, 0, 1), 0.03).normalize(); p.addScaledVector(d, lift / 16); pts.push(p.clone()); void t; }
  return pts;
}

function stopper({ P, U, parts, D, ground }: Make): Made {
  // Serpula vermicularis: a keeled chalk tube, a scarlet crown, a funnel that corks the door.
  const crown = new Radioles(U(2) < 0.5 ? 1.5 + Math.floor(3 * U(3)) : 0, 0.18), m = 2 * Math.round(23 * D ** 0.45), pins = Math.round(14 * D ** 0.4), keels = 1 + Math.floor(U(4) * 5);
  let home!: Den, cork = 0; const own: Part[] = [];
  {
    const w = 0, s = 1, rt = 0.1;
    const pts = wander(w, U, ground, rt, 0.55 + 1.3 * U(11), 0.32 * (0.8 + 0.6 * U(13)), 0.25 * P.rise, (0.45 + 0.7 * P.tall) * (0.7 + 0.5 * U(12)), V(0, 0, 0)), t = tube(parts, curve(pts, 130), rt * 0.5, rt, { chalk: true, growth: 16, keels, flare: 0.3, seed: w * 4 + 2, rows: 210 }), top = pts[pts.length - 1], d = t.frame(1).tangent.clone(), { x, y } = across(d);
    throat(parts, top, d, rt * 1.12, true);
    const R = (0.42 + 0.3 * P.reach) * s; home = { at: top, dir: d, bore: rt * 1.05, deep: R * 1.12 }; cork = parts.length; const flesh = front(own, top, d, rt);
    for (let i = 0; i < m; i++) { const z = i < m / 2 ? 0 : 1, f = ((i % (m / 2)) + 0.5) / (m / 2), a = (z + 0.06 + 0.88 * f) * Math.PI, out = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), c = top.clone().addScaledVector(out, rt * 0.5), l = R * (0.92 + 0.16 * Math.sin(i * 5)); crown.add(c, c.clone().addScaledVector(d, l * 0.7).addScaledVector(out, l * 0.18), c.clone().addScaledVector(d, l * (0.95 - 0.3 * P.flare)).addScaledVector(out, l * (0.55 + 0.35 * P.flare)), d.clone().addScaledVector(out, -0.7), 0.0165 * s, pins, 0.1 * s, a + w, 0, nearest(flesh, c)); }
    const od = d.clone().addScaledVector(V(0, 0, 1), 0.55).addScaledVector(x, 0.3).normalize(), ob = top.clone().addScaledVector(od, -rt * 0.6), teeth = 26;
    parts.push(turned({ base: ob, axis: od, rows: 40, sides: 104, thick: rt * 0.5, ring: (u, a, q) => { const v = Math.min(u / 0.74, 1), i = clamp01((u - 0.74) / 0.26); q[0] = rt * (0.3 + 1.15 * ease(0.61, 1, v)) * (1 - 0.94 * i) * (1 + 0.05 * ease(0.6, 1, v) * Math.cos(teeth * a)); q[1] = rt * (5.4 * v + 0.16 * Math.cos(teeth * a) * bump(u - 0.74, 0.05)) - rt * 0.75 * Math.sin((i * Math.PI) / 2); }, paint: (u, a, _s, p) => { const e = ease(0.45, 0.7, u); p.tip = 0.7 * e * ease(-0.2, 0.7, Math.cos(teeth * a)); p.pale = 0.8 * e * ease(0.2, -0.7, Math.cos(teeth * a)); p.hollow = 0.4 * e * ease(0.2, -0.7, Math.cos(teeth * a)) + 0.5 * ease(0.92, 1, u); p.fx = 0.02 * u; p.phase = w; } }));
  }
  denned(parts.slice(cork), { ...home, deep: 0.36, lid: true }); stalked(parts[cork], home);
  const feathers = parts.length; parts.push(...own); crown.finish(parts); denned(parts.slice(feathers), home); rooted(parts, 0.25, 1.8, 0.6);
  return { soft: 'mantle', hard: 'stereom', scale: 0.35, hardScale: 0.3, print: 0, stain: 0.3, relief: 1.1, rate: 1.1 };
}

function snail({ P, U, parts, ground }: Make): Made {
  // Vermetids: snails that gave up the regular coil, stay put, and fish with threads of mucus.
  const threads: Stem[] = [], beads: Stem[] = [];
  {
    const w = 0, s = 0.9 + 0.3 * P.size, rt = 0.2 * s;
    const pts = wander(w, U, ground, rt, 1.1 + 1.7 * U(11), (0.34 + 0.16 * P.gap) * s, (0.15 + 0.5 * U(13)) * s, (0.3 + 0.75 * P.tall) * s, V(0, 0, 0)), t = tube(parts, curve(pts, 150), rt * 0.25, rt, { chalk: true, growth: 34, keels: 3 + Math.floor(4 * U(4)), flare: 0.16, seed: w * 7 + U(5) * 9, rows: 300, sides: 34 }), top = pts[pts.length - 1], d = t.frame(1).tangent.clone(), { x, y } = across(d);
    throat(parts, top, d, rt * 1.02, true);
    const head = parts.length, home: Den = { at: top, dir: d, bore: rt, deep: rt * 1.05, lid: true };
    // Head and foot fill the door: a horny lid, two tentacles, a pair of pedal feelers.
    parts.push(turned({ base: top.clone().addScaledVector(d, -rt * 0.5), axis: d.clone().addScaledVector(x, 0.25), rows: 30, sides: 44, ring: (u, a, q) => { const v = Math.min(u / 0.7, 1), i = clamp01((u - 0.7) / 0.3); q[0] = rt * (0.55 + 0.27 * Math.sin(v * Math.PI * 0.7)) * (1 - i) ** 0.8 * (1 + 0.03 * Math.cos(5 * a)); q[1] = rt * (1.35 * v - 0.18 * Math.sin((i * Math.PI) / 2)); }, paint: (u, a, _s, p) => { const i = clamp01((u - 0.7) / 0.3); p.shell = i > 0 ? 1 : 0; p.tip = i > 0 ? 0.85 * (0.5 + 0.5 * Math.sin(i * 40 + a)) : 0.8 * bump(u - 0.64, 0.05); p.mark = 0.75 * (i > 0 ? 0.3 : ease(0.1, 0.6, Math.sin(a * 9 + u * 20))); p.hollow = i > 0 ? 0.3 * (0.5 - 0.5 * Math.sin(i * 40 + a)) : 0; } }));
    for (const z of [-1, 1]) for (const q of [0, 1]) { const o = x.clone().multiplyScalar(q ? -0.35 : 0.55).addScaledVector(y, z).normalize(), b = top.clone().addScaledVector(o, rt * 0.62), l = rt * (q ? 1.1 : 2.1); parts.push(sprung(limb({ points: curve([b, b.clone().addScaledVector(d, l * 0.55).addScaledVector(o, l * (q ? 0.5 : 0.25)), b.clone().addScaledVector(d, l * 0.7).addScaledVector(o, l * (q ? 0.95 : 0.7))], 8), rows: 20, sides: 10, r: (u) => rt * 0.14 * (1.2 - 0.7 * u), form: (u) => 1 + 0.05 * Math.sin(u * 60), paint: (u, _a, _s, p) => { p.mark = 0.5; p.tip = 0.85 * ease(0.6, 1, u); p.fy = 0.03 * u * u; p.phase = z + q; } }), parts[head], { blend: 0.25, most: 0.6 })); }
    denned([parts[head]], home); denned(parts.slice(head + 1), { ...home, deep: rt * 2.4, lid: false });
    const m = 11; for (let i = 0; i < m; i++) { const a = (i / m) * TAU + w, o = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), l = (0.5 + 0.55 * U(20 + w, i)) * s, on = nearest(parts[head - 1], top.clone().addScaledVector(o, rt * 1.2).addScaledVector(d, rt * 0.1)), b = spot(on.host, on.u, on.a).p, e = b.clone().addScaledVector(o, l).addScaledVector(d, l * 0.25), v = b.clone().lerp(e, 0.5).add(V(0, l * 0.3, 0)); threads.push({ on, from: b, via: v, to: e, r: 0.008, phase: i }); }
  }
  const mucus = thicket(threads, { rows: 16, sides: 4, foot: { rings: 2, flare: 1.4, rise: 1.5, blend: 0.03 }, r: () => 1, paint: (_q, _a, _k, p) => { p.pale = 0.9; p.thin = 0.8; } });
  parts.push(mucus);
  const c = V(0, 0, 0), t = V(0, 0, 0);
  threads.forEach((s, i) => { for (let j = 1; j < 7; j++) { along(s, j / 7, c, t); mucus.line!(i, j / 7, c); beads.push({ from: c.clone().addScaledVector(t, -0.014), to: c.clone().addScaledVector(t, 0.014), r: 0.012 + 0.008 * U(30, i * 9 + j) }); } });
  parts.push(thicket(beads, { rows: 6, sides: 9, r: (q) => Math.sin(Math.PI * clamp01(0.1 + 0.8 * q)), paint: (_q, _a, _k, p) => { p.pale = 0.9; p.thin = 0.7; } }));
  rooted(parts, 0.35, 2, 0.4);
  return { soft: 'mantle', hard: 'stereom', scale: 0.4, hardScale: 0.4, print: 0.1, stain: 0.6, relief: 1.4, rate: 0.8 };
}

function lace({ P, U, parts, D, ground }: Make): Made {
  // Filograna implexa: hundreds of threads of lime that lean on each other, a tiny crown on each.
  const n = Math.round((84 + 44 * P.count) * D ** 0.9), H = 0.75 + 0.75 * P.tall, wide = 0.55 + 0.55 * P.flare, seats: Seat[] = [], habit = Math.floor(U(2) * 3), r = (0.021 + 0.01 * P.size) * (1.25 - 0.3 * D);
  // Every thread starts on the stone: past the rim it starts further in.
  const on = standing(ground), foot = (x: number, z: number) => on(x, z, 2 * r).add(V(0, -0.05, 0));
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, k = Math.sqrt((i + 0.5) / n), o = V(Math.cos(a), 0, Math.sin(a) * 0.8), h = H * (habit === 0 ? 1.1 - 0.55 * k * k : habit === 1 ? 0.6 + 0.5 * U(10, i) : 0.45 + 0.75 * Math.abs(Math.sin(a * 1.5))), b = foot(o.x * 0.42 * k, o.z * 0.42 * k), kink = () => V(U(11, i) - 0.5, 0, U(12, i) - 0.5).multiplyScalar(0.5), t = o.clone().multiplyScalar(wide * k).setY(h);
    const s = i % 2 ? 1 : -1, m1 = b.clone().lerp(t, 0.35).addScaledVector(V(-o.z, 0, o.x), 0.16 * s).add(kink().multiplyScalar(0.4)), m2 = b.clone().lerp(t, 0.7).addScaledVector(V(-o.z, 0, o.x), -0.13 * s);
    const part = limb({ points: curve([b, m1, m2, t], 18), rows: 34, sides: 7, close: 'none', balls: 6, r: (u) => r * (0.8 + 0.3 * u) * (1 + 0.35 * ease(0.95, 1, u)), form: (u) => 1 + 0.12 * Math.max(0, Math.sin(u * 70)) ** 3, paint: (u, _a, _s, p) => { p.shell = 1; p.pale = 0.75; p.mark = 0.5 * (1 - ease(0, 0.45, u)); p.hollow = 0.3 * (0.5 + 0.5 * Math.sin(u * 70)); } });
    parts.push(part); const f = part.frame(1); seats.push({ p: t.clone().addScaledVector(f.tangent, -0.02), n: f.tangent, r: 0.085 * (0.85 + 0.35 * U(13, i)), phase: i });
  }
  parts.push(blooms(seats, { lobes: 8, sides: 32, cut: 0.86, lift: 1.25, deep: 0.35, curl: 0.05, paint: (row, a, _k, p) => { p.tip = row >= 2 ? 0.9 : 0.5; p.pale = row === 4 ? 0.5 * (0.5 + 0.5 * Math.cos(16 * a)) : 0; p.deep = row === 6 ? 0.6 : 0; p.thin = 0.65; }, move: (k, p) => { p.fx = 0.008; p.fy = 0.008; p.phase = k; } }));
  denned(parts.slice(-1), seats.map((q) => ({ at: q.p, dir: q.n, bore: r * 0.95, deep: q.r * 1.5 })));
  rooted(parts, 0.15, 1.8, 0.25);
  return { soft: 'mantle', hard: 'stereom', scale: 0.3, hardScale: 0.25, print: 0, stain: 0.25, relief: 0.8, rate: 1.3 };
}

const lime = (u: number, a: number, p: Paint) => { p.shell = 1; p.pale = 0.8 - 0.3 * Math.sin(u * 22 + 3 * Math.sin(3 * a)); p.hollow = 0.25; };
const mud = (u: number, a: number, p: Paint) => { p.deep = 0.5 + 0.2 * Math.sin(u * 30 + 4 * a); p.pale = 0.35 * ease(0.4, 0.9, Math.sin(9 * a + 20 * u)); p.hollow = 0.3; };
/** How each kind settles: crowded or apart, on which ground, with what at its foot. */
const LIFE: Record<Form, Settle> = {
  tree: { n: [3, 6], room: 0.52, foot: 0.2, size: 0.72, budget: 1.5, habits: ['boulder', 'bank', 'wall', 'ledge'], rise: 0.3, crust: lime },
  fan: { n: [3, 6], room: 0.5, foot: 0.14, size: 0.8, budget: 1.35, rise: 0.55, crust: mud },
  twist: { n: [3, 6], room: 0.5, foot: 0.14, size: 0.78, budget: 1.35, rise: 0.55, crust: mud },
  stopper: { n: [4, 7], room: 0.5, foot: 0.2, size: 0.85, young: 0.45, budget: 1.35, rise: 0.4 },
  snail: { n: [3, 6], room: 0.56, foot: 0.3, size: 0.8, budget: 1.4, rise: 0.3 },
  lace: { n: [2, 4], room: 0.72, foot: 0.42, size: 0.8, budget: 1.3, rise: 0.35, crust: lime },
};
const MAKE: Record<Form, (m: Make) => Made> = { tree, fan, twist, stopper, snail, lace };
/** One worm, without a stone (see `alone` in reef.ts). It takes its tube with it. */
export const SERPULIDS = Object.fromEntries(FORMS.map((form) => [form, (m: Make) => { const made = MAKE[form](m); housed(m.parts); return made; }])) as typeof MAKE;

/** The living coral the Christmas trees are sunk in: polyps in patches, shoulder to shoulder, old ones in the middle and buds at the rim. A cup by itself on bare stone reads as a ring that fell there. */
function coral(parts: Part[], reef: Reef) {
  const polyps: Seat[] = [], patches = 13, each = 40, x = V(0, 0, 0), y = V(0, 0, 0);
  for (let c = 0; c < patches; c++) {
    const h = 1 - (2 * c + 1) / patches, turn = c * 2.39996, o = Math.sqrt(1 - h * h), stone = c % 4 ? 0 : 1 + ((c >> 2) % (reef.stones - 1)), mid = V(o * Math.cos(turn), h, o * Math.sin(turn));
    if (reef.normal(reef.skin(stone, mid)).dot(reef.face) < 0.05) continue;
    x.set(-mid.z, 0.01, mid.x).normalize(); y.crossVectors(mid, x);
    // How far apart two directions a tenth away come out on this stone.
    const wide = reef.skin(stone, mid).distanceTo(reef.skin(stone, mid.clone().addScaledVector(x, 0.1).normalize())) / 0.1, step = 0.047 / Math.max(wide, 0.2), many = each * (0.6 + 0.8 * unitAt(ODD + 6, c, 0));
    for (let i = 0; i < many; i++) {
      const a = i * 2.39996, far = step * Math.sqrt(i + 0.4) * (1 + 0.16 * Math.sin(2 * a + c) + 0.1 * Math.sin(3 * a)), dir = mid.clone().addScaledVector(x, far * Math.cos(a)).addScaledVector(y, far * Math.sin(a)).normalize(), p = reef.skin(stone, dir);
      if (reef.sd(p) < -0.02) continue; const n = reef.normal(p); if (n.dot(reef.face) < 0.1) continue;
      const foot = bed(p, n, 0.016, reef.drawn), old = 1 - 0.45 * ease(0.55, 1, i / many); if (foot) polyps.push({ p: foot, n, r: 0.05 * old * (0.86 + 0.28 * unitAt(ODD + 6, c * 64 + i, 1)), phase: i });
    }
  }
  parts.push(blooms(polyps, { lobes: 6, sides: 12, cut: 0.12, lift: 0.55, deep: 0.45, paint: (row, _a, _k, p) => { p.shell = 1; p.pale = row === 3 || row === 4 ? 0.85 : 0.35; p.deep = row > 4 ? 0.7 : 0; p.mark = 0.2; } }));
  const last = parts[parts.length - 1], site = last.site!; last.site = (u, a, q) => { site(u, a, q); q.f = 0; };
}

export function serpulid(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 1200 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)], parts: Part[] = [];
  const { made, reef } = colony(genome.plan, (i, j) => U(10 + i, j), parts, LIFE[form], MAKE[form]);
  if (form === 'tree') coral(parts, reef);
  housed(parts);
  return {
    kind: 'spiral', mode: 'rooted', body: new Body(parts, { origin: V(0, 2.4, 0), dir: V(0, -1, 0), length: 2.6 }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false,
    motion: { den: 'tube', fold: -1 }, family: `serpulid ${form}`, oddity: form, tissue: { ...made, dye: dyed(DYES[form], U(1), [U(2), U(3)], 0.2) },
  };
}
