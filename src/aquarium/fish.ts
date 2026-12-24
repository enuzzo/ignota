import type { Species } from './species';
import { Color, DoubleSide, Group, Matrix3, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { plateId, proportions, silhouette, type Tetra } from './anatomy';
import { plateOf } from './specimen';
import { pelt } from './pelt';
export { silhouette } from './anatomy';
import { oklch } from '../creature/palette';
import { fishForm } from '../genome/collection';
import type { Genome } from '../genome/genome';
import type { N } from '../tsl';
import { fishMotion } from './fishMotion';
import { cruisingWave, petitellaWave, swimVertex, type WaveShape } from './swimVertex';
export { swimWeights } from './swimVertex';

// The hue at which each body plan was painted. A crossed fish turns its whole livery from
// there to the hue of its genes. Black, white and silver have no hue and stay as they are.
const painted = { sail: 41, wing: 97, ribbon: 190, moon: 264 };
function dye(g: Genome) {
  const wheel = (hue: number) => {
    const { r, g, b }: Color = oklch(0.68, 0.14, hue);
    return Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b);
  };
  const turn = wheel(g.palette.hue) - wheel(painted[fishForm(g)]);
  // Rotation about the grey axis of linear light.
  const c = Math.cos(turn), k = (1 - c) / 3, s = Math.sin(turn) / Math.sqrt(3);
  return new Matrix3(c + k, k - s, k + s, k + s, c + k, k - s, k - s, k + s, c + k);
}

export function fishSkin(g: Genome, phase: N, breath: N, batch: boolean, swim: N, tetra?: Tetra, waveShape: WaveShape = tetra === 'rummy' ? petitellaWave : cruisingWave, specimen?: Species) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: true, side: DoubleSide });
  material.forceSinglePass = true;
  material.positionNode = swimVertex({ phase, breath, swim, batch, tetra, waveShape, specimen });
  const id = plateId(g, tetra, specimen), plate = plateOf(id)!;
  const pulse = { phase, breath, batch, tetra: !!tetra };
  if (tetra || specimen) return pelt(material, id, plate, pulse);
  return pelt(material, id, plate, pulse, { dye: uniform(dye(g)), height: proportions(g).height, batch, seed: g.pattern.lines });
}

export function makeFish(genome: Genome) {
  const group = new Group();
  const { motion, phase, breath, beat } = fishMotion(genome.move);
  const skin = fishSkin(genome, uniform(phase), uniform(breath), false, uniform(motion));
  group.add(new Mesh(silhouette(genome), skin));
  return { group, genome, beat };
}
