import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { hornBeads, hornBells, pondKind, stalkBells } from '../genome/microKinds';
import { Axis } from './axis';
import { phase } from './corona';
import { relief } from './lancea';
import { CLEAR, Pump, Swimmer, TAU, absorb, atan2, cos, ease, exp, floor, hypot, keyOf, lerp, max, min, PI, sin, sqrt, wave, type Bench, type Drop, type Life, type Point } from './life';
import type { Ink } from './optics';

/** Contraction of a cell on a spring: shut in a few thousandths of a second, open again over many seconds. */
class Spring {
  c = 0; private next: number; private held = 0; private n = 0;
  constructor(private key: number, private slow: number, private rest: number) { this.next = 1.5 + rest * unitAt(key, 1, 71); }
  touch() { if (this.c < .25) this.held = .5 + .7 * unitAt(this.key, this.n++, 72); }
  step(dt: number, t: number) {
    if (t > this.next) { this.next = t + this.rest * (.6 + .9 * unitAt(this.key, ++this.n, 73)) + this.slow; this.touch(); }
    if (this.held > 0) { this.held -= dt; this.c += (1 - this.c) * (1 - exp(-dt * 95)); }
    // Opening starts hesitantly and slows down again near the end.
    else this.c = max(0, this.c - dt / this.slow * (.25 + 1.5 * this.c * (1.15 - this.c) * 2));
  }
}
const o: Point & { a: number } = { x: 0, y: 0, a: 0 }, q0 = { x: 0, y: 0, a: 0 };

/** The crown of a bell: a ring of cilia seen at a slant, its beat running round it, and the disc inside. */
function crown(b: Bench, axis: Axis, open: number, beat: number, n: number, length: number, slant: number, light = 1) {
  const w = axis.at(.985, 0, q0) * lerp(.35, 1, open), { x, y, a } = q0, c = cos(a), s = sin(a);
  if (open > .12) for (let i = 0; i < n; i++) {
    const e = TAU * i / n, u = sin(e) * slant * w, v = cos(e) * w, z = -sin(e) * w * .8;
    const dir = a + atan2(v * 1.1, w * (.55 + .5 * sin(e) * slant));
    b.cilia.put(x + c * u - s * v, y + s * u + c * v, z, dir, length * open * (.8 + .2 * sin(i * 5)), beat - e * 7, .75, light * (.55 + .45 * Math.abs(cos(e))));
  }
  for (const [k, p] of [[1, .22], [.8, .12]]) {
    b.threads.start(p * light, CLEAR);
    for (let i = 0; i <= 44; i++) { const e = TAU * i / 44, u = sin(e) * slant * w * k + (1 - k) * w * .5 * open, v = cos(e) * w * k; b.threads.to(x + c * u - s * v, y + s * u + c * v, -sin(e) * w * .5, .007 + .006 * (1 - open)); }
    b.threads.stop();
  }
}
/** How much from above the slide is seen: the tilt of every ring round a body. */
const SLANT = .26;
/** A body with an open mouth, as a skin: seen a little from above the mouth is an oval, and the far lip stands over the near one. */
const bowl = (axis: Axis) => (u: number, v: number, out: Point) => {
  const lip = .87, end = sqrt(max(.0009, 1 - min(u, lip) ** 2)), q = max(-1, min(1, v / end)), w = axis.at(min(1, u / lip), q, o);
  const rise = u > lip ? SLANT * w * sqrt(1 - q * q) * (u - lip) / max(1e-6, sqrt(max(0, 1 - v * v)) - lip) : 0;
  out.x = o.x + cos(o.a) * rise; out.y = o.y + sin(o.a) * rise; return w / end * .9;
};
/** Nothing stands on nothing: the grains of silt under one foot, in a small heap. */
function heap(b: Bench, x: number, top: number, z: number, at: (m: number, k: number) => number, tint: Ink) {
  for (let m = 0; m < 6; m++) { const e = (m + .5) / 6 * 2 - 1, r = .055 + .05 * at(m, 41); b.nuclei.put(x + e * .16 + .04 * (at(m, 42) - .5), top - r * (.75 + .5 * e * e), z, r, .55, m % 3 ? CLEAR : tint, 0, .8, m + x, 1.3); }
}
/** Two eddies beside every mouth: water comes down the middle and leaves at the sides. */
function eddies(x: number, y: number, mx: number, my: number, a: number, size: number, power: number, out: Point) {
  for (const s of [-1, 1]) {
    const cx = mx + cos(a) * size * .55 - s * sin(a) * size, cy = my + sin(a) * size * .55 + s * cos(a) * size, dx = x - cx, dy = y - cy, d2 = (dx * dx + dy * dy) / (size * size), k = power * s * exp(-d2 * .75) * 1.6 / size;
    out.x += -dy * k; out.y += dx * k;
  }
}

