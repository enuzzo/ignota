// Photographs any fish of the tanks near, turned or at a moment of its breath, alone in water:
//   npm run dev, then  node tools/fish-look.mjs <url> <folder> <shot,...> [--webgl] [--size 960x640] [--night sanzon] [--tag -after]
// A shot is <id>[/key=value...]: yaw pitch roll look tilt (radians), span u y (body lengths), time, level, flip, name.
//   angel/span=.3/yaw=.4   the head of an angelfish, turned
// Crossed fish: #<seed>x<seed>, shoal-0 to 5 (large), school-0 to 2 (small).
// Takes the GPU lock for its whole run, so batch the shots.
import { existsSync, mkdirSync, readdirSync, rmdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2), flag = (n) => args.includes('--' + n), value = (n, d) => (flag(n) ? args[args.indexOf('--' + n) + 1] : d);
const url = new URL(args[0]), folder = args[1], [width, height] = value('size', '960x640').split('x').map(Number);
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Expected local Vite dev server');
mkdirSync(folder, { recursive: true });
const shots = args[2].split(',').map((text) => {
  const [id, ...rest] = text.split('/'), shot = { id };
  for (const pair of rest) {
    const [key, v] = pair.split('=');
    shot[key] = /[a-z;]/i.test(v) ? v : Number(v);
  }
  for (const key of ['traits', 'fins']) if (typeof shot[key] === 'string') shot[key] = shot[key].split(';').map(Number);
  shot.name ??= text.replaceAll('/', '_');
  return shot;
});
function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find((p) => existsSync(p));
}
const lock = '/tmp/ignota-bench.lock';
let held = false;
const free = () => { if (held) { held = false; rmdirSync(lock); } };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGALRM']) process.on(s, () => { free(); process.exit(1); });
for (;;) { try { mkdirSync(lock); held = true; break; } catch { await new Promise((r) => setTimeout(r, 30)); } }
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: chromiumPath(),
    args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width, height } });
  let failure;
  page.on('pageerror', (e) => { failure = e; });
  page.on('console', (m) => { if (m.type() === 'error') failure = Error(m.text()); });
  await page.route('**/portrait.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await page.goto(new URL('portrait.html', url).href);
  await page.evaluate(async (o) => { window.pose = await (await import('/tools/fish-studio.js')).studio(o); },
    { width, height, webgl: flag('webgl'), night: value('night') });
  for (const shot of shots) {
    await page.evaluate((s) => window.pose(s), shot);
    if (failure) throw failure;
    const file = join(folder, shot.name + value('tag', '') + '.png');
    await page.screenshot({ path: file });
    console.log(file);
  }
} finally {
  await browser?.close();
  free();
}
