// How each species moves. Appearance lives in species.ts, movement lives here.
type Gait = [size: number, cruise: number, tempo: number, lag: number, displacement: number, rowing: number];

const gaits: Record<string, Gait> = {
  hatchet: [0.44, 0.79, 0.9, 1.95, 0.16, 1.17],
  angel: [0.94, 0.64, 0.63, 1.4, 0.09, 1.56],
  cory: [0.32, 0.77, 1.09, 2.24, 0.18, 1.21],
  guppy: [0.39, 0.82, 1.04, 1.97, 0.177, 1.04],
  betta: [0.56, 0.58, 0.71, 1.98, 0.174, 1.39],
  danio: [0.37, 1.21, 1.18, 2.32, 0.204, 0.86],
  rasbora: [0.385, 1, 0.97, 1.99, 0.177, 0.87],
  barb: [0.51, 1.13, 1.16, 1.98, 0.187, 1.06],
  molly: [0.65, 0.92, 0.83, 1.82, 0.176, 1.16],
  platy: [0.48, 0.94, 0.91, 1.74, 0.172, 1.13],
  sword: [0.64, 1.07, 0.87, 2, 0.174, 0.94],
  honey: [0.49, 0.62, 0.68, 1.65, 0.118, 1.58],
  discus: [0.99, 0.56, 0.6, 1.43, 0.07, 1.68],
  ram: [0.55, 0.78, 0.87, 1.68, 0.129, 1.33],
  loach: [0.76, 0.96, 0.91, 2.31, 0.21, 0.97],
  bristle: [0.74, 0.55, 0.69, 2.41, 0.209, 1.23],
  oto: [0.37, 0.78, 0.98, 2.36, 0.196, 1.16],
  boesemani: [0.69, 1.06, 0.86, 1.78, 0.163, 0.95],
  kuhli: [0.62, 0.71, 1.02, 3.05, 0.24, 0.82],
  pearl: [0.84, 0.6, 0.64, 1.62, 0.112, 1.55],
  killi: [0.42, 0.74, 0.95, 1.92, 0.168, 1.12],
  apisto: [0.5, 0.72, 0.88, 1.74, 0.137, 1.35],
  twig: [0.86, 0.4, 0.58, 2.2, 0.12, 1.08],
  congo: [0.62, 1.03, 0.86, 1.82, 0.166, 0.98],
  galaxy: [0.27, 0.98, 1.16, 2.05, 0.19, 0.95],
  flame: [0.52, 0.86, 0.95, 1.66, 0.122, 1.5],
  copper: [0.72, 0.68, 0.74, 1.55, 0.094, 1.62],
  goby: [0.52, 0.66, 0.88, 2.16, 0.178, 1.34],
  anthias: [0.5, 1.08, 1.02, 1.88, 0.171, 1.18],
  fairy: [0.55, 1.03, 0.94, 1.9, 0.135, 1.55],
  castagnola: [0.53, 0.96, 0.97, 1.96, 0.176, 1.19],
  barbier: [0.64, 0.98, 0.94, 1.87, 0.168, 1.2],
  julis: [0.74, 1.02, 0.84, 2.38, 0.18, 1.5],
  gem: [0.86, 0.92, 0.83, 1.65, 0.129, 1.5],
  conspic: [0.9, 0.78, 0.8, 1.68, 0.118, 1.48],
  daedalma: [0.7, 0.76, 0.86, 1.6, 0.104, 1.56],
  powder: [0.88, 1.08, 0.82, 1.63, 0.13, 1.5],
  femina: [0.7, 1.0, 0.86, 2.2, 0.17, 1.52],
  goldflake: [0.8, 0.8, 0.84, 1.67, 0.12, 1.48],
  leopard: [0.6, 0.88, 0.9, 2.05, 0.15, 1.55],
  bartlett: [0.48, 1.1, 1.03, 1.9, 0.172, 1.2],
  threadfin: [0.34, 0.62, 0.86, 1.7, 0.124, 1.45],
  redbar: [0.55, 1.02, 0.98, 1.88, 0.168, 1.2],
  snapper: [1.12, 0.84, 0.68, 1.74, 0.15, 1.2],
  clown: [0.64, 0.75, 1.12, 1.91, 0.178, 1.3],
  regal: [0.89, 1.14, 0.79, 1.62, 0.13, 1.47],
  yellow: [0.8, 0.94, 0.86, 1.64, 0.128, 1.52],
  chromis: [0.44, 1.02, 1.03, 1.98, 0.18, 1.17],
  gramma: [0.48, 0.78, 0.96, 1.96, 0.158, 1.26],
  banggai: [0.56, 0.54, 0.7, 1.67, 0.106, 1.58],
  fire: [0.51, 0.8, 0.94, 2.22, 0.199, 1.29],
  cleaner: [0.56, 1.06, 0.87, 2.43, 0.195, 1.47],
  sixline: [0.47, 1.07, 1.02, 1.84, 0.123, 1.62],
  damsel: [0.45, 1.02, 1.04, 1.86, 0.154, 1.25],
  purple: [0.83, 0.99, 0.84, 1.67, 0.133, 1.46],
  mandarin: [0.53, 0.58, 0.77, 2.21, 0.146, 1.77],
};

