import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { chainCells, chainKind, helixForm, helixKind, helixTuft, rodKind, rodWhips, sporeCells } from '../genome/microKinds';
import { Swimmer, TAU, atan2, clamp, cos, ease, exp, floor, hypot, ink, keyOf, lerp, max, min, PI, ramp, sin, sqrt, walk, wave, type Bench, type Life, type Point } from './life';
import { dark, dim } from './lobata';
import type { Ink } from './optics';

const o = { x: 0, y: 0 };
interface Dyes { wall: Ink; dna: Ink; body: Ink; whip: Ink; spore: Ink }
/** The pairs of stains used on living bacteria: membrane, nucleoid, and a label on the flagella. */
function dyes(g: Genome): Dyes {
  const p = g.plan, set = ([[25, 250, 145], [145, 255, 55], [195, 330, 90], [325, 215, 130], [60, 262, 320]] as const)[floor(p.lean * 4.999)];
  const shift = (g.palette.hue % 30) - 15;
  return {
    wall: ink(.68, .24, set[0] + shift), dna: ink(.6, .19, set[1] + shift), whip: ink(.8, .2, set[2] + shift),
    body: dim(ink(.6, .18, set[0] + shift), .5), spore: ink(.85, .17, set[2] + shift),
  };
}

/** A capsule with a bent axis. `pinch` closes the septum in the middle. */
function capsule(b: Bench, x: number, y: number, z: number, a: number, half: number, r: number, bend: number, pinch: number, d: Dyes, light: number, seed: number, t: number) {
  const c = cos(a), s = sin(a), long = half + r;
  const axis = (q: number) => bend * (q * q / (long * long) - .33) * long;
  // Out of focus the wall widens and fades, as in a widefield picture.
  const blur = Math.abs(z) * .22, fade = light / (1 + blur * 14);
  b.skins.add((u, v, out) => {
    const e = atan2(v, u), k = hypot(u, v), ce = cos(e), se = sin(e);
    // A stadium: straight flanks, round poles.
    const px = long * Math.sign(ce) * Math.abs(ce) ** (r / long * .9 + .1), reach = max(0, Math.abs(px) - half) / r;
    const wide = (r + blur * .6) * sqrt(max(0, 1 - min(1, reach) ** 2)) * (1 - pinch * exp(-((px / (r * .5)) ** 2)));
    const lx = px * k, ly = Math.sign(se) * wide * k * min(1, Math.abs(se) * 40) + axis(lx);
    out.x = x + c * lx - s * ly; out.y = y + s * lx + c * ly;
    return r * sqrt(max(0, 1 - v * v));
  }, { path: .2, rim: .05, edge: min(.85, .2 + blur * 4), ink: dim(d.body, .16 / r * fade), rimInk: dim(d.wall, .85 * fade / (1 + blur * 6)), rough: .5, grain: 30, sx: long, sy: r, seed, flowX: t * .15 }, 9, 72);
  const at = (q: number, w: number) => { const ly = w + axis(q); o.x = x + c * q - s * ly; o.y = y + s * q + c * ly; };
  return { at, fade };
}

/** Rods in fluorescence. */
export function bacilli(g: Genome): Life {
  const kind = rodKind(g);
  return kind === 'runner' ? runner(g) : kind === 'colony' ? colony(g) : spores(g);
}

