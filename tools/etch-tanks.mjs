// Draws the lines the loader shows while a tank loads: public/aquarium/line-*.bin.
// A tank with a `look` gets a second drawing, line-*-tall.bin, from where a phone sees it first.
// Run it again when a tank is new, or its rock, planting or framing changes: node tools/etch-tanks.mjs [scape ...]
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const asked = process.argv.slice(2);
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = [chromium.executablePath(), ...(existsSync(cache) ? readdirSync(cache) : [])
  .filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
  .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))].find((p) => existsSync(p));
const server = await createServer({ server: { port: 4394, hmr: false }, logLevel: 'error' });
await server.listen();
const { tanks, collection } = await server.ssrLoadModule('/src/aquarium/scapes/list.ts');
const all = [...new Set([...tanks, ...collection].map((t) => (t.alien ? 'alien-' : '') + t.scape))];
const browser = await chromium.launch({ executablePath, args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  for (const name of asked.length ? asked : all) {
    const layout = name.replace('alien-', '');
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => console.error(name, String(e)));
    await page.goto(`http://localhost:${server.config.server.port}/?aquarium&bench&scape=${layout}&spawn=4821${name === layout ? '' : '&alien'}`);
    await page.waitForFunction(() => !document.getElementById('genesis'), null, { timeout: 90000 });
    const look = await page.evaluate(async (id) => {
      const { collection } = await import('/src/aquarium/scapes/list.ts');
      return collection.some((t) => t.id === id) && (await (await import('/src/aquarium/scapes/open.ts')).openTank(id)).scape.look;
    }, name);
    for (const [suffix, x] of look ? [['', 0], ['-tall', look]] : [['', 0]]) {
      const lines = await page.evaluate(async (look) => {
        const [{ survey }, { etch, vessel }, { camera }] = await Promise.all(['/src/render/survey.ts', '/src/ui/etch.ts', '/src/render/stage.ts'].map((m) => import(m)));
        // The tank stays alive between the passes, and would put the lens back.
        Object.defineProperty(camera.position, 'x', { get: () => look, set() {}, configurable: true });
        const { shoal, school, food, residents, grazers } = window.__ignota;
        // Only what stays where it is: no animals, no glass, no water, and no card that only its own shader can put in place.
        const moving = new Set([shoal.group, school.group, food.mesh, grazers?.group, ...residents.map((r) => r.group)]);
        const w = 1280, h = 800, distance = camera.position.z, height = 7.9875, slope = height / (distance - 2.5) / h;
        const depth = await survey(w, h, (o) => !moving.has(o) && !/low-iron|intake|glass|diffuser|air-water|Bubbles|Suspended|Refracted|mirror|Room|haze|natans/i.test(o.name));
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x, z = depth[i], u = slope * z;
          if (z > distance + 2.42 || Math.abs((x - w / 2) * u + look) > 5.95 || (h / 2 - y) * u < -2.69) depth[i] = 0;
        }
        return [...new Uint8Array(etch({ depth, w, h }, vessel(w, h, distance, height, look), 1))];
      }, x);
      writeFileSync(`public/aquarium/line-${name}${suffix}.bin`, Buffer.from(lines));
      console.log(name + suffix, (lines.length / 1024).toFixed(1) + ' kB');
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
