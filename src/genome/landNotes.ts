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
  lichen: [['A fungus and an alga in one body', 'Un fungo e un’alga in un solo corpo'], ['It drinks from the air', 'Beve dall’aria']],
  bracket: [['Shelves tiered on dead wood', 'Mensole a gradini sul legno morto'], ['Velvet zones, a pale growing edge', 'Zone vellutate, margine chiaro in crescita']],
  succulent: [['Leaves swollen with water', 'Foglie gonfie d’acqua'], ['Clear windows let light inside', 'Finestre trasparenti fanno entrare la luce']],
  seedhead: [['Dry fruits on a dead stem', 'Frutti secchi su uno stelo morto'], ['The wind takes them one by one', 'Il vento li porta via uno a uno']],
  ghost: [['Waxy stems without leaves', 'Steli cerosi senza foglie'], ['No chlorophyll: it feeds on a host', 'Senza clorofilla: vive di un ospite']],
  crystal: [['A plant grown as mineral', 'Una pianta cresciuta come minerale'], ['Growth lines within the glass', 'Linee di crescita dentro il vetro']],
  crawler: [['A soft body on many conical legs', 'Corpo molle su molte zampe coniche'], ['Legs step in a travelling wave', 'Le zampe avanzano in un’onda']],
  slug: [['One broad foot, pushed by waves', 'Un unico largo piede, spinto da onde'], ['Four tentacles, two with eyes', 'Quattro tentacoli, due con occhi']],
  walker: [['A plant carried on stilt legs', 'Una pianta portata da zampe a trampolo'], ['It rocks to pass for the wind', 'Dondola per sembrare mossa dal vento']],
};

export function landNotes(_: Genome, group: keyof typeof collections.terrestrial): { form: Note, detail: Note } {
  const woven = wovenNotes[group as LandFamily];
  if (woven) return { form: woven[0], detail: woven[1] };
  switch (group as Exclude<typeof group, LandFamily>) {
    // Counts, cuts and postures are each plant's own (garden.ts, plans/sporangia.ts): the notes keep to what all share.
    case 'lantern': return {
      form: ['One whorl of gel petals', 'Un solo giro di petali di gel'],
      detail: ['A fan of 28 stamens', 'Un ventaglio di 28 stami'],
    };
    case 'tuft': return {
      form: ['Crowns of open rays on bare stems', 'Corone di raggi aperti su steli nudi'],
      detail: ['Light rises from the throat', 'La luce sale dalla gola'],
    };
    case 'maw': return {
      form: ['Funnels rising from a rosette', 'Imbuti che salgono da una rosetta'],
      detail: ['Fleshy lobes round a deep throat', 'Lobi carnosi attorno a una gola profonda'],
    };
    case 'sporangia': return {
      form: ['Spore cases on a lobed base', 'Capsule di spore su una base lobata'],
      detail: ['Stalks taper to the head', 'Gli steli si assottigliano verso la testa'],
    };
  }
}
