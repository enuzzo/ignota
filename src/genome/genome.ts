import { drawFor, mixSeeds, type Draw } from './hash';

/**
 * The genome: seven independent genes. A creature is fully described by it, and it is fully
 * derived from a seed (or from two seeds, for a cross). Field names are part of the format:
 * renaming one changes every existing creature.
 */

export type CoverKind = 'tentacle' | 'club' | 'cilia' | 'frond';
export type PatternKind = 'bands' | 'spots' | 'veins' | 'dip';
export type Harmony = 'analogous' | 'complement' | 'triad' | 'mono';
export type HabitatKind = 'aquatic' | 'terrestrial' | 'micro';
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
  /**
   * Fields below were appended on 2026-12-10 for the livery generator (docs/LIVERIES.md);
   * `kind` and `frequency` above are no longer read but stay drawn, so nothing else moves.
   */
  /** Livery family: a unit read against LIVERY_FORMS. */
  livery: number;
  /** Scale of the livery on the body, 0 coarse to 1 fine. */
  grain: number;
  /** Irregularity: warp, breathing widths, forks and ends. */
  warp: number;
  /** Margin band: 0 none to 1 wide. */
  rim: number;
  /** Which colour role draws the lines, spots and nets. */
  roles: number;
  /** The organs' own treatment: a unit read against TRIM_FORMS. */
  trim: number;
  /** Fine speckle, 0 none to 1 dense. */
  speck: number;
  /** Lines or canals round a part, 0 few to 1 many. */
  lines: number;
  /**
   * Appended 2026-12-11 (deep-sea references): photophores, fine points of light over skin and
   * veils. Below 0.4 none; above, from sparse to dense (creature/photophores.ts).
   */
  stars: number;
}

/**
 * `glass` is no longer drawn by the gene: only a plan of clear drifters wears it (Plan.livery).
 * `leopard` (2026-12-11, deep-sea reference 36) is never drawn by the gene either: abyssal sea
 * angels and the veiled drifter wear it.
 */
export type LiveryKind = 'rimmed' | 'lined' | 'maze' | 'chromatophore' | 'mottle' | 'glass' | 'leopard';
export type TrimKind = 'tipped' | 'subapical' | 'banded' | 'clear';

/**
 * Upper bounds of each livery family on `pattern.livery`. Frozen, like PLAN_FORMS: a slice may
 * be relabelled or split, its bounds never move. 2026-12-11 (owner): ocellate and glass left the
 * pool; ocellate's slice [0.33, 0.49) went to maze and chromatophore, glass's [0.74, 0.86) to
 * rimmed, lined and mottle, so each kept family holds about a fifth of the unit.
 */
export const LIVERY_FORMS: readonly [number, LiveryKind][] = [
  [0.16, 'rimmed'], [0.33, 'lined'], [0.4, 'maze'], [0.49, 'chromatophore'], [0.62, 'maze'], [0.74, 'chromatophore'],
  [0.78, 'rimmed'], [0.81, 'lined'], [0.86, 'mottle'], [1, 'mottle'],
];

/** Upper bounds of each organ treatment on `pattern.trim`. Frozen. */
export const TRIM_FORMS: readonly [number, TrimKind][] = [[0.3, 'tipped'], [0.6, 'subapical'], [0.8, 'banded'], [1, 'clear']];

const readForm = <T>(forms: readonly [number, T][], unit: number): T => {
  for (const [bound, kind] of forms) if (unit < bound) return kind;
  return forms[forms.length - 1][1];
};
export const liveryKind = (gene: PatternGene): LiveryKind => readForm(LIVERY_FORMS, gene.livery);
export const trimKind = (gene: PatternGene): TrimKind => readForm(TRIM_FORMS, gene.trim);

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
  /**
   * Appended 2026-12-11 (deep-sea references): below ABYSS_SHARE (dark water) or ABYSS_DAY (pale
   * water) an aquatic animal wears the cobalt flesh and coral flush of deep-water animals.
   */
  abyss: number;
}

/** Shares of aquatic animals in the abyssal look, in dark and in pale water. Frozen. */
export const ABYSS_SHARE = 0.5;
export const ABYSS_DAY = 0.22;

