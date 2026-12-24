/**
 * Swims the soft animals of the sea without a browser and measures what must never be seen: a tentacle in the
 * wall of the bell, a tentacle or an arm in another one, a part that stretches. It builds each animal as the
 * page does (creature/anatomy.ts), drives it with the page's behaviour (motion/behaviour.ts) and moves its
 * points with the page's own shader code, run on the CPU by tools/tsl-cpu.mjs.
 *
 *   node tools/soft-check.mjs [family,family...] [--count=8] [--seconds=24] [--fps=2] [--touch] [--jobs=3] [--root=path] [--worst=4] [--seeds=file]
 *
 * A family is the start of a plan's name ("medusa", "medusa moon", "crinoid", "anemone", "siphonophore").
 *   in the bell %   rings of threads and arms inside the jelly, share of all, in the worst frame and on average
 *   through %       rings buried in another stem than the one it grows on (an open crown only: a bundle in its tube is meant to touch)
 *   left outside %  with --touch, tube worms: rings still out of the tube half a second after the touch
 *   wing in body %  sea angels: points of a wing past its root that lie under the skin of the trunk
 *   organ out %     the same animals: points of an organ that lie outside that skin
 *   stretch %       change of length of the longest threads against rest, 95th percentile
 * With --parts it also says which part of the body the rings belong to.
 * With --root the same measure is taken on another checkout. Looking for seeds is slow: --seeds takes a JSON file of
 * { "kind|family": [seeds] } instead.
 */
import { fork } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2), self = fileURLToPath(import.meta.url);
const flag = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const want = (args.find((a) => !a.startsWith('--')) ?? 'medusa').split(','), root = resolve(flag('root', join(self, '../..')));
const count = Number(flag('count', 8)), seconds = Number(flag('seconds', 24)), fps = Number(flag('fps', 2)), jobs = Number(flag('jobs', 3)), touch = args.includes('--touch');
const TAU = Math.PI * 2;

process.on('disconnect', () => process.exit(1));
if (process.send) await work(Number(flag('job', 0)));
else {
  const rows = [];
  await Promise.all(Array.from({ length: jobs }, (_v, job) => new Promise((done) => {
    const child = fork(self, [...args, `--job=${job}`]);
    child.on('message', (row) => rows.push(row)); child.on('exit', done);
  })));
  console.log(`${seconds} s each, ${fps} looks a second${touch ? ', touched every 8 s' : ''}`);
  for (const family of [...new Set(rows.map((r) => r.family))].sort()) {
    const of = rows.filter((r) => r.family === family), keys = [...new Set(of.flatMap((r) => Object.keys(r.of)))].filter((k) => k !== 'parts');
    console.log(`\n${family}: ${of.length} seeds`);
    for (const k of keys) {
      const v = of.filter((r) => r.of[k] !== undefined).sort((a, b) => b.of[k] - a.of[k]);
      console.log(`  ${k.padEnd(24)} worst ${v[0].of[k].toFixed(2).padStart(6)}  median ${v[v.length >> 1].of[k].toFixed(2).padStart(6)}   ${v.slice(0, Number(flag('worst', 4))).map((r) => `${r.seed}(${r.of[k].toFixed(1)})`).join(' ')}`);
    }
    if (args.includes('--parts')) for (const r of of) console.log(`  ${r.seed}`, r.of.parts);
  }
}

