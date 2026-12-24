// Does a school move like animals? Every visible tank is simulated on the CPU
// for a minute, at its default population and at 300 fish, and compared with
// the ranges below. The tanks run in parallel processes, in about ten seconds.
//
//   node tools/aquarium-motion.mjs            all tanks, then the pelagic school
//   node tools/aquarium-motion.mjs reef 300   one tank, one population
//
// It also reports where the fish are: thirds of the tank, height, neighbours.
//
// Ranges: Swanson et al. 2026 (J. Exp. Biol. 229, jeb251441) measured five
// tetras: mean polarisation from about 0.4 to 0.8 by species, nearest
// neighbour 1.2 to 1.8 BL, 15 to 75% of the time motionless. Miller and Gerlai
// 2012: zebrafish used to their tank mostly shoal and polarise in short
// spells, larger groups less than small ones. The synchrony limits are ours.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { Places, Recorder } from './schooling.mjs';
import { createServer } from 'vite';
import { Vector3 } from 'three/webgpu';

// A full reversal goes from all eight swimming along X to all eight
// swimming the other way. Require four successive 10 Hz observations
// above the dead band. A brief slowdown cannot reset a confirmed turn.
function observeTurn(pod, frame, turns) {
  for (const member of pod.members) {
    const vx = member.fish.velocity.x;
    const sign = Math.abs(vx) > 0.08 ? Math.sign(vx) : 0;
    if (sign !== member.candidate) {
      member.candidate = sign;
      member.since = frame;
    }
    if (sign && frame - member.since >= 18 && member.heading !== sign) {
      member.heading = sign;
      member.turned = member.since;
    }
  }
  const dir = pod.members[0].candidate;
  if (!dir || pod.members.some((m) => m.candidate !== dir || frame - m.since < 18)) return;
  if (pod.heading && dir !== pod.heading) {
    const order = [...pod.members].sort((a, b) => a.turned - b.turned);
    turns.push({
      seconds: (order.at(-1).turned - order[0].turned) / 60,
      front: order[0].turned === order[1].turned ? null : order[0].ahead,
    });
  }
  // Freeze front/rear rank at the last unanimous observation before the turn.
  const rank = [...pod.members].sort((a, b) => dir * (b.fish.group.position.x - a.fish.group.position.x));
  rank.forEach((m, i) => {
    m.ahead = i < 4;
  });
  pod.heading = dir;
}

const tanks = ['iwagumi', 'ryuboku', 'sanzon', 'reef', 'iwagumi-alien', 'ryuboku-alien', 'sanzon-alien'];

async function tank(name, requested, seed = 4821) {
  const [layout, alien] = name.split('-');
  globalThis.location = new URL('http://localhost/?aquarium');
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error',
    cacheDir: `node_modules/.vite-motion-${name}-${requested}`, optimizeDeps: { noDiscovery: true } });
  try {
    const { stream } = await vite.ssrLoadModule('/src/aquarium/nature/stream.ts');
    const { communities, defaultCount, fit } = await vite.ssrLoadModule('/src/aquarium/species.ts');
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
      const { nocturne } = await vite.ssrLoadModule('/src/aquarium/nature/nocturne.ts');
      nocturne(alien ? layout : undefined);
      const { garden } = await vite.ssrLoadModule('/src/aquarium/nature/garden.ts');
      ({ terrain, front } = garden(layout));
    }
    const kind = layout === 'iwagumi' ? 'cardinal' : layout === 'sanzon' ? 'ember' : 'rummy';
    const usual = alien ? undefined : communities[layout];
    const n = requested || (usual ? Object.values(usual).reduce((a, b) => a + b) : defaultCount[layout]);
    const { fish, update } = stream(seed, kind, terrain, front, undefined, [], usual && fit(usual, n));
    const pods = Map.groupBy(fish.slice(0, n), (f) => f.swarm);
    const recorders = [...pods.values()].filter((m) => m.length >= 4).map((m) => new Recorder(m));
    const places = new Places(fish.slice(0, n)), opening = new Places(fish.slice(0, n));
    const cost = [];
    let buried = 0, outside = 0, samples = 0;
    for (let t = 0; t < 63 * 60; t++) {
      const start = performance.now();
      update(1 / 60, n, 'high', 1);
      cost.push(performance.now() - start);
      if (t === 90) opening.sample();
      if (t % 30 === 0 && t >= 180) places.sample();
      if (t < 180 || t % 3) continue;
      for (const r of recorders) r.sample();
      for (let i = 0; i < n; i++) {
        const { x, y, z } = fish[i].group.position;
        samples++;
        // `roof` is the room under the film for one that feeds or breathes there.
        if (y < terrain(x, z)) buried++;
        if (Math.abs(x) > 5.8 || Math.abs(z) > 2.32 || y > 2.42 + (fish[i].roof ?? 0) || y < -2.85) outside++;
      }
    }
    cost.sort((a, b) => a - b);
    return { name, n, buried, outside, samples, cpu: cost[cost.length >> 1], places: places.report(), opening: opening.report(),
      pods: recorders.map((r) => ({ id: r.members[0].specimen?.id ?? r.members[0].kind, k: r.members.length, ...r.report() })) };
  } finally { await vite.close(); }
}

