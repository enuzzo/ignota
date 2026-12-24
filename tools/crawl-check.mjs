/**
 * Walks hundreds of crawlers (Onychopoda) without a browser and measures where they touch what they
 * should not. It runs the family's own code: the specimen is woven, its bones are moved by `animate`
 * at 60 frames a second, and the woven vertices are carried by the bones as the vertex stage does.
 *
 *   node tools/crawl-check.mjs [--count=200] [--seconds=60] [--jobs=3] [--kind=plated] [--seeds=1,2] [--each]
 *
 * Twice in a run the animal is touched. Depths are in percent of the body's length; the root of a
 * leg, inside its socket, is left out. Each figure is the worst found, then the share of the looks
 * (ten a second) in which it passed one percent.
 */
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), flag = (n, or) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? or;
const count = Number(flag('count', 200)), seconds = Number(flag('seconds', 60)), jobs = Number(flag('jobs', 3)), only = flag('kind', '');
const FIELDS = ['skin', 'plate', 'upper', 'near', 'across', 'soil', 'belly', 'fringe', 'feeler'];

if (process.send) await work(Number(flag('job', 0)));
else {
  const rows = [];
  await Promise.all(Array.from({ length: jobs }, (_v, job) => new Promise((done) => {
    const child = fork(fileURLToPath(import.meta.url), [...args, `--job=${job}`]);
    child.on('message', (r) => rows.push(r));
    child.on('exit', done);
  })));
  const line = (name, list) => {
    const worst = (k) => Math.max(...list.map((r) => r.worst[k])), share = (k) => list.reduce((a, r) => a + r.over[k], 0) / list.reduce((a, r) => a + r.looks, 0);
    console.log(`${name.padEnd(9)}${String(list.length).padStart(4)}  ` + FIELDS.map((k) => `${worst(k).toFixed(2).padStart(6)} ${(100 * share(k)).toFixed(0).padStart(3)}%`).join('  ')
      + `  ${Math.max(...list.map((r) => r.slip)).toFixed(3).padStart(7)}  ${(100 * list.reduce((a, r) => a + r.hung, 0) / list.length).toFixed(1).padStart(5)}%  ${Math.max(...list.map((r) => r.step)).toFixed(2).padStart(5)}  ${Math.max(...list.map((r) => r.kick)).toFixed(2).padStart(5)}  ${Math.min(...list.map((r) => r.short)).toFixed(2)}..${Math.max(...list.map((r) => r.long)).toFixed(2)}`);
  };
  console.log(`depth in % of body length, worst and share of looks over 1%\n${''.padEnd(15)}` + ['leg/skin', 'leg/plate', 'leg/upper', 'leg/next', 'leg/other', 'leg/soil', 'belly', 'fringe/soil', 'feeler/soil'].map((s) => s.padStart(11)).join('  ') + '     slip  hovers   step   kick  leg length');
  for (const k of [...new Set(rows.map((r) => r.kind))].sort()) line(k, rows.filter((r) => r.kind === k));
  line('all', rows);
  if (args.includes('--each')) for (const r of rows.sort((a, b) => Math.max(...FIELDS.map((k) => b.worst[k])) - Math.max(...FIELDS.map((k) => a.worst[k]))).slice(0, 24)) console.log(r.seed, r.kind, r.pairs, FIELDS.map((k) => `${k} ${r.worst[k].toFixed(2)}@${r.when[k].toFixed(1)}`).join('  '), `slip ${r.slip.toFixed(3)} step ${r.step.toFixed(2)}@${r.stepAt.toFixed(1)} kick ${r.kick.toFixed(2)}@${r.kickAt.toFixed(1)} leg ${r.short.toFixed(2)}..${r.long.toFixed(2)}`);
}

