import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { sweep } from '../anatomy';
import { Body, type Part } from '../parts';
import { BARE, bare, bump, curve, dyed, ease, eye, lerp, limb, turned, turnTo, type Dye } from './kit';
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
    const ph = (x * grown * ribs + bend) * TAU, one = Math.max(0, Math.cos(ph)), two = Math.max(0, Math.cos(ph * 2 - 0.4));
    const split = ribs2 * ease(1.7, 2.2, v);
    return lerp(one ** 1.6, two ** 1.6 * 0.8, split) * ease(0.35, 1, v);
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
      k += collar * Math.max(0, Math.cos(x * grown * TAU * 2.2)) ** 30 * (1 - inside);
      k *= 1 + flare * bump(x, 0.012) * (0.5 + 0.5 * Math.cos(a - Math.PI)) - 0.1 * inside + 0.05 * Math.sin(Math.PI * inside);
      k *= Math.sqrt(1 - Math.min(Math.max(0, (x - 0.985) / 0.015), 1) ** 2);
      w[0] = r * round1[0] * p(c) * k - r * keel * bump(v, 0.3) * (1 - inside * 0.6);
      w[1] = r * round1[1] * p(s) * k * (1 - (keel > 0 ? 0.25 * bump(v, 0.7) : 0));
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
  const parts: Part[] = [shell], rings: Ring[] = [];

  // Tubercles and spines stand on the ribs of the last whorls (Kosmoceras, Douvilleiceras).
  if (spines > 0) {
    const last = Math.min(grown, form === 'hook' ? 2.4 : 1.5), rows = form === 'spiny' ? [1.55, 2.55] : [2.3];
    for (let j = 1; j < ribs * last; j++) {
      const x = j / ribs / grown;
      if (form === 'hook' && j % 2) continue;
      for (const v of rows) for (const side of [-1, 1]) {
        const f = shell.frame(x), r = rAt(x), q = [0, 0, 0], a = side * v;
        const bendV = 0.35 * Math.sin(v * 1.3) + 0.05 * v * v, x2 = x - bendV / (ribs * grown);
        if (x2 < 0.004) continue;
        shell.at!(LIP + x2 * (1 - LIP), a, q);
        const out = f.dorsal.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.side, Math.sin(a) * 1.1).normalize();
        const len = r * spines * (v > 2 ? 1.1 : 0.65) * (0.8 + 0.4 * U(40 + j, v > 2 ? 1 : 0));
        const base = V(q[0], q[1], q[2]).addScaledVector(out, -r * 0.05);
        const tip = base.clone().addScaledVector(out, len).addScaledVector(f.tangent, len * 0.35);
        parts.push(limb({
          points: [base, base.clone().lerp(tip, 0.5).addScaledVector(out, len * 0.08), tip], rows: 9, sides: 8, close: 'end', g: 0.04, free: 0.15,
          r: (u) => r * lerp(0.15, 0.022, Math.sqrt(u)) * (1 + 0.6 * bump(u, 0.12)),
          paint: (u, _a, _s, p) => { p.shell = 1; p.pale = 0.7 * ease(0.2, 0.9, u); p.mark = 0.4 * (1 - u); p.grow = 0.2 + u * 0.7; },
        }));
      }
    }
  }

  animal(genome, pk, parts, rings, {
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

interface Mouth { high: number; at: Vector3; out: Vector3; dorsal: Vector3; r: number; wide: number; hand: number; form: Form }

/** The animal in the mouth of the shell: hood, eyes, funnel, and arms of one of three kinds. */
function animal(genome: Genome, pk: number, parts: Part[], rings: Ring[], m: Mouth) {
  const P = genome.plan, U = (i: number, j = 0) => unitAt(pk, 400 + i, j);
  const { out, dorsal, r } = m, side = new Vector3().crossVectors(out, dorsal).normalize();
  const at = (x: number, y: number, z: number) => m.at.clone().addScaledVector(out, x * r).addScaledVector(dorsal, y * r).addScaledVector(side, z * r * m.wide);
  const kind = m.form === 'nautilus' ? 0 : U(0) < 0.3 ? 0 : U(0) < 0.68 ? 1 : 2;
  const g = 0.3;
  // The head: fills the mouth and swells out of it, its skin gathered where it leaves the shell.
  const headL = 1.05 + 0.3 * U(1);
  parts.push(limb({
    points: curve([at(-0.6, 0, 0), at(0, 0.02, 0), at(headL * 0.55, -0.02, 0), at(headL, -0.08, 0)], 20), dorsal, oval: [0.93 * m.high, 0.93 * m.wide], rows: 46, sides: 40, g,
    r: (u) => r * (0.94 + 0.1 * Math.sin(u * 3) - 0.22 * ease(0.55, 1, u)),
    form: (u, a) => 1 + 0.035 * Math.sin(u * 60) * bump(u - 0.42, 0.14) + 0.03 * Math.cos(a * 9 + u * 8) * ease(0.45, 0.8, u),
    paint: (u, a, _s, p) => {
      const top = Math.cos(a);
      p.mark = 0.6 * ease(-0.2, 0.9, top) * ease(0.35, 0.6, u); p.pale = 0.6 * ease(0.2, 0.95, -top);
      p.deep = 0.7 * bump(u - 0.33, 0.06); p.hollow = 0.5 * bump(u - 0.36, 0.06) + 0.8 * ease(0.9, 1, u);
    },
  }));
  // Hood (Nautilus) or a crest of folds: a leathery shield over the head on the side of the coil.
  if (kind === 0) {
    parts.push(limb({
      points: curve([at(-0.15, 0.7, 0), at(0.35, 0.95, 0), at(0.95, 0.75, 0), at(1.45, 0.3, 0)], 20), dorsal, oval: [0.3, 1.05 * m.wide], rows: 34, sides: 28, g,
      r: (u) => r * (0.9 - 0.42 * ease(0.35, 1, u)),
      form: (u, a) => 1 + 0.05 * Math.sin(u * 34 + Math.sin(a * 5)) * Math.max(0, Math.cos(a)),
      paint: (u, a, _s, p) => { p.mark = 0.75; p.deep = 0.35 * ease(0.3, 1, Math.abs(Math.sin(u * 9 + 2 * Math.sin(a * 2)))); p.pale = 0.55 * ease(0.55, 0.95, Math.abs(Math.sin(a * 3 + u * 11)) * ease(0, 0.4, Math.cos(a))); },
    }));
  }
  const er = r * (0.2 + 0.09 * U(2)), ez = kind === 0 ? 0.74 : 0.7;
  for (const z of [-1, 1]) {
    const look = side.clone().multiplyScalar(z).addScaledVector(out, 0.35).addScaledVector(dorsal, 0.15).normalize();
    parts.push(eye(rings, parts.length, at(headL * 0.52, 0.12, z * ez * 1.05), look, er, { g, stalk: 0.7, paint: (u, _a, _s, p) => { p.pale = 0.4 * (1 - u); p.mark = 0.35; } }));
  }
  // The funnel it swims with, under the arms.
  parts.push(limb({
    points: curve([at(0.3, -0.55, 0), at(0.8, -0.82, 0.05), at(1.3, -0.85, 0.12)], 14), dorsal, rows: 26, sides: 20, close: 'start', g, spread: 'even',
    r: (u) => r * (u < 0.86 ? lerp(0.36, 0.2, u) : lerp(0.2, 0.13, (u - 0.86) / 0.14)) * 1,
    paint: (u, _a, _s, p) => { p.pale = 0.5; p.mark = 0.5 * ease(0.6, 0.85, u); p.hollow = ease(0.88, 1, u) * 0.9; p.thin = 0.3; },
  }));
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
    parts.push(limb({
      points: curve(p, 30), dorsal: outN, rows: kind === 0 ? 30 : 44, sides: kind === 0 ? 8 : 12, g: (u) => g + 0.4 * u, k: i,
      r: (u) => w * (kind === 0 ? 1 - 0.55 * u + 0.5 * bump(u - 0.12, 0.09) : lerp(1.15, 0.12, u ** 0.8) + 0.5 * bump(u, 0.12)),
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
    }));
  }
  if (kind === 2) {
    // The web between the arms (Vampyroteuthis): a thin bell with scalloped edge.
    const seat = at(headL * 0.62, 0, 0);
    parts.push(turned({
      base: seat, axis: out, dorsal, rows: 40, sides: 64, g, thick: r * 0.12,
      ring: (u, a, q) => {
        const inside = u > 0.5, t = inside ? 2 - 2 * u : 2 * u, arm = 0.5 + 0.5 * Math.cos(count * (a - TAU / 16));
        const reach = long * (0.42 + 0.2 * arm);
        q[0] = r * (0.5 + reach * 0.75 * t ** 0.8 - (inside ? 0.035 : 0)); q[1] = r * (reach * t + (inside ? 0.03 : 0));
      },
      paint: (u, a, at2, q) => {
        const t = u > 0.5 ? 2 - 2 * u : 2 * u, arm = 0.5 + 0.5 * Math.cos(count * (a - TAU / 16));
        q.thin = 0.45 + 0.5 * t * (1 - arm * 0.5); q.mark = 0.7 * (1 - t) + 0.3 * arm; q.tip = 0.5 * ease(0.85, 1, t); q.pale = u > 0.5 ? 0.3 : 0;
        const m2 = r * 0.1 * t * t; q.fx = at2.nx * m2; q.fy = at2.ny * m2; q.fz = at2.nz * m2; q.phase = a * 2 - t * 2;
      },
    }));
  }
}
