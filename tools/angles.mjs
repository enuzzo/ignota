/**
 * Nothing alive has the outline of a carpenter's work: looks for corners, facets, straight walls and brothers that
 * are all alike in the forms of the sea and of the land. Builds specimens without a browser, as the page does.
 *
 *   node tools/angles.mjs [aquatic|terrestrial|all] [family,family...] [--count=60] [--jobs=2] [--seeds=1,2,3]
 *                         [--top=30] [--save=rows.jsonl] [--against=rows.jsonl] [--detail]
 *                         [--draw=sheet.png] [--cell=560] [--cols=4] [--view=yaw,up,zoom,x,y] [--plain]
 *
 * It reads each part as the rows and sides it was drawn on (sea: `buildPlan(...).body.parts`; land:
 * `geometry.userData.nets`), one stem of a thicket at a time, at rest. Lengths are device pixels of a phone that shows
 * the whole animal, 390 points wide at pixel ratio 3 ("whole"), and of the same picture three times nearer ("macro").
 * Only what can be seen from one of ten sides counts: what lies in another part has no outline.
 *
 * corner    Two neighbouring segments of an outline, each longer than 9 px, that turn by 35 to 100 degrees. An outline
 *           is a line along the rows, the rim of an open sheet, or a ring that is itself an outline (the widest one of a
 *           disc or a cup, the mouth of a bell); the ring of a stem seen from its side is not one. Real tips are left
 *           out by two rules: rows that close in a point are not followed over it (a spine, a tentacle), and a turn of
 *           more than 100 degrees is a point or a thin edge (the tip of a leaf, the hem of a veil, the lip of a cup).
 *           The two corners of a cut end turn by about 90, and so do those of a trapezoid: they stay in. Dents (a corner
 *           that goes inwards) count half: they are the folds of a joint, seen less.
 *           A corner spoils its line for one width of the part on either side of it. Broken stone has edges: not counted there.
 *           Where two skins grow into one (`Part.face`) the outline goes on along the neighbour: the way down under it is none.
 * facet     A chord that leaves the arc its neighbours ask for by more than 0.75 px: the polygon is seen.
 * straight  A part, more than 10 px wide, whose wall and line stay within 3 degrees of straight for more than 55% of the
 *           way and then turn by more than 35 within a tenth of it: a cylinder, a cone, a trapezoid.
 * alike     Six parts of one kind or more that differ among themselves, once each is brought to the same size and
 *           turned the same way, by less than 2.5% of their length. Proportion, bend and the form of the rim all count.
 *
 * --draw makes a sheet of the specimens in clay, without a graphics card, with their faults on them: corners red, facets
 * orange, straight walls blue, brothers that are alike violet; --plain leaves the clay alone. A mark that the eye does
 * not confirm there is a wrong mark. `zoom` 3 is the macro, x and y (0..1) the point of the whole picture it looks at.
 *
 * Each fault is weighed by how much of the picture wears it: the share of the lines of a part that it spoils, times the
 * share of the skin in sight that is that part's. The mark of a family is the mean of its specimens, 0 to 100: corners
 * and straight walls count 1, facets and parts that are alike a half, corners and facets that only the macro shows a
 * quarter each. The organs sown over a skin (creature/elements.ts), the frills and the microscope, whose meshes carry no
 * rows, are not read: look at them.
 */
