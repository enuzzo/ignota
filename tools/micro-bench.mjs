// Frame times of the microscope, one row for each seed and backend: node tools/micro-bench.mjs SEEDS [--phone]
// Needs a fresh `npm run build`. The display's pacing is off, so the figures are the time a frame costs.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const seeds = process.argv[2].split(','), phone = process.argv.includes('--phone');
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = existsSync(chromium.executablePath()) ? chromium.executablePath()
  : readdirSync(cache).filter(n => /^chromium-\d+$/.test(n)).sort().reverse()
    .map(n => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find(existsSync);
const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', '4187', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch('http://localhost:4187/')).ok) break; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 150)); }
  browser = await chromium.launch({ headless: true, executablePath, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist',
    '--headless=new', '--use-mock-keychain', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
  const rows = [];
  for (const seed of seeds) for (const backend of ['webgpu', 'webgl2']) {
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://localhost:4187/?tier=high${backend === 'webgl2' ? '&webgl' : ''}#${seed}`);
    await page.waitForFunction(() => window.__ignota !== undefined, null, { timeout: 20000 });
    await page.waitForTimeout(1300);
    const gaps = await page.evaluate(() => new Promise(done => {
      const list = []; let last = 0; const start = performance.now();
      const tick = now => { if (last) list.push(now - last); last = now; if (now - start < 1500) requestAnimationFrame(tick); else done(list.sort((a, b) => a - b)); };
      requestAnimationFrame(tick);
    }));
    const at = p => Math.round(gaps[Math.floor(gaps.length * p)] * 100) / 100;
    rows.push({ plan: await page.evaluate(() => window.__ignota.plan()), seed, backend, medianMs: at(.5), p95Ms: at(.95), errors: errors.length });
    if (errors.length) { console.error(errors[0]); process.exitCode = 1; }
    await page.close();
  }
  console.table(rows);
} finally { await browser?.close(); server.kill(); }
