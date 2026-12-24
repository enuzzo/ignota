// What a visitor waits for when one creature follows another, and what stays behind in memory.
//
//   node tools/change.mjs dist                                   a walk through every kind, on both backends
//   node tools/change.mjs dist --seeds 21,1000190,4821           these ones, in this order
//   node tools/change.mjs dist --against ../before/dist          two builds, turn by turn under the same load
//   node tools/change.mjs dist --seeds 21,new --settle 15000     the button, pressed after a look at the first one
//   node tools/change.mjs dist --memory 40                       that many surprises in a row, then what is left
//   node tools/change.mjs dist --slow 4 --size 390x844           a weak processor behind a small screen
//
// The page itself cannot see the graphics process stand still, so the clock stops when the GPU says that it has
// finished the first frame that shows the new creature on the canvas. Like tools/loading.mjs it shifts a constant of every shader,
// or the driver would find them all in the cache of the Mac: --warm leaves them alone.
// Take /tmp/ignota-bench.lock before running it.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, loadavg } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const builds = [args[0] && !args[0].startsWith('--') ? args[0] : 'dist', value('against')].filter(Boolean).reverse();
const backends = value('backends', 'webgpu,webgl2').split(',');
// One of each skin of the sea, the families of the land, the microscope, and back.
const seeds = value('seeds', '4821,1000190,69,2020000011,1000005205,1000004821,21,1000088').split(',').map((s) => s.replace('#', ''));
const rounds = Number(value('rounds', 1)), pause = Number(value('pause', 2500));
const slow = Number(value('slow', 1)), memory = Number(value('memory', 0));
const [width, height] = value('size', '1280x800').split('x').map(Number);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
function serve(root) {
  const server = createServer((request, reply) => {
    let path = join(root, normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)));
    if (path.endsWith('/')) path += 'index.html';
    if (!existsSync(path)) return reply.writeHead(404).end();
    reply.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    .find((path) => existsSync(path));
}

const FLAGS = ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain',
  '--disable-features=MacAppCodeSignClone', '--js-flags=--expose-gc'];

