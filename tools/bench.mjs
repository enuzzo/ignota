import assert from 'node:assert/strict';
// Frame-time bench: headless Chrome (real GPU), every quality tier on both backends.
//
//   npm run bench                 all tiers, WebGPU and WebGL2, 1280x800 at pixel ratio 1.5
//   npm run bench -- --seed 77    another species
//   npm run bench -- --tier high  one tier only, for work in progress
//   npm run bench -- --phone      also a 390x844 portrait frame at pixel ratio 3, with touch: a phone has budgets of its own
//   npm run bench -- --fish 300   aquarium at the requested fish count
//   npm run bench -- --fish 300 --scape ryuboku   select a specific planted tank
//   npm run bench -- --fish 300 --scape ryuboku --macro crystal-red --auto   maximum tracked zoom
//   npm run bench -- --fish 300 --auto --tour    follow the macro tour on both backends
//   npm run bench -- --fish 300 --pov --scape ryuboku  ride a fish inside the tank
//   npm run bench -- --fish 300 --view orbit --bg midnight --auto   exterior optics
//   npm run bench -- --auto --fish 300 --scape ryuboku --alien --view orbit --spin
//   npm run bench -- --auto --fish 300 --scape reef --feed   a pinch of food every four seconds
//   npm run bench -- --built      measure the dist/ that is already there
//   npm run bench -- --auto       unforced 1440x900 Retina run, paced only
//
// For each case it reports the frame rate the page holds on its own (display-paced, the pacer
// free to lower the resolution) and, from a second run with the display's pacing off, the
// uncapped frame intervals. Stills go to bench-out/. Needs `npx playwright-core install chromium`.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const seed = value('seed', '4821');
const port = Number(value('port', 4179));
const fish = flag('fish') ? Number(value('fish', 18)) : undefined;
const scape = value('scape', 'iwagumi');
const species = value('species', '');
if(species && (!/^[a-z]+$/.test(species) || fish === undefined || flag('alien'))) throw Error('Expected --fish and a natural species id');
const view = value('view', 'front');
const bg = value('bg', 'natural');
if (!['front','orbit','free'].includes(view)) throw new Error('Expected --view front, orbit or free');
if (!['natural','midnight','pelagic','opal','jade','tea','basalt'].includes(bg)) throw new Error('Invalid --bg');
if (view !== 'front' && (flag('tour') || flag('pov'))) throw new Error('Choose either --view, --tour or --pov');
if ((flag('view') || flag('bg')) && fish === undefined) throw new Error('Aquarium options require --fish');
const known = [...readFileSync(new URL('../src/aquarium/scapes/list.ts', import.meta.url), 'utf8').matchAll(/scape: '(\w+)'/g)].map((m) => m[1]);
if (!known.includes(scape)) throw new Error('Invalid --scape');
if (fish !== undefined && (!Number.isInteger(fish) || fish < 0 || fish > 300)) throw new Error('Expected --fish 0..300');
if (flag('tour') && fish === undefined) throw new Error('The tour requires --fish');
if (flag('pov') && (!fish || flag('tour'))) throw new Error('--pov requires fish and a separate run from --tour');
const macro = value('macro', '');
if (flag('macro') && (!['crystal-red','planorbella'].includes(macro) || !['iwagumi','ryuboku','sanzon'].includes(scape) || fish === undefined ||
  flag('view') || flag('tour') || flag('pov'))) throw new Error('--macro needs a freshwater tank with --fish and a grazer id');
if (flag('feed') && fish === undefined) throw new Error('--feed needs --fish');
if (flag('alien') && fish === undefined) throw new Error('--alien needs --fish');
if (flag('spin') && view !== 'orbit') throw new Error('--spin requires --view orbit');
const suffix = flag('spin') ? 'spin' : macro || (flag('tour') ? 'tour' : flag('pov') ? 'pov' : view);
const out = fish !== undefined ? `bench-out/aquarium-${scape}${species ? '-'+species : ''}${flag('alien') ? '-alien' : ''}-${fish}-${suffix}-${bg}` : 'bench-out';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const auto = flag('auto');
const frames = [auto ? { name: 'retina', width: 1440, height: 900, ratio: 2 }
  : { name: 'laptop', width: 1280, height: 800, ratio: 1.5 }];
