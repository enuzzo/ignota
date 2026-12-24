// Is the specimen whole in the area the controls leave free, and is every line of text readable?
//
//   node tools/specimen-framing.mjs <base-url | dist-dir> [--seeds=1,2] [--sizes=390x844,960x600]
//     [--backends=webgpu,webgl2] [--out=dir] [--wait=2500] [--report]
//
// A folder is served by the script itself. --out also writes one still per case. --report prints
// the faults without failing. Touch and a density of 2 are emulated at 640 px wide or less.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.find(a => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).split('=')[1];
const target = args.find(a => !a.startsWith('--')) ?? 'dist';
const seeds = opt('seeds', '1035856,1000734,2130015568,1000258,1007211,1000547').split(',');
const sizes = opt('sizes', '390x844,960x600,1440x900').split(',').map(s => s.split('x').map(Number));
const backends = opt('backends', 'webgpu,webgl2').split(',');
const out = opt('out', ''), wait = Number(opt('wait', 2500));
if (out) mkdirSync(out, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.json': 'application/json' };
let server, base = target;
if (!/^https?:/.test(target)) {
  server = createServer((req, res) => {
    let file = join(target, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(204).end(); return; }
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise(ready => server.listen(0, '127.0.0.1', ready));
  base = `http://localhost:${server.address().port}/`;
}

function executablePath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return readdirSync(cache).filter(n => /^chromium-\d+$/.test(n)).sort().reverse()
    .map(n => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find(existsSync);
}

/** Runs in the page: what is covered, and by what. */
function inspect() {
  const faults = [], box = e => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
  const text = e => { const range = document.createRange(); range.selectNodeContents(e); return box(range); };
  const seen = r => r.right - r.left > 1 && r.bottom - r.top > 1;
  const over = (a, b) => Math.min(Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const $ = s => document.querySelector(s);
  const controls = { draw: box($('#new')), doors: box($('#doors')), corner: box($('#corner')), strip: box($('#strip')) };
  const words = { name: text($('#name')), kind: text($('#kind')) };
  const px = (a, b, n) => faults.push(`${a} under ${b} by ${Math.round(n)} px`);
  const body = window.__ignota.outline?.();
  if (body) {
    // An animal on legs gives the points of its body: the shape between them counts, not the box round it.
    const inside = r => {
      if (!body.points?.length) return over(body, r);
      const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const half = list => list.reduce((h, p) => { while (h.length > 1 && turn(h.at(-2), h.at(-1), p) <= 0) h.pop(); return [...h, p]; }, []).slice(0, -1);
      const sorted = [...body.points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let shape = [...half(sorted), ...half(sorted.reverse())];
      for (const [i, edge, sign] of [[0, r.left, 1], [0, r.right, -1], [1, r.top, 1], [1, r.bottom, -1]]) shape = shape.flatMap((p, n) => {
        const q = shape[(n + 1) % shape.length], a = (p[i] - edge) * sign, b = (q[i] - edge) * sign, cut = p.map((v, k) => v + (q[k] - v) * a / (a - b));
        return a >= 0 ? b >= 0 ? [p] : [p, cut] : b >= 0 ? [cut] : [];
      });
      const span = i => Math.max(...shape.map(p => p[i])) - Math.min(...shape.map(p => p[i]));
      return shape.length ? Math.min(span(0), span(1)) : 0;
    };
    for (const [k, r] of Object.entries({ ...controls, name: words.name })) if (seen(r) && inside(r) > 1) px('specimen', k, inside(r));
    const cut = Math.max(-body.left, -body.top, body.right - innerWidth, body.bottom - innerHeight);
    if (cut > 1) faults.push(`specimen cut by ${Math.round(cut)} px`);
  }
  const list = Object.entries({ ...controls, ...words }).filter(([, r]) => seen(r));
  list.forEach(([a, r], i) => { for (const [b, q] of list.slice(i + 1)) if ((words[a] || words[b]) && over(r, q) > 1) px(a, b, over(r, q)); });
  const size = body ? `${Math.round(body.left)},${Math.round(body.top)} ${Math.round(body.right - body.left)}x${Math.round(body.bottom - body.top)}` : 'micro';
  return { faults, size };
}

let failed = 0;
const browser = await chromium.launch({ executablePath: executablePath(), args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  await Promise.all(backends.map(async backend => {
    for (const [width, height] of sizes) {
      const touch = width <= 640;
      const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1, locale: 'it-IT' });
      let errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      page.on('console', m => m.type() === 'error' && errors.push(m.text()));
      for (const seed of seeds) {
        errors = [];
        await page.goto('about:blank');
        await page.goto(`${base}?tier=high${backend === 'webgl2' ? '&webgl' : ''}#${seed}`);
        await page.waitForFunction(() => !document.getElementById('genesis') && window.__ignota, null, { timeout: 60000 });
        await page.waitForTimeout(wait);
        const { faults, size } = await page.evaluate(inspect);
        if (await page.evaluate(() => window.__ignota.backend()) !== backend) faults.push('wrong backend');
        faults.push(...errors);
        failed += faults.length > 0;
        console.log(`${faults.length ? 'FAIL' : 'ok  '} ${backend} ${width}x${height} #${seed} [${size}] ${faults.join('; ')}`);
        if (out) await page.screenshot({ path: join(out, `${seed}-${width}x${height}-${backend}.jpg`), type: 'jpeg', quality: 90 });
      }
      await page.close();
    }
  }));
} finally {
  await browser.close();
  server?.close();
}
if (failed && !args.includes('--report')) process.exitCode = 1;
