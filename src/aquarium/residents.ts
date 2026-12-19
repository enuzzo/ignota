import type { Pilot } from './pilot';
import {
  Box3,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  normalLocal,
  normalWorld,
  positionLocal,
  positionViewDirection,
  normalView,
  sin,
  smoothstep,
  uniform,
  vec3,
} from 'three/tsl';
import { creatureKey, dressBody } from '../creature/coat';
import { elementGeometry } from '../creature/elements';
import type { Element } from '../creature/fit';
import { frillGeometry } from '../creature/frill';
import { buildPalette } from '../creature/palette';
import { bodyMesh } from '../creature/parts';
import { buildPlan } from '../creature/plans';
import { animateUmbra } from '../creature/umbra';
import { abyssal, type Genome } from '../genome/genome';
import { jet, jetTime } from '../motion/jet';
import type { N } from '../tsl';
import { illuminate, seconds } from './light';
import { makeFish } from './fish';
import { rockHeight } from './rocks';

const { sin: wave, cos, atan2 } = Math;
const sites = [-1.59, 3.93, -3.87, 0.71, 2.46, -4.62];

// The studio has one shared set of material uniforms for the subject under
// the lens. Here each inhabitant must keep its own palette and stroke.
function anatomy(g: Genome) {
  const key = creatureKey(g),
    plan = buildPlan(g, key);
  const squid = plan.family === 'umbra',
    veil = plan.family === 'veiled';
  const palette = buildPalette(g.palette, abyssal(g) || !!plan.abyss, veil);
  if (squid) {
    palette.skin.set('#36589e');
    palette.mark.set('#5278b0');
    palette.tip.set('#c0d8ef');
  }
  const body = bodyMesh(plan.body);
  const pose = squid ? animateUmbra(body, g) : undefined;
  const coat = dressBody(plan, g, key);
  const skin = uniform(palette.skin),
    tip = uniform(palette.tip),
    mark = uniform(palette.mark);
  const contraction = uniform(0),
    slip = uniform(0);
  const space = new Group(),
    group = new Group();
  const time = (seconds as N).mul(0.89 + g.move.rate).add(key % 31);
  const bend = (p: N): N => {
    if (squid) return p;
    if (veil) {
      const aft = float(0.61).sub(p.x.mul(0.55)).clamp(0, 1);
      const squeeze = aft.mul(contraction).mul(0.13);
      return p
        .mul(vec3(1, float(1).sub(squeeze), float(1).sub(squeeze)))
        .add(vec3(0, sin(time.sub(p.x)).mul(0.022), sin(time.mul(1.75).add(p.x)).mul(0.072)).mul(aft));
    }
    if (plan.mode === 'swim') {
      const tail = float(0.6).sub(p.x.mul(0.22)).clamp(0, 1);
      return p.add(
        vec3(
          0,
          0,
          sin(time.mul(4.6).add(p.x.mul(1.82)))
            .mul(tail)
            .mul(tail)
            .mul(0.38)
        )
      );
    }
    const pulse = sin(time.mul(2.6).add(p.y.mul(0.64))).mul(plan.mode === 'jet' ? 0.075 : 0.017);
    return p.mul(vec3(pulse.add(1), float(1).sub(pulse.mul(0.45)), pulse.add(1)));
  };
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  material.positionNode = bend(positionLocal);
  const along = attribute('along', 'vec2') as N;
  const stripe = sin(along.y.mul(7).add(along.x.mul(43)))
    .mul(0.32)
    .add(sin(along.x.mul(61).add(sin(along.y.mul(9)))));
  const facing = (normalView as N).dot(positionViewDirection).abs();
  const sheen = float(1).sub(facing).pow(2);
  const tissue = mix(skin, mark, smoothstep(-0.22, 0.75, stripe));
  const pearls = smoothstep(1.18, 1.3, stripe).mul(0.56);
  material.colorNode = illuminate(mix(tissue, tip, sheen.mul(0.57).add(pearls)), normalWorld);
  if (plan.clear) {
    material.transparent = true;
    material.opacityNode = float(1).sub(facing.mul(plan.clear * 0.48));
    material.forceSinglePass = true;
  }
  space.add(new Mesh(body, material));
  if (plan.frills.length) {
    const silk = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, opacity: 0.83 });
    silk.forceSinglePass = true;
    const fold = attribute('fold', 'vec4') as N,
      v = attribute('along', 'vec3') as N;
    const free = v.y.mul(v.y);
    const pleat = sin(fold.y.add(time).sub(v.y.mul(3))).mul(fold.x);
    const sweep: N = slip.mul(free);
    const freeEdge = sin(time.mul(2.4).sub(v.y.mul(6)).add(v.z.mul(2)))
      .mul(free)
      .mul(0.11);
    const sheet = (positionLocal as N).add((normalLocal as N).mul(pleat.add(freeEdge)));
    silk.positionNode = bend(sheet.mul(vec3(1, sweep.mul(-0.22).add(1), sweep.mul(-0.24).add(1))).sub(vec3(sweep.mul(0.25), 0, 0)));
    silk.colorNode = illuminate(mix(mark, tip, v.y.pow(3).mul(0.77).add(sin(fold.y).mul(0.11).add(0.13))), normalWorld);
    space.add(new Mesh(frillGeometry(plan.frills), silk));
  }
  // Keep the explicit organs. At aquarium scale a sparse sample of the
  // fine coat suffices. Each geometry is shared by its whole whorl.
  const parts = new Map<string, Element[]>();
  const threshold = 135 / Math.max(1, coat.elements.length);
  for (const e of coat.elements) {
    if (!e.structural && e.rank > threshold) continue;
    const kind = e.kind + e.variant + (e.look[0] === 4 ? 'eye' : '');
    if (!parts.has(kind)) parts.set(kind, []);
    parts.get(kind)!.push(e);
  }
  const axis = new Vector3(),
    up = new Vector3(0, 1, 0),
    rot = new Quaternion(),
    scale = new Vector3();
  const matrix = new Matrix4(),
    shade = new Color(),
    root = new Vector3();
  for (const items of parts.values()) {
    const first = items[0],
      eye = first.look[0] === 4;
    const geometry = elementGeometry(first.kind, first.variant, 'light');
    const finish = new MeshBasicNodeMaterial();
    const form = attribute('form', 'vec4') as N;
    const sway: N = eye
      ? float(0)
      : sin(time.add((positionLocal as N).x).sub(form.w.mul(2)))
          .mul(0.042)
          .mul(form.w);
    finish.positionNode = bend((positionLocal as N).add(vec3(sway, 0, sway.mul(0.36))));
    const base = eye
      ? mix(
          vec3(0.001, 0.003, 0.01),
          vec3(0.39, 0.77, 0.88),
          smoothstep(0.53, 0.62, facing).mul(float(1).sub(smoothstep(0.77, 0.86, facing)))
        )
      : mix(vec3(0.6), vec3(1.25), form.w).mul(form.x);
    const glint = eye
      ? (normalView as N)
          .dot(vec3(-0.33, 0.45, 0.829))
          .max(0)
          .pow(47)
          .mul(2)
      : 0;
    finish.colorNode = illuminate(base, normalWorld).add(glint);
    const mesh = new InstancedMesh(geometry, finish, items.length);
    items.forEach((e, i) => {
      rot.setFromUnitVectors(up, axis.fromArray(e.axis).normalize());
      scale.set(e.radius, e.length, e.radius);
      mesh.setMatrixAt(i, matrix.compose(root.fromArray(e.root), rot, scale));
      if (!eye) mesh.setColorAt(i, shade.copy(palette.skin).lerp(palette.tip, 0.32 + 0.57 * e.rand));
    });
    space.add(mesh);
  }
  if (squid) space.rotation.set(0.96, 0, -Math.atan2(0.89, -0.456), 'XYZ');
  const box = new Box3().setFromObject(space);
  const size = box.getSize(new Vector3());
  const unit = 1 / Math.max(size.x, size.y, size.z, 0.01);
  space.scale.setScalar(unit);
  box.getCenter(space.position).multiplyScalar(-unit);
  group.add(space);
  return {
    group,
    rooted: plan.mode === 'rooted',
    jet: squid || veil,
    squid,
    beat(time: number, squeeze: number, coast: number, turn: number) {
      contraction.value = squeeze;
      slip.value = coast;
      pose?.(time, turn);
    },
  };
}