/** Whether an animal wears the abyssal look (palette.ts): aquatic only. */
export function abyssal(genome: Pick<Genome, 'palette' | 'habitat'>): boolean {
  if (genome.habitat.kind !== 'aquatic') return false;
  return genome.palette.abyss < (genome.palette.night ? ABYSS_SHARE : ABYSS_DAY);
}

export interface HabitatGene {
  kind: HabitatKind;
  /** Suspended matter, 0 clear to 1 thick. */
  murk: number;
  /** Strength of the ambient current (water), or of the breeze (land). */
  current: number;
  /**
   * Appended 2026-12-10, the land axis. A unit read against LAND_SHARE, and only for seeds above
   * AQUATIC_SEEDS: every seed that existed before land creatures stays aquatic forever.
   */
  land: number;
  /** What a land creature stands on: a unit read against the ground's frozen list of surfaces. */
  surface: number;
  /** Dust, pollen and droplets in the air on land, 0 clear to 1 hazy. */
  air: number;
}

/**
 * Seeds up to this one were shared while every creature lived in water: they stay aquatic.
 * New seeds are drawn up to SEED_MAX (seven digits), and a share LAND_SHARE of those above this
 * bound live on land. Both numbers are frozen.
 */
export const AQUATIC_SEEDS = 999999;
export const LAND_SHARE = 0.4;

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

/**
 * How the coat is shared out over the body: several kinds of element, each in its own zones
 * (head crown, back, flanks, belly). Choices are stored as units and read through frozen
 * tables in the builder (creature/coat.ts), so the gene never indexes a list that may grow.
 */
export interface OrganGene {
  /** Kinds of element on the body, 2 to 4. */
  kinds: number;
  /** Which zones share a kind: a unit read against the table for that many kinds. */
  layout: number;
  /** One unit per slot, choosing that slot's kind from the slot's pool. */
  first: number;
  second: number;
  third: number;
  fourth: number;
  /** Shares of short stubs and of tall elements within every coat. */
  stubs: number;
  tall: number;
  /** Element budget, 0 sparse to 1 dense. */
  density: number;
  /** How far the slots after the first lean to the pattern colour, 0 to 1. */
  tone: number;
  /** Seed of the wandering borders between zones. */
  borders: number;
  /** Carpet of grains in the gaps, 0 sparse to 1 full. */
  carpet: number;
}

/** Body plans. The plan gene stores a unit read against PLAN_FORMS, never an index. */
export type PlanKind = 'swimmer' | 'tube' | 'bell' | 'trumpet' | 'urchin' | 'frond' | 'spiral' | 'flora' | 'drifter' | 'sporangia';

/**
 * Upper bounds of each plan on the plan gene's `form` unit. Frozen: a new plan must take its
 * range by splitting an existing one (so only seeds in that slice change plan), never by
 * shifting the bounds.
 */
export const PLAN_FORMS: readonly [number, PlanKind][] = [
  // 2026-12-10: the spiral (the reference's signature) took the first half of the swimmer's
  // slice and the last eighth of every other slice: a fifth of all seeds.
  // 2026-12-10: the nudibranch (sea slug, docs/FAUNA-NOTES.md) took the last two fifths of the
  // swimmer's slice and the last third of the urchin's.
  // 2026-12-11: the sea slugs were dropped; the same two slices became the pelagic drifters
  // (comb jelly, salp chain, sea angel). Only the label changed: the bounds did not move.
  [0.1, 'spiral'], [0.16, 'swimmer'], [0.2, 'drifter'],
  [0.34, 'tube'], [0.36, 'spiral'], [0.5, 'bell'], [0.52, 'spiral'], [0.66, 'trumpet'], [0.68, 'spiral'],
  [0.7733, 'urchin'], [0.82, 'drifter'], [0.84, 'spiral'], [0.98, 'frond'], [1, 'spiral'],
];

/**
 * The body plan: which kind of animal (swimmer, tube anemone, bell, trumpet, urchin, rooted
 * frond) and a few proportions every plan reads in its own way. All units in 0..1.
 */
