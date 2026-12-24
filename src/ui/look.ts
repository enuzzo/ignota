import './look.css';
import { sheetFor, type Coat, type Sheet } from '../story/colours';
import { acts } from './tries';
import { photo, type Item } from './worlds';

/**
 * The colours of the interface: two flat inks, the ones that the animal on the screen carries in its genes
 * (story/colours.ts). A tank and the microscope have no coat: theirs are read from their photograph.
 */
const chroma = (r: number, g: number, b: number) => Math.max(r, g, b) - Math.min(r, g, b);
const hex = (v: number[]) => '#' + v.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

/** What a photograph is made of: its air, and its strongest colour. */
async function coatOf(item: Item): Promise<Coat> {
  const img = new Image();
  img.src = photo(item);
  await img.decode();
  const c = document.createElement('canvas'), w = (c.width = 28), h = (c.height = 14), x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, all = [0, 0, 0], vivid: { v: number[]; k: number }[] = [];
  for (let i = 0; i < d.length; i += 4) { const v = [d[i], d[i + 1], d[i + 2]]; v.forEach((q, j) => (all[j] += q / (w * h))); vivid.push({ v, k: chroma(v[0], v[1], v[2]) }); }
  vivid.sort((a, b) => b.k - a.k);
  const strong = hex(vivid[6].v), air = hex(all);
  return { skin: air, mark: strong, tip: strong, inner: air };
}
const light = (c: string) => [1, 3, 5].reduce((s, i, j) => s + parseInt(c.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][j], 0);

let turn = 0;
export async function dress(item: Item) {
  const mine = ++turn, look = new URLSearchParams(location.search).get('look') ?? 'a';
  // The page of a creature knows its coat once the new animal stands there.
  await new Promise(requestAnimationFrame);
  const known = acts.coat?.();
  const seed = known?.seed ?? [...item.id].reduce((s, c) => Math.imul(s, 31) + c.charCodeAt(0), 7);
  const sheet: Sheet = sheetFor(known ?? (await coatOf(item)), seed);
  if (mine !== turn) return;
  const root = document.documentElement, [dark, pale] = light(sheet.page) < light(sheet.ink) ? [sheet.page, sheet.ink] : [sheet.ink, sheet.page];
  root.dataset.look = look;
  for (const [k, v] of Object.entries({ page: sheet.page, 'sheet-ink': sheet.ink, dark, pale })) root.style.setProperty('--' + k, v);
  // The tiles have another size now: the chosen one goes back to the middle.
  requestAnimationFrame(() => {
    const row = document.querySelector<HTMLElement>('#strip .row'), b = row?.querySelector<HTMLElement>('[aria-current]');
    if (row && b) row.scrollLeft = b.offsetLeft - row.offsetLeft + (b.offsetWidth - row.clientWidth) / 2;
  });
  // The voice of the guide comes along.
  void import('./guide').then((m) => m.voice()).then(() => { if (look === 'c') fit(); window.dispatchEvent(new Event('room')); });
}
/** The name as wide as the window: its letters stretch before they grow. */
function fit() {
  const name = document.querySelector<HTMLElement>('#name, #tank-name'), W = innerWidth, most = innerHeight * (W < 700 ? 0.11 : 0.2);
  if (!name) return;
  const x = document.createElement('canvas').getContext('2d')!, words = name.textContent ?? '';
  x.font = '850 100px Anybody';
  // Measured at the natural width of the letters, which is 100.
  const natural = x.measureText(words).width / 100, room = W - 2 * parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--m'));
  const size = Math.min(most, room / (natural * 0.62)), wide = Math.min(150, Math.max(50, (room / (natural * size)) * 100 * 0.96));
  document.documentElement.style.setProperty('--giant', size + 'px');
  document.documentElement.style.setProperty('--wide', String(wide));
}
addEventListener('resize', fit);
