import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { Body, type Paint, type Part, type SurfaceSample } from '../parts';
import type { TissueSpec } from '../tissue';
import { BARE, ODD, along, bare, bump, clamp01, curve, drawnLine, dyed, ease, flank, held, lerp, limb, loose, nearest, oared, slivers, sprung, thicket, tilted, turned, turnTo, waver, type Dye, type Grip, type Hair, type Stem } from './kit';
import { TAU, V, walk } from './shared';
import type { Plan } from './types';

/**
 * Crinoidea: sea lilies and feather stars (docs/FAUNA-NOTES.md, part 7), all adrift, none
 * attached. All are a cup, arms in fives and pinnules; what differs is where the animal put its
 * effort, and what hangs under it: a stalk let go and curled up, a bunch of hooks, a chambered
 * float to hang from, a short tail, or wings of stone.
 *
 * Arms carry their stroke in Paint.fx and phase: neighbours belong to three sets that beat a third
 * of a cycle apart, as in Florometra, and the wave runs out along each arm.
 */
type Form = 'lily' | 'feather' | 'cup' | 'bud' | 'fist';
const FORMS: Form[] = ['lily', 'feather', 'cup', 'bud', 'fist'];
const DYES: Record<Form, Dye[]> = {
  lily: [
    [[0.9, 0.05, 85], [0.66, 0.1, 60], [0.98, 0.01, 90], [0.87, 0.12, 90], [0.7, 0.12, 50]],
    [[0.72, 0.11, 20], [0.48, 0.13, 15], [0.96, 0.02, 40], [0.88, 0.08, 60], [0.6, 0.15, 20]],
    [[0.75, 0.06, 285], [0.46, 0.1, 290], [0.96, 0.01, 280], [0.86, 0.08, 320], [0.58, 0.13, 320]],
  ],
  feather: [
    [[0.8, 0.16, 92], [0.24, 0.03, 60], [0.97, 0.03, 95], [0.88, 0.16, 98], [0.7, 0.15, 70]],
    [[0.48, 0.17, 22], [0.3, 0.12, 18], [0.97, 0.01, 60], [0.95, 0.03, 60], [0.5, 0.18, 22]],
    [[0.42, 0.09, 150], [0.22, 0.05, 160], [0.94, 0.05, 110], [0.86, 0.15, 115], [0.5, 0.1, 130]],
    [[0.4, 0.13, 310], [0.24, 0.09, 300], [0.95, 0.02, 310], [0.75, 0.17, 50], [0.5, 0.15, 340]],
  ],
  cup: [
    [[0.78, 0.06, 70], [0.5, 0.08, 45], [0.95, 0.025, 85], [0.7, 0.15, 40], [0.6, 0.12, 40]],
    [[0.62, 0.06, 225], [0.38, 0.07, 245], [0.94, 0.02, 220], [0.82, 0.12, 60], [0.5, 0.1, 290]],
    [[0.7, 0.09, 345], [0.44, 0.12, 340], [0.95, 0.02, 350], [0.87, 0.09, 80], [0.58, 0.15, 10]],
  ],
  bud: [
    [[0.82, 0.08, 55], [0.58, 0.13, 35], [0.97, 0.02, 80], [0.92, 0.07, 90], [0.66, 0.14, 35]],
    [[0.7, 0.07, 170], [0.42, 0.08, 185], [0.95, 0.03, 150], [0.88, 0.12, 110], [0.55, 0.1, 160]],
    [[0.7, 0.1, 315], [0.44, 0.13, 310], [0.96, 0.02, 320], [0.9, 0.06, 40], [0.58, 0.15, 340]],
    [[0.58, 0.15, 25], [0.34, 0.12, 15], [0.96, 0.03, 60], [0.86, 0.09, 20], [0.55, 0.18, 25]],
    [[0.6, 0.12, 265], [0.32, 0.12, 275], [0.95, 0.02, 250], [0.88, 0.13, 88], [0.5, 0.15, 285]],
  ],
  fist: [
    [[0.55, 0.05, 140], [0.36, 0.05, 120], [0.9, 0.04, 100], [0.72, 0.13, 75], [0.5, 0.1, 60]],
    [[0.66, 0.1, 40], [0.42, 0.11, 30], [0.94, 0.03, 70], [0.84, 0.12, 80], [0.58, 0.15, 30]],
    [[0.5, 0.08, 270], [0.32, 0.08, 275], [0.92, 0.02, 260], [0.75, 0.13, 330], [0.48, 0.13, 310]],
  ],
};

interface Make { P: Genome['plan']; U(i: number, j?: number): number; parts: Part[] }
/** What the arms row about: the way the mouth faces, where the arms point away from, their spread, how keen a swimmer. */
interface Oars { axis: Vector3; heart: Vector3; span: number; swims: number }
type Made = Omit<TissueSpec, 'dye'> & { oars: Oars };

/**
 * The tube feet of pinnules. A crinoid eats with these: a groove runs along the side that faces the mouth, and from
 * both its edges stand short clear feet, `n` a side, leaning to the tip. None on the first joints, short ones on the last.
 */