/** Ciliates on stalks. */
export function campanella(g: Genome): Life { const kind = pondKind(g, 'stalk'); return kind === 'lodge' ? lodge(g) : stalked(g, kind === 'tree'); }

function stalked(g: Genome, tree: boolean): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1100 + k), n = stalkBells(g);
  const hue = g.palette.hue, tinge = absorb(.82, .09, hue, .16), meal = [absorb(.6, .15, 130, .7), absorb(.6, .13, 60, .8), absorb(.65, .12, hue + 180, .6)], floorY = -1.22;
  const size = tree ? .1 + .035 * p.size : .175 + .06 * p.size, tall = .95 + .5 * p.tall, lip = .95 + .3 * p.flare, coils = 5 + floor(5 * p.ribs), hairs = tree ? 22 : 54;
  let t = 0;
  interface Bell { base: Point; dir: number; long: number; z: number; spring: Spring; axis: Axis; size: number; fr: number; side: number; mx: number; my: number; ma: number }
  const shared = tree ? new Spring(key, 5.5, 9) : undefined, lean = (p.lean - .5) * .5, high = 1.25 + .55 * p.reach;
  const bells: Bell[] = Array.from({ length: n }, (_, i) => {
    const f = (i + .5) / n, side = i % 2 ? 1 : -1;
    return tree
      ? { base: { x: 0, y: 0 }, dir: side * lerp(1.15, .35, f) * (.8 + .3 * at(i, 1)), long: lerp(.62, .2, f) * (.75 + .4 * at(i, 2)), z: .25 * (at(i, 3) - .5), spring: shared!, axis: new Axis(20), size: size * (.85 + .3 * at(i, 4)), fr: lerp(.3, 1, i === n - 1 ? 1 : f), side, mx: 0, my: 0, ma: 0 }
      : { base: { x: lerp(-1.25, 1.25, n > 1 ? i / (n - 1) : .5) * (.5 + .11 * n) + .22 * (at(i, 1) - .5), y: floorY }, dir: .5 * (at(i, 2) - .5) + lean, long: high * (.62 + .55 * at(i, 3)), z: i === floor(n / 2) ? 0 : .7 * (at(i, 4) - .5), spring: new Spring(key + i * 77, 4.5 + 3 * at(i, 5), 11), axis: new Axis(20), size: size * (.85 + .3 * at(i, 6)), fr: 0, side: 0, mx: 0, my: 0, ma: 0 };
  });
  // Half width of a bell from the stalk to the lip.
  const girth = (u: number, c: number, w: number) => {
    const f = (u + 1) / 2, bell = f < .5 ? .97 * sqrt(1 - (1 - f / .5) ** 2) ** .85 : f < .82 ? .97 - .13 * p.gap * ease((f - .5) / .3) : lerp(.97 - .13 * p.gap, lip, ease((f - .82) / .12));
    return w * lerp(bell, 1.02 * sqrt(max(.01, 1 - (u * .99) ** 2)), c);
  };
  /** A thread that is straight when it rests and winds into a tight coil when it pulls. It winds up from few turns to many, and pulled tight it is seen a little from above, so that its turns are loops. It leaves its foot and reaches the cell on the open side of a turn: on the tight one it would end in a cusp. */
  const thread = (base: Point, a: number, long: number, c: number, f: number, bow: number, turns: number, out: Point) => {
    const h = long * (1 - .74 * c) * f, coil = .075 * (tree ? .6 : 1) * ease(c * 1.3), e = TAU * turns * lerp(.3, 1, ease(c / .35)) * min(1, max(0, (f - .1) / .8)) - PI / 2, held = ease(f * 10) * ease((1 - f) * 10), side = coil * sin(e) * held + bow * sin(f * PI) * (1 - c), up = h + .66 * ease((c - .35) / .2) * coil * cos(e) * held;
    out.x = base.x + cos(a) * up - sin(a) * side; out.y = base.y + sin(a) * up + cos(a) * side; return coil * .09 * cos(e);
  };
  const root = { x: .1 * (p.lean - .5), y: floorY };
  function rope(b: Bench, base: Point, a: number, long: number, c: number, bow: number, turns: number, z: number, w: number, from = 0) {
    const m = 18 + floor(turns * (8 + 20 * ease(c * 2))), line: { x: number; y: number; z: number; u: number; v: number; w: number }[] = [];
    for (let i = 0; i <= m; i++) { const dz = thread(base, a, long, c, lerp(from, 1, i / m), bow, turns, o); line.push({ x: o.x, y: o.y, z: z + dz, u: 0, v: 0, w }); }
    // The walls stand off along the normal of the line itself, not of the axis it winds about, and in a tight turn they draw in, or the inner one would fold.
    line.forEach((q, i) => { const j = line[max(0, i - 1)], k = line[min(m, i + 1)], d = hypot(k.x - j.x, k.y - j.y) || 1; q.u = (j.y - k.y) / d; q.v = (k.x - j.x) / d; });
    const step = (i: number) => hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y);
    for (let i = 1; i < m; i++) { const j = line[i - 1], q = line[i], k = line[i + 1], turn = 2 * Math.abs((q.x - j.x) * (k.y - q.y) - (q.y - j.y) * (k.x - q.x)); if (turn) q.w = min(w, max(w * .3, .5 * step(i) * step(i + 1) * hypot(k.x - j.x, k.y - j.y) / turn)); }
    for (let i = 1; i <= m; i++) line[i].w = min(line[i].w, line[i - 1].w + .2 * step(i));
    for (let i = m; i > 0; i--) line[i - 1].w = min(line[i - 1].w, line[i].w + .2 * step(i));
    for (const s of [-1, 1]) { b.threads.start(.16, tinge); for (const q of line) b.threads.to(q.x + q.u * q.w * s, q.y + q.v * q.w * s, q.z, .0045); b.threads.stop(true); }
    // The spring inside winds loosely round the axis of the sheath.
    b.threads.start(.5, CLEAR); line.forEach((q, i) => { const k = q.w * .55 * sin(lerp(from, 1, i / m) * long * 24) * (1 - .6 * c); b.threads.to(q.x + q.u * k, q.y + q.v * k, q.z, q.w * .3 * (1 + .7 * c)); }); b.threads.stop(true);
  }
  return {
    light: phase(p.gap * .4 + .6 * g.palette.light), span: (tree ? 420 : 190) * (.8 + .4 * p.size), motus: tree ? ['Shrinks back as one', 'Si ritrae tutta insieme'] : ['Snaps back, then unwinds', 'Scatta indietro, poi si srotola'],
    company: { specks: 190, bacteria: 24, neighbours: 1, strength: .7 }, spread: .15,
    centre(out) { const b = bells[tree ? n - 1 : floor(n / 2)]; out.x = b.mx * .9; out.y = b.my - (tree ? 0 : .08); },
    current(x, y, out) { for (const b of bells) { const open = 1 - b.spring.c; if (open > .3 && Math.abs(x - b.mx) < b.size * 7 && Math.abs(y - b.my) < b.size * 7) eddies(x, y, b.mx, b.my, b.ma, b.size * 1.5, .3 * open, out); } },
    step(dt) {
      t += dt; if (shared) shared.step(dt, t); else bells.forEach((b, i) => { const was = b.spring.c; b.spring.step(dt, t); if (was < .1 && b.spring.c > .5) { const k = bells[i + (at(i, 9) > .5 ? 1 : -1)]; if (k && at(floor(t), 10) > .55) k.spring.touch(); } });
    },
    draw(b) {
      b.cilia.ink.value.set(.62, 0, 0, 0);
      // What they stand on.
      for (let i = 0; i < 46; i++) { const x = 5 * at(i, 20) - 2.5; if (tree && Math.abs(x) > .5 + .5 * at(i, 24)) continue; b.nuclei.put(x, floorY - .06 - .12 * at(i, 21), .5 * (at(i, 22) - .5), .05 + .1 * at(i, 23), .55, i % 3 ? CLEAR : meal[1], 0, .7, i, 1.3); }
      const c = shared?.c ?? 0, trunk = PI / 2 + lean + .05 * wave(t * .5, 3), bow = .16 * (p.curve - .5) + .03 * wave(t * .6, 1);
      if (tree) heap(b, root.x, floorY + .02, 0, at, meal[1]); else bells.forEach((q, i) => heap(b, q.base.x, floorY + .02, q.z, (m, k) => at(i * 6 + m, k), meal[1]));
      if (tree) rope(b, root, trunk, high * 1.06, c * .8, bow, coils, 0, .02);
      bells.forEach((bell, i) => {
        const k = bell.spring.c; let a: number, z = bell.z;
        if (tree) { thread(root, trunk, high * 1.06, c * .8, bell.fr, bow, coils, bell.base); a = trunk + (i === n - 1 ? .1 * bell.side : bell.dir) + .07 * wave(t * .6, i); z *= bell.fr; }
        else a = PI / 2 + bell.dir + .1 * wave(t * .5, i) * (1 - k);
        const sway = (tree ? .05 : .13) * wave(t * .45, i + 5), turns = tree ? 3 : coils;
        rope(b, bell.base, a, bell.long, k, sway, turns, z, tree ? .012 : .02);
        thread(bell.base, a, bell.long, k, 1, sway, turns, o);
        const w = bell.size, tilt = a - sway * 2 * (1 - k) + .16 * wave(t * .7, i + 9) * (1 - k), length = w * 2.25 * tall * (1 - .28 * k);
        const axis = bell.axis.set(o.x, o.y, length, u => tilt + .08 * u * sin(t * .8 + i), u => girth(u, k, w * (1 + .14 * k)));
        axis.at(1, 0, q0); bell.mx = q0.x; bell.my = q0.y; bell.ma = q0.a;
        b.skins.add(bowl(axis), { path: .95 / sqrt(w * 6), rim: .16, edge: .09, ink: tinge, rough: .14, grain: 9, sx: length / 2, sy: w, seed: i + key % 50 }, 10, 64);
        crown(b, axis, 1 - ease(k * 1.4), t * 13 + i, hairs, w * .62, SLANT);
        // Meals go round, the vacuole pumps, the nucleus is a band bent like a horseshoe.
        for (let m = 0; m < 5; m++) { const f = (t * .035 + at(i * 5 + m, 11)) % 1, e = TAU * f, r = w * (.17 + .07 * at(i * 5 + m, 12)) * ease(f / .06) * (1 - ease((f - .92) / .08)); axis.at(.05 + .48 * cos(e), .55 * sin(e), o); b.grains.put(o.x, o.y, z + .4 * w * sin(e * 2), r, -.05, CLEAR, .6); b.nuclei.put(o.x, o.y, z, r * .75, .18, meal[(i + m) % 3], 0, .9, m, 1.2, 1 - .6 * f); }
        if (!tree) for (let m = 0; m < 8; m++) { const e = -1.7 + 3.4 * m / 7; axis.at(.1 + .5 * cos(e) * (p.rise > .5 ? 1 : -1), .6 * sin(e), o); b.nuclei.put(o.x, o.y, z, w * .19, .2, CLEAR, 0, .8, o.a + e, 1); }
        const s = new Pump(8, at(i, 13)).at(t).size; axis.at(.62, -.38, o); b.grains.put(o.x, o.y, z, w * .22 * s, -.4, CLEAR); b.grains.put(o.x, o.y, z, w * .22 * s, .05, CLEAR, 1);
        for (let m = 0; m < 16; m++) { axis.at(1.6 * at(m, 14) - .8, 1.4 * at(m, 15) - .7, o); b.grains.put(o.x + .01 * wave(t, m), o.y + .01 * wave(t, m + 7), z, .008 + .012 * at(m, 16), .2, CLEAR); }
        if (p.skirt > .5 && !tree) for (let m = 1; m < 9; m++) { b.threads.start(.045, CLEAR); for (let j = 0; j <= 8; j++) { axis.at(-.9 + 1.8 * m / 9, j / 4 - 1, o); b.threads.to(o.x, o.y, z, .0035); } b.threads.stop(); }
      });
    },
  };
}

