import {
  Color, CustomBlending, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MaxEquation, Mesh, MeshBasicNodeMaterial, OneFactor, OrthographicCamera, RenderTarget, type Scene, type WebGPURenderer,
} from 'three/webgpu';
import { exp, max, positionWorld, texture, uniform, vec2, vec4 } from 'three/tsl';
import type { N } from '../tsl';

/**
 * The sky a body hides from the ground under it. A lamp's shadow only takes the lamp away: under
 * a slug's foot or a petal's lip the open sky is gone too, and there a photograph goes nearly
 * black. The subject is drawn from above into a small map that holds how near the ground each
 * part of it stands; blurred copies of that map (its mips) then stand for the sky lost to a
 * touch, to a low belly and to a wide crown.
 */
const SIZE = 128;
const LAYER = 5;
const spread = uniform(1), floor = uniform(0);
const target = new RenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
const eye = new OrthographicCamera(-1, 1, 1, -1, 0, 100);
eye.up.set(0, 0, -1);
eye.layers.set(LAYER);
const map = texture(target.texture) as N;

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
  m.colorNode = vec4(exp(max((positionWorld as N).y.sub(floor), 0).div(spread).mul(-4.5)), 0, 0, 1);
  return m;
}

/** Share of the sky that reaches a point of the floor (world position), 0 to 1. */
export const shelter = (p: N): N => {
  const at = vec2(p.x.div(spread).mul(0.25).add(0.5), p.z.div(spread).mul(0.25).add(0.5));
  const touch = map.sample(at).level(1).r, belly = map.sample(at).level(2.6).r, crown = map.sample(at).level(4.2).r;
  return touch.mul(touch).mul(0.72).oneMinus().mul(belly.mul(0.62).oneMinus()).mul(crown.mul(0.5).oneMinus());
};

const black = new Color(0), kept = new Color();
let casters: Mesh[] = [], turn = 0;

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
  turn = 0;
}

/** Draws the map again, every other frame: outside the frame's own passes. */
export function drawShelter(renderer: WebGPURenderer, scene: Scene, skip: (o: Mesh) => boolean) {
  if (!casters.length) scene.traverse((o) => {
    const mesh = o as Mesh;
    if (mesh.isMesh && mesh.castShadow && !skip(mesh)) { mesh.layers.enable(LAYER); casters.push(mesh); }
  });
  if (turn++ % 2) return;
  const saved = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
  const { overrideMaterial, background, environment, fogNode } = scene, backgroundNode = scene.backgroundNode;
  renderer.getClearColor(kept as never);
  renderer.setClearColor(black, 0);
  renderer.autoClear = true;
  scene.overrideMaterial = press ??= pressMaterial();
  scene.background = null; scene.backgroundNode = null; scene.fogNode = null; scene.environment = null;
  renderer.setRenderTarget(target);
  renderer.render(scene, eye);
  Object.assign(scene, { overrideMaterial, background, environment, fogNode, backgroundNode });
  renderer.setRenderTarget(saved);
  renderer.setClearColor(kept, alpha);
  renderer.autoClear = auto;
}
