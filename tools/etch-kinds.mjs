// Draws the kinds of the menu at the top as groups of outlines: public/wall/kind-<world>.bin and kind-<world>-wide.bin.
// The same lines the loader draws (src/ui/etch.ts), several subjects together, those in front hiding those behind.
//   node tools/etch-kinds.mjs [world ...]
// Run it again when a subject changes its looks. The tanks come from public/aquarium/line-*.bin: tools/etch-tanks.mjs first.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

/** Who stands for a kind, from front to back: [subject, x, y, size] on a tall card, then on a wide one, in card heights. */
const groups = {
  aquatic: { bell: 1000445, ammonite: 1000088, pisces: 2020004896, siphon: 1005953, umbra: 2000000011 },
  terrestrial: { orchid: 1009421, crawler: 1013790, lantern: 1000377, seedhead: 1010968, walker: 1001550 },
  micro: { valve: 1000009706, corona: 2100013614, helix: 2120015568, lobe: 2100022407, rod: 2120056602 },
  fresh: ['nebari', 'mori', 'yamanami'], sea: ['nemus', 'aurea', 'conca'], ignota: ['leuke', 'amalthea', 'antheia'],
};
const layouts = {
  aquatic: [[['bell', .5, .36, .6], ['ammonite', .24, .77, .4], ['pisces', .74, .75, .44], ['umbra', .13, .2, .34], ['siphon', .87, .22, .34]],
    [['bell', 1.26, .5, .88], ['ammonite', .62, .56, .72], ['pisces', 1.94, .52, .78], ['umbra', .14, .4, .62], ['siphon', 2.36, .46, .76]]],
  terrestrial: [[['orchid', .5, .36, .62], ['crawler', .28, .79, .44], ['walker', .74, .78, .42], ['lantern', .14, .3, .42], ['seedhead', .84, .28, .46]],
    [['orchid', 1.26, .5, .9], ['crawler', .66, .66, .66], ['walker', 1.86, .62, .66], ['lantern', .2, .44, .74], ['seedhead', 2.3, .46, .8]]],
  micro: [[['valve', .5, .42, .5], ['corona', .23, .77, .36], ['lobe', .76, .77, .42], ['helix', .16, .25, .4], ['rod', .86, .22, .34]],
    [['valve', 1.26, .5, .86], ['corona', .66, .55, .68], ['lobe', 1.9, .5, .78], ['helix', .16, .44, .7], ['rod', 2.38, .46, .7]]],
};
const tankLayout = [[[.56, .72, 1.02], [.42, .47, .84], [.6, .24, .7]], [[1.3, .58, 1.5], [.42, .5, 1.24], [2.2, .5, 1.24]]];

const asked = process.argv.slice(2), side = 560;
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = [chromium.executablePath(), ...(existsSync(cache) ? readdirSync(cache) : [])
  .filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
  .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))].find((p) => existsSync(p));

/** The lines of a packed drawing. */
function unpack(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), lines = [];
  for (let at = 6; at < d.byteLength; ) {
    const n = d.getInt16(at, true);
    let x = d.getInt16(at + 2, true), y = d.getInt16(at + 4, true);
    const line = { p: [x / 16, y / 16], width: d.getUint8(at + 6) / 40, alpha: d.getUint8(at + 7) / 255, away: d.getUint8(at + 8) / 255 };
    at += 10;
    for (let i = 0; i < n; i++) line.p.push((x += d.getInt8(at++)) / 16, (y += d.getInt8(at++)) / 16);
    lines.push(line);
  }
  return { w: d.getInt16(0, true), h: d.getInt16(2, true), lines };
}

