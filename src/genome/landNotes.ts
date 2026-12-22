import type { collections } from './collection';
import type { Genome } from './genome';
import type { LandFamily } from './landFamilies';

type Note = [english: string, italian: string];

// The woven families (flora/terra/families/): what holds for every sibling, whatever its count or posture.
const wovenNotes: Record<LandFamily, [form: Note, detail: Note]> = {
  crozier: [['Fronds wound from tip to foot', 'Fronde avvolte dalla punta al piede'], ['Chaffy scales, lobed leaflets', 'Scaglie cartacee, pinne lobate']],
  orchid: [['Three sepals round a furred lip', 'Tre sepali attorno a un labello peloso'], ['A hinged lip that snaps shut', 'Un labello a scatto']],
  sundew: [['Leaves fringed with sticky glands', 'Foglie frangiate di ghiandole adesive'], ['Glands bend towards a touch', 'Le ghiandole si piegano al tocco']],
  plasmodium: [['A creeping net of living veins', 'Una rete strisciante di vene vive'], ['The flow reverses in pulses', 'Il flusso si inverte a pulsazioni']],
  lichen: [['Thallus of overlapping lobes', 'Tallo di lobi sovrapposti'], ['Fruiting discs and cups', 'Dischi e coppe fertili']],
  bracket: [['Shelves tiered on dead wood', 'Mensole a gradini sul legno morto'], ['Velvet zones, a pale growing edge', 'Zone vellutate, margine chiaro in crescita']],
  succulent: [['Swollen leaves in opposite pairs', 'Foglie gonfie in coppie opposte'], ['Clear windows let light inside', 'Finestre trasparenti fanno entrare la luce']],
  seedhead: [['A globe of parachutes', 'Un globo di paracadute'], ['Seeds leave one at a time', 'I semi partono uno alla volta']],
  ghost: [['Nodding bells on waxy stems', 'Campane chine su steli cerosi'], ['No chlorophyll: it feeds on a host', 'Senza clorofilla: vive di un ospite']],
  crystal: [['Clear blades and hollow prisms', 'Lame trasparenti e prismi cavi'], ['Growth lines within the glass', 'Linee di crescita dentro il vetro']],
  crawler: [['A soft body on many conical legs', 'Corpo molle su molte zampe coniche'], ['Legs step in a travelling wave', 'Le zampe avanzano in un’onda']],
  slug: [['A mantle over a single broad foot', 'Un mantello sopra un unico largo piede'], ['Four tentacles, two with eyes', 'Quattro tentacoli, due con occhi']],
  walker: [['A leaf carried on stilt legs', 'Una foglia portata da zampe a trampolo'], ['The front pair searches the way', 'Il paio anteriore cerca la via']],
};

export function landNotes(g: Genome, group: keyof typeof collections.terrestrial): { form: Note, detail: Note } {
  const woven = wovenNotes[group as LandFamily];
  if (woven) return { form: woven[0], detail: woven[1] };
  switch (group as Exclude<typeof group, LandFamily>) {
    // garden.ts builds a complete flower at every quality tier.
    case 'lantern': return {
      form: ['Corolla on an arched stem', 'Corolla su uno stelo arcuato'],
      detail: ['6 sepals, 7 petals, 28 stamens', '6 sepali, 7 petali, 28 stami'],
    };
    case 'tuft': return {
      form: ['Cups on sinuous stems', 'Coppe su steli sinuosi'],
      detail: ['36 rays per cup, 3 bent back', '36 raggi per coppa, 3 ripiegati'],
    };
    // The four corollas share one rosette in anemone.ts.
    case 'maw': return {
      form: ['Four funnels above a rosette', 'Quattro imbuti sopra una rosetta'],
      detail: ['34 downy leaves in two rings', '34 foglie vellutate in due cerchi'],
    };
    case 'sporangia': {
      const stalks = 5 + Math.floor(g.plan.count * 4.999); // plans.ts, sporangia
      return {
        form: ['Colony on a lobed base', 'Colonia su una base lobata'],
        detail: [`${stalks} slender, tapering stalks`, `${stalks} steli sottili e rastremati`],
      };
    }
  }
}