function podia(stems: Stem[], on: Part, o: { n: number; long: number; w: number; run?(k: number, q: number): number; paint(k: number, q: number, tip: number, p: Paint): void }): Part {
  const hairs: Hair[] = [], p = new Vector3(), t = new Vector3(), up = new Vector3(), side = new Vector3();
  stems.forEach((s, k) => {
    for (let j = 0; j < 2 * o.n; j++) {
      const z = j % 2 ? 1 : -1, odd = (i: number) => unitAt(ODD + 1, k, j * 4 + i) - 0.5, q = 0.12 + (0.82 * (j + 0.5 + 0.5 * odd(0))) / (2 * o.n);
      along(s, q, p, t); on.line!(k, q, p);
      up.copy(s.dorsal!).negate(); up.addScaledVector(t, -up.dot(t)).normalize(); side.crossVectors(t, up).multiplyScalar(z);
      const l = o.long * (0.75 + 0.6 * (odd(1) + 0.5)) * ease(-0.15, 0.3, q) * (1 - 0.55 * ease(0.6, 1, q)), to = side.clone().addScaledVector(t, 0.65 + 0.5 * odd(2)).addScaledVector(up, 0.35 + 0.7 * odd(3)).normalize().multiplyScalar(l);
      hairs.push({ at: p.clone().addScaledVector(side, s.r * 0.3 * (1 - 0.7 * q)), to, k, q });
    }
  });
  const tangent = new Vector3();
  return slivers(hairs, { w: o.w, across: (h, out) => { along(stems[h.k], h.q, tangent, out); }, run: (h) => o.run?.(h.k, h.q) ?? h.q, paint: (h, tip, out) => o.paint(h.k, h.q, tip, out) });
}

/** Arms and the pinnules that go with them: a pinnule moves with the joint it stands on. */
class Crown {
  private pins: Stem[] = [];
  private own: { u: number; phase: number; move: Vector3; band: number; root: Vector3; i: number; far: number }[] = [];
  private count = 0;
  readonly grips = new Map<Part, Grip>();
  constructor(private parts: Part[], private look: { bands: number; pinR: number; feet?: number }) {}
  arm(points: Vector3[], face: Vector3, o: { r: number; pinnules: number; long: number; phase: number; move: Vector3; joints: number; from?: number; taper?: number; lift?: number; sides?: number; end?: boolean; /** The cup it is born from. */ on?: Part }) {
    const swing = (u: number, p: Paint) => { const k = u * u; p.fx = o.move.x * k; p.fy = o.move.y * k; p.fz = o.move.z * k; p.phase = o.phase - u * 1.6; };
    const arm = limb({
      points, dorsal: face, rows: Math.min(o.joints * 2, 64), sides: o.sides ?? 8, close: o.end === false ? 'none' : 'end', balls: 7, r: (u) => o.r * (1 - (o.taper ?? 0.72) * u), form: (u, a) => 0.9 + 0.18 * Math.abs(Math.sin(u * o.joints * Math.PI)) + 0.06 * Math.cos(2 * a),
      paint: (u, a, _s, p) => { const b = ease(-0.1, 0.15, Math.sin(u * TAU * this.look.bands)); p.shell = 1; p.mark = 0.8 * b; p.pale = 0.35 * (1 - b) * ease(0, 1, -Math.cos(a)); p.hollow = 0.45 * (1 - ease(0, 0.4, Math.abs(Math.sin(u * o.joints * Math.PI)))); swing(u, p); },
    });
    if (o.on) sprung(arm, o.on, { flare: 0.4, blend: 0.12, most: 0.3 });
    this.parts.push(arm);
    const root = points[0].clone(), i = this.count++;
    this.grips.set(arm, (u, out) => held(root, 1 + (i % 3), arm.was?.(u) ?? u, out));
    const from = o.from ?? 0.08, line = drawnLine(arm), seat = new Vector3();
    // Set close as the barbs of a feather: the crown is a net.
    const many = Math.round(o.pinnules * 1.6);
    for (let k = 0; k < many; k++) {
      // No two are alike: each has its own length and bow, neighbours stand in two ranks, and a few were bitten off and grow back.
      const odd = (j: number) => unitAt(ODD, i * 512 + k, j) - 0.5, t = (k + 0.5) / many, u = from + (0.99 - from) * t, f = arm.frame(u), z = k % 2 ? 1 : -1; f.point.copy(line(u, seat));
      const l = o.long * Math.min(1, 0.45 + 2.2 * t) * (1 - 0.62 * ease(0.55, 1, t)) * (1.04 + 0.2 * odd(0)) * (odd(1) < -0.465 ? 0.5 : 1), d = f.side.clone().multiplyScalar(z).addScaledVector(f.dorsal, (o.lift ?? 0.3) + (k & 2 ? 0.1 : -0.1) + 0.2 * odd(2)).addScaledVector(f.tangent, 0.45 + 0.22 * odd(3)).normalize();
      this.pins.push({ from: f.point, via: f.point.clone().addScaledVector(d, l * 0.55).addScaledVector(f.tangent, -l * (0.04 + 0.08 * odd(4))), to: f.point.clone().addScaledVector(d, l * 0.88).addScaledVector(f.tangent, l * (0.3 + 0.2 * odd(5))).addScaledVector(f.dorsal, l * (0.1 + 0.16 * odd(6))), r: Math.min(this.look.pinR * 0.8, 0.42 * o.r * (1 - (o.taper ?? 0.72) * u)), dorsal: f.dorsal.clone().negate() });
      this.own.push({ u, phase: o.phase, move: o.move, band: ease(-0.1, 0.15, Math.sin(u * TAU * this.look.bands)), root, i, far: 0.5 / arm.length });
    }
    return arm;
  }
  finish() {
    if (!this.pins.length) return;
    const own = this.own, q = [0, 0, 0, 0, 0];
    const swing = (o: (typeof own)[number], q: number, p: Paint) => { const w = o.u * o.u + 0.12 * q * q; p.fx = o.move.x * w; p.fy = o.move.y * w; p.fz = o.move.z * w; p.phase = o.phase - o.u * 1.6 - q * 0.6; };
    // A wedge, flat on the grooved side, so three sides are enough.
    const pins = thicket(this.pins, {
      rows: 4, sides: 3, r: (q) => 1.35 - 1.05 * q,
      paint: (q, _a, k, p) => { const o = own[k]; p.thin = 0.75 + 0.2 * q; p.mark = 0.7 * o.band * (1 - 0.6 * q); p.tip = (1 - o.band) * (0.35 + 0.5 * q); p.pale = 0.3 * (1 - o.band) * (1 - q); swing(o, q, p); },
    });
    const feet = podia(this.pins, pins, {
      n: this.look.feet ?? 5, long: this.look.pinR * 3.3, w: this.look.pinR * 0.32, run: (k, q) => pins.far!(k, q),
      paint: (k, q, tip, p) => { const o = own[k]; p.thin = 1; p.mark = 0.45 * o.band * (1 - tip); p.tip = 0.6 * (1 - o.band) + 0.2 * tip; p.pale = 0.15 + 0.35 * tip; swing(o, q, p); },
    });
    for (const part of [pins, feet]) {
      this.parts.push(part);
      this.grips.set(part, (u, out) => { part.hold!(u, q); const o = own[q[4]]; held(o.root, 1 + (o.i % 3), o.u + q[3] * o.far, out); });
    }
  }
}

