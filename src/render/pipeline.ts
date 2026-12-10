import { HalfFloatType, NearestFilter, NodeMaterial, QuadMesh, RenderPipeline, RenderTarget, Vector2 } from 'three/webgpu';
import {
  Fn, Loop, abs, clamp, dot, float, fract, int, length, max, min, mix, pass, renderOutput, rtt, screenCoordinate, select, sin,
  smoothstep, texture, uniform, uniformArray, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { UNIT_MM, lensUniforms } from './lens';
import { camera, renderer, scene } from './stage';
import { buildMotes } from './motes';
import type { N } from '../tsl';

/**
 * The frame, pass by pass:
 *   key shadow -> scene (HDR colour, depth) -> autofocus (1x1, on the GPU)
 *   -> depth of field at half resolution (circle of confusion from the physical lens,
 *      polygonal aperture, highlights unclamped) -> composite
 *   -> motes (each draws its own defocus disc) -> vignette -> tone map -> FXAA -> grain.
 */

/** Most taps the depth of field can take (the tiers use fewer). */
const MAX_TAPS = 64;
/** Focus is stored as an offset from the camera's distance to the subject, over this range (world units). */
const FOCUS_RANGE = 12;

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
  halfTexel: uniform(new Vector2(1 / 640, 1 / 360)),
  aspect: uniform(1.6),
  grain: uniform(0.035),
  vignette: uniform(0.28),
  frame: uniform(0),
};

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
  const nearest = float(1e6).toVar(), sum = float(0).toVar(), count = float(0).toVar();
  // A small cross of samples round the point: the nearest surface counts most, so the front
  // of a hairy subject is sharp rather than its average.
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
    const at = (post.focusPoint as N).add(vec2(x, y).mul(vec2(0.012).div(vec2(post.aspect, 1))));
    const raw = sceneDepthRaw.sample(vec2(at.x, float(1).sub(at.y))).r;
    const hit = raw.lessThan(0.9999);
    const d = distanceFromDepth(raw);
    nearest.assign(select(hit, min(nearest, d), nearest));
    sum.addAssign(select(hit, d, 0));
    count.addAssign(select(hit, 1, 0));
  }
  const found = count.greaterThan(0.5);
  const seen = nearest.mul(0.7).add(sum.div(max(count, 1)).mul(0.3));
  // Nothing but backdrop under the point: hold the focus where it is.
  const target = select(found, clamp(seen.sub(post.subjectDistance).div(FOCUS_RANGE), -1, 1), state.x);
  const stiffness = float(11);
  const accel = target.sub(state.x).mul(stiffness.mul(stiffness)).sub(state.y.mul(stiffness.mul(2)));
  const speed = state.y.add(accel.mul(post.dt));
  return vec4(state.x.add(speed.mul(post.dt)), speed, 0, 1);
})();
const focusQuad = new QuadMesh(focusMaterial);
let focusFlip = 0;

/** Focus distance in world units, as the shaders see it. */
const focusDistance = (): N => post.subjectDistance.add(focusState.sample(vec2(0.5)).x.mul(FOCUS_RANGE));

// ----- circle of confusion ----------------------------------------------------------------

/**
 * Signed radius of the circle of confusion, in full-resolution pixels, for a surface at view
 * distance `d` (world units): negative in front of the focus, positive behind.
 * Thin lens: diameter on the sensor c = f^2 (d - s) / (N d (s - f)), all in mm.
 */
export const cocRadius = (d: N): N => {
  const s = focusDistance();
  const diameter = lensUniforms.f2n.mul(d.sub(s)).div(d.mul(s.mul(UNIT_MM).sub(lensUniforms.focal)));
  return diameter.mul(lensUniforms.pixelsPerMm).mul(0.5);
};

// ----- depth of field ---------------------------------------------------------------------

/** Taps of the gather: points of the aperture's shape, unit radius. Rebuilt when the lens changes. */
const kernel = uniformArray(Array.from({ length: MAX_TAPS }, () => new Vector2()));

