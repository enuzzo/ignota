import { mix, smoothstep, vec3 } from 'three/tsl';
import { unitAt } from '../../../genome/hash';
import { PI, cos, hill, max, noise, sin, step } from '../../nature/field';
import { rubble } from '../joints';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { visit, type Moment } from '../moment';
import { dusk, ring, type Pulse } from '../pulse';
import { disc, ink, ridge, sparks } from '../silhouettes';
import type { Brush } from '../horizon';
import type { Look, Ring } from '../rock';

// The way leaves the glass under the great sphere and goes to where the sun stands.
const way = path((z) => -2.05 + 1.25 * z + 0.5 * Math.sin(z * 1.3 + 0.5), 0.42, 0.95);
// Light comes over this ground from the sun, as a dawn does.
const pulse: Pulse = { from: [-7.5, -2.6], length: 4.6, speed: 0.5, rest: 0.32, edge: 3 };
/** Small round worlds, half risen out of the dust: x, z, radius, height. */
const worlds = [[3.55, -0.75, 1.4, 0.86], [0.35, -1.65, 0.85, 0.5], [-5.1, 0.65, 0.8, 0.36], [5.0, 0.95, 0.6, 0.34], [2.05, 0.9, 0.46, 0.25], [-0.55, -0.95, 0.42, 0.24], [1.75, -1.95, 0.6, 0.55]];
/** Where something struck: x, z, radius of the rim, height of it. The floor of each lies below the plain. */
const craters = [[0.35, 0.35, 0.72, 0.17], [3.15, 1.45, 0.42, 0.1], [-3.6, 1.6, 0.5, 0.11], [5.2, -1.75, 0.6, 0.15]];
const struck = (x: number, z: number, out: (d: number, h: number) => number) => { let y = 0; for (const [u, v, r, h] of craters) { const d = Math.hypot(x - u, z - v) / r * (1 + 0.1 * noise(x * 5, z * 5)); if (d < 2.4) y += out(d, h); } return y; };
const bowl = (x: number, z: number) => struck(x, z, (d, h) => h * Math.exp(-(((d - 1) / 0.3) ** 2)) - 1.25 * h * step(0.95, 0.35, d));
/** 1 on the floor of a crater, 0 outside it. */
const pit = (x: number, z: number) => struck(x, z, (d) => step(0.85, 0.55, d));
/** The great one that came down across the way: its middle, its half width and half depth, its height. */
const wreck = [-3.3, -0.85, 1.5, 1.2, 1.72] as const;
const inside = (x: number, z: number) => step(1.15, 0.8, Math.hypot((x - wreck[0]) / wreck[2], (z - wreck[1]) / wreck[3]));
const round = (x: number, z: number) => { let y = 0; for (const [u, v, r, h] of worlds) y = max(y, h * Math.sqrt(max(0, 1 - ((x - u) ** 2 + (z - v) ** 2) / (r * r)))); return y; };
const ground = land([[-5.4, -1.9, 0.35, 1.6, 0.9], [4.6, -2.0, 0.55, 2.4, 1.1], [2.2, 0.2, 0.18, 1.6, 1.0]], { rise: 0.95, edge: way, dip: 0.05 });

/** A sphere of glass thread, far away. */
const cage = (c: Brush, x: number, y: number, r: number, solid: number, turn: number) => {
  ink(c, solid * 0.22);
  disc(c, x, y, r * 0.99);
  ink(c, solid);
  c.lineWidth = r * 0.035;
  for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(x, y, r, r * Math.abs(cos(turn + (i * PI) / 6)), turn, 0, 2 * PI); c.stroke(); c.beginPath(); c.ellipse(x, y, r * Math.abs(sin(turn + (i * PI) / 6)), r, turn, 0, 2 * PI); c.stroke(); }
  disc(c, x, y, r * 0.24);
  c.lineWidth = r * 0.02;
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 2 * PI + turn, l = r * (1.12 + 0.14 * (i % 3)); c.beginPath(); c.moveTo(x + r * cos(a), y + r * sin(a)); c.lineTo(x + l * cos(a), y + l * sin(a)); c.stroke(); }
};

