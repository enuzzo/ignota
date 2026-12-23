import { drag, pull } from './drag';
import { glyph } from './icons';
import { itemOf, items, meet, tile, tr, worlds, type Item, type World } from './worlds';

/**
 * What there is to see, along the bottom: six worlds and, under them, the photographs of one. The same strip on every
 * screen. A word changes the photographs, a photograph goes there, a pull upwards or the last word opens the wall.
 */
export function strip(go: (item: Item) => void) {
  const root = document.createElement('nav'), bar = document.createElement('div'), words = document.createElement('div'), row = document.createElement('div');
  root.id = 'strip';
  root.className = 'chrome';
  root.setAttribute('aria-label', 'Vita Ignota');
  bar.className = 'bar';
  words.className = 'words';
  row.className = 'row';
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = new Map<World, HTMLButtonElement>();
  let here: Item | undefined, shown: World | undefined;

  for (const [id, name] of Object.entries(worlds) as [World, string][]) {
    const b = document.createElement('button');
    b.className = 'word';
    b.dataset.world = id;
    b.innerHTML = `${name}<small>${items.filter((i) => i.world === id).length}</small>`;
    b.onclick = () => open(id);
    words.append(b);
    buttons.set(id, b);
  }
  const all = document.createElement('button');
  all.id = 'all';
  all.innerHTML = `<span>${tr('All', 'Tutto')}</span>${glyph('up')}`;
  all.setAttribute('aria-label', tr('All', 'Tutto'));
  const rise = () => void import('./wall').then((m) => m.wall({ here, go }));
  all.onclick = rise;
  bar.append(words, all);
  root.append(bar, row);
  document.body.append(root);
  drag(words);
  drag(row);
  pull(root, rise);

  /** Brings a button of a scrolling line into view, in the middle or just inside its edge. */
  function reach(line: HTMLElement, b: HTMLElement | null, middle: boolean) {
    if (!b || !line.clientWidth) return;
    const edge = parseFloat(getComputedStyle(line).paddingLeft) || 0;
    const left = b.offsetLeft - line.offsetLeft, right = left + b.offsetWidth;
    const to = middle ? (left + right - line.clientWidth) / 2
      : left - edge < line.scrollLeft ? left - edge : right + edge > line.scrollLeft + line.clientWidth ? right + edge - line.clientWidth : NaN;
    if (!Number.isNaN(to)) line.scrollTo({ left: to, behavior: middle || still.matches ? 'auto' : 'smooth' });
  }
  function open(world: World) {
    const fresh = shown !== world, first = !shown;
    shown = world;
    for (const [id, b] of buttons) b.setAttribute('aria-pressed', String(id === world));
    if (fresh) {
      row.replaceChildren(...items.filter((i) => i.world === world).map((i) => tile(i, go)));
      row.scrollLeft = 0;
    }
    for (const b of row.children) {
      if ((b as HTMLElement).dataset.id === here?.id) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    }
    reach(words, buttons.get(world)!, first);
    reach(row, row.querySelector('[aria-current]'), fresh);
  }
  // The lettering arrives after the page and changes the width of every word.
  void document.fonts.ready.then(() => shown && reach(words, buttons.get(shown)!, true));
  // A line without a size forgets where it was: whenever it appears, the open one is in the middle.
  let width = 0;
  new ResizeObserver(() => {
    if (shown && row.clientWidth !== width) reach(words, buttons.get(shown)!, false);
    if (!width && row.clientWidth) reach(row, row.querySelector('[aria-current]'), true);
    width = row.clientWidth;
  }).observe(row);

  return {
    root,
    /** Says what is on the screen now. */
    place(id: string) {
      here = itemOf(id);
      if (!here) return;
      meet(id);
      open(here.world);
    },
  };
}
