// Photograph sketches, or the tanks of a published site, all from the same camera.
//   node tools/scape-look.mjs local <folder> <id,id,...> [--webgl] [--phone] [--close x,y,z,span] [--light 0]
//   --hours adds evening and night, <id>-eve and <id>-night, from the same page.
//   <id>@<label>/x/y/z/span photographs one place of a tank from near.
//   node tools/scape-look.mjs https://enuzzo.github.io/ignota/ <folder> iwagumi,iwagumi:a --live
// 'local' serves this checkout itself and closes it at the end. Waits for the GPU lock, takes it, gives it back.
import { existsSync, mkdirSync, readdirSync, rmdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2), flag = (n) => args.includes('--' + n), value = (n, d) => (flag(n) ? args[args.indexOf('--' + n) + 1] : d);
const [site, folder, list] = args, live = flag('live');
const jobs = list.split(',');
mkdirSync(folder, { recursive: true });
let server, base = site;
if (site === 'local') {
  const { createServer } = await import('vite');
  server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 5190, hmr: false, watch: null } });
  await server.listen();
  base = server.resolvedUrls.local[0];
}
const lock = '/tmp/ignota-bench.lock';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let held = false;
const release = () => { if (held) { held = false; try { rmdirSync(lock); } catch {} } };
for (const s of ['SIGINT', 'SIGTERM', 'SIGALRM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });
for (let i = 0; i < 90000 && !held; i++) { try { mkdirSync(lock); held = true; } catch { await wait(20); } }
if (!held) { console.log('busy'); await server?.close(); process.exit(9); }
const start = Date.now();
const own = chromium.executablePath(), cache = join(homedir(), 'Library/Caches/ms-playwright');
const path = existsSync(own) ? own : readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse().map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find((p) => existsSync(p));
let browser, failed = 0;
try {
  browser = await chromium.launch({ headless: true, executablePath: path, args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: flag('phone') ? { width: 390, height: 844 } : { width: 1280, height: 640 }, deviceScaleFactor: Number(value('dpr', 1)), reducedMotion: 'reduce' });
  await Promise.all(Array.from({ length: Number(value('pages', 2)) }, async () => {
    for (let id = jobs.shift(); id; id = jobs.shift()) {
      const page = await context.newPage(), errors = [], t = Date.now(), [name, station] = id.split('@'), [shot, ...spot] = station?.split('/') ?? [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()));
      page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && errors.push(m.text() + ' ' + m.location().url));
      try {
        if (live) {
          const [scape, alien] = id.split(':');
          await page.goto(`${base}?aquarium&scape=${scape}${alien ? '&alien' : ''}&tier=high${flag('webgl') ? '&webgl' : ''}`);
          await page.waitForFunction(() => window.__ignota?.view, null, { timeout: 60000 });
          await page.addStyleTag({ content: '.chrome,#debug,.version{display:none!important}' });
          await wait(Number(value('settle', 5000)));
        } else {
          const close = spot.length ? spot.join(',') : value('close');
          await page.goto(`${base}sketch.html?id=${name}&steps=${close ? 1e9 : value('steps', 260)}${flag('webgl') ? '&webgl' : ''}&light=${value('light', 0)}&distance=${value('distance', 42)}${value('query', '')}`);
          await page.waitForFunction(() => window.__sketch, null, { timeout: 60000 });
          if (close) { await page.evaluate((c) => window.__sketch.view.examine(...c), close.split(',').map(Number)); await wait(5000); }
          else await page.waitForFunction(() => window.__sketch.steps < -4, null, { timeout: 40000 });
          await wait(250);
        }
        await page.screenshot({ path: join(folder, name.replace(':', '-') + (shot ? '-' + shot : '') + value('tag', '') + '.png') });
        // The other two hours, without building the tank again.
        if (flag('hours')) for (const [hour, tag] of [[1, '-eve'], [2, '-night']]) {
          await page.evaluate((h) => { window.__sketch.illuminate(h); window.__sketch.steps = 69; }, hour);
          await page.waitForFunction(() => window.__sketch.steps < -4, null, { timeout: 40000 });
          await wait(250);
          await page.screenshot({ path: join(folder, name + tag + '.png') });
        }
        console.log(id, ((Date.now() - t) / 1000).toFixed(1) + 's', live ? '' : await page.evaluate(() => `${window.__sketch.backend()} built ${window.__sketch.built.toFixed(0)}ms`), errors.length ? errors.slice(0, 2).join(' | ').slice(0, 900) : 'ok');
      } catch (e) { errors.push(e); console.log(id, 'FAILED', String(e).slice(0, 300), errors.slice(0, 2).join(' | ').slice(0, 900)); }
      failed += errors.length;
      await page.close();
    }
  }));
} finally {
  await browser?.close();
  release();
  await server?.close();
  console.log('GPU held', ((Date.now() - start) / 1000).toFixed(0) + 's');
}
process.exitCode = failed ? 1 : 0;
