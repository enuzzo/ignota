import { Color, HalfFloatType, Mesh, OrthographicCamera, RenderTarget, Scene, SRGBColorSpace, Vector3, type Group } from 'three/webgpu';
import { isWebGPU, renderer } from '../render/stage';

const width = 320, height = 200;

/**
 * A picture of one animal of this tank, alone and in profile: for those that come out of a seed,
 * so nobody could photograph them ahead of time. One reading of the GPU, never in the frame loop.
 */
export async function portrait(group: Group): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const home = group.parent, { visible } = group, turn = group.rotation.clone(), place = group.position.clone();
  const studio = new Scene();
  const at = new Vector3(0, 0.6, 0), reach = group.scale.x * 0.56;
  const camera = new OrthographicCamera(-reach * 1.6, reach * 1.6, reach, -reach, 0.1, 30);
  camera.position.set(at.x, at.y, 12);
  const target = new RenderTarget(width, height, { samples: 0 });
  target.texture.colorSpace = SRGBColorSpace;
  target.texture.type = HalfFloatType;
  const before = renderer.getRenderTarget(), ground = renderer.getClearColor(new Color() as never).clone(), veil = renderer.getClearAlpha();
  studio.add(group);
  group.visible = true;
  group.position.copy(at);
  group.rotation.set(0, 0, 0);
  group.traverse((o) => o instanceof Mesh && (o.userData.culled = o.frustumCulled) && (o.frustumCulled = false));
  try {
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(studio, camera);
  } finally {
    renderer.setRenderTarget(before);
    renderer.setClearColor(ground as never, veil);
    group.traverse((o) => o instanceof Mesh && o.userData.culled && (o.frustumCulled = true));
    group.position.copy(place);
    group.rotation.copy(turn);
    group.visible = visible;
    if (home) home.add(group);
    else studio.remove(group);
  }
  const raw = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height)) as Uint16Array;
  target.dispose();
  const paint = canvas.getContext('2d')!, image = paint.createImageData(width, height);
  // Half floats, linear light. The rows of the older backend run upwards.
  const half = (h: number) => {
    const e = (h >> 10) & 31, f = h & 1023;
    return (h & 32768 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + f / 1024) : (2 ** -14 * f) / 1024);
  };
  const row = raw.length / height;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const from = (isWebGPU() ? y : height - 1 - y) * row + x * 4, to = (y * width + x) * 4;
    const alpha = Math.min(1, Math.max(0, half(raw[from + 3])));
    for (let c = 0; c < 3; c++) image.data[to + c] = 255 * Math.min(1, Math.max(0, half(raw[from + c]))) ** (1 / 2.2);
    image.data[to + 3] = 255 * alpha;
  }
  paint.putImageData(image, 0, 0);
  return canvas;
}
