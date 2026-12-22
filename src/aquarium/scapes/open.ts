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
/** The builders come with the first tank that needs them. Nothing of this is in the first load. */
export async function openTank(id: TankId) {
  const [{ scape }, { Kit }] = await Promise.all([tanks[id](), import('./kit')]);
  return {
    scape,
    build() {
      const kit = new Kit(scape);
      scape.build(kit);
      return kit.finish();
    },
  };
}