/** A long bell that lives in a vase of its own making, and drops to the bottom of it when touched. */
function lodge(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1140 + k), n = stalkBells(g), hue = g.palette.hue, tinge = absorb(.82, .1, hue, .2), glass = absorb(.75, .1, 60 + 30 * p.curve, .4);
  const wide = .23 + .09 * p.flare, tall = 1.02 + .35 * p.tall, neck = .5 + .35 * p.gap, foot = p.rise > .5, base = -1.05, two = p.oddity > .55, meal = [absorb(.6, .15, 130, .7), absorb(.6, .13, 60, .8)];
  let t = 0;
  const homes = Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * 1.02 + .12 * (at(i, 1) - .5), z: i === floor(n / 2) ? 0 : .5 * (at(i, 2) - .5), a: PI / 2 + .35 * (at(i, 3) - .5) + (i - (n - 1) / 2) * -.12, k: .85 + .3 * at(i, 4), vase: new Axis(28), who: [0, 1].slice(0, two ? 2 : 1).map(j => ({ s: new Spring(key + i * 31 + j * 7, 7, 12), axis: new Axis(30), m: { x: 0, y: 9, a: 0 } })) }));
  const vase = (u: number) => { const f = (u + 1) / 2; return wide * (f < .42 ? sqrt(max(.02, 1 - (1 - f / .42) ** 2)) : lerp(1, neck, ease((f - .42) / .42)) + .22 * ease((f - .88) / .12)); };
  /** A line round the glass at the height u: its near side, or the far one. */
  const hoop = (b: Bench, axis: Axis, u: number, side: number, z: number, path: number, w: number, tint: Ink) => {
    b.threads.start(path, tint);
    for (let j = 0; j <= 24; j++) { const e = PI * j / 24, half = axis.at(u, -.985 * cos(e), o), lift = side * SLANT * half * sin(e); b.threads.to(o.x + cos(o.a) * lift, o.y + sin(o.a) * lift, z, w * (.6 + .4 * sin(e + u * 9))); }
    b.threads.stop();
  };
  return {
    light: phase(p.gap * .4 + .6 * g.palette.light), span: 170 + 90 * p.size, motus: ['Drops into its vase, then rises', 'Si ritira nel vaso, poi risale'], company: { specks: 190, bacteria: 22, neighbours: 1, strength: .7 }, spread: .15,
    centre(out) { const h = homes[floor(n / 2)]; out.x = h.x; out.y = base + .85 * tall; },
    current(x, y, out) { for (const h of homes) for (const w of h.who) if (w.s.c < .7) eddies(x, y, w.m.x, w.m.y, w.m.a, .3, .3 * (1 - w.s.c), out); },
    step(dt) { t += dt; for (const h of homes) for (const w of h.who) w.s.step(dt, t); },
    draw(b) {
      b.cilia.ink.value.set(.62, 0, 0, 0);
      for (let i = 0; i < 44; i++) b.nuclei.put(5 * at(i, 20) - 2.5, base - .16 - .12 * at(i, 21), .5 * (at(i, 22) - .5), .05 + .1 * at(i, 23), .55, i % 3 ? CLEAR : meal[1], 0, .7, i, 1.3);
      homes.forEach((h, i) => {
        const H = tall * h.k, by = base + (foot ? .1 : 0); h.vase.set(h.x, by, H, u => h.a + .06 * u, u => vase(u) * h.k);
        b.skins.add(bowl(h.vase), { path: .16, rim: .42, edge: .07, ink: dimmed(glass, .35), rimInk: glass, rough: .12, grain: 18, sx: H / 2, sy: wide, seed: i }, 10, 80);
        heap(b, h.x, base - (foot ? .1 : .02), h.z, (m, k) => at(i * 6 + m, k), meal[1]);
        if (foot) { b.threads.start(.6, glass); b.threads.to(h.x, base - .1, h.z, .05); b.threads.to(h.x, by + .02, h.z, .025); b.threads.stop(); }
        hoop(b, h.vase, 1, -1, h.z, .16, .007, glass);
        // Rings of growth: laid down one after the other, never at the same distance nor equally thick.
        if (p.ribs > .45) for (let m = 1; m < 11; m++) { const k = i * 20 + m, u = -.8 + 1.7 * (m + .7 * (at(k, 43) - .5)) / 11, k1 = .6 + .8 * at(k, 44); hoop(b, h.vase, u, -1, h.z, .1 * k1, .006 * k1, glass); hoop(b, h.vase, u, 1, h.z, .035 * k1, .006 * k1, dimmed(glass, .4)); }
        h.who.forEach((w, j) => {
          const c = w.s.c, side = h.who.length > 1 ? j * 2 - 1 : 0, long = H * lerp(1.5, .62, c) * (1 - .14 * j), fat = wide * h.k * (side ? .52 : .66);
          h.vase.at(-.97, 0, o); const room = max(0, vase(.7) * h.k - fat * .62) / H, out = h.a + side * min(.1, room) * (1 - c), nod = .2 * wave(t * .5, i * 3 + j) * (1 - c);
          w.axis.set(o.x, o.y, long, u => out + ease((u - .25) / .75) * (nod + side * .5 * (1 - c)) + side * .03 * sin((u + 1) * 2.6), u => { const f = (u + 1) / 2; return fat * lerp(.1 + .9 * f ** 1.35 * (1 - .2 * ease((f - .75) / .1) + .52 * ease((f - .88) / .12)), .95 * sqrt(max(.01, 1 - (u * .99) ** 2)), c); });
          w.axis.at(1, 0, w.m);
          b.skins.add(bowl(w.axis), { path: 1.25, rim: .14, edge: .08, ink: tinge, rough: .15, grain: 9, sx: long / 2, sy: fat, seed: i * 3 + j }, 10, 84);
          crown(b, w.axis, 1 - ease(c * 1.4), t * 13 + i + j, 60, fat * .78, SLANT);
          b.threads.start(.13, CLEAR); for (let m = 0; m <= 90; m++) { w.axis.at(-.7 + m / 90 * 1.3, .28 * sin(m / 6), o); b.threads.to(o.x, o.y, h.z, fat * .16 * sqrt(1 - (m / 45 - 1) ** 8)); } b.threads.stop(true);
          for (let m = 0; m < 6; m++) { const f = (t * .03 + at(m + j * 7, 11)) % 1, e = TAU * f, r = fat * (.2 + .1 * at(m, 12)) * ease(f / .06) * (1 - ease((f - .92) / .08)); w.axis.at(.3 + .5 * cos(e), .5 * sin(e), o); b.grains.put(o.x, o.y, h.z, r, -.05, CLEAR, .6); b.nuclei.put(o.x, o.y, h.z, r * .75, .18, meal[m % 2], 0, .9, m, 1.2, 1 - .6 * f); }
          for (let m = 0; m < 24; m++) { w.axis.at(1.8 * at(m, 14) - .9, 1.4 * at(m, 15) - .7, o); b.grains.put(o.x + .01 * wave(t, m), o.y + .01 * wave(t, m + 7), h.z, .007 + .01 * at(m, 16), .2, CLEAR); }
          const s = new Pump(9, at(i, 13 + j)).at(t).size; w.axis.at(.58, .4, o); b.grains.put(o.x, o.y, h.z, fat * .26 * s, -.4, CLEAR); b.grains.put(o.x, o.y, h.z, fat * .26 * s, .05, CLEAR, 1);
        });
      });
    },
  };
}
const dimmed = (c: Ink, k: number): Ink => [c[0] * k, c[1] * k, c[2] * k];

