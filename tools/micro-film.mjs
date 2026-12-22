// Films and stills of the microscope, in real time, from the dev server.
//
//   node tools/micro-film.mjs --out DIR --seeds 2100009706,2120004821 [--clip 8] [--strip 6 --gap 2] [--webgl]
//       [--size 960x600] [--zoom 3] [--wait 1.5] [--sheet name --cols 4] [--from 0]
//
// --clip N   records N seconds of the canvas as the browser draws it (mp4)
// --strip N  takes N stills, --gap seconds apart, joined side by side
// --sheet F  one still for each seed, joined in one picture
// Without any of them it saves one still for each seed.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const flag = (name) => args.includes(`--${name}`);
const out = value('out', 'bench-out/micro');
const seeds = value('seeds', '2100009706').split(',');
const clip = Number(value('clip', 0)), strip = Number(value('strip', 0)), gap = Number(value('gap', 2));
const [width, height] = value('size', '960x600').split('x').map(Number);
const zoom = Number(value('zoom', 1)), wait = Number(value('wait', 1.5));
const sheet = value('sheet', ''), cols = Number(value('cols', 4));
const port = Number(value('port', 5190 + Math.floor(Math.random() * 9)));
mkdirSync(out, { recursive: true });

const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = existsSync(chromium.executablePath()) ? chromium.executablePath()
  : readdirSync(cache).filter(n => /^chromium-\d+$/.test(n)).sort().reverse()
    .map(n => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find(existsSync);
const server = spawn('node', ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
const url = `http://localhost:${port}/`;
const ffmpeg = (list) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...list]); if (r.status) throw new Error(String(r.stderr)); };
const join2 = (files, columns, target) => {
  const rows = Math.ceil(files.length / columns);
  const inputs = files.flatMap(f => ['-i', f]);
  ffmpeg([...inputs, '-filter_complex', `${files.map((_, i) => `[${i}:v]scale=${Math.min(width, 900)}:-2[s${i}]`).join(';')};${files.map((_, i) => `[s${i}]`).join('')}concat=n=${files.length}:v=1,tile=${columns}x${rows}`,
    '-frames:v', '1', '-q:v', '3', target]);
  files.forEach(f => rmSync(f));
};
let browser, failed = 0;
try {
  for (let i = 0; i < 200; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 200)); }
  browser = await chromium.launch({ headless: true, executablePath,
    args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain'] });
  const queue = [...seeds.entries()], stills = [];
  // Films run alone so that nothing else slows them down.
  await Promise.all(Array.from({ length: clip ? 1 : 4 }, async () => {
    const page = await browser.newPage({ viewport: { width, height } });
    let errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
    while (queue.length) {
      const [index, seed] = queue.shift();
      errors = [];
      await page.goto('about:blank');
      await page.goto(`${url}?${flag('webgl') ? 'webgl&' : ''}tier=high#${seed}`, { waitUntil: 'commit' });
      await page.waitForFunction(() => window.__ignota !== undefined, null, { timeout: 30000 }).catch(() => errors.push('not started'));
      await page.waitForSelector('#genesis', { state: 'detached', timeout: 20000 }).catch(() => {});
      if (!flag('ui')) await page.addStyleTag({ content: 'body > *:not(#stage) { visibility: hidden !important }' });
      if (zoom !== 1) await page.evaluate(z => window.__ignota.zoomTo(1 / z), zoom);
      await page.waitForTimeout(wait * 1000);
      const plan = await page.evaluate(() => window.__ignota.plan()).catch(() => '?');
      const name = join(out, `${plan}-${seed}`);
      if (clip) {
        const data = await page.evaluate(seconds => new Promise(done => {
          const stream = document.querySelector('#stage canvas').captureStream(60);
          const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 16e6 });
          const parts = [];
          recorder.ondataavailable = e => parts.push(e.data);
          recorder.onstop = () => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.readAsDataURL(new Blob(parts)); };
          recorder.start();
          setTimeout(() => recorder.stop(), seconds * 1000);
        }), clip);
        writeFileSync(name + '.webm', Buffer.from(data, 'base64'));
        ffmpeg(['-i', name + '.webm', '-r', '60', '-an', '-c:v', 'libx264', '-crf', '21', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', name + '.mp4']);
        rmSync(name + '.webm');
      } else if (strip) {
        const files = [];
        for (let k = 0; k < strip; k++) {
          files.push(`${name}-${k}.png`);
          await page.screenshot({ path: files[k] });
          if (k < strip - 1) await page.waitForTimeout(gap * 1000);
        }
        join2(files, cols, name + '.jpg');
      } else {
        stills[index] = name + '.png';
        await page.screenshot({ path: name + '.png' });
      }
      if (errors.length) { failed++; console.log(plan, seed, [...new Set(errors)].slice(0, 4).map(e => e.slice(0, 900))); }
    }
  }));
  if (sheet && stills.length) join2(stills, cols, join(out, sheet + '.jpg'));
} finally {
  await browser?.close();
  server.kill();
}
if (failed) process.exitCode = 1;
