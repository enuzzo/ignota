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
