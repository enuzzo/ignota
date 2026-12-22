// Photograph the live 3D tanks for the picker and the natural history
// index. Run against npm run dev. Additional arguments are plate ids.
import { mkdirSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const url = new URL(process.argv[2] || 'http://localhost:4286/');
const only = new Set(process.argv.slice(3));
const alien = only.delete('--alien');
const prefix = alien ? 'alien-' : '';
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Expected local Vite dev server');
const wanted = (id) => !only.size || only.has(id);
const output = 'public/aquarium';
const clones = () => {
  const path = join(tmpdir(), '../X');
  return existsSync(path) ? readdirSync(path).filter((n) => n.includes('code_sign_clone')) : [];
};
const before = clones();
function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return readdirSync(cache)
    .filter((n) => /^chromium-\d+$/.test(n))
    .sort()
    .reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    .find((p) => existsSync(p));
}
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath: chromiumPath(),
  args: [
    '--headless=new',
    '--use-mock-keychain',
    '--enable-unsafe-webgpu',
    '--enable-gpu',
    '--use-angle=metal',
    '--ignore-gpu-blocklist',
  ],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, reducedMotion: 'reduce' });
  let failure;
  page.on('pageerror', (e) => {
    failure = e;
  });
  page.on('console', (m) => {
    if (m.type() === 'error') failure = Error(m.text());
  });
  const wait = (ms) => page.waitForTimeout(ms);
  const frames = new Map();
  const shoot = async (id, timeout, quality = 93) => {
    await wait(timeout);
    if (failure) throw failure;
    const data = await page.screenshot({ type: 'jpeg', quality });
    if (data.length < 2300) throw new Error('Empty plate ' + id);
    frames.set(id, data);
    console.log(id, (data.length / 1024).toFixed(1) + ' KiB');
  };
  await page.goto(new URL('?aquarium&scape=iwagumi', url).href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ignota?.view, null, { timeout: 18000 });
  const plates = await page.evaluate(async () => (await import('/src/aquarium/plates.ts')).plates);
  const screens = await page.evaluate(async () => (await import('/src/aquarium/screens.ts')).screenNames);
  const portraits=plates.filter(p=>!alien && p.species && (wanted(p.id)||only.has('--portraits')));
  if(portraits.length){
    await page.setViewportSize({width:640,height:400});
    // Use a blank same-origin document to avoid a second animation loop.
    await page.route('**/portrait.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
    await page.goto(new URL('portrait.html',url).href);
    await page.evaluate(async()=>{window.renderSpecies=await (await import('/tools/aquarium-studio.js')).studio()});
    for(const p of portraits){
      await page.evaluate(id=>window.renderSpecies(id),p.species);
      await shoot(p.id,65);
    }
  }
  for (const layout of ['iwagumi', 'ryuboku', 'sanzon', 'reef', 'galene']) {
    if (!alien && layout === 'galene') continue;
    const list = alien ? [] : plates.filter((p) => !p.species && p.layout === layout && wanted(p.id));
    if (!list.length && !wanted(layout) && !wanted('screens')) continue;
    await page.setViewportSize({ width: 1280, height: 640 });
    const load = async (extra = '') => {
      await page.goto(new URL('?aquarium&scape=' + layout + '&tier=high' + (alien ? '&alien' : '') + extra, url).href, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__ignota?.view, null, { timeout: 60000 });
      await page.addStyleTag({ content: '#places,#tank-name,#dock,#waterline,#animal,#debug,.version{display:none!important}' });
      await wait(1180);
      // The photographs of the picker are taken once the first pipelines have settled.
      await page.waitForFunction(() => !document.getElementById('genesis'), null, { timeout: 30000 });
    };
    await load();
    if (wanted(layout)) await shoot(prefix + layout, 350);
    if (wanted('screens')) {
      await page.setViewportSize({ width: 864, height: 432 });
      // Pause only the photographer's clock, after the opening shot.
      // All seven frames share pose, position, aperture and illumination.
      const clock = await page.evaluateHandle(() => window.__ignota.pacer.tick);
      try {
        await page.evaluate(() => {
          window.__ignota.pacer.tick = () => 0;
        });
        for (const id of screens) {
          await page.evaluate((id) => document.querySelector('[data-bg="' + id + '"]').click(), id);
          if (!alien || id !== 'natural') await shoot(prefix + layout + '-' + id, 132, 89);
        }
      } finally {
        await page.evaluate((tick) => {
          window.__ignota.pacer.tick = tick;
          document.querySelector('[data-bg="natural"]').click();
        }, clock);
        await clock.dispose();
      }
    }
    if (!list.length) continue;
    await page.setViewportSize({ width: 576, height: 360 });
    if (list.some((p) => p.at)) {
      await page.evaluate(() => {
        const amount = document.getElementById('fish-count');
        amount.value = '0';
        amount.dispatchEvent(new Event('input'));
      });
      for (const p of list)
        if (p.at) {
          await page.evaluate((p) => window.__ignota.show(p), p);
          await shoot(p.id, 1130);
        }
    }
    for (const p of list)
      if (p.micro) {
        await load('&fish=0&focus=' + p.id);
        await shoot(p.id, 330);
      } else if (!p.at) {
        await load('&fish=1&follow=1');
        await shoot(p.id, 260);
      }
  }
  for (const [id, data] of frames) writeFileSync(join(output, id + '.jpg'), data);
} finally {
  await browser.close();
  const extra = clones().filter((s) => !before.includes(s));
  if (extra.length) console.warn('New code_sign_clone:', extra);
}
