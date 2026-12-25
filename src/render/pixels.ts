import type { Floors, Tier } from './pacer';

/**
 * Pixels to a point of the page that the passes draw (pipeline.ts prints them with the screen's own), and the least share of
 * them a tier goes down to. A phone has three to a point, a small picture and an eye close to it: there a thinner coat or
 * a softer shadow is not noticed, and a pixel less is, so effects go first and pixels last. Never under one to a point.
 */
type Pixels = Record<Tier, number>;
/** A phone or a tablet: it may be saving its battery (Pacer). */
export const handheld = matchMedia('(pointer: coarse)').matches;
export const phone = handheld && Math.min(screen.width, screen.height) < 820;
export const creaturePixels: Pixels = phone ? { high: 2, medium: 2, low: 1.5 } : { high: 1.5, medium: 1.5, low: 1.15 };
export const tankPixels: Pixels = phone ? { high: 1.9, medium: 1.9, low: 1.5 } : { high: 1.6, medium: 1.3, low: 1 };
/** Pixels to a point of the print. Its price does not go down with the negative's, so on a slow computer with a fine screen it goes down too. */
export const printPixels = (tier: Tier) => Math.min(window.devicePixelRatio || 1, tier === 'low' && !handheld ? 1.5 : 3);
export const floors: Floors = phone ? { high: 0.8, medium: 0.8, low: 0.67 } : { high: 0.6, medium: 0.6, low: 0.6 };
