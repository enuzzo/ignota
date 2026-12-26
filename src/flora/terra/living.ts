import { Color, DoubleSide, Vector3, Vector4 } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { FleshMaterial } from '../../creature/flesh';
import { sway } from '../../motion/sway';
import { farWorld } from '../../render/distance';
import { planted, slime, treadShade, trodden } from '../../render/shelter';
import type { N } from '../../tsl';
import { down } from './lane';
import { tissueTexture } from './tissue';
import { BRISTLE, HAIR } from './weave';
import { shared } from '../../creature/wardrobe';

// The whole graph is untyped (see tsl.ts): one cast here instead of one per node.
const {
  Fn, abs, atan, attribute, cameraPosition, cameraViewMatrix, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, frontFacing, int, length, max, mix, modelWorldMatrix, modelWorldMatrixInverse, mx_noise_float,
  normalize, positionView, positionViewDirection, positionWorld, saturate, select, sign, sin, smoothstep, sqrt, texture, transformNormalToView, uniform, uniformArray, varying, vec3, vec4,
} = TSL as N;

/**
 * The one shader of the woven land specimens (weave.ts). Everything alive about them happens in
 * the vertex stage from a handful of uniforms: breathing between the two poses, a breeze, the
 * ripple of a touch, swells that travel along a foot, spores that rise and fade, and for the
 * animals the bones. The fragment stage dresses each vertex's ink in a photographed tissue.
 */
export const MAX_BONES = 200;

export const living = shared({
  time: uniform(0),
  /** Size of the specimen: the touch runs over it in about half a second. */
  reach: uniform(2),
  /** Breeze: direction (x, z), strength, and how fast its gusts pass. */
  wind: uniform(new Vector4(1, 0.3, 1, 0.6)),
  /** Colours seen through drops and glass: the light above and the dark below. */
  sky: uniform(new Color('#c9d6df')),
  floor: uniform(new Color('#2a3018')),
  /** Where the sun stands, seen from the specimen (group space). */
  sun: uniform(new Vector3(-1, 1, -0.4).normalize()),
});

/** Rows of the bones' 3 x 4 matrices (animals). */
export const boneRows: Vector4[] = shared(Array.from({ length: MAX_BONES * 3 }, (_, i) => new Vector4(i % 3 === 0 ? 1 : 0, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0, 0)));

/** What a woven mesh is: a plant, an animal on its bones, or the things laid round an animal. */
export type Kind = 'plant' | 'animal' | 'set';

