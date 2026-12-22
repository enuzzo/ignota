import { collections, type Collection } from './collection';

// A fictional key to the forms in this atlas. The established collection
// supplies Familia. The display name on the plate stays Ignota + epithet.
type Lineage = [regnum: string, classis: string, ordo: string, genus: string,
  english: string, italian: string];
const lineages: Record<Collection, Lineage> = {
  umbra:       ['Pelagia', 'Palliata', 'Brachiophora', 'Noctibrachia', 'night arms', 'braccia di notte'],
  veiled:      ['Pelagia', 'Palliata', 'Brachiophora', 'Velocirra', 'veiled curls', 'ricci di velo'],
  angel:       ['Pelagia', 'Palliata', 'Pterophora', 'Aetheroptera', 'airy wings', 'ali d’aria'],
  curler:      ['Pelagia', 'Flexuosa', 'Caudifera', 'Cirrura', 'curled tail', 'coda a riccio'],
  swimmer:     ['Pelagia', 'Flexuosa', 'Caudifera', 'Undulica', 'little wave', 'piccola onda'],
  velifer:     ['Pelagia', 'Flexuosa', 'Pinnifera', 'Velipinna', 'sail fin', 'pinna a vela'],
  pisces:      ['Pelagia', 'Flexuosa', 'Pinnifera', 'Lucipinna', 'fin of light', 'pinna di luce'],
  siphon:      ['Pelagia', 'Gelata', 'Campanifera', 'Catenolucerna', 'lamp chain', 'fila di lumi'],
  bell:        ['Pelagia', 'Gelata', 'Campanifera', 'Hyalocampa', 'glass bell', 'campana di vetro'],
  tube:        ['Pelagia', 'Gelata', 'Coronifera', 'Actinocoma', 'radiant tuft', 'chioma a raggi'],
  trumpet:     ['Pelagia', 'Gelata', 'Coronifera', 'Tubiflora', 'tube flower', 'fiore a tubo'],
  radiolarian: ['Pelagia', 'Radiata', 'Spinifera', 'Astriretia', 'star net', 'rete di stelle'],
  urchin:      ['Pelagia', 'Radiata', 'Spinifera', 'Spinolucerna', 'spiny lamp', 'lume spinoso'],
  frond:       ['Pelagia', 'Radiata', 'Ramifera', 'Plumifronda', 'plume frond', 'fronda di piume'],
  basket:      ['Pelagia', 'Radiata', 'Ramifera', 'Corbivelia', 'veil basket', 'cesto di veli'],
  crinoid:     ['Pelagia', 'Radiata', 'Ramifera', 'Cirricoma', 'curly tuft', 'chioma riccia'],
  ammonite:    ['Pelagia', 'Voluta', 'Spirifera', 'Costavoluta', 'ribbed coil', 'spira a coste'],
  serpulid:    ['Pelagia', 'Voluta', 'Spirifera', 'Spiricorona', 'coiled crown', 'corona a spire'],
  knot:        ['Pelagia', 'Voluta', 'Anulifera', 'Nodarella', 'little knot', 'piccolo nodo'],

  lantern:     ['Telluria', 'Florentia', 'Petalifera', 'Lucernella', 'little lamp', 'piccolo lume'],
  maw:         ['Telluria', 'Florentia', 'Petalifera', 'Uncifaucia', 'hooked maw', 'fauci a uncino'],
  tuft:        ['Telluria', 'Florentia', 'Filifera', 'Sericoma', 'silky tuft', 'ciuffo di seta'],
  sporangia:   ['Telluria', 'Sporantia', 'Capsulifera', 'Thecavelia', 'veiled case', 'teca velata'],

  orchid:      ['Telluria', 'Florentia', 'Petalifera', 'Mimorchis', 'mimic orchid', 'orchidea mimo'],
  sundew:      ['Telluria', 'Florentia', 'Filifera', 'Roriglandula', 'dew gland', 'ghiandola di rugiada'],
  seedhead:    ['Telluria', 'Florentia', 'Filifera', 'Pappulina', 'little pappus', 'piccolo pappo'],
  ghost:       ['Telluria', 'Florentia', 'Petalifera', 'Pallidella', 'little pale one', 'piccola pallida'],
  succulent:   ['Telluria', 'Florentia', 'Foliacea', 'Lithofenestra', 'stone window', 'finestra di pietra'],
  crystal:     ['Telluria', 'Florentia', 'Foliacea', 'Vitrilamina', 'glass blade', 'lama di vetro'],
  crozier:     ['Telluria', 'Sporantia', 'Frondifera', 'Spirifrons', 'coiled frond', 'fronda a spirale'],
  bracket:     ['Telluria', 'Sporantia', 'Hymenifera', 'Conchomyces', 'shell fungus', 'fungo a conchiglia'],
  lichen:      ['Telluria', 'Sporantia', 'Thallifera', 'Lobothallus', 'lobed thallus', 'tallo lobato'],
  plasmodium:  ['Telluria', 'Sporantia', 'Fluentia', 'Rhyacomyxa', 'streaming slime', 'muco che scorre'],
  crawler:     ['Telluria', 'Ambulantia', 'Polypoda', 'Papilliscolex', 'papillate worm', 'verme a papille'],
  slug:        ['Telluria', 'Ambulantia', 'Gastropoda', 'Phyllolimax', 'leaf slug', 'limaccia foglia'],
  walker:      ['Telluria', 'Ambulantia', 'Longipoda', 'Phyllobates', 'leaf walker', 'foglia che cammina'],

  valve:       ['Microsomia', 'Loricata', 'Cribrifera', 'Silicorona', 'silica crown', 'corona silicea'],
  corona:      ['Microsomia', 'Ciliata', 'Lobifera', 'Crenicorona', 'notched crown', 'corona dentata'],
  lobe:        ['Microsomia', 'Ciliata', 'Lobifera', 'Lobastera', 'lobed star', 'stella lobata'],
  lance:       ['Microsomia', 'Ciliata', 'Laminifera', 'Flexilamina', 'pliant blade', 'lama flessibile'],
  phage:       ['Microsomia', 'Tessellata', 'Polifera', 'Squamicauda', 'scaled tail', 'coda a squame'],
  spindle:     ['Microsomia', 'Tessellata', 'Polifera', 'Fusigemma', 'jewelled spindle', 'fuso di gemme'],
  capsid:      ['Microsomia', 'Tessellata', 'Calicifera', 'Calycosphaera', 'orb of cups', 'sfera di coppe'],
  chain:       ['Microsomia', 'Filamentosa', 'Catenaria', 'Plicatena', 'folded chain', 'catena a pieghe'],
  rod:         ['Microsomia', 'Filamentosa', 'Cirrifera', 'Bacillicoma', 'tufted rod', 'asta col ciuffo'],
  helix:       ['Microsomia', 'Filamentosa', 'Cirrifera', 'Spiricoma', 'spiral tuft', 'chioma a spire'],
  flow:        ['Microsomia', 'Mollia', 'Fluida', 'Fluxella', 'little stream', 'piccola corrente'],
  mitosis:     ['Microsomia', 'Mollia', 'Dividua', 'Geminella', 'little twin', 'piccola gemella'],
  stalk:       ['Microsomia', 'Vorticosa', 'Campanaria', 'Campanocirra', 'belled curl', 'ricciolo a campana'],
  horn:        ['Microsomia', 'Vorticosa', 'Campanaria', 'Buccinella', 'little trumpet', 'piccola tromba'],
  globe:       ['Microsomia', 'Vorticosa', 'Rotalia', 'Volvisphaera', 'rolling sphere', 'sfera che rotola'],
  rotor:       ['Microsomia', 'Vorticosa', 'Rotalia', 'Rotifauce', 'wheeled mouth', 'bocca a ruote'],
};

const families = { ...collections.aquatic, ...collections.terrestrial, ...collections.micro };

export const familyOf = (group: Collection) => families[group];

export function systema(group: Collection, epithet: string) {
  const [regnum, classis, ordo, genus, english, italian] = lineages[group];
  return { regnum, classis, ordo, family: familyOf(group), genus,
    gloss: [english, italian] as const, species: genus + ' ' + epithet };
}
