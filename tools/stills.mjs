// Stills of species from a running server, on the real GPU, one JPEG per seed.
//
//   node tools/stills.mjs <base-url> <out-dir> <seed> [<seed> ...] [--wait=9] [--webgl] [--size=1280x800]
//
// Writes <out-dir>/<seed>.jpg after letting each creature settle (birth work, autofocus).
// Playwright launches and closes Chromium itself, with a temporary profile it removes.
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).split('=')[1];
const [base, out, ...seeds] = args.filter((a) => !a.startsWith('--'));
if (!base || !out || seeds.length === 0) {
  console.error('usage: node tools/stills.mjs <base-url> <out-dir> <seed> ...');
  process.exit(1);
}
const wait = Number(opt('wait', 9)) * 1000;
const [width, height] = opt('size', '1280x800').split('x').map(Number);
const query = args.includes('--webgl') ? '?webgl' : '';

/** Playwright's own Chromium, or the newest one already in its cache (macOS), as in bench.mjs. */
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
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  for (const seed of seeds) {
    await page.goto(`${base}/${query}#${seed}`);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: join(out, `${seed}.jpg`), type: 'jpeg', quality: 88 });
    console.log(`${seed}: ${errors.length ? errors.join(' | ') : 'ok'}`);
    errors.length = 0;
  }
} finally {
  await browser.close();
}