async function work(job) {
  const { createServer } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')).href);
  globalThis.location ??= { search: '' };
  globalThis.fetch = () => new Promise(() => {});
  const cpu = join(self, '../tsl-cpu.mjs');
  const vite = await createServer({
    root, configFile: false, server: { middlewareMode: true, hmr: false, ws: false, fs: { strict: false } }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error',
    plugins: [{ name: 'tsl-cpu', enforce: 'pre', transform(code, id) { if (id.includes('/src/motion/')) return code.replace(/'three\/tsl'/g, JSON.stringify(cpu)); } }],
  });
  const load = (p) => vite.ssrLoadModule(p), organ = existsSync(join(root, 'src/motion/organ.ts')) && (await load('/src/motion/organ.ts')).organ;
  const [{ fromSeed }, { buildPlan }, { creatureKey }, { Behaviour }, { sway, setMotion, bodyPoint }, { drawWaves, setWaves }, { tissueMesh }, { points }] = await Promise.all(['/src/genome/genome.ts', '/src/creature/plans.ts', '/src/creature/coat.ts', '/src/motion/behaviour.ts', '/src/motion/sway.ts', '/src/motion/field.ts', '/src/creature/anatomy.ts', cpu].map(load));
  const left = new Map();
  // Every job walks the same seeds and takes the ones that are its own.
  const named = flag('seeds') && Object.entries(JSON.parse(readFileSync(flag('seeds'), 'utf8'))).filter(([k]) => want.some((w) => k.split('|')[1]?.startsWith(w))).flatMap(([, v]) => v);
  for (let i = 0; i < (named?.length ?? 60000); i++) {
    const seed = named?.[i] ?? 1000001 + i, genome = fromSeed(seed);
    if (genome.habitat.kind !== 'aquatic') continue;
    let key, plan;
    try { key = creatureKey(genome); plan = buildPlan(genome, key); } catch { continue; }
    const family = plan.family ?? '';
    if (!plan.tissue || plan.rig || !want.some((w) => family.startsWith(w))) continue;
    const n = left.get(family) ?? 0;
    if (n >= count) { if (!named && i > 6000 && [...left.values()].every((x) => x >= count)) break; continue; }
    left.set(family, n + 1);
    if (n % jobs === job) process.send(measure(seed, genome, plan, family));
  }
  await vite.close();
  process.exit(0);

  function measure(seed, genome, plan, family) {
    const mesh = tissueMesh(plan.body), get = (n) => mesh.getAttribute(n), P = get('position').data.array, STRIDE = get('position').data.stride;
    const off = Object.fromEntries(['position', 'normal', 'centre', 'along', 'part', 'flex'].map((n) => [n, get(n).offset]));
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let v = 0; v < P.length; v += STRIDE) for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], P[v + k]); box[k + 3] = Math.max(box[k + 3], P[v + k]); }
    const size = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2]);
    const of = {}, bellAnimal = !!plan.motion?.bell, parts = plan.body.parts;

    const winged = plan.motion?.den === 'wing', skinAt = winged ? parts.reduce((m, p, i) => (p.rows * p.sides > parts[m].rows * parts[m].sides ? i : m), 0) : -1;
    // Which vertices to move: four on each ring of a stem, all of the bell.
    const pick = [], rings = [], stems = []; let wall = null, trunk = winged ? { skin: [], organs: [], wings: [] } : null, base = 0;
    parts.forEach((p, pi) => {
      const row = p.sides + 1;
      if (winged) {
        // The skin is the part with most points; organs come before it (six thrown out cones excepted), wings are what says so.
        const first = P[base * STRIDE + off.along], kind = first >= 9.5 ? 'wings' : pi === skinAt ? 'skin' : pi < skinAt && !(plan.oddity === 'mixed' && pi < 6) ? 'organs' : '';
        const n = (p.rows + 1) * row, step = kind === 'skin' ? 2 : 7;
        if (kind) for (let v = 0; v < n; v += step) { trunk[kind].push(pick.length); pick.push(base + v); }
        base += n; return;
      }
      const slim = p.hold || 'frame' in p, last = bellAnimal && pi === parts.length - 1;
      if (last) {
        const every = Math.max(1, Math.round(p.sides / 48)), sides = Math.floor(p.sides / every);
        wall = { from: pick.length, rows: p.rows + 1, sides };
        for (let i = 0; i <= p.rows; i++) for (let j = 0; j < sides; j++) pick.push(base + i * row + j * every);
      } else if (slim) {
        const q = [0, 0, 0, 0, 0]; let stem = null, was = -1;
        for (let i = 0; i <= p.rows; i++) {
          const u = p.rowU ? p.rowU(i, p.rows) : i / p.rows; q[4] = 0; p.hold?.(u, q);
          if (!stem || q[4] !== was) { stem = { part: pi, rings: [], band: false }; stems.push(stem); was = q[4]; }
          const v = base + i * row, at = pick.length, s4 = [0, 1, 2, 3].map((k) => v + Math.round((k * p.sides) / 4) % p.sides);
          pick.push(...s4); const id = rings.length;
          rings.push({ at, stem: stems.length - 1, r: 0, n: stem.rings.length, group: '', x: 0, y: 0, z: 0 }); stem.rings.push(id);
          const o = v * STRIDE + off.centre; rings[id].group = plan.motion?.arms ? `${P[o].toFixed(3)},${P[o + 1].toFixed(3)},${P[o + 2].toFixed(3)}` : `${stems.length - 1}`;
        }
      }
      base += (p.rows + 1) * row;
    });
    const column = (name, k) => Float64Array.from(pick, (v) => P[v * STRIDE + off[name] + k]);
    const rest = [0, 1, 2].map((k) => column('position', k)), centre = points(...[0, 1, 2].map((k) => column('centre', k))), along = points(column('along', 0)), free = points(column('part', 0));
    const flex = [0, 1, 2, 3].map((k) => column('flex', k)), rate = plan.tissue.rate ?? 0.9;
    // A checkout from before organ.ts swings every organ the same way.
    const turn = points(flex[3]), own = (now) => organ ? organ(turn, points(new Float64Array(pick.length).fill(now))).c[0] : flex[3].map((w) => Math.sin(now + w) * 0.85 + Math.sin((now + w) * 0.53 + 1.7) * 0.25);
    const middle = (X, Y, Z, g) => { let x = 0, y = 0, z = 0; for (let k = 0; k < 4; k++) { x += X[g.at + k]; y += Y[g.at + k]; z += Z[g.at + k]; } g.x = x / 4; g.y = y / 4; g.z = z / 4; };
    for (const g of rings) {
      middle(...rest, g); const d = [0, 1, 2, 3].map((k) => Math.hypot(rest[0][g.at + k] - g.x, rest[1][g.at + k] - g.y, rest[2][g.at + k] - g.z));
      g.r = Math.min(...d); if (Math.max(...d) > 2.6 * g.r) stems[g.stem].wide = (stems[g.stem].wide ?? 0) + 1;
    }
    for (const s of stems) { s.band = (s.wide ?? 0) > s.rings.length / 2; s.long = run(s); s.thick = Math.max(...s.rings.map((i) => rings[i].r));
      // Organs of the bell itself (stomach, gonads) belong in the jelly; what hangs from it has a place along its own length.
      s.hangs = Math.max(...s.rings.map((i) => P[pick[rings[i].at] * STRIDE + off.along])) > 0.05; }
    const kin = new Set();
    // Only slim things count as stems: a stomach or a float is a body.
    const slim = stems.filter((s) => !s.band && s.long > 7 * s.thick && s.rings.length > 3), top = Math.max(...slim.map((s) => s.long), 1e-9), long = slim.filter((s) => s.long > 0.5 * top);
    // Filaments that grow in the jelly are at home there.
    if (wall) { inBell(...rest, true); for (const s of stems) if ((s.buried ?? 0) > s.rings.length * 0.6) s.hangs = false; of.parts = {}; }
    // What grows on a stem touches it at the root, and that is no crossing.
    if (slim.length > 1) { for (const g of rings) middle(...rest, g); through(true); }
    function run(s) { let l = 0; for (let i = 1; i < s.rings.length; i++) { const a = rings[s.rings[i - 1]], b = rings[s.rings[i]]; l += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); } return l; }

    const waves = drawWaves(genome.move.field, size * 0.85); setWaves(waves); setMotion(plan.motion); sway.bodyLength.value = size * 0.85;
    let state = seed; const random = () => ((state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
    const behaviour = new Behaviour(genome, waves, { mode: plan.mode, size, family: plan.family, bell: plan.motion?.bell, arms: plan.motion?.arms }, random);
    const looks = [], dt = 1 / 60, every = Math.round(60 / fps);
    for (let f = 0; f <= seconds * 60; f++) {
      if (touch && f % 480 === 240) behaviour.touch({ x: 0, y: 0, z: 0, copy() { return this; } });
      behaviour.update(dt, f * dt);
      if (f % every || f < 60) continue;
      const t = f * dt, X = new Float64Array(pick.length), Y = X.slice(), Z = X.slice();
      const share = own(t * rate);
      for (let i = 0; i < pick.length; i++) { const k = share[i]; X[i] = rest[0][i] + flex[0][i] * k; Y[i] = rest[1][i] + flex[1][i] * k; Z[i] = rest[2][i] + flex[2][i] * k; }
      const [x, y, z] = bodyPoint(points(X, Y, Z), along, centre, free).c;
      for (const g of rings) middle(x, y, z, g);
      const look = {};
      if (trunk) { look['wing in body %'] = under(x, y, z, trunk.wings, 1); look['organ out %'] = under(x, y, z, trunk.organs, -1); }
      if (wall) look['in the bell %'] = inBell(x, y, z);
      if (slim.length > 1 && !(plan.motion?.den && sway.tap.value.x < 14)) look['through %'] = through();
      const age = sway.tap.value.x;
      if (plan.motion?.den && !trunk && age > 0.5 && age < 1.8) {
        let out = 0, all = 0;
        for (const g of rings) {
          const o = pick[g.at] * STRIDE, code = P[o + off.along] - 1; if (code < 999) continue; all++;
          const bore = 0.02 * 2 ** ((Math.floor(code / 32768) % 16) / 4), lid = code >= 1 << 23;
          if (Math.hypot(g.x - P[o + off.centre], g.y - P[o + off.centre + 1], g.z - P[o + off.centre + 2]) > bore * (lid ? 5 : 2.8)) out++;
        }
        look['left outside %'] = (100 * out) / Math.max(all, 1);
      }
      if (long.length) { const d = long.map((s) => Math.abs(run(s) / s.long - 1)).sort((a, b) => a - b); look['stretch %'] = 100 * d[Math.floor((d.length - 1) * 0.95)]; }
      looks.push(look);
    }
    for (const k of ['wing in body %', 'organ out %', 'in the bell %', 'through %', 'left outside %', 'stretch %']) {
      const v = looks.map((l) => l[k]).filter((n) => n !== undefined); if (!v.length) continue;
      of[k] = Math.max(...v); of[`  mean ${k}`] = v.reduce((a, b) => a + b, 0) / v.length;
    }
    mesh.dispose();
    return { seed, family, of };

    /** Rings of threads inside the jelly: the wall of the bell at their place round the axis is a closed line. */
    function tally(s, what) { const k = `${what} part ${s.part}`; (of.parts ??= {})[k] = (of.parts[k] ?? 0) + 1; }
    function inBell(x, y, z, mark = false) {
      const { from, rows, sides } = wall; let bad = 0, all = 0;
      const line = Array.from({ length: sides }, (_v, j) => { const r = new Float64Array(rows), h = new Float64Array(rows); for (let i = 0; i < rows; i++) { const v = from + i * sides + j; r[i] = Math.hypot(x[v], z[v]); h[i] = y[v]; } return { r, h }; });
      const a0 = Math.atan2(z[from + (rows >> 2) * sides], x[from + (rows >> 2) * sides]), a1 = Math.atan2(z[from + (rows >> 2) * sides + 1], x[from + (rows >> 2) * sides + 1]), way = Math.sign(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)));
      for (const g of rings) {
        // The root grows out of the wall: its first tenth is at home there.
        const s = stems[g.stem]; if (!s.hangs || g.n < Math.max(2, s.rings.length * 0.1)) continue;
        all++;
        const a = Math.atan2(g.z, g.x), j = ((Math.round((way * (a - a0) * sides) / TAU) % sides) + sides) % sides, { r, h } = line[j], R = Math.hypot(g.x, g.z);
        let inside = false, near = Infinity;
        for (let i = 0, k = rows - 1; i < rows; k = i++) {
          if (h[i] > g.y !== h[k] > g.y && R < ((r[k] - r[i]) * (g.y - h[i])) / (h[k] - h[i]) + r[i]) inside = !inside;
          near = Math.min(near, Math.hypot(r[i] - R, h[i] - g.y));
        }
        if (inside && near > g.r) { bad++; tally(s, 'bell'); if (mark) s.buried = (s.buried ?? 0) + 1; }
      }
      return (100 * bad) / Math.max(all, 1);
    }
    /** Share of `list` on the wrong side of the trunk's skin: under it (1) or outside it (-1), by the nearest point of the skin. */
    function under(x, y, z, list, side) {
      let bad = 0, all = 0;
      for (const i of list) {
        const o = pick[i] * STRIDE; if (side > 0 && P[o + off.part] < 0.1) continue; all++;
        let near = Infinity, at = 0;
        for (const j of trunk.skin) { const d = (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2 + (z[i] - z[j]) ** 2; if (d < near) { near = d; at = j; } }
        const n = pick[at] * STRIDE + off.normal, h = (x[i] - x[at]) * P[n] + (y[i] - y[at]) * P[n + 1] + (z[i] - z[at]) * P[n + 2];
        if (h * side < -0.006) { bad++; const k = side > 0 ? 'wing' : 'organ'; (of.parts ??= {})[k] = (of.parts[k] ?? 0) + 1; }
      }
      return (100 * bad) / Math.max(all, 1);
    }
    /** Rings buried in a stem of another root. */
    function through(rooting = false) {
      const segs = [], reach = Math.max(size / 60, ...slim.map((s) => s.long / (s.rings.length - 1))), grid = new Map(), cell = reach * 1.2, key = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + c + 512;
      for (const s of slim) for (let i = 1; i < s.rings.length; i++) { const a = rings[s.rings[i - 1]], b = rings[s.rings[i]], k = key(Math.floor((a.x + b.x) / 2 / cell), Math.floor((a.y + b.y) / 2 / cell), Math.floor((a.z + b.z) / 2 / cell)); (grid.get(k) ?? grid.set(k, []).get(k)).push([a, b]); }
      let bad = 0, all = 0;
      for (const s of slim) for (const id of s.rings) {
        const g = rings[id]; if (rooting ? g.n > Math.max(1, s.rings.length * 0.1) : g.n < s.rings.length * 0.2) continue; all++;
        const i = Math.floor(g.x / cell), j = Math.floor(g.y / cell), k = Math.floor(g.z / cell); let hit = false;
        for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (let c = -1; c <= 1 && !hit; c++) for (const [p, q] of grid.get(key(i + a, j + b, k + c)) ?? []) {
          if (p.group === g.group || q.group === g.group || p.stem === g.stem || kin.has(p.stem * 65536 + g.stem)) continue;
          const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, t = Math.min(Math.max(((g.x - p.x) * dx + (g.y - p.y) * dy + (g.z - p.z) * dz) / (dx * dx + dy * dy + dz * dz + 1e-12), 0), 1), r = p.r + (q.r - p.r) * t;
          if (Math.hypot(p.x + dx * t - g.x, p.y + dy * t - g.y, p.z + dz * t - g.z) < Math.max(r, g.r)) { if (rooting) { kin.add(p.stem * 65536 + g.stem); kin.add(g.stem * 65536 + p.stem); continue; } hit = true; break; }
        }
        if (hit) { bad++; tally(s, 'through'); }
      }
      return (100 * bad) / Math.max(all, 1);
    }
  }
}
