// Colour at the waterline and the substrate, in display sRGB. Each
// graduated screen is a separate optical layer from the animal's lamp.
export const screens = {
  natural: ['#91b9cb', '#fcf4d7', 'Original', 'Originale'],
  midnight: ['#07132e', '#12356b', 'Midnight blue', 'Blu notte'],
  pelagic: ['#387eaf', '#041737', 'Deep water', 'Acqua profonda'],
  opal: ['#c7d9df', '#fffdf2', 'Opal', 'Opale'],
  jade: ['#0c3a34', '#78a98b', 'Jade', 'Giada'],
  tea: ['#371b10', '#d4a566', 'Amber', 'Ambra'],
  basalt: ['#161619', '#010205', 'Basalt', 'Basalto'],
} as const;
export type Screen = keyof typeof screens;
export const screenNames = Object.keys(screens) as Screen[];
export function screenOf(value: string | null): Screen {
  return screenNames.find((s) => s === value) ?? 'natural';
}
