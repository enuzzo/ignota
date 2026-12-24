/**
 * An anchored animal stands on its ground, not in it: builds specimens without a browser, sets each down as the page
 * does (src/creature/holdfast.ts), pours its rock or its sand (src/render/reefShape.ts) and measures which share of the
 * animal's own vertices is under the sand or inside the rock.
 *
 *   node tools/standing.mjs [family,family...] [--count=60] [--jobs=2] [--seeds=1,2,3] [--top=20] [--save=rows.jsonl]
 *
 * Families are the keys of src/genome/collection.ts, those that hold on to something by default; --count is of
 * specimens built in each. The stone an animal came with and the small life on it are not counted: rock may cover them.
 * Of some colonies no single animal may be all but covered either: a scrap of it would lie on the sand (SCRAP).
 * Exit code 1 when more than half of an animal is out of sight (or more than DEEP allows its kind), or when a kind that
 * holds on was not met.
 */
import { fork } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), flag = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const HOLDING = ['basket', 'tube', 'trumpet', 'serpulid', 'frond', 'urchin', 'knot', 'bell'];
const named = args.find((a) => !a.startsWith('--')), want = named?.split(',') ?? HOLDING;
const count = Number(flag('count', 60)), jobs = Number(flag('jobs', 2)), top = Number(flag('top', 20)), save = flag('save');

/** Kinds that may be deeper than half, how deep, and why. */
const DEEP = {
  'urchin heart': [0.8, 'it ploughs through the sand, only its back shows'],
  'basket glass': [0.75, 'the young of a colony that grew low on a wall are under the sand, the eldest stands clear'],
};
/** Colonies where an animal this deep is a scrap on the sand. Not the felt anemones: they live in it, only the crown shows. */
const SCRAP = { 'basket glass': 0.9 };
const limit = (kind) => DEEP[kind]?.[0] ?? 0.5;

if (process.send) await work(Number(flag('job', 0)));
else await lead();

async function lead() {
  const rows = [], errors = [], kinds = new Set(), self = fileURLToPath(import.meta.url);
  if (save) writeFileSync(save, '');
  const codes = await Promise.all(Array.from({ length: jobs }, (_v, job) => new Promise((done) => {
    const child = fork(self, [...args, `--job=${job}`]);
    child.on('message', (row) => {
      if (row.kinds) return row.kinds.forEach((k) => kinds.add(k));
      (row.error ? errors : rows).push(row);
      if (save) appendFileSync(save, `${JSON.stringify(row)}\n`);
    });
    child.on('exit', done);
  })));
  rows.sort((a, b) => b.under - a.under);
  const by = {}, bad = rows.filter((r) => r.under > limit(r.kind) || r.scraps.length), share = (x) => `${Math.round(100 * x)}%`;
  for (const e of errors) console.log(`FAILS ${e.seed} ${e.error}`);
  for (const r of bad.slice(0, top)) console.log(`${r.seed.padEnd(11)} ${r.kind}, grown on: ${r.habit}, set on: ${r.place}  ${share(r.under)} out of sight${r.scraps.length ? `, scraps of ${r.scraps.map((x) => `number ${x.who} (${share(x.under)} hidden)`).join(', ')}` : ''}`);
  if (bad.length > top) console.log(`... ${bad.length - top} more`);
  for (const r of rows) (by[`${r.kind}, ${r.habit}, ${r.place}`] ??= []).push(r);
  console.log('\nkind, grown on, set on: seeds, out of sight at the median and at most');
  for (const [name, seen] of Object.entries(by).sort()) {
    const deep = seen.filter((r) => r.under > limit(r.kind)).length;
    console.log(`${name}: ${seen.length}, ${share(seen[seen.length >> 1].under)}, ${share(seen[0].under)}${deep ? `  <- ${deep} too deep` : ''}`);
  }
  for (const [kind, [most, why]] of Object.entries(DEEP)) {
    const n = rows.filter((r) => r.kind === kind && r.under > 0.5).length;
    if (n) console.log(`ALLOWED: ${n} ${kind} deeper than half, up to ${share(most)}: ${why}`);
  }
  const met = new Set(rows.map((r) => r.kind)), missed = flag('seeds') || named ? [] : [...kinds].filter((k) => !met.has(k));
  if (missed.length) console.log(`NOT MET, raise --count: ${missed.join(', ')}`);
  console.log(`${rows.length} anchored specimens, ${bad.length} too deep, ${errors.length} fail`);
  process.exit(bad.length || errors.length || missed.length || !rows.length || codes.some((c) => c !== 0) ? 1 : 0);
}

