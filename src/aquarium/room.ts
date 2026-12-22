import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cameraPosition, normalLocal, normalize, positionWorld, select, smoothstep, vec2, vec3 } from 'three/tsl';
import type { N } from '../tsl';
import { lamp } from './light';
import { waterTint } from './backdrop';
import { realm } from './ignota/realm';

// The dark room around the tank, seen only by the light the tank gives away:
// lamp spill on the wall behind, the glow of the water on the stand below.
const p: N = positionWorld;
const dark = vec3(0.0062, 0.0064, 0.0068);
const table = -2.968,
  lip = 3.05;
export function room() {
  const tint: N = waterTint(realm ? vec3(0.1, 0.17, 0.42) : vec3(0.5, 0.45, 0.42));
  const spill = vec2(p.x.abs().sub(3.4).max(0).mul(0.42), p.y.sub(4.1).mul(0.5)).length().pow(1.7).negate().exp();
  const halo = vec2(p.x.abs().sub(5).max(0).mul(0.36), p.y.abs().sub(2).max(0).mul(0.5)).length().pow(1.6).negate().exp()
    .mul(smoothstep(table - 0.9, table, p.y)); // the stand shades the wall below it
  // Seen steeply the glow would float apart from the tank, so it needs a level view.
  const level = (normalize(p.sub(cameraPosition)) as N).z.abs().pow(4);
  const plaster = dark.add((lamp as N).mul((realm ? vec3(0.018, 0.024, 0.05) : vec3(0.085, 0.07, 0.061)).mul(spill).add(tint.mul(halo).mul(0.05))).mul(level));
  // Light leaving through the panes falls on the stand and dies within a hand's width.
  const out = vec2(p.x.abs().sub(6.1).max(0), p.z.abs().sub(2.6).max(0)).length();
  const top = dark.add((lamp as N).mul(tint).mul(out.mul(-1.9).exp().mul(0.2).add(out.mul(-0.5).exp().mul(0.07))));
  const down = p.y.negate().add(table);
  const bevel = smoothstep(0.012, 0.03, down).oneMinus().mul(0.09);
  const ends = smoothstep(5.2, 7.1, p.x.abs()).oneMinus().mul(0.8).add(0.2);
  // Two doors, told apart by the shadow between them.
  const seam = smoothstep(0.012, 0.05, p.x.abs()).mul(0.75).add(0.25).mul(smoothstep(0.2, 0.24, down.sub(0.12).abs().add(0.18)).mul(0.5).add(0.5));
  const front = dark.add((lamp as N).mul(tint).mul(ends).mul(down.mul(-0.4).exp().mul(0.13).mul(seam).add(bevel)));
  // One surface, one material. As three meshes, a face was at times drawn with
  // its neighbour's colour while the pipelines were still compiling.
  const material = new MeshBasicNodeMaterial();
  material.colorNode = select(p.z.lessThan(-5.6), plaster, select((normalLocal as N).y.greaterThan(0.5), top, front));
  const mesh = new Mesh(
    mergeGeometries([
      new PlaneGeometry(70, 40).translate(0, 0, -5.7),
      new PlaneGeometry(14.2, lip * 2).rotateX(-Math.PI / 2).translate(0, table, 0),
      new PlaneGeometry(14.2, 9).translate(0, table - 4.5, lip),
    ]),
    material
  );
  mesh.name = 'Room';
  return mesh;
}
