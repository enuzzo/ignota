/**
 * The two colours of the page, chosen by the animal that stands on it. A printer's shelf of flat
 * inks, each with the few inks that read on it; the animal takes the sheet it stands out from most,
 * and the ink nearest to its own accent. Same animal, same page.
 */
export interface Coat { skin: string; mark: string; tip: string; inner: string }
export interface Sheet { page: string; ink: string }

/** Every pair reads at 4.5:1 or more (tools/story-colours.mjs). */
const SHELF: [page: string, ...inks: string[]][] = [
  ['#1d5c4f', '#f6d3bd', '#ffd84a', '#c8f2dc'],
  ['#14505e', '#ffb07c', '#f7e08a', '#ffc7d6'],
  ['#0f3d6b', '#ff8a68', '#ffd23f', '#bfe6ff'],
  ['#2743b8', '#ffc27d', '#ffd9e6', '#d8ff7a'],
  ['#43207a', '#ffb0a0', '#ffd23f', '#a8f0dc'],
  ['#86202f', '#ffcfa8', '#ffc2dc', '#f7e08a'],
  ['#f4c21f', '#43207a', '#07222d', '#86202f'],
  ['#ff8a5c', '#1b2a8c', '#4a0f3f', '#07313a'],
  ['#bb2b1b', '#fff0d9', '#ffe27a', '#d6f3ff'],
  ['#a8ecd0', '#7a1291', '#1b2a8c', '#86202f'],
  ['#f0d9c8', '#86202f', '#2743b8', '#0d5347'],
  ['#ffb3cf', '#86202f', '#1b2a8c', '#0a4a43'],
  ['#9fd3ff', '#1b2a8c', '#86202f', '#3d1466'],
  ['#cfe06a', '#3d1466', '#0b4038', '#86202f'],
];

type Lab = [l: number, a: number, b: number];
function lab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const apart = (p: Lab, q: Lab) => Math.hypot((p[0] - q[0]) * 0.8, (p[1] - q[1]) * 2, (p[2] - q[2]) * 2);
const LABS = SHELF.map((row) => row.map(lab));

export function sheetFor(coat: Coat, seed: number): Sheet {
  const body = lab(coat.skin), mark = lab(coat.mark), tip = lab(coat.tip);
  // Neighbours on the shelf suit an animal nearly as well: its number settles which it takes.
  const taste = (i: number) => (Math.imul(seed ^ (i * 0x9e3779b1), 0x85ebca6b) >>> 8) / 0xffffff;
  let best = 0, score = -Infinity;
  LABS.forEach(([page], i) => {
    const s = Math.min(apart(page, body), 0.44) + 0.5 * Math.min(apart(page, mark), 0.36) + 0.25 * Math.min(apart(page, tip), 0.3) + 0.16 * taste(i);
    if (s > score) { score = s; best = i; }
  });
  const accent = Math.hypot(tip[1], tip[2]) > Math.hypot(mark[1], mark[2]) ? tip : mark;
  const [, ...inks] = LABS[best], page = SHELF[best];
  // The echo of its own colour, by hue: lightness is the page's affair.
  const near = inks.map((q) => Math.hypot(q[1] - accent[1], q[2] - accent[2]));
  return { page: page[0], ink: page[1 + near.indexOf(Math.min(...near))] };
}

export const shelf = SHELF;
