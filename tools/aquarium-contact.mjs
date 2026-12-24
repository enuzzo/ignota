// Do the fish pass through one another, or through what the tank is made of? Each tank is swum on the CPU,
// and ten times a second every body is laid over its neighbours and over the scenery.
//
//   node tools/aquarium-contact.mjs [tank,tank|all] [seconds] [--light 0|1|2] [--seed 4821] [--json file] [--lure] [--leave]
//
// A body is the measured outline of its species: sixty points on both flanks, from the snout to the root of the tail.
//   touch    a point of one flank is inside another body
//   through  the axis of one body is inside another: what an eye reads as passing through
//   solid    a point deep in stone, wood or sand (one voxel of the map is 6 mm, so half of that is forgiven)
//   leaf     the axis inside a leaf, a stem or a coral that the ground map does not hold
// All in seconds per fish and minute, with the number of separate meetings.
// --lure drives one fish through the thick of the largest shoal, as a visitor at the controls would.
// --leave takes the larger fish out again and again, whenever somebody has business with one: `ghost` is the
//   longest time in seconds that a fish went on with a partner no longer there. It has to stay near nothing.
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { Vector3 } from 'three/webgpu';

const args = process.argv.slice(2), option = (n, d) => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : d);
const free = args.filter((a, i) => !a.startsWith('--') && !['--light', '--seed', '--json'].includes(args[i - 1]));
const seconds = Number(free[1] ?? 180), light = Number(option('light', 0)), seed = Number(option('seed', 4821));
const usual = ['iwagumi', 'ryuboku', 'sanzon', 'reef'];
globalThis.location = new URL('http://localhost/?aquarium');
globalThis.window ??= globalThis;
globalThis.self ??= globalThis;
// Rock and carpets reach the renderer, which wants a canvas. Nobody draws here.
const nothing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : nothing), set: () => true, apply: () => nothing, construct: () => nothing });
globalThis.document ??= nothing;
globalThis.Image ??= nothing;
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error',
  cacheDir: `node_modules/.vite-contact-${process.pid}`, optimizeDeps: { noDiscovery: true } });
const load = (p) => vite.ssrLoadModule('/src/aquarium/' + p);
const { sin, cos, abs, min, max, hypot } = Math;

