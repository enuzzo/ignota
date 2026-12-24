import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Mesh, Vector3 } from 'three/webgpu';
import { unitAt } from '../genome/hash';
import { skinPart, tissueMesh } from './anatomy';
import type { Creature } from './creature';
import type { Hold } from './holdfast';
import { Body, newPaint, newSample, type Part } from './parts';
import { born, clamp01, ease, lerp, thicket, type Stem } from './plans/kit';

/**
 * How an animal that grew without a rock under it holds on to the one it gets (creature/holdfast.ts). A stem
 * widens into a lobed sheet that follows the stone, a bush also sends out rootlets that end in its cracks; an
 * urchin stands on tube feet born from its test (plans/kit.ts), each ending in a sucker on the rock. It is made of the animal's own tissue, beside it: no body, and
 * so no seed, changes. Loaded with the rock.
 */
const TAU = Math.PI * 2;
/** Tube feet drawn in one go. */
const FEW = 9;

/** Pieces of tissue as one mesh. */
function joined(pieces: BufferGeometry[]): BufferGeometry {
  const read = pieces.map((g) => ({ g, data: (g.getAttribute('position') as InterleavedBufferAttribute).data, index: g.index!.array }));
  const { stride } = read[0].data, all = new Float32Array(read.reduce((n, r) => n + r.data.array.length, 0)), index = new Uint32Array(read.reduce((n, r) => n + r.index.length, 0));
  let v = 0, w = 0;
  for (const { data, index: from } of read) {
    all.set(data.array as Float32Array, v * stride);
    for (let i = 0; i < from.length; i++) index[w++] = from[i] + v;
    v += data.array.length / stride;
  }
  const out = new BufferGeometry(), buffer = new InterleavedBuffer(all, stride);
  for (const [name, a] of Object.entries(read[0].g.attributes)) out.setAttribute(name, new InterleavedBufferAttribute(buffer, a.itemSize, (a as InterleavedBufferAttribute).offset));
  out.setIndex(new BufferAttribute(index, 1));
  return out;
}

/** One piece of the foot is drawn between two pauses: the animal is on the screen meanwhile and must not stop. */
const breathe = () => new Promise<void>((go) => setTimeout(go, 0));

