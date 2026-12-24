import { fromHash, toHash, type Genome } from '../genome/genome';
import { travel } from '../ui/travel';
import { collection, type TankId } from './scapes/list';

export const slots = 6;
const storageNamespace = 'ignota.aquarium.v1';
export const layouts = ['iwagumi', 'ryuboku', 'sanzon', 'reef', 'galene'] as const;
export type Layout = (typeof layouts)[number];
export type Fresh = Exclude<Layout, 'reef' | 'galene'>;
/** Planted tanks. The others are sea water, without plants or grazers. */
export const planted = (layout: Layout): layout is Fresh => layout !== 'reef' && layout !== 'galene';
/** Open water has no natural counterpart: it exists on the Ignota side only. */
export const natural = (layout: Layout) => layout !== 'galene';
/** Any tank a link can open: one of the first, or one of the collection, which brings its own everything. */
export type Place = Layout | TankId;
/** One of the collection. While it is being made it opens on the bench only. */
export const tankOf = (place: Place) => collection.find((t) => t.id === place && (t.ready || import.meta.env.DEV || import.meta.env.MODE === 'study'));
/** The first tank whose rules a place follows: what may live in it, and what it is built with. */
export const kin = (place: Place): Layout => { const own = tankOf(place); return own ? (own.kind === 'fresh' ? 'sanzon' : 'reef') : (place as Layout); };
/** Which side a place is on. Only the first tanks but one exist on both. */
export const sideOf = (place: Place, alien: boolean) => (tankOf(place) ? (tankOf(place)!.kind as string) === 'ignota' : alien || !natural(place as Layout));
export const layoutOf = (query: URLSearchParams): Layout => kin(placeOf(query));
export function placeOf(query: URLSearchParams): Place {
  const own = tankOf(query.get('scape') as Place);
  if (own) return own.id;
  const old = !query.has('scape') && (query.has('stock') || ['spawn', 'fish', 'light'].every((k) => query.has(k)));
  return layouts.find((id) => query.get('scape') === id) ?? (old ? 'reef' : 'iwagumi');
}
export const titles: Record<Layout, string> = { iwagumi: 'Iwagumi', ryuboku: 'Ryuboku', sanzon: 'Sanzon', reef: 'Corallium', galene: 'Galene' };
export const variants = { iwagumi: 'Selene', ryuboku: 'Nemea', sanzon: 'Vespera', reef: 'Thalassa', galene: 'Galene' };
const fields = ['alien', 'species', 'fish', 'pop', 'stock', 'light', 'spawn', 'scape', 'bg', 'shrimp', 'snails'];
const lensFields = ['tour', 'follow', 'pov', 'focus', 'atlas', 'gallery', 'view', 'screens', 'individual'];

export const tankName = (place: Place, alien: boolean) => tankOf(place)?.name ?? (alien ? variants : titles)[place as Layout];
export const photograph = (layout: Place, alien: boolean) => (alien ? 'alien-' : '') + layout;

const key = (layout: Place, alien: boolean) => storageNamespace + '.' + layout + (alien ? '.alien' : '');
const keyOf = (state: URLSearchParams) => key(placeOf(state), state.has('alien'));
function stored(layout?: Place, alien = false) {
  try {
    const last = new URLSearchParams(localStorage.getItem(storageNamespace) ?? '');
    if (!layout || keyOf(last) === key(layout, alien)) return last;
    return new URLSearchParams(localStorage.getItem(key(layout, alien)) ?? '');
  } catch {
    return new URLSearchParams();
  }
}

export function changeLayout(from: URL, layout: Place, alien = from.searchParams.has('alien')) {
  alien = sideOf(layout, alien);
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

export function visit(from: URL, layout: Place, alien: boolean) {
  const url = changeLayout(from, layout, alien);
  saveTank(url);
  travel(url);
}

// Aquarium links carry the whole population. A link opened for viewing
// only becomes this browser's tank when the owner makes an edit.
export function tankURL(add?: Genome, from = new URL(location.href)) {
  const url = new URL(from);
  url.searchParams.set('aquarium', '');
  if (!fields.some((f) => url.searchParams.has(f))) {
    const saved = stored();
    for (const field of fields) if (saved.has(field)) url.searchParams.set(field, saved.get(field)!);
  }
  url.searchParams.set('scape', placeOf(url.searchParams));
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
  const ids = (query.get('stock') ?? (placeOf(query) === 'reef' && !query.has('alien') ? '2000001685' : '')).split(',').slice(0, slots);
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

const LEFT = 'ignota.left';
/** Off to see an animal by itself. The tank it was met in stays at hand, and takes in whoever is found on the way. */
export function leave(tank: URL, genome: Genome) {
  try { sessionStorage.setItem(LEFT, tank.href); } catch { /* No way back but the browser's own. */ }
  travel(specimenURL(genome));
}
/** The tank this window came from. */
export function left() {
  try { return new URL(sessionStorage.getItem(LEFT) ?? ''); } catch { return undefined; }
}
const GUEST = 'ignota.guest';
/** Back to that tank, with this animal or without. */
export function comeBack(tank: URL, guest?: Genome) {
  const url = guest ? tankURL(guest, tank) : tank;
  if (guest) {
    saveTank(url);
    try { sessionStorage.setItem(GUEST, toHash(guest)); } catch { /* It is in the tank all the same. */ }
  }
  travel(url);
}
/** In a tank again: the animal that has just come with the visitor, if one has. */
export function homecoming() {
  try {
    const guest = sessionStorage.getItem(GUEST);
    for (const key of [LEFT, GUEST]) sessionStorage.removeItem(key);
    return guest;
  } catch { return null; }
}
export function specimenURL(genome?: Genome) {
  const url = new URL(location.href);
  url.searchParams.delete('aquarium');
  for (const field of [...lensFields, 'biome', 'family']) url.searchParams.delete(field);
  if (genome) url.hash = toHash(genome);
  return url;
}

/** Whether the visitor's tank can take this animal: no when it lives elsewhere or is there already. */
export function berth(g: Genome) {
  const animals = g.habitat.kind === 'aquatic' ? readStock((left() ?? tankURL()).searchParams) : [g];
  if (animals.some((a) => toHash(g) === toHash(a))) return null;
  return animals.length < slots ? 'open' : 'full';
}
