import type { Floors, Pace, Tier } from './pacer';

/**
 * Pixels to a point of the page that the passes draw (pipeline.ts prints them with the screen's own), and the least share of
 * them a tier goes down to. A phone has three to a point, a small picture and an eye close to it: there a thinner coat or
 * a softer shadow is not noticed, and a pixel less is, so effects go first and pixels last. Never under one to a point.
 */
type Pixels = Record<Tier, number>;
/** A phone or a tablet: it may be saving its battery (Pacer). */
export const handheld = matchMedia('(pointer: coarse)').matches;
export const phone = handheld && Math.min(screen.width, screen.height) < 820;
/**
 * How much finer than two pixels to a point the screen of a phone is. It opens on two, which every phone was given and held,
 * and climbs to the screen's own three where the frames stay on time (Pacer): two of three, enlarged, is what looked soft.
 */
const finer = phone ? Math.max(1, Math.min(window.devicePixelRatio || 1, 3) / 2) : 1;
const phonePixels = (high: number, low: number): Pixels => ({ high: high * finer, medium: high * finer, low: low * finer });
export const creaturePixels: Pixels = phone ? phonePixels(2, 1.5) : { high: 1.5, medium: 1.5, low: 1.15 };
export const tankPixels: Pixels = phone ? phonePixels(2, 1.5) : { high: 1.6, medium: 1.3, low: 1 };
/** Pixels to a point of the print. Its price does not go down with the negative's, so on a slow computer with a fine screen it goes down too. */
export const printPixels = (tier: Tier) => Math.min(window.devicePixelRatio || 1, tier === 'low' && !handheld ? 1.5 : 3);
export const floors: Floors = phone ? { high: 0.8 / finer, medium: 0.8 / finer, low: 0.67 / finer } : { high: 0.6, medium: 0.6, low: 0.6 };
/** The share of its pixels a picture opens on, and the step it climbs by: few and large on a phone, since each one is seen. */
export const pace: Pace = { opening: 1 / finer, climb: phone ? 0.17 : 0.1 };
