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
};
export const openTank = async (id: TankId) => (await tanks[id]()).scape;
