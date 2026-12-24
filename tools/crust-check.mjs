/**
 * Runs the joints of the armoured swimmers (isopods, trilobites, radiodonts) without a browser, with the
 * page's own code (behaviour.ts, crust.ts), and measures what must never be seen: a leg in a plate or in the
 * soft body, a leg in another leg, a lobe through the next lobe, a jump between two frames.
 *
 * With `shrimp` it walks the shrimps of the tanks (grazers/walk.ts) over uneven ground instead: a leg in
 * the shell, a foot that slides while it stands or leaves the ground, a leg stretched past its length.
 * With `barnacle` it rolls the cirri of the goose barnacles: one that goes through the shell beside the slit,
 * or into the shell of a neighbour, and one left outside when the animal is shut. Shares of the shell's height.
 *
 *   node tools/crust-check.mjs [isopod|radiodont|all|shrimp|barnacle] [--count=30] [--seconds=60] [--every=8] [--jobs=3] [--root=path] [--worst=8] [--seeds=1,2]
 *
 * Depths are shares of the body length, in percent. A leg is left out only inside its socket. With --root the
 * same measure is taken on another checkout; one from before the joints is posed with the sine it had.
 */
import { fork } from 'node:child_process';
import { existsSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2), what = args.find((a) => !a.startsWith('--')) ?? 'all';
const flag = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const root = resolve(flag('root', join(fileURLToPath(import.meta.url), '../..'))), count = Number(flag('count', 30)), jobs = Number(flag('jobs', 3)), seconds = Number(flag('seconds', 60)), every = Number(flag('every', 8));

process.on('disconnect', () => process.exit(1));
if (process.send) await work(Number(flag('job', 0)));
else {
  const rows = [], self = fileURLToPath(import.meta.url);
  await Promise.all(Array.from({ length: jobs }, (_v, job) => new Promise((done) => {
    const child = fork(self, [...args, `--job=${job}`]);
    child.on('message', (row) => rows.push(row)); child.on('exit', done);
  })));
  for (const family of [...new Set(rows.map((r) => r.family))].sort()) {
    const of = rows.filter((r) => r.family === family).slice(0, 1e9), keys = Object.keys(of[0].worst);
    console.log(`\n${family}: ${of.length} seeds, ${seconds} s each`);
    for (const k of keys) {
      const v = of.map((r) => r.worst[k]).sort((a, b) => b - a), over = v.filter((x) => x > 1).length;
      const deep = of.filter((r) => r.worst[k] > 0).sort((a, b) => b.worst[k] - a.worst[k]).slice(0, Number(flag('worst', 5)));
      console.log(`  ${k.padEnd(26)} worst ${v[0].toFixed(2)}  median ${v[v.length >> 1].toFixed(2)}  over 1: ${over}   ${deep.map((r) => `${r.seed}(${r.worst[k].toFixed(2)}${r.where[k] ? ` ${r.where[k]}` : ''})`).join(' ')}`);
    }
  }
}

