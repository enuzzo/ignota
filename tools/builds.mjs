/**
 * Builds many specimens of every family without a browser, as the page does (creature.ts), and lists the
 * seeds that throw or carry a number that is not finite. Each one is hashed, vertices and instances alike:
 * with a record of an earlier version it also proves that the seeds which already grew grow the same.
 *
 *   node tools/builds.mjs [aquatic|micro|terrestrial|all] [family,family...] [--count=200] [--jobs=6]
 *                         [--crosses] [--save=before.json] [--against=before.json] [--seeds=1,2,3x4]
 *
 * With --crosses every specimen is the child of two seeds, written 1x2. Families are the keys of src/genome/collection.ts. Exit code 1 when a seed fails or has changed.
 */
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), plain = args.filter((a) => !a.startsWith('--'));
const flag = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const HABITATS = ['aquatic', 'micro', 'terrestrial', 'all'];
const habitat = HABITATS.includes(plain[0]) ? plain.shift() : 'aquatic', want = plain[0]?.split(',');
const count = Number(flag('count', 200)), jobs = Number(flag('jobs', 6));

/** First seed and stride of every range the page draws from (newSeed in genome.ts): common, umbra, pisces, microscope. */
const RANGES = [[1000003, 17], [2000000011, 977], [2020000011, 977], [1000004821, 977], [2100004821, 977], [2120004821, 977], [2130004821, 977]];

if (process.send) await work(Number(flag('job', 0)));
else await lead();

async function lead() {
  const rows = [], self = fileURLToPath(import.meta.url);
  const codes = await Promise.all(Array.from({ length: jobs }, (_v, job) => new Promise((done) => {
    const child = fork(self, [...args, `--job=${job}`]);
    child.on('message', (row) => rows.push(row));
    child.on('exit', done);
  })));
  rows.sort((a, b) => parseInt(a.seed) - parseInt(b.seed) || (a.seed < b.seed ? -1 : 1));
  const old = flag('against') ? JSON.parse(readFileSync(flag('against'), 'utf8')) : null;
  const families = {}, record = {};
  let bad = 0, same = 0, changed = 0, mended = 0;
  for (const r of rows) {
    const f = (families[r.family] ??= { n: 0, bad: 0, ms: 0 });
    f.n++; f.ms = Math.max(f.ms, r.ms); record[r.seed] = r.error ? null : r.hash;
    if (r.error) { f.bad++; bad++; console.log(`FAILS ${r.family} ${r.seed} ${r.error}`); }
    if (old && r.seed in old && !r.error) {
      if (old[r.seed] === null) mended++;
      else if (old[r.seed] === r.hash) same++;
      else { changed++; console.log(`CHANGED ${r.family} ${r.seed}`); }
    }
  }
  for (const [name, f] of Object.entries(families).sort()) console.log(`${name}: ${f.bad} of ${f.n} fail, slowest ${Math.round(f.ms)} ms${flag('seeds') || f.n >= count ? '' : ` (no more than ${f.n} found, ${count} asked)`}`);
  console.log(`${rows.length} specimens, ${bad} fail${old ? `; against ${flag('against')}: ${same} identical, ${mended} mended, ${changed} changed` : ''}`);
  if (flag('save')) writeFileSync(flag('save'), JSON.stringify(record));
  process.exit(bad || changed || !rows.length || codes.some((c) => c !== 0) ? 1 : 0);
}

async function work(job) {
  const { createServer } = await import('vite');
  globalThis.location ??= { search: '' };
  // The photographed skins are pictures, not form: they never arrive here.
  globalThis.fetch = () => new Promise(() => {});
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  try {
    const [{ buildCreature }, { fromSeed, cross }, { category, microForm }] = await Promise.all(
      ['/src/creature/creature.ts', '/src/genome/genome.ts', '/src/genome/collection.ts'].map((p) => vite.ssrLoadModule(p)));
    const tally = {};
    for (const [seed, genome, family] of flag('seeds') ? listed() : args.includes('--crosses') ? pairs() : walk()) {
      const at = performance.now();
      let hash, error;
      try { ({ hash, error } = digest(buildCreature(genome))); }
      catch (e) { error = String(e.stack).split('\n').slice(0, 3).map((l) => l.trim().replace(/\(?\/.*\/src\//, '(src/')).join(' '); }
      process.send({ seed, family, hash, error, ms: performance.now() - at });
    }
    function* listed() { for (const [i, s] of flag('seeds').split(',').entries()) if (i % jobs === job) { const [a, b] = s.split('x').map(Number), g = b === undefined ? fromSeed(a) : cross(a, b); yield [s, g, name(g)]; } }
    function name(g) { return g.habitat.kind === 'micro' ? microForm(g) : category(g); }
    /** Every process walks the same seeds and builds its own share of each family. */
    function* walk() {
      for (const [first, step] of RANGES) for (let i = 0, hits = 0; i < 400000; i++) {
        if (i > 400 && !hits) break;
        // Enough of every family met here, and room for the rare ones to show up.
        if (i > 20000 && Object.values(tally).every((n) => n >= count)) break;
        const seed = first + i * step, g = fromSeed(seed);
        if (habitat !== 'all' && g.habitat.kind !== habitat) continue;
        hits++;
        if (mine(name(g))) yield [String(seed), g, name(g)];
        if (want && want.every((f) => tally[f] >= count)) return;
      }
    }
    /** Children of two seeds of the habitat, near and far kin alike. */
    function* pairs() {
      const pool = [];
      for (const [first, step] of RANGES) for (let i = 0, n = 0; i < 40000 && n < (first === RANGES[0][0] ? 6000 : 400); i++) {
        const seed = first + i * step;
        if (habitat === 'all' || fromSeed(seed).habitat.kind === habitat) { pool.push(seed); n++; }
      }
      for (let k = 0; k < 120000; k++) {
        const a = pool[(k * 7919) % pool.length], b = pool[(k * 104729 + Math.floor(k / pool.length) + 1) % pool.length], g = cross(a, b);
        if (a !== b && mine(name(g))) yield [`${a}x${b}`, g, name(g)];
        if (want && want.every((f) => tally[f] >= count)) return;
      }
    }
    /** Counts a specimen of a family; true when it is wanted and falls to this process. */
    function mine(family) {
      if (want && !want.includes(family)) return false;
      const n = (tally[family] = (tally[family] ?? 0) + 1);
      return n <= count && n % jobs === job;
    }
  } finally { await vite.close(); }
  process.disconnect();
}

/** One number for everything a specimen is drawn from. */
function digest(creature) {
  const sum = createHash('sha1'), seen = new Set();
  let error;
  const take = (label, a) => {
    if (!a || seen.has(a)) return;
    seen.add(a);
    if (a instanceof Float32Array) { const i = a.findIndex((v) => !Number.isFinite(v)); if (i >= 0) error ??= `not finite: ${label} at ${i}`; }
    sum.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  };
  const root = creature.group ?? creature.object ?? creature.space ?? Object.values(creature).find((v) => v?.isObject3D);
  root.traverse((o) => {
    if (!o.geometry) return;
    for (const [key, a] of Object.entries(o.geometry.attributes)) take(key, a.data?.array ?? a.array);
    take('index', o.geometry.index?.array); take('instances', o.instanceMatrix?.array);
    o.geometry.dispose();
  });
  if (!seen.size) error = 'nothing was drawn';
  return { hash: sum.digest('hex').slice(0, 16), error };
}
