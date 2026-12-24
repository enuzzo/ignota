/**
 * Walks the land's animals without a browser and measures what must never happen: a leg inside the body or the disguise
 * it carries, a leg inside another, a leg or a belly in the ground, a standing foot that slides or hovers, a limb that jumps.
 * It runs the family's own `draw` and `animate`, poses the woven mesh as the vertex shader does (living.ts), and
 * looks at the real surfaces, both poses and the touch included.
 *
 *   node tools/gait-check.mjs <walker|crawler> [--count=200] [--seconds=60] [--fps=60] [--looks=5] [--jobs=3]
 *                             [--seeds=1,2,3x4] [--save=now.json] [--against=before.json] [--worst=5] [--from=1000003] [--trace=<seed>]
 *
 * Legs are found by `w.tally++`, which every leg says before it is drawn; the bones of a leg follow each other. A species
 * may hand out a `gauge` (terra/gauge.ts) and be judged by what it says: which feet stand, what each joint allows.
 * Depths are in per cent of the body's length. The socket, where the leg is born, is left out. `--looks` is how many times a
 * second the surfaces are compared; slip and jumps are read at every frame. Exit code 1 when a limit below is passed.
 */
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** What may pass, per cent of the body's length (joint: degrees). */
const LIMITS = { body: 1, leg: 1, ground: 1.5, belly: 1.5, slip: 1, hover: 1.5, joint: 1, gap: 0.3, snap: 1.5 };
const NAMES = { body: 'leg in body', leg: 'leg in leg', ground: 'leg in ground', belly: 'body in ground', slip: 'slip of a standing foot', hover: 'standing foot above ground', joint: 'joint past its limit (deg)', gap: 'leg pulled apart', snap: 'jump between frames', speed: 'fastest point of a leg (lengths/s)' };

const args = process.argv.slice(2), family = args.find((a) => !a.startsWith('--')) ?? 'walker';
const flag = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const count = Number(flag('count', 200)), jobs = Number(flag('jobs', 3)), seconds = Number(flag('seconds', 60)), fps = Number(flag('fps', 60)), looks = Number(flag('looks', 5));

if (process.send) await work(Number(flag('job', 0)));
else await lead();

async function lead() {
  const rows = [], self = fileURLToPath(import.meta.url);
  const codes = await Promise.all(Array.from({ length: jobs }, (_v, job) => new Promise((done) => {
    const child = fork(self, [...args, `--job=${job}`]);
    child.on('message', (row) => rows.push(row));
    child.on('exit', done);
  })));
  rows.sort((a, b) => (a.seed < b.seed ? -1 : 1));
  for (const r of rows) if (r.error) console.log(`FAILS ${r.seed} ${r.error}`);
  const good = rows.filter((r) => !r.error), old = flag('against') ? JSON.parse(readFileSync(flag('against'), 'utf8')) : null;
  const line = (list, key) => { const v = list.map((r) => r.worst[key]).filter((x) => x !== undefined).sort((a, b) => a - b); return v.length ? { mid: v[v.length >> 1], high: v[Math.floor(v.length * 0.95)], most: v[v.length - 1] } : null; };
  const show = (q) => q ? `${q.mid.toFixed(2)} / ${q.high.toFixed(2)} / ${q.most.toFixed(2)}` : '-';
  let passed = true;
  console.log(`${family}: ${good.length} specimens, ${seconds} s each at ${fps} frames; per cent of the body's length, median / 95th / worst`);
  for (const [key, name] of Object.entries(NAMES)) {
    const now = line(good, key);
    if (!now) continue;
    const ok = !(key in LIMITS) || now.most <= LIMITS[key], share = good.reduce((a, r) => a + (r.share[key] ?? 0), 0) / good.length;
    passed &&= ok;
    const worst = [...good].sort((a, b) => b.worst[key] - a.worst[key]).slice(0, Number(flag('worst', 5))).map((r) => `${r.seed}${r.at[key] !== undefined ? `@${r.at[key].toFixed(1)}s` : ''}${r.which[key] ? `(${r.which[key]})` : ''}`).join(' ');
    console.log(`${ok ? '  ' : '! '}${name.padEnd(36)} ${show(now).padEnd(24)}${old ? ` was ${show(line(old, key)).padEnd(24)}` : ''}${key in LIMITS ? ` past the limit ${(100 * share).toFixed(2)}% of looks` : ''}   ${worst}`);
  }
  if (flag('save')) writeFileSync(flag('save'), JSON.stringify(good));
  process.exit(passed && good.length && good.length === rows.length && codes.every((c) => c === 0) ? 0 : 1);
}

