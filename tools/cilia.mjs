// Run node tools/cilia.mjs <site-url> with Chrome installed. Sample the
// blue cilia on 9761212 at the medium tier's native drawing resolution.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5173/';
const browser = await chromium.launch({
  channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-mock-keychain', '--headless=new'],
});

async function sample(backend) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true,
  });
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  try {
    // Control time before the very first pose. Hold the animal between
    // captures, leaving the lens running while the frame is presented.
    await page.addInitScript(() => {
      let app;
      Object.defineProperty(window, '__ignota', {
        get: () => app,
        set(value) {
          app = value;
          window.steps = 84;
          app.pacer.tick = () => {
            app.hold(window.steps === 0);
            if (window.steps > 0) window.steps--;
            return 1 / 60;
          };
        },
      });
    });
    const url = new URL(base);
    url.search = '?biome=both&debug&tier=medium' + (backend === 'webgl2' ? '&webgl' : '');
    url.hash = '9761212';
    await page.goto(url.href);
    await page.waitForFunction(() => window.__ignota?.bakedMs() !== undefined && !window.steps && !document.querySelector('#genesis'));
    await page.addStyleTag({ content: 'body > :not(#stage) { visibility: hidden !important }' });
    const state = await page.evaluate(() => {
      window.__post.grain.value = 0;
      const app = window.__ignota;
      let count = 0;
      app.scene().traverse(mesh => {
        if (mesh.userData.elements?.[0]?.kind === 'cilia') count += mesh.geometry.instanceCount;
      });
      return [app.backend(), app.size(), count];
    });
    assert.deepEqual(state, [backend, '585x1266', 533]);
    await page.waitForTimeout(500);
    let previous, jumps = 0, signal = 0;
    const frames = 16;
    for (let frame = 0; frame < frames; frame++) {
      await page.evaluate(() => { window.steps = 1; });
      await page.waitForFunction(() => window.steps === 0);
      // Use the browser screenshot, independent of GPU depth or readback.
      const png = await page.screenshot({ clip: { x: 122, y: 226, width: 140, height: 42 } });
      const levels = await page.evaluate(async data => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        await image.decode();
        const ctx = new OffscreenCanvas(210, 63).getContext('2d');
        ctx.drawImage(image, 0, 0);
        const { data: rgb } = ctx.getImageData(2, 1, 206, 59);
        const luma = [];
        for (let i = 0; i < rgb.length; i += 4) {
          luma.push(Math.round(0.2126 * rgb[i] + 0.7152 * rgb[i + 1] + 0.0722 * rgb[i + 2]));
        }
        return luma;
      }, png.toString('base64'));
      for (let i = 0; i < levels.length; i++) {
        if (previous && Math.abs(levels[i] - previous[i]) >= 25) jumps++;
        signal += Math.max(0, levels[i] - 88);
      }
      previous = levels;
    }
    assert.deepEqual(errors, []);
    return { backend, jumps, signal: Math.round(signal / frames) };
  } finally { await page.close(); }
}

try {
  const rows = [await sample('webgpu'), await sample('webgl2')];
  console.table(rows);
  for (const row of rows) {
    // The untreated tips jump over 2000 times. Also reject the trivial
    // solution of dimming the tips into the water or removing them.
    assert.ok(row.jumps < 700, row.backend + ' unstable cilia');
    assert.ok(row.signal > 9500, row.backend + ' missing tip light');
  }
} finally { await browser.close(); }
