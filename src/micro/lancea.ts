import type { Genome } from '../genome/genome';
import { lanceKind } from '../genome/microKinds';
import { unitAt } from '../genome/hash';
import { Cytoplasm, Pump, Swimmer, TAU, absorb, atan2, clamp, cos, ease, exp, floor, hypot, keyOf, lerp, max, min, outward, PI, sin, sqrt,
  wave, type Bench, type Drop, type Life, type Point } from './life';
import type { Illumination, Ink } from './optics';

/** Interference contrast: the empty field takes the colour of its retardation, at an even brightness. */
export function relief(unit: number, target = .24, strength = .05): Illumination {
  // From first order grey through straw and violet to second order blue and green.
  const bias = [.13, .19, .33, .5, .565, .64, .74, .84][floor(unit * 7.999)] + .02 * ((unit * 7.999) % 1);
  const s = (w: number) => sin(PI * bias / w) ** 2;
  const light = .25 * s(.62) + .65 * s(.54) + .1 * s(.455);
  return { technique: 'DIC', bias, relief: strength * (bias < .3 ? 1.7 : 1), gain: target / max(.09, light) };
}


// Stations of the body, close together at both ends, where the outline turns fastest.
const N = 64, U = Float64Array.from({ length: N + 1 }, (_, j) => sin(PI * (j / N - .5)));

