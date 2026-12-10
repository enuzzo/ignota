import { unitAt } from '../genome/hash';
import { newSample, type Body, type SurfaceSample } from './parts';

/**
 * Sowing the body: points spread evenly per unit of area (not per unit of u and angle, which
 * crowds the thin ends), no two closer than the local spacing, then nudged apart until the
 * holes left by chance close. Each point records how far its neighbours are, so an element
 * can be sized to just touch them.
 *
 * Deterministic by identity: candidate i draws its place from unitAt(key, i, ...), never from
 * a shared sequence. Acceptance still depends on the candidates before it, so the candidate
 * order (0, 1, 2...) and the rules below are part of what makes a creature: changing them
 * changes every coat, though no gene.
 */
export interface Site {
  /** The candidate this point came from: the stable identity for every later draw about it. */
  id: number;
  /** Part of the body it sits on, and its place on that part. */
  part: number;
  u: number;
  around: number;
  /** Surface point, normal, spine point, tangent (flat, see SurfaceSample). */
  at: SurfaceSample;
  /** Spacing asked for here. */
  spacing: number;
  /** Typical distance to the nearest neighbours (mean of the three closest). */
  gap: number;
  /** Distance to the closest neighbour. */
  nearest: number;
}

export interface ScatterOptions {
  /** Seed of the draws (one per creature and pass). */
  key: number;
  /** Spacing wanted at (u, around); 0 or less refuses the place (a mask). */
  spacing(u: number, around: number, at: SurfaceSample): number;
  /** The smallest spacing `spacing` returns: the cheap first test. */
  minSpacing: number;
  /** Stop after this many points. */
  maxCount: number;
  /** Candidates per point that would fill the body at minSpacing. */
  tries: number;
  /** Relaxation rounds (0 for none). */
  relax: number;
}

const U_CELLS = 96, A_CELLS = 48;
const TAU = Math.PI * 2;

/**
 * Cumulative area over a (u, around) grid of every part, parts one after the other, for
 * area-weighted draws over the whole body. `areas` holds each part's own area.
 */
export interface AreaTable { cumulative: Float64Array; total: number; areas: number[] }

const CELLS = U_CELLS * A_CELLS;

export function areaTable(body: Body): AreaTable {
  const parts = body.parts.length;
  const grid = new Float64Array((U_CELLS + 1) * (A_CELLS + 1) * 3);
  const s = newSample();
  const cumulative = new Float64Array(CELLS * parts);
  const areas: number[] = [];
  let total = 0;
  for (let p = 0; p < parts; p++) {
    for (let i = 0; i <= U_CELLS; i++) for (let j = 0; j <= A_CELLS; j++) {
      body.sample(p, i / U_CELLS, (j / A_CELLS) * TAU, s);
      grid.set([s.px, s.py, s.pz], (i * (A_CELLS + 1) + j) * 3);
    }
    const before = total;
    for (let i = 0; i < U_CELLS; i++) for (let j = 0; j < A_CELLS; j++) {
      const o = (i * (A_CELLS + 1) + j) * 3, ou = o + (A_CELLS + 1) * 3, oa = o + 3;
      const ux = grid[ou] - grid[o], uy = grid[ou + 1] - grid[o + 1], uz = grid[ou + 2] - grid[o + 2];
      const ax = grid[oa] - grid[o], ay = grid[oa + 1] - grid[o + 1], az = grid[oa + 2] - grid[o + 2];
      total += Math.hypot(uy * az - uz * ay, uz * ax - ux * az, ux * ay - uy * ax);
      cumulative[p * CELLS + i * A_CELLS + j] = total;
    }
    areas.push(total - before);
  }
  return { cumulative, total, areas };
}

/** An area-weighted place on the body for the unit draws (a, b, c): part, u, around. */
export function placeAt(table: AreaTable, a: number, b: number, c: number): [number, number, number] {
  const { cumulative, total } = table;
  const target = a * total;
  let lo = 0, hi = cumulative.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (cumulative[mid] < target) lo = mid + 1; else hi = mid; }
  const part = Math.floor(lo / CELLS), cell = lo % CELLS;
  return [part, (Math.floor(cell / A_CELLS) + b) / U_CELLS, (((cell % A_CELLS) + c) / A_CELLS) * TAU];
}

