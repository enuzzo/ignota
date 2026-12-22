import { fromHash, planOf, toHash, type Genome } from '../genome/genome';
import { category, draw } from '../genome/collection';
import { specimenName } from '../genome/names';
import { layoutOf, readStock, slots, type Layout } from './catalog';
import type { colony } from './grazers/colony';
import { limits } from './grazers/colony';
import type { Drifter } from './ignota/drift';
import { fishNames } from './plates';
import { capacity, headcount, writePopulation, type Population } from './population';
import { portrait } from './portrait';
import type { Card } from './shelf';
import { communityStock, defaultCount, freshwater, marine } from './species';
import type { Animal } from './view';

const it = navigator.language.startsWith('it');
const base = import.meta.env.BASE_URL + 'aquarium/';
const grazing = ['shrimp', 'snails'] as const;
const nocturnal: Record<string, string> = { cardinal: 'Ignota selene', rummy: 'Ignota nemea', ember: 'Ignota vespera' };
export const nameOf = (g: Genome) => specimenName(g, planOf(g), category(g));
/** An animal of the studio is known by its seed. The sign keeps it apart from the species. */
const keyOf = (g: Genome) => toHash(g);
const genomeOf = (key: string) => (key[0] === '#' ? fromHash(key.slice(1)) : undefined);

/** The small shoaling tetras every planted tank is built around: id, common name, length in decimetres. */
export const tetras = [['cardinal', 'Cardinale', 0.361], ['rummy', 'Tetra testa rossa', 0.412], ['ember', 'Tetra ambrato', 0.271]] as const;

/** The animals a tank has when nobody has touched it, `count` fish in all. */
export function communityOf(layout: Layout, alien: boolean, count: number = defaultCount[layout]): Population {
  if (layout === 'galene') return {};
  const base = layout === 'iwagumi' ? 'cardinal' : layout === 'sanzon' ? 'ember' : 'rummy';
  const guests = alien ? [] : communityStock(layout).map((f) => f.id);
  const who = guests.length === 6 ? guests : [base, ...tetras.map(([id]) => id).filter((id) => id !== base), ...guests];
  // The same turns as the school's own (nature/stream.ts).
  const turns = [0, 0, 0, 1, 0, 2, 0, 1, 0, 0, 2, 0, ...(guests.length ? [3, 4, 0, 3, 4, 5, 0, 3, 0, 4, 3, 0] : [])];
  const population: Population = {};
  for (let i = 0; i < count; i++) {
    const id = who[turns[i % turns.length]];
    population[id] = (population[id] ?? 0) + 1;
  }
  return population;
}

// How many arrive with one tap: a shoal for those that need company, a pair or one for the others.
const company: Record<string, number> = {
  hatchet: 6, cory: 6, oto: 4, guppy: 5, betta: 1, honey: 2, ram: 2, angel: 2, discus: 2, loach: 3, bristle: 1,
  clown: 2, regal: 1, yellow: 1, purple: 1, gramma: 1, banggai: 4, fire: 2, cleaner: 1, sixline: 1, damsel: 3, mandarin: 1,
};
const flock = (id: string, size: number) => company[id] ?? (size < 0.4 ? 8 : size < 0.55 ? 6 : 3);

export type Resident = Animal & { absent?: boolean };

/**
 * Everybody in a tank as one list of names and numbers, whatever they are made of: the shelf reads
 * and writes this list, and each group of animals takes its own share of it.
 */