export function inhabitant(genome: Genome, slot: number, terrain = rockHeight) {
  const fish = genome.plan.pisces ? makeFish(genome) : null;
  const animal = fish ? null : anatomy(genome);
  const group = fish?.group ?? animal!.group;
  const root = animal?.rooted;
  const size = root ? 0.73 : animal?.jet ? 1.26 : 0.88;
  group.scale.setScalar(size);
  group.rotation.order = 'YZX';
  const start = sites[slot % sites.length];
  if (root) group.position.set(start, terrain(start, 1.76) + size * 0.39, 1.76);
  let phase = slot * 2.4 + 0.53,
    yaw = 0;
  const offset = slot * 3.7;
  const returnPoint = new Vector3();
  let returning=false;
  function update(dt: number, pilot?:Pilot) {
    if(fish && pilot?.controls(group)) {
      yaw=pilot.yaw;
      fish.beat(dt,Math.min(1,.12+pilot.speed),-pilot.rate*.3,pilot.speed/size);
      returning=true;
      return;
    }
    const age = seconds.value + offset;
    const stroke = jet(jetTime(age, genome.move));

    if (root) {
      animal?.beat(age, 0, 0, 0);
      group.rotation.y = 0.23 + wave(age * 0.54) * 0.09;
      return;
    }
    const fast = animal?.jet || fish;
    const range = fast ? 3.9 : 1.05;
    const speed = animal?.jet ? 0.19 + 0.92 * stroke.coast : fish ? 0.54 + 0.25 * wave(age) : 0.115;
    phase += (dt * speed) / range;
    const front = terrain !== rockHeight || slot % 2 === 1;
    const x = (fast ? start * 0.17 : start * 0.9) + range * wave(phase);
    const z = (front ? 1.78 : 0.4) + (front ? 0.32 : 1.25) * cos(phase);
    const y = (front ? 0.09 : 1.55) + 0.19 * wave(phase * 3 + slot) + 0.117 * wave(age * 0.96);
    if(returning) {
      const length=group.position.distanceTo(returnPoint.set(x,y,z));
      group.position.lerp(returnPoint,Math.min(1,dt*1.26/Math.max(.02,length)));
      returning=length>.044;
    } else group.position.set(x, y, z);
    const target = atan2((front ? 0.32 : 1.25) * wave(phase), range * cos(phase));
    const turn = atan2(wave(target - yaw), cos(target - yaw));
    yaw += turn * (dt ? 1 - Math.exp(-dt * 7) : 1);
    group.rotation.set(0.12 * wave(age * 0.8), yaw, 0.093 * wave(age * 0.96) + stroke.drive * 0.086);
    animal?.beat(age, stroke.squeeze, stroke.coast, dt ? 7 * turn : 0);
    fish?.beat(dt, speed, -turn, speed / size);
  }
  update(0);
  return { group, genome, update };
}