async function work(job) {
  const { createServer } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')).href);
  globalThis.location ??= { search: '' };
  globalThis.fetch = () => new Promise(() => {});
  const vite = await createServer({ root, configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  const load = (p) => vite.ssrLoadModule(p);
  if (what === 'barnacle') { await barnacles(load, job); await vite.close(); process.exit(0); }
  if (what === 'shrimp') { for (let i = job; i < count; i += jobs) process.send(await shrimp(load, i)); await vite.close(); process.exit(0); }
  const [{ fromSeed }, { buildPlan }, { creatureKey }, { newPaint, newSample }, { Behaviour }, { sway }, { drawWaves }, creature, { category }] = await Promise.all(['/src/genome/genome.ts', '/src/creature/plans.ts', '/src/creature/coat.ts', '/src/creature/parts.ts', '/src/motion/behaviour.ts', '/src/motion/sway.ts', '/src/motion/field.ts', '/src/creature/creature.ts', '/src/genome/collection.ts'].map(load));
  const rigged = creature.animateJoints ? await load('/src/motion/rig.ts') : null;
  const want = what === 'all' ? ['isopod', 'radiodont'] : [what], left = Object.fromEntries(want.map((w) => [w, 0]));
  // Every job walks the same seeds and takes the ones that are its own.
  const only = flag('seeds')?.split(',').map(Number);
  for (let i = 0; i < (only?.length ?? 400000) && want.some((w) => left[w] < count); i++) {
    const seed = only ? only[i] : 1000003 + 17 * i, genome = fromSeed(seed);
    if (genome.habitat.kind !== 'aquatic' || category(genome) !== 'swimmer') continue;
    const key = creatureKey(genome), found = quick(genome, key);
    if (!found || !want.includes(found) || left[found] >= count) continue;
    if (left[found]++ % jobs !== job) continue;
    process.send(measure(seed, genome, key, found));
  }
  await vite.close();
  process.exit(0);

  function quick(genome, key) {
    try { const m = /^swimmer (isopod|radiodont)/.exec(buildPlan(genome, key).family ?? ''); return m?.[1]; } catch { return null; }
  }

  function measure(seed, genome, key, family) {
    const plan = buildPlan(genome, key), rig = plan.rig, parts = plan.body.parts, TAU = Math.PI * 2;
    // Before the joints the parts had no names: they are known by their order.
    if (!rig && family === 'isopod') { parts[0].tag = ['trunk', 0, 0]; let i = 1; while (parts[i].rows === 44 && parts[i].sides === 9) { parts[i].tag = ['leg', (i - 1) >> 1, (i - 1) % 2 ? 1 : -1]; i++; } for (; i < parts.length; i++) if (parts[i].sides === 56) parts[i].tag = ['plate', i, 0]; }
    if (!rig && family === 'radiodont') { let j = 0; parts.forEach((p) => { if (p.rows === 22 && p.sides === 18) { p.tag = ['lobe', j >> 1, j % 2 ? 1 : -1]; j++; } }); }
    const rate = plan.tissue.rate ?? 0.9, paint = newPaint(), blank = newPaint(), s = newSample(), q = [0, 0, 0], tie = [0, 0, 0];
    /** A point of a part at rest, with what moves it. */
    const point = (part, u, a) => {
      part.at(u, a, q); const o = { x: q[0], y: q[1], z: q[2] };
      if (rig) { part.joint(u, a, tie); [o.a, o.b, o.w] = tie; } else { part.sample(u, a, s); Object.assign(paint, blank); part.paint?.(u, a, s, paint); o.f = [paint.fx, paint.fy, paint.fz, paint.phase]; }
      return o;
    };
    const m = rigged?.rigRows, now = [0, 0, 0];
    let time = 0;
    const pose = (o, out) => {
      if (!rig) { const t = time * rate + o.f[3], k = Math.sin(t) * 0.85 + Math.sin(t * 0.53 + 1.7) * 0.25; out[0] = o.x + o.f[0] * k; out[1] = o.y + o.f[1] * k; out[2] = o.z + o.f[2] * k; return out; }
      for (let r = 0; r < 3; r++) { const A = m[o.a * 3 + r], B = m[o.b * 3 + r]; out[r] = (A.x * o.x + A.y * o.y + A.z * o.z + A.w) * (1 - o.w) + (B.x * o.x + B.y * o.y + B.z * o.z + B.w) * o.w; }
      return out;
    };
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const p of parts) for (let i = 0; i <= p.rows; i += 4) for (let j = 0; j < p.sides; j += 3) { p.at(p.rowU ? p.rowU(i, p.rows) : i / p.rows, (j / p.sides) * TAU, q); for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], q[k]); box[k + 3] = Math.max(box[k + 3], q[k]); } }
    const size = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2]);
    const worst = {}, where = {}, note = (k, v, at) => { if (!(k in worst)) { worst[k] = 0; where[k] = ''; } if (v > worst[k]) { worst[k] = v; where[k] = at; } };

    // Legs as rings: a middle, which is posed, and a radius. The rings inside the socket are left out.
    const rowU = (p, i) => (p.rowU ? p.rowU(i, p.rows) : i / p.rows);
    const legs = parts.filter((p) => p.tag?.[0] === 'leg').map((p) => {
      const rings = []; let far = 0, first = null, prev = null;
      for (let i = 0; i <= p.rows; i++) {
        const u = rowU(p, i), c = [0, 0, 0], ring = Array.from({ length: 8 }, (_v, j) => { p.at(u, (j / 8) * TAU, q); for (let k = 0; k < 3; k++) c[k] += q[k] / 8; return [...q]; });
        const r = ring.reduce((n, v) => n + Math.hypot(v[0] - c[0], v[1] - c[1], v[2] - c[2]) / 8, 0), o = point(p, u, 0);
        first ??= c; far = Math.hypot(c[0] - first[0], c[1] - first[1], c[2] - first[2]);
        // The coxa of a jointed leg is part of the body: nine rings.
        if (rig ? i < 13 : far < 0.1) { prev = c; continue; }
        if (rings.length && Math.hypot(c[0] - prev[0], c[1] - prev[1], c[2] - prev[2]) < 0.01 && i < p.rows) { rings[rings.length - 1].r = Math.max(rings[rings.length - 1].r, r); continue; }
        prev = c; rings.push({ ...o, x: c[0], y: c[1], z: c[2], r, at: [0, 0, 0], old: null });
      }
      return { row: p.tag[1], z: p.tag[2], rings };
    });
    // Plates and trunk as clouds of points, kept in the frame of the bone that carries them.
    const clouds = [], cell = 0.07;
    const hash = (x, y, z) => (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512;
    for (const p of parts) {
      if (!['plate', 'trunk'].includes(p.tag?.[0]) || !legs.length) continue;
      const R = p.rows, S = p.sides * 2, of = new Map();
      for (let i = 0; i <= R; i++) for (let j = 0; j < S; j++) {
        const o = point(p, rowU(p, i), (j / S) * TAU), b = rig ? (o.w > 0.5 ? o.b : o.a) : -1;
        if (!of.has(b)) of.set(b, new Map());
        const grid = of.get(b), h = hash(o.x, o.y, o.z); if (!grid.has(h)) grid.set(h, []); grid.get(h).push(o.x, o.y, o.z);
      }
      for (const [bone, grid] of of) clouds.push({ organ: p.tag[0], bone, grid });
    }
    const lobes = parts.filter((p) => p.tag?.[0] === 'lobe' || p.tag?.[0] === 'leaf').map((p) => {
      const swept = rig && p.tag[0] === 'lobe', name = swept || !rig ? 'lobe through lobe %' : 'swimmeret in the next %';
      // The middle surface of a lobe, seven places along and nine across.
      const A = 9, B = 9, grid = [];
      for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) {
        const u = 0.06 + (0.9 * i) / (A - 1), top = point(p, u, swept ? (j / (B - 1)) * Math.PI : -Math.PI / 2 + (j / (B - 1)) * Math.PI), under = [0, 0, 0];
        p.at(u, swept ? TAU - (j / (B - 1)) * Math.PI : 1.5 * Math.PI - (j / (B - 1)) * Math.PI, under);
        grid.push({ ...top, x: (top.x + under[0]) / 2, y: (top.y + under[1]) / 2, z: (top.z + under[2]) / 2, at: [0, 0, 0] });
      }
      return { row: p.tag[1], z: p.tag[2], grid, A, B, name };
    });
    const pairs = []; for (const a of lobes) for (const b of lobes) if (a.z === b.z && b.row === a.row + 1) pairs.push({ a, b, order: 0 });

    const waves = drawWaves(genome.move.field, size * 0.85);
    let state = seed; const random = () => ((state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
    const behaviour = new Behaviour(genome, waves, { mode: plan.mode, size, family: plan.family }, random);
    sway.bodyLength.value = size * 0.85;
    const drive = rig ? creature.animateJoints(rig, genome, [], [], { x: 0, y: 0, z: 0 }) : null;
    const tap = { x: 0, y: 0, z: 1, clone() { return this; } }, dt = 1 / 60;
    if (legs.length) { note('leg in plate %', 0); note('leg in soft body %', 0); note('leg in leg %', 0); }
    for (const l of lobes) note(l.name, 0);
    note('fastest point, lengths/s', 0); note('jump of speed, lengths/s', 0);
    const tips = [...legs.map((l) => l.rings[l.rings.length - 1]), ...lobes.map((l) => l.grid[l.grid.length - 5])].map((o) => ({ o, p: null, v: null }));
    for (let n = 0; n < seconds * 60; n++) {
      time += dt;
      if (n === 1200 || n === 2460) behaviour.touch(new (sway.tapPoint.value.constructor)(0, 0, tap.z = -tap.z));
      behaviour.update(dt, time, 1);
      drive?.(time, behaviour.turnRate, behaviour.sinceTouch);
      for (const t of tips) {
        pose(t.o, now);
        if (t.p) { const v = [now[0] - t.p[0], now[1] - t.p[1], now[2] - t.p[2]].map((x) => x / dt / size); note('fastest point, lengths/s', Math.hypot(...v), `t${time.toFixed(1)}`); if (t.v) note('jump of speed, lengths/s', Math.hypot(v[0] - t.v[0], v[1] - t.v[1], v[2] - t.v[2]), `t${time.toFixed(1)}`); t.v = v; t.p[0] = now[0]; t.p[1] = now[1]; t.p[2] = now[2]; }
        else t.p = [...now];
      }
      if (n % every) continue;
      for (const l of legs) for (const r of l.rings) pose(r, r.at);
      for (const l of lobes) for (const r of l.grid) pose(r, r.at);
      for (const l of legs) for (const c of clouds) {
        const M = c.bone < 0 ? null : [m[c.bone * 3], m[c.bone * 3 + 1], m[c.bone * 3 + 2]];
        for (let i = 0; i + 1 < l.rings.length; i++) {
          const A = l.rings[i], B = l.rings[i + 1], r = Math.max(A.r, B.r), a = M ? into(M, A.at) : A.at, b = M ? into(M, B.at) : B.at;
          const d = near(c.grid, a, b, r); if (d > 0) note(`leg in ${c.organ === 'plate' ? 'plate' : 'soft body'} %`, (100 * d) / size, `leg${l.row}${l.z > 0 ? '+' : '-'} t${time.toFixed(1)} ring${i}`);
        }
      }
      for (let i = 0; i < legs.length; i++) for (let k = i + 1; k < legs.length; k++) {
        const a = legs[i], b = legs[k]; if (a.z === b.z && Math.abs(a.row - b.row) > 2) continue;
        let deep = 0, at = '';
        for (let x = 0; x + 1 < a.rings.length; x += 1) for (let y = 0; y + 1 < b.rings.length; y += 1) {
          const A = a.rings[x], B = b.rings[y], dx = A.at[0] - B.at[0], dy = A.at[1] - B.at[1], dz = A.at[2] - B.at[2];
          if (dx * dx + dy * dy + dz * dz > 0.36) continue;
          const d = Math.max(A.r, a.rings[x + 1].r) + Math.max(B.r, b.rings[y + 1].r) - segments(A.at, a.rings[x + 1].at, B.at, b.rings[y + 1].at); if (d > deep) { deep = d; at = `ring${x}/${y} of ${a.rings.length}`; }
        }
        if (deep > 0) note('leg in leg %', (100 * deep) / size, `${a.row}${a.z > 0 ? '+' : '-'}/${b.row}${b.z > 0 ? '+' : '-'} t${time.toFixed(1)} ${at}`);
      }
      for (const p of pairs) {
        const found = crossing(p.a, p.b); if (!found.length) continue;
        if (!p.order) p.order = found.reduce((x, y) => x + y[0], 0) >= 0 ? 1 : -1;
        for (const [d, at] of found) if (d * p.order < 0) note(p.a.name, (100 * Math.abs(d)) / size, `${p.a.row}/${p.b.row} t${time.toFixed(1)} ${at}`);
      }
    }
    return { seed, family: family === 'isopod' ? (legs.length === 14 ? 'isopod' : 'trilobite') : family, worst, where };

    function into([a, b, c], p) { const x = p[0] - a.w, y = p[1] - b.w, z = p[2] - c.w; return [a.x * x + b.x * y + c.x * z, a.y * x + b.y * y + c.y * z, a.z * x + b.z * y + c.z * z]; }
    function near(grid, a, b, r) {
      let deep = 0; const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz || 1e-12, lo = [0, 1, 2].map((k) => Math.floor((Math.min(a[k], b[k]) - r) / cell)), hi = [0, 1, 2].map((k) => Math.floor((Math.max(a[k], b[k]) + r) / cell));
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        const v = grid.get((x + 512) * 1048576 + (y + 512) * 1024 + z + 512); if (!v) continue;
        for (let i = 0; i < v.length; i += 3) { const px = v[i] - a[0], py = v[i + 1] - a[1], pz = v[i + 2] - a[2], t = Math.min(Math.max((px * dx + py * dy + pz * dz) / l2, 0), 1), d = r - Math.hypot(px - t * dx, py - t * dy, pz - t * dz); if (d > deep) deep = d; }
      }
      return deep;
    }
    function crossing({ grid: P, A, B }, { grid: Q }) {
      const out = [], n = [0, 0, 0];
      for (let i = 1; i < A - 1; i++) for (let j = 1; j < B - 1; j++) {
        const o = P[i * B + j].at, e = P[(i + 1) * B + j].at, w = P[(i - 1) * B + j].at, f = P[i * B + j + 1].at, g = P[i * B + j - 1].at;
        const ax = e[0] - w[0], ay = e[1] - w[1], az = e[2] - w[2], bx = f[0] - g[0], by = f[1] - g[1], bz = f[2] - g[2];
        n[0] = ay * bz - az * by; n[1] = az * bx - ax * bz; n[2] = ax * by - ay * bx; const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
        for (let a = 0; a + 1 < A; a++) for (let b = 0; b + 1 < B; b++) for (let h = 0; h < 2; h++) {
          const t = hit(o, n, Q[a * B + b].at, Q[(h ? a + 1 : a) * B + (h ? b : b + 1)].at, Q[(a + 1) * B + b + 1].at);
          if (t !== null && Math.abs(t) < 0.3) out.push([t, `q${i}c${j}`]);
        }
      }
      return out;
    }
  }
}
function hit(o, d, a, b, c) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(det) < 1e-12) return null;
  const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < 0 || u > 1) return null;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) return null;
  return (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
}
/** Least distance between two segments. */
function segments(p1, q1, p2, q2) {
  const d1 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]], d2 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]], r = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], clamp = (x) => Math.min(Math.max(x, 0), 1);
  const a = dot(d1, d1) || 1e-12, e = dot(d2, d2) || 1e-12, f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
  let s = den > 1e-12 ? clamp((b * f - c * e) / den) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
  return Math.hypot(r[0] + d1[0] * s - d2[0] * t, r[1] + d1[1] * s - d2[1] * t, r[2] + d1[2] * s - d2[2] * t);
}

