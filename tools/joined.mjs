/**
 * Everything is joined to everything: no part of an animal may float beside it, at rest or while it moves.
 * Builds specimens without a browser, as the page does, and looks at every shell of their meshes (a stem, a polyp, a
 * bell, a bead) and every organ of their coat.
 *
 *   node tools/joined.mjs [aquatic|micro|terrestrial|all] [family,family...] [--count=300] [--jobs=3]
 *                         [--seeds=1,2,3] [--rest] [--top=40] [--save=rows.jsonl] [--parts] [--pieces]
 *
 * A shell is joined where one end of it, a whole ring of its skin, lies on or inside the skin of another shell; the
 * ring may stand off by a twelfth of its own width (and an edge of it by half a pixel, while the other half is in the
 * flesh); or where one of its sides lies in that skin for half its length (a
 * comb along a flank, a veil along its hem); or where two bars of a lattice end in one and the same point, each about as
 * thick as the other: that is a knot; or where two stones of a reef go into one another. A touch of tips or a crossing
 * of two threads does not count. What hangs together with the largest skin is the animal; the rest is reported with the width of the gap in the pixels of
 * a phone that shows the whole animal (390 x 844), widest first. The same is asked again while it swims and after a
 * touch: the behaviour that drives the page drives it here, and the points move by the very nodes of the shader
 * (tools/tsl-cpu.mjs). --parts also names the parts that hold by less than a pixel there and are much wider than that;
 * --pieces lists what each loose piece is made of; --save writes each specimen as it is done.
 *
 * The woven families of the land are read by their nets (flora/terra/weave.ts), as they sway, after a touch, and the
 * animals on their bones; not yet read: lantern, tuft and maw (flora/garden.ts) and the microscope.
 *
 * What is apart in nature stands in APART, with the reason. Exit code 1 when something floats.
 */
import { fork } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), plain = args.filter((a) => !a.startsWith('--'));
const flag = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const HABITATS = ['aquatic', 'micro', 'terrestrial', 'all'];
const habitat = HABITATS.includes(plain[0]) ? plain.shift() : 'aquatic', want = plain[0]?.split(',');
const count = Number(flag('count', 300)), jobs = Number(flag('jobs', 3)), top = Number(flag('top', 40));

/** Things that are apart in life: the plan, how many animals it shows, and why. Each of them must still be whole. */
const APART = [{ plan: 'knot plait', bodies: 3, why: 'three garden eels in a plait: they hold on to one another by the turns, not by their flesh' }];

/** As in tools/builds.mjs: first seed and stride of every range the page draws from. */
const RANGES = [[1000003, 17], [2000000011, 977], [2020000011, 977], [1000004821, 977], [2100004821, 977], [2120004821, 977], [2130004821, 977]];
/** Seconds after birth at which it is looked at; it is touched at TOUCH. */
const MOMENTS = args.includes('--rest') ? [] : [2.4, 4.7, 6.15, 6.6, 7.6], TOUCH = 6;
/** How far a ring may stand off the skin, in shares of its width; and how far of the animal's length whatever its width. */
const EASE = 1 / 12, HAIR = 0.0004;
/** An edge of a foot may lift by this much of a pixel while the other half of it sits in the flesh; so may the root of a hair, which has no other half. */
const LIFT = 0.5;

async function lead() {
  const rows = [], self = fileURLToPath(import.meta.url), errors = [], save = flag('save');
  if (save) writeFileSync(save, '');
  const codes = await Promise.all(Array.from({ length: jobs }, (_v, job) => new Promise((done) => {
    const child = fork(self, [...args, `--job=${job}`]);
    child.on('message', (row) => { (row.error ? errors : rows).push(row); if (save) appendFileSync(save, `${JSON.stringify(row)}\n`); });
    child.on('exit', done);
  })));
  const families = {}, found = [];
  for (const r of rows) {
    const f = (families[r.family] ??= { n: 0, bad: 0, shells: 0, organs: 0, thin: 0 });
    f.n++; if (r.unread) f.unread = (f.unread ?? 0) + 1; f.shells += r.shells; f.organs += r.organs; if (r.loose.length) f.bad++; if (r.thin.length) f.thin++;
    for (const l of r.loose) found.push({ seed: r.seed, family: r.family, plan: r.plan, ...l });
  }
  found.sort((a, b) => b.px - a.px);
  for (const e of errors) console.log(`FAILS ${e.family} ${e.seed} ${e.error}`);
  for (const l of found.slice(0, top)) console.log(`${l.seed.padEnd(11)} ${l.family} / ${l.plan}  ${l.part}  ${l.n} of ${l.of} apart ${l.when}, gap ${l.px.toFixed(2)} px (${l.share.toFixed(2)} of its width)`);
  if (found.length > top) console.log(`... ${found.length - top} more`);
  if (args.includes('--parts')) for (const r of rows) for (const t of r.thin) console.log(`THIN ${r.seed} ${r.family} / ${r.plan}  ${t.part}  joined by ${t.px.toFixed(2)} px`);
  for (const [name, f] of Object.entries(families).sort()) console.log(f.unread ? `${name}: not read, its meshes carry no rows (${f.n})` : `${name}: ${f.bad} of ${f.n} with something apart (${f.shells} shells, ${f.organs} organs looked at)`);
  const bad = rows.filter((r) => r.loose.length).length;
  console.log(`${rows.length} specimens, ${bad} with something apart, ${errors.length} fail`);
  process.exit(bad || errors.length || !rows.length || codes.some((c) => c !== 0) ? 1 : 0);
}

