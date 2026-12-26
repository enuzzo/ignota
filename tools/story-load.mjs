// How long the page that tells how a creature is made (how/) takes to show its first whole chapter, and what it weighs.
//
//   node tools/story-load.mjs dist                       iPad upright and lying, and a phone, through a line of 9 Mbit/s
//   node tools/story-load.mjs dist --query '?webgl'      the same on the other backend
//   node tools/story-load.mjs dist --mbps 3 --slow 4     a worse line, a slower processor
//
// Whole means: the words and the animal, still or alive. A second time says when the animal is alive.
// The shaders are shifted a little at each run, as in tools/loading.mjs, or the driver would know them already.
// Take /tmp/ignota-bench.lock before running it.
import { chromium } from 'playwright-core';
import { chromiumPath, FLAGS, serve } from './story-kit.mjs';

const args = process.argv.slice(2), value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const mbps = Number(value('mbps', 9)), slow = Number(value('slow', 1)), limit = Number(value('limit', 20)) * 1000, query = value('query', '');
const sizes = { 'ipad-upright': [1024, 1366, 2], 'ipad-lying': [1180, 820, 2], phone: [390, 844, 3] };
const site = await serve(args[0] ?? 'dist');
const browser = await chromium.launch({ executablePath: chromiumPath(), args: FLAGS, ignoreDefaultArgs: ['--headless'], headless: false });
try {
  for (const [name, [width, height, deviceScaleFactor]] of Object.entries(sizes)) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true }), page = await context.newPage();
    await page.addInitScript((salt) => {
      const shift = (code) => code.replace(/\b(\d+\.\d*[1-9]\d*)\b(?![eE])/, (n) => (Number(n) * (1 + salt)).toFixed(9));
      const wrap = (proto, what, change) => { const real = proto?.[what]; if (real) proto[what] = function (...a) { return real.apply(this, change(a)); }; };
      wrap(globalThis.GPUDevice?.prototype, 'createShaderModule', ([d]) => [{ ...d, code: shift(d.code) }]);
      wrap(globalThis.WebGL2RenderingContext?.prototype, 'shaderSource', ([shader, code]) => [shader, shift(code)]);
      if (self !== top) return;
      const seen = window.__seen = {};
      (function look() {
        requestAnimationFrame(look);
        const now = performance.now(), frame = document.querySelector('iframe'), img = document.querySelector('#number img');
        const words = document.querySelector('#number .foot p')?.getBoundingClientRect().height > 0;
        const alive = !!frame && getComputedStyle(frame).opacity > 0.98 && !!window.__story?.live && !!window.__story.place;
        const still = !!img && img.complete && img.naturalWidth > 0 && getComputedStyle(img).opacity > 0.98;
        if (words) seen.words ??= now;
        if (words && (alive || still)) seen.whole ??= now;
        if (alive) seen.alive ??= now;
      })();
    }, 1e-6 + Math.random() * 4e-5);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: mbps * 125000, uploadThroughput: mbps * 125000 / 4 });
    if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
    let bytes = 0, atWhole = 0;
    cdp.on('Network.dataReceived', (e) => { bytes += e.encodedDataLength; });
    await page.goto(site.url + 'how/' + query, { waitUntil: 'commit' });
    let seen = {};
    for (const end = Date.now() + limit; Date.now() < end && !seen.alive;) { await page.waitForTimeout(50); seen = await page.evaluate(() => window.__seen); if (seen.whole && !atWhole) atWhole = bytes; }
    const s = (v) => (v === undefined ? `more than ${limit / 1000}` : (v / 1000).toFixed(2)).padStart(6), kb = (v) => String(Math.round(v / 1024)).padStart(5);
    console.log(`${name.padEnd(13)} words ${s(seen.words)} s   first whole chapter ${s(seen.whole)} s, ${kb(atWhole)} KB   alive ${s(seen.alive)} s, ${kb(bytes)} KB`);
    await context.close();
  }
} finally { await browser.close(); site.close(); }
