import { Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';
import { cameraPosition, normalize, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import type { N } from '../tsl';
import { lamp } from './light';
import { waterTint } from './backdrop';

// The dark room around the tank, seen only by the light the tank gives away:
// lamp spill on the wall behind, the glow of the water on the stand below.
const p: N = positionWorld;
const dark = vec3(0.0032, 0.0036, 0.0042);
const table = -2.968,
  lip = 3.05;
export function room() {
  const group = new Group();
  group.name = 'Room';
  const sheet = (w: number, h: number, colour: N, name: string) => {
    const material = new MeshBasicNodeMaterial();
    material.colorNode = colour;
    const mesh = new Mesh(new PlaneGeometry(w, h), material);
    mesh.name = name;
    group.add(mesh);
    return mesh;
  };
  const tint: N = waterTint(vec3(0.5, 0.45, 0.42));
  const spill = vec2(p.x.abs().sub(3.4).max(0).mul(0.42), p.y.sub(4.1).mul(0.5)).length().pow(1.7).negate().exp();
  const halo = vec2(p.x.abs().sub(5).max(0).mul(0.36), p.y.abs().sub(2).max(0).mul(0.5)).length().pow(1.6).negate().exp()
    .mul(smoothstep(table - 0.9, table, p.y)); // the stand shades the wall below it
  // Seen steeply the glow would float apart from the tank, so it needs a level view.
  const level = (normalize(p.sub(cameraPosition)) as N).z.abs().pow(4);
  const plaster = dark.add((lamp as N).mul(vec3(0.05, 0.039, 0.033).mul(spill).add(tint.mul(halo).mul(0.021))).mul(level));
  sheet(70, 40, plaster, 'Wall').position.z = -5.7;
  // Light leaving through the panes falls on the stand and dies within a hand's width.
  const out = vec2(p.x.abs().sub(6.1).max(0), p.z.abs().sub(2.6).max(0)).length();
  const top = dark.add((lamp as N).mul(tint).mul(out.mul(-1.9).exp().mul(0.16).add(out.mul(-0.5).exp().mul(0.03))));
  const stand = sheet(14.2, lip * 2, top, 'Stand top');
  stand.rotation.x = -Math.PI / 2;
  stand.position.y = table;
  const down = p.y.negate().add(table);
  const bevel = smoothstep(0.012, 0.03, down).oneMinus().mul(0.09);
  const ends = smoothstep(5.2, 7.1, p.x.abs()).oneMinus().mul(0.8).add(0.2);
  const front = dark.add((lamp as N).mul(tint).mul(ends).mul(down.mul(-1.3).exp().mul(0.028).add(bevel)));
  const face = sheet(14.2, 9, front, 'Stand front');
  face.position.set(0, table - 4.5, lip);
  return group;
}
