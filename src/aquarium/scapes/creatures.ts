import { BufferAttribute, BufferGeometry, Group, Quaternion, Vector3, type PerspectiveCamera } from 'three/webgpu';
import { drawWaves, setWaves } from '../../motion/field';
import type { Tier } from '../../render/pacer';
import { cast, type Cast } from '../ignota/cast';
import { advance, drifter, living, resolve, type Drifter, type Living, type Way } from '../ignota/drift';
import { flesh } from '../ignota/flesh';
import { lightingOf } from '../ignota/realm';
import type { Bed } from '../nature/stone';

/** A rooted animal. Without `y` it stands on the highest rock at x, z. `up` turns it: hanging, or out of a wall. */
export interface Settler { seed: number; x: number; z: number; size: number; y?: number; turn?: number; sink?: number; glow?: number; up?: [number, number, number] }
/** seed, way, size, x, y, z, share of its own light */
export type Swimmer = [seed: number, way: Way, size: number, x: number, y: number, z: number, glow: number];

const pause = () => new Promise<void>((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); done(); }; port2.postMessage(0); });

export async function creatures(seed: number, height: Bed, settlers: Settler[], swimmers: Swimmer[]) {
  const light = lightingOf('thalassa'), solid = flesh(light, false), glassy = flesh(light, true);
  setWaves(drawWaves(seed, 4));
  const library = new Map<number, Cast>();
  for (const id of new Set([...settlers.map((s) => s.seed), ...swimmers.map((s) => s[0])])) {
    library.set(id, cast(id));
    await pause();
  }
  const group = new Group(), shade: BufferGeometry[] = [], y = new Vector3(0, 1, 0), up = new Vector3(), spin = new Quaternion(), q = new Vector3();
  const rooted: Living[] = settlers.map((s, i) => {
    const c = library.get(s.seed)!, a = living(c, s.size, 700 + i, c.clear > 0 ? glassy : solid, s.glow ?? 0.6);
    up.set(...(s.up ?? [0, 1, 0])).normalize();
    a.group.quaternion.setFromUnitVectors(y, up).multiply(spin.setFromAxisAngle(y, s.turn ?? 0));
    a.group.position.set(s.x, s.y ?? height(s.x, s.z), s.z).addScaledVector(up, (c.height / c.size) * s.size * 0.5 - (s.sink ?? 0.08));
    a.group.updateMatrixWorld(true);
    group.add(a.group);
    const from = c.levels[2].getAttribute('position'), p = new Float32Array(from.count * 3), g = new BufferGeometry();
    for (let k = 0; k < from.count; k++) q.fromBufferAttribute(from, k).applyMatrix4(a.mesh.matrixWorld).toArray(p, k * 3);
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setIndex(c.levels[2].index);
    shade.push(g);
    return a;
  });
  const drifters: Drifter[] = swimmers.map(([id, way, size, x, y, z, glow], i) => {
    const c = library.get(id)!, a = drifter(living(c, size, seed + i * 31, c.clear > 0 ? glassy : solid, glow), way, seed + i * 31, new Vector3(x, y, z));
    group.add(a.group);
    return a;
  });
  let time = 0;
  return {
    group, shade, drifters, rooted,
    update(dt: number, tier: Tier, camera: PerspectiveCamera, gap?: (x: number, y: number, z: number, r: number) => number) {
      time += dt;
      advance(drifters, dt, time, (x, y, _z, out) => out.set(0.05 * Math.sin(y * 1.1 + 0.4), 0.018 * Math.sin(x * 0.9), 0.03 * Math.cos(x * 0.8 + y)), gap);
      for (const a of rooted) { a.pose.time += dt; a.pose.wave = 1; }
      for (const a of drifters) a.pose.wave = a.way === 'bell' ? 0.6 : 1;
      resolve(rooted, camera, tier);
      resolve(drifters, camera, tier);
    },
  };
}
export type Creatures = Awaited<ReturnType<typeof creatures>>;
