import type { Genome } from '../genome/genome';
import { lobeKind, lobeArms } from '../genome/microKinds';
import { unitAt } from '../genome/hash';
import { CLEAR, Pump, Swimmer, TAU, atan2, cos, ease, exp, floor, hypot, ink, keyOf, lerp, max, min, outward, PI, ramp, sin, sqrt, wave, type Bench, type Life, type Point } from './life';
import type { Illumination, Ink } from './optics';


/** Dark field, with the coloured patch stop of Rheinberg on some slides. */
export function dark(g: Genome, unit: number): Illumination {
  const hue = g.palette.hue, pale = ink(.93, .05, hue + 40);
  // Patch stops that laboratories cut from coloured gel. Half of the slides use the plain black one.
  const stop: Ink = unit < .45 ? [.003, .006, .011] : ink(.2 + .05 * g.palette.light, .075, [255, 215, 285, 178, 20][floor((unit - .45) / .55 * 4.999)]);
  return { technique: 'DF', tint: pale, stop, gain: 1.05 };
}
export const dim = (c: Ink, k: number): Ink => [c[0] * k, c[1] * k, c[2] * k];

/** Cells with arms: a creeping star, a net of threads, a rosette of collared cells. */
export function lobata(g: Genome): Life {
  const kind = lobeKind(g);
  return kind === 'star' ? star(g) : kind === 'net' ? net(g) : collars(g);
}
const o = { x: 0, y: 0 };

/** The arms take turns: cytoplasm rushes into one while another empties. */
function star(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 600 + k);
  const n = lobeArms(g), core = .27 + .1 * p.flare, reach = .5 + .2 * p.tall, sharp = 3 + 7 * p.gap;
  const swimmer = new Swimmer(key, { speed: .05, roll: .2, wander: .5, graze: .2, startle: 0 });
  const body = dim(ink(.6, .17, g.palette.hue), .16), glow = ramp(24, t => dim(ink(.75, .16, g.palette.hue + 60 + 70 * p.lean + 50 * t), .7));
  const nucleus = dim(ink(.72, .17, g.palette.hue + 150), .55), hair = dim(ink(.9, .07, g.palette.hue + 30), .55);
  const each = 26, hairs = 210 + floor(110 * p.fringe), long = .05 + .085 * p.reach;
  const flow = new Float32Array(n), length = new Float32Array(n).fill(.7), along = Float32Array.from({ length: n * each }, (_, i) => at(i, 1));
  const pump = new Pump(8, at(2));
  let t = 0;
  const arm = (i: number) => TAU * (i + .35 * (at(i, 3) - .5)) / n + .09 * wave(t * .5, i);
  function radius(a: number) {
    let r = core * (1 + .03 * sin(3 * a + t));
    for (let i = 0; i < n; i++) {
      const d = ((a - arm(i) + 9 * PI) % TAU) - PI;
      r += reach * length[i] * exp(-sharp * d * d * (n / 5)) * (1 + .05 * sin(8 * a));
    }
    return r;
  }
  function place(r: number, a: number, out: Point) {
    // Arms trail and curl a little.
    const q = a + swimmer.heading + .16 * r * sin(t * .4 + 3 * a);
    out.x = swimmer.x + r * cos(q); out.y = swimmer.y + r * sin(q);
  }
  const edge = (a: number, out: Point) => place(radius(a), a, out);
  return {
    light: dark(g, p.rise), reach: core + .9 * reach + long, span: 80 + 50 * p.size, motus: ['Arms fill and empty', 'Bracci che si riempiono e si svuotano'],
    company: { specks: 90, bacteria: 24, neighbours: 2, strength: .55, ink: [.02, .025, .03] }, spread: .13,
    centre(out) { out.x = swimmer.x; out.y = swimmer.y; },
    step(dt, _b, drop) {
      t += dt; swimmer.step(dt, drop);
      for (let i = 0; i < n; i++) {
        const want = .62 + .42 * sin(t * .5 + TAU * i * (n % 2 ? 2 : 3) / n + 5 * at(i, 4)), before = length[i];
        length[i] += (want - length[i]) * (1 - exp(-dt * .9));
        flow[i] = (length[i] - before) / max(dt, .001);
        for (let k = 0; k < each; k++) {
          // Fast in the core of the arm, still at its wall. The stream follows the arm that grows.
          const j = i * each + k, axis = 1 - Math.abs(at(j, 5) * 2 - 1);
          along[j] += (flow[i] * 2.2 * axis + .05 * sin(t * .3 + i) + (axis > .5 ? .05 : -.04)) * .72 * dt;
          along[j] = along[j] > 1 ? along[j] - 1 : along[j] < 0 ? along[j] + 1 : along[j];
        }
      }
    },
    draw(b) {
      b.cilia.ink.value.set(.02, hair[0], hair[1], hair[2]);
      const light = dim(body, 1.6);
      b.skins.add((u, v, out) => { const a = atan2(v, u), r = radius(a); place(r * hypot(u, v), a, out); return .24 * Math.min(1, .55 + core / r); },
        { path: .35, rim: .09, edge: .045, ink: body, rimInk: light, rough: .5, grain: 9, sx: 1, flowX: t * .1, seed: key % 87 }, 20, 200);
      for (let i = 0; i < n; i++) for (let k = 0; k < each; k++) {
        const j = i * each + k, side = (at(j, 5) * 2 - 1), s = along[j], tip = radius(arm(i)), r = lerp(core * .35, tip * .94, s);
        const width = .11 * (1 - .75 * s) / max(.16, r) * .8;
        place(r, arm(i) + side * width * 1.4, o);
        const size = .007 + .022 * at(j, 6) ** 3, fade = ease(s / .08) * ease((1 - s) / .08);
        b.grains.put(o.x, o.y, (at(j, 7) - .5) * .3, size, .07, glow(at(j, 8)), k % 5 === 0 ? .8 : 0, 1, 0, 0, fade * (.35 + 5 * size));
      }
      place(core * .16, 1, o);
      b.nuclei.put(o.x, o.y, 0, core * .44, .2, nucleus, 0, .85, t * .07, 1, .8);
      b.nuclei.put(o.x, o.y, 0, core * .46, .06, nucleus, 1, .85, t * .07);
      b.grains.put(o.x + core * .1, o.y, 0, core * .13, .1, dim(nucleus, 2));
      const f = pump.at(t); place(core * .66, 3.4, o);
      b.grains.put(o.x, o.y, .05, core * .3 * f.size, -.12, CLEAR);
      b.grains.put(o.x, o.y, .05, core * .3 * f.size, .05, light, 1);
      const beat = t * (2.9 + 1.4 * p.curve);
      for (let i = 0; i < hairs; i++) {
        const a = TAU * i / hairs, q = outward(edge, a, o);
        b.cilia.put(o.x, o.y, 0, q, long * (.8 + .5 * at(i, 9)), beat - a * 14, .7, .9);
      }
    },
  };
}

