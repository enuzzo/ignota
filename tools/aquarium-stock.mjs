// Does a running tank take new fish without a hitch? Real clock, real GPU.
// Every step below changes who lives there. The longest gap between frames
// while it happens is the figure that matters. Needs a served build.
//
//   node tools/aquarium-stock.mjs <base url> [query] [folder for pictures]
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const [base, query = 'scape=ryuboku', folder] = process.argv.slice(2);
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = [chromium.executablePath(), ...(existsSync(cache) ? readdirSync(cache) : [])
  .filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
  .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))].find((p) => existsSync(p));
const browser = await chromium.launch({
  executablePath, headless: true,
  args: ['--headless=new', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--use-mock-keychain'],
});
const reef = query.includes('reef');
const first = reef ? { chromis: 30, clown: 6, regal: 2 } : { rummy: 30, danio: 14, barb: 9 };
const second = reef ? { chromis: 30, mandarin: 2, purple: 3, gramma: 6 } : { rummy: 30, boesemani: 10, loach: 5, betta: 1 };
const steps = [
  ['three species, one of them new', first, 4500],
  ['two leave, three new ones come', second, 5500],
  ['quick clicks', first, 250],
  ['quick clicks', second, 250],
  ['quick clicks', {}, 700],
  ['back again before they are gone', second, 5000],
  ['empty', {}, 6500],
  ['full', reef ? { chromis: 150, damsel: 60, clown: 30, fire: 30, yellow: 30 } : { rummy: 120, cardinal: 60, cory: 40, hatchet: 40, danio: 40 }, 9000],
];
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
  await page.goto(`${base}?aquarium&tier=high&${query}`);
  await page.waitForFunction(() => window.__ignota?.view, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => {
    let last = performance.now();
    window.__gaps = [];
    const tick = (t) => { window.__gaps.push(t - last); last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const read = () => page.evaluate(() => {
    const gaps = window.__gaps.splice(0).sort((a, b) => a - b);
    const { school, shoal } = window.__ignota;
    const seen = school.fish.filter((f) => f.group.visible);
    return { worst: gaps.at(-1), late: gaps.filter((g) => g > 25).length, frames: gaps.length, seen: seen.length + shoal.fish.filter((f) => f.group.visible).length,
      census: school.census(), small: seen.filter((f) => f.leaving === Infinity && !(f.group.scale.x > 0.5 * f.length)).map((f) => [f.specimen?.id ?? f.kind, +f.group.position.y.toFixed(2)]) };
  });
  await page.waitForTimeout(1500);
  console.log(await page.evaluate(() => window.__ignota.backend()), 'before', JSON.stringify(await read()));
  // A frozen picture has perfect frame times, so compare what is on screen.
  let n = 0, before;
  for (const [name, population, wait] of steps) {
    const ready = await page.evaluate(async (p) => {
      const t = performance.now(), done = window.__ignota.restock(p);
      const direct = performance.now() - t;
      done.then(() => (window.__ready = performance.now() - t));
      return direct;
    }, population);
    if (folder && wait > 1000) { await page.waitForTimeout(900); await page.screenshot({ path: join(folder, `${++n}a.jpg`), type: 'jpeg', quality: 88 }); }
    await page.waitForTimeout(wait);
    const r = await read(), shot = await page.locator('canvas').first().screenshot({ type: 'png' });
    if (before?.equals(shot)) { failed = true; console.log('THE PICTURE IS FROZEN'); }
    before = shot;
    if (folder && wait > 1000) await page.screenshot({ path: join(folder, `${n}b.jpg`), type: 'jpeg', quality: 88 });
    const same = JSON.stringify(Object.entries(r.census).sort()) === JSON.stringify(Object.entries(population).sort());
    if (wait > 1000 && !(same && !r.small.length)) failed = true;
    console.log(`${name.padEnd(32)} worst ${r.worst.toFixed(0)} ms, late ${r.late}/${r.frames}, call ${ready.toFixed(1)} ms, ready ${(await page.evaluate(() => window.__ready ?? -1)).toFixed(0)} ms, seen ${r.seen}, ${wait > 1000 ? (same ? 'as asked' : 'NOT as asked ' + JSON.stringify(r.census)) : ''}${wait > 1000 && r.small.length ? ' SMALL ' + JSON.stringify(r.small) : ''}`);
  }
  // The first pinch ever, in a full tank, then another while they are at it.
  for (const name of ['first pinch, 300 fish', 'second pinch']) {
    await page.evaluate(() => window.__ignota.feed());
    await page.waitForTimeout(5000);
    if (folder) await page.screenshot({ path: join(folder, `${name.split(' ')[0]}.jpg`), type: 'jpeg', quality: 88 });
    const r = await read(), eating = await page.evaluate(() => window.__ignota.school.fish.filter((f) => f.group.visible && f.act === 8).length);
    console.log(`${name.padEnd(32)} worst ${r.worst.toFixed(0)} ms, late ${r.late}/${r.frames}, on their way to a flake ${eating}`);
    if (!eating) failed = true;
  }
  // Follow one that leaves, then one that stays.
  const watched = await page.evaluate(async () => {
    const { school, view, restock } = window.__ignota, wait = (s) => new Promise((d) => setTimeout(d, s * 1000));
    const people = school.census(), id = Object.keys(people)[0];
    const kept = school.fish.findLast((f) => f.group.visible && (f.specimen?.id ?? f.kind) === id);
    view.follow(kept);
    restock({ [id]: 3 });
    await wait(4.5);
    const survived = view.tracking === kept && kept.group.visible;
    restock({});
    await wait(4.5);
    return { survived, released: !view.tracking && view.home };
  });
  console.log('followed fish', JSON.stringify(watched), errors.length ? errors.slice(0, 4) : 'no errors');
  if (!watched.survived || !watched.released || errors.length) failed = true;
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
