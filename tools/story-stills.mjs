// Takes the stills of the page that tells how a creature is made (how/), from the engine that then brings them to life.
//
//   npm run build && node tools/story-stills.mjs dist              all of them, into public/story/ and src/story/stills.json
//   node tools/story-stills.mjs dist --only medusa,shell           some of them
//   node tools/story-stills.mjs dist --raw /tmp/x                  the pictures as taken go there (else a temporary folder, deleted)
//
// A cut-out is the animal alone with its alpha, in the pose it is held in when it is born (`grow` in main.ts): the living one comes in on
// top of it, line for line. Where it stands is kept in radii of its circle, so the page can put it at any size. A photograph is
// the whole frame. The birth of the shell is kept as numbers: the rings the page draws, and the clay and the skin that close over them.
// Run it again when the animals of the page change their looks. Needs avifenc, cwebp and magick. Take /tmp/ignota-bench.lock before.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { chromiumPath, FLAGS, serve } from './story-kit.mjs';

const run = promisify(execFile), args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
/** Height of the frame in radii of the circle: the same as in the page (src/story/engine.ts). */
const FRAME = 1.9, RADIUS = 520, OUT = 'public/story', LIST = 'src/story/stills.json';
const FIRST = 1034493, SHELL = 1000687, MEDUSA = 1034491;
/** Turned aside by as much, the rings of the shell are seen as rings, and the shell still shows its face. */
const ASIDE = -0.62;
const jobs = {
  first: { seed: FIRST }, medusa: { seed: MEDUSA, beats: true }, shell: { seed: SHELL },
  // The birth: the same shell, turned a little aside.
  clay: { seed: SHELL, turn: ASIDE, uncover: [9, 0], birth: true }, skin: { seed: SHELL, turn: ASIDE },
  // The other three shells of the dials.
  coil0: { seed: SHELL, coil: { W: 2.45, D: 0.18, T: 0 } }, coil2: { seed: SHELL, coil: { W: 1.92, D: 0.7, T: 0.05 } }, coil3: { seed: SHELL, coil: { W: 1.43, D: 0.42, T: 3.2 } },
  // Whom "Surprise me" calls while the engine is on its way, or if it never comes.
  ...Object.fromEntries(value('others', '2290883,2227935,1680470,2841284,6357044,9690326,9304565').split(',').filter(Boolean).map((n) => ['n' + n, { seed: Number(n) }])),
  // The photograph, for a screen that lies, a tablet and a phone held upright. On the phone words stand under the animal: there it keeps
  // to a circle, in widths and heights of the picture.
  'photo-wide': { seed: FIRST, photo: [1640, 820, 2] }, 'photo-tablet': { seed: FIRST, photo: [1024, 1366, 2] }, 'photo-phone': { seed: FIRST, photo: [430, 932, 3, [0.5, 0.385, 0.74]] },
};
const wanted = value('only', Object.keys(jobs).join()).split(',');
const raw = value('raw', '') || mkdtempSync(join(tmpdir(), 'story-stills-'));
mkdirSync(raw, { recursive: true });
mkdirSync(OUT, { recursive: true });
const list = existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : {};
const { sheetFor } = await import('../src/story/colours.ts');

async function take(browser, base, name) {
  const { seed, coil, turn = 0, uncover, birth, photo } = jobs[name], [width, height, deviceScaleFactor, stood] = photo ?? [RADIUS * FRAME, RADIUS * FRAME, 2];
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: name === 'photo-phone', isMobile: name === 'photo-phone' }), page = await context.newPage();
  await page.goto(`${base}?cutout&tier=high#${seed}`);
  await page.waitForFunction(() => window.__ignota?.story, null, { timeout: 30000 });
  const born = await page.evaluate(async ({ seed, circle, photo }) => {
    const { story } = window.__ignota;
    story.stand(circle);
    if (photo) story.open(9);
    return story.grow(seed);
  }, { seed, circle: stood ? { x: stood[0] * width, y: stood[1] * height, r: stood[2] * width } : photo ? undefined : { x: width / 2, y: height / 2, r: RADIUS }, photo: !!photo });
  if (!born) { console.log(name, 'is no animal for this page'); await context.close(); return null; }
  const sheet = sheetFor(born.coat, seed);
  const rings = await page.evaluate(async ({ seed, sheet, coil, turn, uncover, birth, RADIUS }) => {
    const { story } = window.__ignota;
    story.sheet(sheet.page, sheet.ink);
    if (coil) await story.grow(seed, coil);
    if (turn) story.turn(turn, 0);
    if (uncover) story.uncover(...uncover);
    if (!birth) return null;
    await new Promise((r) => setTimeout(r, 400));
    const n = (v) => Math.round((v - innerWidth / 2) / RADIUS * 1000);
    return story.cage(8).map((r) => [Math.round(r.born * 1000), n(r.x), n(r.y), ...r.points.map((v, i) => (i % 3 === 2 ? v : n(v)))]);
  }, { seed, sheet, coil, turn, uncover, birth: !!birth, RADIUS });
  // The focus lands, and the shaders of the clay are there.
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(raw, name + '.png'), omitBackground: true });
  // Its strokes from the first on, twenty a second, in hundredths: whole beats, so that they can be repeated.
  const beats = jobs[name].beats && await page.evaluate(async () => {
    const { story } = window.__ignota, seen = [], t0 = performance.now();
    story.go();
    await new Promise((done) => { const step = () => { const t = (performance.now() - t0) / 1000; seen.push([t, story.stroke().closed]); if (t < 14) requestAnimationFrame(step); else done(); }; step(); });
    const all = Array.from({ length: 270 }, (_v, i) => { const j = Math.max(1, seen.findIndex(([t]) => t >= i / 20)), [a, b] = [seen[j - 1], seen[j]]; return Math.round(100 * (a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (i / 20 - a[0]) / (b[0] - a[0] || 1))))); });
    const starts = all.map((v, i) => i).filter((i) => i > 1 && all[i] > 4 && all[i - 1] <= 4);
    return all.slice(starts[0] - 1, starts.at(-1) - 1);
  });
  await context.close();
  return { seed, name: born.name, sheet, rings, beats: beats || undefined };
}

