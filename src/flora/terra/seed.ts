import { Draws } from '../../genome/landDraws';

/** The draws of one specimen (genome/landDraws.ts), with its colours. */
export class Seed extends Draws {
  /**
   * A family's palette for this specimen. Colours are lightness, chroma, hue. The main two keep
   * to one livery; the marks are often borrowed from another, and all drift a little, so two
   * siblings that drew the same livery still do not wear it alike.
   */
  livery<T extends object>(list: readonly T[]): T {
    const own = this.pick('livery', list), other = this.chance('mixed', 0.5) ? this.pick('liveryB', list) : own, drift = 13 * this.s('drift');
    const out: Record<string, unknown> = {};
    Object.keys(own).forEach((key, i) => {
      const value = (i > 1 ? other : own)[key as keyof T] as unknown;
      if (!Array.isArray(value)) { out[key] = own[key as keyof T]; return; }
      const [l, c, h] = value as number[];
      out[key] = [Math.min(0.97, l + 0.05 * this.s('lightness', i)), c * this.range('chroma', 0.8, 1.2, i), h + drift + 6 * this.s('tint', i)];
    });
    return out as T;
  }
}
