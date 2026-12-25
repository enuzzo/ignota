// What the screen really shows while a page loads, on a cold profile.
//
//   node tools/loading.mjs dist                                  every case on both backends
//   node tools/loading.mjs dist --cases reef --backends webgl2   one of them
//   node tools/loading.mjs dist --trace                          and what the browser was doing in the longest stop
//   node tools/loading.mjs https://... --mbps 20                 a live build, through a slow line
//   node tools/loading.mjs dist --max 200                        exits 1 when a stop is longer than 200 ms
//
// Frames come from the compositor (screencast), with the time it drew them. A page that counts its own
// animation frames cannot see a stop of the GPU process: its callbacks go on while the screen stands still.
// Each case has its own browser and profile. That is not cold yet: macOS keeps every shader it ever compiled for an
// application, whatever the profile. So each run also shifts one constant of every shader by a few millionths, and
// the driver meets a shader it has never seen, as on a first visit. --warm leaves the shaders alone.
//   node tools/loading.mjs dist --files                         and every file it asked for, with when
//   node tools/loading.mjs dist --slow 2                         a main thread half as fast
// Take /tmp/ignota-bench.lock before running it.
import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const source = args[0] && !args[0].startsWith('--') ? args[0] : 'dist';
const out = value('out', 'bench-out/loading');
const most = Number(value('max', Infinity));
const mbps = Number(value('mbps', 0));
const slow = Number(value('slow', 1));
const [width, height] = value('size', '1280x800').split('x').map(Number);
const places = {
  specimen: '#4821',
  planted: '?aquarium&scape=ryuboku&spawn=4821',
  reef: '?aquarium&scape=reef&spawn=4821',
  thalassa: '?aquarium&scape=reef&alien&spawn=4821',
  orbit: '?aquarium&scape=reef&view=orbit&spawn=4821',
  hash: value('hash', '#21'),
};
const cases = value('cases', 'specimen,planted,reef,thalassa').split(',');
const backends = value('backends', 'webgpu,webgl2').split(',');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp',
  '.avif': 'image/avif', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const squeezed = new Map();
function serve(root) {
  const server = createServer((request, reply) => {
    let path = join(root, normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)));
    if (path.endsWith('/')) path += 'index.html';
    if (!existsSync(path)) return reply.writeHead(404).end();
    // Packed like on GitHub Pages: through a slow line the weight of the code is what it is there.
    const type = types[extname(path)] ?? 'application/octet-stream', packed = /text|json|svg|wasm/.test(type);
    if (packed && !squeezed.has(path)) squeezed.set(path, gzipSync(readFileSync(path)));
    reply.writeHead(200, { 'content-type': type, ...(packed && { 'content-encoding': 'gzip' }) }).end(packed ? squeezed.get(path) : readFileSync(path));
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

const GPU_FLAGS = ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain',
  '--disable-features=MacAppCodeSignClone'];

/** The work that filled a stop, longest first, by process and thread. */
function blame(trace, from, to) {
  const { traceEvents: events } = JSON.parse(trace);
  const names = new Map();
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') names.set(`${e.pid}/${e.tid}`, e.args.name);
  const totals = new Map();
  for (const e of events) {
    if (e.ph !== 'X' || !(e.dur > 4000)) continue;
    const over = Math.min(e.ts + e.dur, to) - Math.max(e.ts, from);
    if (over < 8000) continue;
    const thread = names.get(`${e.pid}/${e.tid}`) ?? e.tid;
    const what = `${thread} | ${e.name}${e.args?.data?.functionName ? ` ${e.args.data.functionName}` : ''}`;
    const t = totals.get(what) ?? { ms: 0, longest: 0 };
    t.ms += over / 1000;
    t.longest = Math.max(t.longest, over / 1000);
    totals.set(what, t);
  }
  return [...totals].sort((a, b) => b[1].longest - a[1].longest).slice(0, 14)
    .map(([what, t]) => `      ${t.longest.toFixed(0).padStart(6)} ms longest ${t.ms.toFixed(0).padStart(6)} ms in all  ${what}`);
}

