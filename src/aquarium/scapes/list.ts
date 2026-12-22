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

/** The collection. `ready` is set in the commit that lets a visitor open the tank, never before. */
export const collection = [
  { id: 'keikoku', name: 'Keikoku', kind: 'fresh', scape: 'keikoku', ready: false },
  { id: 'mori', name: 'Mori', kind: 'fresh', scape: 'mori', ready: false },
  { id: 'nebari', name: 'Nebari', kind: 'fresh', scape: 'nebari', ready: false },
  { id: 'yamanami', name: 'Yamanami', kind: 'fresh', scape: 'yamanami', ready: false },
  { id: 'nagare', name: 'Nagare', kind: 'fresh', scape: 'nagare', ready: false },
  { id: 'momiji', name: 'Momiji', kind: 'fresh', scape: 'momiji', ready: false },
  { id: 'kohaku', name: 'Kohaku', kind: 'fresh', scape: 'kohaku', ready: false },
  { id: 'izumi', name: 'Izumi', kind: 'fresh', scape: 'izumi', ready: false },
  { id: 'praeceps', name: 'Praeceps', kind: 'sea', scape: 'praeceps', ready: false },
  { id: 'spelunca', name: 'Spelunca', kind: 'sea', scape: 'spelunca', ready: false },
  { id: 'gorgonia', name: 'Gorgonia', kind: 'sea', scape: 'gorgonia', ready: false },
] as const satisfies readonly (Entry & { ready: boolean })[];
export type TankId = (typeof collection)[number]['id'];

const shelves = ['fresh', 'sea', 'ignota'];
/** The tanks a visitor can open today, shelf by shelf. */
export const tanks: Entry[] = [...first, ...collection.filter((t) => t.ready)].sort((a, b) => shelves.indexOf(a.kind) - shelves.indexOf(b.kind));