/**
 * A uniform 3D grid of linked lists over the creature's box: a head per cell, a next per
 * point. Far cheaper than a hash map in the scatter's inner loop.
 */
class PointGrid {
  readonly cell: number;
  private n: number;
  private origin: number;
  private head: Int32Array;
  next: Int32Array;
  xyz: Float64Array;
  count = 0;

  constructor(reach: number, cell: number, capacity: number) {
    let c = cell;
    while (((2 * reach) / c + 3) ** 3 > 6e6) c *= 1.26;
    this.cell = c;
    this.n = Math.floor((2 * reach) / c) + 3;
    this.origin = -reach - c;
    this.head = new Int32Array(this.n ** 3).fill(-1);
    this.next = new Int32Array(capacity);
    this.xyz = new Float64Array(capacity * 3);
  }

  private index(v: number) {
    return Math.min(Math.max(Math.floor((v - this.origin) / this.cell), 0), this.n - 1);
  }

  add(x: number, y: number, z: number): number {
    const i = this.count++;
    this.xyz[i * 3] = x; this.xyz[i * 3 + 1] = y; this.xyz[i * 3 + 2] = z;
    const c = (this.index(x) * this.n + this.index(y)) * this.n + this.index(z);
    this.next[i] = this.head[c];
    this.head[c] = i;
    return i;
  }

  /** Calls `visit(index, distance squared)` for points in the cells within `d` of (x, y, z); stops early if it returns true. */
  near(x: number, y: number, z: number, d: number, visit: (i: number, d2: number) => boolean | void): boolean {
    const r = Math.ceil(d / this.cell);
    const cx = this.index(x), cy = this.index(y), cz = this.index(z);
    const n = this.n, xyz = this.xyz;
    for (let a = Math.max(cx - r, 0); a <= Math.min(cx + r, n - 1); a++)
      for (let b = Math.max(cy - r, 0); b <= Math.min(cy + r, n - 1); b++)
        for (let c = Math.max(cz - r, 0); c <= Math.min(cz + r, n - 1); c++) {
          for (let i = this.head[(a * n + b) * n + c]; i >= 0; i = this.next[i]) {
            const dx = xyz[i * 3] - x, dy = xyz[i * 3 + 1] - y, dz = xyz[i * 3 + 2] - z;
            if (visit(i, dx * dx + dy * dy + dz * dz)) return true;
          }
        }
    return false;
  }

  /** True if a point lies closer than `d` (the hot test: no closure, early exit). */
  closer(x: number, y: number, z: number, d: number): boolean {
    const r = Math.ceil(d / this.cell), d2 = d * d;
    const cx = this.index(x), cy = this.index(y), cz = this.index(z);
    const n = this.n, xyz = this.xyz, head = this.head, next = this.next;
    const a1 = Math.min(cx + r, n - 1), b1 = Math.min(cy + r, n - 1), c1 = Math.min(cz + r, n - 1);
    for (let a = Math.max(cx - r, 0); a <= a1; a++)
      for (let b = Math.max(cy - r, 0); b <= b1; b++) {
        const row = (a * n + b) * n;
        for (let c = Math.max(cz - r, 0); c <= c1; c++) {
          for (let i = head[row + c]; i >= 0; i = next[i]) {
            const dx = xyz[i * 3] - x, dy = xyz[i * 3 + 1] - y, dz = xyz[i * 3 + 2] - z;
            if (dx * dx + dy * dy + dz * dz < d2) return true;
          }
        }
      }
    return false;
  }
}

