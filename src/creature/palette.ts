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
  /** Tips of the elements. */
  tip: Color;
  /** Colour of light that has crossed the flesh. */
  inner: Color;
  /** Backdrop: brightest point and edge. */
  backdrop: Color;
  backdropEdge: Color;
  night: boolean;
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
  analogous: [28, -24],
  complement: [180, 24],
  triad: [120, 240],
  mono: [6, -8],
};

export function buildPalette(gene: PaletteGene): Palette {
  const [markTurn, tipTurn] = HARMONY[gene.harmony];
  const chroma = 0.05 + gene.chroma * 0.17;
  const light = 0.5 + gene.light * 0.32;
  const skin = oklch(light, chroma, gene.hue);
  const mark = oklch(light - 0.2, chroma * 1.25, gene.hue + markTurn);
  const tip = oklch(Math.min(0.93, light + 0.1 + gene.glow * 0.08), chroma * (1.1 + gene.glow * 0.6), gene.hue + tipTurn);
  // Light crossing flesh comes out warmer and more saturated than the skin it entered.
  const inner = oklch(0.72, Math.min(0.24, chroma * 1.7 + 0.04), gene.hue + (gene.hue > 200 && gene.hue < 320 ? 12 : -14));
  const backHue = gene.hue + (gene.harmony === 'complement' ? 180 : 150);
  const backdrop = gene.night ? oklch(0.3, 0.05, backHue) : oklch(0.9, 0.03, backHue);
  const backdropEdge = gene.night ? oklch(0.1, 0.03, backHue + 20) : oklch(0.66, 0.05, backHue + 20);
  return { skin, mark, tip, inner, backdrop, backdropEdge, night: gene.night };
}
