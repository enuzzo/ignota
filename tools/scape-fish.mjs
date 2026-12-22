// Do the fish of the collection stay alive and out of the stone? Each tank is built and swum on the CPU for a minute.
//   node tools/scape-fish.mjs [id,id] [seconds]
import { createServer } from 'vite';
globalThis.location = new URL('http://localhost/?aquarium');
globalThis.window ??= globalThis;
globalThis.self ??= globalThis;
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', cacheDir: 'node_modules/.vite-scape-fish', optimizeDeps: { noDiscovery: true } });
let failed = 0;
try {
  const load = (p) => vite.ssrLoadModule('/src/aquarium/' + p);
  const [{ collection }, { openTank }, { stream }, { feeder }] = [await load('scapes/list.ts'), await load('scapes/open.ts'), await load('nature/stream.ts'), await load('feed.ts')];
  const only = (process.argv[2] ?? 'all') === 'all' ? undefined : process.argv[2].split(','), seconds = Number(process.argv[3] ?? 60);
  for (const { id } of collection) {
    if (only && !only.includes(id)) continue;
    const t = performance.now(), { scape, build } = await openTank(id), nature = build();
    // The ground must have a height everywhere a fish may ask for it, a little past the glass too.
    const holes = [];
    for (let x = -6.4; x <= 6.4; x += 0.04) for (let z = -3; z <= 3; z += 0.04) if (!Number.isFinite(nature.terrain(x, z))) holes.push([x, z].map((v) => +v.toFixed(2)));
    if (holes.length) { failed++; console.log(id, 'no height at', holes.length, 'points, such as', JSON.stringify(holes.slice(0, 6))); }
    // Fed after ten seconds: they must find the food in every tank too.
    let bites = 0, lands = 0;
    const food = feeder(4821, nature.terrain, (x, y, z, out) => out.set(0.05 * Math.sin(y + z), 0.01, 0.03 * Math.cos(x)), { land: () => lands++, bite: () => bites++ });
    const school = stream(4821, 'rummy', nature.terrain, nature.front, undefined, [], scape.people, undefined, food);
    const n = school.fish.length;
    let sick = -1, inside = 0, looks = 0;
    const who = {};
    for (let i = 0; i < seconds * 30 && sick < 0; i++) {
      if (i === 300) food.pinch(undefined, undefined, Math.round(Math.min(72, 26 + 0.2 * n)));
      food.update(1 / 30);
      school.update(1 / 30, n, 'high', 1);
      sick = school.fish.findIndex((f) => !Number.isFinite(f.group.position.length() + f.group.quaternion.length()));
      if (i % 15 || i < 90) continue;
      for (const f of school.fish) {
        const p = f.group.position;
        looks++;
        if (!f.group.visible || (f.born === undefined ? false : f.rank < 0)) { looks--; continue; }
        if (p.y < nature.terrain(p.x, p.z) - 0.02 || nature.gap(p.x, p.y, p.z, 0.3) < 0.02 || p.z < nature.front(p.x, p.y) - 0.4) { inside++; const k = Object.keys(scape.people)[f.rank] ?? f.rank; who[k] = (who[k] ?? 0) + 1; }
      }
    }
    if (sick >= 0) failed++;
    console.log(id.padEnd(10), n, 'fish', sick >= 0 ? `NOT FINITE at slot ${sick}` : 'finite', `in the stone or the wood ${((100 * inside) / looks).toFixed(2)}% of ${looks}`, `${bites} bites of ${lands}`, JSON.stringify(who), ((performance.now() - t) / 1000).toFixed(1) + 's');
  }
} finally { await vite.close(); }
process.exit(failed ? 1 : 0);