/** Runs and tumbles. Whips wind into one bundle for a run and fly apart when a motor reverses. It grows and divides. */
function runner(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 720 + k), d = dyes(g), random = walk(key ^ 0x9e1);
  const r = .13 + .07 * p.flare, grown = .3 + .22 * p.tall, whips = rodWhips(g), long = .75 + .5 * p.reach;
  const bend = (p.curve - .5) * .3, cycle = 46;
  const swimmer = new Swimmer(key, { speed: 0, roll: 0, wander: 0, graze: 0, startle: 0, hold: .9 });
  let t = 0, spin = 0, apart = 0, until = 2.4, tumble = false, v = .3, twist = 0;
  let age = at(1) * .5;
  const sister = { x: 9, y: 9, a: 0, on: 0 };
  return {
    light: { technique: 'FL', gain: 1.25 }, span: 3.4 + 1.6 * p.size, motus: ['Runs and tumbles', 'Corre e capitombola'],
    company: { specks: 0, bacteria: 0, neighbours: 0 }, spread: .16,
    centre(out) { out.x = swimmer.x; out.y = swimmer.y; },
    step(dt, _b, drop) {
      t += dt; age += dt / cycle; swimmer.step(dt, drop);
      if (t > until) { tumble = !tumble; until = t + (tumble ? .5 + .6 * random() : 2 + 3.4 * random()); twist = (random() < .5 ? -1 : 1) * (1.4 + 1.6 * random()); }
      apart += ((tumble ? 1 : 0) - apart) * (1 - exp(-dt * (tumble ? 7 : 3)));
      v += ((tumble ? .02 : .34) - v) * (1 - exp(-dt * 5)); spin += dt * lerp(15, 5, apart);
      swimmer.heading += (apart * twist + .12 * sin(t * .7)) * dt;
      swimmer.x += cos(swimmer.heading) * v * dt; swimmer.y += sin(swimmer.heading) * v * dt;
      if (age >= 1) {
        age = 0; sister.on = 1; sister.a = swimmer.heading + PI + .3;
        const q = grown + r; sister.x = swimmer.x - cos(swimmer.heading) * q; sister.y = swimmer.y - sin(swimmer.heading) * q;
        swimmer.x += cos(swimmer.heading) * q; swimmer.y += sin(swimmer.heading) * q;
      }
      if (sister.on) { sister.a += .25 * sin(t * .8) * dt; sister.x += cos(sister.a) * .3 * dt; sister.y += sin(sister.a) * .3 * dt; if (hypot(sister.x, sister.y) > 4) sister.on = 0; }
    },
    draw(b) {
      const cell = (x: number, y: number, z: number, a: number, half: number, pinch: number, loose: number, light: number, id: number, size = 1) => {
        const rr = r * size, phase = spin * (.8 + .4 * at(id, 3)) + id * 2, roll = sin(phase * .16) * .5;
        const body = capsule(b, x, y, z, a + .035 * sin(phase * .5), half, rr, bend, pinch, d, light, id, t);
        // The nucleoid splits early, long before the wall closes.
        const split = clamp((half / size / grown - 1.15) / .5), lobes = 7;
        for (const side of [-1, 1]) for (let i = 0; i < lobes; i++) {
          const f = (i / (lobes - 1) - .5) * 2, q = side * half * (.5 * split + .06) + f * half * lerp(.62, .34, split), w = rr * .28 * sin(f * 4 + t * .5 + side + roll);
          body.at(q, w); b.nuclei.put(o.x, o.y, z, rr * (.5 - .12 * f * f), .1, dim(d.dna, .42 * body.fade), 0, .8, a + .6 * sin(i * 2 + t * .3), .7);
        }
        // Clusters at the poles, and spots that orbit under the wall.
        for (let i = 0; i < 9; i++) { const e = phase * .3 + i * 2.4, q = half * (at(i, 5) * 2 - 1); body.at(q, rr * .85 * cos(e)); b.grains.put(o.x, o.y, z, rr * .1, .02, dim(d.wall, .8 * body.fade * (sin(e) > 0 ? 1 : .35))); }
        for (let i = 0; i < whips; i++) {
          const base = -half * (i / whips * 1.7 - .55), side = i % 2 ? 1 : -1;
          body.at(base, side * rr * .8 * cos(phase * .2 + i));
          const x0 = o.x, y0 = o.y, dim0 = body.fade / (1 + Math.abs(z) * 2);
          b.threads.start(0, dim(d.whip, .8 * dim0));
          let px = x0, py = y0; const wild = a + PI + side * (.5 + 1.1 * at(i, 6)) * loose + .25 * sin(t * 1.3 + i) * loose, n = 42, l = long * size * (.85 + .3 * at(i, 7));
          for (let j = 0; j <= n; j++) {
            const f = j / n, near = ease(f * 3.5), h = a + PI + (wild - a - PI) * near;
            const wv = .062 * size * near * (1 + .5 * loose), ph = f * l * 21 - phase + loose * i * 1.4 + i * .12;
            // Bundled, the whips share one axis behind the cell.
            const gather = (1 - loose) * ease(f * 2.2), tx = x - cos(a) * (half + rr) - cos(a) * l * f, ty = y - sin(a) * (half + rr) - sin(a) * l * f;
            const qx = lerp(px, tx, gather), qy = lerp(py, ty, gather), s = sin(ph) * wv;
            b.threads.to(qx - sin(h) * s, qy + cos(h) * s, z + cos(ph) * wv, .0065 * size);
            px += cos(h) * l / n; py += sin(h) * l / n;
          }
          b.threads.stop();
        }
      };
      const half = grown * (1 + age), pinch = ease((age - .72) / .27) * .97;
      for (let i = 0; i < 5; i++) {
        // Others pass at their own depth, mostly out of focus.
        const s = t * (.12 + .1 * at(i, 11)), a = TAU * at(i, 12) + .6 * sin(t * .17 + i), span = 6.4;
        const wrap = (q: number) => ((q % span) + span) % span - span / 2;
        const px = wrap(at(i, 13) * span + s * cos(TAU * at(i, 12))), py = wrap(at(i, 14) * span + s * sin(TAU * at(i, 12)));
        cell(px, py, (i % 2 ? 1 : -1) * (.6 + 1.3 * at(i, 15)), a, grown * (.9 + .7 * at(i, 16)), 0, ease(sin(t * .7 + i * 2) * 3 - 2), .5, i + 3, .72);
      }
      if (sister.on) cell(sister.x, sister.y, .1, sister.a, grown, 0, 0, .9, 2);
      cell(swimmer.x, swimmer.y, 0, swimmer.heading, half, pinch, apart, 1, 1);
    },
  };
}

