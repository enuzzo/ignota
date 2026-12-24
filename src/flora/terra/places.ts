import { Color, Vector3 } from 'three/webgpu';
import { oklch } from '../../creature/palette';
import type { Surface } from '../../render/ground';
import type { LandRig } from '../../render/land';
import type { SoilColours } from '../../render/soil';
import type { CarpetOptions } from '../carpet';
import { flora } from '../materials';
import { living } from './living';
import alp from '../plates/alp.jpg';
import birch from '../plates/birch.jpg';
import cave from '../plates/cave.jpg';
import dawn from '../plates/dawn.jpg';
import desert from '../plates/desert.jpg';
import night from '../plates/night.jpg';
import rain from '../plates/rain.jpg';

/**
 * Where a land specimen lives: hour, weather, distance, ground and what grows on it. A family
 * names the places it can stand in and the genome picks one, so siblings meet different light.
 */
export type PlaceName = 'glade' | 'birch' | 'dawn' | 'rain' | 'cave' | 'alp' | 'desert' | 'night' | 'overcast';

export interface Place {
  rig: 'A' | 'B' | 'C' | 'N' | 'D';
  light?: Partial<LandRig>;
  backdrop: Partial<LandRig>;
  surface: Surface;
  relief: number;
  detail: number;
  soil?: Partial<SoilColours>;
  foliage?: [string, string, string, string];
  /** Moss (two tones), spore stalks, stones and soil of the carpet. */
  moss: [Color, Color, Color, Color, Color];
  carpet: Partial<CarpetOptions>;
  /** Seen through drops and glass. */
  sky: string;
  floor: string;
  dark: boolean;
  /** Strength of the air. */
  wind: number;
  /** Dew on every surface, 0 none to 1. */
  dew?: number;
  /** Fallen leaves on the floor, 0 none, and their colours. */
  litter?: { share: number; colours: string[] };
  /** What changes in the light when an animal is the subject: more rim on hairs and antennae, shade one can see into. */
  beast?: Partial<LandRig>;
}

const greens: Place['moss'] = [oklch(0.66, 0.14, 128), oklch(0.6, 0.12, 105), oklch(0.42, 0.11, 35), oklch(0.45, 0.015, 70), oklch(0.24, 0.03, 60)];