/** One shrimp for a while, its limbs as the shader sets them (grazers/batch.ts). */
async function shrimp(load, index) {
  const { Grazer } = await load('/src/aquarium/grazers/walk.ts'), limbs = existsSync(join(root, 'src/aquarium/grazers/limbs.ts')) ? await load('/src/aquarium/grazers/limbs.ts') : null;
  const kind = ['sand', 'rock', 'glass'][index % 5 === 4 ? 2 : index % 2], h = (x, y) => (kind === 'glass' ? -5.998 : 0.03 * Math.sin(x * 9 + index) + 0.024 * Math.sin(y * 13 + index * 2) + 0.004 * Math.sin(x * 61) * Math.sin(y * 53));
  const site = { kind, height: h, x: (index % 7) - 3, y: (index % 3) * 0.4, radius: kind === 'sand' ? 0.166 : kind === 'rock' ? 0.065 : 0.123 }, length = 0.181 + 0.072 * ((index * 0.37) % 1), o = new Grazer('shrimp', index, length, site, 7000 + index);
  const worst = {}, where = {}, note = (k, v, at) => { if (!(k in worst)) { worst[k] = 0; where[k] = ''; } if (v > worst[k]) { worst[k] = v; where[k] = at; } };
  for (const k of ['leg in body %', 'chela in body %', 'leg in leg %', 'foot off the ground %', 'foot under the ground %', 'slide of a standing foot %', 'past its reach %', 'jump between frames %']) note(k, 0, '');
  const smooth = (x) => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t); }, sides = [1, -1], tips = Array.from({ length: 10 }, () => [0, 0, 0]), before = Array.from({ length: 6 }, () => null), local = Array.from({ length: 6 }, () => null);
  const X = [0.043, -0.021, -0.107], HY = [0.181, 0.176, 0.18], D = [0.069, 0.067, 0.073], WI = [0.058, 0.063, 0.066];
  /** How deep a point is in the shell of the head or the first rings of the tail. */
  const inBody = (x, y, z) => {
    let mid, half, wide; const t = (x - 0.011) / 0.298;
    if (t >= 0 && t <= 1) { const f = smooth((t - 0.66) / 0.34), up = 0.254 + 0.012 * Math.sin(Math.PI * t) - 0.017 * f, low = 0.111 - 0.024 * Math.sin(Math.PI * t) + 0.063 * f; mid = (up + low) / 2; half = (up - low) / 2; wide = 0.061 + 0.017 * Math.sin(Math.PI * t) - 0.024 * f; }
    else if (x < 0.011 && x > -0.107) { const i = x > -0.021 ? 0 : 1, q = Math.min(Math.max((x - X[i]) / (X[i + 1] - X[i]), 0), 1); mid = HY[i] + (HY[i + 1] - HY[i]) * q; half = D[i] + (D[i + 1] - D[i]) * q; wide = WI[i] + (WI[i + 1] - WI[i]) * q; } else return 0;
    const r = Math.hypot((y - mid) / half, z / wide); return r < 1 ? (1 - r) * Math.min(half, wide) : 0;
  };
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  /** Root, joint and tip, from the row or, before the rows, from the wave the shader had. */
  const chain = (k) => {
    const arm = k >= 6, i = (k - (arm ? 6 : 0)) >> 1, side = sides[k % 2];
    let root, tip, A, B, pole, asked;
    if (limbs) { root = arm ? limbs.heel(i, side) : limbs.hip(i, side); tip = [...o.limbs.rows.slice(k * 4, k * 4 + 3)]; [A, B] = arm ? limbs.ARM : limbs.LEG; pole = arm ? [-0.45, -0.5, 0.62 * side] : [0, 1, 0.42 * side]; }
    else {
      root = [0.158 - 0.055 * i, 0.082, (0.054 + 0.004 * i) * side]; const foot = [0.215 - 0.112 * i, 0.006, (0.146 + 0.007 * i) * side], phase = (((o.gait + (side === 1 ? 0 : Math.PI) + i * 2.69) / 6.2831853) % 1 + 1) % 1, rec = Math.min(Math.max((phase - 0.61) / 0.39, 0), 1), lift = Math.sin(rec * Math.PI) ** 2;
      tip = [foot[0] + (phase * -0.144 + 0.04392 + smooth(rec) * 0.144) * o.pace, foot[1] + lift * 0.024 * o.pace, foot[2] + lift * 0.008 * side * o.pace]; A = 0.083; B = 0.113; pole = [0, 1, 0.084 * side]; asked = rec > 0;
    }
    const d = tip.map((v, j) => v - root[j]), far = len(d), dist = Math.min(far, (A + B) * 0.996), axis = d.map((v) => v / far), along = Math.min(Math.max((dist * dist + A * A - B * B) / (2 * dist), -A), A), dot = pole[0] * axis[0] + pole[1] * axis[1] + pole[2] * axis[2], out = pole.map((v, j) => v - axis[j] * dot), l = len(out), e = Math.sqrt(Math.max(A * A - along * along, 0));
    return { root, joint: root.map((v, j) => v + axis[j] * along + (out[j] / l) * e), tip: root.map((v, j) => v + axis[j] * dist), over: far - (A + B) * 0.996, swinging: limbs ? !arm && o.limbs.swing[k] < 1 : asked };
  };
  const world = (p) => [0, 1, 2].map((j) => { const c = 'xyz'[j]; return o.point[c] + length * (p[0] * o.forward[c] + p[1] * o.up[c] + p[2] * o.right[c]); });
  const above = (w) => (kind === 'sand' ? w[1] - h(w[0], w[2]) : kind === 'rock' ? w[2] - h(w[0], w[1]) : 5.998 - w[0]) / length;
  for (let n = 0; n < seconds * 60; n++) {
    o.step(1 / 60); const at = `t${(n / 60).toFixed(1)}`, air = limbs && limbs.flying(o.flight), all = [];
    for (let k = 0; k < (limbs ? 10 : 6); k++) {
      const c = chain(k); all.push(c);
      if (c.over > 0) note('past its reach %', c.over * 100, `${k} ${at}`);
      for (let q = k < 6 ? 0.3 : 0.45; q <= 2; q += 0.1) { const [a, b, s] = q <= 1 ? [c.root, c.joint, q] : [c.joint, c.tip, q - 1], p = a.map((v, j) => v + (b[j] - v) * s), d = inBody(p[0], p[1], p[2]); if (d > 0) note(k < 6 ? 'leg in body %' : 'chela in body %', d * 100, `${k} q${q.toFixed(1)} ${at}`); }
      if (k > 5) continue;
      const w = world(c.tip), up = above(w);
      if (local[k] && !air) note('jump between frames %', Math.hypot(...c.tip.map((v, j) => v - local[k][j])) * 100, `${k} ${at}`);
      local[k] = air ? null : c.tip;
      if (!air) { note('foot under the ground %', -up * 100, `${k} ${at}`); if (!c.swinging) { note('foot off the ground %', up * 100, `${k} ${at}`); if (before[k]) { const d = Math.hypot(...w.map((v, j) => v - before[k].last[j])) / length; before[k].sum += d; note('slide of a standing foot %', before[k].sum * 100, `${k} ${at}`); before[k].last = w; } else before[k] = { last: w, sum: 0 }; } else before[k] = null; } else before[k] = null;
    }
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < all.length; j++) for (const [a, b] of [[all[i].root, all[i].joint], [all[i].joint, all[i].tip]]) for (const [c, d] of [[all[j].root, all[j].joint], [all[j].joint, all[j].tip]]) { const deep = 0.0085 - segments(a, b, c, d); if (deep > 0) note('leg in leg %', deep * 100, `${i}/${j} ${at}`); }
  }
  return { seed: index, family: 'shrimp', worst, where };
}

