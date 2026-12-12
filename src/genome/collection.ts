import { fromSeed, newSeed, planOf, planPlace, MICRO_FIRST, MICRO_LAST, LIVE_FIRST, type Biome, type Genome } from './genome';

export const collections = {
  aquatic: {
    cephalopods: 'Cephalopoda', umbra: 'Umbra', veiled: 'Velata', angel: 'Angelus', siphon: 'Siphonophora', radiolarian: 'Radiolaria',
    curler: 'Caudata', ammonite: 'Ammonita', knot: 'Nodus', serpulid: 'Serpula',
    swimmer: 'Natantia', velifer: 'Velifera', tube: 'Actinia', bell: 'Medusae', trumpet: 'Tuba', urchin: 'Echinus',
    frond: 'Frondes', basket: 'Corbis', crinoid: 'Crinoidea',
  },
  terrestrial: { lantern: 'Luciflora', tuft: 'Plumosa', maw: 'Unciniloba', sporangia: 'Sporifera' },
  micro: { valve: 'Silica', corona: 'Corona', lance: 'Lancea', lobe: 'Lobata' },
};
export function microForm(g: Genome): 'valve' | 'corona' | 'lance' | 'lobe' {
  if (!g.seeds.some(seed => seed >= LIVE_FIRST)) return 'valve';
  return g.plan.family < 1/3 ? 'corona' : g.plan.family < 2/3 ? 'lance' : 'lobe';
}

// Read the same plan intervals as the builders, without allocating meshes for rejected draws.
export function category(g: Genome): string {
  if (g.habitat.kind === 'micro') return microForm(g);
  const p = planPlace(g.plan, g.habitat), f = g.plan.family;
  const plan = planOf(g);
  switch (plan) {
    case 'flora': return ['lantern','lantern','tuft','tuft','lantern','tuft','maw','maw'][Math.floor(p*8)];
    case 'swimmer': return p >= .2 && p < .5 ? 'velifer' : 'swimmer';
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
  if (family === 'valve') return fromSeed(MICRO_FIRST + Math.floor(Math.random()*(MICRO_LAST-MICRO_FIRST+1)));
  for (;;) {
    const candidate = fromSeed(newSeed(group[0] as Biome));
    if (category(candidate) === family) return candidate;
  }
}
