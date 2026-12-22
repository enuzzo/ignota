// The camera of the tanks on the way in, from the whole tank to a macro. Photographs the same instant and
// the same subjects at every step, so two builds can be laid side by side, or films one continuous zoom.
//   node tools/aquarium-camera.mjs <url or built folder> <out folder> [--webgl] [--phone]
//     [--only iwagumi,ryuboku,corallium,thalassa] [--subjects school,fish,plant] [--film] [--size 1280x800]
// Writes <tank>-<subject>-<step>.jpg and optics.json: focal length, stop, focus and sharp zone at each step.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (n) => args.includes('--' + n);
const list = (n, all) => (flag(n) ? args[args.indexOf('--' + n) + 1].split(',') : all);
const [source, folder] = args;
assert(source && folder, 'Expected a URL or a built folder, and an output folder');
/** Height of the frame at the subject, in units of 10 cm. */
const STEPS = [6.36, 4.4, 3, 2, 1.3, 0.8, 0.5, 0.37];
const tanks = {
  iwagumi: { scape: 'iwagumi', plant: [-3.86, -1.336, 0.659] },
  ryuboku: { scape: 'ryuboku', plant: [-2.39, 0.476, -0.39] },
  corallium: { scape: 'reef', plant: [-2.6, 0.26, -1.08] },
  thalassa: { scape: 'reef', alien: true, plant: [-2.3, 0.1, -0.9] },
  galene: { scape: 'galene', alien: true, plant: [-2.2, 0.3, 0.3] },
};
let base = source, server;
if (existsSync(source)) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm' };
  server = createServer((req, res) => {
    const path = join(source, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/ignota\//, '/'));
    const file = path.endsWith('/') ? path + 'index.html' : path;
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/`;
}
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = [chromium.executablePath(), ...(existsSync(cache) ? readdirSync(cache) : []).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
  .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))].find((p) => existsSync(p));
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath, headless: true,
  args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const [width, height] = flag('phone') ? [390, 844] : list('size', ['1280x800'])[0].split('x').map(Number);
const optics = {};
let failures = 0;
async function open(name) {
  const tank = tanks[name];
  assert(tank, 'Unknown tank ' + name);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: flag('phone') ? 2 : 1, reducedMotion: flag('film') ? 'no-preference' : 'reduce' });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  await page.addInitScript(() => {
    let held;
    window.__steps = 300;
    Object.defineProperty(window, '__ignota', { configurable: true, get: () => held, set(value) {
      held = value;
      value.pacer.tick = () => (window.__steps-- > 0 ? 1 / 60 : 0);
    } });
    window.__run = async (n) => {
      window.__steps = n;
      while (window.__steps > -4) await new Promise((done) => requestAnimationFrame(done));
    };
  });
  const query = new URLSearchParams({ aquarium: '', scape: tank.scape, tier: 'high' });
  if (tank.alien) query.set('alien', '');
  if (flag('webgl')) query.set('webgl', '');
  await page.goto(base + '?' + query);
  await page.waitForFunction(() => window.__ignota?.view && window.__steps < 0, null, { timeout: 60000 });
  await page.addStyleTag({ content: 'body > *:not(#stage), #stage > *:not(canvas) { opacity: 0 !important }' });
  // The subject is chosen once, on the whole tank, the same way in every build.
  await page.evaluate((plant) => {
    const { view, camera, school, shoal } = window.__ignota, c = camera(), V = c.position.constructor;
    const fish = [...shoal.fish, ...school.fish].filter((f) => f.group.visible);
    const crowd = (f) => fish.reduce((n, g) => n + Math.exp(-(f.group.position.distanceTo(g.group.position) ** 2) / 0.8), 0);
    const inside = fish.filter((f) => Math.abs(f.group.position.x) < 4.4 && Math.abs(f.group.position.y) < 1.8);
    const best = (score) => inside.reduce((a, b) => (score(b) > score(a) ? b : a));
    const heart = best(crowd), portrait = best((f) => Math.abs(Math.cos(f.group.rotation.y)) + 0.25 * f.group.position.z - (f === heart));
    window.__aim = (subject) => {
      const p = subject === 'plant' ? new V(...plant) : (subject === 'school' ? heart : portrait).group.position.clone();
      p.project(c);
      return [(p.x + 1) * innerWidth / 2, (1 - p.y) * innerHeight / 2];
    };
    /** Height of the frame at the subject. */
    window.__span = (subject) => {
      const p = subject === 'plant' ? new V(...plant) : (subject === 'school' ? heart : portrait).group.position;
      const d = p.clone().applyMatrix4(c.matrixWorldInverse).z * -1;
      return (2 * d) / c.projectionMatrix.elements[5];
    };
    window.__near = (subject, span) => {
      if (subject === 'fish' && view.tracking !== portrait) view.follow(portrait);
      view.magnify(window.__span(subject) / span, ...(subject === 'fish' ? [] : window.__aim(subject)));
    };
  }, tank.plant);
  return page;
}
async function stills(name, subject) {
  const page = await open(name);
  for (const [i, span] of STEPS.entries()) {
    if (i) for (let k = 0; k < 3; k++) await page.evaluate(async ([s, span]) => { window.__near(s, span); await window.__run(14); }, [subject, span]);
    await page.evaluate(() => window.__run(30));
    await page.screenshot({ path: join(folder, `${name}-${subject}-${i}.jpg`), type: 'jpeg', quality: 92 });
    optics[`${name}-${subject}-${i}`] = await page.evaluate((s) => ({ span: window.__span(s), ...window.__ignota.view.optics }), subject);
  }
  failures += page.errors.length;
  console.log(name, subject, page.errors.slice(0, 2).join(' | ').slice(0, 900) || 'ok');
  await page.close();
}
async function film(name, subject) {
  const page = await open(name), fps = 30, seconds = 14, trace = [];
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-crf', '20', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(folder, `${name}-${subject}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
  // In for ten seconds as a slow, even turn of the wheel, then still for four.
  if (subject === 'fish') await page.evaluate(() => window.__near('fish', 3));
  for (let i = 0; i < seconds * fps; i++) {
    await page.evaluate(async ([s, go]) => {
      if (go) window.__ignota.view.magnify(1.0098, ...(s === 'fish' ? [] : window.__aim(s)));
      await window.__run(2);
    }, [subject, i > 15 && i < 10.5 * fps]);
    trace.push(await page.evaluate((s) => ({ span: window.__span(s), z: window.__ignota.camera().position.z, ...window.__ignota.view.optics }), subject));
    if (!ff.stdin.write(await page.screenshot({ type: 'jpeg', quality: 92 }))) await once(ff.stdin, 'drain');
  }
  ff.stdin.end();
  await once(ff, 'close');
  writeFileSync(join(folder, `${name}-${subject}.json`), JSON.stringify(trace));
  failures += page.errors.length;
  console.log(name, subject, 'film', page.errors[0] ?? 'ok');
  await page.close();
}
try {
  const jobs = list('only', ['iwagumi', 'ryuboku', 'corallium', 'thalassa']).flatMap((t) => list('subjects', ['school', 'fish', 'plant']).map((s) => [t, s]));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await (flag('film') ? film : stills)(...job);
  }));
  if (!flag('film')) writeFileSync(join(folder, 'optics.json'), JSON.stringify(optics, null, 1));
} finally {
  await browser.close();
  server?.close();
}
if (failures) process.exitCode = 1;
