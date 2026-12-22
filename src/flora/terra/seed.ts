import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { creatureKey } from '../../creature/coat';

/** Named draws for one specimen: each name has its own stream, so a new part never moves an old one. */
export class Seed {
  readonly key: number;
  constructor(readonly genome: Genome) {
    this.key = (creatureKey(genome) ^ 0x3c6ef372) >>> 0;
  }
  u(name: string, i = 0): number {
    let slot = 0x811c9dc5;
    for (let k = 0; k < name.length; k++) slot = Math.imul(slot ^ name.charCodeAt(k), 0x01000193) >>> 0;
    return unitAt(this.key, i, slot);
  }
  range(name: string, a: number, b: number, i = 0): number { return a + (b - a) * this.u(name, i); }
  int(name: string, a: number, b: number, i = 0): number { return a + Math.floor(this.u(name, i) * (b - a + 0.9999)); }
  /** Centred, -1 to 1. */
  s(name: string, i = 0): number { return this.u(name, i) * 2 - 1; }
  pick<T>(name: string, list: readonly T[], i = 0): T { return list[Math.min(list.length - 1, Math.floor(this.u(name, i) * list.length))]; }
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
  chance(name: string, share: number, i = 0): boolean { return this.u(name, i) < share; }
}
