// Does the view through the eyes of a fish glide? The tanks are swum on the CPU, without a browser, in the order of
// the real loop (aquarium/tank.ts), and the real camera (aquarium/view.ts) rides several fish of each for a while.
//
//   node tools/ride-check.mjs [ride,ride|all] [seconds] [--uneven] [--root <another checkout>] [--json file] [--hand] [--trace file]
//
// Every ride is seen by a camera of its own, and all of a tank ride at once: watching a fish does not change it.
// --uneven feeds the frames of a phone: 8 and 25 ms in turn, and one of 50 ms now and then.
// --root runs the sources of another folder, so that two builds are measured by the same rules.
// --hand drives instead: a push of the thumb, a drag of the view, a run along the glass, and how long each takes to answer.
//
// What it tells, for each fish, from the pose of the camera in every picture and the time each one is on the screen:
//   turn     angular speed, degrees a second             99th percentile, worst
//   change   angular acceleration, degrees a second^2    99th percentile, worst
//   jerk     its rate of change, thousands               99th percentile, worst
//   kicks    pictures a minute whose angular speed stands off the mean of the two beside it by more than 4 degrees a second
//   shoves   the same for the place of the eye: speed against its neighbours, more than 0.06 units a second (6 mm of water)
//   flips    from one way round to the other, both at more than 30 degrees a second, within a fifth of a second: per minute
//   sways    all the changes of the way it turns, both at more than 12 degrees a second, however gently: per minute
//   lag      how far behind the eye of the fish the camera is: the time that lays one course best over the other
//   late     the same for where they look: the time that lays the turns of the view best over the turns of the fish
//   inside   share of the pictures, in percent, taken from inside another fish, stone or sand: a lens that trails must not be dragged there
//   aside    how far from its course the fish is looking, degrees, half of the time
// Fails when a ride kicks, shoves, flips or is inside something more than the limits at the end of this file allow.
import { rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { Vector3 } from 'three/webgpu';

const args = process.argv.slice(2), option = (n, d) => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : d);
const free = args.filter((a, i) => !a.startsWith('--') && !['--root', '--json', '--trace'].includes(args[i - 1]));
const seconds = Number(free[1] ?? 40), uneven = args.includes('--uneven'), root = resolve(option('root', '.'));
const { abs, atan2, asin, hypot, max, min, sqrt, PI } = Math, deg = 180 / PI;

/** Who is ridden: the tank, its people, the lamp it swims under and the species that carry a camera (how many of each). */
const rides = {
  ryuboku: { tank: 'ryuboku', who: { rummy: 3, discus: 1, angel: 1 } },
  crowd: { tank: 'ryuboku', total: 300, who: { rummy: 2, hatchet: 1, discus: 1 } },
  mori: { tank: 'mori', who: { ember: 3 } },
  izumi: { tank: 'izumi', who: { sword: 1, platy: 1, molly: 1 } },
  reef: { tank: 'reef', who: { chromis: 1, regal: 1, clown: 1, cleaner: 1 } },
  studio: { tank: 'reef', shoal: true, who: { shoal: 3 } },
  ignota: { tank: 'ryuboku', residents: 2, who: { resident: 2 } },
};