async function work(job) {
  const { createServer } = await import('vite');
  globalThis.location ??= { search: '' };
  globalThis.fetch = () => new Promise(() => {});
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  try {
    const load = (p) => vite.ssrLoadModule(p);
    const [{ buildCreature }, { fromSeed, cross }, { category }, { TERRA }, { Seed }, { Weave, STRIDE }, { boneRows }, { sway }, { groundAt }, { whole }] = await Promise.all(
      ['/src/creature/creature.ts', '/src/genome/genome.ts', '/src/genome/collection.ts', '/src/flora/terra/index.ts', '/src/flora/terra/seed.ts', '/src/flora/terra/weave.ts', '/src/flora/terra/living.ts', '/src/motion/sway.ts', '/src/flora/terra/footing.ts', '/src/slices.ts'].map(load));
    const kit = { TERRA, Seed, Weave, STRIDE, boneRows, sway, groundAt, buildCreature, whole };
    let n = 0;
    const wanted = flag('trace') ? [flag('trace')] : flag('seeds')?.split(',');
    if (wanted) {
      for (const [i, s] of wanted.entries()) if (i % jobs === job) { const [a, b] = s.split('x').map(Number); measure(s, b === undefined ? fromSeed(a) : cross(a, b), kit); }
    } else for (let seed = Number(flag('from', 1000003)); n < count; seed += 17) {
      const g = fromSeed(seed);
      if (g.habitat.kind !== 'terrestrial' || category(g) !== family) continue;
      if (n++ % jobs === job) measure(String(seed), g, kit);
    }
  } finally { await vite.close(); }
  process.disconnect();
}

function measure(seed, genome, kit) {
  try { process.send({ seed, ...walk(genome, kit) }); }
  catch (e) { process.send({ seed, error: String(e.stack).split('\n').slice(0, 4).join(' ') }); }
}