/** Place in the stroke of arm i: three sets of arms, one after another. */
const turnOf = (i: number) => ((i % 3) / 3) * TAU + 0.25 * Math.sin(i * 5);

/** A bunch of jointed hooks under the cup, for the day it wants to hold something. */
function hooks(parts: Part[], cup: Part, at: Vector3, down: Vector3, o: { n: number; long: number; r: number; ring: number; U: Make['U'] }) {
  const x = V(1, 0, 0).addScaledVector(down, -down.x).normalize(), y = new Vector3().crossVectors(down, x), cirri: Stem[] = [];
  for (let i = 0; i < o.n; i++) {
    const a = i * 2.399, w = 0.45 + 0.55 * Math.sqrt((i + 0.5) / o.n), d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), b = at.clone().addScaledVector(d, o.ring * w), k = o.long * (0.75 + 0.5 * o.U(90, i));
    cirri.push({ on: nearest(cup, b.clone().addScaledVector(d, o.ring * 0.5 * w).addScaledVector(down, o.ring * 0.8)), from: b, via: b.clone().addScaledVector(d, k * 0.95 * w).addScaledVector(down, k * 0.35), to: b.clone().addScaledVector(d, k * (0.55 * w - 0.1)).addScaledVector(down, k * (0.75 + 0.3 * (1 - w))), r: o.r, phase: i });
  }
  parts.push(thicket(cirri, { rows: 14, sides: 7, solid: true, sway: 0.07, foot: { rings: 2, flare: 0.5, rise: 0.7, blend: 0.12 }, r: (q) => (1.1 - 0.6 * q) * (0.82 + 0.32 * Math.abs(Math.sin(q * 11 * Math.PI))), paint: (q, _a, _k, p) => { p.shell = 1; p.pale = 0.75 * Math.abs(Math.sin(q * 11 * Math.PI)); p.mark = 0.3; p.tip = 0.4 * q; } }));
}

/** A stalk of star-shaped or round joints, thicker where a whorl of cirri stands. */
function stalk(parts: Part[], line: Vector3[], o: { r: number; joints: number; star: number; node: number; cirri: number; long: number; flare?: number; tail?: boolean }) {
  const nodal = (u: number) => o.node ? bump(((u * o.joints) / o.node) % 1 - 0.5, 0.12) : 0;
  const part = limb({
    points: line, rows: Math.min(o.joints * 4, 190), sides: o.star ? 25 : 16, close: o.tail ? 'start' : 'none', r: (u) => o.r * ((o.tail ? 0.35 + 0.65 * ease(0, 0.6, u) : 1.25 - 0.3 * u) + (o.flare ?? 0) * ease(0.9, 1, u)), form: (u, a) => (0.84 + 0.2 * Math.abs(Math.sin(u * o.joints * Math.PI)) ** 0.6) * (1 + 0.16 * nodal(u)) * (1 + o.star * Math.cos(5 * a)),
    paint: (u, a, _s, p) => { const j = Math.abs(Math.sin(u * o.joints * Math.PI)); p.shell = 1; p.hollow = 0.65 * (1 - ease(0, 0.45, j)); p.pale = 0.45 * ease(0.6, 1, j) * ease(0, 1, Math.cos(5 * a)); p.mark = 0.75 * nodal(u) + 0.2 * (Math.floor(u * o.joints) % 2); },
  });
  parts.push(part);
  if (!o.cirri) return part;
  const cirri: Stem[] = [];
  for (let k = 0; k < o.joints / o.node; k++) { const u = ((k + 0.5) * o.node) / o.joints; if (u < (o.tail ? 0.03 : 0.1) || u > 0.96) continue; const f = part.frame(u); for (let c = 0; c < o.cirri; c++) { const a = (c / o.cirri) * TAU + 0.2 * Math.sin(k), d = f.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a)), l = o.long * (o.tail ? 0.45 + 0.55 * ease(0, 0.5, u) : 1) * (0.8 + 0.4 * Math.abs(Math.sin(k * 3 + c * 5))), b = f.point.clone().addScaledVector(d, o.r * 0.7); cirri.push({ on: flank(part, u, d), from: b, via: b.clone().addScaledVector(d, l * 0.75).add(V(0, l * 0.12, 0)), to: b.clone().addScaledVector(d, l * 0.8).add(V(0, -l * 0.5, 0)), r: o.r * 0.24, phase: k + c }); } }
  parts.push(thicket(cirri, { rows: 13, sides: 6, sway: 0.06, foot: { rings: 2, flare: 0.5, rise: 0.7, blend: 0.12 }, r: (q) => (1.1 - 0.6 * q) * (0.85 + 0.28 * Math.abs(Math.sin(q * 9 * Math.PI))), paint: (q, _a, _k, p) => { p.shell = 1; p.pale = 0.5 * Math.abs(Math.sin(q * 9 * Math.PI)); p.mark = 0.45 * (1 - q); p.tip = 0.5 * ease(0.8, 1, q); } }));
  return part;
}