/**
 * Lays `taps` points evenly over the opening of the diaphragm: a polygon of `blades` sides,
 * rounded as the blades retract. Out-of-focus highlights take this shape.
 */
export function shapeAperture(taps: number, blades: number, roundness: number) {
  const points = kernel.array as Vector2[];
  const sector = (Math.PI * 2) / blades;
  for (let i = 0; i < MAX_TAPS; i++) {
    const r = Math.sqrt((i + 0.5) / taps), a = i * 2.39996323 + 0.4;
    const local = ((a % sector) + sector) % sector;
    const edge = Math.cos(sector / 2) / Math.cos(local - sector / 2);
    const scale = edge + (1 - edge) * roundness;
    points[i].set(Math.cos(a) * r * scale, Math.sin(a) * r * scale);
  }
  post.taps.value = Math.min(taps, MAX_TAPS);
}

// Half resolution: colour averaged over 2x2 pixels by the sampler, and the signed radius of
// confusion in half-resolution pixels.
const half = rtt(Fn(() => {
  const at = uv();
  const d = distanceFromDepth(depth.sample(at).r);
  const radius = clamp(cocRadius(d).mul(0.5), post.maxRadius.negate(), post.maxRadius);
  return vec4(colour.sample(at).rgb, radius);
})()).setResolutionScale(0.5) as N;

// Tiles: the largest circle of confusion of the subject in each block of 4x4 half-resolution
// pixels, then spread to the blocks it can reach. The gather below sizes its kernel to this,
// so all its taps land where there is something to gather: a slightly soft edge gets as many
// useful taps as a wide blur, and empty backdrop gets none.
const TILE = 4;
const TILE_REACH = 8;
const tileTexel = uniform(new Vector2(1 / 160, 1 / 90));

const tiles = rtt(Fn(() => {
  const at = uv();
  const most = float(0).toVar();
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const p = at.add(vec2(x - 1.5, y - 1.5).mul(post.halfTexel));
    const solid = depth.sample(p).r.lessThan(0.9999);
    most.assign(max(most, select(solid, abs(half.sample(p).a), 0)));
  }
  return vec4(most, 0, 0, 1);
})()).setResolutionScale(0.5 / TILE) as N;

const spreadTiles = (source: N, direction: [number, number]) => rtt(Fn(() => {
  const at = uv();
  const most = float(0).toVar();
  for (let i = -TILE_REACH; i <= TILE_REACH; i++) {
    const far = source.sample(at.add(vec2(direction[0] * i, direction[1] * i).mul(tileTexel))).r;
    // A disc only matters to the blocks it can reach.
    most.assign(max(most, select(far.greaterThan((Math.abs(i) - 1) * TILE), far, 0)));
  }
  return vec4(most, 0, 0, 1);
})()).setResolutionScale(0.5 / TILE) as N;

const reach = spreadTiles(spreadTiles(tiles, [1, 0]), [0, 1]);

// The gather, written as a scatter: a tap only counts if its own disc reaches this pixel,
// and weighs the area it stands for over the area of its disc. A bright point therefore
// spreads its light over its disc, whole and unclipped, and sharp edges take nothing from
// the blur behind them.
const gathered = rtt(Fn(() => {
  const at = uv();
  const centre = half.sample(at);
  const here = abs(centre.a);
  // The widest disc of the subject that can reach this pixel bounds the kernel.
  const around = reach.sample(at).r.mul(1.15);
  const radius = max(around, 1);
  const cell = radius.mul(radius).div(float(post.taps));
  const weightHere = cell.div(max(here.mul(here), cell));
  const sum = vec3(centre.rgb.mul(weightHere)).toVar();
  const total = float(weightHere).toVar();
  const front = float(0).toVar();
  Loop({ start: int(0), end: select(around.lessThan(0.4), int(0), post.taps), type: 'int', condition: '<' }, ({ i }: { i: N }) => {
    const offset = (kernel.element(i) as N).mul(radius);
    const tap = half.sample(at.add(offset.mul(post.halfTexel)));
    const far = length(offset);
    const behind = tap.a.greaterThan(centre.a);
    const own = abs(tap.a);
    // What lies behind this pixel is hidden by it as far as this pixel is sharp.
    const spread = select(behind, min(own, here), own);
    const edge = max(radius.mul(0.12), 0.7);
    const weight = smoothstep(far.sub(edge), far.add(edge), spread).mul(cell.div(max(spread.mul(spread), cell)));
    sum.addAssign(tap.rgb.mul(weight));
    total.addAssign(weight);
    front.addAssign(select(behind, 0, weight.mul(smoothstep(here.add(0.5), here.add(2), own))));
  });
  // How much of the blurred picture replaces the sharp one: all of it where this pixel is
  // itself out of focus, and as much as the soft foreground covers elsewhere.
  const cover = max(smoothstep(0.35, 1.1, here), clamp(front.div(total).mul(2.5), 0, 1));
  return vec4(sum.div(total), cover);
})()).setResolutionScale(0.5) as N;