async function work(job) {
  const { createServer } = await import('vite');
  globalThis.location ??= { search: '' };
  globalThis.fetch = () => new Promise(() => {});
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  try {
    const load = (p) => vite.ssrLoadModule(p);
    const [{ fromSeed }, { category }, { Seed }, { crawlerCount }, { unitAt }, family, { PLACES }, { Weave, STRIDE }, { boneRows }, footing, { sway }, { whole }] = await Promise.all([
      '/src/genome/genome.ts', '/src/genome/collection.ts', '/src/flora/terra/seed.ts', '/src/genome/landCounts.ts', '/src/genome/hash.ts', '/src/flora/terra/families/crawler.ts',
      '/src/flora/terra/places.ts', '/src/flora/terra/weave.ts', '/src/flora/terra/living.ts', '/src/flora/terra/footing.ts', '/src/motion/sway.ts', '/src/slices.ts'].map(load));
    const PER_LEG = family.LEG_BONES ?? 2, LEGS = 25, listed = flag('seeds')?.split(',').map(Number);
    let hits = 0;
    for (let i = 0; i < 400000; i++) {
      const seed = listed ? listed[i] : 1000003 + i * 17;
      if (seed === undefined || (!listed && hits >= count)) break;
      const g = fromSeed(seed);
      if (category(g) !== 'crawler') continue;
      const s = new Seed(g), { kind, pairs } = crawlerCount(s);
      if (only && kind !== only) continue;
      if (hits++ % jobs !== job) continue;
      process.send({ seed, kind, pairs, ...walk(g, s, kind, pairs) });
    }

    function walk(g, s, kind, pairs) {
      const species = family.crawler(s), place = PLACES[species.place];
      sway.tap.value.set(99, 0, 0, 0);
      footing.layGround({ shoots: 12000, reach: 1.9, height: 0.06, ...place.carpet, ...species.carpet }, unitAt(s.key, 0, 200) * 20);
      class Record_ extends Weave {
        grids = [];
        grid(c, r, ...rest) { const start = this.count; super.grid(c, r, ...rest); this.grids.push({ start, c, r, leg: this.tally > 0, bone: this.data[(start + Math.floor((this.count - start) / 2)) * STRIDE + 26] }); }
      }
      const w = new Record_(), shut = new Record_();
      whole(species.draw(w, 0)); footing.treadOn(w, 0); whole(species.draw(shut, 1));
      const D = w.data, legEnd = LEGS + pairs * 2 * PER_LEG;
      const vert = (k, from = D) => [from[k * STRIDE], from[k * STRIDE + 1], from[k * STRIDE + 2], D[k * STRIDE + 26]];
      /** Rows of round things: four vertices each, a quarter apart. */
      const rowsOf = (list) => list.flatMap((q) => Array.from({ length: q.r + 1 }, (_, j) => [0, 1, 2, 3].map((e) => vert(q.start + j * (q.c + 1) + Math.round(e * q.c / 4)))));
      const round = w.grids.filter((q) => q.c > 3 && q.r > 3);
      const legs = Array.from({ length: pairs * 2 }, (_, i) => rowsOf(round.filter((q) => q.bone >= LEGS + i * PER_LEG && q.bone < LEGS + (i + 1) * PER_LEG - 0.0005 + (PER_LEG === 2 ? 0 : 0))));
      const feelers = [0, 1].map((e) => rowsOf(round.filter((q) => q.bone >= legEnd + e * 7 && q.bone < legEnd + (e + 1) * 7)));
      const body = w.grids[0], bw = body.c + 1;
      const uppers = [], plates = [];
      for (const q of w.grids.slice(1)) {
        if (q.leg || !(q.bone >= 0 && q.bone < LEGS)) continue;
        const n = (q.c + 1) * (q.r + 1);
        for (let k = 0; k < n; k++) { uppers.push(vert(q.start + k)); uppers.push(vert(q.start + k, shut.data)); }
        if (kind === 'plated' && q.c === 26) plates.push([D, shut.data].flatMap((from) => [0.3, 0.7].map((f) => Array.from({ length: 27 }, (_, k) => vert(q.start + Math.round(q.r * f) * 27 + k, from)))));
      }
      const thin = Math.max(1, Math.ceil(uppers.length / 4000));
      const upper = uppers.filter((_, k) => k % thin === 0);
      const x0 = vert(body.start)[0], len = x0 - vert(body.start + bw * body.r)[0];
      /** The skin's radius by place along and angle from the back. */
      const skinAt = (x, y, z) => {
        const v = (x0 - x) / len; if (v <= 0.02 || v >= 0.98) return 0;
        const j = Math.round(v * body.r) * bw, u = Math.round(((Math.atan2(z, y) / (2 * Math.PI)) % 1 + 1) % 1 * body.c), p = vert(body.start + j + u);
        return Math.hypot(p[1], p[2]);
      };
      const R = boneRows, carry = (p, out, o = 0) => {
        const i = Math.floor(p[3]), f = p[3] - i, a = i * 3, b = Math.min(a + 3, R.length - 3);
        for (let k = 0; k < 3; k++) { const m = R[a + k], n = f > 0 ? R[b + k] : m; out[o + k] = (m.x * p[0] + m.y * p[1] + m.z * p[2] + m.w) * (1 - f) + (n.x * p[0] + n.y * p[1] + n.z * p[2] + n.w) * f; }
        return out;
      };
      const N = 22, corner = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
      /** A limb as `N` balls set evenly along it, from its woven rows: x, y, z, radius. */
      const limb = (rows, out) => {
        const c = rows.map((row) => {
          row.forEach((p, k) => carry(p, corner[k]));
          const m = [0, 1, 2].map((k) => (corner[0][k] + corner[1][k] + corner[2][k] + corner[3][k]) / 4);
          return [...m, corner.reduce((q, v) => q + Math.hypot(v[0] - m[0], v[1] - m[1], v[2] - m[2]), 0) / 4];
        });
        const at = [0]; for (let k = 1; k < c.length; k++) at.push(at[k - 1] + Math.hypot(c[k][0] - c[k - 1][0], c[k][1] - c[k - 1][1], c[k][2] - c[k - 1][2]));
        const L = at.at(-1); let k = 1;
        for (let i = 0; i < N; i++) { const q = L * i / (N - 1); while (k < c.length - 1 && at[k] < q) k++; const f = Math.min(1, Math.max(0, (q - at[k - 1]) / Math.max(at[k] - at[k - 1], 1e-9))); for (let e = 0; e < 4; e++) out[i * 4 + e] = c[k - 1][e] * (1 - f) + c[k][e] * f; }
        return L;
      };
      const worst = {}, over = {}, when = {}; for (const k of FIELDS) { worst[k] = 0; over[k] = 0; when[k] = 0; }
      const L = Array.from({ length: pairs * 2 }, () => new Float64Array(N * 4)), F = new Float64Array(N * 4), out = [0, 0, 0];
      const tips = legs.map((rows) => rows.at(-1)), was = tips.map(() => null), stood = tips.map(() => null);
      let looks = 0, slip = 0, hung = 0, frames = 0, step = 0, kick = 0, stepAt = 0, kickAt = 0, short = 9, long = 0, rest = null;
      const inverse = (i) => { const a = R[i * 3], b = R[i * 3 + 1], c = R[i * 3 + 2], d = a.x * (b.y * c.z - b.z * c.y) - a.y * (b.x * c.z - b.z * c.x) + a.z * (b.x * c.y - b.y * c.x);
        return [(b.y * c.z - b.z * c.y) / d, (a.z * c.y - a.y * c.z) / d, (a.y * b.z - a.z * b.y) / d, (b.z * c.x - b.x * c.z) / d, (a.x * c.z - a.z * c.x) / d, (a.z * b.x - a.x * b.z) / d, (b.x * c.y - b.y * c.x) / d, (a.y * c.x - a.x * c.y) / d, (a.x * b.y - a.y * b.x) / d, a.w, b.w, c.w]; };
      const T = Math.round(seconds * 60), touches = [0.3, 0.7].map((f) => Math.round(T * f));
      species.animate(0, 0);
      for (let f = 1; f <= T; f++) {
        const t = f / 60, since = Math.min(99, ...touches.filter((q) => f >= q).map((q) => (f - q) / 60));
        sway.tap.value.set(since, Math.max(0, 1 - since / 3), 0, 0);
        species.animate(t, 1 / 60);
        for (let i = 0; i < tips.length; i++) {
          const p = [0, 0, 0]; for (const c of tips[i]) { carry(c, out); for (let k = 0; k < 3; k++) p[k] += out[k] / 4; }
          const b = was[i];
          if (!p.every(Number.isFinite)) throw new Error(`${s.key}: not a number at ${t}`);
          if (b) {
            const v = [p[0] - b[0], p[1] - b[1], p[2] - b[2]], d = Math.hypot(...v) / len * 100;
            if (d > step) { step = d; stepAt = t; }
            if (b[3]) { const a = Math.hypot(v[0] - b[3][0], v[1] - b[3][1], v[2] - b[3][2]) / len * 100; if (a > kick) { kick = a; kickAt = t; } }
            p[3] = v;
            if (species.gauge ? species.gauge.legs[i].standing : Math.abs(v[1]) < 1e-6) { stood[i] ??= b; slip = Math.max(slip, Math.hypot(p[0] - stood[i][0], p[2] - stood[i][2]) / len * 100); if (p[1] - footing.groundAt(p[0], p[2]) > 0.02 * len) hung++; } else stood[i] = null;
            frames++;
          }
          was[i] = p;
        }
        if (f % 6) continue;
        looks++;
        const seen = {}; for (const k of FIELDS) seen[k] = 0;
        const note = (k, d) => { if (d > seen[k]) seen[k] = d; };
        const lengths = legs.map((rows, i) => limb(rows, L[i]));
        rest ??= lengths; lengths.forEach((l, i) => { const q = l / legs[i].rest || 0; if (q) { short = Math.min(short, q); long = Math.max(long, q); } });
        for (const [i, rows] of legs.entries()) legs[i].rest ??= restLength(rows);
        const back = Array.from({ length: LEGS }, (_, i) => inverse(i));
        const clear = Math.ceil(N * 0.3), socket = Math.ceil(N * 0.15);
        for (let i = 0; i < L.length; i++) {
          const a = L[i];
          for (const [j, name] of [[i + 2, 'near'], [i + 4, 'near'], [i ^ 1, 'across'], [(i ^ 1) + 2, 'across']]) {
            const b = L[j]; if (!b || (name === 'across' && j < i && j !== (i ^ 1) + 2)) continue;
            for (let p = clear; p < N; p++) for (let q = clear; q < N; q++) {
              const x = a[p * 4] - b[q * 4], y = a[p * 4 + 1] - b[q * 4 + 1], z = a[p * 4 + 2] - b[q * 4 + 2], r = a[p * 4 + 3] + b[q * 4 + 3], d2 = x * x + y * y + z * z;
              if (d2 < r * r) note(name, r - Math.sqrt(d2));
            }
          }
          const v = (0.1 + 0.8 * ((i >> 1) + 0.5) / pairs) * (LEGS - 1);
          for (let p = 0; p < N; p++) {
            const x = a[p * 4], y = a[p * 4 + 1], z = a[p * 4 + 2], r = a[p * 4 + 3];
            note('soil', footing.groundAt(x, z) - (y - r));
            if (p < socket) continue;
            let best = 9, m = null;
            for (let k = Math.max(0, Math.floor(v) - 4); k <= Math.min(LEGS - 1, Math.floor(v) + 5); k++) {
              const e = back[k], X = x - e[9], Y = y - e[10], Z = z - e[11], q = [e[0] * X + e[1] * Y + e[2] * Z, e[3] * X + e[4] * Y + e[5] * Z, e[6] * X + e[7] * Y + e[8] * Z];
              const off = Math.abs(q[0] - (x0 - len * k / (LEGS - 1))); if (off < best) { best = off; m = q; }
            }
            if (p >= clear) note('skin', skinAt(...m) - (Math.hypot(m[1], m[2]) - r));
            for (const plate of plates) for (const row of plate) {
              if (Math.abs(row[13][0] - m[0]) > len / pairs * 0.6) continue;
              for (let k = 0; k < 26; k++) { const [, y0, z0] = row[k], [, y1, z1] = row[k + 1]; if ((z0 - m[2]) * (z1 - m[2]) <= 0 && z0 !== z1) { const h = y0 + (y1 - y0) * (m[2] - z0) / (z1 - z0); if (h > -0.6 * Math.abs(z0) || true) note('plate', m[1] + r > h && m[1] < h + 3 * r ? m[1] + r - h : 0); } }
            }
          }
        }
        for (const rows of feelers) if (rows.length) { limb(rows, F); for (let p = 4; p < N; p++) note('feeler', footing.groundAt(F[p * 4], F[p * 4 + 2]) - (F[p * 4 + 1] - F[p * 4 + 3])); }
        for (let j = 6; j < body.r - 6; j += 4) for (const e of [0.4, 0.5, 0.6]) { carry(vert(body.start + j * bw + Math.round(e * body.c)), out); note('belly', footing.groundAt(out[0], out[2]) - out[1]); }
        if (looks % 5 === 0) for (const p of upper) {
          carry(p, out);
          note('fringe', footing.groundAt(out[0], out[2]) - out[1]);
          const mid = ((p[3] / (LEGS - 1) - 0.1) / 0.8) * pairs - 0.5;
          for (let i = Math.max(0, Math.round(mid) - 2); i <= Math.min(pairs - 1, Math.round(mid) + 2); i++) for (const e of [0, 1]) {
            const a = L[i * 2 + e];
            for (let q = socket; q < N; q++) { const x = a[q * 4] - out[0], y = a[q * 4 + 1] - out[1], z = a[q * 4 + 2] - out[2], r = a[q * 4 + 3], d2 = x * x + y * y + z * z; if (d2 < r * r) note('upper', r - Math.sqrt(d2)); }
          }
        }
        for (const k of FIELDS) { const d = seen[k] / len * 100; if (d > worst[k]) { worst[k] = d; when[k] = t; } if (d > 1) over[k]++; }
      }
      function restLength(rows) { let l = 0, b = null; for (const r of rows) { const m = [0, 1, 2].map((k) => (r[0][k] + r[1][k] + r[2][k] + r[3][k]) / 4); if (b) l += Math.hypot(m[0] - b[0], m[1] - b[1], m[2] - b[2]); b = m; } return l; }
      return { worst, over, when, looks, slip, hung: hung / frames, step, kick, stepAt, kickAt, short, long };
    }
  } finally { await vite.close(); }
  process.disconnect();
}