/** Long free ciliates: a slipper, a hunter with an extensible neck, a contractile worm, an armoured barrel. */
export function lancea(g: Genome): Life {
  const kind = lanceKind(g), p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 500 + k);
  const swan = kind === 'swan', worm = kind === 'worm', barrel = kind === 'barrel', slipper = kind === 'slipper';
  const L = swan ? .52 + .14 * p.tall : worm ? 1.22 + .2 * p.tall : barrel ? .72 + .16 * p.tall : .95 + .18 * p.tall;
  const W = swan ? .2 + .09 * p.flare : worm ? .095 + .055 * p.flare : barrel ? .42 + .12 * p.flare : .28 + .13 * p.flare;
  const snout = barrel && p.gap > .45, waist = slipper ? .1 + .2 * p.gap : 0, blunt = p.curve;
  const green = p.skirt > .62 && !barrel, hue = g.palette.hue;
  const swimmer = new Swimmer(key, {
    speed: swan ? .07 : worm ? .16 : barrel ? .34 : .3, roll: worm ? .35 : barrel ? 1.5 : swan ? .12 : .75,
    wander: swan ? .3 : .5, graze: swan ? .55 : .35, startle: swan || worm ? .12 : .35,
  });
  const plastid = absorb(.72, .17, 135 + 20 * p.size, .55), stain = absorb(.75, .13, hue, .16);
  const meal: Ink[] = [absorb(.62, .15, 60 + 80 * p.lean, .8), absorb(.5, .12, 40, 1.1), absorb(.75, .08, 90, .4)];

  // The body along its axis: half width against u, from the tail (-1) to the mouth (+1).
  const girth = (u: number) => {
    const end = sqrt(max(0, 1 - u * u));
    if (slipper) return W * end ** (.8 + .3 * blunt) * (1 - .17 * u - .13 * u * u);
    if (worm) return W * min(1, (1 - Math.abs(u)) * 9) ** .55 * (1 - .22 * u);
    if (barrel) {
      // The hunter's front closes in a round shoulder, and the cone of its mouth rises out of it.
      if (snout && u > 0) return W * (((max(0, 1 - (u / .7) ** (2.3 + blunt)) ** .5 * (1 - .1 * u)) ** 2 + (.52 * (1 - u) ** .7 * ease((u - .2) / .4)) ** 2) ** .5);
      return W * (1 - Math.abs(u) ** (2.6 + 3 * blunt)) ** .5 * (1 - .1 * u);
    }
    const belly = end ** .9 * (1 - .1 * u);
    return u < .12 ? W * belly : lerp(W * belly, .021 + .026 * exp(-(((u - .95) / .05) ** 2)) * sqrt(max(0, 1 - u)) * 4, ease((u - .12) / .3)) * min(1, (1 - u) * 30) ** .5;
  };
  const sx = new Float32Array(N + 1), sy = new Float32Array(N + 1), sa = new Float32Array(N + 1), wide = new Float32Array(N + 1);
  let t = 0, neck = .5, squeeze = 0, contraction = 0;
  function spine() {
    let x = 0, y = 0;
    const stretch = worm ? 1 - .5 * squeeze : 1;
    for (let j = 0; j <= N; j++) {
      const u = U[j];
      const front = ease((u - .15) / .5);
      const a = slipper ? .16 * (p.lean - .5) + .13 * sin(2.4 * u - t * 1.1)
        : worm ? (.34 + .3 * p.lean) * sin(2.6 * u - t * .8 + 6 * p.curve) * (1 - squeeze) + .25 * wave(t * .5, p.gap * 9)
        : swan ? front * (1.15 * wave(t * .55 - u * 1.1, p.lean * 5) + .5 * sin(t * 1.4 - 3 * u) * front) + .1 * sin(u * 2 - t * .5)
        : .05 * sin(2 * u - t);
      const ds = (u - U[j ? j - 1 : 0]) * L * stretch * (swan && u > .12 ? 1 + 5.4 * neck : 1);
      if (j) { x += cos(a) * ds; y += sin(a) * ds; }
      sx[j] = x; sy[j] = y; sa[j] = a;
      wide[j] = girth(u) * (worm ? 1 + .55 * squeeze : swan && u > .3 ? 1.25 - .45 * neck : 1);
    }
    // The frame of the cell sits on its heavy part, so a probing neck does not swing the whole body.
    const k = swan ? floor(N * .37) : N / 2, ox = sx[k], oy = sy[k];
    for (let j = 0; j <= N; j++) { sx[j] -= ox; sy[j] -= oy; }
  }
  const o = { x: 0, y: 0 };
  /** (u, v) of the unit disc to the slide. Returns the half thickness. */
  function place(u: number, v: number, out: Point) {
    const f = (Math.asin(clamp(u, -1, 1)) / PI + .5) * N, j = min(N - 1, floor(f)), k = f - j;
    const a = lerp(sa[j], sa[j + 1], k), w = lerp(wide[j], wide[j + 1], k), end = sqrt(max(.0009, 1 - u * u));
    let q = v / end * w;
    // The mouth groove turns with the body: a notch on one flank, then on the other.
    if (slipper) q += waist * W * exp(-(((u - .22) / .3) ** 2)) * sin(swimmer.roll) * (1 - .3 * (v / end) * sin(swimmer.roll));
    swimmer.place(lerp(sx[j], sx[j + 1], k) - sin(a) * q, lerp(sy[j], sy[j + 1], k) + cos(a) * q, out);
    return min(W * 1.3, w / end) * .9;
  }
  const inside = new Cytoplasm(green ? 120 : 96, key, L, W, W, i =>
    green && i < 62 ? .024 + .012 * at(i) : worm ? .006 + .014 * at(i) ** 3 : .006 + .026 * at(i) ** 4);
  const beads = worm ? 7 + floor(9 * p.count) : 0;
  const nucleus = { u: barrel ? 0 : swan ? -.35 : -.02, v: .05, w: .1, r: W * (.36 + .16 * p.size) };
  if (!worm && !barrel) inside.fixed.push(nucleus);
  const pumps = worm ? [new Pump(13, at(1))] : slipper ? [new Pump(9, at(1)), new Pump(10.4, at(2))] : [new Pump(7.5, at(1))];
  const pumpAt = worm ? [-.88] : slipper ? [-.52, .5] : barrel ? [-.72] : [-.75];
  const arms = 6 + floor(4 * p.ribs);
  const foods = Array.from({ length: worm ? 7 : swan ? 3 : 8 }, (_, i) => ({ s: at(i, 9), kind: floor(at(i, 10) * 3), r: W * (.13 + .1 * at(i, 11)) }));
  const hairs = 170 + floor(110 * p.fringe), reach = (.075 + .1 * p.reach) * (worm ? .75 : 1);
  const turned = { v: 0, w: 0 };
  const spin = (v: number, w: number) => { const c = cos(swimmer.roll), s = sin(swimmer.roll); turned.v = v * c - w * s; turned.w = v * s + w * c; return turned; };
  spine();

  return {
    light: relief(p.rise * .55 + .45 * g.palette.light),
    reach: barrel ? L + .27 : worm ? 1.4 : undefined,
    span: (worm ? 210 : swan ? 130 : barrel ? 62 : 150) * (.8 + .4 * p.size),
    motus: swan ? ['Hunting neck', 'Collo in caccia'] : worm ? ['Glides, then contracts', 'Scivola, poi si contrae'] : ['Ciliary beat', 'Battito ciliare'],
    spread: .16,
    company: { specks: 80 + floor(60 * g.habitat.murk), bacteria: 18, neighbours: 2, strength: .55 },
    centre(out) { place(barrel || worm ? 0 : nucleus.u, 0, out); },
    current(x, y, out) {
      // Cilia throw the water back along the body.
      const dx = x - swimmer.x, dy = y - swimmer.y, d = hypot(dx, dy) + .001, k = .22 * swimmer.sense * exp(-(((d - .55) / .4) ** 2));
      out.x = -cos(swimmer.heading) * k; out.y = -sin(swimmer.heading) * k;
    },
    step(dt: number, _b: Bench, drop: Drop) {
      t += dt;
      swimmer.step(dt, drop);
      if (swan) {
        // The neck shoots out in a second or two, sweeps, and is drawn in.
        const c = (t / 11 + at(3)) % 1, want = c < .62 ? ease(c / .2) * (.72 + .28 * sin(t * .9)) : .06;
        neck += (want - neck) * (1 - exp(-dt * (want > neck ? 1.1 : 3.4)));
      }
      if (worm) {
        const c = (t + 15 * at(4)) % 17;
        contraction += ((c > 11.6 && c < 12.5 ? 1 : 0) - contraction) * (1 - exp(-dt * (c < 12.5 ? 16 : .9)));
        squeeze = contraction;
      }
      spine();
      inside.step(dt, (u, v, w, f) => {
        const r = max(0, 1 - u * u - v * v - w * w), k = .3 + .25 * p.gap;
        f.u = k * v * (.35 + r); f.v = -k * u * (.35 + r) * .8; f.w = .06 * sin(5 * u + t * .3);
      });
      for (const f of foods) {
        f.s += dt * .021;
        if (f.s > 1) { f.s -= 1; f.kind = floor(at(floor(t * 10), 12) * 3); }
      }
    },
    draw(b: Bench) {
      const { grains, nuclei, skins, cilia, threads } = b;
      cilia.ink.value.set(.085, 0, 0, 0);
      skins.add(place, {
        path: .9, rim: .1, edge: swan ? .1 : .055, ink: stain, rough: .07, grain: 9, sx: L, sy: W, roll: swimmer.roll,
        flowX: .5 * sin(t * .23) + t * .1, seed: key % 97,
      }, 16, 132);
      if (barrel) {
        // Plates of the armour: bands of windows that turn with the barrel.
        const bands = 4 + floor(3 * p.ribs), meridians = 9 + floor(8 * p.count);
        for (let j = 0; j < bands; j++) for (let i = 0; i < meridians; i++) {
          const u = lerp(-.78, snout ? .42 : .8, (j + .5) / bands), a = TAU * (i + .5 * (j % 2)) / meridians + swimmer.roll;
          const v = sin(a) * .93, w = cos(a);
          place(u, v * sqrt(1 - u * u), o);
          grains.put(o.x, o.y, w * W, W * .13, .085, stain, .75, max(.18, Math.abs(w)), swimmer.heading + PI / 2);
        }
      }
      // Nucleus with its chromatin, and the small one beside it.
      if (worm) {
        let px = 0, py = 0;
        for (let i = 0; i < beads; i++) {
          const u = -.62 + 1.2 * i / (beads - 1), s = spin(.35 * sin(i * 1.1), .35 * cos(i * 1.1));
          place(u, s.v * sqrt(1 - u * u), o);
          nuclei.put(o.x, o.y, s.w * W, W * .34, .2, absorb(.7, .1, hue + 190, .25), 0, .72, atan2(o.y - py, o.x - px), 1.1);
          if (i) { threads.start(.045, [0, 0, 0]); threads.to(px, py, 0, .008); threads.to(o.x, o.y, 0, .008); threads.stop(); }
          px = o.x; py = o.y;
        }
      } else if (barrel) {
        // A horseshoe.
        for (let i = 0; i < 13; i++) {
          const a = -2 + 4 * i / 12, s = spin(.52 * sin(a), .1);
          place(.05 + .42 * cos(a), s.v, o);
          nuclei.put(o.x, o.y, s.w * W, W * .19, .1, absorb(.7, .1, hue + 190, .12), 0, .9, a, 1);
        }
      } else {
        const s = spin(nucleus.v, nucleus.w);
        place(nucleus.u, s.v, o);
        const a = swimmer.heading + .4 * sin(t * .2), r = nucleus.r;
        nuclei.put(o.x, o.y, s.w * W, r * 1.25, .3, absorb(.7, .1, hue + 190, .3), 0, .72, a, 1.2);
        nuclei.put(o.x, o.y, s.w * W, r * 1.25, .05, [0, 0, 0], 1, .72, a);
        nuclei.put(o.x + r * .25 * cos(a + 1), o.y + r * .25 * sin(a + 1), s.w * W, r * .3, .16, [0, 0, 0], 0, 1, 0, .3);
        nuclei.put(o.x + r * cos(a - 1.1), o.y + r * sin(a - 1.1), s.w * W + .02, r * .24, .16, [0, 0, 0], 0, .8, a);
      }
      for (let i = 0; i < inside.n; i++) {
        const u = inside.u[i], s = spin(inside.v[i], inside.w[i]), r = inside.r[i];
        place(u, s.v, o);
        const alga = green && i < 62;
        if (alga) {
          grains.put(o.x, o.y, s.w * W, r, .13, plastid, 0, .9, i);
          grains.put(o.x + r * .3 * cos(i + t * .1), o.y + r * .3 * sin(i + t * .1), s.w * W, r * .33, .08, [0, 0, 0]);
        } else grains.put(o.x, o.y, s.w * W, r, i % 6 === 0 ? -.07 : .05 + r * 2.4, [0, 0, 0], 0, i % 5 ? 1 : .5, i + t * .3 * sin(i));
      }
      // Meals: closed at the mouth, carried round, digested, let go at the far end.
      for (const f of foods) {
        const a = -1.1 + TAU * .96 * f.s, u = (swan ? -.35 : .05) + (swan ? .32 : .6) * cos(a), s = spin(.52 * sin(a), .25 * sin(2 * a));
        place(u, s.v, o);
        const born = ease(f.s / .05), gone = 1 - ease((f.s - .95) / .05);
        const r = f.r * born * gone * (1 - .32 * ease((f.s - .06) / .16) + .3 * ease((f.s - .4) / .3)), dark = f.s < .4 ? 1 : 1 - .6 * ease((f.s - .4) / .4);
        grains.put(o.x, o.y, s.w * W, r, -.06, [0, 0, 0], .75);
        nuclei.put(o.x, o.y, s.w * W, r * .8, .1, meal[f.kind], 0, .92, f.s * 9, 1.4, dark);
        for (let i = 0; i < 4; i++) grains.put(o.x + r * .42 * cos(i * 1.7 + f.r * 99), o.y + r * .42 * sin(i * 1.7 + f.r * 99), s.w * W, r * .24, .06, meal[(f.kind + i) % 3], 0, .6, i, 0, dark);
      }
      pumps.forEach((pump, i) => {
        const { size, canal } = pump.at(t), u = pumpAt[i], s = spin(-.42, .55);
        place(u, worm ? 0 : s.v * sqrt(1 - u * u), o);
        const R = W * (worm ? .62 : .27), z = worm ? 0 : s.w * W;
        grains.put(o.x, o.y, z, R * size, -.24, [0, 0, 0], 0);
        grains.put(o.x, o.y, z, R * size, .035, [0, 0, 0], 1);
        if (slipper) for (let k = 0; k < arms; k++) {
          const a = TAU * k / arms + i, c = cos(a), d = sin(a), q = .3 + .7 * canal;
          threads.start(-.05, [0, 0, 0]);
          for (let j = 0; j <= 6; j++) { const f = j / 6, l = R * (size * .9 + f * 1.25); threads.to(o.x + c * l - d * .02 * f * f, o.y + d * l + c * .02 * f * f, z, .012 * q * (1 - f) + .002); }
          threads.stop();
        }
        if (worm) {
          threads.start(-.04, [0, 0, 0]);
          for (let j = 0; j <= 20; j++) { const q = -.85 + 1.5 * j / 20; place(q, .42 * sqrt(1 - q * q), o); threads.to(o.x, o.y, 0, .006 + .008 * canal * (1 - j / 20)); }
          threads.stop();
        }
      });
      // Gullet with a beating membrane.
      if (slipper) {
        const s = spin(.8, .5).v;
        threads.start(-.07, [0, 0, 0]);
        for (let j = 0; j <= 14; j++) { const f = j / 14; place(.42 - .5 * f, s * (1 - .75 * f * f), o); threads.to(o.x, o.y, spin(.8, .5).w * W, .016 * (1 - f) + .005); }
        threads.stop();
      }
      if (snout) for (let k = -4; k <= 4; k++) {
        threads.start(.04, [0, 0, 0]);
        for (let j = 0; j <= 6; j++) { const u = .97 - .38 * j / 6; place(u, k / 5 * sqrt(1 - u * u), o); threads.to(o.x, o.y, 0, .004); }
        threads.stop();
      }
      // Coat of cilia. The beat runs along the body and turns round when the cell backs off.
      const beat = t * (4.6 + 2 * p.curve) * swimmer.effort, edge = (a: number, out: Point) => { place(cos(a), sin(a), out); };
      if (barrel) {
        const belts = snout ? [.42, -.25] : [.75, .3, -.15, -.6];
        for (const u of belts) for (let i = 0; i < 46; i++) {
          const a = TAU * i / 46 + swimmer.roll, v = sin(a), z = cos(a);
          place(u, v * sqrt(1 - u * u), o);
          cilia.put(o.x, o.y, z * W, swimmer.heading + PI + v * 1.35 * swimmer.sense, reach * 1.3 * (.45 + .55 * Math.abs(v)), beat * 1.5 - i * .55, .8, .45 + .55 * Math.abs(v));
        }
      } else for (let i = 0; i < hairs; i++) {
        const a = TAU * (i + .5 * at(i, 20)) / hairs, u = cos(a);
        if (swan && u > .3 && u < .93 && i % 3) continue;
        const n = outward(edge, a, o), head = swan && u > .93;
        const lean = -.42 * swimmer.sense * Math.sign(sin(a));
        cilia.put(o.x, o.y, 0, n + (head ? 0 : -lean), reach * (head ? .8 : 1) * (.75 + .4 * at(i, 21)), beat * (head ? 2 : 1) + u * 14 * Math.sign(L) + (sin(a) > 0 ? 0 : 1.4), .72, .9);
      }
      // Those on the near face are seen end on.
      if (!barrel && !swan) for (let i = 0; i < 90; i++) {
        const u = 1.8 * at(i, 30) - .9, a = TAU * at(i, 31) + swimmer.roll, z = cos(a);
        if (z < .1) continue;
        place(u, sin(a) * sqrt(1 - u * u), o);
        cilia.put(o.x, o.y, z * W, swimmer.heading + PI + sin(a), reach * .55, beat + u * 14, .6, .4);
      }
      // A tuft at the tail.
      if (slipper) { edge(PI, o); for (let i = -3; i <= 3; i++) cilia.put(o.x, o.y, 0, swimmer.heading + PI + i * .12, reach * 1.7, beat * .3 + i, .16, .9); }
    },
  };
}