/** A small colony pressed flat: cells lengthen, divide, and shoulder their neighbours outwards. */
function colony(g: Genome): Life {
  const p = g.plan, key = keyOf(g), d = dyes(g), random = walk(key ^ 0x4c1), r = .062 + .03 * p.flare, ripe = r * (3 + 4.5 * p.tall), most = 26 + floor(16 * p.count);
  interface Cell { x: number; y: number; a: number; half: number; goal: number; rate: number; id: number; light: number; glow: number }
  const cells: Cell[] = [{ x: 0, y: 0, a: TAU * random(), half: ripe * .6, goal: ripe, rate: 1, id: 1, light: 1, glow: random() }];
  let t = 0, last = 1;
  const ends = (c: Cell, s: number) => [c.x + s * cos(c.a) * c.half, c.y + s * sin(c.a) * c.half];
  function push(c: Cell, x: number, y: number, dx: number, dy: number) {
    c.x += dx; c.y += dy;
    c.a += clamp(((x - c.x) * dy - (y - c.y) * dx) / (c.half * c.half * .5 + r * r), -.12, .12);
  }
  function relax() {
    for (let i = 0; i < cells.length; i++) for (let j = 0; j < i; j++) {
      const a = cells[i], c = cells[j], far = a.half + c.half + 2 * r;
      if (Math.abs(a.x - c.x) > far || Math.abs(a.y - c.y) > far) continue;
      // Contact of two capsules: each end against the other axis.
      for (const [m, n] of [[a, c], [c, a]]) for (const s of [-1, 0, 1]) {
        const [x, y] = ends(m, s), q = clamp((x - n.x) * cos(n.a) + (y - n.y) * sin(n.a), -n.half, n.half);
        const qx = n.x + cos(n.a) * q, qy = n.y + sin(n.a) * q; let dx = x - qx, dy = y - qy; const l = hypot(dx, dy) || 1e-4;
        if (l >= 2 * r) continue;
        const k = (2 * r - l) / l * .22; dx *= k; dy *= k;
        push(m, x, y, dx, dy); push(n, qx, qy, -dx, -dy);
      }
    }
  }
  function live(dt: number) {
    t += dt;
    for (const c of [...cells]) {
      c.half += dt * c.half * .045 * c.rate; c.light = min(1, c.light + dt);
      c.a += (random() - .5) * .02 * sqrt(dt);
      if (c.half < c.goal) continue;
      const half = (c.half - r) / 2, a = c.a, x = c.x, y = c.y, k = half + r;
      const child = (s: number): Cell => ({ x: x + s * cos(a) * k, y: y + s * sin(a) * k, a: a + (random() - .5) * .12, half, goal: ripe * (.85 + .35 * random()), rate: .75 + .5 * random(), id: ++last, light: c.light, glow: clamp(c.glow + (random() - .5) * .35) });
      cells.splice(cells.indexOf(c), 1, child(-1), child(1));
    }
    // The outermost cells let go and drift off, so the colony never fills the field.
    if (cells.length > most) { let far = 0; cells.forEach((c, i) => { if (hypot(c.x, c.y) > hypot(cells[far].x, cells[far].y)) far = i; }); loose.push(cells.splice(far, 1)[0]); }
    for (let i = loose.length - 1; i >= 0; i--) { const c = loose[i], q = hypot(c.x, c.y) || 1; c.x += c.x / q * .16 * dt; c.y += c.y / q * .16 * dt; c.a += .3 * dt * (c.id % 2 ? 1 : -1); if (q > 3.4) loose.splice(i, 1); }
    relax(); relax();
    let mx = 0, my = 0; for (const c of cells) { mx += c.x / cells.length; my += c.y / cells.length; }
    for (const c of cells) { c.x -= mx * dt; c.y -= my * dt; }
  }
  const loose: Cell[] = [];
  for (let i = 0; i < 1400 && cells.length < most * .55; i++) live(.08);
  const other = dim(d.spore, .55);
  return {
    light: { technique: 'FL', gain: 1.15 }, span: 9 + 4 * p.size, motus: ['Grows and divides', 'Cresce e si divide'],
    company: { specks: 0, bacteria: 0, neighbours: 0 }, spread: .16,
    centre(out) { out.x = out.y = 0; },
    step(dt) { live(dt); },
    draw(b) {
      for (const c of [...cells, ...loose]) {
        const near = clamp((c.half / c.goal - .82) / .18), glow = .55 + .7 * c.glow, body = capsule(b, c.x, c.y, .02 * sin(c.id), c.a, c.half, r, 0, .85 * ease(near), { ...d, body: c.glow > .62 && p.oddity > .4 ? other : d.body }, glow, c.id, t);
        const split = clamp((c.half / c.goal - .62) / .25);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
          body.at(s * c.half * .48 * lerp(.45, 1, split) + (i - 1) * c.half * .17, r * .18 * sin(t * .6 + i * 2 + c.id));
          b.nuclei.put(o.x, o.y, 0, r * .56, .1, dim(d.dna, .75), 0, .8, c.a + i, .7);
        }
        // The ring that will cut the cell in two, assembled at the middle.
        if (near > 0) { b.threads.start(0, dim(d.whip, 1.1 * near)); body.at(0, -r * (1 - .8 * near)); b.threads.to(o.x, o.y, 0, .012); body.at(0, r * (1 - .8 * near)); b.threads.to(o.x, o.y, 0, .012); b.threads.stop(); }
        for (const s of [-1, 1]) { body.at(s * (c.half + r * .4), r * .3 * sin(t + c.id)); b.grains.put(o.x, o.y, 0, r * .2, .02, dim(d.whip, .5)); }
      }
    },
  };
}

