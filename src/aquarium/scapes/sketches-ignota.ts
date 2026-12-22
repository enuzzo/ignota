import { Vector3 } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import { PI, cos, hill, noise, sin } from '../nature/field';
import type { Scape } from './kit';
import { land } from './places';
import type { Look, Ring } from './rock';
import type { RGB, Water } from './water';

const v = (r: number, g: number, b: number) => new Vector3(r, g, b);
/** Water of a world that does not exist: what it takes, what it gives back, its wall, its lamp and its shade. */
const world = (loss: RGB, glow: RGB, low: RGB, high: RGB, lamp: RGB, shade: RGB, sun?: Water['sun'], shafts = 0.8, pale = false): Water => ({
  loss, glow, shafts, wall: [low, high], sun, pale,
  lighting: [[v(...lamp), v(...shade)], [v(lamp[0] * 1.2, lamp[1] * 0.75, lamp[2] * 0.6), v(shade[0] * 1.5 + 0.03, shade[1] * 0.9, shade[2] * 0.7)], [v(lamp[0] * 0.2, lamp[1] * 0.3, lamp[2] * 0.6), v(shade[0] * 0.15, shade[1] * 0.25, shade[2] * 0.5)]],
});
const bare = (tint: RGB) => ({ edge: () => -1, tint });

const themis: Scape = {
  id: 'themis', name: 'Themis', kind: 'ignota',
  water: world([0.05, 0.05, 0.03], [0.52, 0.42, 0.66], [0.16, 0.11, 0.24], [0.62, 0.5, 0.7], [1.05, 0.95, 1.1], [0.2, 0.15, 0.3], [1.3, 0.3, 2.4, 1.6, [0.4, 0.3, 0.26]]),
  bed: land([[1.2, -0.3, 0.3, 2.6, 1.5]], { rise: 0.9 }), floor: bare([0.85, 0.75, 1.0]),
  build(kit) {
    // Standing stones round a court, seen from its open side. The tallest is behind, left of the axis.
    kit.rock({ dark: [0.05, 0.045, 0.07], pale: [0.22, 0.19, 0.27], scale: 0.5, bump: 2.8, film: [[0.2, 0.16, 0.3], 0.3] }, (r) => {
      r.shards(Array.from({ length: 10 }, (_, i) => { const q = (k: number) => unitAt(8000 + i, k), a = 0.35 + (i / 9) * (2 * PI - 0.7) + PI / 2, x = 1.6 + 3.3 * cos(a), z = -0.35 + 1.75 * sin(a), h = 1.35 + 2.1 * hill(x, z, 2.5, -2, 1.7, 1.6) + 0.7 * q(0); return [x, z, h * (z > 0.6 ? 0.42 : 1), 0.32 + 0.13 * q(1), 0.26 + 0.1 * q(2), 0.16 * (q(3) - 0.5), 0.1, 0.12 * (q(4) - 0.5)]; }));
      r.shards([[-4.5, 0.2, 0.9, 0.95, 0.32, 0.6, 0.1, -0.1], [-3.5, 0.8, 0.35, 0.6, 0.26, 0.2, 0, 0]]);
    });
    // The court is a garden of jewel anemones. Nothing grows outside.
    for (let i = 0; i < 15; i++) { const q = (k: number) => unitAt(8020 + i, k), a = i * 2.4, d = Math.sqrt((i + 0.4) / 15); kit.settlers.push({ seed: [1000343, 1000012, 1000185, 1000211][i % 4], x: 1.6 + 2.3 * d * cos(a), z: -0.35 + 1.0 * d * sin(a), size: 1.25 - 0.55 * d + 0.25 * q(0), turn: 6 * q(1), glow: 0.9 }); }
    kit.swimmers.push([1001482, 'feather', 1.5, 0.75, 1.0, -0.1, 0.9], [1000101, 'oar', 0.45, -2.6, 0.7, 0.2, 0.8], [1000101, 'oar', 0.38, -3.4, 0.2, -0.4, 0.8], [1000101, 'oar', 0.34, -1.9, 1.5, -0.6, 0.8], [1000101, 'oar', 0.32, -4.2, 1.1, 0.1, 0.8]);
  },
};

