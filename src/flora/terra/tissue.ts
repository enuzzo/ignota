import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three/webgpu';
import { LAYERS } from './weave';

/**
 * The tissues of the land: eight photographed surfaces (made for this project, tools/tissue.py)
 * in one array texture, so a single material can be bark at the foot and velvet at the lip.
 * RGB is the detail round middle grey, A its height. Until the pictures arrive every layer is
 * flat grey, which the shader reads as no detail at all.
 */
const files = import.meta.glob<string>('../tissue/*.webp', { eager: true, query: '?url', import: 'default' });
const SIZE = 512;

let shared: DataArrayTexture | null = null;

export function tissueTexture(): DataArrayTexture {
  if (shared) return shared;
  const data = new Uint8Array(SIZE * SIZE * 4 * LAYERS.length).fill(128);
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
