import { drawFor, mixSeeds, type Draw } from './hash';

/**
 * The genome: six independent genes. A creature is fully described by it, and it is fully
 * derived from a seed (or from two seeds, for a cross). Field names are part of the format:
 * renaming one changes every existing creature.
 */

export type CoverKind = 'tentacle' | 'club' | 'cilia' | 'frond';
export type PatternKind = 'bands' | 'spots' | 'veins' | 'dip';
export type Harmony = 'analogous' | 'complement' | 'triad' | 'mono';
export type HabitatKind = 'aquatic';
export type GaitKind = 'undulate' | 'jet' | 'drift';

export interface BodyGene {
  /** Spine length in world units (1 unit = 10 mm). */
  length: number;
  /** Largest radius, as a share of the length. */
  girth: number;
  /** Where the body is thickest, 0 (head) to 1 (tail). */
  belly: number;
  /** How pointed the tail is, 0 blunt to 1 needle. */
  taper: number;
  /** Head bulb: 0 none, 1 a clear swelling. */
  bulb: number;
  /** Bend of the spine in radians over its length. */
  curl: number;
  /** Out-of-plane turn (a helix when combined with curl), radians. */
  twist: number;
  /** Rings along the body: count and depth (0 = smooth). */
  ribs: number;
  ribDepth: number;
  /** Lengthwise lobes around the body: count and depth. */
  lobes: number;
  lobeDepth: number;
}

export interface CoverGene {
  kind: CoverKind;
  /** Elements at full quality. */
  count: number;
  /** Element length as a share of body length. */
  length: number;
  /** Radius as a share of element length. */
  slender: number;
  /** 0: spread evenly along the body, 1: gathered at the head as a crown. */
  crown: number;
  /** How much elements lean towards the tail, radians. */
  sweep: number;
  /** Length variation between neighbours, 0 to 1. */
  ragged: number;
  /** Spiral rows: 0 golden-angle scatter, otherwise that many whorls. */
  whorls: number;
  /** Short understory elements at full quality (0 = bare skin). */
  down: number;
}

export interface PatternGene {
  kind: PatternKind;
  /** Repeats along the body. */
  frequency: number;
  /** 0 faint to 1 stark. */
  contrast: number;
  /** Edge softness, 0 crisp to 1 blurred. */
  soft: number;
  /** How far the tip colour reaches down each element, 0 to 1. */
  tips: number;
}

export interface PaletteGene {
  /** Base hue in degrees (OKLCH). */
  hue: number;
  harmony: Harmony;
  /** Colourfulness, 0 to 1. */
  chroma: number;
  /** Lightness of the flesh, 0 dark to 1 pale. */
  light: number;
  /** A dark backdrop (true) or a pale one. */
  night: boolean;
  /** Tip glow: how much brighter the accent is. */
  glow: number;
}

export interface HabitatGene {
  kind: HabitatKind;
  /** Suspended matter, 0 clear to 1 thick. */
  murk: number;
  /** Strength of the ambient current. */
  current: number;
}

export interface MoveGene {
  gait: GaitKind;
  /** Strokes per second at cruise. */
  rate: number;
  /** Stroke amplitude, 0 to 1. */
  vigor: number;
  /** Waves along the body during a stroke. */
  waves: number;
  /** How readily it wanders off course, 0 to 1. */
  restless: number;
  /** How strongly it reacts to touch, 0 to 1. */
  shy: number;
  /** Seed of the ambient wave field (phases and rates). */
  field: number;
}

export interface Genome {
  /** The label: one seed for a species, two for a cross. */
  seeds: [number] | [number, number];
  body: BodyGene;
  cover: CoverGene;
  pattern: PatternGene;
  palette: PaletteGene;
  habitat: HabitatGene;
  move: MoveGene;
}

const bodyGene = (d: Draw): BodyGene => ({
  length: d.range('length', 2.6, 4.6),
  girth: d.range('girth', 0.07, 0.2),
  belly: d.range('belly', 0.12, 0.55),
  taper: d.range('taper', 0.25, 0.95),
  bulb: d.chance('hasBulb', 0.45) ? d.range('bulb', 0.3, 1) : 0,
  curl: d.range('curl', -2.4, 2.4),
  twist: d.chance('hasTwist', 0.4) ? d.range('twist', -3.2, 3.2) : 0,
  ribs: d.chance('hasRibs', 0.5) ? d.int('ribs', 5, 22) : 0,
  ribDepth: d.range('ribDepth', 0.05, 0.22),
  lobes: d.chance('hasLobes', 0.4) ? d.int('lobes', 3, 8) : 0,
  lobeDepth: d.range('lobeDepth', 0.08, 0.3),
});

const coverGene = (d: Draw): CoverGene => {
  const kind = d.pick<CoverKind>('kind', ['tentacle', 'tentacle', 'club', 'cilia', 'frond']);
  const dense = kind === 'cilia';
  return {
    kind,
    count: Math.round(dense ? d.range('count', 2200, 3600) : d.range('count', 500, 1500)),
    length: dense ? d.range('length', 0.05, 0.11) : d.range('length', 0.14, 0.42),
    slender: kind === 'club' ? d.range('slender', 0.03, 0.06) : d.range('slender', 0.018, 0.05),
    crown: d.chance('hasCrown', 0.5) ? d.range('crown', 0.3, 1) : 0,
    sweep: d.range('sweep', -0.2, 0.9),
    ragged: d.range('ragged', 0.1, 0.7),
    whorls: d.chance('hasWhorls', 0.3) ? d.int('whorls', 3, 9) : 0,
    down: dense ? 0 : Math.round(d.range('down', 0, 2600)),
  };
};

