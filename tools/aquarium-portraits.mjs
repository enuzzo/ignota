// Portraits of the animals for the picker: public/aquarium/portraits/<id>.webp, 640 x 400, clear ground.
//   npm run dev, then  node tools/aquarium-portraits.mjs [http://localhost:5173/] [id ...]
// The three tetras of the Ignota tanks are written as alien-<id>.webp. Needs cwebp.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const url = new URL(args[0]?.startsWith('http') ? args.shift() : 'http://localhost:5173/');
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Expected local Vite dev server');
const output = 'public/aquarium/portraits';
mkdirSync(output, { recursive: true });
function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    .find((p) => existsSync(p));
}
const browser = await chromium.launch({
  headless: true, executablePath: chromiumPath(),
  args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage();
  let failure;
  page.on('pageerror', (e) => { failure = e; });
  page.on('console', (m) => { if (m.type() === 'error') failure = Error(m.text()); });
  await page.route('**/portrait.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  for (const night of [false, true]) {
    const prefix = night ? 'alien-' : '';
    await page.goto(new URL('portrait.html', url).href);
    const ids = await page.evaluate(async (night) => {
      const m = await import('/tools/portrait-studio.js');
      window.sit = await m.studio(night);
      return night ? m.nocturnal : m.everyone;
    }, night);
    for (const id of ids) {
      if (args.length && !args.includes(prefix + id)) continue;
      const data = Buffer.from(await page.evaluate((id) => window.sit(id), id), 'base64');
      if (failure) throw failure;
      const file = join(output, prefix + id + '.webp');
      execFileSync('cwebp', ['-quiet', '-q', '63', '-alpha_q', '40', '-m', '6', '-sharp_yuv', '-o', file, '--', '-'], { input: data });
      console.log((prefix + id).padEnd(16), (statSync(file).size / 1024).toFixed(1) + ' KiB');
    }
  }
} finally {
  await browser.close();
}