/** The cirri of whole colonies, bent as the shader bends them (curlPoint2 in rig.ts). */
async function barnacles(load, job) {
  const [{ fromSeed }, { buildPlan }, { creatureKey }, { category }, rigged] = await Promise.all(['/src/genome/genome.ts', '/src/creature/plans.ts', '/src/creature/coat.ts', '/src/genome/collection.ts', '/src/motion/rig.ts'].map(load));
  const TAU = Math.PI * 2;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  const only = flag('seeds')?.split(',').map(Number);
  for (let i = 0, k = 0; i < (only?.length ?? 400000) && k < count; i++) {
    const seed = only ? only[i] : 1000003 + 17 * i, genome = fromSeed(seed);
    if (genome.habitat.kind !== 'aquatic' || category(genome) !== 'basket') continue;
    let plan; try { plan = buildPlan(genome, creatureKey(genome)); } catch { continue; }
    if (!/^basket barnacle/.test(plan.family ?? '') || k++ % jobs !== job) continue;
    const parts = plan.body.parts, q = [0, 0, 0], at = (p, u, a) => { p.at(u, a, q); return [...q]; };
    const shells = parts.filter((p) => p.tag?.[0] === 'shell').map((p) => {
      const front = unit(sub(at(p, 0.5, 0), at(p, 0.5, Math.PI))), side0 = unit(sub(at(p, 0.5, Math.PI / 2), at(p, 0.5, 1.5 * Math.PI))), up = unit(cross(front, side0)), foot = at(p, 0, 0).map((v, j) => (v + at(p, 0, Math.PI)[j]) / 2);
      const s = dot(sub(at(p, 0.98, 0), foot), up) < 0 ? -1 : 1, axis = up.map((v) => v * s), wall = [];
      let high = 0; for (let a = 0; a <= 40; a++) for (let b = 0; b <= 48; b++) { const d = sub(at(p, a / 40, (b / 48) * TAU), foot); high = Math.max(high, dot(d, axis)); wall.push([dot(d, axis), Math.hypot(dot(d, front), dot(d, side0))]); }
      /** Where a point is: how far round from the slit, how far inside the wall (negative: outside). */
      const place = (v) => {
        const d = sub(v, foot), y = dot(d, axis), x = dot(d, front), z = dot(d, side0), r = Math.hypot(x, z), a = Math.atan2(z, x), b = Math.round((((a + TAU) % TAU) / TAU) * 48);
        let wide = 0; for (let n = 0; n < 40; n++) { const [y0, r0] = wall[n * 49 + b], [y1, r1] = wall[(n + 1) * 49 + b]; if (y >= y0 && y <= y1) { wide = r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1); break; } }
        return { inside: wide - r, off: Math.max(Math.abs(a) - 0.2, 0) * r + Math.max(0.3 * high - y, 0) };
      };
      return { place, high, foot };
    });
    const runs = [], OUT = new Float32Array(plan.rig.rows * 4), row = (i) => ({ x: OUT[i * 4], y: OUT[i * 4 + 1], z: OUT[i * 4 + 2], w: OUT[i * 4 + 3] });
    const stalks = parts.filter((p) => p.tag?.[0] === 'stalk').map((p) => Array.from({ length: 17 }, (_v, k) => { const ring = [0, 1, 2, 3].map((a) => at(p, k / 16, (a / 4) * TAU)), c = ring[0].map((_x, j) => ring.reduce((n, v) => n + v[j] / 4, 0)); return { c, r: Math.hypot(...sub(ring[0], c)) }; }));
    // A cirrus is a run of rows with one line; along a hair the place on the cirrus does not change.
    const stems = [], combs = [], o = Array(12).fill(0);
    for (const p of parts) {
      if (!p.furl) continue;
      let run = null;
      for (let i = 0; i <= p.rows; i++) {
        p.furl(i / p.rows, 0, o); const key = [...o.slice(0, 3), ...o.slice(4, 8)].join(), s = run?.key === key ? run : (run = { key, qs: new Map(), root: o.slice(0, 3), line: o.slice(4, 7), row: Math.floor(o[7]), side: o.slice(9, 12), one: Math.floor(o[7] / 6) });
        if (run.qs.size === 0) (run.part = p, runs.push(run)); s.qs.set(o[3], [...(s.qs.get(o[3]) ?? []), i]);
      }
    }
    for (const s of runs) { const hairy = [...s.qs.values()].every((v) => v.length > 3); if (!hairy) stems.push(s); else for (const [u, v] of s.qs) for (let i = 3; i < v.length; i += 4) combs.push({ s, u, tip: at(s.part, v[i] / s.part.rows, 0) }); }
    // The curl of the page itself; along a leg the place at rest is read from the mesh.
    const bend = (s, u, rest) => { const w = row(s.row), i = s.qs.get(u) ?? s.qs.get(near(s, u)), m = i[i.length - 1] / s.part.rows, a = at(s.part, m, 0), b = at(s.part, m, Math.PI), f = Array(12).fill(0); s.part.furl(m, 0, f); return rigged.curlAt(rest ?? a.map((v, j) => (v + b[j]) / 2), f, w.x, w.y, w.z, w.w, [0, 0, 0]); };
    const near = (s, u) => { let best = 0, far = 9; for (const q of s.qs.keys()) if (Math.abs(q - u) < far) { far = Math.abs(q - u); best = q; } return best; };
    const worst = {}, where = {}, note = (key, v, w) => { if (!(key in worst)) { worst[key] = 0; where[key] = ''; } if (v > worst[key]) { worst[key] = v; where[key] = w; } };
    for (const key of ['cirrus through the shell %', 'hair through the shell %', 'cirrus in a neighbour %', 'cirrus in a stalk %', 'left out when shut %', 'jump between frames %']) note(key, 0, '');
    const old = stems.map(() => null), drive = { time: 0, dt: 1 / 60, effort: 1, turn: 0, touched: 99 };
    for (let n = 0; n < seconds * 60; n++) {
      drive.time = n / 60; drive.touched = n > 1200 ? (n - 1200) / 60 : 99; plan.rig.pose(drive, OUT);
      const t = `t${drive.time.toFixed(1)}`;
      stems.forEach((s, j) => { const v = bend(s, 1); if (old[j]) note('jump between frames %', (100 * Math.hypot(...sub(v, old[j]))) / shells[s.one].high, t); old[j] = v; });
      if (n % (every * 2)) continue;
      const through = (key, home, a, b, which) => { const A = home.place(a), B = home.place(b); if (A.inside > 0 !== B.inside > 0) { const m = home.place(a.map((v, j) => v + ((b[j] - v) * A.inside) / (A.inside - B.inside))); note(key, (100 * m.off) / home.high, `${t} ${which}`); } };
      for (const s of stems) {
        const home = shells[s.one], shut = row(s.row).x > 4.1; let prev = null;
        for (let u = 0; u <= 1; u += 0.125) {
          const v = bend(s, u); if (prev) through('cirrus through the shell %', home, prev, v, `p${s.row % 6} u${u} y${row(s.row).y.toFixed(2)}`); prev = v;
          if (shut) note('left out when shut %', (100 * Math.max(-home.place(v).inside, 0)) / home.high, t);
          // Inside its own shell nothing shows, and shells of one clump may press into each other.
          if (home.place(v).inside > 0) continue;
          for (const other of shells) if (other !== home && Math.hypot(...sub(v, other.foot)) < other.high * 1.3) note('cirrus in a neighbour %', (100 * Math.max(other.place(v).inside, 0)) / home.high, `${t} p${s.row % 6} u${u} ${s.one}/${shells.indexOf(other)} apart ${(Math.hypot(...sub(home.foot, other.foot)) / home.high).toFixed(2)}`);
          stalks.forEach((line, k) => { if (k !== s.one) for (const c of line) note('cirrus in a stalk %', (100 * Math.max(c.r - Math.hypot(...sub(v, c.c)), 0)) / home.high, `${t} p${s.row % 6} u${u} ${s.one}/${k}`); });
        }
      }
      for (const c of combs) through('hair through the shell %', shells[c.s.one], bend(c.s, c.u), bend(c.s, c.u, c.tip), `p${c.s.row % 6} u${c.u.toFixed(2)} y${row(c.s.row).y.toFixed(2)}`);
    }
    process.send({ seed, family: 'barnacle', worst, where });
  }
}
