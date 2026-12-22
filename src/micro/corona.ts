import type { Genome } from '../genome/genome';
import { coronaKind, coronaLobes } from '../genome/microKinds';
import { unitAt } from '../genome/hash';
import { CLEAR, Cytoplasm, Pump, Swimmer, TAU, absorb, clamp, cos, ease, exp, floor, hypot, keyOf, lerp, max, min, PI, sin, sqrt, wave, type Life, type Point } from './life';
import type { Illumination, Ink } from './optics';


/** Phase contrast through one of the filters a laboratory keeps in the drawer. */
export function phase(unit: number, gain = .36): Illumination {
  const tint = ([[.86, 1, .8], [.78, .95, 1.1], [1.04, .96, .8], [.95, .98, 1], [.68, 1.02, .92], [1.05, .84, .92]] as const)[floor(unit * 5.999)];
  return { technique: 'PC', tint, gain };
}

/** Crowned cells: a sun of stiff rays, a toothed wheel that spins on its cilia, a plate of cells that opens and shuts. */
export function corona(g: Genome): Life {
  const kind = coronaKind(g);
  return kind === 'sun' ? sun(g) : kind === 'wheel' ? wheel(g) : rosette(g);
}

const o = { x: 0, y: 0 };

/** After the heliozoans: a frothy ball. Granules run both ways along the rays, and prey is reeled in. */
function sun(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 540 + k);
  const R = .42 + .17 * p.flare, rays = coronaLobes(g) * (p.gap > .5 ? 4 : 2) + 6, span = .42 + .55 * p.reach;
  const froth = 46 + floor(50 * p.ribs), tinge = absorb(.8, .12, g.palette.hue, .22), meal = absorb(.65, .16, 130 - 90 * p.lean, .9);
  const nuclei = p.oddity > .6 ? 3 + floor(5 * p.size) : 1;
  const swimmer = new Swimmer(key, { speed: .045, roll: .5, wander: .5, graze: .4, startle: 0 });
  const inside = new Cytoplasm(60, key, R * .7, R * .7, R * .7, i => .007 + .02 * at(i) ** 4);
  const pump = new Pump(8.5, at(3));
  let t = 0;
  const directions = Array.from({ length: rays }, (_, i) => {
    const z = 1 - 2 * (i + .5) / rays, a = i * 2.39996 + .3 * at(i, 1);
    return { z, a, l: .72 + .4 * at(i, 2) };
  });
  // One catch after another: approach, contact, the ray melts away and draws it to the body.
  const hunt = () => { const c = t / 19 + at(4), n = floor(c), f = c - n; return { f, a: TAU * at(n, 5) }; };
  const radius = (a: number) => R * (1 + .025 * sin(5 * a + t * .5) + .02 * sin(9 * a - t * .7));
  return {
    light: phase(p.lean * .4 + .6 * g.palette.light), span: 90 + 60 * p.size, motus: ['Rays reel in prey', 'Raggi che trainano la preda'],
    company: { specks: 70, bacteria: 14, neighbours: 3, strength: .7 }, spread: .13,
    centre(out) { out.x = swimmer.x; out.y = swimmer.y; },
    step(dt, _b, drop) {
      t += dt; swimmer.step(dt, drop);
      inside.step(dt, (u, v, _w, f) => { f.u = .16 * v; f.v = -.16 * u; }, .07);
    },
    draw(b) {
      const { x, y } = swimmer, h = hunt(), turn = swimmer.roll * .35;
      b.skins.add((u, v, out) => { const a = Math.atan2(v, u), r = radius(a); out.x = x + u * r; out.y = y + v * r; return r * .8; },
        { path: .75, rim: .06, ink: tinge, rough: .12, grain: 12, sx: R, flowX: t * .06, seed: key % 91 }, 14, 96);
      b.skins.add((u, v, out) => { const a = Math.atan2(v, u), r = R * (.62 + .02 * sin(4 * a + t * .6)); out.x = x + u * r; out.y = y + v * r; return r * .8; },
        { path: .8, rim: .05, ink: tinge, rough: .22, grain: 20, sx: R, flowX: t * .12, seed: key % 83 }, 10, 72);
      for (let i = 0; i < froth; i++) {
        const a = TAU * at(i, 10) + turn * .4 + .05 * wave(t * .5, i), d = R * (.7 + .24 * sqrt(at(i, 11))), z = (at(i, 12) - .5) * R;
        const r = R * (.07 + .1 * at(i, 13)) * (1 + .07 * sin(t * .7 + i));
        b.grains.put(x + cos(a) * d, y + sin(a) * d, z, r, -.1, CLEAR);
        b.grains.put(x + cos(a) * d, y + sin(a) * d, z, r, .06, CLEAR, 1);
      }
      for (let i = 0; i < nuclei; i++) {
        const a = TAU * i / nuclei + t * .06, d = nuclei > 1 ? R * .33 : R * .06, r = R * (nuclei > 1 ? .13 : .3);
        const cx = x + cos(a) * d, cy = y + sin(a) * d;
        b.nuclei.put(cx, cy, .04 * sin(i), r, .34, CLEAR, 0, .94, a, .9);
        b.nuclei.put(cx, cy, .04 * sin(i), r, .1, CLEAR, 1, .94, a);
        b.grains.put(cx + r * .2, cy, .04, r * .36, .3, CLEAR);
      }
      for (let i = 0; i < inside.n; i++) b.grains.put(x + inside.u[i] * R * .7, y + inside.v[i] * R * .7, inside.w[i] * R, inside.r[i], .13, CLEAR);
      directions.forEach((d, i) => {
        const near = 1 - ease(Math.abs(((d.a + turn - h.a + 9 * PI) % TAU) - PI) / .5);
        const flat = sqrt(1 - d.z * d.z), reel = h.f > .3 && h.f < .68 ? near * ease((h.f - .3) / .3) * .6 : h.f >= .68 ? near * .6 * (1 - ease((h.f - .68) / .3)) : 0;
        const a = d.a + turn + .035 * wave(t * .9, i), l = span * d.l * (1 - reel), c = cos(a), s = sin(a), z = d.z * R;
        const r0 = radius(a) * flat * .96;
        b.threads.start(.3, CLEAR);
        const bow = .05 * wave(t * .6, i * 1.7);
        for (let j = 0; j <= 9; j++) {
          const f = j / 9, q = r0 + f * l * flat, w = bow * f * f;
          b.threads.to(x + c * q - s * w, y + s * q + c * w, z * (1 + f), .0075 * (1 - .75 * f));
        }
        b.threads.stop();
        // Traffic along the ray, out and back.
        for (let k = 0; k < 3; k++) {
          const e = (at(i, 30 + k) + t * (.05 + .06 * at(i, 34 + k)) * (k % 2 ? -1 : 1)) % 1, f = e < 0 ? e + 1 : e, w = bow * f * f, q = r0 + f * l * flat;
          b.grains.put(x + c * q - s * w, y + s * q + c * w, z * (1 + f), .008 + .008 * at(i, 38 + k), .13, CLEAR);
        }
      });
      // The catch.
      const caught = ease((h.f - .3) / .38), inward = ease((h.f - .68) / .3), start = R + span * 1.5;
      const q = h.f < .3 ? lerp(start, R + span * .72, ease(h.f / .28)) : lerp(lerp(R + span * .72, R * .98, caught), R * .5, inward);
      const r = .05 * (1 - .55 * inward), wriggle = h.f < .62 ? .03 * sin(t * 9) : 0;
      const a = h.a + (h.f < .3 ? .35 * (1 - h.f / .3) : 0) + wriggle, px = x + cos(a) * q, py = y + sin(a) * q;
      if (h.f > .04) {
        b.grains.put(px, py, 0, r * 1.5, .32 * (1 - inward), meal, 0, .66, a + .4 * sin(t * 5) * (1 - caught));
        b.grains.put(px, py, 0, r * 1.7 * inward, .07, CLEAR, 1);
      }
      const f = pump.at(t), pa = 1.1 + turn, pr = R * .34 * f.size, pd = R * (.86 + .24 * f.size);
      b.grains.put(x + cos(pa) * pd, y + sin(pa) * pd, 0, pr, -.16, CLEAR);
      b.grains.put(x + cos(pa) * pd, y + sin(pa) * pd, 0, pr, .11, CLEAR, 1);
    },
  };
}

