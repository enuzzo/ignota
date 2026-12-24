// Draws the forms a family takes, for its tile in the drawer: public/wall/form-<family>.webp.
// Five specimens of each, as different from one another as can be found among a handful drawn like the page draws them.
// What is kept is not lines but relief, 160 by 120 points each, one under the other, 0 where there is nothing and pale
// where the body comes close: src/ui/forms.ts draws the lines, and can so turn one specimen into the next.
//   node tools/forms.mjs [family ...]      --try 9: how many are drawn to choose from      --lock dir: one GPU job at a time
import { existsSync, mkdirSync, readdirSync, rmdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const args = process.argv.slice(2), option = (name, otherwise) => { const i = args.indexOf(name); return i < 0 ? otherwise : args.splice(i, 2)[1]; };
const tries = Number(option('--try', 9)), lock = option('--lock', ''), side = 640, W = 160, H = 120, kept = 5;
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const executablePath = [chromium.executablePath(), ...(existsSync(cache) ? readdirSync(cache) : [])
  .filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
  .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))].find((p) => existsSync(p));
let held = false;
const free = () => { if (held) { held = false; try { rmdirSync(lock); } catch { /* Somebody tidied it away. */ } } };
async function turn() {
  // Whoever was waiting comes first.
  if (lock && !held) await new Promise((r) => setTimeout(r, 150));
  while (lock && !held) {
    // Many tries at a time: whoever gives it back may ask again within a millisecond.
    for (let k = 0; k < 400 && !held; k++) try { mkdirSync(lock); held = true; } catch { /* Somebody else's turn. */ }
    if (!held) await new Promise((r) => setTimeout(r, 1));
  }
}
process.on('exit', free);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(1));

