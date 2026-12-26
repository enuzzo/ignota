import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { sweep, type Sweep } from '../anatomy';
import { Body, newSample, type Part, type SurfaceSample } from '../parts';
import { BARE, bare, bump, clamp01, curve, dyed, ease, eye, lerp, limb, sprung, thicket, turned, turnTo, type Dye, type Stem } from './kit';
import { TAU, V } from './shared';
import type { Plan, Ring } from './types';

/**
 * Ammonita: a chambered shell with the animal alive in its mouth (docs/FAUNA-NOTES.md, part 7).
 * Seven shells of real cephalopods, each with its own whorl section, ribs and way of coiling,
 * and three kinds of soft body. The shell is one skin that turns in at the lip; ribs, keel and
 * tubercles are in the mesh, growth lines follow the angle of growth, as they do in life.
 */
type Form = 'ribbed' | 'disc' | 'nautilus' | 'spiny' | 'hook' | 'tower' | 'open';
const FORMS: Form[] = ['ribbed', 'nautilus', 'spiny', 'hook', 'disc', 'tower', 'open'];

/** Colours by shell: the first ones are the common ones of that kind. */
const RUST: Dye = [[0.91, 0.028, 82], [0.52, 0.13, 42], [0.97, 0.015, 90], [0.74, 0.13, 55], [0.66, 0.11, 35]];
const AMBER: Dye = [[0.8, 0.075, 75], [0.45, 0.085, 48], [0.95, 0.035, 90], [0.86, 0.11, 85], [0.6, 0.12, 45]];
const MAUVE: Dye = [[0.84, 0.035, 320], [0.5, 0.085, 335], [0.96, 0.015, 80], [0.82, 0.11, 45], [0.66, 0.12, 15]];
const BRONZE: Dye = [[0.75, 0.05, 125], [0.42, 0.05, 150], [0.94, 0.03, 100], [0.78, 0.13, 50], [0.62, 0.1, 55]];
const SLATE: Dye = [[0.68, 0.025, 240], [0.36, 0.035, 255], [0.94, 0.015, 85], [0.76, 0.14, 38], [0.65, 0.14, 28]];
const ROSE: Dye = [[0.88, 0.045, 28], [0.62, 0.115, 18], [0.97, 0.012, 60], [0.88, 0.09, 80], [0.67, 0.13, 20]];
const TEAL: Dye = [[0.8, 0.04, 190], [0.45, 0.06, 215], [0.96, 0.02, 110], [0.82, 0.13, 65], [0.64, 0.11, 40]];
const DYES: Record<Form, Dye[]> = {
  nautilus: [RUST, RUST, ROSE, SLATE, MAUVE], ribbed: [AMBER, BRONZE, SLATE, ROSE, TEAL], spiny: [AMBER, MAUVE, RUST, BRONZE, TEAL],
  disc: [TEAL, AMBER, MAUVE, BRONZE], hook: [ROSE, AMBER, SLATE, TEAL], tower: [MAUVE, RUST, BRONZE, ROSE, AMBER], open: [SLATE, TEAL, ROSE, BRONZE, RUST],
};

