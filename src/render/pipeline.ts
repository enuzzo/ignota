import { HalfFloatType, NearestFilter, NodeMaterial, type Object3D, type PerspectiveCamera, QuadMesh, RenderPipeline, Scene, RenderTarget, Vector2, Vector3, Vector4 } from 'three/webgpu';
import {
  cos, cross, normalize, Fn, Loop, abs, mix, clamp, dot, pow, step, float, fract, int, length, max, min, pass, renderOutput, rtt, screenCoordinate, select, sin,
  smoothstep, sqrt, texture, uniform, uniformArray, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { lensUniforms } from './lens';
import { camera, renderer, scene, studioDark } from './stage';
import { settled } from './rehearse';
import { gate } from './gate';
import { cutout, opened, sheet } from './cutout';
import { buildMotes } from './motes';
import { lamps } from './softShadow';
import type { N } from '../tsl';

/**
 * The frame, pass by pass:
 *   lamps' shadows -> scene (HDR colour, depth) -> autofocus (1x1, on the GPU)
 *   -> depth of field at full resolution (circle of confusion from the physical lens,
 *      polygonal aperture, highlights unclamped) -> motes (each draws its own defocus disc)
 *   -> tone map -> SMAA -> print (fringe, grade, film curve, toning, vignette, grain).
 */

/** Most taps the depth of field can take (the tiers use fewer). */
const MAX_TAPS = 64;
/** Focus is stored as an offset from the camera's distance to the subject, over this range (world units). */
export const FOCUS_RANGE = 12;

export const post = {
  /** Taps of the depth-of-field gather, and its largest radius in half-resolution pixels. */
  taps: uniform(40, 'int'),
  maxRadius: uniform(20),
  /** Distance from the camera to the subject's centre, world units. */
  subjectDistance: uniform(30),
  /** Autofocus point on the frame (0..1, y down) and time step. */
  focusPoint: uniform(new Vector2(0.5, 0.5)),
  dt: uniform(1 / 60),
  near: uniform(1),
  far: uniform(400),
  texel: uniform(new Vector2(1 / 1280, 1 / 720)),
  /** Changes of focus smaller than this (share of the focus range) are ignored. */
  focusBand: uniform(0.01),
  focusStep: uniform(0.05),
  focusPull: uniform(0),
  trackedDepth: uniform(0),
  /** How far the focus has gone from the autofocus (0) to `trackedDepth` (1). */
  trackedMix: uniform(1),
  /** Half the depth kept wholly sharp on either side of the focus, world units: an animal's own body, as a stack of frames would hold it. */
  slab: uniform(0),
  /** Focus limiter: the autofocus ignores what stands outside this range. */
  focusNear: uniform(0),
  focusFar: uniform(1e6),
  aspect: uniform(1.6),
  grain: uniform(0.014),
  vignette: uniform(0.22),
  frame: uniform(0),
  /** Tangent of half the vertical field of view. */
  tanHalf: uniform(0.4),
  /** Crevice darkening: strength, and its reach as a share of the subject distance. */
  occlusion: uniform(1.5),
  occlusionReach: uniform(0.025),
  /** Share of the bilateral denoise applied (1 always; 0 only to compare behind ?debug). */
  denoise: uniform(1),
  macro: uniform(0),
  /** Share of slight blur a close picture is spared, as by stacking frames. The tanks take none. */
  stack: uniform(0.78),
  diffusion: uniform(0),
};

if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { __post: post });

/** View distance from a depth-buffer value. Same expression on WebGPU and WebGL2 (depth 0..1). */
const distanceFromDepth = (depth: N): N => post.near.mul(post.far).div(post.far.sub(post.far.sub(post.near).mul(depth)));

// ----- scene ------------------------------------------------------------------------------

const scenePass = pass(scene, camera);
const colour = scenePass.getTextureNode('output') as N;
const depth = scenePass.getTextureNode('depth') as N;

// ----- autofocus --------------------------------------------------------------------------
// Two 1x1 targets, read and written in turn: (focus offset, its speed). Each frame the pass
// looks at the depth around the AF point and moves the focus towards it as a critically
// damped spring: no pop when the point jumps, no overshoot when it settles. Nothing is read
// back to the CPU; the passes that need the focus read this texel.

const focusTargets = [0, 1].map(() => new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter }));
const focusRead = texture(focusTargets[0].texture) as N;
const focusState = texture(focusTargets[0].texture) as N;
const sceneDepthRaw = texture(scenePass.renderTarget.depthTexture!) as N;

const focusMaterial = new NodeMaterial();
focusMaterial.fragmentNode = Fn(() => {
  const state = focusRead.sample(vec2(0.5));
  // A wide patch of samples round the point, focused on the FRONT of what is there: the
  // nearest surface sets a band, and the focus sits on the mean of the samples inside that
  // band. The front of the animal is always sharp, the far side may fall soft; averaging a
  // band rather than taking the single nearest sample keeps one waving tip from pulling it.
  // The point counts from the top of the picture, as every pass here reads its textures.
  // Real loops: written out, these 294 readings made one shader of 300,000 characters that
  // stopped the whole screen for most of a second while WebGL built it.
  const patch = (look: (raw: N) => void) => Loop(49, ({ i }: { i: N }) => {
    const at = vec2(float(i.mod(7)).sub(3), float(i.div(7)).sub(3));
    look(sceneDepthRaw.sample((post.focusPoint as N).add(at.mul(vec2(post.focusStep).div(vec2(post.aspect, 1))))).r.toVar());
  });
  const seenAt = (raw: N): N => {
    const d = distanceFromDepth(raw);
    return raw.lessThan(0.9999).and(d.greaterThan(post.focusNear)).and(d.lessThan(post.focusFar));
  };
  const nearest = float(1e6).toVar(), farthest = float(0).toVar(), hits = float(0).toVar();
  patch((raw) => {
    const d = distanceFromDepth(raw);
    const hit = seenAt(raw);
    nearest.assign(select(hit, min(nearest, d), nearest));
    farthest.assign(select(hit, max(farthest, d), farthest));
    hits.addAssign(select(hit, 1, 0));
  });
  // The front of the mass, not of a lone tip: the shallowest depth band that holds a fifth
  // of what the patch sees (a tail pointing at the lens is too thin to count).
  const minBand = max(post.focusBand.mul(FOCUS_RANGE * 4), 0.003);
  const limit = nearest.add(max(farthest.sub(nearest), minBand)).toVar();
  for (let i = 4; i >= 1; i--) {
    const t = nearest.add(max(farthest.sub(nearest).mul(i / 5), minBand)).toVar();
    const inside = float(0).toVar();
    patch((raw) => inside.addAssign(select(seenAt(raw).and(distanceFromDepth(raw).lessThan(t)), 1, 0)));
    limit.assign(select(inside.greaterThanEqual(hits.mul(0.2)), t, limit));
  }
  const sum = float(0).toVar(), count = float(0).toVar();
  patch((raw) => {
    const d = distanceFromDepth(raw);
    const front = seenAt(raw).and(d.lessThan(limit));
    sum.addAssign(select(front, d, 0));
    count.addAssign(select(front, 1, 0));
  });
  const found = count.greaterThan(0.5);
  const seen = sum.div(max(count, 1));
  // Nothing but backdrop under the point: hold the focus where it is.
  const wanted = clamp(seen.sub(post.subjectDistance).div(FOCUS_RANGE), -1, 1);
  // Within a quarter of the depth of field the picture would not change: stay put.
  const near = select(found.and(abs(wanted.sub(state.x)).greaterThan(post.focusBand)), wanted, state.x);
  // While the lens follows an animal the autofocus goes along, ready to take over from there.
  const target = mix(near, post.trackedDepth.sub(post.subjectDistance).div(FOCUS_RANGE), select(post.trackedDepth.greaterThan(0), post.trackedMix, 0));
  const stiffness = post.macro.mul(4.5).add(4.5);
  const accel = target.sub(state.x).mul(stiffness.mul(stiffness)).sub(state.y.mul(stiffness.mul(2)));
  const speed = state.y.add(accel.mul(post.dt));
  return vec4(state.x.add(speed.mul(post.dt)), speed, 0, 1);
})();
const focusQuad = new QuadMesh(focusMaterial);
let focusFlip = 0;