/** After the foraminifera: a chambered shell, and threads that branch, fuse and carry traffic both ways. */
function net(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 620 + k), hue = g.palette.hue;
  const swimmer = new Swimmer(key, { speed: .02, roll: .1, wander: .1, graze: .5, startle: 0 });
  const trunks = lobeArms(g) * 2, silk = dim(ink(.85, .08, hue + 40), 1.1), shell = dim(ink(.72, .13, hue), .2), gold = ramp(16, t => dim(ink(.78, .15, hue + 150 + 60 * t), .9));
  const chambers = 7 + floor(6 * p.size), growth = 1.13 + .13 * p.flare, coil = .62 + .42 * p.lean, hand = p.rise > .5 ? 1 : -1;
  interface Twig { a: number; r: number; l: number; bend: number; up: number; from: number; w: number }
  const twigs: Twig[] = [];
  for (let i = 0; i < trunks; i++) {
    const trunk = twigs.push({ a: TAU * (i + .6 * at(i, 1)) / trunks, r: .24, l: .75 + .6 * at(i, 2), bend: (at(i, 3) - .5) * 1.3, up: -1, from: 0, w: .0085 }) - 1;
    for (let k = 0; k < 3 + floor(3 * p.fringe); k++) {
      const id = i * 9 + k, from = .25 + .65 * at(id, 4);
      const b = twigs.push({ a: (k % 2 ? 1 : -1) * (.45 + .5 * at(id, 5)), r: 0, l: (.25 + .5 * at(id, 6)) * (1.2 - from * .5), bend: (at(id, 7) - .5) * 1.6, up: trunk, from, w: .005 }) - 1;
      if (at(id, 8) > .4) twigs.push({ a: (k % 2 ? -1 : 1) * .7, r: 0, l: .13 + .2 * at(id, 9), bend: at(id, 10) - .5, up: b, from: .5, w: .0035 });
    }
  }
  let t = 0;
  const frame = { x: 0, y: 0, a: 0 };
  /** Point and heading at the fraction f of a twig. Each one grows, waits and draws back at its own time. */
  const extent = (i: number) => .55 + .45 * wave(t * .22, i * 1.3);
  function twig(i: number, f: number, out: typeof frame) {
    const w = twigs[i];
    let x = swimmer.x, y = swimmer.y, a = w.a + t * .006;
    if (w.up >= 0) { twig(w.up, w.from, out); x = out.x; y = out.y; a = out.a + w.a; } else { x += cos(a) * w.r; y += sin(a) * w.r; }
    const l = w.l * f * extent(i), bend = w.bend + .22 * wave(t * .35, i * 2.1), h = a + bend * f * .5;
    out.x = x + cos(h) * l; out.y = y + sin(h) * l; out.a = a + bend * f;
  }
  return {
    light: dark(g, p.gap), span: 380 + 200 * p.size, motus: ['Threads carry grain', 'Fili che trasportano granuli'],
    company: { specks: 110, bacteria: 10, neighbours: 1, strength: .5, ink: [.02, .025, .03] },
    centre(out) { out.x = swimmer.x + .3; out.y = swimmer.y; },
    step(dt, _b, drop) { t += dt; swimmer.step(dt, drop); },
    draw(b: Bench) {
      twigs.forEach((w, i) => {
        b.threads.start(0, silk);
        for (let j = 0; j <= 8; j++) { twig(i, j / 8, frame); b.threads.to(frame.x, frame.y, .1 * sin(i * 2), w.w * (1 - .7 * j / 8)); }
        b.threads.stop();
        const cargo = w.up < 0 ? 7 : 3;
        for (let k = 0; k < cargo; k++) {
          const e = (at(i * 9 + k, 20) + t * (.035 + .05 * at(i * 9 + k, 21)) * (k % 2 ? 1 : -1)) % 1, f = e < 0 ? e + 1 : e;
          twig(i, f, frame);
          const side = (k % 2 ? 1 : -1) * w.w * .7, size = .006 + .009 * at(i * 9 + k, 22);
          b.grains.put(frame.x - sin(frame.a) * side, frame.y + cos(frame.a) * side, .1 * sin(i * 2), size, .06, gold(at(i * 9 + k, 23)), 0, .7, frame.a, 0, ease(f / .1) * ease((1 - f) / .1));
        }
      });
      // The shell adds chambers in a logarithmic coil.
      let r = .055, a = p.curve * TAU, d = .02;
      for (let c = 0; c < chambers; c++) {
        const x = swimmer.x + cos(a) * d, y = swimmer.y + sin(a) * d, s = r * (1 + .012 * sin(t * .8 + c)), q = a;
        b.skins.add((u, v, out) => { const m = s * (1 + .1 * u); out.x = x + (cos(q) * u - sin(q) * v * 1.12) * m; out.y = y + (sin(q) * u + cos(q) * v * 1.12) * m; return s * .9; },
          { path: .5, rim: .17, edge: .09, ink: shell, rimInk: dim(shell, 2.6), rough: .3, grain: 18, sx: s, seed: c }, 9, 48);
        for (let k = 0; k < 14; k++) {
          const m = s * .8 * sqrt(at(c * 20 + k, 30)), e = TAU * at(c * 20 + k, 31) + t * .15 * (c % 2 ? 1 : -1);
          b.grains.put(x + cos(e) * m, y + sin(e) * m, 0, s * (.05 + .1 * at(c * 20 + k, 32) ** 2), .05, gold(at(c * 20 + k, 33)), 0, 1, 0, 0, .55);
        }
        // Pores in the wall.
        for (let k = 0; k < 16; k++) { const e = TAU * (k + .5) / 16, m = s * .9; b.grains.put(x + cos(e) * m, y + sin(e) * m, .03, s * .045, .05, shell, .7); }
        a += hand * (coil + .5 / (1 + c * .4)); r *= growth; d = max(d * growth, r * 1.18);
      }
    },
  };
}

