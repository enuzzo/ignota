/**
 * Deterministic values from (seed, gene, field). Every gene field has its own hash, so adding
 * a field later never changes what an existing seed produces.
 */

/** 32-bit string hash (FNV-1a), then an avalanche step. */
function hashString(text: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** A source of values for one gene of one seed. */
export interface Draw {
  /** Uniform in [0, 1). */
  unit(field: string): number;
  /** Uniform in [min, max). */
  range(field: string, min: number, max: number): number;
  /** Integer in [min, max]. */
  int(field: string, min: number, max: number): number;
  /** One of the options. */
  pick<T>(field: string, options: readonly T[]): T;
  /** True with the given probability. */
  chance(field: string, probability: number): boolean;
}

export function drawFor(seed: number, gene: string): Draw {
  const unit = (field: string) => hashString(`${gene}.${field}`, seed) / 4294967296;
  return {
    unit,
    range: (field, min, max) => min + (max - min) * unit(field),
    int: (field, min, max) => Math.floor(min + (max - min + 1) * unit(field)),
    pick: (field, options) => options[Math.floor(unit(field) * options.length)],
    chance: (field, probability) => unit(field) < probability,
  };
}

/**
 * Uniform value in [0, 1) for the stable identity (key, index, slot): the draw of one
 * construction step (scatter candidate `index`, its `slot`-th number). Integers only, so it is
 * cheap enough for tens of thousands of draws, and no draw depends on another.
 */
export function unitAt(key: number, index: number, slot = 0): number {
  const mix = (x: number) => {
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  };
  return mix(key ^ mix(Math.imul(index, 0x9e3779b1) ^ mix(slot + 0x2f1))) / 4294967296;
}

/** Mixes two seeds into a third (order matters: a × b is not b × a). */
export function mixSeeds(a: number, b: number): number {
  return hashString(`${a}x${b}`, 0x9e3779b9);
}
