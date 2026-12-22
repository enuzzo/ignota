// Sibling sheets: several seeds of one family side by side, from the working tree.
//
//   node tools/siblings.mjs <out-dir> <family>[,<family>...] [--count=8] [--webgl] [--wait=700] [--size=960x600]
//                           [--from=1000003] [--seeds=1,2,3] [--query=a=b] [--keep] [--jobs=4] [--cols=4]
//
// Families are the keys of `collections` (src/genome/collection.ts). Seeds are the first ones of
// the family from --from in steps of 17, so a later run photographs the same animals. Writes
// <out-dir>/<family>.jpg (the sheet) and, with --keep, <out-dir>/<family>-<seed>.jpg. Prints page
// and console errors. Starts its own Vite on a free port; Playwright closes Chromium and removes
// its temporary profile.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const [out, families] = args.filter((a) => !a.startsWith('--'));
if (!out || !families) {
  console.error('usage: node tools/siblings.mjs <out-dir> <family>[,<family>...]');
  process.exit(1);
}
const count = Number(opt('count', 8)), cols = Number(opt('cols', 4)), wait = Number(opt('wait', 700));
const [width, height] = opt('size', '960x600').split('x').map(Number);
const query = [args.includes('--webgl') ? 'webgl' : '', opt('query', '')].filter(Boolean).join('&');

/** Playwright's own Chromium, or the newest one already in its cache (macOS), as in bench.mjs. */
function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return (existsSync(cache) ? readdirSync(cache) : []).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    .find((path) => existsSync(path)) ?? own;
}

mkdirSync(out, { recursive: true });
const vite = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
await vite.listen();
const base = `http://127.0.0.1:${vite.httpServer.address().port}${vite.config.base}`;
const browser = await chromium.launch({
  executablePath: chromiumPath(),
  args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain'],
});
try {
  const { category } = await vite.ssrLoadModule('/src/genome/collection.ts');
  const { fromSeed } = await vite.ssrLoadModule('/src/genome/genome.ts');
  const shots = [];
  const given = opt('seeds', '');
  for (const family of families.split(',')) {
    const seeds = given ? given.split(',').map(Number) : [];
    for (let s = Number(opt('from', 1000003)), n = 0; !given && seeds.length < count && n < 40000; s += 17, n++) {
      if (category(fromSeed(s)) === family) seeds.push(s);
    }
    seeds.forEach((seed) => shots.push({ family, seed }));
  }
  let next = 0;
  await Promise.all(Array.from({ length: Number(opt('jobs', 4)) }, async () => {
    const page = await browser.newPage({ viewport: { width, height } });
    let errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    while (next < shots.length) {
      const shot = shots[next++];
      errors = [];
      await page.goto('about:blank');
      await page.goto(`${base}${query ? `?${query}` : ''}#${shot.seed}`, { waitUntil: 'commit' });
      await page.waitForSelector('#genesis', { state: 'detached', timeout: 25000 }).catch(() => errors.push('loader never left'));
      await page.waitForTimeout(wait);
      shot.jpg = await page.screenshot({ type: 'jpeg', quality: 90 });
      if (args.includes('--keep')) writeFileSync(join(out, `${shot.family}-${shot.seed}.jpg`), shot.jpg);
      if (errors.length) console.log(shot.family, shot.seed, [...new Set(errors)].join(' | ').slice(0, 600));
    }
    await page.close();
  }));
  const page = await browser.newPage();
  for (const family of families.split(',')) {
    const cells = shots.filter((s) => s.family === family).map((s) => ({ label: `${family} ${s.seed}`, src: `data:image/jpeg;base64,${s.jpg.toString('base64')}` }));
    const url = await page.evaluate(async ({ cells, cols, ratio }) => {
      const W = 480, H = Math.round(W / ratio), g = document.createElement('canvas').getContext('2d');
      g.canvas.width = W * Math.min(cols, cells.length); g.canvas.height = H * Math.ceil(cells.length / cols);
      g.font = '13px ui-monospace, monospace';
      for (let i = 0; i < cells.length; i++) {
        const img = new Image(); img.src = cells[i].src; await img.decode();
        const x = (i % cols) * W, y = Math.floor(i / cols) * H;
        g.drawImage(img, x, y, W, H); g.fillStyle = '#fff'; g.fillText(cells[i].label, x + 8, y + H - 8);
      }
      return g.canvas.toDataURL('image/jpeg', 0.88);
    }, { cells, cols, ratio: width / height });
    writeFileSync(join(out, `${family}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(`${family}: ${cells.length} siblings`);
  }
} finally {
  await browser.close();
  await vite.close();
}
