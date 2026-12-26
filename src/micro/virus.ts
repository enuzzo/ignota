import type { Genome } from '../genome/genome';
import { spindleRelief, spindleTails } from '../genome/collection';
import { unitAt } from '../genome/hash';
import { capsidKind, capsidOrder, crownSpikes, phageFibres, phageKind, phageRows, rosetteBodies, spindleKind } from '../genome/microKinds';
import { TAU, absorb, atan2, clamp, cos, ease, floor, hypot, keyOf, lerp, max, min, PI, sin, sqrt, wave, type Bench, type Life } from './life';
import { dim } from './lobata';
import type { Illumination, Ink } from './optics';

const { abs, acos, sign } = Math;

/**
 * Viruses are smaller than light can show and die under an electron beam. What the eye can follow is what
 * laboratories publish: frozen states solved by electron tomography, coloured part by part and played in order.
 */
const tomogram = (g: Genome): Illumination => ({ technique: 'ET', tint: g.plan.lean > .66 ? [.9, .97, 1.04] : g.plan.lean > .33 ? [1.02, .99, .93] : [.98, .98, .98] });
const quiet = { specks: 60, bacteria: 0, neighbours: 0, strength: .5 };

interface Paint { shell: Ink; tail: Ink; dna: Ink; lipid: Ink; spike: Ink; cell: Ink }
function paint(g: Genome): Paint {
  const h = g.palette.hue, a = (l: number, c: number, hue: number, k: number) => absorb(l, c, hue, k);
  return { shell: a(.7, .13, h, .85), tail: a(.7, .13, h + 75, .95), dna: a(.65, .17, h + 200, 1.3), lipid: a(.8, .08, 75, .55), spike: a(.65, .16, h + 150, 1.2), cell: a(.75, .08, h + 250, .5) };
}

/** Two leaflets of lipid along a line. */
function bilayer(b: Bench, n: number, at: (f: number) => [number, number], ink: Ink, thick = .02, light = 1, much?: (f: number) => number) {
  const x: number[] = [], y: number[] = [];
  for (let i = 0; i <= n; i++) { const [px, py] = at(i / n); x.push(px); y.push(py); }
  for (const s of [-1, 0, 1]) {
    b.threads.start(s ? .75 * light : .12 * light, s ? dim(ink, light) : dim(ink, .35 * light));
    for (let i = 0; i <= n; i++) {
      const j = max(0, i - 1), k = min(n, i + 1), dx = x[k] - x[j], dy = y[k] - y[j], d = hypot(dx, dy) || 1;
      b.threads.to(x[i] - dy / d * s * thick, y[i] + dx / d * s * thick, 0, s ? thick * .42 : thick * .9, much ? much(i / n) : 1);
    }
    b.threads.stop();
  }
}

/** Host cell below: envelope, wall, crowded cytoplasm. */
function host(b: Bench, key: number, t: number, level: (x: number) => number, c: Paint, walls: number) {
  const at = (i: number, k: number) => unitAt(key, i, 840 + k);
  for (let w = 0; w < walls; w++) bilayer(b, 90, f => { const x = -3.4 + 6.8 * f; return [x, level(x) - w * .17]; }, c.lipid);
  if (walls > 1) { b.threads.start(.2, dim(c.lipid, .5)); for (let i = 0; i <= 90; i++) { const x = -3.4 + 6.8 * i / 90; b.threads.to(x, level(x) - .085 + .006 * sin(i * 3), 0, .012); } b.threads.stop(); }
  // The crowd of protein makes the cytoplasm denser than the water outside.
  b.skins.add((u, v, out) => { out.x = u * 5; const top = level(max(-3.4, min(3.4, out.x))) - walls * .17 + .17; out.y = v > 0 ? top - .03 : top + v * 6; return .5; }, { path: .32, rim: 0, ink: dim(c.cell, .3), rough: .8, grain: 60, sx: 3, seed: key % 40 }, 5, 120);
  for (let i = 0; i < 150; i++) {
    const x = -3.2 + 6.4 * at(i, 1) + .03 * wave(t * .5, i), y = level(x) - walls * .17 - .08 - 1.5 * at(i, 2) + .03 * wave(t * .6, i + 50), r = .036 + .012 * at(i, 3);
    // Ribosomes: a large and a small part.
    b.nuclei.put(x, y, .3 * (at(i, 4) - .5), r, .5, c.cell, 0, .85, at(i, 5) * 6 + .3 * wave(t * .4, i), .8);
    b.grains.put(x + cos(i) * r * .8, y + sin(i) * r * .8, .3 * (at(i, 4) - .5), r * .62, .45, c.cell);
  }
  for (let i = 0; i < 30; i++) { const x = -3 + 6 * at(i, 7) + .05 * wave(t * .2, i); b.grains.put(x, level(x) + .01, 0, .022, .55, c.spike, 0, 1.7, 0); }
}

/** What sits in the membrane and how far it dips, for a cell that takes something in. */
interface Pit { x: number; y: number; round: number; level: (x: number) => number; closed: number; filled: number; dip: number }

/**
 * A cell with a soft skin, and a ball that sinks into it. The membrane is one line without a corner: it runs round the
 * ball as far as the ball has sunk, turns back in a bend of its own, and is level again. When the neck is so narrow
 * that the two sides touch, it closes (`closed`) into a membrane that is whole and a bubble round the ball. Returns how far round the ball it runs, in radians from below.
 */
