import type { collections } from './collection';
import type { Genome } from './genome';
import {
  bracketCount, crawlerCount, crozierCount, crystalCount, gardenRand, ghostCount, lichenCount, mawCount, orchidCount,
  plasmodiumCount, seedheadCount, sporangiaCount, succulentCount, sundewCount, tuftCount, walkerCount,
} from './landCounts';
import { Draws, landKey } from './landDraws';
import type { LandFamily } from './landFamilies';

type Note = [english: string, italian: string];

/** The form holds for every sibling. The detail counts this one's parts, with the numbers its builder draws from. */
const wovenNotes: Record<LandFamily, [form: Note, detail: (s: Draws) => Note]> = {
  crozier: [['Fronds wound from tip to foot', 'Fronde avvolte dalla punta al piede'], (s) => {
    const { n } = crozierCount(s);
    return n === 1 ? ['1 frond clad in papery scales', '1 fronda coperta di scaglie cartacee'] : [`${n} fronds clad in papery scales`, `${n} fronde coperte di scaglie cartacee`];
  }],
  orchid: [['Three sepals round a furred lip', 'Tre sepali attorno a un labello peloso'], (s) => {
    const { n, spray } = orchidCount(s);
    if (spray) return [`${n} flowers and buds on one spike`, `${n} fiori e boccioli su una spiga`];
    return n === 1 ? ['1 flower with a hinged lip', '1 fiore con labello a scatto'] : [`${n} flowers with hinged lips`, `${n} fiori con labello a scatto`];
  }],
  sundew: [['Leaves fringed with sticky glands', 'Foglie frangiate di ghiandole adesive'], (s) => {
    const { habit, n } = sundewCount(s);
    return habit === 'forks' ? [`${4 * n} sticky arms on forked leaves`, `${4 * n} bracci adesivi su foglie biforcate`] : [`${n} leaves that fold on their prey`, `${n} foglie che si piegano sulla preda`];
  }],
  plasmodium: [['A creeping net of living veins', 'Una rete strisciante di vene vive'], (s) => {
    const n = plasmodiumCount(s);
    return [`${n} spore cases left in its wake`, `${n} capsule di spore lasciate dietro di sé`];
  }],
  lichen: [['A fungus and an alga in one body', 'Un fungo e un’alga in un solo corpo'], (s) => {
    const { habit, n } = lichenCount(s);
    switch (habit) {
      case 'leafy': return [`${n} rosettes of overlapping lobes`, `${n} rosette di lobi sovrapposti`];
      case 'discs': return [`${n} open fruiting discs`, `${n} dischi fertili aperti`];
      case 'goblets': return [`${n} goblets for spores`, `${n} calici per le spore`];
      case 'antlers': return [`${n} branching tufts`, `${n} ciuffi ramificati`];
      case 'beard': return [`${n} hanging, branching strands`, `${n} filamenti penduli e ramificati`];
      case 'garden': return [`${n} goblets among lobes and branches`, `${n} calici fra lobi e rami`];
    }
  }],
  bracket: [['Caps jutting from dead wood', 'Cappelli sporgenti dal legno morto'], (s) => {
    const { n } = bracketCount(s);
    return n === 1 ? ['1 cap ringed with zones of growth', '1 cappello segnato da zone di crescita'] : [`${n} caps ringed with zones of growth`, `${n} cappelli segnati da zone di crescita`];
  }],
  succulent: [['Leaves swollen with water', 'Foglie gonfie d’acqua'], (s) => {
    const { habit, n } = succulentCount(s);
    if (habit === 'stones') return [`${n} bodies, each a pair of fused leaves`, `${n} corpi, ognuno una coppia di foglie fuse`];
    return habit === 'clubs' ? [`${n} club leaves with clear tips`, `${n} foglie a clava dagli apici trasparenti`] : [`${n} thick leaves with clear windows`, `${n} foglie spesse con finestre trasparenti`];
  }],
  seedhead: [['Dry fruits on a dead stem', 'Frutti secchi su uno stelo morto'], (s) => {
    const { n } = seedheadCount(s);
    return n === 1 ? ['1 head that the wind empties', '1 capolino che il vento svuota'] : [`${n} heads that the wind empties`, `${n} capolini che il vento svuota`];
  }],
  ghost: [['Waxy flesh without leaves', 'Tessuti cerosi senza foglie'], (s) => {
    const { habit, n } = ghostCount(s);
    if (habit === 'threads') return [`${n} threads wound round a green host`, `${n} fili avvolti a un ospite verde`];
    if (habit === 'star') return [`${n} warted lobes round a bowl`, `${n} lobi verrucosi attorno a una coppa`];
    return n === 1 ? ['1 stem without any green', '1 stelo privo di verde'] : [`${n} stems without any green`, `${n} steli privi di verde`];
  }],
  crystal: [['A plant grown as mineral', 'Una pianta cresciuta come minerale'], (s) => {
    const { habit, n } = crystalCount(s);
    switch (habit) {
      case 'blades': return [`${n} clear blades`, `${n} lame limpide`];
      case 'panes': return [`${n} clear panes`, `${n} lastre limpide`];
      case 'prisms': return [`${n} faceted prisms`, `${n} prismi sfaccettati`];
      case 'urchin': return n === 1 ? ['1 globe of glass needles', '1 globo di aghi di vetro'] : [`${n} globes of glass needles`, `${n} globi di aghi di vetro`];
      case 'salt': return [`${n} stepped cubes on a living stalk`, `${n} cubi a gradini su uno stelo vivo`];
      case 'frost': return [`${n} feathers of frost`, `${n} piume di brina`];
    }
  }],
  crawler: [['A soft body on many conical legs', 'Corpo molle su molte zampe coniche'], (s) => {
    const n = 2 * crawlerCount(s).pairs;
    return [`${n} legs, stepping in a wave`, `${n} zampe che avanzano a onda`];
  }],
  slug: [['One broad foot, pushed by waves', 'Un unico largo piede, spinto da onde'], () => ['4 tentacles, two with eyes', '4 tentacoli, due con occhi']],
  walker: [['A plant carried on stilt legs', 'Una pianta portata da zampe a trampolo'], (s) => {
    const { legs } = walkerCount(s);
    return [`${legs} long jointed legs`, `${legs} lunghe zampe articolate`];
  }],
};

