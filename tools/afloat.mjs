/**
 * Builds every tank without a browser and looks for pieces that touch nothing: stones, wood, corals,
 * leaves, cords and threads that hang in the water. A piece is what its own triangles hold together. It is held when it
 * reaches the ground, the glass or the surface, or another piece that is held. What no visitor can see, because stone
 * or wood stands before it from every side, is left out. Animals fixed to a stone must stand on it with their whole foot.
 *
 *   node tools/afloat.mjs [tank,tank...] [--near=0.05] [--jobs=6] [--all]
 *
 * `--near` is how far apart two pieces may be and still count as touching, in units of the tank (one is a decimetre).
 * Not read: plants drawn as many copies of one (they are sown on the ground map), and what swims.
 * `--all` lists every loose piece, not only the largest of each kind. Exit code 1 when something is loose.
 */
import { fork } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), flag = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const near = Number(flag('near', 0.05)), jobs = Number(flag('jobs', 6)), root = new URL('..', import.meta.url);
const tanks = args.find((a) => !a.startsWith('--'))?.split(',') ?? ['iwagumi', 'ryuboku', 'sanzon', 'reef', 'thalassa', ...readdirSync(new URL('src/aquarium/scapes/tanks', root)).map((f) => f.replace('.ts', ''))];

if (process.send) await work(Number(flag('job', 0)));
else {
  const rows = [];
  await Promise.all(Array.from({ length: Math.min(jobs, tanks.length) }, (_, job) => new Promise((done) => {
    const child = fork(fileURLToPath(import.meta.url), [...args, `--job=${job}`], { stdio: ['ignore', 'inherit', 'ignore', 'ipc'] });
    child.on('message', (row) => rows.push(row));
    child.on('exit', done);
  })));
  let loose = 0;
  for (const r of rows.sort((a, b) => (a.tank < b.tank ? -1 : 1))) {
    loose += r.loose?.length ?? 1;
    console.log(`${r.tank.padEnd(12)} ${r.error ?? `${String(r.pieces).padStart(6)} pieces, ${r.loose.length} loose`}`);
    const kinds = Object.groupBy(r.loose ?? [], (l) => l.mesh);
    for (const [mesh, list] of Object.entries(kinds)) for (const l of list.sort((a, b) => b.gap - a.gap).slice(0, args.includes('--all') ? 999 : 4))
      console.log(`    ${mesh.padEnd(14)} ${l.gap.toFixed(2)} from the nearest, ${l.size.toFixed(2)} long, at ${l.at.map((v) => v.toFixed(2)).join(' ')}${list.length > 4 && !args.includes('--all') ? `  (${list.length} of these)` : ''}`);
  }
  for (const t of tanks) if (!rows.some((r) => r.tank === t)) console.log(`${t}: no answer`), loose++;
  process.exit(loose ? 1 : 0);
}

async function work(job) {
  // Enough of a page for the modules to load. Nothing is drawn.
  const blank = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4 * 1024 * 1024) : blank), apply: () => blank, set: () => true, construct: () => blank });
  for (const k of ['document', 'OffscreenCanvas', 'Image', 'ImageData', 'self', 'localStorage', 'HTMLCanvasElement', 'requestAnimationFrame']) globalThis[k] ??= blank;
  Object.assign(globalThis, { location: { search: '', hash: '', href: 'http://x/' }, window: globalThis, fetch: () => new Promise(() => {}), matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener: () => {}, innerWidth: 1200, innerHeight: 800, devicePixelRatio: 1 });
  const { createServer } = await import('vite');
  const vite = await createServer({ root: fileURLToPath(root), server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { Kit } = await vite.ssrLoadModule('/src/aquarium/scapes/kit.ts');
    for (const [i, tank] of tanks.entries()) if (i % jobs === job) {
      try {
        let kit;
        if (tank === 'reef' || tank === 'thalassa') {
          const { Group } = await import('three'), { makeRocks } = await vite.ssrLoadModule('/src/aquarium/rocks.ts'), { makeCoral } = await vite.ssrLoadModule('/src/aquarium/coral.ts');
          kit = { group: new Group().add(makeRocks(), ...(tank === 'reef' ? [makeCoral()] : [])), bed: (await vite.ssrLoadModule('/src/aquarium/rocks.ts')).rockHeight };
        } else if (['iwagumi', 'ryuboku', 'sanzon'].includes(tank)) kit = (await vite.ssrLoadModule('/src/aquarium/nature/garden.ts')).garden(tank);
        else {
          const { scape } = await vite.ssrLoadModule(`/src/aquarium/scapes/tanks/${tank}.ts`);
          kit = new Kit(scape);
          scape.build(kit);
        }
        // What lives fixed to the ground of an Ignota tank, where the page itself puts it.
        let life;
        if (tank === 'thalassa' || kit.settlers?.length) {
          (await vite.ssrLoadModule('/src/aquarium/ignota/realm.ts')).enter('thalassa');
          life = await (await vite.ssrLoadModule('/src/aquarium/ignota/index.ts')).inhabit('thalassa', 4821, tank === 'thalassa' ? undefined : kit);
        }
        const found = look(kit, life?.shade.map((g, k) => [`animal ${k}`, g]) ?? []);
        if (life) found.loose.push(...(await feet(kit, life)));
        process.send({ tank, ...found });
      } catch (e) { process.send({ tank, error: String(e.stack).split('\n').slice(0, 3).join(' ') }); }
    }
  } finally { await vite.close(); }
  process.exit(0);
}