const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}`;
const { etch } = await server.ssrLoadModule('/src/ui/etch.ts');
const browser = await chromium.launch({ executablePath, args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });

/** Only the subject: its largest piece, and those not much smaller. */
function alone(depth) {
  const piece = new Int32Array(depth.length), sizes = [0];
  depth.forEach((v, start) => {
    if (!v || piece[start]) return;
    const n = sizes.length, todo = [start];
    piece[start] = n;
    let size = 0;
    for (let i; (i = todo.pop()) !== undefined; size++) for (const j of [i - 1, i + 1, i - side, i + side]) if (depth[j] && !piece[j]) { piece[j] = n; todo.push(j); }
    sizes.push(size);
  });
  const least = Math.max(...sizes) * .12;
  return depth.map((v, i) => (sizes[piece[i]] > least ? v : 0));
}
/** One subject alone: its lines, and where its body covers what is behind. */
async function portrait(page, seed, small, land = 0) {
  await page.evaluate((seed) => (location.hash = '#' + seed), seed);
  await page.waitForTimeout(1800);
  let depth;
  if (small) {
    // The microscope has no depth: how far a point is from the colour of the field stands for it.
    const shot = (await page.screenshot({ type: 'png' })).toString('base64');
    depth = await page.evaluate(async ([shot, s]) => {
      const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + shot)).blob(), { resizeWidth: s, resizeHeight: s });
      const c = new OffscreenCanvas(s, s).getContext('2d');
      c.filter = 'blur(2.6px)';
      c.drawImage(image, 0, 0);
      const { data } = c.getImageData(0, 0, s, s), far = [];
      const ring = [...Array(s * s).keys()].filter((i) => { const x = i % s, y = (i - x) / s; return x < 12 || y < 12 || x > s - 13 || y > s - 13; });
      const mid = [0, 1, 2].map((k) => ring.map((i) => data[4 * i + k]).sort((a, b) => a - b)[ring.length >> 1]);
      for (let i = 0; i < s * s; i++) { const d = Math.hypot(...mid.map((m, k) => data[4 * i + k] - m)); far.push(d < 20 ? 0 : 400 - Math.min(230, d)); }
      return far;
    }, [shot, side]);
  } else depth = await page.evaluate(async ([s, land]) => {
    const [{ survey }] = await Promise.all([import('/src/render/survey.ts')]);
    // The animal is the last thing put on the stage.
    const body = window.__ignota.scene().children.filter((o) => o.type === 'Group').at(-1), own = new Set();
    body.traverse((o) => own.add(o));
    for (let o = body; o; o = o.parent) own.add(o);
    const depth = await survey(s, s, (o) => own.has(o)), camera = window.__ignota.camera(), m = camera.matrixWorld.elements;
    if (!land) return [...depth];
    // A land specimen stands on its moss: only what rises from it is drawn.
    const slope = Math.tan(camera.fov * Math.PI / 360), high = depth.map((z, i) => {
      const x = (2 * (i % s) / s - 1) * slope * z, y = (1 - 2 * Math.floor(i / s) / s) * slope * z;
      return z ? m[1] * x + m[5] * y - m[9] * z + m[13] : NaN;
    });
    const up = [...high].filter((v) => v === v).sort((a, b) => a - b), foot = up[Math.floor(up.length * .05)], head = up.at(-1);
    return [...depth].map((z, i) => high[i] > foot + (head - foot) * land ? z : 0);
  }, [side, land]);
  depth = alone(Float32Array.from(depth));
  let l = side, r = 0, t = side, b = 0;
  depth.forEach((v, i) => { if (v) { const x = i % side, y = (i - x) / side; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } });
  const { lines } = unpack(new Uint8Array(etch({ depth, w: side, h: side })));
  return { lines, solid: (x, y) => x > 0 && y > 0 && x < side - 1 && y < side - 1 && depth[Math.round(y) * side + Math.round(x)] > 0, cx: (l + r) / 2, cy: (t + b) / 2, size: Math.max(r - l, b - t) };
}
/** A tank is hidden and hides as a box of glass. */
function vessel(name) {
  const { w, h, lines } = unpack(readFileSync(`public/aquarium/line-${name}.bin`));
  const [front] = lines, xs = front.p.filter((_, i) => i % 2 === 0), ys = front.p.filter((_, i) => i % 2);
  const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
  return { lines, solid: (x, y) => x > l - 3 && x < r + 3 && y > t - 3 && y < b + 3, cx: w / 2, cy: h / 2, size: r - l };
}

/** Drops the points that a straight line would replace (Douglas and Peucker). */
function thin(p, off = .45) {
  const keep = new Set([0, p.length / 2 - 1]), todo = [[0, p.length / 2 - 1]];
  for (let part; (part = todo.pop()); ) {
    const [a, b] = part, dx = p[2 * b] - p[2 * a], dy = p[2 * b + 1] - p[2 * a + 1], l = Math.hypot(dx, dy);
    let far = off, at = -1;
    for (let i = a + 1; i < b; i++) {
      const x = p[2 * i] - p[2 * a], y = p[2 * i + 1] - p[2 * a + 1], d = l ? Math.abs(x * dy - y * dx) / l : Math.hypot(x, y);
      if (d > far) { far = d; at = i; }
    }
    if (at > 0) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return [...keep].sort((a, b) => a - b).flatMap((i) => [p[2 * i], p[2 * i + 1]]);
}
/** Places the subjects on a card `W` by `H` and lets the ones in front hide the others. */
function group(parts, W, H) {
  const placed = parts.map(([s, x, y, size]) => ({ s, k: size * H / s.size, x: x * H, y: y * H })), out = [];
  placed.forEach(({ s, k, x, y }, n) => {
    const front = placed.slice(0, n);
    for (const line of s.lines) {
      let run = [];
      const flush = () => {
        const long = run.reduce((sum, v, i) => i > 1 && i % 2 === 0 ? sum + Math.hypot(v - run[i - 2], run[i + 1] - run[i - 1]) : sum, 0);
        if (long > 15) out.push({ ...line, p: thin(run), width: line.width, away: Math.min(1, line.away * .8 + n * .07), order: n });
        run = [];
      };
      for (let i = 0; i < line.p.length; i += 2) {
        const X = (line.p[i] - s.cx) * k + x, Y = (line.p[i + 1] - s.cy) * k + y;
        const hidden = X < 0 || Y < 0 || X > W || Y > H || front.some((f) => { const u = (X - f.x) / f.k + f.s.cx, v = (Y - f.y) / f.k + f.s.cy; return [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].some(([a, b]) => f.s.solid(u + a / f.k, v + b / f.k)); });
        if (hidden) flush(); else run.push(X, Y);
      }
      flush();
    }
  });
  return Buffer.from(etch({ depth: new Float32Array(1), w: W, h: H }, out));
}

try {
  const page = await browser.newPage({ viewport: { width: 800, height: 800 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.error(String(e)));
  await page.goto(base + '?tier=high&bench#1000445');
  await page.waitForFunction(() => window.__ignota && !document.getElementById('genesis'), null, { timeout: 90000 });
  await page.addStyleTag({ content: 'body > *:not(#stage), #stage > *:not(canvas) { display: none !important }' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  for (const [world, who] of Object.entries(groups)) {
    if (asked.length && !asked.includes(world)) continue;
    const parts = {};
    if (Array.isArray(who)) for (const name of who) parts[name] = vessel(name);
    else for (const [id, seed] of Object.entries(who)) parts[id] = await portrait(page, seed, world === 'micro', world === 'terrestrial' ? (id === 'crawler' || id === 'walker' ? .13 : .09) : 0);
    for (const [i, [suffix, W, H]] of [['', 720, 749], ['-wide', 1000, 397]].entries()) {
      const plan = Array.isArray(who) ? who.map((name, n) => [parts[name], ...tankLayout[i][n]]) : layouts[world][i].map(([id, ...at]) => [parts[id], ...at]);
      const drawing = group(plan, W, H);
      writeFileSync(`public/wall/kind-${world}${suffix}.bin`, drawing);
      console.log(world + suffix, (drawing.length / 1024).toFixed(1) + ' kB');
    }
  }
} finally {
  await browser.close();
  await server.close();
}
