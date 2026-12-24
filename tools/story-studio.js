// What the engine knows about the creature on screen, for the page that shows how it is made:
// its cage as lines registered to the photograph, and the same body in clay and as a mask.
import { Color, DirectionalLight, DoubleSide, HemisphereLight, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, RenderTarget, Scene, Vector3 } from 'three/webgpu';
import { color } from 'three/tsl';
import { renderer, scene as set } from '../src/render/stage';

const app = () => window.__ignota;
const bodies = () => { const list = []; app().creature().group.traverse((m) => { if (m.isMesh && m.visible && !m.geometry.isInstancedBufferGeometry && !m.isInstancedMesh && !m.geometry.attributes.iRoot) list.push(m); }); return list; };
export const parts = () => { const out = []; app().creature().group.traverse((m) => out.push([m.type, m.geometry?.attributes.position?.count, !!m.geometry?.isInstancedBufferGeometry, m.count, Object.keys(m.geometry?.attributes ?? {}).join(' ')])); return out; };

/** The body's own rows and columns, projected: `[part, kind, facing, points]`, in thousandths of the frame. */
export function cage() {
  const camera = app().camera(), W = innerWidth, H = innerHeight, out = [];
  const p = new Vector3(), n = new Vector3(), eye = new Vector3().setFromMatrixPosition(camera.matrixWorld);
  for (const m of bodies()) {
    const g = m.geometry, pos = g.attributes.position, nor = g.attributes.normal, buffer = pos.data?.array, stride = pos.data?.stride;
    if (!buffer || stride !== 26) continue;
    // A row starts where the angle about the body is back at zero.
    const N = pos.count, around = (i) => buffer[i * stride + 10], rows = [];
    for (let i = 0; i < N;) { let j = i + 1; while (j < N && around(j) > around(j - 1)) j++; rows.push([i, j - i]); i = j; }
    const groups = [];
    for (const r of rows) {
      const last = groups.at(-1), prev = last?.at(-1);
      const gap = prev && prev[1] === r[1] ? Math.hypot(...[0, 1, 2].map((k) => buffer[prev[0] * stride + k] - buffer[r[0] * stride + k])) : 9;
      if (last && gap < 0.4) last.push(r); else groups.push([r]);
    }
    const at = (i) => {
      p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); n.fromBufferAttribute(nor, i).transformDirection(m.matrixWorld);
      const front = n.dot(eye.clone().sub(p)) > 0; p.project(camera);
      return [Math.round((p.x + 1) / 2 * W * 10) / 10, Math.round((1 - p.y) / 2 * H * 10) / 10, front ? 1 : 0];
    };
    groups.forEach((rs, part) => {
      if (rs.length < 3) return;
      const S = rs[0][1] - 1, middle = [];
      for (const [s] of rs) { const c = [0, 0, 0]; for (let j = 0; j < S; j++) for (let k = 0; k < 3; k++) c[k] += buffer[(s + j) * stride + k] / S; p.fromArray(c).applyMatrix4(m.matrixWorld).project(camera); middle.push([Math.round((p.x + 1) / 2 * W * 10) / 10, Math.round((1 - p.y) / 2 * H * 10) / 10]); }
      out.push({ part, rows: rs.length, sides: S, middle, rings: rs.map(([s]) => Array.from({ length: S + 1 }, (_, j) => at(s + j))) });
    });
  }
  return out;
}

const target = {};
/** The body alone, in another matter. Returns a data URL of the frame. */
export async function matter(kind) {
  const camera = app().camera(), W = renderer.domElement.width, H = renderer.domElement.height, scene = new Scene();
  const material = kind === 'mask' ? new MeshBasicNodeMaterial({ color: '#fff', side: DoubleSide }) : new MeshStandardNodeMaterial({ color: '#d9d6cf', roughness: 0.92, side: DoubleSide });
  if (kind !== 'mask') { const key = new DirectionalLight('#fff', 2.6), back = new DirectionalLight('#cfe0ff', 1.1); key.position.set(-4, 9, 6); back.position.set(6, -2, -5); scene.add(key, back, new HemisphereLight('#fff', '#5a5f66', 0.9)); }
  for (const m of bodies()) { const own = material.clone(); own.positionNode = m.material.positionNode; const c = new Mesh(m.geometry, own); c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); c.matrixWorld.copy(m.matrixWorld); c.frustumCulled = false; scene.add(c); }
  target.t ??= new RenderTarget(W, H, { samples: 4 });
  const before = renderer.getRenderTarget(), clear = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha();
  renderer.setClearColor('#000', 0); renderer.setRenderTarget(target.t); await renderer.clearAsync?.(); renderer.render(scene, camera);
  const px = await renderer.readRenderTargetPixelsAsync(target.t, 0, 0, W, H);
  renderer.setRenderTarget(before); renderer.setClearColor(clear, alpha);
  const row = px.length / H, canvas = new OffscreenCanvas(W, H), x = canvas.getContext('2d'), image = x.createImageData(W, H);
  const enc = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const s = j * row + i * 4, d = (j * W + i) * 4, a = px[s + 3] / 255; for (let k = 0; k < 3; k++) image.data[d + k] = a ? enc(Math.min(1, px[s + k] / 255 / a)) : 0; image.data[d + 3] = px[s + 3]; }
  x.putImageData(image, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/png' }), bytes = new Uint8Array(await blob.arrayBuffer());
  let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}

let paper, dust;
/** The photograph on plain black or white, with or without the animal: four frames give its exact cut-out. */
export function backdrop(tone, animal = true) {
  paper ??= set.backgroundNode;
  set.backgroundNode = tone === null ? paper : color(tone);
  dust ??= set.children.filter((c) => c.isPoints || c.isSprite || (c.isMesh && c !== app().creature().group));
  for (const d of dust) d.visible = tone === null;
  app().creature().group.visible = animal;
  return set.children.map((c) => c.type + (c.visible ? '' : '-'));
}
