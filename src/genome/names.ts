import { fromSeed, liveryKind, type Genome, type LiveryKind, type PlanKind } from './genome';
import { category, collections, fishForm, spindleTails, type Collection, type FishForm, type MicroForm } from './collection';
import { aquaticNotes } from './aquaticNotes';
import { landNotes } from './landNotes';
import { capsidKind, coronaKind, helixKind, lobeKind, pondKind, valveKind } from './microKinds';
import { microNotes } from './microNotes';
import { seaNote } from './seaNotes';
import { familyOf, systema } from './systema';

// Keep each coined epithet and its field note together. The words describe
// the naming cue, which may be shared by many members of a collection.
type Word = [latin: string, english: string, italian: string];
const stems: Record<PlanKind | 'velifer' | 'curler', Word> = {
  swimmer: ['pinni', 'A swimmer', 'Corpo natante'],
  tube: ['tubi', 'A tubular body', 'Corpo tubolare'],
  bell: ['umbrelli', 'A bell', 'Ombrella'],
  trumpet: ['tubae', 'A trumpet shape', 'Forma a tromba'],
  urchin: ['echino', 'A spiny body', 'Corpo spinoso'],
  frond: ['plumi', 'A feathered frond', 'Fronda piumosa'],
  spiral: ['spiri', 'A spiral', 'Forma a spirale'],
  flora: ['flori', 'A flower', 'Fiore'],
  drifter: ['pelagi', 'An ocean drifter', 'Forma pelagica'],
  sporangia: ['spori', 'A spore case', 'Capsula di spore'],
  velifer: ['veli', 'A veiled swimmer', 'Nuotatore dai lunghi veli'],
  curler: ['cirri', 'A curled tail', 'Coda arricciata'],
};
const endings: Record<LiveryKind, Word> = {
  rimmed: ['limbata', 'a distinct border', 'un bordo marcato'],
  lined: ['striata', 'fine stripes', 'sottili striature'],
  maze: ['sinuosa', 'winding lines', 'linee sinuose'],
  chromatophore: ['punctata', 'dots of pigment', 'puntini di pigmento'],
  mottle: ['maculata', 'mottled colouring', 'una livrea a chiazze'],
  glass: ['vitrea', 'a glassy surface', 'una superficie vitrea'],
  leopard: ['pardalis', 'leopard spots', 'macchie leopardate'],
};
const fish: Record<FishForm, Word> = {
  sail: ['velidorsa', 'The dorsal fin rises like a sail.', 'La pinna dorsale si alza come una vela.'],
  wing: ['alipinna', 'The side fins spread like wings.', 'Le pinne laterali si aprono come ali.'],
  ribbon: ['taeniura', 'The body tapers into a ribbon-like tail.', 'Il corpo si assottiglia in una coda a nastro.'],
  moon: ['lunipinnis', 'The fins trace the curve of a moon.', 'Le pinne disegnano un profilo lunare.'],
};
const families: Record<string, Word> = {
  lantern: ['luciflora', 'The flower resembles a lantern.', 'Il fiore ricorda una lanterna.'],
  tuft: ['roseofilosa', 'The fine tuft recalls a brush of pink threads.', 'Il ciuffo ricorda un pennello di fili rosa.'],
  maw: ['unciniloba', 'Hooked lobes frame the mouth.', 'Lobi a uncino incorniciano la bocca.'],
  crozier: ['circinata', 'The young fronds wind like a crozier.', 'Le giovani fronde si avvolgono come un pastorale.'],
  orchid: ['fallax', 'The lip imitates an insect.', 'Il labello imita un insetto.'],
  sundew: ['rorida', 'Each hair ends in a drop like dew.', 'Ogni pelo termina con una goccia simile a rugiada.'],
  plasmodium: ['errabunda', 'It wanders in search of food.', 'Vaga in cerca di cibo.'],
  lichen: ['crustulata', 'Lobes and cups spread like a crust.', 'Lobi e coppe si allargano come una crosta.'],
  bracket: ['imbricata', 'The shelves overlap like tiles.', 'Le mensole si sovrappongono come tegole.'],
  succulent: ['fenestrata', 'Clear windows open on the leaf tips.', 'Finestre trasparenti si aprono sugli apici delle foglie.'],
  seedhead: ['volatica', 'The seeds leave on the wind.', 'I semi partono con il vento.'],
  ghost: ['exsanguis', 'A plant with no green at all.', 'Una pianta priva di verde.'],
  crystal: ['hyalina', 'The blades are clear as glass.', 'Le lame sono limpide come vetro.'],
  crawler: ['papillipes', 'Soft legs step in waves.', 'Le zampe molli avanzano a onde.'],
  slug: ['velisignata', 'A leaf-like mantle covers the back.', 'Un mantello simile a una foglia copre il dorso.'],
  walker: ['foliambula', 'A leaf that walks.', 'Una foglia che cammina.'],
  sporangia: ['sporifera', 'The stalks carry spore cases.', 'Gli steli portano capsule di spore.'],
  'medusa (smooth)': ['vitreocampa', 'A smooth bell like blown glass.', 'Una campana liscia come vetro soffiato.'],
  'sea angel': ['alipellucida', 'Translucent lobes resemble wings.', 'I lobi traslucidi ricordano ali.'],
  umbra: ['umbripoda', 'The arms evoke fingers of shadow.', 'Le braccia ricordano dita d’ombra.'],
  'siphonophore (branched)': ['ramilucens', 'The name evokes branches of light.', 'Il nome evoca rami di luce.'],
  siphonophore: ['catenifera', 'The repeated units form a chain.', 'Gli elementi ripetuti formano una catena.'],
  basket: ['reticulata', 'The branches form a net.', 'Le ramificazioni formano una rete.'],
  crinoid: ['plumicoma', 'A crown of feathery arms.', 'Una chioma di braccia piumose.'],
  knot: ['nodifera', 'The body loops into a knot.', 'Il corpo si avvolge in un nodo.'],
  ammonite: ['costispira', 'Ribs follow the spiral shell.', 'Le coste seguono la spirale del guscio.'],
};