/** After the choanoflagellates: each cell drives water through its collar, and the whole rosette tumbles. */
function collars(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 640 + k), hue = g.palette.hue;
  const n = lobeArms(g), extra = floor(n * .7), cells = n + extra, size = .15 + .05 * p.flare, stem = p.gap > .55 ? .32 : .13;
  const body = dim(ink(.62, .16, hue), .3), rim = dim(ink(.86, .1, hue + 25), .5), collar = dim(ink(.88, .08, hue + 90), .55), whip = dim(ink(.94, .05, hue + 60), 1.5);
  const seeds = ramp(16, t => dim(ink(.75, .17, hue + 130 + 70 * t), .7)), nucleus = dim(ink(.75, .14, hue + 170), .7);
  const swimmer = new Swimmer(key, { speed: .09, roll: .55, wander: .7, graze: .2, startle: 0 });
  let t = 0;
  const reach = .26 + .3 * p.reach;
  return {
    light: dark(g, p.rise), span: 26 + 14 * p.size, motus: ['Collars draw water', 'Collari che aspirano acqua'],
    company: { specks: 70, bacteria: 34, neighbours: 0, strength: .5, ink: [.02, .025, .03] }, spread: .16,
    centre(out) { out.x = swimmer.x; out.y = swimmer.y; },
    current(x, y, out) {
      const dx = x - swimmer.x, dy = y - swimmer.y, d = hypot(dx, dy) + .001, k = .22 * exp(-(((d - .85) / .45) ** 2));
      // Water leaves along the whips and comes back between them.
      const s = cos(n * (atan2(dy, dx) - swimmer.roll * .5)); out.x = dx / d * k * s; out.y = dy / d * k * s;
    },
    step(dt, _b, drop) { t += dt; swimmer.step(dt, drop); },
    draw(b) {
      for (let i = 0; i < cells; i++) {
        const ring = i < n, a = ring ? TAU * i / n + swimmer.roll * .5 + .1 * wave(t * .4, i) : TAU * (i - n + .5) / extra + swimmer.roll * .5;
        const up = ring ? .2 * sin(i * 2.4 + t * .3) : (i % 2 ? 1 : -1) * .75, flat = sqrt(1 - up * up), z = up * .5;
        const d = (stem + size * 1.05) * flat, x = swimmer.x + cos(a) * d, y = swimmer.y + sin(a) * d, s = size * (.9 + .22 * at(i, 1)), c = cos(a), e = sin(a);
        const dimmer = ring ? 1 : .45;
        b.threads.start(0, dim(rim, .5 * dimmer)); b.threads.to(swimmer.x, swimmer.y, z * .3, .012); b.threads.to(x, y, z, .02); b.threads.stop();
        b.skins.add((u, v, out) => { const w = s * (.78 - .16 * u) * v, l = s * 1.08 * u; out.x = x + c * l * flat - e * w; out.y = y + e * l * flat + c * w; return s * .8; },
          { path: .45, rim: .1, edge: .07, ink: dim(body, dimmer), rimInk: dim(rim, dimmer), rough: .4, grain: 22, sx: s, seed: i, flowX: t * .2 }, 10, 56);
        b.nuclei.put(x + c * s * .3 * flat, y + e * s * .3 * flat, z, s * .34, .12, nucleus, 0, 1, a, .9, dimmer);
        for (let k = 0; k < 13; k++) {
          const q = TAU * at(i * 15 + k, 3) + t * .2 * (k % 2 ? 1 : -.7), m = s * .62 * sqrt(at(i * 15 + k, 4));
          b.grains.put(x + cos(q) * m - c * s * .15, y + sin(q) * m - e * s * .15, z, s * (.05 + .1 * at(i * 15 + k, 5)), .06, seeds(at(i * 15 + k, 6)), k % 4 ? 0 : .8, 1, 0, 0, dimmer);
        }
        // The collar: a palisade of fine rods round the whip, with catch creeping down to its base.
        if (!ring) continue;
        // It leaves the cell in a neck, opens like a bell and draws in again at the rim, and no two rods end together.
        const base = s * .98, tall = s * 1.5, bell = (f: number) => s * (.15 + .4 * sin(2.05 * f) * f ** .35 + .05 * f * sin(t * 2 + i));
        for (let k = 0; k < 11; k++) {
          const q = (k - 5) / 5;
          b.threads.start(0, dim(collar, dimmer));
          const rod = .9 + .16 * cos(q * 1.5) * (.6 + .4 * sin(i)) - .14 * at(i * 15 + k, 8);
          for (let j = 0; j <= 7; j++) {
            const f = j / 7, w = bell(f) * sin(q * 1.45), l = (base + tall * f * rod) * flat;
            b.threads.to(x + c * l - e * w, y + e * l + c * w, z + s * .2 * cos(q * 1.5), .0055 * (1 - .4 * f * f) * min(1, 5 * (1 - f) + .15));
          }
          b.threads.stop();
        }
        for (let k = 0; k < 3; k++) {
          const f = 1 - (at(i * 3 + k, 7) + t * .05) % 1, w = bell(f) * (k - 1) * .9, l = (base + tall * f) * flat;
          b.grains.put(x + c * l - e * w, y + e * l + c * w, z, .013, .06, collar, 0, .55, k, 0, dimmer);
        }
        const beat = t * (4.9 + 2.1 * p.curve) + i * 2;
        b.threads.start(0, dim(whip, dimmer));
        for (let j = 0; j <= 26; j++) {
          const f = j / 26, w = .085 * ease(f * 3) * sin(9 * f - beat), l = (base + reach * 1.9 * f + tall * .3 * f) * flat;
          b.threads.to(x + c * l - e * w, y + e * l + c * w, z, .008 * (1 - .5 * f));
        }
        b.threads.stop();
      }
    },
  };
}