// Enough of a page for the modules to load. Nothing is drawn.
const nothing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4 * 1024 * 1024) : nothing), set: () => true, apply: () => nothing, construct: () => nothing });
for (const k of ['document', 'OffscreenCanvas', 'Image', 'ImageData', 'self', 'localStorage', 'HTMLCanvasElement', 'HTMLInputElement', 'Element']) globalThis[k] ??= nothing;
Object.assign(globalThis, { location: new URL('http://localhost/?aquarium'), window: globalThis, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener: () => {}, innerWidth: 402, innerHeight: 874, devicePixelRatio: 3 });
const cacheDir = resolve('node_modules', `.vite-ride-${process.pid}`);
const vite = await createServer({ root, configFile: false, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error', cacheDir, optimizeDeps: { noDiscovery: true } });
const load = (p) => vite.ssrLoadModule('/src/' + p);

/** The time each picture stays: even, or as a busy phone gives it. */
const beat = (i) => (!uneven ? 1 / 60 : i % 97 === 96 ? 0.05 : i % 2 ? 0.025 : 0.008);

async function habitat(id) {
  if (id !== 'reef') {
    const people = (await load('aquarium/species.ts')).communities[id];
    if (people) return { nature: (await load('aquarium/nature/garden.ts')).garden(id), people };
    const { scape, build } = await (await load('aquarium/scapes/open.ts')).openTank(id);
    return { nature: build().finish(), people: scape.people };
  }
  const { rockHeight } = await load('aquarium/rocks.ts'), { makeCoral } = await load('aquarium/coral.ts');
  const { Relief } = await load('aquarium/nature/field.ts'), { enclosure } = await load('aquarium/nature/canopy.ts');
  const relief = new Relief(), colonies = makeCoral().children.filter((o) => o.geometry?.index).map((o) => o.geometry);
  for (const g of colonies) relief.raster(g);
  return { nature: { terrain: (x, z) => max(rockHeight(x, z), relief.top(x, z)), bed: rockHeight, front: relief.front(), gap: enclosure(colonies).gap }, people: (await load('aquarium/species.ts')).communities.reef };
}

const at = (list, q) => (list.length ? list[min(list.length - 1, Math.floor(q * list.length))] : 0);
const both = (list) => { const s = list.map(abs).sort((a, b) => a - b); return [at(s, 0.99), s.at(-1) ?? 0]; };
const wrap = (x) => atan2(Math.sin(x), Math.cos(x));

/** Reads one course of the camera: the numbers in the head of this file. */
function read({ poses, times, eyes, heads, inside = 0 }) {
  // Angular velocity in the world, from one view to the next: the turn of the axis of the lens, and of its horizon.
  const turn = [], slide = [];
  for (let i = 1; i < poses.length; i++) {
    const a = poses[i - 1], b = poses[i], t = times[i];
    const q = b.q.clone().multiply(a.q.clone().invert());
    if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    const s = hypot(q.x, q.y, q.z), k = s > 1e-9 ? (2 * atan2(s, q.w)) / s / t : 0;
    turn.push(new Vector3(q.x, q.y, q.z).multiplyScalar(k * deg));
    slide.push(new Vector3().subVectors(b.p, a.p).divideScalar(t));
  }
  const clock = times.slice(1), minutes = clock.reduce((a, b) => a + b, 0) / 60;
  const rate = (list) => list.slice(1).map((v, i) => new Vector3().subVectors(v, list[i]).divideScalar((clock[i] + clock[i + 1]) / 2));
  const swing = rate(turn), jerk = rate(swing), pull = rate(slide);
  const off = (list, limit) => { let n = 0; for (let i = 1; i < list.length - 1; i++) if (new Vector3().addVectors(list[i - 1], list[i + 1]).multiplyScalar(0.5).distanceTo(list[i]) > limit) n++; return n / minutes; };
  const turns = (limit, within) => {
    let n = 0, way = 0, since = 0;
    for (const [i, w] of turn.entries()) {
      since += clock[i];
      if (abs(w.y) < limit) continue;
      if (way && Math.sign(w.y) !== way && since < within) n++;
      way = Math.sign(w.y);
      since = 0;
    }
    return n / minutes;
  };
  // The delay that lays the course of the camera best over that of the fish, in steps of 5 ms.
  const clockAt = [0];
  for (const t of times.slice(1)) clockAt.push(clockAt.at(-1) + t);
  const sample = (list, t) => { let lo = 0, hi = clockAt.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (clockAt[m] > t) hi = m; else lo = m; } const u = max(0, min(1, (t - clockAt[lo]) / (clockAt[hi] - clockAt[lo]))); return new Vector3().lerpVectors(list[lo], list[hi], u); };
  let lag = 0, best = Infinity;
  const places = poses.map((p) => p.p);
  for (let d = -0.02; d < 0.6; d += 0.005) {
    let sum = 0;
    for (let t = 1; t < clockAt.at(-1) - 1; t += 0.05) sum += sample(places, t).distanceToSquared(sample(eyes, t - d));
    if (sum < best) { best = sum; lag = d; }
  }
  // The same for the turns, by how much they agree, in steps of 20 ms.
  const spin = (k) => clock.map((t, i) => new Vector3(wrap(heads[i + 1][k] - heads[i][k]) / t, 0, 0)), looks = spin(0), bodies = spin(1);
  let late = 0, agrees = -Infinity;
  for (let d = 0; d < 1.5; d += 0.02) {
    let sum = 0;
    for (let t = 2; t < clockAt.at(-1) - 1; t += 0.05) sum += sample(looks, t).x * sample(bodies, t - d).x;
    if (sum > agrees) { agrees = sum; late = d; }
  }
  const away = poses.map((p, i) => p.p.distanceTo(eyes[i])).sort((a, b) => a - b);
  const aside = heads.map(([look, body]) => abs(wrap(look - body)) * deg).sort((a, b) => a - b);
  return { turn: both(turn.map((v) => v.length())), change: both(swing.map((v) => v.length())), jerk: both(jerk.map((v) => v.length() / 1000)), pull: both(pull.map((v) => v.length())),
    kicks: off(turn, 4), shoves: off(slide, 0.06), flips: turns(30, 0.2), sways: turns(12, Infinity), lag: lag * 1000, late: late * 1000, away: at(away, 0.5), inside: (100 * inside) / poses.length, aside: at(aside, 0.5) };
}

const show = (name, r) => {
  if (args.includes('--short')) return;
  const n = (x, d = 0) => x.toFixed(d).padStart(d ? 6 : 5);
  console.log(name.padEnd(18), 'turn', n(r.turn[0]), n(r.turn[1]), ' change', n(r.change[0]), n(r.change[1]), ' jerk', n(r.jerk[0]), n(r.jerk[1]), ' pull', n(r.pull[0], 1), n(r.pull[1], 1),
    ' kicks', n(r.kicks), ' shoves', n(r.shoves), ' flips', n(r.flips, 1), ' sways', n(r.sways, 1), ' lag', n(r.lag), 'ms  late', n(r.late), 'ms', ' off', r.away.toFixed(3), ' inside', n(r.inside, 1), ' aside', n(r.aside));
};

const results = {}, traces = {};
try {
  const { viewfinder } = await load('aquarium/view.ts'), { stream } = await load('aquarium/nature/stream.ts'), { fit } = await load('aquarium/species.ts');
  const { seconds: clock } = await load('aquarium/light.ts');
  const { PerspectiveCamera, Quaternion } = await vite.ssrLoadModule('three/webgpu');
  async function pool(name) {
    const ride = rides[name], { nature, people } = await habitat(ride.tank), sum = Object.values(people).reduce((a, b) => a + b, 0), n = ride.total ?? sum;
    const world = { bed: nature.bed, gap: nature.gap };
    const school = stream(4821, 'rummy', nature.terrain, nature.front, undefined, [], ride.shoal ? { chromis: 18 } : fit(people, n));
    const shoal = ride.shoal ? (await load('aquarium/shoal.ts')).makeShoal(4821) : undefined;
    const residents = [];
    if (ride.residents) {
      const { inhabitant } = await load('aquarium/residents.ts'), { fromHash } = await load('genome/genome.ts');
      for (const g of ['2020000007', '2020000031'].slice(0, ride.residents)) residents.push(inhabitant(fromHash(g), residents.length, nature.terrain));
    }
    const population = [...(shoal?.fish ?? []), ...school.fish, ...residents], large = [...(shoal?.fish ?? []), ...residents];
    const count = ride.shoal ? 18 : n, idle = { active: false, controls: () => false };
    return { school, shoal, residents, population, large, count, world, idle };
  }
  /** One turn of the loop of the tank. Before 2026-12-30 the views looked at the fish as they stood, and then the fish moved. */
  function step(tank, views, dt, pilot = tank.idle) {
    clock.value += dt;
    for (const v of views) v.view.navigate(dt);
    for (const r of tank.residents) r.update(dt, pilot);
    tank.shoal?.update(dt, tank.residents, pilot);
    if (tank.school.swim) tank.school.swim(dt, tank.count, tank.large, pilot);
    for (const v of views) v.view.update(dt);
    if (!tank.school.swim) tank.school.update(dt, tank.count, 'high', 1, undefined, tank.large, pilot);
  }
  const mount = (tank) => {
    const camera = new PerspectiveCamera(40, 402 / 874, 0.01, 40);
    return { camera, view: viewfinder(camera, nothing, () => tank.population, () => {}, tank.world, 42) };
  };
  // A body is taken for a spindle nine tenths of its length long, a fifth thick and two fifths tall.
  const local = new Vector3(), turned = new Quaternion();
  const within = ({ world, population }, own, p) => p.y < world.bed(p.x, p.z) + 0.01 || world.gap(p.x, p.y, p.z, 0.05) < 0.04 || population.some(({ group: g }) => {
    if (g === own || !g.visible || g.position.distanceToSquared(p) > (0.5 * g.scale.x) ** 2) return false;
    local.subVectors(p, g.position).divideScalar(g.scale.x).applyQuaternion(turned.copy(g.quaternion).invert());
    return (local.x / 0.45) ** 2 + (local.y / 0.2) ** 2 + (local.z / 0.1) ** 2 < 1;
  });
  const pose = (camera) => ({ p: camera.position.clone(), q: new Quaternion().setFromRotationMatrix(camera.matrixWorld), fov: camera.fov });
  if (args.includes('--hand')) {
    // The same hand for every build: pushes, drags and a wall, told as the page tells them to the pilot.
    const tank = await pool('ryuboku');
    for (let i = 0; i < 240; i++) step(tank, [], 1 / 60);
    const fish = tank.school.fish.filter((f) => f.group.visible && f.specimen?.id === 'discus' || f.kind === 'rummy' && f.group.visible);
    const v = mount(tank), track = { poses: [], times: [], eyes: [], heads: [] };
    v.view.dive(fish[0]);
    const { pilot } = v.view;
    pilot.take();
    let t = 0;
    const answer = {}, looks = [], runs = [];
    for (let i = 0; t < 24; i++) {
      const dt = beat(i), s = t % 8;
      // A push for two seconds, then a drag of 0.7 radians over a third of a second, a stop, and a long run into the glass.
      pilot.forward = (s > 1 && s < 3) || s > 5 ? 1 : 0;
      if (s > 3.4 && s < 3.4 + 1 / 3) pilot.look((0.7 * dt * 3) * (t < 8 ? 1 : -1), 0);
      if (abs(s - 3.4) < dt / 2) looks.push({ t, from: pilot.heading });
      step(tank, [v], dt, pilot);
      t += dt;
      const p = pose(v.camera);
      track.poses.push(p);
      track.times.push(dt);
      track.eyes.push(pilot.target.group.position.clone());
      const f = new Vector3(0, 0, -1).applyQuaternion(p.q), look = atan2(-f.z, f.x);
      track.heads.push([look, pilot.bearing]);
      runs.push([t, look, p.p.clone()]);
    }
    // From the end of the drag to nine tenths of the way, and from the push to half of the full speed.
    const l = looks[0];
    const settled = runs.find(([t, look]) => t > l.t + 0.1 && abs(wrap(look - l.from)) > 0.63);
    const half = runs.find(([t, look]) => t > l.t && abs(wrap(look - l.from)) > 0.35);
    answer.half = (half[0] - l.t) * 1000 - 1000 / 6;
    answer.nine = (settled[0] - l.t) * 1000 - 300;
    const speeds = runs.slice(1).map(([t, , p], i) => [t, p.distanceTo(runs[i][2]) / (t - runs[i][0])]).filter(([t]) => t > 1 && t < 3), top = max(...speeds.map(([, v]) => v));
    answer.push = (speeds.find(([, v]) => v > top / 2)[0] - 1) * 1000;
    const r = read(track);
    show('hand', r);
    console.log(`  a drag: ${answer.half.toFixed(0)} ms behind the finger at half way, ${answer.nine.toFixed(0)} ms at nine tenths; a push: half of the full speed after ${answer.push.toFixed(0)} ms`);
    results.hand = { ...r, ...answer };
  } else {
    const names = !free[0] || free[0] === 'all' ? Object.keys(rides) : free[0].split(',');
    for (const name of names) {
      const tank = await pool(name), kindOf = (a) => (tank.residents.includes(a) ? 'resident' : tank.shoal?.fish.includes(a) ? 'shoal' : a.specimen?.id ?? a.kind);
      // The tank finds its feet first.
      for (let i = 0; i < 180; i++) step(tank, [], 1 / 60);
      const views = [];
      for (const [kind, k] of Object.entries(rides[name].who)) {
        const kin = tank.population.filter((a) => a.group.visible && kindOf(a) === kind);
        for (let i = 0; i < min(k, kin.length); i++) {
          const v = { ...mount(tank), name: `${name} ${kind} ${i + 1}`, track: { poses: [], times: [], eyes: [], heads: [] }, fish: kin[Math.floor((i + 0.5) * kin.length / k)] };
          v.view.dive(v.fish);
          views.push(v);
        }
      }
      let t = 0;
      for (let i = 0; t < seconds; i++) {
        const dt = beat(i);
        step(tank, views, dt);
        t += dt;
        for (const { camera, track, fish: { group: g } } of views) {
          if (within(tank, g, camera.position)) track.inside = (track.inside ?? 0) + 1;
          const p = pose(camera), c = new Vector3(1, 0, 0).applyQuaternion(g.quaternion), f = new Vector3(0, 0, -1).applyQuaternion(p.q);
          track.poses.push(p);
          track.times.push(dt);
          // Where the eye of the fish is at the time this picture stands for: it has just moved.
          track.eyes.push(c.clone().add(new Vector3(0, 0.054, 0)).multiplyScalar(0.31 * g.scale.x).add(g.position));
          track.heads.push([atan2(-f.z, f.x), atan2(-c.z, c.x)]);
        }
      }
      for (const v of views) {
        results[v.name] = read(v.track);
        show(v.name, results[v.name]);
        if (option('trace')) traces[v.name] = v.track.poses.map((p, i) => { const f = new Vector3(0, 0, -1).applyQuaternion(p.q); return [v.track.times[i], ...p.p.toArray(), atan2(-f.z, f.x), asin(f.y), p.fov, v.track.heads[i][1], ...v.track.eyes[i].toArray()].map((x) => +x.toFixed(5)); });
      }
    }
  }
} finally {
  await vite.close();
  rmSync(cacheDir, { recursive: true, force: true });
}
if (option('json')) writeFileSync(option('json'), JSON.stringify(results));
if (option('trace')) writeFileSync(option('trace'), JSON.stringify(traces));
const all = Object.values(results), mean = (f) => all.reduce((n, r) => n + f(r), 0) / all.length;
console.log('all'.padEnd(18), 'change', mean((r) => r.change[0]).toFixed(0), mean((r) => r.change[1]).toFixed(0), ' jerk', mean((r) => r.jerk[0]).toFixed(1), mean((r) => r.jerk[1]).toFixed(1), ' pull', mean((r) => r.pull[0]).toFixed(1), mean((r) => r.pull[1]).toFixed(1),
  ' kicks', mean((r) => r.kicks).toFixed(1), ' shoves', mean((r) => r.shoves).toFixed(1), ' flips', mean((r) => r.flips).toFixed(1), ' sways', mean((r) => r.sways).toFixed(1), ' lag', mean((r) => r.lag).toFixed(0), 'ms  late', mean((r) => r.late).toFixed(0), 'ms  aside', mean((r) => r.aside).toFixed(0));
// A hand starts and stops at once, and the lens with it: --hand only tells its numbers.
const limits = args.includes('--hand') ? {} : { kicks: 0, shoves: 6, flips: 0, inside: 0 };
const bad = Object.entries(results).filter(([, r]) => Object.entries(limits).some(([k, most]) => r[k] > most));
if (bad.length) {
  console.log(`${bad.length} of ${Object.keys(results).length} do not glide`);
  process.exitCode = 1;
}
