// Draws the icons in public/ from the one description of the mark, the function `mark` in index.html:
//   node tools/mark.mjs
import { chromium } from 'playwright-core';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const source = readFileSync('index.html', 'utf8').match(/^ {8}function mark\([\s\S]*?^ {8}\}$/m)?.[0];
if (!source) throw new Error('index.html no longer has the function mark');
const BLUE = '#103c69';

// The drawing: a context that writes down what it is asked to draw.
const lines = [], at = (v) => +v.toFixed(1);
let path = '';
const pen = {
  beginPath: () => (path = ''),
  moveTo: (x, y) => (path += `M${at(x)} ${at(y)}`),
  lineTo: (x, y) => (path += `L${at(x)} ${at(y)}`),
  stroke: () => lines.push(`<path d="${path}" fill="none" stroke="${pen.strokeStyle}" stroke-width="${at(pen.lineWidth)}" stroke-linecap="round" stroke-linejoin="round"/>`),
  fillRect: (x, y, w, h) => lines.push(`<path d="M${at(x)} ${at(y)}h${at(w)}v${at(h)}h${at(-w)}z" fill="${pen.fillStyle}"/>`),
};
new Function('c', `${source}; mark(c, 100, 100, 100, 1, 0, true);`)(pen);
writeFileSync('public/mark.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="${BLUE}"/>${lines.join('')}</svg>\n`);

const cache = join(homedir(), 'Library/Caches/ms-playwright');
const found = existsSync(chromium.executablePath()) || !existsSync(cache) ? undefined
  : readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find(existsSync);
const browser = await chromium.launch({ executablePath: found, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  // Android cuts a maskable icon down to a circle of four fifths: the mark stays inside it.
  for (const [name, size, part] of [['icon-180', 180, 1], ['icon-192', 192, 1], ['icon-512', 512, 1], ['icon-mask', 512, 0.9]]) {
    const url = await page.evaluate(`(() => {
      const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { alpha: false });
      canvas.width = canvas.height = ${size};
      ${source}
      mark(c, ${size}, ${size}, ${size * part}, 1, 0);
      return canvas.toDataURL('image/png');
    })()`);
    writeFileSync(`public/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
}