/** Focus distance in world units, as the shaders see it. */
const focusDistance = (): N => {
  const found = post.subjectDistance.add(post.focusPull).add(focusState.sample(vec2(0.5)).x.mul(FOCUS_RANGE));
  return select(post.trackedDepth.greaterThan(0), mix(found, post.trackedDepth, post.trackedMix), found);
};

// ----- circle of confusion ----------------------------------------------------------------

/**
 * Signed radius of the circle of confusion, in full-resolution pixels, for a surface at view
 * distance `d` (world units): negative in front of the focus, positive behind. The thin
 * lens's shape, blur (d - s) / d, with the amplitude the lens sets (see lens.ts).
 */
export const cocRadius = (d: N): N => {
  const off = d.sub(focusDistance());
  const radius = lensUniforms.blur.mul(max(abs(off).sub(post.slab), 0)).mul(off.sign()).div(d);
  // A shallow focus stack around the selected surface. Keep the full
  // optical disc at depth so distant highlights retain their shape.
  const keep = smoothstep(1, 13, abs(radius));
  // Beyond the terrestrial subject, release the focus stack gradually
  // so the distant canopy softens more than the bed at its feet.
  const depth = d.sub(post.subjectDistance).mul(lensUniforms.inverseLandRadius);
  const canopy = smoothstep(1.25, 4.2, depth).mul(3.5).add(1);
  return radius.mul(float(1).sub(post.macro.mul(post.stack).mul(float(1).sub(keep)))).mul(canopy);
};

// ----- depth of field ---------------------------------------------------------------------

/**
 * Taps of the gather: points of the aperture's shape, unit radius, each with the area it stands for against an even share.
 * Closer together towards the middle: beside a wide blur a small disc fell between evenly spread taps, which left specks
 * along the outline of an animal. Rebuilt when the lens changes.
 */
const kernel = uniformArray(Array.from({ length: MAX_TAPS }, () => new Vector4()));
const CROWD = 0.68;

/**
 * Lays `taps` points evenly over the opening of the diaphragm: a polygon of `blades` sides,
 * rounded as the blades retract. Out-of-focus highlights take this shape.
 */
export function shapeAperture(taps: number, blades: number, roundness: number) {
  const points = kernel.array as Vector4[];
  const sector = (Math.PI * 2) / blades;
  for (let i = 0; i < MAX_TAPS; i++) {
    const u = (i + 0.5) / taps, r = u ** CROWD, a = i * 2.39996323 + 0.4;
    const local = ((a % sector) + sector) % sector;
    const edge = Math.cos(sector / 2) / Math.cos(local - sector / 2);
    const scale = edge + (1 - edge) * roundness;
    points[i].set(Math.cos(a) * r * scale, Math.sin(a) * r * scale, 2 * CROWD * u ** (2 * CROWD - 1), 0);
  }
  post.taps.value = Math.min(taps, MAX_TAPS);
}

// Everything at full resolution. A half-resolution blur mixed back over the sharp picture
// shows, wherever the blur is slight, as two copies of the same edge (a sharp one and a soft
// one beside it): the "astigmatic" doubling of the first version. Here every pixel is
// gathered once from the full-resolution picture, so an edge is either sharp or blurred,
// never both.

// ----- crevices ---------------------------------------------------------------------------
// Light that reaches the floor of a gap between organs has bounced off its walls and lost
// most of itself on the way: in a macro photograph the gaps go nearly black. The creature's
// baked occlusion knows only its own coat at birth; this looks at what the frame actually
// holds. Around each point, a few points of the depth buffer within a reach in world units:
// the more of them stand above the point's own tangent plane (normal from the depth's screen
// derivatives), the deeper the point sits in a fold. Range-checked, so a far background
// shape never darkens a near surface. Applied to the HDR colour before the depth of field.

/** Taps by tier (high, medium, low): the low tier goes without. */
const OCCLUSION_TAPS = [10, 6, 0];
const occlusionTaps = uniform(10, 'int');
const viewPosition = (at: N, z: N): N =>
  vec3(at.mul(2).sub(1).mul(vec2(post.tanHalf.mul(post.aspect), post.tanHalf)).mul(z), z.negate());

const facingAt = (at: N, p: N): N => {
  // Normal from the neighbours on each axis, taking the side whose depth is closer: screen
  // derivatives come per 2x2 block of pixels and drew a square grid fixed to the screen.
  const side = (o: N): N => {
    const plus = viewPosition(at.add(o), distanceFromDepth(depth.sample(at.add(o)).r)).sub(p);
    const minus = p.sub(viewPosition(at.sub(o), distanceFromDepth(depth.sample(at.sub(o)).r)));
    return select(abs(plus.z).lessThan(abs(minus.z)), plus, minus);
  };
  return (normalize as N)((cross as N)(side(vec2(post.texel.x, 0)), side(vec2(0, post.texel.y))));
};