if (flag('phone')) frames.push({ name: 'phone', width: 390, height: 844, ratio: 3, touch: true });

async function serve() {
  if (!flag('built')) {
    const build = spawn('npx', ['vite', 'build'], { stdio: 'inherit' });
    await new Promise((resolve, reject) => build.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('build failed')))));
  }
  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 300; i++) {
    try { if ((await fetch(`http://localhost:${port}/`)).ok) return server; } catch { /* not up yet */ }
    await sleep(200);
  }
  server.kill();
  throw new Error('preview server did not start');
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const percentile = (list, p) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))];

/** Playwright's own Chromium, or the newest one already in its cache (macOS) if versions differ. */
function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  const found = (existsSync(cache) ? readdirSync(cache) : []).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    .find((path) => existsSync(path));
  if (!found) throw new Error('No Chromium found: run `npx playwright-core install chromium`.');
  return found;
}

mkdirSync(out, { recursive: true });
const executablePath = chromiumPath();
const server = await serve();
// The full Chromium in new headless mode: it draws on the real GPU (the headless shell does not).
const GPU_FLAGS = ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain'];
// Second run with the display's pacing switched off: frames are drawn as fast as CPU and GPU
// allow. This measures browser throughput, including CPU work, not a GPU timestamp.
const UNCAPPED = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];

/** Gaps between the frames the page draws by itself over `ms` milliseconds. */
const watch = (page, ms) => page.evaluate(([span, spin]) => new Promise((resolve, reject) => {
  const gaps = [];
  let last = 0;
  const start = performance.now();
  // Exercise the same drag path as the user while traversing both faces of the water.
  const canvas = document.querySelector('#stage canvas');
  let yaw = 0, travelled = 0;
  const drag = (t) => canvas.dispatchEvent(new PointerEvent('pointermove', {
    pointerId: 1, pointerType: 'mouse', button: -1, buttons: 1,
    clientX: innerWidth * .75 - t * .51, clientY: innerHeight * (.45 + .139 * Math.sin(t * .002)),
  }));
  const tick = (now) => {
    if (spin) {
      drag(now - start);
      const p = window.__ignota.camera().position;
      const next = Math.atan2(p.x, p.z);
      travelled += Math.atan2(Math.sin(next - yaw), Math.cos(next - yaw));
      yaw = next;
    }
    if (last) gaps.push(now - last);
    last = now;
    if (now - start < span) requestAnimationFrame(tick);
    else {
      if (spin && travelled < 2 * Math.PI) return reject(new Error('Incomplete orbit'));
      resolve(gaps);
    }
  };
  requestAnimationFrame(tick);
}), [ms, flag('spin')]);

