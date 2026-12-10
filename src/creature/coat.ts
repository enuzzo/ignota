import type { CoverKind, Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { ELEMENTS, type ElementKind } from './elements';
import { Room, untangle, type Element } from './fit';
import { areaTable, scatter, scatterSteps, type AreaTable, type Site } from './scatter';
import type { BodyShape, SurfaceSample } from './shape';

/**
 * Dressing the body: several kinds of element, each in its own zones (head crown, back,
 * flanks, belly) with wandering soft borders, three size classes, each element sized to just
 * touch its neighbours, crossings cleaned up, and a carpet of grains in what skin is left.
 *
 * The frozen tables below are part of the format: a creature's organ gene stores units that
 * are read against them. Appending to a pool changes which kind some seeds wear (no gene
 * moves); prefer adding a new table read by a new gene field.
 */

/** Zones, in this order everywhere: head crown, back, flanks, belly. */
type Zones = [number, number, number, number];

/** The first slot (the main coat) comes from the cover gene's family. */
const MAIN: Record<CoverKind, ElementKind[]> = {
  tentacle: ['finger', 'finger', 'tentacle', 'rod', 'finger'],
  club: ['knob', 'knob', 'rod', 'paddle'],
  cilia: ['bristle', 'bristle', 'cilia'],
  frond: ['frond', 'finger', 'paddle'],
};
/** Pools of the other slots: the second leans to hollow mouths, the rest mix round things in. */
const POOLS: ElementKind[][] = [
  ['straw', 'straw', 'cup', 'trumpet', 'straw', 'drum', 'cup'],
  ['bead', 'knob', 'spine', 'cup', 'rod', 'paddle', 'finger', 'straw'],
  ['straw', 'bead', 'bristle', 'trumpet', 'drum', 'spine', 'cup'],
];
/** Which slot each zone wears (crown, back, flanks, belly), by number of kinds. */
const LAYOUTS: Record<number, Zones[]> = {
  2: [[1, 1, 0, 0], [0, 1, 0, 0], [1, 0, 0, 1], [1, 0, 0, 0]],
  3: [[2, 1, 0, 0], [1, 2, 0, 1], [2, 0, 0, 1], [2, 1, 0, 2]],
  4: [[3, 1, 0, 2], [2, 1, 0, 3], [3, 2, 0, 1]],
};

const TAU = Math.PI * 2;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

export interface Coat {
  elements: Element[];
  /** Grains of the carpet, grown over the first frames (the generator returns them). */
  carpet: Generator<void, Element[], void>;
  /** Mean length of the main elements, and the length nine in ten stay under. */
  meanLength: number;
  tallLength: number;
  /** Per-stage build times, ms. */
  timings: Record<string, number>;
}

/** The identity every construction draw of a creature hangs from. */
export function creatureKey(genome: Genome): number {
  const [a, b] = genome.seeds;
  return (b === undefined ? Math.imul(a, 0x2c1b3c6d) : Math.imul(a, 0x297a2d39) ^ Math.imul(b + 0x51ed, 0x165667b1)) >>> 0;
}

export function dressBody(shape: BodyShape, genome: Genome): Coat {
  const timings: Record<string, number> = {};
  let clock = performance.now();
  const lap = (name: string) => { const now = performance.now(); timings[name] = Math.round((now - clock) * 10) / 10; clock = now; };

  const key = creatureKey(genome);
  const { organs, cover } = genome;
  const count = Math.min(Math.max(Math.round(organs.kinds), 2), 4);

  // The kinds of the slots, never twice the same.
  const used: ElementKind[] = [];
  const choose = (pool: ElementKind[], unit: number) => {
    let i = Math.floor(Math.min(Math.max(unit, 0), 0.9999) * pool.length);
    for (let n = 0; n < pool.length && used.includes(pool[i]); n++) i = (i + 1) % pool.length;
    used.push(pool[i]);
    return pool[i];
  };
  const units = [organs.first, organs.second, organs.third, organs.fourth];
  const slots: ElementKind[] = [choose(MAIN[cover.kind], units[0])];
  for (let s = 1; s < count; s++) slots.push(choose(POOLS[s - 1], units[s]));
  const layouts = LAYOUTS[count];
  const layout = layouts[Math.min(Math.floor(organs.layout * layouts.length), layouts.length - 1)];
  // Slots after the first may lean to the pattern colour, so zones read as different tissue.
  const tone = slots.map((_, s) => (s === 0 ? 0 : Math.min(Math.max(organs.tone * 1.3 - 0.35 + 0.35 * unitAt(organs.borders, s, 9), 0), 0.85)));

  // Zone weights at a place, with borders that wander (a few slow sines, seeded).
  const ph = [0, 1, 2, 3, 4].map((i) => unitAt(organs.borders, i, 3) * TAU);
  const crownEnd = 0.08 + 0.16 * (cover.crown > 0 ? cover.crown : 0.35);
  const zones = (u: number, around: number, out: Zones): Zones => {
    const wander = 0.6 * Math.sin(u * 3 * TAU + ph[0] + 1.7 * Math.sin(2 * around + ph[1])) + 0.4 * Math.sin(u * 7 * TAU + 3 * around + ph[2]);
    const crown = 1 - smooth(crownEnd - 0.035, crownEnd + 0.035, u + 0.025 * wander);
    const lift = Math.sin(around) + 0.16 * wander + 0.1 * Math.sin(u * 5 * TAU + ph[3]);
    const back = smooth(0.12, 0.5, lift), belly = smooth(0.12, 0.5, -lift);
    const rest = 1 - crown;
    out[0] = crown; out[1] = back * rest; out[2] = (1 - back - belly) * rest; out[3] = belly * rest;
    return out;
  };
  const slotWeights = (z: Zones, out: number[]) => {
    out.fill(0);
    for (let k = 0; k < 4; k++) out[layout[k]] += z[k];
    return out;
  };

  // Unit spacing from the body's area and the element budget.
  const table = areaTable(shape);
  const budget = 1100 + 1300 * organs.density;
  const unit = Math.sqrt(table.total / budget);
  const slotSpacing = slots.map((k) => unit * ELEMENTS[k].spacing);
  const z: Zones = [0, 0, 0, 0];
  const w = [0, 0, 0, 0];
  // Where the body thins (a needle tail, a pointed head) elements shrink with it and sit a
  // little closer; where it is thinner than a third of the unit spacing it carries none, or
  // they would hang beyond the tip, attached to nothing.
  const thinnest = 0.3 * unit;
  const slender = (r: number) => smooth(thinnest, 2.2 * unit, r);
  const spacingAt = (u: number, around: number, at: SurfaceSample) => {
    if (at.r < thinnest) return -1;
    slotWeights(zones(u, around, z), w);
    let s = 0;
    for (let k = 0; k < slots.length; k++) s += w[k] * slotSpacing[k];
    return s * (0.75 + 0.25 * slender(at.r));
  };
  lap('area');

  const sites = scatter(shape, table, {
    key,
    spacing: spacingAt,
    minSpacing: 0.75 * Math.min(...slotSpacing),
    maxCount: 5200,
    tries: 4,
    relax: 5,
  });
  lap('scatter');

  // How far each kind reaches within its stretch range: the cover gene's length.
  const reachShare = cover.kind === 'cilia' ? smooth(0.05, 0.11, cover.length) : smooth(0.14, 0.42, cover.length);
  const elements: Element[] = [];
  for (const site of sites) {
    slotWeights(zones(site.u, site.around, z), w);
    // Dithered choice by weight: borders interleave instead of cutting a line.
    let pickAt = unitAt(key, site.id, 3), slot = 0;
    for (let k = 0; k < slots.length; k++) { if (pickAt < w[k] || k === slots.length - 1) { slot = k; break; } pickAt -= w[k]; }
    const kind = slots[slot], def = ELEMENTS[kind];
    // Near a border elements shorten, so tall ones of one zone do not reach over the next.
    const border = 0.6 + 0.4 * smooth(0.45, 0.9, w[slot]);
    // Three size classes: stubs, the bulk, a few tall ones.
    const c = unitAt(key, site.id, 4), j = unitAt(key, site.id, 5);
    const size = c < organs.stubs ? 0.55 + 0.15 * j : c > 1 - organs.tall ? 1.3 + 0.35 * j : 0.85 + 0.3 * j * (0.5 + cover.ragged);
    let width = Math.min(def.fill * site.gap, 0.92 * site.nearest);
    let length: number, variant = 0;
    if (def.stretch) {
      const aspect = (def.stretch[0] + (def.stretch[1] - def.stretch[0]) * (0.25 + 0.6 * reachShare + 0.15 * j)) * size * border;
      length = width * Math.max(aspect, 1.1);
      // The mesh drawn nearest this proportion, so round tips stay round.
      let best = Infinity;
      def.variants.forEach((v, i) => { const d = Math.abs(Math.log(length / width / v)); if (d < best) { best = d; variant = i; } });
    } else {
      // Round things keep their proportions: tall ones take the longer mesh, small ones shrink.
      variant = size > 1.25 ? def.variants.length - 1 : 0;
      width *= Math.min(size, 1) * border;
      length = width * def.variants[variant];
    }
    // Never much wider than the body under it.
    const thin = Math.min(0.45 + 0.55 * slender(site.at.r), (1.5 * site.at.r) / width);
    elements.push(place(site, kind, variant, width * thin, length * thin, slot, tone[slot], key, cover.sweep));
  }
  lap('place');

  const lengths = elements.map((e) => e.length).sort((a, b) => a - b);
  const tallLength = lengths[Math.floor(lengths.length * 0.9)] ?? unit;
  untangle(elements, Math.max(lengths[Math.floor(lengths.length * 0.75)] ?? unit, unit * 2) * 0.6);
  lap('untangle');
  const alive = elements.filter((e) => e.alive);

  const live = alive.map((e) => e.length);
  return {
    elements: alive,
    carpet: growCarpet(shape, table, genome, key, alive, unit, spacingAt, 0.75 * Math.min(...slotSpacing)),
    meanLength: live.reduce((s, l) => s + l, 0) / Math.max(live.length, 1),
    tallLength,
    timings,
  };
}

/**
 * The carpet: grains in what skin the coat leaves, each sized to the free room around it
 * (0.95 of it), so the body almost never shows between elements. A generator, spread over the
 * first frames after birth.
 */
function* growCarpet(shape: BodyShape, table: AreaTable, genome: Genome, key: number, coat: Element[], unit: number,
  spacingAt: (u: number, around: number, at: SurfaceSample) => number, minSpacing: number): Generator<void, Element[], void> {
  const room = new Room(coat, unit * 1.5, unit * 3);
  const salt = (key ^ 0x6a09e667) >>> 0;
  const fine = 0.5 * (1.15 - 0.3 * genome.organs.carpet);
  const carpetAt = (u: number, around: number, at: SurfaceSample) => {
    const g = fine * spacingAt(u, around, at);
    if (g <= 0) return -1;
    const lift = 0.12 * g;
    return room.free(at.px + at.nx * lift, at.py + at.ny * lift, at.pz + at.nz * lift, 0.6 * g) >= 0.27 * g ? g : -1;
  };
  const sites = yield* scatterSteps(shape, table, { key: salt, spacing: carpetAt, minSpacing: fine * minSpacing, maxCount: 3800, tries: 2.5, relax: 0 });
  const carpet: Element[] = [];
  for (const site of sites) {
    const want = 0.62 * site.gap * (0.85 + 0.35 * unitAt(salt, site.id, 4));
    const a = site.at, lift = 0.2 * want;
    const r = room.free(a.px + a.nx * lift, a.py + a.ny * lift, a.pz + a.nz * lift, want);
    if (r < 0.45 * want) continue;
    const d = Math.min(1.9 * r, want * 1.6);
    carpet.push(place(site, 'grain', 0, d, d, -1, 0.2, salt, 0));
  }
  return carpet;
}

/** An element at a site: root sunk below the skin, axis along the normal, swept and jittered. */
function place(site: Site, kind: ElementKind, variant: number, width: number, length: number, slot: number, tone: number, key: number, sweep: number): Element {
  const def = ELEMENTS[kind], a = site.at, radius = width / 2;
  // Supple elements comb towards the tail; every element a small random tilt of its own.
  const comb = Math.tan(Math.min(Math.max(sweep, -1.2), 1.2)) * (1 - def.stiff) * 0.6;
  const spin = unitAt(key, site.id, 8) * TAU, tilt = 0.07 + 0.06 * unitAt(key, site.id, 9);
  const ox = a.ax * Math.cos(spin) + a.tx * Math.sin(spin), oy = a.ay * Math.cos(spin) + a.ty * Math.sin(spin), oz = a.az * Math.cos(spin) + a.tz * Math.sin(spin);
  let x = a.nx + a.tx * comb + ox * tilt, y = a.ny + a.ty * comb + oy * tilt, zz = a.nz + a.tz * comb + oz * tilt;
  const l = Math.hypot(x, y, zz) || 1;
  x /= l; y /= l; zz /= l;
  const sink = def.sink * radius;
  return {
    kind, variant, def, site,
    root: [a.px - a.nx * sink, a.py - a.ny * sink, a.pz - a.nz * sink],
    axis: [x, y, zz],
    normal: [a.nx, a.ny, a.nz],
    length, radius,
    rand: unitAt(key, site.id, 6),
    rank: unitAt(key, site.id, 7),
    look: [tone, slot < 0 ? 0.3 : 1, def.stiff, 0],
    alive: true,
  };
}
