// Contact sheet of creature stills: one row per group, each still labelled with its seed.
//
//   node tools/contact-sheet.mjs <dir> <out.jpg> "<row>:<seed>,<seed>,..." ...
//
// Reads <dir>/<prefix><seed>-full.jpg and, when present, <dir>/<prefix><seed>-close.jpg
// (prefix from --prefix=, default "-"). Composes on a canvas in headless Chromium
// (playwright-core), so no image library is needed.
import { chromium } from 'playwright-core';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const prefix = (args.find((a) => a.startsWith('--prefix=')) ?? '--prefix=-').slice(9);
const [dir, out, ...rows] = args.filter((a) => !a.startsWith('--'));
if (!dir || !out || rows.length === 0) {
  console.error('usage: node tools/contact-sheet.mjs <dir> <out.jpg> "<row>:<seed>,<seed>" ...');
  process.exit(1);
}

const data = (file) => `data:image/jpeg;base64,${readFileSync(file).toString('base64')}`;
const plan = rows.map((row) => {
  const [name, list] = row.split(':');
  const cells = [];
  for (const seed of list.split(',')) {
    for (const view of ['full', 'close']) {
      const file = join(dir, `${prefix}${seed}-${view}.jpg`);
      if (existsSync(file)) cells.push({ label: `${seed} ${view}`, src: data(file) });
    }
  }
  return { name, cells };
});

/** Playwright's own Chromium, or the newest one already in its cache (macOS), as in bench.mjs. */
function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return (existsSync(cache) ? readdirSync(cache) : []).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    .find((path) => existsSync(path)) ?? own;
}

const browser = await chromium.launch({ executablePath: chromiumPath(), headless: true });
try {
  const page = await browser.newPage();
  // Drawn on a canvas in the page and read back as JPEG: a screenshot of a page this large
  // comes back with repeated tiles.
  const url = await page.evaluate(async (rows) => {
    const W = 320, H = 200, PAD = 6, NAME = 90;
    const cols = Math.max(...rows.map((r) => r.cells.length));
    const canvas = document.createElement('canvas');
    canvas.width = NAME + cols * (W + PAD) + PAD;
    canvas.height = rows.length * (H + PAD) + PAD;
    const g = canvas.getContext('2d');
    g.fillStyle = '#111';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.font = '14px ui-monospace, monospace';
    for (let r = 0; r < rows.length; r++) {
      const y = PAD + r * (H + PAD);
      g.fillStyle = '#ddd';
      g.fillText(rows[r].name, PAD, y + H / 2);
      for (let c = 0; c < rows[r].cells.length; c++) {
        const img = new Image();
        img.src = rows[r].cells[c].src;
        await img.decode();
        const x = NAME + c * (W + PAD);
        g.drawImage(img, x, y, W, H);
        const text = rows[r].cells[c].label;
        g.fillStyle = '#000a';
        g.fillRect(x + 4, y + 4, g.measureText(text).width + 8, 20);
        g.fillStyle = '#eee';
        g.fillText(text, x + 8, y + 19);
      }
    }
    return canvas.toDataURL('image/jpeg', 0.84);
  }, plan);
  writeFileSync(resolve(out), Buffer.from(url.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
console.log('wrote', out);
