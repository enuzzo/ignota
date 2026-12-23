import { Vector3 } from 'three/webgpu';
import { hill, max, noise, step } from '../nature/field';
import type { Bed } from '../nature/stone';
import type { RGB, Water } from './water';

type Mound = [x: number, z: number, height: number, rx: number, rz: number];
/** A floor: how steeply it climbs to the rear pane, its mounds, and the sand that cuts through them. */
export function land(mounds: Mound[], { rise = 1, base = -2.455, edge, dip = 0.4 }: { rise?: number; base?: number; edge?: Bed; dip?: number } = {}): Bed {
  return (x, z) => {
    const rear = (2.5 - z) * 0.2;
    const swell = 0.057 * noise(x * 1.19, z * 1.71) + 0.027 * noise(x * 3.86, z * 2.7) + 0.009 * noise(x * 12, z * 16);
    let y = 0;
    for (const [cx, cz, h, rx, rz] of mounds) y += h * hill(x, z, cx, cz, rx, rz);
    // Planted ground stands above the sand it borders.
    const bank = edge ? dip * step(0, 0.8, edge(x, z)) : 0;
    const open = edge ? step(-0.3, 0.2, edge(x, z)) : 1;
    return base + rise * (0.48 * rear + 0.28 * rear * rear) + (y * (0.25 + 0.75 * open) + bank) * step(2.56, 1.72, z) + swell * (0.17 + 0.83 * step(2.5, 2.07, z)) * (0.35 + 0.65 * open);
  };
}

/** A sand path: its centre line by depth, narrow at the rear, wide at the front pane. */
export const path = (centre: (z: number) => number, rear = 0.12, front = 1.5): Bed => (x, z) => {
  const t = max(0, 2.5 - z) / 5, half = front + (rear - front) * t ** 0.62;
  return Math.abs(x - centre(z) + 0.08 * noise(x * 6, z * 6) + 0.12 * noise(z * 2.1, x * 0.7)) - max(0.05, half);
};

const v = (r: number, g: number, b: number) => new Vector3(r, g, b);
/** The three settings of the planted tanks: noon, evening, moon. */
const day: [Vector3, Vector3][] = [
  [v(1, 1, 1), v(1, 1, 1)],
  [v(1.29, 0.89, 0.56), v(1.56, 0.78, 0.38)],
  [v(0.17, 0.31, 0.52), v(0.012, 0.054, 0.089)],
];
/** The three settings of the reef. */
const tide: [Vector3, Vector3][] = [
  [v(1, 1, 1), v(0.009, 0.132, 0.318)],
  [v(1.24, 0.83, 0.53), v(0.149, 0.196, 0.157)],
  // Some red stays in the moonlight, or red corals would turn black.
  [v(0.25, 0.34, 0.86), v(0.014, 0.04, 0.165)],
];
const ambient = (r: number, g: number, b: number): [Vector3, Vector3][] => [[v(1, 1, 1), v(r, g, b)], tide[1], tide[2]];
const clear = { loss: [0.02, 0.0136, 0.012] as RGB, glow: [0.72, 0.86, 0.93] as RGB, shafts: 0.3 };
export const waters = {
  /** A lit white panel behind clear water. */
  white: { ...clear, wall: [[0.62, 0.84, 0.98], [0.76, 0.94, 1]], pale: true, lighting: day } as Water,
  mist: { loss: [0.034, 0.024, 0.021], glow: [0.66, 0.82, 0.86], shafts: 0.35, wall: [[0.42, 0.62, 0.68], [0.8, 0.95, 0.98]], pale: true, lighting: day } as Water,
  spring: { loss: [0.075, 0.026, 0.02], glow: [0.2, 0.66, 0.74], shafts: 0.75, wall: [[0.05, 0.26, 0.34], [0.22, 0.66, 0.74]], lighting: day } as Water,
  green: { loss: [0.052, 0.03, 0.046], glow: [0.3, 0.46, 0.26], shafts: 0.5, wall: [[0.07, 0.13, 0.07], [0.42, 0.62, 0.4]], lighting: day } as Water,
  shade: { loss: [0.078, 0.055, 0.06], glow: [0.06, 0.13, 0.11], shafts: 0.6, wall: [[0.008, 0.02, 0.024], [0.02, 0.055, 0.06]], lighting: day } as Water,
  /** Tea coloured. The moon is less blue here, or the brown would turn to olive. */
  amber: { loss: [0.03, 0.062, 0.12], glow: [0.52, 0.27, 0.075], shafts: 0.6, wall: [[0.1, 0.034, 0.006], [0.5, 0.24, 0.055]], lighting: [day[0], day[1], [v(0.29, 0.3, 0.44), day[2][1]]] } as Water,
};
export const seas = {
  reef: { loss: [0.12, 0.06, 0.044], glow: [0.012, 0.17, 0.36], shafts: 0.85, wall: [[0.004, 0.04, 0.11], [0.014, 0.12, 0.26]], lighting: tide } as Water,
  lagoon: { loss: [0.075, 0.026, 0.02], glow: [0.1, 0.5, 0.6], shafts: 0.9, wall: [[0.07, 0.36, 0.44], [0.16, 0.6, 0.68]], lighting: ambient(0.05, 0.27, 0.34) } as Water,
  kelp: { loss: [0.075, 0.042, 0.075], glow: [0.17, 0.31, 0.15], shafts: 1.1, wall: [[0.01, 0.045, 0.035], [0.17, 0.33, 0.15]], lighting: ambient(0.09, 0.14, 0.06) } as Water,
  mangrove: { loss: [0.05, 0.036, 0.062], glow: [0.36, 0.48, 0.27], shafts: 0.85, wall: [[0.06, 0.11, 0.065], [0.36, 0.5, 0.28]], lighting: ambient(0.12, 0.17, 0.09) } as Water,
  cave: { loss: [0.11, 0.06, 0.042], glow: [0.01, 0.16, 0.38], shafts: 1.1, wall: [[0.004, 0.03, 0.09], [0.012, 0.1, 0.26]], lighting: tide } as Water,
  cliff: { loss: [0.13, 0.066, 0.04], glow: [0.012, 0.1, 0.32], shafts: 0.6, wall: [[0.002, 0.014, 0.06], [0.01, 0.075, 0.23]], lighting: tide } as Water,
};
/** A bright place on the wall of any of them. */
export const lit = (water: Water, sun: Water['sun']): Water => ({ ...water, sun });

