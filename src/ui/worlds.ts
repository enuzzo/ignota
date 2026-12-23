import { groups } from '../genome/collection';
import { tanks } from '../aquarium/scapes/list';

/**
 * Everything there is to visit: six worlds, and in each its families or its tanks. The strip, the wall and the tests
 * all read this list, which is itself read from the collection and the list of tanks: nothing is written down twice.
 */
export const italian = navigator.language.startsWith('it');
export const tr = (en: string, it: string) => (italian ? it : en);

export const worlds = {
  aquatic: tr('Sea', 'Mare'),
  terrestrial: tr('Land', 'Terra'),
  micro: tr('Microscope', 'Microscopio'),
  fresh: tr('Fresh water', 'Acqua dolce'),
  sea: tr('Reef', 'Barriera'),
  ignota: tr('Ignota tanks', 'Vasche Ignota'),
};
export type World = keyof typeof worlds;
export interface Item {
  id: string;
  world: World;
  name: string;
  /** How a link opens it, when it is a tank. */
  tank?: { scape: string; alien: boolean };
}

export const items: Item[] = [
  // Cephalopoda only draws one of two families that stand here themselves.
  ...groups('all').flatMap(([world, list]) => Object.entries(list).filter(([id]) => id !== 'cephalopods')
    .map(([id, name]) => ({ id, name, world: world as World }))),
  ...tanks.map((t) => ({ id: t.id, name: t.name, world: t.kind, tank: { scape: t.scape, alien: !!t.alien } })),
];
export const itemOf = (id: string) => items.find((i) => i.id === id);
export const tankItem = (scape: string, alien: boolean) => items.find((i) => i.tank?.scape === scape && i.tank.alien === alien);

const shelf = import.meta.env.BASE_URL + 'wall/';
/** Its photograph. A tank also has one at dusk and one at night. All made by tools/wall.mjs. */
export const photo = (item: Item, hour: '' | '-dusk' | '-night' = '') => shelf + item.id + hour + '.webp';

/** A photograph one can touch. */
export function tile(item: Item, go: (item: Item) => void) {
  const b = document.createElement('button');
  b.className = 'tile';
  b.dataset.id = item.id;
  const [w, h] = item.tank ? [560, 280] : [400, 304];
  b.innerHTML = `<img src="${photo(item)}" alt="" width="${w}" height="${h}" loading="lazy" decoding="async" draggable="false"><em>${item.name}</em>`;
  b.onclick = () => {
    // Touched, not reached with the keyboard: Space goes back to the big button.
    if (!b.matches(':focus-visible')) b.blur();
    go(item);
  };
  return b;
}

const key = 'ignota.met';
/** Who has been on this screen before. */
export function met(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) ?? '[]')); } catch { return new Set(); }
}
export function meet(id: string) {
  const known = met();
  if (known.has(id)) return;
  try { localStorage.setItem(key, JSON.stringify([...known, id])); } catch { /* Private browsing. */ }
}