/** The cup: courses of plates, five to a course, each a little swollen, dark seams between. */
function calyx(at: Vector3, axis: Vector3, r: number, h: number, courses: number, swell: number, sides = 60, whole = false): Part {
  const plate = (u: number, a: number) => { const v = u * courses, c = Math.floor(v), s = (((a / TAU) * 5 + 0.5 * (c % 2)) % 1 + 1) % 1; return { edge: Math.max(bump(Math.min(s, 1 - s), 0.04), bump(Math.min(v - c, 1 - (v - c)), 0.07)), x: 2 * s - 1, y: 2 * (v - c) - 1 }; };
  return turned({
    base: at, axis, rows: 48, sides, thick: r * 0.6,
    ring: (u, a, q) => { const e = plate(Math.min(u / 0.86, 0.999), a), t = Math.min(u / 0.86, 1), i = clamp01((u - 0.86) / 0.14); q[0] = r * (whole ? 1.05 * Math.sin((t * Math.PI) / 1.75) ** 0.62 : (0.3 + 0.75 * Math.sin((t * Math.PI) / 1.9) ** 0.8) * ease(0, 0.03, u)) * (1 + swell * (1 - 0.5 * (e.x * e.x + e.y * e.y)) - 0.05 * e.edge) * (1 - 0.95 * i); q[1] = h * (t + 0.1 * i); },
    paint: (u, a, _s, p) => { const e = plate(Math.min(u / 0.86, 0.999), a); p.shell = 1; p.hollow = 0.7 * e.edge; p.mark = 0.7 * ease(0.2, 0.9, 1 - Math.hypot(e.x, e.y)) ; p.pale = 0.55 * ease(0.5, 0.9, Math.hypot(e.x, e.y)) * (1 - e.edge); p.tip = 0.5 * ease(0.86, 0.95, u); },
  });
}

function lily({ P, U, parts }: Make): Made {
  // A sea lily that has let go of the bottom, as isocrinids do: the stalk trails and winds up.
  const L = 0.9 + 1.3 * P.tall, r = 0.045 + 0.016 * P.size, h = U(2) * TAU, wind = (0.6 + 4.6 * U(7) ** 1.3) / 30, about = V(Math.sin(h) * 0.35, 0.1, 1).normalize(), line = walk(V(0, 0, 0), V(0, -1, 0), L, 30, (i, d) => { d.applyAxisAngle(about, wind * (i / 15) ** 1.4 * (U(8) < 0.5 ? 1 : -1)); d.z += 0.012 * Math.sin(i * 0.4 + h); }).reverse();
  const st = stalk(parts, line, { r, joints: 44 + Math.round(16 * U(3)), star: 0.13, node: 6 + Math.round(3 * U(4)), cirri: 5, long: 0.24 + 0.2 * P.fringe, flare: 0.6, tail: true }), top = st.frame(1), n = 2 + Math.floor(P.count * 1.999);
  const cup = calyx(top.point.clone().addScaledVector(top.tangent, -0.02 - 0.6 * r), top.tangent, r * 2.4, r * 4.6, 2, 0.12, 40); parts.push(cup);
  const crown = new Crown(parts, { bands: 3 + Math.floor(5 * U(5)), pinR: 0.0095 }), arms = 5 * n + (U(6) < 0.4 ? 5 : 0), l = 0.95 + 0.55 * P.reach, open = 0.5 + 0.9 * P.flare, back = P.lean > 0.55 ? 1 : 0;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * TAU + 0.1 * Math.sin(i * 7), o = top.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(top.side, Math.sin(a)), b = top.point.clone().addScaledVector(top.tangent, r * 3.4).addScaledVector(o, r * 1.9), ll = l * (0.88 + 0.24 * U(10, i));
    // Fed, the crown is a parasol bent back into the current; at rest the arms rise and curl in.
    const pts = curve(back ? [b, b.clone().addScaledVector(o, ll * 0.3 * open).addScaledVector(top.tangent, ll * 0.24), b.clone().addScaledVector(o, ll * 0.72 * open).addScaledVector(top.tangent, ll * 0.1), b.clone().addScaledVector(o, ll * 0.8 * open).addScaledVector(top.tangent, -ll * 0.3)] : [b, b.clone().addScaledVector(o, ll * 0.22 * open).addScaledVector(top.tangent, ll * 0.32), b.clone().addScaledVector(o, ll * 0.48 * open).addScaledVector(top.tangent, ll * 0.72), b.clone().addScaledVector(o, ll * 0.42 * open).addScaledVector(top.tangent, ll * 0.98)], 22);
    crown.arm(pts, back ? top.tangent.clone().multiplyScalar(-1) : o.clone().multiplyScalar(-1), { on: cup, r: r * 0.62, pinnules: 56, long: 0.2 + 0.1 * P.ribs, phase: turnOf(i), move: top.tangent.clone().multiplyScalar(back ? 0.12 : 0.05).addScaledVector(o, back ? 0 : 0.1), joints: 26 });
  }
  crown.finish();
  loose(parts, top.point, 0.15, 1.5);
  const oars = drift(parts, U, 0.35, crown.grips, { axis: top.tangent, heart: top.point.clone().addScaledVector(top.tangent, r * 2.4), span: 1.7 * l, swims: 0.85 });
  return { oars, soft: 'mantle', hard: 'stereom', scale: 0.4, hardScale: 0.2, print: 0.05, stain: 0.4, relief: 0.9, rate: 0.9 };
}

