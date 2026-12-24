import {
  AddEquation, Color, CustomBlending, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MaxEquation, Mesh, MeshBasicNodeMaterial, OneFactor, OrthographicCamera, QuadMesh, RenderTarget, ReverseSubtractEquation, type Scene, type WebGPURenderer,
} from 'three/webgpu';
import { exp, max, positionWorld, smoothstep, texture, uniform, userData, uv, vec2, vec4 } from 'three/tsl';
import type { N } from '../tsl';
import { shared } from '../creature/wardrobe';

/**
 * The sky a body hides from the ground under it. A lamp's shadow only takes the lamp away: under
 * a slug's foot or a petal's lip the open sky is gone too, and there a photograph goes nearly
 * black. The subject is drawn from above into a small map that holds how near the ground each
 * part of it stands; blurred copies of that map (its mips) then stand for the sky lost to a
 * touch, to a low belly and to a wide crown.
 *
 * The green of the map holds only what walks (`mesh.userData.tread`). From it a second map keeps
 * the track: where a foot or a belly pressed the floor, fading over about half a minute.
 */
const SIZE = 256;
const LAYER = 5;
const spread = uniform(1), floor = uniform(0);
const target = new RenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
const eye = new OrthographicCamera(-1, 1, 1, -1, 0, 100);
eye.up.set(0, 0, -1);
eye.layers.set(LAYER);
const map = texture(target.texture) as N;
const past = new RenderTarget(SIZE, SIZE, { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
const track = texture(past.texture) as N;
/** 1 where the walker leaves a film of slime on its track. */
export const slime = shared(uniform(0));
/** Light that comes in under an animal from the lit floor round it: shade one can see into. Plants stand closer and keep their dark foot. */
const bounce = uniform(0);

let press: MeshBasicNodeMaterial | null = null;
function pressMaterial() {
  const m = new MeshBasicNodeMaterial();
  m.side = DoubleSide;
  m.transparent = true;
  m.depthTest = m.depthWrite = false;
  m.fog = false;
  m.blending = CustomBlending;
  m.blendEquation = MaxEquation;
  m.blendSrc = m.blendDst = OneFactor;
  const near = exp(max((positionWorld as N).y.sub(floor), 0).div(spread).mul(-4.5));
  m.colorNode = (vec4 as N)(near, near.mul(userData('tread', 'float') as N), 0, 1);
  return m;
}

/** The track's two strokes: everything a little fainter, then what is pressed now. */
let fade: QuadMesh | null = null, stamp: QuadMesh | null = null;
function stroke(colour: N, equation: typeof MaxEquation | typeof ReverseSubtractEquation) {
  const m = new MeshBasicNodeMaterial();
  m.transparent = true;
  m.depthTest = m.depthWrite = false;
  m.fog = false;
  m.blending = CustomBlending;
  m.blendEquation = equation;
  m.blendEquationAlpha = AddEquation;
  m.blendSrc = m.blendDst = OneFactor;
  m.colorNode = colour;
  return new QuadMesh(m);
}

const over = (p: N): N => vec2(p.x.div(spread).mul(0.25).add(0.5), p.z.div(spread).mul(0.25).add(0.5));

/** How firmly the floor there is pressed by something that walks: now, and lately. 0 to 1. */
export const pressed = (p: N): N => smoothstep(0.55, 0.8, max(map.sample(over(p)).level(1).g, track.sample(over(p)).level(0).g)) as N;
/** Where something walked, 0 to 1: the mark it leaves on bare ground. */
export const trodden = (p: N): N => smoothstep(0.3, 0.8, track.sample(over(p)).level(0).g) as N;
/** Share of the sky left on a thing that lies on the floor, under what walks over it. */
export const treadShade = (p: N): N => {
  const touch = map.sample(over(p)).level(1.5).g, belly = map.sample(over(p)).level(3.6).g;
  return touch.mul(touch).mul(0.6).oneMinus().mul(belly.mul(0.6).oneMinus());
};

/** What a foot or a belly takes from the sun itself, close to where it touches: without it a leg stands on the picture, not on the floor. */
export const planted = (p: N): N => {
  // A claw is a texel or two wide, so its blurred copies are faint: the steps start low.
  const at = over(p), foot = map.sample(at).level(1).g, round = map.sample(at).level(2.2).g, belly = map.sample(at).level(3.4).g;
  return smoothstep(0.22, 0.75, foot).mul(0.45).oneMinus().mul(smoothstep(0.1, 0.5, round).mul(0.35).oneMinus()).mul(smoothstep(0.12, 0.6, belly).mul(0.25).oneMinus()) as N;
};

/** Share of the sky that reaches a point of the floor (world position), 0 to 1. */
export const shelter = (p: N): N => {
  const at = over(p), touch = map.sample(at).level(1.6).r, belly = map.sample(at).level(3.6).r, crown = map.sample(at).level(5.2).r;
  return max(touch.mul(touch).mul(0.72).oneMinus().mul(belly.mul(0.62).oneMinus()).mul(crown.mul(0.5).oneMinus()), 0).mul(bounce.oneMinus()).add(bounce) as N;
};

const black = new Color(0), kept = new Color();
let casters: Mesh[] = [], turn = 0, fresh = true;

/** Forgets the last subject. The next one is found by what it casts. */
export function newShelter(reach: number, lowest: number) {
  spread.value = reach;
  floor.value = lowest;
  eye.left = eye.bottom = -2 * reach;
  eye.right = eye.top = 2 * reach;
  eye.position.set(0, 50, 0);
  eye.lookAt(0, 0, 0);
  eye.updateProjectionMatrix();
  casters = [];
  bounce.value = 0;
  turn = 0;
  fresh = true;
}

/** Draws the map again, every other frame: outside the frame's own passes. */
export function drawShelter(renderer: WebGPURenderer, scene: Scene, skip: (o: Mesh) => boolean) {
  if (!casters.length) scene.traverse((o) => {
    const mesh = o as Mesh;
    if (mesh.isMesh && mesh.castShadow && !skip(mesh)) { mesh.layers.enable(LAYER); mesh.userData.tread ??= 0; if (mesh.userData.tread) bounce.value = 0.26; casters.push(mesh); }
  });
  if (turn++ % 2) return;
  // A small map: what can be drawn from fewer triangles is.
  for (const m of casters) if (m.geometry.userData.thrifty) { const { drawRange, userData } = m.geometry; m.userData.range = drawRange.start; m.geometry.setDrawRange(userData.thrifty[0], userData.thrifty[1]); }
  imprint(renderer, scene, eye, target, () => {
    for (const m of casters) if (m.geometry.userData.thrifty) { const [from, n] = m.userData.range ? m.geometry.userData.thrifty : m.geometry.userData.full; m.geometry.setDrawRange(from, n); }
    if (!fresh && !casters.some((m) => m.userData.tread)) return;
    renderer.setRenderTarget(past);
    if (fresh) { renderer.clear(); fresh = false; }
    // One step of 255 at a time, or an eight bit map would never let go.
    tread(renderer, turn % 8 === 1);
  });
}

function tread(renderer: WebGPURenderer, fading: boolean) {
  renderer.autoClear = false;
  fade ??= stroke(vec4(0, 1 / 255, 0, 0), ReverseSubtractEquation);
  stamp ??= stroke(vec4(0, map.sample(uv()).level(1).g, 0, 0), MaxEquation);
  if (fading) fade.render(renderer);
  stamp.render(renderer);
}

/** Draws from above what `eye` sees, by its height only. `after`: what else is drawn before all is put back. */
function imprint(renderer: WebGPURenderer, scene: Scene, eye: OrthographicCamera, to: RenderTarget, after?: () => void) {
  const saved = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
  const { overrideMaterial, background, environment, fogNode } = scene, backgroundNode = scene.backgroundNode;
  renderer.getClearColor(kept as never);
  renderer.setClearColor(black, 0);
  renderer.autoClear = true;
  scene.overrideMaterial = press ??= pressMaterial();
  scene.background = null; scene.backgroundNode = null; scene.fogNode = null; scene.environment = null;
  renderer.setRenderTarget(to);
  renderer.render(scene, eye);
  Object.assign(scene, { overrideMaterial, background, environment, fogNode, backgroundNode });
  after?.();
  renderer.setRenderTarget(saved);
  renderer.setClearColor(kept, alpha);
  renderer.autoClear = auto;
}

let trial: { eye: OrthographicCamera; map: RenderTarget; past: RenderTarget } | null = null;
/** Draws what stands on `layer` where nobody sees it, for the shaders of the map and of the track. */
export function tryShelter(renderer: WebGPURenderer, scene: Scene, layer: number) {
  const { eye: from, map, past: trail } = (trial ??= { eye: new OrthographicCamera(-1, 1, 1, -1, 0, 100), map: target.clone(), past: past.clone() });
  from.layers.set(layer);
  imprint(renderer, scene, from, map, () => { renderer.setRenderTarget(trail); tread(renderer, true); });
}