/** A chain that folds its genome into spores: they form, brighten, ripen, and break free. */
function spores(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 760 + k), d = dyes(g), n = sporeCells(g);
  const r = .09 + .035 * p.flare, half = .1 + .09 * p.tall, bow = (p.curve - .5) * 1.6, step = 2 * (half + r) * .98, end = p.rise > .5 ? .55 : 0;
  const swimmer = new Swimmer(key, { speed: .03, roll: .3, wander: .3, graze: .3, startle: 0 });
  let t = 0;
  const joint = (q: number, out: Point & { a: number }) => {
    // Integrate a gentle bend along the chain, with a slow sway.
    let x = 0, y = 0, a = 0; const s = (q - (n - 1) / 2) * step, m = 14;
    for (let i = 0; i < m; i++) { const f = s * (i + .5) / m; a = bow * f * .7 + .24 * sin(f * 1.9 + t * .33) + .12 * sin(f * 4 - t * .5); x += cos(a) * s / m; y += sin(a) * s / m; }
    swimmer.place(x, y, out); out.a = swimmer.heading + bow * s * .7 + .24 * sin(s * 1.9 + t * .33) + .12 * sin(s * 4 - t * .5);
  };
  const c = { x: 0, y: 0, a: 0 }, freed = d.spore;
  return {
    light: { technique: 'FL', gain: 1.2 }, span: 9 + 4 * p.size, motus: ['Spores ripen and break free', 'Spore che maturano e si liberano'],
    company: { specks: 0, bacteria: 0, neighbours: 0 }, spread: .16,
    centre(out) { joint((n - 1) / 2, c); out.x = c.x; out.y = c.y; },
    step(dt, _b, drop) { t += dt; swimmer.step(dt, drop); swimmer.heading += .04 * dt; },
    draw(b) {
      for (let i = 0; i < n; i++) {
        const f = (t / 52 + at(i, 1)) % 1, ripe = ease((f - .3) / .4), out = ease((f - .86) / .1), again = ease(f / .12);
        joint(i, c);
        const body = capsule(b, c.x, c.y, 0, c.a, half, r, 0, 0, d, (1 - .75 * out) * (.35 + .65 * again), i, t);
        for (let k = 0; k < 6; k++) {
          const q = (k / 5 - .5) * half * 1.7; body.at(q, r * .3 * sin(k * 2 + t * .5));
          b.nuclei.put(o.x, o.y, 0, r * .48 * (1 - .5 * ripe), .1, dim(d.dna, .6 * (1 - .7 * ripe) * (1 - out)), 0, .8, k + t * .2, .7);
        }
        const drift = out * (1.4 + at(i, 2)) * r * 3 + ease((f - .93) / .07) * r * 4;
        body.at(end * half * (at(i, 3) > .5 ? 1 : -1), (at(i, 4) > .5 ? 1 : -1) * drift);
        const size = r * (.35 + .33 * ripe) * ease((f - .2) / .15) * (1 - ease((f - .985) / .015));
        b.grains.put(o.x, o.y, 0, size * 1.25, .1, dim(freed, .35 + .9 * ripe), 1, .74, c.a + drift * 4);
        b.grains.put(o.x, o.y, 0, size, .1, dim(freed, .25 + .6 * ripe), 0, .74, c.a + drift * 4);
      }
      for (let i = 0; i < 16; i++) {
        const z = (at(i, 6) * 2 - 1) * 1.4, x = ((at(i, 7) * 6 + t * .02 * (at(i, 8) - .5)) % 6) - 3, y = at(i, 9) * 4 - 2 + .05 * wave(t * .5, i);
        b.grains.put(x, y, z, r * .6, .05, dim(freed, .5 / (1 + Math.abs(z) * 3)), .8, .74, i + t * .2);
      }
    },
  };
}

