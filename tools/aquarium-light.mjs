// Photograph every tank at the same instant and from the same places, to compare light.
//   node tools/aquarium-light.mjs <url> <folder> [--webgl] [--phone] [--only ryuboku,reef] [--views whole,close,fish,side]
//   Views also include pov, behind, above, below. --with 'bg=black&light=1' adds options to every address.
// The clock advances in fixed steps and stops, so two runs of the same build match.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (n) => args.includes('--' + n);
const list = (n, all) => (flag(n) ? args[args.indexOf('--' + n) + 1].split(',') : all);
const [url, folder] = args;
assert(url && folder, 'Expected a URL and a folder');
const tanks = {
  iwagumi: { scape: 'iwagumi', at: [-2.4, -0.9, 0.2, 2.6] },
  ryuboku: { scape: 'ryuboku', at: [-2.2, -0.7, 0.2, 2.6] },
  sanzon: { scape: 'sanzon', at: [2.1, -0.9, 0, 2.6] },
  corallium: { scape: 'reef', at: [-2.7, -1.2, 0.4, 2.6] },
  selene: { scape: 'iwagumi', alien: true, at: [-2.4, -0.9, 0.2, 2.6] },
  nemea: { scape: 'ryuboku', alien: true, at: [-2.2, -0.7, 0.2, 2.6] },
  thalassa: { scape: 'reef', alien: true, at: [-2.3, 0.1, -0.9, 2.9] },
  galene: { scape: 'galene', alien: true, at: [-2.2, 0.3, 0.3, 3.6] },
  vespera: { scape: 'sanzon', alien: true, at: [2.1, -0.9, 0, 2.6] },
};
function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    .find((p) => existsSync(p));
}
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  headless: true, executablePath: chromiumPath(),
  args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const angles = { behind: [2.7, 0.14], above: [0.5, 0.95], below: [-0.4, -0.5] };
let failures = 0;
try {
  const phone = flag('phone');
  const context = await browser.newContext({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    deviceScaleFactor: phone ? 2 : 1, reducedMotion: 'reduce',
  });
  await context.addInitScript(() => {
    let held;
    Object.defineProperty(window, '__ignota', {
      configurable: true,
      get: () => held,
      set(value) {
        held = value;
        window.__steps = 240;
        value.pacer.tick = () => (window.__steps-- > 0 ? 1 / 60 : 0);
      },
    });
  });
  const shots = list('only', Object.keys(tanks)).flatMap((name) => (assert(tanks[name], 'Unknown tank ' + name), list('views', ['whole', 'close', 'fish']).map((view) => [name, view])));
  // The clock is stepped, not timed: pages that share the GPU still show the same instant.
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let next = shots.shift(); next; next = shots.shift()) {
      const [name, view] = next;
      const tank = tanks[name];
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      const query = new URLSearchParams({ aquarium: '', scape: tank.scape, tier: flag('tier') ? list('tier')[0] : 'high' });
      if (tank.alien) query.set('alien', '');
      if (flag('with')) for (const [k, v] of new URLSearchParams(list('with').join(','))) query.set(k, v);
      if (flag('webgl')) query.set('webgl', '');
      if (view === 'fish') query.set('follow', '1');
      if (view === 'side') query.set('view', 'orbit');
      if (view === 'pov') query.set('pov', ''), query.set('follow', '1');
      await page.goto(new URL('?' + query, url).href, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__ignota?.view, null, { timeout: 30000 });
      if (!flag('controls'))
        await page.addStyleTag({ content: '#places,#tank-name,#dock,#waterline,#animal,#debug,#extras,.version{display:none!important}' });
      if (view === 'close') await page.evaluate((at) => window.__ignota.view.examine(...at), tank.at);
      if (angles[view]) await page.evaluate((angle) => window.__ignota.view.examine(0, 0, 0, 11, { angle }), angles[view]);
      await page.waitForFunction(() => window.__steps < -20, null, { timeout: 40000 });
      await page.waitForTimeout(900);
      const backend = await page.evaluate(() => window.__ignota.backend());
      assert.equal(backend, flag('webgl') ? 'webgl2' : 'webgpu');
      await page.screenshot({ path: join(folder, `${name}-${view}.png`) });
      failures += errors.length;
      console.log(name, view, backend, errors.length ? errors.slice(0, 2).join(' | ').slice(0, 1200) : 'ok');
      await page.close();
    }
  }));
} finally {
  await browser.close();
}
if (failures) process.exitCode = 1;
