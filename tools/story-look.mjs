// Photographs every chapter of the page that tells how a creature is made (how/), at the sizes people have.
//
//   node tools/story-look.mjs dist --sizes desktop,ipad,ipad-lying,phone --langs en,it --modes webgpu,webgl,blocked,calm
//   node tools/story-look.mjs dist --hash '#4821' --wait 4
//
// `blocked` lets nothing of the engine through, `calm` asks for reduced motion. One picture per chapter in --out, and one
// sheet per size with all of them side by side. Errors of the console are listed, and make it fail.
// Take /tmp/ignota-bench.lock before running it.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumPath, FLAGS, serve } from './story-kit.mjs';

const args = process.argv.slice(2), value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const SIZES = { desktop: [1440, 900, 1], wide: [1920, 1080, 1], ipad: [1024, 1366, 1], 'ipad-lying': [1180, 820, 1], phone: [390, 844, 2], 'phone-lying': [844, 390, 2], small: [360, 640, 2],
  // What Safari leaves of an iPhone and of an iPad with its bars on.
  iphone: [390, 664, 2], 'iphone-se': [375, 553, 2], 'ipad-bars': [1180, 746, 1] };
const out = value('out', 'bench-out/story'), wait = Number(value('wait', 2.5)) * 1000, hash = value('hash', '');
const sizes = value('sizes', 'desktop,ipad,ipad-lying,phone').split(','), langs = value('langs', 'en').split(','), modes = value('modes', 'webgpu').split(',');
const stops = value('stops', '.stop');
mkdirSync(out, { recursive: true });
const site = await serve(args[0] ?? 'dist'), problems = [];
const browser = await chromium.launch({ executablePath: chromiumPath(), args: FLAGS, ignoreDefaultArgs: ['--headless'], headless: false });
async function look(size, lang, mode) {
  const [width, height, deviceScaleFactor] = SIZES[size], name = [size, lang, mode].join('-');
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: size !== 'desktop' && size !== 'wide', reducedMotion: mode === 'calm' ? 'reduce' : 'no-preference' });
  const page = await context.newPage(), blocked = mode === 'blocked';
  page.on('console', (m) => { if (m.type() === 'error' && !(blocked && /ERR_FAILED/.test(m.text()))) problems.push(`${name}: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => problems.push(`${name}: ${String(e).slice(0, 200)}`));
  if (blocked) await page.route(/cutout/, (r) => r.abort());
  await page.goto(`${site.url}how/?lang=${lang}${mode === 'webgl' ? '&webgl' : ''}${hash}`);
  const count = await page.locator(stops).count(), shots = [];
  for (let i = 0; i < count; i++) {
    await page.locator(stops).nth(i).evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY, behavior: 'instant' }));
    await page.waitForTimeout(i ? wait : wait + 2500);
    shots.push(await page.screenshot({ path: join(out, `${name}-${i + 1}.jpg`), type: 'jpeg', quality: 86 }));
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (over > 0) problems.push(`${name}: the page is ${over} px wider than the window`);
  const cols = width > height ? 3 : 5, w = width > height ? 640 : 380, sheet = await context.newPage();
  await sheet.setViewportSize({ width: cols * w + (cols + 1) * 8, height: 400 });
  await sheet.setContent(`<body style="margin:8px;background:#222;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:8px">${shots.map((s) => `<img style="width:100%" src="data:image/jpeg;base64,${s.toString('base64')}">`).join('')}`);
  await sheet.screenshot({ path: join(out, `sheet-${name}.jpg`), type: 'jpeg', quality: 80, fullPage: true });
  await context.close();
  console.log(name, count, 'chapters');
}
try {
  const jobs = sizes.flatMap((s) => langs.flatMap((l) => modes.map((m) => [s, l, m])));
  // Two at a time: more, and the animals would wait for each other.
  await Promise.all([0, 1].map(async () => { for (let job; (job = jobs.shift());) await look(...job); }));
} finally { await browser.close(); site.close(); }
if (problems.length) { console.log([...new Set(problems)].join('\n')); process.exitCode = 1; }
