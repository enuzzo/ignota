// How each species moves. Appearance lives in species.ts, movement lives here.
type Gait = [size: number, cruise: number, tempo: number, lag: number, displacement: number, rowing: number];

const gaits: Record<string, Gait> = {
  hatchet: [0.44, 0.79, 0.9, 4.65, 0.145, 1.17],
  angel: [0.94, 0.64, 0.63, 3.19, 0.082, 1.56],
  cory: [0.32, 0.77, 1.09, 5.34, 0.164, 1.21],
  guppy: [0.39, 0.82, 1.04, 4.68, 0.161, 1.04],
  betta: [0.56, 0.58, 0.71, 4.72, 0.158, 1.39],
  danio: [0.37, 1.21, 1.18, 5.52, 0.185, 0.86],
  rasbora: [0.385, 1, 0.97, 4.73, 0.161, 0.87],
  barb: [0.51, 1.13, 1.16, 4.72, 0.17, 1.06],
  molly: [0.65, 0.92, 0.83, 4.33, 0.16, 1.16],
  platy: [0.48, 0.94, 0.91, 4.15, 0.156, 1.13],
  sword: [0.64, 1.07, 0.87, 4.76, 0.158, 0.94],
  honey: [0.49, 0.62, 0.68, 3.93, 0.107, 1.58],
  discus: [0.99, 0.56, 0.6, 3.4, 0.064, 1.68],
  ram: [0.55, 0.78, 0.87, 4.01, 0.117, 1.33],
  loach: [0.76, 0.96, 0.91, 5.5, 0.191, 0.97],
  bristle: [0.74, 0.55, 0.69, 5.74, 0.19, 1.23],
  oto: [0.37, 0.78, 0.98, 5.61, 0.178, 1.16],
  boesemani: [0.69, 1.06, 0.86, 4.24, 0.148, 0.95],
  clown: [0.64, 0.75, 1.12, 4.54, 0.162, 1.3],
  regal: [0.89, 1.14, 0.79, 3.86, 0.118, 1.47],
  yellow: [0.8, 0.94, 0.86, 3.9, 0.116, 1.52],
  chromis: [0.44, 1.02, 1.03, 4.71, 0.164, 1.17],
  gramma: [0.48, 0.78, 0.96, 4.66, 0.144, 1.26],
  banggai: [0.56, 0.54, 0.7, 3.97, 0.096, 1.58],
  fire: [0.51, 0.8, 0.94, 5.29, 0.181, 1.29],
  cleaner: [0.56, 1.06, 0.87, 5.78, 0.177, 1.47],
  sixline: [0.47, 1.07, 1.02, 4.39, 0.112, 1.62],
  damsel: [0.45, 1.02, 1.04, 4.43, 0.14, 1.25],
  purple: [0.83, 0.99, 0.84, 3.97, 0.121, 1.46],
  mandarin: [0.53, 0.58, 0.77, 5.25, 0.133, 1.77],
};

export function gaitOf(id: string, hinge: number) {
  const row = gaits[id];
  if (!row) throw new Error(`No gait for ${id}`);
  const [size, cruise, tempo, lag, displacement, rowing] = row;
  const wave = { onset: Math.max(0.15, hinge - 0.032), lag, displacement, roll: 0.05 + displacement * 0.68 };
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
}

const base: Record<Mode, Omit<Manner, 'mode'>> = {
  tail: { roam: 1.15, travel: 2.5, turn: 5.2, stride: 0.64, beat: 2.3, heed: 0.42, hover: 0.24, peck: 0.13, chase: 0.04, stray: 0.05, spread: 1, nerves: 1.1 },
  row: { roam: 1.05, travel: 1.9, turn: 3.4, stride: 0.72, beat: 1.9, heed: 0.2, hover: 0.14, peck: 0.3, chase: 0.06, stray: 0.1, spread: 1.25, nerves: 0.5 },
  disc: { roam: 0.5, travel: 1, turn: 2.1, stride: 0.74, beat: 1.15, heed: 0.18, hover: 0.42, peck: 0.13, chase: 0.05, stray: 0.05, spread: 1.05, nerves: 0.35 },
  waddle: { roam: 0.62, travel: 1.2, turn: 3.8, stride: 0.31, beat: 1.9, heed: 0.08, hover: 0.34, peck: 0.16, chase: 0.1, stray: 0.04, spread: 0.85, nerves: 0.4 },
  hang: { roam: 0.55, travel: 1.5, turn: 3.6, stride: 0.55, beat: 2, heed: 0.3, hover: 0.55, peck: 0.12, chase: 0.03, stray: 0.05, spread: 1.15, nerves: 0.9 },
  hop: { roam: 1.5, travel: 2, turn: 5, stride: 0.58, beat: 2.8, heed: 0.22, hover: 0.46, peck: 0.3, chase: 0.02, stray: 0.05, spread: 1.05, nerves: 0.7 },
  cling: { roam: 1.1, travel: 1.4, turn: 3.2, stride: 0.5, beat: 2.4, heed: 0, hover: 0.72, peck: 0.16, chase: 0.02, stray: 0.1, spread: 1.6, nerves: 0.3 },
  crawl: { roam: 0.4, travel: 0.7, turn: 2.6, stride: 0.5, beat: 1.4, heed: 0, hover: 0.45, peck: 0.38, chase: 0.02, stray: 0.1, spread: 1.4, nerves: 0.2 },
  perch: { roam: 0.55, travel: 1.4, turn: 3.6, stride: 0.55, beat: 2.1, heed: 0.12, hover: 0.68, peck: 0.12, chase: 0.05, stray: 0.02, spread: 1, nerves: 0.8 },
};