/** The shell before it has a skin: the line it grew along from mouth to apex, its outer side and its width. */
function growth(genome: Genome, pk: number) {
  const P = genome.plan, U = (i: number, j = 0) => unitAt(pk, 300 + i, j);
  const form = FORMS[Math.floor(U(0) * FORMS.length)];
  const hand = U(1) < 0.5 ? 1 : -1, own = P.coil;

  // The line of growth from the mouth back to the first chamber, in the plane of the coil
  // (x forward out of the mouth, y towards the coil), z its axis.
  const pts: Vector3[] = [], rad: number[] = [], back: Vector3[] = [];
  const coil = (W: number, D: number, T: number, turns: number, from = V(0, 0, 0), heading = 0, R = 1) => {
    if (own) { ({ W, D, T } = own); turns = Math.min(Math.max(Math.log(16) / Math.log(W), 2.1), 7); }
    // Raup's coil, entered at its widest: the axis lies at R above the line.
    const n = Math.ceil(turns * 90);
    for (let i = 0; i <= n; i++) {
      const th = (i / n) * TAU * turns, rc = R * W ** (-th / TAU), an = heading - Math.PI / 2 - th;
      const ax = from.x - R * Math.sin(heading), ay = from.y + R * Math.cos(heading);
      pts.push(V(ax + rc * Math.cos(an), ay + rc * Math.sin(an), from.z + T * (R - rc)));
      rad.push((rc * (1 - D)) / (1 + D));
      back.push(V(-Math.cos(an), -Math.sin(an), 0));
    }
  };
  let round1 = [1, 1], square = 1, keel = 0, ribs = 0, ribs2 = 0, depth = 0, spines = 0, nacre = 0.35, collar = 0;
  if (form === 'ribbed') {
    coil(1.75 + 0.35 * P.whorl, 0.5 + 0.12 * P.gap, 0, 4.2);
    round1 = [0.95, 0.85 + 0.5 * U(2)]; ribs = 26 + Math.round(18 * P.curve); ribs2 = 1; depth = 0.075;
  } else if (form === 'disc') {
    coil(2.3 + 0.6 * P.whorl, 0.12 + 0.12 * P.gap, 0, 3);
    round1 = [1.12, 0.42 + 0.14 * U(2)]; keel = 0.3; ribs = 16; depth = 0.018; nacre = 0.9;
  } else if (form === 'nautilus') {
    coil(2.9 + 0.7 * P.whorl, 0.02 + 0.06 * P.gap, 0, 2.3);
    round1 = [1.05, 0.95 + 0.2 * U(2)]; square = 0.9; nacre = 0.25;
  } else if (form === 'spiny') {
    coil(1.95 + 0.5 * P.whorl, 0.3 + 0.12 * P.gap, 0, 3.2);
    round1 = [1, 1.1 + 0.25 * U(2)]; square = 0.8; ribs = 15 + Math.round(7 * P.curve); depth = 0.09; spines = 0.5 + 0.9 * P.reach;
  } else if (form === 'tower') {
    coil(1.36 + 0.14 * P.whorl, 0.42, 2.6 + 1.2 * P.rise, 6);
    round1 = [0.95, 1]; ribs = 18 + Math.round(10 * P.curve); depth = 0.07; spines = U(3) < 0.4 ? 0.25 : 0;
  } else if (form === 'open') {
    coil(1.75 + 0.35 * P.whorl, 0.66 + 0.08 * P.gap, 0.12 * U(2), 2.7);
    ribs = 30 + Math.round(20 * P.curve); depth = 0.05; collar = 0.28;
  } else {
    // Ancyloceras: an open coil, a straight shaft, and a hook that turns the mouth up again.
    const hook = 0.62 + 0.2 * P.whorl, shaft = 1.1 + 1.3 * P.reach;
    let x = 0, y = 0, h = Math.PI * 0.94, r = 0.36;
    const step = 0.03;
    const go = (len: number, bend: number) => {
      for (let d = 0; d < len; d += step) {
        pts.push(V(x, y, 0)); rad.push(r); back.push(V(-Math.sin(h), Math.cos(h), 0));
        x -= Math.cos(h) * step; y -= Math.sin(h) * step; h -= bend * step; r *= 1 - 0.075 * step;
      }
    };
    go(hook * Math.PI * 0.94, 1 / hook);
    go(shaft, 0.12);
    // What is left winds into the coil the animal began with.
    const R = 0.68;
    coil(1.9, 0.4, 0, 2.3, V(x, y, 0), h, R);
    const j = pts.length - Math.ceil(2.3 * 90) - 1, r1 = rad[j - 1];
    for (let i = j; i < rad.length; i++) rad[i] = lerp(r1, rad[i], ease(0, 40, i - j)) * (rad[i] < r1 ? 1 : r1 / rad[i]);
    ribs = 34; depth = 0.075; spines = U(3) < 0.5 ? 0.35 : 0; ribs2 = 0;
  }

  // Growth: turns of an ideal coil, so ribs and lines are always as far apart as the tube is wide.
  const G = [0];
  for (let i = 1; i < pts.length; i++) G.push(G[i - 1] + pts[i].distanceTo(pts[i - 1]) / (rad[i] * (form === 'ribbed' || form === 'open' ? 20 : form === 'tower' ? 15 : 11)));
  const grown = G[G.length - 1], N = 420;
  const line: Vector3[] = [], dorsal: Vector3[] = [], radius: number[] = [];
  const box = [V(9, 9, 9), V(-9, -9, -9)];
  for (let i = 0, j = 0; i <= N; i++) {
    const want = (i / N) * grown;
    while (j < G.length - 2 && G[j + 1] < want) j++;
    const f = (want - G[j]) / (G[j + 1] - G[j]);
    line.push(pts[j].clone().lerp(pts[j + 1], f)); dorsal.push(back[j].clone().lerp(back[j + 1], f)); radius.push(lerp(rad[j], rad[j + 1], f));
    box[0].min(line[i].clone().addScalar(-radius[i])); box[1].max(line[i].clone().addScalar(radius[i]));
  }
  const span = box[1].clone().sub(box[0]);
  const S = (2.3 + 0.4 * P.size) / Math.max(span.x, span.y, span.z);
  // How it hangs in the water: the coil above, the mouth to one side; seen a little from the front.
  const roll = (U(4) - 0.5) * 0.7 + (form === 'hook' ? 0.2 : form === 'tower' ? 0 : 0.35), yaw = 0.35 + 0.45 * U(5);
  const tall = form === 'tower';
  const mid = box[0].clone().add(box[1]).multiplyScalar(0.5);
  const turn = (v: Vector3) => {
    // A tower stands on its mouth: its axis is z of the coil.
    const w = tall ? V(v.x, v.z, -v.y) : own ? v.clone().applyAxisAngle(V(1, 0, 0), -Math.PI / 2 * ease(0.2, 1.8, own.T)) : v.clone();
    w.applyAxisAngle(V(0, 0, 1), roll);
    w.x *= hand; w.z *= tall ? 1 : hand;
    return w.applyAxisAngle(V(0, 1, 0), -hand * yaw);
  };
  const place = (v: Vector3) => turn(v.clone().sub(mid).multiplyScalar(S));
  const L = line.map(place), D = dorsal.map(turn);
  const rAt = (x: number) => { const k = Math.min(Math.max(x, 0), 0.9999) * N, i = Math.floor(k); return lerp(radius[i], radius[i + 1], k - i) * S; };

  return { form, hand, round1, square, keel, ribs, ribs2, depth, spines, nacre, collar, grown, N, L, D, tall, rAt };
}

