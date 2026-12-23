/**
 * Every tank, in the order it is shown. Names only, no imports: this file is part of the first load.
 * A link opens a tank by `scape`, and by `alien` where two tanks share one.
 */
interface Entry {
  id: string;
  name: string;
  /** The shelf it stands on. */
  kind: 'fresh' | 'sea' | 'ignota';
  scape: string;
  alien?: true;
}

/** The first nine. Their links must never change. */
const first = [
  { id: 'iwagumi', name: 'Iwagumi', kind: 'fresh', scape: 'iwagumi' },
  { id: 'ryuboku', name: 'Ryuboku', kind: 'fresh', scape: 'ryuboku' },
  { id: 'sanzon', name: 'Sanzon', kind: 'fresh', scape: 'sanzon' },
  { id: 'reef', name: 'Corallium', kind: 'sea', scape: 'reef' },
  { id: 'selene', name: 'Selene', kind: 'ignota', scape: 'iwagumi', alien: true },
  { id: 'nemea', name: 'Nemea', kind: 'ignota', scape: 'ryuboku', alien: true },
  { id: 'vespera', name: 'Vespera', kind: 'ignota', scape: 'sanzon', alien: true },
  { id: 'thalassa', name: 'Thalassa', kind: 'ignota', scape: 'reef', alien: true },
  { id: 'galene', name: 'Galene', kind: 'ignota', scape: 'galene', alien: true },
] as const satisfies readonly Entry[];

/** The collection. `ready` is set in the commit that lets a visitor open the tank, never before. The loader draws the
 *  tank from a file: `node tools/etch-tanks.mjs <scape>` makes it, and again when the scape changes. */
export const collection = [
  { id: 'keikoku', name: 'Keikoku', kind: 'fresh', scape: 'keikoku', ready: true },
  { id: 'mori', name: 'Mori', kind: 'fresh', scape: 'mori', ready: true },
  { id: 'nebari', name: 'Nebari', kind: 'fresh', scape: 'nebari', ready: true },
  { id: 'yamanami', name: 'Yamanami', kind: 'fresh', scape: 'yamanami', ready: true },
  { id: 'nagare', name: 'Nagare', kind: 'fresh', scape: 'nagare', ready: true },
  { id: 'momiji', name: 'Momiji', kind: 'fresh', scape: 'momiji', ready: true },
  { id: 'kohaku', name: 'Kohaku', kind: 'fresh', scape: 'kohaku', ready: true },
  { id: 'izumi', name: 'Izumi', kind: 'fresh', scape: 'izumi', ready: true },
  { id: 'praeceps', name: 'Praeceps', kind: 'sea', scape: 'praeceps', ready: true },
  { id: 'spelunca', name: 'Spelunca', kind: 'sea', scape: 'spelunca', ready: true },
  { id: 'gorgonia', name: 'Gorgonia', kind: 'sea', scape: 'gorgonia', ready: true },
  { id: 'leuke', name: 'Leuke', kind: 'ignota', scape: 'leuke', ready: false },
  { id: 'antheia', name: 'Antheia', kind: 'ignota', scape: 'antheia', ready: false },
  { id: 'amalthea', name: 'Amalthea', kind: 'ignota', scape: 'amalthea', ready: false },
  { id: 'urania', name: 'Urania', kind: 'ignota', scape: 'urania', ready: false },
  { id: 'arachne', name: 'Arachne', kind: 'ignota', scape: 'arachne', ready: false },
  { id: 'euterpe', name: 'Euterpe', kind: 'ignota', scape: 'euterpe', ready: false },
  { id: 'hestia', name: 'Hestia', kind: 'ignota', scape: 'hestia', ready: false },
  { id: 'hyale', name: 'Hyale', kind: 'ignota', scape: 'hyale', ready: false },
  { id: 'themis', name: 'Themis', kind: 'ignota', scape: 'themis', ready: false },
  { id: 'gorgo', name: 'Gorgo', kind: 'ignota', scape: 'gorgo', ready: false },
  { id: 'nemus', name: 'Nemus', kind: 'sea', scape: 'nemus', ready: false },
  { id: 'conca', name: 'Conca', kind: 'sea', scape: 'conca', ready: false },
  { id: 'copia', name: 'Copia', kind: 'sea', scape: 'copia', ready: false },
  { id: 'turres', name: 'Turres', kind: 'sea', scape: 'turres', ready: false },
  { id: 'aurea', name: 'Aurea', kind: 'sea', scape: 'aurea', ready: false },
  { id: 'tapete', name: 'Tapete', kind: 'sea', scape: 'tapete', ready: false },
] as const satisfies readonly (Entry & { ready: boolean })[];
export type TankId = (typeof collection)[number]['id'];

const shelves = ['fresh', 'sea', 'ignota'];
/** The tanks a visitor can open today, shelf by shelf. */
export const tanks: Entry[] = [...first, ...collection.filter((t) => t.ready)].sort((a, b) => shelves.indexOf(a.kind) - shelves.indexOf(b.kind));
