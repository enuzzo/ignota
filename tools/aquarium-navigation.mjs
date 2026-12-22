// End-to-end browser checks for the specimen, gallery and living aquarium.
// Usage: node tools/aquarium-navigation.mjs [url] [webgpu|webgl2] [mouse|touch]
// The parts are independent: run them as parallel processes to save time.
// Use an isolated Chromium with a temporary profile. Playwright owns the
// profile and sends Browser.close on shutdown, including failed test runs.
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { tanks } from '../src/aquarium/scapes/list.ts';

const base = new URL(process.argv[2] || 'http://localhost:4286/');
const clones = () => {
  const path = join(tmpdir(), '../X');
  return existsSync(path) ? readdirSync(path).filter((n) => n.includes('code_sign_clone')) : [];
};
const before = clones();
function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  if (!existsSync(cache)) throw Error('No Playwright Chromium installation found');
  return readdirSync(cache)
    .filter((n) => /^chromium-\d+$/.test(n))
    .sort()
    .reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    .find((p) => existsSync(p));
}

const errors = [];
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
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
async function exercise(backend, touch) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1130, height: 675 };
  const page = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch, locale: 'it-IT' });
  // A cold visit to the live site also downloads the modules.
  page.setDefaultTimeout(base.hostname === 'localhost' ? 13000 : 40000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    window.levels = [];
    window.addEventListener(
      'progress',
      (event) => {
        if (event.target?.id === 'genesis') window.levels.push(event.detail);
      },
      true
    );
    window.addEventListener(
      'ready',
      (event) => {
        if (event.target?.id === 'genesis') window.levels.push(100);
      },
      true
    );
  });
  const wait = (ms) => page.waitForTimeout(ms);
  const click = async (selector) => (touch ? page.locator(selector).tap() : page.locator(selector).click());
  const key = (code) => page.keyboard.press(code);
  const hold = async (code, time = 460) => {
    await page.keyboard.down(code);
    await wait(time);
    await page.keyboard.up(code);
    await wait(230);
  };
  const go = async (query) => {
    const u = new URL(query, base);
    if (backend === 'webgl2') u.searchParams.set('webgl', '');
    await page.goto(u.href, { waitUntil: 'domcontentloaded' });
  };
  const ready = async (type) => {
    await page.waitForFunction(
      (type) => window.__ignota && !document.getElementById('genesis') && !!window.__ignota.view === (type === 'tank'),
      type
    );
    const status = await page.evaluate(() => [window.__ignota.backend(), window.levels]);
    assert.equal(status[0], backend);
    // Initial shader compilation can outlast the toolbar's inactivity timer.
    if (type === 'tank') {
      if (!touch) await page.mouse.move(4, 4);
      else if (await page.locator('body.immersed').count()) await page.touchscreen.tap(4, 4);
      await page.locator('body:not(.immersed)').waitFor();
    }
    assert.equal(status[1].at(-1), 100);
    assert(status[1].length >= 3 && status[1].every((v, i, a) => !i || v >= a[i - 1]));
  };
  const mode = async (value) => page.waitForFunction((m) => window.__ignota?.view?.mode === m, value);
  const state = async () =>
    page.evaluate(() => {
      const a = window.__ignota,
        c = a.camera(),
        p = a.view.pilot;
      return {
        mode: a.view.mode,
        forward: p.forward,
        manual: p.manual,
        heading: p.heading,
        pitch: p.inclination,
        pos: c.position.toArray(),
        angle: c.quaternion.toArray(),
        fov: c.fov,
        zoom: a.view.zoom,
        follow: new URL(location.href).searchParams.get('follow'),
        riders: a.residents.length,
      };
    });
  const library = async (pageName, n) => {
    const dialog = page.locator('#aquatic-atlas[open][data-page="' + pageName + '"]');
    await dialog.waitFor();
    const plates = dialog.locator('.print');
    assert.equal(await plates.count(), n);
    await plates.evaluateAll((cards) => Promise.all(cards.map((b) => b.querySelector('img').decode())));
    const heading = { gallery: 'Acquari', atlas: 'Indice naturale', screens: 'Sfondi' }[pageName];
    assert.equal(await dialog.locator('h1').textContent(), heading);
  };
  // One action, then a new page. The marker tells it from the page being left.
  const travel = async (selector, type, name) => {
    await page.evaluate(() => (window.leaving = true));
    await click(selector);
    await page.waitForFunction(() => !window.leaving);
    await ready(type);
    if (name) assert.equal(await page.locator('#tank-name').textContent(), name);
    assert.equal(await page.locator('body > nav .places [aria-current]').getAttribute('id'), type === 'tank' ? 'enter-tank' : 'to-specimen');
    return new URL(page.url()).searchParams;
  };
  // Every way out is on screen, large enough for a thumb, and clear of its neighbours.
  const legible = async (...groups) => {
    const report = await page.evaluate((groups) => {
      const box = (el) => el.getBoundingClientRect();
      const seen = (selector) => [...document.querySelectorAll(selector)].filter((el) => box(el).width);
      const problems = [];
      const row = document.querySelector('#dock .row');
      for (const b of groups.flatMap((g) => seen(g + ' button'))) {
        const r = box(b);
        // The rest of the row is a swipe away. The open tank must be whole.
        if (b.parentElement === row && !b.hasAttribute('aria-current') && (r.left < box(row).left || r.right > box(row).right)) continue;
        if (b.parentElement === row && (r.left < box(row).left - 0.5 || r.right > box(row).right + 0.5)) problems.push([b.dataset.tank, 'cut']);
        if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.width < 40 || r.height < 40)
          problems.push([b.id || b.textContent, innerWidth, innerHeight, r.left, r.top, r.width, r.height]);
      }
      const parts = groups.flatMap((g) => seen(g).map((el) => [g, box(el)]));
      parts.forEach(([a, r], i) =>
        parts.slice(i + 1).forEach(([b, t]) => {
          if (r.left < t.right - 1 && t.left < r.right - 1 && r.top < t.bottom - 1 && t.top < r.bottom - 1)
            problems.push([a, 'over', b, innerWidth, innerHeight]);
        })
      );
      return problems;
    }, groups);
    assert.deepEqual(report, []);
  };
  const threeMoves = async () => {
    await go('?biome=aquatic#100405');
    await ready('specimen');
    assert.equal(await page.locator('#enter-tank').textContent(), 'Acquari');
    await travel('#enter-tank', 'tank', 'Iwagumi');
    await travel('[data-tank=sanzon]', 'tank', 'Sanzon');
    assert((await travel('[data-tank=vespera]', 'tank', 'Vespera')).has('alien'));
    assert((await travel('[data-tank=thalassa]', 'tank', 'Thalassa')).has('alien'));
    assert((await travel('[data-tank=galene]', 'tank', 'Galene')).has('alien'));
    // A name brings its part of the row into view. The lit one holds the open tank.
    assert.equal(await page.locator('#dock .shores [aria-current]').getAttribute('data-shore'), 'ignota');
    await click('[data-shore=fresh]');
    await page.waitForFunction(() => document.querySelector('#dock .row').scrollLeft < 2);
    assert(!(await travel('[data-tank=reef]', 'tank', 'Corallium')).has('alien'));
    for (const [id, name] of [['mori', 'Mori'], ['gorgonia', 'Gorgonia'], ['izumi', 'Izumi']]) {
      assert(!(await travel(`[data-tank=${id}]`, 'tank', name)).has('alien'));
      assert.equal(await page.locator('#dock .tank[aria-current]').getAttribute('data-tank'), id);
      await legible('#places', '#dock');
    }
    await travel('[data-tank=ryuboku]', 'tank', 'Ryuboku');
    await travel('#to-specimen', 'specimen');
    assert.equal(new URL(page.url()).hash, '#100405');
    await travel('#enter-tank', 'tank', 'Ryuboku');
  };
  // The whole of stocking: a mix, live, that the link carries; emptying, its undo, and the way back home.
  const stocking = async () => {
    await go('?aquarium&scape=ryuboku');
    await ready('tank');
    await page.evaluate(() => (window.staying = true));
    const card = (id) => `#shelf [data-id=${id}] `;
    const count = (id) => page.locator(card(id) + 'output').textContent();
    const query = () => new URL(page.url()).searchParams;
    const here = (test) => page.waitForFunction(`(${test})(__ignota.school.census())`);
    await click('#fish-control');
    await legible('#shelf .cap', '#feed', '#waterline', '#places');
    const before = Number(await count('rummy'));
    await click('#empty-tank');
    assert.equal(query().get('pop'), '');
    assert.equal(query().get('shrimp') + query().get('snails') + query().get('stock'), '00');
    await here('(c) => !Object.keys(c).length');
    await click('#empty-tank');
    assert.equal(Number(await count('rummy')), before);
    assert(!query().has('pop'));
    await click('#empty-tank');
    for (const id of ['discus', 'danio', 'danio', 'oto']) await click(card(id) + '.portrait');
    await click(card('oto') + '.less');
    await here('(c) => c.discus === 2 && c.danio === 16 && !c.oto');
    assert.equal(query().get('pop'), 'discus:2,danio:16');
    // The button is there only where somebody eats.
    if (await page.locator('#feed').isVisible()) for (let i = 0; i < 3; i++) await click('#feed');
    const heard = await page.locator('#sound').getAttribute('aria-pressed');
    await click('#sound');
    await page.waitForFunction((was) => document.querySelector('#sound').getAttribute('aria-pressed') !== was, heard);
    assert(await page.evaluate(() => window.staying), 'stocking must not reload the page');
    await page.reload();
    await ready('tank');
    await here('(c) => c.discus === 2 && c.danio === 16');
    await click('#fish-control');
    await click('#own-community');
    await here('(c) => c.angel > 0 && !c.danio');
    assert(!query().has('pop'));
    // An emptied tank stays empty, and opens with the shelf.
    await click('#empty-tank');
    await page.reload();
    await ready('tank');
    await page.locator('#shelf.vacant').waitFor();
    await click('#own-community');
  };
  const drag = async (sx, sy, x, y) => {
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 13 });
    await page.mouse.up();
    await wait(660);
  };

  try {
    if (touch) {
      await threeMoves();
      await go('?aquarium&scape=ryuboku&pov&fish=300');
      await ready('tank');
      await mode('pov');
      const ds = await page.context().newCDPSession(page);
      const act = async (type, ...touchPoints) => ds.send('Input.dispatchTouchEvent', { type, touchPoints });
      const finger = (id, x, y) => ({ id, x, y, force: 1, radiusX: 5, radiusY: 5 });
      const left = finger(1, 87, 570),
        right = finger(2, 337, 371);
      const before = await state();
      await act('touchStart', left);
      await act('touchStart', left, right);
      for (let i = 1; i <= 10; i++)
        await act('touchMove', finger(1, left.x + i * 2, left.y - i * 6), finger(2, right.x - i * 6, right.y - i * 5));
      await wait(440);
      const steering = await state();
      assert(steering.forward > 0.5 && steering.manual && distance(steering.pos, before.pos) > 0.12);
      assert(steering.pitch > before.pitch + 0.08);
      await act('touchEnd');
      assert.equal((await state()).forward, 0);
      await click('#schooling');
      assert(!(await state()).manual);
      await click('#inside-camera-menu');
      await click('[data-mode="free"]');
      await mode('free');
      const fov = (await state()).fov;
      await act('touchStart', finger(3, 222, 390));
      await act('touchStart', finger(3, 222, 390), finger(4, 277, 390));
      for (let i = 1; i <= 8; i++) await act('touchMove', finger(3, 222 - i * 3, 390), finger(4, 277 + i * 10, 390));
      await act('touchEnd');
      await wait(420);
      assert((await state()).fov < fov * 0.7);
      await click('#animal button:first-child');
      await mode('front');
      const sizes = [[320, 568], [375, 667], [390, 844], [430, 932], [545, 844], [768, 1024], [844, 390], [932, 430]];
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await wait(120);
        await legible('#places', '#dock', '#waterline', '#feed');
        await click('#fish-control');
        await legible('#places', '#shelf .cap', '#waterline', '#feed');
        await click('#fish-control');
      }
      await page.setViewportSize(viewport);
      await stocking();
      await go('?aquarium&scape=ryuboku&focus=crystal-red&fish=0');
      await ready('tank');
      await mode('orbit');
      await wait(770);
      const initial = await state();
      await act('touchStart', finger(1, 143, 382));
      await act('touchStart', finger(1, 143, 382), finger(2, 247, 382));
      for (let i = 1; i <= 8; i++) await act('touchMove', finger(1, 143 - 12*i, 382), finger(2, 247 + 12*i, 382));
      await act('touchEnd');
      await wait(580);
      assert((await state()).zoom > initial.zoom * 1.9);
      assert.equal(await page.evaluate(() => window.__ignota.view.moving?.kind), 'shrimp');
      console.log(backend, 'three moves, two thumbs, pinch, touch controls, eight sizes, tracked macro pinch');
      return;
    }
    await threeMoves();
    for (const [width, height] of [[1440, 900], [1920, 1080], [1024, 768], [1280, 600]]) {
      await page.setViewportSize({ width, height });
      await wait(120);
      await legible('#places', '#dock', '#waterline', '#tank-name', '#feed');
    }
    await go('?biome=aquatic#100405');
    await ready('specimen');
    for (const [width, height] of [[390, 844], [320, 568], [375, 667], [768, 1024], [844, 390], [1130, 675], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await wait(120);
      await legible('#tank-entry', '#label', '#readout');
    }
    await page.setViewportSize(viewport);
    assert(await page.locator('#stock-tank').isVisible());
    await go('?aquarium&gallery#100405');
    await library('gallery', tanks.length);
    await travel('.print[data-id=ryuboku]', 'tank', 'Ryuboku');
    assert.equal((await state()).riders, 0);
    await click('#camera-menu');
    await click('#backdrops');
    await library('screens', 7);
    await click('.print[data-id=midnight]');
    assert.equal(new URL(page.url()).searchParams.get('bg'), 'midnight');
    await click('#camera-menu');
    await click('[data-mode=orbit]');
    await mode('orbit');
    await wait(730);
    const initialOrbit = await state();
    assert(distance(initialOrbit.angle, [0, 0, 0, 1]) < 1e-5, 'orbit should start at the current heading');
    await drag(916, 341, 498, 341);
    const side = await state();
    await drag(916, 341, 498, 341);
    const rear = await state();
    assert(side.pos[0] > 19 && rear.pos[2] < -19);
    assert(Math.abs(side.fov - rear.fov) < 0.01, 'horizontal orbit must preserve focal length');
    await key('r');
    await mode('front');
    await wait(850);
    assert(distance((await state()).pos, [0, 0, 42]) < 1e-5);
    assert(!new URL(page.url()).searchParams.has('view'));
    await key('o');
    await wait(860);
    const angled = await state();
    await drag(695, 334, 356, 425);
    const moved = await state();
    assert(distance(moved.angle, angled.angle) > 0.1);
    await page.mouse.wheel(0, -280);
    await wait(530);
    assert((await state()).zoom > 1.45);
    const dolly = await state();
    await page.keyboard.down('Shift');
    await drag(430, 320, 604, 340);
    await page.keyboard.up('Shift');
    assert(distance((await state()).pos, dolly.pos) > 0.3);
    await key('v');
    await mode('free');
    const entering = await state();
    await hold('w');
    assert(distance((await state()).pos, entering.pos) > 0.1);
    await drag(750, 366, 443, 286);
    const looking = await state();
    await page.mouse.move(2, 2);
    await wait(470);
    const still = await state();
    assert(Math.abs(still.heading - looking.heading) < 0.002);
    assert(Math.abs(still.pitch - looking.pitch) < 0.002);
    await click('#inside-camera-menu');
    await click('#backdrops');
    await library('screens', 7);
    const idle = await state();
    await hold('ArrowRight', 260);
    assert(distance(idle.pos, (await state()).pos) < 0.002);
    await key('Escape');
    await page.locator('#aquatic-atlas').waitFor({ state: 'detached' });
    await mode('free');
    await key('0');
    await mode('front');
    await wait(900);
    const spot = await page.evaluate(() => {
      const a = window.__ignota;
      const position = a.school.fish
        .find((f) => f.group.visible)
        .group.position.clone()
        .project(a.camera());
      return [innerWidth * 0.5 * (position.x + 1), innerHeight * 0.5 * (1 - position.y)];
    });
    await page.mouse.click(...spot);
    await page.waitForFunction(() => window.__ignota.view.tracking);
    const picked = (await state()).follow;
    assert(picked);
    await key('v');
    await mode('free');
    await key('Escape');
    await mode('front');
    assert.equal((await state()).follow, picked);
    await click('#onboard');
    await mode('pov');
    await wait(360);
    const ride = await state();
    await page.mouse.move(535, 283);
    await page.mouse.wheel(0, -270);
    await drag(535, 283, 320, 341);
    const look = await state();
    assert(look.fov < ride.fov * 0.85 && !look.manual, JSON.stringify({ride, look}));
    await page.mouse.move(1127, 290);
    await wait(480);
    assert(Math.abs((await state()).heading - look.heading) < 0.002);
    await hold('ArrowLeft');
    assert((await state()).manual);
    await key('Space');
    assert(!(await state()).manual);
    await key('Escape');
    assert.equal((await state()).follow, picked);
    await key('0');
    await click('#index-control');
    await library('atlas', 71);
    await click('nav [data-id=fauna]');
    await click('.print[data-id=crystal-red]');
    await mode('orbit');
    assert.equal(new URL(page.url()).searchParams.get('focus'), 'crystal-red');
    assert.equal(await page.evaluate(() => window.__ignota.view.moving?.kind), 'shrimp');
    await click('#fish-control');
    await click('#shelf [data-id=shrimp] .portrait');
    assert.equal(await page.locator('#shelf [data-id=shrimp] output').textContent(), '12');
    assert.equal(new URL(page.url()).searchParams.get('shrimp'), '12');
    await click('#fish-control');
    await key('0');
    await click('#index-control');
    await library('atlas', 71);
    await click('nav [data-id=bed]');
    await click('.print[data-id=quartz]');
    await page.locator('#aquatic-atlas').waitFor({ state: 'detached' });
    assert.equal(new URL(page.url()).searchParams.get('focus'), 'quartz');
    await key('0');
    await travel('#to-specimen', 'specimen');
    await travel('#stock-tank', 'tank', 'Ryuboku');
    assert.equal((await state()).riders, 1);
    assert.equal(new URL(page.url()).searchParams.get('stock'), '100405');
    await travel('[data-tank=iwagumi]', 'tank', 'Iwagumi');
    await travel('[data-tank=ryuboku]', 'tank', 'Ryuboku');
    assert.equal((await state()).riders, 1);
    assert.equal(new URL(page.url()).searchParams.get('bg'), 'midnight');
    // Twins keep separate residents and backdrops.
    await travel('[data-tank=nemea]', 'tank', 'Nemea');
    assert.equal((await state()).riders, 0);
    await click('#camera-menu');
    await click('#backdrops');
    await library('screens', 7);
    await click('.print[data-id=jade]');
    await travel('[data-tank=ryuboku]', 'tank', 'Ryuboku');
    assert.equal((await state()).riders, 1);
    assert.equal(new URL(page.url()).searchParams.get('bg'), 'midnight');
    await go('?aquarium&scape=ryuboku&fish=84');
    await ready('tank');
    await click('#index-control');
    await click('#aquatic-atlas nav [data-id=fish]');
    await click('.print[data-id=species-angel]');
    await page.waitForURL(/species=angel/);
    await ready('tank');
    // A fish of the right water visits the open tank, whatever its plate was taken in.
    await go('?aquarium&scape=mori&atlas');
    await page.locator('#aquatic-atlas nav [data-id=fish]').click();
    await click('.print[data-id=species-angel]');
    await page.waitForURL(/species=angel/);
    await ready('tank');
    assert.equal(await page.locator('#tank-name').textContent(), 'Mori');
    await go('?aquarium&scape=ryuboku&fish=84');
    await ready('tank');
    await stocking();
    await go('?aquarium&scape=reef&fish=0&stock=&view=orbit');
    await ready('tank');
    await click('#camera-menu');
    assert(await page.locator('[data-mode=pov]').isDisabled());
    await click('#camera-menu');
    assert.equal(await page.locator('#shelf :is([data-id=shrimp], [data-id=snails])').count(), 0);
    await key('f');
    await mode('orbit');
    await key('v');
    await mode('free');
    await hold('q', 390);
    const down = await state();
    await hold('e', 500);
    assert((await state()).pos[1] > down.pos[1] + 0.08);
    console.log(backend, 'three moves, splash, gallery, screens, orbit, free, follow, POV, atlas, residents, empty reef');
  } finally {
    await page.close();
  }
}

try {
  for (const backend of ['webgpu', 'webgl2']) {
    if (process.argv[3] && process.argv[3] !== backend) continue;
    for (const touch of [false, true]) {
      if (process.argv[4] && process.argv[4] !== (touch ? 'touch' : 'mouse')) continue;
      await exercise(backend, touch);
    }
  }
} finally {
  await browser.close();
  const extra = clones().filter((n) => !before.includes(n));
  if (extra.length) console.warn('New code_sign_clone:', extra);
  if (errors.length) console.error(errors.slice(0, 3));
}
assert.deepEqual(errors, []);
