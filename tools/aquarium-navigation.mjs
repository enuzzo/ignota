// End-to-end browser checks for the creature, the doors, the drawer, the wall and the living aquarium.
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
const families = 50;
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
    const heading = { atlas: 'Natural history', screens: 'Backgrounds' }[pageName];
    assert.equal(await dialog.locator('h1').textContent(), heading);
  };
  // One action, then a new page. The marker tells it from the page being left.
  const travel = async (selector, type, name) => {
    await page.evaluate(() => (window.leaving = true));
    await click(selector);
    await page.waitForFunction(() => !window.leaving);
    await ready(type);
    if (name) assert.equal(await page.locator('#tank-name').textContent(), name);
    return new URL(page.url()).searchParams;
  };
  // A photograph of the drawer, or of the wall when it is of another kind.
  const pick = async (id, type = 'tank', name = tanks.find((t) => t.id === id)?.name) => {
    // The settings stand in the drawer's place: closed first, as a person would.
    if (await page.locator('#tuning').isVisible()) await click('#tune');
    if (await page.locator(`#strip [data-id=${id}]`).count()) return travel(`#strip [data-id=${id}]`, type, name);
    await click('#all');
    return travel(`#wall [data-id=${id}]`, type, name);
  };
  const menu = async (side) => {
    await click(`[data-side=${side}]`);
    await page.locator('#menu').waitFor();
    // Drawn, not an empty card.
    await page.waitForFunction(() => {
      const all = [...document.querySelectorAll('#menu canvas')];
      return all.length === 3 && all.every((c) => c.width > 99 && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v));
    });
    await legible('#doors', '#corner');
    // On a phone the way to the story is a card too: its words have no room in the bar.
    const cards = await page.locator('#menu .card').evaluateAll((all) => all.filter((b) => b.offsetWidth).map((b) => {
      const r = b.getBoundingClientRect(), words = [...b.querySelectorAll('b, small')].every((e) => e.getBoundingClientRect().right < r.right && e.getBoundingClientRect().left > r.left);
      return words && r.left >= 0 && r.right <= innerWidth && r.height > 60;
    }));
    assert.deepEqual(cards, Array(touch ? 5 : 4).fill(true));
  };
  const wall = async (n) => {
    const dialog = page.locator('#wall');
    await dialog.waitFor();
    assert.equal(await dialog.locator('.version').count(), 1);
    await page.waitForFunction((n) => document.querySelectorAll('#wall .tile:not(.off)').length === n, n);
  };
  // Every way out is on screen, large enough for a thumb, and clear of its neighbours.
  const legible = async (...groups) => {
    const report = await page.evaluate((groups) => {
      const box = (el) => el.getBoundingClientRect();
      const seen = (selector) => [...document.querySelectorAll(selector)].filter((el) => box(el).width && getComputedStyle(el).visibility !== 'hidden');
      const problems = [];
      for (const b of groups.flatMap((g) => seen(g + ' button'))) {
        const r = box(b);
        // The rest of a line is a swipe away. The present place and its world must be whole.
        const line = b.parentElement, cut = line.matches('.row, .words') && (r.left < box(line).left - 0.5 || r.right > box(line).right + 0.5);
        if (cut && !b.hasAttribute('aria-current') && b.getAttribute('aria-pressed') !== 'true') continue;
        if (cut) problems.push([b.textContent, 'cut']);
        if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.width < 40 || r.height < 40)
          problems.push([b.id || b.textContent, innerWidth, innerHeight, r.left, r.top, r.width, r.height]);
      }
      // A name that takes the whole line runs behind the buttons: there its letters are what must stay clear.
      const parts = groups.flatMap((g) => seen(g).map((el) => [g, box(el.closest('.wide')?.querySelector('#name, span') ?? el)]));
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
  // Open or closed, the way to everything stands beside the big buttons, as large as they are.
  const shut = async (name) => {
    const closed = () => page.evaluate(() => document.body.classList.contains('folded')), began = await closed();
    if (!began) await click('#fold');
    await page.waitForFunction(() => document.querySelector('#acts > #fold + #all') && !document.body.classList.contains('sliding'));
    await legible('#doors', '#corner', name, '#acts');
    const row = await page.evaluate(() => [...document.querySelectorAll('#acts > button')].map((b) => b.getBoundingClientRect().height));
    assert.equal(new Set(row).size, 1);
    assert(await page.evaluate(() => document.querySelector('#strip').getBoundingClientRect().height < 48));
    if (!began) await click('#fold');
    if (!began) await page.waitForFunction(() => !document.body.classList.contains('folded') && !document.body.classList.contains('sliding'));
  };
  const strolling = async () => {
    await go('?biome=aquatic#100405');
    await ready('specimen');
    // Another draw, by the big button and by Space, without a new page.
    for (const act of [() => click('#new'), () => key('Space')]) {
      const was = page.url();
      await act();
      await page.waitForFunction((was) => location.href !== was, was);
    }
    // The door to the creatures: Escape and a touch outside close it, a kind draws one of its own.
    await menu('creatures');
    await key('Escape');
    assert(!(await page.locator('#menu').isVisible()));
    await menu('creatures');
    await page.mouse.click(viewport.width / 2, viewport.height - 6);
    assert(!(await page.locator('#menu').isVisible()));
    await menu('creatures');
    await click('#menu [data-world=aquatic]');
    await page.waitForFunction(() => document.querySelector('#strip [data-id=ammonite]'));
    assert(!(await page.locator('#menu').isVisible()));
    // The third door: every tip has its scene, Escape closes, a tip does what it says.
    const guide = async () => {
      await click('#doors .ask');
      await page.locator('#guide[open]').waitFor();
    };
    await guide();
    assert.equal(await page.locator('#guide [data-try]').count(), (await page.locator('#guide [data-scene]').count()) - 1);
    await click('#guide [data-to=made]');
    await page.waitForFunction(() => document.querySelector('#guide [data-to=made]').ariaCurrent === 'true');
    await key('Escape');
    await page.locator('#guide').waitFor({ state: 'detached' });
    // Twice in a row is still one guide.
    await page.evaluate(() => { const b = document.querySelector('#doors .ask'); b.click(); b.click(); });
    await page.locator('#guide[open]').waitFor();
    assert.equal(await page.locator('#guide').count(), 1);
    await key('Escape');
    await page.locator('#guide').waitFor({ state: 'detached' });
    await guide();
    const before = page.url();
    await click('#guide [data-try=another]');
    await page.waitForFunction((was) => location.href !== was, before);
    // The welcome: asked for by the link, gone after one touch.
    await go('?welcome#100405');
    await ready('specimen');
    await click('#welcome #enter');
    await page.waitForFunction(() => !document.querySelector('#welcome') && localStorage.getItem('ignota.welcomed'));
    // An address that asks for it greets at every load: on without it.
    await go('?biome=aquatic#100405');
    await ready('specimen');
    // An Italian browser reads English like everybody else, until it asks for Italian.
    const spoken = () => page.evaluate(() => [document.documentElement.lang, document.querySelector('.door span').textContent]);
    assert.deepEqual(await spoken(), ['en', 'Creatures']);
    await go('?biome=aquatic&lang=it#100405');
    await ready('specimen');
    assert.deepEqual(await spoken(), ['it', 'Creature']);
    await go('?biome=aquatic#100405');
    await ready('specimen');
    await click('#strip [data-id=ammonite]');
    await page.waitForFunction(() => document.querySelector('#strip .tile[aria-current]')?.dataset.id === 'ammonite');
    // The drawer: folded it stays folded, and the subject gets its room.
    const high = () => page.evaluate(() => document.querySelector('#strip').getBoundingClientRect().height);
    const tall = await high();
    await click('#fold');
    await page.waitForFunction((tall) => document.querySelector('#strip').getBoundingClientRect().height < tall / 2, tall);
    assert.equal(await page.locator('#fold').getAttribute('aria-expanded'), 'false');
    await page.reload();
    await ready('specimen');
    assert((await high()) < tall / 2);
    // The button of the drawer is as large as the die.
    await shut('#label h1');
    await click('#all');
    await wall(tanks.length + families);
    await click('#leave');
    await page.locator('#wall').waitFor({ state: 'detached' });
    await click('#fold');
    await page.waitForFunction((tall) => document.querySelector('#strip').getBoundingClientRect().height === tall, tall);
    await click('#fold');
    await page.waitForFunction((tall) => document.querySelector('#strip').getBoundingClientRect().height < tall / 2, tall);
    await click('#fold');
    await page.waitForFunction((tall) => document.querySelector('#strip').getBoundingClientRect().height === tall, tall);
    // A family by hand: always one of that family, and the old narrowing of the link is over.
    await click('#strip [data-id=ammonite]');
    await page.waitForFunction(() => document.querySelector('#strip .tile[aria-current]')?.dataset.id === 'ammonite');
    assert(!new URL(page.url()).searchParams.has('biome'));
    const creature = page.url();
    await pick('iwagumi');
    await pick('sanzon');
    for (const id of ['vespera', 'thalassa', 'galene']) assert((await pick(id)).has('alien'));
    // The door to the tanks: a kind opens one of its own, and brings the folded drawer back with it.
    await click('#fold');
    await menu('tanks');
    assert.equal(await page.locator('#menu [aria-current]').getAttribute('data-world'), 'ignota');
    await travel('#menu [data-world=fresh]', 'tank');
    assert.equal(await page.locator('#strip .tile').count(), tanks.filter((t) => t.kind === 'fresh').length);
    assert.equal(await page.locator('#strip .tile[aria-current]').count(), 1);
    assert.equal(await page.locator('#fold').getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('.door[aria-current]').getAttribute('data-side'), 'tanks');
    // A surprise: another tank, whichever.
    const last = page.url();
    await menu('tanks');
    await travel('#menu .any', 'tank');
    assert.notEqual(page.url(), last);
    // A tap on the tank that is open leads nowhere: when the surprise was the first of them, go the other way round.
    const round = ['reef', 'mori', 'gorgonia', 'izumi'];
    if (new URL(page.url()).searchParams.get('scape') === round[0]) round.reverse();
    for (const id of round) {
      assert(!(await pick(id)).has('alien'));
      assert.equal(await page.locator('#strip .tile[aria-current]').getAttribute('data-id'), id);
      await legible('#doors', '#corner', '#strip', '#tank-name', '#acts');
    }
    // The die beside the name: another of the same kind. Closed, the drawer shows a few of the others and counts them.
    const kin = tanks.filter((t) => t.kind === 'fresh').length;
    await travel('#another', 'tank');
    const [next, scape] = await page.evaluate(() => [document.querySelector('#strip .tile[aria-current]').dataset.id, document.querySelectorAll('#strip .tile').length]);
    assert.notEqual(next, round.at(-1));
    assert.equal(scape, tanks.filter((t) => t.kind === tanks.find((t) => t.id === next).kind).length);
    await pick('mori');
    await click('#fold');
    await page.waitForFunction(() => !document.body.classList.contains('sliding'));
    assert.match(await page.locator('#fold').textContent(), new RegExp(`${kin - 1} more`));
    assert.equal(await page.locator('#fold img').count(), 3);
    await legible('#doors', '#corner', '#tank-name', '#acts');
    await click('#fold');
    await page.waitForFunction(() => !document.body.classList.contains('sliding'));
    await pick('ryuboku');
    // The wall: worlds, a filter within one, and a creature chosen there.
    await click('#all');
    await wall(tanks.length + families);
    await click('#wall [data-world=aquatic]');
    const swimmers = await page.locator('#wall .tile:not(.off)').count();
    await click('#wall [data-fact=eyes]');
    const eyed = await page.locator('#wall .tile:not(.off)').count();
    assert(eyed > 0 && eyed < swimmers);
    await click('#leave');
    await page.locator('#wall').waitFor({ state: 'detached' });
    await click('#all');
    await wall(tanks.length + families);
    await travel('#wall [data-id=ammonite]', 'specimen');
    assert.notEqual(page.url(), creature);
    await pick('ryuboku');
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
    await shelf();
    await legible('#shelf .cap', '#acts', '#doors', '#corner', '#tank-name');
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
    await shelf();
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
  const tuning = async (selector) => {
    await click('#tune');
    await click(selector);
  };
  const shelf = () => click('#choose');
  const drag = async (sx, sy, x, y) => {
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 13 });
    await page.mouse.up();
    await wait(660);
  };

  try {
    if (touch) {
      await strolling();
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
      await tuning('#camera-menu');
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
        await legible('#doors', '#corner', '#strip', '#tank-name', '#acts');
        await shut('#tank-name');
        await shelf();
        await legible('#doors', '#corner', '#shelf .cap', '#tank-name', '#acts');
        await click('#choose');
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
      console.log(backend, 'doors, drawer, wall, two thumbs, pinch, touch controls, eight sizes, tracked macro pinch');
      return;
    }
    await strolling();
    for (const [width, height] of [[1440, 900], [1920, 1080], [1024, 768], [1280, 600]]) {
      await page.setViewportSize({ width, height });
      await wait(120);
      await legible('#doors', '#corner', '#strip', '#tank-name', '#acts');
    }
    await go('?biome=aquatic#100405');
    await ready('specimen');
    for (const [width, height] of [[390, 844], [320, 568], [375, 667], [768, 1024], [844, 390], [1130, 675], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await wait(120);
      await legible('#doors', '#corner', '#label h1', '#acts', '#strip');
      await shut('#label h1');
    }
    await page.setViewportSize(viewport);
    await click('#tune');
    assert(await page.locator('#stock-tank').isVisible());
    await go('?aquarium&gallery#100405');
    await wall(tanks.length + families);
    await travel('#wall [data-id=ryuboku]', 'tank', 'Ryuboku');
    assert.equal((await state()).riders, 0);
    await tuning('#backdrops');
    await library('screens', 7);
    await click('.print[data-id=midnight]');
    assert.equal(new URL(page.url()).searchParams.get('bg'), 'midnight');
    await tuning('#camera-menu');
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
    // From the front, straight on, as high as the window of the sheet asks (`stand` in aquarium/view.ts).
    const [x, y, z] = (await state()).pos;
    assert(Math.hypot(x, z - 42) < 1e-5 && Math.abs(y) < 0.8);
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
    await tuning('#backdrops');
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
    await tuning('#index-control');
    await library('atlas', 82);
    await click('nav [data-id=fauna]');
    await click('.print[data-id=crystal-red]');
    await mode('orbit');
    assert.equal(new URL(page.url()).searchParams.get('focus'), 'crystal-red');
    assert.equal(await page.evaluate(() => window.__ignota.view.moving?.kind), 'shrimp');
    await shelf();
    await click('#shelf [data-id=shrimp] .portrait');
    assert.equal(await page.locator('#shelf [data-id=shrimp] output').textContent(), '12');
    assert.equal(new URL(page.url()).searchParams.get('shrimp'), '12');
    await click('#choose');
    await key('0');
    await tuning('#index-control');
    await library('atlas', 82);
    await click('nav [data-id=bed]');
    await click('.print[data-id=quartz]');
    await page.locator('#aquatic-atlas').waitFor({ state: 'detached' });
    assert.equal(new URL(page.url()).searchParams.get('focus'), 'quartz');
    await key('0');
    await go('#100405');
    await ready('specimen');
    await click('#tune');
    await travel('#stock-tank', 'tank', 'Ryuboku');
    assert.equal((await state()).riders, 1);
    assert.equal(new URL(page.url()).searchParams.get('stock'), '100405');
    await pick('iwagumi');
    await pick('ryuboku');
    assert.equal((await state()).riders, 1);
    assert.equal(new URL(page.url()).searchParams.get('bg'), 'midnight');
    // Twins keep separate residents and backdrops.
    await pick('nemea');
    assert.equal((await state()).riders, 0);
    await tuning('[data-bg=jade]');
    assert.equal(new URL(page.url()).searchParams.get('bg'), 'jade');
    await pick('ryuboku');
    assert.equal((await state()).riders, 1);
    assert.equal(new URL(page.url()).searchParams.get('bg'), 'midnight');
    await go('?aquarium&scape=ryuboku&fish=84');
    await ready('tank');
    await tuning('#index-control');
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
    await tuning('#camera-menu');
    assert(await page.locator('[data-mode=pov]').isDisabled());
    await click('#tune');
    assert.equal(await page.locator('#shelf :is([data-id=shrimp], [data-id=snails])').count(), 0);
    await key('f');
    await mode('orbit');
    await key('v');
    await mode('free');
    await hold('q', 390);
    const down = await state();
    await hold('e', 500);
    assert((await state()).pos[1] > down.pos[1] + 0.08);
    console.log(backend, 'doors, drawer, wall, splash, screens, orbit, free, follow, POV, atlas, residents, empty reef');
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
