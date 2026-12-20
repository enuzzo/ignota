import { Box3, HalfFloatType, PerspectiveCamera, RenderTarget, Vector3, type Frustum } from 'three/webgpu';
import { texture } from 'three/tsl';
import { camera, renderer, scene } from '../render/stage';
import type { N } from '../tsl';

type Axis = 'x' | 'y' | 'z';

// Plane mirrors have a moving virtual viewpoint. For each visible
// pane, reflect the eye, its gaze and up vector. The image has opposite
// parity so only the horizontal texture coordinate is reversed.
export function reflection(axis: Axis, position: number, exterior = false) {
  const eye = new PerspectiveCamera();
  const target = new RenderTarget(2, 2, { type: HalfFloatType });
  const hit = new Box3(new Vector3(-6, -2.7, -2.5), new Vector3(6, 2.7, 2.5));
  hit.min[axis] = position - 0.024;
  hit.max[axis] = position + 0.024;
  const gaze = new Vector3();
  const map = texture(target.texture) as N;
  return {
    sample(uv: N) {
      return map.sample(uv);
    },
    draw(frustum: Frustum, high: boolean) {
      if (!frustum.intersectsBox(hit)) return;
      const size = exterior ? (high ? 768 : 463) : high ? 512 : 311;
      target.setSize(Math.round(size * Math.sqrt(camera.aspect)), Math.round(size / Math.sqrt(camera.aspect)));
      eye.aspect = camera.aspect;
      eye.fov = camera.fov;
      eye.near = 0.015;
      eye.far = exterior ? camera.far + 6 : 29;
      eye.updateProjectionMatrix();
      eye.position.copy(camera.position);
      eye.position[axis] = 2 * position - eye.position[axis];
      eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      eye.up[axis] *= -1;
      camera.getWorldDirection(gaze);
      gaze[axis] *= -1;
      eye.lookAt(gaze.add(eye.position));
      renderer.setRenderTarget(target);
      renderer.render(scene, eye);
    },
  };
}
