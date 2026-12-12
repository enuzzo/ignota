import { liveryKind, type Genome, type PlanKind } from './genome';
import { fishForm, type MicroForm } from './collection';

// Botanical Latin and coined compounds. The stem describes the actual body the
// builder selected. The ending describes its colour pattern or diagnostic feature.
const stems: Record<PlanKind, string> = {
  swimmer: 'pinni', tube: 'tubi', bell: 'umbrelli', trumpet: 'tubae', urchin: 'echino',
  frond: 'plumi', spiral: 'spiri', flora: 'flori', drifter: 'pelagi', sporangia: 'spori',
};
const endings = {
  rimmed: 'limbata', lined: 'striata', maze: 'sinuosa', chromatophore: 'punctata',
  mottle: 'maculata', glass: 'vitrea', leopard: 'pardalis',
};
const families: Record<string, string> = {
  lantern: 'luciflora', tuft: 'roseofilosa', maw: 'unciniloba', sporangia: 'sporifera',
  'medusa (smooth)': 'vitreocampa', 'sea angel': 'alipellucida', umbra: 'umbripoda',
  'siphonophore (branched)': 'ramilucens', siphonophore: 'catenifera',
  basket: 'reticulata', crinoid: 'plumicoma', knot: 'nodifera', ammonite: 'costispira',
};
export function specimenName(g: Genome, plan: PlanKind | MicroForm, family = '') {
  const name = (word: string) => 'Ignota ' + word;
  const p = g.plan;
  if (p.pisces) return name(({sail:'velidorsa', wing:'alipinna', ribbon:'taeniura', moon:'lunipinnis'})[fishForm(g)]);
  switch (plan) {
    case 'phage': return name(p.reach > .5 ? 'longicauda' : 'brevicauda');
    case 'capsid': return name(p.skirt > .5 ? 'verticillata' : 'clavigera');
    case 'spindle': return name(p.fringe > .5 ? 'bicaudata' : 'unicaudata');
    case 'chain': return name(p.curve > .5 ? 'lunulata' : 'sinuosa');
    case 'rod': return name(p.oddity > .55 ? 'constricta' : 'bacilliformis');
    case 'helix': return name(p.fringe > .5 ? 'bicirrata' : 'unicirrata');
  }
  if (plan === 'corona' || plan === 'lance' || plan === 'lobe') {
    return name(({corona:'coroni',lance:'lanceo',lobe:'lobi'})[plan] + (g.plan.reach > .55 ? 'crinita' : 'ciliata'));
  }
  if (plan === 'valve') {
    return name((g.plan.tall > 0.62 ? 'convexo' : g.plan.ribs > 0.6 ? 'micro' : 'disco') + 'porosa');
  }
  // Prefer diagnostic proportions over the default family character. The
  // thresholds describe the builder's range, never an arbitrary seed split.
  if (family === 'veiled') {
    if (p.flare < 0.25) return name('tenuirostris');
    if (p.count * 2.999 >= 2) return name('multivelata');
    return name(p.skirt < 0.2 ? 'brevivelata' : 'velipardalis');
  }
  if (family === 'medusa (smooth)') {
    if (p.tall < 0.22) return name('planovitrea');
    if (p.fringe >= 0.75) return name('multicirrata');
    if (p.reach < 0.2) return name('brevicirrata');
  }
  if (family === 'lantern' && p.flare > 0.8) return name('latipetala');
  if (family === 'tuft' && p.tall < 0.25) return name('parviflora');
  if (family === 'maw' && p.tall < 0.2 && p.flare > 0.6) return name('brevifauce');
  if (family.startsWith('radiolarian')) return name('stelliretis');
  if (families[family]) return name(families[family]);
  const stem = family === 'velifer' ? 'veli' : family === 'curler' ? 'cirri' : stems[plan];
  return name(stem + endings[liveryKind(g.pattern)]);
}
