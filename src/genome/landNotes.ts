import type { collections } from './collection';
import type { Genome } from './genome';

type Note = [english: string, italian: string];

export function landNotes(g: Genome, group: keyof typeof collections.terrestrial): { form: Note, detail: Note } {
  switch (group) {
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
