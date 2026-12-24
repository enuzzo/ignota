// Proves that two builds take the same picture, pixel by pixel.
//
//   node tools/same.mjs dist ../before/dist                      the first one is judged against the second
//   node tools/same.mjs dist ../before/dist --seeds 21,69        these, one after the other in the same page
//   node tools/same.mjs dist ../before/dist --fresh              each in a page of its own
//   node tools/same.mjs dist dist                                what two runs of one build differ by: the floor
//   node tools/same.mjs dist ../before/dist --out DIR            keeps the pairs that differ
//   node tools/same.mjs dist ../before/dist --query bench        with something more in the address
//
// Time belongs to the tool: the page's clock moves a sixtieth of a second for each frame, only while it is asked to,
// so a slow shader or a busy Mac changes nothing. A picture is taken --frames frames after its creature is first seen.
// Take /tmp/ignota-bench.lock before running it.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const builds = args.slice(0, 2);
if (builds.length < 2 || builds.some((b) => b.startsWith('--'))) { console.error('usage: node tools/same.mjs <dist> <other dist>'); process.exit(1); }
const backends = value('backends', 'webgpu,webgl2').split(',');
const seeds = value('seeds', '4821,1000190,69,1000139,2020000011,1000005205,21,1000088').split(',');
const frames = Number(value('frames', 40)), out = value('out'), extra = value('query');
const [width, height] = value('size', '1000x640').split('x').map(Number);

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

/** In the page, before anything else: takes the clock and the dice, and counts what reaches the canvas. */
function still() {
  const t = (window.__time = { now: 1000, left: 0, rest: 0, held: false, canvas: 0 });
  performance.now = () => t.now;
  // Names (uuid) must differ from each other and not matter: every draw is the same but for its last bits.
  let n = 0;
  Math.random = () => 0.37 + (n = (n + 1) % 2 ** 20) * 2 ** -32 * 1.0001;
  const real = window.requestAnimationFrame.bind(window);
  let waiting = [], id = 0;
  const round = () => {
    real(round);
    if (t.held) return;
    // Then a while with the clock still: what arrived late, a photograph or a focus, finds its place.
    if (t.left) { t.now += 1000 / 60; if (!--t.left) t.rest = 30; } else if (t.rest && !--t.rest) t.held = true;
    const now = waiting;
    waiting = [];
    for (const [, call] of now) call(t.now);
  };
  real(round);
  window.requestAnimationFrame = (call) => { waiting.push([++id, call]); return id; };
  window.cancelAnimationFrame = (gone) => { waiting = waiting.filter(([i]) => i !== gone); };
  const wrap = (proto, name, by) => { const old = proto?.[name]; if (old) proto[name] = by(old); };
  wrap(globalThis.GPUCanvasContext?.prototype, 'getCurrentTexture', (old) => function () { t.canvas++; return old.call(this); });
  const G = globalThis.WebGL2RenderingContext?.prototype, onto = new WeakMap();
  wrap(G, 'bindFramebuffer', (old) => function (at, f) { if (at !== 0x8ca8) onto.set(this, f); return old.call(this, at, f); });
  for (const name of ['drawArrays', 'drawElements']) wrap(G, name, (old) => function (...a) { if (!onto.get(this)) t.canvas++; return old.apply(this, a); });
}