export interface PlanGene {
  umbra?: boolean;
  pisces?: boolean;
  /** The donor's seed identifies the family table on crosses involving a 212 or 213 specimen. */
  microSeed?: number;
  /** Read against PLAN_FORMS. */
  form: number;
  /** Overall size. */
  size: number;
  /** Height or length against width. */
  tall: number;
  /** How wide a disc, bell or rim opens. */
  flare: number;
  /** Ribs on columns and bells: count and depth. */
  ribs: number;
  /** Repeated parts: buds, bulbs, branches. */
  count: number;
  /** Rows, length and density of the fringes on margins and rims. */
  fringe: number;
  /** Tilt and curve of the parts. */
  lean: number;
  /** Frills and lappets. */
  skirt: number;
  /** Reach of hanging or trailing parts. */
  reach: number;
  /**
   * Fields below were appended on 2026-12-10 for the real families (docs/FAUNA-NOTES.md);
   * nothing above moved.
   */
  /** Which real family a plan draws on: a unit read against that plan's own frozen table. */
  family: number;
  /** Raup's whorl expansion rate W, as a unit each spiral family maps to its own range. */
  whorl: number;
  /** Raup's distance D of the generating curve from the axis (0 involute, 1 an open coil). */
  gap: number;
  /** Raup's translation T along the axis (0 flat like an ammonite, 1 a tall turret). */
  rise: number;
  /** Shape of the generating curve (round, oval, keeled, lobed). */
  curve: number;
  /** Below a fixed threshold the animal stays true to its family; above, it is altered. */
  oddity: number;
  /** A coil dialled by hand (story/): growth per turn, how open, how tall. No seed ever sets it. */
  coil?: { W: number; D: number; T: number };
}

/**
 * Plans of land creatures: the same `form` unit, read against this table instead of PLAN_FORMS
 * when the habitat is terrestrial. Land seeds went live on 2026-12-10, so each family takes its
 * range by splitting a slice, as PLAN_FORMS does. [0, 0.5) is the first land plan's (the rooted
 * aquatic forms stand on the ground until it lands); [0.5, 1) is the flora's gardens (the
 * flora session splits it by `planPlace`).
 */
export const LAND_FORMS: readonly [number, PlanKind][] = [
  // 2026-12-11: the stalked sporangia (owner's choice) replaced the aquatic stand-ins. [0, 0.2)
  // is theirs for good. 2026-12-22: [0.2, 0.5), kept until now, went to the woven families, ten
  // plants and fungi and the first three land animals (landFamilies.ts splits it).
  [0.2, 'sporangia'], [0.5, 'flora'], [1, 'flora'],
];

/** The plan of a creature: water and land read the form unit against their own tables. */
export function planOf(genome: Pick<Genome, 'plan' | 'habitat'>): PlanKind {
  if (genome.habitat.kind !== 'terrestrial') return planKind(genome.plan);
  for (const [bound, kind] of LAND_FORMS) if (genome.plan.form < bound) return kind;
  return LAND_FORMS[LAND_FORMS.length - 1][1];
}

export function planKind(gene: PlanGene): PlanKind {
  for (const [bound, kind] of PLAN_FORMS) if (gene.form < bound) return kind;
  return PLAN_FORMS[PLAN_FORMS.length - 1][1];
}

/**
 * Where the form unit falls inside its own slice, 0..1: a plan may split it further. Pass the
 * habitat so land seeds are placed in LAND_FORMS.
 */
export function planPlace(gene: PlanGene, habitat?: Pick<HabitatGene, 'kind'>): number {
  let low = 0;
  for (const [bound] of habitat?.kind === 'terrestrial' ? LAND_FORMS : PLAN_FORMS) {
    if (gene.form < bound) return (gene.form - low) / (bound - low);
    low = bound;
  }
  return 0.999;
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
  organs: OrganGene;
  plan: PlanGene;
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
  livery: d.unit('livery'),
  grain: d.unit('grain'),
  warp: d.unit('warp'),
  rim: d.unit('rim'),
  roles: d.unit('roles'),
  trim: d.unit('trim'),
  speck: d.unit('speck'),
  lines: d.unit('lines'),
  stars: d.unit('stars'),
});