const focused = Fn(() => {
  const at = uv();
  // Four taps round the point soften what the sparse gather leaves between its taps.
  const o = (post.halfTexel as N).mul(0.5);
  const blurred = gathered.sample(at.add(o)).add(gathered.sample(at.sub(o)))
    .add(gathered.sample(at.add(vec2(o.x, o.y.negate())))).add(gathered.sample(at.add(vec2(o.x.negate(), o.y)))).mul(0.25);
  return mix(colour.sample(at).rgb, blurred.rgb, blurred.a);
})();

// ----- motes, grade -----------------------------------------------------------------------

const motes = buildMotes({ sceneDepth: depth, distanceFromDepth, cocRadius });
const motesPass = pass(motes.scene, camera);
const motesColour = motesPass.getTextureNode('output') as N;

const graded = Fn(() => {
  const at = uv();
  const lit = (focused as N).add(motesColour.sample(at).rgb);
  const fromCentre = length(at.sub(0.5).mul(vec2(post.aspect, 1)).div(max(post.aspect, 1)));
  return vec4(lit.mul(float(1).sub(post.vignette.mul(smoothstep(0.25, 0.95, fromCentre)))), 1);
})();

const display = fxaa(renderOutput(graded)) as N;

const finished = Fn(() => {
  const c = display.rgb;
  // Grain: two hashes make a triangular distribution; strongest in the mid-tones, as on film.
  const p = (screenCoordinate as N).xy.add(post.frame.mul(vec2(17.13, 31.71)));
  const n1 = fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453));
  const n2 = fract(sin(dot(p, vec2(39.3468, 11.135))).mul(24634.6345));
  const luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  const amount = post.grain.mul(luma.mul(float(1).sub(luma)).mul(2.6).add(0.35));
  return vec4(c.add(n1.sub(n2).mul(amount)), 1);
})();

const pipeline = new RenderPipeline(renderer);
pipeline.outputColorTransform = false;
pipeline.outputNode = finished;

export const moteField = motes;

const size = new Vector2();

/** Draws one frame. `dt` in seconds. */
export function renderFrame(dt: number) {
  renderer.getDrawingBufferSize(size);
  post.halfTexel.value.set(1 / Math.floor(size.x * 0.5), 1 / Math.floor(size.y * 0.5));
  tileTexel.value.set(1 / Math.floor((size.x * 0.5) / TILE), 1 / Math.floor((size.y * 0.5) / TILE));
  post.aspect.value = size.x / size.y;
  post.near.value = camera.near;
  post.far.value = camera.far;
  post.dt.value = Math.min(dt, 1 / 20);
  post.frame.value = (post.frame.value + 1) % 1024;

  // Autofocus on the depth of the previous frame: one frame late, which nobody can see.
  const write = focusTargets[1 - focusFlip];
  focusRead.value = focusTargets[focusFlip].texture;
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(write);
  focusQuad.render(renderer);
  renderer.setRenderTarget(previous);
  focusFlip = 1 - focusFlip;
  focusState.value = write.texture;

  pipeline.render();
}

/** Frame size in pixels, for the lens (pixels per mm of sensor). */
export function frameHeight(): number {
  return renderer.getDrawingBufferSize(size).y;
}