export const PLACES: Record<PlaceName, Place> = {
  // Late sun through a wood: warm, from behind.
  glade: {
    rig: 'B', backdrop: {}, light: { keyFrom: new Vector3(-6, 3.1, -3), keyLight: 12.8, keySize: 1, fill: 0.15, environment: 0.22, backLight: 3, leaves: 0.7 }, surface: 'moss', relief: 0.05, detail: 0.05, soil: { moss: '#56682c', tip: '#a3ad58', dry: '#7d7440', peat: '#2a2417' }, moss: greens, carpet: { shoots: 6000 },
    sky: '#e6d8a0', floor: '#22300f', dew: 0.45, dark: false, wind: 1, litter: { share: 0.12, colours: ['#6b4423', '#8a5a2a', '#4d331f'] },
  },
  // White autumn fog among birches, a floor of orange leaves.
  birch: {
    rig: 'A', surface: 'soil', relief: 0.15, detail: 0.4,
    light: { keyFrom: new Vector3(4.6, 4.2, -2.6), keyLight: 10.8, keySize: 1.5, keyColour: '#ffe6cb', backFrom: new Vector3(-3, 3, -6), backLight: 2, leaves: 0.35, sky: '#e8e6e6', bounce: '#8a4a20', fill: 0.18, environment: 0.25, low: '#7a3f1c', high: '#d9cfca' },
    backdrop: { wood: 'fog', plate: birch, plateLift: 0.1, low: '#6e3a1b', high: '#ddd6d2' },
    soil: { moss: '#4c4a24', tip: '#8b7434', dry: '#8a5a2c', peat: '#22150c', litter: '#9c5a26', wet: 0.35, stones: ['#6e6862', '#9a9184', '#4c4844'] },
    foliage: ['#4a2410', '#9c4f1c', '#cf8338', '#e8c08a'],
    moss: [oklch(0.55, 0.1, 112), oklch(0.5, 0.09, 85), oklch(0.45, 0.12, 40), oklch(0.5, 0.015, 60), oklch(0.2, 0.03, 50)],
    carpet: { shoots: 2600, grit: 500 }, sky: '#f4efec', floor: '#6a3416', dew: 0.6, dark: false, wind: 0.6,
    litter: { share: 1, colours: ['#b5581c', '#d08a2e', '#8a3d17', '#6b3a1e', '#c9a04a'] },
  },
  // Pink dawn over a wet meadow.
  dawn: {
    rig: 'B', surface: 'moss', relief: 0.05, detail: 0.05,
    light: { keyFrom: new Vector3(4.5, 2.2, -4), keyLight: 12.2, keySize: 1.1, keyColour: '#ffac80', backFrom: new Vector3(-3.5, 3.5, 3), backLight: 0.9, leaves: 0.25, sky: '#c79fb0', bounce: '#5e6a48', fill: 0.17, environment: 0.21, low: '#5f6f4c', high: '#f3a193' },
    backdrop: { wood: 'fog', plate: dawn, plateLift: 0.06, low: '#64744f', high: '#f0a598' },
    soil: { moss: '#3e5a34', tip: '#8fae74', dry: '#7d8250', wet: 0.7 }, foliage: ['#2c3a26', '#5c7448', '#a4a878', '#f2c3a4'],
    moss: [oklch(0.6, 0.1, 135), oklch(0.62, 0.09, 110), oklch(0.5, 0.12, 20), oklch(0.5, 0.02, 40), oklch(0.26, 0.03, 60)],
    carpet: { shoots: 6500 }, sky: '#ffc2b0', floor: '#4a5a3a', dew: 1, dark: false, wind: 0.8,
  },
  // Rainforest under rain: cold green light, everything wet.
  rain: {
    rig: 'A', surface: 'moss', relief: 0.05, detail: 0.05,
    light: { keyFrom: new Vector3(-3, 7, -1.5), keyLight: 10.8, keySize: 1.8, leaves: 0.5, keyColour: '#e4fbf0', backFrom: new Vector3(3, 4, -5), backLight: 2.2, sky: '#a8d6c6', bounce: '#2c4a28', fill: 0.18, environment: 0.26, low: '#0d2a18', high: '#5fa088' },
    beast: { backLight: 3.4, fill: 0.21 },
    backdrop: { plate: rain, plateLift: 0.04, low: '#0f2c1a', high: '#6cab94' },
    soil: { moss: '#3c6a36', tip: '#86b56a', peat: '#262317', wet: 0.9 }, foliage: ['#06170c', '#14401f', '#2f7a3a', '#7fc09a'],
    moss: [oklch(0.62, 0.11, 137), oklch(0.6, 0.1, 122), oklch(0.4, 0.1, 30), oklch(0.36, 0.02, 160), oklch(0.18, 0.025, 80)],
    carpet: { shoots: 7000 }, sky: '#b9e6d6', floor: '#0c2413', dew: 1, dark: false, wind: 0.35,
  },
  // The mouth of a cave: one cold shaft, amber rock in the dark.
  cave: {
    rig: 'C', surface: 'stone', relief: 0.35, detail: 0.6,
    light: { keyFrom: new Vector3(-4.2, 6, -2.2), keyDistance: 6, keySize: 0.9, keyLight: 7.6, keyColour: '#d2e8ff', backFrom: new Vector3(4, 1.6, -4), backLight: 2.8, environment: 0.3, sky: '#6b8cac', bounce: '#7a4a20', fill: 0.15, low: '#0c0a08', high: '#2a3440' },
    beast: { keyLight: 9.6, keySize: 1.2, backLight: 4.6, environment: 0.4, fill: 0.21 },
    backdrop: { wood: 'cave', plate: cave, plateLift: 0.02, low: '#120c07', high: '#39424a' },
    soil: { peat: '#1c1611', wet: 1, lichen: 0, stones: ['#4c3a2a', '#7a6048', '#262a2e'] }, foliage: ['#0a0705', '#2c1a0c', '#6a3c18', '#b9793a'],
    moss: [oklch(0.4, 0.07, 150), oklch(0.36, 0.05, 110), oklch(0.36, 0.08, 40), oklch(0.36, 0.04, 60), oklch(0.14, 0.02, 60)],
    carpet: { shoots: 500, stones: 60, grit: 900 }, sky: '#9cc4e8', floor: '#2b180a', dew: 0.5, dark: true, wind: 0.15,
  },
  // High mountain, hard clean light, blue shade.
  alp: {
    rig: 'A', surface: 'stone', relief: 0.35, detail: 0.7,
    light: { keyFrom: new Vector3(4.6, 4.6, 2.4), keyDistance: 8, keySize: 0.7, keyLight: 12.8, keyColour: '#fff1dc', backFrom: new Vector3(-4, 3, -5), backLight: 1.5, sky: '#7ea6de', bounce: '#6a665c', fill: 0.14, environment: 0.19, low: '#5a606a', high: '#9db3cf' },
    backdrop: { wood: 'rock', plate: alp, plateLift: 0.02, low: '#646a74', high: '#a9bdd6' },
    soil: { moss: '#59663a', tip: '#a3a660', dry: '#8d8350', peat: '#3a342c', stones: ['#8a8c90', '#b4b0a6', '#565c66'], lichen: 1, wet: 0.05 }, foliage: ['#22262e', '#4a505a', '#838a94', '#c6cad0'],
    moss: [oklch(0.56, 0.09, 115), oklch(0.55, 0.08, 90), oklch(0.48, 0.13, 30), oklch(0.62, 0.012, 240), oklch(0.32, 0.02, 70)],
    carpet: { shoots: 1100, stones: 90, grit: 1200 }, sky: '#8db6f0', floor: '#4a4c52', dark: false, wind: 1.6,
  },
  // Desert floor at the end of the day.
  desert: {
    rig: 'D', surface: 'crust', relief: 1, detail: 1, light: { keyFrom: new Vector3(-5.8, 3.4, -3), keyLight: 10.8, keySize: 0.9, keyColour: '#ffe4d0', fill: 0.16, environment: 0.19 }, backdrop: { low: '#8a6f6c', high: '#f2a596', plate: desert, plateLift: 0.02 },
    moss: [oklch(0.5, 0.06, 70), oklch(0.5, 0.06, 70), oklch(0.5, 0.08, 40), oklch(0.5, 0.05, 40), oklch(0.45, 0.06, 55)],
    carpet: { shoots: 0, stones: 220, grit: 1600, rock: 'desert', plates: 60 }, sky: '#ffd9c4', floor: '#7a5140', dark: false, wind: 0.9,
  },
  // Night, for what glows.
  night: {
    rig: 'N', surface: 'moss', relief: 0.05, detail: 0.05, backdrop: { plate: night, plateLift: 0.05, low: '#03070c', high: '#0b1a2a' },
    light: { keyFrom: new Vector3(-2.6, 5, -3.4), keyLight: 8.1, keySize: 1.1, backLight: 2.8, environment: 0.12, fill: 0.10, sky: '#34507e', leaves: 0.55 },
    beast: { keyLight: 11.5, keySize: 1.6, backLight: 5.2, environment: 0.24, fill: 0.2, sky: '#4a6ca6', leaves: 0.3 },
    moss: [oklch(0.4, 0.09, 165), oklch(0.36, 0.08, 140), oklch(0.36, 0.08, 40), oklch(0.36, 0.02, 220), oklch(0.16, 0.02, 80)],
    carpet: { shoots: 6500 }, sky: '#3f6e98', floor: '#040a08', dew: 0.5, dark: true, wind: 0.4,
  },
  // Bright day under leaves: the sun comes through in patches.
  overcast: {
    rig: 'A', surface: 'moss', relief: 0.05, detail: 0.05, backdrop: { low: '#38472a', high: '#b4c2a2' },
    light: { keyFrom: new Vector3(4, 5.6, -1.6), keyLight: 12.2, keySize: 1.2, keyColour: '#fff3da', backFrom: new Vector3(-3, 3.4, -5), backLight: 2, fill: 0.17, environment: 0.26, leaves: 0.65 }, soil: { moss: '#56682c', tip: '#a3ad58', dry: '#7d7440', peat: '#2a2417' },
    moss: greens, carpet: { shoots: 6500 }, sky: '#dfe8ea', floor: '#27351a', dew: 0.4, dark: false, wind: 0.6,
  },
};

/** Turns the sun of a place about the vertical, so siblings in one place are lit from two sides. */
export function lightOf(place: Place, rigFrom: Vector3, turn: number): Partial<LandRig> {
  const from = (place.light?.keyFrom ?? rigFrom).clone().applyAxisAngle(new Vector3(0, 1, 0), turn);
  return { ...place.light, keyFrom: from };
}

/** Puts the place's colours in the shared uniforms of the carpet and of glass. */
export function dress(place: Place) {
  const [moss, moss2, seta, stone, soil] = place.moss;
  flora.moss.value.copy(moss);
  flora.moss2.value.copy(moss2);
  flora.seta.value.copy(seta);
  flora.stone.value.copy(stone);
  flora.soil.value.copy(soil);
  flora.pool.value = 0;
  living.sky.value.set(place.sky);
  living.floor.value.set(place.floor);
}