const paletteGene = (d: Draw): PaletteGene => ({
  hue: d.range('hue', 0, 360),
  harmony: d.pick<Harmony>('harmony', ['analogous', 'analogous', 'complement', 'triad', 'mono']),
  chroma: d.range('chroma', 0.35, 1),
  light: d.range('light', 0.35, 0.9),
  night: d.chance('night', 0.6),
  glow: d.range('glow', 0, 1),
  abyss: d.unit('abyss'),
});

const habitatGene = (d: Draw, seed: number): HabitatGene => {
  const land = d.unit('land');
  return {
    kind: seed >= MICRO_FIRST ? 'micro' : seed > AQUATIC_SEEDS && land < LAND_SHARE ? 'terrestrial' : 'aquatic',
    murk: d.range('murk', 0.25, 1),
    current: d.range('current', 0.4, 1),
    land,
    surface: d.unit('surface'),
    air: d.unit('air'),
  };
};

const moveGene = (d: Draw): MoveGene => ({
  gait: d.pick<GaitKind>('gait', ['undulate', 'undulate', 'jet', 'drift']),
  rate: d.range('rate', 0.3, 0.7),
  vigor: d.range('vigor', 0.35, 1),
  waves: d.range('waves', 0.6, 1.8),
  restless: d.range('restless', 0.1, 1),
  shy: d.range('shy', 0.2, 1),
  field: d.int('field', 0, 0x7fffffff),
});

const organGene = (d: Draw): OrganGene => ({
  kinds: d.int('kinds', 2, 4),
  layout: d.unit('layout'),
  first: d.unit('first'),
  second: d.unit('second'),
  third: d.unit('third'),
  fourth: d.unit('fourth'),
  stubs: d.range('stubs', 0.1, 0.3),
  tall: d.range('tall', 0.05, 0.18),
  density: d.unit('density'),
  tone: d.unit('tone'),
  borders: d.int('borders', 0, 0x7fffffff),
  carpet: d.range('carpet', 0.5, 1),
});

const planGene = (d: Draw): PlanGene => ({
  form: d.unit('form'),
  size: d.unit('size'),
  tall: d.unit('tall'),
  flare: d.unit('flare'),
  ribs: d.unit('ribs'),
  count: d.unit('count'),
  fringe: d.unit('fringe'),
  lean: d.unit('lean'),
  skirt: d.unit('skirt'),
  reach: d.unit('reach'),
  family: d.unit('family'),
  whorl: d.unit('whorl'),
  gap: d.unit('gap'),
  rise: d.unit('rise'),
  curve: d.unit('curve'),
  oddity: d.unit('oddity'),
});

/**
 * Seeds are shown and shared as plain numbers. Six digits until land creatures (2026-12-10),
 * seven since: the new range is where land seeds live (see AQUATIC_SEEDS).
 */
export const SEED_MAX = 9999999;

// The old decoder accepted nine digits, including manually composed links.
export const MICRO_FIRST = 1_000_000_000;
export const LIVE_FIRST = 2_100_000_000;
export const MICROBE_FIRST = 2_120_000_000;
/** 2026-12-22: the larger life of the pond, and dividing cells, in a namespace of their own. */
export const POND_FIRST = 2_130_000_000;
/** Seeds whose family unit reads a table of its own (212 and 213): a cross has to say which. */
export const isMicrobeSeed = (seed: number) => seed >= MICROBE_FIRST && seed < POND_FIRST + 10_000_000;
const UMBRA_FIRST = 2_000_000_000;
export const PISCES_FIRST = 2_020_000_000;
export const MICRO_LAST = 1_999_999_999;
export const BIOMES = ['aquatic', 'terrestrial', 'micro', 'both', 'all'] as const;
export type Biome = typeof BIOMES[number];

export function newSeed(filter: Biome = 'both'): number {
  if (filter === 'micro' || (filter === 'all' && Math.random() < 1 / 3)) {
    const roll = Math.random();
    if (roll < .34) return MICROBE_FIRST + Math.floor(Math.random() * 10_000_000);
    if (roll < .72) return POND_FIRST + Math.floor(Math.random() * 10_000_000);
    if (roll < .92) return LIVE_FIRST + Math.floor(Math.random() * 10_000_000);
    return MICRO_FIRST + Math.floor(Math.random() * (MICRO_LAST - MICRO_FIRST + 1));
  }
  if (filter !== 'terrestrial' && Math.random() < .012) return UMBRA_FIRST + Math.floor(Math.random() * 10_000_000);
  for (;;) {
    const seed = 1 + Math.floor(Math.random() * SEED_MAX);
    const kind = habitatGene(drawFor(seed, 'habitat'), seed).kind;
    if (filter !== 'both' && filter !== 'all' && kind !== filter) continue;
    // Replace only aquatic draws so the land and microscope shares stay intact.
    if (kind === 'aquatic' && Math.random() < .07) return PISCES_FIRST + Math.floor(Math.random() * 10_000_000);
    return seed;
  }
}