import { fork } from 'node:child_process';
import { appendFileSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const args = process.argv.slice(2), plain = args.filter((a) => !a.startsWith('--'));
const flag = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const HABITATS = ['aquatic', 'terrestrial', 'all'];
const habitat = HABITATS.includes(plain[0]) ? plain.shift() : 'aquatic', want = plain[0]?.split(',');
const count = Number(flag('count', 60)), jobs = Number(flag('jobs', 2)), top = Number(flag('top', 30));

/** As in tools/builds.mjs: first seed and stride of every range the page draws from. */
const RANGES = [[1000003, 17], [2000000011, 977], [2020000011, 977], [1000004821, 977], [2100004821, 977], [2120004821, 977], [2130004821, 977]];
/** The shortest side of a corner, the way a chord may leave its curve, the narrowest wall: device pixels. */
const SIDE = 9, SAG = 0.75, WALL = 10;
const TURN = [35 * Math.PI / 180, 100 * Math.PI / 180], STRAIGHT = 3 * Math.PI / 180, ALIKE = 0.025;
/** What is made of edges by nature, and why. */
const MINERAL = { crystal: 'minerals grow in faces (docs/DECISIONS.md, 2026-12-24)' };
/** How many rings of a piece are its foot, on the skin it is born from. */
function foot(p, i, run) { let n = 0; while (n < run && p.root?.(p.rowU ? p.rowU(i + n, p.rows) : (i + n) / p.rows)?.w > 0) n++; return n; }
const draw = flag('draw'), CELL = Number(flag('cell', 560)), [yaw = 0, up = 8, zoom = 1, atX = 0.5, atY = 0.5] = (flag('view') ?? '').split(',').filter(Boolean).map(Number);
const LAYERS = ['vein', 'velvet', 'skin', 'bark', 'paper', 'thallus', 'stone', 'wax', 'shell'];

if (process.send) await work(Number(flag('job', 0)));
else await lead();

async function lead() {
  const rows = [], self = fileURLToPath(import.meta.url), save = flag('save');
  if (save) writeFileSync(save, '');
  const codes = await Promise.all(Array.from({ length: jobs }, (_v, job) => new Promise((done) => {
    const child = fork(self, [...args, `--job=${job}`]);
    child.on('message', (row) => { rows.push(row); if (save) appendFileSync(save, JSON.stringify(row) + '\n'); });
    child.on('exit', done);
  })));
  for (const r of rows) if (r.error) console.log(`FAILS ${r.family} ${r.seed} ${r.error}`);
  if (draw) sheet(rows.filter((r) => !r.error).sort((a, b) => (flag('seeds') ? order(a) - order(b) : a.family < b.family ? -1 : a.family > b.family ? 1 : b.mark - a.mark)));
  function order(r) { return flag('seeds').split(',').indexOf(r.seed); }
  const good = rows.filter((r) => !r.error && !r.unread), old = flag('against') ? table(readFileSync(flag('against'), 'utf8').trim().split('\n').map(JSON.parse).filter((r) => !r.error && !r.unread)) : null;
  const now = table(good), pct = (x) => String(Math.round(100 * x)).padStart(3);
  console.log('family           n   mark' + (old ? '   was' : '') + ' | whole: corner facet straight alike | macro: corner facet | thousand vertices');
  for (const f of now) {
    const was = old?.find((o) => o.name === f.name);
    console.log(`${f.name.padEnd(14)} ${String(f.n).padStart(3)}  ${f.mark.toFixed(1).padStart(5)}${old ? (was ? was.mark.toFixed(1) : '-').padStart(6) : ''} |        ${pct(f.corner)}   ${pct(f.facet)}     ${pct(f.straight)}   ${pct(f.alike)} |        ${pct(f.corner3)}   ${pct(f.facet3)} | ${(f.vertices / 1000).toFixed(1)}${was ? ` (${was.vertices ? ((100 * f.vertices) / was.vertices - 100).toFixed(1) : '?'}%)` : ''}${MINERAL[f.name] ? `  ${MINERAL[f.name]}` : ''}`);
  }
  // Parts, by the kind of animal and their place in it: what to open in the code.
  const parts = new Map();
  for (const r of good) for (const p of r.parts) {
    const key = `${r.family} / ${r.plan} / ${p.name}`; let q = parts.get(key);
    if (!q) parts.set(key, (q = { key, n: 0, sum: 0, corner: 0, facet: 0, straight: 0, alike: 0, worst: null }));
    q.n++; q.sum += p.mark; for (const k of ['corner', 'facet', 'straight', 'alike']) q[k] += p[k] ?? 0;
    if (!q.worst || p.mark > q.worst.mark) q.worst = { ...p, seed: r.seed };
  }
  const listed = [...parts.values()].filter((p) => p.sum > 0).sort((a, b) => b.sum / Math.sqrt(b.n) - a.sum / Math.sqrt(a.n));
  console.log('\nparts, worst first: mean mark, share of the part with each fault, and the worst specimen');
  for (const p of listed.slice(0, top)) console.log(`${(p.sum / p.n).toFixed(1).padStart(5)} x${String(p.n).padEnd(3)} ${p.key}  corner ${pct(p.corner / p.n)} facet ${pct(p.facet / p.n)} straight ${pct(p.straight / p.n)} alike ${pct(p.alike / p.n)}  worst ${p.worst.seed}: ${words(p.worst)}`);
  const worst = [...good].sort((a, b) => b.mark - a.mark);
  console.log(`\nworst specimens: ${worst.slice(0, 10).map((r) => `${r.seed} (${r.family} ${r.mark.toFixed(0)})`).join(', ')}`);
  console.log(`best specimens: ${worst.slice(-10).reverse().map((r) => `${r.seed} (${r.family} ${r.mark.toFixed(1)})`).join(', ')}`);
  if (args.includes('--detail')) for (const r of worst) { console.log(`${r.seed} ${r.family} / ${r.plan} mark ${r.mark.toFixed(1)}`); for (const p of r.parts.filter((p) => p.mark > 0.5).sort((a, b) => b.mark - a.mark)) console.log(`    ${p.mark.toFixed(1).padStart(5)} ${p.name}: ${words(p)}`); }
  console.log(`${rows.length} specimens, ${rows.length - good.length} not read or failed`);
  process.exit(rows.some((r) => r.error) || !rows.length || codes.some((c) => c !== 0) ? 1 : 0);
}

function words(p) {
  return [p.turn && `corner of ${p.turn} degrees between sides of ${p.side} px on ${p.cornered} of ${p.of}${p.where !== undefined ? ` at row ${p.where}` : ''}`, p.sag && `facet ${p.sag} px off`, p.wall && `straight for ${p.wall}% of ${p.length} px, ${p.wide} px wide`, p.differ !== undefined && p.differ < ALIKE && `alike within ${(100 * p.differ).toFixed(1)}%`].filter(Boolean).join('; ') || 'nothing at this distance';
}

function table(rows) {
  const families = {};
  for (const r of rows) { const f = (families[r.family] ??= { name: r.family, n: 0, mark: 0, vertices: 0, corner: 0, facet: 0, straight: 0, alike: 0, corner3: 0, facet3: 0 }); f.n++; for (const k of ['mark', 'vertices', 'corner', 'facet', 'straight', 'alike', 'corner3', 'facet3']) f[k] += r[k]; }
  for (const f of Object.values(families)) for (const k of Object.keys(f)) if (k !== 'name' && k !== 'n') f[k] /= f.n;
  return Object.values(families).sort((a, b) => b.mark - a.mark);
}

async function work(job) {
  process.on('disconnect', () => process.exit());
  const { createServer } = await import('vite');
  globalThis.location ??= { search: '' };
  globalThis.fetch = () => new Promise(() => {});
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  try {
    const [{ buildCreature }, { fromSeed }, { category, microForm }, { buildPlan }, { creatureKey }] = await Promise.all(
      ['/src/creature/creature.ts', '/src/genome/genome.ts', '/src/genome/collection.ts', '/src/creature/plans.ts', '/src/creature/coat.ts'].map((p) => vite.ssrLoadModule(p)));
    const name = (g) => (g.habitat.kind === 'micro' ? microForm(g) : category(g)), tally = {};
    for (const [seed, genome, family] of flag('seeds') ? listed() : walk()) {
      try {
        const creature = buildCreature(genome), sea = genome.habitat.kind === 'aquatic';
        const pieces = sea ? fromParts(creature, buildPlan(genome, creatureKey(genome)).body.parts) : fromNets(creature);
        const found = pieces ? judge(pieces, creature) : { unread: true };
        if (draw) writeFileSync(`${draw}.${seed}`, clay(creature, args.includes('--plain') ? [] : found.spots ?? []));
        delete found.spots; process.send({ seed, family, plan: creature.family ?? creature.plan, ...found });
        creature.dispose?.();
      } catch (e) { process.send({ seed, family, error: String(e.stack).split('\n').slice(0, 4).map((l) => l.trim().replace(/\(?\/.*\/(src|tools)\//, '($1/')).join(' ') }); }
    }
    function* listed() { for (const [i, s] of flag('seeds').split(',').entries()) if (i % jobs === job) { const g = fromSeed(Number(s)); yield [s, g, name(g)]; } }
    function* walk() {
      for (const [first, step] of RANGES) for (let i = 0, hits = 0; i < 400000; i++) {
        if (i > 400 && !hits) break;
        if (i > 20000 && Object.values(tally).every((n) => n >= count)) break;
        const seed = first + i * step, g = fromSeed(seed);
        if (g.habitat.kind === 'micro' || (habitat !== 'all' && g.habitat.kind !== habitat)) continue;
        hits++;
        const family = name(g);
        if (want && !want.includes(family)) continue;
        const n = (tally[family] = (tally[family] ?? 0) + 1);
        if (n <= count && n % jobs === job) yield [String(seed), g, family];
        if (want && want.every((f) => tally[f] >= count)) return;
      }
    }
  } finally { await vite.close(); }
  process.disconnect();
}

/** The body of a creature: the mesh that carries the rows, not its coat of organs nor its frills. */
function skin(creature) {
  let body, frill = false; const hidden = [];
  creature.space.traverse((o) => { if (!o.geometry || o.userData.elements) return; if (o.geometry.attributes.fold) frill = true; else if (!body) body = o; else hidden.push(o); });
  const g = body.geometry, a = g.getAttribute('position'), P = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) { P[i * 3] = a.getX(i); P[i * 3 + 1] = a.getY(i); P[i * 3 + 2] = a.getZ(i); }
  return { g, P, frill };
}

/** Pieces of a sea animal: each part, or each stem of a part that holds many. */
function fromParts(creature, parts) {
  const { g, P } = skin(creature), kinds = [];
  if (parts.reduce((s, p) => s + (p.rows + 1) * (p.sides + 1), 0) !== P.length / 3) return null;
  // The three stones of a reef come together, the first carries its habit (plans/reef.ts).
  let v = 0; const reef = parts.findIndex((p) => p.habit), shared = [], look = [0, 0, 0, 0];
  parts.forEach((p, k) => {
    const width = p.sides + 1, run = p.run ?? p.rows + 1;
    if (!p.sliver) {
      const pieces = [];
      for (let i = 0; i + run <= p.rows + 1; i += run) pieces.push({ from: v + i * width, rows: run - 1, sides: p.sides, round: true, foot: foot(p, i, run) });
      kinds.push({ key: `${p.role} ${p.run ? `stems of ${run}` : p.rows} x ${p.sides}`, name: `part ${k} (${p.run ? `${pieces.length} stems of ${run}` : p.rows} x ${p.sides}${p.lodger ? ', lodger' : ''})`, stone: !!p.crust || p.role === 'pebble' || (reef >= 0 && k >= reef && k < reef + 3), pieces });
    }
    if (p.face) for (let i = 0; i <= p.rows; i++) for (let j = 0; j < width; j++) { p.face(p.rowU ? p.rowU(i, p.rows) : i / p.rows, (j / p.sides) * Math.PI * 2, look); if (look[3] >= 1) shared.push(v + i * width + j); }
    v += (p.rows + 1) * width;
  });
  // Parts drawn one by one that are the same organ many times (the arms of a star) are one kind.
  const by = new Map();
  for (const k of kinds) { const key = k.pieces.length > 1 ? k.name : k.key, had = by.get(key); if (had) { had.pieces.push(...k.pieces); had.many = (had.many ?? 1) + 1; } else by.set(key, k); }
  for (const k of by.values()) if (k.many) k.name = k.name.replace(' (', ` and ${k.many - 1} more (`);
  return { P, index: g.index.array, kinds: [...by.values()], shared };
}

/** Pieces of a woven specimen of the land: its nets, round or open, as `position` holds them. */
function fromNets(creature) {
  const { g, P } = skin(creature), n = g.userData.nets; if (!n) return null;
  const { array: data, stride } = g.getAttribute('position').data, by = new Map();
  for (let q = 0; q < n.length; q += 3) {
    const [start, columns, rows] = [n[q], n[q + 1], n[q + 2]], o = start * stride; if (data[o + 26] < -1.5) continue;
    // Round where the last column lies on the first; a log is woven with its seam open by a hair.
    let seam = 0, girth = 0; for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) { const a = (start + j * (columns + 1)) * 3, b = a + i * 3, d = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); girth = Math.max(girth, d); if (i === columns) seam = Math.max(seam, d); }
    const round = seam < 0.05 * girth;
    const layer = LAYERS[data[o + 14]], key = `${layer} ${rows} x ${columns}${round ? '' : ' sheet'}`; let kind = by.get(key);
    if (!kind) by.set(key, (kind = { key, name: key, stone: layer === 'stone', pieces: [] }));
    kind.pieces.push({ from: start, rows, sides: columns, round, foot: round ? flare(P, start, rows, columns) : 0 });
  }
  return { P, index: g.index.array.slice(0, g.userData.woven), kinds: [...by.values()] };
}

/** The land does not say where a foot ends: it is the way down from the first ring to the first waist, if it is a short one. */
function flare(P, start, rows, columns) {
  const girth = (i) => { const m = [0, 0, 0], o = start + i * (columns + 1); let r = 0; for (let j = 0; j < columns; j++) for (let k = 0; k < 3; k++) m[k] += P[(o + j) * 3 + k] / columns; for (let j = 0; j < columns; j++) r += gap(P, o + j, m) / columns; return r; };
  let n = 0, had = girth(0); while (n < Math.min(6, rows / 3)) { const next = girth(n + 1); if (next >= had) break; had = next; n++; }
  return n;
}

function judge({ P, index, kinds, shared }, creature) {
  const b = creature.bounds, px = 3 * 0.8 * Math.min(390 / (b.max.x - b.min.x), 844 / (b.max.y - b.min.y));
  const { seen, area } = sight(P, index);
  if (shared) for (const v of shared) seen[v] = 0;
  const out = { corner: 0, facet: 0, straight: 0, alike: 0, corner3: 0, facet3: 0, mark: 0, vertices: P.length / 3, parts: [], spots: [] };
  let whole = 0;
  for (const k of kinds) for (const p of k.pieces) { p.area = 0; for (let v = p.from, e = p.from + (p.rows + 1) * (p.sides + 1); v < e; v++) p.area += area[v]; whole += p.area; }
  if (!whole) return out;
  for (const k of kinds) {
    const shown = k.pieces.filter((p) => p.area > 0); if (!shown.length) continue;
    const own = shown.reduce((s, p) => s + p.area, 0), part = { name: k.name, of: shown.length, share: own / whole, corner: 0, facet: 0, straight: 0, alike: 0, corner3: 0, facet3: 0, cornered: 0, turn: 0, side: 0, sag: 0 };
    for (const p of shown) {
      const f = piece(P, p, px, seen), share = p.area / own;
      if (k.stone) { f.corner = f.corner3 = f.turn = 0; f.corners = []; }
      for (const key of ['corner', 'corner3', 'facet', 'facet3']) part[key] += share * f[key];
      if (draw) { const near = zoom > 1 ? piece(P, p, px * zoom, seen) : f; if (k.stone) near.corners = []; pin(out.spots, near, p); }
      if (f.turn) { part.cornered++; if (f.side * f.turn > part.side * part.turn) { part.turn = f.turn; part.side = f.side; part.where = f.where; } }
      part.sag = Math.max(part.sag, f.sag);
      if (f.wall) { part.straight += share; if (f.wide > (part.wide ?? 0)) { part.wall = f.wall; part.length = f.length; part.wide = f.wide; } }
    }
    if (shown.length >= 6 && !k.stone) { part.differ = differ(P, shown, px); if (part.differ !== undefined && part.differ < ALIKE) { part.alike = 1; if (draw) for (const p of shown) out.spots.push({ at: p.from + (p.rows >> 1) * (p.sides + 1), kind: 'alike' }); } }
    part.sag = +part.sag.toFixed(2); if (part.sag <= SAG) delete part.sag;
    const mark = part.corner + 0.5 * part.facet + 0.25 * part.corner3 + 0.25 * part.facet3 + part.straight + 0.5 * part.alike;
    part.mark = +(100 * part.share * mark / 3.5).toFixed(2);
    for (const key of ['corner', 'facet', 'straight', 'alike', 'corner3', 'facet3']) { out[key] += part.share * part[key]; part[key] = +part[key].toFixed(3); }
    out.mark += part.mark; part.share = +part.share.toFixed(4);
    if (part.share > 0.001) out.parts.push(part);
  }
  return out;
}

/** Which points can be seen from any of ten sides, and how much of those pictures each of them fills. */
function sight(P, index) {
  const N = P.length / 3, W = 420, seen = new Uint8Array(N), area = new Float32Array(N), used = new Uint8Array(N);
  for (const i of index) used[i] = 1;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < N; i++) if (used[i]) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), R = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 || 1, s = W / 2 / R, soft = 0.006 * R;
  const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N);
  const views = [...[0, 45, 90, 135, 180, 225, 270, 315].map((d, i) => [d, i % 2 ? 32 : 8]), [20, 75], [20, -60]];
  for (const [yaw, up] of views) {
    const ca = Math.cos(yaw * Math.PI / 180), sa = Math.sin(yaw * Math.PI / 180), cb = Math.cos(up * Math.PI / 180), sb = Math.sin(up * Math.PI / 180);
    for (let i = 0; i < N; i++) {
      const x = P[i * 3] - c[0], y = P[i * 3 + 1] - c[1], z = P[i * 3 + 2] - c[2], q = sa * x + ca * z;
      X[i] = (ca * x - sa * z) * s + W / 2; Y[i] = (cb * y - sb * q) * s + W / 2; Z[i] = sb * y + cb * q;
    }
    const depth = new Float32Array(W * W).fill(-Infinity), who = new Int32Array(W * W).fill(-1);
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t], b = index[t + 1], d = index[t + 2], x0 = Math.max(Math.ceil(Math.min(X[a], X[b], X[d]) - 0.5), 0), x1 = Math.min(Math.floor(Math.max(X[a], X[b], X[d]) - 0.5), W - 1), y0 = Math.max(Math.ceil(Math.min(Y[a], Y[b], Y[d]) - 0.5), 0), y1 = Math.min(Math.floor(Math.max(Y[a], Y[b], Y[d]) - 0.5), W - 1);
      const det = (X[b] - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (Y[b] - Y[a]); if (Math.abs(det) < 1e-9) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = ((x + 0.5 - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (y + 0.5 - Y[a])) / det, v = ((X[b] - X[a]) * (y + 0.5 - Y[a]) - (x + 0.5 - X[a]) * (Y[b] - Y[a])) / det; if (u < 0 || v < 0 || u + v > 1) continue;
        const z = Z[a] + u * (Z[b] - Z[a]) + v * (Z[d] - Z[a]), i = y * W + x; if (z > depth[i]) { depth[i] = z; who[i] = u > 0.5 ? b : v > 0.5 ? d : a; }
      }
    }
    for (let i = 0; i < W * W; i++) if (who[i] >= 0) area[who[i]]++;
    for (let i = 0; i < N; i++) if (used[i] && !seen[i]) {
      const x = Math.floor(X[i]), y = Math.floor(Y[i]);
      // A point of the outline falls beside its own pixel as often as in it: open water next to it is enough.
      for (let k = 0; k < 9; k++) { const p = x + (k % 3) - 1, q = y + Math.floor(k / 3) - 1; if (p < 0 || q < 0 || p >= W || q >= W || Z[i] > depth[q * W + p] - soft) { seen[i] = 1; break; } }
    }
  }
  return { seen, area };
}