const rows = [];
try {
  const [{ collection }, { openTank }, { stream }, { communities, fit }, { proportions }, { enclosure }, { lamp }, { Relief }] = await Promise.all([
    'scapes/list.ts', 'scapes/open.ts', 'nature/stream.ts', 'species.ts', 'anatomy.ts', 'nature/canopy.ts', 'light.ts', 'nature/field.ts'].map(load));
  const { stations } = await load('specimen.ts');
  const ids = !free[0] || free[0] === 'all' ? [...usual, ...collection.filter((c) => c.kind !== 'ignota').map((c) => c.id)] : free[0].split(',');
  const hours = [[1, 1, 1], [1.29, 0.89, 0.56], [0.17, 0.31, 0.52]];
  for (const id of ids) {
    const began = performance.now();
    let nature, people, soft = [];
    if (id === 'reef') {
      const { rockHeight, makeRocks } = await load('rocks.ts');
      const { makeCoral } = await load('coral.ts');
      const relief = new Relief(), colonies = makeCoral().children.filter((o) => o.geometry?.index).map((o) => o.geometry);
      for (const g of colonies) relief.raster(g);
      const { gap } = enclosure(colonies);
      nature = { terrain: (x, z) => max(rockHeight(x, z), relief.top(x, z)), bed: rockHeight, front: relief.front(), gap };
      people = communities.reef;
    } else if (usual.includes(id)) {
      const { garden } = await load('nature/garden.ts');
      nature = garden(id);
      people = communities[id];
      nature.group.traverse((o) => { if (o.name === 'Epiphytes and stems') soft.push(o.geometry); });
    } else {
      const { scape, build } = await openTank(id), kit = build();
      nature = kit.finish();
      people = scape.people;
      soft = kit.leaves.filter((g) => g.index);
    }
    lamp?.value.fromArray(hours[light]);
    const leaves = soft.length ? enclosure(soft).gap : undefined;
    const n = Object.values(people).reduce((a, b) => a + b, 0);
    const school = stream(seed, 'rummy', nature.terrain, nature.front, undefined, [], fit(people, n));
    const { fish } = school;
    const bodies = new Map();
    const bodyOf = (f) => {
      const key = f.specimen?.plate ?? f.specimen?.id ?? f.kind;
      if (!bodies.has(key)) {
        const { form } = proportions(f.genome, f.kind, f.specimen);
        const at = (list, u) => { let i = 0; while (i < 11 && u > stations[i + 1]) i++; const t = min(1, (u - stations[i]) / (stations[i + 1] - stations[i])); return (list[i] + (list[i + 1] - list[i]) * t) / 1000; };
        const points = [];
        for (let i = 0; i < 10; i++) {
          const u = 0.012 + 0.079 * i, up = at(form.upper, u), low = at(form.lower, u), g = at(form.girth, u);
          for (const k of [0, 0.6, -0.6]) for (const side of k ? [1, -1] : [0, 1, -1]) {
            const mid = (up + low) / 2, half = (up - low) / 2;
            points.push([0.5 - u, mid + k * half, side * g * Math.sqrt(1 - k * k), side === 0]);
          }
        }
        let tall = 0;
        for (const p of points) tall = max(tall, abs(p[1]));
        bodies.set(key, { points, up: (u) => at(form.upper, u), low: (u) => at(form.lower, u), girth: (u) => at(form.girth, u) });
      }
      return bodies.get(key);
    };
    const nameOf = (f) => f.specimen?.id ?? f.kind;
    const v = new Vector3(), meets = new Map(), last = new Map(), haunted = new Map();
    let ghost = 0;
    const sum = { touch: 0, through: 0, solid: 0, leaf: 0, meetings: 0, crossings: 0 }, who = {};
    let looks = 0, cpu = 0;
    const probe = (a, b) => {
      // 0 apart, 1 touching, 2 axis inside
      const A = bodyOf(a), B = bodyOf(b);
      let worst = 0;
      b.group.matrixWorld.compose(b.position, b.group.quaternion, b.group.scale);
      const back = b.group.matrixWorld.clone().invert();
      for (const [x, y, z, axis] of A.points) {
        v.set(x, y, z).applyMatrix4(a.group.matrixWorld).applyMatrix4(back);
        const u = 0.5 - v.x;
        if (u < 0 || u > 0.8) continue;
        const up = B.up(u), low = B.low(u), half = (up - low) / 2 + 1e-4;
        const e = ((v.y - (up + low) / 2) / half) ** 2 + (v.z / (B.girth(u) + 1e-4)) ** 2;
        if (e < 0.9) worst = max(worst, axis ? 2 : 1);
        if (worst === 2) break;
      }
      return worst;
    };
    // Somebody at the controls: a steady run through the middle of the shoal, then round again.
    const pilot = { active: args.includes('--lure'), target: undefined, velocity: new Vector3(), speed: 0, yaw: 0, pitch: 0, roll: 0, rate: 0, controls: (g) => pilot.active && pilot.target?.group === g };
    for (let i = 0; i < seconds * 30; i++) {
      if (pilot.active) {
        pilot.target ??= fish.filter((f) => f.group.visible).sort((a, b) => b.length - a.length)[0];
        const f = pilot.target;
        if (f) {
          const s = 1.35, a = (i / 30) * 0.42;
          pilot.velocity.set(-4.2 * 0.42 * sin(a), 0, 0.5 * 0.84 * cos(2 * a));
          pilot.speed = min(s * 1.4, pilot.velocity.length()); pilot.yaw = Math.atan2(-pilot.velocity.z, pilot.velocity.x);
          f.position.set(4.2 * cos(a), 0.35, 1.2 + 0.5 * sin(2 * a));
        }
      }
      const t = performance.now();
      school.update(1 / 30, n, 'high', 1, undefined, [], pilot.active ? pilot : undefined);
      cpu += performance.now() - t;
      if (args.includes('--leave')) {
        for (const f of fish) {
          const o = f.group.visible && f.act >= 9 && f.act <= 11 ? fish[f.mark] : undefined;
          const alone = o && !o.group.visible;
          haunted.set(f, alone ? (haunted.get(f) ?? 0) + 1 / 30 : 0);
          ghost = max(ghost, haunted.get(f));
        }
        // Out one second, back four later, at a beat that falls at every point of a cleaning.
        const beat = i % 217;
        if (i > 300 && beat === 0) school.stock(Object.fromEntries(Object.entries(people).map(([id, k]) => [id, id === 'cleaner' ? k : 0])));
        if (i > 300 && beat === 100) school.stock(people);
      }
      if (i % 3 || i < 90) continue;
      const here = fish.filter((f) => f.group.visible);
      looks += here.length;
      for (const f of here) f.group.matrixWorld.compose(f.position, f.group.quaternion, f.group.scale);
      for (let j = 0; j < here.length; j++) {
        const a = here[j];
        for (let k = j + 1; k < here.length; k++) {
          const b = here[k];
          if (a.position.distanceTo(b.position) > 0.5 * (a.length + b.length)) continue;
          const state = max(probe(a, b), probe(b, a));
          if (!state) continue;
          const key = a.id * 1000 + b.id, seen = last.get(key) ?? -99;
          if (i - seen > 15) { sum.meetings++; meets.set(key, 0); }
          if (state === 2 && !meets.get(key)) { sum.crossings++; meets.set(key, 1); const pair = [nameOf(a), nameOf(b)].sort().join('+'); who[pair] = (who[pair] ?? 0) + 1; }
          last.set(key, i);
          sum.touch++;
          if (state === 2) sum.through++;
        }
        let solid = false, leaf = false;
        const clings = a.zone === 'graze';
        for (const [x, y, z, axis] of bodyOf(a).points) {
          v.set(x, y, z).applyMatrix4(a.group.matrixWorld);
          if (v.y < nature.bed(v.x, v.z) - (clings ? 0.05 : 0.02) || nature.gap(v.x, v.y, v.z, 0.06) < (clings ? 0.018 : 0.03)) solid = true;
          if (axis && leaves && leaves(v.x, v.y, v.z, 0.06) < 0.032) leaf = true;
        }
        if (solid) { sum.solid++; const k = nameOf(a) + '/solid'; who[k] = (who[k] ?? 0) + 1; }
        if (leaf) sum.leaf++;
      }
    }
    // Each look stands for a tenth of a second.
    const rate = (x) => +((x / looks) * 60).toFixed(3), count = (x) => +((x / looks) * 600).toFixed(3);
    if (args.includes('--leave')) console.log(id.padEnd(10), 'ghost', ghost.toFixed(2), 's');
    const row = { id, fish: n, touch: rate(sum.touch), through: rate(sum.through), solid: rate(sum.solid), leaf: rate(sum.leaf),
      meetings: count(sum.meetings), crossings: count(sum.crossings), step: +(cpu / seconds / 60).toFixed(2),
      who: Object.fromEntries(Object.entries(who).sort((a, b) => b[1] - a[1]).slice(0, 7)) };
    rows.push(row);
    console.log(id.padEnd(10), String(n).padStart(3), 'fish  touch', row.touch, ' through', row.through, ' solid', row.solid, ' leaf', row.leaf,
      ' meetings', row.meetings, ' crossings', row.crossings, ` ${row.step} ms`, JSON.stringify(row.who), ((performance.now() - began) / 1000).toFixed(0) + 's');
  }
} finally {
  await vite.close();
  (await import('node:fs')).rmSync(`node_modules/.vite-contact-${process.pid}`, { recursive: true, force: true });
}
if (option('json')) writeFileSync(option('json'), JSON.stringify(rows));
