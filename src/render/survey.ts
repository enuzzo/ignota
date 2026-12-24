import { FloatType, NearestFilter, NoBlending, NodeMaterial, RenderTarget, type Object3D } from 'three/webgpu';
import { positionView, vec4 } from 'three/tsl';
import { camera, isWebGPU, renderer, scene } from './stage';
import { rehearse } from './rehearse';
import type { N } from '../tsl';

/**
 * How far every point of the picture lies from the lens, read back once: what a draughtsman
 * needs before the first line. Rows from the top; 0 where there is nothing.
 */
export async function survey(width: number, height: number, keep: (object: Object3D) => boolean = () => true) {
  // The measure takes several passes, and the lens may move in between.
  const lens = camera.clone();
  const target = new RenderTarget(width, height, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter });
  const plain = new NodeMaterial();
  plain.blending = NoBlending;
  // The haze of the land would write its colour over the measure.
  plain.fog = false;
  plain.colorNode = vec4((positionView as N).z.negate(), 0, 0, 1);
  await rehearse(() => {
    const hidden: Object3D[] = [];
    const cast = renderer.shadowMap.enabled, backdrop = scene.backgroundNode, colour = scene.background;
    const before = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    scene.traverse((o) => { if (o.visible && !keep(o)) { o.visible = false; hidden.push(o); } });
    renderer.shadowMap.enabled = false;
    scene.backgroundNode = null;
    scene.background = null;
    scene.overrideMaterial = plain;
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    try { renderer.render(scene, lens); } finally {
      renderer.setRenderTarget(before);
      renderer.setClearAlpha(alpha);
      scene.overrideMaterial = null;
      scene.background = colour;
      scene.backgroundNode = backdrop;
      renderer.shadowMap.enabled = cast;
      for (const o of hidden) o.visible = true;
    }
  }, undefined, true);
  const read = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height)) as Float32Array;
  const depth = new Float32Array(width * height);
  // WebGL gives the bottom row first.
  const stride = read.length / height, top = !isWebGPU();
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (top ? height - 1 - y : y) * stride + x * 4;
    depth[y * width + x] = read[i + 3] > 0 ? read[i] : 0;
  }
  target.dispose();
  plain.dispose();
  return depth;
}