// The guard. Small groups are noisy, so synchrony is judged from eight up.
function judge({ name, n, buried, outside, pods, places, opening }) {
  const faults = [];
  const expect = (ok, text) => ok || faults.push(`${name} ${n}: ${text}`);
  expect(!buried, `${buried} samples inside rock or sand`);
  expect(!outside, `${outside} samples through the glass`);
  // Nobody owns the tank: both ends are in use, from the first seconds on.
  const ends = (t) => Math.min(t[0], t[2]);
  expect(ends(opening.thirds) > 0.1, `opens with ${(100 * ends(opening.thirds)).toFixed(0)}% of the fish at one end`);
  expect(ends(places.thirds) > 0.1, `one end holds ${(100 * ends(places.thirds)).toFixed(0)}% of the fish`);
  expect(places.bare < 0.5, `one end bare ${(100 * places.bare).toFixed(0)}% of the time`);
  // Who swims beside whom is judged at the stocked number only. At 300, about
  // three times that, the crowd itself mixes the species.
  for (const p of n < 150 ? places.species : []) {
    if (p.id === 'hatchet') {
      expect(p.lift > 0.08 && p.lift < 0.3, `hatchetfish height spread ${p.lift.toFixed(2)}`);
      expect(p.pitch > 2, `hatchetfish pitch spread ${p.pitch.toFixed(1)} degrees`);
    }
    if (p.id === 'clown') expect(p.groups >= Math.min(4, p.k / 4), `clownfish in ${p.groups} groups`);
    if (p.k >= 30) expect(p.own > 0.7, `${p.id} next to its own kind ${(100 * p.own).toFixed(0)}% of the time`);
  }
  for (const p of pods) {
    const who = `${p.id} x${p.k}`;
    // One straying fish of four moves the mean a lot (2.2 to 3.4 over five seeds).
    // Botias lie side by side when crowded: 0.68 to 0.73 over three seeds at 300.
    expect(p.spacing > (p.id === 'loach' ? 0.62 : 0.7) && p.spacing < (p.k < 8 ? 4 : 3), `${who} spacing ${p.spacing.toFixed(2)} BL`);
    if (p.k < 8) continue;
    expect(p.polarisation[1] > 0.1 && p.polarisation[1] < 0.85, `${who} polarisation ${p.polarisation[1].toFixed(2)}`);
    expect(p.parade < 0.55, `${who} parades ${(100 * p.parade).toFixed(0)}% of the time`);
    // Ten botias at 300 give 0.18 to 0.28 over six seeds: a small group measures this poorly.
    expect(p.uneven > (p.k < 12 ? 0.15 : 0.2), `${who} evenly spaced, cv ${p.uneven.toFixed(2)}`);
    expect(p.speedLink < 0.42, `${who} speeds linked ${p.speedLink.toFixed(2)}`);
    expect(p.phaseLock < 0.68, `${who} strokes locked ${p.phaseLock.toFixed(2)}`);
    expect(p.still > 0.01 && p.still < 0.8, `${who} still ${(100 * p.still).toFixed(0)}% of the time`);
    expect(p.stride > 0.2 && p.stride < 0.95, `${who} stride ${p.stride.toFixed(2)} BL per beat`);
  }
  // The big shoals have to school for a moment now and then. The best shoal
  // of the reef at 300 reaches 0.63 to 0.82, depending on the seed.
  const large = pods.filter((p) => p.k >= 30 && ['rummy', 'cardinal', 'ember', 'chromis'].includes(p.id));
  if (large.length) expect(large.some((p) => p.polarisation[2] > 0.6), 'no polarised moment');
  return faults;
}