/** A modelled family reports its form after its name ('ammonite tower'): the name covers all forms. */
const plain = (family: string) => family.replace(/^(ammonite|knot|serpulid|swimmer|urchin|frond|basket|crinoid|trumpet|medusa|medusa \(smooth\)|siphonophore|siphonophore \(branched\)|anemone) [a-z]+$/, '$1');
const pond: Record<ReturnType<typeof pondKind>, Word> = {
  stream: ['unifluens', 'It flows forward in one broad arm.', 'Scorre in avanti in un solo braccio largo.'],
  hands: ['multipes', 'It reaches out in many directions at once.', 'Si allunga in molte direzioni insieme.'],
  cap: ['petasata', 'It wears a shell like a hat.', 'Porta un guscio come un cappello.'],
  meadow: ['gregaria', 'Bells stand together, each on its own stalk.', 'Campane vicine, ciascuna sul proprio stelo.'],
  tree: ['arborescens', 'The stalk branches like a tree.', 'Lo stelo si ramifica come un albero.'],
  lodge: ['thecata', 'It lives in a glass vase.', 'Vive in un vaso di vetro.'],
  world: ['materna', 'It carries its daughters inside.', 'Porta le figlie al suo interno.'],
  cluster: ['morulina', 'A cluster like a blackberry.', 'Un grappolo come una mora.'],
  plate: ['tabulata', 'Cells joined in a flat tablet.', 'Cellule unite in una tavoletta.'],
  wheels: ['birotata', 'Two wheels spin on its head.', 'Due ruote girano sul capo.'],
  urn: ['spinosa', 'A clear box armed with spines.', 'Una scatola trasparente armata di spine.'],
  crown: ['floscularis', 'Its arms open like a flower.', 'Le braccia si aprono come un fiore.'],
  solo: ['tubicina', 'It opens like the bell of a trumpet.', 'Si apre come la campana di una tromba.'],
  choir: ['concors', 'Several trumpets on one support.', 'Più trombe su un solo appoggio.'],
  rover: ['vagans', 'A trumpet that has let go and swims.', 'Una tromba che si è staccata e nuota.'],
  sheet: ['textilis', 'Cells joined in a living cloth.', 'Cellule unite in un tessuto vivo.'],
  spindle: ['fusifera', 'A spindle draws its threads apart.', 'Un fuso separa i suoi filamenti.'],
  egg: ['ovularis', 'An egg that divides again and again.', 'Un uovo che si divide ancora e ancora.'],
};