const rows = new Map();
try {
  for (const uncapped of auto ? [false] : [false, true]) {
    const browser = await chromium.launch({ executablePath, headless: true, args: uncapped ? [...GPU_FLAGS, ...UNCAPPED] : GPU_FLAGS });
    try {
      for (const frame of frames) {
        for (const backend of ['webgpu', 'webgl2']) {
          for (const tier of auto ? ['auto'] : flag('tier') ? [value('tier')] : ['high', 'medium', 'low']) {
            const id = `${frame.name}-${backend}-${tier}`;
            const context = await browser.newContext({ viewport: { width: frame.width, height: frame.height }, deviceScaleFactor: frame.ratio, hasTouch: !!frame.touch, isMobile: !!frame.touch });
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', (e) => errors.push(String(e)));
            page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
            const params = new URLSearchParams();
            if (fish !== undefined) {
              params.set('aquarium', '');
              if (flag('alien')) params.set('alien', '');
              params.set('scape', scape);
              params.set('fish', String(fish));
              if(species) params.set('species',species);
              params.set('spawn', seed);
              if (macro) params.set('focus', macro);
              if (bg!=='natural') params.set('bg',bg);
              if (view!=='front') params.set('view',view);
              if (flag('pov')) params.set('pov','');
            }
            if (!auto) params.set('tier', tier);
            if (backend === 'webgl2') params.set('webgl', '');
            await page.goto(`http://localhost:${port}/?${params}#${seed}`);
            await page.waitForFunction(() => window.__ignota !== undefined, null, { timeout: 20000 });
            // Shaders may still be compiling behind the loader: that is loading time, not frame time.
            await page.waitForFunction(() => !document.getElementById('genesis'), null, { timeout: 90000 });
            if (macro) await page.evaluate(() => window.__ignota.view.magnify(100));
            await sleep(auto ? 4500 : 2500);
            if (macro) {
              const expected = macro === 'crystal-red' ? 'shrimp' : 'snails';
              const state = await page.evaluate(() => {
                const { moving, zoom } = window.__ignota.view;
                return { kind: moving?.kind, scale: zoom, limit: Math.min(196, 74 * Math.max(1, innerHeight / innerWidth)) };
              });
              if (state.kind !== expected || state.scale < state.limit * .99) throw new Error('Unexpected macro state ' + JSON.stringify(state));
            }
            if (fish !== undefined) {
              if(species) assert.equal(await page.evaluate(()=>window.__ignota.school.fish[0].specimen?.id),species);
              const population = await page.evaluate(() => {
                const { shoal, school } = window.__ignota;
                return [...shoal.fish, ...school.fish].filter(f => f.group.visible).length;
              });
              if (population !== fish) throw new Error(`Expected ${fish} fish, got ${population}`);
            }
            if (fish !== undefined) {
              const camera = await page.evaluate(()=>window.__ignota.view.mode);
              if (camera !== (macro ? 'orbit' : flag('pov') ? 'pov' : view)) throw new Error('Unexpected camera: '+camera);
              const screen = await page.locator('[data-bg][aria-pressed=true]').getAttribute('data-bg');
              if (screen !== bg) throw new Error('Unexpected background: '+screen);
            }
            if (flag('tour')) await page.evaluate(() => document.querySelector('#tour').click());
            if (flag('spin')) {
              await page.mouse.move(frame.width * .75, frame.height * .45);
              await page.mouse.down();
            }
            if (flag('feed')) await page.evaluate(() => { window.__ignota.feed(); setInterval(() => window.__ignota.feed(), 4000); });
            const gaps = await watch(page, flag('tour') ? 49000 : auto ? 10000 : 5000);
            if (flag('spin')) await page.mouse.up();
            const state = await page.evaluate(() => ({ ...window.__ignota.pacer.state, backend: window.__ignota.backend(), size: window.__ignota.size() }));
            if (state.backend !== backend) throw new Error(`Requested ${backend}, got ${state.backend}`);
            const row = rows.get(id) ?? { frame: frame.name, backend: state.backend, tier: state.tier, pixels: state.size };
            if (uncapped) {
              row.frameMs = Math.round(median(gaps) * 100) / 100;
              row.p95Ms = Math.round(percentile(gaps, 0.95) * 100) / 100;
              row.maxFps = Math.round(1000 / median(gaps));
            } else {
              row.fps = Math.round(10000 / median(gaps)) / 10;
              row.meanFps = Math.round(10000 * gaps.length / gaps.reduce((a, b) => a + b, 0)) / 10;
              row.latePct = Math.round(1000 * gaps.filter(gap => gap > 1.45 * 1000 / 60).length / gaps.length) / 10;
              row.worstMs = Math.round(percentile(gaps, 0.99) * 10) / 10;
              row.scale = state.scale;
              await page.screenshot({ path: `${out}/${id}.png` });
            }
            row.errors = (row.errors ?? 0) + errors.length;
            rows.set(id, row);
            if (errors.length) console.error(`[${id}]`, errors.slice(0, 3).join('\n'));
            await context.close();
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.kill();
}
const table = [...rows.values()];
console.table(table);
writeFileSync(`${out}/bench.json`, JSON.stringify({ seed, fish, scape, species, spin: flag('spin'), alien: flag('alien'), pov: flag('pov'), tour: flag('tour'), date: new Date().toISOString(), rows: table }, null, 2));
if (table.some(row => row.errors)) process.exitCode = 1;
