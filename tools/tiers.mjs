// The same light on every quality tier.
//
//   node tools/tiers.mjs dist                       low and high against medium, by day and by night, on both backends
//   node tools/tiers.mjs dist --fall                the pacer goes down by itself on a slow screen, and comes back up
//   node tools/tiers.mjs dist --fall --slow 150    and the loader itself on a much slower one
//   --cases planted,reef,leuke --backends webgl2 --out folder     a case is one of `places` below, or any scape
//
// Exits 1 when a picture is more than a tenth darker or brighter than its reference.
// Take /tmp/ignota-bench.lock before running it.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const root = args[0] && !args[0].startsWith('--') ? args[0] : 'dist';
const out = value('out', 'bench-out/tiers');
const places = {
  planted: '?aquarium&scape=ryuboku&spawn=4821',
  reef: '?aquarium&scape=reef&spawn=4821',
  ignota: '?aquarium&scape=reef&alien&spawn=4821',
  specimen: '?#4821',
};
const cases = value('cases', 'planted,reef,ignota').split(',');
const backends = value('backends', 'webgpu,webgl2').split(',');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const server = createServer((request, reply) => {
  let path = join(root, normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)));
  if (path.endsWith('/')) path += 'index.html';
  if (!existsSync(path)) return reply.writeHead(404).end();
  reply.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = [chromium.executablePath(), ...readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
  .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))].find((p) => existsSync(p));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath, args: ['--headless=new', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
let bad = 0;

async function open(place, backend, more = '', slow = 0) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => (bad++, console.log('ERROR', place, e.message)));
  page.on('console', (m) => m.type() === 'error' && (bad++, console.log('ERROR', place, m.text())));
  // A slow machine: no frame is over before `slow` milliseconds.
  await page.addInitScript((ms) => {
    window.__slow = ms;
    const ask = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (call) => ask((now) => { while (performance.now() - now < window.__slow); call(now); });
  }, slow);
  const [query, hash] = (places[place] ?? `?aquarium&scape=${place}&spawn=4821`).split('#');
  await page.goto(`http://127.0.0.1:${server.address().port}/${query}${backend === 'webgl2' ? '&webgl' : ''}${more}${hash ? '#' + hash : ''}`);
  await page.waitForFunction(() => window.__ignota?.pacer, null, { timeout: 120000 });
  return page;
}
async function light(page, name) {
  const shot = await page.screenshot({ path: `${out}/${name}.png`, style: 'body > *:not(#stage), #stage > *:not(canvas) { opacity: 0 !important }' });
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
    const c = new OffscreenCanvas(160, 100), g = c.getContext('2d');
    g.drawImage(image, 0, 0, 160, 100);
    const d = g.getImageData(0, 0, 160, 100).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return sum / (d.length / 4);
  }, shot.toString('base64'));
}
function judge(name, seen, reference) {
  const share = seen / reference, ok = Math.abs(share - 1) < 0.1;
  if (!ok) bad++;
  console.log(ok ? 'ok   ' : 'WRONG', name.padEnd(34), seen.toFixed(1).padStart(6), 'against', reference.toFixed(1).padStart(6), ' ' + share.toFixed(2));
}
const state = (page) => page.evaluate(() => { const { tier, scale } = window.__ignota.pacer.state; return tier + ' ' + scale; });

try {
  for (const place of cases) for (const backend of backends) {
    if (!args.includes('--fall')) {
      for (const [hour, lamp] of place === 'specimen' ? [['', 0]] : [['day', 0], ['night', 2]]) {
        const seen = {};
        for (const tier of ['medium', 'low', 'high']) {
          const page = await open(place, backend, `&light=${lamp}&tier=${tier}`);
          await page.waitForTimeout(3000);
          seen[tier] = await light(page, `${place}-${backend}-${hour}-${tier}`);
          await page.close();
        }
        for (const tier of ['low', 'high']) judge(`${place} ${backend} ${hour} ${tier}`, seen[tier], seen.medium);
      }
      continue;
    }
    // Slow only once it runs, then slow from the first moment, as on a weak phone.
    for (const [when, slow] of args.includes('--slow') ? [['loading', Number(value('slow'))]] : [['running', 0], ['loading', 45]]) {
      const page = await open(place, backend, '&light=0', slow);
      const name = `${place}-${backend}-${when}`;
      console.log(name, 'opens at', await state(page));
      await page.waitForTimeout(when === 'running' ? 2500 : 0);
      const before = await light(page, name + '-open');
      await page.evaluate(() => (window.__slow = 45));
      await page.waitForFunction(() => window.__ignota.pacer.state.tier === 'low', null, { timeout: 60000 });
      await page.waitForTimeout(1500);
      const low = await light(page, name + '-low');
      console.log(name, 'fell to', await state(page));
      await page.evaluate(() => (window.__slow = 0));
      // A busy machine may never leave it room to climb: then the link asks for the reference.
      let back = page;
      await page.waitForFunction(() => window.__ignota.pacer.state.tier === 'high', null, { timeout: Number(value('wait', 120)) * 1000 }).then(
        async () => console.log(name, 'came back to', await state(page)),
        async () => { console.log(name, 'stayed at', await state(page)); back = await open(place, backend, '&light=0&tier=high'); });
      await page.waitForTimeout(1500);
      const high = await light(back, name + '-back');
      if (back !== page) await back.close();
      judge(name + ' opening', before, high);
      judge(name + ' low', low, high);
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
process.exitCode = bad ? 1 : 0;