/** Not every animal that touches its stone stands on it: this asks the whole rim of the foot. */
async function feet(kit, life) {
  const { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } = await import('three/webgpu'), solids = [], skin = new MeshBasicMaterial({ side: DoubleSide }), ray = new Raycaster(), loose = [];
  const add = (named) => kit.group.traverse((o) => { if (o.geometry?.index && (!named || ['stone', 'wood'].includes(o.name))) solids.push(new Mesh(o.geometry, skin)); });
  add(true);
  if (!solids.length) add(false);
  life.colonies.forEach((a, k) => {
    const p = life.shade[k].getAttribute('position'), up = new Vector3(0, 1, 0).applyQuaternion(a.group.quaternion), down = up.clone().negate(), all = Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i));
    const levels = all.map((v) => v.dot(up)), low = levels.reduce((m, v) => Math.min(m, v)), tall = levels.reduce((m, v) => Math.max(m, v)) - low, rim = all.filter((_, i) => levels[i] < low + 0.03 * tall), step = Math.max(1, Math.floor(rim.length / 60));
    let open = 0, asked = 0, gap = 0;
    for (let i = 0; i < rim.length; i += step) {
      const v = rim[i], sand = up.y > 0.7 ? v.y - kit.bed(v.x, v.z) : 9;
      asked++;
      ray.set(v, up);
      if (sand < 0.02 || ray.intersectObjects(solids, false)[0]?.face.normal.dot(up) > 0) continue;
      ray.set(v, down);
      const off = Math.min(sand, ray.intersectObjects(solids, false)[0]?.distance ?? 9);
      if (off > 0.02) open++, (gap = Math.max(gap, off));
    }
    if (open > 0.06 * asked) loose.push({ mesh: `foot of ${k}, ${a.cast.plan.family}, ${Math.round((100 * open) / asked)}% open:`, gap, size: tall, at: rim[0].toArray() });
  });
  return loose;
}

