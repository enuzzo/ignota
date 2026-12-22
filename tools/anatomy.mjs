/**
 * Checks the modelled animals without a browser: every number finite, how many vertices, how long to build.
 *
 *   node tools/anatomy.mjs [family,family...] [--count=40]
 */
import { createServer } from 'vite';

const args = process.argv.slice(2);
const want = args.find((a) => !a.startsWith('--'))?.split(',');
const count = Number(args.find((a) => a.startsWith('--count='))?.split('=')[1] ?? 40);
globalThis.location ??= { search: '' };
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let bad = 0;
try {
  const load = (path) => vite.ssrLoadModule(path);
  const [{ buildPlan }, { fromSeed, planOf }, { category }, { tissueMesh }, { creatureKey }] = await Promise.all([
    load('/src/creature/plans.ts'), load('/src/genome/genome.ts'), load('/src/genome/collection.ts'), load('/src/creature/anatomy.ts'), load('/src/creature/coat.ts')]);
  const seen = {};
  for (let seed = 1000003; seed < 1000003 + 17 * 9000; seed += 17) {
    const genome = fromSeed(seed);
    if (genome.habitat.kind === 'micro' || planOf(genome) === 'flora') continue;
    const key = category(genome), form = (seen[key] ??= { n: 0, most: 0, sum: 0, ms: 0, forms: {} });
    if ((want && !want.includes(key)) || form.n >= count) continue;
    const t = performance.now();
    let plan, mesh;
    try {
      plan = buildPlan(genome, creatureKey(genome));
      if (!plan.tissue) continue;
      mesh = tissueMesh(plan.body);
    } catch (error) { bad++; console.log(key, seed, String(error.stack).split('\n').slice(0, 3).join(' ')); form.n++; continue; }
    const array = mesh.getAttribute('position').data.array, at = array.findIndex((v) => !Number.isFinite(v)), v = array.length / 26;
    form.n++; form.sum += v; form.most = Math.max(form.most, v); (form.by ??= {})[plan.oddity] = Math.max(form.by?.[plan.oddity] ?? 0, Math.round(v / 1000)); form.ms = Math.max(form.ms, performance.now() - t);
    form.forms[plan.oddity] = (form.forms[plan.oddity] ?? 0) + 1;
    if (at >= 0) {
      bad++;
      let part = 0, end = 0;
      for (; part < plan.body.parts.length; part++) { const p = plan.body.parts[part]; end += (p.rows + 1) * (p.sides + 1); if (at / 26 < end) break; }
      console.log(key, seed, plan.oddity, 'not finite: part', part, 'slot', at % 26);
    }
  }
  for (const [key, f] of Object.entries(seen)) if (f.sum) console.log(key, `${f.n} animals, vertices mean ${Math.round(f.sum / f.n)} most ${f.most}, slowest ${Math.round(f.ms)} ms`, JSON.stringify(f.forms), "thousands at most", JSON.stringify(f.by));
} finally {
  await vite.close();
}
process.exit(bad ? 1 : 0);
