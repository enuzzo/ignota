import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { boatStriae, raftCells, valveCorners, valveKind, valveRows } from '../genome/microKinds';
import { Swimmer, TAU, atan2, clamp, cos, ease, exp, floor, hypot, ink, keyOf, lerp, PI, ramp, sin, sqrt, wave, type Bench, type Life, type Point } from './life';
import { dark, dim } from './lobata';

/**
 * Living diatoms in dark field. The glass has no pigment: its pores are as fine as the wavelength and
 * split the light, so the colours belong to the angle and slide over the valve as it turns.
 */
export function silica(g: Genome): Life {
  const kind = valveKind(g);
  return kind === 'boat' ? boat(g) : kind === 'raft' ? raft(g) : disc(g, kind === 'angle');
}
const o = { x: 0, y: 0 };
/** Orders of diffraction: a run of clean spectral colours with darker gaps. */
const spectrum = (g: Genome) => ramp(48, t => dim(ink(.68, .21, g.palette.hue * .3 + 360 * t), .95 + .5 * sin(TAU * t) ** 2));
const golden = (g: Genome) => ramp(12, t => dim(ink(.62, .15, 58 + 24 * t + 14 * g.plan.lean), .8));

/** A round box, or one with corners. Plastids travel on strands of cytoplasm between the nucleus and the wall. */
function disc(g: Genome, angular: boolean): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 660 + k);
  const n = angular ? valveCorners(g) : 0, R = angular ? .86 : .8 + .1 * p.flare, pitch = R / valveRows(g), rainbow = spectrum(g), gold = golden(g);
  const hollow = .1 + .32 * p.skirt, order = 1.2 + 2.6 * p.tall;
  const outline = (a: number) => angular ? R * (.7 + .3 * hollow + (.3 - .3 * hollow) * cos(n * a) + .06 * cos(2 * n * a)) : R * (1 + .004 * cos(9 * a));
  const pores: { x: number; y: number; r: number; a: number; q: number; s: number }[] = [];
  // Radial rows with new rows wedged in between, as the glass is laid down from the centre outwards.
  if (p.lean < .5 || angular) {
    for (let j = -26; j <= 26; j++) for (let i = -26; i <= 26; i++) {
      const x = (i + (j & 1) * .5) * pitch, y = j * pitch * .866, r = hypot(x, y), a = atan2(y, x), q = r / outline(a);
      if (q < .95) pores.push({ x, y, r, a, q, s: pitch * (.4 - .13 * q) });
    }
  } else {
    const sectors = 9 + floor(6 * p.count);
    for (let k = 1; k <= valveRows(g); k++) {
      const count = sectors * Math.max(1, floor(k * TAU / sectors));
      for (let i = 0; i < count; i++) { const a = TAU * (i + .5 * (k & 1)) / count, r = k * pitch * .95; pores.push({ x: r * cos(a), y: r * sin(a), r, a, q: r / R, s: pitch * (.4 - .13 * r / R) }); }
    }
  }
  // Some valves are pleated: every other sector stands higher, out of the plane of focus. Others leave clear rays.
  const pleats = !angular && p.curve > .4 ? 3 + floor(5 * p.gap) : 0, clear = p.curve > .75;
  const lift = (a: number, q: number) => pleats && !clear && q > .16 ? Math.sign(cos(pleats * a)) : 0;
  if (clear && pleats) for (let i = pores.length - 1; i >= 0; i--) { const { a, q } = pores[i]; if (q < .3 ? q > .1 : cos(pleats * 2 * a) > .93 - .25 * (1 - q)) pores.splice(i, 1); }
  while (pores.length > 1700) pores.pop();
  const swimmer = new Swimmer(key, { speed: .03, roll: .2, wander: .3, graze: .3, startle: 0 });
  const plastids = 26 + floor(26 * p.fringe), spines = angular ? 0 : 24 + floor(40 * p.reach);
  let t = 0, turn = TAU * at(1);
  const glass = dim(ink(.85, .05, g.palette.hue + 180), .1), plasma = dim(ink(.75, .09, 80), .3), kernel = dim(ink(.8, .06, 210), .45);
  return {
    light: dark(g, p.rise), span: 55 + 60 * p.size, motus: ['Plastids on the move', 'Plastidi in viaggio'],
    company: { specks: 90, bacteria: 26, neighbours: 1, strength: .5, ink: [.02, .025, .03] }, spread: .1,
    centre(out) { out.x = swimmer.x + .3 * cos(turn); out.y = swimmer.y + .3 * sin(turn); },
    step(dt, _b, drop) { t += dt; swimmer.step(dt, drop); turn += dt * (.05 + .03 * sin(t * .21)) * (p.rise > .5 ? 1 : -1); },
    draw(b) {
      const c = cos(turn), s = sin(turn), tilt = .1 * sin(t * .23), px = swimmer.x, py = swimmer.y;
      const put = (x: number, y: number) => { o.x = px + x * c - y * s; o.y = py + x * s + y * c; };
      b.skins.add((u, v, out) => { const a = atan2(v, u), r = outline(a) * hypot(u, v); put(r * cos(a), r * sin(a)); out.x = o.x; out.y = o.y; return .2; },
        { path: .06, rim: .03, edge: .03, ink: glass, rimInk: dim(rainbow(turn * .4), .5), rough: .12, grain: 9, sx: R, seed: key % 71 }, 12, 144);
      // Girdle bands show as closed lines inside the rim.
      for (const k of [.985, .955]) {
        b.threads.start(0, dim(rainbow(turn * .3 + k * 3), .8));
        for (let i = 0; i <= 120; i++) { const a = TAU * i / 120, r = outline(a) * k; put(r * cos(a), r * sin(a)); b.threads.to(o.x, o.y, .05, .004); }
        b.threads.stop();
      }
      for (const q of pores) {
        // Path difference between neighbouring rows, seen from a fixed lamp.
        const lamp = cos(q.a + turn - .9) * q.q, high = lift(q.a, q.q);
        const colour = rainbow(.12 * order * q.q * q.q * 6 + .22 * lamp + tilt + .3 * high + .03 * sin(3 * q.a));
        put(q.x, q.y);
        b.grains.put(o.x, o.y, .05 * (1 - q.q) - .02 + .2 * tilt * q.x + (high > 0 ? .11 : 0), q.s, .008, colour, .25, 1, 0, 0, .75 + .7 * lamp * lamp);
      }
      // Strands, and the plastids that ride them.
      const strands = 7 + floor(5 * p.gap);
      for (let i = 0; i < strands; i++) {
        const a = TAU * (i + .3 * wave(t * .16, i)) / strands, reach = outline(a) * .9;
        b.threads.start(0, plasma);
        for (let j = 0; j <= 10; j++) { const f = j / 10, d = lerp(.08, reach, f), e = a + .12 * sin(f * 4 + t * .3 + i); put(d * cos(e), d * sin(e)); b.threads.to(o.x, o.y, -.12, .008 + .01 * (f - .5) ** 2 * 4); }
        b.threads.stop();
      }
      for (let i = 0; i < plastids; i++) {
        const k = i % strands, home = .35 + .6 * sqrt(at(i, 4)), f = clamp(home + .22 * wave(t * .22, i * 1.7), .2, .92);
        const a = TAU * (k + .3 * wave(t * .16, k)) / strands + .12 * sin(f * 4 + t * .3 + k) + (at(i, 5) - .5) * .5, d = outline(a) * f;
        put(d * cos(a), d * sin(a));
        b.grains.put(o.x, o.y, -.14, R * (.05 + .025 * at(i, 6)), .03, gold(at(i, 7)), 0, .7 + .25 * at(i, 8), a + turn + t * .1);
      }
      put(0, 0);
      b.nuclei.put(o.x, o.y, -.1, R * .11, .12, kernel, 0, .9, turn, .9);
      b.grains.put(o.x + .01, o.y, -.1, R * .035, .12, dim(kernel, 1.6));
      for (let i = 0; i < spines; i++) {
        const a = TAU * i / spines, l = .05 + .16 * p.reach * (.7 + .5 * at(i, 9)), bend = .1 * wave(t * .5, i);
        b.threads.start(0, dim(rainbow(i / spines + turn * .2), 1.2));
        for (let j = 0; j <= 4; j++) { const d = R + l * j / 4, e = a + bend * (j / 4) ** 2 * .3; put(d * cos(e), d * sin(e)); b.threads.to(o.x, o.y, .05, .0035 * (1 - j / 5)); }
        b.threads.stop();
      }
      if (angular) for (let i = 0; i < n; i++) {
        const a = TAU * i / n, d = outline(a) * .88; put(d * cos(a), d * sin(a));
        b.grains.put(o.x, o.y, .05, R * .07, .03, dim(rainbow(i * .13 + turn * .3), .6), .8);
      }
    },
  };
}