const openness = (at: N, raw: N): N => {
  const z = distanceFromDepth(raw);
  const p = viewPosition(at, z);
  const n = facingAt(at, p);
  const reach = post.subjectDistance.mul(post.occlusionReach);
  // Reach on screen: world reach over the visible height at this distance.
  const reachUv = reach.div(z.mul(post.tanHalf).mul(2));
  const pixel = at.div(post.texel);
  const turn = fract(fract(pixel.x.mul(0.06711056).add(pixel.y.mul(0.00583715))).mul(52.9829189)).mul(Math.PI * 2);
  const hidden = float(0).toVar();
  Loop({ start: int(0), end: occlusionTaps, type: 'int', condition: '<' }, ({ i }: { i: N }) => {
    const r = float(i).add(0.5).div(float(occlusionTaps)).sqrt();
    const a = turn.add(float(i).mul(2.39996323));
    const q = at.add(vec2(cos(a), sin(a)).mul(reachUv.mul(r)).mul(vec2(1, post.aspect)).div(post.aspect));
    const pq = viewPosition(q, distanceFromDepth(depth.sample(q).r));
    const v = pq.sub(p);
    const far = length(v);
    // Flat facets of the mesh tilt against the true surface: only a clear rise counts, and
    // only beyond the facet's own neighbourhood.
    const rise = max(dot(n, v.div(max(far, 1e-4))).sub(0.3), 0);
    const kept = smoothstep(reach.mul(0.05), reach.mul(0.2), far).mul(float(1).sub(smoothstep(reach, reach.mul(2), far)));
    hidden.addAssign(rise.mul(kept));
  });
  const shut = clamp(hidden.div(max(float(occlusionTaps), 1)).mul(post.occlusion), 0, 0.92);
  return select(raw.lessThan(0.9999), float(1).sub(shut), float(1));
};

// Colour and signed circle of confusion (full-resolution pixels) in one texture.
// ----- denoise -----------------------------------------------------------------------------
// The soft shadows and the crevice occlusion each turn their few taps by a different angle at
// every pixel: left as it is, that grain reads as a woven fabric over every surface (owner).
// The reference hides it under a screen-space subsurface blur; here a small bilateral filter
// does the same job: a Gaussian of a couple of pixels, in two passes, that only mixes pixels
// at nearly the same depth, so silhouettes and gaps stay sharp and only the grain goes.

// The crevice occlusion gets its own, wider pass: its few taps leave a coarser grain than the
// shadows, and it carries no detail of its own worth keeping.
// These fullscreen passes read depth from the scene or the input colour's
// alpha channel. None writes or tests a depth buffer of its own.
type Pass = N & { width: number | null; renderTarget: RenderTarget; setResolutionScale(share: number): void };
/** Every pass between the scene and the print, with its share of the negative's pixels. */
const passes: { pass: Pass; share: number }[] = [];
const intermediate = (node: N, share = 1): Pass => {
  const pass = rtt(node, null, null, { depthBuffer: false, resolutionScale: share }) as unknown as Pass;
  passes.push({ pass, share });
  return pass;
};

const occlusionMap = intermediate(Fn(() => {
  const at = uv();
  const raw = depth.sample(at).r;
  return vec4(vec3(openness(at, raw)), distanceFromDepth(raw));
})()) as N;

const withDistance = intermediate(Fn(() => {
  const at = uv();
  return vec4(colour.sample(at).rgb, distanceFromDepth(depth.sample(at).r));
})()) as N;

const denoiseAlong = (source: N, direction: [number, number], reach: number, sigma: number) => intermediate(Fn(() => {
  const at = uv();
  const centre = source.sample(at);
  const sum = vec3(centre.rgb).toVar(), total = float(1).toVar();
  // A neighbour on the same surface lies within a couple of pixel footprints in depth (more
  // only at a grazing angle); anything further belongs to another surface.
  const band = centre.a.mul(post.tanHalf).mul(2).mul(post.texel.y).mul(2.5);
  for (let i = -reach; i <= reach; i++) {
    if (i === 0) continue;
    const tap = source.sample(at.add(vec2(direction[0] * i, direction[1] * i).mul(post.texel)));
    const near = float(1).sub(smoothstep(band, band.mul(3), abs(tap.a.sub(centre.a))));
    const w = near.mul(Math.exp(-(i * i) / (2 * sigma * sigma)));
    sum.addAssign(tap.rgb.mul(w));
    total.addAssign(w);
  }
  // Reuse the depth-gated colour taps for a short red-biased scatter
  // profile. Preserve the narrower blue detail and leave the AO pass alone.
  const mean = sum.div(total);
  if (reach === 3) {
    const tissue = mix(centre.rgb, mean, vec3(1, 0.87, 0.72));
    // Keep fine relief in the focal plane while preserving the full
    // occlusion filter and the original diffusion in the blurred field.
    const sharp = float(1).sub(smoothstep(.5,2.5,abs(cocRadius(centre.a))));
    const amount = post.denoise.mul(float(1).sub(post.macro.mul(sharp).mul(.58)));
    return vec4(mix(centre.rgb, mix(mean, tissue, post.diffusion), amount), centre.a);
  }
  return vec4(mix(centre.rgb, mean, post.denoise), centre.a);
})()) as N;

// The reef bakes its shadows. Keep fish scales and corallites sharp and
// leave the two shadow noise filters out of the aquarium render graph.
const denoised = new URLSearchParams(location.search).has('aquarium') ? colour : denoiseAlong(denoiseAlong(withDistance, [1, 0], 3, 1.6), [0, 1], 3, 1.6);
const occlusionX = denoiseAlong(occlusionMap, [1, 0], 6, 3.2);
const occlusionSoft = denoiseAlong(occlusionX, [0, 1], 6, 3.2);

const occlusionPasses = [occlusionMap, occlusionX, occlusionSoft];

function setOcclusion(taps: number) {
  if (occlusionTaps.value === taps) return;
  occlusionTaps.value = taps;
  // The low tier has no crevice occlusion. Render a white texel once,
  // then skip the map and both bilateral passes until quality changes.
  for (const pass of occlusionPasses) {
    pass.autoUpdate = taps > 0;
    pass.width = pass.height = taps > 0 ? null : 1;
    pass.setResolutionScale(taps > 0 ? negative.share : 1);
  }
}