const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}`;
const { draw, groups } = await server.ssrLoadModule('/src/genome/collection.ts');
const { toHash } = await server.ssrLoadModule('/src/genome/genome.ts');

/** Only the subject: its largest piece, and those not under `share` of it. `company`: whoever the frame cuts is a neighbour. */
function alone(depth, share, company) {
  const piece = new Int32Array(depth.length), sizes = [0];
  depth.forEach((v, start) => {
    if (!v || piece[start]) return;
    const n = sizes.length, todo = [start];
    piece[start] = n;
    let size = 0;
    for (let i; (i = todo.pop()) !== undefined; size++) for (const j of [i - 1, i + 1, i - side, i + side]) if (depth[j] && !piece[j]) { piece[j] = n; todo.push(j); }
    sizes.push(size);
  });
  if (company) {
    const cut = new Set();
    for (let k = 0; k < side; k++) for (const i of [k, k + side * (side - 1), k * side, k * side + side - 1]) cut.add(piece[i]);
    if (sizes.some((n, p) => n > 2500 && !cut.has(p))) for (const p of cut) sizes[p] = 0;
  }
  const least = Math.max(...sizes) * share;
  return depth.map((v, i) => (sizes[piece[i]] > least ? v : 0));
}
/** Something floats above the ground: a cup whose stalk was too clear to be seen. */
function floats(body) {
  const rows = body.reduce((r, v, i) => (v ? [Math.min(r[0], Math.floor(i / side)), Math.floor(i / side)] : r), [side, 0]), floor = rows[1] - (rows[1] - rows[0]) * .22;
  const seen = new Uint8Array(body.length), todo = [];
  body.forEach((v, i) => { if (v && i / side > floor) { seen[i] = 1; todo.push(i); } });
  for (let i; (i = todo.pop()) !== undefined;) for (const j of [i - 1, i + 1, i - side, i + side]) if (body[j] && !seen[j]) { seen[j] = 1; todo.push(j); }
  return body.some((v, i) => v && !seen[i]);
}
/** The relief of what is on the stage, on the paper of a tile. */
function relief(depth) {
  const seen = depth.filter((v) => v).sort();
  if (seen.length < 60) return undefined;
  const near = seen[Math.floor(seen.length * .005)], far = seen[Math.floor(seen.length * .985)];
  // Half by distance, half by how much of the body lies behind: a flat fish gets its lines too.
  const rank = new Float32Array(257);
  for (let i = 0, k = 0; k <= 256; k++) { while (i < seen.length && seen[i] <= near + (far - near) * k / 256) i++; rank[k] = i / seen.length; }
  const height = (z) => { const u = Math.min(1, Math.max(0, (z - near) / (far - near || 1))); return .24 + .76 * (1 - .5 * u - .5 * rank[Math.round(256 * u)]); };
  let l = side, r = 0, t = side, b = 0;
  depth.forEach((v, i) => { if (v) { const x = i % side, y = (i - x) / side; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } });
  const k = Math.max((r - l) / (W * .9), (b - t) / (H * .86)), cx = (l + r) / 2, cy = (t + b) / 2, out = new Float32Array(W * H), n = Math.max(2, Math.ceil(k));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = Math.round(cx + (x - W / 2 + (i + .5) / n) * k), v = Math.round(cy + (y - H / 2 + (j + .5) / n) * k), z = u < 0 || v < 0 || u >= side || v >= side ? 0 : depth[v * side + u];
      if (z) sum += height(z);
    }
    out[y * W + x] = sum / (n * n);
  }
  // The steps of the grid must not show in a line.
  for (const step of [1, W, 1, W]) { const from = out.slice(); for (let i = W; i < out.length - W; i++) out[i] = (from[i - step] + 2 * from[i] + from[i + step]) / 4; }
  return out;
}
const apart = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;

const browser = await chromium.launch({ executablePath, args: ['--headless=new', '--use-mock-keychain', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 800 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.error(String(e)));
  // On land the animal is cut out of its picture: neither moss nor logs belong to its form.
  let place;
  async function open(land) {
    if (place === land) return;
    await page.goto('about:blank');
    await page.goto(base + (land ? '?tier=high&bench&cutout#1001870' : '?tier=high&bench#1000445'));
    await page.waitForFunction(() => window.__ignota && !document.getElementById('genesis'), null, { timeout: 90000 });
    await page.addStyleTag({ content: 'body > *:not(#stage), #stage > *:not(canvas) { display: none !important }' });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    place = land;
  }
  for (const [world, list] of groups('all')) for (const id of Object.keys(list)) {
    if (id === 'cephalopods' || (args.length && !args.includes(id))) continue;
    await turn();
    await open(world === 'terrestrial');
    // The same specimens at every run.
    let state = [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
    Math.random = () => { state = (state + 0x6d2b79f5) >>> 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const found = [];
    for (let n = 0; n < tries; n++) {
      const seed = toHash(draw(world, id));
      const there = await page.evaluate(() => window.__ignota.scene().children.filter((o) => o.type === 'Group').at(-1)?.uuid);
      await page.evaluate((s) => (location.hash = s), seed);
      // On the stage and on its label. The microscope changes what it shows without a new body.
      const came = await page.waitForFunction(([old, number, small]) => document.getElementById('label')?.textContent.replace(/\D/g, '').includes(number)
        && (small || window.__ignota.scene().children.filter((o) => o.type === 'Group').at(-1)?.uuid !== old), [there, seed.slice(1), world === 'micro'], { timeout: 15000 }).catch(() => null);
      if (!came) { console.log(id, seed, 'did not come'); continue; }
      await page.waitForTimeout(world === 'micro' ? 1300 : 350);
      let depth;
      if (world === 'micro') {
        // The microscope has no depth: how far a point is from the colour of the field stands for it. The field is brighter
        // in the middle: its light is followed inwards from the rim, as far as it changes gently.
        const shot = (await page.screenshot({ type: 'png' })).toString('base64');
        depth = await page.evaluate(async ([shot, s]) => {
          const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + shot)).blob(), { resizeWidth: s, resizeHeight: s });
          const c = new OffscreenCanvas(s, s).getContext('2d');
          c.filter = 'blur(3.5px)';
          c.drawImage(image, 0, 0);
          const { data } = c.getImageData(0, 0, s, s), far = [];
          const ring = [...Array(s * s).keys()].filter((i) => { const x = i % s, y = (i - x) / s; return x < 12 || y < 12 || x > s - 13 || y > s - 13; });
          const mid = [0, 1, 2].map((k) => ring.map((i) => data[4 * i + k]).sort((a, b) => a - b)[ring.length >> 1]);
          let light = mid.map((m) => [m, 0, 0]);
          const at = (i) => { const x = i % s, r = ((x - s / 2) ** 2 + ((i - x) / s - s / 2) ** 2) / (s * s / 2); return [1, r, r * r]; };
          const off = (i, b) => Math.hypot(...light.map((l, k) => data[4 * i + k] - l[0] * b[0] - l[1] * b[1] - l[2] * b[2]));
          for (let round = 0; round < 24; round++) {
            const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
            for (let i = 0; i < s * s; i += 7) {
              const b = at(i);
              if (off(i, b) > 16) continue;
              for (let p = 0; p < 3; p++) { for (let q = 0; q < 3; q++) m[p][q] += b[p] * b[q]; for (let k = 0; k < 3; k++) v[k][p] += b[p] * data[4 * i + k]; }
            }
            for (let p = 0; p < 3; p++) m[p][p] += 1;
            const det = (a) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
            const all = det(m);
            light = v.map((y) => [0, 1, 2].map((c) => det(m.map((row, p) => row.map((n, q) => (q === c ? y[p] : n)))) / all));
          }
          // A thin clear stalk hardly differs from the field: what is faint counts where it leads on from what is plain.
          const d = Array.from({ length: s * s }, (_, i) => off(i, at(i))), rest = d.filter((v) => v < 16).sort((a, b) => a - b);
          const faint = Math.min(20, Math.max(8, 3.2 * (rest[rest.length >> 1] ?? 4))), trail = [];
          for (let i = 0; i < s * s; i++) { far.push(0); if (d[i] >= 24) trail.push(i); }
          for (let i; (i = trail.pop()) !== undefined;) {
            if (far[i]) continue;
            far[i] = 400 - Math.min(230, d[i]);
            for (const j of [i - 1, i + 1, i - s, i + s]) if (d[j] >= faint && !far[j]) trail.push(j);
          }
          // A corner the light does not reach is not a body either.
          for (const c of [0, s - 1, s * (s - 1), s * s - 1]) for (const dark = [c]; dark.length;) {
            const i = dark.pop();
            if (!far[i] || d[i] > 90) continue;
            far[i] = 0;
            const x = i % s;
            if (x) dark.push(i - 1);
            if (x < s - 1) dark.push(i + 1);
            if (i >= s) dark.push(i - s);
            if (i < s * (s - 1)) dark.push(i + s);
          }
          // What an outline closes belongs to the body, clear as it may be.
          const out = new Uint8Array(s * s), todo = [];
          const reach = (i) => { if (!far[i] && !out[i]) { out[i] = 1; todo.push(i); } };
          for (let k = 0; k < s; k++) { reach(k); reach(s * (s - 1) + k); reach(k * s); reach(k * s + s - 1); }
          for (let i; (i = todo.pop()) !== undefined;) { const x = i % s; if (x) reach(i - 1); if (x < s - 1) reach(i + 1); if (i >= s) reach(i - s); if (i < s * (s - 1)) reach(i + s); }
          return far.map((v, i) => v || (out[i] ? 0 : 372));
        }, [shot, side]);
      } else depth = await page.evaluate(async (s) => {
        const { survey } = await import('/src/render/survey.ts');
        // The animal is the last thing put on the stage.
        const body = window.__ignota.scene().children.filter((o) => o.type === 'Group').at(-1), own = new Set();
        body.traverse((o) => own.add(o));
        for (let o = body; o; o = o.parent) own.add(o);
        return [...await survey(s, s, (o) => own.has(o))];
      }, side);
      // Beside a plant lie its pebbles.
      const body = alone(Float32Array.from(depth), world === 'terrestrial' ? .22 : world === 'micro' ? .1 : .04, ['capsid', 'rod'].includes(id)), map = relief(body);
      const cut = body.some((v, i) => v && (i % side === 0 || i % side === side - 1 || i < side || i >= side * (side - 1)));
      let area = 0, rim = 0;
      body.forEach((v, i) => { if (v) { area++; if (!body[i - 1] || !body[i + 1] || !body[i - side] || !body[i + side]) rim++; } });
      if (map && id === 'stalk' && floats(body)) console.log(id, seed, 'floats');
      else if (map) found.push({ seed, map, cut, ink: map.reduce((s, v) => s + v, 0), rags: rim / area }); else console.log(id, seed, 'left nothing to draw');
    }
    if (found.length < 2) { console.log(id, 'SKIPPED'); free(); continue; }
    // Whoever leaves the picture is drawn only if there are not enough others.
    const whole = found.filter((f) => !f.cut);
    if (whole.length >= kept) found.splice(0, found.length, ...whole);
    // Through a microscope some come out in shreds, and shreds are what differs most from everything: they stay out.
    if (world === 'micro') {
      const middle = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], ink = middle(found.map((f) => f.ink)), rags = middle(found.map((f) => f.rags));
      const sound = found.filter((f) => f.ink > .6 * ink && f.rags < 1.35 * rags);
      if (sound.length >= 3) found.splice(0, found.length, ...sound);
    }
    // The most typical first, then whoever is farthest from all those chosen.
    const sum = found.map((a) => found.reduce((s, b) => s + apart(a.map, b.map), 0)), chosen = [found[sum.indexOf(Math.min(...sum))]];
    while (chosen.length < kept && chosen.length < found.length) {
      const rest = found.filter((f) => !chosen.includes(f)), room = rest.map((f) => Math.min(...chosen.map((c) => apart(f.map, c.map))));
      chosen.push(rest[room.indexOf(Math.max(...room))]);
    }
    while (chosen.length < kept) chosen.push(chosen[chosen.length % found.length]);
    const bytes = await page.evaluate(async ([maps, w, h]) => {
      const canvas = new OffscreenCanvas(w, h * maps.length), c = canvas.getContext('2d'), image = c.createImageData(w, h * maps.length);
      maps.flat().forEach((v, i) => image.data.set([v, v, v, 255], 4 * i));
      c.putImageData(image, 0, 0);
      return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 1 })).arrayBuffer())];
    }, [chosen.map((f) => [...f.map].map((v) => Math.round(v * 255))), W, H]);
    writeFileSync(`public/wall/form-${id}.webp`, Buffer.from(bytes));
    console.log(id, (bytes.length / 1024).toFixed(1) + ' kB', chosen.map((f) => f.seed).join(' '));
    free();
  }
} finally {
  await browser.close();
  await server.close();
  free();
}