const FLAGS = ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain', '--disable-features=MacAppCodeSignClone'];
async function album(base, backend) {
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: FLAGS }), shots = new Map(), errors = new Set();
  try {
    let page;
    const open = async (seed) => {
      await page?.close();
      page = await browser.newPage({ viewport: { width, height } });
      page.on('console', (m) => { if (m.type() === 'error') errors.add(m.text().slice(0, 200)); });
      page.on('pageerror', (e) => errors.add(String(e).slice(0, 200)));
      await page.addInitScript(still);
      await page.goto(`${base}?tier=high${backend === 'webgl2' ? '&webgl' : ''}${extra ? '&' + extra : ''}#${seed}`, { waitUntil: 'commit' });
      await page.waitForFunction(() => window.__ignota && window.__time.canvas > 0, null, { timeout: 90000, polling: 50 });
      await page.addStyleTag({ content: 'body *{visibility:hidden!important}canvas#stage,#stage canvas{visibility:visible!important;opacity:1!important;transition:none!important}' });
    };
    for (const [i, seed] of seeds.entries()) {
      if (!i || args.includes('--fresh')) await open(seed);
      else await page.evaluate(async (seed) => {
        // The one before may stay on the screen for a while: the picture counts from the first frame of the new one.
        const t = window.__time, who = () => JSON.stringify(window.__ignota.genome()), old = who();
        let drawn = Infinity;
        addEventListener('hashchange', () => { t.held = false; }, { once: true });
        location.hash = '#' + seed;
        while (t.canvas <= drawn) {
          if (drawn === Infinity && who() !== old) drawn = t.canvas;
          await new Promise((go) => setTimeout(go, 5));
        }
      }, seed);
      // The letters come late on a busy Mac, and the room they take decides where the creature stands.
      await page.waitForLoadState('networkidle');
      await page.evaluate(async (frames) => {
        await document.fonts.ready;
        for (let n = 0; n < 6; n++) await new Promise(requestAnimationFrame);
        window.__time.left = frames;
      }, frames);
      await page.waitForFunction(() => window.__time.held, null, { timeout: 60000, polling: 20 });
      await page.waitForTimeout(150);
      shots.set(seed, await page.screenshot({ type: 'png' }));
    }
  } finally { await browser.close(); }
  return { shots, errors };
}

/** Counts the pixels that differ, in a page, which has the decoder. */
async function compare(pairs) {
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--headless=new', '--use-mock-keychain', '--disable-features=MacAppCodeSignClone'] });
  try {
    const page = await browser.newPage();
    return await Promise.all(pairs.map(([a, b]) => page.evaluate(async (two) => {
      const [p, q] = await Promise.all(two.map(async (data) => {
        const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
        const c = new OffscreenCanvas(image.width, image.height).getContext('2d');
        c.drawImage(image, 0, 0);
        return c.getImageData(0, 0, image.width, image.height).data;
      }));
      let differ = 0, seen = 0, most = 0, light = 0;
      for (let i = 0; i < p.length; i += 4) {
        const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]));
        if (d) differ++;
        if (d > 2) seen++;
        most = Math.max(most, d);
        light += p[i] + p[i + 1] + p[i + 2];
      }
      const all = p.length / 4;
      return { differ: differ / all, seen: seen / all, most, light: light / all / 3 };
    }, [a.toString('base64'), b.toString('base64')])));
  } finally { await browser.close(); }
}

const servers = await Promise.all(builds.map(serve));
try {
  for (const backend of backends) {
    const albums = [];
    for (const s of servers) albums.push(await album(`http://127.0.0.1:${s.address().port}/`, backend));
    const facts = await compare(seeds.map((s) => albums.map((a) => a.shots.get(s))));
    for (const [i, s] of seeds.entries()) {
      const { differ, seen, most, light } = facts[i];
      console.log(`${backend} ${s.padEnd(11)} ${(differ * 100).toFixed(3).padStart(7)}% of pixels differ, ${(seen * 100).toFixed(3).padStart(7)}% by more than 2 of 255, at most ${String(most).padStart(3)}, mean light ${light.toFixed(1)}`);
      if (out && differ) { mkdirSync(out, { recursive: true }); albums.forEach((a, k) => writeFileSync(join(out, `${backend}-${s}-${k ? 'other' : 'this'}.png`), a.shots.get(s))); }
    }
    for (const [k, a] of albums.entries()) for (const e of a.errors) { console.log(`   ${builds[k]}: ${e}`); process.exitCode = 1; }
  }
} finally { for (const s of servers) s.close(); }