/** Faults of one piece: how much of its outline has each, 0 to 1. A corner that sticks out weighs 1, a dent 0.5. */
function piece(P, { from, rows, sides, round, foot = 0 }, px, seen) {
  const w = sides + 1, at = (i, j) => from + i * w + j, out = { turn: 0, side: 0, sag: 0, corner: 0, corner3: 0, facet: 0, facet3: 0, corners: [], chords: [] };
  const mid = [], girth = [];
  for (let i = 0; i <= rows; i++) {
    const m = [0, 0, 0]; let r = 0;
    for (let j = 0; j < sides; j++) for (let k = 0; k < 3; k++) m[k] += P[at(i, j) * 3 + k] / sides;
    for (let j = 0; j < sides; j++) r += gap(P, at(i, j), m) / sides;
    mid.push(m); girth.push(r);
  }
  const wide = 2 * girth.reduce((a, b) => a + b, 0) / (rows + 1);
  // How much of a line a fault spoils: a corner, one width of the piece on either side of it; a facet, its own chords. Of a rim, the share of its points.
  const fault = (line, closed, where) => {
    let corner = 0, corner3 = 0, facet = 0, facet3 = 0;
    const L = thin(P, line, closed, 1 / px), n = L.length; if (n < 3) return { corner, corner3, facet, facet3 };
    let long = 0; for (let q = 1; q < n; q++) long += apart(P, L[q - 1], L[q]);
    for (let q = 0; q < n; q++) {
      if (!closed && (q === 0 || q === n - 1)) continue;
      const a = L[(q - 1 + n) % n], v = L[q], b = L[(q + 1) % n];
      const ax = P[v * 3] - P[a * 3], ay = P[v * 3 + 1] - P[a * 3 + 1], az = P[v * 3 + 2] - P[a * 3 + 2], bx = P[b * 3] - P[v * 3], by = P[b * 3 + 1] - P[v * 3 + 1], bz = P[b * 3 + 2] - P[v * 3 + 2];
      const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), turn = Math.acos(Math.min(Math.max((ax * bx + ay * by + az * bz) / (la * lb), -1), 1)), side = Math.min(la, lb) * px;
      if (!seen[v]) continue;
      if (turn > TURN[0] && turn < TURN[1] && side * 3 > SIDE) {
        // Outwards if the point stands further from the middle of its ring than the way between its neighbours.
        const m = mid[Math.min(Math.floor((v - from) / w), rows)], h = [0, 1, 2].map((k) => (P[a * 3 + k] * lb + P[b * 3 + k] * la) / (la + lb)), dent = gap(P, v, m) < Math.hypot(h[0] - m[0], h[1] - m[1], h[2] - m[2]), weight = (dent ? 0.5 : 1) * (closed ? 1 : Math.min((2 * wide) / long, 1));
        corner3 += weight;
        if (side > SIDE) { out.corners.push(v); corner += weight; if (side * turn > out.side * out.turn) { out.side = side; out.turn = turn; out.where = where ?? Math.floor((v - from) / w); } }
      }
      if (turn > TURN[1]) continue;
      // How far the point stands off an arc that would touch both sides at half the shorter one: on a circle this is the way from a chord to it.
      const sag = (Math.min(la, lb) * px * turn) / 8, own = closed ? 1 : (la + lb) / 2 / long; if (sag > SAG) { out.chords.push(v, la < lb ? a : b); facet += own; } if (sag * 3 > SAG) facet3 += own; out.sag = Math.max(out.sag, sag);
    }
    // A square has four corners and nothing else: four of them on a rim, or a third of its points, is as bad as it gets.
    const part = (x) => Math.min(closed ? x / Math.min(4, n / 3) : x, 1); return { corner: part(corner), corner3: part(corner3), facet: part(facet), facet3: part(facet3) };
  };
  // Along the rows: up to the point where they close, not over it.
  const keep = (list) => { for (const k of ['corner', 'corner3', 'facet', 'facet3']) out[k] = Math.max(out[k], list.reduce((s, f) => s + f[k], 0) / list.length); }, all = [];
  const open = (i) => girth[i] * px > 0.3;
  if (round) for (let j = 0; j < sides; j++) { const line = []; for (let i = 0; i <= rows; i++) if (open(i) || !line.length || (i > 0 && open(i - 1))) line.push(at(i, j)); all.push(fault(line, false)); }
  else {
    for (let j = 1; j < sides; j++) { const line = []; for (let i = 0; i <= rows; i++) line.push(at(i, j)); all.push(fault(line, false)); }
    // The rim of a sheet, all the way round.
    const rim = []; for (let i = 0; i < rows; i++) rim.push(at(i, 0)); for (let j = 0; j < sides; j++) rim.push(at(rows, j)); for (let i = rows; i > 0; i--) rim.push(at(i, sides)); for (let j = sides; j > 0; j--) rim.push(at(0, j));
    keep([fault(rim, true, 'the rim')]);
  }
  keep(all);
  // Rings that are outlines themselves: the widest of a disc or a cup, where the wall turns over within the ring's own width.
  if (round) for (let i = foot + 1; i < rows; i++) {
    if (girth[i] * px < 3 || girth[i] < girth[i - 1] || girth[i] <= girth[i + 1]) continue;
    let up = i, down = i, way = 0; while (up > 0 && way < 0.6 * girth[i]) { way += gap3(mid[up], mid[up - 1]) + Math.abs(girth[up] - girth[up - 1]); up--; }
    way = 0; while (down < rows && way < 0.6 * girth[i]) { way += gap3(mid[down], mid[down + 1]) + Math.abs(girth[down] - girth[down + 1]); down++; }
    if (girth[up] > 0.8 * girth[i] || girth[down] > 0.8 * girth[i]) { if (!(girth[up] < 0.8 * girth[i] && down === rows)) continue; }
    // A blade is thin across: the two ends of its section are its edges.
    let near = Infinity, far = 0; for (let j = 0; j < sides; j++) { const d = gap(P, at(i, j), mid[i]); near = Math.min(near, d); far = Math.max(far, d); }
    if (near < 0.35 * far) continue;
    keep([fault(Array.from({ length: sides }, (_v, j) => at(i, j)), true, `${i}, round it`)]);
  }
  if (out.turn) { out.turn = Math.round(out.turn * 180 / Math.PI); out.side = Math.round(out.side); }
  if (round) Object.assign(out, wall(P, at, rows, sides, mid, girth, px, seen));
  return out;
}

