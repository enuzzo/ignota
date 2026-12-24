import { DoubleSide, Mesh, MeshStandardNodeMaterial, Vector3, type BufferAttribute, type InterleavedBufferAttribute, type NodeMaterial } from 'three/webgpu';
import { attribute, float, positionGeometry, select, uniform } from 'three/tsl';
import type { Creature } from '../creature/creature';
import { hoops } from '../creature/plans/ammonite';
import { planKey } from '../creature/plans';
import { creatureKey } from '../creature/coat';
import type { Genome } from '../genome/genome';
import { camera } from '../render/stage';
import type { N } from '../tsl';

/**
 * How a shell comes to be, for the story page: the engine's own mesh, uncovered in the order in
 * which it grew. The page draws the line and the rings over it from `cage`; the clay and then the
 * skin follow along the coil here. Only loaded by the cut-out (render/cutout.ts).
 */
const clayed = uniform(9), skinned = uniform(9), oldest = uniform(1), reach = uniform(1), mouth = uniform(new Vector3());
const grow = attribute('grow', 'float') as N, mineral = attribute('tissue', 'vec4') as N;
/** 0 at the first chamber, 1 at the mouth, then the soft animal, out to 2 at its furthest tip. */
const born = select(mineral.y.greaterThan(0.5), float(1).sub(grow.sub(0.2).div(oldest)), positionGeometry.distance(mouth).div(reach).add(1)) as N;

const clay = new MeshStandardNodeMaterial({ roughness: 0.86, side: DoubleSide });
clay.maskNode = born.lessThan(clayed).and(born.greaterThanEqual(skinned)) as never;

type Attribute = BufferAttribute | InterleavedBufferAttribute;
interface Ring { born: number; at: number[] }
let whose: Creature | null = null, skin: Mesh | null = null, cast: Mesh | null = null, rows: Ring[] = [];

function read(creature: Creature) {
  if (whose === creature) return;
  whose = creature;
  skin = null;
  rows = [];
  cast?.removeFromParent();
  cast = null;
  const meshes: Mesh[] = [];
  creature.group.traverse((o) => { if ((o as Mesh).isMesh && (o as Mesh).geometry.attributes.grow) meshes.push(o as Mesh); });
  if (!meshes.length) return;
  skin = meshes[0];
  const { position, along, tissue, grow: age, part } = skin.geometry.attributes as Record<string, Attribute>;
  let last = 0.2, first = 9, far = 0;
  for (let i = 0; i < age.count; i++) if (tissue.getY(i) > 0.5) { last = Math.max(last, age.getX(i)); first = Math.min(first, age.getX(i)); }
  oldest.value = last - 0.2;
  const lip = new Vector3(), p = new Vector3();
  let n = 0;
  for (let i = 0; i < age.count; i++) if (tissue.getY(i) > 0.5 && age.getX(i) < first + 0.02) { lip.add(p.fromBufferAttribute(position, i)); n++; }
  mouth.value.copy(lip.divideScalar(n || 1));
  for (let i = 0; i < age.count; i++) if (tissue.getY(i) <= 0.5) far = Math.max(far, p.fromBufferAttribute(position, i).distanceTo(mouth.value));
  reach.value = far || 1;
  // A row of the mesh goes once round the shell: it ends where the angle is back at zero.
  for (let i = 0, whorl = part.getX(0); i < age.count;) {
    let j = i + 1;
    while (j < age.count && along.getY(j) > along.getY(j - 1)) j++;
    if (part.getX(i) !== whorl || tissue.getY(i) <= 0.5) break;
    rows.push({ born: 1 - (age.getX(i) - 0.2) / oldest.value, at: [i, j - i] });
    i = j;
  }
  // The skin that goes back into the mouth is not a new ring.
  const back = rows.findIndex((r, i) => i > 2 && r.born < rows[i - 1].born - 1e-6);
  rows = rows.slice(Math.max(back, 0)).reverse();
  const m = skin.material as NodeMaterial & { maskNode: unknown };
  if (!m.maskNode) { m.maskNode = born.lessThan(skinned); m.needsUpdate = true; }
}

/** Uncovers the animal: how far the clay has come and how far the skin, 0 to 2. Above 2 it is whole. */
export function uncover(creature: Creature, clayTo: number, skinTo: number, ink: string) {
  read(creature);
  clayed.value = clayTo;
  skinned.value = skinTo;
  const whole = skinTo >= 2;
  if (!skin) return;
  if (!whole && !cast) {
    clay.positionNode = (skin.material as NodeMaterial).positionNode;
    cast = new Mesh(skin.geometry, clay);
    cast.frustumCulled = false;
    cast.castShadow = cast.receiveShadow = true;
    skin.parent!.add(cast);
  }
  clay.color.set(ink);
  if (cast) cast.visible = !whole;
  // Eyes and what else is not part of the one mesh come with the last of the skin.
  skin.parent!.children.forEach((o) => { if (o !== skin && o !== cast) o.visible = whole; });
}

const p = new Vector3(), n = new Vector3(), eye = new Vector3();
/**
 * The rings of the shell as the lens sees them now, oldest first, in CSS pixels of the frame:
 * where each stands in the growth, its middle, and its points as x, y and whether they face the lens.
 */
export function cage(creature: Creature, step = 7) {
  read(creature);
  if (!skin) return [];
  skin.updateWorldMatrix(true, false);
  camera.updateMatrixWorld();
  const { position, normal } = skin.geometry.attributes as Record<string, Attribute>, W = innerWidth, H = innerHeight;
  eye.setFromMatrixPosition(camera.matrixWorld);
  return rows.filter((_r, i) => i % step === 0 || i === rows.length - 1).map(({ born: age, at: [from, count] }) => {
    const points: number[] = [], middle = new Vector3();
    for (let i = from; i < from + count; i += 2) {
      p.fromBufferAttribute(position, i).applyMatrix4(skin!.matrixWorld);
      if (i < from + count - 1) middle.add(p);
      n.fromBufferAttribute(normal, i).transformDirection(skin!.matrixWorld);
      const facing = n.dot(eye.clone().sub(p)) > 0 ? 1 : 0;
      p.project(camera);
      points.push((p.x + 1) / 2 * W, (1 - p.y) / 2 * H, facing);
    }
    middle.divideScalar(Math.ceil((count - 1) / 2)).project(camera);
    return { born: age, x: (middle.x + 1) / 2 * W, y: (1 - middle.y) / 2 * H, points };
  });
}

/** The rings alone of a shell not built yet, where the one on show stands: they can follow a hand on a dial. */
export function wire(creature: Creature, genome: Genome, count: number) {
  read(creature);
  if (!skin) return [];
  skin.updateWorldMatrix(true, false);
  camera.updateMatrixWorld();
  eye.setFromMatrixPosition(camera.matrixWorld);
  const ring = hoops(genome, planKey(creatureKey(genome))), W = innerWidth, H = innerHeight, to = skin.matrixWorld;
  return Array.from({ length: count + 1 }, (_v, i) => {
    const points: number[] = [], x = 1 - i / count;
    const middle = ring(x, 20, (at, out) => {
      p.copy(at).applyMatrix4(to);
      const facing = n.copy(out).transformDirection(to).dot(eye.clone().sub(p)) > 0 ? 1 : 0;
      p.project(camera);
      points.push((p.x + 1) / 2 * W, (1 - p.y) / 2 * H, facing);
    }).clone().applyMatrix4(to).project(camera);
    return { born: 1 - x, x: (middle.x + 1) / 2 * W, y: (1 - middle.y) / 2 * H, points };
  });
}