const urania: Scape = {
  id: 'urania', name: 'Urania', kind: 'ignota',
  water: world([0.03, 0.035, 0.03], [0.02, 0.025, 0.06], [0.004, 0.004, 0.012], [0.012, 0.014, 0.04], [1.35, 1.08, 0.78], [0.02, 0.025, 0.07], [-5.6, 1.6, 2.6, 2.4, [0.5, 0.26, 0.08]], 0.5),
  bed: land([[-2.8, -1.2, 0.35, 3, 1.4]], { rise: 0.5 }), floor: bare([0.24, 0.23, 0.3]),
  build(kit) {
    // Spheres of glass thread at rest in the dark, each lit on the side of one sun.
    kit.swimmers.push(
      [1000043, 'feather', 3.2, 1.75, 0.05, -0.6, 0.3], [1000031, 'feather', 1.35, -2.35, 0.95, 0.1, 0.5], [1000141, 'feather', 0.95, -4.1, -0.75, 0.5, 0.6],
      [1000076, 'feather', 0.7, 4.6, 1.4, 0.3, 0.5], [1000183, 'feather', 0.5, -0.75, -1.35, 0.9, 0.9], [1000265, 'feather', 0.42, -1.1, 1.9, -0.8, 0.6], [1000274, 'feather', 0.5, 4.5, -1.35, 0.7, 0.7],
      ...Array.from({ length: 12 }, (_, i) => { const q = (k: number) => unitAt(8100 + i, k); return [1002213, 'feather', 0.1 + 0.1 * q(0), -5.2 + 10.4 * q(1), -1.6 + 3.7 * q(2), -1.8 + 3.2 * q(3), 1] as [number, 'feather', number, number, number, number, number]; }));
  },
};

const amalthea: Scape = {
  id: 'amalthea', name: 'Amalthea', kind: 'ignota',
  water: world([0.04, 0.055, 0.08], [0.5, 0.34, 0.16], [0.1, 0.05, 0.02], [0.52, 0.33, 0.14], [1.15, 1, 0.78], [0.18, 0.12, 0.07], [-2.6, 1.4, 2.4, 1.8, [0.45, 0.32, 0.14]]),
  bed: land([[1.6, -0.5, 0.35, 2.6, 1.5], [-4.6, -1, 0.3, 1.8, 1.4]], { rise: 0.8 }), floor: bare([1.05, 0.85, 0.58]),
  build(kit) {
    // One shell, taller than a man would believe, half sunk in its sand.
    const at: [number, number] = [1.55, -0.45], rings: Ring[] = [];
    for (let i = 0; i <= 74; i++) { const a = i * 0.262, q = 0.17 * Math.exp(0.1435 * a), rib = 1 + 0.1 * (i % 2 ? 1 : -1); rings.push([at[0] + q * cos(a + 2.35), at[1] + q * sin(a + 2.35), -0.55 + 0.05 * sin(a), q * 0.27 * rib]); }
    kit.rock({ dark: [0.15, 0.085, 0.045], pale: [0.72, 0.52, 0.34], relief: 'crag', bump: 0.9, scale: 0.5 }, (r) => r.sweep(rings, { flat: 1.46, rough: 0.1, density: 30, sides: 36 }));
    kit.rock({ dark: [0.12, 0.08, 0.05], pale: [0.42, 0.3, 0.19], relief: 'scallop', scale: 0.7, bump: 2.6 }, (r) => r.blobs([[-2.35, -2.15, 0.25, 0.6, 0.35, 0.5], [3.95, -2.1, 0.45, 0.7, 0.4, 0.5], [-1.75, -2.35, 0.75, 0.35, 0.2, 0.3], [-4.4, -2.1, -0.2, 0.65, 0.35, 0.5]]), false, 8200);
    ([[1002148, -2.35, 0.3, 0.95], [1000118, 3.8, 0.5, 1.1], [1000151, 4.35, 0.15, 0.75], [1000185, -1.75, 0.8, 0.42], [1000190, 0.6, 1.05, 0.7], [1000118, -4.5, -0.15, 0.85], [1000343, 2.6, 1.05, 0.45]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: i, glow: 0.7 }));
    kit.swimmers.push([1000036, 'shell', 0.75, -2.9, 0.9, 0.3, 0.6], [1000088, 'shell', 0.55, -3.9, 0.2, -0.4, 0.6], [1002043, 'shell', 0.5, -1.9, 1.7, -0.5, 0.6], [1000016, 'shell', 0.42, -4.4, 1.5, 0.2, 0.6], [1000105, 'shell', 0.36, -2.6, -0.6, 0.8, 0.6]);
  },
};

