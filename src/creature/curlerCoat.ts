import { Vector4 } from 'three/webgpu';
import { max, mx_noise_float, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import { unitAt } from '../genome/hash';
import { abyssal, liveryKind, type Genome, type PatternGene } from '../genome/genome';
import type { N } from '../tsl';
import { livery } from './livery';
import { photo } from './photophores';
import { oklch, type Palette } from './palette';
import { shared } from './wardrobe';

/**
 * Every curler is as decorated as the one the owner kept (seed 1000530, 2026-12-22): mottling,
 * points of light, a crest in a second colour, a belly of its own tone. The livery family of
 * the seed stays legible, since its name comes from it: the mottling is laid between its lines
 * and rims. A mottled animal of the deep has all this from its own genes and gets nothing here.
 */
export const curlerCoat = shared(uniform(new Vector4()));

/** The pattern gene, lifted to the least a curler may wear. */
export function curlerPattern(pattern: PatternGene): PatternGene {
  const { stars, contrast } = pattern;
  return { ...pattern, stars: stars < 0.6 ? 0.6 + 0.6 * stars : stars, contrast: Math.max(contrast, 0.8) };
}

/** Sets the coat and turns the palette. Call before the look is set. */
export function dressCurler(palette: Palette, genome: Genome, pk: number) {
  const deep = abyssal(genome), kind = liveryKind(genome.pattern), g = genome.palette;
  // (mottling over the livery, belly tone, crest tone, scale of the blotches)
  const over = kind === 'mottle' ? 0 : kind === 'maze' || kind === 'chromatophore' ? 0.6 : 1;
  curlerCoat.value.set(over, deep ? 0 : 0.55, deep ? (kind === 'lined' ? 0.7 : 0) : 0.8, (deep ? 2.6 : 3.2) + 3 * unitAt(pk, 245, 0));
  const turn = unitAt(pk, 245, 1), dark = unitAt(pk, 245, 2);
  if (deep) {
    // The mottled ones with icy tips keep the cobalt; the others spread from teal to violet.
    if (kind === 'mottle' && g.glow <= 0.33) return;
    const hue = 205 + 110 * turn, light = 0.46 + 0.14 * dark;
    palette.skin.copy(oklch(light, 0.15, hue));
    palette.mark.copy(oklch(light - 0.19, 0.14, hue + 18));
    palette.tip.copy(oklch(0.8, 0.17, (hue + 130 + 60 * dark) % 360));
    return;
  }
  // The others, cream until now, where neither blotches nor points of light show: a full-coloured
  // ground from rose over amber to olive, a dark pigment, a pale belly, a crest of a far hue.
  const hue = 340 + 130 * turn, light = 0.62 + 0.1 * dark;
  palette.skin.copy(oklch(light, 0.14, hue % 360));
  palette.mark.copy(oklch(light - 0.24, 0.12, (hue - 18) % 360));
  palette.inner.copy(oklch(0.84, 0.09, (hue + 40) % 360));
  palette.tip.copy(oklch(0.8, 0.16, (hue + 150 + 70 * unitAt(pk, 245, 3)) % 360));
}

/** Livery shares with the mottling laid under the lines and rims: blotches with pigment pooled at their edge. */
export const mottled = (masks: N, p: N): N => {
  const q = (p as N).mul(curlerCoat.w).add(livery.offset.yzx) as N;
  const bend = mx_noise_float(q.mul(0.6).add(vec3(5, 17, 9))) as N;
  const m = mx_noise_float(q.mul(1.5).add(vec3(bend, bend.negate(), bend).mul(0.7) as N) as N).add(bend.mul(0.3)).add(mx_noise_float(q.mul(9.5)).mul(0.06)) as N;
  const blot = smoothstep(0, 0.1, m) as N;
  const pool = blot.sub(smoothstep(0.12, 0.28, m)).max(0) as N;
  const small = smoothstep(0.12, 0.2, mx_noise_float(q.mul(3.1).add(vec3(13, 2, 29)))) as N;
  // What the livery drew in accent stays on top; its white lines break where a blotch crosses them.
  const white = masks.w.mul(blot.mul(curlerCoat.x).mul(0.75).oneMinus()) as N;
  const bare = max(masks.z, white).oneMinus().mul(curlerCoat.x) as N;
  return vec4(max(masks.x, blot.mul(0.78).mul(bare)) as N, max(masks.y, (max(pool.mul(0.7), small.mul(0.5)) as N).mul(bare)) as N, masks.z, white);
};

/** A share of the second colour for the crest, from its root to its free edge. */
export const crestTone = (up: N): N => smoothstep(0.35, 0.95, up).mul(curlerCoat.z) as N;

/** Points of light on a pale animal have to outshine its skin. Call after the look is set. */
export function lightCurler(genome: Genome) {
  if (!abyssal(genome)) photo.power.value = 4.5;
}