// A scene may stand in water. Its medium is resolved here, once per pixel, over the finished
// surfaces and their occlusion. Set before the first frame; without one the graph is unchanged.
type Medium = (colour: N, at: N, distance: N, light: N) => N;
let medium: Medium | undefined;
/** The mean light along the line of sight: soft by nature, so gathered on a quarter of the pixels. */
let gather: ((at: N, distance: N) => N) | undefined;
/** Share of the frame scattered by the glass of the lens, only for a scene with a medium. */
const veil = uniform(0.07);
export function develop(through: Medium, along: (at: N, distance: N) => N) {
  medium = through;
  gather = along;
}

// A scene may also be lit again here, once per pixel: `again` says how much more or less light, and
// of what colour, falls on a point of the world whose surface faces `n`. Few taps, turned at every
// pixel, then smoothed over a 3x3 block that stays on one surface.
type Relight = (p: N, n: N) => N;
let again: Relight | undefined;
export function relight(by: Relight) {
  again = by;
}
const eyeWorld = uniform(camera.matrixWorld) as N;
const relit = intermediate(Fn(() => {
  const at = uv();
  const raw = depth.sample(at).r;
  const z = distanceFromDepth(raw);
  const p = viewPosition(at, z);
  // The page counts rows from the top, the world from below: `viewPosition` is a mirror image.
  const upright = vec3(1, -1, 1);
  const world = eyeWorld.mul(vec4(p.mul(upright), 1)).xyz.toVar();
  const n = eyeWorld.mul(vec4(facingAt(at, p).mul(upright), 0)).xyz.toVar();
  return vec4(select(raw.lessThan(0.9999), again!(world, n), vec3(1)), z);
})()) as N;
const relitSoft = (at: N): N => {
  const centre = relit.sample(at);
  const sum = vec3(centre.rgb).toVar(), total = float(1).toVar();
  const band = centre.a.mul(post.tanHalf).mul(2).mul(post.texel.y).mul(3);
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    if (!x && !y) continue;
    const tap = relit.sample(at.add(vec2(x, y).mul(post.texel)));
    const w = float(1).sub(smoothstep(band, band.mul(3), abs(tap.a.sub(centre.a)))).mul(x && y ? 0.6 : 0.8);
    sum.addAssign(tap.rgb.mul(w));
    total.addAssign(w);
  }
  return sum.div(total);
};

const air = intermediate(Fn(() => vec4(gather!(uv(), distanceFromDepth(depth.sample(uv()).r)), 1))(), 0.5) as N;
const airSoft = (at: N): N => {
  const sum = vec3(0).toVar();
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) sum.addAssign(air.sample(at.add(vec2(x, y).mul(post.texel).mul(2.6))).rgb);
  return sum.div(9);
};

const prepared = intermediate(Fn(() => {
  const at = uv();
  const d = distanceFromDepth(depth.sample(at).r);
  const bare = denoised.sample(at).rgb.mul(occlusionSoft.sample(at).r);
  const surface = again ? bare.mul(relitSoft(at)) : bare;
  return vec4(medium ? medium(surface, at, d, airSoft(at)) : surface, clamp(cocRadius(d), post.maxRadius.negate(), post.maxRadius));
})()) as N;

// Tiles: the largest circle of confusion of the subject in each block of 8x8 pixels, then
// spread to the blocks it can reach. The gather sizes its kernel to this, so all its taps
// land where there is something to gather, and a sharp neighbourhood costs one tap. Every
// pixel of the block is read: reading one in four let a thin organ (a tentacle a pixel or two
// wide) slip between the samples on one frame and land on them the next, so its block jumped
// between sharp and blurred as it swayed, a shimmer like heat haze (owner, seed 5699597).
const TILE = 8;
const TILE_REACH = 6;
const tileTexel = uniform(new Vector2(1 / 160, 1 / 90));

const tiles = intermediate(Fn(() => {
  const at = uv();
  const most = float(0).toVar();
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const p = at.add(vec2(x - TILE / 2 + 0.5, y - TILE / 2 + 0.5).mul(post.texel));
    const solid = depth.sample(p).r.lessThan(0.9999);
    most.assign(max(most, select(solid, abs(prepared.sample(p).a), 0)));
  }
  return vec4(most, 0, 0, 1);
})(), 1 / TILE) as N;

const spreadTiles = (source: N, direction: [number, number]) => intermediate(Fn(() => {
  const at = uv();
  const most = float(0).toVar();
  for (let i = -TILE_REACH; i <= TILE_REACH; i++) {
    const far = source.sample(at.add(vec2(direction[0] * i, direction[1] * i).mul(tileTexel))).r;
    // A disc only matters to the blocks it can reach.
    most.assign(max(most, select(far.greaterThan((Math.abs(i) - 1) * TILE), far, 0)));
  }
  return vec4(most, 0, 0, 1);
})(), 1 / TILE) as N;

const reach = spreadTiles(spreadTiles(tiles, [1, 0]), [0, 1]);