const antheia: Scape = {
  id: 'antheia', name: 'Antheia', kind: 'ignota',
  water: world([0.06, 0.035, 0.045], [0.16, 0.42, 0.4], [0.42, 0.78, 0.66], [0.02, 0.07, 0.1], [0.75, 1.0, 0.95], [0.14, 0.3, 0.28], [1.4, -2.5, 3.6, 1.7, [1.3, 1.45, 0.85]], 0.6),
  bed: land([], { rise: 0.35 }), floor: bare([3.0, 3.1, 2.5]),
  build(kit) {
    // The garden hangs from the lid and grows down towards a floor of light.
    const roof = (x: number) => 2.2 - 1.15 * hill(x, 0, -2.6, 0, 1.9, 1) - 0.35 * hill(x, 0, 3.9, 0, 1.4, 1) + 0.12 * noise(x * 1.7, 3);
    kit.rock({ dark: [0.05, 0.06, 0.07], pale: [0.2, 0.22, 0.23], relief: 'scallop', scale: 0.6, bump: 3, crust: [[0.26, 0.09, 0.2], 0.4] }, (r) => r.blobs(Array.from({ length: 15 }, (_, i) => { const x = -5.6 + i * 0.8, y = roof(x); return [x, (y + 2.75) / 2, -0.7 + 0.5 * noise(i, 4.5), 0.85, (2.75 - y) / 2 + 0.22, 1.25] as [number, number, number, number, number, number]; }), 1), true, 8300);
    ([[1003097, -2.6, 0.1, 2.9], [1000710, -4.3, -0.3, 2.1], [1001076, -0.95, -0.2, 2.2], [1000190, -3.6, 0.45, 1.1], [1000024, 0.3, 0.1, 1.4], [1000275, 1.35, -0.4, 1.0], [1000710, 3.9, 0, 2.0], [1000343, 3.1, 0.3, 0.8], [1000024, 4.9, -0.3, 1.4], [1000343, -1.75, 0.6, 0.8], [1000185, 2.1, -0.1, 0.5], [1000223, -5.1, 0.3, 0.7]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, y: roof(x) - 0.12, size, up: [0.12 * sin(i * 2), -1, 0.12], turn: i * 1.3, glow: 0.75 }));
    kit.swimmers.push([1000198, 'feather', 1.15, 1.5, -0.9, 0.2, 0.7], [1000224, 'bell', 0.5, 3.0, -1.5, 0.4, 0.7], [1000224, 'bell', 0.36, 0.4, -1.7, -0.3, 0.7], [1000224, 'bell', 0.3, -1.7, -1.6, 0.6, 0.7]);
  },
};

const euterpe: Scape = {
  id: 'euterpe', name: 'Euterpe', kind: 'ignota',
  water: world([0.07, 0.034, 0.03], [0.09, 0.42, 0.45], [0.015, 0.12, 0.15], [0.12, 0.52, 0.54], [1.1, 1.05, 0.95], [0.05, 0.22, 0.25], [3.2, 1.5, 2.2, 1.9, [0.3, 0.42, 0.32]]),
  bed: land([[-3, -1, 0.3, 3, 1.5]], { rise: 0.6 }), floor: bare([0.32, 0.34, 0.36]),
  build(kit) {
    // Basalt pipes that descend from left to right, and an animal in the mouth of the best of them.
    const pipes: [number, number, number, number][] = [], r0 = 0.33;
    for (let row = 0; row < 7; row++) for (let i = 0; i < 17; i++) {
      const q = (k: number) => unitAt(8400 + row * 20 + i, k), x = -5.55 + i * r0 * 1.76 + (row % 2) * r0 * 0.88, z = 0.75 - row * r0 * 1.53;
      const h = 4.1 * Math.exp(-(((x + 4.3) / 3.6) ** 2)) * (0.55 + 0.11 * row) + 0.55 * (q(0) - 0.35) + 0.35 * hill(x, z, 2.7, 0, 1.0, 1.0);
      if (h > 0.12 && x < 3.8 - 0.25 * row) pipes.push([x, z, Math.min(4.3, h), r0 * 1.0]);
    }
    kit.rock({ dark: [0.018, 0.02, 0.025], pale: [0.105, 0.11, 0.12], scale: 0.7, bump: 1.6, film: [[0.14, 0.2, 0.17], 0.28] }, (r) => r.columns(pipes));
    const best = pipes.filter(([x, z, h], i) => z > -0.9 && h < 3.9 && unitAt(8450, i) < 0.3 && x > -5.3).slice(0, 13);
    best.forEach(([x, z], i) => kit.settlers.push({ seed: [1000037, 1000059, 1000295, 1000130][i % 4], x, z, size: 0.62 + 0.5 * unitAt(8451, i), turn: i * 1.9, sink: 0.05, glow: 0.8 }));
    kit.swimmers.push([1004440, 'feather', 1.3, 2.3, 0.75, -0.2, 0.8], [1000496, 'oar', 0.7, 0.6, 1.6, 0.2, 0.7], [1000496, 'oar', 0.5, 3.9, -0.3, 0.3, 0.7]);
  },
};