/** In the page, before anything else: counts what is asked of the graphics card and what it still holds. */
function watch([salt, dice]) {
  // Two builds are compared on the same surprises.
  if (dice) Math.random = () => { dice = (dice + 0x6d2b79f5) | 0; let t = Math.imul(dice ^ (dice >>> 15), 1 | dice); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const seen = (window.__seen = { made: [], sync: 0, async: 0, modules: 0, chars: 0, buffers: 0, textures: 0, bytes: 0, tasks: [], gl: null, canvas: 0 });
  new PerformanceObserver((list) => { for (const t of list.getEntries()) seen.tasks.push([t.startTime, t.duration]); }).observe({ type: 'longtask', buffered: true });
  const wrap = (proto, name, by) => { const real = proto?.[name]; if (real) proto[name] = by(real); };
  const shift = (code) => (salt ? code.replace(/\b(\d+\.\d*[1-9]\d*)\b(?![eE])/, (n) => (Number(n) * (1 + salt)).toFixed(9)) : code);
  const D = globalThis.GPUDevice?.prototype, held = new WeakMap();
  const drop = (kind) => (real) => function () { const n = held.get(this); if (n !== undefined) { seen.bytes -= n; seen[kind]--; held.delete(this); } return real.call(this); };
  const mark = (code) => { let h = 0; for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) | 0; return (h >>> 0).toString(36).slice(-4); };
  const name = (d) => seen.made.push(`${d.label} ${held.get(d.vertex.module)}/${held.get(d.fragment?.module) ?? ''}`);
  wrap(D, 'createShaderModule', (real) => function (d) { seen.modules++; seen.chars += d.code.length; const m = real.call(this, { ...d, code: shift(d.code) }); held.set(m, `${mark(d.code)}:${(d.code.length / 1000) | 0}k`); return m; });
  wrap(D, 'createRenderPipeline', (real) => function (d) { seen.sync++; name(d); return real.call(this, d); });
  wrap(D, 'createRenderPipelineAsync', (real) => function (d) { seen.async++; name(d); return real.call(this, d); });
  wrap(D, 'createBuffer', (real) => function (d) { const b = real.call(this, d); held.set(b, d.size); seen.bytes += d.size; seen.buffers++; return b; });
  wrap(D, 'createTexture', (real) => function (d) {
    const t = real.call(this, d), each = /32float|32uint/.test(d.format) && /rgba/.test(d.format) ? 16 : /rgba16/.test(d.format) ? 8 : /^r8/.test(d.format) ? 1 : 4;
    const n = (d.size.width ?? d.size[0]) * (d.size.height ?? d.size[1] ?? 1) * (d.size.depthOrArrayLayers ?? d.size[2] ?? 1) * each * (d.mipLevelCount > 1 ? 4 / 3 : 1) * (d.sampleCount ?? 1);
    held.set(t, n); seen.bytes += n; seen.textures++; return t;
  });
  wrap(globalThis.GPUBuffer?.prototype, 'destroy', drop('buffers'));
  wrap(globalThis.GPUTexture?.prototype, 'destroy', drop('textures'));
  const G = globalThis.WebGL2RenderingContext?.prototype, bound = new Map();
  wrap(G, 'shaderSource', (real) => function (shader, code) { seen.modules++; seen.chars += code.length; return real.call(this, shader, shift(code)); });
  wrap(G, 'linkProgram', (real) => function (p) { seen.async++; return real.call(this, p); });
  wrap(G, 'createBuffer', (real) => function () { const b = real.call(this); held.set(b, 0); seen.buffers++; return b; });
  wrap(G, 'deleteBuffer', (real) => function (b) { const n = held.get(b); if (n !== undefined) { seen.bytes -= n; seen.buffers--; held.delete(b); } return real.call(this, b); });
  wrap(G, 'bindBuffer', (real) => function (at, b) { bound.set(at, b); return real.call(this, at, b); });
  wrap(G, 'bufferData', (real) => function (at, data, ...rest) { const b = bound.get(at), n = typeof data === 'number' ? data : data?.byteLength ?? 0; if (b && held.has(b)) { seen.bytes += n - held.get(b); held.set(b, n); } return real.call(this, at, data, ...rest); });
  wrap(G, 'createTexture', (real) => function () { const t = real.call(this); held.set(t, 0); seen.textures++; return t; });
  wrap(G, 'deleteTexture', (real) => function (t) { if (held.has(t)) { seen.textures--; held.delete(t); } return real.call(this, t); });
  // What is drawn on the canvas itself, not on the way there.
  wrap(globalThis.GPUCanvasContext?.prototype, 'getCurrentTexture', (real) => function () { seen.canvas++; return real.call(this); });
  let onto = null;
  wrap(G, 'bindFramebuffer', (real) => function (at, f) { if (at !== 0x8ca8) onto = f; return real.call(this, at, f); });
  for (const name of ['drawArrays', 'drawElements']) wrap(G, name, (real) => function (...a) { if (!onto && this === seen.gl) seen.canvas++; return real.apply(this, a); });
  // The page's own context and device, to ask them when they are done.
  wrap(globalThis.HTMLCanvasElement?.prototype, 'getContext', (real) => function (kind, ...rest) { const c = real.call(this, kind, ...rest); if (kind === 'webgl2') seen.gl ??= c; return c; });
  wrap(globalThis.GPUAdapter?.prototype, 'requestDevice', (real) => async function (...a) { return (seen.device = await real.apply(this, a)); });
}

/**
 * In the page: changes creature, and follows the glass until the new one is on it and for a while after. `picture`
 * is that wait, `between` the longest time in it without a new picture of the old one, `still` the longest in which the
 * graphics process answered nobody: no page on the screen could move. `late` is the worst frame after it, `heard` the
 * time until the page was told that somebody is coming.
 */
