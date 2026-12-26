import list from './stills.json';

/** The stills of the page, taken from the engine by tools/story-stills.mjs: each animal in the very pose it is born in. */
export interface Still { seed: number; name: string; page: string; ink: string; widths: number[]; box?: number[]; size?: number[]; beats?: number[]; circle?: { of: number[]; at: number[] } }
export const stills = list as Record<string, Still>;
export const FIRST = stills.first.seed, SHELL = stills.shell.seed, MEDUSA = stills.medusa.seed;

const own = Object.entries(stills).filter(([name]) => /^(first|medusa|shell|n\d+)$/.test(name));
/** The still of a number, if it has one. */
export const nameOf = (seed: number) => own.find(([, s]) => s.seed === seed)?.[0];
/** The numbers that need no engine to be seen. */
export const known = own.map(([, s]) => s.seed);

const file = (name: string, end: string) => `${import.meta.env.BASE_URL}story/${name}${end}`;
const set = (name: string) => `${file(name, '-s.avif')} ${stills[name].widths[0]}w, ${file(name, '.avif')} ${stills[name].widths[1]}w`;

/**
 * A cut-out, placed in its circle (`.stand`) by the radii it was measured in. `upright` and `lying` say how large the radius is on
 * either kind of screen, in hundredths of its width and of its height: from these the browser chooses the file.
 */
export function cutout(name: string, upright: number, lying: number, late = false) {
  const { box = [0, 0, 1, 1], size = [1, 1] } = stills[name], [l, t, r, b] = box, wide = r - l;
  const at = (v: number) => `${((v + 1) * 50).toFixed(3)}%`, part = (v: number) => `${(v * 50).toFixed(3)}%`;
  return `<picture class="still" data-still="${name}" style="left:${at(l)};top:${at(t)};width:${part(wide)};height:${part(b - t)}">
    <source type="image/avif" srcset="${set(name)}" sizes="(max-aspect-ratio: 1/1) ${Math.round(wide * upright)}vw, ${Math.round(wide * lying)}vh">
    <img src="${file(name, '.webp')}" width="${size[0]}" height="${size[1]}" alt="" draggable="false" ${late ? 'loading="lazy" fetchpriority="low"' : ''} decoding="sync"></picture>`;
}

const PHONE = '(max-aspect-ratio: 7/10)', phone = matchMedia(PHONE);
/** Where the animal stands in the photograph of a phone, in a picture that covers `w` by `h`. Elsewhere the lens decides. */
export function circleIn(w: number, h: number) {
  if (!phone.matches) return undefined;
  const { of: [W, H], at: [x, y, r] } = stills['photo-phone'].circle!, k = Math.max(w / W, h / H);
  return { x: w / 2 + (x - 0.5) * W * k, y: h / 2 + (y - 0.5) * H * k, r: r * W * k };
}
/** The photograph, taken for a screen that lies, for a tablet and for a phone held upright. */
export const photograph = () => `<picture class="still print">
    <source type="image/avif" media="${PHONE}" srcset="${set('photo-phone')}" sizes="100vw">
    <source type="image/avif" media="(max-aspect-ratio: 1/1)" srcset="${set('photo-tablet')}" sizes="100vw">
    <source type="image/avif" srcset="${set('photo-wide')}" sizes="100vw">
    <source type="image/webp" media="(max-aspect-ratio: 1/1)" srcset="${file('photo-tablet', '.webp')}">
    <img src="${file('photo-wide', '.webp')}" alt="" draggable="false" loading="lazy" fetchpriority="low" decoding="sync"></picture>`;

export const whole = (img: HTMLImageElement | null | undefined) => !!img?.complete && img.naturalWidth > 0;