function cell(b: Bench, key: number, t: number, c: Paint, { x, y, round: W, level, closed, filled, dip }: Pit): number {
  const at = (i: number, k: number) => unitAt(key, i, 840 + k), D = .045, sky = level(x), neck = NECK.bend + (.24 - NECK.bend) * clamp((y - NECK.end(W, sky)) / (2 * W));
  const end = acos((NECK.end(W, sky) + NECK.bend - sky) / (W + NECK.bend)), th = min(end, acos(clamp((y + neck - sky) / (W + neck), -1, 1)));
  // Where the bend starts, seen from the ball, and the height of its centre.
  const foot = sin(th) * (W + neck), pivot = sky - neck, inner = neck - D, C = W + D, past = th > PI / 2;
  const swell = (px: number) => (level(max(-3.4, min(3.4, px))) - sky) * ease((abs(px - x) - W * .6) / W), dent = (d: number) => dip * Math.exp(-((d / .17) ** 2));
  const flat = (px: number) => sky + swell(px) - dent(px - x) * closed;
  const wrap = th * W, bend = 2 * th * neck, whole = wrap + bend + (3.4 - foot) / 5;
  /** The point at `e` along one side (0 to 1), and its slope. */
  const line = (e: number, side: number): [number, number, number] => {
    const s = e * whole;
    let d: number, h: number, slope = 0;
    if (s < wrap) { slope = s / W; d = sin(slope) * W; h = y - cos(slope) * W; }
    else if (s < wrap + bend) { slope = th - (s - wrap) / 2 / neck; d = foot - sin(slope) * neck; h = pivot + cos(slope) * neck; }
    else { d = foot + (s - wrap - bend) * 5; h = sky; }
    return [x + side * d, h + swell(x + side * d), side * slope];
  };
  if (closed < 1) bilayer(b, 260, f => { const s = f * 2 - 1, [px, py] = line(abs(s), s < 0 ? -1 : 1); return [px, py]; }, c.lipid, .02, 1 - closed);
  if (closed > 0) bilayer(b, 160, f => { const s = f * 2 - 1, px = x + sign(s) * 3.4 * abs(s) ** 1.8; return [px, sky + swell(px) - dent(px - x)]; }, c.lipid, .02, closed);

  // The crowd of protein makes the cytoplasm denser than the water outside. It fills the cell up to the membrane, in slabs that meet edge to edge.
  const fill = (k: number) => ({ path: .32 * k, rim: 0, ink: dim(c.cell, .3 * k), rough: .8, grain: 60, own: true, even: true, seed: key % 40 });
  const mark = (out: { x: number; y: number; s: number; t: number }) => { out.s = out.x * .6; out.t = (out.y - sky) * .5; return .5; };
  const slab = (place: (a: number) => number, low: (d: number) => number, high: (d: number) => number, sectors: number) => b.skins.add((u, v, out) => {
    const m = max(abs(u), abs(v)), k = m ? hypot(u, v) / m : 0, d = place(u * k);
    out.x = x + d; out.y = lerp(low(abs(d)), high(abs(d)) + swell(x + d), .5 + .5 * v * k); return mark(out);
  }, fill(1), 5, sectors);
  const under = (d: number) => y - sqrt(max(0, C * C - d * d)), over = (d: number) => y + sqrt(max(0, C * C - d * d)), arch = (d: number) => sqrt(max(0, inner * inner - (d - foot) ** 2));
  const top = (d: number) => (d >= foot ? sky - D : pivot + arch(d)) - dent(d) * closed, deep = () => -6;
  const hole = filled < 1 && th > .02, X = !hole ? 0 : past ? C : sin(th) * C;
  for (const s of [-1, 1]) slab(a => s * lerp(X, 5, (.5 + .5 * a) ** 3), deep, top, 96);
  if (hole) {
    slab(a => X * sin(a * PI / 2), deep, under, 120);
    const tip = foot - inner, wide = tip * (1 - closed);
    if (past) for (const s of [-1, 1]) slab(a => s * lerp(wide, C, .5 + .5 * sin(a * PI / 2)),
      d => { const e = max(d, tip); return lerp(e < sin(th) * C ? pivot - arch(e) : over(e), over(d), closed); },
      d => lerp(top(max(d, tip)), sky - D - dent(d) * closed, closed), 96);
    if (filled > 0) b.skins.add((u, v, out) => { out.x = x + u * C; out.y = y + v * C; return mark(out); }, fill(filled), 5, 96);
  }

  for (let i = 0; i < 150; i++) {
    // Ribosomes, a large and a small part. What comes in pushes them aside.
    const r = .036 + .012 * at(i, 3); let px = -3.2 + 6.4 * at(i, 1) + .03 * wave(t * .5, i), py = level(px) - .24 - 1.5 * at(i, 2) + .03 * wave(t * .6, i + 50);
    const dx = px - x, dy = py - y, far = hypot(dx, dy) || 1, need = (W + .1) ** 2 - (max(0, y - sky) + .1) ** 2, k = hypot(far, sqrt(max(0, need * (1 - filled)))) / far;
    px = x + dx * k; py = min(y + dy * k, flat(px) - .1);
    if (past && py > pivot - .1 && abs(px - x) < foot + .1) px = x + sign(dx) * lerp(foot + .1, abs(px - x), closed);
    b.nuclei.put(px, py, .3 * (at(i, 4) - .5), r, .5, c.cell, 0, .85, at(i, 5) * 6 + .3 * wave(t * .4, i), .8);
    b.grains.put(px + cos(i) * r * .8, py + sin(i) * r * .8, .3 * (at(i, 4) - .5), r * .62, .45, c.cell);
  }
  // Proteins of the membrane, seated in it and carried along where it bends.
  for (let i = 0; i < 30; i++) {
    const px = -3 + 6 * at(i, 7) + .05 * wave(t * .2, i), d = abs(px - x), s = px < x ? -1 : 1, [lx, ly, slope] = d < foot ? line(d / foot * (wrap + bend) / whole, s) : [px, flat(px), 0];
    if (closed < 1) b.grains.put(lx, ly, 0, .022, .55 * (1 - closed), dim(c.spike, 1 - closed), 0, 1.7, slope);
    if (closed > 0) b.grains.put(px, flat(px), 0, .022, .55 * closed, dim(c.spike, closed), 0, 1.7, 0);
  }
  // Those that shape the pit gather under it.
  const coat = ease(th * 1.5) * (1 - closed);
  if (coat > .01) for (let i = 0; i < 18; i++) { const h = ((i + .5) / 18 * 2 - 1) * th, w = W + .05; b.grains.put(x + sin(h) * w, y - cos(h) * w, 0, .02, .5 * coat, dim(c.tail, 1 - closed), 0, 1.5, h); }
  return th;
}
/** The narrowest neck: the bend of the membrane there, and how high above it the ball sits when its two sides touch. */
const NECK = { bend: .07, end: (W: number, sky: number) => sky - .07 - sqrt((W + .07) ** 2 - .105 ** 2) };

