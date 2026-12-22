import type { Species } from './species';
import { night } from './nature/nocturne';
import { fishForm } from '../genome/collection';
import type { Genome } from '../genome/genome';
import { measure, plateOf } from './specimen';
import { cast } from './cast';

export type Tetra = 'cardinal' | 'rummy' | 'ember';

// A plate gives the lateral outline. Half widths come from here, at the thirteen
// stations of specimen.ts and in thousandths of a body length.
const girths = {
  ember: [0, 12, 24, 39, 51, 62, 68, 58, 47, 29, 19, 11, 4],
  rummy: [0, 14, 24, 33, 38, 43, 46, 44, 36, 24, 14, 9, 3],
  cardinal: [0, 13, 23, 35, 45, 51, 56, 51, 39, 26, 15, 11, 4],
  moon: [0, 20, 31, 45, 58, 65, 68, 65, 52, 32, 21, 14, 3],
  sail: [0, 19, 36, 59, 78, 90, 91, 81, 58, 37, 27, 17, 4],
  wing: [0, 16, 30, 49, 61, 71, 74, 65, 51, 32, 20, 12, 3],
  ribbon: [0, 11, 22, 32, 42, 49, 52, 46, 37, 24, 15, 10, 3],
};
const nocturnal = {
  cardinal: [0, 12, 26, 39, 54, 62, 67, 52, 34, 19, 13, 8, 3],
  rummy: [0, 9, 17, 26, 37, 47, 49, 42, 28, 19, 12, 8, 3],
  ember: [0, 21, 41, 65, 77, 87, 83, 61, 39, 23, 16, 9, 4],
};

// Every fish is cast from a specimen plate: its own species, a tetra of the day or of
// the night, or one of the four body plans that crossed genomes can take.
export const plateId = (g: Genome, tetra?: Tetra, specimen?: Species) =>
  specimen?.plate ?? specimen?.id ?? (tetra ? (night ? 'alien-' + tetra : tetra) : 'ignota-' + fishForm(g));

export function proportions(g: Genome, tetra?: Tetra, specimen?: Species) {
  const plate = plateOf(plateId(g, tetra, specimen))!;
  const [eyeX, eyeY, radius] = plate.eye;
  if (specimen || tetra) {
    const form = specimen?.form ?? measure(plate, (night ? nocturnal : girths)[tetra!]);
    return { form, height: 1, eyeX, eyeY, radius };
  }
  // A crossed fish inherits how tall and how stout it grows.
  const height = 0.93 + 0.14 * g.plan.tall, width = 0.89 + 0.23 * g.plan.flare;
  return { form: measure(plate, girths[fishForm(g)].map((v) => v * width)), height, eyeX, eyeY: eyeY * height, radius };
}

export function silhouette(g: Genome, level: 'macro' | 'near' | 'mid' | 'far' = 'macro', tetra?: Tetra, specimen?: Species) {
  const { form, height } = proportions(g, tetra, specimen), id = specimen?.id;
  return cast(plateOf(plateId(g, tetra, specimen))!, form.girth, level,
    id === 'betta' ? 2.6 : id === 'guppy' ? 1.8 : 1, id === 'angel' || id === 'honey' || id === 'pearl' ? 3.4 : 1, height);
}
