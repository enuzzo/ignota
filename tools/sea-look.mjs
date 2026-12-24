// Sea specimens without the interface, at the same instant of their life every time, from a Vite that already runs.
//
//   node tools/sea-look.mjs <base-url> <out-dir> <seed>[:zoom[:yaw[:x,y]]] ... [--webgl] [--tier=high] [--size=1440x900]
//       [--ratio=1] [--frames=44] [--sheet=name.jpg] [--cols=3] [--cell=640] [--ui] [--water=pale] [--touch]
//
// zoom 1 is the opening frame, 0.3 a macro (of the eye, or of the point x,y of the frame), yaw turns the camera round
// the animal, in degrees. The animal does not feel the point it is looked at, unless --touch. The page runs on a clock of its own, 50 ms a frame, held at zero until the loader has gone:
// two runs of the same code give the same picture, so a before and an after differ only by the change.
// Writes <out-dir>/<seed>[-zoom][-yaw].jpg, or one contact sheet with --sheet.
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const [base, out, ...views] = args.filter((a) => !a.startsWith('--'));
const [width, height] = opt('size', '1440x900').split('x').map(Number);
const frames = Number(opt('frames', 44)), sheet = opt('sheet', ''), cols = Number(opt('cols', 3)), cell = Number(opt('cell', 640));
function chromiumPath() {
  const own = chromium.executablePath(), cache = join(homedir(), 'Library/Caches/ms-playwright');
  if (existsSync(own)) return own;
  return (existsSync(cache) ? readdirSync(cache) : []).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find((p) => existsSync(p)) ?? own;
}
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain'] });
const shots = views.map((v) => {
  const [seed, zoom = '1', yaw = '0', at = ''] = v.split(':');
  return { seed, zoom: Number(zoom), yaw: Number(yaw), at: at && at.split(',').map(Number), v };
});
try {
  let next = 0, failed = 0;
  await Promise.all(Array.from({ length: Math.min(4, shots.length) }, async () => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(opt('ratio', 1)) });
    await page.addInitScript(() => {
      const real = window.requestAnimationFrame.bind(window);
      const clock = { now: 1000, step: 0 };
      window.__clock = clock;
      window.requestAnimationFrame = (f) => real(() => f(clock.now));
      window.__run = (n, step) => new Promise((done) => {
        let left = n;
        const tick = () => { if (left-- <= 0) { clock.step = 0; done(); } else { clock.now += step; real(tick); } };
        real(tick);
      });
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /TSL|shader|THREE/.test(m.text()))) errors.push(m.text()); });
    while (next < shots.length) {
      const s = shots[next++];
      const query = new URLSearchParams({ tier: opt('tier', 'high') });
      if (args.includes('--webgl')) query.set('webgl', '');
      await page.goto('about:blank');
      await page.goto(`${base}/?${query}#${s.seed}`, { waitUntil: 'commit' });
      await page.waitForFunction(() => window.__ignota, null, { timeout: 40000 }).catch(() => errors.push('never ready'));
      // A still is judged at full resolution: on a clock of 50 ms, or a busy machine, the pacer would cut it to 0.6.
      await page.evaluate(() => { const p = window.__ignota?.pacer; if (p) { p.judge = () => {}; p.apply(p.state.tier, 1); } });
      await page.addStyleTag({ content: '#genesis{display:none!important}' + (args.includes('--ui') ? '' : 'body > *:not(#stage){visibility:hidden!important} #stage > *:not(canvas){visibility:hidden!important}') });
      const water = opt('water', '');
      if (water) await page.evaluate((w) => document.querySelector(`[data-water="${w}"]`)?.click(), water);
      if (s.yaw) await page.evaluate((a) => {
        const p = window.__ignota.camera().position, c = Math.cos(a), n = Math.sin(a), { x, z } = p;
        p.x = x * c + z * n; p.z = z * c - x * n;
      }, s.yaw * Math.PI / 180);
      await page.evaluate((n) => window.__run(n, 50), Math.ceil(frames / 2));
      if (s.at) {
        // The lens looks there and the animal is not touched: a crown that felt the finger would close before the picture.
        const feel = args.includes('--touch');
        const reach = await page.evaluate((f) => { const c = window.__ignota.creature(), r = c.reach; if (!f) c.reach = 0; return r; }, feel);
        await page.mouse.click(s.at[0] * width, s.at[1] * height);
        await page.evaluate((r) => { window.__ignota.creature().reach = r; return window.__run(4, 50); }, reach);
      }
      if (s.zoom !== 1) await page.evaluate((z) => window.__ignota.zoomTo(z), s.zoom);
      await page.evaluate((n) => window.__run(n, 50), Math.ceil(frames / 2));
      s.jpg = await page.screenshot({ type: 'jpeg', quality: 93 });
      if (!sheet) writeFileSync(join(out, `${s.seed}${s.zoom !== 1 ? '-z' + s.zoom : ''}${s.yaw ? '-y' + s.yaw : ''}.jpg`), s.jpg);
      if (errors.length) { failed++; console.log(s.v, [...new Set(errors)].join(' | ').slice(0, 900)); }
      errors.length = 0;
    }
    await page.close();
  }));
  if (sheet) {
    const page = await browser.newPage();
    const url = await page.evaluate(async ({ cells, cols, ratio, W }) => {
      const H = Math.round(W / ratio), g = document.createElement('canvas').getContext('2d');
      g.canvas.width = W * Math.min(cols, cells.length); g.canvas.height = H * Math.ceil(cells.length / cols);
      g.font = '13px ui-monospace, monospace'; g.fillStyle = '#fff';
      for (let i = 0; i < cells.length; i++) {
        const img = new Image(); img.src = cells[i].src; await img.decode();
        const x = (i % cols) * W, y = Math.floor(i / cols) * H;
        g.drawImage(img, x, y, W, H); g.fillText(cells[i].v, x + 8, y + H - 8);
      }
      return g.canvas.toDataURL('image/jpeg', 0.92);
    }, { cells: shots.map((s) => ({ v: s.v, src: `data:image/jpeg;base64,${s.jpg.toString('base64')}` })), cols, ratio: width / height, W: cell });
    writeFileSync(join(out, sheet), Buffer.from(url.split(',')[1], 'base64'));
  }
  if (failed) process.exitCode = 1;
} finally {
  await browser.close();
}