/** One ring of the shell at `x` (0 mouth, 1 apex): its middle, and where it runs at the angle `a`. */
export function hoops(genome: Genome, pk: number) {
  const { L, D, N, rAt, round1 } = growth(genome, pk), side = new Vector3(), along = new Vector3();
  return (x: number, turns: number, each: (at: Vector3, out: Vector3) => void) => {
    const i = Math.round(x * N), r = rAt(x) * 0.92;
    along.copy(L[Math.max(0, i - 1)]).sub(L[Math.min(N, i + 1)]);
    side.crossVectors(along, D[i]).normalize();
    for (let k = 0; k <= turns; k++) {
      const a = (k / turns) * TAU, out = D[i].clone().multiplyScalar(Math.cos(a) * round1[0]).addScaledVector(side, Math.sin(a) * round1[1]);
      each(L[i].clone().addScaledVector(out, r), out);
    }
    return L[i];
  };
}

export function ammonite(genome: Genome, pk: number): Plan {
  const P = genome.plan, U = (i: number, j = 0) => unitAt(pk, 300 + i, j);
  const { form, hand, round1, square, keel, ribs, ribs2, depth, spines, nacre, collar, grown, L, D, tall, rAt } = growth(genome, pk);

  // The skin starts deep inside the mouth, comes out over the lip and runs back to the apex.
  const IN = 0.035, LIP = 0.05, deepAt = 0.55 / (grown * (form === 'ribbed' || form === 'open' ? 20 : tall ? 15 : 11));
  const lineAt = (u: number) => (u < IN ? deepAt * (1 - u / IN) : u < LIP ? 0 : (u - LIP) / (1 - LIP));
  const ribAt = (x: number, a: number) => {
    if (ribs === 0) return 0;
    // Ribs sweep forward over the outer side, and on many ammonites split in two there.
    const v = Math.abs(turnTo(a, 0)), bend = 0.35 * Math.sin(v * 1.3) + 0.25 * v * v * 0.2;
    const ph = (x * grown * ribs + bend) * TAU, one = 0.5 + 0.5 * Math.cos(ph), two = 0.5 + 0.5 * Math.cos(ph * 2 - 0.4);
    const split = ribs2 * ease(1.7, 2.2, v);
    return lerp(one ** 1.8, two ** 1.5 * 0.8, split) * ease(0.35, 1, v);
  };
  const bands = Math.floor(U(6) * 4), nb = 9 + Math.round(8 * U(7));
  const flare = 0.1 + 0.25 * P.flare;
  const shell = sweep({
    points: L, byPoint: true, line: lineAt, rows: form === 'tower' || form === 'ribbed' ? 760 : form === 'open' ? 700 : 560, sides: 40, dorsal: (i) => D[i], g: 0.04, free: 0.15, selfRoom: true, balls: 120,
    radius: (u) => rAt(lineAt(u)) * 0.92,
    section: (u, a, w) => {
      const x = lineAt(u), r = rAt(x), inside = u < IN ? 1 : u < LIP ? 1 - (u - IN) / (LIP - IN) : 0;
      const c = Math.cos(a), s = Math.sin(a), p = (v: number) => Math.sign(v) * Math.abs(v) ** square;
      const v = Math.abs(turnTo(a, Math.PI));
      let k = 1 + depth * 1.6 * (ribAt(x, a) - 0.35) * (1 - inside);
      k += collar * Math.max(0, Math.cos(x * grown * TAU * 2.2)) ** 14 * (1 - inside);
      k *= 1 + flare * bump(x, 0.012) * (0.5 + 0.5 * Math.cos(a - Math.PI)) - 0.1 * (0.5 - 0.5 * Math.cos(Math.PI * inside));
      k *= Math.sqrt(1 - Math.min(Math.max(0, (x - 0.985) / 0.015), 1) ** 2);
      w[0] = r * round1[0] * p(c) * k - r * keel * bump(v, 0.3) * (1 - inside * 0.6);
      w[1] = r * round1[1] * p(s) * k * (1 - (keel > 0 ? 0.25 * bump(v, 0.7) : 0));
      // The lip is a roll as thick as the lime, not a cut.
      w[2] = -0.055 * r * Math.sin(Math.PI * inside);
    },
    paint: (u, a, _s, p) => {
      const x = lineAt(u), inside = u < IN, v = Math.abs(turnTo(a, 0)), rib = ribAt(x, a);
      p.shell = 1;
      p.grow = 0.2 + x * grown * 3;
      if (inside) { p.pale = 0.75; p.hollow = 0.75 * (1 - u / IN); return; }
      p.hollow = depth > 0.03 ? 0.4 * (1 - Math.min(rib * 2, 1)) * ease(0.4, 1, v) : 0;
      const wob = 0.35 * Math.sin(v * 3 + x * 40) + 0.2 * Math.sin(v * 7);
      if (form === 'nautilus' || bands === 0) {
        // Flames: broad at the umbilicus and forking to nothing on the outer side of the last whorl.
        const f = Math.cos((x * grown * nb + wob * 0.28) * TAU);
        p.mark = ease(-0.25 + 0.5 * ease(0.8, 2.9, v), 0.15 + 0.5 * ease(0.8, 2.9, v), f) * ease(0.02, 0.16, x) * 0.95;
      } else if (bands === 1) {
        // Spiral bands, as on Asteroceras with its colours kept.
        p.mark = 0.85 * ease(0.55, 0.85, Math.cos(v * 5.5 + 0.3)); p.pale = 0.5 * ease(0.5, 0.9, -Math.cos(v * 5.5 + 0.3));
      } else if (bands === 2) { p.pale = 0.7 * rib; p.deep = 0.35 * p.hollow; } else { p.mark = 0.7 * ease(1.9, 2.6, v + 0.15 * wob); }
      // The oldest whorls are worn and darker; the last growth at the lip is thin and black (Nautilus).
      p.deep = Math.max(p.deep, 0.5 * ease(0.35, 1, x), 0.85 * bump(x, 0.006));
      p.pale *= 1 - 0.5 * ease(0.3, 1, x);
    },
  });
  // Ten rings for the chamber, ten round the lip; the others lie closer on the last whorl, where the ribs are large, than on the oldest.
  shell.rowU = (i, R) => { if (i <= 10) return (IN * i) / 10; if (i <= 20) return IN + ((LIP - IN) * (i - 10)) / 10; const t = (i - 20) / (R - 20); return LIP + (1 - LIP) * t * (0.62 + 0.38 * t); };
  const parts: Part[] = [shell], rings: Ring[] = [];

  // Tubercles and spines stand on the ribs of the last whorls (Kosmoceras, Douvilleiceras).
  const thorns: Stem[] = [];
  if (spines > 0) {
    const last = Math.min(grown, form === 'hook' ? 2.4 : 1.5), rows = form === 'spiny' ? [1.55, 2.55] : [2.3];
    for (let j = 1; j < ribs * last; j++) {
      const x = j / ribs / grown;
      if (form === 'hook' && j % 2) continue;
      for (const v of rows) for (const side of [-1, 1]) {
        const f = shell.frame(x), r = rAt(x), q = [0, 0, 0], a = side * v, id = j * 4 + (v > 2 ? 2 : 0) + (side > 0 ? 1 : 0);
        const bendV = 0.35 * Math.sin(v * 1.3) + 0.05 * v * v, x2 = x - bendV / (ribs * grown);
        if (x2 < 0.004) continue;
        const u = LIP + x2 * (1 - LIP); shell.at!(u, a, q);
        const out = f.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a) * 1.1).normalize();
        // No two alike; one in twelve broke off and is blunt.
        const stump = U(30, id) < 0.08, len = r * spines * (v > 2 ? 1.1 : 0.65) * (0.8 + 0.4 * U(40 + j, v > 2 ? 1 : 0)) * (0.86 + 0.28 * U(31, id)) * (stump ? 0.4 : 1);
        const base = V(q[0], q[1], q[2]), lean = 0.35 + 0.3 * (U(32, id) - 0.5), roll = 0.24 * (U(33, id) - 0.5);
        const tip = base.clone().addScaledVector(out, len).addScaledVector(f.tangent, len * lean).addScaledVector(f.side, len * roll);
        thorns.push({ on: { host: shell, u, a }, from: base, via: base.clone().lerp(tip, 0.5).addScaledVector(out, len * 0.1), to: tip, r: r * 0.15 * (0.85 + 0.3 * U(34, id)), g: 0.04, phase: stump ? 1 : 0 });
      }
    }
  }
  // A spine is a fold of the lip that grew out: the rib swells into it, and its first rings are the shell's own.
  if (thorns.length) parts.push(anchored(thicket(thorns, {
    rows: 7, sides: 9, tip: 0.5, foot: { rings: 3, flare: 1.1, rise: 1.5, blend: 0.4 },
    r: (q, k) => (thorns[k].phase ? lerp(0.95, 0.6, q) : lerp(0.95, 0.13, q ** 0.7)),
    form: (q, a, k) => 1 + 0.07 * Math.cos(3 * a + k) * (1 - q),
    paint: (q, _a, k, p) => { p.shell = 1; p.pale = 0.7 * ease(0.25, 0.95, q); p.mark = 0.35 * (1 - q); p.grow = 0.2 + q * 0.9 + 0.05 * (k % 7); },
  }), () => FIXED));

  animal(genome, pk, parts, rings, { shell, lining: (t) => IN * lerp(0.08, 0.97, t),
    at: L[0].clone(), out: shell.frame(0).tangent.negate(), dorsal: D[0].clone().normalize(), r: rAt(0), high: round1[0], wide: round1[1], hand, form,
  });

  const body = new Body(parts, { origin: V(0, 1.5, 0), dir: V(0, -1, 0), length: 3 });
  return {
    kind: 'spiral', mode: 'drift', body, zones: BARE, zoneAt: bare, rings, frills: [], budget: 200, room: false, family: `ammonite ${form}`, oddity: form,
    tissue: {
      soft: U(9) < 0.5 ? 'cephalopod' : 'mantle', hard: 'nacre', scale: 0.55, print: 0.35, stain: 0.6, nacre, turns: 2, rate: 1.1,
      relief: form === 'disc' ? 0.6 : 0.9, suture: form === 'nautilus' ? [5, 1, 0.12] : [6, 2, form === 'disc' ? 0.8 : 0.35],
      dye: dyed(DYES[form], U(10), [U(11), U(12)]),
    },
  };
}