function featherStar({ P, U, parts }: Make): Made {
  const c = V(0, 0, 0), arms = 20 + 5 * Math.floor(3 * P.count), l = 1.15 + 0.6 * P.reach, r = 0.03 + 0.008 * P.size, crown = new Crown(parts, { bands: 4 + Math.floor(6 * U(2)), pinR: 0.0105 }), low = 0.15 - 0.6 * U(3);
  const cup = calyx(c.clone().add(V(0, -0.09, 0)), V(0, 1, 0), 0.12, 0.13, 2, 0.1, 40); parts.push(cup);
  hooks(parts, cup, c.clone().add(V(0, -0.06, 0)), V(0, -1, 0), { n: 22, long: 0.36 + 0.22 * P.fringe, r: 0.02, ring: 0.08, U });
  const curlUp = P.lean;
  for (let i = 0; i < arms; i++) {
    const a = i * 2.399 + 0.2 * U(11, i), k = (i + 0.5) / arms, o = V(Math.cos(a), 0, Math.sin(a)), el = lerp(low, 1.3, k), ll = l * (0.8 + 0.35 * U(12, i)), d = o.clone().multiplyScalar(Math.cos(el)).add(V(0, Math.sin(el), 0)), up = V(0, 1, 0).multiplyScalar(Math.cos(el)).addScaledVector(o, -Math.sin(el)), b = c.clone().addScaledVector(d, 0.1), s = U(13, i) < 0.5 ? 1 : -1, side = new Vector3().crossVectors(d, up), roll = 0.2 + 0.35 * curlUp;
    crown.arm(curve([b, b.clone().addScaledVector(d, ll * 0.42).addScaledVector(side, 0.05 * s), b.clone().addScaledVector(d, ll * 0.8).addScaledVector(up, ll * 0.12), b.clone().addScaledVector(d, ll * 0.94).addScaledVector(up, ll * roll), b.clone().addScaledVector(d, ll * 0.82).addScaledVector(up, ll * (roll + 0.1))], 26), up, { on: cup, r, pinnules: 58, long: 0.2 + 0.07 * P.ribs, phase: turnOf(i), move: up.clone().multiplyScalar(0.15), joints: 24, sides: 7, lift: 0.15 });
  }
  crown.finish();
  loose(parts, c, 0.2, 1.4, 0.9);
  const oars = drift(parts, U, 0.55, crown.grips, { axis: V(0, 1, 0), heart: c, span: 1.8 * l, swims: 1 });
  return { oars, soft: 'mantle', hard: 'stereom', scale: 0.4, hardScale: 0.2, print: 0, stain: 0.35, relief: 0.8, rate: 1.1 };
}

function cup({ P, U, parts }: Make): Made {
  // A great plated cup, a spiny tube on top, arms like a cage. Scyphocrinites hangs head down from a
  // chambered float; Marsupites has no stalk at all and closes its cup into a ball.
  const float = U(7) < 0.5, L = float ? 0.55 + 0.75 * P.tall : 0, r = 0.07 + 0.02 * P.size, R = 0.3 + 0.13 * P.size, H = R * (1.2 + 0.7 * U(2)), bend = 0.25 * (U(3) - 0.5);
  let top = { point: V(0, 0, 0), tangent: V(0, 1, 0), dorsal: V(1, 0, 0), side: V(0, 0, 1) };
  if (float) {
    const B = 0.26 + 0.16 * U(8), rooms = 4 + Math.floor(3 * U(9)), room = (a: number) => Math.abs(Math.cos((a * rooms) / 2));
    top = stalk(parts, curve([V(0, B * 0.15, 0), V(bend, -L * 0.5, 0), V(bend * 0.6, -L, 0)], 20), { r: r * 0.7, joints: 26, star: 0, node: 4, cirri: 0, long: 0, flare: 0.5 }).frame(1);
    parts.push(turned({
      base: V(0, 0, 0), axis: V(0, 1, 0), rows: 48, sides: 96, thick: B * 0.7,
      ring: (u, a, q) => { const t = u * Math.PI, s = Math.sin(t), m = room(a) ** 0.5; q[0] = B * s ** 0.85 * (1 + 0.2 * s * (m - 0.6)); q[1] = B * (0.85 - 0.95 * Math.cos(t) + 0.12 * s * m); },
      paint: (u, a, _s, p) => { const m = room(a), tile = Math.sin(u * 46) * Math.sin(a * 17 + 2 * Math.floor(u * 7.3)); p.shell = 1; p.hollow = 0.75 * (1 - ease(0, 0.4, m)); p.mark = 0.55 * ease(0.1, 0.8, tile) + 0.3 * (1 - u); p.pale = 0.6 * ease(0.1, 0.7, -tile) * m; },
    }));
  }
  const T = top.tangent;
  const cup = calyx(top.point.clone().addScaledVector(T, -0.04), T, R, H, 3 + Math.floor(2 * U(4)), 0.12, 90, !float); parts.push(cup);
  if (!float) hooks(parts, cup, top.point.clone().addScaledVector(T, 0.03), T.clone().negate(), { n: 14, long: 0.3 + 0.25 * P.fringe, r: 0.018, ring: R * 0.3, U });
  const lip = top.point.clone().addScaledVector(T, H * 1.0), tube = 0.35 + 0.6 * U(5);
  parts.push(limb({ points: [lip.clone().addScaledVector(T, -0.1), lip.clone().addScaledVector(T, tube * 0.5), lip.clone().addScaledVector(T, tube)], rows: 60, sides: 40, r: (u) => R * (0.62 * (1 - u) ** 0.8 + 0.16), form: (u, a) => 1 + 0.13 * Math.max(0, Math.cos(u * TAU * 9)) * Math.max(0, Math.cos(8 * a + Math.floor(u * 9) * Math.PI)), paint: (u, a, _s, p) => { const k = Math.max(0, Math.cos(u * TAU * 9)) * Math.max(0, Math.cos(8 * a + Math.floor(u * 9) * Math.PI)); p.shell = 1; p.pale = 0.8 * k; p.mark = 0.5 * (1 - k); p.hollow = 0.45 * (1 - k); p.tip = 0.6 * ease(0.9, 1, u); } }));
  const crown = new Crown(parts, { bands: 2 + Math.floor(4 * U(6)), pinR: 0.0125 }), arms = 10 + 2 * Math.floor(P.count * 4.999), l = 0.9 + 0.6 * P.reach;
  for (let i = 0; i < arms; i++) { const a = ((i + 0.5) / arms) * TAU, o = top.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(top.side, Math.sin(a)), b = lip.clone().addScaledVector(T, -H * 0.2).addScaledVector(o, R * 0.84), w = 0.18 + 0.4 * P.flare; crown.arm(curve([b, b.clone().addScaledVector(o, l * w).addScaledVector(T, l * 0.2), b.clone().addScaledVector(o, l * (w + 0.16)).addScaledVector(T, l * 0.62), b.clone().addScaledVector(o, l * w * 0.75).addScaledVector(T, l)], 20), o.clone().multiplyScalar(-1), { on: cup, r: 0.034, pinnules: 46, long: 0.2, phase: turnOf(i), move: o.clone().multiplyScalar(0.09), joints: 22, taper: 0.6, lift: 0.5 }); }
  crown.finish();
  loose(parts, top.point, 0.3, 1.8, 0.7);
  const oars = drift(parts, U, float ? 0.12 : 0.45, crown.grips, { axis: T, heart: lip.clone().addScaledVector(T, -H * 0.08 - R), span: 1.7 * l, swims: float ? 0 : 0.85 });
  return { oars, soft: 'mantle', hard: 'stereom', scale: 0.4, hardScale: 0.28, print: 0.05, stain: 0.55, relief: 1.1, rate: 0.8 };
}