export function scatter(body: Body, table: AreaTable, o: ScatterOptions): Site[] {
  const steps = scatterSteps(body, table, o);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** The scatter as a generator: it yields every few hundred candidates, so it can be spread over frames. */
export function* scatterSteps(body: Body, table: AreaTable, o: ScatterOptions): Generator<void, Site[], void> {
  const candidates = Math.min(Math.round((table.total / (o.minSpacing * o.minSpacing)) * o.tries), o.maxCount * 12, 90000);
  const grid = new PointGrid(body.reach * 1.05, o.minSpacing, Math.min(candidates, o.maxCount));
  const sites: Site[] = [];
  const probe = newSample();
  let window = 0;
  for (let i = 0; i < candidates && sites.length < o.maxCount; i++) {
    if ((i & 511) === 511) yield;
    // Saturated: fewer than one candidate in a hundred still lands. The relaxation evens out
    // the last few holes.
    if ((i & 1023) === 1023) {
      if (sites.length - window < 10) break;
      window = sites.length;
    }
    // Area-weighted cell, then a uniform place inside it.
    const [part, u, around] = placeAt(table, unitAt(o.key, i, 0), unitAt(o.key, i, 1), unitAt(o.key, i, 2));
    body.sample(part, u, around, probe);
    if (grid.closer(probe.px, probe.py, probe.pz, o.minSpacing)) continue;
    const s = o.spacing(u, around, probe);
    if (s <= 0) continue;
    if (s > o.minSpacing && grid.closer(probe.px, probe.py, probe.pz, s)) continue;
    grid.add(probe.px, probe.py, probe.pz);
    sites.push({ id: i, part, u, around, at: { ...probe }, spacing: s, gap: s, nearest: s });
  }
  measure(body, grid, sites, o.relax);
  return sites;
}

/**
 * Relaxation (all moves worked out, then applied, a few rounds), then the neighbour distances.
 * Neighbours are looked up once around the birth positions: points move by less than a cell.
 */
function measure(body: Body, grid: PointGrid, sites: Site[], rounds: number) {
  const n = sites.length;
  const neighbours: number[][] = sites.map((site, i) => {
    const list: number[] = [];
    const reach = site.spacing * 2.4;
    grid.near(site.at.px, site.at.py, site.at.pz, reach, (k, d2) => { if (k !== i && d2 < reach * reach) list.push(k); });
    return list;
  });
  const move = new Float64Array(n * 3);
  for (let round = 0; round < rounds; round++) {
    move.fill(0);
    for (let i = 0; i < n; i++) {
      const a = sites[i].at;
      let mx = 0, my = 0, mz = 0;
      for (const k of neighbours[i]) {
        const b = sites[k].at;
        const want = 0.75 * (sites[i].spacing + sites[k].spacing);
        const dx = a.px - b.px, dy = a.py - b.py, dz = a.pz - b.pz;
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        if (d < want) { const f = (0.22 * (want - d)) / d; mx += dx * f; my += dy * f; mz += dz * f; }
      }
      const along = mx * a.nx + my * a.ny + mz * a.nz;
      mx -= a.nx * along; my -= a.ny * along; mz -= a.nz * along;
      const len = Math.hypot(mx, my, mz), cap = 0.3 * sites[i].spacing;
      if (len > cap) { mx *= cap / len; my *= cap / len; mz *= cap / len; }
      move[i * 3] = mx; move[i * 3 + 1] = my; move[i * 3 + 2] = mz;
    }
    for (let i = 0; i < n; i++) {
      const site = sites[i], a = site.at;
      const mx = move[i * 3], my = move[i * 3 + 1], mz = move[i * 3 + 2];
      if (mx === 0 && my === 0 && mz === 0) continue;
      // Back to body coordinates: along the spine, and round it; then exactly onto the skin.
      site.u = Math.min(Math.max(site.u + (mx * a.tx + my * a.ty + mz * a.tz) / a.lu, 0.002), 0.998);
      site.around += (mx * a.ax + my * a.ay + mz * a.az) / Math.max(a.la, 1e-3);
      body.sample(site.part, site.u, site.around, a);
    }
  }
  const d: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = sites[i].at, cap = 2 * sites[i].spacing;
    d.length = 0;
    for (const k of neighbours[i]) {
      const b = sites[k].at;
      d.push(Math.hypot(a.px - b.px, a.py - b.py, a.pz - b.pz));
    }
    if (d.length === 0) continue;
    d.sort((x, y) => x - y);
    sites[i].nearest = Math.min(d[0], cap);
    if (d.length >= 3) sites[i].gap = Math.min((d[0] + d[1] + d[2]) / 3, cap);
    else sites[i].gap = Math.min(d[0], cap);
  }
}
