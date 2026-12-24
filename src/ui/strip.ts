import { doors } from './doors';
import { drag, pull } from './drag';
import { drawer } from './drawer';
import { another, form } from './forms';
import { glyph } from './icons';
import { itemOf, items, meet, tile, tr, worlds, type Item, type World } from './worlds';

/**
 * The way around, the same on every screen: the two doors at the top (doors.ts) and, along the bottom, a drawer with the
 * photographs of the present kind. A photograph goes there. The line above them, or a pull, folds the drawer away and
 * brings it back; a pull upwards when it is open, or the word at its end, opens the wall.
 */
export function strip(go: (item: Item) => void, opening?: () => void) {
  const root = document.createElement('nav'), bar = document.createElement('div'), row = document.createElement('div');
  root.id = 'strip';
  root.className = 'chrome';
  bar.className = 'bar';
  row.className = 'row';
  row.id = 'row';
  const top = doors(go, opening);
  let here: Item | undefined, shown: World | undefined;

  const grip = document.createElement('button');
  grip.id = 'grip';
  grip.setAttribute('aria-controls', row.id);
  grip.onclick = () => {
    if (!grip.matches(':focus-visible')) grip.blur();
    drawer.open(drawer.shut);
  };
  const all = document.createElement('button');
  all.id = 'all';
  all.innerHTML = `${glyph('album')}<span>${tr('All', 'Tutto')}</span>`;
  all.setAttribute('aria-label', tr('All', 'Tutto'));
  const rise = () => void import('./wall').then((m) => m.wall({ here, go }));
  all.onclick = rise;
  // On its way before the finger is up: an answer that comes late is asked for twice.
  all.addEventListener('pointerdown', () => void import('./wall'), { once: true });
  bar.append(grip, all);
  root.append(bar, row);
  document.body.append(root);
  drag(row);
  pull(root, () => (drawer.shut ? drawer.open(true) : rise()), () => drawer.open(false));
  const reflect = () => {
    grip.setAttribute('aria-expanded', String(!drawer.shut));
    // Folded, only the tops of the photographs show: they are a handle, not a choice.
    row.inert = drawer.shut;
  };
  window.addEventListener('drawer', reflect);
  root.addEventListener('click', (e) => {
    if (drawer.shut && !(e.target as Element).closest('button')) drawer.open(true);
  });
  drawer.recall();
  reflect();

  /** Brings the present photograph into view, in the middle or just inside its edge. */
  function reach(middle: boolean) {
    const b = row.querySelector<HTMLElement>('[aria-current]');
    if (!b || !row.clientWidth) return;
    const edge = parseFloat(getComputedStyle(row).paddingLeft) || 0;
    const left = b.offsetLeft - row.offsetLeft, right = left + b.offsetWidth;
    const to = middle ? (left + right - row.clientWidth) / 2
      : left - edge < row.scrollLeft ? left - edge : right + edge > row.scrollLeft + row.clientWidth ? right + edge - row.clientWidth : NaN;
    if (!Number.isNaN(to)) row.scrollTo({ left: to, behavior: middle || still.matches ? 'auto' : 'smooth' });
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function open(world: World) {
    const fresh = shown !== world;
    shown = world;
    if (fresh) {
      const kin = items.filter((i) => i.world === world);
      grip.innerHTML = `<span>${worlds[world]}</span><small>${kin.length}</small>${glyph('up')}`;
      // A tank is one place, and has its photograph. A family is many animals, and has a drawing that changes.
      row.replaceChildren(...kin.map((i) => (i.tank ? tile : form)(i, go)));
      row.scrollLeft = 0;
    }
    for (const b of row.children) {
      const present = (b as HTMLElement).dataset.id === here?.id;
      if (present) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
      if (b.matches('.form')) (b as HTMLElement).title = present ? another(here!.name) : '';
    }
    reach(fresh);
  }
  // A line without a size forgets where it was: whenever it appears, the open one is in the middle.
  let width = 0;
  new ResizeObserver(() => {
    if (!width && row.clientWidth) reach(true);
    width = row.clientWidth;
  }).observe(row);

  return {
    root,
    /** Closes the menu of the doors. */
    close: () => top.open(''),
    /** Says what is on the screen now. */
    place(id: string) {
      here = itemOf(id);
      if (!here) return;
      if (!document.documentElement.classList.contains('cutout')) meet(id);
      top.place(here);
      if (new URLSearchParams(location.search).has('look')) { const item = here; void import('./look').then((m) => m.dress(item)); }
      open(here.world);
    },
  };
}