/** After the peritrich wheels that skate on fish: a ring of linked teeth turning inside a fringe of cilia. */
function wheel(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 560 + k);
  const R = .68 + .18 * p.flare, teeth = coronaLobes(g) + 6, hook = .75 + .7 * p.lean, hand = p.rise > .5 ? 1 : -1;
  const tinge = absorb(.8, .1, g.palette.hue, .2), hairs = 190 + floor(140 * p.fringe), reach = .1 + .13 * p.reach;
  const swimmer = new Swimmer(key, { speed: .2, roll: 1, wander: 1.4, graze: .3, startle: .25 });
  const inside = new Cytoplasm(90, key, R * .9, R * .9, R * .25, i => .007 + .024 * at(i) ** 3);
  const pump = new Pump(7, at(1));
  let t = 0, spin = 0, rate = .6;
  const tilt = { a: 0, k: 1 };
  /** A flat wheel seen at a slant: squeezed along one axis, with its depth. */
  function place(r: number, a: number, out: Point) {
    const x = r * cos(a), y = r * sin(a), c = cos(tilt.a), s = sin(tilt.a), u = (x * c + y * s) * tilt.k, v = -x * s + y * c;
    out.x = swimmer.x + u * c - v * s; out.y = swimmer.y + u * s + v * c;
    return (x * c + y * s) * sqrt(1 - tilt.k * tilt.k) * .4;
  }
  const lobes = coronaLobes(g), scallop = .012 + .05 * p.skirt;
  const rim = (a: number) => R * (1 + scallop * cos(lobes * (a - spin * .15)) + .012 * sin(3 * a + t));
  return {
    light: phase(p.gap * .4 + .6 * g.palette.light), span: 55 + 45 * p.size, motus: ['Spins and skates', 'Ruota e pattina'],
    company: { specks: 70, bacteria: 22, neighbours: 1, strength: .7 },
    centre(out) { place(R * .55, .6, out); },
    current(x, y, out) {
      const dx = x - swimmer.x, dy = y - swimmer.y, d = hypot(dx, dy) + .001, k = .34 * hand * exp(-(((d - R) / .35) ** 2));
      out.x = -dy / d * k; out.y = dx / d * k;
    },
    step(dt, _b, drop) {
      t += dt; swimmer.step(dt, drop);
      const want = (swimmer.mode === 'back' ? -.5 : swimmer.mode === 'graze' ? .25 : .75) * hand;
      rate += (want - rate) * (1 - exp(-dt * 1.4)); spin += rate * dt;
      tilt.a = t * .11 + 4 * at(2); tilt.k = 1 - .3 * ease(.5 + .5 * sin(t * .27 + 6 * at(3)));
      inside.step(dt, (u, v, _w, f) => { f.u = -.35 * v * rate; f.v = .35 * u * rate; });
    },
    draw(b) {
      b.cilia.ink.value.set(.2, 0, 0, 0);
      b.skins.add((u, v, out) => { place(rim(Math.atan2(v, u)) * hypot(u, v), Math.atan2(v, u), out); return .2; },
        { path: .95, rim: .1, edge: .03, ink: tinge, rough: .13, grain: 10, sx: R, seed: key % 89 }, 16, 144);
      // The striped margin.
      const stripes = 90;
      for (let i = 0; i < stripes; i++) {
        const a = TAU * i / stripes + spin;
        b.threads.start(.11, CLEAR);
        for (let j = 0; j <= 2; j++) { const z = place(rim(a) * lerp(.83, .965, j / 2), a, o); b.threads.to(o.x, o.y, z, .0055); }
        b.threads.stop();
      }
      for (const r of [.82, .62, .36]) {
        b.threads.start(.13, CLEAR);
        for (let j = 0; j <= 72; j++) { const z = place(R * r, TAU * j / 72, o); b.threads.to(o.x, o.y, z, .008); }
        b.threads.stop();
      }
      // Teeth: a curved blade outside, a cone in the ring, a straight thorn inside.
      for (let i = 0; i < teeth; i++) {
        const a = TAU * i / teeth + spin, step = TAU / teeth;
        b.threads.start(.5, CLEAR);
        for (let j = 0; j <= 7; j++) { const f = j / 7, z = place(R * lerp(.6, .795, sin(f * PI / 2)), a + hand * hook * step * f * f, o); b.threads.to(o.x, o.y, z, .024 * (1 - .75 * f)); }
        b.threads.stop();
        b.threads.start(.42, CLEAR);
        for (let j = 0; j <= 5; j++) { const f = j / 5, z = place(R * lerp(.59, .38, f), a - hand * .25 * step * f, o); b.threads.to(o.x, o.y, z, .015 * (1 - .8 * f)); }
        b.threads.stop();
        const z = place(R * .6, a, o);
        b.grains.put(o.x, o.y, z, R * 1.9 / teeth, .24, CLEAR, .2, .62, a + PI / 2);
      }
      for (let i = 0; i < 17; i++) {
        const a = -2.2 + 4.4 * i / 16 + .3 * spin, z = place(R * .72, a, o);
        b.nuclei.put(o.x, o.y, z - .1, R * .085, .12, CLEAR, 0, 1, a, .9);
      }
      for (let i = 0; i < inside.n; i++) {
        const u = inside.u[i], v = inside.v[i], z = place(hypot(u, v) * R * .9, Math.atan2(v, u), o);
        b.grains.put(o.x, o.y, z + inside.w[i] * .3, inside.r[i], i % 5 ? .14 : -.1, i % 7 ? CLEAR : tinge);
      }
      const f = pump.at(t), z = place(R * .2, 2.2, o);
      b.grains.put(o.x, o.y, z, R * .16 * f.size, -.26, CLEAR);
      b.grains.put(o.x, o.y, z, R * .16 * f.size, .08, CLEAR, 1);
      const beat = t * (5 + 2 * p.curve) * hand;
      for (let i = 0; i < hairs; i++) {
        const a = TAU * i / hairs, d = place(rim(a), a, o), x = o.x, y = o.y;
        place(rim(a) * 1.05, a, o);
        b.cilia.put(x, y, d, Math.atan2(o.y - y, o.x - x) + .5 * hand, reach * (.8 + .35 * at(i, 9)), beat - a * 9 * hand, .7, .9);
      }
    },
  };
}

