import { BufferAttribute, BufferGeometry, Mesh, MeshPhysicalNodeMaterial, Vector3 } from 'three/webgpu';
import { abs, attribute, cameraViewMatrix, dot, float, fwidth, length, max, mix, normalView, normalWorldGeometry, output, positionView, positionViewDirection, positionWorld, pow, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { Hold } from '../creature/holdfast';
import { drift } from '../creature/material';
import { bend, crest, hollow, relief, slopeToView } from '../creature/micro';
import { skins } from '../creature/tissue';
import type { N } from '../tsl';
import { grip } from '../creature/grip';
import type { Creature } from '../creature/creature';
import { heightAt, shapePlace, type Shape, type ShapeOrder } from './reefShape';
import { paperNode } from './stage';
import { underwater } from './water';

/**
 * The rock an anchored animal holds on to (docs/library/sea-rock.md): one still mesh in the world, never
 * moved, drawn once and cheap to shade. Loaded with the first animal that needs it. Its form comes from
 * reefShape.ts, worked out in a worker; its stone is the stone the animals already stand on
 * (creature/tissue.ts), so the two are one. Behind the subject it fades into the water, and the lens melts
 * the rest.
 */
const own = {
  foot: uniform(new Vector3()), reach: uniform(1),
  /** 0 while it comes up out of the water, 1 once there. */
  here: uniform(0),
  sponge: uniform(new Vector3(0.42, 0.15, 0.04)), sand: uniform(new Vector3(0.36, 0.31, 0.24)),
};
/** Encrusting sponges: orange, sulphur, red, violet grey, cream. */
const SPONGES = [[0.44, 0.15, 0.035], [0.46, 0.31, 0.06], [0.3, 0.035, 0.03], [0.17, 0.12, 0.24], [0.42, 0.33, 0.2]];
/** Beds: shell sand, grey silt, coral sand, dark volcanic grit. */
const SANDS = [[0.4, 0.34, 0.26], [0.25, 0.235, 0.2], [0.46, 0.41, 0.34], [0.16, 0.145, 0.13]];

let material: MeshPhysicalNodeMaterial | null = null;
function rock(): MeshPhysicalNodeMaterial {
  const m = new MeshPhysicalNodeMaterial();
  const paint = attribute('paint', 'vec4') as N, bake = attribute('bake', 'vec4') as N;
  const p = (positionWorld as N).sub(own.foot).toVar() as N, n = normalWorldGeometry as N, px = length(fwidth(positionWorld as N)) as N;
  const silt = bake.z.clamp(0, 1) as N, sponge = bake.z.negate().clamp(0, 1) as N, tone = bake.w as N;
  const facing = abs(dot(normalView, positionViewDirection)) as N;
  const w0 = pow(abs(n), vec3(5)), w = w0.div(max(w0.x.add(w0.y).add(w0.z), 1e-4)).toVar() as N;
  // The same photographed skin as the stone under the animal, from three sides; finer where sediment lies.
  const size = mix(float(0.36), float(0.2), silt), q = p.div(size).toVar() as N, tap = (uv: N): N => skins.sample(uv).depth(7);
  const a = tap(q.zy) as N, b = tap(q.xz.add(vec2(0.37, 0.11))) as N, c = tap(q.xy.add(vec2(0.71, 0.53))) as N;
  const skin = a.mul(w.x).add(b.mul(w.y)).add(c.mul(w.z)).toVar() as N, deep = mix(float(1.9), float(0.9), max(silt, sponge.mul(0.7)));
  const h = skin.x.mul(2).sub(1).mul(deep).toVar() as N, d = (t: N): N => t.yz.mul(2).sub(1);
  const da = d(a) as N, db = d(b) as N, dc = d(c) as N;
  const slope = vec3(0, da.y, da.x).mul(w.x).add(vec3(db.x, 0, db.y).mul(w.y)).add(vec3(dc.x, dc.y, 0).mul(w.z));
  const fine = relief(p, px, float(1)) as N;
  m.normalNode = bend(slopeToView(slope).mul(deep).mul(0.8).add(slopeToView(fine.yzw).mul(mix(float(1.3), float(0.8), silt))));

  const slow = drift(p) as N, bite = (v: N, from: number): N => smoothstep(from, from + 0.3, v.add(h.mul(0.22)));
  let bed = mix(vec3(0.05, 0.042, 0.036), vec3(0.3, 0.255, 0.2), h.mul(0.42).add(slow.mul(0.3)).add(0.42).clamp(0, 1)) as N;
  bed = bed.mul(mix(vec3(1.15, 1.15, 1.15), vec3(0.42, 0.46, 0.52), tone)) as N;
  bed = mix(bed, vec3(0.27, 0.105, 0.045).mul(h.mul(0.4).add(0.8)), bite(paint.z, 0.3).mul(0.7)) as N;
  bed = mix(bed, vec3(0.46, 0.4, 0.31).mul(h.mul(0.35).add(0.8)), bite(paint.w, 0.35).mul(0.85)) as N;
  bed = mix(bed, mix(vec3(0.075, 0.08, 0.026), vec3(0.17, 0.16, 0.05), h.add(0.5).clamp(0, 1)), bite(paint.y, 0.35).mul(0.85)) as N;
  // Coralline plates: smooth, paler and thick at the growing margin, with a line of shade under it.
  const plate = smoothstep(0.32, 0.56, paint.x.add(h.mul(0.05))) as N, lip = plate.mul(float(1).sub(smoothstep(0.5, 0.92, paint.x))) as N;
  bed = bed.mul(float(1).sub(smoothstep(0.1, 0.34, paint.x).mul(float(1).sub(plate)).mul(0.35))) as N;
  bed = mix(bed, mix(vec3(0.2, 0.062, 0.1), vec3(0.46, 0.2, 0.27), h.mul(0.6).add(slow.mul(0.35)).add(0.4).clamp(0, 1)), plate.mul(0.9)) as N;
  bed = mix(bed, vec3(0.44, 0.27, 0.3), lip.mul(0.35)) as N;
  bed = mix(bed, own.sponge.mul(h.mul(0.35).add(slow.mul(0.25)).add(0.85)), sponge.mul(0.92)) as N;
  // Sediment: grains of every shade, some shell among them.
  // Two layers at sizes that never fall in step, or the tile would show as a grid.
  const s0 = vec2(p.x.mul(0.8).sub(p.z.mul(0.6)), p.x.mul(0.6).add(p.z.mul(0.8))), coarse = tap(s0.div(0.237)) as N, grain = tap(p.xz.div(0.091)).mul(0.5).add(coarse.mul(0.5)) as N, dust = own.sand.mul(slow.mul(0.18).add(h.mul(0.22)).add(0.82)).mul(grain.x.mul(0.9).add(0.55)) as N;
  bed = mix(bed, mix(dust, vec3(0.6, 0.55, 0.47), smoothstep(0.62, 0.78, grain.w.add(grain.x.mul(0.2))).mul(0.35)), silt.mul(0.95)) as N;
  bed = mix(bed, bed.mul(1.25).add(vec3(0.03, 0.028, 0.022)), crest(fine.x).mul(0.7)) as N;
  bed = bed.mul(float(1).sub(hollow(fine.x).mul(0.45))) as N;
  bed = bed.mul(smoothstep(0, 0.5, facing).mul(0.5).add(0.5)) as N;
  // The ground is quieter than the animal, and the further from it the quieter: less colour, less light.
  const out = smoothstep(0.35, 1.9, length(p).div(own.reach)) as N, grey = dot(bed, vec3(0.3, 0.59, 0.11)) as N;
  bed = mix(vec3(grey, grey, grey), bed, float(0.72).sub(out.mul(0.28))).mul(float(0.82).sub(out.mul(0.3))) as N;
  // Its own shadow, and the dark where things meet.
  bed = bed.mul(bake.y.mul(0.35).add(0.65)) as N;
  bed = bed.mul(bake.x.mul(0.62).add(0.38)) as N;
  bed = bed.toVar();
  m.colorNode = bed;
  m.roughnessNode = float(0.93);
  m.specularIntensityNode = underwater(float(0.35)).mul(0.12);
  m.aoNode = bake.x.mul(0.94).add(0.06);
  m.emissiveNode = bed.mul(vec3(0.7, 1.5, 2.3)).add(vec3(0.004, 0.016, 0.034)).mul(float(0.5).sub(n.y.mul(0.5)).pow(1.5)).mul(float(1.3).sub(facing.mul(0.6))).mul(bake.x)
    // And what the water sends into every shade: no rock under the sea is black, least of all in the pale one.
    .add(bed.mul(vec3(0.34, 0.72, 1)).mul(bake.x.mul(0.8).add(0.2)).mul(underwater(float(2)).mul(0.22)));

  // The water between: nothing near the subject, all there is where the rock ends.
  const behind = (cameraViewMatrix as N).mul(vec4(own.foot, 1)).z.sub((positionView as N).z).div(own.reach) as N, away = length(p).div(own.reach) as N;
  const haze = max(smoothstep(0.5, 3.6, behind).mul(0.95), smoothstep(4.2, 6.4, away)) as N;
  m.outputNode = (vec4 as N)(mix((output as N).rgb, paperNode(), max(haze, float(1).sub(own.here)) as N), 1);
  return m;
}

let worker: Worker | null | undefined, asked = 0;
const waiting = new Map<number, (shape: Shape) => void>();
/** The form, drawn on another thread; on this one only where a page may not open one. */
async function form(order: ShapeOrder): Promise<Shape> {
  if (worker === undefined) {
    try {
      worker = new Worker(new URL('./reefWorker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data: { id, shape } }) => { waiting.get(id)?.(shape); waiting.delete(id); };
    } catch { worker = null; }
  }
  if (!worker) return shapePlace(order);
  const id = ++asked;
  return new Promise((done) => { waiting.set(id, done); worker!.postMessage({ id, order }); });
}

export interface Rock { mesh: Mesh; feet: Mesh | null; spent: number; dispose(): void }

export async function pourRock(hold: Hold, creature: Creature, sides: number): Promise<Rock> {
  const shape = await form({ ...hold.order, sides }), geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(shape.position, 3));
  geometry.setAttribute('normal', new BufferAttribute(shape.normal, 3));
  geometry.setAttribute('paint', new BufferAttribute(shape.paint, 4));
  geometry.setAttribute('bake', new BufferAttribute(shape.bake, 4));
  geometry.setIndex(new BufferAttribute(shape.index, 1));
  const mesh = new Mesh(geometry, (material ??= rock()));
  mesh.name = 'seabed';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  // After the animal, which hides much of it.
  mesh.renderOrder = 0.5;
  const feet = await grip(hold, creature, (u, v) => heightAt(shape.height, shape.grid, u, v));
  return { mesh, feet, spent: shape.spent, dispose: () => { geometry.dispose(); feet?.geometry.dispose(); feet?.removeFromParent(); } };
}

/** The place takes its colours and its middle when it is put in the picture. */
export function wearPlace(hold: Hold, draw: (i: number) => number) {
  own.foot.value.copy(hold.at);
  own.reach.value = hold.reach;
  own.sponge.value.fromArray(SPONGES[Math.floor(draw(20) * SPONGES.length)]);
  own.sand.value.fromArray(SANDS[Math.floor(draw(21) * SANDS.length)]);
}
export const arrival = own.here;