/** Trumpet animalcules: striped, coloured, anchored by the tail or swimming free, with a nucleus like a string of beads. */
export function buccina(g: Genome): Life {
  const p = g.plan, kind = pondKind(g, 'horn'), key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1180 + k), n = hornBells(g), beads = hornBeads(g), rover = kind === 'rover', choir = kind === 'choir';
  const colour = [225, 195, 145, 20, 320, 75][floor(g.palette.hue / 60) % 6], stain = absorb(.66, .13, colour, p.skirt > .7 ? .14 : .42), algae = p.skirt > .55, leaf = absorb(.7, .17, 135, .6);
  const long = (choir ? 1.05 : rover ? .95 : 1.72) * (.85 + .3 * p.tall), wide = (choir ? .2 : rover ? .3 : .37) * (.85 + .35 * p.flare), curve = 1.1 + 1.5 * p.curve;
  const swimmer = new Swimmer(key, { speed: .24, roll: .7, wander: .7, graze: .2, startle: .3 }), meal = [absorb(.6, .15, 60, .8), absorb(.6, .13, 25, .8)];
  let t = 0; const knot = { x: choir ? 0 : -.55 * (p.lean - .5), y: choir ? -.95 : -1.2 };
  const horns = Array.from({ length: n }, (_, i) => ({ dir: rover ? 0 : choir ? PI / 2 + (i - (n - 1) / 2) * (2.1 / n) + .15 * (at(i, 1) - .5) : PI / 2 + .5 * (p.lean - .5), k: choir ? .78 + .4 * at(i, 2) : 1, z: choir ? .5 * (at(i, 3) - .5) * (i === floor(n / 2) ? 0 : 1) : 0, s: new Spring(key + 53 * i, rover ? 5 : 9, rover ? 15 : 13), axis: new Axis(36), m: { x: 0, y: 9, a: 0 } }));
  const girth = (u: number, c: number) => {
    const f = (u + 1) / 2, horn = rover ? (.3 + .7 * f ** .8) * sqrt(min(1, f * 7)) * (1 - .1 * ease((f - .8) / .1)) + .1 * ease((f - .92) / .08) : .07 + .8 * f ** curve - .07 * ease((f - .8) / .1) + .24 * ease((f - .9) / .1);
    return wide * lerp(horn, (rover ? 1.15 : 1.1) * sqrt(max(.01, 1 - (u * .99) ** 2)) * (rover ? 1 : .35 + .65 * ease(f * 2.4)), c);
  };
  return {
    light: relief(p.rise * .5 + .5 * g.palette.light), reach: rover ? .94 * long : undefined, span: (choir ? 900 : 620) * (.8 + .4 * p.size), motus: rover ? ['Swims, spinning', 'Nuota girando'] : ['Sweeps the water, shuts in a flash', 'Vortica, poi si chiude di scatto'],
    company: { specks: 190, bacteria: 20, neighbours: 2, strength: .6 }, spread: .15,
    centre(out) { horns[floor(n / 2)].axis.at(.25, 0, out); },
    current(x, y, out) { for (const h of horns) if (h.s.c < .7) eddies(x, y, h.m.x, h.m.y, h.m.a, wide * 1.35, (rover ? .18 : .32) * (1 - h.s.c), out); },
    step(dt: number, _b: Bench, drop: Drop) { t += dt; if (rover) swimmer.step(dt * (1 - .9 * horns[0].s.c), drop); horns.forEach((h, i) => { const was = h.s.c; h.s.step(dt, t); if (was < .1 && h.s.c > .5 && choir) horns.forEach((k, j) => { if (j !== i && at(i * 7 + j, floor(t) % 40) > .45) k.s.touch(); }); }); },
    draw(b) {
      b.cilia.ink.value.set(.19, 0, 0, 0);
      if (!rover) for (let i = 0; i < 40; i++) { const a = TAU * at(i, 20), r = (choir ? .24 : .3) * sqrt(at(i, 21)); b.nuclei.put(knot.x + cos(a) * r * 1.6, knot.y - .1 + sin(a) * r * .7, .4 * (at(i, 22) - .5), .05 + .08 * at(i, 23), .2, i % 3 ? CLEAR : meal[0], 0, .7, i, 1.4); }
      horns.forEach((h, i) => {
        const c = h.s.c, L = long * h.k * lerp(1, rover ? .62 : .3, c), nod = (1 - c) * .22, dir = rover ? swimmer.heading : h.dir;
        let x = knot.x, y = knot.y; if (rover) { swimmer.place(-L / 2, 0, o); x = o.x; y = o.y; }
        h.axis.set(x, y, L, u => dir + (rover ? .1 * sin(2 * u - t) : nod * (wave(t * .42, i) * (u + 1) * .7 + .4 * sin(u * 2.4 + t * .33 + i)) + (p.gap - .5) * .5 * u * (1 - c)), u => girth(u, c) * h.k);
        h.axis.at(1, 0, h.m);
        const roll = rover ? swimmer.roll : t * .02 + i;
        b.skins.add(h.axis.skin, { path: .95, rim: .1, edge: .05, ink: stain, rough: .1, grain: 12, sx: L / 2, sy: wide, roll, seed: i + key % 40 }, 13, 108);
        // Stripes of pigment between the rows of cilia: they fan out with the horn and wrinkle when it shuts.
        const rows = 11 + floor(8 * p.ribs);
        for (let k = 0; k < rows; k++) { const e = PI * ((k + roll * 2.4) % rows) / rows - PI / 2, near = cos(e); if (near < .12) continue; b.threads.start(.075 * near, dimmed(stain, .11 * near)); for (let j = 0; j <= 18; j++) { h.axis.at(-.92 + 1.86 * j / 18, sin(e) * .97 + .03 * c * sin(j * 2.4), o); b.threads.to(o.x, o.y, h.z + .1 * near, .0075 * h.k); } b.threads.stop(); }
        crown(b, h.axis, 1 - ease(c * 1.3), t * 11 + i, choir ? 70 : 118, wide * h.k * .5, .28, 1.15);
        // The gullet spirals in from the rim.
        const open = 1 - ease(c * 1.3); if (open > .2) { b.threads.start(-.11 * open, CLEAR); for (let j = 0; j <= 16; j++) { const f = j / 16; h.axis.at(.96 - .32 * f, .62 * cos(f * 5) * (1 - .75 * f) + .1, o); b.threads.to(o.x, o.y, h.z, wide * h.k * (.075 - .045 * f)); } b.threads.stop(); }
        for (let k = 0; k < 74; k++) { const w = 2 * (k * 1.32471 % 1) - 1; h.axis.at(-.75 + 1.65 * at(k, 31), w, o); const len = wide * h.k * .11; if (Math.abs(w) > .55) { h.axis.at(-.8 + 1.7 * at(k, 31), Math.sign(w), o); b.cilia.put(o.x, o.y, h.z, o.a + Math.sign(w) * 1.25, len * 1.3, t * 9 + k * .9, .7, .9); } }
        for (let k = 0; k < beads; k++) { const u = -.55 + 1.25 * k / (beads - 1), side = -.42 + .14 * sin(k * 1.3 + c * 3 * k); h.axis.at(u, side, o); const r = min(h.axis.at(u, 0, q0) * .42, wide * h.k * .17); b.nuclei.put(o.x, o.y, h.z, r, .19, absorb(.75, .08, colour + 180, .16), 0, .74, o.a, .9); if (k) { h.axis.at(u - .6 / (beads - 1), side, q0); b.grains.put(q0.x, q0.y, h.z, r * .35, .1, CLEAR); } }
        const many = choir ? 40 : 95; for (let k = 0; k < many; k++) { const e = TAU * ((t * (.012 + .012 * at(k, 34)) + at(k, 32)) % 1), d = .35 + .5 * at(k, 33); h.axis.at(.2 + .62 * cos(e) * d * 1.2, .8 * sin(e) * d, o); const alga = algae && k % 3 > 0, r = (alga ? .017 : .007 + .017 * at(k, 35) ** 3) * h.k; b.grains.put(o.x + .006 * wave(t, k), o.y + .006 * wave(t, k + 3), h.z + .2 * wide * sin(k), r, alga ? .12 : .05 + r * 2.4, alga ? leaf : k % 9 ? CLEAR : meal[1]); }
        for (let k = 0; k < 5; k++) { const f = (t * .022 + at(k, 36)) % 1, r = wide * h.k * (.12 + .07 * at(k, 37)) * ease(f / .06) * (1 - ease((f - .93) / .07)); h.axis.at(.62 - .95 * f, .3 * sin(f * 9 + k), o); b.grains.put(o.x, o.y, h.z, r, -.07, CLEAR, .7); b.nuclei.put(o.x, o.y, h.z, r * .78, .12, meal[k % 2], 0, .9, k + t * .1, 1.3, 1 - .6 * f); }
        const s = new Pump(10, at(i, 38)).at(t).size, r = wide * h.k * .24 * s; h.axis.at(.68, .52, o); b.grains.put(o.x, o.y, h.z, r, -.24, CLEAR); b.grains.put(o.x, o.y, h.z, r, .04, CLEAR, 1);
        if (!rover) { h.axis.at(-1, 0, o); for (let k = -3; k <= 3; k++) { b.threads.start(.06, CLEAR); b.threads.to(o.x, o.y, h.z, .006); b.threads.to(o.x + k * .02, o.y - .07, h.z, .002); b.threads.stop(); } }
      });
    },
  };
}
