import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  Vector3,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  cameraFar,
  cameraNear,
  cameraPosition,
  cameraProjectionMatrix,
  cameraProjectionMatrixInverse,
  cameraViewMatrix,
  cameraWorldMatrix,
  float,
  Fn,
  mix,
  normalWorld,
  positionGeometry,
  positionView,
  positionWorld,
  reflect,
  select,
  smoothstep,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
  viewZToPerspectiveDepth,
} from 'three/tsl';
import { camera } from '../render/stage';
import type { N } from '../tsl';
import type { Layout } from './catalog';
import { glow } from './backdrop';
import { irradiance } from './irradiance';
import { lamp } from './light';
import { grain } from './nature/daylight';

// A quiet room, lit by what stands in it: the lamp over the water, the panes, a window out of
// the picture. It is not built but traced: one ray a pixel finds the wall, the floor or the
// cabinet, wherever the lens stands, and only where the tank leaves the picture free.

/** Decimetres, on the origin of the tank. */
const table = -2.968, ground = -10.4, wall = -6.3;
const half = 7.1, lip = 3.05, back = -3.5, toe = 0.42;

/** Share of noon, evening and night in the window. */
const hours = uniform(new Vector3(1, 0, 0));
const turn = new Vector3();
/** Called every frame with the light that is on, and how much of the way to it this frame goes. */
export function dayOf(light: number, share: number) {
  hours.value.lerp(turn.set(Number(light === 0), Number(light === 1), Number(light === 2)), share);
}
const byHour = (day: number[], eve: number[], night: number[]): N => {
  const h = hours as N;
  return (vec3 as N)(...day).mul(h.x).add((vec3 as N)(...eve).mul(h.y)).add((vec3 as N)(...night).mul(h.z));
};
const bell = (x: N): N => x.mul(x).negate().exp();
/** How far a point of a plane lies outside a rectangle. */
const outside = (x: N, y: N, w: number, h: number): N => vec2(x.abs().sub(w).max(0), y.abs().sub(h).max(0)).length();

/** Folds a line onto a stretch of it, so a pattern of light has no edge. */
const fold = (x: N, reach: number): N => x.div(4 * reach).fract().mul(4 * reach).sub(2 * reach).abs().sub(reach);

