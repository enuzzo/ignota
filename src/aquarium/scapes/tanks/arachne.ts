import { mix, smoothstep, vec3 } from 'three/tsl';
import { Vector3 } from 'three/webgpu';
import { PI, max, noise, sin, step } from '../../nature/field';
import type { Scape } from '../kit';
import { land, path, world } from '../places';
import { visit, type Moment } from '../moment';
import { dusk, ring, type Pulse } from '../pulse';
import { ink, ridge, sparks } from '../silhouettes';
import { Strings } from '../strings';
import type { Brush } from '../horizon';

// Under the crossing of the threads, and out between the far pillars.
const way = path((z) => 0.35 - 0.42 * z + 0.42 * Math.sin(z * 1.4 + 2.2), 0.08, 0.95);
const pulse: Pulse = { from: [-4.2, -0.4], length: 2.4, speed: 0.55, rest: 0.18, edge: 5 };
/** A light crosses the harp, thread after thread, runs down the stays and goes on through the ground. */
const signal: Moment = { from: [-4.2, -0.4], every: 76, first: 18, speed: 0.13 };
const ground = land([[-4.2, -0.6, 0.45, 1.6, 1.5], [4.7, -0.6, 0.42, 1.5, 1.5]], { rise: 0.75, edge: way, dip: 0.18 });

/** Two pillars far off and the harp between them. */
function harp(c: Brush, x0: number, y0: number, x1: number, y1: number, low: number, solid: number, w: number) {
  ink(c, solid);
  for (const [x, y] of [[x0, y0], [x1, y1]]) { c.beginPath(); c.moveTo(x - w, -3); for (let i = 0; i <= 14; i++) { const t = i / 14; c.lineTo(x - w * (1 - 0.72 * t) * (1 + 0.35 * noise(i * 0.9 + x, 3)), -3 + (y + 3) * t); } for (let i = 14; i >= 0; i--) { const t = i / 14; c.lineTo(x + w * (1 - 0.72 * t) * (1 + 0.35 * noise(i * 0.9 + x, 8)), -3 + (y + 3) * t); } c.fill(); }
  ink(c, solid * 0.9);
  c.lineWidth = 0.028;
  for (let i = 0; i < 26; i++) { const t = i / 25, a = low + (y0 - 0.15 - low) * t, b = y1 - 0.15 - (y1 - low) * t; c.beginPath(); c.moveTo(x0, a); c.quadraticCurveTo((x0 + x1) / 2, (a + b) / 2 - 0.35 * sin(PI * t) - 0.1, x1, b); c.stroke(); }
}

const moment: Moment = { ...signal, first: 27, speed: 0.7 };

