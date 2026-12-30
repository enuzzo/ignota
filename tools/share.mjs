// Takes the picture a shared link shows (public/share.jpg, og:image of index.html): the jellyfish of the Labs card before the name, in her own sea.
//
//   npm run build && node tools/share.mjs dist                     writes public/share.jpg
//   node tools/share.mjs dist --out /tmp/x --poses 390,410,480     one picture for each pose, to choose from (steps of a 60th of a second)
//
// Everything in it is real: the animal cut out and the water without her are two frames of the engine at the same instant, on a clock this
// tool drives, so the same pose comes back every time. The name is set in the letters of the interface (Anybody, from Google Fonts: it needs
// the network). After a new picture raise the `?v=` of og:image in index.html: the places that show previews keep the old one by its address.
// Needs magick. Take /tmp/ignota-bench.lock before.
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumPath, FLAGS, serve } from './story-kit.mjs';

const args = process.argv.slice(2), value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
/** Her number, the pink of the name, and the violet a clear bell takes from what lies behind it (`sheet` in main.ts): those of the Labs card. */
const SIZE = [1200, 630], SEED = Number(value('seed', 1000445)), INK = value('ink', '#ffc2d6'), SHEET = value('sheet', '#43207a');
/** Where she stands: the middle of her circle and its radius, in pixels of the picture. */
const [X, Y, R] = value('stand', '600,262,425').split(',').map(Number);
const poses = value('poses', '410').split(',').map(Number).sort((a, b) => a - b), out = value('out', ''), raw = mkdtempSync(join(tmpdir(), 'share-'));

const card = (sea, animal) => `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,100..900&display=block">
<style>body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;background:#000818}img{position:absolute;inset:0;width:100%;height:100%}
p{position:absolute;left:0;top:0;margin:0;white-space:nowrap;transform-origin:0 0;color:${INK};font:900 300px/1 Anybody;font-variation-settings:'wdth' 74}</style>
<img src="data:image/png;base64,${sea}"><p>Vita Ignota</p><img src="data:image/png;base64,${animal}">`;

const site = await serve(args[0] ?? 'dist');
const browser = await chromium.launch({ executablePath: chromiumPath(), args: FLAGS, ignoreDefaultArgs: ['--headless'], headless: false });
try {
  const context = await browser.newContext({ viewport: { width: SIZE[0], height: SIZE[1] }, deviceScaleFactor: 2 }), page = await context.newPage();
  await context.addInitScript(() => {
    let state = 1234567, queue = [], now = 0, held = false;
    Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
    const native = window.requestAnimationFrame.bind(window), still = document.createElement('canvas');
    window.requestAnimationFrame = (f) => { if (held) return queue.push(f); return native((t) => { now = t; if (held) queue.push(f); else f(t); }); };
    window.__hold = () => { held = true; };
    window.__step = (ms) => { now += ms; const due = queue; queue = []; for (const f of due) f(now); };
    window.__grab = () => {
      const c = document.querySelector('#stage canvas') ?? document.querySelector('canvas'); still.width = c.width; still.height = c.height;
      still.getContext('2d').drawImage(c, 0, 0); return still.toDataURL('image/png').split(',')[1];
    };
  });
  await page.goto(`${site.url}?cutout&tier=high#${SEED}`);
  await page.waitForFunction(() => window.__ignota?.story, null, { timeout: 30000 });
  await page.evaluate(async ([seed, x, y, r, sheet, ink]) => { const { story } = window.__ignota; story.stand({ x, y, r }); await story.grow(seed); story.sheet(sheet, ink); }, [SEED, X, Y, R, SHEET, INK]);
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__hold(); window.__ignota.story.go(); });
  await page.waitForTimeout(100);
  const paper = await context.newPage();
  for (let step = 0; poses.length;) {
    const pose = poses.shift();
    await page.bringToFront();
    const [animal, sea] = await page.evaluate((steps) => {
      const { story, creature } = window.__ignota, { group } = creature();
      for (let i = 0; i < steps; i++) { story.turn(0, 0); window.__step(1000 / 60); }
      story.open(0); window.__step(0); const cut = window.__grab();
      group.visible = false; story.open(9); window.__step(0); const water = window.__grab(); group.visible = true;
      return [cut, water];
    }, pose - step);
    step = pose;
    await paper.bringToFront();
    await paper.setContent(card(sea, animal), { waitUntil: 'networkidle' });
    // The name as wide as the picture less its margins, standing on the lower one.
    await paper.evaluate(async () => {
      await document.fonts.load('900 300px Anybody', 'Vita Ignota');
      if (!document.fonts.check('900 300px Anybody')) throw Error('Anybody did not arrive');
      const p = document.querySelector('p'), k = (1200 - 2 * 34) / p.getBoundingClientRect().width;
      p.style.transform = `translate(34px, ${630 - 34 - 300 * k * 0.98}px) scale(${k})`;
    });
    const shot = join(raw, `${pose}.png`), to = out ? join(out, `share-${pose}.jpg`) : 'public/share.jpg';
    await paper.screenshot({ path: shot });
    if (out) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, `sea-${pose}.png`), Buffer.from(sea, 'base64')); writeFileSync(join(out, `animal-${pose}.png`), Buffer.from(animal, 'base64')); }
    execFileSync('magick', [shot, '-filter', 'Lanczos', '-resize', '1200x630!', '-strip', '-interlace', 'Plane', '-sampling-factor', '4:4:4', '-quality', '88', to]);
    console.log(to, `${Math.round(statSync(to).size / 1024)} KB`);
  }
} finally { await browser.close(); site.close(); rmSync(raw, { recursive: true, force: true }); }
