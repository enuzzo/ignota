// The photographs of the strip and the wall, and the facts the filters of the wall work with.
//
//   node tools/wall.mjs                       everything: photographs and facts
//   node tools/wall.mjs bell mori             only these families or tanks
//   node tools/wall.mjs --facts               only the facts
//   node tools/wall.mjs --try=6 bell slug     a contact sheet of six seeds of each family, in bench-out/
//
// Writes public/wall/<id>.webp, public/wall/<tank>-dusk.webp and -night.webp (the three lights of the tuning panel)
// and src/ui/facts.json. Starts its own Vite on a free port. A family is photographed on the seed below, a tank as a
// visitor finds it. Run it again when a tank or a family changes its looks.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** A family that looks small on its card comes closer: share of the opening frame. */
const CLOSER = { umbra: 0.78 };
/** The specimen that stands for each family, chosen by eye on the contact sheet of --try. */
const SEEDS = {
  umbra: 2000000011, veiled: 1035856, angel: 1009591, siphon: 1005953, radiolarian: 1001431, curler: 1001992,
  ammonite: 1000292, knot: 1003335, serpulid: 1000275, swimmer: 1002944, velifer: 1003046, pisces: 2020004896,
  tube: 1000938, bell: 1000445, trumpet: 1001193, urchin: 1000207, frond: 1000258, basket: 1001652,
  crinoid: 1001227,
  lantern: 1000377, tuft: 1002451, maw: 1001754, sporangia: 1000666, crozier: 1002570, orchid: 1009421,
  sundew: 1015983, plasmodium: 1016850, lichen: 1010016, bracket: 1003267, succulent: 1002281, seedhead: 1010968,
  ghost: 1003743, crystal: 1003624, crawler: 1013790, slug: 1000904, walker: 1001550,
  valve: 1000009706, corona: 2100013614, lance: 2100017522, lobe: 2100022407, phage: 2120012637, capsid: 2120026315,
  spindle: 2120052694, rod: 2120056602, helix: 2120015568, flow: 2130027292, stalk: 2130025338, rotor: 2130049763,
  horn: 2130020453, mitosis: 2130004821,
};

const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('--'));
const tries = Number(args.find((a) => a.startsWith('--try='))?.slice(6) ?? 0), factsOnly = args.includes('--facts');
const wanted = (id) => !only.length || only.includes(id);
const out = 'public/wall', book = 'src/ui/facts.json';
const family = { width: 400, height: 304 }, tank = { width: 560, height: 280 }, light = { width: 200, height: 112 };

function chromiumPath() {
  const own = chromium.executablePath(), cache = join(homedir(), 'Library/Caches/ms-playwright');
  if (existsSync(own)) return own;
  return (existsSync(cache) ? readdirSync(cache) : []).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find((p) => existsSync(p));
}
const vite = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
await vite.listen();
const base = `http://127.0.0.1:${vite.httpServer.address().port}${vite.config.base}`;
const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const bare = 'body > *:not(#stage), #stage > *:not(canvas) { display: none !important }';
const settled = (page) => page.waitForFunction(() => window.__ignota && !document.getElementById('genesis'), null, { timeout: 60000 });

/** A picture of the screen, scaled by the browser itself and written as WebP. */
async function print(page, darkroom, { width, height }, quality) {
  const shot = (await page.screenshot({ type: 'png' })).toString('base64');
  return Buffer.from(await darkroom.evaluate(async ([shot, width, height, quality]) => {
    const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + shot)).blob(), { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d').drawImage(image, 0, 0);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality })).arrayBuffer());
    return Array.from(bytes);
  }, [shot, width, height, quality]));
}