const own: Record<string, [Mode, Partial<Manner>?]> = {
  ember: ['tail', { heed: 0.3, hover: 0.3, roam: 1.2 }],
  cardinal: ['tail', { heed: 0.38, roam: 1.05 }],
  rummy: ['tail', { heed: 0.62, hover: 0.12, roam: 1.3, spread: 0.92 }],
  danio: ['tail', { heed: 0.5, hover: 0.06, roam: 1.9, travel: 3, chase: 0.13, turn: 6.4, beat: 3 }],
  rasbora: ['tail', { heed: 0.42, hover: 0.26 }],
  barb: ['tail', { heed: 0.35, chase: 0.18, roam: 1.3 }],
  guppy: ['tail', { heed: 0.1, chase: 0.16, roam: 0.85, stride: 0.42, beat: 2.7 }],
  molly: ['tail', { heed: 0.12, peck: 0.3, roam: 0.8, beat: 1.8 }],
  platy: ['tail', { heed: 0.1, peck: 0.3, roam: 0.8, beat: 2 }],
  sword: ['tail', { heed: 0.12, chase: 0.15, roam: 1 }],
  boesemani: ['tail', { heed: 0.4, chase: 0.1, roam: 1.25, beat: 1.9 }],
  hatchet: ['hang'],
  angel: ['disc', { roam: 0.46 }],
  discus: ['disc', { roam: 0.4, turn: 1.8 }],
  honey: ['disc', { roam: 0.55, turn: 2.6, beat: 1.5 }],
  betta: ['disc', { roam: 0.5, stray: 0.3, turn: 2.8, beat: 1.4 }],
  ram: ['disc', { roam: 0.65, turn: 3.2, beat: 1.7, chase: 0.12 }],
  banggai: ['disc', { roam: 0.4, hover: 0.62, turn: 2.6, beat: 1.4 }],
  cory: ['hop'],
  loach: ['hop', { roam: 1.2, travel: 1.9, beat: 2.1, chase: 0.12, hover: 0.34 }],
  bristle: ['cling'],
  oto: ['cling', { hover: 0.6, peck: 0.24, turn: 4.4 }],
  mandarin: ['crawl'],
  clown: ['waddle'],
  fire: ['perch'],
  gramma: ['perch', { hover: 0.5, chase: 0.12 }],
  chromis: ['row', { heed: 0.34, hover: 0.26, peck: 0.24, nerves: 1, spread: 1.05, turn: 4.4 }],
  damsel: ['row', { chase: 0.22, turn: 4.8, heed: 0.06 }],
  regal: ['row', { roam: 1.3 }],
  yellow: ['row', { roam: 0.95 }],
  purple: ['row', { roam: 0.95 }],
  cleaner: ['row', { roam: 1.2, stray: 0.25, turn: 4.2 }],
  sixline: ['row', { stray: 0.25, turn: 4.4 }],
};

// The nocturnal lineages share the bodies of the tetras but not their
// manners: longer pauses, long glides, wide slow turns, few alarms.
export function mannerOf(id: string, night: boolean): Manner {
  const [mode, change] = own[id] ?? own.rummy;
  const m = { mode, ...base[mode], ...change };
  if (!night) return m;
  return {
    ...m, roam: m.roam * 0.62, travel: m.travel * 0.66, turn: m.turn * 0.55, stride: m.stride * 1.12,
    beat: m.beat * 0.54, heed: m.heed * 0.7, hover: m.hover + 0.2, chase: m.chase * 0.4, nerves: m.nerves * 0.4,
    spread: m.spread * 1.18,
  };
}