/** After the coenobia of green algae: a plate of cells that opens like a flower and closes again. */
function rosette(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 580 + k);
  const outer = coronaLobes(g), horn = .35 + .8 * p.skirt, R = .6 + .12 * p.flare;
  const pigment: Ink = absorb(.7, .17, [128, 142, 78, 158, 112][floor(p.curve * 5)], .42), reach = .1 + .17 * p.reach;
  const cells: { r: number; a: number; s: number; n: number }[] = [];
  const s0 = R * PI / outer * 1.04, stride = 1.8 * s0 / R;
  for (let radius = 1, ring = outer, k = 0; radius > .12; radius -= stride, ring = floor(PI * radius * R / s0) - (p.gap > .6 ? 1 : 0), k++) {
    if (ring < 3) { cells.push({ r: 0, a: 0, s: min(s0 * 1.25, max(s0, radius * R)), n: cells.length }); break; }
    for (let i = 0; i < ring; i++) cells.push({ r: radius, a: TAU * (i + .5 * (k % 2)) / ring, s: min(s0 * 1.2, radius * R * PI / ring * 1.04), n: cells.length });
  }
  const swimmer = new Swimmer(key, { speed: .07, roll: .3, wander: .5, graze: .3, startle: 0 });
  let t = 0, turn = 0;
  return {
    light: phase(p.lean * .4 + .6 * g.palette.light), span: 60 + 60 * p.size, motus: ['Opens and closes', 'Si apre e si chiude'],
    company: { specks: 80, bacteria: 14, neighbours: 3, strength: .7 },
    centre(out) { out.x = swimmer.x + cos(turn) * R * .6; out.y = swimmer.y + sin(turn) * R * .6; },
    current(x, y, out) {
      const dx = x - swimmer.x, dy = y - swimmer.y, d = hypot(dx, dy) + .001, k = .14 * exp(-(((d - R * 1.25) / .4) ** 2));
      out.x = (-dy / d * .8 - dx / d * .5) * k; out.y = (dx / d * .8 - dy / d * .5) * k;
    },
    step(dt, _b, drop) { t += dt; swimmer.step(dt, drop); turn += .11 * dt * (p.rise > .5 ? 1 : -1); },
    draw(b) {
      b.cilia.ink.value.set(.2, 0, 0, 0);
      const beat = t * 5.2;
      for (const c of cells) {
        // A slow breath that starts at the centre and reaches the rim last.
        const open = ease(.5 + .75 * sin(t * .42 - c.r * 1.3)), a = c.a + turn + .06 * open * (1 - c.r), d = R * c.r * (1 + .22 * open);
        const x = swimmer.x + cos(a) * d, y = swimmer.y + sin(a) * d, z = .3 * (1 - open) * c.r * c.r - .08, edge = c.r > .99;
        const s = c.s * (1 + .03 * sin(t * .8 + c.n));
        b.skins.add((u, v, out) => {
          const q = Math.atan2(v, u), r = hypot(u, v);
          // Rim cells carry two horns, the others are pressed into polygons.
          const w = edge ? 1 + horn * .75 * (exp(-(((q - .5) / .24) ** 2)) + exp(-(((q + .5) / .24) ** 2))) - .16 * exp(-((q / .3) ** 2))
            : 1 + .06 * cos(5 * q + c.n) + .04 * cos(6 * q);
          const m = s * w * r; out.x = x + cos(a + q) * m; out.y = y + sin(a + q) * m;
          return s * .75;
        }, { path: 2, rim: .16, edge: .1, ink: pigment.map(i => i * 1.6) as unknown as Ink, rough: .18, grain: 26, sx: s, seed: c.n }, 7, 40);
        const f = t * .25 + c.n;
        b.nuclei.put(x + cos(a + 2.4) * s * .32, y + sin(a + 2.4) * s * .32, z, s * .28, .22, CLEAR, 0, 1, 0, .6);
        b.grains.put(x + cos(a - .7) * s * .26, y + sin(a - .7) * s * .26, z, s * .2, .2, CLEAR, .7);
        for (let k = 0; k < 6; k++) {
          const q = f * (k % 2 ? .6 : -.5) + k * 1.9, m = s * (.35 + .3 * at(c.n * 7 + k, 3));
          b.grains.put(x + cos(q) * m, y + sin(q) * m, z, s * (.05 + .06 * at(c.n * 7 + k, 4)), .1, CLEAR);
        }
        if (edge) for (let k = -1; k <= 1; k++) b.cilia.put(x + cos(a) * s * .86, y + sin(a) * s * .86, z, a + k * .35, reach * 1.35, beat - c.a * 5 + k, .65, 1);
        else if (c.r > 0) { const pore = s * .16 * clamp(open); b.grains.put(x + cos(a) * s, y + sin(a) * s, z, pore, -.1, CLEAR); }
      }
    },
  };
}
