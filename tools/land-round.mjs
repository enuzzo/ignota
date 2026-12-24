// Walks round land specimens and photographs them from every side, always at the same moment of their
// life, so two builds can be laid side by side picture for picture.
//
//   node tools/land-round.mjs <folder> <seed,seed,...> --dist=<build>[,<build>] [--views=0,90,180,270]
//                             [--webgl] [--tier=high] [--size=1200x800] [--dpr=1] [--at=0.5] [--cell=600] [--rows=4]
//
// A view is <degrees from the front>[@<elevation>][/<zoom>[/<x,y>]]: elevation in degrees (what the opening frame has if not
// given; the page still holds it within its own limits), zoom 0.3 for a macro of the eye, or of the point x,y
// of the picture (shares), which is tapped. --at is the second of its life, and of its walk, it is caught at.
//
// Writes <folder>/<build>-<seed>-<view>.jpg, and <folder>/sheet-<n>.jpg: a row for each seed, or, with two builds, a row
// for each view with the builds beside one another. The GPU lock is let go after every seed, or after a few quick ones.
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const args = process.argv.slice(2), plain = args.filter((a) => !a.startsWith('--'));
const opt = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const [folder, list] = plain, seeds = list.split(','), builds = opt('dist', 'dist').split(','), views = opt('views', '0,90,180,270').split(/,(?=-?\d+(?:[@/]|,|$))/);
const [width, height] = opt('size', '1200x800').split('x').map(Number), dpr = Number(opt('dpr', 1)), tier = opt('tier', 'high'), cell = Number(opt('cell', 600)), at = Number(opt('at', 0.5));
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = [chromium.executablePath(), ...(existsSync(cache) ? readdirSync(cache) : []).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
  .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))].find((p) => existsSync(p));

const LOCK = '/tmp/ignota-bench.lock';
let held = false, since = 0;
// Whoever has just given it back lets the others try first.
let freed = 0;
const take = async () => { while (!held) { try { if (Date.now() - freed < 150) throw 0; mkdirSync(LOCK); held = true; since = Date.now(); } catch { await new Promise((r) => setTimeout(r, 1)); } } };
const release = () => { if (held) { rmdirSync(LOCK); freed = Date.now(); } held = false; };
process.on('exit', release);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));