/** It comes with the sun, from the left. */
const moment: Moment = { from: [-4.4, 0], every: 78, first: 18, speed: 0.75, gain: 1.4 };

export const scape: Scape = {
  id: 'urania', name: 'Urania', kind: 'ignota',
  water: world([0.03, 0.035, 0.03], [0.025, 0.03, 0.07], [0.012, 0.01, 0.024], [0.008, 0.01, 0.032], [1.35, 1.08, 0.82], [0.04, 0.045, 0.1], {
    sun: [-5.6, -0.7, 2.7, 1.9, [0.75, 0.33, 0.08]], shafts: 0.4,
    far: {
      paint(c, plane) {
        if (plane === 0) cage(c, -2.55, 1.55, 0.62, 0.8, 0.5);
        if (plane === 1) { cage(c, 5.35, 1.1, 1.35, 0.8, 1.1); cage(c, -9, 1.7, 1.1, 0.7, 0.2); }
        if (plane === 2) {
          // The dust of all of them together: a pale road across the sky.
          for (let i = 0; i < 260; i++) { const t = i / 260, x = -12 + 24 * t, y = 2.6 - 3.1 * t + 0.5 * noise(i * 0.31, 2); ink(c, 0.12 + 0.1 * noise(i, 4)); c.globalAlpha = 0.35; disc(c, x, y, 0.55 + 0.35 * noise(i * 1.7, 9), 0.22 + 0.1 * noise(i, 3), -0.13); }
          c.globalAlpha = 1;
          cage(c, 0.35, 1.9, 0.85, 0.7, 0.8);
        }
        ink(c, 1);
        const o = plane * 19;
        ridge(c, (x) => { let y = -2.15 + 0.32 * plane + 0.1 * noise(x * 0.8 + o, 3); for (let i = 0; i < 9; i++) { const u = -11 + i * 2.7 + 1.1 * noise(i * 3.1 + o, 1), r = 0.7 + 0.55 * noise(i * 2.3 + o, 7); if (Math.abs(x - u) < r) y = max(y, -2.25 + 0.32 * plane + Math.sqrt(r * r - (x - u) ** 2) * 0.85); } return y; });
      },
      lights(c, r) {
        sparks(c, 230, r, (i) => [-11.5 + 23 * r(i), -1.3 + 4.6 * r(i, 1)], 0.012);
        sparks(c, 150, r, (i) => { const x = -11.5 + 23 * r(i, 2), t = (x + 12) / 24; return [x, 2.6 - 3.1 * t + 0.8 * (r(i, 3) - 0.5) * (r(i, 4) + 0.3)]; }, 0.016);
      },
      tone: [[0.03, 0.028, 0.055], [0.075, 0.07, 0.155], [0.13, 0.12, 0.27]], cover: [0.95, 0.85, 0.7], glow: [1.0, 0.86, 0.72],
    },
  }),
  bed: (x, z) => ground(x, z) + (round(x, z) + bowl(x, z)) * step(2.5, 2.1, z),
  floor: {
    edge: way, tint: [1.35, 1.2, 1.5], soil: [[0.035, 0.032, 0.055], [0.13, 0.12, 0.19]],
    light: (at, planted) => mix(vec3(1.5, 0.58, 0.1).mul(smoothstep(1.6, -3.0, at.x).mul(0.85).add(0.15)), mix(vec3(0.3, 0.1, 0.012), vec3(0.06, 0.05, 0.36), smoothstep(-4, 2.5, at.x)), smoothstep(0.1, 0.8, planted)).mul(ring(at, pulse).mul(0.7).add(0.3).add(visit(at, moment).mul(1.4))).mul(mix(dusk(0.85), dusk(0.4), smoothstep(0.1, 0.8, planted))),
  },
  look: 1.7,
  build(kit) {
    // Its ribs still stand. The way goes in where the net was torn, and out towards the sun.
    const [cx, cz, wide, deep, tall] = wreck, spot = (a: number, t: number): [number, number, number] => { const x = cx + wide * cos(t) * cos(a), z = cz + deep * cos(t) * sin(a); return [x, ground(cx, cz) - 0.12 + tall * sin(t), z]; };
    const bone: Look = { dark: [0.12, 0.085, 0.13], pale: [0.62, 0.48, 0.46], relief: 'scallop', scale: 1.3, bump: 1.3, seam: [1.1, 0.42, 0.09] };
    kit.rock(bone, (r) => {
      const lean = 0.16, tip = ([x, y, z]: [number, number, number], w: number): Ring => [x + lean * (y + 2.2), y, z, w];
      // Around it from the right: where each rib stands, and how much of the way to the crown is left of it.
      const ribs: [number, number][] = [[1.35, 1], [1.95, 0.7], [2.55, 1], [3.1, 1], [3.75, 0.5], [4.4, 1], [4.95, 0.8], [5.55, 0.36], [6.7, 0.5]];
      ribs.forEach(([a, whole], i) => r.sweep(Array.from({ length: 12 }, (_, k) => { const t = -0.14 + (PI / 2 + 0.14) * whole * (k / 11); return tip(spot(a + 0.12 * sin(t * 3 + i), t), 0.072 * (1 - 0.42 * k / 11) * (whole < 1 && k === 11 ? 0.35 : 1)); }), { flat: 0.8, rough: 0.75, sides: 16, density: 24 }));
      // Two rings tied them together. Each is broken where the way goes through.
      for (const [t, from, to, w] of [[0.42, 1.2, 3.3, 0.05], [0.44, 4.4, 5.2, 0.045], [0.8, 1.35, 3.5, 0.045], [0.82, 4.0, 5.1, 0.04], [1.15, 1.2, 4.6, 0.04]]) r.sweep(Array.from({ length: 16 }, (_, k) => tip(spot(from + ((to - from) * k) / 15, t + 0.03 * sin(k * 0.6 + from)), w * (1 - 0.45 * Math.abs((2 * k) / 15 - 1) ** 5))), { flat: 0.85, rough: 0.7, sides: 12, density: 24 });
      // Thorns on the knots, as on the living ones.
      ribs.forEach(([a, whole], i) => { for (const t of [0.42, 0.81, 1.15]) if (t < (PI / 2) * whole) { const [x, y, z] = spot(a + 0.12 * sin(t * 3 + i), t), l = 0.2 + 0.24 * unitAt(8800, i, Math.round(t * 9)), o: [number, number, number] = [cos(a) * cos(t), sin(t), sin(a) * cos(t)]; r.sweep([0, 0.5, 1].map((k) => tip([x + o[0] * l * k, y + o[1] * l * k, z + o[2] * l * k], 0.04 * (1 - 0.88 * k))), { rough: 0.4, sides: 8, density: 30 }); } });
      // What broke off lies where it fell, half under the dust.
      for (const [x, z, a, l, up] of [[-1.35, 0.35, 0.5, 0.85, 0.16], [-4.45, 1.35, -0.35, 0.7, 0.05], [-0.65, 1.35, 2.2, 0.5, 0.03], [-2.55, 0.95, 1.2, 0.4, 0.02]]) r.sweep(Array.from({ length: 7 }, (_, k) => { const t = k / 6 - 0.5, u = x + l * t * cos(a), v = z + l * t * sin(a); return [u, kit.bed(u, v) + up * (1 - 4 * t * t) + 0.02 - 0.07 * Math.abs(t), v, 0.05 * (1 - 0.6 * Math.abs(t))] as Ring; }), { rough: 0.7, sides: 12, density: 24 });
    }, false, 4400);
    // Stones that fell with the light, and what they threw out.
    kit.rock({ dark: [0.03, 0.024, 0.04], pale: [0.15, 0.115, 0.17], relief: 'scallop', scale: 1.1, bump: 3, vein: [0.5, 0.24, 0.12] }, (r) => {
      r.shards([[0.42, 0.28, 0.24, 0.17, 0.15, 0.06, 0.4, 0.2], [2.35, -0.35, 0.36, 0.26, 0.2, 0.1, -0.3, 0.2], [2.72, -0.08, 0.2, 0.17, 0.14, 0.05, 0.5, -0.2], [-0.35, -1.0, 0.3, 0.22, 0.2, 0.08, 0.2, 0.3], [5.45, 0.25, 0.42, 0.3, 0.24, -0.1, 0.4, -0.2]]);
      r.pebbles(rubble(70, 3301, (x, z) => 0.75 * struck(x, z, (d) => Math.exp(-(((d - 1.25) / 0.35) ** 2))) + 0.35 * hill(x, z, 2.5, -0.1, 0.6, 0.5) + 0.03, 0.1));
    }, false, 4450);
    const foot = kit.seam(0.4), wideOf = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.8 + 21, z * 1.1), crown = (x: number, z: number) => step(0.02, 0.3, round(x, z));
    const planted = (x: number, z: number) => step(0.02, 0.22, way(x, z)) * (1 - 0.75 * inside(x, z)) * (1 - 0.9 * pit(x, z));
    // Each world is dressed in its own way: one in deep fur, one in beads, one nearly bare.
    const coat = (x: number, z: number) => { let k = -1, best = 1.2; worlds.forEach(([u, v, r], i) => { const d = Math.hypot(x - u, z - v) / r; if (d < best) best = d, k = i; }); return k; };
    const fur = (x: number, z: number) => { const k = coat(x, z); return k < 0 ? 0.1 * step(0.35, 0.65, wideOf(x * 1.3, z * 1.2)) : [1, 0.12, 0.9, 0.7, 0.1, 0.8, 0.25][k]; };
    const cool = (x: number, z: number) => { const k = coat(x, z); return max(0, Math.min(1, step(-3.4, 1.6, x) + (k < 0 ? -0.15 : [0, -0.7, 0, -0.45, 0.1, 0.35, 0.1][k]))); };
    kit.sward({ habit: 'needles', count: 21000, where: (x, z) => planted(x, z) * fur(x, z), height: (x, z) => (0.05 + 0.1 * crown(x, z)) * (0.55 + 0.9 * step(0.3, 0.75, wideOf(x * 2.1 + 3, z * 2.3))), width: 0.9, low: [0.05, 0.035, 0.05], high: [0.95, 0.62, 0.32], other: [0.5, 0.46, 0.95], patch: cool, glow: [1.6, 0.75, 1.3], day: 0.55, pulse, moment, soft: 0.1, lean: 0.3 });
    kit.sward({ habit: 'bead', count: 9000, key: 9341, where: (x, z) => planted(x, z) * max([0, 0.95, 0, 0, 1, 0, 0][coat(x, z)] ?? 0, step(0.12, 0.02, round(x, z)) * step(0.5, 0.75, wideOf(x * 1.6, z * 1.5)), 0.5 * foot(x, z)), height: (x, z) => 0.05 + 0.05 * wideOf(x * 3 + 4, z * 3), width: 0.42, low: [0.05, 0.04, 0.08], high: [0.8, 0.5, 0.3], other: [0.3, 0.36, 0.95], patch: cool, glow: [2.0, 0.85, 1.45], day: 0.5, pulse, moment, soft: 0.2 });
    // Under the fur they are crusted, as anything is that has been out there for long.
    kit.sward({ habit: 'bract', count: 17000, key: 9343, where: (x, z) => planted(x, z) * (0.12 + 0.75 * crown(x, z) + 0.5 * step(0.45, 0.7, wideOf(x * 0.9 + 9, z * 1.4))), height: (x, z) => 0.03 + 0.045 * wideOf(x * 3, z * 3), width: 1.3, low: [0.03, 0.02, 0.035], high: [0.36, 0.2, 0.12], other: [0.17, 0.13, 0.36], patch: cool, glow: [0.7, 0.3, 0.6], day: 0.4, pulse, moment, soft: 0.05, lean: 0.35 });
    // Cups drink the light along the way, and stand close together on the floor of each crater.
    kit.sward({ habit: 'cup', count: 3400, key: 9344, where: (x, z) => max(step(0.01, 0.07, way(x, z)) * step(0.42, 0.12, way(x, z)) * step(0.3, 0.6, wideOf(x * 2 + 2, z * 2)), 0.9 * pit(x, z) * step(-0.05, 0.1, way(x, z))), height: (x, z) => 0.07 + 0.05 * wideOf(x * 4, z * 4), width: 0.75, low: [0.05, 0.03, 0.05], high: [0.95, 0.52, 0.2], other: [0.35, 0.4, 0.9], patch: (x, z) => pit(x, z) * step(-3, 0, x), glow: [1.9, 0.8, 0.7], day: 0.7, pulse, moment, soft: 0.2 });
    // The young of the great ones stand on threads until they let go.
    kit.sward({ habit: 'globe', count: 420, key: 9342, where: (x, z) => planted(x, z) * step(0.5, 0.68, wideOf(x * 1.1 + 5, z * 1.3)) * step(1.5, 0.6, z), height: (x, z) => 0.2 + 0.26 * wideOf(x * 2, z) + 0.14 * step(-0.6, -2, z), width: 0.26, low: [0.08, 0.055, 0.07], high: [0.62, 0.4, 0.24], other: [0.34, 0.4, 0.78], patch: cool, glow: [2.1, 1.0, 1.5], day: 0.4, pulse, moment, soft: 0.8, lean: 0.35 });
    ([[1000343, 1.35, 1.5, 0.42], [1000185, -4.95, 1.75, 0.4], [1000343, 4.35, 0.35, 0.4]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: i, glow: 1 }));
    // The dust of the small worlds lifts off them, one after another, and goes to be stars.
    kit.spores({ count: 420, from: (_i, q) => { for (let k = 0; k < 12; k++) { const x = -5.5 + 11 * q(k * 2 + 30), z = -2.2 + 4 * q(k * 2 + 31); if (round(x, z) > 0.12 && q(k + 60) < crown(x, z)) return [x, kit.bed(x, z) + 0.12, z]; } return undefined; }, size: 0.0105, colour: [2.3, 1.15, 0.5], other: [0.75, 0.7, 2.6], rise: 0.13, stray: 0.4, life: 34, over: 9, after: (x, _y, z) => Math.hypot(x + 4.4, z) / 0.75, moment, day: 0.6 });
    // Spheres of glass thread at rest in the dark, each lit on the side of one sun.
    kit.swimmers.push(
      [1000043, 'feather', 3.1, 1.75, 0.35, -0.6, 0.45], [1000031, 'feather', 1.35, -1.75, 1.15, 0.1, 0.6], [1000141, 'feather', 0.95, -4.75, 1.05, 0.5, 0.7],
      [1000076, 'feather', 0.7, 4.75, 1.5, 0.3, 0.6], [1000183, 'feather', 0.5, -0.75, -1.05, 0.9, 1], [1000265, 'feather', 0.42, -0.95, 1.9, -0.8, 0.7], [1000274, 'feather', 0.5, 4.5, -0.85, 0.7, 0.8],
      ...Array.from({ length: 10 }, (_, i) => { const q = (k: number) => unitAt(8100 + i, k); return [1002213, 'feather', 0.1 + 0.1 * q(0), -5.2 + 10.4 * q(1), -1.2 + 3.3 * q(2), -1.8 + 3.2 * q(3), 1.2] as [number, 'feather', number, number, number, number, number]; }));
  },
};