/** Head of a phage: a faceted outline, rows of tiles, and the genome wound inside in layers. */
function head(b: Bench, x: number, y: number, a: number, r: number, tall: number, full: number, c: Paint, light: number, key: number) {
  const ca = cos(a), sa = sin(a);
  const facet = (e: number) => { const k = PI / 3, q = ((e % k) + k) % k - k / 2; return cos(k / 2) / cos(q); };
  const at = (e: number, m: number): [number, number] => {
    const q = facet(e) * m * r, u = cos(e) * q, v = sin(e) * q, w = u + sign(u) * r * (tall - 1) * min(1, abs(u) / (r * .5));
    return [x + ca * w - sa * v, y + sa * w + ca * v];
  };
  b.skins.add((u, v, out) => { const [px, py] = at(atan2(v, u), hypot(u, v)); out.x = px; out.y = py; return .2; }, { path: .5 * light, rim: .9 * light, edge: .09, ink: dim(c.shell, 2.2 * light), rimInk: dim(c.shell, .9 * light), rough: .25, grain: 22, sx: r, seed: key % 50 }, 9, 72);
  for (let ring = 1; ring <= 4; ring++) { const n = ring * 6; for (let i = 0; i < n; i++) { const [px, py] = at(TAU * i / n, ring * .235); b.grains.put(px, py, .12, r * .1, .16 * light, dim(c.shell, .5 * light), .75); } }
  // The genome leaves layer by layer, from the outermost.
  for (let k = 0; k < 6; k++) {
    const on = clamp(full * 6 - (5 - k)); if (on < .02) continue;
    b.threads.start(.5 * on * light, dim(c.dna, .9 * on * light));
    for (let i = 0; i <= 40; i++) { const [px, py] = at(TAU * i / 40, .82 - k * .13); b.threads.to(px, py, 0, .007); }
    b.threads.stop();
  }
}

