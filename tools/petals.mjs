// Proves that no lantern petal passes through another: over many seeds and every phase of the
// breathing, the posed petals are tested triangle against triangle (src/flora/clash.ts). Petals
// may overlap; they may never cross. Exits 1 on any crossing, so `npm run build` fails.
//
//   node tools/petals.mjs [--seeds=48] [--phases=10] [--from=1000000]
//
// Four processes share the seeds (--shard=0 to 3 runs one share alone).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? Number(hit.split('=')[1]) : fallback;
};
const wanted = arg('seeds', 48), phases = arg('phases', 10), from = arg('from', 1000000);

const shard = arg('shard', -1), SHARDS = 4;
if (shard < 0) {
  const codes = await Promise.all(Array.from({ length: SHARDS }, (_, i) => new Promise((done) => {
    spawn(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2), `--shard=${i}`], { stdio: 'inherit' }).on('exit', (code) => done(code ?? 1));
  })));
  process.exit(codes.some(Boolean) ? 1 : 0);
}

// The modules read a few page globals at load (query flags); an empty page is enough here.
globalThis.location ??= new URL('http://localhost/');
globalThis.window ??= globalThis;

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
let failed = 0;
try {
  const { fromSeed, planOf, planPlace } = await vite.ssrLoadModule('/src/genome/genome.ts');
  const { landFamily } = await vite.ssrLoadModule('/src/genome/landFamilies.ts');
  const { FLORA_FAMILIES, lanternPetals } = await vite.ssrLoadModule('/src/flora/garden.ts');
  const { crossings } = await vite.ssrLoadModule('/src/flora/clash.ts');
  // The same choice of family as creature.ts makes.
  const familyOf = (g) => FLORA_FAMILIES[Math.min(Math.floor(planPlace(g.plan, g.habitat) * FLORA_FAMILIES.length), FLORA_FAMILIES.length - 1)];
  const seeds = [];
  for (let s = from; seeds.length < wanted && s < from + 100000; s++) {
    const g = fromSeed(s);
    if (planOf(g) === 'flora' && !landFamily(g) && familyOf(g) === 'lantern') seeds.push(s);
  }
  const started = performance.now();
  let poses = 0;
  for (const seed of seeds.filter((_, i) => i % SHARDS === shard)) {
    const genome = fromSeed(seed);
    for (let k = 0; k < phases; k++) {
      // The breathing has a ten second period; sample it evenly, off the integer seconds.
      const t = 0.37 + (k / phases) * 10;
      const hits = crossings(lanternPetals(genome, t), 0.02);
      poses++;
      if (hits > 0) {
        failed++;
        console.log(`  crossing: seed ${seed}, t ${t.toFixed(2)} s, ${hits} triangle pairs`);
      }
    }
  }
  const ms = performance.now() - started;
  console.log(`petals ${shard + 1}/${SHARDS}: ${seeds.length} lantern seeds x ${phases} phases, this share ${poses} poses, ${failed} with crossings (${(ms / 1000).toFixed(1)} s)`);
  if (seeds.length === 0) { console.log('petals: no lantern seed found'); failed = 1; }
} finally {
  await vite.close();
}
process.exit(failed ? 1 : 0);