function epithet(g: Genome, plan: PlanKind | MicroForm, family: string): Word {
  const p = g.plan;
  if (p.pisces) return fish[fishForm(g)];
  switch (plan) {
    case 'phage': return p.reach > .5
      ? ['longicauda', 'A long tail extends from the head.', 'Dal capo si estende una lunga coda.']
      : ['brevicauda', 'A short tail sits below the head.', 'Sotto il capo spunta una coda corta.'];
    case 'capsid':
      if (capsidKind(g) === 'crown') return ['coronifera', 'It wears a crown of spikes.', 'Porta una corona di spicole.'];
      return p.skirt > .5
      ? ['verticillata', 'Five buds circle each stalk tip.', 'Cinque gemme circondano ogni apice.']
      : ['clavigera', 'Each stalk ends in a small club.', 'Ogni stelo termina con una piccola clava.'];
    case 'spindle': {
      const { paired, strands } = spindleTails(p);
      return paired
        ? ['bicaudata', `Two tails, one at each end of the spindle, with ${strands} filaments each.`,
          `Due code di ${strands} filamenti ciascuna, una per estremità del fuso.`]
        : ['unicaudata', `A single tail of ${strands} filaments grows from one end of the spindle.`,
          `Una sola coda di ${strands} filamenti a un’estremità del fuso.`];
    }
    case 'chain': return p.curve > .5
      ? ['lunulata', 'The chain forms a crescent.', 'La catena disegna una mezzaluna.']
      : ['sinuosa', 'The chain bends in gentle waves.', 'La catena si piega in onde morbide.'];
    case 'rod': return p.oddity > .55
      ? ['constricta', 'A deep groove pinches the waist.', 'Un solco profondo stringe il corpo al centro.']
      : ['bacilliformis', 'The body resembles a small rod.', 'Il corpo ha la forma di un bastoncino.'];
    case 'helix':
      if (helixKind(g) === 'spirochaete') return ['flexuosa', 'A long thread that winds and flexes.', 'Un lungo filo che si torce e si flette.'];
      return p.fringe > .5
      ? ['bicirrata', 'A tuft at each end of the helix.', 'Un ciuffo a ciascuna estremità della spirale.']
      : ['unicirrata', 'A tuft at just one end of the helix.', 'Un solo ciuffo a un’estremità della spirale.'];
    case 'flow': case 'stalk': case 'globe': case 'rotor': case 'horn': case 'mitosis': return pond[pondKind(g, plan)];
    case 'corona': case 'lance': case 'lobe': {
      if (plan === 'corona' && coronaKind(g) === 'sun') return ['radiosa', 'Stiff rays stand out like those of a sun.', 'Raggi rigidi come quelli di un sole.'];
      if (plan === 'lobe' && lobeKind(g) === 'net') return ['retifera', 'It casts a net of living threads.', 'Getta una rete di fili viventi.'];
      const shapes: Record<typeof plan, Word> = {
        corona: ['coroni', 'A crown', 'Corona'],
        lance: ['lanceo', 'A lance shape', 'Forma a lancia'],
        lobe: ['lobi', 'A lobed outline', 'Forma lobata'],
      };
      const [stem, en, it] = shapes[plan];
      return p.reach > .55
        ? [stem + 'crinita', en + ' fringed with long cilia.', it + ' con una frangia di lunghe ciglia.']
        : [stem + 'ciliata', en + ' edged with short cilia.', it + ' orlata di ciglia corte.'];
    }
    case 'valve': {
      const kind = valveKind(g);
      if (kind === 'boat') return ['naviformis', 'Shaped like a little boat.', 'A forma di piccola barca.'];
      if (kind === 'raft') return ['paxillosa', 'Cells laid side by side like pegs.', 'Cellule affiancate come pioli.'];
      if (kind === 'angle') return ['angulosa', 'The box has corners.', 'La scatola ha gli angoli.'];
      if (p.tall > .62) return ['convexoporosa', 'Pores cover a raised dome.', 'I pori ricoprono una cupola convessa.'];
      return p.ribs > .6
        ? ['microporosa', 'A dense array of tiny pores.', 'Una trama fitta di minuti pori.']
        : ['discoporosa', 'Pores mark the face of the disc.', 'I pori punteggiano la superficie del disco.'];
    }
  }
  // Diagnostic proportions take precedence over a shared family character.
  if (family === 'veiled') {
    if (p.flare < .25) return ['tenuirostris', 'A slender snout.', 'Un muso sottile.'];
    if (p.count * 2.999 >= 2) return ['multivelata', 'Six veils in each whorl.', 'Sei veli per ogni giro.'];
    return p.skirt < .2
      ? ['brevivelata', 'The veils are unusually short.', 'I veli sono particolarmente corti.']
      : ['velipardalis', 'The veils recall a leopard’s coat.', 'Le macchie sui veli ricordano il mantello del leopardo.'];
  }
  if (family === 'medusa (smooth)') {
    if (p.tall < .22) return ['planovitrea', 'A shallow, glassy bell.', 'Una campana bassa e vitrea.'];
    if (p.fringe >= .75) return ['multicirrata', 'Many tentacles line the bell.', 'Numerosi tentacoli orlano la campana.'];
    if (p.reach < .2) return ['brevicirrata', 'Short tentacles fringe the bell.', 'Brevi tentacoli orlano la campana.'];
  }
  if (family === 'lantern' && p.flare > .8) return ['latipetala', 'Broad petals.', 'Petali particolarmente larghi.'];
  if (family === 'tuft' && p.tall < .25) return ['parviflora', 'A low, small bloom.', 'Un fiore piccolo e basso.'];
  if (family === 'maw' && p.tall < .2 && p.flare > .6) return ['brevifauce', 'A short, wide throat.', 'Una gola corta e larga.'];
  if (family.startsWith('radiolarian')) return ['stelliretis', 'A star-like lattice.', 'Un reticolo a forma di stella.'];
  const known = families[family];
  if (known) return known;
  const [stem, body, shapeIt] = stems[family === 'velifer' || family === 'curler' ? family : plan];
  const [ending, pattern, patternIt] = endings[liveryKind(g.pattern)];
  return [stem + ending, body + ' with ' + pattern + '.', shapeIt + ' con ' + patternIt + '.'];
}

export function specimenName(g: Genome, plan: PlanKind | MicroForm, family = '') {
  return 'Ignota ' + epithet(g, plan, plain(family))[0];
}

function belongsTo<T extends object>(group: Collection, list: T): group is Collection & keyof T {
  return Object.hasOwn(list, group);
}

function characters(g: Genome, group: Collection, family: string) {
  if (belongsTo(group, collections.micro)) return microNotes(g, group);
  if (belongsTo(group, collections.terrestrial)) return landNotes(g, group);
  const sea = seaNote(family);
  return sea ?? aquaticNotes(g, group, family);
}

export function specimenLabel(g: Genome, plan: PlanKind | MicroForm, family = '') {
  const [word, meaning, meaningIt] = epithet(g, plan, plain(family));
  // A draw filter can be broader than the specimen, or belong to a different linked seed.
  const group = family === 'umbra' ? 'umbra' : category(g);
  const parents = g.seeds.length > 1 ? g.seeds.map(seed => {
    const parent = fromSeed(seed);
    return familyOf(category(parent));
  }) : [];
  return { name: 'Ignota ' + word, meaning, meaningIt, parents,
    ...systema(group, word), ...characters(g, group, family) };
}