function bud({ P, U, parts }: Make): Made {
  // Pentremites and its kin: a closed bud with five petals, and a brush of hair-fine arms from their edges.
  // One bud, a short tail under it.
  // Closed like a brush, or open like a daisy; round, or drawn out into a star.
  const open = U(4), corner = 0.04 + 0.26 * U(5) ** 1.5, brush: Stem[] = [], up = V(0, 1, 0), grips = new Map<Part, Grip>();
  {
    const s = 1.35, L = 0.35 + 0.95 * P.tall, r = 0.05, h = (U(2) - 0.5) * 2.4;
    const st = stalk(parts, curve([V(h * 0.5 * L, -L * (0.95 - 0.3 * Math.abs(h)), 0.1 * h), V(h * 0.3 * L, -L * 0.72, 0.06), V(0, -L * 0.3, 0), V(0, 0, 0)], 22), { r, joints: 20 + Math.round(16 * P.tall), star: 0, node: 4, cirri: 4, long: 0.16 + 0.16 * P.fringe, tail: true }), top = st.frame(1), T = top.tangent, R = (0.24 + 0.1 * P.size) * s, H = R * (1.25 + 1.5 * U(3));
    const petal = (u: number, a: number) => { const f = (((a / TAU) * 5) % 1 + 1.5) % 1 - 0.5, w = 0.16 * ease(0.2, 0.75, u) * (1 - 0.45 * ease(0.8, 1, u)); return { edge: bump(Math.abs(f) - w, 0.03) * ease(0.2, 0.3, u), in: Math.abs(f) < w ? 1 : 0, f, w }; };
    parts.push(turned({
      base: top.point.clone().addScaledVector(T, -0.02), axis: T, dorsal: top.dorsal, rows: 70, sides: 110, thick: R * 0.6,
      ring: (u, a, q) => { const e = petal(u, a); q[0] = R * Math.sin(Math.PI * clamp01(0.04 + 0.93 * u) ** 0.88) ** 0.85 * (1 + corner * Math.cos(5 * a + (corner > 0.12 ? 0 : Math.PI)) * Math.sin(Math.PI * u) - 0.07 * ease(e.w + 0.035, e.w - 0.035, Math.abs(e.f)) * ease(0.2, 0.3, u) + 0.05 * e.edge + 0.05 * Math.cos(Math.PI * e.f) * Math.sin(Math.PI * u) + 0.012 * Math.sin(u * 150) * e.in); q[1] = H * u; },
      paint: (u, a, _s, p) => { const e = petal(u, a); p.shell = 1; p.pale = 0.8 * e.edge; p.tip = 0.75 * e.in * (0.55 + 0.45 * Math.sin(u * 150)); p.mark = 0.65 * (1 - e.in) * (0.4 + 0.6 * ease(-0.4, 0.8, Math.sin(u * 34))); p.hollow = 0.4 * e.in + 0.4 * bump(Math.abs(e.f) - 0.5, 0.02); p.deep = 0.7 * ease(0.96, 1, u); },
    }));
    const m = 34, l = (0.5 + 0.55 * P.reach) * s, body = parts[parts.length - 1];
    for (let f = 0; f < 5; f++) for (const z of [-1, 1]) for (let j = 0; j < m; j++) { const u = 0.32 + 0.64 * (j / m), w = 0.16 * ease(0.2, 0.75, u) * (1 - 0.45 * ease(0.8, 1, u)), a = ((f + z * w) / 5) * TAU, on = { host: body, u, a }, q = body.sample(u, a, { ...EMPTY }), p = V(q.px, q.py, q.pz), nn = V(q.nx, q.ny, q.nz), across = new Vector3().crossVectors(T, nn).normalize().multiplyScalar(z), odd = (i: number) => unitAt(ODD + 2, (f * 2 + (z > 0 ? 1 : 0)) * m + j, i) - 0.5;
      // Longest from the shoulder of the bud, shorter towards the summit and the foot, and the two rows of a petal part like the vane of a feather: a flame, not a brush cut level.
      const ll = l * (0.7 + 0.45 * U(20 + f, j)) * (0.62 + 0.5 * Math.sin(Math.PI * clamp01((u - 0.2) / 0.85)) ** 0.8) * (1 + 0.3 * odd(0)), shut = 1 - open, fan = 0.36 + 0.36 * odd(1), out = 0.42 + 0.26 * open + 0.2 * odd(2);
      brush.push({ on, from: p, via: p.clone().addScaledVector(nn, ll * out).addScaledVector(across, ll * fan).addScaledVector(T, ll * (0.44 - 0.1 * open)), to: p.clone().addScaledVector(nn, ll * (0.16 + 0.89 * open - 0.24 * shut * shut + 0.24 * odd(3))).addScaledVector(across, ll * (0.85 * fan + 0.25 * odd(4))).addScaledVector(T, ll * (0.98 - 0.7 * open * open)), r: 0.0078 * s, dorsal: nn.clone().negate(), phase: turnOf(f) + u * 4, path: waver(brush.length, ll) }); }
  }
  const sweep = brush.map((b) => { const t = b.to.clone().sub(b.from).normalize(); return V(1, 0, 0).addScaledVector(t, -t.x).normalize().multiplyScalar(0.09 * b.from.distanceTo(b.to)); }), q = [0, 0, 0, 0, 0];
  const blow = (k: number, q: number, p: Paint) => { const h = q * q, s = sweep[k]; p.fx = s.x * h; p.fy = s.y * h; p.fz = s.z * h; p.phase = brush[k].phase!; };
  const arms = thicket(brush, { rows: 12, sides: 3, foot: { rings: 1, flare: 0.8, rise: 0.8, blend: 0.08 }, r: (q) => 1.25 - q, paint: (q, _a, k, p) => { p.shell = 1; p.pale = 0.35 * (1 - q); p.tip = 0.75 * q; p.thin = 0.4 + 0.4 * q; blow(k, q, p); } });
  const hairs = [arms, podia(brush, arms, { n: 12, long: 0.028 * 1.35, w: 0.0026 * 1.35, paint: (k, q, tip, p) => { p.thin = 1; p.tip = 0.35 + 0.4 * q; p.pale = 0.2 + 0.3 * tip; blow(k, q, p); } })];
  parts.push(...hairs);
  // A tube foot goes with the point of the arm it stands on: both say how far that is along the bent line, not along a straight one.
  const line = brush.map((b) => { let all = 0; const here = new Vector3(), last = b.from.clone(), t = new Vector3(); for (let i = 1; i <= 12; i++) { along(b, i / 12, here, t); all += here.distanceTo(last); last.copy(here); } return all; });
  hairs.forEach((part, i) => grips.set(part, (u, out) => { part.hold!(u, q); const b = brush[q[4]]; held(b.from, 1 + (q[4] % 3), (i ? arms.far!(q[4], q[3]) : q[3]) / line[q[4]], out); }));
  loose(parts, V(0, 0.2, 0), 0.25, 1.5);
  const oars = drift(parts, U, 0.4, grips, { axis: up, heart: up.clone().multiplyScalar(0.1), span: 1.6, swims: 0 });
  return { oars, soft: 'mantle', hard: 'stereom', scale: 0.4, hardScale: 0.28, print: 0.05, stain: 0.45, relief: 0.9, rate: 0.9 };
}
const EMPTY = { px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 0, cx: 0, cy: 0, cz: 0, tx: 0, ty: 0, tz: 0, ax: 0, ay: 0, az: 0, r: 0, lu: 0, la: 0, f: 0, k: 0, g: 0, part: 0, free: 0 } as unknown as SurfaceSample;