try {
  mkdirSync(out, { recursive: true });
  const darkroom = await browser.newPage(), errors = [];
  await darkroom.goto(base + 'version.txt').catch(() => {});
  const open = async (viewport, path) => {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(base + path, { waitUntil: 'commit' });
    await settled(page);
    await page.evaluate(() => window.__ignota?.dressed?.());
    await page.addStyleTag({ content: bare });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    return page;
  };

  // What the code knows about each family: how it moves, whether it has eyes, how it is lit under the microscope.
  const studio = await open({ width: 800, height: 608 }, '?tier=high#4821');
  const known = await studio.evaluate(async (many) => {
    const at = (path) => import(/* @vite-ignore */ path);
    const [{ buildCreature }, { fromSeed }, { category, groups }, { systema }, { families }] = await Promise.all(
      ['/src/creature/creature.ts', '/src/genome/genome.ts', '/src/genome/collection.ts', '/src/genome/systema.ts', '/src/micro/families.ts'].map(at));
    const found = {}, all = groups('all').flatMap(([, list]) => Object.keys(list)).filter((f) => f !== 'cephalopods');
    for (const [first, step] of [[1000003, 17], [2000000011, 977], [2020000011, 977], [1000004821, 977], [2100004821, 977], [2120004821, 977], [2130004821, 977]])
      for (let i = 0; i < 9000; i++) {
        const seed = first + i * step, f = category(fromSeed(seed));
        if (all.includes(f) && (found[f] ??= []).length < many) found[f].push(seed);
      }
    const facts = {};
    for (const f of all) {
      const list = found[f].slice(0, 8), tally = {}, note = (fact) => (tally[fact] = (tally[fact] ?? 0) + 1);
      for (const seed of list) {
        const g = fromSeed(seed);
        if (g.habitat.kind === 'micro') {
          if (['FL', 'CLSM'].includes(families[f].build(g).light.technique)) note('glows');
          continue;
        }
        const c = buildCreature(g);
        if (c.plan !== 'flora' && c.landmarks?.length) note('eyes');
        note(systema(f, '').classis === 'Ambulantia' ? 'walks' : c.mode === 'jet' || c.mode === 'swim' ? 'swims' : c.mode === 'drift' ? 'drifts' : 'rooted');
        c.dispose();
      }
      // A fact of the family, not of one animal in it.
      facts[f] = Object.keys(tally).filter((k) => tally[k] >= list.length * 0.6);
    }
    return { found, facts };
  }, Math.max(8, tries));
  await studio.close();
  const facts = existsSync(book) ? JSON.parse(readFileSync(book, 'utf8')) : {};
  Object.assign(facts, known.facts);

  const sheet = [];
  if (!factsOnly) {
    // Four hands on the families. A new seed in the same page is as good as a new page, and faster.
    const jobs = Object.keys(known.facts).filter(wanted).flatMap((id) => (tries ? known.found[id].slice(0, tries) : [SEEDS[id] ?? known.found[id][0]]).map((seed) => ({ id, seed })));
    await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, async () => {
      const page = await open({ width: 800, height: 608 }, '?tier=high#' + jobs[0].seed);
      for (let job; (job = jobs.shift()); ) {
        // `show` ends when the specimen is on the screen. A plant takes a while to build, and the one before it stays until then.
        await page.evaluate(async (seed) => {
          const { fromSeed } = await import(/* @vite-ignore */ '/src/genome/genome.ts');
          await window.__ignota.show(fromSeed(seed));
        }, job.seed);
        await page.waitForTimeout(400);
        await page.evaluate((z) => window.__ignota.zoomTo(z), CLOSER[job.id] ?? 1);
        await page.waitForTimeout(2200);
        const picture = await print(page, darkroom, family, 0.82);
        if (tries) sheet.push({ ...job, src: 'data:image/webp;base64,' + picture.toString('base64') });
        else writeFileSync(join(out, job.id + '.webp'), picture);
      }
      await page.close();
    }));
  }

  const { tanks } = await vite.ssrLoadModule('/src/aquarium/scapes/list.ts');
  if (!tries) for (const t of tanks.filter((t) => wanted(t.id))) {
    const page = await open({ width: 1280, height: 640 }, `?aquarium&tier=high&scape=${t.scape}${t.alien ? '&alien' : ''}`);
    const made = await page.evaluate(() => {
      const names = new Set();
      window.__ignota.scene().traverse((o) => names.add(o.name));
      return ['stone', 'wood', 'plants', 'coral'].filter((n) => names.has(n));
    });
    facts[t.id] = made;
    if (!factsOnly) {
      await page.waitForTimeout(1500);
      writeFileSync(join(out, t.id + '.webp'), await print(page, darkroom, tank, 0.8));
      for (const [i, hour] of [[1, 'dusk'], [2, 'night']]) {
        await page.evaluate((i) => window.__ignota.illuminate(i), i);
        await page.waitForTimeout(3200);
        writeFileSync(join(out, `${t.id}-${hour}.webp`), await print(page, darkroom, light, 0.8));
      }
    }
    await page.close();
    console.log(t.id, made.join(' '));
  }
  if (!tries) writeFileSync(book, JSON.stringify(facts, null, 1).replace(/\[\n\s+/g, '[').replace(/\n\s+\]/g, ']').replace(/",\n\s+"(?=[a-z]+"[,\]])/g, '", "') + '\n');
  if (tries) {
    mkdirSync('bench-out', { recursive: true });
    sheet.sort((a, b) => Object.keys(known.facts).indexOf(a.id) - Object.keys(known.facts).indexOf(b.id));
    const page = await browser.newPage({ viewport: { width: tries * 204, height: 600 } });
    await page.setContent('<style>body{margin:0;background:#111;color:#fff;font:12px monospace;display:grid;grid-template-columns:repeat(' + tries + ',1fr);gap:4px}img{width:100%;display:block}</style>' +
      sheet.map((s) => `<div>${s.id} ${s.seed}<img src="${s.src}"></div>`).join(''));
    await page.screenshot({ path: 'bench-out/wall-try.jpg', type: 'jpeg', quality: 88, fullPage: true });
  }
  if (errors.length) { console.error([...new Set(errors)].slice(0, 5)); process.exitCode = 1; }
} finally {
  await browser.close();
  await vite.close();
}
