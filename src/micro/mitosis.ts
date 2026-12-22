import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { chromosomes, pondKind } from '../genome/microKinds';
import { TAU, atan2, clamp, cos, ease, hypot, ink, keyOf, lerp, max, min, PI, sin, sqrt, walk, wave, type Bench, type Life } from './life';
import { dim } from './lobata';

/** m runs from 0 to 1 through a division, and is negative at rest. */
interface Cell { x: number; y: number; a: number; age: number; rest: number; m: number; r: number; id: number; light: number; apart: number }
interface Site { x: number; y: number; r: number; cell: Cell; twin: number; furrow: number }
const RAYS = 40, COS = Array.from({ length: RAYS }, (_, k) => cos(TAU * k / RAYS)), SIN = Array.from({ length: RAYS }, (_, k) => sin(TAU * k / RAYS));
const span = (m: number, a: number, b: number) => ease((m - a) / (b - a));

/**
 * Living cells stained for their chromosomes, their microtubules and the skin of actin under the membrane.
 * Cells push each other as soap bubbles do; one that divides rounds up, sorts its chromosomes on a spindle,
 * pulls them apart and is cut in two by a tightening ring.
 */
export function mitotica(g: Genome): Life {
  const p = g.plan, kind = pondKind(g, 'mitosis'), key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1400 + k), random = walk(key ^ 0x6d17), pairs = chromosomes(g);
  const egg = kind === 'egg', close = kind === 'spindle', gland = kind === 'sheet' && p.gap < .32, size = close ? .98 + .16 * p.size : gland ? .3 + .07 * p.size : .24 + .22 * p.size, shellR = 1.12 + .12 * p.size, lasts = egg ? 13 : close ? 52 : 46;
  const h = g.palette.hue, choice = [[250, 145, 15], [190, 325, 75], [215, 60, 330], [165, 300, 45], [285, 130, 60]][Math.floor(h / 72) % 5];
  // A gland is a ring of cells round a hollow. Some preparations show the net of tubules, others the mitochondria.
  const hollow = gland ? .2 + .5 * p.flare : 0, outer = gland ? hollow + size * (p.reach > .6 ? 3.5 : 1.95) : 9, powered = kind !== 'egg' && p.rise > .5; let most = 0;
  const dna = ink(.72, .17, choice[0]), tubule = ink(.78, .18, choice[1]), skin = ink(.7, .19, choice[2]), white = ink(.96, .04, choice[0]);
  let t = 0, id = 0, cells: Cell[] = [], fade = 1, hush = 0;
  const born = (x: number, y: number, r: number, rest: number, light = 1): Cell => ({ x, y, a: PI * random(), age: 0, rest, m: -1, r, id: id++, light, apart: 0 });
  const wait = () => egg ? 3.2 + .7 * random() : close ? 11 + 6 * random() : 30 + 300 * random();
  function start() {
    cells = [];
    if (egg) { cells.push(born(0, 0, shellR * .93, 4)); return; }
    const step = size * 1.72; for (let j = -7; j <= 7; j++) for (let i = -8; i <= 8; i++) { const x = (i + .5 * (j & 1)) * step + (random() - .5) * step * .95, y = j * step * .87 + (random() - .5) * step * .95; const d = hypot(x, y); if (gland ? d > hollow + size * .6 && d < outer - size * .55 : d < (close ? 2.9 : 2.75)) cells.push(born(x, y, size * (.78 + .44 * random()), wait())); }
    // Something is already going on when the shutter opens.
    cells.sort((a, b) => hypot(a.x, a.y) - hypot(b.x, b.y)); cells[0].m = close ? .12 : .3; most = cells.length + 1; if (!gland) { cells[0].x *= .3; cells[0].y *= .3; } if (!close) { for (const [i, m] of gland ? [[4, .55]] : [[4, .55], [9, .02], [14, .7]]) if (cells[i]) cells[i].m = m; }
  }
  // The eye stays with one division to its end, then moves on slowly to another.
  let star = {} as Cell, leaving: Cell | null = null; const eye = { x: 0, y: 0 }, sites: Site[] = [];
  function gather() {
    sites.length = 0;
    for (const c of cells) {
      const cut = c.m > .62;
      if (!cut) { sites.push({ x: c.x, y: c.y, r: c.r * (1 - .1 * span(c.m, 0, .2)), cell: c, twin: -1, furrow: 0 }); continue; }
      const d = c.apart, n = sites.length, r = c.r * lerp(1, .8, span(c.m, .62, .95)), f = span(c.m, .74, .9);
      for (const s of [-1, 1]) sites.push({ x: c.x + s * cos(c.a) * d, y: c.y + s * sin(c.a) * d, r, cell: c, twin: s < 0 ? n + 1 : n, furrow: f });
    }
  }
  function live(dt: number) {
    t += dt;
    for (const c of [...cells]) {
      c.age += dt;
      if (c.m < 0) { if (c.age > c.rest && cells.filter(k => k.m >= 0).length < (egg ? 99 : close ? 2 : gland ? 3 : 7)) { c.m = 0; } }
      else {
        c.m += dt / lasts; c.apart = c.r * (.02 + .74 * span(c.m, .62, .92));
        if (c.m >= 1) {
          const r = c.r * (egg ? .795 : .82); const pair = [-1, 1].map(s => { const k = born(c.x + s * cos(c.a) * c.apart, c.y + s * sin(c.a) * c.apart, r, wait(), c.light); k.a = c.a + PI / 2 + (random() - .5) * .7; return k; }); cells.splice(cells.indexOf(c), 1, ...pair);
        }
      }
      // Daughters of a tissue grow back; those of an egg do not.
      if (!egg && c.m < 0 && c !== leaving) c.r += (size * (.8 + .42 * unitAt(key, c.id, 1420)) - c.r) * dt * .09;
      c.x += .006 * wave(t * .3, c.id) * dt; c.y += .006 * wave(t * .27, c.id + 40) * dt;
    }
    gather();
    for (let k = 0; k < 2; k++) for (let i = 0; i < sites.length; i++) {
      const a = sites[i];
      for (let j = 0; j < i; j++) {
        const b = sites[j]; if (a.cell === b.cell) continue; const want = (a.r + b.r) * .9, dx = a.x - b.x, dy = a.y - b.y; if (dx > want || dx < -want || dy > want || dy < -want) continue;
        const d = hypot(dx, dy) || 1e-3; if (d > want) continue; const f = (want - d) / d * min(.4, dt * 2.6);
        push(a, dx * f * .5, dy * f * .5); push(b, -dx * f * .5, -dy * f * .5);
      }
      if (gland) { const d = hypot(a.x, a.y) || 1e-3, want = clamp(d, hollow + a.r * .8, max(hollow + a.r * .8, outer - a.r * .86)), f = (want - d) / d * min(.6, dt * 5); push(a, a.x * f, a.y * f); }
      if (egg) { const d = hypot(a.x, a.y), room = shellR - a.r * .97; if (d > room && d > 0) { const f = (room - d) / d * min(.6, dt * 5); push(a, a.x * f, a.y * f); } }
    }
    if (gland) {
      // When the ring is full, one resting cell shrinks and leaves it.
      if (!leaving && cells.length > most) leaving = cells.filter(c => c.m < 0 && c.age > 9).sort((a, b) => b.age - a.age)[0] ?? null;
      if (leaving) { leaving.r -= dt * size * .11; leaving.light = clamp((leaving.r / size - .2) / .4); if (leaving.r < size * .2) { cells.splice(cells.indexOf(leaving), 1); leaving = null; } }
      if (star.m < 0 || !cells.includes(star)) star = cells.reduce((a, b) => score(b) > score(a) ? b : a);
      eye.x += (star.x - eye.x) * dt * .35; eye.y += (star.y - eye.y) * dt * .35;
    } else if (!egg) {
      // The sheet slides so that the cell worth watching comes to the middle.
      if (star.m < 0 || !cells.includes(star)) star = cells.reduce((a, b) => score(b) > score(a) ? b : a);
      const k = dt * .16, dx = star.x * k, dy = star.y * k; for (const c of cells) { c.x -= dx; c.y -= dy; }
      eye.x += (star.x - eye.x) * dt * .35 - dx; eye.y += (star.y - eye.y) * dt * .35 - dy;
      cells = cells.filter(c => hypot(c.x, c.y) < 3.7);
      // Cells arrive at the edge, out of sight, where there is room.
      if (random() < dt * 5) { const a = TAU * random(), r = 2.9 + .5 * random(), x = r * cos(a), y = r * sin(a); if (cells.every(c => hypot(c.x - x, c.y - y) > size * 1.45)) cells.push(born(x, y, size, wait())); }
    } else {
      const done = cells.length >= 32; if (done) { hush += dt; for (const c of cells) if (c.m < 0) c.age = 0; }
      if (hush > 9) { fade -= dt * .7; if (fade <= 0) { hush = 0; start(); } } else fade = min(1, fade + dt * .7);
    }
  }
  const score = (c: Cell) => (c.m >= 0 ? 2 - Math.abs(c.m - .5) : 0) - hypot(c.x, c.y) * 1.1;
  const push = (s: Site, dx: number, dy: number) => {
    const c = s.cell; c.x += dx; c.y += dy;
    if (s.twin >= 0) { const ox = s.x - c.x, oy = s.y - c.y, l = max(.02, ox * ox + oy * oy); c.a += clamp((ox * dy - oy * dx) / l, -.02, .02) * .5; }
    s.x += dx; s.y += dy; if (s.twin >= 0) { sites[s.twin].x += dx; sites[s.twin].y += dy; }
  };
  start(); star = cells[0]; const ahead = egg ? 60 + 900 * at(3) : 240; for (let i = 0; i < ahead; i++) { const was = cells.map(c => c.m); live(egg ? .05 : .04); if (!egg) cells.forEach((c, k) => { if (k < was.length && was[k] >= 0 && c.m > was[k]) c.m = was[k]; }); }

  const edge = new Float32Array(RAYS), bx = new Float32Array(RAYS), by = new Float32Array(RAYS);
  function outline(i: number) {
    const s = sites[i], near: number[] = []; for (let j = 0; j < sites.length; j++) if (j !== i && j !== s.twin && (sites[j].x - s.x) ** 2 + (sites[j].y - s.y) ** 2 < ((s.r + sites[j].r) * 1.16) ** 2) {
      // The straight wall between two cells, nearer to the smaller one.
      const n = sites[j], x = n.x - s.x, y = n.y - s.y, d2 = x * x + y * y; near.push(x, y, d2 * clamp(.5 + (s.r * s.r - n.r * n.r) / (2 * d2), .25, .75));
    }
    const twin = s.twin >= 0 ? sites[s.twin] : s, d = hypot(twin.x - s.x, twin.y - s.y) || 1e-3, ux = (twin.x - s.x) / d, uy = (twin.y - s.y) / d;
    for (let k = 0; k < RAYS; k++) {
      const c = COS[k], q = SIN[k]; let r = s.r * (1.13 + .014 * sin(5 * TAU * k / RAYS + t * .8 + s.cell.id));
      if (egg || gland) { const w = egg ? shellR : outer, b = s.x * c + s.y * q, d = s.x * s.x + s.y * s.y - w * w; r = min(r, -b + sqrt(max(0, b * b - d))); }
      if (gland) { const b = s.x * c + s.y * q, d = b * b - s.x * s.x - s.y * s.y + hollow * hollow; if (b < 0 && d > 0) r = min(r, max(.02, -b - sqrt(d))); }
      for (let j = 0; j < near.length; j += 3) { const f = near[j] * c + near[j + 1] * q; if (f > .001) { const hit = near[j + 2] / f - .008; if (hit < r) r = max(.01, hit); } }
      // The ring tightens: the outline is drawn in where the two halves meet.
      if (s.furrow > 0) { const f = ux * c + uy * q; if (f > 0) r *= 1 - .3 * s.furrow * f ** 4; }
      edge[k] = r;
    }
    // Corners are rounded by the tension of the skin.
    for (let n = 0; n < 2; n++) { let last = edge[RAYS - 1]; const first = edge[0]; for (let k = 0; k < RAYS; k++) { const here = edge[k], next = k + 1 < RAYS ? edge[k + 1] : first; edge[k] = min(here, .25 * last + .5 * here + .25 * next + .01); last = here; } }
  }

  function chromosome(b: Bench, x: number, y: number, z: number, a: number, l: number, bend: number, w: number, light: number, split = 0) {
    for (const s of split >= 0 ? [-1, 1] : [0]) {
      const ox = -sin(a) * w * .8 * s, oy = cos(a) * w * .8 * s;
      b.threads.start(0, dim(dna, 1.25 * light)); for (let i = 0; i <= 6; i++) { const f = i / 3 - 1, side = bend * f * f * l; b.threads.to(x + ox * (1 + .5 * Math.abs(f)) + cos(a) * f * l - sin(a) * side, y + oy * (1 + .5 * Math.abs(f)) + sin(a) * f * l + cos(a) * side, z, w * (i === 0 || i === 6 ? .8 : 1)); } b.threads.stop();
    }
    b.grains.put(x, y, z, w * .8, 0, dim(white, .9 * light));
  }
  function nucleus(b: Bench, c: Cell, x: number, y: number, r: number, light: number, dense: number, seed: number) {
    if (light < .02) return; const a = .4 * sin(c.id * 3 + t * .06);
    b.nuclei.put(x, y, 0, r, 0, dim(dna, .5 * light), 0, .84, a, 1.1); b.nuclei.put(x, y, 0, r, 0, dim(dna, .28 * light), 1, .84, a);
    for (let i = 0; i < 3; i++) { const e = i * 2.2 + seed, d = r * .42; b.grains.put(x + cos(e) * d + .004 * wave(t * .3, i), y + sin(e) * d * .8, 0, r * (.2 + .06 * (i % 2)), 0, dim(dna, -.34 * light)); }
    for (let i = 0; i < 9; i++) { const e = i * 2.4 + seed, d = r * (.25 + .6 * unitAt(key, i + seed, 1430)); b.grains.put(x + cos(e) * d, y + sin(e) * d * .8, 0, r * .09, 0, dim(dna, .5 * light)); }
    // Before division the chromatin draws itself into threads.
    if (dense > 0) for (let i = 0; i < pairs; i++) { b.threads.start(0, dim(dna, .95 * dense * light)); const e = i * 2.39 + seed; for (let j = 0; j <= 9; j++) { const f = j / 9, q = r * .78 * sqrt(unitAt(key, i, 1431)) + r * .16 * sin(f * 9 + i), k = e + f * 1.3 * (i % 2 ? 1 : -1); b.threads.to(x + cos(k) * q, y + sin(k) * q * .84, 0, r * .05 * (.6 + .7 * dense)); } b.threads.stop(); }
  }
  function web(b: Bench, x: number, y: number, light: number, n: number, seed: number, room: (a: number) => number, swirl = 1) {
    // Microtubules grow out from the centrosome, waver, stop short, and start again.
    for (let i = 0; i < n; i++) {
      const life = (t * (.05 + .05 * unitAt(key, i + seed, 1432)) + unitAt(key, i + seed, 1433)) % 1, len = min(1, life * 1.7) * (life > .93 ? (1 - life) / .07 : 1), a = TAU * (i + .6 * unitAt(key, i + seed, 1434)) / n, R = room(a) * .94 * len, turn = swirl * 1.5 * (unitAt(key, i + seed, 1435) - .5);
      b.threads.start(0, dim(tubule, .3 * light)); const m = close ? 9 : 5; for (let j = 0; j <= m; j++) { const f = j / m, k = a + turn * f * f + .06 * sin(f * 7 + t * .6 + i); b.threads.to(x + cos(k) * R * f, y + sin(k) * R * f, 0, close ? .0045 : .0035); } b.threads.stop();
    }
  }
  /** Everything inside a dividing cell, laid out along its axis. */
  function division(b: Bench, c: Cell, light: number, reach: (a: number) => number) {
    const m = c.m, R = c.r, ca = cos(c.a), sa = sin(c.a), put = (u: number, v: number): [number, number] => [c.x + ca * u - sa * v, c.y + sa * u + ca * v];
    const up = span(m, .02, .2), open = span(m, .17, .23), line = span(m, .24, .42), part = span(m, .56, .7), away = span(m, .6, .78), cutting = span(m, .74, .9), back = span(m, .84, .98), close2 = c.apart;
    const pole = R * lerp(lerp(.1, .56, up), .72, away) + close2 * .28 * away;
    nucleus(b, c, c.x, c.y, R * .46, light * (1 - open), span(m, .02, .15), c.id % 50);
    // The spindle: bundles that hold the plate, threads that cross the middle, asters that feel for the skin.
    const glow = light * up * (1 - (egg ? 1 : .85) * back);
    for (const s of [-1, 1]) {
      const [px, py] = put(s * pole, 0); b.grains.put(px, py, 0, R * .06, 0, dim(tubule, 1.5 * light * lerp(1, .4, back))); b.grains.put(px, py, 0, R * .14, 0, dim(tubule, .35 * glow));
      const asters = close ? 34 : 16; for (let i = 0; i < asters; i++) { const a = c.a + (s < 0 ? PI : 0) + (i / (asters - 1) - .5) * 4.4, l = R * (.16 + .3 * (.5 + .5 * sin(t * (.9 + .5 * unitAt(key, i, 1440)) + i * 2.7))) * (1 + .5 * away), k = min(l, reach(a) * .8); b.threads.start(0, dim(tubule, .34 * glow)); for (let j = 0; j <= 4; j++) { const f = j / 4, q = a + .3 * (i % 2 ? 1 : -1) * f * f; b.threads.to(px + cos(q) * k * f, py + sin(q) * k * f, 0, R * .006); } b.threads.stop(); }
    }
    const fibres = close ? 30 : 13, body = glow * open; if (body > .02) for (let i = 0; i < fibres; i++) {
      const v = (i / (fibres - 1) - .5) * 2, bow = R * (.44 * (1 - .25 * away) * (1 - .8 * cutting)) * v, wob = .02 * R * sin(t * 1.3 + i * 1.9); b.threads.start(0, dim(tubule, (.4 + .25 * cutting) * body)); for (let j = 0; j <= 12; j++) { const f = j / 6 - 1, [x, y] = put(f * pole, (bow + wob) * (1 - f * f) ** .75); b.threads.to(x, y, 0, R * .0065); } b.threads.stop();
    }
    // Chromosomes: tossed about, brought to the middle, held, and drawn apart arms trailing.
    const show = light * open * (1 - back); if (show > .01) for (let i = 0; i < pairs; i++) {
      const v = ((i + .5) / pairs - .5) * 2, wild = 1 - line, e = i * 2.4 + c.id, d = R * .4 * sqrt((i + .5) / pairs), jig = (.05 * wild + .016) * R;
      const u0 = lerp(0, cos(e) * d, wild) + jig * sin(t * (1.1 + .5 * unitAt(key, i, 1441)) + i * 2) * (1 - part), v0 = lerp(v * R * .43, sin(e) * d, wild) + .4 * jig * wave(t * .9, i), z = .1 * R * sin(i * 2.3) * (1 - part), len = R * (.1 + .045 * unitAt(key, i, 1442)), w = R * .025;
      if (part <= 0) { const [x, y] = put(u0, v0); chromosome(b, x, y, z, c.a + PI / 2 * line + wild * (e + .3 * sin(t * .8 + i)), len, .1 * sin(i), w, show, 0); for (const s of [-1, 1]) { b.threads.start(0, dim(tubule, .55 * show * line)); const [px, py] = put(s * pole, 0); b.threads.to(px, py, 0, R * .006); const [qx, qy] = put(s * pole * .4 + u0 * .6, v0 * .75); b.threads.to(qx, qy, 0, R * .011); b.threads.to(x, y, 0, R * .011); b.threads.stop(); } }
      else for (const s of [-1, 1]) {
        const lag = clamp(part * 1.15 - .15 * unitAt(key, i, 1443)), u1 = s * lerp(.02 * R, pole - R * .13, lag * (.62 + .38 * away)), v1 = v0 * lerp(1, .52, away), [x, y] = put(u1, v1);
        chromosome(b, x, y, z, c.a + PI / 2, len * lerp(1, .8, back), s * lerp(0, .95, min(1, lag * 2.4)) * (1 - .5 * back) * -1, w * lerp(1, 1.25, back), show, -1);
        if (away < 1) { b.threads.start(0, dim(tubule, .5 * show * (1 - away))); const [px, py] = put(s * pole, 0); b.threads.to(px, py, 0, R * .006); b.threads.to(x, y, 0, R * .01); b.threads.stop(); }
      }
    }
    // Two nuclei close again; the last bridge of tubules between them is cut.
    for (const s of [-1, 1]) { const [x, y] = put(s * lerp(pole - R * .13, close2, back), 0); nucleus(b, c, x, y, R * lerp(.24, .36, back), light * span(m, .84, .94), 0, c.id % 50 + s); }
    if (cutting > 0) {
      const w = R * lerp(1, .05, cutting); for (const s of [-1, 1]) { const [x, y] = put(0, s * w); b.grains.put(x, y, 0, R * .05, 0, dim(skin, 1.3 * light * sin(cutting * PI))); }
      b.threads.start(0, dim(tubule, 1.1 * light * cutting * (1 - span(m, egg ? .84 : .95, egg ? .93 : 1)))); for (let j = 0; j <= 8; j++) { const f = j / 4 - 1, [x, y] = put(f * R * .24, 0); b.threads.to(x, y, 0, R * (.02 + .02 * Math.abs(f))); } b.threads.stop();
      const [x, y] = put(0, 0); b.grains.put(x, y, 0, R * .035, 0, dim(white, .8 * light * cutting * (1 - span(m, egg ? .84 : .95, egg ? .93 : 1))));
    }
  }
  return {
    light: { technique: 'CLSM', gain: 1.1 }, span: egg ? 88 : close ? 24 : 64, motus: egg ? ['Cleaves in step', 'Si segmenta a tempo'] : ['Divides without hurry', 'Si divide senza fretta'], spread: .12,
    company: { specks: 0, bacteria: 0, neighbours: 0 },
    centre(out) { if (egg) { out.x = out.y = 0; return; } out.x = eye.x; out.y = eye.y; },
    step(dt) { live(dt); gather(); },
    draw(b) {
      if (egg) {
        const coat = .05 + .13 * p.flare, hairs = p.oddity > .5 ? 150 : 0;
        for (const [r, k] of p.ribs > .5 ? [[1.03, .4], [1.03 + coat * .5, .14], [1.03 + coat, .3]] : [[1.04, .22], [1.04 + coat, .36]]) { b.threads.start(0, dim(skin, k * fade)); for (let i = 0; i <= 90; i++) { const a = TAU * i / 90, q = shellR * r * (1 + .004 * sin(3 * a + t * .3)); b.threads.to(q * cos(a), q * sin(a), 0, .008); } b.threads.stop(); }
        for (let i = 0; i < hairs; i++) { const a = TAU * i / hairs; b.threads.start(0, dim(skin, .22 * fade)); for (const r of [1.04, 1.04 + coat]) b.threads.to(shellR * r * cos(a + .03 * r), shellR * r * sin(a + .03 * r), 0, .004); b.threads.stop(); }
        for (let i = 0; i < 26; i++) { const a = TAU * at(i, 5) + .02 * t, r = shellR * (1.08 + coat + .12 * at(i, 6)); b.grains.put(r * cos(a), r * sin(a), .2, .016 + .014 * at(i, 7), 0, dim(dna, .5 * fade), 0, .7, i); }
      }
      if (gland) {
        // Brushes of actin line the hollow; a thin sheath holds the whole.
        const brush = 150, tuft = .05 + .06 * p.reach; for (let i = 0; i < brush; i++) { const a = TAU * i / brush, l = hollow - tuft * (.8 + .2 * sin(i * 5 + t * 1.3)); b.threads.start(0, dim(skin, .6)); b.threads.to(hollow * cos(a), hollow * sin(a), 0, .008); b.threads.to(l * cos(a + .03 * sin(t + i * .3)), l * sin(a + .03 * sin(t + i * .3)), 0, .004); b.threads.stop(); }
        for (const [q, w, k] of [[hollow, .018, .8], [outer + .035, .016, .5]]) { b.threads.start(0, dim(skin, k)); for (let i = 0; i <= 90; i++) b.threads.to(q * cos(TAU * i / 90), q * sin(TAU * i / 90), 0, w); b.threads.stop(); }
        for (let i = 0; i < 22; i++) { const a = TAU * at(i, 5) + .05 * wave(t * .2, i), q = hollow * .75 * sqrt(at(i, 6)); b.grains.put(q * cos(a), q * sin(a), 0, .012 + .02 * at(i, 7), 0, dim(skin, .35)); }
      }
      const seen = innerWidth / innerHeight * 1.7 + .3;
      sites.forEach((s, i) => {
        const c = s.cell; if (Math.abs(s.x) > seen + s.r || Math.abs(s.y) > 2.2 + s.r) return;
        outline(i); const shape = edge.slice(), light = c.light * fade, at = (a: number) => { const f = ((a / TAU) % 1 + 1) % 1 * RAYS, k = Math.floor(f) % RAYS; return lerp(shape[k], shape[(k + 1) % RAYS], f - Math.floor(f)); };
        const tone = .85 + .3 * unitAt(key, c.id, 1450), dividing = c.m >= 0 ? 1.2 : 1;
        // Twins share a straight seam. Its two ends are found exactly, so that the halves meet without a gap.
        const twin = s.twin >= 0 ? sites[s.twin] : null, half = twin ? hypot(twin.x - s.x, twin.y - s.y) / 2 : 9, to = twin ? atan2(twin.y - s.y, twin.x - s.x) : 0;
        const end = (side: number) => { let e = twin ? 1.4 : 0; for (let n = 0; twin && n < 8; n++) e = lerp(e, Math.acos(min(1, half / at(to + side * e))), .7); return e; }, left = end(1), right = end(-1);
        const rim = (k: number): [number, number] => { const q = Math.abs(k), e = k < 0 ? right : left; if (!twin) return [k, at(k)]; const w = q < PI / 2 ? q / (PI / 2) * e : e + (q - PI / 2) / (PI / 2) * (PI - e), a = to + (k < 0 ? -w : w), r = at(a); return [a, q <= PI / 2 ? min(r, half / max(.02, cos(w))) : r]; };
        for (let k = 0; k < RAYS; k++) { if (!twin) { bx[k] = COS[k] * shape[k]; by[k] = SIN[k] * shape[k]; continue; } const e = TAU * k / RAYS, [a, r] = rim(e > PI ? e - TAU : e); bx[k] = cos(a) * r; by[k] = sin(a) * r; }
        // The skin asks for its centre and then for ring after ring, always in the order of the rays.
        let turn = -1; b.skins.add((u, v, out) => { const k = turn++; if (k < 0) { out.x = s.x; out.y = s.y; } else { const i = k % RAYS, q = sqrt(u * u + v * v); out.x = s.x + bx[i] * q; out.y = s.y + by[i] * q; } return .3; }, { path: 0, rim: 0, edge: .06, ink: dim(skin, .055 * tone * light), rough: .5, grain: 12, sx: s.r, seed: c.id % 90 }, 4, RAYS);
        // The skin of actin, brighter in a cell that has rounded up. The seam between twins appears as the ring closes.
        const wide = close ? .013 : .0095, spot = (k: number) => { const [a, r] = rim(k); b.threads.to(s.x + cos(a) * r, s.y + sin(a) * r, 0, wide); };
        b.threads.start(0, dim(skin, .55 * tone * dividing * light)); if (twin) for (let k = 0; k <= RAYS; k++) { const e = PI / 2 + PI * k / RAYS; spot(e > PI ? e - TAU : e); } else for (let k = 0; k <= RAYS; k++) b.threads.to(s.x + bx[k % RAYS], s.y + by[k % RAYS], 0, wide); b.threads.stop();
        if (twin && s.furrow > .04 && s.twin > i) { b.threads.start(0, dim(skin, tone * dividing * s.furrow * light)); spot(PI / 2); spot(-PI / 2); b.threads.stop(); }
        if (c.m < 0) {
          const wake = ease(c.age / 3), x = c.x + .02 * wave(t * .2, c.id) * s.r, y = c.y + .02 * wave(t * .23, c.id + 9) * s.r, e = c.id * 2.4, r = s.r * lerp(.36, .44, wake); nucleus(b, c, x, y, r, light * tone, 0, c.id % 50);
          const ox = x + cos(e) * r * 1.12, oy = y + sin(e) * r * 1.0; b.grains.put(ox, oy, 0, s.r * .05, 0, dim(tubule, 1.1 * light)); if (powered) {
            // Mitochondria: short worms that creep, bend and gather round the nucleus.
            const many = close ? 34 : 10; for (let j = 0; j < many; j++) { const a = TAU * unitAt(key, j + c.id * 3, 1453) + .25 * wave(t * .12, j + c.id), q0 = lerp(r * 1.2, at(a) * .86, unitAt(key, j + c.id, 1454) ** 1.4), h = a + PI / 2 + 1.4 * (unitAt(key, j + c.id, 1455) - .5), l = s.r * (.2 + .16 * unitAt(key, j, 1456)); b.threads.start(0, dim(tubule, .8 * light * wake)); for (let i = 0; i <= 4; i++) { const f = i / 4 - .5, side = .22 * l * sin(f * 6 + t * .7 + j); b.threads.to(s.x + cos(a) * q0 + cos(h) * l * f - sin(h) * side, s.y + sin(a) * q0 + sin(h) * l * f + cos(h) * side, 0, s.r * .028); } b.threads.stop(); }
          } else web(b, ox, oy, light * wake * tone, close ? 40 : 13, c.id * 7 % 900, a => { const q = at(a); return max(.05, q - (cos(a) * (ox - s.x) + sin(a) * (oy - s.y))); });
          for (let j = 0; j < (close ? 26 : 8); j++) { const a = TAU * unitAt(key, j + c.id * 3, 1451) + .1 * wave(t * .2, j), q = lerp(r * 1.15, at(a) * .9, unitAt(key, j + c.id, 1452)); b.grains.put(s.x + cos(a) * q, s.y + sin(a) * q, 0, s.r * .035, 0, dim(skin, .5 * light), 0, .4, a + j); }
        } else if (s.twin < 0 || s.twin > i) division(b, c, light, () => s.r * .75);
      });
    },
  };
}