export const looks = {
  slate: { dark: [0.05, 0.06, 0.068], pale: [0.2, 0.225, 0.235], scale: 0.5, bump: 3 },
  limestone: { dark: [0.34, 0.31, 0.24], pale: [0.74, 0.7, 0.58], relief: 'scallop', scale: 0.4, bump: 2.6 },
  cobble: { dark: [0.12, 0.12, 0.115], pale: [0.42, 0.4, 0.36], relief: 'scallop', scale: 0.22, bump: 0.5 },
  dragon: { dark: [0.17, 0.085, 0.04], pale: [0.5, 0.3, 0.16], relief: 'scallop', scale: 0.85, bump: 3.4 },
  reef: { dark: [0.13, 0.105, 0.11], pale: [0.42, 0.35, 0.31], relief: 'scallop', scale: 0.7, bump: 2.8, crust: [[0.34, 0.11, 0.2], 0.5] },
  /** Rock that corals have all but covered: what shows between them is dark. */
  overgrown: { dark: [0.045, 0.04, 0.05], pale: [0.2, 0.165, 0.17], relief: 'scallop', scale: 0.7, bump: 2.8, crust: [[0.26, 0.09, 0.17], 0.3], mantle: [[0.25, 0.07, 0.17], [0.05, 0.15, 0.13], [0.25, 0.115, 0.05]] },
  lava: { dark: [0.05, 0.03, 0.026], pale: [0.2, 0.11, 0.085], relief: 'scallop', scale: 1.1, bump: 3 },
} as const satisfies Record<string, import('./rock').Look>;

/** Water of a world that does not exist: what it takes, what it gives back, its wall, its lamp and its shade. */
export const world = (loss: RGB, glow: RGB, low: RGB, high: RGB, lamp: RGB, shade: RGB, more: Partial<Water> = {}): Water => ({
  loss, glow, shafts: 0.8, wall: [low, high], cast: shade,
  lighting: [[v(...lamp), v(...shade)], [v(lamp[0] * 1.2, lamp[1] * 0.75, lamp[2] * 0.6), v(shade[0] * 1.5 + 0.03, shade[1] * 0.9, shade[2] * 0.7)], [v(lamp[0] * 0.2, lamp[1] * 0.3, lamp[2] * 0.6), v(shade[0] * 0.15, shade[1] * 0.25, shade[2] * 0.5)]],
  ...more,
});