export function stocking(options: {
  query: URLSearchParams;
  /** Who swims at the start, by species. */
  swimmers: Population;
  residents: Resident[];
  /** Swimmers of an Ignota sea, known by seed. Those marked `absent` are out of the water. */
  drifters?: Drifter[];
  grazers?: ReturnType<typeof colony>;
  /** Fish of the studio that share the reef until somebody stocks it. */
  pelagic: number;
  /** Puts these fish in the water. */
  restock: (fish: Population) => void;
  /** Brings a new animal of the studio into the tank. */
  welcome: (g: Genome) => Resident;
}) {
  const { query, residents, drifters, grazers, pelagic, restock, welcome } = options;
  const layout = layoutOf(query), alien = query.has('alien');
  let now: Population = { ...options.swimmers };
  const seedOf = (d: Drifter) => toHash(d.genome).slice(1);
  const seeds = [...new Set(drifters?.map(seedOf))];
  const kin = (id: string) => drifters!.filter((d) => seedOf(d) === id);
  for (const id of seeds) now[id] = kin(id).filter((d) => !d.absent).length;
  for (const kind of grazing) if (grazers?.count(kind)) now[kind] = grazers.count(kind);
  for (const r of residents) now[keyOf(r.genome)] = 1;

  const swims = (id: string) => id[0] !== '#' && !(grazing as readonly string[]).includes(id);
  const only = (p: Population, test: (id: string) => boolean) => Object.fromEntries(Object.entries(p).filter(([id, n]) => n > 0 && test(id)));
  const same = (a: Population, b: Population) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((id) => (a[id] ?? 0) === (b[id] ?? 0));
  const picture = (id: string, old: string) => [base + 'portraits/' + id + '.webp', base + old + '.jpg'];

  const cards: Card[] = [];
  if (drifters) {
    for (const id of seeds) {
      const all = kin(id), largest = all.reduce((a, b) => (b.group.scale.x > a.group.scale.x ? b : a));
      cards.push({
        id, name: nameOf(largest.genome), size: 0.35 + 0.2 * largest.group.scale.x, most: all.length,
        step: all.length > 6 ? 3 : 1, portrait: () => portrait(largest.group),
      });
    }
  } else {
    for (const [id, common, size] of tetras) if (layout !== 'reef')
      cards.push({
        id, name: alien ? nocturnal[id] : it ? common : fishNames[id], size, step: flock(id, size), most: capacity,
        portrait: picture(alien ? 'alien-' + id : id, id),
      });
    if (!alien) for (const f of layout === 'reef' ? marine : freshwater)
      cards.push({ id: f.id, name: it ? f.common : f.name, size: f.size, step: flock(f.id, f.size), most: capacity, portrait: picture(f.id, 'species-' + f.id) });
  }
  if (grazers)
    cards.push(
      { id: 'shrimp', name: it ? 'Caridina' : "Caridina 'Crystal Red'", size: 0.34, step: 4, most: limits.shrimp, portrait: picture('shrimp', 'crystal-red') },
      { id: 'snails', name: 'Planorbella', size: 0.2, step: 2, most: limits.snails, portrait: picture('snails', 'planorbella') }
    );
  const resident = (r: Resident): Card => ({
    id: keyOf(r.genome), name: nameOf(r.genome), size: 0.8, step: 1, most: 1, portrait: () => portrait(r.group as never),
  });
  cards.push(...residents.map(resident));

  function apply(next: Population) {
    const swimming = only(next, swims);
    if (!same(swimming, only(now, swims))) {
      const native = same(swimming, only(own(), swims));
      for (const field of ['pop', 'fish', 'species']) query.delete(field);
      if (!native) writePopulation(query, swimming);
      if (drifters) for (const id of seeds) kin(id).forEach((d, i) => (d.absent = i >= (swimming[id] ?? 0)));
      else restock(swimming);
    }
    if (grazers)
      for (const kind of grazing) {
        grazers.change(kind, next[kind] ?? 0);
        query.set(kind, String(next[kind] ?? 0));
      }
    const staying = Object.keys(only(next, (id) => !!genomeOf(id)));
    for (const key of staying) if (!residents.some((r) => keyOf(r.genome) === key)) welcome(genomeOf(key)!);
    for (const r of residents) {
      r.absent = !staying.includes(keyOf(r.genome));
      r.group.visible = !r.absent;
    }
    query.set('stock', staying.map((key) => key.slice(1)).join(','));
    now = only(next, () => true);
  }

  /** The tank as it is when nobody has touched it. */
  function own(): Population {
    const p: Population = {};
    if (drifters) for (const id of seeds) p[id] = kin(id).length;
    else Object.assign(p, communityOf(layout, alien, defaultCount[layout] - pelagic));
    if (grazers) Object.assign(p, { shrimp: 8, snails: 4 });
    const bare = new URLSearchParams({ scape: layout });
    if (alien) bare.set('alien', '');
    for (const g of readStock(bare)) p[keyOf(g)] = 1;
    return p;
  }

  return {
    cards,
    read: () => now,
    write: apply,
    own,
    room: (card: Card) =>
      genomeOf(card.id) ? slots - Object.keys(only(now, (id) => !!genomeOf(id))).length
      : swims(card.id) && !drifters ? capacity - headcount(only(now, swims)) : card.most,
    fish: () => headcount(only(now, swims)) > 0 || residents.some((r) => !r.absent && r.genome.plan.pisces),
    /** A new animal of the studio, drawn at random among those that live in water. */
    stranger: () => (Object.keys(only(now, (id) => !!genomeOf(id))).length < slots ? resident(welcome(draw('aquatic', ''))) : undefined),
  };
}