async function change(act, pause) {
  const s = window.__seen, frame = () => new Promise(requestAnimationFrame);
  const drained = async () => {
    if (s.device) return s.device.queue.onSubmittedWorkDone();
    const fence = s.gl.fenceSync(s.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    s.gl.flush();
    while (s.gl.getSyncParameter(fence, s.gl.SYNC_STATUS) !== s.gl.SIGNALED) await new Promise((go) => setTimeout(go, 2));
    s.gl.deleteSync(fence);
  };
  await drained();
  await frame();
  s.made = [];
  const before = { sync: s.sync, async: s.async, chars: s.chars }, start = performance.now();
  const who = () => JSON.stringify(window.__ignota.genome()), old = who();
  let drawn = Infinity, last = start, picture = 0, still = 0, late = 0, count = s.canvas, moved = start, between = 0, heard = 0;
  addEventListener('coming', () => { heard ||= performance.now() - start; }, { once: true });
  const changed = () => { if (drawn === Infinity && who() !== old) drawn = s.canvas; };
  if (act === null) { document.getElementById('new').click(); changed(); }
  // The page listens first: by the time this one hears of it the creature may have changed, and nothing is drawn yet.
  else { addEventListener('hashchange', changed, { once: true }); location.hash = act; }
  while (last - start < 60000 && (!picture || last - start < picture + pause)) {
    await frame();
    changed();
    const there = s.canvas > drawn, alive = s.canvas > count;
    await drained();
    const now = performance.now(), gap = now - last;
    last = now;
    if (picture) late = Math.max(late, gap);
    // The animal on the screen may live on meanwhile: what a visitor sees stand still is the time between two pictures.
    else { still = Math.max(still, gap); if (alive) { between = Math.max(between, now - moved); moved = now; } if (there) picture = now - start; }
    count = s.canvas;
  }
  const tasks = s.tasks.filter(([at, ms]) => at + ms > start).map(([, ms]) => ms);
  return { seed: window.__ignota.genome().seeds[0], family: window.__ignota.family(), picture, still, between, heard, late, task: Math.max(0, ...tasks),
    build: window.__ignota.build()?.ms ?? 0, sync: s.sync - before.sync, async: s.async - before.async, chars: s.chars - before.chars, bytes: s.bytes, buffers: s.buffers, textures: s.textures, made: s.made };
}

async function visit(base, backend, act) {
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: FLAGS, ignoreDefaultArgs: ['--headless'], headless: false });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5, hasTouch: width < 600 });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await page.addInitScript(watch, [args.includes('--warm') ? 0 : 1e-6 + Math.random() * 4e-5, memory ? 20261224 : 0]);
    const cdp = await page.context().newCDPSession(page);
    if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
    const extra = value('query', '');
    await page.goto(`${base}?tier=${value('tier', 'high')}${backend === 'webgl2' ? '&webgl' : ''}${extra ? '&' + extra : ''}#${seeds[0]}`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__ignota && !document.getElementById('genesis'), null, { timeout: 90000, polling: 100 });
    await page.waitForTimeout(Number(value('settle', 1500)));
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const { usedSize, backingStorageSize = 0 } = await cdp.send('Runtime.getHeapUsage'); return usedSize + backingStorageSize; };
    await act(page, heap);
    if (errors.length) { console.log(`   errors ${[...new Set(errors)].slice(0, 3).join(' | ')}`); process.exitCode = 1; }
  } finally { await browser.close(); }
}

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const mb = (n) => (n / 1048576).toFixed(1);
const servers = await Promise.all(builds.map((b) => (/^https?:/.test(b) ? null : serve(b))));
const bases = builds.map((b, i) => (servers[i] ? `http://127.0.0.1:${servers[i].address().port}/` : b));
try {
  for (const backend of backends) {
    if (memory) {
      for (const [i, base] of bases.entries()) await visit(base, backend, async (page, heap) => {
        const line = async (n, r) => console.log(`${builds[i]} ${backend} after ${n}: js ${mb(await heap())} MB, gpu ${mb(r.bytes)} MB in ${r.buffers} buffers and ${r.textures} textures`);
        await line(0, await page.evaluate(() => window.__seen));
        for (let n = 1; n <= memory; n++) { const r = await page.evaluate(change.toString().replace(/^/, '(') + `)(null, ${Number(value('pause', 700))})`); if (n % 5 === 0 || n === memory) await line(n, r); }
      });
      continue;
    }
    const table = new Map();
    const line = (seed, list, i) => {
      const m = (k) => Math.round(median(list.map((r) => r[k])));
      console.log(`  ${seed.padEnd(11)}${String(list[0].family).padEnd(18)}${(builds.length > 1 ? (i ? 'after ' : 'before') : '').padEnd(8)}picture ${String(m('picture')).padStart(5)} ms, old one stands still ${String(m('between')).padStart(5)}, screen frozen ${String(m('still')).padStart(5)}, answer after ${m('heard') || '-'}, worst frame after ${String(m('late')).padStart(4)}, longest task ${String(m('task')).padStart(4)}, build ${String(m('build')).padStart(4)}, made on the spot ${m('sync')}, aside ${m('async')}, ${Math.round(m('chars') / 1000)}k of shader`);
      if (args.includes('--list')) for (const made of list[0].made) console.log(`      ${made}`);
    };
    for (let round = 0; round < rounds; round++) for (const [i, base] of bases.entries()) await visit(base, backend, async (page) => {
      for (const seed of seeds.slice(1)) {
        const r = await page.evaluate(`(${change})(${JSON.stringify(seed === 'new' ? null : '#' + seed)}, ${pause})`);
        if (!table.has(seed)) table.set(seed, builds.map(() => []));
        table.get(seed)[i].push(r);
        if (rounds === 1) line(seed, [r], i);
      }
    });
    console.log(`${backend} ${width}x${height}${slow > 1 ? ` cpu/${slow}` : ''}, medians of ${rounds}, load ${loadavg()[0].toFixed(0)}`);
    if (rounds > 1) for (const [seed, all] of table) all.forEach((list, i) => list.length && line(seed, list, i));
  }
} finally { for (const s of servers) s?.close(); }
