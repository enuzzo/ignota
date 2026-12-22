import { spindleRelief, type MicroForm } from './collection';
import type { Genome } from './genome';
import { boatStriae, chainCells, chainKind, ciliaCount, coronaKind, coronaLobes, helixKind, helixTuft, helixTurns, lanceKind, lobeArms, lobeKind, raftCells, rodKind, rodWhips, sporeCells, valveCorners, valveKind, valveRows } from './microKinds';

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
        sun: note(['Frothy ball with stiff rays', 'Sfera schiumosa a raggi rigidi'], 'Granules run along every ray', 'Granuli in corsa su ogni raggio'),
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
      const fibres = 6 + 2 * Math.floor(2 * p.count);
      const rows = 9 + Math.floor(8 * p.ribs);
      return {
        form: ['Faceted head on a scaled stem', 'Capo sfaccettato su stelo squamoso'],
        detail: [`${fibres} basal fibres, ${rows} rows of scales`, `${fibres} fibre basali, ${rows} file di squame`],
      };
    }
    case 'capsid': {
      // One cup per vertex of the subdivided icosahedron. Each pentagon bears a stalk.
      const frequency = 2 + Math.floor(3 * p.count);
      const cups = 10 * frequency ** 2 + 2;
      return {
        form: ['Tiled shell with radial stalks', 'Guscio a mosaico con steli radiali'],
        detail: [`${cups} cups, 12 stalks`, `${cups} coppe, 12 steli`],
      };
    }
    case 'spindle': {
      const { ribs, beads } = spindleRelief(p);
      return {
        form: ['Spindle with spiral ribs', 'Fuso a coste spiralate'],
        detail: [`${ribs} ribs, ${beads} beads per rib`, `${ribs} coste, ${beads} perle per costa`],
      };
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
        colony: note(['Rods packed in one layer', 'Bastoncini stipati in un solo strato'], 'Divides at mid length', 'Si divide a metà lunghezza'),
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
  }
}