async function look(base, name, backend) {
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: GPU_FLAGS, ignoreDefaultArgs: ['--headless'], headless: false });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5 });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    // The page's own story: when each stage was announced and when the picture took over.
    await page.addInitScript(() => {
      window.__load = { stages: [], tasks: [] };
      const mark = (what) => window.__load.stages.push([what, performance.timeOrigin + performance.now()]);
      document.addEventListener('progress', (e) => { if (e.target.id === 'genesis') mark(e.detail); }, true);
      document.addEventListener('ready', (e) => { if (e.target.id === 'genesis') mark('ready'); }, true);
      new PerformanceObserver((list) => { for (const t of list.getEntries()) window.__load.tasks.push([performance.timeOrigin + t.startTime, t.duration]); })
        .observe({ type: 'longtask', buffered: true });
    });
    if (!args.includes('--warm')) await page.addInitScript((salt) => {
      const shift = (code) => code.replace(/\b(\d+\.\d*[1-9]\d*)\b(?![eE])/, (n) => (Number(n) * (1 + salt)).toFixed(9));
      const wrap = (proto, name, change) => {
        const real = proto?.[name];
        if (real) proto[name] = function (...a) { return real.apply(this, change(a)); };
      };
      wrap(globalThis.GPUDevice?.prototype, 'createShaderModule', ([d]) => [{ ...d, code: shift(d.code) }]);
      for (const gl of [globalThis.WebGL2RenderingContext, globalThis.WebGLRenderingContext])
        wrap(gl?.prototype, 'shaderSource', ([shader, code]) => [shader, shift(code)]);
    }, 1e-6 + Math.random() * 4e-5);
    const cdp = await page.context().newCDPSession(page);
    if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
    if (mbps) {
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: mbps * 125000, uploadThroughput: mbps * 125000 });
    }
    const shots = [];
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
      shots.push({ at: metadata.timestamp * 1000, data });
    });
    if (args.includes('--trace')) await browser.startTracing(page, { categories: ['toplevel', 'gpu', 'viz', 'gpu.dawn', 'gpu.angle', 'devtools.timeline', 'v8.execute', 'blink.user_timing', '__metadata'] });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 960, maxHeight: 600, everyNthFrame: 1 });
    const query = places[name];
    const url = backend !== 'webgl2' ? query : query.startsWith('#') ? `?webgl${query}` : `${query}&webgl`;
    await page.goto(base + url, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__load.stages.some(([s]) => s === 'ready') && !document.getElementById('genesis'), null, { timeout: 90000, polling: 100 });
    await page.waitForTimeout(700);
    await cdp.send('Page.stopScreencast');
    const trace = args.includes('--trace') ? await browser.stopTracing() : null;
    const story = await page.evaluate(() => ({ ...window.__load, origin: performance.timeOrigin, now: performance.timeOrigin + performance.now(), clock: performance.now(),
      backend: window.__ignota?.backend?.(),
      files: performance.getEntriesByType('resource').map((r) => [r.name.split('/').pop(), r.startTime, r.responseEnd, r.encodedBodySize]) }));
    const seen = shots.filter((s, i) => s.at >= story.origin - 5 && (!i || s.data !== shots[i - 1].data));
    const dir = join(out, `${name}-${backend}`);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const end = story.stages.find(([s]) => s === 'ready')[1] + 820;
    const stops = seen.map((s, i) => ({ from: i ? seen[i - 1].at : story.origin, to: s.at, i })).filter((s) => s.from < end)
      .map((s) => ({ ...s, ms: s.to - s.from }));
    const longest = stops.slice(1).sort((a, b) => b.ms - a.ms);
    seen.forEach((s, i) => writeFileSync(join(dir, `${String(i).padStart(4, '0')}-${String(Math.round(s.at - story.origin)).padStart(5, '0')}.jpg`), Buffer.from(s.data, 'base64')));
    const at = (t) => Math.round(t - story.origin);
    const lines = [`${name} ${story.backend}: first picture ${at(seen[0].at)} ms, ready ${at(end - 820)} ms, ${seen.length} different frames, `
      + `longest stop ${Math.round(longest[0].ms)} ms, over 200 ms: ${longest.filter((s) => s.ms > 200).length} (${Math.round(longest.filter((s) => s.ms > 200).reduce((n, s) => n + s.ms, 0))} ms in all)`,
      `   stages ${story.stages.filter(([s], i, all) => typeof s !== "number" || !i || Math.floor(s / 8) !== Math.floor(all[i - 1][0] / 8)).map(([s, t]) => `${typeof s === "number" ? Math.round(s) : s}@${at(t)}`).join(' ')}`,
      `   stops  ${longest.slice(0, 8).map((s) => `${Math.round(s.ms)}@${at(s.from)}`).join(' ')}`,
      `   main thread ${story.tasks.sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, d]) => `${Math.round(d)}@${at(t)}`).join(' ')}`];
    if (args.includes('--files')) for (const [file, from, to, size] of story.files.filter((f) => f[1] < at(end) - 820).sort((a, b) => a[1] - b[1]))
      lines.push(`   ${String(Math.round(from)).padStart(6)} to ${String(Math.round(to)).padStart(6)} ${(size / 1024).toFixed(0).padStart(5)} KB  ${file.slice(0, 60)}`);
    if (errors.length) lines.push(`   errors ${errors.slice(0, 3).join(' | ')}`);
    if (trace) {
      const parsed = trace.toString();
      writeFileSync(join(dir, 'trace.json'), parsed);
      // The trace has its own clock: line the two up on the page's navigation start.
      const start = JSON.parse(parsed).traceEvents.filter((e) => e.name === 'navigationStart' && e.args?.data?.documentLoaderURL?.startsWith(base)).at(-1);
      if (start) for (const s of longest.slice(0, 3)) lines.push(`    stop of ${Math.round(s.ms)} ms at ${at(s.from)}`, ...blame(parsed, start.ts + (s.from - story.origin) * 1000, start.ts + (s.to - story.origin) * 1000));
    }
    writeFileSync(join(dir, 'report.txt'), lines.join('\n') + '\n');
    console.log(lines.join('\n'));
    return { name, backend, longest: longest[0].ms, errors };
  } finally { await browser.close(); }
}

const server = /^https?:/.test(source) ? null : await serve(source);
const base = server ? `http://127.0.0.1:${server.address().port}/` : source;
let failed = false;
try {
  for (const name of cases) for (const backend of backends) {
    const { longest, errors } = await look(base, name, backend);
    if (longest > most || errors.length) failed = true;
  }
} finally { server?.close(); }
process.exitCode = failed ? 1 : 0;