const crowded = async (work) => { try { return (await work).stdout; } catch (error) { throw Error(error.stderr || error); } };
async function press(name, { seed, name: called, sheet, rings, beats }) {
  const from = join(raw, name + '.png'), { photo } = jobs[name], big = join(raw, name + '-big.png');
  let entry = { seed, name: called, ...sheet, beats };
  let width;
  if (photo) { if (photo[3]) entry.circle = { of: photo.slice(0, 2), at: photo[3] }; width = Number(await crowded(run('magick', [from, '-format', '%w', 'info:']))); await crowded(run('magick', [from, '-alpha', 'off', big])); } else {
    // Cut to what there is of the animal, which is noted in radii from the middle of its circle.
    const [w, h, x, y, W, H] = (await crowded(run('magick', [from, '-channel', 'A', '-threshold', '2%', '+channel', '-trim', '-format', '%w %h %X %Y %W %H', 'info:']))).trim().split(/\s+/).map(Number);
    await crowded(run('magick', [from, '-crop', `${w}x${h}+${x}+${y}`, '+repage', big]));
    const at = (v, all) => Number(((v / all * FRAME) - FRAME / 2).toFixed(4));
    entry = { ...entry, box: [at(x, W), at(y, H), at(x + w, W), at(y + h, H)], size: [w, h] };
    width = w;
  }
  const small = photo ? Math.round(width * 0.62) : Math.round(width * 0.7), files = {};
  const half = join(raw, name + '-half.png');
  await crowded(run('magick', [big, '-resize', `${small}x`, half]));
  const avif = (input, output, q) => run('avifenc', ['-q', q, '--qalpha', '80', '-s', '4', '-j', '4', '-y', '420', input, join(OUT, output)]);
  const quality = photo ? '58' : '62';
  await Promise.all([
    crowded(avif(big, `${name}.avif`, quality)), crowded(avif(half, `${name}-s.avif`, quality)),
    // For whoever cannot read the first kind.
    crowded(run('cwebp', ['-quiet', '-q', '80', '-alpha_q', '90', '-m', '6', half, '-o', join(OUT, `${name}.webp`)])),
  ]);
  files.widths = [small, width];
  if (rings) writeFileSync('src/story/birth.json', JSON.stringify(rings));
  console.log(name.padEnd(13), String(width).padStart(5), ['.avif', '-s.avif', '.webp'].map((e) => `${Math.round(statSync(join(OUT, name + e)).size / 1024)} KB`).join('  '), called);
  return { ...entry, ...files };
}

const site = await serve(args[0] ?? 'dist');
const browser = await chromium.launch({ executablePath: chromiumPath(), args: FLAGS, ignoreDefaultArgs: ['--headless'], headless: false });
const pressing = [];
try {
  const queue = Object.keys(jobs).filter((n) => wanted.includes(n));
  await Promise.all([0, 1, 2].map(async () => {
    for (let name; (name = queue.shift());) { const shot = await take(browser, site.url, name); if (shot) pressing.push(press(name, shot).then((e) => { list[name] = e; })); }
  }));
} finally { await browser.close(); site.close(); }
await Promise.all(pressing);
const order = Object.keys(jobs).concat(Object.keys(list)).filter((n, i, all) => list[n] && all.indexOf(n) === i);
writeFileSync(LIST, `{\n${order.map((n) => `  ${JSON.stringify(n)}: ${JSON.stringify(list[n])}`).join(',\n')}\n}\n`);
if (!value('raw', '')) rmSync(raw, { recursive: true, force: true });
