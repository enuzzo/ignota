// Before/after stills for a review slider: the same seed with and without a query switch.
//
//   node tools/ab-stills.mjs <base-url> <out-dir> <before-query> <seed> [<seed> ...] [--wait=7] [--size=1600x1000]
//
// Writes <out-dir>/<seed>-prima.jpg (with the query, for example "veli=prima") and
// <out-dir>/<seed>-dopo.jpg (without). Both are taken the same time after load, so the pose
// matches to within a frame. Playwright launches and closes Chromium with its own temporary profile.
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).split('=')[1];
const [base, out, before, ...seeds] = args.filter((a) => !a.startsWith('--'));
if (!base || !out || !before || seeds.length === 0) {
  console.error('usage: node tools/ab-stills.mjs <base-url> <out-dir> <before-query> <seed> ...');
  process.exit(1);
}
const wait = Number(opt('wait', 7)) * 1000;
const [width, height] = opt('size', '1600x1000').split('x').map(Number);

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
const browser = await chromium.launch({
  executablePath: chromiumPath(),
  args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new'],
});
try {
  for (const seed of seeds) {
    for (const [name, query] of [['prima', `?${before}`], ['dopo', '']]) {
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(`${base}/${query}#${seed}`);
      await page.waitForTimeout(wait);
      await page.screenshot({ path: join(out, `${seed}-${name}.jpg`), type: 'jpeg', quality: 88 });
      console.log(`${seed} ${name}: ${errors.length ? errors.join(' | ') : 'ok'}`);
      await page.close();
    }
  }
} finally {
  await browser.close();
}
