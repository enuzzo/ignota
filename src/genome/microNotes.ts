import { spindleRelief, type MicroForm } from './collection';
import type { Genome } from './genome';

type Note = [english: string, italian: string];

// Read the counts used by the four microscope builders without creating any geometry.
export function microNotes(g: Genome, group: MicroForm): { form: Note, detail: Note } {
  const p = g.plan;
  switch (group) {
    case 'valve': {
      // The central row stops just short of one radius on either side of the centre.
      const pores = 2 * (14 + Math.floor(6 * p.ribs)) - 1;
      return {
        form: ['Domed disc with a banded rim', 'Disco convesso con orlo a fasce'],
        detail: [`${pores} pores in the central row`, `${pores} pori nella fila centrale`],
      };
    }
    case 'corona': case 'lance': case 'lobe': {
      const cilia = 180 + Math.floor(140 * p.fringe);
      if (group === 'lance') {
        // The first inclusion is the nucleus.
        const vesicles = 56 + Math.floor(90 * p.ribs) - 1;
        return {
          form: ['Slender, flexible blade', 'Lamina stretta e flessibile'],
          detail: [`${cilia} cilia, ${vesicles} vesicles`, `${cilia} ciglia, ${vesicles} vescicole`],
        };
      }
      const lobes = group === 'corona' ? 10 + Math.floor(11 * p.count) : 4 + Math.floor(5 * p.count);
      return {
        form: group === 'corona'
          ? ['Disc with a scalloped edge', 'Disco dal margine festonato']
          : ['Star with rounded lobes', 'Stella a lobi arrotondati'],
        detail: [`${lobes} lobes, ${cilia} cilia`, `${lobes} lobi, ${cilia} ciglia`],
      };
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
      const cells = 5 + Math.floor(6 * p.count);
      const folds = 5 + Math.floor(5 * p.ribs);
      return {
        form: ['Chain of fluted cups', 'Catena di coppe scanalate'],
        detail: [`${cells} cells, ${folds} folds per cup`, `${cells} cellule, ${folds} pieghe per coppa`],
      };
    }
    case 'rod': {
      const ribs = 6 + Math.floor(7 * p.ribs);
      const strands = 4 + Math.floor(6 * p.skirt);
      return {
        form: ['Rod with a terminal tuft', 'Bastoncino con ciuffo terminale'],
        detail: [`${ribs} ribs, ${strands} strands in the tuft`, `${ribs} coste, ${strands} filamenti nel ciuffo`],
      };
    }
    case 'helix': {
      const turns = (1.52 + 1.66 * p.whorl).toFixed(1);
      const strands = 5 + Math.floor(5 * p.count);
      return {
        form: p.rise > .5 ? ['Right-handed helix', 'Elica destrorsa'] : ['Left-handed helix', 'Elica sinistrorsa'],
        detail: [`${turns} turns, ${strands} strands per tuft`, `${turns.replace('.', ',')} giri, ${strands} filamenti per ciuffo`],
      };
    }
  }
}