/** One specimen's life, and the worst of it. */
function walk(genome, { TERRA, Seed, Weave, STRIDE, boneRows, sway, groundAt, buildCreature, whole }) {
  sway.tap.value.set(99, 0, 0, 0);
  // The whole specimen first: it lays the ground the feet stand on.
  buildCreature(genome).dispose();
  const species = TERRA[family](new Seed(genome));
  const parts = [], weaves = [0, 1].map((pose) => {
    const w = new Weave(), grid = Weave.prototype.grid;
    w.grid = (columns, rows, size, at, wrap = false, dye) => {
      const start = w.count;
      grid.call(w, columns, rows, size, at, wrap, dye);
      if (!pose) parts.push({ start, columns, rows, wrap, leg: w.tally });
    };
    whole(species.draw(w, pose));
    return w;
  });
  const A = weaves[0].data, B = weaves[1].data, at = (i, k) => A[i * STRIDE + k];
  const boneOf = (p) => { let low = Infinity; for (let i = p.start; i < p.start + (p.columns + 1) * (p.rows + 1); i++) low = Math.min(low, Math.floor(at(i, 26))); return low; };
  const solid = (p) => !(p.wrap && p.columns === 3);
  // Legs: by what the species says, or by the bones each `tally++` starts.
  const legs = [];
  const total = weaves[0].tally, bases = Array.from({ length: total }, (_, i) => boneOf(parts.find((p) => p.leg === i + 1)));
  const span = species.gauge ? species.gauge.legs[0].joints : total > 1 ? bases[1] - bases[0] : 1;
  for (let i = 0; i < total; i++) {
    const g = species.gauge?.legs[i], first = g?.first ?? bases[i], rings = [];
    for (const p of parts) {
      const b = boneOf(p);
      if (p.leg !== i + 1 || b < first || b >= first + span || !solid(p) || !p.wrap || p.columns < 5) continue;
      for (let j = 0; j <= p.rows; j++) {
        const o = p.start + j * (p.columns + 1), c = [0, 0, 0];
        for (let q = 0; q < p.columns; q++) for (let k = 0; k < 3; k++) c[k] += at(o + q, k) / p.columns;
        let r = 0;
        for (let q = 0; q < p.columns; q++) r += Math.hypot(at(o + q, 0) - c[0], at(o + q, 1) - c[1], at(o + q, 2) - c[2]) / p.columns;
        rings.push({ c, r, bone: at(o, 26), part: p.start, now: [0, 0, 0], old: [0, 0, 0], older: [0, 0, 0], bound: false });
      }
    }
    legs.push({ rings, first, joints: span, g, low: 0, stand: null, box: [0, 0, 0, 0, 0, 0] });
  }
  // The body: what is woven before the first leg and rides on a bone, drawn coarser.
  const verts = [], tris = [];
  for (const p of parts) {
    if (p.leg !== 0 || !solid(p) || at(p.start, 26) < 0) continue;
    const si = Math.max(1, Math.round(p.columns / 18)), sj = Math.max(1, Math.round(p.rows / 48)), us = [], vs = [];
    for (let i = 0; i < p.columns; i += si) us.push(i); us.push(p.columns);
    for (let j = 0; j < p.rows; j += sj) vs.push(j); vs.push(p.rows);
    const base = verts.length;
    for (const j of vs) for (const i of us) verts.push({ part: parts.indexOf(p), i: p.start + j * (p.columns + 1) + i, now: [0, 0, 0] });
    for (let j = 0; j + 1 < vs.length; j++) for (let i = 0; i + 1 < us.length; i++) { const k = base + j * us.length + i; tris.push([k, k + 1, k + us.length], [k + 1, k + us.length + 1, k + us.length]); }
  }
  let x0 = Infinity, x1 = -Infinity;
  for (const v of verts) { const x = at(v.i, 0); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  const len = x1 - x0, cell = 0.07 * len, tapAt = [0, 0, 0];
  const rowAt = (b, k, out) => { const i = Math.floor(Math.max(b, 0)), f = Math.max(b, 0) - i, r = boneRows[i * 3 + k], q = boneRows[(i + 1) * 3 + k] ?? r; out[0] = r.x + (q.x - r.x) * f; out[1] = r.y + (q.y - r.y) * f; out[2] = r.z + (q.z - r.z) * f; out[3] = r.w + (q.w - r.w) * f; };
  const row = [0, 0, 0, 0];
  const pose = (x, y, z, bone, out) => { for (let k = 0; k < 3; k++) { rowAt(bone, k, row); out[k] = row[0] * x + row[1] * y + row[2] * z + row[3]; } };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** living.ts, `drawn`: breath and flinch. */
  const drawn = (i, time, age) => {
    const slow = (Math.sin(time * 0.55 * at(i, 31) + at(i, 24)) * 0.5 + 0.5) * at(i, 27);
    const d = Math.hypot(at(i, 0) - tapAt[0], at(i, 1) - tapAt[1], at(i, 2) - tapAt[2]) / len, a = age - 0.7 * d;
    return Math.min(1, Math.max(0, slow + smooth(0, 0.35, a) * Math.exp(-Math.max(a - 0.5, 0) / 1.7) * at(i, 30) * Math.exp(-0.8 * d * d)));
  };
  const worst = { body: 0, leg: 0, ground: 0, belly: 0, slip: 0, hover: 0, snap: 0, speed: 0 }, share = {}, moment = {}, which = {};
  if (species.gauge?.legs[0].limits) worst.joint = 0;
  if (species.gauge?.legs[0].gap !== undefined) worst.gap = 0;
  let looked = 0, seen;
  const tell = (key, value, time, who) => { if (value > (LIMITS[key] ?? Infinity)) seen.add(key); if (value > worst[key]) { worst[key] = value; moment[key] = time; which[key] = who; } };
  const cells = new Map(), key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
  const frames = Math.round(seconds * fps), every = Math.max(1, Math.round(fps / looks)), taps = [0.28, 0.61, 0.83].map((q) => q * seconds);
  let age = 99, tapped = 0;
  species.animate(0, 0);
  for (let f = 1; f <= frames; f++) {
    const time = f / fps, dt = 1 / fps;
    age += dt;
    if (tapped < taps.length && time > taps[tapped]) {
      const v = verts[Math.floor(verts.length * (0.2 + 0.3 * tapped))].i;
      for (let k = 0; k < 3; k++) tapAt[k] = at(v, k);
      sway.tapPoint.value.set(...tapAt); age = 0; tapped++;
    }
    sway.tap.value.set(age, Math.max(0, 1 - age / 3), 0, 0);
    species.animate(time, dt);
    seen = new Set();
    for (const [i, leg] of legs.entries()) {
      let far = 0, low = Infinity, lowAt = null;
      for (const r of leg.rings) {
        [r.older, r.old, r.now] = [r.old, r.now, r.older];
        pose(r.c[0], r.c[1], r.c[2], r.bone, r.now);
        const d = Math.hypot(r.now[0] - r.old[0], r.now[1] - r.old[1], r.now[2] - r.old[2]);
        if (f > 1) far = Math.max(far, d);
        if (f > 2) tell('snap', 100 * Math.hypot(r.now[0] - 2 * r.old[0] + r.older[0], r.now[1] - 2 * r.old[1] + r.older[1], r.now[2] - 2 * r.old[2] + r.older[2]) / len, time, `leg ${i}`);
        if (r.now[1] - r.r < low) { low = r.now[1] - r.r; lowAt = r.now; }
      }
      tell('speed', far * fps / len, time, `leg ${i}`);
      const ground = groundAt(lowAt[0], lowAt[2]);
      // The foot stands when the species says so; or when it hardly moves up or down close to the ground.
      const tip = leg.g ? [leg.g.tip.x, leg.g.tip.y, leg.g.tip.z] : lowAt.slice(), stands = leg.g ? leg.g.standing : Math.abs(low - leg.low) < 0.0004 * len && low - ground < 0.02 * len;
      leg.low = low;
      if (leg.g?.gap !== undefined) tell('gap', 100 * leg.g.gap / len, time, `leg ${i}`);
      if (!stands) leg.stand = null;
      else if (!leg.stand) leg.stand = tip;
      else {
        tell('slip', 100 * Math.hypot(tip[0] - leg.stand[0], tip[2] - leg.stand[2]) / len, time, `leg ${i}`);
        // The nearest part of the foot counts, not the lowest: on a slope they are not the same.
        let gap = low - ground;
        for (const r of leg.rings) if (r.now[1] - r.r < low + 0.05 * len) gap = Math.min(gap, r.now[1] - r.r - groundAt(r.now[0], r.now[2]));
        tell('hover', 100 * gap / len, time, `leg ${i}`);
      }
      if (leg.g?.limits) for (let q = 0; q + 1 < leg.joints; q++) {
        const [min, max] = leg.g.limits[q], a = (leg.first + q) * 3, b = a + 3;
        // How far the next part is bent, up (+) or down, in the plane of the leg.
        const cos = boneRows[a].x * boneRows[b].x + boneRows[a + 1].x * boneRows[b + 1].x + boneRows[a + 2].x * boneRows[b + 2].x, up = boneRows[a].y * boneRows[b].x + boneRows[a + 1].y * boneRows[b + 1].x + boneRows[a + 2].y * boneRows[b + 2].x;
        const bend = Math.atan2(up, cos) * 180 / Math.PI;
        tell('joint', Math.max(min - bend, bend - max, 0), time, `leg ${i} joint ${q}`);
      }
    }
    if (f % every === 0) {
      looked++;
      for (const v of verts) {
        const k = drawn(v.i, time, age), o = v.i * STRIDE;
        pose(A[o] + (B[o] - A[o]) * k, A[o + 1] + (B[o + 1] - A[o + 1]) * k, A[o + 2] + (B[o + 2] - A[o + 2]) * k, A[o + 26], v.now);
        tell('belly', 100 * (groundAt(v.now[0], v.now[2]) - v.now[1]) / len, time);
      }
      cells.clear();
      const box = [0, 0, 0, 0, 0, 0];
      for (const t of tris) {
        const a = verts[t[0]].now, b = verts[t[1]].now, c = verts[t[2]].now;
        for (let k = 0; k < 3; k++) { box[k] = Math.floor(Math.min(a[k], b[k], c[k]) / cell); box[k + 3] = Math.floor(Math.max(a[k], b[k], c[k]) / cell); }
        for (let i = box[0]; i <= box[3]; i++) for (let j = box[1]; j <= box[4]; j++) for (let k = box[2]; k <= box[5]; k++) { const h = key(i, j, k); const list = cells.get(h); if (list) list.push(t); else cells.set(h, [t]); }
      }
      for (const [i, leg] of legs.entries()) legInBody(leg, i, time);
      for (let i = 0; i < legs.length; i++) {
        const a = legs[i];
        for (let k = 0; k < 3; k++) { a.box[k] = Infinity; a.box[k + 3] = -Infinity; }
        for (const r of a.rings) for (let k = 0; k < 3; k++) { a.box[k] = Math.min(a.box[k], r.now[k] - r.r); a.box[k + 3] = Math.max(a.box[k + 3], r.now[k] + r.r); }
      }
      for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
        const a = legs[i], b = legs[j];
        if ([0, 1, 2].some((k) => a.box[k] > b.box[k + 3] || b.box[k] > a.box[k + 3])) continue;
        for (const r of a.rings) {
          if (r.bound || [0, 1, 2].some((k) => r.now[k] + r.r < b.box[k] || r.now[k] - r.r > b.box[k + 3])) continue;
          for (const q of b.rings) if (!q.bound) { const d = r.r + q.r - Math.hypot(r.now[0] - q.now[0], r.now[1] - q.now[1], r.now[2] - q.now[2]); if (d > 0) tell('leg', 100 * d / len, time, `legs ${i} and ${j}`); }
        }
      }
      for (const k of seen) share[k] = (share[k] ?? 0) + 1;
    }
  }
  for (const k of Object.keys(share)) share[k] /= looked;
  return { len, legs: legs.length, worst, share, at: moment, which };

  /** Touching by the surface, or passing through it: then as deep as what lies on the far side. */
  function legInBody(leg, i, time) {
    const rings = leg.rings;
    // From the foot, which is always outside, to the socket.
    let through = 0, arc = 0;
    const lengths = [0];
    for (let j = 1; j < rings.length; j++) lengths.push(arc += Math.hypot(...[0, 1, 2].map((k) => rings[j].now[k] - rings[j - 1].now[k])));
    for (let j = rings.length - 1; j >= 0; j--) {
      const r = rings[j], socket = (leg.joints >= 4 ? r.bone < leg.first + 0.9 : false) || lengths[j] < Math.max(3.2 * rings[0].r, 0.05 * len);
      r.bound = socket;
      if (socket) continue;
      const near = around(r.now, r.r);
      for (const t of near) {
        const d = r.r - apart(r.now, verts[t[0]].now, verts[t[1]].now, verts[t[2]].now);
        if (d > 0) tell('body', 100 * d / len, time, `leg ${i} bone ${(r.bone - leg.first).toFixed(1)}, part ${verts[t[0]].part} of the body`);
      }
      const n = rings[j + 1];
      if (n) {
        const hit = new Set();
        for (const t of between(r.now, n.now)) if (!hit.has(t)) { hit.add(t); if (crosses(r.now, n.now, verts[t[0]].now, verts[t[1]].now, verts[t[2]].now)) through ^= 1; }
      }
      if (through) {
        let d = Infinity;
        for (const v of verts) d = Math.min(d, (v.now[0] - r.now[0]) ** 2 + (v.now[1] - r.now[1]) ** 2 + (v.now[2] - r.now[2]) ** 2);
        tell('body', 100 * (Math.sqrt(d) + r.r) / len, time, `leg ${i} bone ${(r.bone - leg.first).toFixed(1)} through`);
      }
      const deep = groundAt(r.now[0], r.now[2]) - (r.now[1] - r.r);
      if (deep > 0) tell('ground', 100 * deep / len, time, `leg ${i} bone ${(r.bone - leg.first).toFixed(1)}`);
    }
  }
  function around(p, r) {
    const out = [];
    for (let i = Math.floor((p[0] - r) / cell); i <= Math.floor((p[0] + r) / cell); i++) for (let j = Math.floor((p[1] - r) / cell); j <= Math.floor((p[1] + r) / cell); j++) for (let k = Math.floor((p[2] - r) / cell); k <= Math.floor((p[2] + r) / cell); k++) { const l = cells.get(key(i, j, k)); if (l) out.push(...l); }
    return out;
  }
  function between(p, q) {
    const out = [];
    for (let i = Math.floor(Math.min(p[0], q[0]) / cell); i <= Math.floor(Math.max(p[0], q[0]) / cell); i++) for (let j = Math.floor(Math.min(p[1], q[1]) / cell); j <= Math.floor(Math.max(p[1], q[1]) / cell); j++) for (let k = Math.floor(Math.min(p[2], q[2]) / cell); k <= Math.floor(Math.max(p[2], q[2]) / cell); k++) { const l = cells.get(key(i, j, k)); if (l) out.push(...l); }
    return out;
  }
}

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