function fist({ P, U, parts }: Make): Made {
  // The fingers of Holopus on the winged cup of Roveacrinus, a crinoid that lived in open water.
  const wings = 0.12 + 0.5 * U(12), keel = 5 * (U(13) < 0.3 ? 2 : 1), crown = new Crown(parts, { bands: 0.001, pinR: 0.017, feet: 7 });
  let hooked: Part;
  {
    const s = 1.1 * (0.85 + 0.3 * P.size), b = V(0, 0, 0), T = V(0, 1, 0), R = 0.34 * s, H = (0.45 + 0.5 * P.tall) * s, grip = 0.2 + 0.8 * U(11);
    const x = V(1, 0, 0).addScaledVector(T, -T.x).normalize(), y = new Vector3().crossVectors(T, x);
    // Warts in staggered rows, no two of a size, on a goblet with round buttresses and a rolled lip.
    const wart = (t: number, a: number) => { const v = t * 6.5, c = Math.floor(v), g = (a / TAU) * 18 + 0.5 * (c % 2), n = Math.floor(g), big = 0.35 + 0.65 * unitAt(ODD + 3, ((n % 18) + 18) % 18 + 18 * c); return big * clamp01(1 - ((g - n - 0.5) ** 2 + (v - c - 0.5) ** 2) * 4.5) ** 1.5 * ease(0.06, 0.25, t) * ease(1, 0.86, t); };
    // The wings are swellings of a round cup, each with its own breadth, height and lean: a ridge as sharp as the others made it a cut stone.
    const fins = Array.from({ length: keel }, (_v, j) => ({ a: ((j + 0.16 * (unitAt(ODD, j, 50) - 0.5)) / keel) * TAU, far: wings * (0.34 + 0.26 * unitAt(ODD, j, 51)), wide: (keel > 5 ? 0.17 : 0.27) * (0.85 + 0.35 * unitAt(ODD, j, 52)), high: 1 + 0.5 * unitAt(ODD, j, 53), lean: 0.3 * (unitAt(ODD, j, 54) - 0.5) }));
    const wing = (t: number, a: number) => { let w = 0; for (const f of fins) w += f.far * bump(turnTo(a, f.a + f.lean * t), f.wide) * Math.sin(Math.PI * Math.min(t, 1) ** f.high) ** 1.3; return w; };
    const lip = 0.1 * R;
    const cup = turned({
      base: b, axis: T, dorsal: x, rows: 46, sides: 108, thick: R * 0.6,
      ring: (u, a, q) => {
        const t = Math.min(u / 0.68, 1), roll = clamp01((u - 0.68) / 0.16) * Math.PI, k = clamp01((u - 0.84) / 0.16), uneven = 1 + 0.035 * Math.sin(2 * a + 1) + 0.03 * Math.cos(5 * a) * t;
        q[0] = (R * (0.06 + 0.94 * Math.sin((t * Math.PI) / 2) ** 0.5) * uneven * (1 + 0.16 * Math.sin(Math.PI * t ** 0.75) + 0.05 * wart(t, a) + wing(t, a)) - lip * (1 - Math.cos(roll))) * (1 - 0.8 * k);
        q[1] = H * t + lip * Math.sin(roll) * (1 + 0.5 * Math.cos(5 * a)) - H * 0.3 * Math.sin((k * Math.PI) / 2);
      },
      paint: (u, a, _s, p) => { const knob = wart(Math.min(u / 0.68, 1), a); p.shell = 1; p.pale = 0.75 * ease(0.2, 0.7, knob); p.mark = 0.6 * (1 - knob) * ease(0.1, 0.5, u); p.deep = 0.8 * ease(0.84, 1, u) + 0.3 * (1 - ease(0, 0.25, u)); p.hollow = 0.3 * (1 - knob); },
    });
    parts.push(cup); hooked = cup;
    for (let j = 0; j < 10; j++) {
      const a = ((j + 0.5) / 10) * TAU, o = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), l = s * (0.95 + 0.4 * P.reach) * (j % 2 ? 0.93 : 1.05) * (0.86 + 0.28 * U(14, j)), q = b.clone().addScaledVector(T, H * 0.94).addScaledVector(o, R * 0.84), pts: Vector3[] = [q], d = o.clone().multiplyScalar(0.9).addScaledVector(T, 0.8).normalize(), ax = new Vector3().crossVectors(o, T), p = q.clone();
      for (let k = 1; k <= 26; k++) { const t = k / 26; d.applyAxisAngle(ax, (0.7 + grip * (3.9 + U(15, j)) * t ** 1.3) / 26); p.addScaledVector(d, (l / 26) * (1.25 - 0.6 * t)); pts.push(p.clone()); }
      const thick = R * 0.235, bones = 13;
      const finger = limb({ points: pts, dorsal: o, rows: 60, sides: 14, r: (u) => thick * (1.05 - 0.84 * u ** 1.15), oval: [0.85, 1.1], form: (u, c) => 0.87 + 0.2 * Math.abs(Math.sin(u * bones * Math.PI)) ** 0.8 + 0.06 * Math.cos(3 * c) * Math.sin(u * bones * TAU), paint: (u, c, _s, w) => { const e = Math.abs(Math.sin(u * bones * Math.PI)); w.shell = 1; w.hollow = 0.6 * (1 - ease(0, 0.5, e)); w.mark = 0.6 * ease(0.2, 0.8, Math.cos(c)) * e; w.pale = 0.6 * ease(0.8, 1, e) * ease(0.4, 1, Math.cos(c)); const m = 0.09 * s * u * u; w.fx = -o.x * m; w.fy = m * 0.4; w.fz = -o.z * m; w.phase = turnOf(j); } });
      parts.push(sprung(finger, cup, { flare: 0.5, blend: 0.15 }));
      crown.grips.set(finger, (u, out) => held(pts[0], 1 + (j % 3), finger.was?.(u) ?? u, out));
      crown.arm(pts.map((v) => v.clone()), o.clone().multiplyScalar(-1), { r: thick * 0.5, pinnules: 30, long: 0.17 * s, phase: turnOf(j) + 1.6, move: o.clone().multiplyScalar(-0.09 * s), joints: 8, lift: 1.1, sides: 5 });
    }
  }
  crown.finish();
  hooks(parts, hooked, V(0, 0.04, 0), V(0, -1, 0), { n: 12, long: 0.26 + 0.3 * P.fringe, r: 0.021, ring: 0.06, U });
  loose(parts, V(0, 0.3, 0), 0.4, 1.8, 0.4);
  const oars = drift(parts, U, 0.6, crown.grips, { axis: V(0, 1, 0), heart: V(0, 0.1, 0), span: 2, swims: 0.8 });
  return { oars, soft: 'mantle', hard: 'stereom', scale: 0.4, hardScale: 0.32, print: 0.1, stain: 0.6, relief: 1.2, rate: 0.5 };
}