// The gather, written as a scatter: a tap only counts if its own disc reaches this pixel,
// and weighs the area it stands for over the area of its disc. A bright point spreads its
// light over its disc, whole and unclipped; what lies behind a sharp pixel cannot bleed
// into it, so silhouettes in focus stay clean.
const focused = Fn(() => {
  const at = uv();
  const centre = prepared.sample(at);
  const here = abs(centre.a);
  // The pixel's own blur counts towards the kernel's size, but not the backdrop's (the tiles
  // leave it out too): there is nothing behind it to gather.
  const ownBlur = select(depth.sample(at).r.lessThan(0.9999), here, 0);
  const around = max(reach.sample(at).r, ownBlur);
  const radius = max(around, 1);
  const cell = radius.mul(radius).div(float(post.taps));
  // The area of a disc, as far as the kernel sees it. The kernel leaves the open water out of its
  // size, so the water's disc is wider than the kernel: weighed over its full area it counted for
  // nothing, and a blurred thread took every pixel it could reach, whole: a fat cut-out with a
  // speckled edge where a photograph shows a veil.
  const covers = (r: N, cell: N): N => { const seen = min(r, radius); return cell.div(max(seen.mul(seen), cell)); };
  const weightHere = covers(here, cell.mul((kernel.element(int(0)) as N).z));
  const sum = vec3(centre.rgb.mul(weightHere)).toVar();
  const total = float(weightHere).toVar();
  // How much of the gather the pixel takes: none under half a pixel of blur (it stays exactly
  // as drawn), all of it from a pixel and a half, eased in between, for its own blur and for a
  // larger disc nearby that may reach it. A hard switch at 1.5 px made the far side of an
  // animal at f/8 (blur near that size, changing as it sways) flip between crisp and soft from
  // frame to frame.
  const share = max(smoothstep(0.5, 1.5, ownBlur), smoothstep(0.5, 1.5, around.sub(ownBlur)));
  const active = share.greaterThan(0);
  // The kernel turns by a different angle at every pixel (interleaved gradient noise): a
  // fixed kernel lays a wide blur down as that many distinct copies of each edge, which read
  // as a doubled image. Turned, the copies become a fine grain that the pass after smooths.
  const pixel = at.div(post.texel);
  const turn = fract(fract(pixel.x.mul(0.06711056).add(pixel.y.mul(0.00583715))).mul(52.9829189)).mul(Math.PI * 2);
  const ct = cos(turn), st = sin(turn);
  // The shape a disc takes on the sensor (owner, 2026-12-11: bokeh "irregular like a real
  // forest's"): towards the frame's edges the lens barrel clips it, a second circle shifted
  // towards the centre, which pinches discs into cat's eyes running round the centre. Tested on
  // where this pixel lies in the tap's disc, so a bright point opens into exactly that shape.
  // (The blades' polygon, under 7% off a circle at nine blades, cost an arctangent per tap and
  // half the WebGL fallback's frame rate: the plates' own discs carry it instead.)
  const aspect = post.texel.y.div(post.texel.x);
  const ecc = at.sub(0.5).mul(vec2(aspect, 1)).div(length(vec2(aspect, 1)).mul(0.5));
  const pinch = ecc.mul(-0.55);
  Loop({ start: int(0), end: select(active, post.taps, int(0)), type: 'int', condition: '<' }, ({ i }: { i: N }) => {
    const k = kernel.element(i) as N;
    // On the middle of a pixel, never between two: halfway across an outline the sampler answered with half a sharp animal and
    // half a wide blur, a disc of middling size that nothing in the scene has, and that laid a haze round every silhouette.
    const aim = vec2(k.x.mul(ct).sub(k.y.mul(st)), k.x.mul(st).add(k.y.mul(ct))).mul(radius);
    const offset = pixel.add(aim).floor().add(0.5).sub(pixel).toVar() as N;
    const tap = prepared.sample(at.add(offset.mul(post.texel))).toVar() as N;
    const far = length(offset);
    const behind = tap.a.greaterThan(centre.a);
    const own = abs(tap.a);
    // Behind this pixel and less sharp than it: hidden by it.
    const spread = select(behind, min(own, here), own);
    // A disc ends softly over a tenth of the kernel, but never over more than its own quarter: a sharp pixel has no disc to
    // soften, and given one it laid a pale fringe round every bright animal, wider the fewer pixels a phone could draw.
    const edge = clamp(spread.mul(0.25), 0.5, max(radius.mul(0.1), 0.75));
    // This pixel seen from the tap, against the barrel's clip.
    const clipped = smoothstep(edge.negate(), edge, spread.sub(length(offset.add(pinch.mul(spread)))));
    const weight = smoothstep(far.sub(edge), far.add(edge), spread).mul(clipped).mul(covers(spread, cell.mul(k.z)));
    sum.addAssign(tap.rgb.mul(weight));
    total.addAssign(weight);
  });
  // Alpha: the share of the result that came from other pixels (0 = drawn as it was).
  return vec4(mix(centre.rgb, sum.div(total), share), float(1).sub(weightHere.div(total)).mul(share));
})();

// Smooths the grain of the turned kernel, only where the gather brought light in from
// elsewhere: each of eight neighbours counts as much as both it and this pixel were
// gathered, so an untouched pixel keeps exactly its own value. Judged on the result, not on
// the pixel's own blur: a sharp pixel under a blurred foreground edge is gathered too, and
// left unsmoothed it showed a checkerboard along every soft silhouette.
const gathered = intermediate(focused) as N;
const smoothed = Fn(() => {
  const at = uv();
  const own = smoothstep(0.1, 0.4, gathered.sample(at).a);
  const sum = vec3(0).toVar(), total = float(0).toVar();
  // Whole pixels here too: a reading between a sharp pixel and a gathered one drew a thin second line beside every outline.
  for (const [x, y] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const near = gathered.sample(at.add(vec2(x, y).mul(post.texel))).toVar() as N;
    const w = x === 0 && y === 0 ? float(1) : own.mul(smoothstep(0.1, 0.4, near.a)).mul(x === 0 || y === 0 ? 0.6 : 0.8);
    sum.addAssign(near.rgb.mul(w));
    total.addAssign(w);
  }
  return sum.div(total);
})();

// ----- cut-out ----------------------------------------------------------------------------
// How much of each pixel the animal covers, gathered the way its light was: a limb out of focus
// ends as softly here as in the picture. Only behind ?cutout.
const solid = (at: N): N => select(depth.sample(at).r.lessThan(0.9999), float(1), float(0));
const covered = cutout ? intermediate(Fn(() => {
  const at = uv();
  const here = prepared.sample(at).a, own = solid(at);
  const around = max(reach.sample(at).r, own.mul(abs(here)));
  const radius = max(around, 0.8), cell = radius.mul(radius).div(24);
  const pixel = at.div(post.texel);
  const turn = fract(fract(pixel.x.mul(0.06711056).add(pixel.y.mul(0.00583715))).mul(52.9829189)).mul(Math.PI * 2);
  const ct = cos(turn), st = sin(turn);
  const area = (r: N): N => { const seen = min(r, radius); return max(seen.mul(seen), cell); };
  const first = cell.div(area(abs(here)));
  const sum = own.mul(first).toVar(), total = first.toVar();
  Loop({ start: int(0), end: int(24), type: 'int', condition: '<' }, ({ i }: { i: N }) => {
    const r = float(i).add(0.5).div(24).sqrt().mul(radius), a = float(i).mul(2.39996323);
    const x = cos(a).mul(r), y = sin(a).mul(r);
    const offset = vec2(x.mul(ct).sub(y.mul(st)), x.mul(st).add(y.mul(ct)));
    const q = at.add(offset.mul(post.texel)), tap = prepared.sample(q).a;
    const spread = max(select(tap.greaterThan(here), min(abs(tap), abs(here)), abs(tap)), 0.8);
    const edge = max(radius.mul(0.1), 0.75);
    const w = smoothstep(r.sub(edge), r.add(edge), spread).mul(cell.div(area(spread)));
    sum.addAssign(solid(q).mul(w));
    total.addAssign(w);
  });
  return vec4(sum.div(total), 0, 0, 1);
})()) as N : null;