const arachne: Scape = {
  id: 'arachne', name: 'Arachne', kind: 'ignota',
  water: world([0.075, 0.06, 0.055], [0.11, 0.05, 0.13], [0.012, 0.004, 0.02], [0.085, 0.03, 0.09], [1.1, 0.9, 0.85], [0.07, 0.03, 0.09], [0.9, 0.2, 2.4, 1.7, [0.2, 0.05, 0.1]], 0.6),
  bed: land([[-4.2, -0.6, 0.4, 1.5, 1.5], [4.7, -0.6, 0.4, 1.4, 1.5]], { rise: 0.6 }), floor: bare([0.45, 0.34, 0.42]),
  build(kit) {
    kit.rock({ dark: [0.03, 0.02, 0.032], pale: [0.17, 0.115, 0.15], scale: 0.55, bump: 3, crust: [[0.2, 0.05, 0.12], 0.3] }, (r) => r.shards([[-4.3, -0.5, 4.2, 0.72, 0.6, 0.55, 0.1, -0.1], [-5.2, -0.8, 2.2, 0.7, 0.6, 0.3, 0.1, -0.1], [-3.6, 0.3, 0.9, 0.5, 0.42, 0.3, 0.1, -0.1], [4.6, -0.5, 2.9, 0.62, 0.55, -0.45, -0.1, 0.1], [5.4, -0.2, 1.4, 0.55, 0.5, -0.2, -0.1, 0.1], [3.8, 0.4, 0.6, 0.42, 0.34, -0.2, -0.1, 0.1]]));
    // Threads from pillar to pillar turn over on their way: a harp that is also a wing. Dew on every one.
    kit.blades((b) => {
      for (let i = 0; i < 64; i++) {
        const t = i / 63, from = new Vector3(-3.75 - 0.5 * (1 - t), -1.45 + 3.45 * t, -0.35), to = new Vector3(4.15 + 0.25 * t, 1.0 - 2.75 * t, -0.2 - 0.6 * sin(PI * t)), sag = 0.16 + 0.32 * sin(PI * t);
        const at = (s: number) => new Vector3().lerpVectors(from, to, s).add(new Vector3(0, -sag * 4 * s * (1 - s), 0.9 * sin(PI * s) * (t - 0.5)));
        b.cord(Array.from({ length: 25 }, (_, k) => at(k / 24)), () => 0.0065, () => [0.95, 0.62, 0.3], 0, 3, from, 1);
        for (let k = 0; k < 9; k++) { const s = 0.05 + 0.9 * b.random(i * 11 + k, 5), c = at(s), w = 0.012 + 0.026 * b.random(i * 11 + k, 6) ** 2; b.cord([-1, -0.5, 0, 0.5, 1].map((y) => new Vector3(c.x, c.y + y * w, c.z)), (y) => w * sin(PI * (0.06 + 0.88 * y)), () => [1, 0.78, 0.5], 0, 6, c, 2); }
      }
    });
    kit.swimmers.push([1000198, 'feather', 1.5, 0.75, 0.05, 0.9, 1], [1000539, 'feather', 0.6, -1.7, -1.5, 0.8, 0.8]);
    ([[1000343, -3.55, 0.45, 0.6], [1000343, 3.8, 0.5, 0.5], [1000185, -4.5, 0.8, 0.45]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: i, glow: 0.9 }));
  },
};

