import { cephalopod, type CephForm } from './cephalopod';
import { fishForm, type collections } from './collection';
import type { Genome } from './genome';

type Pair = [english: string, italian: string];
const count = (n: number, en: string, it: string): Pair => [`${n} ${en}`, `${n} ${it}`];

const umbraForms: Record<CephForm, Pair> = {
  spindle: ['Spindle with a skirt of fin', 'Fuso con pinna a gonna'],
  eared: ['Round mantle, two ear-shaped fins', 'Mantello tondo, due pinne a orecchio'],
  cloak: ['Webbed cloak, short mantle', 'Mantella palmata, mantello corto'],
  glass: ['Inflated glassy mantle', 'Mantello vitreo rigonfio'],
  cape: ['Cape between the longer arms', 'Cappa tesa fra le braccia lunghe'],
};
function umbraNotes(g: Genome): { form: Pair, detail: Pair } {
  const { form, arms, feelers } = cephalopod(g.plan);
  return { form: umbraForms[form], detail: feelers
    ? [`${arms} arms, ${feelers} feelers`, `${arms} braccia, ${feelers} tentacoli`] : count(arms, 'webbed arms', 'braccia palmate') };
}

// Mirror only structural features in plans.ts, independent of coat density and quality tier.
export function aquaticNotes(g: Genome, group: Exclude<keyof typeof collections.aquatic, 'cephalopods'>, family: string): {
  form: Pair, detail: Pair,
} {
  const p = g.plan;
  // Drifters and stalks share this interval for their doubled forms.
  const doubled = p.oddity >= .5 && p.oddity < .66;
  switch (group) {
    case 'umbra':
      return umbraNotes(g);
    case 'veiled': {
      const whorls = doubled ? 4 : 3, veils = whorls * (4 + Math.floor(p.count * 2.999));
      return { form: ['Downcurved beak, trailing fan', 'Rostro ricurvo e ventaglio posteriore'],
        detail: [`${veils} veils in ${whorls} whorls`, `${veils} veli in ${whorls} verticilli`] };
    }
    case 'angel':
      return { form: p.oddity >= .9 ? ['Tail curled under the trunk', 'Coda avvolta sotto il tronco']
        : ['Swollen trunk, fine tail', 'Tronco rigonfio e coda sottile'],
        detail: doubled ? ['2 pairs of lateral fins', '2 paia di pinne laterali']
          : p.oddity >= .66 && p.oddity < .8 ? ['6 oral cones', '6 coni orali']
          : p.oddity >= .8 && p.oddity < .9 ? ['2 lobes on each fin', '2 lobi per pinna']
          : ['2 forward-pointing horns', '2 corni rivolti in avanti'] };
    case 'siphon':
      return { form: family === 'siphonophore (branched)' ? ['Stem with two side branches', 'Asse con due rami laterali']
        : p.oddity >= .9 ? ['Coiled stem', 'Asse avvolto a spirale'] : ['Slender hanging colony', 'Colonia pendula e sottile'],
        detail: count(8 + Math.floor(p.count * 6.999), 'swimming bells', 'campane natatorie') };
    case 'radiolarian':
      if (family === 'radiolarian (bell)') return { form: ['Open dome with an apical horn', 'Cupola aperta con corno apicale'],
        detail: count(3 + Math.floor(p.count * 2.999), 'splayed feet', 'piedi divaricati') };
      if (family === 'radiolarian (spindle)') return { form: ['Spindle with two polar spines', 'Fuso con due spine polari'],
        detail: count(18 + Math.floor(p.count * 10), 'lateral spines', 'spine laterali') };
      return { form: doubled ? ['Nested spheres', 'Sfere concentriche'] : ['Spherical cage', 'Gabbia sferica'],
        detail: p.oddity >= .8 ? ['20 forked spines', '20 spine biforcute'] : ['20 radial spines', '20 spine radiali'] };
    case 'curler':
      // The original shell can still be viewed with the curler comparison switch.
      if (family === 'shell') {
        const turns = (2.2 + 2 * p.count).toFixed(1);
        return { form: ['Coiled shell', 'Guscio a spirale'],
          detail: [`${turns} turns`, `${turns.replace('.', ',')} giri`] };
      }
      return { form: ['Raised head, arched back', 'Capo sollevato e dorso arcuato'],
        detail: ['2 rows of beads per flank', '2 file di perle per fianco'] };
    case 'ammonite':
      return { form: ['Nearly flat coil', 'Spirale quasi piana'],
        detail: count(14 + Math.round(18 * p.curve), 'ribs per turn', 'coste per giro') };
    case 'knot':
      return { form: ['Closed tubular loop', 'Ansa tubolare chiusa'],
        detail: count(3 + Math.floor(p.whorl * 6.999), 'swellings per loop', 'rigonfiamenti per anello') };
    case 'serpulid':
      return { form: ['Coiled tube with a flared crown', 'Tubo avvolto con corona svasata'],
        detail: count(10 + Math.round(10 * p.curve), 'growth rings per turn', 'anelli di crescita per giro') };
    case 'swimmer':
      return { form: g.body.bulb > 0 ? ['Bulbous head, tapering tail', 'Capo bulboso e coda affusolata']
        : ['Rounded head, tapering tail', 'Capo tondo e coda affusolata'],
        detail: count(Math.min(4, Math.max(2, Math.round(g.organs.kinds))), 'types of skin appendage', 'tipi di appendici cutanee') };
    case 'velifer':
      return { form: ['Deep trunk, flattened beak', 'Tronco alto e becco appiattito'],
        detail: ['2 lateral eyes under raised brows', '2 occhi sotto arcate sporgenti'] };
    case 'pisces': {
      // The ray frequency spans the whole axis, not the visible fin. Count the paired gill grooves instead.
      const forms: Record<ReturnType<typeof fishForm>, Pair> = {
        sail: ['High back, shallow tail fork', 'Dorso alto e coda poco forcuta'],
        wing: ['Low back, broad shoulders', 'Dorso basso e spalle larghe'],
        ribbon: ['Slender trunk, deep tail fork', 'Tronco esile e coda molto forcuta'],
        moon: ['Deep disc, convex tail', 'Disco alto e coda convessa'],
      };
      return { form: forms[fishForm(g)], detail: ['2 gill grooves per flank', '2 solchi branchiali per fianco'] };
    }
    case 'tube':
      if (family === 'plumose') return { form: ['Tall column with a collar', 'Colonna alta con collare'],
        detail: count(2 + Math.floor(p.count * 3.999), 'oral disc lobes', 'lobi del disco orale') };
      if (family === 'cerianthus') return { form: ['Slender column, double fringe', 'Colonna esile con doppia frangia'],
        detail: count(6 * (5 + Math.floor(p.fringe * 5.999)), 'tentacles per outer row', 'tentacoli per fila esterna') };
      if (family === 'urticina') return { form: ['Squat, warty column', 'Colonna tozza e verrucosa'],
        detail: count(20 + Math.floor(p.ribs * 16), 'wart rows', 'file di verruche') };
      return { form: family === 'bubble' ? ['Short column, broad crown', 'Colonna breve e ampia corona']
        : ['Flared foot, raised oral disc', 'Piede svasato e disco orale rialzato'],
        detail: count(12 + Math.round(16 * p.ribs), 'column ribs', 'coste sulla colonna') };
    case 'bell': {
      // The outer row is present even when a second, shorter row grows inside it.
      const n = family === 'medusa (smooth)' ? 8 + Math.floor(p.fringe * 8) : 20 + Math.floor(p.fringe * 28);
      return { form: p.oddity >= .87 ? ['Upturned bell', 'Ombrella rovesciata']
        : ['Dome with a central mouth tube', 'Cupola con tubo orale centrale'],
        detail: count(n, 'marginal tentacles', 'tentacoli marginali') };
    }
    case 'trumpet':
      return { form: ['Lobed base, flaring neck', 'Base lobata e collo svasato'],
        detail: count(30 + Math.round(14 * p.ribs), 'ribs on the neck', 'coste sul collo') };
    case 'urchin': {
      const lobes = 1 + Math.floor(p.count * 3.999);
      return { form: lobes === 1 ? ['Globular body', 'Corpo globoso'] : ['Cluster of fused bulbs', 'Grappolo di bulbi fusi'],
        detail: lobes === 1 ? ['1 apical crown', '1 corona apicale'] : count(lobes, 'rounded lobes', 'lobi tondeggianti') };
    }
    case 'frond':
      return { form: ['Upright tuft on a flattened base', 'Ciuffo eretto su base appiattita'],
        detail: count(3 + Math.floor(p.count * 3.999), 'primary stalks', 'steli principali') };
    case 'basket':
      return { form: ['Bowl with curled tips', 'Coppa con estremità arricciate'],
        detail: count(doubled ? 10 : 5, 'primary arms', 'braccia principali') };
    case 'crinoid':
      return { form: ['Long stalk with a flared cup', 'Lungo stelo con calice svasato'],
        detail: count(3 + Math.floor(p.count * 4.999), 'whorls of 5 cirri', 'verticilli di 5 cirri') };
  }
}