/** How freely the shell itself hangs in the water; the animal in its mouth no more than that. */
const FIXED = 0.15;
/** Gives every ring of a part its freedom by where it is: what touches there moves alike. */
function anchored(part: Part, free: (s: SurfaceSample) => number): Part {
  const site = part.site!, { sample } = part;
  part.site = (u, a, s) => { site(u, a, s); s.f = free(s); };
  part.sample = (u, a, s) => { sample(u, a, s); s.f = free(s); return s; };
  return part;
}

/**
 * The mantle: the skin of the body lines the last chamber, comes forward along the wall, rolls over in a soft hem just
 * inside the lip and runs on into the head (Nautilus). It takes the place of the head's own root up to `from`.
 */
function mantled(head: Sweep, m: Mouth, from: number): Sweep {
  const B = 14, c = 0.2, { shell } = m, { at, site, sample, paint, rows } = head, own = (u: number) => from + (1 - from) * clamp01((u - c) / (1 - c));
  const p = [0, 0, 0], q = [0, 0, 0], there = newSample();
  // The two skins go round their lines in opposite directions, or the same: ask one point.
  at!(from, 1.3, p); const gap = (s: number) => { shell.at!(m.lining(1), s, q); return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); }, sign = gap(1.3) < gap(-1.3) ? 1 : -1;
  const wall = (t: number, a: number, out: number[]) => {
    const w = Math.min(t / 0.8, 1), u = m.lining(w); shell.at!(u, sign * a, out); shell.site!(u, sign * a, there);
    // From within the lime out into the light: thin, then a hem with folds of its own.
    const hem = ease(0.62, 0.95, w), thick = lerp(-0.045, 0.018, ease(0, 0.18, w)) + 0.05 * ease(0.2, 0.8, w) + hem * (0.05 + 0.018 * Math.sin(11 * a + 1.3 * Math.sin(3 * a)) + 0.012 * Math.sin(23 * a));
    out[0] += (there.cx - out[0]) * thick; out[1] += (there.cy - out[1]) * thick; out[2] += (there.cz - out[2]) * thick;
  };
  head.at = (u, a, out) => {
    if (u >= c) { at!(own(u), a, out); return; }
    const t = u / c; wall(t, a, out); if (t <= 0.8) return;
    at!(from, a, p); const k = ease(0.78, 1, t); for (let j = 0; j < 3; j++) out[j] = lerp(out[j], p[j], k);
  };
  head.rows = Math.round(rows * (1 - from)) + B;
  head.rowU = (i, R) => (i < B ? (c * i) / B : c + ((1 - c) * (i - B)) / (R - B));
  head.grown = (v) => c + (1 - c) * clamp01((v - from) / (1 - from)); head.was = (u) => (u < c ? from : own(u));
  // Where it lies on the shell it is the shell's: its middle, its thickness.
  head.site = (u, a, s) => {
    site!(own(u), a, s); if (u >= c) return;
    const t = u / c, k = 1 - ease(0.5, 1, t); shell.site!(m.lining(Math.min(t / 0.8, 1)), sign * a, there);
    s.cx = lerp(s.cx, there.cx, k); s.cy = lerp(s.cy, there.cy, k); s.cz = lerp(s.cz, there.cz, k); s.r = lerp(s.r, 0.3 * there.r, k);
  };
  const e = 0.004, x = [0, 0, 0], y = [0, 0, 0];
  head.sample = (u, a, s) => {
    sample(own(u), a, s); if (u >= c) return s;
    // Its normal from the points beside it: the hem looks another way than the head it leads to.
    const f = head.at!; f(Math.min(u + e, c), a, x); f(Math.max(u - e, 0), a, y); const t = [x[0] - y[0], x[1] - y[1], x[2] - y[2]], tl = Math.hypot(t[0], t[1], t[2]) || 1e-6;
    f(u, a + 0.02, x); f(u, a - 0.02, y); const d = [x[0] - y[0], x[1] - y[1], x[2] - y[2]], dl = Math.hypot(d[0], d[1], d[2]) || 1e-6;
    const n = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]], nl = Math.hypot(n[0], n[1], n[2]) || 1e-9;
    f(u, a, x); s.px = x[0]; s.py = x[1]; s.pz = x[2]; s.nx = n[0] / nl; s.ny = n[1] / nl; s.nz = n[2] / nl; s.tx = t[0] / tl; s.ty = t[1] / tl; s.tz = t[2] / tl; s.ax = d[0] / dl; s.ay = d[1] / dl; s.az = d[2] / dl;
    head.site!(u, a, s); return s;
  };
  head.paint = (u, a, s, o) => {
    paint?.(own(u), a, s, o); if (u >= c) return;
    // Pale and thin where it is mantle, darker in the fold behind the hem, the head's own colour from there on.
    const t = u / c, k = 1 - ease(0.72, 1, t), stripe = 0.5 + 0.5 * Math.sin(11 * a + 1.3 * Math.sin(3 * a));
    o.pale = lerp(o.pale, 0.65 * ease(0.2, 0.7, t), k); o.mark = lerp(o.mark, 0.5 * stripe * ease(0.45, 0.8, t), k); o.deep = Math.max(lerp(o.deep, 0, k), 0.55 * bump(t - 0.93, 0.07));
    o.thin = lerp(o.thin, 0.3, k); o.hollow = Math.max(lerp(o.hollow, 0.75 * (1 - ease(0, 0.6, t)), k), 0.6 * bump(t - 0.95, 0.07));
  };
  return head;
}

