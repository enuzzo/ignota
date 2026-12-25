import { doors } from './doors';
import { drag, pull } from './drag';
import { drawer } from './drawer';
import { another, form } from './forms';
import { watchGate } from '../render/gate';
import { glyph } from './icons';
import { dress } from './inks';
import { itemOf, items, meet, tile, tr, worlds, type Item, type World } from './worlds';

/**
 * The way around, the same on every screen: a sheet with a window on the picture, the doors at the top (doors.ts) and, along
 * the bottom, a drawer with the pictures of the present kind. A picture goes there. The first of the big buttons folds the
 * drawer away and brings it back, and so do its title and a pull; a pull upwards when it is open, or the button at its end,
 * opens the wall. Closed, the drawer leaves no line behind: that button stands with the big ones, and the picture takes the
 * height. The page puts its own big buttons after them, in `acts`.
 */
export function strip(go: (item: Item) => void, opening?: () => void) {
  const root = document.createElement('nav'), bar = document.createElement('div'), row = document.createElement('div');
  const pane = document.createElement('div'), acts = document.createElement('div');
  pane.id = 'pane';
  watchGate(pane);
  acts.id = 'acts';
  acts.className = 'chrome';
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
  const fold = document.createElement('button');
  fold.id = 'fold';
  fold.className = 'act line';
  fold.setAttribute('aria-controls', row.id);
  /** Something else that stands in the drawer's place, and closes with it. */
  const guest = { open: false, close() {} };
  for (const b of [grip, fold]) b.onclick = () => {
    if (!b.matches(':focus-visible')) b.blur();
    if (!guest.open) return drawer.open(drawer.shut);
    guest.close();
    drawer.open(false);
  };
  const all = document.createElement('button');
  all.id = 'all';
  all.innerHTML = `${glyph('album')}<span>${tr('All', 'Tutti')} <small>${items.length}</small></span>`;
  all.title = tr('Every creature and every tank', 'Tutte le creature e tutte le vasche');
  const rise = () => void import('./wall').then((m) => m.wall({ here, go }));
  all.onclick = rise;
  // On its way before the finger is up: an answer that comes late is asked for twice.
  all.addEventListener('pointerdown', () => void import('./wall'), { once: true });
  bar.append(grip);
  root.append(bar, row);
  acts.append(fold);
  document.body.append(pane, root, acts);
  drag(row);
  pull(root, () => (drawer.shut ? drawer.open(true) : rise()), () => drawer.open(false));
  // Of a closed drawer there is nothing left to pull but the buttons above it.
  pull(acts, () => guest.open || drawer.open(true), () => guest.open || drawer.open(false));
  const reflect = () => {
    const on = guest.open || !drawer.shut;
    grip.setAttribute('aria-expanded', String(on));
    fold.setAttribute('aria-expanded', String(on));
    // On a phone there is room for the first word only.
    fold.innerHTML = `${glyph('up')}<span>${on ? tr('Close', 'Chiudi') : tr('Open', 'Apri')}<b> ${tr('drawer', 'cassetto')}</b></span>`;
    fold.setAttribute('aria-label', fold.textContent!);
    row.inert = drawer.shut;
    all.className = on ? '' : 'act line';
    if (on) bar.append(all);
    else fold.after(all);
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
      grip.innerHTML = `<span>${worlds[world]}</span><small>${kin.length}</small>`;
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
    acts,
    guest,
    /** Closes the menu of the doors. */
    close: () => top.open(''),
    /** Says what is on the screen now. */
    place(id: string) {
      here = itemOf(id);
      if (!here) return;
      if (!document.documentElement.classList.contains('cutout')) meet(id);
      top.place(here);
      void dress(here);
      open(here.world);
    },
  };
}