function shade(eye: N, ray: N, layout: Layout): N {
  const tank: N = glow(layout).mul(lamp).toVar();
  const d: N = ray.normalize().toVar();
  // The cabinet is a box that stands on a shadow.
  const low = vec3(-half, ground + toe, back), high = vec3(half, table, lip);
  const safe = d.add(d.sign().mul(1e-6)).add(1e-7);
  const a = low.sub(eye).div(safe), b = high.sub(eye).div(safe);
  const near = a.min(b), far = a.max(b);
  const enter = near.x.max(near.y).max(near.z).toVar(), leave = far.x.min(far.y).min(far.z).toVar();
  const box = enter.greaterThan(0).and(leave.greaterThan(enter)).toVar();
  const down = d.y.lessThan(-1e-4).and(eye.y.greaterThan(ground));
  const toFloor = select(down, float(ground).sub(eye.y).div(d.y.min(-1e-4)), 1e4).toVar();
  const behind = d.z.lessThan(-1e-4).and(eye.z.greaterThan(wall));
  const toWall = select(behind, float(wall).sub(eye.z).div(d.z.min(-1e-4)), 1e4).toVar();
  const onFloor = toFloor.lessThan(toWall).toVar();
  const t = select(box, enter, toFloor.min(toWall)).toVar();
  const p: N = eye.add(d.mul(t.min(400))).toVar();
  const onTop = box.and(enter.sub(near.y).abs().lessThan(1e-4)).toVar();
  const onEnd = box.and(onTop.not()).and(near.x.greaterThan(near.z)).toVar();

  // One look at the focused light and one at the mineral grain, shared by every surface. Off the
  // water it climbs the wall, through the panes it lies on the floor and round the foot of the tank.
  const at = select(onTop, p.xz.mul(0.86), select(onFloor.and(box.not()), p.xz.mul(vec2(0.42, 0.38)), vec2(p.x.mul(0.62).add(p.y.mul(0.22)), p.y.mul(0.8).sub(p.x.mul(0.1))))).toVar();
  const ripple = vec3(fold(at.x, 6.1), select(onTop, -1.4, -2.2), fold(at.y, 2.7));
  // Two bars and a long way blur the pattern: sharp beside the pane, broad and faint on the wall.
  const blur = select(onTop, 0.03, select(onFloor, 0.17, 0.2));
  const tap = (x: number, z: number): N => irradiance(ripple.add(vec3(blur.mul(x), 0, blur.mul(z))));
  const caustic = tap(1, 0.35).add(tap(-0.35, 1)).add(tap(-1, -0.35)).add(tap(0.35, -1)).mul(0.25).sub(0.94).max(-0.6).toVar();
  const texture = grain(select(box, select(onTop, p.xz.mul(vec2(0.05, 0.4)), vec2(p.x.add(p.z).mul(0.42), p.y.mul(0.035))), select(onFloor, p.xz.mul(0.031), p.xy.mul(vec2(0.021, 0.016))))).toVar();

  // Wall. The bars shine down, so it is lit below them and only the ripples reach above.
  const drop = p.y.sub(5.1).negate();
  const beam = drop.mul(0.9).exp().add(1).log().div(0.9);
  const reach = p.x.abs().sub(3.2).max(0).mul(0.2).pow2().negate().exp();
  const spill = beam.mul(5.6).div(beam.pow2().add(32).pow(1.5)).mul(26).mul(reach);
  const halo = outside(p.x, p.y, 5.2, 1.9).mul(0.36).pow2().add(1).pow(-1.6);
  const glints = caustic.add(0.12).max(0).mul(smoothstep(2.4, 4.4, p.y)).mul(p.y.sub(4.4).mul(0.24).pow2().negate().exp()).mul(bell(p.x.mul(0.14)));
  // A window at the left, out of focus on the plaster: two lights and a bar between them.
  const hour: N = byHour([1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const wx = p.x.add(10.6).add(p.y.sub(3).mul(hour.x.mul(0.42).add(hour.y.mul(0.1)).sub(hour.z.mul(0.3)))),
    wy = p.y.sub(hour.x.mul(1.2).add(hour.y.mul(0.2)).add(hour.z.mul(2.6)));
  const frame = smoothstep(3.1, 2.1, wx.abs()).mul(smoothstep(4.6, 3.3, wy.abs())).mul(smoothstep(0.02, 0.5, wx.abs()).mul(0.65).add(0.35)).mul(smoothstep(0.02, 0.5, wy.sub(0.9).abs()).mul(0.45).add(0.55));
  const sun = byHour([0.05, 0.058, 0.066], [0.15, 0.068, 0.022], [0.011, 0.021, 0.04]).mul(frame);
  const sky = byHour([0.03, 0.034, 0.038], [0.03, 0.018, 0.011], [0.0035, 0.006, 0.011]);
  const wash = p.x.add(14).max(0).mul(-0.055).exp().mul(0.7).add(0.38).mul(smoothstep(ground - 4, 6, p.y).mul(0.6).add(0.4));
  const skirting = smoothstep(ground, ground + 2.4, p.y).mul(0.8).add(0.2);
  const plaster = vec3(0.86, 0.85, 0.82).mul(texture.r.sub(0.5).mul(0.16).add(1));
  const onPlaster = plaster.mul(
    (lamp as N).mul(spill.mul(0.075).add(glints.mul(0.05)).max(0)).add(tank.mul(halo.mul(0.115))).add(sun).add(sky.mul(wash))
  ).mul(skirting);

  // Floor. The cabinet hides the panes from its own foot; further out they light it.
  const away = outside(p.x, p.z.add(0.2), half, 3.3);
  const seen = away.pow2().div(away.pow2().add(7)).mul(away.mul(0.125).pow2().add(1).pow(-1.7));
  const contact = away.mul(0.8).negate().exp().mul(0.85).oneMinus();
  const cone = away.div(3.4);
  const pattern = caustic.mul(cone.mul(cone.oneMinus().exp()).min(1)).mul(0.34).add(1).max(0.4);
  const bounce = reflect(d, vec3(0, 1, 0)).toVar();
  const mirror = (from: N): N => {
    const s = from.dot(bounce).negate().max(0);
    const k = from.add(bounce.mul(s)).div(vec3(7.2, 3.3, 3.6)).length();
    return smoothstep(1.25, 0.5, k);
  };
  const graze = d.y.abs().oneMinus().pow(4);
  const oak = vec3(0.62, 0.57, 0.52).mul(texture.r.sub(0.5).mul(0.7).add(1));
  const onOak = oak.mul(
    tank.mul(seen.mul(pattern).mul(0.3)).add((lamp as N).mul(seen.mul(pattern).mul(0.09))).add(sky.mul(p.x.add(12).max(0).mul(-0.05).exp().mul(0.8).add(0.35)))
  ).add(tank.mul(mirror(p)).mul(graze.mul(0.2).add(0.012)).mul(texture.g.mul(0.8).add(0.6))).mul(contact).mul(outside(p.x, p.z, 8, 5).mul(-0.045).exp()).mul(smoothstep(ground, ground + 2.5, eye.y));

  // Cabinet: dark lacquer. Its top takes the light beside the panes, its doors a sheen of the floor.
  const foot = outside(p.x, p.z, 6.16, 2.66);
  const press = foot.mul(16).negate().exp().mul(0.8).oneMinus();
  const beside = foot.mul(-1.5).exp().mul(0.16).add(foot.mul(-0.4).exp().mul(0.05));
  const lacquer = vec3(1.6, 1.42, 1.32).mul(texture.r.sub(0.5).mul(0.36).add(1));
  const onLid = lacquer.mul(tank.add((lamp as N).mul(0.16)).mul(beside).mul(caustic.mul(0.7).add(1).max(0.35)).mul(press).add(sky.mul(0.55)))
    .add(tank.mul(d.y.abs().oneMinus().pow(5)).mul(foot.mul(-0.9).exp()).mul(0.1).mul(press));
  const drop2 = p.y.negate().add(table);
  const tall = table - ground - toe;
  const across = select(onEnd, p.z.sub((lip + back) / 2).div((lip - back) / 2), p.x.div(half)).abs();
  const lit = mix(0.35, 1, bell(across.mul(0.8))).mul(select(onEnd, 0.7, 1));
  const gap = select(onEnd, float(1), smoothstep(0.012, 0.03, p.x.abs()).mul(0.85).add(0.15).mul(smoothstep(0.018, 0.04, drop2.sub(0.2).abs()).mul(0.75).add(0.25)));
  const arris = smoothstep(0.004, 0.014, drop2).mul(smoothstep(0.05, 0.02, drop2)).mul(0.11);
  const returned = drop2.sub(tall).mul(0.34).exp().mul(0.06).add(0.014).add(drop2.mul(-1.5).exp().mul(0.02));
  const doors = lacquer.mul(tank.add((lamp as N).mul(0.12)).mul(returned).mul(lit).mul(gap).add(sky.mul(select(onEnd, 0.45, 0.3))))
    .add(tank.mul(0.6).add((lamp as N).mul(0.12)).mul(arris).mul(lit));
  const furniture = select(onTop, onLid, doors);

  const found = select(box, furniture, select(onFloor, onOak, onPlaster));
  // The rest of the room, across from the tank: no more than a paler air at the height of the eyes.
  const beyond = sky.mul(d.y.mul(3).pow2().negate().exp().mul(0.5).add(0.26)).mul(d.x.mul(-0.4).add(0.9));
  // The print cools the darks towards green. A room in the dark is not green.
  const met = select(box.or(toFloor.min(toWall).lessThan(9e3)), t.sub(30).max(0).mul(-0.024).exp(), 0);
  // Seen from its own side the wall dissolves before the lens passes through it.
  const there = met.mul(select(box.or(onFloor), 1, smoothstep(wall, wall + 5, eye.z)));
  // A lens inside the cabinet is in the dark.
  const inside = enter.lessThanEqual(0).and(leave.greaterThan(0));
  return select(inside, vec3(0), mix(beyond, found, there)).add(0.0034).mul(vec3(1.19, 0.97, 1));
}

function trace(layout: Layout) {
  const plate = new BufferGeometry();
  plate.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const at: N = positionGeometry;
  const material = new MeshBasicNodeMaterial({ depthWrite: false });
  // On the far plane: the tank hides it, and the depth of field takes it for a backdrop.
  material.vertexNode = vec4(at.xy, 1, 1);
  const lens: N = (cameraProjectionMatrixInverse as N).mul(vec4(at.xy, 0.5, 1));
  const ray: N = varying((cameraWorldMatrix as N).mul(vec4(lens.xyz.div(lens.w), 0)).xyz);
  material.colorNode = Fn(() => shade(cameraPosition, ray, layout))();
  const mesh = new Mesh(plate, material);
  mesh.name = 'Room';
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return mesh;
}

/** From under the table top the cabinet stands before the tank, and nothing else changes. */
function screen(layout: Layout) {
  const box = new BoxGeometry(2 * half, table - ground - toe, lip - back).translate(0, (table + ground + toe) / 2, (lip + back) / 2);
  const material = new MeshBasicNodeMaterial();
  const clip: N = (cameraProjectionMatrix as N).mul(cameraViewMatrix).mul(vec4(positionWorld, 1));
  // Just past the near plane, on either backend's scale: no plane clips it, and it covers what stands on it.
  const first: N = (cameraProjectionMatrix as N).mul(vec4(0, 0, (cameraNear as N).mul(-1.02), 1));
  const below = (cameraPosition as N).y.lessThan(table);
  // The lens must know how far it really is, or its doors melt as if they touched the glass.
  material.depthNode = viewZToPerspectiveDepth((positionView as N).z.min((cameraNear as N).mul(-1.02)), cameraNear, cameraFar);
  material.vertexNode = select(below, vec4(clip.xy, clip.w.mul(first.z.div(first.w)), clip.w), vec4(2, 2, 2, 1));
  material.colorNode = Fn(() => shade(cameraPosition, (positionWorld as N).sub(cameraPosition), layout))();
  const mesh = new Mesh(box, material);
  mesh.name = 'Cabinet';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

/** Two bars of light in a thin frame, on wires. It steps aside for a lens that looks down into the water. */
function pendant() {
  const parts: BufferGeometry[] = [];
  const add = (w: number, h: number, d: number, x: number, y: number, z: number) => parts.push(new BoxGeometry(w, h, d).translate(x, y, z));
  for (const x of [-3.1, 3.1]) {
    add(0.16, 0.04, 1.4, x, 4.51, 0);
    for (const z of [-0.6, 0.6]) add(0.022, 14, 0.022, x, 11.5, z);
  }
  for (const z of [-0.66, 0.66]) add(8.9, 0.085, 0.25, 0, 4.45, z);
  const p: N = positionWorld, n: N = normalWorld, ray: N = p.sub(cameraPosition).normalize();
  const emit = smoothstep(-0.9, -0.99, n.y).mul(smoothstep(0.105, 0.085, p.z.abs().sub(0.66).abs())).mul(smoothstep(4.4, 4.34, p.x.abs())).mul(smoothstep(4.48, 4.46, p.y));
  const rim = n.dot(ray).abs().oneMinus().pow(4).mul(0.05).add(n.y.max(0).mul(0.012));
  // Light that the water sends back finds the lower edge of the bars.
  const under = smoothstep(4.5, 4.41, p.y).mul(0.11).add(smoothstep(4.43, 4.41, p.y).mul(0.7));
  // Leaves no depth: faded out, it must not cut its shape into the water.
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.colorNode = (lamp as N).mul(emit.mul(5).add(rim).add(under)).add(0.006).mul(smoothstep(16, 6, p.y));
  material.opacityNode = smoothstep(5.6, 3.9, (cameraPosition as N).y);
  const mesh = new Mesh(mergeGeometries(parts), material);
  mesh.name = 'Lamp';
  mesh.renderOrder = 5;
  return mesh;
}

export function room(layout: Layout = 'sanzon') {
  const group = new Group();
  group.add(trace(layout), screen(layout), pendant());
  // Mirrors keep to the water: only the lens of the picture sees the room.
  group.traverse((o) => o.layers.set(4));
  camera.layers.enable(4);
  return group;
}
