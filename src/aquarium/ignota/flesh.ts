import { Color, DoubleSide, FrontSide, MeshBasicNodeMaterial, Vector3, Vector4, type Object3D } from 'three/webgpu';
import { Fn, If, attribute, cameraPosition, float, max, mix, modelWorldMatrix, normalize, positionGeometry, positionWorld, select, sin, smoothstep, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { DEN } from '../../motion/den';
import { organ } from '../../motion/organ';
import { TANK_TUBE, WAYS, bodyPoint, sway } from '../../motion/sway';
import { WING, wingPoint } from '../../motion/wings';
import type { N } from '../../tsl';
import { lamp } from '../light';
import { grain } from '../nature/daylight';

/**
 * The tissue of the impossible animals under tank light. The studio poses one specimen with
 * one set of uniforms (motion/sway.ts). Here every animal carries its own values, and the
 * renderer reads them again before it draws each one, so the approved law of the bell and of
 * the soft bodies is the same code in both places.
 */
export class Pose {
  time = 0;
  fieldAmp = 0;
  /** How far it has drawn in, how it does that (motion/sway.ts, `fold`), and where it was touched (its own space). */
  retract = 0;
  fold = 0;
  /** The same for the tentacles furthest from the touch: they follow the first ones, so a crown closes as a wave. */
  late = 0;
  readonly tapPoint = new Vector3(0, 99, 0);
  rate = 0.9;
  clear = 0;
  /** Light of its own: colour, and how much it swells and fades as it travels through the body. */
  readonly glow = new Color(0, 0, 0);
  wave = 0;
  /** Seconds since a touch, or since the light last woke. */
  readonly pulse = new Vector4(0, 0, 0.55, 0.84);
  readonly response = new Vector4(1, 0, 1, 0);
  /** Stroke of a medusa (motion/bell.ts), when it is one. */
  bell = 0;
  readonly bellShape = new Vector4(1, 1, 0, 0);
  readonly bellLip = new Vector4(0.3, 0.4, 1, 0);
  readonly bellBeat = new Vector4();
  readonly bellWake = new Vector4();
  /** Arms that row in turns (motion/arms.ts): the axis carries the switch in w. */
  readonly armsAxis = new Vector4(0, 1, 0, 0);
  readonly armsHeart = new Vector4();
  readonly armsBeat = new Vector4(0, 0, 0.33, 0.33);
  readonly armsRest = new Vector4(0, 0, 0, 3);
  readonly stroke = new Vector4(0, 0, 0.7, 0);
  readonly coil = new Vector4(0, 1, 0, 0);
  readonly coilAt = new Vector4(0, 0, 0, 0);
  /** What its soft parts lean to (its own space) and how much, and how far round it they do. */
  readonly prey = new Vector4(0, 99, 0, 0);
  grasp = 1;
  /** On the rock: height of the crown and of the part below it that gives a little. */
  crown = 1e6;
  neck = 1;
}

const poses = new WeakMap<Object3D, Pose>();
export function wear(object: Object3D, pose: Pose) {
  // A crown that goes into its tube, a wing that rows: the same laws as in the studio.
  if (pose.fold < 0) pose.armsAxis.w = pose.fold > -1.5 ? TANK_TUBE : WAYS.wing;
  poses.set(object, pose);
}

type Slot = { onObjectUpdate(read: (frame: { object: Object3D }) => unknown): unknown };
function personal<T>(slot: unknown, read: (pose: Pose) => T) {
  (slot as Slot).onObjectUpdate(({ object }) => {
    const pose = poses.get(object);
    return pose && read(pose);
  });
}
const rate = uniform(0.9), clear = uniform(0), wave = uniform(0), glow = uniform(new Color()), prey = uniform(new Vector4(0, 99, 0, 0)), grasp = uniform(1), crown = uniform(1e6), neck = uniform(1);
/** Nobody taps in a tank: a colony is not startled into beating all at once. */
const still = new Vector4(99, 0, 99, 0);
let bound = false;
function bind() {
  if (bound) return;
  bound = true;
  personal(sway.time, (p) => p.time);
  personal(sway.fieldAmp, (p) => p.fieldAmp);
  personal(sway.retract, (p) => p.retract);
  personal(sway.fold, (p) => p.fold);
  personal(sway.tapPoint, (p) => p.tapPoint);
  personal(sway.pulse, (p) => p.pulse);
  personal(sway.response, (p) => p.response);
  personal(sway.bell, (p) => p.bell);
  personal(sway.bellShape, (p) => p.bellShape);
  personal(sway.bellLip, (p) => p.bellLip);
  personal(sway.bellBeat, (p) => p.bellBeat);
  personal(sway.bellWake, (p) => p.bellWake);
  personal(sway.armsAxis, (p) => p.armsAxis);
  personal(sway.armsHeart, (p) => p.armsHeart);
  personal(sway.armsBeat, (p) => p.armsBeat);
  personal(sway.armsRest, (p) => p.armsRest);
  personal(sway.stroke, (p) => p.stroke);
  personal(sway.coil, (p) => p.coil);
  personal(sway.coilAt, (p) => p.coilAt);
  personal(rate, (p) => p.rate);
  personal(clear, (p) => p.clear);
  personal(wave, (p) => p.wave);
  personal(glow, (p) => p.glow);
  personal(prey, (p) => p.prey);
  personal(grasp, (p) => p.grasp);
  personal(crown, (p) => p.crown);
  personal(neck, (p) => p.neck);
  personal(sway.late, (p) => p.late);
  personal(sway.tap, () => still);
  personal(sway.finRatio, () => 1);
}

/** Light that falls on a surface: (base colour, world normal, how much crosses it) to radiance. */
export type Lighting = (base: N, normal: N, thin: N) => N;

export function flesh(light: Lighting, see: boolean, swarm = false) {
  bind();
  const m = new MeshBasicNodeMaterial({ side: see ? DoubleSide : FrontSide });
  const flex = attribute('flex', 'vec4') as N, place = attribute('place', 'vec2') as N;
  const pigment = attribute('pigment', 'vec4') as N, matter = attribute('matter', 'vec4') as N;
  // A swarm keeps the renderer's own matrix per animal and does not bend: each is a few millimetres wide.
  if (!swarm) m.positionNode = Fn(() => {
    const own = (flex.xyz as N).mul(organ(flex.w, (sway.time as N).mul(rate)));
    const root = attribute('centre', 'vec3') as N, p = bodyPoint((positionGeometry as N).add(own), place.x, root, place.y).toVar() as N;
    // Soft parts close round a particle: the nearer, the more. Shells and feet stay where they are.
    const way = (prey as N).xyz.sub(p), near = way.dot(way).div((grasp as N).mul(grasp)).negate().exp();
    return p.add(way.mul(near).mul((prey as N).w).mul(max(place.y.clamp(0, 1), (positionGeometry as N).y.sub(crown).div(neck).clamp(0, 1)) as N).mul(float(1).sub(matter.y.mul(0.8))));
  })();
  const rest = positionGeometry as N;
  // A wing turns its skin with every stroke. The rest of an animal bends too little for the light to tell.
  const winged = Fn(() => {
    const own = (attribute('facet', 'vec4') as N).xyz.toVar() as N;
    If((sway.armsAxis as N).w.lessThan(-2.5), () => {
      const turned = wingPoint(rest, own, place.x, attribute('centre', 'vec3') as N, place.y, (sway.stroke as N).x).normal;
      own.assign(select(place.x.greaterThan(WING - 0.5), turned, own));
    });
    return (modelWorldMatrix as N).mul(vec4(own, 0)).xyz;
  });
  const facing = normalize(varying(swarm ? (modelWorldMatrix as N).mul(vec4((attribute('facet', 'vec4') as N).xyz, 0)).xyz : winged()) as N) as N;
  const view: N = normalize((cameraPosition as N).sub(positionWorld));
  const turned = facing.dot(view), normal: N = see ? facing.mul(turned.sign()) : facing;
  const open = turned.abs().clamp(0, 1).toVar() as N;
  // Fine texture of the skin: seen close, gone at the width of the tank.
  // Laid from the front and from the side by the way the skin looks, so it never runs into streaks.
  const own2 = (attribute('facet', 'vec4') as N).xyz.abs(), flankwise = smoothstep(0.35, 0.65, own2.x.div(own2.x.add(own2.z).add(0.02)));
  const low = rest.y.add(own2.y.pow(4).mul(rest.z.sub(rest.y))).mul(0.62);
  const speck = mix(grain(vec2(rest.x.mul(0.62), low)), grain(vec2(rest.z.mul(0.62).add(0.37), low)), flankwise) as N;
  // Pores, which only the lens finds.
  const pore = grain(vec2(rest.x.add(rest.z.mul(0.8)), low.mul(1.6)).mul(4.7)) as N;
  const bump = normalize(normal.add(facing.yzx.mul(speck.b.sub(0.5).add(pore.b.sub(0.5).mul(0.8))).add(facing.zxy.mul(speck.a.sub(0.5).add(pore.a.sub(0.5).mul(0.8)))).mul(0.7)));
  // Jelly has no pores to hold a grain: its texture fades as it clears.
  const rough = see ? float(1).sub(smoothstep(0.95, 1.15, clear).mul(matter.x).mul(0.75)) : float(1);
  const base = pigment.rgb.pow(2.222).mul(speck.r.sub(0.5).mul(rough).mul(0.7).add(1)).mul(pore.r.sub(0.5).mul(rough).mul(0.7).add(1));
  // Every one of them is wet: a small sharp mirror of the lamp sits on the skin, broken by the pores.
  const wet = bump.dot(normalize(view.add(vec3(-0.27, 0.87, 0.41)))).max(0).pow(70).mul(matter.x.mul(0.35).add(0.3));
  // Clear flesh takes the studio's law (creature/tissue.ts): the eye crosses more of it at the outline than through the
  // middle, so a jelly is a bright edge round what lives inside, never a painted skin. Under 1 it is flesh that lets some through.
  const jelly = see ? smoothstep(0.95, 1.15, clear) : float(0);
  const cover = (() => {
    if (!see) return float(1);
    const through = clear.mul(matter.x).mul(open.mul(0.72).add(0.12)).mul(float(1).sub(max(matter.w, matter.z.mul(0.6))));
    const depth = float(0.035).add(float(1).sub(matter.x).mul(1.3)).add(speck.r.mul(0.04));
    const gel = float(1).sub(depth.div(max(open, 0.13)).negate().exp()), dense = max(matter.w, matter.z.mul(0.5));
    return mix(float(1).sub(through).clamp(0.1, 1), float(1).sub(float(1).sub(gel).mul(float(1).sub(dense))).clamp(0.04, 1), jelly);
  })().toVar() as N;
  // A mirror is as bright on glass as on skin: blending would take that away.
  const gleam = float(1).div(max(cover, 0.12)).min(5);
  // Water with a little stuff in it: most of the light goes on through, only a veil of it comes back.
  const veil = float(1).sub(jelly.mul(matter.x).mul(float(1).sub(max(matter.w, matter.z).mul(0.8))).mul(0.62));
  const lit = light(base, bump, matter.x).mul(veil).add(vec3(0.85, 0.95, 1).mul(wet).mul(lamp).mul(gleam)).mul(pigment.a.mul(0.86).add(0.14));
  // Its own light runs along the body and dims behind the front, like the flash of a comb jelly.
  // What lives in a tube, or closes, has no place along a body: there it runs up from the mouth.
  const along = select(place.x.greaterThan(WING - 0.5), select(place.x.greaterThan(DEN), rest.sub(attribute('centre', 'vec3') as N).length(), place.y), place.x) as N;
  const run = sin((sway.time as N).mul(0.9).sub(along.mul(5.2))).mul(0.5).add(0.5);
  // Their own light shows when the lamp goes down. Folds and edges stay darker, so a bright body keeps its volume.
  const relief = pigment.a.pow(1.6).mul(open.mul(0.72).add(0.28)).mul(speck.r.mul(0.6).add(0.7));
  const own = glow.mul(matter.z).mul(mix(float(1), run.pow(3).mul(1.8).add(0.16), wave)).mul(mix(float(2.7), 1, smoothstep(0.1, 0.55, lamp.g))).mul(relief) as N;
  m.colorNode = lit.add(own.mul(veil));
  if (see) {
    m.transparent = true;
    m.forceSinglePass = true;
    m.opacityNode = cover;
  }
  return m;
}
