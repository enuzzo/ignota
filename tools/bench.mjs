// Frame-time bench: headless Chrome (real GPU), every quality tier on both backends.
//
//   npm run bench                 all tiers, WebGPU and WebGL2, 1280x800 at pixel ratio 1.5
//   npm run bench -- --seed 77    another species
//   npm run bench -- --phone      also a 390x844 portrait frame at pixel ratio 3
//   npm run bench -- --auto       unforced 1440x900 Retina run, paced only
//
// For each case it reports the frame rate the page holds on its own (display-paced, the pacer
// free to lower the resolution) and, from a second run with the display's pacing off, the
// true cost of a frame. Stills go to bench-out/. Needs `npx playwright-core install chromium`.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const seed = value('seed', '4821');
const port = Number(value('port', 4179));
const out = 'bench-out';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const auto = flag('auto');
const frames = [auto ? { name: 'retina', width: 1440, height: 900, ratio: 2 }
  : { name: 'laptop', width: 1280, height: 800, ratio: 1.5 }];
if (flag('phone')) frames.push({ name: 'phone', width: 390, height: 844, ratio: 3 });

async function serve() {
  const build = spawn('npx', ['vite', 'build'], { stdio: 'inherit' });
  await new Promise((resolve, reject) => build.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('build failed')))));
  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`http://localhost:${port}/`)).ok) return server; } catch { /* not up yet */ }
    await sleep(200);
  }
  server.kill();
  throw new Error('preview server did not start');
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const percentile = (list, p) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))];

/** Playwright's own Chromium, or the newest one already in its cache (macOS) if versions differ. */
function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  const found = (existsSync(cache) ? readdirSync(cache) : []).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    .find((path) => existsSync(path));
  if (!found) throw new Error('No Chromium found: run `npx playwright-core install chromium`.');
  return found;
}

mkdirSync(out, { recursive: true });
const executablePath = chromiumPath();
const server = await serve();
// The full Chromium in new headless mode: it draws on the real GPU (the headless shell does not).
const GPU_FLAGS = ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new'];
// Second run with the display's pacing switched off: frames are drawn as fast as CPU and GPU
// allow, which gives the true cost of a frame (a GPU "work done" callback returns early).
const UNCAPPED = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];

/** Gaps between the frames the page draws by itself over `ms` milliseconds. */
const watch = (page, ms) => page.evaluate((span) => new Promise((resolve) => {
  const gaps = [];
  let last = 0;
  const start = performance.now();
  const tick = (now) => {
    if (last) gaps.push(now - last);
    last = now;
    if (now - start < span) requestAnimationFrame(tick);
    else resolve(gaps);
  };
  requestAnimationFrame(tick);
}), ms);

const rows = new Map();
try {
  for (const uncapped of auto ? [false] : [false, true]) {
    const browser = await chromium.launch({ executablePath, headless: true, args: uncapped ? [...GPU_FLAGS, ...UNCAPPED] : GPU_FLAGS });
    try {
      for (const frame of frames) {
        for (const backend of ['webgpu', 'webgl2']) {
          for (const tier of auto ? ['auto'] : ['high', 'medium', 'low']) {
            const id = `${frame.name}-${backend}-${tier}`;
            const context = await browser.newContext({ viewport: { width: frame.width, height: frame.height }, deviceScaleFactor: frame.ratio });
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', (e) => errors.push(String(e)));
            page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
            const params = new URLSearchParams();
            if (!auto) params.set('tier', tier);
            if (backend === 'webgl2') params.set('webgl', '');
            await page.goto(`http://localhost:${port}/?${params}#${seed}`);
            await page.waitForFunction(() => window.__ignota !== undefined, null, { timeout: 20000 });
            await sleep(auto ? 4500 : 2500);
            const gaps = await watch(page, auto ? 10000 : 5000);
            const state = await page.evaluate(() => ({ ...window.__ignota.pacer.state, backend: window.__ignota.backend(), size: window.__ignota.size() }));
            if (state.backend !== backend) throw new Error(`Requested ${backend}, got ${state.backend}`);
            const row = rows.get(id) ?? { frame: frame.name, backend: state.backend, tier: state.tier, pixels: state.size };
            if (uncapped) {
              row.frameMs = Math.round(median(gaps) * 100) / 100;
              row.p95Ms = Math.round(percentile(gaps, 0.95) * 100) / 100;
              row.maxFps = Math.round(1000 / median(gaps));
            } else {
              row.fps = Math.round(10000 / median(gaps)) / 10;
              row.meanFps = Math.round(10000 * gaps.length / gaps.reduce((a, b) => a + b, 0)) / 10;
              row.latePct = Math.round(1000 * gaps.filter(gap => gap > 1.45 * 1000 / 60).length / gaps.length) / 10;
              row.worstMs = Math.round(percentile(gaps, 0.99) * 10) / 10;
              row.scale = state.scale;
              await page.screenshot({ path: `${out}/${id}.png` });
            }
            row.errors = (row.errors ?? 0) + errors.length;
            rows.set(id, row);
            if (errors.length) console.error(`[${id}]`, errors.slice(0, 3).join('\n'));
            await context.close();
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.kill();
}
const table = [...rows.values()];
console.table(table);
writeFileSync(`${out}/bench.json`, JSON.stringify({ seed, date: new Date().toISOString(), rows: table }, null, 2));