const patternGene = (d: Draw): PatternGene => ({
  kind: d.pick<PatternKind>('kind', ['bands', 'spots', 'veins', 'dip']),
  frequency: d.range('frequency', 2, 11),
  contrast: d.range('contrast', 0.25, 1),
  soft: d.range('soft', 0.05, 0.8),
  tips: d.range('tips', 0.1, 0.7),
});

const paletteGene = (d: Draw): PaletteGene => ({
  hue: d.range('hue', 0, 360),
  harmony: d.pick<Harmony>('harmony', ['analogous', 'analogous', 'complement', 'triad', 'mono']),
  chroma: d.range('chroma', 0.35, 1),
  light: d.range('light', 0.35, 0.9),
  night: d.chance('night', 0.6),
  glow: d.range('glow', 0, 1),
});

const habitatGene = (d: Draw): HabitatGene => ({
  kind: 'aquatic',
  murk: d.range('murk', 0.25, 1),
  current: d.range('current', 0.4, 1),
});

const moveGene = (d: Draw): MoveGene => ({
  gait: d.pick<GaitKind>('gait', ['undulate', 'undulate', 'jet', 'drift']),
  rate: d.range('rate', 0.3, 0.7),
  vigor: d.range('vigor', 0.35, 1),
  waves: d.range('waves', 0.6, 1.8),
  restless: d.range('restless', 0.1, 1),
  shy: d.range('shy', 0.2, 1),
  field: d.int('field', 0, 0x7fffffff),
});

/** Seeds are shown and shared as plain numbers of at most six digits. */
export const SEED_MAX = 999999;

export function newSeed(): number {
  return 1 + Math.floor(Math.random() * SEED_MAX);
}

/** The species of a seed. */
export function fromSeed(seed: number): Genome {
  return {
    seeds: [seed],
    body: bodyGene(drawFor(seed, 'body')),
    cover: coverGene(drawFor(seed, 'cover')),
    pattern: patternGene(drawFor(seed, 'pattern')),
    palette: paletteGene(drawFor(seed, 'palette')),
    habitat: habitatGene(drawFor(seed, 'habitat')),
    move: moveGene(drawFor(seed, 'move')),
  };
}

/** Blends the numeric fields of two genes at `t`; other fields come from the nearer parent. */
function blend<T extends object>(a: T, b: T, t: number): T {
  const out: Record<string, unknown> = {};
  const ra = a as Record<string, unknown>, rb = b as Record<string, unknown>;
  for (const key of Object.keys(ra)) {
    const va = ra[key], vb = rb[key];
    out[key] = typeof va === 'number' && typeof vb === 'number' ? va + (vb - va) * t : t < 0.5 ? va : vb;
  }
  return out as T;
}

/**
 * The cross of two species. Each gene is inherited whole from one parent, or blended between
 * the two, as drawn from the pair of seeds: the same pair always gives the same offspring,
 * and a × b differs from b × a.
 */
export function cross(a: number, b: number): Genome {
  const ga = fromSeed(a), gb = fromSeed(b);
  const d = drawFor(mixSeeds(a, b), 'cross');
  const inherit = <T extends object>(gene: string, x: T, y: T): T => {
    const how = d.unit(gene);
    if (how < 0.3) return x;
    if (how < 0.6) return y;
    return blend(x, y, d.range(`${gene}.mix`, 0.3, 0.7));
  };
  const cover = inherit('cover', ga.cover, gb.cover);
  cover.count = Math.round(cover.count);
  cover.down = Math.round(cover.down);
  cover.whorls = Math.round(cover.whorls);
  const body = inherit('body', ga.body, gb.body);
  body.ribs = Math.round(body.ribs);
  body.lobes = Math.round(body.lobes);
  // Hues blend the short way round the wheel.
  const palette = inherit('palette', ga.palette, gb.palette);
  if (palette !== ga.palette && palette !== gb.palette) {
    const t = d.range('palette.mix', 0.3, 0.7);
    const delta = ((gb.palette.hue - ga.palette.hue + 540) % 360) - 180;
    palette.hue = (ga.palette.hue + delta * t + 360) % 360;
  }
  return {
    seeds: [a, b],
    body,
    cover,
    pattern: inherit('pattern', ga.pattern, gb.pattern),
    palette,
    habitat: inherit('habitat', ga.habitat, gb.habitat),
    move: inherit('move', ga.move, gb.move),
  };
}

/** "Ignota sp. 4821" or "Ignota 4821 × 77". */
export function label(genome: Genome): string {
  return genome.seeds.length === 1 ? `Ignota sp. ${genome.seeds[0]}` : `Ignota ${genome.seeds[0]} × ${genome.seeds[1]}`;
}

/** The link fragment: "#4821" or "#4821x77" (shown as 4821 × 77). */
export function toHash(genome: Genome): string {
  return `#${genome.seeds.join('x')}`;
}

/** Reads a link fragment; null if it names no creature. Accepts "x" or "×" between seeds. */
export function fromHash(hash: string): Genome | null {
  const text = decodeURIComponent(hash.replace(/^#/, '')).trim();
  const match = /^(\d{1,9})(?:\s*[x×]\s*(\d{1,9}))?$/i.exec(text);
  if (!match) return null;
  const a = Number(match[1]);
  if (match[2] === undefined) return fromSeed(a);
  return cross(a, Number(match[2]));
}