// ----- motes, grade -----------------------------------------------------------------------

export const particulateOptics={ sceneDepth: depth, distanceFromDepth, cocRadius };
const motes=buildMotes(particulateOptics);
// No depth buffer: motes never depth-test, they read the scene's depth themselves.
const motesPass = pass(motes.scene, camera, { depthBuffer: false });
const motesColour = motesPass.getTextureNode('output') as N;

// Veiling glare. Bright water bleeds a little over the dark branch in front of it, as it does
// through any real lens. An eighth of the resolution, energy taken from the picture itself.
const VEIL = 8;
/** The corners of what the gate let through, in shares of the frame: glare never gathers from beyond them. */
const lit = { from: uniform(new Vector2(0, 0)), to: uniform(new Vector2(1, 1)) };
const inGate = (at: N): N => clamp(at, lit.from, lit.to);
const small = intermediate(Fn(() => {
  const at = uv();
  const sum = vec3(0).toVar();
  for (const [x, y] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) sum.addAssign(prepared.sample(inGate(at.add(vec2(x, y).mul(post.texel)))).rgb.min(8));
  return vec4(sum.mul(0.25), 1);
})(), 1 / VEIL) as N;
const spreadVeil = (source: N, x: number, y: number) => intermediate(Fn(() => {
  const at = uv();
  const sum = vec3(0).toVar();
  let total = 0;
  for (let i = -6; i <= 6; i++) {
    const w = Math.exp(-(i * i) / 14);
    total += w;
    sum.addAssign(source.sample(inGate(at.add(vec2(x * i, y * i).mul(post.texel).mul(VEIL * 1.5)))).rgb.mul(w));
  }
  return vec4(sum.div(total), 1);
})(), 1 / VEIL) as N;
const glareX = spreadVeil(small, 1, 0);
const glare = spreadVeil(glareX, 0, 1);
/** At zero the three small passes stop. */
export function setVeil(share: number) {
  if (veil.value === share) return;
  veil.value = share;
  for (const pass of [small, glareX, glare]) pass.autoUpdate = share > 0;
}

const graded = Fn(() => {
  const at = uv();
  // Motes over the picture: alpha is what they leave of it (1 on dark water, where they only add).
  const water = motesColour.sample(at);
  const m = cutout ? mix(vec4(0, 0, 0, 1), water, opened(at)) : water;
  const picture = medium ? mix(smoothed as N, glare.sample(at).rgb, veil) : (smoothed as N);
  return vec4(picture.mul(m.a).add(m.rgb), 1);
})();

// SMAA: follows thin edges far better than FXAA, which smeared fine hairs.
const edges = smaa(renderOutput(graded)) as unknown as {
  setSize(w: number, h: number): void; _renderTargetEdges: RenderTarget; _renderTargetWeights: RenderTarget; _renderTargetBlend: RenderTarget;
};
const display = intermediate(edges as unknown as N) as N;

// ----- the negative and the print -----------------------------------------------------------
// The passes draw a negative with as many pixels as the machine can afford; the last pass prints it with the screen's own.
// Left to the browser, the enlargement was a plain blend of four pixels: on a phone, which has three pixels to a point,
// every edge came out as a haze. Here it is done by a kernel that keeps edges, and the grain is as fine as the screen.
const negative = { share: 1, ratio: 1 };
const fit = edges.setSize.bind(edges);
edges.setSize = (w, h) => fit(Math.floor(w * negative.share), Math.floor(h * negative.share));

/** Pixels to a point of the page: `ratio` for the negative, `fine` for the print. */
export function setRatio(ratio: number, fine: number) {
  const print = Math.max(ratio, fine);
  renderer.setPixelRatio(print);
  negative.ratio = ratio;
  const share = ratio / print;
  if (negative.share === share) return;
  negative.share = share;
  scenePass.setResolutionScale(share);
  motesPass.setResolutionScale(share);
  for (const { pass, share: own } of passes) if (pass.width === null) pass.setResolutionScale(own * share);
}

/**
 * The widest disc of a tier, in pixels of the negative. It is set for two pixels to a point, as the phones had: with more the same
 * number of pixels would be a smaller disc, and the background would come into focus as the picture got finer. Never wider than the tiles reach.
 */
export const widest = (pixels: number) => Math.min(TILE * TILE_REACH, pixels * Math.max(1, negative.ratio / 2));

/**
 * The negative enlarged at a point of the frame. A cubic through four pixels each way (nine readings folded into five by the
 * sampler, the corners left out) keeps the slope of an edge; what it overshoots is cut at the lightest and darkest of the
 * pixels it lies between, so no edge gets a pale line beside it.
 */
const enlarge = (at: N): N => {
  const p = at.div(post.texel).toVar() as N, c = p.sub(0.5).floor().add(0.5).toVar() as N, f = p.sub(c).toVar() as N;
  const w0 = f.mul(f.mul(float(1).sub(f.mul(0.5))).sub(0.5)), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1);
  const w2 = f.mul(f.mul(float(2).sub(f.mul(1.5))).add(0.5)), w3 = f.mul(f).mul(f.mul(0.5).sub(0.5));
  const w12 = w1.add(w2).toVar() as N;
  const near = c.add(w2.div(w12)).mul(post.texel).toVar() as N, before = c.sub(1).mul(post.texel).toVar() as N, after = c.add(2).mul(post.texel).toVar() as N;
  const read = (x: N, y: N): N => display.sample(vec2(x, y)).rgb;
  const parts: [N, N][] = [
    [read(near.x, near.y), w12.x.mul(w12.y)],
    [read(near.x, before.y), w12.x.mul(w0.y)], [read(near.x, after.y), w12.x.mul(w3.y)],
    [read(before.x, near.y), w0.x.mul(w12.y)], [read(after.x, near.y), w3.x.mul(w12.y)],
  ];
  const sum = vec3(0).toVar(), total = float(0).toVar();
  for (const [colour, weight] of parts) { sum.addAssign(colour.mul(weight)); total.addAssign(weight); }
  const cubic = sum.div(total);
  const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => display.sample(c.add(vec2(x, y)).mul(post.texel)).rgb.toVar() as N);
  const low = min(min(corners[0], corners[1]), min(corners[2], corners[3])), high = max(max(corners[0], corners[1]), max(corners[2], corners[3]));
  return clamp(cubic, low, high);
};

