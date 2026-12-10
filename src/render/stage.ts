import { ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, PCFShadowMap, PMREMGenerator, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
import { mix, screenUV, smoothstep, uniform, vec2 } from 'three/tsl';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Palette } from '../creature/palette';
import type { N } from '../tsl';

/**
 * The stage: renderer, scene, camera and the studio's lights. The studio is fixed in the
 * world: walking round the subject changes how it is lit, and shadows stay where they are.
 */
const query = new URLSearchParams(location.search);

export const renderer = new WebGPURenderer({ antialias: false, forceWebGL: query.has('webgl'), powerPreference: 'high-performance' });
export const scene = new Scene();
export const camera = new PerspectiveCamera(10, 1, 1, 400);

/** The key: the light of the picture. High, to one side, a little in front. */
export const key = new DirectionalLight(0xfff1e2, 2.3);
/** The rim: behind the subject, it outlines it and glows through thin flesh. No shadow. */
export const rim = new DirectionalLight(0xe8f0ff, 2.6);
/** What the room gives back: a little from above, less from below. */
export const fill = new HemisphereLight(0xffffff, 0x8a8078, 0.35);

const backdrop = { centre: uniform(new Color()), edge: uniform(new Color()) };

export async function initStage(container: HTMLElement) {
  await renderer.init();
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  container.appendChild(renderer.domElement);

  key.position.set(-5, 8, 5.5);
  key.castShadow = true;
  key.shadow.bias = -0.0015;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  rim.position.set(4, 3.5, -8);
  scene.add(key, key.target, rim, rim.target, fill);

  // Soft reflections for the wet film on the flesh.
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.28;
  pmrem.dispose();

  // The backdrop: lit from the key's side, falling off across the frame.
  const from = (screenUV as N).sub(vec2(0.22, 0.12)).length();
  scene.backgroundNode = mix(backdrop.centre, backdrop.edge, smoothstep(0.05, 1.05, from));
}

/** True when the renderer runs on WebGPU, false on the WebGL2 fallback. */
export const isWebGPU = () => (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;

/** Fits the key's shadow to a subject of radius `reach`, at `size` texels a side. */
export function fitShadow(reach: number, size: number) {
  const cam = key.shadow.camera;
  cam.left = cam.bottom = -reach;
  cam.right = cam.top = reach;
  cam.near = 0.5;
  cam.far = key.position.length() + reach * 2;
  cam.updateProjectionMatrix();
  if (key.shadow.mapSize.x !== size) {
    key.shadow.mapSize.set(size, size);
    key.shadow.map?.dispose();
    key.shadow.map = null;
  }
}

export function setStudio(palette: Palette) {
  backdrop.centre.value.copy(palette.backdrop);
  backdrop.edge.value.copy(palette.backdropEdge);
  // Against black the key works almost alone; a pale room gives more light back.
  fill.intensity = palette.night ? 0.16 : 0.5;
  fill.color.copy(palette.backdrop).lerp(new Color(1, 1, 1), 0.5);
  scene.environmentIntensity = palette.night ? 0.2 : 0.34;
  rim.intensity = palette.night ? 2.2 : 1.5;
}
