import type { Scape } from './kit';
import type { TankId } from './list';

/** Each tank is a file of its own, fetched when somebody opens it. */
const tanks: Record<TankId, () => Promise<{ scape: Scape }>> = {
  keikoku: () => import('./tanks/keikoku'),
  mori: () => import('./tanks/mori'),
  nebari: () => import('./tanks/nebari'),
  yamanami: () => import('./tanks/yamanami'),
  nagare: () => import('./tanks/nagare'),
  momiji: () => import('./tanks/momiji'),
  kohaku: () => import('./tanks/kohaku'),
  izumi: () => import('./tanks/izumi'),
  praeceps: () => import('./tanks/praeceps'),
  spelunca: () => import('./tanks/spelunca'),
  gorgonia: () => import('./tanks/gorgonia'),
  leuke: () => import('./tanks/leuke'),
  antheia: () => import('./tanks/antheia'),
  amalthea: () => import('./tanks/amalthea'),
  urania: () => import('./tanks/urania'),
  arachne: () => import('./tanks/arachne'),
  euterpe: () => import('./tanks/euterpe'),
  hestia: () => import('./tanks/hestia'),
  hyale: () => import('./tanks/hyale'),
  themis: () => import('./tanks/themis'),
  gorgo: () => import('./tanks/gorgo'),
  nemus: () => import('./tanks/nemus'),
  conca: () => import('./tanks/conca'),
  copia: () => import('./tanks/copia'),
  turres: () => import('./tanks/turres'),
  aurea: () => import('./tanks/aurea'),
  tapete: () => import('./tanks/tapete'),
};
/** The builders come with the first tank that needs them. Nothing of this is in the first load. */
export async function openTank(id: TankId) {
  const [{ scape }, { Kit }] = await Promise.all([tanks[id](), import('./kit')]);
  return {
    scape,
    /** Ground, stone and plants. `finish` closes it, once whoever lives on the stone has settled. */
    build() {
      const kit = new Kit(scape);
      scape.build(kit);
      return kit;
    },
  };
}
