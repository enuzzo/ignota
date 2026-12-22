/** How many of each species swim in a tank. No key, or zero, means none. */
export type Population = Record<string, number>;

/** Fish a tank can hold in all, whatever the mix. */
export const capacity = 300;

const field = 'pop';

/**
 * `pop=danio:24,oto:6`. An empty value is a tank somebody emptied on purpose, so it is not the
 * same as no value at all: then the tank keeps its own community, and old links their meaning.
 */
export function readPopulation(query: URLSearchParams, known: (id: string) => boolean): Population | undefined {
  const text = query.get(field);
  if (text === null) return undefined;
  const population: Population = {};
  let room = capacity;
  for (const part of text.split(',')) {
    const [id, amount] = part.split(':');
    if (!known(id) || id in population || !/^\d{1,3}$/.test(amount ?? '')) continue;
    const n = Math.min(room, Number(amount));
    if (n < 1) continue;
    population[id] = n;
    room -= n;
  }
  return population;
}

export function writePopulation(query: URLSearchParams, population: Population) {
  query.set(field, Object.entries(population).filter(([, n]) => n > 0).map(([id, n]) => id + ':' + n).join(','));
}

export const headcount = (population: Population) => Object.values(population).reduce((sum, n) => sum + n, 0);
