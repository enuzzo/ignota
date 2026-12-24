// One animal alone on nothing: the mesh and the skin that swim in the tank, in true profile
// under even light. Rendered in linear light with coverage, so its edges hold no backdrop.
// Called by aquarium-portraits.mjs through Vite.
import { DataUtils, HalfFloatType, OrthographicCamera, RenderTarget, Scene, Vector3, WebGPURenderer } from 'three/webgpu';
import { freshwater, linesOf, marine } from '../src/aquarium/species';
import { lamp, sea, seconds } from '../src/aquarium/light';
import { species } from '../src/aquarium/school';
import { skinsReady } from '../src/aquarium/specimen';
import { batch } from '../src/aquarium/grazers/batch';
import { Limbs } from '../src/aquarium/grazers/limbs';
import { caridina } from '../src/aquarium/grazers/caridina';
import { nocturne } from '../src/aquarium/nature/nocturne';
import { planorbella } from '../src/aquarium/grazers/planorbella';

const width = 640, height = 400, fine = 4, margin = 10;
const tetras = ['cardinal', 'rummy', 'ember'];
export const everyone = [...tetras, ...freshwater.map((f) => f.id), ...marine.map((f) => f.id), 'shrimp', 'snails'];
export const nocturnal = tetras;

const half = Float32Array.from({ length: 65536 }, (_, i) => DataUtils.fromHalfFloat(i));
const encode = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
// The tone curve of the tank (Khronos neutral), on colours freed from their coverage.
function develop(c) {
  const low = Math.min(...c), offset = low < 0.08 ? low - 6.25 * low * low : 0.04;
  const v = c.map((x) => x - offset), peak = Math.max(...v), start = 0.76;
  if (peak < start) return v;
  const d = 1 - start, top = 1 - (d * d) / (peak + d - start), g = 1 - 1 / (0.15 * (peak - top) + 1);
  return v.map((x) => ((x * top) / peak) * (1 - g) + top * g);
}

function fish(scene, id) {
  // A line of a species is asked for by the name of its plate.
  const model = [...freshwater, ...marine].flatMap(linesOf).find((f) => (f.plate ?? f.id) === id);
  const b = species(4821, 6, scene, model ? 'rummy' : id, model);
  b.mesh.geometry = b.meshes[3];
  b.mesh.count = 1;
  return {
    mesh: b.mesh,
    // Straight, at rest, fins open. Average traits: this is the species, not one odd animal.
    pose(x, y, scale) {
      b.poses.array.set([x, y, 0, scale, 0, 0, 0, 1, 0.54, 0.68, 0, 0.72, 0.5, 0.5, 0.5, 0.38, 0, 0, 0, 0, 0.7, 0.7]);
      b.poses.needsUpdate = true;
    },
  };
}
function grazer(scene, id) {
  const shrimp = id === 'shrimp', b = batch((shrimp ? caridina : planorbella)(true), 1, shrimp);
  scene.add(b.mesh);
  return {
    mesh: b.mesh,
    pose(x, y, length) {
      b.reset();
      const o = { point: new Vector3(x, y, 0), forward: new Vector3(1, 0, 0), up: new Vector3(0, 1, 0), right: new Vector3(0, 0, 1),
        length, time: 0.4, gait: 0.9, pace: 0.35, forage: 0.6, variant: 0.5, dye: 0.5 };
      // A shrimp stands on its feet: let it settle for two seconds on level ground, always the same ones.
      if (shrimp) {
        o.limbs = new Limbs(Object.assign(o, { site: { kind: 'sand', height: () => y }, phase: 0, flight: -1 }));
        for (o.time = 0; o.time < 2; o.time += 1 / 60) o.limbs.step(1 / 60);
      }
      b.append(o, 1);
      b.send();
    },
  };
}

export async function studio(night) {
  if (night) nocturne('ryuboku');
  const renderer = new WebGPURenderer({ antialias: true });
  await renderer.init();
  if (!renderer.backend.isWebGPUBackend) throw new Error('Portraits need WebGPU');
  renderer.setClearColor(0, 0);
  const W = width * fine, H = height * fine;
  const target = new RenderTarget(W, H, { type: HalfFloatType, samples: 4 });
  const scene = new Scene(), camera = new OrthographicCamera(-width / 400, width / 400, height / 400, -height / 400, 0.01, 10);
  camera.position.z = 3;
  lamp.value.setScalar(2.85);
  sea.value.setScalar(0.22);
  seconds.value = 0;
  async function expose(sitter, x, y, scale) {
    sitter.pose(x, y, scale);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    return renderer.readRenderTargetPixelsAsync(target, 0, 0, W, H);
  }
  // Where the animal really is: moving limbs and clear hems are not in the bounding box.
  function extent(data) {
    let l = W, r = 0, t = H, b = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if (half[data[4 * (y * W + x) + 3]] > 0.06) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    return { l, r, t, b };
  }
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  return async (id) => {
    const sitter = id === 'shrimp' || id === 'snails' ? grazer(scene, id) : fish(scene, id);
    await skinsReady();
    await renderer.compileAsync(scene, camera);
    const first = 1.05, view = extent(await expose(sitter, 0, 0, first)), px = 200 * fine;
    if (view.r <= view.l || !view.l || !view.t || view.r === W - 1 || view.b === H - 1) throw new Error('Cannot frame ' + id + JSON.stringify(view));
    const grow = Math.min((W - 2 * margin * fine) / (view.r - view.l), (H - 2 * margin * fine) / (view.b - view.t));
    const cx = ((view.l + view.r) / 2 - W / 2) / px, cy = (H / 2 - (view.t + view.b) / 2) / px;
    const data = await expose(sitter, -cx * grow, -cy * grow, first * grow);
    const image = new ImageData(width, height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0, 0];
      for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) {
        const k = 4 * ((y * fine + j) * W + x * fine + i);
        for (let c = 0; c < 4; c++) sum[c] += half[data[k + c]];
      }
      const a = Math.min(1, sum[3] / fine ** 2), k = 4 * (y * width + x);
      if (a < 0.004) continue;
      const colour = develop([0, 1, 2].map((c) => Math.max(0, sum[c] / sum[3])));
      for (let c = 0; c < 3; c++) image.data[k + c] = encode(Math.min(1, Math.max(0, colour[c])));
      image.data[k + 3] = 255 * a;
    }
    canvas.getContext('2d').putImageData(image, 0, 0);
    scene.remove(sitter.mesh);
    return canvas.toDataURL('image/png').split(',')[1];
  };
}