/** The wave has all its width a little beyond the root of the tail, and the head swings by this much against it. */
export const WAVE_END = 1.12, HEAD_SWING = 0.0725;

export function gaitOf(id: string, hinge: number) {
  const row = gaits[id];
  if (!row) throw new Error(`No gait for ${id}`);
  const [size, cruise, tempo, lag, displacement, rowing] = row;
  const wave = { onset: Math.max(0.15, hinge - 0.032), lag, displacement, roll: 0.05 + displacement * 0.62 };
  return { size, cruise, tempo, wave, rowing };
}

// How a species behaves and which organs push it. Speeds in body lengths
// per second, rates in rad/s, stride in body lengths per tail beat.
//   tail   beats and glides            row    pectoral oars, tail trailing
//   disc   deep body, sculls, glides   waddle clownfish, much tail, little way
//   hang   just below the surface      hop    rests on the bottom, hops
//   cling  holds on to rock and wood   crawl  hovers over the sand on its fins
//   perch  holds station into the current, darts
export type Mode = 'tail' | 'row' | 'disc' | 'waddle' | 'hang' | 'hop' | 'cling' | 'crawl' | 'perch';
export interface Manner {
  mode: Mode;
  roam: number;
  travel: number;
  turn: number;
  stride: number;
  beat: number; // slowest working tail beat, Hz
  heed: number; // how much a neighbour's heading matters
  hover: number; // the next four are chances at each decision
  peck: number;
  chase: number;
  stray: number;
  spread: number; // looseness of the shoal
  nerves: number; // startles per minute and pod
  pause?: number; // rests this many times longer, swims as much shorter
  guard?: number; // keeps others of its kind this many lengths away from a place of its own
  owl?: number; // 0 sleeps in the dark, 0.5 does not care, 1 wakes up in it
}

const base: Record<Mode, Omit<Manner, 'mode'>> = {
  tail: { roam: 1.15, travel: 2.5, turn: 5.2, stride: 0.82, beat: 1.79, heed: 0.42, hover: 0.24, peck: 0.13, chase: 0.04, stray: 0.05, spread: 1, nerves: 1.1 },
  row: { roam: 1.05, travel: 1.9, turn: 3.4, stride: 0.92, beat: 1.48, heed: 0.2, hover: 0.14, peck: 0.3, chase: 0.06, stray: 0.1, spread: 1.25, nerves: 0.5 },
  disc: { roam: 0.5, travel: 1, turn: 2.1, stride: 0.95, beat: 0.9, heed: 0.18, hover: 0.42, peck: 0.13, chase: 0.05, stray: 0.05, spread: 1.05, nerves: 0.35 },
  waddle: { roam: 0.62, travel: 1.2, turn: 3.8, stride: 0.4, beat: 1.48, heed: 0.08, hover: 0.34, peck: 0.16, chase: 0.1, stray: 0.04, spread: 0.85, nerves: 0.4 },
  hang: { roam: 0.55, travel: 1.5, turn: 3.6, stride: 0.71, beat: 1.56, heed: 0.3, hover: 0.55, peck: 0.12, chase: 0.03, stray: 0.05, spread: 1.15, nerves: 0.9 },
  hop: { roam: 1.5, travel: 2, turn: 5, stride: 0.74, beat: 2.18, heed: 0.22, hover: 0.46, peck: 0.3, chase: 0.02, stray: 0.05, spread: 1.05, nerves: 0.7 },
  cling: { roam: 1.1, travel: 1.4, turn: 3.2, stride: 0.64, beat: 1.87, heed: 0, hover: 0.72, peck: 0.16, chase: 0.02, stray: 0.1, spread: 1.6, nerves: 0.3 },
  crawl: { roam: 0.4, travel: 0.7, turn: 2.6, stride: 0.64, beat: 1.09, heed: 0, hover: 0.45, peck: 0.38, chase: 0.02, stray: 0.1, spread: 1.4, nerves: 0.2 },
  perch: { roam: 0.55, travel: 1.4, turn: 3.6, stride: 0.71, beat: 1.64, heed: 0.12, hover: 0.68, peck: 0.12, chase: 0.05, stray: 0.02, spread: 1, nerves: 0.8 },
};

