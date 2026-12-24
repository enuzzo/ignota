import { sheetFor, type Coat } from '../story/colours';
import { acts } from './tries';
import { photo, type Item } from './worlds';

/**
 * The interface is a flat sheet with a window cut in it, printed in two inks: the ones the animal on the screen carries in
 * its genes (story/colours.ts). A tank and the microscope have no coat: theirs are read from their photograph.
 */
type Rgb = [r: number, g: number, b: number];
const parse = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as Rgb;
const hex = (v: number[]) => '#' + v.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
let page: Rgb = [15, 61, 107], ink: Rgb = [255, 138, 104];

/** The ink of a line in a drawing: `away` 0 is the ink itself, 1 the page. */
export const shade = (away: number) => hex(ink.map((c, i) => c + (page[i] - c) * away));

/** What a photograph is made of: its air, and its strongest colour. */
async function coatOf(item: Item): Promise<Coat> {
  const img = new Image();
  img.src = photo(item);
  await img.decode();
  const c = document.createElement('canvas'), w = (c.width = 28), h = (c.height = 14), x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, air = [0, 0, 0], dots: number[][] = [];
  for (let i = 0; i < d.length; i += 4) dots.push([d[i], d[i + 1], d[i + 2]]);
  for (const dot of dots) dot.forEach((v, j) => (air[j] += v / dots.length));
  const chroma = (v: number[]) => Math.max(...v) - Math.min(...v);
  // Not the very strongest: one bright eye is not the colour of a tank.
  const strong = hex(dots.sort((a, b) => chroma(b) - chroma(a))[6]);
  return { skin: hex(air), mark: strong, tip: strong, inner: hex(air) };
}

let turn = 0;
/** Prints the sheet again for who is on the screen now. Whoever draws with the inks hears `inks` on the window. */
export async function dress(item: Item) {
  const mine = ++turn, root = document.documentElement;
  // The page of a creature knows its coat once the new animal stands there.
  await Promise.resolve();
  const known = acts.coat?.();
  const seed = known?.seed ?? [...item.id].reduce((s, c) => Math.imul(s, 31) + c.charCodeAt(0), 7);
  const coat = known ?? (await coatOf(item).catch(() => undefined));
  if (mine !== turn || !coat) return;
  const sheet = sheetFor(coat, seed);
  page = parse(sheet.page);
  ink = parse(sheet.ink);
  root.style.setProperty('--page', sheet.page);
  root.style.setProperty('--sheet-ink', sheet.ink);
  // The tag is of cream paper: on a pale sheet it would be lost, and is cut from the ink instead.
  root.classList.toggle('pale', (page[0] * 299 + page[1] * 587 + page[2] * 114) / 1000 > 150);
  document.querySelector('[name=theme-color]')?.setAttribute('content', sheet.page);
  window.dispatchEvent(new Event('inks'));
  // The first sheet is there at once, the next ones dye it.
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('dyed')));
}