/** Filaments seen by the glow of their own pigments, in optical section. */
export function catena(g: Genome): Life {
  const p = g.plan, kind = chainKind(g), key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 780 + k), n = chainCells(g);
  const r = kind === 'stack' ? .075 + .035 * p.flare : kind === 'coil' ? .05 + .02 * p.flare : .05 + .03 * p.flare, moon = p.curve > .5;
  const pitch = kind === 'beads' ? r * 1.8 : kind === 'stack' ? r * .42 : r * .62, total = n * pitch;
  const base = ([18, 350, 40, 5, 330] as const)[floor(p.lean * 4.999)] + (g.palette.hue % 16), red = ink(.6, .22, base), warm = ink(.7, .18, base + 45);
  const cool = ink(.78, .15, base + 130 + 60 * p.rise), blue = ink(.6, .17, 255);
  const every = 6 + floor(6 * p.oddity), turns = 3 + 3 * p.whorl, wide = .2 + .12 * p.tall;
  const swimmer = new Swimmer(key, { speed: 0, roll: 0, wander: 0, graze: 0, startle: 0, hold: .8 });
  let t = 0, run = 0, v = 0;
  const strands = kind === 'coil' ? 1 : 2 + floor(2 * p.skirt);
  // Heading along the track. The filament follows the mucus it leaves, so its cells file past fixed bends.
  const heading = (k: number, s: number) => moon ? (.5 + 1.1 * p.whorl) * s * (k % 2 ? -1 : 1) : (.35 + .6 * p.whorl) * cos(s * (1.8 + 1.6 * p.ribs) + p.lean * 6 + k) + .4 * cos(s * 5.7 + k * 2);
  const N = 240, reach = 2.4, paths = Array.from({ length: strands }, (_, k) => {
    const x = new Float32Array(N + 1), y = new Float32Array(N + 1), h = 2 * reach / N;
    for (let i = 1; i <= N; i++) { const a = heading(k, -reach + (i - .5) * h); x[i] = x[i - 1] + cos(a) * h; y[i] = y[i - 1] + sin(a) * h; }
    const mx = x[N / 2], my = y[N / 2]; for (let i = 0; i <= N; i++) { x[i] -= mx; y[i] -= my; }
    return { x, y };
  });
  const track = (k: number, s: number, out: { x: number; y: number; z: number; a: number }) => {
    const q = s + (k ? run * (k % 2 ? -.7 : .6) : 0), at0 = clamp((q + reach) / (2 * reach)) * N, i = min(N - 1, floor(at0)), f = at0 - i, { x: px, y: py } = paths[k];
    const x = lerp(px[i], px[i + 1], f), y = lerp(py[i], py[i + 1], f) + (moon ? -.3 * (k % 2 ? -1 : 1) : 0) + (k ? (k % 2 ? .5 : -.55) : 0);
    const h = (k ? (at(k, 1) - .5) * 2.4 + k * 1.1 : 0) + .5 * at(9, 2);
    out.x = swimmer.x + x * cos(h) - y * sin(h); out.y = swimmer.y + x * sin(h) + y * cos(h); out.a = heading(k, q) + h; out.z = k ? (k % 2 ? .5 : -.6) : 0;
  };
  const c = { x: 0, y: 0, z: 0, a: 0 };
  return {
    light: { technique: 'CLSM', gain: 1.3 }, span: 60 + 40 * p.size, motus: kind === 'coil' ? ['Screws through the water', 'Si avvita nell\'acqua'] : ['Glides and divides', 'Scivola e si divide'],
    company: { specks: 0, bacteria: 0, neighbours: 0 }, spread: .13,
    centre(out) { track(0, 0, c); out.x = c.x; out.y = c.y; },
    step(dt, _b, drop) { t += dt; const f = t / 13 + at(3); v += (((floor(f) & 1) ? 1 : -1) * .06 - v) * (1 - exp(-dt * .9)); run += v * dt; swimmer.step(dt, drop); },
    draw(b) {
      for (let k = strands - 1; k >= 0; k--) {
        const far = k ? .4 : 1, shift = (run * (k ? 0 : 1)), slip = k ? 0 : shift;
        for (let i = 0; i < n; i++) {
          const id = i + k * 100, tipness = min(i, n - 1 - i);
          const s = (i - (n - 1) / 2) * pitch + slip;
          if (kind === 'coil') {
            // A true helix, turning as it advances: the near side is sharp, the far side soft.
            const f = i / (n - 1), ph = TAU * turns * f + run * 30, env = min(1, tipness / 6 + .3), m = .85 + .25 * p.count;
            const x = (f - .5) * 2 * m + run, y = wide * env * cos(ph) + (moon ? .35 * (f - .5) ** 2 * 4 - .1 : .1 * sin(f * 6 + t * .2)), h = .4 * at(9, 2) + .1 * sin(t * .2);
            const slope = Math.atan2(-wide * env * sin(ph) * TAU * turns, 2 * m);
            c.x = swimmer.x + x * cos(h) - y * sin(h); c.y = swimmer.y + x * sin(h) + y * cos(h); c.z = wide * env * sin(ph) * 1.4; c.a = h + slope;
          } else track(k, s, c);
          // The tip of a gliding filament feels its way from side to side.
          if (kind === 'stack' && tipness < 9) { const w = (1 - tipness / 9) ** 2 * .06 * sin(t * .9 + (i ? 0 : 2)); c.x -= sin(c.a) * w; c.y += cos(c.a) * w; }
          const special = kind === 'beads' && (i + floor(at(k, 5) * every)) % every === 0;
          if (kind === 'beads') {
            // Division: a bead grows into a peanut, then two. The phase belongs to the bead.
            const f = (t / 34 + at(id, 6)) % 1, pinch = special ? 0 : ease((f - .45) / .5), size = r * (special ? 1.3 : lerp(.92, 1.04, sin(f * PI)));
            const spread = pinch * r * .42, colour = special ? dim(cool, .55) : at(id, 7) > .5 ? red : warm;
            for (const q of pinch > .02 ? [-1, 1] : [0]) {
              const x = c.x + cos(c.a) * spread * q, y = c.y + sin(c.a) * spread * q, z = size * lerp(1, .74, pinch);
              b.grains.put(x, y, c.z, z, .1, dim(colour, .8 * far), .82, .94, c.a);
              b.nuclei.put(x, y, c.z, z * .82, .1, dim(colour, .3 * far), 0, .94, c.a, 1);
              if (!special) { const e = t * .35 + id; b.grains.put(x + cos(e) * z * .3, y + sin(e) * z * .3, c.z, z * .26, .1, dim(blue, .8 * far)); }
            }
            if (special) for (const q of [-1, 1]) b.grains.put(c.x + cos(c.a) * size * .86 * q, c.y + sin(c.a) * size * .86 * q, c.z, r * .24, .1, dim(cool, 1.2 * far));
          } else {
            const taper = kind === 'stack' ? min(1, .62 + tipness * .13) : min(1, .6 + tipness * .1), f = (t / 26 + at(id, 6)) % 1, glow = .75 + .3 * wave(t * .4, id);
            b.nuclei.put(c.x, c.y, c.z, r * taper, .1, dim(at(id, 7) > .72 ? warm : red, (kind === 'stack' ? .42 : .22) * glow * far), kind === 'stack' ? .45 : .3, kind === 'stack' ? .24 : .62, c.a + PI / 2, .7);
            if (kind === 'stack') {
              // Thylakoids crowd the wall, and dead cells mark where the filament will break.
              for (const q of [-1, 1]) b.grains.put(c.x - sin(c.a) * q * r * taper * .86, c.y + cos(c.a) * q * r * taper * .86, c.z, r * .16, .1, dim(red, .7 * far), 0, 1, c.a);
              if (at(id, 8) > .93) b.grains.put(c.x, c.y, c.z, r * .95, .1, dim(cool, .8 * far), .4, .24, c.a + PI / 2);
              if (f > .4 && i % 3 === 0) b.grains.put(c.x, c.y, c.z, r * .2, .1, dim(blue, 1.1 * far));
            } else if (i % 5 === 2) b.grains.put(c.x, c.y, c.z, r * .3, .1, dim(blue, .9 * far));
          }
        }
        if (kind !== 'coil') {
          // The sheath of mucus, and the trail behind.
          for (const q of [-1, 1]) {
            b.threads.start(0, dim(cool, .09 * far));
            for (let j = 0; j <= 60; j++) { track(k, (j / 60 - .5) * total * 1.03 + slip, c); b.threads.to(c.x - sin(c.a) * q * r * 1.55, c.y + cos(c.a) * q * r * 1.55, c.z, .008); }
            b.threads.stop();
          }
        }
      }
    },
  };
}