const hestia: Scape = {
  id: 'hestia', name: 'Hestia', kind: 'ignota',
  water: world([0.055, 0.08, 0.095], [0.16, 0.055, 0.025], [0.17, 0.045, 0.012], [0.012, 0.007, 0.012], [1.3, 0.86, 0.68], [0.2, 0.07, 0.035], [-1.5, -2.3, 3.2, 1.7, [0.85, 0.22, 0.03]], 0.5),
  bed: land([[-1.8, -0.7, 0.6, 2.6, 1.5], [4.4, -0.8, 0.3, 1.6, 1.4]], { rise: 0.6 }), floor: bare([0.2, 0.13, 0.11]),
  build(kit) {
    // Chimneys over a crack that glows. The highest stands at a third and smokes.
    const look: Look = { dark: [0.022, 0.014, 0.012], pale: [0.17, 0.1, 0.072], relief: 'scallop', scale: 0.8, bump: 3.4, seam: [3.4, 0.62, 0.06] };
    const stack = (x: number, z: number, h: number, w: number, lean: number): Ring[] => { const y = kit.bed(x, z) - 0.2; return Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [x + lean * t * t + 0.08 * noise(i, x * 3), y + (h + 0.2) * t, z, w * (1.35 - 0.75 * t + 0.16 * noise(i * 1.7, x * 5) + (i === 6 ? 0.1 : 0))] as Ring; }); };
    kit.rock(look, (r) => ([[-1.9, -0.7, 3.7, 0.62, 0.25], [-3.05, -0.4, 2.5, 0.5, -0.2], [-0.85, -0.3, 2.0, 0.42, 0.25], [-3.95, 0.1, 1.35, 0.36, -0.15], [0.1, 0.1, 1.05, 0.32, 0.15], [4.3, -0.7, 1.75, 0.42, -0.2], [5.1, -0.2, 0.95, 0.32, 0.1], [-2.4, 0.4, 0.8, 0.34, 0.1]] as number[][]).forEach(([x, z, h, w, lean]) => r.sweep(stack(x, z, h, w, lean), { rough: 1.35, lumps: 2.1, flat: 0.95 })));
    kit.rock({ ...look, seam: [4.6, 0.95, 0.1] }, (r) => r.blobs([[-1.6, -2.1, 0.35, 0.7, 0.34, 0.45], [-3.2, -2.1, 0.6, 0.55, 0.28, 0.4], [0.9, -2.3, 0.5, 0.5, 0.22, 0.36], [3.6, -2.25, 0.3, 0.55, 0.26, 0.4]]), false, 8500);
    ([[1000275, -1.15, 0.5, 1.25], [1000683, -3.5, 0.75, 0.95], [1000215, 0.75, 0.5, 0.8], [1000516, -2.5, 0.75, 0.6], [1000275, 3.7, 0.35, 0.8], [1000516, 4.7, 0.2, 0.5], [1001402, -0.35, 0.75, 0.7]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: i * 2, glow: 0.8 }));
    kit.swimmers.push([1000074, 'oar', 0.75, 1.7, 0.4, 0.3, 0.9], [1000092, 'oar', 0.5, 2.9, 1.2, -0.3, 0.9], [1000052, 'oar', 0.4, 2.2, -1.0, 0.6, 0.9]);
  },
};

