import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import type { ElementKind } from '../elements';
import type { FrillSpec } from '../frill';
import { Body, type Lobe, type SurfaceSample, basis, lobesPart, revolvePart, smooth } from '../parts';
import { TAU, V, budDirs, choose, ringLength, unitVec } from './shared';
import type { Plan, Ring, Zone } from './types';

// ---------------------------------------------------------------------------------------
// Trumpet with a frilled skirt: a cluster of buds, a ribbed neck flaring into a bell with a
// throat, a fringe round the rim, ruffled collars behind.

export function trumpet(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const A = V(-0.85, 0.35 + 0.4 * P.lean, 0.5).normalize();
  const core = 0.82 + 0.18 * P.size;
  const nb = 3 + Math.floor(P.count * 3.999);
  const lobes: Lobe[] = [{ c: V(0, 0, 0), r: core, pole: A.clone().negate() }];
  for (const d of budDirs(nb, pk, 100, A, 0.45)) {
    const r = core * (0.5 + 0.16 * unitAt(pk, lobes.length, 7));
    lobes.push({ c: d.clone().multiplyScalar(core * 0.62 + r * 0.42), r, pole: d });
  }
  const cluster = lobesPart({ role: 'cluster', centre: V(0, 0, 0), lobes, lumps: 0.03, lumpSeed: pk & 1023, free: () => 1, rows: 56, sides: 84 });
  cluster.selfRoom = true;

  const rNeck = core * 0.34, xNeck = core * (1.0 + 0.7 * P.tall), xRim = xNeck + core * (0.9 + 0.7 * P.tall);
  const rRim = core * (1.0 + 0.6 * P.flare), wall = 0.07 * core, x0 = 0.15 * core;
  const outer = (x: number) => (x < xNeck ? rNeck * (1 + 0.35 * (1 - x / xNeck) ** 2) : rNeck + (rRim - rNeck) * ((x - xNeck) / (xRim - xNeck)) ** 2.1);
  const prof: { x: number; r: number }[] = [{ x: x0, r: 0 }];
  for (let k = 0; k <= 64; k++) { const x = x0 + ((xRim - x0) * k) / 64; prof.push({ x, r: outer(x) }); }
  const iLip = prof.length;
  for (let k = 1; k <= 8; k++) { const t = (k / 8) * Math.PI; prof.push({ x: xRim + (wall / 2) * Math.sin(t), r: rRim - wall / 2 + (wall / 2) * Math.cos(t) }); }
  const iInner = prof.length;
  const xFloor = xNeck * 0.75;
  for (let k = 1; k <= 56; k++) { const x = xRim - ((xRim - xFloor) * k) / 56; prof.push({ x, r: Math.max(outer(x) - wall, 0.02) }); }
  const rF = prof[prof.length - 1].r, depth = Math.min(0.5 * rNeck, 0.3 * xFloor);
  for (let k = 1; k <= 8; k++) { const t = (k / 8) * (Math.PI / 2); prof.push({ x: xFloor - depth * Math.sin(t), r: rF * Math.cos(t) }); }
  const ribs = 30 + Math.round(14 * P.ribs), twist = 0.7 + 0.6 * unitAt(pk, 5, 0), rph = unitAt(pk, 5, 1) * TAU;
  let uLip = 1, uInner = 1;
  const neck = revolvePart({
    role: 'neck', origin: V(0, 0, 0), axis: A, profile: prof, rows: 170, sides: Math.max(96, ribs * 3),
    relief: (u, a, x) => {
      if (u < uLip) {
        const f = Math.min(Math.max((x - xNeck) / (xRim - xNeck), 0), 1);
        const ridge = (0.5 + 0.5 * Math.cos(ribs * a + (1.4 * twist * x) / core + 1.3 * Math.sin(2.3 * x + rph))) ** 1.6;
        return core * (0.055 - 0.04 * f) * smooth(0.3 * xNeck, 0.8 * xNeck, x) * (ridge - 0.5);
      }
      if (u > uInner) return 0.012 * core * Math.sin(36 * a + 1.6 * Math.sin(2 * a + rph) + (9 * x) / core);
      return 0;
    },
    thick: () => rNeck * 1.2, free: () => 1,
  });
  uLip = neck.uOf(iLip); uInner = neck.uOf(iInner);

  // Collars: rings round the cluster behind the neck, rooted just inside its skin.
  const frills: FrillSpec[] = [];
  const collars = P.skirt < 0.2 ? 0 : Math.min(3, 1 + Math.floor(P.skirt * 2.5));
  const [E1, E2] = basis(A);
  const at = [-0.42, -0.66, -0.2], widths = [0.75, 0.55, 0.42], leans = [0.35, 0.75, 0.15];
  let front = -Infinity;
  for (let c = 0; c < collars; c++) {
    const xc = at[c] * core, wdt = core * widths[c] * (0.8 + 0.4 * P.skirt), lean = leans[c];
    front = Math.max(front, xc);
    const centre = A.clone().multiplyScalar(xc);
    const points: Vector3[] = [], outs: Vector3[] = [], width: number[] = [];
    const n = 140;
    let mean = 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const D = E1.clone().multiplyScalar(Math.cos(a)).addScaledVector(E2, Math.sin(a));
      let lo = 0, hi = 2.5 * core;
      for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; const q = centre.clone().addScaledVector(D, m); if (cluster.sd(q.x, q.y, q.z) < 0) lo = m; else hi = m; }
      mean += lo / n;
      points.push(centre.clone().addScaledVector(D, lo * 0.9));
      outs.push(D.clone().multiplyScalar(Math.cos(lean)).addScaledVector(A, -Math.sin(lean)));
      width.push(wdt);
    }
    frills.push({
      points, out: outs, width, closed: true, folds: Math.max(5, Math.round((TAU * (mean + 0.5 * wdt)) / (wdt * 0.62))),
      swing: 0.3, phase: unitAt(pk, 6, c) * TAU, free: 1, centre, g: 0.75, thick: 0.05 * core,
    });
  }
  const body = new Body([cluster, neck], { origin: A.clone().multiplyScalar(xRim), dir: A.clone().negate(), length: xRim + core });

  const used: ElementKind[] = [];
  const heap = choose(['cup', 'cup', 'straw', 'trumpet', 'finger'], o.first, used);
  const back = choose(['knob', 'bead', 'spine', 'rod'], o.third, used);
  const rim = choose(['rod', 'finger', 'bristle', 'rod', 'knob'], o.second, used);
  const knobs = P.fringe > 0.3;
  const behind = front + 0.12 * core;
  const zones: Zone[] = [
    { kind: heap, slot: 0, size: 0.8, sweep: 0 },
    { kind: back, slot: 2, spacing: 1.5, size: 0.6, sweep: 0.5 },
    { kind: null, slot: 0, carpet: false },
    { kind: null, slot: 0 },
  ];
  const zoneAt = (s: SurfaceSample, u: number, _around: number, out: number[]) => {
    out.fill(0);
    if (s.part === 0) {
      const xa = s.px * A.x + s.py * A.y + s.pz * A.z;
      const h = collars > 0 ? smooth(behind - 0.06 * core, behind + 0.06 * core, xa) : 1;
      out[0] = h; out[3] = 1 - h;
      return;
    }
    if (u >= uLip) { out[2] = 1; return; }
    const [x] = neck.local(s.px, s.py, s.pz);
    const f = (x - xNeck) / (xRim - xNeck);
    const k = knobs ? smooth(0.6, 0.72, f) * (1 - smooth(0.92, 0.97, f)) : 0;
    out[1] = k; out[2] = 1 - k;
  };
  const rings: Ring[] = [];
  const rows = P.fringe > 0.55 ? 2 : 1;
  const wr = core * 0.045, slope = (2.1 * (rRim - rNeck)) / (xRim - xNeck);
  for (let r = 0; r < rows; r++) {
    const count = Math.floor((TAU * rRim) / (1.08 * wr));
    const out = 0.25 + 0.2 * r;
    rings.push({
      part: 1, u: neck.uOf(iLip + 2 + 2 * r), count, phase: (Math.PI / count) * r, kind: rim, slot: 1, width: wr * (1 - 0.1 * r),
      length: ringLength(rim, wr, core * (0.22 + 0.2 * P.reach) * (1 - 0.25 * r)), ragged: 0.2,
      axis: (s, o3) => {
        const [x, rho] = neck.local(s.px, s.py, s.pz);
        const cxp = A.x * x, cyp = A.y * x, czp = A.z * x;
        const dx = (s.px - cxp) / Math.max(rho, 1e-4), dy = (s.py - cyp) / Math.max(rho, 1e-4), dz = (s.pz - czp) / Math.max(rho, 1e-4);
        const k = slope * (1 - out) + 2.5 * out;
        o3[0] = A.x + dx * k; o3[1] = A.y + dy * k; o3[2] = A.z + dz * k; unitVec(o3);
      },
    });
  }
  return { kind: 'trumpet', mode: 'drift', body, zones, zoneAt, rings, frills, budget: 1300 + 900 * o.density, room: true };
}