export async function grip(hold: Hold, creature: Creature, ground: (u: number, v: number) => number): Promise<Mesh | null> {
  const parts = creature.parts ?? [], family = creature.family ?? '', { order } = hold, back = hold.pose.clone().invert(), key = order.key;
  const out: (() => Part)[] = [], U = (i: number, j = 0) => unitAt(key, 0x4019 + i, j);
  const X = new Vector3().fromArray(order.x), Y = new Vector3().fromArray(order.y), Z = new Vector3().fromArray(order.z);
  /** From the plane of the rock to the animal's own space, and back. */
  const into = (u: number, h: number, v: number, p = new Vector3()) => p.copy(hold.at).addScaledVector(X, u).addScaledVector(Y, h).addScaledVector(Z, v).applyQuaternion(back).sub(creature.space.position);
  const w = new Vector3(), over = (p: Vector3) => { w.copy(p).add(creature.space.position).applyQuaternion(hold.pose).sub(hold.at); return { u: w.dot(X), h: w.dot(Y), v: w.dot(Z) }; };
  const { n, half, stone } = order;
  /** The rock and the stone in it, whichever is higher. */
  const top = (u: number, v: number) => {
    const x = ((u + half) / (2 * half)) * n - 0.5, y = ((v + half) / (2 * half)) * n - 0.5, i = Math.floor(x), j = Math.floor(y);
    let sum = 0, all = 0;
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const c = i + a, d = j + b;
      if (c < 0 || d < 0 || c >= n || d >= n || Number.isNaN(stone[d * n + c])) continue;
      const k = (a ? x - i : 1 - x + i) * (b ? y - j : 1 - y + j);
      sum += k * stone[d * n + c]; all += k;
    }
    return all > 0.3 ? Math.max(sum / all, ground(u, v)) : ground(u, v);
  };
  const s = newSample();
  if (family.startsWith('urchin') && !/dollar|heart/.test(family)) {
    const test = parts[0], girth = order.foot / 0.75, feet: Stem[] = [];
    for (let band = 0; band < 5; band++) for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
      const id = band * 32 + i * 2 + (side > 0 ? 1 : 0);
      const u0 = lerp(0.1, 0.46, (i + 0.5 * U(1, id)) / 9), a0 = ((band + 0.075 * side) / 5) * TAU;
      test.sample(u0, a0, s);
      const p = new Vector3(s.px, s.py, s.pz), a = over(p), r = Math.hypot(a.u, a.v) || 1, far = 0.12 + 0.5 * U(2, id) * (i / 9 + 0.3), u = a.u * (1 + (far * girth) / r) + (U(3, id) - 0.5) * 0.3 * girth, v = a.v * (1 + (far * girth) / r) + (U(4, id) - 0.5) * 0.3 * girth, h = top(u, v), long = Math.hypot(u - a.u, h - a.h, v - a.v);
      // One that clings flat has them under its skirt: none is seen reaching out into the water.
      if (long > (family === 'urchin shingle' ? 0.3 : 1.15) * girth || long < 0.06 * girth || h > a.h) continue;
      const to = into(u, h + 0.004 * order.s, v);
      feet.push(born({ host: test, u: u0, a: a0 }, 0.017 * girth * (0.8 + 0.4 * U(5, id)), (o, m) => [o.clone().lerp(to, 0.45).addScaledVector(m, 0.28 * long), to], { phase: id }));
    }
    for (let at = 0; at < feet.length; at += FEW) { const few = feet.slice(at, at + FEW); out.push(() => thicket(few, {
      rows: 8, sides: 6, tip: 0.15, foot: { rings: 2 }, spread: (q) => (q > 0.85 ? q + 0.5 * (1 - q) * ease(0.85, 0.95, q) : q),
      r: (q) => (0.85 - 0.35 * ease(0, 0.4, q)) + 1.5 * ease(0.9, 0.985, q), form: (q) => 1 + 0.08 * Math.sin(q * 70),
      paint: (q, _a, k, p) => { p.thin = 0.75; p.pale = 0.35 + 0.4 * ease(0.88, 0.96, q); p.tip = 0.25 * (1 - q); const m = 0.018 * girth * Math.sin(Math.PI * q); p.fx = m; p.fz = 0.6 * m; p.phase = (at + k) * 1.7; },
    })); }
  } else if (/^(frond (fan|plume|wire|soft)|knot serpent)$/.test(family)) {
    const look = newPaint(), bush = family === 'frond plume' || family === 'frond wire', threads = family === 'frond plume' ? 9 : 5;
    const roots: Stem[] = [], plates: (() => Part)[] = [];
    let k = 0;
    for (const stem of parts) {
      if (stem.lodger || stem.rows < 20 || k > 9) continue;
      stem.sample(0.03, 0, s); Object.assign(look, newPaint()); stem.paint?.(0.04, 0.6, s, look);
      if (look.grow < -0.5) continue;
      const at = over(new Vector3(s.cx, s.cy, s.cz)), r = s.r;
      if (Math.hypot(at.u, at.v) > 0.45 || at.h > top(at.u, at.v) + 0.22 * order.s || r < 0.012) continue;
      const id = 64 * k++, thick = Math.max(r, 0.03 * order.s), wide = thick + (bush ? Math.min(thick * (family === 'frond plume' ? 0.8 : 1.7), 0.17 * order.s) : Math.min(Math.max(thick * 2.4, 0.2 * order.s), 0.42 * order.s)), lobes = (bush ? 3 : 5) + Math.floor(4 * U(10, id)), turn = U(11, id) * TAU;
      // Round lobes of unequal length with narrow bays between, as a sheet of living crust grows.
      const edge = (a: number) => wide * (0.78 + 0.26 * Math.sin(2 * a + turn) + 0.34 * Math.abs(Math.sin(0.5 * lobes * a + turn + 0.5 * Math.sin(a - turn))) ** 0.7);
      // Where the stem comes out of the sheet, and its flesh there: the one passes into the other.
      let join = 0.03;
      const rise = 2.6 * thick, there = { u: at.u, v: at.v };
      if (!bush) while (join < 0.4) { stem.sample(join, 0, s); const q = over(new Vector3(s.cx, s.cy, s.cz)); there.u = q.u; there.v = q.v; if (q.h > top(at.u, at.v) + rise * 0.8) break; join += 0.01; }
      const neck = bush ? r : s.r; Object.assign(look, newPaint()); stem.paint?.(join, 0.6, s, look);
      const tone = { ...look };
      // It lies over the grain of the stone, and does not repeat it.
      const lie = (u: number, v: number) => { const e = 0.07 * order.s; return 0.25 * (top(u + e, v) + top(u - e, v) + top(u, v + e) + top(u, v - e)); };
      // The sheet: a soft round margin, rising into the stem in one curve.
      plates.push(() => skinPart({
        rows: bush ? 14 : 24, sides: bush ? 36 : 72, free: 0, g: 1, balls: [], thick: () => thick * 0.4,
        core: (_u, _a, q) => into(at.u, top(at.u, at.v), at.v, w).toArray(q),
        at: (t, a, q) => { const d = bush ? lerp(edge(a), r * 0.8, t ** 0.8) : neck * 0.93 + (edge(a) - neck * 0.93) * (1 - t) ** 1.7, c = t ** 2.6, u = lerp(at.u, there.u, c) + Math.cos(a) * d, v = lerp(at.v, there.v, c) - Math.sin(a) * d; into(u, lerp(top(u, v), lie(u, v), ease(0.02, 0.2, t)) + thick * (-0.14 + 0.36 * Math.sqrt(clamp01(t / 0.16)) * (1 - 0.25 * ease(0.16, 0.6, t)) + (bush ? 2.2 * t ** 3.2 : 2.6 * t ** 2.6)), v, w).toArray(q); },
        paint: (t, a, _s, p) => { Object.assign(p, tone); p.pale = lerp(Math.min(tone.pale + 0.25, 1), tone.pale, ease(0, 0.4, t)); p.hollow = 0.3 * (1 - Math.abs(Math.sin(0.5 * lobes * a + turn + 0.5 * Math.sin(a - turn)))) * (1 - t); },
      }));
      if (bush) for (let i = 0; i < threads; i++) {
        const j = id + i, a0 = ((i + 0.6 * U(12, j)) / threads) * TAU, long = wide * (0.8 + 1.5 * U(13, j)) + 0.08 * order.s, bend = (U(14, j) - 0.5) * 1.6, wag = U(15, j) * TAU, own = 0.34 * thick * (0.7 + 0.6 * U(16, j));
        const line = (q: number, p: Vector3) => { const d = r * 0.5 + long * q, a = a0 + bend * q + 0.22 * Math.sin(q * 6 + wag), u = at.u + Math.cos(a) * d, v = at.v + Math.sin(a) * d; return into(u, top(u, v) + own * (0.5 - 2.2 * ease(0.7, 1, q)) + thick * 0.7 * (1 - ease(0, 0.3, q)), v, p); };
        const ahead = new Vector3();
        roots.push({ from: line(0, new Vector3()), to: line(1, new Vector3()), r: own, phase: j, path: (q, p, t) => { line(q, p); t.subVectors(line(Math.min(q + 0.04, 1.04), ahead), p).normalize(); } });
      }
      if (!bush) break;
    }
    if (plates.length) {
      out.push(...plates);
      const { mark, deep, pale, shell } = look;
      for (let at = 0; at < roots.length; at += FEW) out.push(() => thicket(roots.slice(at, at + FEW), { rows: 12, sides: 7, r: (q) => 1.25 - 0.85 * q, form: (q, a) => 1 + 0.1 * Math.sin(q * 25 + a), paint: (q, _a, _k, p) => { p.mark = mark; p.deep = deep; p.shell = shell; p.pale = clamp01(pale + 0.25 * q); p.hollow = 0.4 * ease(0.6, 1, q); } }));
    }
  }
  if (!out.length) return null;
  const pieces: BufferGeometry[] = [];
  for (const make of out) {
    await breathe();
    const part = make(), site = part.site!;
    part.site = (u, a, q) => { site(u, a, q); q.f = 0; q.g = 1; };
    part.ownG = true;
    pieces.push(tissueMesh(new Body([part], { origin: new Vector3(), dir: new Vector3(0, 1, 0), length: 1 })));
  }
  const geometry = joined(pieces);
  geometry.setAttribute('shade', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(0.8), 1));
  const mesh = new Mesh(geometry, (creature.space.children[0] as Mesh).material);
  mesh.name = 'grip';
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