/** One phage: 0..1 of `f` carries it from the water to the empty shell. */
function drawPhage(b: Bench, g: Genome, x: number, ground: number, f: number, t: number, id: number, c: Paint, inner: number) {
  const p = g.plan, kind = phageKind(g), key = keyOf(g), at = (k: number) => unitAt(key, id * 31 + k, 850), rows = phageRows(g), n = phageFibres(g);
  const r = .25 + .09 * p.size, tall = 1 + .55 * p.tall;
  const long = kind === 'plug' ? .15 : kind === 'whip' ? .8 + .3 * p.reach : .52 + .36 * p.reach, wide = kind === 'spring' ? .052 + .024 * p.flare : .03;
  const land = ease((f - .12) / .14), stand = ease((f - .24) / .16), fire = kind === 'spring' ? ease((f - .46) / .018) : ease((f - .46) / .05);
  const empty = ease((f - .5) / .24), leave = ease((f - .86) / .13), light = ease(f / .05) * (1 - ease((f - .95) / .05));
  const walk = (1 - stand) * land;
  const length = kind === 'spring' ? long * (1 - .56 * fire) : long;
  const clear = kind === 'plug' ? .045 : .05 + .02 * (1 - fire);
  // Base plate: comes down, wanders on its fibres, stands.
  const bx = x + (1 - land) * (at(1) - .5) * 1.8 + walk * .16 * sin(t * 1.3 + id) + leave * (at(2) - .5) * .5;
  const by = ground + clear + (1 - land) * (1 + .9 * at(3)) + walk * .1 * (1 + sin(t * 2.1 + id)) + leave * 1.7;
  const a = PI / 2 + (1 - stand) * (1.1 * (at(4) - .5) + .35 * sin(t * .9 + id * 2)) + leave * (at(5) - .5) + .03 * sin(t * 2.3 + id) * (1 - leave);
  const bend = (kind === 'whip' ? .42 : .06) * (sin(t * 1.1 + id) * .7 + .5 * (1 - stand) * (at(6) > .5 ? 1 : -1));
  const axis = (s: number): [number, number, number] => { const q = a + bend * s / long, m = a + bend * s / long * .5; return [bx + cos(m) * s, by + sin(m) * s, q]; };
  const [hx, hy, ha] = axis(length + r * tall * .93);
  // Hollow tube, driven through the envelope when the sheath shortens.
  const drive = kind === 'spring' ? fire * long * .5 : kind === 'plug' ? fire * .3 : fire * .1;
  b.threads.start(.7 * light, dim(c.tail, 1.1 * light)); for (let i = 0; i <= 16; i++) { const [px, py] = axis(lerp(-drive, length, i / 16)); b.threads.to(px, py, 0, .014); } b.threads.stop();
  if (kind !== 'plug') for (let i = 0; i < rows; i++) {
    const [px, py, q] = axis((i + .5) / rows * length), w = wide * (1 + .5 * (kind === 'spring' ? fire : 0));
    b.grains.put(px, py, .05, w, .6 * light, dim(c.tail, light), .15, min(.9, .48 * length / rows / w * 1.5), q + PI / 2);
    if (kind === 'spring') for (const s of [-1, 1]) b.grains.put(px - sin(q) * w * s * .8, py + cos(q) * w * s * .8, .05, w * .36, .5 * light, dim(c.tail, 1.2 * light));
  } else for (let i = 0; i < 4; i++) { const [px, py, q] = axis(i * .045); b.grains.put(px, py, .05, .085 - .014 * abs(i - 2.4), .5 * light, dim(c.tail, light), .2, .32, q + PI / 2); }
  // Collar, whiskers and base plate.
  { const [px, py, q] = axis(length); b.grains.put(px, py, .06, wide * 1.7, .7 * light, dim(c.spike, light), 0, .28, q + PI / 2); }
  { const [px, py, q] = axis(0); b.grains.put(px, py, .06, wide * (2 + .5 * fire), .8 * light, dim(c.spike, light), .1, .34, q + PI / 2); }
  for (let i = 0; i < n; i++) {
    const side = (i + .5) / n * 2 - 1, step = sign(side) * (.3 + .7 * abs(side)), reach = (.3 + .16 * p.skirt) * (kind === 'plug' ? .6 : 1);
    // In the water the fibres are folded up along the tail and flail; on the wall each foot takes its own steps.
    const probe = .5 + .5 * sin(t * (2.2 + at(8)) + i * 2.4), lift = walk * .16 * max(0, sin(t * 2.6 + i * 2.1));
    const fx = bx + step * reach + walk * .07 * sin(t * 2.6 + i * 2.1), fy = ground + .02 + lift;
    const [ux, uy] = [bx + cos(a) * .25 * probe + step * reach * (.7 + .4 * probe) * sin(a), by + sin(a) * .25 * probe + .08 * sin(t * 3 + i)];
    const grip = land * (1 - leave), ex = lerp(ux, fx, grip), ey = lerp(uy, fy, grip);
    const kx = (bx + ex) / 2 + step * .05, ky = max(by, ey) + (.17 + .08 * at(9)) * (1 - .35 * fire);
    b.threads.start(.5 * light, dim(c.spike, .8 * light)); for (const [px, py] of [[bx, by], [lerp(bx, kx, .5), lerp(by, ky, .54)], [kx, ky], [lerp(kx, ex, .5), lerp(ky, ey, .46)], [ex, ey]]) b.threads.to(px, py, side * .1, .0085); b.threads.stop();
    b.grains.put(kx, ky, side * .1, .014, .5 * light, dim(c.spike, light)); b.grains.put(ex, ey, side * .1, .018, .6 * light, dim(c.spike, light));
  }
  head(b, hx, hy, ha, r, tall, 1 - empty, c, light, key + id);
  if (fire > .5 && empty > 0) {
    // The genome in the host: it runs in along the tube and coils up below.
    const fade = 1 - ease((f - .9) / .1), m = floor(150 * empty) + 2;
    const [tx, ty] = axis(-drive), sx = leave > 0 ? x : tx, sy = leave > 0 ? ground + clear - drive : ty;
    b.threads.start(.5 * fade, dim(c.dna, 1.1 * fade)); if (leave <= 0) { const [px, py] = axis(length); b.threads.to(px, py, 0, .007); }
    b.threads.to(sx, sy, 0, .007);
    for (let i = 1; i < m; i++) {
      // The strand feeds in from the tip, so what entered first lies deepest.
      const q = i / 150, e = (i - m) * .33 + id, w = .36 * ease(q * 5);
      b.threads.to(sx + w * (sin(e * 1.0 + t * .25) * .7 + sin(e * .37 + 1) * .5), sy - inner * ease(q * 4) * .7 - .28 * q - w * .55 * (1 + cos(e * .83 + t * .2)) * .6, .1 * sin(e), .007);
    }
    b.threads.stop();
  }
}