async function work(job) {
  process.on('disconnect', () => process.exit());
  const { createServer } = await import('vite');
  globalThis.location ??= { search: '' };
  globalThis.fetch = () => new Promise(() => {});
  const serve = (plugins) => createServer({ plugins, server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  // One copy of the code builds, as on the page; the other has the nodes of the movement read by the CPU.
  const vite = await serve([]), cpu = await serve([{ name: 'tsl-cpu', enforce: 'pre', transform: (code, id) => (id.includes('/src/motion/') ? code.replace(/'three\/tsl'/g, "'/tools/tsl-cpu.mjs'") : undefined) }]);
  try {
    const load = (server, paths) => Promise.all(paths.map((p) => server.ssrLoadModule(p)));
    const [{ buildCreature }, { fromSeed }, { category, microForm }, { Behaviour }, real, realRig, { buildPlan }, { creatureKey }, { own }, terra] = await load(vite,
      ['/src/creature/creature.ts', '/src/genome/genome.ts', '/src/genome/collection.ts', '/src/motion/behaviour.ts', '/src/motion/sway.ts', '/src/motion/rig.ts', '/src/creature/plans.ts', '/src/creature/coat.ts', '/src/creature/tissue.ts', '/src/flora/terra/living.ts']);
    const { Vector3 } = await import('three/webgpu');
    const move = await mover(cpu, real, realRig, own);
    const name = (g) => (g.habitat.kind === 'micro' ? microForm(g) : category(g)), tally = {};
    for (const [seed, genome, family] of flag('seeds') ? listed() : walk()) {
      try {
        performance.now = genome.habitat.kind === 'terrestrial' ? () => clock.now : REAL_NOW;
        const creature = buildCreature(genome);
        for (let i = 0; i < 1000 && creature.bakedMs === undefined; i++) creature.work(50);
        const plan = genome.habitat.kind === 'aquatic' ? buildPlan(genome, creatureKey(genome)) : undefined;
        process.send({ seed, family, plan: creature.family ?? creature.plan, ...look(creature, genome, plan, move, { Behaviour, Vector3, terra }) });
        creature.dispose?.();
      } catch (e) { process.send({ seed, family, error: String(e.stack).split('\n').slice(0, 4).map((l) => l.trim().replace(/\(?\/.*\/(src|tools)\//, '($1/')).join(' ') }); }
    }
    function* listed() { for (const [i, s] of flag('seeds').split(',').entries()) if (i % jobs === job) { const g = fromSeed(Number(s)); yield [s, g, name(g)]; } }
    function* walk() {
      for (const [first, step] of RANGES) for (let i = 0, hits = 0; i < 400000; i++) {
        if (i > 400 && !hits) break;
        if (i > 20000 && Object.values(tally).every((n) => n >= count)) break;
        const seed = first + i * step, g = fromSeed(seed);
        if (habitat !== 'all' && g.habitat.kind !== habitat) continue;
        hits++;
        const family = name(g);
        if (want && !want.includes(family)) continue;
        const n = (tally[family] = (tally[family] ?? 0) + 1);
        if (n <= count && n % jobs === job) yield [String(seed), g, family];
        if (want && want.every((f) => tally[f] >= count)) return;
      }
    }
  } finally { await vite.close(); await cpu.close(); }
  process.disconnect();
}

/** The vertex stages of the animals (creature/tissue.ts, material.ts), as far as they move a point. */
async function mover(server, real, realRig, own) {
  const [{ sway, bodyPoint, curlPoint }, { organ }, { rig, rigRows, bonePoint, curlPoint2 }, field, { veilFold }, { vec3, sin, select, points }] = await Promise.all(
    ['/src/motion/sway.ts', '/src/motion/organ.ts', '/src/motion/rig.ts', '/src/motion/field.ts', '/src/motion/veil.ts', '/tools/tsl-cpu.mjs'].map((p) => server.ssrLoadModule(p)));
  const read = (geometry, key) => { const a = geometry.getAttribute(key); return points(...['getX', 'getY', 'getZ', 'getW'].slice(0, a.itemSize).map((get) => Float64Array.from({ length: a.count }, (_, i) => a[get](i)))); };
  const flat = (node, n) => { const out = new Float32Array(n * 3); node.c.forEach((c, k) => { for (let i = 0; i < n; i++) out[i * 3 + k] = typeof c === 'number' ? c : c[i]; }); return out; };
  /** The attributes of a mesh by name, read once. */
  const kept = new WeakMap(), of = (geometry) => { let a = kept.get(geometry); if (!a) kept.set(geometry, (a = {})); return (key) => (a[key] ??= read(geometry, key)); };
  const body = {
    tissue(a) {
      const p = a('position'), centre = a('centre'), along = a('along'), part = a('part'), flex = a('flex');
      if (rig.way.value === 1) return bonePoint(p, vec3(0, 1, 0), centre).point;
      const free = () => bodyPoint(p.add(flex.xyz.mul(organ(flex.w, sway.time.mul(own.rate.value)))), along.x, centre, part.x);
      if (rig.way.value !== 2) return free();
      const curled = part.x.greaterThan(0.999), rolled = curlPoint2(p, vec3(0, 1, 0), centre, flex.mul(select(curled, 1, 0)).add(select(curled, 0, 1)), along.x, part.x).point;
      return select(curled, rolled.add(bodyPoint(centre, flex.w.fract(), centre, part.x.fract())).sub(centre), free());
    },
    body: (a) => bodyPoint(curlPoint(a('position'), a('centre'), a('aux')), a('along').x, a('centre'), a('part').x),
    curler: (a) => bodyPoint(a('position').add(vec3(0, a('aux').y.mul(sin(a('aux').z.sub(sway.stroke.x.mul(sway.finRatio)))), 0)), a('along').x, a('centre'), a('part').x),
    fish(a) {
      const aux = a('aux'), phase = a('along').x.mul(10.3).sub(sway.stroke.x).add(aux.x.mul(1.4));
      return bodyPoint(a('position').add(vec3(0, sin(phase).mul(aux.z), sin(phase.add(1.3)).mul(aux.w))), a('along').x, a('centre'), a('part').x);
    },
  };
  return {
    /** Hands over what the behaviour has set for this moment. */
    set(creature) {
      for (const [key, u] of Object.entries(real.sway)) {
        const to = sway[key]; if (u.array) u.array.forEach((v, i) => to.array[i].copy(v)); else if (typeof u.value === 'number') to.value = u.value; else to.value.copy(u.value);
      }
      field.setWaves(creature.waves);
      rig.way.value = realRig.rig.way.value; realRig.rigRows.forEach((r, i) => rigRows[i].copy(r));
    },
    skin: (kind, geometry, n) => flat(body[kind](of(geometry)), n),
    // Not kept: the page itself moves the eyes of an animal with joints (creature.ts, animateJoints).
    roots(geometry, n) { const a = (key) => read(geometry, key); return flat(bodyPoint(a('iRoot'), a('iParams').z, a('iCentre'), a('iLook').w), n); },
    hem(geometry, n) { const a = of(geometry); return flat(bodyPoint(a('position').add(veilFold(a('fold'), a('along').y, a('normal'), a('ftan')).offset), a('along').x, a('centre'), a('part').x), n); },
  };
}

/**
 * The woven specimens of the land: their nets, and the vertex stage of flora/terra/living.ts (`placed`) for a moment.
 * Kept in step with it by hand. Spores (bone -2) are on their way through the air and are left out.
 */
function weaver(creature, mesh, { living, boneRows }) {
  const g = mesh.geometry, { array: data, stride } = g.getAttribute('position').data, n = g.userData.nets, nets = [], parts = [], kinds = new Map();
  for (let q = 0; q < n.length; q += 3) {
    const [start, columns, rows] = [n[q], n[q + 1], n[q + 2]], o = start * stride; if (data[o + 26] < -1.5) continue;
    // Round, if its last column lies on its first.
    let wrap = true; for (let j = 0; j <= rows && wrap; j++) { const a = (start + j * (columns + 1)) * stride, b = a + columns * stride; wrap = Math.hypot(data[a] - data[b], data[a + 1] - data[b + 1], data[a + 2] - data[b + 2]) < 1e-5; }
    const layer = LAND_LAYERS[data[o + 14]], key = `${layer} ${rows} ${columns}`; let part = kinds.get(key);
    if (part === undefined) { kinds.set(key, (part = parts.length)); parts.push({ layer, rows, sides: columns }); }
    nets.push({ start, columns, rows, wrap, part });
  }
  const end = n.length ? n.at(-3) + (n.at(-2) + 1) * (n.at(-1) + 1) : 0, own = new Uint8Array(g.getAttribute('position').count);
  for (const { start, columns, rows } of nets) own.fill(1, start, start + (columns + 1) * (rows + 1));
  // Down and dew are sown on the skin itself (Weave.dress), after the last net.
  const index = g.index.array.slice(0, g.userData.woven).filter((_v, i, all) => { const t = i - (i % 3); return all[t] < end && own[all[t]]; });
  // A net says nothing about which way round it is woven, and most tubes come out with their faces inwards: turned, so that a point
  // behind the skin is in the flesh, as in the sea. Without it a hair beside a limb was taken for one inside it.
  const netOf = new Int32Array(own.length), volume = new Float64Array(nets.length); nets.forEach(({ start, columns, rows }, k) => netOf.fill(k, start, start + (columns + 1) * (rows + 1)));
  for (let i = 0; i < index.length; i += 3) {
    const k = netOf[index[i]], from = nets[k].start * stride, [a, b, c] = [0, 1, 2].map((j) => [0, 1, 2].map((x) => data[index[i + j] * stride + x] - data[from + x]));
    volume[k] += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  for (let i = 0; i < index.length; i += 3) { const k = netOf[index[i]]; if (nets[k].wrap && volume[k] < 0) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]; }
  const animal = mesh.userData.tread === 1, wind = living.wind.value, reach = living.reach.value, from = clock.now;
  let last = 0; const tap = [0, 1, 2].map((k) => data[(nets[0]?.start ?? 0) * stride + k]), step = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  return {
    nets, parts, index, rooted: !animal,
    at(t) {
      // An animal is walked there, step by step.
      if (animal) { if (!t) creature.wake(); for (; last < t; last = Math.min(t, last + 1 / 30)) { clock.now = from + last * 1000; creature.work(0); } clock.now = from + t * 1000; creature.work(0); }
      const N = own.length, out = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        const o = i * stride, d = data, x = d[o], y = d[o + 1], z = d[o + 2], phase = d[o + 24], loose = d[o + 25], bone = d[o + 26], away = Math.hypot(x - tap[0], y - tap[1], z - tap[2]) / reach, age = t - 6 - away * 0.7;
        const flinch = step(0, 0.35, age) * Math.exp(-Math.max(age - 0.5, 0) / 1.7) * d[o + 30] * Math.exp(-0.8 * away * away);
        const k = Math.min(Math.max((Math.sin(t * 0.55 * d[o + 31] + phase) * 0.5 + 0.5) * d[o + 27] + flinch, 0), 1), mix = (a) => d[o + a] * (1 - k) + d[o + a + 3] * k;
        const gust = 0.6 * Math.sin(t * wind.w + x * 0.7 + z * 0.5) + 0.28 * Math.sin(t * wind.w * 2.3 + phase) + 0.25, push = gust * wind.z * loose;
        const nx = mix(6), ny = mix(7), nz = mix(8), l = Math.hypot(nx, ny, nz) || 1, swell = d[o + 28] * Math.sin(d[o + 29] - t * d[o + 31] * 1.9) / l;
        let px = mix(0) + wind.x * push + nx * swell, py = mix(1) - (push * push * 0.105) / Math.max(loose, 1e-4) + ny * swell, pz = mix(2) + wind.y * push + Math.sin(t * 1.31 + phase * 1.7) * loose * 0.12 + nz * swell;
        if (animal && bone > -0.5) {
          const b = Math.floor(Math.max(bone, 0)), f = Math.max(bone, 0) - b, row = (r) => { const p = boneRows[b * 3 + r], q = boneRows[Math.min(b + 1, boneRows.length / 3 - 1) * 3 + r], on = (v) => v.x * px + v.y * py + v.z * pz + v.w; return on(p) * (1 - f) + on(q) * f; };
          [px, py, pz] = [row(0), row(1), row(2)];
        }
        out[i * 3] = px; out[i * 3 + 1] = py; out[i * 3 + 2] = pz;
      }
      return out;
    },
  };
}
const LAND_LAYERS = ['vein', 'velvet', 'skin', 'bark', 'paper', 'thallus', 'stone', 'wax', 'shell'];
/** The page's clock, which the animals of the land walk by. */
const clock = { now: 1000 }, REAL_NOW = performance.now.bind(performance);

/** Everything of one specimen that has skin: which vertices, in which rings, in which shells. */
function look(creature, genome, plan, move, { Behaviour, Vector3, terra }) {
  let body, frill; const coats = [];
  creature.space.traverse((o) => { if (!o.geometry) return; if (o.userData.elements) coats.push(o); else if (o.geometry.attributes.fold) frill ??= o; else body ??= o; });
  const g = body.geometry, position = g.getAttribute('position'), N = position.count, land = g.userData.nets && weaver(creature, body, terra), index = land ? land.index : g.index.array;
  const rest = land ? land.at(0) : new Float32Array(N * 3); if (!land) for (let i = 0; i < N; i++) { rest[i * 3] = position.getX(i); rest[i * 3 + 1] = position.getY(i); rest[i * 3 + 2] = position.getZ(i); }
  const size = creature.size, b = creature.bounds, px = 0.8 * Math.min(390 / (b.max.x - b.min.x), 844 / (b.max.y - b.min.y));

  // Shells: what triangles and equal places hold together.
  const up = new Int32Array(N).map((_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const drawn = new Uint8Array(N);
  // A triangle without a face joins nothing (the way from the tip of a stem to the root of the next).
  for (let i = 0; i < index.length; i += 3) if (area(rest, index[i], index[i + 1], index[i + 2]) > 1e-13) { const a = find(index[i]), c = find(index[i + 1]), d = find(index[i + 2]); up[c] = a; up[d] = a; drawn[index[i]] = drawn[index[i + 1]] = drawn[index[i + 2]] = 1; }
  // Rings: rows of the grid each part is drawn on. The seam of a ring is one place with two names.
  const rings = [];
  let v = 0;
  const parts = land?.parts ?? plan?.body.parts ?? [];
  const known = !!land || parts.reduce((s, p) => s + (p.rows + 1) * (p.sides + 1), 0) === N;
  // A mesh that does not say in which rows it was drawn (the microscope, the first three families of the land) has no ends to ask about.
  if (!known) return { shells: 0, organs: 0, loose: [], thin: [], unread: true };
  if (land) for (const { part, start, columns, rows, wrap } of land.nets) for (let i = 0, v = start; i <= rows; i++, v += columns + 1) {
    if (wrap && drawn[v] && drawn[v + columns]) up[find(v + columns)] = find(v);
    if (drawn[v] || drawn[v + 1]) rings.push({ part, row: i, from: drawn[v] ? v : v + 1, n: wrap ? columns : columns + 1 - (drawn[v] ? 0 : 1) });
  } else parts.forEach((p, k) => { for (let i = 0; i <= p.rows; i++, v += p.sides + 1) { if (drawn[v] && drawn[v + p.sides]) up[find(v + p.sides)] = find(v); if (drawn[v]) rings.push({ part: k, row: i, from: v, n: p.sides, sliver: p.sliver }); } });
  const shells = new Map(), shellOf = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) if (drawn[i]) { const r = find(i); let s = shells.get(r); if (!s) shells.set(r, (s = { id: shells.size, part: 0, rings: [], area: 0, vertices: [] })); shellOf[i] = s.id; if (!known) s.vertices.push(i); }
  const all = [...shells.values()];
  for (const r of rings) { const s = all[shellOf[r.from]]; s.part = r.part; s.rings.push(r); }
  const open = land && new Uint8Array(all.length); if (land) for (const { start, wrap } of land.nets) if (!wrap && shellOf[start + 1] >= 0) open[shellOf[start + 1]] = 1;
  const P = (a, i, out) => { out[0] = a[i * 3]; out[1] = a[i * 3 + 1]; out[2] = a[i * 3 + 2]; };
  for (let i = 0; i < index.length; i += 3) if (shellOf[index[i]] >= 0) all[shellOf[index[i]]].area += area(rest, index[i], index[i + 1], index[i + 2]);

  const joints = new Joints(index, shellOf, size, LIFT / px), tests = { shells: all.length, organs: 0 }; joints.flat = open; joints.all = all;
  const loose = new Map(), thin = new Map();
  const kinds = plan ? (plan.tissue ? 'tissue' : plan.family === 'pisces' ? 'fish' : plan.family === 'curler' ? 'curler' : 'body') : undefined;
  const report = (key, part, share, gap, of, when, n = 1, ring) => {
    let l = loose.get(key); if (!l) loose.set(key, (l = { part, n: 0, of, px: 0, share: 0, at: new Set(), now: 0, look: -1 }));
    l.at.add(when); if (l.look !== looks) { l.look = looks; l.now = 0; } l.now += n; l.n = Math.min(Math.max(l.n, l.now), of);
    if (gap * px > l.px) { l.px = gap * px; l.share = share; if (ring) l.where = [0, 1, 2].map((k) => +rest[ring.from * 3 + k].toFixed(3)); }
    // Which stems of a thicket, or hairs of a fringe: their numbers, in the order the plan asked for them.
    if (ring && of > 1 && (l.stems ??= []).length < 12) { const k = Math.floor(ring.row / (parts[ring.part]?.run ?? 1)); if (!l.stems.includes(k)) l.stems.push(k); }
  };
  const label = (k) => { const p = parts[k]; return p?.layer ? `${p.layer} ${p.rows} x ${p.sides}` : p ? `part ${k} (${p.run ? `stems of ${p.run}` : p.rows} x ${p.sides}${p.sliver ? ' slivers' : ''})` : 'skin'; };

  const bodies = APART.find((x) => x.plan === (creature.family ?? creature.plan))?.bodies ?? 1;
  /** A stone, not an organ: it needs no foot, it lies in the next one. */
  const solid = (s) => parts[s.part]?.sd?.(3, 3, 3) < 50;
  let looks = 0; const everything = new Uint8Array(all.length).fill(1);
  const check = (now, when) => {
    joints.set(now); looks++;
    const root = new Int32Array(all.length).map((_, i) => i), top = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, tie = (a, c) => { root[top(a)] = top(c); };
    // Hairs come by the thousand and are all sown by one line of code: some of each kind are enough.
    const sown = new Map(), meet = new Map();
    for (const s of all) {
      // A crumb of a triangle at a pole, without a ring of its own.
      if (!s.rings.length) { s.skip = true; continue; }
      if (s.rings[0].sliver) { const n = (sown.get(s.part) ?? 0) + 1; sown.set(s.part, n); if (n % 7 !== 1) { s.skip = true; continue; } }
      seek(s);
      if (solid(s)) for (const r of s.rings) for (let j = 0; j < r.n; j += 5) { const i = (r.from + j) * 3; for (const o of joints.within(now[i], now[i + 1], now[i + 2], s.id)) if (solid(all[o])) tie(s.id, o); }
    }
    function seek(s) {
      for (const r of ends(s)) { const seat = joints.seated(now, r, s.id); if (!seat) continue; s.seat = r; for (const o of seat.on) tie(s.id, o); if (when === 'at rest') s.neck = neck(s, r, seat.wide); return; }
      const sides = joints.seam(now, s, s.side); if (sides) { s.side = sides.side; for (const o of sides.on) tie(s.id, o); }
    }
    /** The middle and the width of an end; and those of all shells of a part, worked out when the first of them is asked for. */
    function knot(r) { if (r.sliver) return null; const w = joints.width(now, r); if (w < 2 * HAIR * size) return null; let x = 0, y = 0, z = 0; for (let j = 0; j < r.n; j++) { x += now[(r.from + j) * 3] / r.n; y += now[(r.from + j) * 3 + 1] / r.n; z += now[(r.from + j) * 3 + 2] / r.n; } return { x, y, z, w }; }
    function knots(part) { let list = meet.get(part); if (!list) meet.set(part, (list = all.filter((o) => o.part === part).flatMap((o) => ends(o).map((r) => ({ id: o.id, ...knot(r) })).filter((k) => k.w)))); return list; }
    /** How thick the join is: the widest ring of that end that sits in the other skin. The first one is the tip of a round foot. */
    function neck(s, r, wide) { for (const o of ends(s)) if (o !== r && Math.abs(o.row - r.row) < 9) wide = Math.max(wide, joints.seated(now, o, s.id)?.wide ?? 0); return wide; }
    const weight = new Map(); for (const s of all) weight.set(top(s.id), (weight.get(top(s.id)) ?? 0) + s.area);
    let main = [...weight].sort((a, c) => c[1] - a[1])[0][0];
    // A plant stands in the ground: what reaches it, or lies on its moss, is joined by it, a stone as much as a stem.
    if (land?.rooted) { const low = all.filter((s) => !s.skip && joints.box(s.id)[1] < Math.max(0.02 * size, 0.07)); for (const s of low) tie(s.id, low[0].id); if (low.length) main = low[0].id; }
    // Bars of a lattice hold each other two by two; the knots they share make one cage of them.
    for (const s of all) if (!s.skip && top(s.id) !== top(main)) for (const e of ends(s)) { const a = knot(e); if (a) for (const b of knots(s.part)) if (b.id !== s.id && Math.min(a.w, b.w) > 0.5 * Math.max(a.w, b.w) && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < EASE * Math.min(a.w, b.w)) tie(s.id, b.id); }
    // A stalk has two ends, and was tied by the first that holds: a float at one, the animal at the other.
    for (let again = true; again;) {
      again = false;
      for (const s of all) if (!s.skip && top(s.id) !== top(main)) for (const r of ends(s)) { const seat = joints.seated(now, r, s.id); if (seat && [...seat.on].some((o) => top(o) === top(main))) { tie(s.id, main); again = true; break; } }
    }
    // A large part may hang from a small one: a bell that sits on the end of its stalk. Ask the other way round.
    for (let again = true; again;) {
      again = false;
      for (const s of all) if (!s.skip && top(s.id) !== top(main)) {
        const box = joints.box(s.id);
        for (const o of all) if (top(o.id) === top(main) && joints.near(box, o.id) && ends(o).some((r) => joints.seated(now, r, o.id, s.id))) { tie(s.id, o.id); again = true; break; }
      }
    }
    // What is loose may hold together too: a drop on its hair is one piece with it, and out of place only where the hair is.
    if (land) for (const s of all) if (!s.skip && top(s.id) !== top(main)) {
      const box = joints.box(s.id);
      for (const o of all) if (!o.skip && top(o.id) !== top(main) && top(o.id) !== top(s.id) && joints.near(box, o.id) && ends(o).some((r) => joints.seated(now, r, o.id, s.id))) tie(s.id, o.id);
    }
    main = top(main);
    // Where a picture holds more than one animal, the next largest pieces are the others.
    if (bodies > 1) { const heavy = new Map(); for (const s of all) heavy.set(top(s.id), (heavy.get(top(s.id)) ?? 0) + s.area); for (const [t] of [...heavy].sort((a, c) => c[1] - a[1]).slice(1, bodies)) tie(t, main); main = top(main); }
    const apart = all.filter((s) => !s.skip && top(s.id) !== main);
    const stands = new Uint8Array(all.length); for (const s of all) if (top(s.id) === main) stands[s.id] = 1;
    // Of a piece that hangs together, only its nearest end is out of place.
    const pieces = new Map(), many = new Map(), seen = new Map(); for (const s of apart) many.set(s.part, (many.get(s.part) ?? 0) + 1);
    for (const s of apart) {
      // Forty of a part say how far its shells stand off.
      const k = seen.get(s.part) ?? 0; seen.set(s.part, k + 1); if (k % Math.ceil(many.get(s.part) / 40)) continue;
      let best = { gap: Infinity, wide: 1 };
      const close = ends(s).map((r) => [joints.depth(now[r.from * 3], now[r.from * 3 + 1], now[r.from * 3 + 2], joints.h, stands), r]).sort((a, b) => a[0] - b[0]);
      for (const [, r] of close.slice(0, 3)) { const q = joints.stand(now, r, stands); if (q.gap < best.gap) best = q; }
      const t = top(s.id), old = pieces.get(t); if (!old || best.gap < old.best.gap) pieces.set(t, { s, best });
    }
    if (args.includes('--pieces')) for (const [t, { best }] of pieces) {
      const of = {}; for (const s of apart) if (top(s.id) === t) (of[label(s.part)] ??= []).push(Math.floor(s.rings[0].row / (parts[s.part]?.run ?? 1e9)));
      console.log(`  ${when}, a piece ${(best.gap * px).toFixed(2)} px off: ${Object.entries(of).map(([l, k]) => `${l} no. ${k.slice(0, 6).join(' ')}${k.length > 6 ? ' ...' : ''}`).join('; ')}`);
    }
    // It may hang in a hollow without a gap to measure, a body loose in the mouth of its shell: that is apart too.
    for (const { s, best } of pieces.values()) report(`${s.part}`, label(s.part), best.gap / Math.max(best.wide, 1e-9), Math.max(best.gap, 0.2 / px), all.filter((o) => o.part === s.part).length, when, Math.ceil(many.get(s.part) / 40), s.rings[0]);
    return stands;
  };
  const organs = (coat, roots, stands, when) => {
    const list = coat.userData.elements;
    for (let i = 0; i < list.length; i++) {
      const e = list[i], d = joints.depth(roots[i * 3], roots[i * 3 + 1], roots[i * 3 + 2], e.radius, stands); if (when === 'at rest') tests.organs++;
      if (d > 0.35 * e.radius + HAIR * size) report(`${e.kind}:${e.variant}`, `${e.kind} ${e.variant}`, d / (2 * e.radius), d, list.length, when);
    }
  };
  const same = (now, a, b) => Math.hypot(...[0, 1, 2].map((j) => now[a * 39 + j] - now[b * 39 + j])) < HAIR * size;
  const hems = (now, when) => {
    // A sheet hangs by the line it is rooted on. A veil may leave the body at one end and trail; a hem may not lift in the middle.
    // Two sheets on one rib are a leaf: it is held by its foot, two rows deep, and what it brushes further out does not hold it.
    for (const [from, to] of (sheets ??= hung())) {
      const off = []; for (let i = from; i <= to; i++) off.push(Math.max(joints.depth(now[i * 39], now[i * 39 + 1], now[i * 39 + 2], 0.02 * size, everything), 0));
      const held = off.map((d) => d <= 0.006 * size), first = held.indexOf(true), last = held.lastIndexOf(true), ring = Math.hypot(...[0, 1, 2].map((j) => now[from * 39 + j] - now[to * 39 + j])) < HAIR * size;
      if (sheets.some(([a, b]) => a !== from && b - a === to - from && same(now, a, from) && same(now, b, to))) {
        const foot = Math.min(Math.max(...off.slice(0, 2)), Math.max(...off.slice(-2))); if (foot > 0.006 * size) report('frill', 'foot of a leaf', foot / size, foot, sheets.length, when);
        continue;
      }
      const gap = last - first < 2 ? Math.min(...off) : Math.max(0, ...off.filter((_d, i) => !held[i] && (ring || (i > first && i < last))));
      if (gap > 0.006 * size || last - first < 2) report('frill', 'root line of a frill', gap / size, gap, sheets.length, when);
    }
  };
  /** First and last row of every sheet of the frills: rows of one sheet share triangles. Thirteen points across. */
  let sheets;
  const hung = () => {
    const index = frill.geometry.getIndex().array, next = new Set(), rows = frill.geometry.getAttribute('position').count / 13, out = [];
    for (let i = 0; i < index.length; i += 3) { const a = [0, 1, 2].map((k) => Math.floor(index[i + k] / 13)); next.add(Math.min(...a)); }
    for (let i = 0, from = 0; i < rows; i++) if (!next.has(i)) { out.push([from, i]); from = i + 1; }
    return out;
  };
  const flat = (geometry, key) => { const a = geometry.getAttribute(key), out = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { out[i * 3] = a.getX(i); out[i * 3 + 1] = a.getY(i); out[i * 3 + 2] = a.getZ(i); } return out; };
  const stands = check(rest, 'at rest');
  for (const c of coats) organs(c, flat(c.geometry, 'iRoot'), stands, 'at rest');
  if (frill) hems(flat(frill.geometry, 'position'), 'at rest');
  // A hair is as thin as its root; what looks loose is a part much wider than what holds it.
  const widest = (s) => s.rings.reduce((m, r) => (r.sliver ? m : Math.max(m, joints.width(rest, r))), 0);
  for (const s of all) if (s.neck !== undefined && s.neck * px < 1 && widest(s) > 2.5 * s.neck) { const t = thin.get(s.part); if (!t || s.neck * px < t.px) thin.set(s.part, { part: label(s.part), px: s.neck * px }); }

  if (kinds && MOMENTS.length) {
    let seed = genome.seeds[0]; const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const behaviour = new Behaviour(genome, creature.waves, creature, random), dt = 1 / 30;
    let t = 0, next = 0, touched = false;
    const spot = new Vector3(rest[0], rest[1], rest[2]);
    while (next < MOMENTS.length) {
      t += dt;
      if (!touched && t >= TOUCH) { behaviour.touch(spot); touched = true; }
      behaviour.update(dt, t); creature.pose?.(t, behaviour.turnRate, behaviour.sinceTouch);
      if (t < MOMENTS[next]) continue;
      next++;
      move.set(creature); const now = move.skin(kinds, g, N);
      const when = t < TOUCH ? 'as it swims' : 'after a touch', on = check(now, when);
      for (const c of coats) organs(c, move.roots(c.geometry, c.userData.elements.length), on, when);
      if (frill) hems(move.hem(frill.geometry, frill.geometry.getAttribute('position').count), when);
    }
  }
  if (land && MOMENTS.length) for (const t of MOMENTS) check(land.at(t), t < TOUCH ? 'as it sways' : 'after a touch');
  const out = [...loose.values()].map(({ at, now: _n, look: _l, ...l }) => ({ ...l, when: [...at].join(', ') })).filter((l) => l.px > 0.15);
  return { ...tests, loose: out, thin: [...thin.values()] };

  /** The rings by which a shell may hang: from both ends inwards, a fifth of its length each. */
  function ends(s) {
    if (s.seat) { const { seat } = s; return [seat, ...list().filter((r) => r !== seat)]; }
    return list();
    function list() {
      if (s.tips) return s.tips;
      const r = s.rings.filter((q) => q.sliver || wide(rest, q) > 1e-6), k = Math.max(Math.min(Math.ceil(r.length * 0.2), 8), 2), out = [];
      for (let i = 0; i < Math.min(k, r.length); i++) { out.push(r[i]); if (r.length - 1 - i > i) out.push(r[r.length - 1 - i]); }
      return (s.tips = out);
    }
  }
}

const area = (p, a, b, c) => {
  a *= 3; b *= 3; c *= 3;
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  return 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
};
/** Width of a ring: the longest way across it. */
function wide(p, { from, n }) {
  let w = 0;
  for (let j = 0; j < n; j++) { const a = (from + j) * 3, b = (from + ((j + (n >> 1)) % n)) * 3; w = Math.max(w, Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2])); }
  return w;
}

/** Distances to the skin of a specimen as it stands at one moment, by a grid of its triangles. */
class Joints {
  constructor(index, shellOf, size, lift) { this.lift = lift; this.index = index; this.shellOf = shellOf; this.size = size; this.stamp = new Int32Array(index.length / 3); this.turn = 0; this.found = new Map(); }

  set(p) {
    const { index, shellOf } = this, T = index.length / 3; this.p = p;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { const v = p[i + k]; if (!Number.isFinite(v)) throw new Error('a point went nowhere'); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-6), h = (this.h = span / Math.min(Math.max(Math.round(Math.sqrt(T) / 3), 24), 110)), D = (this.D = [0, 1, 2].map((k) => Math.floor((hi[k] - lo[k]) / h) + 1)); this.lo = lo;
    const start = new Int32Array(D[0] * D[1] * D[2] + 1), cells = (t, f) => {
      const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, c = index[t * 3 + 2] * 3, r = [0, 1, 2].flatMap((k) => [Math.floor((Math.min(p[a + k], p[b + k], p[c + k]) - lo[k]) / h), Math.floor((Math.max(p[a + k], p[b + k], p[c + k]) - lo[k]) / h)]);
      for (let x = r[0]; x <= r[1]; x++) for (let y = r[2]; y <= r[3]; y++) for (let z = r[4]; z <= r[5]; z++) f(x + D[0] * (y + D[1] * z));
    };
    for (let t = 0; t < T; t++) if (shellOf[index[t * 3]] >= 0) cells(t, (c) => { start[c + 1]++; });
    for (let c = 1; c < start.length; c++) start[c] += start[c - 1];
    const list = new Int32Array(start[start.length - 1]), fill = start.slice();
    for (let t = 0; t < T; t++) if (shellOf[index[t * 3]] >= 0) cells(t, (c) => { list[fill[c]++] = t; });
    // A ball round every triangle: most are turned down by it.
    const ball = (this.ball = new Float32Array(T * 4));
    for (let t = 0; t < T; t++) {
      const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, c = index[t * 3 + 2] * 3, x = (p[a] + p[b] + p[c]) / 3, y = (p[a + 1] + p[b + 1] + p[c + 1]) / 3, z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3;
      ball[t * 4] = x; ball[t * 4 + 1] = y; ball[t * 4 + 2] = z; let l = 0;
      for (const q of [a, b, c]) l = Math.max(l, (p[q] - x) ** 2 + (p[q + 1] - y) ** 2 + (p[q + 2] - z) ** 2);
      ball[t * 4 + 3] = Math.sqrt(l) * 1.0001;
    }
    this.start = start; this.list = list; this.boxes = null; this.widths = new Float32Array(p.length / 3);
  }

  /** Signed distance to every shell within `R` of a point, below zero behind its skin. With `stands`, to the nearest of those only. */
  around(x, y, z, R, own, only = -1, stands = null) {
    const { p, index, shellOf, lo, h, D, start, list, stamp, found, ball } = this, turn = ++this.turn; found.clear();
    const r = [x, y, z].flatMap((v, k) => [Math.max(Math.floor((v - R - lo[k]) / h), 0), Math.min(Math.floor((v + R - lo[k]) / h), D[k] - 1)]);
    for (let k = r[4]; k <= r[5]; k++) for (let j = r[2]; j <= r[3]; j++) for (let i = r[0]; i <= r[1]; i++) {
      const c = i + D[0] * (j + D[1] * k);
      for (let q = start[c]; q < start[c + 1]; q++) {
        const t = list[q]; if (stamp[t] === turn) continue; stamp[t] = turn;
        const s = shellOf[index[t * 3]]; if (s === own || (only >= 0 && s !== only) || (stands && !stands[s])) continue;
        const far = R + ball[t * 4 + 3], gx = ball[t * 4] - x, gy = ball[t * 4 + 1] - y, gz = ball[t * 4 + 2] - z; if (gx * gx + gy * gy + gz * gz > far * far) continue;
        const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, d = index[t * 3 + 2] * 3;
        closest(p, a, b, d, x, y, z, hit);
        if (hit.d > R) continue;
        if (stands) R = Math.min(R, hit.d + 1e-6 * this.size);
        const old = found.get(s);
        // On an edge two faces are equally near: the one that looks at the point most squarely knows its side.
        if (!old) found.set(s, { d: hit.d, side: hit.side, square: Math.abs(hit.side), face: hit.face });
        else if (hit.d < old.d - 1e-7 * this.size || (hit.d < old.d + 1e-7 * this.size && Math.abs(hit.side) > old.square)) { old.d = Math.min(hit.d, old.d); old.side = hit.side; old.square = Math.abs(hit.side); old.face = hit.face; }
      }
    }
    return found;
  }

  /**
   * The shells a point is inside of. A line from it crosses the skin of such a shell once more outwards than inwards;
   * two lines of three have to say so, for a bell that is open below is no closed skin. `round`: both ways along each, half of the six (the cup of an eye is open on one side).
   */
  within(x, y, z, own, only = -1, round = false) {
    const { p, index, shellOf, lo, h, D, start, list, stamp } = this, at = [x, y, z], say = new Map();
    for (let k = 0; k < 3; k++) {
      // A hair beside the point: a line through an edge would count two faces or none.
      const a = (k + 1) % 3, b = (k + 2) % 3, A = at[a] + 3.1e-6 * this.size, B = at[b] + 1.7e-6 * this.size, ia = Math.floor((A - lo[a]) / h), ib = Math.floor((B - lo[b]) / h);
      if (ia < 0 || ib < 0 || ia >= D[a] || ib >= D[b]) continue;
      const turn = ++this.turn, sum = new Map(), back = new Map(), cell = [0, 0, 0]; cell[a] = ia; cell[b] = ib;
      for (cell[k] = round ? 0 : Math.max(Math.floor((at[k] - lo[k]) / h), 0); cell[k] < D[k]; cell[k]++) {
        const c = cell[0] + D[0] * (cell[1] + D[1] * cell[2]);
        for (let q = start[c]; q < start[c + 1]; q++) {
          const t = list[q]; if (stamp[t] === turn) continue; stamp[t] = turn;
          const s = shellOf[index[t * 3]]; if (s === own || (only >= 0 && s !== only)) continue;
          const u = index[t * 3] * 3, v = index[t * 3 + 1] * 3, w = index[t * 3 + 2] * 3;
          const ua = p[u + a] - A, ub = p[u + b] - B, va = p[v + a] - A, vb = p[v + b] - B, wa = p[w + a] - A, wb = p[w + b] - B;
          const e = va * wb - vb * wa, f = wa * ub - wb * ua, g = ua * vb - ub * va;
          if ((e < 0 || f < 0 || g < 0) && (e > 0 || f > 0 || g > 0)) continue;
          const n = e + f + g; if (n === 0) continue;
          const way = (e * p[u + k] + f * p[v + k] + g * p[w + k]) / n < at[k] ? back : sum;
          way.set(s, (way.get(s) ?? 0) + Math.sign(n));
        }
      }
      for (const way of round ? [sum, back] : [sum]) for (const [s, n] of way) if (n) say.set(s, (say.get(s) ?? 0) + 1);
    }
    const out = []; for (const [s, n] of say) if (n > (round ? 2 : 1)) out.push(s);
    return out;
  }

  /** Is a whole ring on or inside other shells (or one of them)? Which, and how wide is it there. */
  seated(p, r, own, only = -1) {
    const w = this.width(p, r), tol = w * EASE + HAIR * this.size, on = new Set(), points = r.sliver ? [r.from, r.from + 1, r.from + 2] : spread(r);
    let held = 0, lifted = 0;
    // What lies in one shell lies in the box round it.
    if (only >= 0) { const b = this.box(only); for (const i of points) for (let k = 0; k < 3; k++) if (p[i * 3 + k] < b[k] - tol || p[i * 3 + k] > b[k + 3] + tol) return null; }
    for (const i of points) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], skin = this.around(x, y, z, tol, own, only), had = skin.size;
      for (const s of skin.keys()) on.add(s);
      const deep = had && i !== points[0] ? [] : this.within(x, y, z, own, only); for (const s of deep) on.add(s);
      if (had || deep.length) held++;
      // The mouth of an open tube holds what stands in it: its wall is near, and the point is behind it.
      else if (!r.sliver && w > 0 && [...this.around(x, y, z, w, own, only)].filter(([s, o]) => o.side < -0.3 && !this.flat?.[s]).map(([s]) => on.add(s)).length) held++;
      // A leaf has no inside: what goes through it is held by it, a foot on one side of it and the rest on the other.
      else if (this.flat && w > 0 && this.through(p, x, y, z, Math.max(w, 2 * this.lift), own, only).map((s) => on.add(s)).length) held++;
      else if (!r.sliver) { if (++lifted * 2 > points.length || !this.around(x, y, z, Math.max(tol, this.lift), own, only).size) return null; }
      else { const close = this.around(x, y, z, Math.max(tol, this.lift), own, only); if (close.size) { held++; for (const s of close.keys()) on.add(s); } }
    }
    // A hair is one long triangle: its root is one side of it, or one corner.
    return r.sliver && !held ? null : { on, wide: w };
  }

  /** The leaves within `R` of a point that part it from the middle of its own shell. */
  through(p, x, y, z, R, own, only) {
    const { rings } = this.all[own], middle = rings[rings.length >> 1].from * 3, out = [];
    // The face it is nearest to, and on which side of its plane the two lie.
    for (const [s, { side, face: [hx, hy, hz, nx, ny, nz] }] of this.around(x, y, z, R, own, only)) {
      if (this.flat[s] && Math.abs(side) > 0.3 && side * ((p[middle] - hx) * nx + (p[middle + 1] - hy) * ny + (p[middle + 2] - hz) * nz) < 0) out.push(s);
    }
    return out;
  }

  /** Does one side of a shell, a line from end to end, lie on or in other shells for half its length or more? Which side, and in which shells. */
  seam(p, s, first = 0) {
    const rows = s.rings.filter((r) => !r.sliver); if (rows.length < 6) return null;
    const n = rows[0].n, tol = 2 * HAIR * this.size, every = Math.max(Math.floor(rows.length / 24), 1), some = rows.filter((_r, i) => i % every === 0);
    for (let k = 0; k < n; k++) {
      const j = (first + k) % n, on = new Map(); let held = 0;
      for (let i = 0; i < some.length && held + some.length - i >= some.length / 2; i++) {
        const v = some[i].from + j, x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], skin = [...this.around(x, y, z, tol, s.id).keys()], deep = skin.length ? skin : this.within(x, y, z, s.id);
        if (deep.length) held++; for (const o of deep) on.set(o, (on.get(o) ?? 0) + 1);
      }
      // It belongs to what holds a good part of that line, not to all it brushes against.
      const by = [...on].filter(([, c]) => c >= some.length / 4).map(([o]) => o);
      if (held >= some.length / 2 && by.length) return { side: j, on: by };
    }
    return null;
  }

  width(p, r) { return (this.widths[r.from] ||= wide(p, r)); }

  /** How far a ring stands off what `stands` holds: the largest distance of its points. */
  stand(p, r, stands) {
    let gap = r.sliver ? Infinity : 0;
    for (const i of r.sliver ? [r.from, r.from + 1, r.from + 2] : spread(r)) { const d = Math.max(this.depth(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], this.h, stands), 0); gap = r.sliver ? Math.min(gap, d) : Math.max(gap, d); }
    return { gap, wide: this.width(p, r) };
  }

  /** Signed distance to the nearest skin of the shells that `stands` marks. */
  depth(x, y, z, from, stands) {
    for (let R = Math.max(from, this.h * 0.5); ; R *= 2.5) {
      let best = Infinity, vague = false, flat = false;
      for (const [s, { d, side }] of this.around(x, y, z, R, -1, -1, stands)) if (d < Math.abs(best)) { best = side < 0 ? -d : d; vague = Math.abs(side) < 0.3; flat = !!this.flat?.[s]; }
      // Behind the tip of a tail, or below the hole in the cup of an eye, the nearest face is seen edge on and its side means nothing.
      if (vague) return this.within(x, y, z, -1, -1, true).some((s) => !stands || stands[s]) ? -Math.abs(best) : Math.abs(best);
      // Outside the nearest skin it may still lie inside another one: an eye in its cup, with the edge of a scale beside it.
      // Behind a leaf there is air, not flesh: only a skin that closes has an inside.
      if (best < Infinity) return (best > 0 || flat) && this.within(x, y, z, -1).some((s) => !stands || stands[s]) ? -Math.abs(best) : flat ? Math.abs(best) : best;
      if (R > this.size * 2) return this.size;
    }
  }

  box(s) {
    if (!this.boxes) {
      const { p, shellOf } = this, B = (this.boxes = []);
      for (let i = 0; i < shellOf.length; i++) { const k = shellOf[i]; if (k < 0) continue; const b = (B[k] ??= [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]); for (let j = 0; j < 3; j++) { const v = p[i * 3 + j]; if (v < b[j]) b[j] = v; if (v > b[j + 3]) b[j + 3] = v; } }
    }
    return this.boxes[s];
  }
  near(b, s) { const c = this.box(s), e = HAIR * this.size; return b[0] - e < c[3] && c[0] - e < b[3] && b[1] - e < c[4] && c[1] - e < b[4] && b[2] - e < c[5] && c[2] - e < b[5]; }
}

/** At most eight points of a ring. */
const spread = ({ from, n }) => { const k = Math.min(n, 8); return Array.from({ length: k }, (_, j) => from + Math.floor((j * n) / k)); };

const hit = { d: 0, side: 0 };
/** Nearest point of a triangle: its distance, and the side of the face the point is on (-1 to 1). */
function closest(p, a, b, c, x, y, z, out) {
  const ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az, wx = x - ax, wy = y - ay, wz = z - az;
  const uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, uv = ux * vx + uy * vy + uz * vz, wu = wx * ux + wy * uy + wz * uz, wv = wx * vx + wy * vy + wz * vz, det = uu * vv - uv * uv;
  let s = 0, t = 0;
  if (det > 1e-18 * uu * vv) { s = (vv * wu - uv * wv) / det; t = (uu * wv - uv * wu) / det; }
  if (s < 0 || t < 0 || s + t > 1 || det <= 1e-18 * uu * vv) {
    // Outside: the nearest place is on one of the three sides.
    let best = Infinity;
    const side = (s0, t0, s1, t1) => {
      const ex = (s1 - s0) * ux + (t1 - t0) * vx, ey = (s1 - s0) * uy + (t1 - t0) * vy, ez = (s1 - s0) * uz + (t1 - t0) * vz, ox = wx - s0 * ux - t0 * vx, oy = wy - s0 * uy - t0 * vy, oz = wz - s0 * uz - t0 * vz, l = ex * ex + ey * ey + ez * ez;
      const k = l > 0 ? Math.min(Math.max((ox * ex + oy * ey + oz * ez) / l, 0), 1) : 0, d = (ox - k * ex) ** 2 + (oy - k * ey) ** 2 + (oz - k * ez) ** 2;
      if (d < best) { best = d; s = s0 + k * (s1 - s0); t = t0 + k * (t1 - t0); }
    };
    side(0, 0, 1, 0); side(0, 0, 0, 1); side(1, 0, 0, 1);
  }
  const dx = wx - s * ux - t * vx, dy = wy - s * uy - t * vy, dz = wz - s * uz - t * vz, d = Math.hypot(dx, dy, dz), nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, n = Math.hypot(nx, ny, nz);
  out.face = [x - dx, y - dy, z - dz, nx, ny, nz]; out.d = d; out.side = d < 1e-12 || n < 1e-20 ? 0 : (dx * nx + dy * ny + dz * nz) / (d * n);
}

if (process.send) await work(Number(flag('job', 0)));
else await lead();