/** Runs in the page: two clocks of our own. The life of the specimen stands still, the frames go on. */
async function clocks(at) {
  const ig = window.__ignota, raf = window.requestAnimationFrame.bind(window);
  ig.pacer.judge = () => {}; ig.pacer.apply(ig.pacer.state.tier, 1);
  let life = performance.now(), frame = life, frames = 0, open;
  performance.now = () => life;
  window.requestAnimationFrame = (f) => raf(() => { frame += 33; frames++; f(frame); });
  window.__frames = async (n) => { for (const end = frames + n; frames < end;) await new Promise((r) => raf(r)); };
  const middle = () => { const c = ig.creature(), P = ig.camera().position.constructor; return c.subject ? c.subject.at.clone().applyQuaternion(c.group.quaternion).add(c.group.position) : new P(); };
  window.__start = async () => {
    ig.hold(true);
    // It arrives some frames later, and brings the opening view with it.
    await ig.show(ig.genome());
    for (let t = 0; t < at; t += 1 / 60) { life += 1000 / 60; ig.creature().work(4); }
    await window.__frames(20);
    const d = ig.camera().position.clone().sub(middle());
    open = { a: Math.atan2(d.x, d.z), e: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
  };
  /** Goes to a side of the specimen, at the opening distance. */
  window.__stand = async (angle, lift) => {
    ig.zoomTo(1);
    const p = ig.camera().position, to = middle(), a = open.a + angle * Math.PI / 180, e = lift === null ? open.e : lift * Math.PI / 180, r = p.distanceTo(to);
    p.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(r).add(to);
    await window.__frames(8);
  };
  await window.__start();
}

mkdirSync(folder, { recursive: true });
const servers = [];
// A browser waiting for the lock keeps half a gigabyte from whoever holds it: it lives only as long as the lock does, and the servers start with it.
let browser;
const open = async () => {
  await take();
  if (!servers.length) for (const dir of builds) servers.push(await preview({ build: { outDir: resolve(dir) }, preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }));
  browser ??= await chromium.launch({ executablePath, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain'] });
};
const shut = async () => { await browser?.close(); browser = undefined; release(); };
const file = (b, seed, view) => join(folder, `${basename(builds[b])}-${seed}-${view.replaceAll(/[@/,]/g, '_')}.jpg`);
let failed = 0;
try {
  for (const seed of seeds) for (let b = 0; b < builds.length; b++) {
    await open();
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr }), errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    try {
      await page.goto(`${servers[b].resolvedUrls.local[0]}?tier=${tier}${args.includes('--webgl') ? '&webgl' : ''}#${seed}`, { waitUntil: 'commit' });
      await page.waitForSelector('#genesis', { state: 'detached', timeout: 60000 }).catch(() => errors.push('loader never left'));
      await page.addStyleTag({ content: 'body > *:not(#stage){visibility:hidden!important} #stage > *:not(canvas){visibility:hidden!important}' });
      await page.evaluate(clocks, at);
      for (const view of views) {
        const [turn, zoom, spot] = view.split('/'), [angle, lift] = turn.split('@').map(Number);
        await page.evaluate(([angle, lift]) => window.__stand(angle, lift), [angle, Number.isFinite(lift) ? lift : null]);
        if (spot) { const [x, y] = spot.split(',').map(Number); await page.mouse.click(x * width, y * height); }
        await page.evaluate(async (z) => { if (z) window.__ignota.zoomTo(z); await window.__frames(z ? 50 : 26); }, Number(zoom ?? 0));
        writeFileSync(file(b, seed, view), await page.screenshot({ type: 'jpeg', quality: 92 }));
        // A tap holds the picture until another specimen comes.
        if (spot) await page.evaluate(() => window.__start());
      }
    } catch (e) { errors.push(String(e).slice(0, 300)); } finally {
      // Waiting for the lock takes longer than a picture: keep it for up to forty seconds of them.
      await page.close().catch(() => {});
      if (Date.now() - since > 40000 || errors.length) await shut();
    }
    if (errors.length) { failed++; console.log(basename(builds[b]), seed, [...new Set(errors)].join(' | ').slice(0, 700)); }
  }
  // The sheets: one build has a row for each specimen, two stand side by side for every view.
  const rows = builds.length === 1 ? seeds.map((s) => views.map((v) => [0, s, v])) : seeds.flatMap((s) => views.map((v) => builds.map((_, b) => [b, s, v])));
  await open();
  const page = await browser.newPage(), per = Number(opt('rows', 4));
  for (let n = 0; n * per < rows.length; n++) {
    const cells = rows.slice(n * per, n * per + per).map((row) => row.filter((c) => existsSync(file(...c))).map(([b, s, v]) => ({ label: `${builds.length > 1 ? `${basename(builds[b])} ` : ''}${s} ${v}`, src: `data:image/jpeg;base64,${readFileSync(file(b, s, v)).toString('base64')}` })));
    const url = await page.evaluate(async ({ cells, W, H }) => {
      const g = document.createElement('canvas').getContext('2d');
      g.canvas.width = W * Math.max(...cells.map((r) => r.length)); g.canvas.height = H * cells.length;
      g.font = '13px ui-monospace, monospace'; g.shadowColor = '#000'; g.shadowBlur = 3;
      for (const [j, row] of cells.entries()) for (const [i, c] of row.entries()) {
        const img = new Image(); img.src = c.src; await img.decode();
        g.drawImage(img, i * W, j * H, W, H); g.fillStyle = '#fff'; g.fillText(c.label, i * W + 8, j * H + H - 8);
      }
      return g.canvas.toDataURL('image/jpeg', 0.9);
    }, { cells, W: cell, H: Math.round(cell * height / width) });
    writeFileSync(join(folder, `sheet-${n + 1}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
} finally {
  await shut();
  for (const s of servers) await s.close();
}
process.exitCode = failed ? 1 : 0;