/** The wall of a turned piece, as its mean outline over its own line: the longest straight stretch and how it ends. */
function wall(P, at, rows, sides, mid, girth, px, seen) {
  const S = [0]; for (let i = 1; i <= rows; i++) S.push(S[i - 1] + gap3(mid[i], mid[i - 1]));
  const show = []; for (let i = 0; i <= rows; i++) { let n = 0; for (let j = 0; j < sides; j++) n += seen[at(i, j)]; if (n > sides * 0.3 && girth[i] * px > 0.5) show.push(i); }
  if (show.length < 3) return {};
  const pts = []; for (const i of show) { const q = pts.at(-1); if (!q || Math.hypot(S[i] - S[q], girth[i] - girth[q]) * px > 1) pts.push(i); }
  const n = pts.length - 1; if (n < 2) return {};
  const way = [], dir = [], line = [];
  for (let k = 0; k < n; k++) { const a = pts[k], b = pts[k + 1], ds = S[b] - S[a], dr = girth[b] - girth[a]; way.push(Math.hypot(ds, dr)); dir.push(Math.atan2(dr, ds)); const l = gap3(mid[b], mid[a]) || 1e-9; line.push([0, 1, 2].map((c) => (mid[b][c] - mid[a][c]) / l)); }
  const total = way.reduce((a, b) => a + b, 0), bend = (a, b) => (way[a] < 1e-9 || Math.abs(Math.cos(dir[a])) < 0.2 || Math.abs(Math.cos(dir[b])) < 0.2 ? 0 : Math.acos(Math.min(Math.max(line[a][0] * line[b][0] + line[a][1] * line[b][1] + line[a][2] * line[b][2], -1), 1)));
  let best = {};
  for (let a = 0; a < n; a++) {
    let b = a, run = way[a]; while (b + 1 < n && Math.abs(dir[b + 1] - dir[a]) < STRAIGHT && bend(a, b + 1) < STRAIGHT) run += way[++b];
    if (run < 0.55 * total || run <= (best.run ?? 0)) continue;
    // It breaks where the outline turns by a corner within a tenth of its length, at either end; a closed point is none.
    const turns = (k, d) => { let far = 0, t = 0; for (let q = k + d; q >= 0 && q < n && far < 0.1 * run; q += d) { t = Math.max(t, Math.abs(dir[q] - dir[k])); far += way[q]; } return t; };
    const wide = 2 * Math.max(girth[pts[a]], girth[pts[b + 1]]) * px;
    if (wide > WALL && Math.max(turns(a, -1), turns(b, 1)) > TURN[0]) best = { run, wall: Math.round((100 * run) / total), length: Math.round(total * px), wide: Math.round(wide) };
  }
  delete best.run; return best;
}

