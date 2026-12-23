// Full screen lasts from one place to the next, until the person ends it.
// Usage: node tools/aquarium-fullscreen.mjs <url> [webgpu|webgl2] [journeys|memory]
// Real clicks in an isolated Chromium. The two parts can run side by side.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const [base, backend = 'webgpu', part = 'journeys', pictures] = process.argv.slice(2);
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = [chromium.executablePath(), ...(existsSync(cache) ? readdirSync(cache) : [])
  .filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
  .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))].find((p) => existsSync(p));
const browser = await chromium.launch({
  headless: true, executablePath,
  args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1130, height: 675 }, locale: 'it-IT' });
  page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const flag = backend === 'webgl2' ? 'webgl&' : '';
  const full = () => page.evaluate(() => !!document.fullscreenElement);
  /** The page where the living place is: the frame, or the page itself. */
  const place = () => page.frames().find((f) => f.parentFrame() === page.mainFrame()) ?? page.mainFrame();
  /** One place on the page, alive, with its loader gone. */
  const arrived = async () => {
    await page.waitForFunction(() => {
      const frames = document.querySelectorAll('#place');
      const w = frames.length ? frames[0].contentWindow : window;
      if (frames.length > 1 || (frames.length && document.body.children.length > 1)) return false;
      return w.document.readyState === 'complete' && !w.document.getElementById('genesis') && (w.__ignota || w.document.querySelector('#aquatic-atlas[open]'));
    });
    const f = place();
    if (f !== page.mainFrame()) assert.equal(f.url(), page.url(), 'the address bar names the place');
    if (await f.evaluate(() => !!window.__ignota)) assert.equal(await f.evaluate(() => window.__ignota.backend()), backend);
    return f;
  };
  let nudge = 0;
  const click = async (selector) => {
    // Controls sleep while nobody moves.
    await page.mouse.move(500 + (nudge++ % 2) * 9, 300);
    const target = place().locator(selector).filter({ visible: true }).first();
    await target.scrollIntoViewIfNeeded();
    await target.click();
  };
  const mark = () => page.evaluate(() => {
    const frame = document.querySelector('#place');
    (frame ? frame.contentWindow : window).leaving = true;
  });
  const go = async (what, act, check) => {
    await mark();
    await act();
    await page.waitForFunction(() => !(document.querySelector('#place')?.contentWindow ?? window).leaving && !(document.querySelectorAll('#place').length > 1));
    const f = await arrived();
    assert.equal(await full(), true, what + ': full screen is lost');
    if (check) assert.ok(await f.evaluate(check), what);
    console.log(backend, what, '·', decodeURIComponent(page.url()).split('/').pop().slice(0, 70));
  };
  const worlds = { reef: 'sea', iwagumi: 'fresh', ryuboku: 'fresh', sanzon: 'fresh' };
  const tank = (id) => async () => {
    await click(`[data-world="${worlds[id]}"]`);
    await click(`#strip [data-id="${id}"]`);
  };
  const tuning = async (selector) => { await click('#tune'); await click(selector); };
  const inTank = () => !!window.__ignota?.school;
  const inStudio = () => !!document.querySelector('#new') && !!window.__ignota && !window.__ignota.school;

  if (part === 'journeys') {
    // A browser without full screen, like the one of an iPhone, shows no button for it.
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'it-IT' });
    await phone.addInitScript(() => {
      for (const name of ['fullscreenEnabled', 'webkitFullscreenEnabled']) Object.defineProperty(Document.prototype, name, { get: () => false });
    });
    for (const query of ['', 'aquarium&']) {
      await phone.goto(`${base}?${flag}${query}`);
      await phone.waitForFunction(() => window.__ignota && !document.getElementById('genesis'));
      assert.equal(await phone.locator('#tune').isVisible(), true);
      assert.equal(await phone.locator('#full').count(), 0, 'a button that cannot work');
    }
    await phone.close();
  }
  await page.goto(`${base}?${flag}`);
  await arrived();
  await click('#full');
  await page.waitForFunction(() => !!document.fullscreenElement);

  if (part === 'memory') {
    const cdp = await page.context().newCDPSession(page), system = await browser.newBrowserCDPSession();
    const read = async () => {
      for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      const { documents, nodes } = await cdp.send('Memory.getDOMCounters');
      const { processInfo } = await system.send('SystemInfo.getProcessInfo');
      const rss = (type) => Math.round(processInfo.filter((p) => p.type === type)
        .reduce((sum, p) => sum + Number(execFileSync('ps', ['-o', 'rss=', '-p', String(p.id)]).toString() || 0), 0) / 1024);
      return { heap: Math.round(usedSize / 1e6), documents, nodes, renderer: rss('renderer'), gpu: rss('GPU') };
    };
    // Seen and clicked from the page around only: a handle inside a frame would itself keep that place in memory.
    const settled = () => page.waitForFunction(() => {
      const frames = document.querySelectorAll('#place'), w = frames[0]?.contentWindow;
      return frames.length === 1 && document.body.children.length === 1 && !w.leaving && !!w.__ignota?.school && !w.document.getElementById('genesis');
    });
    const press = async (id) => {
      await page.mouse.move(500 + (nudge++ % 2) * 9, 300);
      const at = await page.evaluate((id) => {
        const w = document.querySelector('#place').contentWindow;
        w.leaving = true;
        const b = w.document.querySelector(`#strip [data-id="${id}"]`);
        b.scrollIntoView({ inline: 'center', behavior: 'instant' });
        const r = b.getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      }, id);
      await page.waitForTimeout(250);
      await page.mouse.click(...at);
    };
    const row = ['iwagumi', 'ryuboku'], log = [];
    await tank('iwagumi')();
    await settled();
    for (let i = 0; i < 20; i++) {
      await press(row[(i + 1) % 2]);
      await settled();
      assert.equal(await full(), true, 'full screen is lost');
      assert.ok(page.url().includes('scape=' + row[(i + 1) % 2]));
      if (i % 4 === 3) { await page.waitForTimeout(400); log.push(await read()); console.log(backend, i + 1, JSON.stringify(log.at(-1))); }
    }
    // A place in a frame draws as smoothly as one in a page of its own.
    const gaps = await page.evaluate(() => new Promise((done) => {
      const list = [], w = document.querySelector('#place').contentWindow;
      let last = performance.now();
      w.requestAnimationFrame(function tick() { const t = performance.now(); list.push(t - last); last = t; if (list.length < 180) w.requestAnimationFrame(tick); else done(list.slice(5).sort((a, b) => a - b)); });
    }));
    console.log(backend, 'frames: median', gaps[gaps.length >> 1].toFixed(1), 'ms, late', gaps.filter((g) => g > 25).length, 'of', gaps.length);
    const [early, late] = [log[1], log.at(-1)];
    assert.ok(late.documents <= early.documents + 1, 'old places stay in memory');
    assert.ok(late.heap < early.heap * 1.15 + 10, 'the heap grows');
    assert.ok(late.gpu < early.gpu * 1.25 + 100, 'graphics memory grows');
  } else {
    const steps = [];
    const note = () => steps.push(page.url());
    note();
    await go('specimen to tank', async () => {
      await tank('iwagumi')();
      if (pictures) for (const t of [250, 900, 900, 900, 900]) { await page.waitForTimeout(t); await page.screenshot({ path: join(pictures, `wait-${backend}-${steps.length}-${Math.round(performance.now())}.jpg`), type: 'jpeg' }); }
    }, inTank); note();
    await go('tank to tank', tank('ryuboku'), inTank); note();
    await go('to the sea', tank('reef'), inTank); note();
    // Fish by fish: nothing travels, the tank changes where it is.
    await tuning('#fish-control');
    await click('#shelf li .portrait');
    assert.equal(await full(), true, 'a fish more');
    assert.ok(page.url().includes('pop='), 'the address bar follows the shelf');
    await click('#leave-shelf');
    steps[steps.length - 1] = page.url();
    await go('an animal of the index', async () => { await tuning('#index-control'); await click('#aquatic-atlas .print[data-id="cardinal"]'); }, inTank); note();
    await go('a creature of the wall', async () => { await click('#all'); await click('#wall [data-id="ammonite"]'); }, inStudio); note();
    const before = page.url();
    await click('#new');
    await page.waitForFunction((u) => location.href !== u, before);
    assert.equal(await full(), true, 'a random creature');
    assert.equal(place().url(), page.url());
    steps[steps.length - 1] = page.url();
    await tuning('#link');
    assert.equal(await place().evaluate(() => navigator.clipboard.readText()), page.url(), 'the copied link');

    // The browser's own buttons.
    await go('back', () => page.evaluate(() => history.back()), inTank);
    assert.equal(page.url(), steps.at(-2));
    await go('back again', () => page.evaluate(() => history.back()), inTank);
    assert.equal(page.url(), steps.at(-3));
    await go('forward', () => page.evaluate(() => history.forward()), inTank);
    assert.equal(page.url(), steps.at(-2));
    // Two steps at once, faster than a tank can open.
    await go('hurried', () => page.evaluate(() => { history.back(); setTimeout(() => history.back(), 350); }), inTank);
    assert.equal(page.url(), steps.at(-4));

    // Keys work at once, without a click in the new place.
    await page.keyboard.press('r');
    // Out, and it stays out.
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => !document.fullscreenElement);
    await page.waitForTimeout(300);
    await mark();
    await tank('sanzon')();
    await page.waitForFunction(() => !window.leaving && !document.querySelector('#place'));
    await arrived();
    assert.equal(await full(), false);
    assert.ok(page.url().includes('scape=sanzon'));
    // The button of the tank turns it on again, and off.
    await click('#full');
    await page.waitForFunction(() => !!document.fullscreenElement);
    await go('from a tank', tank('iwagumi'), inTank);
    await click('#full');
    await page.waitForFunction(() => !document.fullscreenElement);
    // A page opened again from its address is an ordinary page.
    await page.reload();
    await arrived();
    assert.equal(page.frames().length, 1);
  }
  assert.deepEqual(errors, []);
  console.log(backend, part, 'passed');
} finally {
  if (errors.length) console.log(errors.slice(0, 6));
  await browser.close();
}
