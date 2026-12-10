import { BackSide, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicNodeMaterial, NeutralToneMapping, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, WebGPURenderer } from 'three/webgpu';
import { mix, mx_noise_float, normalWorld, screenUV, smoothstep, time, uniform, vec2, vec3 } from 'three/tsl';
import type { Palette } from '../creature/palette';
import { softShadow, softShadowFilter } from './softShadow';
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
export const key = new DirectionalLight(0xfff1e2, 5.2);
/** The rim: behind the subject, it outlines it and glows through thin flesh. It casts its
 * own shadow: an unshadowed back light turns into a flat grey fill. */
export const rim = new DirectionalLight(0xfffaf2, 2.3);
/** What the floor gives back in the dark studio: nothing from above, a warm grey from below.
 * The pale studio has none: its soft box and walls (the environment) are the only fill, so the
 * shadow side falls to about a tenth of the lit side and forms model. */
export const fill = new HemisphereLight(0x000000, 0x8a8078, 0);

const backdrop = { centre: uniform(new Color()), edge: uniform(new Color()) };

export async function initStage(container: HTMLElement) {
  await renderer.init();
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  container.appendChild(renderer.domElement);

  key.position.set(-5, 8, 5.5);
  key.castShadow = true;
  key.shadow.bias = -0.0015;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  (key.shadow as unknown as { filterNode: unknown }).filterNode = softShadowFilter;
  rim.position.set(4, 3.5, -8);
  rim.castShadow = true;
  rim.shadow.bias = -0.0015;
  rim.shadow.normalBias = 0.03;
  rim.shadow.radius = 4;
  rim.shadow.mapSize.set(1024, 1024);
  scene.add(key, key.target, rim, rim.target, fill);

  // Reflections come from a studio built to match the lights: a large soft box on the key's
  // side, two thin strips behind, a dome graded from dark below to grey above. A room with
  // small bright windows put plastic glints on the flesh.
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studioScene(), 0.03).texture;
  scene.environmentIntensity = 0.4;
  pmrem.dispose();

  // The backdrop: lit from the key's side and from above, falling off across the frame, and
  // never perfectly smooth: far out of focus, distant shapes leave broad, faint patches of
  // light and shade that drift very slowly.
  const at = screenUV as N;
  const from = at.sub(vec2(0.22, 0.12)).length();
  const base = mix(backdrop.centre, backdrop.edge, smoothstep(0.05, 1.05, from));
  const drift = (time as N).mul(0.012);
  const patches = mx_noise_float(vec3(at.x.mul(1.3), at.y.mul(0.9), drift)).mul(0.6)
    .add(mx_noise_float(vec3(at.x.mul(2.9).add(7), at.y.mul(2.1), drift.mul(1.7))).mul(0.4));
  const above = smoothstep(0.55, 0, at.y).mul(0.1);
  scene.backgroundNode = base.mul(patches.mul(0.32).add(1).add(above));
}

function studioScene(): Scene {
  const studio = new Scene();
  const dome = new MeshBasicNodeMaterial({ side: BackSide });
  dome.colorNode = mix(new Color(0.015, 0.015, 0.018), new Color(0.22, 0.22, 0.23), smoothstep(-0.6, 0.9, (normalWorld as N).y));
  studio.add(new Mesh(new SphereGeometry(30, 32, 16), dome));
  const panel = (w: number, h: number, level: number, at: [number, number, number]) => {
    const m = new MeshBasicNodeMaterial();
    m.color = new Color(level, level * 0.97, level * 0.93);
    const mesh = new Mesh(new PlaneGeometry(w, h), m);
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  };
  panel(14, 10, 3.2, [-12, 15, 13]); // soft box, on the key's side
  panel(26, 7, 0.35, [16, -2, 10]); // fill card, opposite
  panel(1.6, 18, 2.2, [11, 4, -17]); // rim strips, behind
  panel(1.6, 18, 1.4, [-13, 4, -15]);
  return studio;
}

/** True when the renderer runs on WebGPU, false on the WebGL2 fallback. */
export const isWebGPU = () => (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;

/** Fits the key's and the rim's shadows to a subject of radius `reach`; the key gets `size`
 * texels a side, the rim half (its shadow is seen only through thin parts and at the edge). */
export function fitShadow(reach: number, size: number) {
  for (const [light, texels] of [[key, size], [rim, Math.max(512, size / 2)]] as const) {
    const cam = light.shadow.camera;
    cam.left = cam.bottom = -reach;
    cam.right = cam.top = reach;
    cam.near = 0.5;
    cam.far = light.position.length() + reach * 2;
    cam.updateProjectionMatrix();
    if (light === key) {
      // A blocker-search step is an eighth of the subject's radius; the soft box's penumbra
      // grows about a third as fast as the gap that casts it.
      softShadow.step.value = (reach * 0.125) / (cam.far - cam.near);
      const texelsPerUnit = texels / (2 * reach);
      softShadow.spread.value = reach * 0.125 * 0.33 * texelsPerUnit;
      softShadow.most.value = Math.max(4, texels / 128);
      softShadow.least.value = Math.max(1, texels / 1536);
    }
    if (light.shadow.mapSize.x !== texels) {
      light.shadow.mapSize.set(texels, texels);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
  }
}

export function setStudio(palette: Palette) {
  backdrop.centre.value.copy(palette.backdrop);
  backdrop.edge.value.copy(palette.backdropEdge);
  // Light ratios as a studio photographer sets them: the key carries the picture. On black
  // the key is pushed and the rim kept thin, so fronts read lit instead of edges glowing.
  key.intensity = palette.night ? 7.2 : 5.2;
  rim.intensity = palette.night ? 1.3 : 2.3;
  fill.intensity = palette.night ? 0.9 : 0;
  scene.environmentIntensity = palette.night ? 0.25 : 0.45;
}