/** How far brothers differ, once of one size and turned alike: the middle of all pairs, as a share of their length. */
function differ(P, pieces, px) {
  const K = 7, forms = [], step = Math.max(Math.floor(pieces.length / 40), 1);
  for (let q = 0; q < pieces.length; q += step) {
    const { from, rows, sides, round } = pieces[q], w = sides + 1, n = round ? sides : w, mid = [], S = [0], R = [];
    for (let i = 0; i <= rows; i++) { const m = [0, 0, 0]; for (let j = 0; j < n; j++) for (let k = 0; k < 3; k++) m[k] += P[(from + i * w + j) * 3 + k] / n; let r = 0; for (let j = 0; j < n; j++) r += gap(P, from + i * w + j, m) / n; if (i) S.push(S[i - 1] + gap3(m, mid[i - 1])); mid.push(m); R.push(r); }
    const L = S[rows]; let wide = Math.max(...R); if (wide * 2 * px < WALL || L < 1e-9) continue;
    const size = Math.max(L, 2 * wide), form = [], pts = [];
    for (let k = 0; k < K; k++) {
      const s = (L * (k + 0.5)) / K; let i = 0; while (i < rows - 1 && S[i + 1] < s) i++;
      const f = (s - S[i]) / Math.max(S[i + 1] - S[i], 1e-9); pts.push([0, 1, 2].map((c) => mid[i][c] * (1 - f) + mid[i + 1][c] * f)); form.push((R[i] * (1 - f) + R[i + 1] * f) / size);
      // The form of the ring: how strong each number of lobes is, wherever they point.
      const own = R[i] || 1e-9; for (let h = 2; h <= 5; h++) { let c = 0, d = 0; for (let j = 0; j < n; j++) { const g = gap(P, from + i * w + j, mid[i]); c += g * Math.cos((h * j * Math.PI * 2) / n); d += g * Math.sin((h * j * Math.PI * 2) / n); } form.push(((2 / n) * Math.hypot(c, d) * Math.min(R[i] / size, own)) / own); }
    }
    for (let a = 0; a < K; a++) for (let b = a + 2; b < K; b += 2) form.push(gap3(pts[a], pts[b]) / size);
    forms.push(form);
  }
  if (forms.length < 6) return undefined;
  const all = []; for (let a = 0; a < forms.length; a++) for (let b = a + 1; b < forms.length; b++) { let most = 0; for (let k = 0; k < forms[a].length; k++) most = Math.max(most, Math.abs(forms[a][k] - forms[b][k])); all.push(most); }
  all.sort((a, b) => a - b); return +all[all.length >> 1].toFixed(4);
}

