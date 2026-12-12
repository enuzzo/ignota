// Run from the project root with Chrome installed. Use --full to play both
// complete desktop WebGPU passes. The other cases focus on the climb.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';

const full = process.argv.includes('--full');
const out = resolve('bench-out/motion-lab');
mkdirSync(out, { recursive: true });
const config = {
  root: resolve('tools/motion-lab'),
  configFile: false,
  logLevel: 'error',
  base: './',
  build: { outDir: resolve(out, 'site') },
  preview: { host: '127.0.0.1', port: 4197, strictPort: true },
};
await build(config);
const server = await preview(config);
const rows = [];

async function measure(page, duration, rate) {
  const data = await page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const clock = document.getElementById('scrub');
        let start,
          last,
          prev,
          elapsed = 0;
        const gaps = [];
        function tick(now) {
          const t = clock.valueAsNumber;
          if (start === undefined) start = now;
          else {
            gaps.push(now - last);
            elapsed += t - prev + (t < prev ? 20 : 0);
          }
          last = now;
          prev = t;
          if (now - start < ms) requestAnimationFrame(tick);
          else resolve({ elapsed, duration: now - start, gaps });
        }
        requestAnimationFrame(tick);
      }),
    duration,
  );
  assert.ok(Math.abs(data.elapsed - (data.duration * rate) / 1000) < 0.04, 'playback speed or wrap');
  const sorted = data.gaps.sort((a, b) => a - b);
  const percentile = (p) => sorted[Math.floor(p * sorted.length)];
  return {
    rate,
    frames: sorted.length,
    seconds: +data.elapsed.toFixed(2),
    fps: +((sorted.length * 1000) / data.duration).toFixed(1),
    medianMs: +percentile(0.5).toFixed(2),
    p95Ms: +percentile(0.95).toFixed(2),
    latePct: +((100 * sorted.filter((t) => t > 20).length) / sorted.length).toFixed(2),
  };
}

async function run(browser, phone, webgl, paced) {
  const view = phone ? 'portrait' : 'desktop',
    api = webgl ? 'WebGL2' : 'WebGPU';
  const viewport = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const page = await browser.newPage({
    viewport,
    hasTouch: phone,
    deviceScaleFactor: phone ? 3 : 2,
    reducedMotion: 'no-preference',
  });
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  const press = (id) => (phone ? page.tap('#' + id) : page.click('#' + id));
  const pressed = (id) => page.getAttribute('#' + id, 'aria-pressed');
  const seek = (t) =>
    page.locator('#scrub').evaluate((s, n) => {
      s.value = String(n);
      s.dispatchEvent(new Event('input'));
    }, t);
  try {
    await page.goto(server.resolvedUrls.local[0] + '?pause&t=8.36' + (webgl ? '&webgl' : ''));
    await page.waitForSelector('#playback:enabled', { timeout: 15000 });
    assert.equal(await page.textContent('#api'), api);
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    if (paced) {
      await press('macro');
      assert.equal(await pressed('wind'), 'false');
      await press('agents');
      await press('silhouette');
      await page.waitForFunction(() => document.getElementById('turn').textContent === '');
      await page.screenshot({ path: resolve(out, view + '-' + api + '-trails.png'), fullPage: true });
      await press('trails');
      assert.equal(await pressed('agents'), 'true');
      await press('trails');
      await press('silhouette');
      await press('wind');
      assert.equal(await pressed('macro'), 'false');
      await press('contact');
      await press('contact');
      await seek(19.95);
      await press('playback');
      await page.waitForFunction(() => document.getElementById('scrub').valueAsNumber < 1);
      await press('playback');
      await seek(8.36);
      await page.waitForFunction(() => document.getElementById('time').textContent.startsWith('08,36'));
      await page.screenshot({ path: resolve(out, view + '-' + api + '.png'), fullPage: true });
    }
    await press('restart');
    await page.waitForTimeout(850);
    for (const rate of paced ? [1, 0.25] : [1]) {
      const cycle = paced && full && !phone && !webgl;
      await press(rate === 1 ? 'real' : 'slow');
      await seek(cycle ? 0 : 7);
      await press('playback');
      const result = await measure(page, cycle ? 20000 / rate : paced ? 5000 : 3000, rate);
      const row = { view, api, paced, ...result };
      rows.push(row);
      console.log(JSON.stringify(row));
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

try {
  for (const paced of [true, false]) {
    const args = ['--headless=new', '--enable-gpu', '--use-mock-keychain'];
    if (!paced) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
    try {
      for (const phone of [false, true]) for (const gl of [false, true]) await run(browser, phone, gl, paced);
    } finally {
      await browser.close();
    }
  }
  writeFileSync(resolve(out, 'report.json'), JSON.stringify(rows, null, 2) + '\n');
} finally {
  await server.close();
}