/** Spiral cells in dark field: rigid screws driven by tufts, a supple thread, and one that carries a compass. */
export function spirilla(g: Genome): Life {
  const p = g.plan, kind = helixKind(g), key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 800 + k), hue = g.palette.hue;
  const supple = kind === 'spirochaete', { half, turns, swing: amp, thick } = helixForm(g), hand = p.rise > .5 ? 1 : -1, both = p.fringe > .5, tuft = supple ? 0 : helixTuft(g);
  const body = dim(ink(.72, .13, hue), .75), pale = dim(ink(.93, .06, hue + 40), 1), bright = dim(ink(.92, .1, 75 + 40 * p.lean), 1.2), store = ramp(8, t => dim(ink(.85, .12, hue + 90 + 60 * t), 1));
  const swimmer = new Swimmer(key, { speed: 0, roll: 0, wander: 0, graze: 0, startle: 0, hold: .7 });
  // One turn of the screw carries the cell half a pitch: the other half is lost to the water.
  const rate = supple ? 4.4 : 3.3, pitch = 2 * half / turns, gain = rate / TAU * pitch * .5; let t = 0, spin = 0, beat = 0, v = 0, way = 1, until = 3 + 3 * at(1), kink = 0;
  const random = walk(key ^ 0x611);
  const point = (f: number, out: { x: number; y: number; z: number }, extra = 0) => {
    const x = half * (2 * f - 1), ph = hand * TAU * turns * f - spin + extra, env = .5 + .5 * ease(min(f, 1 - f) * (supple ? 9 : 2.6));
    const flex = supple ? .16 * sin(f * 5 - t * .9) + .12 * sin(f * 9 + t * .6 + 2) + kink * .5 * Math.abs(f - .45) : .02 * sin(f * 5 + t);
    swimmer.place(x * (supple ? 1 - .18 * kink : 1), amp * env * cos(ph) + flex, out as Point); out.z = amp * env * sin(ph) * 1.3;
  };
  const q = { x: 0, y: 0, z: 0 };
  return {
    light: dark(g, p.lean * .7 + .3 * p.curve), span: supple ? 14 + 5 * p.size : 9 + 7 * p.size, motus: supple ? ['Winds and flexes', 'Si torce e si flette'] : kind === 'compass' ? ['Swims along the field', 'Nuota lungo il campo'] : ['Turns and doubles back', 'Ruota e torna indietro'],
    company: { specks: 130, bacteria: supple ? 10 : 24, neighbours: 0, strength: .42, ink: [.02, .025, .03] }, spread: .2,
    centre(out) { out.x = swimmer.x; out.y = swimmer.y; },
    step(dt, _b, drop) {
      t += dt;
      if (t > until) { way = -way; until = t + (kind === 'compass' ? 7 + 7 * random() : 3 + 5.5 * random()); }
      v += (way - v) * (1 - exp(-dt * 3)); spin -= v * hand * rate * dt; beat += Math.abs(v) * rate * dt; kink = supple ? ease(sin(t * .27 + 2) * 2 - .8) : 0;
      if (kind === 'compass') { const want = .35 + .5 * sin(t * .12); swimmer.heading += clamp(((want - swimmer.heading + 9 * PI) % TAU) - PI, -.4, .4) * dt; }
      else swimmer.heading += (.18 * sin(t * .23) + .3 * (1 - Math.abs(v))) * dt;
      swimmer.x += cos(swimmer.heading) * v * gain * dt; swimmer.y += sin(swimmer.heading) * v * gain * dt; swimmer.step(dt, drop);
    },
    draw(b) {
      // Stations stand closer at the ends, which close in a half circle.
      const n = 260, line: number[][] = []; let long = 0;
      for (let i = 0; i <= n; i++) { point(lerp(i / n, .5 - .5 * cos(PI * i / n), .8), q); if (i) long += hypot(q.x - line[i - 1][0], q.y - line[i - 1][1]); line.push([q.x, q.y, q.z, long]); }
      b.threads.start(supple ? .14 : .2, dim(body, supple ? .8 : .4));
      for (const [x, y, z, run] of line) b.threads.to(x, y, z, thick * sqrt(1 - (1 - min(1, min(run, long - run) / thick)) ** 2));
      b.threads.stop(true);
      if (supple) {
        // The whips of a spirochaete run inside, between the cell and its sheath.
        b.threads.start(0, pale); for (let i = 0; i <= 200; i++) { point(.04 + .92 * i / 200, q, .9); b.threads.to(q.x, q.y, q.z, .0035); } b.threads.stop();
        for (const e of [0, 1]) { point(e, q); b.grains.put(q.x, q.y, q.z, thick * 1.1, .05, pale); }
        return;
      }
      for (let i = 0; i < 34; i++) {
        const f = .05 + .9 * (i + .5 * wave(t * .4, i)) / 33; point(clamp(f, .04, .96), q);
        if (kind !== 'compass' || i % 3 === 0) b.grains.put(q.x - thick * .4 * wave(t * .3, i), q.y + thick * .4 * wave(t * .35, i + 9), q.z, thick * (.16 + .34 * at(i, 5) ** 2), .03, store(at(i, 6)), .3);
      }
      if (kind === 'compass') for (let i = 0; i < 26; i++) { point(.2 + .6 * i / 25, q, .5); b.grains.put(q.x, q.y, q.z, .0125, .1, bright, 0, .8, swimmer.heading, 0, 1.3); }
      for (const e of both ? [0, 1] : [0]) {
        // The leading tuft folds back over the body like an umbrella; the trailing one streams behind.
        const leads = (e ? 1 : -1) * v, fold = ease(.5 + leads * .9), sign = e ? 1 : -1; point(e, q);
        // It is rooted just inside the pole.
        const x0 = q.x - sign * cos(swimmer.heading) * thick * .35, y0 = q.y - sign * sin(swimmer.heading) * thick * .35, z0 = q.z, len = .45 + .38 * p.reach;
        for (let i = 0; i < tuft; i++) {
          const a0 = TAU * i / tuft + beat * 1.4 * hand, side = cos(a0);
          b.threads.start(0, dim(pale, .85));
          for (let j = 0; j <= 36; j++) {
            const f = j / 36, out = sign * len * (f - 1.5 * fold * f * f), w = side * (.05 + .13 * fold) * sin(min(1, f * 1.6) * PI / 2) + .026 * f * sin(f * 11 - beat * 2.2 + i * .5);
            const h = swimmer.heading; b.threads.to(x0 + cos(h) * out - sin(h) * w, y0 + sin(h) * out + cos(h) * w, z0 + sin(a0) * (.05 + .1 * fold) * f, .0055 * (1 - .5 * f), ease(f * 18) * ease((1 - f) * 5));
          }
          b.threads.stop(true);
        }
      }
    },
  };
}