export function landNotes(g: Genome, group: keyof typeof collections.terrestrial): { form: Note, detail: Note } {
  const woven = wovenNotes[group as LandFamily];
  if (woven) return { form: woven[0], detail: woven[1](new Draws(g)) };
  switch (group as Exclude<typeof group, LandFamily>) {
    case 'lantern': return {
      form: ['One whorl of gel petals', 'Un solo giro di petali di gel'],
      detail: ['A fan of 28 stamens', 'Un ventaglio di 28 stami'],
    };
    case 'tuft': {
      const { crowns, rays } = tuftCount(gardenRand(g));
      return {
        form: ['Crowns of open rays on bare stems', 'Corone di raggi aperti su steli nudi'],
        detail: [`${crowns} crowns, ${rays} rays in each`, `${crowns} corone, ${rays} raggi ciascuna`],
      };
    }
    case 'maw': {
      const { funnels, lobes } = mawCount(gardenRand(g));
      return {
        form: ['Fleshy funnels over a rosette', 'Imbuti carnosi sopra una rosetta'],
        detail: funnels === 1 ? [`1 funnel with ${lobes} lobes`, `1 imbuto con ${lobes} lobi`] : [`${funnels} funnels, ${lobes} lobes in each`, `${funnels} imbuti, ${lobes} lobi ciascuno`],
      };
    }
    case 'sporangia': {
      const { stalks } = sporangiaCount(g, (landKey(g) ^ 0x9e3779b9) >>> 0);
      return {
        form: ['Spore cases on a lobed base', 'Capsule di spore su una base lobata'],
        detail: stalks === 1 ? ['1 stalk with its spore case', '1 stelo con la sua capsula'] : [`${stalks} stalks, a spore case on each`, `${stalks} steli, una capsula ciascuno`],
      };
    }
  }
}
