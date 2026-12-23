import { BIOMES, type Genome } from '../genome/genome';
import { draw } from '../genome/collection';
import { items } from './worlds';

/**
 * Who comes next. Any family of the collection, each as likely as the others, but never the one on the screen.
 * A link with `biome` or `family` narrows the draw, as it always did, until somebody chooses by hand.
 */
export function lots() {
  const query = new URLSearchParams(location.search);
  const families = items.filter((i) => !i.tank).map((i) => i.id);
  let biome = BIOMES.find((b) => b === query.get('biome')), family = query.get('family') ?? '';
  return {
    next(present?: string): Genome {
      if (biome || family) return draw(biome ?? 'all', family);
      const others = families.filter((f) => f !== present);
      return draw('all', others[Math.floor(Math.random() * others.length)]);
    },
    /** A family chosen by hand. */
    of(id: string): Genome {
      biome = undefined;
      family = '';
      const url = new URL(location.href);
      url.searchParams.delete('biome');
      url.searchParams.delete('family');
      history.replaceState(history.state, '', url);
      return draw('all', id);
    },
  };
}
