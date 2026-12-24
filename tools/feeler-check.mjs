/**
 * How deep a feeler of the land goes under what counts as ground (logs and stones too), and its largest step in one frame.
 *
 *   node tools/feeler-check.mjs <walker|crawler> <count|seed,seed> [seconds=60] [from=0]
 *
 * `from` starts the clock later: a phase written as time by a changing rate only runs wild on a page left open for minutes.
 */
const [family, which, secs] = process.argv.slice(2), seconds = Number(secs ?? 60), root = process.cwd();
const { createServer } = await import(root + '/node_modules/vite/dist/node/index.js');
globalThis.location ??= { search: '' }; globalThis.fetch = () => new Promise(() => {});
const vite = await createServer({ root, server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
const [{ buildCreature }, { fromSeed }, { category }, { TERRA }, { Seed }, { Weave, STRIDE }, { boneRows }, { sway }, { groundAt }, { whole }] = await Promise.all(['/src/creature/creature.ts', '/src/genome/genome.ts', '/src/genome/collection.ts', '/src/flora/terra/index.ts', '/src/flora/terra/seed.ts', '/src/flora/terra/weave.ts', '/src/flora/terra/living.ts', '/src/motion/sway.ts', '/src/flora/terra/footing.ts', '/src/slices.ts'].map((p) => vite.ssrLoadModule(p)));
let seeds = which.split(',').map(Number);
if (seeds.length === 1 && seeds[0] < 5000) { const n = seeds[0]; seeds = []; for (let s = 1000003; seeds.length < n; s += 17) { const g = fromSeed(s); if (g.habitat.kind === 'terrestrial' && category(g) === family) seeds.push(s); } }
const lines = [];
for (const seed of seeds) {
  const g = fromSeed(seed); sway.tap.value.set(99, 0, 99, 0); buildCreature(g).dispose();
  const sp = TERRA[family](new Seed(g)), w = new Weave(); whole(sp.draw(w, 0));
  const legs = sp.gauge.legs, hi = Math.max(...legs.map((l) => l.first + l.joints)), A = w.data, pick = [];
  for (let i = 0; i < w.count; i += 7) { const b = A[i * STRIDE + 26]; if (b >= hi && b < hi + 14) pick.push(i); }
  const pos = (i, P) => { const o = i * STRIDE, b = A[o + 26], r = Math.floor(b), t = b - r; for (let k = 0; k < 3; k++) { const m = boneRows[r * 3 + k], q = boneRows[(r + 1) * 3 + k] ?? m, v = (e) => e.x * A[o] + e.y * A[o + 1] + e.z * A[o + 2] + e.w; P[k] = v(m) * (1 - t) + v(q) * t; } return P; };
  // The tip of each: the vertex with the highest bone value in each half.
  const tip = [0, 1].map((e) => pick.filter((i) => Math.floor((A[i * STRIDE + 26] - hi) / 7) === e).sort((a, b) => A[b * STRIDE + 26] - A[a * STRIDE + 26])[0]);
  sp.animate(0, 0); const P = [0, 0, 0], old = tip.map((i) => [...pos(i, P)]); let most = 0, deep = 0, looks = 0, step = 0, at = 0, big = 0;
  const from = Number(process.argv[5] ?? 0); for (let f = 1; f <= seconds * 60; f++) {
    sp.animate(from + f / 60, 1 / 60);
    if (f > 5) tip.forEach((i, e) => { pos(i, P); const d = Math.hypot(P[0] - old[e][0], P[1] - old[e][1], P[2] - old[e][2]); if (d > step) { step = d; at = f / 60; } if (d > 0.15) big++; old[e] = [...P]; }); else tip.forEach((i, e) => { old[e] = [...pos(i, P)]; });
    if (f % 12) continue; looks++; let m = 0; for (const i of pick) { pos(i, P); m = Math.max(m, groundAt(P[0], P[2]) - P[1]); } most = Math.max(most, m); deep += m > 0.05;
  }
  lines.push({ seed, share: 100 * deep / looks, most, step, at, big });
}
for (const l of [...lines].sort((a, b) => b.share - a.share).slice(0, 6)) console.log(l.seed, `deep ${l.share.toFixed(0)}% most ${l.most.toFixed(2)} step ${l.step.toFixed(2)}@${l.at.toFixed(1)} jumps ${l.big}`);
console.log(`${family} ${lines.length}: under the ground >5% of looks: ${lines.filter((l) => l.share > 5).length}; deepest ${Math.max(...lines.map((l) => l.most)).toFixed(2)}; largest step ${Math.max(...lines.map((l) => l.step)).toFixed(2)}; steps over .15: ${lines.reduce((a, l) => a + l.big, 0)}`);
await vite.close(); process.exit(0);
