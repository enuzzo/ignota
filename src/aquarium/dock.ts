import { layoutOf, photograph, visit, type Layout } from './catalog';
import { tanks } from './scapes/list';
import { strip } from './strip';

const it = navigator.language.startsWith('it');
export const shores = {
  fresh: it ? 'Dolce' : 'Fresh',
  sea: it ? 'Mare' : 'Sea',
  ignota: 'Ignota',
};
type Shore = keyof typeof shores;

/**
 * The other tanks, along the bottom: one row that scrolls, however many they become. The three
 * names beside it bring their part of the row into view. The lit one holds the open tank.
 */
export function harbour(url: URL, home: () => void) {
  const scape = layoutOf(url.searchParams), alien = url.searchParams.has('alien');
  const dock = document.createElement('nav'), names = document.createElement('div'), row = document.createElement('div');
  dock.id = 'dock';
  dock.setAttribute('aria-label', it ? 'Acquari' : 'Aquariums');
  names.className = 'shores';
  row.className = 'row';
  const quays = new Map<Shore, HTMLButtonElement>();
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let open: HTMLElement | undefined;
  for (const tank of tanks) {
    const b = document.createElement('button');
    b.className = 'tank';
    b.dataset.tank = tank.id;
    const here = tank.scape === scape && !!tank.alien === alien;
    b.innerHTML =
      '<img src="' + import.meta.env.BASE_URL + 'aquarium/thumb-' + photograph(tank.scape as Layout, !!tank.alien) +
      '.jpg" alt="" width="360" height="180" loading="lazy" draggable="false"/><em>' + tank.name + '</em>';
    b.onclick = () => (here ? home() : visit(url, tank.scape as Layout, !!tank.alien));
    if (!quays.has(tank.kind)) {
      b.classList.add('first');
      const name = document.createElement('button');
      name.dataset.shore = tank.kind;
      name.textContent = shores[tank.kind];
      name.onclick = () => row.scrollTo({ left: b.offsetLeft - (row.firstElementChild as HTMLElement).offsetLeft, behavior: still.matches ? 'auto' : 'smooth' });
      names.append(name);
      quays.set(tank.kind, name);
    }
    if (here) {
      for (const lit of [b, quays.get(tank.kind)!]) lit.setAttribute('aria-current', 'true');
      open = b;
    }
    row.append(b);
  }
  dock.append(names, row);
  strip(row);

  // A row without a size forgets where it was: whenever it appears, the open tank is in the middle.
  let width = 0;
  new ResizeObserver(() => {
    if (!width && row.clientWidth && open) row.scrollLeft = open.offsetLeft - (row.clientWidth - open.offsetWidth) / 2;
    width = row.clientWidth;
  }).observe(row);
  return dock;
}