function build(kind: Kind): FleshMaterial {
  const boned = kind === 'animal', set = kind === 'set';
  const m = new FleshMaterial();
  m.side = DoubleSide;
  const g = attribute('position', 'vec3'), closed = attribute('closed', 'vec3');
  const n0 = attribute('normal', 'vec3'), n1 = attribute('closedNormal', 'vec3');
  const tissue = attribute('tissue', 'vec4'), ink = attribute('ink', 'vec4'), matter = attribute('matter', 'vec4');
  const motion = attribute('motion', 'vec4'), beat = attribute('beat', 'vec4');
  const phase = motion.x, loose = motion.y, bone = motion.z, breath = motion.w;
  const time = living.time as N;

  /** How far this vertex has travelled to the drawn-in pose, 0 to 1. */
  const drawn: N = Fn(() => {
    const slow = sin(time.mul(0.55).mul(beat.w).add(phase)).mul(0.5).add(0.5).mul(breath);
    // The touch spreads from the finger as a front, draws the part in, and lets it go slowly.
    const d = g.sub(sway.tapPoint as N).length().div(living.reach);
    const age = (sway.tap as N).x.sub(d.mul(0.7));
    const flinch = smoothstep(0, 0.35, age).mul(exp(max(age.sub(0.5), 0).div(1.7).negate())).mul(beat.z).mul(exp(d.mul(d).mul(-0.8)));
    return saturate(slow.add(flinch));
  })();

  const spore = select(bone.lessThan(-1.5), float(1), float(0));
  /**
   * A hair of the down opens across the line of sight, so none is ever seen edge on, and it is never thinner than a
   * pixel and a half at its root: thinner, it falls between the pixels of a small screen and the coat turns to fog.
   * What it gains in width the coat loses in number, or an animal seen from afar would bristle. A bristle keeps a pixel too.
   */
  const opened = (p: N, n: N): N => {
    const eye = (modelWorldMatrixInverse as N).mul(vec4(cameraPosition, 1)).xyz, across = cross(eye.sub(p), n);
    const least = (sway.pixel as N).mul(0.75), own = abs(tissue.x), stands = tissue.y.negate().add(HAIR).mul(least).lessThan(own);
    const half = select(stands, sign(tissue.x).mul(max(own, least)), float(0));
    return select(tissue.y.lessThan(BRISTLE + 5), n.mul(max((sway.pixel as N).mul(0.7).sub(own), 0)),
      select(tissue.y.lessThan(HAIR + 0.5), across.div(max(length(across), 1e-5)).mul(half), vec3(0)));
  };
  /** What lies round an animal has no second pose, no swell and no spores: a breeze, and it makes way for the lens. */
  const laid = Fn(() => {
    const w = living.wind as N, p = g.toVar();
    const gust = sin(time.mul(w.w).add(g.x.mul(0.7)).add(g.z.mul(0.5))).mul(0.6).add(sin(time.mul(w.w.mul(2.3)).add(phase)).mul(0.28)).add(0.25);
    const push = gust.mul(w.z).mul(loose);
    p.addAssign(vec3(w.x.mul(push), push.mul(push).mul(-0.35).div(max(loose, 1e-4)).mul(0.3).sub(down(beat.y)), w.y.mul(push)));
    p.addAssign(vec3(0, 0, 1).mul(sin(time.mul(1.31).add(phase.mul(1.7))).mul(loose).mul(0.12)));
    p.addAssign(opened(p, n0));
    vNormal.assign(n0);
    return p;
  });
  const placed = Fn(() => {
    // Plants: between the poses, along the breeze, with the swells of the foot.
    const k = drawn.toVar();
    const p = mix(g, closed, k).toVar();
    const n = normalize(mix(n0, n1, k)).toVar();
    const w = living.wind as N;
    const gust = sin(time.mul(w.w).add(g.x.mul(0.7)).add(g.z.mul(0.5))).mul(0.6).add(sin(time.mul(w.w.mul(2.3)).add(phase)).mul(0.28)).add(0.25);
    const push = gust.mul(w.z).mul(loose);
    p.addAssign(vec3(w.x.mul(push), push.mul(push).mul(-0.35).div(max(loose, 1e-4)).mul(0.3), w.y.mul(push)));
    p.addAssign(vec3(0, 0, 1).mul(sin(time.mul(1.31).add(phase.mul(1.7))).mul(loose).mul(0.12)));
    p.addAssign(n.mul(beat.x).mul(sin(beat.y.sub(time.mul(beat.w).mul(1.9)))));
    // Spores: leave their case, ride the breeze to the end of their path, and fade.
    const lap = time.mul(beat.w).mul(0.05).add(phase);
    const f = fract(lap);
    const turn = floor(lap).mul(2.4).add(phase.mul(40));
    const centre = mix(n1, closed, vec3(f, sqrt(f), f)).add(vec3(sin(f.mul(9).add(turn)), sin(f.mul(7).add(turn.mul(1.3))).mul(0.5), cos(f.mul(8).add(turn))).mul(f.mul(loose)));
    const grown = smoothstep(0, 0.06, f).mul(smoothstep(1, 0.75, f));
    p.assign(mix(p, centre.add(g.sub(n1).mul(grown)), spore));
    n.assign(mix(n, n0, spore));
    if (boned) {
      const at = max(bone, 0), i = int(floor(at)), f1 = fract(at);
      const rows = uniformArray(boneRows, 'vec4') as N;
      const row = (k0: number): N => mix(rows.element(i.mul(3).add(k0)), rows.element(i.add(1).mul(3).add(k0)), f1);
      const r0 = row(0).toVar(), r1 = row(1).toVar(), r2 = row(2).toVar();
      const q = vec4(p, 1);
      const on = select(bone.greaterThan(-0.5), float(1), float(0));
      const moved = vec3(dot(r0, q), dot(r1, q), dot(r2, q));
      p.assign(mix(p, moved, on));
      n.assign(normalize(mix(n, vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)), on)));
    }
    p.addAssign(opened(p, n));
    vNormal.assign(n);
    return p;
  });
  const vNormal: N = varying(vec3(0, 1, 0), 'vTerraNormal');
  m.positionNode = set ? laid() : placed();

  const T = varying(tissue, 'vTerraTissue'), I = varying(ink, 'vTerraInk'), M = varying(matter, 'vTerraMatter');
  const rest = varying(g, 'vTerraRest');
  const map = texture(tissueTexture()) as N;
  const layer = int(T.z.add(0.5));
  const grain = M.w, gloss = saturate(M.x), glow = M.y, fuzz = M.z, thick = I.w;
  const detail = map.sample(T.xy).depth(layer) as N;

  // Normal: the woven one, stirred by the height of the tissue (finite steps in the texture).
  const facing = select(frontFacing, float(1), float(-1));
  const smoothN = normalize(vNormal).mul(facing);
  const viewN = normalize(transformNormalToView(smoothN));
  const h0 = detail.a;
  // The same tissue once more, seven times finer: cells and pores, when the lens comes near.
  const cells = T.xy.mul(6.7).add(0.31), c0 = (map.sample(cells).depth(layer) as N).a.toVar();
  const cx = (map.sample(cells.add(dFdx(cells))).depth(layer) as N).a.sub(c0), cy = (map.sample(cells.add(dFdy(cells))).depth(layer) as N).a.sub(c0);
  const hx = (map.sample(T.xy.add(dFdx(T.xy))).depth(layer) as N).a.sub(h0).add(cx.mul(0.16)), hy = (map.sample(T.xy.add(dFdy(T.xy))).depth(layer) as N).a.sub(h0).add(cy.mul(0.16));
  const px = dFdx(positionView), py = dFdy(positionView);
  const r1 = cross(py, viewN), r2 = cross(viewN, px);
  const det = dot(px, r1);
  // Standing water (glow 12, only in a set): flat, whatever its bed is like.
  const water: N = set ? smoothstep(11.2, 11.8, glow) : float(0);
  const lift: N = set ? grain.mul(living.reach).mul(0.045).mul(float(1).sub(water)) : grain.mul(living.reach).mul(0.045);
  const bent = normalize(abs(det).mul(viewN).sub(r1.mul(hx).add(r2.mul(hy)).mul(det.sign()).mul(lift)));
  m.normalNode = bent;
  // The coat over it is smooth and turns with the bones. Left alone it keeps the normal of the resting animal, and a
  // lamp lies as a white patch on a flank that has turned away.
  m.clearcoatNormalNode = viewN;

  const view = positionViewDirection;
  const rimAt = saturate(float(1).sub(saturate(dot(bent, view))));

  // Glass and water: what is behind, upside down, and a bright crescent opposite the sun.
  const clear = saturate(glow.sub(9));
  // A drop lying on a skin (glow above 10) is a lens on that skin.
  const lying = saturate(glow.sub(10));
  const worldN = cameraViewMatrix.transpose().mul(vec4(bent, 0)).xyz;
  const worldV = cameraViewMatrix.transpose().mul(vec4(view, 0)).xyz;
  // Solid glass is never empty: veils, healed cracks and clouds, read from the tissue at a third of its scale.
  const solid = clear.mul(smoothstep(9.995, 9.96, glow));
  const veil = map.sample(T.xy.mul(0.29).add(0.17)).depth(layer) as N;
  const flaw = (map.sample(T.yx.mul(0.41).add(0.6)).depth(layer) as N).a;
  const through = normalize(worldV.negate().sub(worldN.mul(0.85)).add(vec3(veil.a.sub(0.5), flaw.sub(0.5), veil.a.sub(flaw)).mul(solid).mul(2.2)));
  const lamp = normalize(modelWorldMatrix.mul(vec4(living.sun as N, 0)).xyz);
  // Above the horizon the wood itself, discs and all, folded small; below it the floor.
  const wood = farWorld(atan(through.x, through.z).div(Math.PI).add(0.5), through.y.mul(0.3).add(0.66).clamp(0.55, 0.96), 2) as N;
  const seen0 = mix(living.floor as N, mix(living.sky as N, wood.mul(1.7), 0.7), smoothstep(-0.35, 0.2, through.y));
  // A tiny piece gathers sky from all round and never shows a dark floor.
  const tiny = smoothstep(0.03, 0.016, thick);
  const crescent = smoothstep(0.55, 0.95, dot(through, lamp)).mul(1.6).add(smoothstep(0.93, 0.99, dot(through, lamp)).mul(3));

  // A drop that hangs free is a lens too. The leaf it hangs from fills it, dark at the top and bright at the foot, since a
  // lens turns the picture over; the light gathers low, on the side away from the sun; a dark line runs inside the edge.
  const free: N = clear.mul(smoothstep(9.96, 9.995, glow)).mul(float(1).sub(lying));
  const foot = smoothstep(0.8, -0.75, worldN.y), ring = smoothstep(0.45, 0.82, rimAt).mul(smoothstep(1, 0.86, rimAt));
  const low = normalize(vec3(lamp.x.negate(), -0.75, lamp.z.negate())), sunny = smoothstep(0.35, 1, dot(worldN, low));
  const behind = mix(I.rgb, (living.sky as N).mul(max(I.r, max(I.g, I.b))), 0.12);
  const pearl = behind.mul(foot.mul(0.95).add(0.42)).mul(ring.mul(-0.55).add(1))
    .add(I.rgb.mul(0.8).add((living.sky as N).mul(0.3)).mul(sunny.mul(sunny)).mul(1.5)).add((living.sky as N).mul(rimAt.pow(4)).mul(0.45));

  // One that lies on a skin shows that skin under it, gathers the sun on the side away from it, and has the sky along its edge: without these
  // two, one that lies on a dark joint is an eye.
  const away = normalize(vec3(lamp.x.negate(), -0.25, lamp.z.negate())), gathered = smoothstep(0.05, 0.95, dot(worldN, away));
  const dome = I.rgb.mul(gathered.mul(1.5).add(0.1)).add((living.sky as N).mul(gathered.mul(gathered).mul(0.1).add(rimAt.mul(rimAt).mul(rimAt).mul(0.22))));

  // Its colour deepens where the way through is long, and goes milky along the veils.
  const body = I.rgb.mul(I.rgb).mul(flaw.mul(1.3).add(0.25)).add(smoothstep(0.62, 0.8, veil.a).mul(0.35)).mul(rimAt.mul(-0.55).add(1));

  // Films (slime moulds' cases): the colours of a soap bubble, by the angle and the thickness.
  const film = saturate(glow.negate());
  const bubble = cos(vec3(0, 2.1, 4.2).add(saturate(dot(bent, view)).mul(5.2)).add(h0.mul(3)).add(T.x.mul(0.8))).mul(0.5).add(0.5);

  const tone = detail.rgb.mul(2).mul(grain).add(float(1).sub(grain).max(0));
  let colour: N = I.rgb.mul(tone).mul(c0.sub(0.5).mul(grain).mul(0.6).add(1));
  colour = mix(colour, colour.mul(0.3).add(bubble.mul(bubble).mul(I.rgb.mul(0.7).add(0.22))), film);
  // Down: a pale veil where the surface turns away.
  colour = mix(colour, colour.mul(0.55).add(0.42), rimAt.mul(rimAt).mul(fuzz));
  // Eaten and rotting tissue: holes with a brown edge.
  const gnawed: N = mx_noise_float(rest.mul(float(5.5).div(living.reach))).mul(0.6).add(mx_noise_float(rest.mul(float(17).div(living.reach))).mul(0.25)).add(0.5);
  // Most of a setting is whole, and covers half the frame: it does not pay for the noise.
  const bite: N = set ? select(T.w.greaterThan(0.005), gnawed, float(1)).toVar() : gnawed;
  // Above 1 the leaf is lace: the blade is gone between the veins, the more the nearer to 2.
  const net: N = set ? saturate(T.w.sub(1)) : float(0);
  const whole = bite.sub(saturate(T.w).mul(0.62));
  const lost = set ? select(net.greaterThan(0.01), max(bite.sub(net.mul(0.75)), max(float(0.47).sub(h0), thick.sub(0.009).mul(8))), whole) : whole;
  const scorched = smoothstep(0.075, 0.005, lost).mul(smoothstep(0.02, 0.08, T.w)).mul(smoothstep(0.95, 0.85, gloss));
  colour = mix(colour, vec3(0.13, 0.065, 0.025), scorched.mul(0.9));
  // No living skin sends back all the light: pale and vivid tissue is held under the sun, so it keeps its relief.
  colour = colour.div(max(colour.r, max(colour.g, colour.b)).mul(0.65).add(1));
  const glazed: N = mix(mix(colour, vec3(0.01), clear.mul(float(0.85).sub(lying.mul(0.27)))), vec3(0.004), free);
  m.colorNode = set ? mix(glazed, colour.mul(0.7), water).mul(planted(positionWorld)) : glazed;
  // A closed skin turns its back to the lens (`Weave.grid`). Of clear salt that near wall is not drawn: only its edges are,
  // frayed, and the clouds where it is frosted. No gloss up to 1 is ever left out, whatever the noise says.
  const there: N = lost.greaterThan(0).or(T.w.lessThan(0.02));
  m.maskNode = set ? there : there.and(M.x.lessThan(gnawed.sub(0.5).mul(2).add(h0.sub(0.5).mul(1.2)).add(1.55).max(1.05)).or(frontFacing));
  m.roughnessNode = mix(float(0.86), float(0.16), gloss).add(h0.sub(0.5).mul(-0.35).mul(grain)).clamp(0.04, 1).mul(mix(float(1), float(0.3), clear));
  m.specularIntensityNode = mix(float(0.35), float(1), gloss);
  m.clearcoatNode = smoothstep(0.62, 1, gloss).mul(0.85).mul(smoothstep(1.5, 1.3, M.x));
  m.clearcoatRoughness = 0.07;
  m.radiusNode = max(thick, 0.0025);
  m.glowNode = float(1).sub(scorched);
  // Light crosses a petal by its real thickness, less along the veins, and not at all where it rots.
  m.sheetNode = exp(thick.mul(-85)).mul(float(1.25).sub(h0.mul(grain).mul(0.8)).clamp(0.3, 1.2)).mul(float(1).sub(scorched)).mul(float(1).sub(clear));
  if (set) {
    // Under a foot or a belly that passes over it, the sky goes missing.
    m.aoNode = treadShade(positionWorld);
    // Where a slug went, the leaf shines.
    m.roughnessNode = mix(m.roughnessNode as N, float(0.12), trodden(positionWorld).mul(slime).mul(0.8));
  }
  const lit: N = I.rgb.mul(max(glow, 0).mul(glow.lessThan(8.9).select(float(1), float(0))))
    .add(mix(seen0, (living.sky as N).mul(smoothstep(-0.7, 0.8, through.y).mul(0.34).add(0.12)), tiny.mul(0.75)).mul(0.8).mul(float(1).sub(rimAt.mul(rimAt).mul(rimAt).mul(0.8))).mul(float(1).sub(lying)).add(crescent.mul(0.7)).mul(mix(I.rgb, body, solid)).mul(clear.sub(free)))
    .add(pearl.mul(free))
    .add(dome.mul(lying).mul(water.oneMinus()));
  if (set) {
    // Over the wet bed the far world is mirrored, more the flatter one looks along it (Schlick).
    const tilt = normalize(vec3(veil.a.sub(0.5).mul(0.22), 1, flaw.sub(0.5).mul(0.22))), back = worldV.negate().add(tilt.mul(dot(worldV, tilt).mul(2))), steep = float(1).sub(saturate(worldV.y));
    const mirrored = farWorld(atan(back.x, back.z).div(Math.PI).add(0.5), back.y.mul(0.3).add(0.6).clamp(0.55, 0.96), 1.5).mul(smoothstep(0.02, 0.42, back.y).mul(0.85).add(0.15)) as N;
    m.emissiveNode = mix(lit, mirrored.mul(steep.pow(5).mul(0.98).add(0.02)), water);
  } else m.emissiveNode = lit;
  return m;
}

const made: Partial<Record<Kind, FleshMaterial>> = {};
export const livingMaterial = (kind: Kind = 'plant'): FleshMaterial => (made[kind] ??= build(kind));
