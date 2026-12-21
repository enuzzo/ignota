import { Frustum, Group, Matrix4, Sphere, type PerspectiveCamera } from 'three/webgpu';
import type { Fresh } from '../catalog';
import type { garden } from '../nature/garden';
import { unitAt } from '../../genome/hash';
import { batch, type Graft } from './batch';
import { caridina } from './caridina';
import { planorbella } from './planorbella';
import { grazingSites } from './substrate';
import { contacts } from './contact';
import { Grazer, type Kind } from './walk';

export const limits = { shrimp: 24, snails: 12 };
const defaults = { shrimp: 8, snails: 4 };

export function colony(layout: Fresh, nature: ReturnType<typeof garden>, query: URLSearchParams, seed: number, graft?: Graft) {
  const group = new Group();
  group.name = 'Freshwater grazers';
  const shade = contacts(limits.shrimp + limits.snails);
  group.add(shade.mesh);
  const attach = grazingSites(layout, nature.rock, nature.floor, seed);
  const population: Grazer[] = [];
  const visible: Grazer[] = [];
  function species(kind: Kind) {
    const shrimp = kind === 'shrimp',
      build = shrimp ? caridina : planorbella;
    const coarse = batch(build(false), limits[kind], shrimp, graft),
      fine = batch(build(true), limits[kind], shrimp, graft);
    group.add(coarse.mesh, fine.mesh);
    const animals: Grazer[] = [];
    function place(i: number) {
      const length =
        i === 0
          ? shrimp
            ? 0.253
            : 0.142
          : (shrimp ? 0.181 : 0.091) + unitAt(seed + (shrimp ? 912 : 1244), i) * (shrimp ? 0.072 : 0.046);
      const o = new Grazer(kind, i, length, attach(shrimp, i, length), seed);
      animals.push(o);
      population.push(o);
    }
    const count = Math.min(limits[kind], Math.max(0, Math.trunc(Number(query.get(kind) ?? defaults[kind]) || 0)));
    return { count, animals, coarse, fine, place };
  }
  const groups = { shrimp: species('shrimp'), snails: species('snails') };
  for (let i = 0; i < limits.shrimp; i++) {
    groups.shrimp.place(i);
    if (i < limits.snails) groups.snails.place(i);
  }
  function stock() {
    visible.length = 0;
    for (const animal of population) if (groups[animal.kind].count > animal.index) visible.push(animal);
  }
  stock();
  const frustum = new Frustum(),
    clip = new Matrix4(),
    volume = new Sphere();
  function advance(dt: number) {
    for (const o of visible) o.step(dt);
  }
  function draw(camera: PerspectiveCamera) {
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(clip, camera.coordinateSystem);
    const focal = 0.5 / Math.tan((camera.fov * Math.PI) / 360);
    shade.reset();
    for (const g of [groups.shrimp, groups.snails]) {
      g.coarse.reset();
      g.fine.reset();
      for (let i = 0; i < g.count; i++) {
        const o = g.animals[i];
        volume.center.copy(o.position);
        volume.radius = o.length * 1.21;
        if (!frustum.intersectsSphere(volume)) continue;
        const span = (o.length * focal) / Math.max(0.001, camera.position.distanceTo(o.position));
        const near = span > 0.073;
        const mesh = near ? g.fine : g.coarse;
        mesh.append(o, o.site.kind === 'glass' ? 0.89 : 1);
        if (span > 0.016) shade.add(o);
      }
      g.coarse.send();
      g.fine.send();
    }
    shade.send();
  }
  return {
    group,
    visible,
    advance,
    draw,
    count(kind: Kind) {
      return groups[kind].count;
    },
    change(kind: Kind, count: number) {
      groups[kind].count = Math.min(limits[kind], Math.max(0, Math.trunc(count)));
      stock();
    },
    get(kind: Kind, index = 0) {
      if (!groups[kind].count) return undefined;
      return groups[kind].animals[index < groups[kind].count && index >= 0 ? index : 0];
    },
  };
}