export function phagi(g: Genome): Life {
  const p = g.plan, key = keyOf(g), c = paint(g), kind = phageKind(g), period = 30, bowed = .05 + .1 * p.curve;
  let t = 0;
  const others = 2 + floor(2.99 * p.flare);
  const level = (x: number) => -.62 - bowed * x * x * .8 + .012 * sin(x * 5 + t * .6);
  return {
    light: tomogram(g), span: .24 + .06 * p.size, motus: kind === 'whip' ? ['Lands and lets its genome run in', 'Atterra e lascia scorrere il genoma'] : ['Lands, fires, injects', 'Atterra, scatta, inietta'],
    company: { ...quiet, still: false }, spread: .07,
    centre(out) { out.x = .1; out.y = level(0) + .4; },
    step(dt) { t += dt; },
    draw(b) {
      host(b, key, t, level, c, 2);
      const f = (t / period + .16) % 1, turn = floor(t / period + .16);
      for (let i = 1; i <= others; i++) {
        const x = (i % 2 ? 1 : -1) * (.95 + .72 * floor((i - 1) / 2) + .15 * unitAt(key, i, 860));
        drawPhage(b, g, x, level(x), (t / (period * 1.25) + unitAt(key, i, 861)) % 1, t, i + 1, c, .17);
      }
      const x = .1 * sin(turn * 2.4); drawPhage(b, g, x, level(x), f, t, 1, c, .17);
    },
  };
}

/** The vertices of an icosahedron whose faces are cut in n: one tile for each. */
function lattice(n: number) {
  const phi = (1 + sqrt(5)) / 2, v: number[][] = [];
  for (const s of [-1, 1]) for (const q of [-phi, phi]) v.push([0, s, q], [s, q, 0], [q, 0, s]);
  const near = (a: number[], b: number[]) => abs(hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - 2) < .01;
  const seen = new Map<string, { x: number; y: number; z: number; five: boolean }>();
  for (let i = 0; i < 12; i++) for (let j = 0; j < i; j++) for (let k = 0; k < j; k++) {
    if (!near(v[i], v[j]) || !near(v[j], v[k]) || !near(v[i], v[k])) continue;
    for (let a = 0; a <= n; a++) for (let c = 0; a + c <= n; c++) {
      const d = n - a - c, q = [0, 1, 2].map(m => (v[i][m] * a + v[j][m] * c + v[k][m] * d) / n), l = hypot(q[0], q[1], q[2]);
      // Between the flat faces and the round sphere, as real shells are.
      const m = lerp(1 / 1.902, 1 / l, .55);
      seen.set(q.map(w => Math.round(w * 1000)).join(), { x: q[0] * m, y: q[1] * m, z: q[2] * m, five: a === n || c === n || d === n });
    }
  }
  return [...seen.values()];
}