export const scape: Scape = {
  id: 'arachne', name: 'Arachne', kind: 'ignota',
  water: world([0.07, 0.06, 0.05], [0.13, 0.05, 0.14], [0.05, 0.012, 0.05], [0.07, 0.022, 0.08], [1.12, 0.92, 0.88], [0.09, 0.04, 0.11], {
    sun: [0.9, -0.6, 2.8, 1.5, [0.34, 0.08, 0.15]], shafts: 0.6,
    far: {
      paint(c, plane) {
        if (plane === 0) harp(c, -8.6, 1.6, -2.35, 0.55, -1.7, 1, 0.55);
        if (plane === 1) { harp(c, 2.5, 1.35, 8.6, 2.2, -1.5, 1, 0.5); harp(c, -6.4, 2.1, 0.1, 0.35, -1.4, 0.8, 0.4); }
        if (plane === 2) { harp(c, -3.6, 1.7, 3.8, 0.9, -1.1, 0.9, 0.5); harp(c, 6.5, 1.2, 11.5, 2, -1.1, 0.9, 0.5); }
        ink(c, 1);
        ridge(c, (x) => -2.1 + 0.27 * plane + 0.24 * noise(x * 0.55 + plane * 13, 6) + 0.06 * noise(x * 4, plane));
      },
      // Dew hangs on the far ones as well.
      lights(c, r) { sparks(c, 210, r, (i) => { const [x0, x1, y0, y1] = i % 3 === 0 ? [-8.6, -2.35, 1.3, 0.4] : i % 3 === 1 ? [2.5, 8.6, 1.1, 1.9] : [-3.6, 3.8, 1.5, 0.7], t = r(i, 1), s = r(i, 2); return [x0 + (x1 - x0) * s, (-1.5 + (y0 + 1.5) * t) * (1 - s) + (y1 - (y1 + 1.5) * t) * s - 0.6 * s * (1 - s)]; }, 0.015); },
      tone: [[0.012, 0.003, 0.016], [0.034, 0.009, 0.036], [0.19, 0.06, 0.13]], cover: [0.98, 0.92, 0.8], glow: [1.2, 0.72, 0.36],
    },
  }),
  bed: ground,
  floor: {
    edge: way, tint: [1.5, 1.05, 1.15], soil: [[0.06, 0.022, 0.045], [0.2, 0.085, 0.13]],
    light: (at, planted) => mix(vec3(0.03, 0.01, 0.01), vec3(0.17, 0.015, 0.06), smoothstep(0.1, 0.8, planted)).mul(ring(at, pulse).add(visit(at, moment).mul(1.4))).mul(dusk(0.4)),
  },
  build(kit) {
    kit.rock({ dark: [0.035, 0.022, 0.035], pale: [0.19, 0.125, 0.16], scale: 0.55, bump: 3, crust: [[0.26, 0.05, 0.13], 0.36] }, (r) => r.shards([[-4.3, -0.5, 4.2, 0.72, 0.6, 0.55, 0.1, -0.1], [-5.2, -0.8, 2.2, 0.7, 0.6, 0.3, 0.1, -0.1], [-3.6, 0.3, 0.9, 0.5, 0.42, 0.3, 0.1, -0.1], [4.6, -0.5, 2.9, 0.62, 0.55, -0.45, -0.1, 0.1], [5.4, -0.2, 1.4, 0.55, 0.5, -0.2, -0.1, 0.1], [3.8, 0.4, 0.6, 0.42, 0.34, -0.2, -0.1, 0.1]]));
    // Threads from pillar to pillar turn over on their way: a harp that is also a wing. No two are strung alike, and dew holds on every one.
    const web = new Strings([2.7, 2.2, 1.5], [2.5, 2.05, 1.4], [2.3, 1.5, 0.72], signal), q = web.random, here = new Vector3();
    const line = (from: Vector3, to: Vector3, sag: number, out: number) => (s: number, p: Vector3) => p.lerpVectors(from, to, s).add(here.set(0, -sag * 4 * s * (1 - s), out * sin(PI * s)));
    const string = (t: number, u = t, slip = 0) => line(new Vector3(-3.84 - 0.5 * (1 - t), -1.45 + 3.45 * t, -0.35), new Vector3(4.24 + 0.34 * u, 1.0 - 2.75 * u, -0.25 - 0.6 * sin(PI * u)), 0.16 + 0.32 * sin(PI * t) + slip, 0.9 * (t - 0.5));
    const strung: { at: ReturnType<typeof line>; order: number }[] = [];
    for (let i = 0; i < 88; i++) {
      const k = (j: number) => q(700 + i, j), t = (i + 0.3 * (k(0) - 0.5)) / 87, u = (i + 0.3 * (k(1) - 0.5)) / 87;
      strung.push({ at: string(t, u, 0.035 * (k(2) - 0.4)), order: 1.1 * t });
      web.span(strung[i].at, { radius: 0.0013 + 0.0009 * k(3) ** 2, rows: 24, drops: 8, size: 0.026, slack: 0.22, order: 1.1 * t, bright: 0.7 + 0.6 * k(4) });
    }
    // Short bridges from line to line, where the weaver changed its mind. Each is tied to two lines that are there, and moves with them.
    for (let i = 0; i < 34; i++) {
      const k = (j: number) => q(1200 + i, j), from = strung[Math.floor(7 + 68 * k(0))], to = strung[Math.floor(7 + 68 * k(0)) + 3 + Math.floor(8 * k(3))], s = 0.06 + 0.3 * k(1) + (k(2) > 0.5 ? 0.58 : 0), e = s + 0.03 * (k(4) - 0.5);
      web.span(line(from.at(s, new Vector3()), to.at(e, new Vector3()), 0.012, 0), { radius: 0.0011, rows: 5, drops: 3, size: 0.019, slack: 0.22, order: [from.order, to.order], ride: [s, e], bright: 0.8 });
    }
    // Stays run from the face of the pillars down to the ground: the whole floor is strung. None goes through a stone.
    for (let i = 0; i < 60; i++) {
      const k = (j: number) => q(900 + i, j), left = i % 2 === 0, x = left ? -3.55 + 2.9 * k(0) : 3.8 - 2.4 * k(0), z = 0.35 + 1.6 * k(1), p = new Vector3();
      if (way(x, z) < 0.1) continue;
      const knot = kit.facade.at(left ? -4.05 : 4.4, -1.35 + 1.7 * k(2));
      if (!knot) continue;
      const at = line(knot.p.addScaledVector(knot.n, -0.015), new Vector3(x, kit.height(x, z) - 0.02, z), 0.12, 0);
      if (Array.from({ length: 12 }, (_, j) => at(0.3 + 0.055 * j, p) && kit.height(p.x, p.z) > p.y - 0.03).some(Boolean)) continue;
      web.span(at, { radius: 0.0013, rows: 14, drops: 6, size: 0.021, slack: 0.09, order: 1.2 + 0.6 * k(3), bright: 0.8, knot: 0.016 + 0.012 * k(4) });
    }
    kit.strings(web);
    const planted = (x: number, z: number) => step(0.02, 0.26, way(x, z)), wide = (x: number, z: number) => 0.5 + 0.5 * noise(x * 0.85 + 31, z * 1.05);
    // Red clubs, each with a drop it will not let fall, over plates as dark as wine.
    kit.sward({ habit: 'bract', count: 19000, where: (x, z) => planted(x, z) * 0.95, height: () => 0.075, width: 1.05, low: [0.03, 0.008, 0.02], high: [0.3, 0.07, 0.17], other: [0.12, 0.05, 0.2], patch: (x, z) => step(0.45, 0.7, wide(x * 1.5, z * 1.5 + 3)), glow: [0.35, 0.03, 0.12], day: 0.3, pulse, moment, soft: 0.1, lean: 0.4 });
    kit.sward({ habit: 'club', count: 9500, key: 9351, climb: true, where: (x, z) => planted(x, z) * step(0.36, 0.62, wide(x, z)), height: (x, z) => 0.12 + 0.24 * wide(x * 1.3, z * 1.2) ** 1.5 + 0.12 * step(-0.8, -2.2, z), width: 0.17, low: [0.06, 0.016, 0.035], high: [0.85, 0.1, 0.16], other: [0.95, 0.46, 0.14], patch: (x, z) => step(0.62, 0.78, wide(x * 1.8 + 7, z * 1.6)), glow: [2.2, 0.22, 0.38], day: 0.4, pulse, moment, soft: 0.5, lean: 0.5 });
    kit.sward({ habit: 'lash', count: 5200, key: 9352, where: (x, z) => planted(x, z) * step(0.55, 0.75, wide(x * 1.2 + 14, z)), height: (x) => 0.3 + 0.3 * max(0, noise(x * 1.3, 4)), width: 0.06, low: [0.05, 0.012, 0.04], high: [0.8, 0.42, 0.24], glow: [2.4, 1.1, 0.3], day: 0.5, pulse, moment, lean: 0.7 });
    // Lanterns of resin sunk between the clubs, and a rim of small cups along the sand.
    kit.sward({ habit: 'globe', count: 64, key: 9353, sink: 0.42, where: (x, z) => planted(x, z) * step(0.52, 0.66, wide(x * 1.6 + 5, z * 1.5)), height: (x, z) => 0.17 + 0.12 * wide(x * 3, z * 2), width: 0.36, low: [0.08, 0.02, 0.03], high: [0.95, 0.6, 0.3], glow: [2.6, 1.1, 0.24], day: 0.55, pulse, moment, soft: 0.6, lean: 0.35 });
    kit.sward({ habit: 'cup', count: 1900, key: 9354, where: (x, z) => step(0.01, 0.07, way(x, z)) * step(0.4, 0.14, way(x, z)) * step(0.4, 0.6, wide(x * 2 + 2, z * 2.2)), height: () => 0.085, width: 0.7, low: [0.05, 0.012, 0.03], high: [0.62, 0.16, 0.34], glow: [1.5, 0.2, 0.5], day: 0.4, pulse, moment, soft: 0.2 });
    ([[1000343, -3.55, 0.45, 0.6], [1000343, 3.8, 0.5, 0.5], [1000185, -2.4, 1.2, 0.45], [1000258, -4.95, 0.35, 0.95], [1000406, 5.1, 0.55, 0.8], [1000185, 2.75, 1.25, 0.4]] as number[][]).forEach(([seed, x, z, size], i) => kit.settlers.push({ seed, x, z, size, turn: i, glow: 0.9 }));
    kit.swimmers.push([1000198, 'feather', 1.5, 0.75, 0.55, 0.9, 1], [1000539, 'feather', 0.65, -1.7, -1.15, 1.0, 0.9], [1122998, 'feather', 0.6, 2.4, 1.75, 0.6, 1], [1000224, 'bell', 0.34, -1.2, 1.85, -1.2, 1], [1000224, 'bell', 0.26, 2.9, -0.55, 1.1, 1], [1000224, 'bell', 0.3, -2.6, 0.2, 1.3, 1]);
  },
};
