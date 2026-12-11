import { Color } from 'three/webgpu';
import type { PaletteGene } from '../genome/genome';

/**
 * Colours of a creature, generated from the palette gene in OKLCH (perceptual lightness and
 * hue), then converted to linear sRGB for the renderer.
 */
export interface Palette {
  /** Main flesh colour. */
  skin: Color;
  /** Pattern colour. */
  mark: Color;
  /** Tips of the elements, and the saturated livery role (rims, spot centres). */
  tip: Color;
  /** Opaque pale pigment: the white lines, halos and rings of nudibranchs. */
  pale: Color;
  /** Colour of light that has crossed the flesh. */
  inner: Color;
  /** Backdrop: brightest point and edge. */
  backdrop: Color;
  backdropEdge: Color;
  night: boolean;
  /** The abyssal look (deep-sea references): frosted, glassy flesh. */
  abyss?: boolean;
}

/** OKLCH (lightness 0..1, chroma about 0..0.37, hue in degrees) to linear sRGB, gamut-clipped by chroma. */
export function oklch(l: number, c: number, hueDeg: number): Color {
  const h = (hueDeg * Math.PI) / 180;
  const convert = (chroma: number): [number, number, number] => {
    const a = chroma * Math.cos(h), b = chroma * Math.sin(h);
    const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
      -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
      -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
    ];
  };
  // Reduce chroma until the colour fits the sRGB gamut: hue and lightness are kept.
  let chroma = c;
  let rgb = convert(chroma);
  for (let i = 0; i < 12 && rgb.some((v) => v < -0.001 || v > 1.001); i++) {
    chroma *= 0.85;
    rgb = convert(chroma);
  }
  return new Color(Math.min(Math.max(rgb[0], 0), 1), Math.min(Math.max(rgb[1], 0), 1), Math.min(Math.max(rgb[2], 0), 1));
}

const HARMONY: Record<PaletteGene['harmony'], [number, number]> = {
  analogous: [26, -22],
  complement: [180, 30],
  triad: [120, 240],
  mono: [8, -10],
};

/**
 * Hues as living things wear them. Pigments are few: carotenoids (yellow, orange, red),
 * melanins (umber, black), pterins (cream, yellow), haemoglobin and its kin (pinks); green
 * comes mostly from mixtures, and blue and violet almost only from structure, in small
 * areas. The gene's hue (0..360, uniform) is warped onto that distribution: wide bands for
 * cream to orange and rose, a narrower one for olive and mint, a thin one for violet and blue.
 */
const NATURAL: [number, number][] = [
  // [share of the gene's range, hue reached at its end]
  [0.0, 350], [0.18, 380], [0.46, 445], [0.62, 470], [0.74, 520], [0.84, 600], [0.92, 655], [1.0, 710],
];
function naturalHue(gene: number): number {
  const x = (((gene % 360) + 360) % 360) / 360;
  for (let i = 1; i < NATURAL.length; i++) {
    const [x0, h0] = NATURAL[i - 1], [x1, h1] = NATURAL[i];
    if (x <= x1) return (h0 + ((x - x0) / (x1 - x0)) * (h1 - h0)) % 360;
  }
  return 350;
}

/** Above this glow the accents turn neon (about one creature in five). */
const NEON_GLOW = 0.8;
/** Neon hues: magenta, violet, electric blue, cyan, green, chartreuse, coral. */
const NEON = [330, 300, 265, 200, 150, 120, 30];

/** Top of the sea backdrop, OKLCH (lightness, chroma, hue), dark and pale water: a clearer
 * light blue than before 2026-12-11 (the owner picked the middle of three levels). */
const SEA = { night: [0.4, 0.095, 232], day: [0.8, 0.05, 224] } as const;

/**
 * Colours chosen the way a photographer would dress a set, not a colour wheel: the flesh is
 * pale and quiet (cream, blush, ivory, pale mint), a second colour carries the pattern, a
 * saturated accent stays in small doses at the tips, and a deep colour lives inside. The
 * studio is neutral grey, pale or charcoal: a tinted backdrop made every picture look
 * computer-made.
 */