/** The line without the points that fall on the one before. */
function thin(P, line, closed, least) {
  const out = [line[0]]; for (let i = 1; i < line.length; i++) if (apart(P, line[i], out.at(-1)) > least) out.push(line[i]); else if (i === line.length - 1 && out.length > 1 && !closed) out[out.length - 1] = line[i];
  if (closed) while (out.length > 2 && apart(P, out[0], out.at(-1)) <= least) out.pop();
  return out;
}
function apart(P, a, b) { return Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]); }
function gap(P, a, m) { return Math.hypot(P[a * 3] - m[0], P[a * 3 + 1] - m[1], P[a * 3 + 2] - m[2]); }
function gap3(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

function pin(spots, f, p) {
  for (const at of f.corners) spots.push({ at, kind: 'corner' });
  for (let i = 0; i < f.chords.length; i += 2) spots.push({ at: f.chords[i], to: f.chords[i + 1], kind: 'facet' });
  if (f.wall) for (let i = 1; i < p.rows; i++) spots.push({ at: p.from + i * (p.sides + 1), to: p.from + (i + 1) * (p.sides + 1), kind: 'straight' });
}

/** The specimen in clay, seen as on the page: smooth normals, one lamp, the marks of its faults. Twice the size, then halved. */
function clay(creature, spots) {
  const { g, P } = skin(creature), index = g.userData.woven ? g.index.array.slice(0, g.userData.woven) : g.index.array, N = P.length / 3, b = creature.bounds, W = CELL * 2, n = g.getAttribute('normal');
  const nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N), X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const i of index) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), s = 0.86 * zoom * W / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, hi[0] - lo[0], hi[1] - lo[1]), r = Math.PI / 180, ca = Math.cos(yaw * r), sa = Math.sin(yaw * r), cb = Math.cos(up * r), sb = Math.sin(up * r);
  const cx = W / 2 - (atX - 0.5) * W * zoom, cy = W / 2 - (atY - 0.5) * W * zoom;
  for (let i = 0; i < N; i++) {
    const x = P[i * 3] - c[0], y = P[i * 3 + 1] - c[1], z = P[i * 3 + 2] - c[2], q = sa * x + ca * z, u = n.getX(i), v = n.getY(i), w = n.getZ(i), o = sa * u + ca * w;
    X[i] = (ca * x - sa * z) * s + cx; Y[i] = cy - (cb * y - sb * q) * s; Z[i] = sb * y + cb * q; nx[i] = ca * u - sa * w; ny[i] = cb * v - sb * o; nz[i] = sb * v + cb * o;
  }
  const depth = new Float32Array(W * W).fill(-Infinity), tone = new Float32Array(W * W).fill(-1);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], e = index[t + 1], d = index[t + 2], x0 = Math.max(Math.ceil(Math.min(X[a], X[e], X[d]) - 0.5), 0), x1 = Math.min(Math.floor(Math.max(X[a], X[e], X[d]) - 0.5), W - 1), y0 = Math.max(Math.ceil(Math.min(Y[a], Y[e], Y[d]) - 0.5), 0), y1 = Math.min(Math.floor(Math.max(Y[a], Y[e], Y[d]) - 0.5), W - 1);
    const det = (X[e] - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (Y[e] - Y[a]); if (Math.abs(det) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = ((x + 0.5 - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (y + 0.5 - Y[a])) / det, v = ((X[e] - X[a]) * (y + 0.5 - Y[a]) - (x + 0.5 - X[a]) * (Y[e] - Y[a])) / det; if (u < 0 || v < 0 || u + v > 1) continue;
      const w = 1 - u - v, z = Z[a] * w + Z[e] * u + Z[d] * v, i = y * W + x; if (z <= depth[i]) continue;
      let p = nx[a] * w + nx[e] * u + nx[d] * v, q = ny[a] * w + ny[e] * u + ny[d] * v, o = nz[a] * w + nz[e] * u + nz[d] * v; const l = Math.hypot(p, q, o) || 1; if (o < 0) { p = -p; q = -q; o = -o; } p /= l; q /= l; o /= l;
      depth[i] = z; tone[i] = 0.16 + 0.5 * Math.max(0, -0.45 * p + 0.7 * q + 0.55 * o) + 0.22 * o + 0.2 * Math.max(0, -0.3 * p + 0.5 * q + 0.81 * o) ** 24;
    }
  }
  const out = Buffer.alloc(W * W * 3); for (let i = 0; i < W * W; i++) { const t = tone[i]; out[i * 3] = t < 0 ? 24 : 255 * Math.min(t * 1.02, 1); out[i * 3 + 1] = t < 0 ? 34 : 250 * Math.min(t * 0.96, 1); out[i * 3 + 2] = t < 0 ? 46 : 245 * Math.min(t * 0.9, 1); }
  const INK = { corner: [255, 40, 30], facet: [255, 170, 20], straight: [40, 130, 255], alike: [190, 70, 255] }, soft = 0.012 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / Math.sqrt(zoom), rank = ['alike', 'straight', 'facet', 'corner'];
  const dot = (x, y, z, size, ink) => { for (let q = -size; q <= size; q++) for (let p = -size; p <= size; p++) { const i = Math.round(x) + p, j = Math.round(y) + q; if (p * p + q * q > size * size + 1 || i < 0 || j < 0 || i >= W || j >= W || z < depth[j * W + i] - soft) continue; const o = (j * W + i) * 3; out[o] = ink[0]; out[o + 1] = ink[1]; out[o + 2] = ink[2]; } };
  for (const m of spots.sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind))) {
    if (m.to === undefined) { dot(X[m.at], Y[m.at], Z[m.at], 4, INK[m.kind]); continue; }
    const l = Math.max(Math.ceil(Math.hypot(X[m.to] - X[m.at], Y[m.to] - Y[m.at])), 1); if (l > 4 * W) continue;
    for (let k = 0; k <= l; k++) { const w = k / l; dot(X[m.at] * (1 - w) + X[m.to] * w, Y[m.at] * (1 - w) + Y[m.to] * w, Z[m.at] * (1 - w) + Z[m.to] * w, 1, INK[m.kind]); }
  }
  const half = Buffer.alloc(CELL * CELL * 3); for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) for (let k = 0; k < 3; k++) { const o = (y * 2 * W + x * 2) * 3 + k; half[(y * CELL + x) * 3 + k] = (out[o] + out[o + 3] + out[o + W * 3] + out[o + W * 3 + 3]) >> 2; }
  return half;
}

/** All the clay on one picture, in the order it is listed (PNG). */
function sheet(rows) {
  if (!rows.length) return;
  const cols = Math.min(Number(flag('cols', 4)), rows.length), high = Math.ceil(rows.length / cols) * CELL, wide = cols * CELL, raw = Buffer.alloc((wide * 3 + 1) * high);
  rows.forEach((r, k) => { const cell = readFileSync(`${draw}.${r.seed}`); unlinkSync(`${draw}.${r.seed}`); for (let y = 0; y < CELL; y++) cell.copy(raw, ((Math.floor(k / cols) * CELL + y) * (wide * 3 + 1)) + 1 + (k % cols) * CELL * 3, y * CELL * 3, (y + 1) * CELL * 3); });
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(wide); head.writeUInt32BE(high, 4); head[8] = 8; head[9] = 2;
  writeFileSync(draw, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 4 })), chunk('IEND', Buffer.alloc(0))]));
  console.log(`${draw}: ${rows.map((r) => r.seed).join(' ')}`);
}
