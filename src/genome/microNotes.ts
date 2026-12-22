import { spindleRelief, type MicroForm } from './collection';
import type { Genome } from './genome';
import { boatStriae, capsidKind, capsidOrder, chainCells, chainKind, chromosomes, ciliaCount, coronaKind, coronaLobes, coronaRays, crownSpikes, flowArms, globeCells, globeDaughters, helixKind, helixTuft, helixTurns, hornBeads, hornBells, lanceKind, lobeArms, lobeKind, mitosisGland, phageFibres, phageKind, phageRows, pondKind, raftCells, rodKind, rodWhips, rosetteBodies, rotorArms, rotorFolds, rotorSpines, spindleKind, sporeCells, stalkBells, valveCorners, valveKind, valveRows } from './microKinds';

type Note = [english: string, italian: string];

// Read the architectures and the counts that the living models use, without building anything.
export function microNotes(g: Genome, group: MicroForm): { form: Note, detail: Note } {
  const p = g.plan;
  const note = (form: Note, english: string, italian: string) => ({ form, detail: [english, italian] as Note });
  switch (group) {
    case 'valve': {
      const rows = valveRows(g), corners = valveCorners(g), cells = raftCells(g), striae = boatStriae(g);
      return {
        disc: note(['Round glass box with drifting plastids', 'Scatola di vetro tonda con plastidi erranti'], `${rows} rows of pores from centre to rim`, `${rows} file di pori dal centro al bordo`),
        boat: note(['Glass boat that glides on a slit', 'Barca di vetro che scivola su una fessura'], `${striae} striae on each side`, `${striae} strie per lato`),
        angle: note([`Glass box with ${corners} corners`, `Scatola di vetro a ${corners} angoli`], `${rows} rows of pores from centre to corner`, `${rows} file di pori dal centro all'angolo`),
        raft: note(['Needles that slide along each other', 'Aghi che scorrono l\'uno sull\'altro'], `${cells} cells side by side`, `${cells} cellule affiancate`),
      }[valveKind(g)];
    }
    case 'lance': {
      const cilia = ciliaCount(g, 170, 110), kind = lanceKind(g);
      return note({
        slipper: ['Slipper with an oral groove', 'Pantofola con solco orale'], swan: ['Drop with a hunting neck', 'Goccia con collo da caccia'],
        worm: ['Ribbon that contracts', 'Nastro che si contrae'], barrel: ['Barrel ringed with cilia', 'Barile cinto di ciglia'],
      }[kind] as Note, `${cilia} cilia in outline`, `${cilia} ciglia sul contorno`);
    }
    case 'corona': {
      const lobes = coronaLobes(g), cilia = ciliaCount(g, 190, 140);
      return {
        sun: note(['Frothy ball with stiff rays', 'Sfera schiumosa a raggi rigidi'], `Granules run along ${coronaRays(g)} rays`, `Granuli in corsa su ${coronaRays(g)} raggi`),
        wheel: note(['Toothed wheel inside a fringe', 'Ruota dentata entro una frangia'], `${lobes + 6} teeth, ${cilia} cilia`, `${lobes + 6} denti, ${cilia} ciglia`),
        rosette: note(['Plate of cells with a horned rim', 'Lastra di cellule dal bordo cornuto'], `${lobes} cells on the rim`, `${lobes} cellule sul bordo`),
      }[coronaKind(g)];
    }
    case 'lobe': {
      const arms = lobeArms(g), cilia = ciliaCount(g, 210, 110);
      return {
        star: note(['Star that fills its arms in turn', 'Stella che riempie i bracci a turno'], `${arms} arms, ${cilia} cilia`, `${arms} bracci, ${cilia} ciglia`),
        net: note(['Coiled shell in a net of threads', 'Guscio a spirale in una rete di fili'], `${arms * 2} main threads`, `${arms * 2} fili principali`),
        collars: note(['Rosette of collared cells', 'Rosetta di cellule con collare'], `${arms + Math.floor(arms * .7)} cells, one whip each`, `${arms + Math.floor(arms * .7)} cellule, un flagello ciascuna`),
      }[lobeKind(g)];
    }
    case 'phage': {
      const fibres = phageFibres(g), rows = phageRows(g), kind = phageKind(g);
      if (kind === 'plug') return note(['Faceted head on a stub of a tail', 'Capo sfaccettato su una coda minima'], `${fibres} fibres`, `${fibres} fibre`);
      return note(kind === 'spring' ? ['Faceted head on a tail that contracts', 'Capo sfaccettato su una coda che si contrae'] : ['Faceted head on a supple tail', 'Capo sfaccettato su una coda flessibile'],
        `${fibres} fibres, ${rows} rings in the tail`, `${fibres} fibre, ${rows} anelli nella coda`);
    }
    case 'capsid': {
      const tiles = 10 * capsidOrder(g) ** 2 + 2, spikes = crownSpikes(g);
      return capsidKind(g) === 'crown'
        ? note(['Droplet of membrane with a crown', 'Goccia di membrana con una corona'], `${spikes} spikes`, `${spikes} spicole`)
        : note(['Tiled shell with twelve stalks', 'Guscio a mosaico con dodici steli'], `${tiles} tiles`, `${tiles} tessere`);
    }
    case 'spindle': {
      const { ribs, beads } = spindleRelief(p), n = rosetteBodies(g);
      return note(spindleKind(g) === 'rosette' ? [`Rosette of ${n} spindles`, `Rosetta di ${n} fusi`] : ['Spindle with spiral ribs', 'Fuso a coste spiralate'],
        `${ribs} ribs, ${beads} beads per rib`, `${ribs} coste, ${beads} perle per costa`);
    }
    case 'chain': {
      const cells = chainCells(g);
      return note({
        beads: ['String of beads with larger ones between', 'Filo di perle con alcune più grandi'],
        stack: ['Filament of stacked discs', 'Filamento di dischi impilati'], coil: ['Coiled filament', 'Filamento a spirale'],
      }[chainKind(g)] as Note, `${cells} cells in the filament`, `${cells} cellule nel filamento`);
    }
    case 'rod': {
      const whips = rodWhips(g), cells = sporeCells(g);
      return {
        runner: note(['Rod driven by a bundle of whips', 'Bastoncino spinto da un fascio di flagelli'], `${whips} whips`, `${whips} flagelli`),
        colony: note(['Rods packed in one layer', 'Bastoncini stipati in un solo strato'], 'Each cell divides into 2', 'Ogni cellula si divide in 2'),
        spores: note(['Chain that ripens spores', 'Catena che matura spore'], `${cells} cells, one spore each`, `${cells} cellule, una spora ciascuna`),
      }[rodKind(g)];
    }
    case 'helix': {
      const turns = helixTurns(g).toFixed(1), whips = helixTuft(g), kind = helixKind(g);
      const form: Note = p.rise > .5 ? ['Right-handed helix', 'Elica destrorsa'] : ['Left-handed helix', 'Elica sinistrorsa'];
      if (kind === 'spirochaete') return note(form, `${turns} turns, whips inside the sheath`, `${turns.replace('.', ',')} giri, flagelli dentro la guaina`);
      if (kind === 'compass') return note(form, `${turns} turns, a chain of magnetic crystals`, `${turns.replace('.', ',')} giri, una catena di cristalli magnetici`);
      return note(form, `${turns} turns, ${whips} whips per tuft`, `${turns.replace('.', ',')} giri, ${whips} flagelli per ciuffo`);
    }
    case 'flow': {
      const n = flowArms(g), kind = pondKind(g, 'flow');
      return note({
        stream: ['Drop that pours itself forward', 'Goccia che si versa in avanti'], hands: ['Body that reaches out in arms', 'Corpo che si allunga in braccia'],
        cap: ['Creeper under a domed shell', 'Corpo strisciante sotto una cupola'],
      }[kind] as Note, `Up to ${n} arms at a time`, `Fino a ${n} braccia insieme`);
    }
    case 'stalk': {
      const n = stalkBells(g), kind = pondKind(g, 'stalk');
      return {
        meadow: note(['Bells on springing stalks', 'Campane su steli a molla'], `${n} bells`, `${n} campane`),
        tree: note(['Branched colony of bells', 'Colonia ramificata di campane'], `${n} bells on one tree`, `${n} campane su un solo albero`),
        lodge: note(['Long bell in a glass vase', 'Lunga campana in un vaso di vetro'], n > 1 ? `${n} vases` : '1 vase', n > 1 ? `${n} vasi` : '1 vaso'),
      }[kind];
    }
    case 'globe': {
      const n = globeCells(g), k = globeDaughters(g);
      return {
        world: note(['Hollow sphere of linked cells', 'Sfera cava di cellule collegate'], `${n} cells, ${k} daughters inside`, `${n} cellule, ${k} figlie all’interno`),
        cluster: note(['Ball of cells in clear jelly', 'Grappolo di cellule in gelatina limpida'], `${n} cells, two whips each`, `${n} cellule, due flagelli ciascuna`),
        plate: note(['Flat tablet of cells', 'Tavoletta piatta di cellule'], `${n} cells, two whips each`, `${n} cellule, due flagelli ciascuna`),
      }[pondKind(g, 'globe')];
    }
    case 'rotor': {
      const spines = rotorSpines(g), folds = rotorFolds(g), arms = rotorArms(g);
      return {
        wheels: note(['Telescoping body with two wheels', 'Corpo a cannocchiale con due ruote'], `Folds up in ${folds} rings`, `Si ripiega in ${folds} anelli`),
        urn: note(['Swimmer in a glassy box', 'Nuotatore in una scatola vitrea'], `${spines} spines in front`, `${spines} spine frontali`),
        crown: note(['Funnel of bristled arms', 'Imbuto di braccia setolose'], `${arms} arms`, `${arms} braccia`),
      }[pondKind(g, 'rotor')];
    }
    case 'horn': {
      const bells = hornBells(g), beads = hornBeads(g);
      return note({
        solo: ['Striped trumpet, anchored', 'Tromba striata, ancorata'], choir: [`${bells} trumpets on one support`, `${bells} trombe su un solo appoggio`],
        rover: ['Striped trumpet, swimming', 'Tromba striata, natante'],
      }[pondKind(g, 'horn')] as Note, `Nucleus like a string of ${beads} beads`, `Nucleo come un filo di ${beads} perle`);
    }
    case 'mitosis': {
      const n = chromosomes(g);
      return note({
        sheet: mitosisGland(g) ? ['Ring of cells round a hollow', 'Anello di cellule attorno a una cavità'] : ['Sheet of cells that renews itself', 'Foglietto di cellule che si rinnova'], spindle: ['Cell caught as it divides', 'Cellula colta mentre si divide'],
        egg: ['Egg cleaving inside its envelope', 'Uovo che si segmenta nel suo involucro'],
      }[pondKind(g, 'mitosis')] as Note, `${n} pairs of chromosomes`, `${n} coppie di cromosomi`);
    }
  }
}