/** Whether the piece p-q passes through the triangle. */
function crosses(p, q, a, b, c) {
  const d = sub(q, p), e = sub(b, a), g = sub(c, a), h = cross3(d, g), det = dot(e, h);
  if (Math.abs(det) < 1e-14) return false;
  const s = sub(p, a), u = dot(s, h) / det;
  if (u < 0 || u > 1) return false;
  const k = cross3(s, e), v = dot(d, k) / det;
  if (v < 0 || u + v > 1) return false;
  const t = dot(g, k) / det;
  return t >= 0 && t < 1;
}

/** Distance from a point to a triangle: over its face, or to the nearest side. */
function apart(p, a, b, c) {
  const e = sub(b, a), g = sub(c, a), n = cross3(e, g), nn = dot(n, n), w = sub(p, a);
  if (nn > 1e-18) {
    const v = dot(cross3(w, g), n) / nn, u = dot(cross3(e, w), n) / nn;
    if (u >= 0 && v >= 0 && u + v <= 1) return Math.abs(dot(w, n)) / Math.sqrt(nn);
  }
  const side = (s, t) => { const d = sub(t, s), q = sub(p, s), k = Math.min(1, Math.max(0, dot(q, d) / (dot(d, d) || 1))); return Math.hypot(q[0] - d[0] * k, q[1] - d[1] * k, q[2] - d[2] * k); };
  return Math.min(side(a, b), side(b, c), side(c, a));
}
