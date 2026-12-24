import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three/webgpu';
import { LAYERS } from './weave';

/**
 * The tissues of the land: eight photographed surfaces (made for this project, tools/tissue.py)
 * and one that is drawn here, in one array texture, so a single material can be bark at the foot
 * and velvet at the lip.
 * RGB is the detail round middle grey, A its height. Until the pictures arrive every layer is
 * flat grey, which the shader reads as no detail at all.
 */
const files = import.meta.glob<string>('../tissue/*.webp', { eager: true, query: '?url', import: 'default' });
const SIZE = 512;

/**
 * Cuticle: the hard skin of an insect, which no photograph of a soft skin can stand for. Smooth and
 * hard from afar; near, an engraved mesh of low domes, each the mark of one cell, and here and there
 * the puncture a bristle once stood in. Four equal quarters, since nobody can tell.
 */
function cuticle(data: Uint8Array, at: number) {
  const half = SIZE / 2, across = 8, down = 10, w = half / across, h = half / down;
  const unit = (i: number, j: number, k: number) => { const x = Math.sin(((i + across) % across) * 127.1 + ((j + down) % down) * 311.7 + k * 74.7) * 43758.5453; return x - Math.floor(x); };
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
    const j0 = Math.floor(y / h);
    let near = 9, next = 9, pit = 0;
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const shift = (j & 1) * 0.5, i0 = Math.floor(x / w - shift);
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        const d = Math.hypot(x / w - (i + 0.5 + shift + 0.34 * (unit(i, j, 1) - 0.5)), (y / h - (j + 0.5 + 0.34 * (unit(i, j, 2) - 0.5))) * h / w);
        if (d < near) { next = near; near = d; pit = +(unit(i, j, 3) < 0.07); } else if (d < next) next = d;
      }
    }
    const groove = 1 - Math.min(1, (next - near) / 0.16), hole = pit * Math.max(0, 1 - near / 0.2), rim = pit * Math.exp(-(((near - 0.24) / 0.06) ** 2));
    const high = 0.55 + 0.05 * (1 - near * near * 3) - 0.06 * groove * groove - 0.16 * hole + 0.03 * rim;
    const tone = 255 * (0.51 - 0.07 * groove * groove - 0.1 * hole);
    for (const v of [y, y + half]) for (const u of [x, x + half]) {
      const o = at + (v * SIZE + u) * 4;
      data[o] = data[o + 1] = data[o + 2] = tone; data[o + 3] = 255 * high;
    }
  }
}

let shared: DataArrayTexture | null = null;

export function tissueTexture(): DataArrayTexture {
  if (shared) return shared;
  const data = new Uint8Array(SIZE * SIZE * 4 * LAYERS.length).fill(128);
  cuticle(data, LAYERS.indexOf('shell') * SIZE * SIZE * 4);
  const t = new DataArrayTexture(data, SIZE, SIZE, LAYERS.length);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  shared = t;
  void Promise.all(LAYERS.map(async (name, layer) => {
    if (name === 'shell') return;
    const blob = await (await fetch(files[`../tissue/${name}.webp`])).blob();
    const image = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, SIZE, SIZE);
    const pixels = ctx.getImageData(0, 0, SIZE, SIZE).data;
    for (let i = 0; i < pixels.length; i += 4) pixels[i + 3] = 0.3 * pixels[i] + 0.55 * pixels[i + 1] + 0.15 * pixels[i + 2];
    data.set(pixels, layer * SIZE * SIZE * 4);
    image.close();
  })).then(() => { t.needsUpdate = true; });
  return t;
}
