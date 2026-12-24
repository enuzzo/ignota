import { Box3, BufferAttribute, BufferGeometry, Color, InterleavedBuffer, InterleavedBufferAttribute, Sphere, Vector3 } from 'three/webgpu';
import { creatureKey } from '../../creature/coat';
import { skyPast, tissueMesh } from '../../creature/anatomy';
import { buildPalette } from '../../creature/palette';
import { Body, type Part } from '../../creature/parts';
import { buildPlan, type Plan } from '../../creature/plans';
import { ANEMONES } from '../../creature/plans/anemones';
import { BASKETS } from '../../creature/plans/baskets';
import { alone, type Grow } from '../../creature/plans/reef';
import { SERPULIDS } from '../../creature/plans/tubeworms';
import { TRUMPETS } from '../../creature/plans/vases';
import { finish, type Finished } from './finish';
import { abyssal, fromSeed, type Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';

/**
 * A specimen of the studio made ready for a tank. The anatomy is the studio's own, from the
 * same seed. The tank wants many animals in one frame, so the pigment and the shade are worked
 * out once here and stored on the vertices, and the same vertices serve three meshes: coarser
 * ones skip rows and columns of the grid instead of being built again.
 */
export interface Cast {
  genome: Genome;
  plan: Plan;
  /** Near, tank and far meshes. They share every vertex buffer. */
  levels: BufferGeometry[];
  /** Longest side at rest, creature units, without the stone it stood on. */
  size: number;
  /** Middle at rest. A rooted animal is held by its foot instead (x, lowest y, z). */
  pivot: Vector3;
  height: number;
  clear: number;
  accent: Color;
  triangles: number[];
}

/** Share of the rows and of the columns that each level keeps. */
const detail = [[0.8, 0.85], [0.42, 0.5], [0.22, 0.32]] as const;
const FLOATS = 26;

/** Rows a level keeps. A part may be many stems in one grid: each run between two points keeps its ends. */
function rowsKept(points: boolean[], share: number, least: number): number[] {
  const kept: number[] = [];
  for (let start = 0; start < points.length; ) {
    let end = start + 1;
    while (end < points.length && !(points[end] && points[end - 1] && end - 1 > start)) end++;
    const last = end - 1, n = Math.min(last - start, Math.max(points[start] && points[last] ? 3 : 2, Math.round((last - start) * share), last - start >= 40 ? least : 0));
    // The rings beside a closed end round it off: keep them, and spread the others between.
    for (let i = 0; i <= n; i++) kept.push(start + Math.round((i / Math.max(n, 1)) * (last - start)));
    start = end;
  }
  return [...new Set(kept)];
}

function indices(body: Body, data: Float32Array, rows: number, sides: number, level: number): Uint32Array {
  const out: number[] = [];
  let base = 0;
  for (const part of body.parts) {
    const R = part.rows, S = part.sides, row = S + 1;
    // Hairs are for the lens: from the width of a tank they are less than a pixel.
    if (part.sliver) { if (level === 0) for (let i = 0, a = base; i <= R; i++, a += row) out.push(a, a + 1, a + 2, a, a + 2, a + 1); }
    else if (data[base * FLOATS + 25] > -0.5) {
      const point: boolean[] = [];
      for (let i = 0; i <= R; i++) {
        const a = (base + i * row) * FLOATS, b = (base + i * row + (S >> 1)) * FLOATS;
        point.push(Math.hypot(data[a] - data[b], data[a + 1] - data[b + 1], data[a + 2] - data[b + 2]) < 1e-5);
      }
      const { run, rings, corners } = part as Finished;
      const keep = run && rings ? Array.from({ length: (R + 1) / run }, (_, k) => rings[level].map((r) => k * run + r)).flat() : rowsKept(point, rows, [48, 34, 22][level]);
      const n = corners ? corners[level] : Math.min(S, Math.max(S > 6 ? 5 : 3, Math.round(S * sides), S >= 40 ? [48, 36, 24][level] : 0));
      const columns = Array.from({ length: n + 1 }, (_, j) => Math.round((j * S) / n));
      for (let i = 1; i < keep.length; i++) {
        const lower = base + keep[i - 1] * row, upper = base + keep[i] * row;
        const from = point[keep[i - 1]], to = point[keep[i]];
        if (from && to) continue;
        for (let j = 0; j < n; j++) {
          const a = lower + columns[j], b = lower + columns[j + 1], c = upper + columns[j], d = upper + columns[j + 1];
          if (!from) out.push(a, b, c);
          if (!to) out.push(b, d, c);
        }
      }
    }
    base += (R + 1) * row;
  }
  return new Uint32Array(out);
}

/** Families the studio shows as a colony on a stone, and the row their draws start from. */
const settled: Record<string, [Record<string, (g: Grow) => unknown>, number]> = {
  serpulid: [SERPULIDS, 1200], basket: [BASKETS, 900], trumpet: [TRUMPETS, 2000], anemone: [ANEMONES, 2200],
};
/**
 * The tank has rock of its own: here the same species grows as one animal, foot on the ground.
 * It is the eldest of the studio's colony: same key, same rows (`buildPlan` and `colony`).
 */
function single(genome: Genome, key: number, plan: Plan): Plan {
  const [family, form] = (plan.family ?? '').split(' '), found = settled[family];
  if (!found || plan.mode !== 'rooted') return plan;
  const parts: Part[] = [], pk = (key ^ 0x9e3779b9) >>> 0;
  found[0][form](alone(genome.plan, (i, j = 0) => unitAt(pk, found[1] + (i < 10 ? 110 : 130) + i, j), parts));
  return { ...plan, body: new Body(parts, { origin: new Vector3(0, 2.4, 0), dir: new Vector3(0, -1, 0), length: 2.6 }) };
}

export function cast(seed: number): Cast {
  const genome = fromSeed(seed), key = creatureKey(genome), plan = finish(single(genome, key, buildPlan(genome, key)));
  const palette = buildPalette(genome.palette, abyssal(genome) || plan.abyss === true, plan.livery === 'leopard');
  plan.tissue?.dye?.(palette);
  const mesh = tissueMesh(plan.body);
  const data = (mesh.getAttribute('position') as InterleavedBufferAttribute).data.array as Float32Array;
  mesh.dispose();
  const count = data.length / FLOATS;
  const near = detail.map(([r, s], level) => indices(plan.body, data, r, s, level));
  const used = new Uint8Array(count);
  for (const list of near) for (const i of list) used[i] = 1;

  const box = new Box3(), p = new Vector3();
  for (let i = 0; i < count; i++) if (used[i]) box.expandByPoint(p.fromArray(data, i * FLOATS));
  const extent = box.getSize(new Vector3()), size = Math.max(extent.x, extent.y, extent.z);
  const pivot = box.getCenter(new Vector3());
  if (plan.mode === 'rooted') pivot.set(0, box.min.y, 0);

  // Pigments mix in the eye's own scale, as in the studio (tissue.ts).
  const eye = (c: Color) => [c.r ** 0.45, c.g ** 0.45, c.b ** 0.45];
  const skin = eye(palette.skin), inner = eye(palette.inner), mark = eye(palette.mark), pale = eye(palette.pale), tip = eye(palette.tip);
  const deep = eye(palette.mark.clone().multiplyScalar(0.28));
  const shape = new Float32Array(count * 12), facet = new Int8Array(count * 4), pigment = new Uint8Array(count * 4), matter = new Uint8Array(count * 4);
  const byte = (x: number) => Math.round(255 * Math.min(1, Math.max(0, x)));
  const { sin } = Math;
  let base = 0;
  plan.body.parts.forEach((part, k) => {
    const end = base + (part.rows + 1) * (part.sides + 1);
    const sky = data[base * FLOATS + 25] > -0.5 ? skyPast(plan.body, k, size * 0.16) : undefined;
    // On small flowers the shade changes slowly round a ring: every fourth place is asked.
    const row = part.sides + 1, every = part.rows > 1000 && part.sides > 12 ? 4 : 1;
    let shade = 1;
    for (let i = base; i < end; i++) {
      if (!used[i] || !sky) continue;
      const o = i * FLOATS, [x, y, z, nx, ny, nz] = data.subarray(o, o + 6);
      shape.set([x, y, z, data[o + 6], data[o + 7], data[o + 8], data[o + 21], data[o + 22], data[o + 23], data[o + 24], data[o + 9], data[o + 11]], i * 12);
      facet.set([nx * 127, ny * 127, nz * 127, 0], i * 4);
      const cloud = sin(x * 3.1 + 1.3 * sin(z * 2.3)) * sin(y * 2.7 + 1.1 * sin(x * 1.9)) * 0.5 + sin(x * 7 + z * 5.3) * sin(y * 6.1 - z * 3.7) * 0.25;
      const [markBy, deepBy, paleBy, tipBy, thin, shell, groove, glow] = data.subarray(o + 13, o + 21);
      const blood = Math.min(1, Math.max(0, cloud * 1.6 + 0.2)) * (1 - shell) * 0.24;
      for (let c = 0; c < 3; c++) {
        let v = skin[c] + (inner[c] - skin[c]) * blood;
        v += (mark[c] - v) * markBy;
        v += (deep[c] - v) * deepBy;
        v += (pale[c] - v) * paleBy;
        v += (tip[c] - v) * tipBy;
        v *= (1 + cloud * 0.1) * (1 - groove * 0.24);
        pigment[i * 4 + c] = byte(v);
      }
      if (every === 1 || (i - base) % row % every < 1 || !used[i - 1]) shade = sky(x, y, z, nx, ny, nz);
      pigment[i * 4 + 3] = byte(shade * (1 - groove * 0.5));
      // What the tank asks of the flesh: how thin, how hard, its own light, how dense its pigment is.
      matter.set([byte(thin), byte(shell), byte(Math.max(glow, tipBy * 0.8, paleBy * 0.22)), byte(Math.max(markBy, deepBy, paleBy) * 0.8)], i * 4);
    }
    base = end;
  });
  const buffer = new InterleavedBuffer(shape, 12);
  const shared: [string, InterleavedBufferAttribute | BufferAttribute][] = [
    ['position', new InterleavedBufferAttribute(buffer, 3, 0)], ['centre', new InterleavedBufferAttribute(buffer, 3, 3)],
    ['flex', new InterleavedBufferAttribute(buffer, 4, 6)], ['place', new InterleavedBufferAttribute(buffer, 2, 10)],
    ['facet', new BufferAttribute(facet, 4, true)], ['pigment', new BufferAttribute(pigment, 4, true)], ['matter', new BufferAttribute(matter, 4, true)],
  ];
  // Moving parts leave the box they rest in.
  const sphere = new Sphere(box.getCenter(new Vector3()), extent.length() * 0.62);
  const levels = near.map((list) => {
    const g = new BufferGeometry();
    for (const [name, a] of shared) g.setAttribute(name, a);
    g.setIndex(new BufferAttribute(list, 1));
    g.boundingSphere = sphere;
    g.boundingBox = box;
    return g;
  });
  return { genome, plan, levels, size, pivot, height: extent.y, clear: plan.tissue?.clear ?? 0, accent: palette.tip.clone(), triangles: near.map((l) => l.length / 3) };
}
