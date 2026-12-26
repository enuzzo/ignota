import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { globeCells, globeDaughters, pondKind } from '../genome/microKinds';
import { Swimmer, TAU, atan2, clamp, cos, ease, hypot, ink, keyOf, lerp, max, sin, sqrt, type Bench, type Life } from './life';
import { dark, dim } from './lobata';

type P3 = [number, number, number];
const spiral = (n: number): P3[] => Array.from({ length: n }, (_, i) => { const z = 1 - 2 * (i + .5) / n, k = sqrt(1 - z * z), a = i * 2.399963; return [k * cos(a), k * sin(a), z]; });
/** Turns a point by the spin of the colony about its own axis, then by the tilt of that axis towards the lens. */
function turn(p: P3, spin: number, tilt: number, out: P3) {
  const c = cos(spin), s = sin(spin), y = p[1] * c - p[2] * s, z = p[1] * s + p[2] * c, k = cos(tilt), q = sin(tilt);
  out[0] = p[0] * k - z * q; out[1] = y; out[2] = p[0] * q + z * k;
}

export function globatoria(g: Genome): Life { return pondKind(g, 'globe') === 'world' ? world(g) : colony(g); }

/** After Volvox: hundreds of cells in one skin, each rowing with two whips, the next generation rolling inside. */
function world(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1240 + k), n = globeCells(g), points = spiral(n), R = .72 + .2 * p.size, long = 1.12 - .36 * p.tall;
  const light = dark(g, at(1)), leaf = ink(.72, .19, 118 + 34 * p.lean), pale = ink(.9, .08, 130), eye = ink(.65, .22, 32), jelly = ink(.75, .07, 190), ripe = p.rise > .72;
  const swimmer = new Swimmer(key, { speed: .13, roll: .3, wander: .35, graze: .12, startle: 0 }), net = p.fringe > .4, q: P3 = [0, 0, 0], v: P3 = [0, 0, 0];
  let t = 0, spin = 0;
  // Threads of cytoplasm tie every cell to its nearest neighbours.
  const near = net ? points.map((a, i) => points.map((b, j) => ({ j, d: hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) })).filter(x => x.j > i).sort((x, y) => x.d - y.d).slice(0, 3).filter(x => x.d < 4.6 / sqrt(n)).map(x => x.j)) : [];
  const kids = Array.from({ length: globeDaughters(g) }, (_, i) => { const m = globeDaughters(g), a = TAU * i / m + 1.5 * at(i, 2), d = .5 + .12 * at(i, 3); return { p: [(-.25 + .5 * (at(i, 4) - .3)) * long, d * cos(a), d * sin(a)] as P3, r: (.13 + .1 * at(i, 5)) * lerp(1.1, .75, m / 8), spin: 3 * at(i, 6), dots: spiral(80 + ((i * 23) % 50)) }; });
  const beat = (x: number) => t * 7 - x * 7;
  return {
    light, reach: R + .2, span: 330 + 190 * p.size, motus: ['Rolls through the water', 'Rotola nell’acqua'], spread: .085,
    company: { specks: 90, bacteria: 6, neighbours: 0, ink: dim(pale, .5), strength: .25 }, centre(out) { out.x = swimmer.x; out.y = swimmer.y; },
    current(x, y, out) { const dx = x - swimmer.x, dy = y - swimmer.y, d = hypot(dx, dy) + .001, k = .2 * Math.exp(-(((d - R) / .3) ** 2)); out.x = -cos(swimmer.heading) * k; out.y = -sin(swimmer.heading) * k; },
    step(dt, _b, drop) { t += dt; swimmer.step(dt, drop); spin += dt * (.24 + .16 * p.curve); },
    draw(b) {
      const { x, y } = swimmer, ch = cos(swimmer.heading), sh = sin(swimmer.heading), tilt = .5 * sin(t * .11 + key % 6) + .25;
      b.cilia.ink.value.set(.02, pale[0] * .5, pale[1] * .5, pale[2] * .5);
      b.skins.add((u, w, out) => { const k = R * 1.02 * sqrt((long * cos(tilt)) ** 2 + sin(tilt) ** 2); out.x = x + u * k * ch - w * R * 1.02 * sh; out.y = y + u * k * sh + w * R * 1.02 * ch; return R; }, { path: .012, rim: .1, edge: .035, ink: dim(jelly, .045), rimInk: dim(jelly, .3), rough: .1, sx: R }, 10, 96);
      const px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n);
      points.forEach((c, i) => {
        turn([c[0] * long, c[1], c[2]], spin, tilt, q); const X = x + (q[0] * ch - q[1] * sh) * R, Y = y + (q[0] * sh + q[1] * ch) * R, z = q[2] * R; px[i] = X; py[i] = Y; pz[i] = z;
        const front = .5 + .5 * (1 - c[0]) / 2, r = (.62 / sqrt(n)) * (.55 + .3 * front) * R, side = max(.35, Math.abs(q[2])), a = atan2(Y - y, X - x), lit = z > 0 ? 1 : .55;
        b.grains.put(X, Y, z, r * 1.15, .03, dim(leaf, .85 * lit), 0, side, a + TAU / 4); b.grains.put(X + cos(a) * r * .3, Y + sin(a) * r * .3, z, r * .4, .03, dim(pale, .35 * lit));
        if (c[0] > .1 && i % 2) b.grains.put(X + cos(a + 1) * r * .7, Y + sin(a + 1) * r * .7, z, r * .26, 0, dim(eye, 1.4 * lit * c[0]));
        // Whips show against the dark only near the outline.
        if (Math.abs(q[2]) < .5) for (const s of [-.35, .35]) b.cilia.put(X, Y, z, a + s, .075 + .055 * p.reach, beat(c[0]) + s, .75, 1 - Math.abs(q[2]) * 1.6);
      });
      if (net) near.forEach((list, i) => { if (pz[i] < .15) return; for (const j of list) { b.threads.start(0, dim(leaf, .32)); b.threads.to(px[i], py[i], pz[i], .0035); b.threads.to(px[j], py[j], pz[j], .0035); b.threads.stop(); } });
      for (const k of kids) {
        turn(k.p, spin, tilt, q); const X = x + (q[0] * ch - q[1] * sh) * R, Y = y + (q[0] * sh + q[1] * ch) * R, z = q[2] * R, own = -t * .5 + k.spin * 3, c = ripe ? ink(.72, .19, 55) : leaf;
        b.grains.put(X, Y, z, k.r * 1.04, .02, dim(jelly, .22), 1); b.nuclei.put(X, Y, z, k.r, .02, dim(c, .3), 0, 1, own, .5);
        for (const d of k.dots) { turn(d, own, 1 + k.spin, v); if (v[2] < -.3) continue; b.grains.put(X + v[0] * k.r * .94, Y + v[1] * k.r * .94, z + v[2] * k.r, k.r * .115, .01, dim(c, .55 + .35 * v[2]), 0, max(.4, Math.abs(v[2])), atan2(v[1], v[0]) + TAU / 4); }
        if (ripe) for (let i = 0; i < 26; i++) { const a = TAU * i / 26 + own; b.threads.start(0, dim(c, .6)); b.threads.to(X + cos(a) * k.r, Y + sin(a) * k.r, z, .009); b.threads.to(X + cos(a) * k.r * 1.22, Y + sin(a) * k.r * 1.22, z, .001); b.threads.stop(); }
      }
    },
  };
}