/** A shell and what it does: slips into a cell, puts itself together, or wears a coat of spikes. */
export function capsida(g: Genome): Life {
  const p = g.plan, kind = capsidKind(g), key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 870 + k), c = paint(g), tiles = lattice(capsidOrder(g));
  const R = (kind === 'puzzle' ? .6 : .4) * (.92 + .16 * p.size), pitch = R * 1.18 / capsidOrder(g), stalk = R * (.24 + .3 * p.reach), buds = p.skirt > .5;
  const period = kind === 'puzzle' ? 34 : 38, spikes = kind === 'crown' ? crownSpikes(g) : 0;
  let t = 0;
  const q = { x: 0, y: 0, z: 0 };
  const turn = (v: { x: number; y: number; z: number }, a: number, e: number) => {
    const x = v.x * cos(a) + v.z * sin(a), z = v.z * cos(a) - v.x * sin(a); q.x = x; q.y = v.y * cos(e) - z * sin(e); q.z = v.y * sin(e) + z * cos(e);
  };
  function shell(b: Bench, x: number, y: number, r: number, a: number, e: number, light: number, apart: (i: number) => number, core: number) {
    const breath = 1 + .025 * sin(t * 1.3);
    if (core > 0) {
      b.nuclei.put(x, y, 0, r * .74, .5 * core * light, dim(c.dna, .35 * core * light), 0, 1, a, 1);
      for (let k = 0; k < 3; k++) { b.threads.start(.35 * core * light, dim(c.dna, .8 * core * light)); for (let i = 0; i <= 140; i++) { const f = i / 140, h = f * TAU * 2.6 + t * .12, w = r * .6 * sin(f * TAU * (1.5 + k * .37) + k * 2 + t * .1); b.threads.to(x + cos(h + k * 2.1) * w, y + sin(h + k * 2.1) * w, 0, .0065); } b.threads.stop(); }
    }
    tiles.forEach((v, i) => {
      const away = apart(i); turn(v, a, e);
      const m = r * breath * (1 + away * (1.1 + 2.4 * at(i, 1))), stray = away * .5, px = x + q.x * m + stray * wave(t * .4, i), py = y + q.y * m + stray * wave(t * .37, i + 40), near = .55 + .45 * q.z;
      const side = sqrt(max(.12, lerp(q.z * q.z, 1, clamp(away * 2)))), face = atan2(q.y, q.x) + (away ? away * (t * .6 + i) : 0), k = light * near * (1 - .35 * away);
      // Each tile is a cup of five or six lobes seen at its own slant.
      const lobes = v.five ? 5 : 6, w = pitch * .52;
      for (let j = 0; j < lobes; j++) { const h = TAU * j / lobes + a, u = cos(h) * w * .62 * side, s = sin(h) * w * .62; b.grains.put(px + cos(face) * u - sin(face) * s, py + sin(face) * u + cos(face) * s, q.z * .3, w * .46, .4 * k, dim(v.five ? c.spike : c.shell, .8 * k), .7); }
      if (v.five && !spikes && away < .5) {
        const len = stalk * (1 - away) * (1 + .06 * sin(t * 2 + i)), sway = .12 * sin(t * 1.7 + i * 2), ex = px + (q.x - q.y * sway) * len, ey = py + (q.y + q.x * sway) * len, l = k * (1 - away * 2);
        b.threads.start(.5 * l, dim(c.spike, .8 * l)); b.threads.to(px, py, q.z * .3, .013); b.threads.to((px + ex) / 2 - q.y * sway * len * .1, (py + ey) / 2, q.z * .3, .009); b.threads.to(ex, ey, q.z * .3, .009); b.threads.stop();
        b.grains.put(ex, ey, q.z * .3, buds ? .02 : .034, .6 * l, dim(c.spike, l), 0, buds ? 1 : 1.5, atan2(q.x, -q.y));
        if (buds) for (let j = 0; j < 5; j++) { const h = TAU * j / 5 + t * .5 + i; b.grains.put(ex + cos(h) * .032, ey + sin(h) * .032, q.z * .3, .015, .5 * l, dim(c.spike, l)); }
      }
    });
  }
  /** Envelope with club-shaped spikes that swing on their hips. Up to the angle `lost` from below it is one with the membrane of the cell, and no spike reaches under the `ground`. */
  function coat(b: Bench, x: number, y: number, r: number, a: number, light: number, lost = 0, ground = -9) {
    const bare = (dx: number, dy: number) => lost ? ease((acos(-dy / (hypot(dx, dy) || 1)) - lost) / .3) : 1;
    bilayer(b, 120, f => { const h = TAU * f, w = r * (1 + .025 * sin(3 * h + t * .7) + .015 * sin(5 * h - t)); return [x + cos(h) * w, y + sin(h) * w]; }, c.lipid, .018, light, f => bare(cos(TAU * f), sin(TAU * f)));
    for (let i = 0; i < spikes; i++) {
      const z = 1 - 2 * (i + .5) / spikes, k = sqrt(1 - z * z), h = i * 2.39996; turn({ x: k * cos(h), y: k * sin(h), z }, a, .4);
      const len = .13 + .08 * p.reach, l = light * (.55 + .45 * q.z) * bare(q.x, q.y) * ease((y + q.y * (r * 1.03 + len) - ground + .05) / .06), hip = .25 * wave(t * .9, i), dx = q.x - q.y * hip, dy = q.y + q.x * hip, sx = x + q.x * r * 1.03, sy = y + q.y * r * 1.03;
      b.threads.start(.5 * l, dim(c.spike, .8 * l)); b.threads.to(sx, sy, q.z * .3, .011); b.threads.to(sx + dx * len, sy + dy * len, q.z * .3, .011); b.threads.stop();
      for (let j = 0; j < 3; j++) { const m = TAU * j / 3 + i + a; b.grains.put(sx + dx * len + cos(m) * .022, sy + dy * len + sin(m) * .022, q.z * .3, buds ? .03 : .024, .5 * l, dim(c.spike, .9 * l)); }
    }
  }
  return {
    light: tomogram(g), span: kind === 'puzzle' ? .11 + .04 * p.size : .16 + .06 * p.size,
    motus: kind === 'puzzle' ? ['Assembles itself', 'Si assembla da solo'] : kind === 'crown' ? ['Buds from the cell', 'Gemma dalla cellula'] : ['Slips into the cell', 'Scivola nella cellula'],
    company: quiet, spread: .07,
    centre(out) { out.x = 0; out.y = 0; },
    step(dt) { t += dt; },
    draw(b) {
      const f = (t / period + .24) % 1, a = t * .22, e = .5 + .3 * sin(t * .13);
      if (kind === 'puzzle') {
        // Tiles wander in, click into place round a core, hold and breathe, then let go.
        const built = f < .55 ? ease(f / .5) : 1 - ease((f - .88) / .12);
        shell(b, .04 * sin(t * .3), .04 * cos(t * .23), R, a, e, 1, i => 1 - ease((built * 1.35 - at(i, 3) * .85) / .5), built);
        for (let i = 0; i < 4; i++) { const x = (i % 2 ? 1 : -1) * (1.4 + .5 * at(i, 5)), y = (i < 2 ? 1 : -1) * (.5 + .5 * at(i, 6)) + .06 * wave(t * .3, i), s = clamp(.35 + .7 * sin(t * .13 + i * 1.7)); shell(b, x, y, R * .8, a * .8 + i, i, .42, j => 1 - ease((s * 1.35 - at(j + i * 50, 3) * .85) / .5), s); }
        return;
      }
      const reach = R + (kind === 'crown' ? .16 : stalk), base = -.1;
      // One way in, the other way out: the same wrapping played in the opposite order.
      const g0 = kind === 'crown' ? 1 - f : f, touch = ease((g0 - .06) / .2), sink = ease((g0 - .3) / .3), cut = ease((g0 - .6) / .05), deep = ease((g0 - .65) / .3), light = ease(g0 / .05) * (1 - ease((g0 - .95) / .05));
      const wrap = kind === 'crown' ? R : reach + .02, x = (1 - touch) * .7 * (at(1) - .5) + .02 * sin(t);
      const level = (px: number) => base - .02 * px * px + .01 * sin(px * 4 + t * .7);
      const y = lerp(lerp(1.5, base + reach, touch), NECK.end(wrap, level(x)), sink) - deep * .42;
      const gone = ease((g0 - .86) / .08), vesicle = kind === 'guest' ? cut * (1 - gone) : 0;
      if (vesicle > .02) bilayer(b, 120, k => { const h = TAU * k, w = wrap * (1 + .03 * cut * sin(3 * h + t)); return [x + cos(h) * w, y + sin(h) * w]; }, c.lipid, .02, vesicle);
      const inside = ease((g0 - .84) / .12);
      const held = cell(b, key, t, c, { x, y, round: wrap, level, closed: cut, filled: kind === 'guest' ? gone : cut, dip: .05 * (1 - deep) });
      if (kind === 'guest') shell(b, x, y, R, a * (1 - sink), e, light, i => inside * (.25 + .5 * at(i, 4)), 1 - inside * .4);
      else { const worn = light * (1 - cut); if (worn > .01) coat(b, x, y, R, a, worn, held, level(x)); b.nuclei.put(x, y, 0, R * .66, .5 * light, dim(c.dna, .4 * light), 0, .94, a, 1); for (let i = 0; i < 26; i++) { const h = i * 2.4 + a * .5, w = R * .62 * sqrt((i + .5) / 26); b.grains.put(x + cos(h) * w, y + sin(h) * w, 0, .035, .5 * light, dim(c.dna, .8 * light), .3); } }
      for (let i = 0; i < 2; i++) { const px = (i ? 1 : -1) * (1.25 + .3 * at(i, 7)) + .05 * wave(t * .3, i), py = .75 + .35 * at(i, 8) + .06 * wave(t * .4, i + 3); if (kind === 'guest') shell(b, px, py, R * .92, a + i * 2, i + .5, .5, () => 0, 1); else { coat(b, px, py, R * .92, a + i, .5); b.nuclei.put(px, py, 0, R * .6, .25, dim(c.dna, .25), 0, .94, a, 1); } }
    },
  };
}
/** After the lemon-shaped viruses of hot springs, whose tails grow in the water, far from any cell. */
export function fusiformia(g: Genome): Life {
  const p = g.plan, kind = spindleKind(g), key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 890 + k), c = paint(g), { ribs, beads } = spindleRelief(p), { paired, strands } = spindleTails(p);
  const L = (kind === 'grower' ? .5 : .27) * (.9 + .25 * p.tall), girth = L * (.36 + .3 * p.flare), twist = (p.curve < .5 ? -1 : 1) * (.8 + 2 * p.whorl), sharp = .75 + .6 * p.skirt, bodies = kind === 'rosette' ? rosetteBodies(g) : 6;
  let t = 0;
  const tail = (id: number, size: number, grow: number, own = 1) => (.3 + .85 * p.reach) * size * grow * (kind === 'grower' ? 1.1 : .8) * (1 + own * .5 * (at(id, 28) - .5));
  // No two are the same: length, girth, which end is fuller, how pointed, how bent. `own` is how much of that a body shows.
  const longer = (id: number, own = 1) => 1 + own * .34 * (at(id, 20) - .5);
  function lemon(b: Bench, x: number, y: number, z: number, a: number, grow: number, light: number, id: number, size = 1, own = 1) {
    const some = (k: number) => own * 2 * (at(id, k) - .5), l = L * size * longer(id, own), fat = girth * size * (1.12 - .2 * grow) * (1 + .24 * some(21)), ca = cos(a), sa = sin(a), spin = t * .5 + id + 2 * some(26);
    const fuller = .2 * some(22), tip = 1 + .28 * some(23), wide = (u: number) => fat * max(0, 1 - u * u) ** (sharp * tip) * (1 + fuller * u + own * .035 * sin(u * 5 + id * 2)) + (paired || u < 0 ? .02 : .02 * sqrt(max(0, 1 - u ** 12)));
    const bend = .1 * sin(t * .6 + id) + .22 * some(24), place = (u: number, v: number): [number, number] => { const w = v + bend * l * (u * u - .3); return [x + ca * u * l - sa * w, y + sa * u * l + ca * w]; };
    b.skins.add((u, v, out) => { const k = sqrt(max(1e-6, 1 - u * u)); const [px, py] = place(u, wide(u) * v / k * min(1, k * 6)); out.x = px; out.y = py; return wide(u); },
      { path: 1.4 * light, rim: .7 * light, edge: .1, ink: dim(c.shell, 1.1 * light), rimInk: dim(c.shell, .7 * light), rough: .2, grain: 20, sx: l, sy: fat, seed: id }, 9, 72);
    for (let i = 0; i < ribs; i++) for (let j = 0; j < beads; j++) {
      const u = 1.8 * (j + .5 * (i % 2)) / beads - .9, h = TAU * i / ribs + twist * u + spin, near = cos(h); if (near < -.2) continue;
      const [px, py] = place(u, wide(u) * sin(h) * .96), w = max(.007, wide(u) * TAU / ribs * .3) * size ** .3;
      b.grains.put(px, py, z + .1 * near, w, .32 * light * (.3 + near), dim(i % 3 ? c.shell : c.tail, .9 * light * (.3 + near)), .2, .75, a);
    }
    // Core, and the genome wound along it.
    b.threads.start(.4 * light, dim(c.dna, .8 * light)); for (let i = 0; i <= 150; i++) { const u = i / 75 - 1, e = u * 27 * (1 + .12 * some(25)) + spin, [px, py] = place(u * .8 + .035 * cos(e), wide(u * .8) * .5 * sin(e)); b.threads.to(px, py, z + .05 * cos(e), .007, .75 + .25 * cos(e)); } b.threads.stop(true);
    for (const s of paired ? [-1, 1] : [-1]) {
      const [rx, ry] = place(s, 0), reach = tail(id, size, grow, own) * (s < 0 ? 1 : 1 + .4 * some(27)), dir = a + (s < 0 ? PI : 0) + s * bend * 1.4; b.grains.put(rx, ry, z, .034 * size, .7 * light, dim(c.spike, light), 0, .8, a);
      // A hollow tube first, frayed into filaments at the growing end.
      const m = 30, tx: number[] = [], ty: number[] = [], th: number[] = []; let px = rx, py = ry;
      for (let i = 0; i <= m; i++) { const f = i / m, h = dir + (.5 * sin(f * 3.4 - t * 1.1 + id + s) + .28 * sin(f * 7 + t * .8)) * f; tx.push(px); ty.push(py); th.push(h); px += cos(h) * reach / m; py += sin(h) * reach / m; }
      for (const q of [-1, 1]) { b.threads.start(.55 * light, dim(c.tail, light)); for (let i = 0; i <= m; i++) { const w = .018 * size; b.threads.to(tx[i] - sin(th[i]) * w * q, ty[i] + cos(th[i]) * w * q, z, .008 * size); } b.threads.stop(); }
      for (let i = 1; i < m; i += 2) b.grains.put(tx[i], ty[i], z, .017 * size, .3 * light, dim(c.tail, .7 * light), 0, .5, th[i] + PI / 2);
      for (let k = 0; k < strands; k++) {
        const v = (k / max(1, strands - 1) - .5) * 1.5, len = (.08 + .2 * p.fringe) * size * (.4 + .6 * grow); b.threads.start(.45 * light, dim(c.spike, .9 * light));
        for (let i = 0; i <= 10; i++) { const f = i / 10, h = th[m] + v * ease(f * 1.4) + .4 * f * sin(t * 1.9 + k * 2 + id); b.threads.to(px + cos(h) * len * f, py + sin(h) * len * f, z, .007 * (1 - .5 * f)); } b.threads.stop();
        const h = th[m] + v + .4 * sin(t * 1.9 + k * 2 + id); b.grains.put(px + cos(h) * len, py + sin(h) * len, z, .012, .5 * light, dim(c.spike, light));
      }
    }
  }
  return {
    light: tomogram(g), span: (kind === 'grower' ? .22 : .4) + .1 * p.size, motus: kind === 'grower' ? ['Grows its tails in open water', 'Allunga le code in acqua libera'] : kind === 'rosette' ? ['Clings to a droplet of membrane', 'Si aggrappa a una goccia di membrana'] : ['Drifts in a loose shoal', 'Deriva in un banco sparso'],
    company: { ...quiet, specks: 90 }, spread: .07, centre(out) { out.x = out.y = 0; }, step(dt) { t += dt; },
    draw(b) {
      if (kind === 'grower') {
        const f = (t / 32 + .3) % 1, grow = .06 + .94 * ease((f - .05) / .55) * (1 - ease((f - .92) / .08));
        for (let i = 0; i < 3; i++) lemon(b, [1.65, -1.6, 1.2][i] + .08 * wave(t * .2, i), [.8, .62, -1.02][i] + .06 * wave(t * .24, i + 4), .8, at(i, 1) * TAU + t * .05, at(i, 2), .4, i + 5, .62);
        lemon(b, .05 * wave(t * .3, 1), .05 * wave(t * .27, 5), 0, .5 + .8 * (p.rise - .5) + .15 * sin(t * .22), grow, 1, 1, 1, 0);
      } else if (kind === 'rosette') {
        const r = .2 + .08 * p.size, a0 = t * .06; bilayer(b, 70, f => { const h = TAU * f, w = r * (1 + .05 * sin(3 * h + t * .6) + .03 * sin(5 * h - t * .8)); return [cos(h) * w, sin(h) * w]; }, c.lipid);
        for (let i = 0; i < 12; i++) b.grains.put(r * .6 * wave(t * .2, i), r * .6 * wave(t * .22, i + 20), 0, .025, .45, c.cell);
        for (let i = 0; i < bodies; i++) {
          // Each one lets go now and then, swings out and finds its place again.
          const loose = ease(sin(t * .19 + i * 2.1) * 5 - 3.9), a = a0 + TAU * (i + .3 * (at(i, 29) - .5)) / bodies + .14 * wave(t * .5, i), d = r + L * (.45 + longer(i)) + .4 * loose; lemon(b, cos(a) * d, sin(a) * d, .1 * sin(i * 2), a + loose * .7 * sin(t + i), .22 + .3 * loose, 1, i);
        }
      } else for (let i = 0; i < 9; i++) {
        const z = i < 4 ? .06 * i : .5 + .1 * i, w = (q: number, m: number) => ((q % (2 * m)) + 2 * m) % (2 * m) - m;
        lemon(b, w((at(i, 4) + i * .618) * 4.4 + t * .035 * (.6 + at(i, 5)), 2.2), w((at(i, 6) + i * .382) * 2.8 + .1 * wave(t * .3, i), 1.4), z, at(i, 7) * TAU + .4 * wave(t * .14, i), .35 + .4 * at(i, 8) + .15 * sin(t * .3 + i), i < 4 ? 1 : .42, i, i < 4 ? 1.15 : .9);
      }
    },
  };
}