/**
 * The print, in display values, after tone mapping, in a photographer's order:
 *   lateral colour fringe -> grade (slope, offset, power per channel) -> film curve (density,
 *   S about a pivot, a shoulder that keeps whites cream, black level) -> saturation by
 *   lightness and split toning -> overall saturation -> vignette -> grain.
 * Numbers fitted by the reference's author on film frames (docs/reference-notes/rendering.md 15);
 * no softening pass: the owner wants crisp silhouettes.
 */
const LUMA = vec3(0.2126, 0.7152, 0.0722);
const film = {
  slope: uniform(new Vector3(0.976, 0.965, 0.998)),
  offset: uniform(new Vector3(-0.013, -0.002, 0.007)),
  power: uniform(new Vector3(0.931, 0.935, 1.039)),
  density: uniform(1),
  contrast: uniform(1.4),
  pivot: uniform(0.57),
  knee: uniform(0.6),
  rolloff: uniform(0.45),
  black: uniform(-0.045),
  /** How gently the print arrives at black: the density below which it bends instead of being cut. */
  toe: uniform(0.018),
  shadowSat: uniform(0.6),
  highlightSat: uniform(1.12),
  /** Share of its colour a tone loses at the top of the shoulder. */
  bleach: uniform(0.2),
  saturation: uniform(0.97),
  aberration: uniform(0.002),
};
export const print = film;

/** Unit chroma direction (no lightness) of a hue in degrees. */
const hueDirection = (degrees: number): N => {
  const h = degrees / 360;
  const c = [0, 2 / 3, 1 / 3].map((o) => Math.min(Math.max(Math.abs((((h + o) % 1) * 6) - 3) - 1, 0), 1));
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const d = c.map((v) => v - l);
  const n = Math.hypot(...d) || 1;
  return vec3(d[0] / n, d[1] / n, d[2] / n);
};
const SHADOW_TINT = hueDirection(155).mul(0.035);
const HIGHLIGHT_TINT = hueDirection(0).mul(0.013);

const curve = (x0: N): N => {
  const x = x0.mul(film.density).max(0);
  const p = film.pivot;
  const lo = p.mul(pow(clamp(x.div(p), 0, 1), vec3(film.contrast)));
  const hi = float(1).sub(float(1).sub(p).mul(pow(clamp(float(1).sub(x).div(float(1).sub(p)), 0, 1), vec3(film.contrast))));
  const y = mix(lo, hi, step(p, x)) as N;
  // Shoulder: slope 1 at the knee, bending over so that 1 lands well under paper white.
  const t = clamp(y.sub(film.knee).div(float(1).sub(film.knee)), 0, 1);
  const shoulder = film.knee.add(float(1).sub(film.knee).mul(t).mul(float(1).sub(film.rolloff.mul(0.5).mul(t))));
  const bent = mix(y, shoulder, step(film.knee, y));
  // Toe: the straight line would cross zero and cut everything under it to one flat black. Film bends
  // before it gets there (a hyperbola that leaves the line alone above a tenth), so night water keeps its hue.
  const line = film.black.add(float(1).sub(film.black).mul(bent));
  return line.add(sqrt(line.mul(line).add(film.toe.mul(film.toe).mul(4)))).mul(0.5);
};

const finished = Fn(() => {
  const at = uv();
  // A lens never lands red, green and blue on exactly the same point at the edge of the frame;
  // grows with the square of the distance from the centre. A third as much on dark water,
  // where every bright edge would show it.
  const from = at.sub(0.5);
  const off = from.mul(from.length().mul(film.aberration.mul(4)).mul(mix(float(1), float(0.35), studioDark)));
  // The fringe is a small difference, so it is read plainly and laid over the enlargement.
  const plain = display.sample(at).rgb.toVar() as N;
  const c0 = enlarge(at).add(vec3(display.sample(at.add(off)).r.sub(plain.r), 0, display.sample(at.sub(off)).b.sub(plain.b)));
  const graded0 = pow(clamp(c0.mul(film.slope).add(film.offset), 0, 1), film.power);
  const y = curve(graded0);
  const l = dot(y, LUMA);
  // Colour thin in the shadows, fullest in the upper middle, and thin again on the shoulder: near paper white
  // the three layers of a film are all close to spent, so a lit colour pales instead of filling up flat.
  const sat = mix(film.shadowSat, float(1), smoothstep(0, 0.35, l)).mul(mix(float(1), film.highlightSat, smoothstep(0.5, 0.74, l)))
    .mul(float(1).sub(film.bleach.mul(smoothstep(0.7, 0.93, y.r.max(y.g).max(y.b).mul(0.5).add(l.mul(0.5))))));
  const toned0 = vec3(l).add(y.sub(l).mul(sat));
  const wh = smoothstep(0, 1, clamp(l, 0, 1));
  const toned = clamp(toned0.add(SHADOW_TINT.mul(float(1).sub(wh)).mul(float(1).sub(l))).add(HIGHLIGHT_TINT.mul(wh).mul(l)), 0, 1);
  const flat = dot(toned, LUMA);
  const col = clamp(mix(vec3(flat), toned, film.saturation), 0, 1);
  const vc = from.mul(vec2(post.aspect, 1));
  const falloff = cutout ? post.vignette.mul(opened(at)) : post.vignette;
  const lit = col.mul(float(1).sub(falloff.mul(smoothstep(0.25, 1.05, length(vc).mul(1.15)))));
  // Grain: two hashes make a triangular distribution, faint, in the mid-tones only (owner: a
  // grain on the dark water reads as a woven texture). Hash without sine on small coordinates:
  // the classic sin(dot()) hash loses precision on large pixel and frame numbers and its noise
  // lines up into diagonal stripes.
  const p = (screenCoordinate as N).xy.add(post.frame.mul(vec2(97, 61))).mod(4096);
  const hash = (q: N, salt: number): N => {
    const h = fract(vec3(q.x, q.y, q.x).mul(vec3(0.1031, 0.103, 0.0973)).add(salt)).toVar();
    h.addAssign(dot(h, h.yzx.add(33.33)));
    return fract(h.x.add(h.y).mul(h.z));
  };
  const n1 = hash(p, 0), n2 = hash(p, 0.5);
  const lum = dot(lit, vec3(0.299, 0.587, 0.114));
  const amount = post.grain.mul(smoothstep(0.08, 0.35, lum).mul(float(1).sub(smoothstep(0.7, 1, lum))));
  // Dither: a step of 8 bits everywhere, or dark gradients band into stripes.
  const printed = lit.add(n1.sub(n2).mul(max(amount, 1 / 255)));
  if (!covered) return vec4(printed, 1);
  const cover = mix(max(covered.sample(at).r, opened(at)), opened(at), sheet.porthole);
  return vec4(clamp(printed, 0, 1).mul(cover), cover);
})();

