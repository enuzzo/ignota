// Real-time clips and film strips of single specimens, on a clock the tool drives.
//
//   node tools/creature-film.mjs <out dir> <seed[,seed...]> [--seconds 14] [--fps 30] [--tap 9]
//        [--webgl] [--size 960x600] [--strip 8] [--root <checkout>] [--server <url>] [--stills]
//        [--jobs 3]   pages filmed at once, from one dev server (vite allows one per checkout)
//
// Every frame advances the page by exactly 1/fps and Math.random is seeded, so two builds filmed
// with the same arguments stay in step frame by frame and can be played side by side. Writes
// <seed>.mp4 and <seed>-strip.jpg. --stills keeps only the strip. Console errors are printed.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const value = (n, d) => (flag(n) ? args[args.indexOf(`--${n}`) + 1] : d);
const [out, list] = args;
if (!out || !list) throw Error('Usage: creature-film.mjs <out dir> <seed,seed> [options]');
const fps = Number(value('fps', 30)), seconds = Number(value('seconds', 14)), tap = Number(value('tap', -1));
const zoom = Number(value('zoom', 0));
const cells = Number(value('strip', 8));
const [width, height] = value('size', '960x600').split('x').map(Number);
const root = resolve(value('root', '.')), port = Number(value('port', 5300 + Math.floor(Math.random() * 400)));
mkdirSync(out, { recursive: true });

function browserPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find(existsSync);
}

const run = (command, argv) => new Promise((ok, no) => {
  const child = spawn(command, argv, { stdio: ['ignore', 'ignore', 'pipe'] });
  let log = '';
  child.stderr.on('data', (d) => (log += d));
  child.on('exit', (code) => (code === 0 ? ok() : no(Error(`${command}: ${log.slice(-600)}`))));
});

/** A build that is already being served, for versions that cannot start here. */
const given = value('server', '');
const server = given ? undefined : spawn('node', [join(root, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
const browsers = [];
try {
  let base = given;
  for (let i = 0; i < 80 && !base; i++) {
    for (const url of [`http://localhost:${port}/ignota/`, `http://localhost:${port}/`]) {
      const text = await fetch(url).then((r) => (r.ok ? r.text() : ''), () => '');
      if (/(main|entry)\.ts/.test(text)) { base = url; break; }
    }
    if (!base) await new Promise((r) => setTimeout(r, 200));
  }
  if (!base) throw Error('dev server did not start: is another one running in this checkout?');
  // One browser per job: pages behind another one in the same window get no frames.
  const open = async () => {
    const browser = await chromium.launch({
      headless: true, executablePath: browserPath(),
      args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new'],
    });
    browsers.push(browser);
    const context = await browser.newContext({ viewport: { width, height } });
    await context.addInitScript(() => {
      let state = 1234567;
      Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
      const native = window.requestAnimationFrame.bind(window);
      let queue = [], now = 0, manual = false;
      window.requestAnimationFrame = (f) => {
        if (manual) { queue.push(f); return queue.length; }
        return native((t) => { now = t; if (manual) queue.push(f); else f(t); });
      };
      // The page adds `live` within its first frame: hold everything from there.
      addEventListener('DOMContentLoaded', () => {
        const stage = document.getElementById('stage');
        new MutationObserver(() => { if (stage.classList.contains('live')) manual = true; }).observe(stage, { attributes: true });
      });
      const still = document.createElement('canvas');
      window.__film = async (ms, grab) => {
        now += ms;
        const due = queue; queue = [];
        for (const f of due) f(now);
        if (!grab) return '';
        const source = document.querySelector('#stage canvas') ?? document.querySelector('canvas');
        still.width = innerWidth; still.height = innerHeight;
        still.getContext('2d').drawImage(source, 0, 0, innerWidth, innerHeight);
        return still.toDataURL('image/jpeg', 0.93).slice(23);
      };
    });
    return context;
  };
  const film = async (context, seed) => {
    const page = await context.newPage(), dir = mkdtempSync(join(tmpdir(), 'film-'));
    try {
      page.on('pageerror', (e) => console.log(seed, 'error', String(e)));
      page.on('console', (m) => { if (m.type() === 'error' || /THREE|WGSL|shader/i.test(m.text())) console.log(seed, m.type(), m.text().slice(0, 700)); });
      await page.goto(`${base}?tier=high${flag('webgl') ? '&webgl' : ''}${value('query', '') ? '&' + value('query', '') : ''}#${seed}`);
      // Not on the frames of the page: from here on they are held.
      await page.waitForFunction(() => document.getElementById('stage').classList.contains('live'), null, { timeout: 60000, polling: 100 });
      if (zoom) await page.evaluate((z) => window.__ignota.zoomTo(z), zoom);
      // The canvas is still empty in the frame that goes live.
      await page.waitForTimeout(150);
      await page.evaluate(() => window.__film(0, false));
      const count = Math.round(seconds * fps);
      for (let i = 0; i < count; i++) {
        if (i === Math.round(tap * fps)) {
          const [x, y] = value('at', '0.5,0.5').split(',').map(Number);
          await page.evaluate(([px, py]) => {
            const canvas = document.querySelector('#stage canvas') ?? document.querySelector('canvas');
            for (const type of ['pointerdown', 'pointerup']) {
              canvas.dispatchEvent(new PointerEvent(type, { clientX: px * innerWidth, clientY: py * innerHeight, pointerId: 7, isPrimary: true, bubbles: true, button: 0, pointerType: 'mouse' }));
            }
          }, [x, y]);
        }
        const data = await page.evaluate((ms) => window.__film(ms, true), 1000 / fps);
        writeFileSync(join(dir, `${String(i).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64'));
      }
      const input = ['-y', '-framerate', String(fps), '-i', join(dir, '%05d.jpg')];
      if (!flag('stills')) await run('ffmpeg', [...input, '-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, `${seed}.mp4`)]);
      const step = Math.max(1, Math.floor(count / cells)), columns = Math.min(4, cells);
      await run('ffmpeg', [...input, '-vf', `select=not(mod(n\\,${step})),scale=480:-1,tile=${columns}x${Math.ceil(cells / columns)}`, '-frames:v', '1', '-q:v', '3', join(out, `${seed}-strip.jpg`)]);
      console.log(seed, 'done');
    } finally { rmSync(dir, { recursive: true, force: true }); await page.close(); }
  };
  const waiting = list.split(',');
  await Promise.all(Array.from({ length: Math.min(waiting.length, Number(value('jobs', 3))) }, async () => {
    const context = await open();
    while (waiting.length) await film(context, waiting.shift());
  }));
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  server?.kill();
}
