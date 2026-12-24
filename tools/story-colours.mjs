// Every ink of the story page on its sheet: the contrast, and which pairs fail 4.5:1.
import { build } from 'vite';
const { output } = (await build({ logLevel: 'error', configFile: false, build: { write: false, lib: { entry: 'src/story/colours.ts', formats: ['es'] } } }))[0];
const { shelf } = await import('data:text/javascript,' + encodeURIComponent(output[0].code));
const light = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
let bad = 0;
for (const [page, ...inks] of shelf) for (const ink of inks) {
  const [a, b] = [light(page), light(ink)].sort((x, y) => y - x), c = (a + 0.05) / (b + 0.05);
  if (c < 4.5) { bad++; console.log(page, ink, c.toFixed(2)); }
}
console.log(bad ? `${bad} pairs too close` : `${shelf.length} sheets, every ink reads`);
process.exit(bad ? 1 : 0);