export function buildPalette(gene: PaletteGene, abyss = false, vivid = false): Palette {
  if (abyss) return abyssPalette(gene, vivid);
  const [markTurn, tipTurn] = HARMONY[gene.harmony];
  const hue = naturalHue(gene.hue);
  // Most flesh is cream: living tissue under a studio light is nearly white, its hue pulled
  // half way to ivory; about one in five is a deeper, mid-toned animal. Identity comes from
  // the pattern and the small accent, not from a coloured body.
  const deep = gene.light < 0.45;
  const fleshHue = deep ? hue : hue + 0.5 * ((((80 - hue) % 360) + 540) % 360 - 180);
  const light = deep ? 0.6 + gene.light * 0.25 : 0.88 + (gene.light - 0.45) * 0.15;
  const chroma = deep ? 0.06 + gene.chroma * 0.08 : 0.008 + gene.chroma * 0.027;
  const skin = oklch(light, chroma, fleshHue);
  // The livery's pigment: a role colour clearly darker than the flesh but still of its family,
  // as the lines and spots of real slugs and medusae are.
  const markHue = naturalHue(gene.hue + markTurn * 0.6);
  const mark = oklch(light - (deep ? 0.2 : 0.26), Math.min(0.1, chroma * 1.4 + 0.04), markHue);
  // Opaque white pigment, faintly warmed or tinted by the flesh, as in real white lines.
  const pale = oklch(0.95, 0.012 + gene.chroma * 0.01, fleshHue);
  let tip = oklch(0.78 + gene.glow * 0.1, 0.07 + gene.glow * 0.07, naturalHue(gene.hue + tipTurn));
  // Light that has crossed tissue comes out warm, towards the reds of blood and carotenoids.
  const warm = hue > 180 && hue < 330 ? hue + 0.5 * (((390 - hue) % 360) - 0) : hue + 0.5 * (((30 - hue + 540) % 360) - 180);
  const inner = oklch(0.6, 0.13, warm);
  // Now and then (the brightest-glowing fifth) the accents go neon, as in the fluorescent
  // proteins of corals and the structural colours of comb jellies: the flesh stays pale, the
  // tips and the livery take one electric hue at the edge of the gamut.
  let neonMark = mark;
  if (gene.glow > NEON_GLOW) {
    const n = NEON[Math.floor(((((gene.hue + tipTurn) % 360) + 360) % 360) / 360 * NEON.length) % NEON.length];
    tip = oklch(0.84, 0.32, n);
    neonMark = oklch(Math.max(light - 0.22, 0.55), 0.24, (n + markTurn * 0.25 + 360) % 360);
  }
  // Deep ocean water when dark: blue, lit from above and sinking to near black at the edges.
  // When pale, open water: a clear light blue near the surface, blue-grey below.
  const sea = SEA;
  const backdrop = gene.night ? oklch(sea.night[0] + gene.glow * 0.04, sea.night[1], sea.night[2]) : oklch(sea.day[0] + gene.glow * 0.03, sea.day[1], sea.day[2]);
  const backdropEdge = gene.night ? oklch(0.15, 0.05, 252) : oklch(0.56, 0.035, 234);
  return { skin, mark: neonMark, tip, pale, inner, backdrop, backdropEdge, night: gene.night };
}

/**
 * The abyssal look (owner's deep-sea references, 2026-12-11): flesh of cobalt to ultramarine,
 * a deep navy pigment, a coral flush where light has crossed the tissue (the warm belly and
 * inner veils of the references), icy white pigment, and water of the same blue family, deep
 * ultramarine sinking to black when dark, a saturated clear blue when pale. Lightness, chroma
 * and a few degrees of hue still come from the gene, so no two are the same blue.
 */
/**
 * `vivid` (spotted animals after reference 36, 2026-12-11): a saturated ultramarine, held near
 * one hue so the veils never drift to cyan, with deep cobalt spots.
 */
/** Review switch of the second deep-sea round: `?fauna2=prima` keeps the earlier accent. */
const ROUND2 = new URLSearchParams(globalThis.location?.search ?? '').get('fauna2') !== 'prima';

function abyssPalette(gene: PaletteGene, vivid = false): Palette {
  const turn = ((gene.hue / 360) - 0.5) * (vivid ? 8 : 24);
  const hue = (vivid ? 266 : 262) + turn;
  const light = vivid ? 0.5 + gene.light * 0.08 : 0.5 + gene.light * 0.16;
  const skin = oklch(light, vivid ? 0.19 + gene.chroma * 0.03 : 0.13 + gene.chroma * 0.05, hue);
  const mark = vivid ? oklch(0.4, 0.2, hue - 2) : oklch(light - 0.2, 0.14, hue + 6);
  const pale = oklch(0.94, 0.03, 245);
  // The accent: coral for most, an icy blue-white for the palest-glowing third.
  // 2026-12-11 (owner on sp. 4): the warm accent leans pink-magenta and is more saturated.
  const tip = gene.glow > 0.33 ? (ROUND2 ? oklch(0.72 + gene.glow * 0.06, 0.18, 2 + turn * 0.5) : oklch(0.74 + gene.glow * 0.06, 0.15, 22 + turn * 0.5)) : oklch(0.82, 0.09, 228);
  const inner = oklch(0.66, 0.17, 18 + turn * 0.4);
  const backdrop = vivid ? oklch(0.25, 0.1, 268) : gene.night ? oklch(0.3 + gene.glow * 0.04, 0.12, 263) : oklch(0.62 + gene.glow * 0.04, 0.12, 252);
  const backdropEdge = vivid ? oklch(0.08, 0.04, 270) : gene.night ? oklch(0.09, 0.05, 268) : oklch(0.42, 0.11, 260);
  return { skin, mark, tip, pale, inner, backdrop, backdropEdge, night: gene.night, abyss: true };
}