/** The pose it drifts in: the crown leans at most `most` towards the eye or away, more to the side. */
function drift(parts: Part[], U: Make['U'], most: number, grips: Map<Part, Grip>, oars: Oars): Oars {
  const a = U(95) * TAU, angle = most * (0.35 + 0.65 * U(96)), about = V(Math.cos(a) * 0.8 + 0.5, 0, Math.sin(a)).normalize();
  oared(parts, grips);
  tilted(parts, angle, about);
  return { ...oars, axis: oars.axis.clone().applyAxisAngle(about, angle).normalize(), heart: oars.heart.clone().applyAxisAngle(about, angle) };
}

const MAKE: Record<Form, (m: Make) => Made> = { lily, feather: featherStar, cup, bud, fist };

export function crinoid(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 800 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)], parts: Part[] = [];
  const { oars, ...made } = MAKE[form]({ P: genome.plan, U: (i, j) => U(10 + i, j), parts });
  return {
    kind: 'frond', mode: 'drift', body: new Body(parts, { origin: V(0, 1.4, 0), dir: V(0, -1, 0), length: 3 }), zones: BARE, zoneAt: bare, rings: [], frills: [], budget: 200, room: false,
    motion: { arms: { ...oars, sets: 3, rate: 1 / 3, power: 1 / 3, back: 1 / 3, lag: 0.1, cancel: 0.35, speed: 0.3, seed: pk } },
    family: `crinoid ${form}`, oddity: form, tissue: { ...made, dye: dyed(DYES[form], U(1), [U(2), U(3)], 0.2) },
  };
}
