import { LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture } from 'three/webgpu';
import { texture } from 'three/tsl';
import type { N } from '../tsl';

// A specimen plate is one lateral study of a fish, spread flat. The same picture
// carries the pigment, the relief of the scales and the outline of every fin, so a
// body and its livery can never disagree. tools/specimen.py measures the plates.
// Lengths are in body lengths: u runs aft from the snout, y upwards from the axis.
export type Rib = number[]; // root u, y, an optional bend u, y, then margin u, y
export interface Plate {
  unit: number;
  snout: [px: number, py: number];
  eye: [u: number, y: number, radius: number];
  gill: number;
  cover?: [aft: number, tilt: number, bow: number]; // free edge of the painted gill cover, u = aft + tilt h - bow h h
  matte?: number; // share of the skin that is pigment without mirrors, 0 to 1
  neon?: number; // extra light from its blue marks
  clear?: number; // the flesh is partly see-through, as its relief says
  dense?: number; // black fins that no light crosses
  vary?: number; // spread of tone between animals of a plain species, 1 by default
  // The lips in profile, from the front of the mouth to the forehead and to the chin, the corner of the
  // mouth and how thick each lip is. A sucker mouth lies under the head and has none.
  mouth?: { corner: [u: number, y: number]; lips: [upper: number, lower: number]; upper: [u: number, y: number][]; lower: [u: number, y: number][] };
  nostril?: [u: number, y: number];
  // Cross section of the head, as exponents: lower is squarer. Width of the mouth, as a share of the head.
  // Feelers round the mouth: root in profile, length, angle down from straight ahead, angle outwards, thickness.
  barbels?: [u: number, y: number, long: number, dip: number, splay: number, thick: number][];
  skull?: { crown?: number; throat?: number; gape?: number };
  at: number[];
  upper: number[];
  lower: number[];
  dorsal: Rib[][];
  adipose?: Rib[];
  anal: Rib[];
  caudal: Rib[];
  pelvic?: Rib[];
  pectoral: {
    base: [number, number];
    half: number;
    reach: number;
    length: number;
    at: number;
    rays: [angle: number, length: number][];
    glass?: [r: number, g: number, b: number, veil: number]; // a clear fin: tint and strength of its film
  };
}

export const sheet = { width: 1536, height: 1024 };
const files = import.meta.glob<Plate>('./specimens/*.json', { eager: true, import: 'default' });
const plates = new Map(Object.entries(files).map(([path, plate]) => [path.slice(12, -5), plate]));
export const plateOf = (id: string) => plates.get(id);

// The thirteen stations shared with the older lofts, in thousandths.
export const stations = [0, 0.012, 0.04, 0.09, 0.15, 0.22, 0.32, 0.43, 0.55, 0.66, 0.73, 0.785, 0.817];
export function measure(plate: Plate, girth: number[]) {
  const sample = (values: number[], u: number) => {
    let i = 0;
    while (i < plate.at.length - 2 && u > plate.at[i + 1]) i++;
    const t = Math.min(1, (u - plate.at[i]) / (plate.at[i + 1] - plate.at[i]));
    return 1000 * (values[i] + (values[i + 1] - values[i]) * t);
  };
  return {
    upper: stations.map((u) => sample(plate.upper, u)),
    lower: stations.map((u) => sample(plate.lower, u)),
    girth,
    eye: [...plate.eye],
    hinge: plate.gill,
  };
}

// Pictures load twice. While the splash covers the tank, at 640 pixels: a sixth of the weight, and as much as a fish
// seen through the glass can show. Then the full ones, one after the other, while the tank already swims. Small
// screens keep two thirds of those: there a fish never fills enough pixels to show the difference.
const pending = new Map<string, Promise<unknown>>();
const compact = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 600;
async function plate(file: string, full: boolean) {
  const reply = await fetch(`${import.meta.env.BASE_URL}aquarium/skin/${full ? '' : 'light/'}${file}.avif`, full ? { priority: 'low' } as RequestInit : undefined);
  if (!reply.ok) throw new Error(`Skin ${file}: ${reply.status}`);
  return createImageBitmap(await reply.blob(), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
    ...(full && compact ? { resizeWidth: 1024, resizeHeight: 683, resizeQuality: 'high' as const } : {}),
  });
}
function picture(id: string, colour: boolean) {
  const map = new Texture();
  map.flipY = false;
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = 8;
  if (colour) map.colorSpace = SRGBColorSpace;
  if (typeof createImageBitmap === 'function') {
    const file = id + (colour ? '' : '-relief');
    const wear = async (full: boolean) => {
      const image = await plate(file, full), worn = map.image as ImageBitmap | null;
      // Another size is another texture on the graphics card.
      if (worn) map.dispose();
      map.image = image;
      map.needsUpdate = true;
      worn?.close?.();
    };
    const both = Promise.all([pending.get(id), wear(false)]);
    both.catch(() => skins.delete(id));
    pending.set(id, both);
    // One that does not arrive leaves the light one where it is.
    both.then(() => calm).then(() => (refining = refining.then(() => wear(true)).then(rest, () => {})), () => {});
  }
  return texture(map) as N;
}
let refining: Promise<unknown> = Promise.resolve();
const rest = () => new Promise((done) => setTimeout(done, 60));
let refine = () => {};
const calm = new Promise<void>((done) => (refine = done));
/** The tank is on the screen: from now on the full plates may come. Resolves when those asked for so far are worn. */
export const refineSkins = async () => {
  refine();
  await Promise.all(pending.values());
  await rest();
  return refining;
};
const skins = new Map<string, { pigment: N; relief: N }>();
export function skinOf(id: string) {
  let skin = skins.get(id);
  if (!skin) {
    pending.delete(id);
    skins.set(id, (skin = { pigment: picture(id, true), relief: picture(id, false) }));
  }
  return skin;
}
export const skinsReady = () => Promise.all(pending.values());
/** One species, for a tank that is already running. A skin that failed is fetched again next time. */
export const skinReady = (id: string) => pending.get(id);
