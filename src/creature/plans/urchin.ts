import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import type { ElementKind } from '../elements';
import { Body, type Lobe, type SurfaceSample, lobesPart, smooth } from '../parts';
import { V, budDirs, choose, jitterDir } from './shared';
import type { Plan, Zone } from './types';

// ---------------------------------------------------------------------------------------
// Urchin: one to four blended bulbs, each with a pole: a pale eye, a ring of the longest
// spines, flanks of medium ones, a few big emergent knobs.

export function urchin(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  const nb = 1 + Math.floor(P.count * 3.999);
  const r0 = nb === 1 ? 1.15 + 0.25 * P.size : 0.95 + 0.2 * P.size;
  const lobes: Lobe[] = [{ c: V(0, 0, 0), r: r0, pole: jitterDir(V(0.2, 0.7, 0.6).normalize(), 0.4, unitAt(pk, 7, 0), unitAt(pk, 7, 1)) }];
  budDirs(nb - 1, pk, 200, null, 0.2).forEach((d, b) => {
    const r = r0 * (0.62 + 0.25 * unitAt(pk, 8 + b, 0));
    lobes.push({ c: d.clone().multiplyScalar((r0 + r) * 0.72), r, pole: jitterDir(d, 0.3, unitAt(pk, 8 + b, 1), unitAt(pk, 8 + b, 2)) });
  });
  const bulbs = lobesPart({ role: 'bulbs', centre: V(0, 0, 0), lobes, lumps: 0.03, lumpSeed: pk & 1023, free: () => 1 });
  bulbs.selfRoom = true;
  let top = 0, bottom = 0;
  for (const l of lobes) { top = Math.max(top, l.c.y + l.r); bottom = Math.min(bottom, l.c.y - l.r); }
  const body = new Body([bulbs], { origin: V(0, top, 0), dir: V(0, -1, 0), length: top - bottom });
  const used: ElementKind[] = [];
  const spine = choose(['spine', 'spine', 'rod', 'finger', 'spine', 'bristle'], o.first, used);
  const eye = choose(['bead', 'cup', 'knob', 'straw', 'drum'], o.second, used);
  const emergent = choose(['knob', 'paddle', 'trumpet', 'knob'], o.third, used);
  const sp = unitAt(pk, 9, 0) * 10;
  const zones: Zone[] = [
    { kind: spine, slot: 0, sweep: 0 },
    { kind: spine, slot: 0, size: 1.45, sweep: 0 },
    { kind: eye, slot: 1, size: 0.6, spacing: 0.9, sweep: 0 },
    { kind: emergent, slot: 2, size: 1.5, spacing: 2.4, sweep: 0 },
  ];
  const zoneAt = (s: SurfaceSample, _u: number, _a: number, out: number[]) => {
    const l = lobes[s.k];
    const dx = s.px - l.c.x, dy = s.py - l.c.y, dz = s.pz - l.c.z, d = Math.hypot(dx, dy, dz) || 1;
    const crown = (dx * l.pole.x + dy * l.pole.y + dz * l.pole.z) / d + 0.08 * Math.sin(3.1 * s.px + 2.3 * s.pz + sp);
    const e = smooth(0.72, 0.92, crown), ring = smooth(0.3, 0.62, crown) * (1 - e);
    const n = Math.sin(7.1 * s.px + 3.3 * s.py + sp) * Math.sin(5.9 * s.pz - 2.2 * s.px + 1.3) * Math.sin(4.7 * s.py + 6.1 * s.pz);
    const em = smooth(0.45, 0.6, n) * (1 - e) * (1 - ring);
    out[2] = e; out[1] = ring; out[3] = em; out[0] = Math.max(0, 1 - e - ring - em);
  };
  return { kind: 'urchin', mode: 'drift', body, zones, zoneAt, rings: [], frills: [], budget: 1900 + 1400 * o.density, room: true };
}