/** Sixteen or thirty-two cells in jelly, as a ball or a tablet. When they are ripe every cell becomes a colony. */
function colony(g: Genome): Life {
  const p = g.plan, plate = pondKind(g, 'globe') === 'plate', key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1270 + k), n = globeCells(g), hue = g.palette.hue;
  const light = dark(g, at(1)), leaf = ink(.7, .19, 122 + 40 * p.lean), pale = ink(.92, .06, 120), eye = ink(.65, .23, 30), jelly = ink(.8, .06, hue), star = ink(.82, .13, 95);
  const home: P3[] = plate
    ? Array.from({ length: 16 }, (_, i) => { const inner = i < 4, a = inner ? TAU * (i + .5) / 4 : TAU * ((i - 4) + .5) / 12, r = inner ? .33 : .86 + .05 * cos(4 * a); return [0, r * cos(a), r * sin(a)]; })
    : spiral(n).map(([a, b, c], i) => { const k = .78 + .05 * at(i, 2); return [a * k, b * k, c * k]; });
  const R = plate ? .72 + .13 * p.size : .62 + .14 * p.size, r0 = R * (plate ? .235 : n > 16 ? .22 : .275) * (.9 + .2 * p.flare), long = .28 + .3 * p.reach, pear = p.curve > .5;
  const swimmer = new Swimmer(key, { speed: plate ? .12 : .17, roll: .6, wander: .6, graze: .15, startle: .1 }), period = 64, q: P3 = [0, 0, 0], v: P3 = [0, 0, 0];
  const minor = home.map(([a, b, c]) => [a, b, c] as P3);
  let t = 0, spin = 0;
  function mother(b: Bench, x: number, y: number, z0: number, size: number, heading: number, turning: number, tilt: number, split: number, light: number, whips: number) {
    const ch = cos(heading), sh = sin(heading);
    home.forEach((c, i) => {
      turn(c, turning, tilt, q); const X = x + (q[0] * ch - q[1] * sh) * R * size, Y = y + (q[0] * sh + q[1] * ch) * R * size, z = z0 + q[2] * R * size, a = plate ? heading + sin(tilt) * 1.2 : atan2(Y - y, X - x), r = r0 * size, k = light * (.7 + .3 * q[2]);
      const side = plate ? 1 : max(.72, 1 - .25 * (1 - Math.abs(q[2])));
      if (split < 1) {
        const s = k * (1 - split);
        b.nuclei.put(X, Y, z, r, .05, dim(leaf, .72 * s), 0, side, a + TAU / 4, .5); b.grains.put(X, Y, z, r, .02, dim(pale, .2 * s), 1, side, a + TAU / 4);
        if (pear) b.grains.put(X + cos(a) * r * .55, Y + sin(a) * r * .55, z, r * .6, .02, dim(leaf, .4 * s));
        b.grains.put(X - cos(a) * r * .35, Y - sin(a) * r * .35, z, r * .3, .05, dim(star, .85 * s), .5); b.grains.put(X + cos(a) * r * .4, Y + sin(a) * r * .4, z, r * .28, -.02, dim(leaf, -.45 * s));
        b.grains.put(X + cos(a + .9) * r * .78, Y + sin(a + .9) * r * .78, z, r * .13, 0, dim(eye, 1.7 * s));
        for (let j = 0; j < 7; j++) b.grains.put(X + cos(j * 2.4 + i) * r * .6 * at(j, 3), Y + sin(j * 2.4 + i) * r * .6, z, r * .1, .02, dim(star, .4 * s));
      }
      if (split > 0) minor.forEach((m, j) => {
        // Division after division, the pieces keep the arrangement of the mother.
        const step = clamp(split * 4 - (j < 2 ? 0 : j < 4 ? 1 : j < 8 ? 2 : 3)); if (step <= 0 && j) return;
        turn(m, turning + i, i, v); const d = r * .74 * ease(split * 1.2), w = r * lerp(.8, plate || n < 20 ? .3 : .24, ease(split));
        b.grains.put(X + v[0] * d, Y + v[1] * d, z + v[2] * d, w, .03, dim(leaf, .8 * k * max(split, j ? step : 1) * (.7 + .3 * v[2])), .1);
      });
      if (whips > .05 && (plate || q[0] > -.7 || i % 2)) for (const s of [-1, 1]) {
        // Breast stroke: both whips pull together, then slip forward close to the cell.
        const f = t * 9 + i * .7, pull = sin(f), l = long * size * R * 1.4; b.threads.start(0, dim(pale, .42 * k * whips)); let X1 = X + cos(a) * r * .95, Y1 = Y + sin(a) * r * .95, h = a + s * (.35 + .55 * pull);
        for (let j = 0; j <= 9; j++) { b.threads.to(X1, Y1, z, .006 * (1 - .6 * j / 9)); h += s * (.16 - .3 * cos(f - j * .35)) ; X1 += cos(h) * l / 9; Y1 += sin(h) * l / 9; } b.threads.stop();
      }
    });
  }
  return {
    light, reach: R + .27, span: (plate ? 42 : 62) * (.8 + .4 * p.size), motus: plate ? ['Tumbles like a leaf', 'Volteggia come una foglia'] : ['Rolls, then every cell becomes a colony', 'Rotola, poi ogni cellula diventa colonia'], spread: .15,
    company: { specks: 90, bacteria: 12, neighbours: 1, ink: dim(pale, .5), strength: .3 }, centre(out) { out.x = swimmer.x; out.y = swimmer.y; },
    step(dt, _b, drop) { t += dt; swimmer.step(dt, drop); spin += dt * (.5 + .3 * p.rise); },
    draw(b) {
      const { x, y, heading } = swimmer, f = (t / period + .72 * at(4)) % 1, split = ease((f - .5) / .22), free = ease((f - .76) / .24), grown = lerp(.3, 1, ease(f / .42)), tilt = plate ? 1.05 * sin(t * .23 + 2) : .4 * sin(t * .17);
      const born = ease(f / .04);
      if (free <= 0) {
        b.skins.add((u, w, out) => { const e = 1 + .012 * sin(3 * atan2(w, u) + t), k = plate ? lerp(1, .55, .5 - .5 * cos(2 * tilt)) : 1, X = u * R * grown * 1.14 * e * k, Y = w * R * grown * 1.14 * e; out.x = x + X * cos(heading) - Y * sin(heading); out.y = y + X * sin(heading) + Y * cos(heading); return .3; }, { path: .02, rim: .11, edge: .06, ink: dim(jelly, .035 * born), rimInk: dim(jelly, .28 * (1 - ease((f - .68) / .08)) * born), rough: .15, sx: R }, 8, 80);
        mother(b, x, y, 0, grown, heading, spin, plate ? tilt : tilt, split, 1, 1 - ease(split * 3));
      } else {
        // The jelly gives way. One daughter stays in the field and becomes the next mother.
        const ch = cos(heading), sh = sin(heading);
        home.forEach((c, i) => {
          turn(c, spin, tilt, q); const stay = i === 0, far = stay ? 1 - free : 1 + free * (2.2 + 1.4 * at(i, 5)), X = x + (q[0] * ch - q[1] * sh) * R * far, Y = y + (q[0] * sh + q[1] * ch) * R * far, size = lerp(r0 * .74 / R, .3, stay ? free : free * .3), k = stay ? 1 : 1 - ease((free - .7) / .3);
          home.forEach((m, j) => { turn(m, spin + (stay ? lerp(i, 0, free) : i), stay ? lerp(i, tilt, free) : i + t * .2, v); const mx = stay ? v[0] * ch - v[1] * sh : v[0], my = stay ? v[0] * sh + v[1] * ch : v[1]; b.grains.put(X + mx * R * size, Y + my * R * size, q[2] * R * far + v[2] * R * size, stay ? lerp(r0 * .3, r0 * .3, free) : r0 * (n > 20 ? .24 : .3), .03, dim(leaf, .8 * k * (.7 + .3 * v[2])), .1); if (free > .25 && j % 3 === 0) { const a = atan2(my, mx); b.cilia.put(X + mx * R * size * 1.3, Y + my * R * size * 1.3, 0, a, long * .3, t * 9 + j, .7, k); } });
        });
        b.cilia.ink.value.set(0, pale[0] * .5, pale[1] * .5, pale[2] * .5);
      }
    },
  };
}
