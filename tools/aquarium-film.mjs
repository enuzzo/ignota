// Film a tank on a virtual clock: every frame advances the page by exactly
// 1/fps, however long it takes to draw, so two builds can be compared frame
// by frame. Needs ffmpeg and a served build.
//
//   node tools/aquarium-film.mjs <base url> <out.mp4> [--query "scape=reef"]
//     [--seconds 12] [--skip 6] [--fps 30] [--size 1280x720] [--zoom 4] [--strip 8]
//     [--feed 1,15] [--at x,z] [--look x,y,z,zoom]
//
// --zoom magnifies the followed fish (use follow=N in the query).
// --feed drops a pinch of food at these seconds, over --at if given.
// --look points the camera at a place in the tank.
// --strip N also writes N consecutive frames side by side, cropped on centre.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const [base, out, ...rest] = process.argv.slice(2);
const option = (name, fallback) => (rest.includes(`--${name}`) ? rest[rest.indexOf(`--${name}`) + 1] : fallback);
const seconds = Number(option('seconds', 12)), skip = Number(option('skip', 6));
const fps = Number(option('fps', 30)), zoom = Number(option('zoom', 0)), strip = Number(option('strip', 0));
const [width, height] = option('size', '1280x720').split('x').map(Number);

// Playwright's own Chromium, or the newest one in its cache (as in bench.mjs).
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = [chromium.executablePath(), ...(existsSync(cache) ? readdirSync(cache) : [])
  .filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
  .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))].find((p) => existsSync(p));
const browser = await chromium.launch({
  executablePath, headless: true,
  args: ['--headless=new', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--use-mock-keychain'],
});
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), real = performance.now.bind(performance);
    let queue = [], clock = 0;
    window.requestAnimationFrame = (f) => (clock ? queue.push(f) : raf(f));
    performance.now = () => clock || real();
    window.__hold = () => (clock = real());
    window.__step = (ms) => new Promise((done) => raf(() => {
      clock += ms;
      const now = queue;
      queue = [];
      for (const f of now) f(clock);
      raf(() => done());
    }));
  });
  await page.goto(`${base}?aquarium&tier=high&${option('query', '')}`);
  await page.waitForFunction(() => window.__ignota?.view, null, { timeout: 60000 });
  await page.addStyleTag({ content: 'body > *:not(#stage), #stage > *:not(canvas) { visibility: hidden !important }' });
  await page.evaluate(() => window.__hold());
  const feeds = option('feed', '').split(',').filter(Boolean).map(Number), spot = option('at', '').split(',').filter(Boolean).map(Number);
  const look = option('look', '').split(',').filter(Boolean).map(Number);
  if (look.length) await page.evaluate((l) => window.__ignota.view.examine(...l), look);
  if (zoom) await page.evaluate((z) => window.__ignota.view.magnify(z), zoom);
  const quick = 1000 / 60;
  // Let the school settle without drawing, then draw a few frames.
  await page.evaluate(async ([n, ms]) => {
    const { school } = window.__ignota, count = school?.fish.filter((f) => f.group.visible).length;
    if (school) for (let i = 0; i < n; i++) school.update(ms / 1000, count, 'high', 1);
    for (let i = 0; i < 20; i++) await window.__step(ms);
  }, [skip * 60, quick]);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-crf', '19', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < seconds * fps; i++) {
    if (feeds.some((s) => Math.round(s * fps) === i)) await page.evaluate((p) => window.__ignota.feed(...p), spot);
    await page.evaluate(async ([n, ms]) => { for (let i = 0; i < n; i++) await window.__step(ms); }, [Math.round(60 / fps), quick]);
    const shot = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(shot)) await once(ff.stdin, 'drain');
  }
  ff.stdin.end();
  await once(ff, 'close');
  if (strip) {
    const w = Math.round(width * 0.5);
    const cut = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', out, '-frames:v', '1', '-vf',
      `crop=${w}:${Math.round(height * 0.6)},scale=480:-1,tile=4x${Math.ceil(strip / 4)}`, out.replace(/\.mp4$/, '.png')], { stdio: 'inherit' });
    await once(cut, 'close');
  }
  console.log(out, errors.length ? errors.slice(0, 3) : 'no errors');
} finally {
  await browser.close();
}