/** The species of a seed. */
export function fromSeed(seed: number): Genome {
  // A new namespace keeps every legacy nine-digit specimen intact.
  if (seed >= UMBRA_FIRST && seed < UMBRA_FIRST + 10_000_000) {
    const g = fromSeed(seed - UMBRA_FIRST);
    g.seeds = [seed];
    g.habitat.kind = 'aquatic';
    g.plan.form = .18;
    g.plan.umbra = true;
    return g;
  }
  const g: Genome = {
    seeds: [seed],
    body: bodyGene(drawFor(seed, 'body')),
    cover: coverGene(drawFor(seed, 'cover')),
    pattern: patternGene(drawFor(seed, 'pattern')),
    palette: paletteGene(drawFor(seed, 'palette')),
    habitat: habitatGene(drawFor(seed, 'habitat'), seed),
    move: moveGene(drawFor(seed, 'move')),
    organs: organGene(drawFor(seed, 'organs')),
    plan: planGene(drawFor(seed, 'plan')),
  };
  if (seed >= PISCES_FIRST && seed < PISCES_FIRST + 10_000_000) {
    g.habitat.kind = 'aquatic';
    g.plan.form = .105;
    g.plan.pisces = true;
    g.move.gait = 'undulate';
  }
  return g;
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
  const organs = inherit('organs', ga.organs, gb.organs);
  organs.kinds = Math.round(organs.kinds);
  organs.borders = Math.round(organs.borders);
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
  // The plan is inherited whole: a blended form unit would land on a third plan. Its
  // proportions may still blend.
  const habitat = inherit('habitat', ga.habitat, gb.habitat);
  const microCross = habitat.kind === 'micro' && (isMicrobeSeed(a) || isMicrobeSeed(b));
  const fishCross = ga.plan.pisces || gb.plan.pisces;
  let donor = d.unit('plan') < 0.5 ? ga : gb;
  // A family from a different habitat cannot be read against this plan table.
  if ((microCross || fishCross) && donor.habitat.kind !== habitat.kind) donor = ga.habitat.kind === habitat.kind ? ga : gb;
  const planParent = donor.plan;
  // The family and its alteration come with the form, for the same reason.
  const plan = { ...inherit('plan.shape', ga.plan, gb.plan), form: planParent.form, family: planParent.family, umbra: planParent.umbra, oddity: planParent.oddity };
  if (microCross) plan.microSeed = donor.seeds[0];
  if (fishCross) plan.pisces = planParent.pisces;
  const move = inherit('move', ga.move, gb.move);
  if (plan.pisces) move.gait = 'undulate';
  // The livery family and the organs' treatment come whole from one parent: a blended unit
  // would land on a third family.
  const pattern = inherit('pattern', ga.pattern, gb.pattern);
  const liveryParent = d.unit('livery') < 0.5 ? ga.pattern : gb.pattern;
  pattern.livery = liveryParent.livery;
  pattern.trim = liveryParent.trim;
  return {
    seeds: [a, b],
    body,
    cover,
    pattern,
    palette,
    habitat,
    move,
    organs,
    plan,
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
  const seeds = text.split(/[x×]/i, 3).map(s => s.trim());
  // Ten-digit IDs are reserved for valves, Umbra, Pisces, plankton, microbes and pond life.
  if (seeds.length > 2 || !seeds.every(s => /^(\d{1,9}|1\d{9}|2(?:00|02|10|12|13)\d{7})$/.test(s))) return null;
  return seeds.length === 1 ? fromSeed(Number(seeds[0])) : cross(Number(seeds[0]), Number(seeds[1]));
}