const hyale: Scape = {
  id: 'hyale', name: 'Hyale', kind: 'ignota',
  water: world([0.04, 0.026, 0.02], [0.44, 0.62, 0.72], [0.1, 0.22, 0.32], [0.55, 0.74, 0.82], [1.05, 1.08, 1.12], [0.16, 0.26, 0.33], [-1.6, 0.8, 1.9, 2.4, [0.3, 0.32, 0.3]], 0.6),
  bed: land([[2.7, -0.8, 0.45, 2.6, 1.6], [-4.7, -0.8, 0.3, 1.5, 1.5]], { rise: 1 }), floor: bare([1.2, 1.25, 1.3]),
  build(kit) {
    // A wood of glass towers with one clearing, where the light falls.
    ([[1.35, 0.45, 3.9, 1006939], [3.2, 0.1, 4.2, 1000144], [-3.6, 0.3, 3.4, 1000206], [2.35, -0.7, 3.4, 1000251], [4.6, -0.5, 3.5, 1006939], [-4.9, -0.5, 2.9, 1000144], [0.35, -1.1, 2.4, 1000206], [3.75, -1.6, 2.7, 1000251], [-2.7, -1.2, 2.3, 1006939], [5.2, 0.6, 1.7, 1000206], [2.2, 0.95, 1.2, 1000144], [-4.4, 0.95, 1.1, 1000251], [-2.75, 0.75, 0.7, 1000206], [0.7, 1.05, 0.6, 1000251], [-0.4, -1.9, 1.7, 1000144], [-3.8, -1.9, 1.9, 1000251]] as number[][]).forEach(([x, z, size, seed], i) => kit.settlers.push({ seed, x, z, size, turn: i * 1.1, sink: 0.12, glow: 0.35, up: [0.08 * sin(i * 3), 1, 0] }));
    kit.rock({ dark: [0.2, 0.23, 0.27], pale: [0.55, 0.6, 0.64], relief: 'scallop', scale: 0.6, bump: 2 }, (r) => r.blobs([[1.75, -2.2, 0.75, 0.45, 0.24, 0.35], [-3.6, -2.2, 0.75, 0.5, 0.26, 0.36], [4.1, -2.1, 0.5, 0.55, 0.3, 0.4]]));
    kit.swimmers.push([1000811, 'feather', 0.95, -1.35, 0.45, 0.1, 0.8], [1000101, 'oar', 0.42, -0.9, 1.35, 0.3, 0.9], [1000101, 'oar', 0.34, -2.0, -0.5, 0.4, 0.9], [1000101, 'oar', 0.3, -0.5, -0.4, -0.7, 0.9]);
  },
};

const keto: Scape = {
  id: 'keto', name: 'Keto', kind: 'ignota',
  water: world([0.075, 0.04, 0.05], [0.13, 0.36, 0.27], [0.012, 0.06, 0.05], [0.12, 0.38, 0.27], [1.1, 1.08, 0.9], [0.05, 0.15, 0.11], [2.1, 0.0, 1.3, 1.5, [0.55, 0.75, 0.42]]),
  bed: land([[-4.6, -0.5, 0.3, 1.8, 1.6]], { rise: 0.6 }), floor: bare([0.85, 0.88, 0.7]),
  build(kit) {
    // The ribs of a giant: we stand inside, and look out through its breast.
    const bone: Look = { dark: [0.26, 0.22, 0.15], pale: [0.74, 0.68, 0.52], relief: 'scallop', scale: 0.9, bump: 1.9, film: [[0.11, 0.17, 0.08], 0.26] }, spine: Ring[] = [];
    kit.rock(bone, (r) => {
      for (let i = 0; i < 8; i++) {
        const t = i / 7, cx = -0.75 + 2.9 * t ** 0.8, z = 1.55 - 3.75 * t, w = 4.35 - 2.75 * t ** 0.75, top = 2.2 - 1.05 * t ** 0.9, thick = 0.2 - 0.09 * t;
        spine.push([cx, top + 0.05, z, thick * 1.7]);
        for (const side of [-1, 1]) {
          const cut = i === 2 && side > 0 ? 0.62 : i === 5 && side < 0 ? 0.72 : 1;
          r.sweep(Array.from({ length: 9 }, (_, k) => { const s = (k / 8) * cut, a = PI / 2 - side * s * 2.15; return [cx + w * cos(a) * (1 - 0.1 * s), top + (top + 2.0) * 0.62 * (sin(a) - 1), z + 0.25 * s, thick * (1.15 - 0.55 * s * s)] as Ring; }), { rough: 0.45, flat: 0.62, density: 13, sides: 18 });
        }
      }
      r.sweep(spine, { rough: 0.9, density: 16, lumps: 2.2 });
    });
    ([[1000190, -3.9, 0.8, 0.9], [1000012, -3.0, 0.2, 1.1], [1000343, 3.9, 0.7, 0.7], [1000211, 3.4, 0.0, 0.9], [1000185, -2.3, 1.0, 0.5], [1000012, 0.3, -0.2, 0.6], [1000343, -4.7, 0.2, 0.7]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, y: kit.bed(x, z), size, turn: i, glow: 0.7 }));
    kit.swimmers.push([1000198, 'feather', 0.95, 1.7, -0.15, -0.9, 0.8], [1000021, 'oar', 0.75, -0.8, 0.5, 0.2, 0.7], [1000027, 'oar', 0.55, 0.3, -0.7, 0.5, 0.7], [1000021, 'oar', 0.45, -1.8, -0.4, -0.5, 0.7]);
  },
};

