// What a land specimen costs, against another build, in the same minute.
//
//   node tools/land-cost.mjs <build>:<seed>[,<seed>...] ... [--tier=high] [--webgl] [--rounds=2]
//
// Each build is a dist folder. Frames run uncapped at a forced tier and full scale; the views take turns, so
// whatever else the machine is doing weighs on all alike. Prints the mean frame interval of each,
// best round (the mean: WebGL2 queues frames in bursts, so its median says nothing).
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const tier = opt('tier', 'high'), webgl = args.includes('--webgl'), rounds = Number(opt('rounds', 2));
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const found = [chromium.executablePath(), ...(existsSync(cache) ? readdirSync(cache) : []).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
  .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))].find((p) => existsSync(p));
const servers = [], views = [];
const browser = await chromium.launch({ executablePath: found, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
try {
  for (const a of args.filter((a) => !a.startsWith('--'))) {
    const cut = a.lastIndexOf(':'), dir = a.slice(0, cut);
    const server = await preview({ build: { outDir: resolve(dir) }, preview: { port: 4300 + servers.length, host: '127.0.0.1' }, logLevel: 'error' });
    servers.push(server);
    for (const seed of a.slice(cut + 1).split(',')) views.push({ name: `${dir.split('/').pop()} ${seed}`, url: `${server.resolvedUrls.local[0]}?tier=${tier}${webgl ? '&webgl' : ''}#${seed}`, ms: [] });
  }
  for (let r = 0; r < rounds; r++) for (const v of views) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
    await page.goto(v.url);
    await page.waitForSelector('#genesis', { state: 'detached', timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(700);
    v.ms.push(await page.evaluate(() => new Promise((done) => {
      const gaps = []; let last = 0; const start = performance.now();
      const tick = (now) => { if (last) gaps.push(now - last); last = now; if (now - start < 1500) requestAnimationFrame(tick); else done(gaps.reduce((a, b) => a + b, 0) / gaps.length); };
      requestAnimationFrame(tick);
    })));
    await page.close();
  }
  for (const v of views) console.log(v.name.padEnd(20), Math.min(...v.ms).toFixed(2), 'ms  ', v.ms.map((m) => m.toFixed(1)).join(' '));
} finally {
  await browser.close();
  for (const s of servers) await s.close();
}
process.exit(0);