/** Half width of a boat along its length: from needle to melon slice, straight or curved like an S. */
function hull(g: Genome) {
  const p = g.plan, half = .8 + .14 * p.tall, beam = half * (.13 + .2 * p.flare), blunt = 1.4 + 2.2 * p.gap, heads = p.oddity > .6 ? .18 : 0;
  const sway = p.lean > .66 ? .13 : 0, bow = p.lean < .33 ? .16 : 0;
  return {
    half, beam,
    width: (u: number) => beam * ((1 - Math.abs(u) ** blunt) ** .8 * (1 - heads) + heads * exp(-(((Math.abs(u) - .93) / .07) ** 2)) * sqrt(Math.max(0, 1 - u * u)) * 2.2),
    axis: (u: number) => sway * half * sin(u * PI * .95) * .6 + bow * half * (.35 - u * u),
  };
}

/** Glides on its raphe by fits and starts, back and forth, and carries dust along the slit. */
function boat(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 680 + k);
  const { half, width, axis } = hull(g), striae = boatStriae(g), rainbow = spectrum(g), gold = golden(g), slant = (p.rise - .5) * .5;
  const swimmer = new Swimmer(key, { speed: 0, roll: 0, wander: 0, graze: 0, startle: 0, hold: .55 });
  const glass = dim(ink(.85, .05, g.palette.hue + 180), .1), plate = dim(ink(.68, .14, 66 + 20 * p.curve), .42);
  let t = 0, v = 0, run = 0;
  const gait = () => { const f = t / 6.5 + at(1), n = floor(f), sense = at(n, 2) > .5 ? 1 : -1, k = f - n; return sense * ease(k / .12) * ease((1 - k) / .1) * (.8 + .35 * sin(t * 5.3) * sin(t * 2.1)); };
  return {
    light: dark(g, p.rise), span: 60 + 80 * p.size, motus: ['Glides on its raphe', 'Scivola sul rafe'],
    company: { specks: 120, bacteria: 22, neighbours: 1, strength: .5, ink: [.02, .025, .03] }, spread: .1,
    centre(out) { swimmer.place(half * .3, axis(.3), out); },
    step(dt, _b, drop) {
      t += dt; v += (gait() * .2 - v) * (1 - exp(-dt * 5)); run += v * dt;
      swimmer.heading += v * .25 * sin(t * .19 + 2) * dt;
      swimmer.x += cos(swimmer.heading) * v * dt; swimmer.y += sin(swimmer.heading) * v * dt;
      const tick = swimmer.heading; swimmer.step(dt, drop); swimmer.heading = tick;
    },
    draw(b) {
      const place = (u: number, q: number, out: Point) => swimmer.place(half * u, axis(u) + q * width(u), out);
      b.skins.add((u, w, out) => { const k = sqrt(Math.max(1e-6, 1 - u * u)); place(u, w / k, out); return .16; },
        { path: .05, rim: .04, edge: .07, ink: glass, rimInk: dim(glass, 5), rough: .1, grain: 9, sx: half, sy: .2, seed: key % 71 }, 14, 120);
      // Two plastids lie along the sides and fold away from the central nucleus.
      for (const side of [-1, 1]) for (const end of p.count > .5 ? [-1, 1] : [0]) {
        b.skins.add((u, w, out) => {
          const c = end ? end * .47 : 0, l = end ? .34 : .74, e = c + l * u;
          const mid = .5 + .06 * sin(t * .3 + side + e * 3), wide = .34 * (1 - (end ? 0 : .6) * exp(-((e / .12) ** 2)));
          place(e, side * mid + w * wide * (1 + .1 * sin(e * 21 + t * .25)), out); return .1;
        }, { path: .06, rim: .02, edge: .1, ink: dim(plate, 8), rimInk: plate, rough: .55, grain: 16, sx: half, sy: .2, seed: side + end * 3, flowX: t * .05 }, 9, 56);
      }
      for (let i = 0; i < striae; i++) {
        const u = -.95 + 1.9 * (i + .5) / striae; if (Math.abs(u) < .035) continue;
        const colour = rainbow(.9 * u * u + run * .5 + swimmer.heading * .35 + .1 * p.curve);
        for (const side of [-1, 1]) {
          b.threads.start(0, colour);
          for (let j = 0; j <= 3; j++) { const q = lerp(.13, .95, j / 3); place(u + slant * .1 * q * Math.sign(u), side * q, o); b.threads.to(o.x, o.y, .04, .0045); }
          b.threads.stop();
        }
      }
      for (const side of [-1, 1]) {
        b.threads.start(0, dim(ink(.95, .03, 200), .9));
        for (let j = 0; j <= 24; j++) { const f = j / 24, u = side * lerp(.05, .93, f); place(u, .06 * sin(f * PI) + (f > .94 ? .12 : 0), o); b.threads.to(o.x, o.y, .05, .004); }
        b.threads.stop();
      }
      place(0, 0, o);
      b.nuclei.put(o.x, o.y, -.05, half * .085, .14, dim(ink(.8, .06, 210), .5), 0, .85, swimmer.heading, .9);
      for (let i = 0; i < 4; i++) { place((i - 1.5) * .42 + .02 * wave(t * .4, i), .1 * wave(t * .3, i + 5), o); b.grains.put(o.x, o.y, -.05, half * (.025 + .02 * at(i, 5)), .3, gold(.5), .2); }
      // Dust hauled along the slit, against the way of travel.
      for (let i = 0; i < 9; i++) {
        const f = ((at(i, 6) - run / half * 1.6 * (.8 + .4 * at(i, 7))) % 1 + 1) % 1, u = -.95 + 1.9 * f; place(u, .1 * (at(i, 8) - .5), o);
        b.grains.put(o.x, o.y, .1, .008 + .008 * at(i, 9), .12, [.2, .2, .18], 0, .8, i, 0, ease(f / .06) * ease((1 - f) / .06));
      }
    },
  };
}