const own: Record<string, [Mode, Partial<Manner>?]> = {
  ember: ['tail', { heed: 0.3, hover: 0.3, roam: 1.2 }],
  cardinal: ['tail', { heed: 0.38, roam: 1.05 }],
  rummy: ['tail', { heed: 0.62, hover: 0.12, roam: 1.3, spread: 0.92 }],
  danio: ['tail', { heed: 0.5, hover: 0.06, roam: 1.9, travel: 3, chase: 0.13, turn: 6.4, beat: 2.34 }],
  rasbora: ['tail', { heed: 0.42, hover: 0.26 }],
  barb: ['tail', { heed: 0.35, chase: 0.18, roam: 1.3 }],
  guppy: ['tail', { heed: 0.1, chase: 0.1, roam: 0.85, stride: 0.54, beat: 2.11 }],
  molly: ['tail', { heed: 0.12, peck: 0.3, roam: 0.8, beat: 1.4 }],
  platy: ['tail', { heed: 0.1, peck: 0.3, roam: 0.8, beat: 1.56 }],
  sword: ['tail', { heed: 0.12, chase: 0.15, roam: 1 }],
  boesemani: ['tail', { heed: 0.4, chase: 0.1, roam: 1.25, beat: 1.48 }],
  hatchet: ['hang'],
  angel: ['disc', { roam: 0.46 }],
  discus: ['disc', { roam: 0.4, turn: 1.8 }],
  honey: ['disc', { roam: 0.55, turn: 2.6, beat: 1.17 }],
  betta: ['disc', { roam: 0.5, stray: 0.3, turn: 2.8, beat: 1.09 }],
  ram: ['disc', { guard: 3, roam: 0.65, turn: 3.2, beat: 1.33, chase: 0.12 }],
  banggai: ['disc', { roam: 0.4, hover: 0.62, turn: 2.6, beat: 1.09 }],
  cory: ['hop'],
  loach: ['hop', { roam: 1.2, travel: 1.9, beat: 1.64, chase: 0.12, hover: 0.34 }],
  bristle: ['cling'],
  oto: ['cling', { hover: 0.6, peck: 0.24, turn: 4.4 }],
  kuhli: ['hop', { roam: 1.2, travel: 1.5, turn: 5.6, hover: 0.55, spread: 0.7, pause: 1.4 }],
  pearl: ['disc', { roam: 0.5, turn: 2.4, beat: 1.09 }],
  killi: ['hang', { roam: 0.6, chase: 0.12, hover: 0.5 }],
  apisto: ['hop', { guard: 3.4, roam: 0.7, travel: 1.4, turn: 3.8, chase: 0.14, hover: 0.5 }],
  twig: ['cling', { roam: 0.6, travel: 0.8, turn: 1.8, hover: 0.86, pause: 2 }],
  congo: ['tail', { heed: 0.4, roam: 1.25, beat: 1.4, chase: 0.08 }],
  galaxy: ['tail', { heed: 0.2, roam: 0.9, hover: 0.36, chase: 0.1 }],
  flame: ['row', { guard: 3, roam: 0.8, stray: 0.25, peck: 0.38 }],
  copper: ['disc', { roam: 0.6, turn: 2.6, peck: 0.3, beat: 1.09 }],
  goby: ['hop', { roam: 0.5, travel: 1.2, hover: 0.7, turn: 4, pause: 2.2 }],
  anthias: ['row', { heed: 0.3, hover: 0.3, nerves: 1, turn: 4.6, chase: 0.1 }],
  fairy: ['row', { roam: 1.1, stray: 0.2, turn: 4.4 }],
  castagnola: ['row', { heed: 0.28, hover: 0.4, peck: 0.26, nerves: 1, spread: 1.15, turn: 4.2 }],
  barbier: ['row', { heed: 0.26, hover: 0.36, nerves: 0.9, turn: 4.2, chase: 0.1 }],
  julis: ['row', { roam: 1.1, stray: 0.06, hover: 0.08, peck: 0.5, turn: 4 }],
  gem: ['row', { roam: 0.95, peck: 0.36 }],
  conspic: ['row', { roam: 0.7, hover: 0.26, peck: 0.24, stray: 0.2, turn: 2.8 }],
  daedalma: ['disc', { heed: 0.34, roam: 0.7, hover: 0.3, peck: 0.3, turn: 2.8, spread: 0.85, beat: 1.09 }],
  powder: ['row', { roam: 1.25, peck: 0.34, chase: 0.14 }],
  femina: ['row', { heed: 0.24, roam: 1.05, hover: 0.08, peck: 0.44, turn: 4 }],
  goldflake: ['row', { roam: 0.75, hover: 0.22, peck: 0.32, turn: 3 }],
  leopard: ['row', { roam: 0.85, hover: 0.12, peck: 0.52, turn: 4 }],
  bartlett: ['row', { heed: 0.32, hover: 0.28, nerves: 1, turn: 4.6, chase: 0.08 }],
  threadfin: ['disc', { heed: 0.3, roam: 0.36, hover: 0.66, peck: 0.08, turn: 3.2, spread: 0.72, beat: 1.25, nerves: 0.8 }],
  redbar: ['row', { heed: 0.28, hover: 0.34, nerves: 0.9, turn: 4.2, chase: 0.1 }],
  snapper: ['tail', { heed: 0.1, roam: 0.6, travel: 1.4, turn: 2.2, hover: 0.18, peck: 0.42, chase: 0.02, beat: 1.05, nerves: 0.2 }],
  mandarin: ['crawl'],
  clown: ['waddle', { guard: 2, chase: 0.04 }],
  fire: ['perch'],
  gramma: ['perch', { guard: 3.4, hover: 0.5, chase: 0.12 }],
  chromis: ['row', { heed: 0.34, hover: 0.26, peck: 0.24, nerves: 1, spread: 1.05, turn: 4.4 }],
  damsel: ['row', { guard: 3.2, chase: 0.03, turn: 4.8, heed: 0.06 }],
  regal: ['row', { roam: 1.3 }],
  yellow: ['row', { roam: 0.95 }],
  purple: ['row', { roam: 0.95 }],
  cleaner: ['row', { roam: 1.2, stray: 0.25, turn: 4.2 }],
  sixline: ['row', { stray: 0.25, turn: 4.4 }],
};

// Who does not go to sleep with the lamp. Armoured and coolie catfishes and loaches feed in the dark,
// so do cardinalfishes and snappers; the small clingers do a little of everything at any hour.
const owls: Record<string, number> = { kuhli: 1, bristle: 1, loach: 1, twig: 0.85, cory: 0.7, oto: 0.4, banggai: 0.9, snapper: 0.9 };

// The nocturnal lineages share the bodies of the tetras but not their
// manners: longer pauses, long glides, wide slow turns, few alarms.
export function mannerOf(id: string, night: boolean): Manner {
  const [mode, change] = own[id] ?? own.rummy;
  const m: Manner = { mode, owl: owls[id] ?? 0, ...base[mode], ...change };
  if (!night) return m;
  return {
    ...m, roam: m.roam * 0.62, travel: m.travel * 0.66, turn: m.turn * 0.55, stride: m.stride * 1.12,
    beat: m.beat * 0.54, heed: m.heed * 0.7, hover: m.hover + 0.2, chase: m.chase * 0.4, nerves: m.nerves * 0.4,
    spread: m.spread * 1.18,
  };
}
