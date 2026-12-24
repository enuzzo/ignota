// Land specimens without the interface, near and far, from the working tree.
//
//   node tools/land-look.mjs <out.jpg> <seed>[:zoom[:x,y]] ... [--webgl] [--wait=900] [--size=1200x800] [--cols=2] [--touch] [--cell=960] [--times=0]
//
// zoom 1 is the opening frame, 0.3 a macro of the point x,y (shares of the frame). --touch taps the
// specimen 0.6 s before the picture. --times=0,1500,3000 repeats each view that many ms apart.
// --each=<folder> also writes every picture on its own, by seed and zoom; --tier=low forces a tier; --turn=<px> drags
// the view round first; --server=<url> uses a Vite that is already running, --dist=<folder> a build. The GPU lock is held while pages are open.
// Starts its own Vite on a free port and closes Chromium gracefully.
import { chromium } from 'playwright-core';
import { createServer, preview } from 'vite';
import { existsSync, mkdirSync, readdirSync, rmdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const [out, ...views] = args.filter((a) => !a.startsWith('--'));
const [width, height] = opt('size', '1200x800').split('x').map(Number);
const times = opt('times', '0').split(',').map(Number), cols = Number(opt('cols', times.length > 1 ? times.length : 2)), cell = Number(opt('cell', 960));
function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return (existsSync(cache) ? readdirSync(cache) : []).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find((p) => existsSync(p)) ?? own;
}
const own = opt('server', ''), each = opt('each', ''), tier = opt('tier', ''), turn = Number(opt('turn', 0));
const built = opt('dist', '');
const vite = own ? null : built ? await preview({ build: { outDir: resolve(built) }, preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
  : await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
if (vite && !built) await vite.listen();
const base = own || `http://127.0.0.1:${vite.httpServer.address().port}${vite.config.base}`;
const LOCK = '/tmp/ignota-bench.lock';
for (;;) { try { mkdirSync(LOCK); break; } catch { await new Promise((r) => setTimeout(r, 30)); } }
let held = true;
const release = () => { if (held) rmdirSync(LOCK); held = false; };
process.on('exit', release);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));
if (each) mkdirSync(each, { recursive: true });
const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain'] });
try {
  const shots = views.map((v) => { const [seed, zoom = '1', at = '0.5,0.5'] = v.split(':'); return { seed, zoom: Number(zoom), at: at.split(',').map(Number), v }; });
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, shots.length) }, async () => {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    while (next < shots.length) {
      const s = shots[next++];
      await page.goto('about:blank');
      await page.goto(`${base}?${args.includes('--webgl') ? 'webgl&' : ''}${tier ? `tier=${tier}` : ''}#${s.seed}`, { waitUntil: 'commit' });
      await page.waitForSelector('#genesis', { state: 'detached', timeout: 25000 }).catch(() => errors.push('loader never left'));
      // A still is judged at full resolution: on a busy machine the pacer would cut it to 0.6.
      await page.evaluate(() => { const p = window.__ignota?.pacer; if (p) { p.judge = () => {}; p.apply(p.state.tier, 1); } });
      const x = s.at[0] * width, y = s.at[1] * height;
      if (turn) {
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.down();
        await page.mouse.move(width / 2 + turn, height / 2, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(700);
      }
      if (s.zoom < 1) {
        await page.mouse.click(x, y);
        await page.waitForTimeout(200);
        await page.evaluate((z) => window.__ignota.zoomTo(z), s.zoom);
        await page.waitForTimeout(1500);
      }
      await page.addStyleTag({ content: 'body > *:not(#stage){visibility:hidden!important} #stage > *:not(canvas){visibility:hidden!important}' });
      await page.waitForTimeout(Number(opt('wait', 900)));
      if (args.includes('--touch')) { await page.mouse.click(x, y); await page.waitForTimeout(600); }
      s.jpg = [];
      let past = 0;
      for (const t of times) { await page.waitForTimeout(t - past); past = t; s.jpg.push(await page.screenshot({ type: 'jpeg', quality: 92 })); }
      if (each) s.jpg.forEach((j, i) => writeFileSync(join(each, `${s.v.replaceAll(/[:,]/g, '_')}${i ? `-${times[i]}` : ''}.jpg`), j));
      if (errors.length) console.log(s.v, [...new Set(errors)].join(' | ').slice(0, 900));
      errors.length = 0;
    }
    await page.close();
  }));
  const page = await browser.newPage();
  const cells = shots.flatMap((s) => s.jpg.map((j, i) => ({ label: `${s.v}${times.length > 1 ? ` +${times[i]}ms` : ''}`, src: `data:image/jpeg;base64,${j.toString('base64')}` })));
  const url = await page.evaluate(async ({ cells, cols, ratio, W }) => {
    const H = Math.round(W / ratio), g = document.createElement('canvas').getContext('2d');
    g.canvas.width = W * Math.min(cols, cells.length); g.canvas.height = H * Math.ceil(cells.length / cols);
    g.font = '13px ui-monospace, monospace'; g.fillStyle = '#fff';
    for (let i = 0; i < cells.length; i++) {
      const img = new Image(); img.src = cells[i].src; await img.decode();
      const x = (i % cols) * W, y = Math.floor(i / cols) * H;
      g.drawImage(img, x, y, W, H); g.fillText(cells[i].label, x + 8, y + H - 8);
    }
    return g.canvas.toDataURL('image/jpeg', 0.9);
  }, { cells, cols, ratio: width / height, W: cell });
  writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
} finally {
  await browser.close();
  release();
  await vite?.close();
}