/** After Bacillaria: a stack of needles that slide along each other, out into a long line and back again. */
function raft(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 700 + k);
  const n = raftCells(g), half = .34 + .14 * p.tall, w = .026 + .016 * p.flare, rainbow = spectrum(g), gold = golden(g);
  const swimmer = new Swimmer(key, { speed: .02, roll: 0, wander: .4, graze: .3, startle: 0 });
  const glass = dim(ink(.85, .05, g.palette.hue + 180), .2), mode = p.gap;
  let t = 0;
  // Neighbours slide past each other in turn: a stretched line, a fan of steps, or an accordion.
  const slip = (i: number) => {
    const a = t * .42 + (mode > .5 ? i * .45 : 0), s = sin(a), k = Math.sign(s) * Math.abs(s) ** .7;
    return k * half * (mode > .75 && i % 2 ? -1.5 : 1.55) * (mode > .5 ? .8 : 1) * Math.min(1, 9 / n);
  };
  const place = (i: number, x: number, y: number, z: number[]) => swimmer.place(z[i] + x, (i - (n - 1) / 2) * w * 2.02 + y, o);
  const offsets = () => { const z = [0]; for (let i = 1; i < n; i++) z.push(z[i - 1] + slip(i)); const m = z.reduce((a, c) => a + c, 0) / n; return z.map(q => q - m); };
  return {
    light: dark(g, p.rise), span: 110 + 90 * p.size, motus: ['Needles slide in turn', 'Aghi che scorrono a turno'],
    company: { specks: 110, bacteria: 24, neighbours: 2, strength: .5, ink: [.02, .025, .03] }, spread: .1,
    centre(out) { out.x = swimmer.x; out.y = swimmer.y; },
    step(dt, _b, drop) { t += dt; swimmer.step(dt, drop); swimmer.heading += .03 * dt; },
    draw(b: Bench) {
      const z = offsets();
      for (let i = 0; i < n; i++) {
        const taper = (u: number) => w * (1 - Math.abs(u) ** (3 + 5 * p.curve) * .75);
        b.skins.add((u, v, out) => { const k = sqrt(Math.max(1e-6, 1 - u * u)); place(i, half * u, taper(u) * v / k * Math.min(1, k * 5), z); out.x = o.x; out.y = o.y; return .05; },
          { path: .05, rim: .015, edge: .2, ink: glass, rimInk: dim(glass, 1.7), rough: .1, grain: 14, sx: half, sy: .05, seed: i }, 5, 56);
        const ticks = 26;
        for (let j = 0; j < ticks; j++) {
          const u = -.93 + 1.86 * j / (ticks - 1); b.threads.start(0, rainbow(.7 * u * u + z[i] * .7 + i * .035));
          for (const s of [-1, 1]) { place(i, half * u, s * taper(u) * .8, z); b.threads.to(o.x, o.y, .02, .0035); }
          b.threads.stop();
        }
        for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {
          place(i, s * half * (.22 + .17 * j) + .01 * wave(t * .4, i + j), w * .15 * wave(t * .3, j + i * 3), z);
          b.grains.put(o.x, o.y, 0, half * .095, .03, gold(at(i * 8 + j, 3)), 0, .42 * w / half * 5, swimmer.heading, 0, 1.1);
        }
        place(i, 0, 0, z); b.grains.put(o.x, o.y, 0, w * .62, .14, dim(ink(.8, .06, 210), .7));
      }
    },
  };
}
