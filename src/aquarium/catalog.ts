import { fromHash, toHash, type Genome } from '../genome/genome';

export const slots = 6;
const storageNamespace = 'ignota.aquarium.v1';
export const layouts = ['iwagumi', 'ryuboku', 'sanzon', 'reef'] as const;
export type Layout = (typeof layouts)[number];
export type Fresh = Exclude<Layout, 'reef'>;
export function layoutOf(query: URLSearchParams): Layout {
  const old = !query.has('scape') && (query.has('stock') || ['spawn', 'fish', 'light'].every((k) => query.has(k)));
  return layouts.find((id) => query.get('scape') === id) ?? (old ? 'reef' : 'iwagumi');
}
export const variants = { iwagumi: 'Selene', ryuboku: 'Nemea', sanzon: 'Vespera' };
const fields = ['alien', 'species', 'fish', 'stock', 'light', 'spawn', 'scape', 'bg', 'shrimp', 'snails'];
const lensFields = ['tour', 'follow', 'pov', 'focus', 'atlas', 'gallery', 'view', 'screens', 'individual'];

const key = (layout: Layout, alien: boolean) => storageNamespace + '.' + layout + (alien ? '.alien' : '');
const keyOf = (state: URLSearchParams) => key(layoutOf(state), state.has('alien'));
function stored(layout?: Layout, alien = false) {
  try {
    const last = new URLSearchParams(localStorage.getItem(storageNamespace) ?? '');
    if (!layout || keyOf(last) === key(layout, alien)) return last;
    return new URLSearchParams(localStorage.getItem(key(layout, alien)) ?? '');
  } catch {
    return new URLSearchParams();
  }
}

export function changeLayout(from: URL, layout: Layout, alien = from.searchParams.has('alien')) {
  if (layout === 'reef') alien = false;
  const url = new URL(from);
  for (const field of lensFields) url.searchParams.delete(field);
  if (keyOf(from.searchParams) !== key(layout, alien)) {
    const saved = stored(layout, alien);
    for (const field of fields) {
      url.searchParams.delete(field);
      if (saved.has(field)) url.searchParams.set(field, saved.get(field)!);
    }
  }
  if (alien) url.searchParams.set('alien', '');
  else url.searchParams.delete('alien');
  url.searchParams.set('scape', layout);
  return url;
}

// Aquarium links carry the whole population. A link opened for viewing
// only becomes this browser's tank when the owner makes an edit.
export function tankURL(add?: Genome) {
  const url = new URL(location.href);
  url.searchParams.set('aquarium', '');
  if (!fields.some((f) => url.searchParams.has(f))) {
    const saved = stored();
    for (const field of fields) if (saved.has(field)) url.searchParams.set(field, saved.get(field)!);
  }
  url.searchParams.set('scape', layoutOf(url.searchParams));
  if (add?.habitat.kind === 'aquatic') {
    const animals = readStock(url.searchParams);
    const names = animals.map((g) => toHash(g).slice(1));
    const id = toHash(add).slice(1);
    if (!names.includes(id)) names.push(id);
    url.searchParams.set('stock', names.join(','));
  }
  return url;
}

export function readStock(query: URLSearchParams) {
  const ids = (query.get('stock') ?? (layoutOf(query) === 'reef' ? '2000001685' : '')).split(',').slice(0, slots);
  const animals: Genome[] = [];
  for (const id of new Set(ids)) {
    if (!/^\d{1,10}(x\d{1,10})?$/.test(id)) continue;
    const g = fromHash(id);
    if (g?.habitat.kind === 'aquatic') animals.push(g);
  }
  return animals;
}

export function saveTank(url: URL) {
  const state = new URLSearchParams();
  for (const field of fields) if (url.searchParams.has(field)) state.set(field, url.searchParams.get(field)!);
  try {
    const last = stored();
    if (last.has('stock')) localStorage.setItem(keyOf(last), last.toString());
    localStorage.setItem(keyOf(state), state.toString());
    localStorage.setItem(storageNamespace, state.toString());
  } catch {
    /* URL remains authoritative. */
  }
}

export function specimenURL(genome?: Genome) {
  const url = new URL(location.href);
  url.searchParams.delete('aquarium');
  for (const field of lensFields) url.searchParams.delete(field);
  if (genome) url.hash = toHash(genome);
  return url;
}

export function aquariumLink(current: () => Genome) {
  const enter = document.getElementById('enter-tank')!;
  const add = document.getElementById('stock-tank') as HTMLButtonElement;
  const italian = navigator.language.startsWith('it');
  const title = italian ? 'Acquari' : 'Aquariums';
  enter.querySelector('span')!.textContent = enter.title = title;
  enter.parentElement!.setAttribute('aria-label', title);
  enter.onclick = () => {
    const gallery = tankURL();
    gallery.searchParams.set('gallery', '');
    location.assign(gallery);
  };
  add.onclick = () => {
    const url = tankURL(current());
    saveTank(url);
    location.assign(url);
  };
  return () => {
    const g = current();
    const animals = readStock(tankURL().searchParams);
    add.hidden = g.habitat.kind !== 'aquatic' || animals.some((a) => toHash(g) === toHash(a));
    add.disabled = animals.length >= slots;
    add.title = add.disabled
      ? italian
        ? 'Vasca piena'
        : 'Aquarium full'
      : italian
        ? 'Aggiungi alla vasca'
        : 'Add to aquarium';
    add.setAttribute('aria-label', add.title);
  };
}