const pipeline = new RenderPipeline(renderer);
pipeline.outputColorTransform = false;
pipeline.outputNode = finished;

export const moteField = motes;

const size = new Vector2();

/** Draws one frame. `dt` in seconds. */
export function renderFrame(dt: number, aoSamples?: number) {
  negativeSize();
  post.texel.value.set(1 / size.x, 1 / size.y);
  const { share } = negative;
  tileTexel.value.set(1 / Math.floor(size.x / share * (share / TILE)), 1 / Math.floor(size.y / share * (share / TILE)));
  post.aspect.value = size.x / size.y;
  post.near.value = camera.near;
  post.far.value = camera.far;
  post.tanHalf.value = Math.tan((camera.fov * Math.PI) / 360);
  const map = lamps.key.size.value as number;
  setOcclusion(aoSamples ?? OCCLUSION_TAPS[map >= 2048 ? 0 : map >= 1024 ? 1 : 2]);
  post.dt.value = Math.min(dt, 1 / 20);
  post.frame.value = (post.frame.value + 1) % 1024;

  // Autofocus on the depth of the previous frame: one frame late, which nobody can see.
  const write = focusTargets[1 - focusFlip];
  focusRead.value = focusTargets[focusFlip].texture;
  renderer.setRenderTarget(write);
  focusQuad.render(renderer);
  // Always the screen. While warm() works between frames, three leaves its own target set.
  renderer.setRenderTarget(null);
  focusFlip = 1 - focusFlip;
  focusState.value = write.texture;

  frameGate();
  pipeline.render();
  renderer.setScissorTest(false);
  // At the low tier the crevice map is drawn once and kept. In a rehearsal that one drawing may have
  // been left out, its shader still in the making: the map stayed black, and so did the picture.
  if (!occlusionTaps.value && !settled()) for (const pass of occlusionPasses) pass.textureNeedsUpdate = true;
}

let unseen: RenderTarget | undefined;
/** Draws `cast` as the scene pass would, by its own shaders, into a small picture that nobody sees. */
export function drawAside(cast: Scene, eye: PerspectiveCamera) {
  if (!unseen) (unseen = scenePass.renderTarget.clone()).setSize(32, 32);
  const inner = renderer as unknown as { _callDepth: number }, before = renderer.getRenderTarget(), { autoClear } = renderer;
  renderer.setRenderTarget(unseen);
  renderer.autoClear = true;
  // three keeps what it knows of a mesh by how deep the pass lies: the real one is asked for by the last quad.
  inner._callDepth++;
  try { renderer.render(cast, eye); } finally {
    inner._callDepth--;
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(before);
  }
}

const nothing = new Scene();

/**
 * Prepares something for the scene pass before it is shown: shaders, pipelines and textures, in
 * slices between frames. The mirrors draw to targets of the same format, so they profit too.
 */
export function warm(object: Object3D) {
  const { visible } = object;
  renderer.setRenderTarget(scenePass.renderTarget);
  // three r187 forgets to tell the context of a compilation which target it is for: glass and water, which read
  // the picture behind them, then fail on WebGL2. Drawing nothing into it, without clearing, sets it.
  const { autoClear } = renderer;
  renderer.autoClear = false;
  renderer.render(nothing, camera);
  renderer.autoClear = autoClear;
  object.visible = true;
  // The list of work is taken synchronously. Everything after that carries its own state.
  const done = renderer.compileAsync(object, camera, scene);
  object.visible = visible;
  renderer.setRenderTarget(null);
  return done.finally(() => renderer.setRenderTarget(null));
}

/** Size of the negative in pixels. */
function negativeSize(): Vector2 {
  return renderer.getDrawingBufferSize(size).multiplyScalar(negative.share).floor();
}

/** Height of the negative in pixels, for the lens (pixels per mm of sensor). */
export function frameHeight(): number {
  return negativeSize().y;
}

const paper = new Vector2(), window4 = new Vector4();
/** Nothing is drawn beyond the gate but a margin, as wide as the widest disc that can reach in. */
function frameGate() {
  const whole = gate.whole || !!cutout || (gate.left <= 0 && gate.top <= 0 && gate.right >= 1 && gate.bottom >= 1);
  const { x: w, y: h } = size, margin = Math.ceil(post.maxRadius.value) + 12;
  const left = whole ? 0 : Math.max(0, Math.floor(gate.left * w - margin)), top = whole ? 0 : Math.max(0, Math.floor(gate.top * h - margin));
  const right = whole ? w : Math.min(w, Math.ceil(gate.right * w + margin)), bottom = whole ? h : Math.min(h, Math.ceil(gate.bottom * h + margin));
  lit.from.value.set(left / w, top / h);
  lit.to.value.set(right / w, bottom / h);
  const cut = (target: RenderTarget, own: number) => {
    target.scissorTest = !whole;
    if (!whole) target.scissor.set(Math.floor(left * own), Math.floor(top * own), Math.ceil((right - left) * own) + 1, Math.ceil((bottom - top) * own) + 1);
  };
  for (const { pass, share } of passes) if (pass.width === null) cut(pass.renderTarget, share);
  for (const target of [edges._renderTargetEdges, edges._renderTargetWeights, edges._renderTargetBlend]) cut(target, 1);
  for (const scene of [scenePass, motesPass]) {
    if (whole) scene.setScissor(null as unknown as Vector4);
    else scene.setScissor(window4.set(left, top, right - left, bottom - top).divideScalar(negative.share));
  }
  // The print: the window itself, and a hair more under the edge of the sheet.
  renderer.getSize(paper);
  renderer.setScissorTest(!whole);
  if (!whole) renderer.setScissor(Math.max(0, gate.left * paper.x - 2), Math.max(0, gate.top * paper.y - 2), (gate.right - gate.left) * paper.x + 4, (gate.bottom - gate.top) * paper.y + 4);
}
