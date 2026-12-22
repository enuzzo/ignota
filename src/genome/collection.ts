import { landFamily } from './landFamilies';
import { fromSeed, isMicrobeSeed, newSeed, planOf, planPlace, MICRO_FIRST, MICRO_LAST, LIVE_FIRST, POND_FIRST, PISCES_FIRST, type Biome, type Genome } from './genome';

// The four quarters of plan.family are frozen in link order for Pisces.
const fishForms = ['sail', 'wing', 'ribbon', 'moon'] as const;
export type FishForm = typeof fishForms[number];
export function fishForm(g: Genome): FishForm {
  return fishForms[Math.floor(g.plan.family * fishForms.length)];
}

// Each slot occupies a sixth of plan.family in the 212 namespace. Frozen in link order.
const microbeForms = ['phage', 'capsid', 'spindle', 'chain', 'rod', 'helix'] as const;
// The same for the 213 namespace.
const pondForms = ['flow', 'stalk', 'globe', 'rotor', 'horn', 'mitosis'] as const;
export type NewMicroForm = typeof microbeForms[number] | typeof pondForms[number];
export type MicroForm = 'valve' | 'corona' | 'lance' | 'lobe' | NewMicroForm;

// The epithet counts the poles bearing a tuft, not the strands in each tuft.
export function spindleTails(p: Genome['plan']) {
  return { paired: p.fringe > .5, strands: 3 + Math.floor(p.oddity * 5) };
}

// Each spiral rib carries a row of beads. The relief and the label share these counts.
export function spindleRelief(p: Genome['plan']) {
  return { ribs: 8 + Math.floor(11 * p.ribs), beads: 12 + Math.floor(10 * p.count) };
}

export const collections = {
  aquatic: {
    cephalopods: 'Cephalopoda', umbra: 'Umbra', veiled: 'Velata', angel: 'Angelus', siphon: 'Siphonophora', radiolarian: 'Radiolaria',
    curler: 'Caudata', ammonite: 'Ammonita', knot: 'Nodus', serpulid: 'Serpula',
    swimmer: 'Natantia', velifer: 'Velifera', pisces: 'Pisces', tube: 'Actinia', bell: 'Medusae', trumpet: 'Tuba', urchin: 'Echinus',
    frond: 'Frondes', basket: 'Corbis', crinoid: 'Crinoidea',
  },
  terrestrial: {
    lantern: 'Luciflora', tuft: 'Plumosa', maw: 'Unciniloba', sporangia: 'Sporifera',
    crozier: 'Circinata', orchid: 'Labellifera', sundew: 'Rorifera', plasmodium: 'Plasmodia', lichen: 'Lichenaria', bracket: 'Conchifera',
    succulent: 'Fenestrata', seedhead: 'Papposa', ghost: 'Exsanguia', crystal: 'Hyalophyta',
    crawler: 'Onychopoda', slug: 'Limacina', walker: 'Phyllobata',
  },
  micro: {
    valve: 'Silica', corona: 'Corona', lance: 'Lancea', lobe: 'Lobata',
    phage: 'Phagi', capsid: 'Capsida', spindle: 'Fusiformia', chain: 'Catena', rod: 'Bacilli', helix: 'Spirilla',
    flow: 'Fluentia', stalk: 'Campanella', globe: 'Globatoria', rotor: 'Rotatoria', horn: 'Buccina', mitosis: 'Mitotica',
  } satisfies Record<MicroForm, string>,
};
// Only leaves in the collection identify a specimen. Cephalopoda is a draw filter.
export type Collection = Exclude<keyof typeof collections.aquatic, 'cephalopods'>
  | keyof typeof collections.terrestrial | MicroForm;

export function microForm(g: Genome): MicroForm {
  // Older crosses always used the plankton table if either parent was plankton.
  const seed = g.plan.microSeed ?? Math.max(...g.seeds);
  if (isMicrobeSeed(seed)) {
    if (seed >= POND_FIRST) return pondForms[Math.floor(g.plan.family * pondForms.length)];
    return microbeForms[Math.floor(g.plan.family * microbeForms.length)];
  }
  if (seed < LIVE_FIRST) return 'valve';
  return g.plan.family < 1/3 ? 'corona' : g.plan.family < 2/3 ? 'lance' : 'lobe';
}

// Read the same plan intervals as the builders, without allocating meshes for rejected draws.
export function category(g: Genome): Collection {
  if (g.habitat.kind === 'micro') return microForm(g);
  const p = planPlace(g.plan, g.habitat), f = g.plan.family;
  const plan = planOf(g);
  switch (plan) {
    case 'flora': return landFamily(g) ?? (['lantern','lantern','tuft','tuft','lantern','tuft','maw','maw'] as const)[Math.floor(p*8)];
    case 'swimmer': return g.plan.pisces ? 'pisces' : p >= .2 && p < .5 ? 'velifer' : 'swimmer';
    case 'drifter': return g.plan.umbra ? 'umbra' : f < .45 ? 'radiolarian' : f < .8 ? 'siphon' : f < .9 ? 'veiled' : 'angel';
    case 'spiral': return f < .3 ? 'curler' : f < .55 ? 'ammonite' : f < .8 ? 'knot' : 'serpulid';
    case 'frond': return f < .5 ? 'frond' : f < .75 ? 'basket' : 'crinoid';
    default: return plan;
  }
}
export function groups(b: Biome) {
  return Object.entries(collections).filter(([k]) => b === k || b === 'all' || (b === 'both' && k !== 'micro'));
}
export function draw(b: Biome, family: string) {
  const group = groups(b).find(([, list]) => Object.hasOwn(list, family));
  if (!group) return fromSeed(newSeed(b));
  if (family === 'cephalopods') family = Math.random() < .5 ? 'umbra' : 'veiled';
  if (family === 'umbra') return fromSeed(2_000_000_000 + Math.floor(Math.random()*10_000_000));
  if (family === 'pisces') return fromSeed(PISCES_FIRST + Math.floor(Math.random()*10_000_000));
  if (family === 'valve') return fromSeed(MICRO_FIRST + Math.floor(Math.random()*(MICRO_LAST-MICRO_FIRST+1)));
  for (;;) {
    const candidate = fromSeed(newSeed(group[0] as Biome));
    if (category(candidate) === family) return candidate;
  }
}
