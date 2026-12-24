// What happens when somebody feeds the fish? Tanks are simulated on the CPU:
// calm for 12 s, a pinch, 45 s, and a second pinch. The table says how fast
// the news travels, who eats, how hurried it gets and when calm returns.
//
//   node tools/aquarium-feeding.mjs            the tanks, default and full
//   node tools/aquarium-feeding.mjs reef 90    one of them
//   node tools/aquarium-feeding.mjs reef leopard=4,chromis=30 17   a company and a seed of your own
//
// Per species: how high over the ground it lives, and what became of its strikes:
// eaten by it, missed, taken by another, given up.
//
// Ranges and sources: docs/FEEDING.md.
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { createServer } from 'vite';

async function tank(layout, wish, seed = 4821) {
  const company = wish.includes?.('=') && Object.fromEntries(wish.split(',').map((s) => s.split('=')).map(([k, v]) => [k, Number(v)]));
  const requested = company ? 0 : Number(wish);
  globalThis.location = new URL('http://localhost/?aquarium');
  const cache = `node_modules/.vite-feeding-${process.pid}`;
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error',
    cacheDir: cache, optimizeDeps: { noDiscovery: true } });
  try {
    const { stream } = await vite.ssrLoadModule('/src/aquarium/nature/stream.ts');
    const { contact } = await vite.ssrLoadModule('/src/aquarium/nature/bodies.ts');
    const { feeder } = await vite.ssrLoadModule('/src/aquarium/feed.ts');
    const { mouthOf } = await vite.ssrLoadModule('/src/aquarium/nature/appetite.ts');
    const { communities, fit } = await vite.ssrLoadModule('/src/aquarium/species.ts');
    let terrain, front;
    if (layout === 'reef') {
      const { rockHeight } = await vite.ssrLoadModule('/src/aquarium/rocks.ts');
      const { makeCoral } = await vite.ssrLoadModule('/src/aquarium/coral.ts');
      const { Relief } = await vite.ssrLoadModule('/src/aquarium/nature/field.ts');
      const relief = new Relief();
      for (const o of makeCoral().children) if (o.geometry?.index) relief.raster(o.geometry);
      terrain = (x, z) => Math.max(rockHeight(x, z), relief.top(x, z));
      front = relief.front();
    } else {
      const { garden } = await vite.ssrLoadModule('/src/aquarium/nature/garden.ts');
      ({ terrain, front } = garden(layout));
    }
    const kind = layout === 'iwagumi' ? 'cardinal' : layout === 'sanzon' ? 'ember' : 'rummy';
    const usual = company || communities[layout], n = requested || Object.values(usual).reduce((a, b) => a + b);
    let bites = 0, lands = 0, reach = 0;
    const food = feeder(seed, terrain, (x, y, z, out) => out.set(0.05 * Math.sin(y + z), 0.01, 0.03 * Math.cos(x)), { land: () => lands++, bite: () => bites++ });
    const { fish, update } = stream(seed, kind, terrain, front, undefined, [], company || fit(usual, n), undefined, food);
    const who = fish.slice(0, n), dt = 1 / 60;
    const id = (f) => f.specimen?.id ?? f.kind;
    const kinds = [...new Set(who.map(id))], table = Object.fromEntries(kinds.map((k) => [k, { n: who.filter((f) => id(f) === k).length, went: 0, bites: 0, missed: 0, beaten: 0, gaveUp: 0, over: [], sunk: 0, deep: 0 }]));
    const old = new Map(), speeds = { calm: [], fed: [], late: [], again: [] };
    const faults = [], noticed = [];
    let contacts = 0, seen = 0, buried = 0, jump = 0, turn = 0, cost = [], quiet = 0, second = 0, left = 0;
    const T = [12, 57, 78], low = new Set(['bottom', 'graze']);
    for (let i = 0; i < T[2] * 60; i++) {
      const t = i * dt;
      if (!process.env.CONTROL && (i === T[0] * 60 || i === T[1] * 60)) food.pinch(undefined, undefined, Math.round(Math.min(72, 26 + 0.2 * n)));
      const start = performance.now();
      food.update(dt);
      const wasMeal = who.map((f) => f.meal), hungry = who.map((f) => f.hunger), before = bites;
      update(dt, n, 'high', 1);
      if (t > T[0] && t < T[0] + 20) cost.push(performance.now() - start);
      const phase = t < T[0] ? 'calm' : t < T[0] + 12 ? 'fed' : t > T[1] - 6 && t < T[1] ? 'late' : t > T[1] ? 'again' : '';
      if (t > T[1]) second += bites - before;
      who.forEach((f, k) => {
        const p = f.position, o = old.get(f);
        if (o) {
          jump = Math.max(jump, Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) / dt / f.length);
          turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(f.yaw - o.yaw), Math.cos(f.yaw - o.yaw))) / dt);
        }
        old.set(f, { x: p.x, y: p.y, z: p.z, yaw: f.yaw });
        const row = table[id(f)];
        if (t < T[0]) (row.acts ??= {})[f.act] = (row.acts[f.act] ?? 0) + 1;
        if (f.act === 8 && !f.fedOnce) { f.fedOnce = true; row.went++; if (t < T[1]) noticed.push(t - T[0]); }
        const m = wasMeal[k];
        if (m && f.meal !== m) row[f.back > 0 ? (m.state === 4 ? 'bites' : 'missed') : m.state === 4 ? 'beaten' : 'gaveUp']++;
        // Five points of the belly line against the ground, for those who go in among the stones.
        if (low.has(f.zone) && i % 6 === 0 && t > T[0]) {
          const c = Math.cos(f.yaw), h = -Math.sin(f.yaw), L = f.length;
          const d = Math.max(...[-0.4, -0.2, 0, 0.2, 0.4].map((s) => terrain(p.x + s * L * c, p.z + s * L * h) - (p.y + s * L * Math.sin(f.pitch) - 0.08 * L))) / L;
          if (d > 0) row.sunk++;
          row.deep = Math.max(row.deep, d);
        }
        if (t < T[0] && i % 30 === 0 && t > 3) row.over.push(p.y - terrain(p.x, p.z));
        if (phase && i % 6 === 0) speeds[phase].push(f.speed);
        if (i % 6 === 0 && t > T[0]) { if (p.y < terrain(p.x, p.z)) buried++; if (Math.abs(p.x) > 5.8 || Math.abs(p.z) > 2.32 || p.y > 2.62) faults.push('outside'); }
      });
      if (i % 6 === 0 && t > T[0]) for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) {
        const d = fish[a].position.distanceTo(fish[b].position);
        seen++;
        // A cleaner and its client, or two that show each other their flanks, stand closer on purpose: there the bodies count, and a cleaner may brush its client.
        const f = fish[a], o = fish[b], close = (f.mark === o.id || o.mark === f.id) && [f.act, o.act].some((act) => act >= 9 && act <= 11);
        if (close ? contact(f, o, 0, 0) > 0.01 * (f.length + o.length) : d < 0.2 * (f.length + o.length)) contacts++;
      }
      if (t > T[0] && t < T[1] && (bites > before)) quiet = t - T[0];
      if (i === (T[1] - 1) * 60) left = food.flakes.length;
    }
    const q = (a, p) => +([...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))] ?? 0).toFixed(2);
    const speed = Object.fromEntries(Object.entries(speeds).map(([k, a]) => [k, `${q(a, 0.5)} / ${q(a, 0.95)} / ${q(a, 1)}`]));
    for (const row of Object.values(table)) row.over = [0.1, 0.5, 0.9].map((p) => q(row.over, p));
    return { layout, n, lands, bites, second, 'news 10/50/90%': [0.1, 0.5, 0.9].map((p) => q(noticed, p)).join(' / '), went: noticed.length, 'last bite s': +quiet.toFixed(1), left,
      contacts, buried, out: faults.length, jump: +jump.toFixed(1), turn: +turn.toFixed(1), 'cpu ms': q(cost, 0.5), 'cpu 99': q(cost, 0.99), speed, table };
  } finally { await vite.close(); rmSync(cache, { recursive: true, force: true }); }
}
const [name, count, seed] = process.argv.slice(2);
if (process.send) tank(name, count, seed && Number(seed)).then((r) => { process.send(r); process.exit(0); });
else {
  const jobs = name ? [[name, count ?? 0]] : ['ryuboku', 'iwagumi', 'reef', 'sanzon'].flatMap((l) => [[l, 0], [l, 300]]);
  const done = await Promise.all(jobs.map(([l, n]) => new Promise((ok, no) => {
    const child = spawn(process.execPath, [process.argv[1], l, n, ...(seed ? [seed] : [])], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    child.once('message', ok); child.once('exit', (c) => c && no(new Error(l)));
  })));
  console.table(done.map(({ table, speed, ...r }) => r));
  for (const r of done) { console.log(r.layout, r.n, 'speed BL/s median/95/max', JSON.stringify(r.speed)); console.log('   ', Object.entries(r.table).map(([k, v]) => `${k} ${v.went}/${v.n} went, ${v.bites} bites, ${v.missed} missed, ${v.beaten} beaten, ${v.gaveUp} gave up, over ground ${v.over.join('/')}${v.sunk ? `, belly in the ground ${v.sunk} times, ${v.deep.toFixed(2)} BL at most` : ''} acts ${JSON.stringify(v.acts)}`).join('\n     ')); }
  const bad = done.filter((r) => r.contacts || r.out || !r.second || r.bites < 0.3 * r.lands);
  if (bad.length) { console.error('✗', bad.map((r) => r.layout + ' ' + r.n).join(', ')); process.exit(1); }
}
