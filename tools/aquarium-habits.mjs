// What do the fish of a tank do all day, and what happens when the lamp goes out?
//
//   node tools/aquarium-habits.mjs [tank] [seconds by day] [seconds by night] [--seed 4821] [--steer]
//
// Every species: speed in lengths per second, height over the ground, nearest of its own kind in lengths, and the
// share of its time spent on each act. Then the events per minute: breaths, cleanings, parades, chases, about-turns.
// --steer drives one fish through the middle of the largest shoal and says how the others part.
import { rmSync } from 'node:fs';
import { createServer } from 'vite';
import { Vector3 } from 'three/webgpu';

const args = process.argv.slice(2), free = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--seed');
const id = free[0] ?? 'ryuboku', day = Number(free[1] ?? 60), dark = Number(free[2] ?? 60);
const seed = args.includes('--seed') ? Number(args[args.indexOf('--seed') + 1]) : 4821;
globalThis.location = new URL('http://localhost/?aquarium');
globalThis.window ??= globalThis; globalThis.self ??= globalThis;
const nothing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : nothing), set: () => true, apply: () => nothing, construct: () => nothing });
globalThis.document ??= nothing; globalThis.Image ??= nothing;
const cache = `node_modules/.vite-habits-${process.pid}`;
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error', cacheDir: cache, optimizeDeps: { noDiscovery: true } });
const load = (p) => vite.ssrLoadModule('/src/aquarium/' + p);
const names = ['roam', 'hover', 'peck', 'chase', 'flee', 'rest', 'travel', 'stray', 'feed', 'pose', 'tend', 'show', 'gulp'];
try {
  const { openTank } = await load('scapes/open.ts');
  const { stream } = await load('nature/stream.ts'), { communities, fit } = await load('species.ts'), { lamp } = await load('light.ts');
  let nature, people = communities[id];
  if (id === 'reef') {
    const { rockHeight } = await load('rocks.ts'), { makeCoral } = await load('coral.ts'), { Relief } = await load('nature/field.ts');
    const relief = new Relief();
    for (const o of makeCoral().children) if (o.geometry?.index) relief.raster(o.geometry);
    nature = { terrain: (x, z) => Math.max(rockHeight(x, z), relief.top(x, z)), front: relief.front() };
  } else if (people) nature = (await load('nature/garden.ts')).garden(id);
  else { const { scape, build } = await openTank(id); nature = build().finish(); people = scape.people; }
  const n = Object.values(people).reduce((a, b) => a + b, 0);
  const school = stream(seed, 'rummy', nature.terrain, nature.front, undefined, [], fit(people, n)), { fish } = school;
  const pilot = { active: false, target: undefined, velocity: new Vector3(), speed: 0, yaw: 0, pitch: 0, roll: 0, rate: 0, controls: (g) => pilot.active && pilot.target?.group === g };
  const nameOf = (f) => f.specimen?.id ?? f.kind;
  const phases = args.includes('--steer') ? [['day', day, 1], ['steered', 24, 1]] : [['day', day, 1], ['lamp out, first minute', Math.min(60, dark), 0.31], ['night', Math.max(0, dark - 60), 0.31]];
  for (const [title, seconds, green] of phases) {
    if (!seconds) continue;
    lamp.value.y = green;
    pilot.active = title === 'steered';
    const kinds = new Map(), events = {}, before = new Map();
    let looks = 0, closest = [];
    for (let i = 0; i < seconds * 30; i++) {
      if (pilot.active) {
        const f = (pilot.target ??= fish.filter((o) => o.group.visible).sort((a, b) => b.length - a.length)[0]);
        const a = (i / 30) * 0.42;
        pilot.velocity.set(-4 * 0.42 * Math.sin(a), 0, 0.42 * Math.cos(2 * a)); pilot.speed = pilot.velocity.length(); pilot.yaw = Math.atan2(-pilot.velocity.z, pilot.velocity.x);
        f.position.set(4 * Math.cos(a), 0.3, 1.2 + 0.5 * Math.sin(2 * a));
      }
      school.update(1 / 30, n, 'high', 1, undefined, [], pilot.active ? pilot : undefined);
      const here = fish.filter((f) => f.group.visible);
      for (const f of here) {
        if (before.get(f.id) !== f.act) { const k = names[f.act]; if (['chase', 'pose', 'show', 'gulp', 'flee'].includes(k)) { const e = (events[k] ??= {}); e[nameOf(f)] = (e[nameOf(f)] ?? 0) + (k === 'show' ? 0.5 : 1); } before.set(f.id, f.act); }
        if (f.turned !== undefined && f.turned > f.seen) { const e = (events.about ??= {}); e[nameOf(f)] = (e[nameOf(f)] ?? 0) + 1; }
        f.seen = f.turned;
      }
      if (i % 15) continue;
      looks++;
      if (pilot.active) closest.push(Math.min(...here.filter((o) => o !== pilot.target).map((o) => o.position.distanceTo(pilot.target.position) / pilot.target.length)));
      for (const f of here) {
        const k = nameOf(f), row = kinds.get(k) ?? kinds.set(k, { n: 0, speed: 0, lift: 0, near: 0, acts: Array(13).fill(0) }).get(k);
        row.n++; row.speed += f.speed; row.lift += f.position.y - nature.terrain(f.position.x, f.position.z); row.acts[f.act]++;
        let d = 99; for (const o of here) if (o !== f && nameOf(o) === k) d = Math.min(d, o.position.distanceTo(f.position)); row.near += Math.min(20, d / f.length);
      }
    }
    console.log(`\n${id}, ${title}, ${seconds} s`);
    for (const [k, r] of kinds) console.log(' ', k.padEnd(10), String(Math.round(r.n / looks)).padStart(3), ' speed', (r.speed / r.n).toFixed(2), ' height', (r.lift / r.n).toFixed(2), ' next', (r.near / r.n).toFixed(1).padStart(4), ' ',
      r.acts.map((a, i) => [a / r.n, names[i]]).filter(([a]) => a > 0.004).sort((a, b) => b[0] - a[0]).slice(0, 7).map(([a, m]) => m + ' ' + (100 * a).toFixed(0)).join(', '));
    for (const [k, e] of Object.entries(events)) console.log(' ', k, 'per minute:', Object.entries(e).map(([s, v]) => s + ' ' + ((60 * v) / seconds).toFixed(1)).join(', '));
    if (closest.length) console.log('  nearest to the steered one, in its lengths: mean', (closest.reduce((a, b) => a + b, 0) / closest.length).toFixed(2), 'least', Math.min(...closest).toFixed(2));
    const lost = fish.filter((f) => f.group.visible && !Number.isFinite(f.position.length() + f.yaw + f.pitch));
    if (lost.length) { console.error('lost', lost.length); process.exitCode = 1; }
  }
} finally {
  await vite.close();
  rmSync(cache, { recursive: true, force: true });
}