async function work(job) {
  process.on('disconnect', () => process.exit());
  const { createServer } = await import('vite');
  globalThis.location ??= { search: '' };
  globalThis.fetch = () => new Promise(() => {});
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  try {
    const [{ buildCreature }, { fromSeed }, { category }, { settle, HOLDERS }, { shapePlace, heightAt }, { whole }] = await Promise.all(
      ['/src/creature/creature.ts', '/src/genome/genome.ts', '/src/genome/collection.ts', '/src/creature/holdfast.ts', '/src/render/reefShape.ts', '/src/slices.ts'].map((p) => vite.ssrLoadModule(p)));
    if (HOLDERS) process.send({ kinds: HOLDERS });
    for (const seed of flag('seeds') ? flag('seeds').split(',').filter((_s, i) => i % jobs === job) : walk()) {
      try {
        const genome = fromSeed(Number(seed)), creature = buildCreature(genome), hold = whole(settle(genome, creature));
        if (hold) process.send({ seed: String(seed), kind: creature.family, habit: creature.parts?.[0].habit ?? 'nothing', place: hold.order.place, ...under(creature, hold) });
        creature.dispose?.();
      } catch (e) { process.send({ seed: String(seed), error: String(e.stack).split('\n').slice(0, 3).map((l) => l.trim()).join(' ') }); }
    }
    /** Share of the animal's vertices below the height of its ground, along the way out of the rock. */
    function under(creature, { order, pose }) {
      const shape = whole(shapePlace({ ...order, sides: 72 })), { array: data, stride } = creature.space.children[0].geometry.getAttribute('position').data;
      const { o, x, y, z } = order, centre = creature.space.position, v = centre.clone();
      const each = [];
      let all = 0, deep = 0, first = 0;
      for (const part of creature.parts) {
        const n = (part.rows + 1) * (part.sides + 1), stone = data[(first + (n >> 1)) * stride + 25] < -0.5;
        const mine = (each[part.who ?? 0] ??= { all: 0, deep: 0 });
        if (!stone && !part.lodger && !part.out) for (let i = first; i < first + n && (i + 1) * stride <= data.length; i += 7) {
          v.fromArray(data, i * stride).add(centre).applyQuaternion(pose);
          const a = v.x - o[0], b = v.y - o[1], c = v.z - o[2], along = (w) => a * w[0] + b * w[1] + c * w[2];
          all++; mine.all++;
          if (along(y) < heightAt(shape.height, shape.grid, along(x), along(z))) { deep++; mine.deep++; }
        }
        first += n;
      }
      const alone = each.map((e, who) => ({ who, under: e.deep / Math.max(e.all, 1) })).filter((e) => e);
      return { under: deep / Math.max(all, 1), out: creature.parts.some((q) => q.out), alone: alone.map((e) => +e.under.toFixed(3)), scraps: alone.filter((e) => e.who && e.under > (SCRAP[creature.family] ?? 1) && e.under < 1) };
    }
    /** The common seeds of the page, as in tools/builds.mjs. */
    function* walk() {
      const tally = {};
      for (let seed = 1000003; seed < 1000003 + 400000 * 17; seed += 17) {
        const genome = fromSeed(seed);
        if (genome.habitat.kind !== 'aquatic') continue;
        const family = category(genome), n = (tally[family] = (tally[family] ?? 0) + 1);
        if (want.includes(family) && n <= count && n % jobs === job) yield seed;
        if (want.every((f) => tally[f] >= count)) return;
      }
    }
  } finally { await vite.close(); }
  process.disconnect();
}