const gorgo: Scape = {
  id: 'gorgo', name: 'Gorgo', kind: 'ignota',
  water: world([0.055, 0.06, 0.04], [0.26, 0.09, 0.2], [0.03, 0.008, 0.03], [0.34, 0.11, 0.22], [1.1, 0.85, 0.95], [0.15, 0.05, 0.12], [0.9, 1.6, 3.2, 1.4, [0.42, 0.14, 0.16]]),
  bed: land([[-4, -0.8, 0.45, 2, 1.5], [4.6, -0.8, 0.25, 1.5, 1.4]], { rise: 0.6 }), floor: bare([0.72, 0.42, 0.55]),
  build(kit) {
    // One animal is the sky. Everything else lives under it.
    kit.swimmers.push([1000717, 'bell', 5.3, 1.35, -0.1, -0.4, 0.8]);
    kit.rock({ dark: [0.045, 0.02, 0.04], pale: [0.24, 0.12, 0.18], relief: 'scallop', scale: 0.6, bump: 3, crust: [[0.3, 0.06, 0.14], 0.4] }, (r) => r.blobs([[-4.3, -1.95, -0.3, 0.95, 0.55, 0.7], [-5.2, -2.1, 0.4, 0.6, 0.35, 0.5], [-3.3, -2.3, 0.4, 0.5, 0.25, 0.4], [4.6, -2.2, 0.1, 0.65, 0.35, 0.5]]));
    ([[1000258, -4.35, -0.3, 1.5], [1000406, -5.1, 0.3, 0.95], [1000343, -3.35, 0.45, 0.5], [1000258, 4.6, 0.1, 0.9], [1000190, -4.0, 0.35, 0.6]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: 0.4 * i, glow: 0.8 }));
    Array.from({ length: 9 }, (_, i) => { const q = (k: number) => unitAt(8800 + i, k); kit.swimmers.push([1000224, 'bell', 0.2 + 0.16 * q(0), -3.6 + 7.4 * q(1), -1.5 + 1.7 * q(2), -0.2 + 1.8 * q(3), 0.9]); });
  },
};

const leuke: Scape = {
  id: 'leuke', name: 'Leuke', kind: 'ignota',
  water: world([0.018, 0.015, 0.013], [0.86, 0.87, 0.88], [0.72, 0.74, 0.76], [0.9, 0.91, 0.92], [1.08, 1.04, 1], [0.42, 0.42, 0.44], undefined, 0.2, true),
  bed: land([[-1.6, -0.4, 0.75, 1.9, 1.2]], { rise: 0.45 }), floor: bare([2.5, 2.75, 3.1]),
  build(kit) {
    // An Ignota tank in full daylight: white sand, white water, one red tree.
    kit.rock({ dark: [0.42, 0.41, 0.4], pale: [0.8, 0.79, 0.76], relief: 'scallop', scale: 0.45, bump: 2.4 }, (r) => r.shards([[-2.7, -0.3, 1.1, 0.62, 0.5, 0.4, 0.1, -0.1], [-3.4, 0.2, 0.6, 0.5, 0.4, 0.25, 0.1, -0.1], [-0.55, 0.15, 0.55, 0.42, 0.36, -0.2, -0.1, 0.1], [2.9, 0.4, 0.36, 0.36, 0.28, 0.2, 0, 0]]));
    ([[1003097, -1.55, -0.35, 3.7], [1000710, -2.75, 0.35, 0.95], [1000343, -0.75, 0.55, 0.45], [1000185, -3.5, 0.55, 0.4], [1000343, 2.85, 0.4, 0.38], [1000130, -0.1, 0.1, 0.6]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: i * 1.4, glow: 0.15 }));
    kit.swimmers.push(...Array.from({ length: 11 }, (_, i) => { const q = (k: number) => unitAt(8900 + i, k); return [i % 3 ? 1000101 : 1000493, 'oar', 0.26 + 0.2 * q(0), 0.8 + 4.2 * q(1), -0.6 + 2.2 * q(2), -1 + 1.8 * q(3), 0.2] as [number, 'oar', number, number, number, number, number]; }));
  },
};

export const ignota: Scape[] = [themis, urania, amalthea, antheia, euterpe, arachne, hestia, hyale, keto, gorgo, leuke];