function look(kit, animals) {
  const sheets = [];
  kit.group.traverse((o) => { const g = o.geometry; if (g?.index && !g.isInstancedBufferGeometry && !o.isInstancedMesh && !Object.values(g.attributes).some((a) => a.isInstancedInterleavedBuffer || a.data?.isInstancedInterleavedBuffer || a.isInstancedBufferAttribute)) sheets.push([o.name || 'plants', g]); });
  for (const [surface, colony] of Object.entries(kit.reef ?? {})) { const g = colony.geometry(); if (g.index.count) sheets.push([`coral ${surface}`, g]); }
  // An animal is one piece here: tools/joined.mjs looks after its parts.
  const whole = sheets.push(...animals) - animals.length;
  const pieces = [], cell = near / 2, cells = new Map(), code = (x, y, z) => (Math.floor(x / cell) + 1024) * 4194304 + (Math.floor(y / cell) + 1024) * 2048 + Math.floor(z / cell) + 1024;
  for (const [sheet, [mesh, g]] of sheets.entries()) {
    const p = (g.attributes.core ?? g.attributes.position), n = p.count, up = new Int32Array(n).map((_, i) => i), ids = g.index.array;
    const find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, join = (a, b) => { a = find(a), b = find(b); if (a !== b) up[a] = b; };
    for (let k = 0; k < g.index.count; k += 3) join(ids[k], ids[k + 1]), join(ids[k], ids[k + 2]);
    // Two sides of a seam are two vertices in one place.
    const spots = new Map();
    for (let i = 0; i < n; i++) { const key = `${Math.round(p.getX(i) * 5000)},${Math.round(p.getY(i) * 5000)},${Math.round(p.getZ(i) * 5000)}`, o = spots.get(key); o === undefined ? spots.set(key, i) : join(i, o); }
    if (sheet >= whole) for (let i = 1; i < n; i++) join(i, 0);
    const own = new Map(), piece = (i) => { const r = find(i); let q = own.get(r); if (!q) own.set(r, (q = { id: pieces.length, mesh, sheet, spots: [], has: (i) => find(i) === r, lo: [9, 9, 9], hi: [-9, -9, -9], held: false, touch: new Set() })), pieces.push(q); return q; };
    const put = (q, x, y, z) => {
      if (![x, y, z].every(Number.isFinite)) throw new Error(`not a number in ${mesh}`);
      [x, y, z].forEach((v, a) => { q.lo[a] = Math.min(q.lo[a], v), q.hi[a] = Math.max(q.hi[a], v); });
      if (q.spots.length < 400) q.spots.push([x, y, z]);
      if (y < kit.bed(x, z) + near || y > 2.45 || Math.abs(x) > 5.9 || z < -2.4) q.held = true;
      const key = code(x, y, z), c = cells.get(key);
      c ? c.includes(q.id) || c.push(q.id) : cells.set(key, [q.id]);
    };
    for (let k = 0; k < g.index.count; k += 3) {
      const [a, b, c] = [ids[k], ids[k + 1], ids[k + 2]], q = piece(a), A = [p.getX(a), p.getY(a), p.getZ(a)], B = [p.getX(b), p.getY(b), p.getZ(b)], C = [p.getX(c), p.getY(c), p.getZ(c)];
      const m = Math.min(24, Math.max(1, Math.ceil(Math.max(Math.hypot(...A.map((v, i) => v - B[i])), Math.hypot(...A.map((v, i) => v - C[i])), Math.hypot(...B.map((v, i) => v - C[i]))) / cell)));
      for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) put(q, ...A.map((v, x) => (v * (m - i - j) + B[x] * i + C[x] * j) / m));
    }
  }
  const at = (key) => [Math.floor(key / 4194304) - 1024, (Math.floor(key / 2048) % 2048) - 1024, (key % 2048) - 1024];
  const around = (key, r, use) => { const [x, y, z] = at(key); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) { const c = cells.get((x + i + 1024) * 4194304 + (y + j + 1024) * 2048 + z + k + 1024); if (c) use(c, Math.hypot(i, j, k)); } };
  for (const [key, own] of cells) around(key, 1, (c) => { if (c !== own || own.length > 1) for (const a of own) for (const b of c) if (a !== b) pieces[a].touch.add(b), pieces[b].touch.add(a); });
  const queue = pieces.filter((q) => q.held);
  while (queue.length) for (const b of queue.pop().touch) if (!pieces[b].held) pieces[b].held = true, queue.push(pieces[b]);
  // How far each loose piece is from anything that is held.
  const gap = new Map(pieces.filter((q) => !q.held).map((q) => [q.id, 0.5]));
  if (gap.size) for (const [key, own] of cells) for (const a of own) if (gap.has(a)) around(key, Math.min(8, Math.ceil(gap.get(a) / cell)), (c, far) => { if (far * cell < gap.get(a) && c.some((b) => pieces[b].held)) gap.set(a, far * cell); });
  // Hidden: from no place before the glass does a line reach any part of it.
  const eyes = [-8, -3, 3, 8].flatMap((x) => [-1, 1, 3].map((y) => [x, y, 9]));
  const blocked = (o, e, self) => sheets.some(([, g], n) => {
    const p = g.attributes.position.array, ids = g.index.array, d = e.map((v, i) => v - o[i]);
    if (g.attributes.core) return false;
    for (let k = 0; k < g.index.count; k += 3) {
      const a = ids[k] * 3, b = ids[k + 1] * 3, c = ids[k + 2] * 3;
      if (p[a + 2] < o[2] - 0.5 && p[b + 2] < o[2] - 0.5) continue;
      const E = [0, 1, 2].map((i) => p[b + i] - p[a + i]), G = [0, 1, 2].map((i) => p[c + i] - p[a + i]), T = [0, 1, 2].map((i) => o[i] - p[a + i]);
      const P = [d[1] * G[2] - d[2] * G[1], d[2] * G[0] - d[0] * G[2], d[0] * G[1] - d[1] * G[0]], det = E[0] * P[0] + E[1] * P[1] + E[2] * P[2];
      if (Math.abs(det) < 1e-12) continue;
      const u = (T[0] * P[0] + T[1] * P[1] + T[2] * P[2]) / det;
      if (u < 0 || u > 1) continue;
      const Q = [T[1] * E[2] - T[2] * E[1], T[2] * E[0] - T[0] * E[2], T[0] * E[1] - T[1] * E[0]], v = (d[0] * Q[0] + d[1] * Q[1] + d[2] * Q[2]) / det;
      if (v < 0 || u + v > 1) continue;
      const t = (G[0] * Q[0] + G[1] * Q[1] + G[2] * Q[2]) / det;
      if (t > 1e-4 && t < 1 && !self(n, ids[k])) return true;
    }
    return false;
  });
  const buried = (q) => {
    const own = q.spots.filter((_, i) => i % Math.ceil(q.spots.length / 7) === 0), self = (n, vertex) => n === q.sheet && q.has(vertex);
    return own.every((o) => eyes.every((e) => blocked(o, e, self)));
  };
  for (const id of [...gap.keys()]) if (buried(pieces[id])) gap.delete(id);
  return { pieces: pieces.length, loose: [...gap].map(([id, far]) => { const q = pieces[id]; return { mesh: q.mesh, gap: far, size: Math.hypot(...q.hi.map((v, i) => v - q.lo[i])), at: q.lo.map((v, i) => (v + q.hi[i]) / 2) }; }) };
}