if (process.argv[2]) {
  const result = await tank(process.argv[2], Number(process.argv[3] || 0), Number(process.argv[4] || 4821));
  if (process.send) process.send(result);
  else if (process.env.JSON_OUT) console.log(JSON.stringify({ ...result, faults: judge(result) }));
  else console.dir({ ...result, faults: judge(result) }, { depth: 5 });
  process.exit(0);
}

const jobs = tanks.flatMap((name) => [[name, 0], [name, 300]]);
const results = [];
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let job; (job = jobs.shift()); ) results.push(await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [import.meta.filename, job[0], String(job[1])], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    child.on('message', resolve);
    child.on('exit', (code) => reject(new Error(`${job.join(' ')} exited with ${code} before reporting`)));
  }));
}));
results.sort((a, b) => tanks.indexOf(a.name) - tanks.indexOf(b.name) || a.n - b.n);
const f2 = (v) => (Array.isArray(v) ? v.map(f2).join(' ') : v.toFixed(2));
for (const r of results) {
  console.log(`\n${r.name} ${r.n}  cpu ${r.cpu.toFixed(2)} ms (processes in parallel)`);
  const { places, opening } = r;
  console.log(`  thirds ${f2(places.thirds)}  opening ${f2(opening.thirds)}  one end bare ${f2(places.bare)}`);
  for (const p of places.species) {
    if (p.k > 2) console.log(`  ${p.id.padEnd(9)}${String(p.k).padStart(3)}  x ${f2(p.x)}  next to own kind ${f2(p.own)}  height ${f2(p.lift)}  pitch ${p.pitch.toFixed(1)}  groups ${p.groups}`);
  }
  for (const p of r.pods) {
    if (r.n === 300 && p.k < 12) continue;
    console.log(`  ${p.id.padEnd(9)}${String(p.k).padStart(3)}  polar ${f2(p.polarisation)}  parade ${f2(p.parade)}  nnd ${f2(p.spacing)} cv ${f2(p.uneven)}` +
      `  speed ${f2(p.speed)}  still ${f2(p.still)}  stroke lock ${f2(p.phaseLock)}  speed link ${f2(p.speedLink)}  turns/min ${p.turnsPerMinute.toFixed(0)}  stride ${f2(p.stride)}`);
  }
}
const faults = results.flatMap(judge);
console.log(faults.length ? faults.join('\n') : '\nAll tanks within range.');
assert.equal(faults.length, 0);

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  globalThis.location = new URL('http://localhost/?aquarium');
  const { makeSchool } = await vite.ssrLoadModule('/src/aquarium/school.ts');
  const { makeShoal } = await vite.ssrLoadModule('/src/aquarium/shoal.ts');
  const { rockHeight } = await vite.ssrLoadModule('/src/aquarium/rocks.ts');
  const { fishMotion } = await vite.ssrLoadModule('/src/aquarium/fishMotion.ts');
  const { fish, update, group } = makeSchool(4821);
  const other = makeSchool(4821);
  const shoal = makeShoal(4821);
  const N = 294;
  const intervals = [],
    spacing = [],
    speed = [],
    alignment = [],
    times = [],
    turns = [];
  const pods = Array.from({ length: 36 }, (_, s) => ({
    heading: 0,
    members: fish.filter((f) => f.swarm === s).map((f) => ({ fish: f, candidate: 0, since: 0, heading: 0 })),
  }));
  assert.ok(pods.every((pod) => pod.members.length === 8));
  let contacts = 0,
    rock = 0,
    samples = 0,
    minimum = 10,
    peakStep = 0;
  const last = Array(N).fill(0),
    vector = new Vector3();
  for (const f of shoal.fish) {
    const { beat, phase, motion } = fishMotion(f.genome.move);
    for (let i = 0; i < 2400; i++) {
      const previous=phase.x, strength=motion.x;
      beat(1/60, (i%240 < 100) ? .95 : .03, Math.sin(i/70), (i%240 < 100) ? 2 : .1);
      const delta=Math.atan2(Math.sin(phase.x-previous),Math.cos(phase.x-previous));
      assert(delta>0 && delta<.28 && Math.abs(motion.x-strength)<.1);
      assert(motion.x>=0 && motion.x<=1 && Math.abs(motion.y)<=1);
      peakStep=Math.max(peakStep,delta);
    }
  }
  for (let frame = 0; frame < 3600; frame++) {
    shoal.update(1 / 60);
    const t = performance.now();
    update(1 / 60, N, 'high', 1, undefined, shoal.fish);
    times.push(performance.now() - t);
    if (frame < 120) {
      other.update(1 / 60, N, 'low', 7, undefined, shoal.fish);
      fish.forEach((f, i) => assert.ok(f.group.position.equals(other.fish[i].group.position)));
    }
    if (frame % 6) continue;
    assert.equal(
      group.children.reduce((sum, mesh) => sum + mesh.count, 0),
      N
    );
    for (let i = 0; i < N; i++) {
      const f = fish[i],
        p = f.group.position;
      assert.ok(Math.abs(p.x) < 5.8 && Math.abs(p.z) < 2.32 && p.y < 2.42 && p.y > -2.85);
      if (frame < 180) continue;
      if (p.y < rockHeight(p.x, p.z)) rock++;
      let nearest = Infinity;
      for (let j = 0; j < N; j++)
        if (i !== j) {
          const n = fish[j],
            gap = p.distanceToSquared(n.group.position);
          if (gap < nearest) nearest = gap;
        }
      const r = Math.sqrt(nearest) / f.length;
      minimum = Math.min(r, minimum);
      if (r < 0.5) contacts++;
      speed.push(f.cruise / f.length);
      spacing.push(r);
      if (Math.abs(f.velocity.x) > 0.08) {
        if (last[i] && Math.sign(f.velocity.x) !== last[i]) intervals.push(frame / 60);
        last[i] = Math.sign(f.velocity.x);
      }
      samples++;
    }
    for (const pod of pods) {
      if (frame >= 180) observeTurn(pod, frame, turns);
      vector.set(0, 0, 0);
      for (const { fish: f } of pod.members) {
        vector.addScaledVector(f.velocity, 1 / Math.max(0.0001, f.cruise));
      }
      alignment.push(vector.length() / 8);
    }
  }
  assert.ok(turns.length > 0, 'No sustained whole-pod reversal observed');
  const summary = (a) => {
    a.sort((x, y) => x - y);
    return [0.05, 0.5, 0.95].map((p) => +a[Math.floor(a.length * p)].toFixed(3));
  };
  console.log({
    samples,
    peakStep,
    contacts,
    minimum,
    rock,
    reversals: intervals.length,
    speedBL: summary(speed),
    fullPodReversals: turns.length,
    firstToLastSeconds: summary(turns.map((t) => t.seconds)),
    frontHalfFirst: turns.filter((t) => t.front).length,
    untiedStarts: turns.filter((t) => t.front !== null).length,
    nearestBL: summary(spacing),
    podPolarization: summary(alignment),
    cpuMs: summary(times),
  });
  assert.ok(contacts < 0.01 * samples && rock === 0);
  assert.ok(alignment[Math.floor(alignment.length / 2)] > 0.65);
  update(1 / 60, 0, 'low', 1);
  assert.ok(fish.every((f) => !f.group.visible));
} finally {
  await vite.close();
}