interface Mouth { /** The shell, and the place on its inner skin a share of the way out of the last chamber. */ shell: Sweep; lining(t: number): number; high: number; at: Vector3; out: Vector3; dorsal: Vector3; r: number; wide: number; hand: number; form: Form }

/** The animal in the mouth of the shell: hood, eyes, funnel, and arms of one of three kinds. */
function animal(genome: Genome, pk: number, parts: Part[], rings: Ring[], m: Mouth) {
  const P = genome.plan, U = (i: number, j = 0) => unitAt(pk, 400 + i, j);
  const { out, dorsal, r } = m, side = new Vector3().crossVectors(out, dorsal).normalize();
  const at = (x: number, y: number, z: number) => m.at.clone().addScaledVector(out, x * r).addScaledVector(dorsal, y * r).addScaledVector(side, z * r * m.wide);
  const kind = m.form === 'nautilus' ? 0 : U(0) < 0.3 ? 0 : U(0) < 0.68 ? 1 : 2;
  // One place along the body and a freedom that grows with the way out of the shell: what touches moves alike.
  const g = 0.04; let neck = 0;
  // The head: fills the mouth and swells out of it, its skin gathered where it leaves the shell.
  const headL = 1.05 + 0.3 * U(1), first = parts.length;
  const head = limb({
    points: curve([at(-0.6, 0, 0), at(0, 0.02, 0), at(headL * 0.55, -0.02, 0), at(headL, -0.08, 0)], 20), dorsal, oval: [0.93 * m.high, 0.93 * m.wide], rows: 46, sides: 40, g,
    r: (u) => r * (0.94 + 0.1 * Math.sin(u * 3) - 0.22 * ease(0.55, 1, u)) * (1 - 0.15 * (1 - ease(neck, neck + 0.14, u))),
    form: (u, a) => 1 + 0.035 * Math.sin(u * 60) * bump(u - 0.42, 0.14) + 0.03 * Math.cos(a * 9 + u * 8) * ease(0.45, 0.8, u),
    paint: (u, a, _s, p) => {
      const top = Math.cos(a);
      p.mark = 0.6 * ease(-0.2, 0.9, top) * ease(0.35, 0.6, u); p.pale = 0.6 * ease(0.2, 0.95, -top);
      p.hollow = 0.8 * ease(0.9, 1, u);
    },
  });
  // The head leaves the hem a little outside the lip, by a neck.
  let root = 0; while (root < 0.6 && head.frame(root).point.sub(m.at).dot(out) < 0.13 * r) root += 0.01;
  neck = root; parts.push(mantled(head, m, root));
  // Hood (Nautilus) or a crest of folds: a leathery shield over the head on the side of the coil.
  if (kind === 0) {
    parts.push(sprung(limb({
      points: curve([at(0.05, 0.42, 0), at(0.4, 0.92, 0), at(0.95, 0.75, 0), at(1.45, 0.3, 0)], 20), dorsal, oval: [0.3, 1.05 * m.wide], rows: 34, sides: 28, g,
      r: (u) => r * (0.9 - 0.42 * ease(0.35, 1, u)),
      form: (u, a) => 1 + 0.05 * Math.sin(u * 34 + Math.sin(a * 5)) * Math.max(0, Math.cos(a)),
      paint: (u, a, _s, p) => { p.mark = 0.75; p.deep = 0.35 * ease(0.3, 1, Math.abs(Math.sin(u * 9 + 2 * Math.sin(a * 2)))); p.pale = 0.55 * ease(0.55, 0.95, Math.abs(Math.sin(a * 3 + u * 11)) * ease(0, 0.4, Math.cos(a))); },
    }), head, { flare: 0.25, blend: 0.3 }));
  }
  const er = r * (0.2 + 0.09 * U(2)), ez = kind === 0 ? 0.74 : 0.7;
  for (const z of [-1, 1]) {
    const look = side.clone().multiplyScalar(z).addScaledVector(out, 0.35).addScaledVector(dorsal, 0.15).normalize();
    parts.push(eye(rings, parts.length, at(headL * 0.52, 0.12, z * ez * 1.05), look, er, { g, stalk: 0.7, on: head, paint: (u, _a, _s, p) => { p.pale = 0.4 * (1 - u); p.mark = 0.35; } }));
  }
  // The funnel it swims with, under the arms.
  parts.push(sprung(limb({
    points: curve([at(0.3, -0.55, 0), at(0.8, -0.82, 0.05), at(1.3, -0.85, 0.12)], 14), dorsal, rows: 26, sides: 20, close: 'start', g, spread: 'even',
    r: (u) => r * (u < 0.86 ? lerp(0.36, 0.2, u) : lerp(0.2, 0.13, (u - 0.86) / 0.14)) * 1,
    paint: (u, _a, _s, p) => { p.pale = 0.5; p.mark = 0.5 * ease(0.6, 0.85, u); p.hollow = ease(0.88, 1, u) * 0.9; p.thin = 0.3; },
  }), head, { rings: 4, flare: 0.45, blend: 0.35 }));
  // Arms round the mouth: many sheathed cirri, ten hooked arms, or eight joined by a web.
  const count = kind === 0 ? 34 : kind === 1 ? 10 : 8, long = (kind === 0 ? 1.5 : kind === 1 ? 2.4 : 2) * (0.8 + 0.6 * P.reach);
  const curl = 0.35 + 0.9 * U(3), droop = 0.25 + 0.4 * U(4);
  for (let i = 0; i < count; i++) {
    const inner = kind === 0 && i % 2 === 1, phi = ((i + 0.5) / count) * TAU, c = Math.cos(phi), s = Math.sin(phi);
    const k0 = inner ? 0.36 : 0.58, open = (kind === 0 ? 0.55 : 0.75) * (inner ? 0.5 : 1) * (0.75 + 0.5 * U(10 + i));
    const len = long * (0.75 + 0.5 * U(10 + i, 1)) * (inner ? 0.85 : 1), w = (kind === 0 ? 0.075 : kind === 1 ? 0.15 : 0.17) * r;
    const p: Vector3[] = [];
    let x = headL * 0.72, y = c * k0 * 0.8, z = s * k0, an = open;
    for (let k = 0; k <= 7; k++) {
      p.push(at(x, y, z));
      const q = (len / 7), rad = Math.sin(an);
      x += Math.cos(an) * q; y += c * rad * q - droop * 0.22 * (k / 7) * q * 2; z += s * rad * q;
      an += (k < 3 ? -0.12 : curl * (U(10 + i, 2) < 0.6 ? 0.42 : -0.35)) * (0.6 + 0.8 * U(10 + i, 3));
    }
    const ph = phi * 2 + U(10 + i, 4) * 2, amp = r * 0.1 * len;
    const outN = dorsal.clone().multiplyScalar(c).addScaledVector(side, s);
    parts.push(sprung(limb({
      points: curve(p, 30), dorsal: outN, rows: kind === 0 ? 30 : 44, sides: kind === 0 ? 8 : 12, g: (u) => g + 0.4 * u, k: i,
      r: (u) => w * (kind === 0 ? 1 - 0.55 * u + 0.5 * bump(u - 0.12, 0.09) : lerp(1.25, 0.12, u ** 0.8)),
      // Annular ridges on a cirrus; a double row of suckers on the inner face of an arm.
      form: kind === 0 ? (u) => 1 + 0.12 * Math.sin(u * 90) : (u, a) => 1 + 0.3 * bump(turnTo(a, Math.PI - 0.55 * Math.sign(Math.sin(a) || 1)), 0.4) * Math.max(0, Math.sin(u * 95 + (Math.sin(a) > 0 ? 0 : Math.PI))) * (1 - u),
      paint: (u, a, _s, q) => {
        const oral = ease(0.2, 0.9, -Math.cos(a));
        if (kind === 0) { q.mark = 0.55 * (1 - ease(0.15, 0.3, u)); q.pale = 0.5 * ease(0.25, 0.6, u); q.tip = 0.5 * ease(0.75, 1, u); q.hollow = 0.3 * Math.max(0, -Math.sin(u * 90)); }
        else { q.pale = 0.7 * oral; q.mark = (1 - oral) * (0.35 + 0.5 * ease(0.2, 0.7, Math.sin(u * 26 + i))); q.tip = 0.6 * ease(0.7, 1, u); }
        q.thin = 0.25 + 0.5 * u;
        const m2 = amp * u * u;
        q.fx = outN.x * m2 + out.x * m2 * 0.3; q.fy = outN.y * m2; q.fz = outN.z * m2 + out.z * m2 * 0.3; q.phase = ph - u * 2.4;
      },
    }), head, kind === 0 ? { rings: 2, flare: 0.5, blend: 0.18 } : { rings: 4, flare: 0.75, blend: 0.34 }));
  }
  if (kind === 2) {
    // The web between the arms (Vampyroteuthis): a thin bell with scalloped edge.
    const seat = at(headL * 0.62, 0, 0), q0 = [0, 0, 0], v0 = new Vector3(), ax = new Vector3().crossVectors(out, dorsal).normalize();
    let born = 0.3; while (born < 0.9 && head.frame(born).point.sub(m.at).dot(out) < headL * 0.5 * r) born += 0.01;
    // Its root lies on the skin of the head and leaves it along that skin, all round.
    const root = Array.from({ length: 65 }, (_v, i) => { const a = (i / 64) * TAU; head.at!(head.grown!(born), a, q0); v0.set(q0[0], q0[1], q0[2]).sub(seat); const h = v0.dot(out); return [Math.hypot(v0.dot(dorsal), v0.dot(ax)), h, Math.atan2(v0.dot(ax), v0.dot(dorsal))]; });
    const skin = (a: number, j: number) => { const x = (((root[16][2] > 0 ? a : -a) / TAU) % 1 + 1) % 1 * 64, i = Math.floor(x); return lerp(root[i][j], root[Math.min(i + 1, 64)][j], x - i); };
    parts.push(turned({
      base: seat, axis: out, dorsal, rows: 34, sides: 96, g, thick: r * 0.12,
      ring: (u, a, q) => {
        const inside = u > 0.5, t = inside ? 2 - 2 * u : 2 * u, arm = 0.5 + 0.5 * Math.cos(count * (a - TAU / 16));
        // Its edge waves a little of its own accord between one arm and the next.
        const reach = long * (0.42 + 0.2 * arm + 0.025 * t * t * (Math.sin(3 * a + TAU * U(5)) + Math.sin(17 * a + TAU * U(6))));
        const k = ease(0, 0.42, t), sunk = inside ? 0.86 : 0.965;
        q[0] = lerp(skin(a, 0) * sunk, r * (0.5 + reach * 0.75 * t ** 0.8 - (inside ? 0.035 : 0)), k); q[1] = lerp(skin(a, 1) + r * 0.6 * t, r * (reach * t + (inside ? 0.03 : 0)), k);
      },
      paint: (u, a, at2, q) => {
        const t = u > 0.5 ? 2 - 2 * u : 2 * u, arm = 0.5 + 0.5 * Math.cos(count * (a - TAU / 16));
        q.thin = 0.45 + 0.5 * t * (1 - arm * 0.5); q.mark = lerp(0.6 * ease(-0.2, 0.9, Math.cos(a)), 0.7 * (1 - t) + 0.3 * arm, ease(0.1, 0.45, t)); q.tip = 0.5 * ease(0.85, 1, t); q.pale = lerp(0.6 * ease(0.2, 0.95, -Math.cos(a)), u > 0.5 ? 0.3 : 0, ease(0.1, 0.45, t));
        const m2 = r * 0.1 * t * t; q.fx = at2.nx * m2; q.fy = at2.ny * m2; q.fz = at2.nz * m2; q.phase = a * 2 - t * 2;
      },
    }));
  }
  for (let i = first; i < parts.length; i++) anchored(parts[i], (s) => lerp(FIXED, 1, ease(0.1, 1.9, ((s.cx - m.at.x) * out.x + (s.cy - m.at.y) * out.y + (s.cz - m.at.z) * out.z) / r)));
}
