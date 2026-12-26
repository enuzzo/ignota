import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { chromosomes, mitosisGland, pondKind } from '../genome/microKinds';
import { TABLE, TAU, atan2, clamp, exp, floor, grit, cos, ease, hypot, ink, keyOf, lerp, max, min, PI, sin, sqrt, walk, wave, type Bench, type Life } from './life';
import { dim } from './lobata';

/** m runs from 0 to 1 through a division, and is negative at rest. */
interface Cell { x: number; y: number; a: number; age: number; rest: number; m: number; r: number; id: number; light: number; apart: number }
interface Site { x: number; y: number; r: number; cell: Cell; twin: number; furrow: number }
const RAYS = 40, COS = Array.from({ length: RAYS }, (_, k) => cos(TAU * k / RAYS)), SIN = Array.from({ length: RAYS }, (_, k) => sin(TAU * k / RAYS));
const span = (m: number, a: number, b: number) => ease((m - a) / (b - a));

/**
 * Living cells stained for their chromosomes, their microtubules and the skin of actin under the membrane.
 * Cells push each other as soap bubbles do; one that divides rounds up, sorts its chromosomes on a spindle,
 * pulls them apart and is cut in two by a tightening ring. The section is thin: what lies above and below it is
 * dim and blurred. No membrane, fibre or nucleus takes the stain evenly.
 */
export function mitotica(g: Genome): Life {
  const p = g.plan, kind = pondKind(g, 'mitosis'), key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1400 + k), random = walk(key ^ 0x6d17), pairs = chromosomes(g);
  const egg = kind === 'egg', close = kind === 'spindle', gland = mitosisGland(g), size = close ? .98 + .16 * p.size : gland ? .3 + .07 * p.size : .24 + .22 * p.size, shellR = 1.12 + .12 * p.size, lasts = egg ? 13 : close ? 52 : 46;
  const h = g.palette.hue, choice = [[250, 145, 15], [190, 325, 75], [215, 60, 330], [165, 300, 45], [285, 130, 60]][Math.floor(h / 72) % 5];
  // A gland is a ring of cells round a hollow. Some preparations show the net of tubules, others the mitochondria.
  const hollow = gland ? .2 + .5 * p.flare : 0, outer = gland ? hollow + size * (p.reach > .6 ? 3.5 : 1.95) : 9, powered = kind !== 'egg' && p.rise > .5; let most = 0;
  const dna = ink(.72, .17, choice[0]), tubule = ink(.78, .18, choice[1]), skin = ink(.7, .19, choice[2]), white = ink(.96, .04, choice[0]);
  let slideX = 0, slideY = 0;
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
      const k = dt * .16, dx = star.x * k, dy = star.y * k; slideX += dx; slideY += dy; for (const c of cells) { c.x -= dx; c.y -= dy; }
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

  const edge = new Float32Array(RAYS), bx = new Float32Array(RAYS), by = new Float32Array(RAYS), wx = new Float32Array(RAYS), wy = new Float32Array(RAYS), hx = new Float32Array(48), hy = new Float32Array(48);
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

  // Nothing in a tissue is straight: one slow warp bends every wall, and belongs to the tissue, not to the slide.
  const k1 = 3.9 / size, bent = { x: 0, y: 0 };
  function warp(x: number, y: number) {
    const u = (x + slideX) * k1, v = (y + slideY) * k1, q = size * (egg ? .02 : .034);
    let X = sin(v + 1.3 * sin(u * .7) + t * .05) + .45 * sin(2.7 * v - u + 2 + t * .11), Y = sin(1.1 * u + 1.2 * sin(v * .6) + 4 - t * .04) + .45 * sin(2.4 * u + v + 1 - t * .09);
    if (close) { X += .2 * sin(6.1 * v + 2.3 * u - t * .17); Y += .2 * sin(5.7 * u - 2.9 * v + t * .15); }
    bent.x = x + q * X; bent.y = y + q * Y;
    return bent;
  }
  /** How much light of a depth passes the pinhole. */
  const section = (z: number, R: number) => .16 + .84 * exp(-((z / (R * .2)) ** 2));

  /** One chromosome: two rods of packed chromatin, lumpy, narrow at the waist. */
  function chromosome(b: Bench, x: number, y: number, z: number, a: number, l: number, bend: number, w: number, light: number, split: number, seed: number) {
    const many = max(2, Math.round(l / w * (close ? 1.6 : w > .012 ? 1.1 : .75))), k = light * (close ? .85 : 1.35), ca = cos(a), sa = sin(a);
    for (const s of split > 0 ? [-1, 1] : [0]) for (let i = 0; i <= many; i++) {
      const f = i / many * 2 - 1, waist = 1 - .3 * exp(-f * f * 18), side = bend * f * f * l + .16 * w * (grit(seed * 9 + s * 40 + f * 3) - .5) * 4 + s * w * split * (.55 + .5 * Math.abs(f));
      b.nuclei.put(x + ca * f * l - sa * side, y + sa * f * l + ca * side, z, w * waist * (.86 + .3 * grit(seed * 5 + s * 11 + f * 4)), 0, dna, 0, .92, a, .75, k * (.65 + .7 * grit(seed * 7 + s * 17 + f * 5)));
    }
  }
  // Cords of chromatin as they pack: short worms, each turned its own way.
  const cords = Array.from({ length: pairs * 2 }, (_, i) => { let q = .8 * sqrt((i + .5) / (pairs * 2)), e = i * 2.4, x = q * cos(e), y = q * sin(e), h = TAU * at(i, 31); return Array.from({ length: 8 }, (_, j) => { const p = [x, y]; h += 1.5 * (unitAt(key, i * 9 + j, 1432) - .5); x += .1 * cos(h); y += .1 * sin(h); const d = hypot(x, y); if (d > .82) { x *= .82 / d; y *= .82 / d; h += .9; } return p; }); });
  function nucleus(b: Bench, c: Cell, x: number, y: number, r: number, light: number, dense: number, seed: number) {
    if (light < .02) return; const a = seed * 1.7 + .3 * sin(c.id * 3 + t * .06), ca = cos(a), sa = sin(a), flat = .74 + .2 * unitAt(key, seed + 60, 1436), rings = close ? 9 : r < .2 ? 4 : 6;
    // A section through a nucleus is flat, not a ball: mottled chromatin with a soft, uneven outline.
    const sectors = close ? 48 : r < .2 ? 20 : 32, sweep = TAU / sectors; for (let k = 0; k < sectors; k++) { const e = k * sweep, q = r * (1 + .05 * sin(2 * e + seed) + .035 * sin(3 * e + seed * 2.1 + t * .04) + .018 * sin(7 * e + seed * 3)), X = q * cos(e), Y = q * sin(e) * flat; hx[k] = ca * X - sa * Y; hy[k] = sa * X + ca * Y; }
    let turn = -1; b.skins.add((u, v, out) => {
      const k = turn++, w = u * u + v * v, q = sqrt(w); if (k < 0) { out.x = x; out.y = y; } else { out.x = x + hx[k % sectors] * q; out.y = y + hy[k % sectors] * q; }
      return .5 * (1 - .4 * w * w * w) * (.82 + .36 * grit(seed * 3 + 2.2 * u + 3 * v * v)) / max(.42, sqrt(max(0, 1 - w)));
    }, { path: 0, rim: .0, edge: .1, ink: dim(dna, .42 * light * (1 - .55 * dense)), rimInk: dim(dna, .1 * light), rough: close ? 1.35 : 1.5, grain: close ? 6.5 : 3.4, sx: 1, seed: seed % 90 }, rings, sectors);
    // Nucleoli take no stain. Knots of closed chromatin sit on them and under the envelope.
    const holes = 1 + floor(3 * unitAt(key, seed + 60, 1437)); for (let i = 0; i < holes; i++) { const e = i * 2.3 + seed, d = r * (.12 + .38 * unitAt(key, i + seed, 1438)), h = r * (.13 + .13 * unitAt(key, i + seed, 1439)); for (const k of [0, 1]) b.grains.put(x + cos(e) * d + h * .5 * k + .004 * wave(t * .3, i), y + sin(e) * d * flat + h * .35 * k, 0, h * (1 - .25 * k), 0, dim(dna, -.27 * light * (1 - dense)), 0, .8, e); }
    for (let i = 0; i < (r < .2 ? 6 : 11); i++) { const e = i * 2.4 + seed, d = r * (.2 + .7 * sqrt(unitAt(key, i + seed, 1430))), q = unitAt(key, i + seed + 7, 1430); b.nuclei.put(x + ca * cos(e) * d - sa * sin(e) * d * flat, y + sa * cos(e) * d + ca * sin(e) * d * flat, .1 * r * sin(i * 5), r * (.035 + .06 * q * q), 0, dna, 0, .7, e, .5, light * (.15 + .35 * q)); }
    // Before division the chromatin packs itself into cords that fill the nucleus.
    if (dense > 0) cords.forEach((cord, i) => { if (r < .24 && i % 2) return; const z = .5 * r * sin(i * 2.1), k = dense * light * section(z, r * 2) * (.6 + .5 * TABLE[i + 40]), step = close ? .5 : r < .24 ? 1.4 : 1; for (let j = 0; j <= 7; j += step) { const n = min(6, floor(j)), f = j - n, X = r * lerp(cord[n][0], cord[n + 1][0], f), Y = r * flat * lerp(cord[n][1], cord[n + 1][1], f) + r * .012 * sin(t * .7 + i + j); b.nuclei.put(x + ca * X - sa * Y, y + sa * X + ca * Y, z, r * (.05 + .03 * dense) * (.85 + .3 * grit(i * 7 + j * 1.3)), 0, dna, 0, .95, i + j, .7, k * (close ? .62 : .8)); } });
  }
  function web(b: Bench, x: number, y: number, light: number, n: number, seed: number, room: (a: number) => number, swirl = 1) {
    // Microtubules grow out from the centrosome, waver, stop short, and start again. Many run above or below the section.
    for (let i = 0; i < n; i++) {
      const life = (t * (.05 + .05 * unitAt(key, i + seed, 1432)) + unitAt(key, i + seed, 1433)) % 1, len = min(1, life * 1.7) * (life > .93 ? (1 - life) / .07 : 1), a = TAU * (i + 1.4 * unitAt(key, i + seed, 1434)) / n, R = room(a) * .96 * len, turn = swirl * 1.7 * (unitAt(key, i + seed, 1435) - .5), q = TABLE[(i * 13 + seed) & 2047], z = (close ? .5 : .16) * (TABLE[(i * 7 + seed + 300) & 2047] - .5) * size;
      b.threads.start(0, dim(tubule, (.12 + .5 * q * q) * light)); const m = close ? 14 : 5; for (let j = 0; j <= m; j++) { const f = j / m, k = a + turn * f * f + .09 * (grit(i * 17 + f * 6) - .5) + .02 * sin(f * 7 + t * .6 + i); b.threads.to(x + cos(k) * R * f, y + sin(k) * R * f, z * f, close ? .0052 : .0036, (.3 + 1.4 * grit(i * 31 + f * (close ? 19 : 8))) * (1 - .35 * f)); } b.threads.stop();
    }
  }
  /** Everything inside a dividing cell, laid out along its axis. */
  function division(b: Bench, c: Cell, light: number, reach: (a: number) => number) {
    const m = c.m, R = c.r, ca = cos(c.a), sa = sin(c.a), put = (u: number, v: number): [number, number] => [c.x + ca * u - sa * v, c.y + sa * u + ca * v];
    const up = span(m, .02, .2), open = span(m, .17, .23), line = span(m, .24, .42), part = span(m, .56, .7), away = span(m, .6, .78), cutting = span(m, .74, .9), back = span(m, .84, .98), close2 = c.apart;
    const pole = R * lerp(lerp(.1, .56, up), .72, away) + close2 * .28 * away, rnd = (i: number, k: number) => TABLE[(i * 37 + k * 211 + c.id * 5) & 2047];
    nucleus(b, c, c.x, c.y, R * .46, light * (1 - open), span(m, .02, .15), c.id % 50);
    const glow = light * up * (1 - back), body = glow * open, thin = R * (close ? .0062 : .0085);
    // The cloud of short tubules round each pole, denser towards it, and what glows above and below.
    for (const s of [-1, 1]) {
      const [px, py] = put(s * pole, 0); b.nuclei.put(px, py, 0, R * .045, 0, tubule, 0, .85, c.id, .5, 1.1 * light * up * (1 - .9 * back)); b.nuclei.put(px, py, .3 * R, R * .15, 0, tubule, 0, .8, c.a, .8, .4 * glow);
      for (const [f, r, k] of [[.78, .2, .3], [.5, .32, .2]]) { const [x, y] = put(s * pole * f, 0); b.nuclei.put(x, y, .5 * R, R * r, 0, tubule, 0, .9, c.a, .9, k * body * (1 - .6 * away)); }
      const asters = close ? 64 : 18; for (let i = 0; i < asters; i++) {
        const k = i + (s > 0 ? 97 : 0), a = c.a + (s < 0 ? PI : 0) + (rnd(k, 1) - .5) * 4.9, life = .5 + .5 * sin(t * (.5 + .7 * rnd(k, 2)) + k * 2.7), l = min(R * (.1 + .42 * rnd(k, 3) ** 1.5 * (.4 + .6 * life)) * (1 + .5 * away), reach(a) * .8), q = .2 * (rnd(k, 4) - .5), z = .35 * R * (rnd(k, 5) - .5);
        b.threads.start(0, dim(tubule, (.14 + .5 * rnd(k, 6) ** 2) * glow)); for (let j = 0; j <= 6; j++) { const f = j / 6, e = a + q * f; b.threads.to(px + cos(e) * l * f, py + sin(e) * l * f, z * f, thin, (.35 + 1.3 * grit(k * 13 + f * 8 + t * .3)) * (1 - .55 * f)); } b.threads.stop();
      }
    }
    // The spindle is a basket: fibres lie all round the axis, few of them in the section, none of them evenly stained.
    const fibres = close ? 84 : egg ? 34 : 26; if (body > .02) for (let i = 0; i < fibres; i++) {
      const e = i * 2.4 + c.id, q = sqrt((i + .5) / fibres), bow = R * .43 * (1 - .25 * away) * (1 - .8 * cutting) * q, v = bow * cos(e), z = .8 * bow * sin(e), s = i % 2 ? 1 : -1, over = -.15 - .85 * rnd(i, 7), wob = .012 * R * sin(t * (.7 + .6 * rnd(i, 8)) + i * 1.9);
      // Each half grows from its own pole and ends somewhere past the middle.
      b.threads.start(0, dim(tubule, (.09 + .5 * rnd(i, 9) ** 2) * (1 - (egg ? .9 : .55) * cutting) * body * section(z, R))); for (let j = 0; j <= 11; j++) { const f = lerp(1, over, j / 11), [x, y] = put(s * f * pole, (v + wob + .05 * R * (grit(i * 19 + f * 3) - .5)) * (1 - f * f) ** .7); b.threads.to(x, y, z * (1 - f * f), thin, (.3 + 1.4 * grit(i * 23 + f * 9 - t * .25)) * (.75 + .6 * f * f)); } b.threads.stop();
    }
    // Chromosomes: tossed about, brought to the middle, held, and drawn apart arms trailing.
    const show = light * open * (1 - back); if (show > .01) for (let i = 0; i < pairs * (R < .5 ? 1 : 2); i++) {
      const n = pairs * (R < .5 ? 1 : 2), wild = 1 - line, e = i * 2.4 + c.id, d = R * sqrt((i + .5) / n), jig = (.04 * wild + .012) * R, tilt = (rnd(i, 10) - .5) * 2;
      const u0 = lerp(.05 * R * tilt, cos(e) * d * .42, wild) + jig * sin(t * (.6 + .6 * rnd(i, 11)) + i * 2) * (1 - part), turned = cos(e * 1.31 + 1), side = Math.sign(turned) * sqrt(Math.abs(turned)), v0 = lerp(side * d * .42, sin(e) * d * .42, wild) + .5 * jig * wave(t * .7, i), deep = sin(e * 1.31 + 1), z = (close ? .15 : .3) * d * deep * Math.abs(deep) * (1 - .4 * away), k = show * section(z, R * .7);
      const len = R * (.075 + .085 * rnd(i, 12)) * (egg ? .8 : 1), w = R * (egg ? .032 : close ? .028 : .037), face = 1 - .45 * rnd(i, 13);
      if (part <= 0) {
        const [x, y] = put(u0, v0); chromosome(b, x, y, z, c.a + PI / 2 + lerp(tilt * .75, e + 2.4 * tilt + .25 * sin(t * .5 + i), wild), len * face, .35 * tilt, w, k, .62, i + c.id);
        // Bundles that hold it by the waist, one to each pole.
        if (i % 2 === 0) for (const s of [-1, 1]) { b.threads.start(0, dim(tubule, (.25 + .4 * rnd(i, 14)) * k * (.3 + .7 * line))); for (let j = 0; j <= 6; j++) { const f = j / 6, [qx, qy] = put(lerp(s * pole, u0, f), v0 * sin(f * PI / 2) ** .8); b.threads.to(qx, qy, z * f, R * lerp(.007, .013, f), .4 + 1.1 * grit(i * 29 + s * 9 + f * 7)); } b.threads.stop(); }
        if (close) for (const s of [-1, 1]) { const [qx, qy] = put(u0 + s * w * 1.1, v0); b.grains.put(qx, qy, z, R * .009, 0, dim(white, .8 * k * line)); }
      } else for (const s of [-1, 1]) {
        // All are drawn towards one point, so the two plates curve round their poles.
        const lag = clamp(part * 1.2 - .2 * rnd(i, 15)), v1 = v0 * lerp(1, .62, away), D = lerp(pole - .02 * R - .05 * R * tilt * (1 - away), R * .2 + .05 * R * rnd(i, 16), lag * (.6 + .4 * away)), u1 = s * (pole - sqrt(max(1e-4, D * D - .8 * away * v1 * v1))), [x, y] = put(u1, v1);
        chromosome(b, x, y, z, c.a + PI / 2 + tilt * .5 - s * .5 * away * v1 / (R * .3), len * lerp(face, .8, away), -s * lerp(.2, 1.15, min(1, lag * 2.4)) * (1 - .45 * back) * (.6 + .7 * rnd(i, 17)), w * lerp(.92, 1.25, back), k, 0, i + c.id);
        if (away < 1 && i % 2 === 0) { b.threads.start(0, dim(tubule, .5 * k * (1 - away))); const [px, py] = put(s * pole, 0); b.threads.to(px, py, 0, R * .007); b.threads.to((px + x) / 2, (py + y) / 2, z / 2, R * .01, .6); b.threads.to(x, y, z, R * .012); b.threads.stop(); }
      }
    }
    // Two nuclei close again; the last bridge of tubules between them is cut.
    for (const s of [-1, 1]) { const [x, y] = put(s * lerp(pole - R * .13, close2, back), 0); nucleus(b, c, x, y, R * lerp(.15, .36, back), light * span(m, .86, .97), 0, c.id % 50 + s); }
    if (cutting > 0) {
      const w = R * lerp(1, .05, cutting); for (const s of [-1, 1]) { const [x, y] = put(0, s * w); b.nuclei.put(x, y, .1, R * .045, 0, skin, 0, .7, c.a, .8, .45 * light * sin(cutting * PI)); }
      b.threads.start(0, dim(tubule, 1.1 * light * cutting * (1 - span(m, egg ? .84 : .95, egg ? .93 : 1)))); for (let j = 0; j <= 8; j++) { const f = j / 4 - 1, [x, y] = put(f * R * .24, 0); b.threads.to(x, y, 0, R * (.02 + .02 * Math.abs(f)), (.5 + grit(f * 5 + c.id)) * (1 - f * f)); } b.threads.stop();
      const [x, y] = put(0, 0); b.grains.put(x, y, 0, R * .035, 0, dim(white, .8 * light * cutting * (1 - span(m, egg ? .84 : .95, egg ? .93 : 1))));
    }
  }
  return {
    light: { technique: 'CLSM', gain: 1.1 }, reach: gland ? max(1.257, outer) : undefined, span: egg ? 88 : close ? 24 : 64, motus: egg ? ['Cleaves in step', 'Si segmenta a tempo'] : ['Divides without hurry', 'Si divide senza fretta'], spread: .12,
    company: { specks: 0, bacteria: 0, neighbours: 0 },
    centre(out) { if (egg) { out.x = out.y = 0; return; } out.x = eye.x; out.y = eye.y; },
    step(dt) { live(dt); gather(); },
    draw(b) {
      if (egg) {
        const coat = .05 + .13 * p.flare, hairs = p.oddity > .5 ? 150 : 0;
        for (const [r, k] of p.ribs > .5 ? [[1.03, .4], [1.03 + coat * .5, .14], [1.03 + coat, .3]] : [[1.04, .22], [1.04 + coat, .36]]) { b.threads.start(0, dim(skin, k * fade)); for (let i = 0; i <= 90; i++) { const a = TAU * i / 90, q = shellR * r * (1 + .006 * sin(3 * a + t * .3) + .004 * sin(7 * a + r * 40) + .002 * sin(16 * a + r * 9)); const g = grit(i % 90 * .31 + r * 50); b.threads.to(q * cos(a), q * sin(a), .16 * grit(i % 90 * .13 + r * 70), .006 + .02 * grit(i % 90 * .22 + r * 90) ** 2, .12 + 1.1 * g * g * (i % 90 ? 1 : .9)); } b.threads.stop(); }
        for (let i = 0; i < hairs; i++) { const a = TAU * i / hairs; b.threads.start(0, dim(skin, .22 * fade)); for (const r of [1.04, 1.04 + coat]) b.threads.to(shellR * r * cos(a + .03 * r), shellR * r * sin(a + .03 * r), 0, .004); b.threads.stop(); }
        for (let i = 0; i < 26; i++) { const a = TAU * at(i, 5) + .02 * t, r = shellR * (1.08 + coat + .12 * at(i, 6)); b.grains.put(r * cos(a), r * sin(a), .2, .016 + .014 * at(i, 7), 0, dim(dna, .5 * fade), 0, .7, i); }
      }
      if (gland) {
        // Brushes of actin line the hollow; a thin sheath holds the whole.
        const brush = 150, tuft = .05 + .06 * p.reach; for (let i = 0; i < brush; i++) { const a = TAU * i / brush, l = hollow - tuft * (.8 + .2 * sin(i * 5 + t * 1.3)); b.threads.start(0, dim(skin, .6)); b.threads.to(hollow * cos(a), hollow * sin(a), 0, .008); b.threads.to(l * cos(a + .03 * sin(t + i * .3)), l * sin(a + .03 * sin(t + i * .3)), 0, .004); b.threads.stop(); }
        for (const [q, w, k] of [[hollow, .018, .8], [outer + .035, .016, .5]]) { b.threads.start(0, dim(skin, k)); for (let i = 0; i <= 90; i++) b.threads.to(q * cos(TAU * i / 90), q * sin(TAU * i / 90), 0, w); b.threads.stop(); }
        for (let i = 0; i < 22; i++) { const a = TAU * at(i, 5) + .05 * wave(t * .2, i), q = hollow * .75 * sqrt(at(i, 6)); b.grains.put(q * cos(a), q * sin(a), 0, .012 + .02 * at(i, 7), 0, dim(skin, .35)); }
      }
      // Nuclei of the planes above and below: a glow without edges.
      if (egg) for (const q of sites) b.grains.put(-.86 * q.x + .2 * q.r, .8 * q.y - .3 * q.r, 1.1, q.r * .42, 0, dim(dna, .16 * fade));
      else for (let i = 0; i < 20; i++) { const W = 5.6, x = ((TABLE[i + 500] * W - slideX) % W + W) % W - W / 2, y = ((TABLE[i + 600] * W - slideY) % W + W) % W - W / 2; b.grains.put(x, y, close ? 1.4 : .8, size * (.36 + .1 * TABLE[i + 700]), 0, dim(dna, .1 + .16 * TABLE[i + 800]), 0, .8, i); }
      const { view } = b;
      sites.forEach((s, i) => {
        const c = s.cell; if (Math.abs(s.x - view.x) > view.w + s.r * 1.2 || Math.abs(s.y - view.y) > view.h + s.r * 1.2) return;
        outline(i); const shape = edge.slice(), light = c.light * fade, at = (a: number) => { const f = ((a / TAU) % 1 + 1) % 1 * RAYS, k = Math.floor(f) % RAYS; return lerp(shape[k], shape[(k + 1) % RAYS], f - Math.floor(f)); };
        const tone = .55 + .8 * unitAt(key, c.id, 1450), stain = .75 + .45 * unitAt(key, c.id, 1449), dividing = c.m >= 0 ? 1.25 : 1;
        // Twins share a straight seam. Its two ends are found exactly, so that the halves meet without a gap.
        const twin = s.twin >= 0 ? sites[s.twin] : null, half = twin ? hypot(twin.x - s.x, twin.y - s.y) / 2 : 9, to = twin ? atan2(twin.y - s.y, twin.x - s.x) : 0;
        const end = (side: number) => { let e = twin ? 1.4 : 0; for (let n = 0; twin && n < 8; n++) e = lerp(e, Math.acos(min(1, half / at(to + side * e))), .7); return e; }, left = end(1), right = end(-1);
        const rim = (k: number): [number, number] => { const q = Math.abs(k), e = k < 0 ? right : left; if (!twin) return [k, at(k)]; const w = q < PI / 2 ? q / (PI / 2) * e : e + (q - PI / 2) / (PI / 2) * (PI - e), a = to + (k < 0 ? -w : w), r = at(a); return [a, q <= PI / 2 ? min(r, half / max(.02, cos(w))) : r]; };
        for (let k = 0; k < RAYS; k++) { if (!twin) { bx[k] = COS[k] * shape[k]; by[k] = SIN[k] * shape[k]; continue; } const e = TAU * k / RAYS, [a, r] = rim(e > PI ? e - TAU : e); bx[k] = cos(a) * r; by[k] = sin(a) * r; }
        const stride = close ? 1 : 2; for (let k = 0; k < RAYS; k += stride) { const w = warp(s.x + bx[k], s.y + by[k]); wx[k] = w.x - s.x; wy[k] = w.y - s.y; }
        if (!close) for (let k = 1; k < RAYS; k += 2) { const l = k - 1, n = (k + 1) % RAYS; wx[k] = bx[k] + (wx[l] - bx[l] + wx[n] - bx[n]) / 2; wy[k] = by[k] + (wy[l] - by[l] + wy[n] - by[n]) / 2; }
        // The skin asks for its centre and then for ring after ring, always in the order of the rays.
        let turn = -1; b.skins.add((u, v, out) => { const k = turn++; if (k < 0) { out.x = s.x; out.y = s.y; return .5; } const i = k % RAYS, q = sqrt(u * u + v * v); out.x = s.x + wx[i] * q; out.y = s.y + wy[i] * q; return .5 / max(.4, sqrt(max(0, 1 - q * q))); }, { path: 0, rim: 0, edge: .06, ink: [skin[0] * .05 * tone * .8 * light + tubule[0] * .022 * light, skin[1] * .05 * tone * .8 * light + tubule[1] * .022 * light, skin[2] * .05 * tone * .8 * light + tubule[2] * .022 * light], rough: 1.1, grain: close ? 9 : 14, sx: s.r, seed: c.id % 90 }, close || egg ? 4 : 3, RAYS);
        // The skin of actin, brighter in a cell that has rounded up. The section cuts it upright here, slanting there: thin and bright, or broad and dim.
        const wide = close ? .0095 : .0072, stainAt = (x: number, y: number) => {
          const X = (x + slideX) / size, Y = (y + slideY) / size, lean = grit(300 + 2.1 * X + 3.7 * Y) * grit(700 + 2.3 * Y - 3.1 * X), spot = grit(900 + 23 * X + 19 * Y) * .8 + grit(50 + 7 * X - 9 * Y) * .9;
          b.threads.to(x, y, 0, wide * (1 + 5 * lean), (.18 + spot) / (1 + 2.2 * lean));
        }, mark = (x: number, y: number) => { const w = warp(x, y); stainAt(w.x, w.y); }, spot = (k: number) => { const [a, r] = rim(k); mark(s.x + cos(a) * r, s.y + sin(a) * r); };
        const course = (from: number, to: number) => { if (from >= 0) for (const f of close ? [.5, 1] : [1]) stainAt(s.x + lerp(wx[from], wx[to], f), s.y + lerp(wy[from], wy[to], f)); else stainAt(s.x + wx[to], s.y + wy[to]); };
        b.threads.start(0, dim(skin, .5 * tone * dividing * light)); if (twin) for (let k = 0; k <= RAYS; k++) { const e = PI / 2 + PI * k / RAYS; spot(e > PI ? e - TAU : e); } else for (let k = 0; k <= RAYS; k++) course(k ? k - 1 : -1, k % RAYS); b.threads.stop();
        if (twin && s.furrow > .04 && s.twin > i) { b.threads.start(0, dim(skin, tone * dividing * s.furrow * light)); for (let k = -3; k <= 3; k++) { const f = (k + 3) / 6, [a0, r0] = rim(PI / 2), [a1, r1] = rim(-PI / 2); mark(s.x + lerp(cos(a0) * r0, cos(a1) * r1, f), s.y + lerp(sin(a0) * r0, sin(a1) * r1, f)); } b.threads.stop(); }
        // Ruffles and short bristles of actin under and over the membrane.
        const tufts = close ? 54 : egg ? 14 : 4; for (let j = 0; j < tufts; j++) { const k = floor(TABLE[(j * 3 + c.id * 11 + (s.twin > i ? 5 : 0)) & 2047] * RAYS), a = twin ? atan2(by[k], bx[k]) : TAU * k / RAYS, w = { x: s.x + wx[k], y: s.y + wy[k] }, l = s.r * (.025 + .07 * TABLE[(j + c.id * 7) & 2047]) * (.7 + .3 * sin(t * .5 + j)), e = a + PI + 1.8 * (TABLE[(j * 5 + c.id) & 2047] - .5); if (twin && cos(a - to) > .3) continue; b.threads.start(0, dim(skin, .4 * tone * light)); b.threads.to(w.x, w.y, 0, wide); b.threads.to(w.x + cos(e) * l, w.y + sin(e) * l, 0, wide * .6, .3); b.threads.stop(); }
        if (c.m < 0) {
          const wake = ease(c.age / 3), x = c.x + .02 * wave(t * .2, c.id) * s.r, y = c.y + .02 * wave(t * .23, c.id + 9) * s.r, e = c.id * 2.4, r = s.r * lerp(.36, .44, wake); nucleus(b, c, x, y, r, light * stain, 0, c.id % 50);
          const ox = x + cos(e) * r * 1.12, oy = y + sin(e) * r * 1.0; b.nuclei.put(ox, oy, 0, s.r * .04, 0, tubule, 0, .8, c.id, .6, .9 * light); b.nuclei.put(ox, oy, .4 * size, s.r * .16, 0, tubule, 0, .8, c.id, .8, .3 * light); if (powered) {
            // Mitochondria: short worms that creep, bend and gather round the nucleus.
            const many = close ? 46 : 11; for (let j = 0; j < many; j++) { const a = TAU * unitAt(key, j + c.id * 3, 1453) + .25 * wave(t * .12, j + c.id), q0 = lerp(r * 1.2, at(a) * .86, unitAt(key, j + c.id, 1454) ** 1.4), h = a + PI / 2 + 1.4 * (unitAt(key, j + c.id, 1455) - .5), l = s.r * (.2 + .16 * unitAt(key, j, 1456)); const mx = s.x + cos(a) * q0, my = s.y + sin(a) * q0, ch = cos(h), sh = sin(h), bits = close ? 11 : 5; b.threads.start(0, dim(tubule, .8 * light * wake)); for (let i = 0; i <= bits; i++) { const f = i / bits - .5, side = .15 * l * sin(f * 6 + t * .7 + j) + .045 * l * sin(f * 11 + j * 3 - t * .4); b.threads.to(mx + ch * l * f - sh * side, my + sh * l * f + ch * side, (TABLE[(j * 3 + c.id) & 2047] - .5) * size * .5, s.r * .016 * (.7 + .7 * grit(j * 7 + f * 5)), .3 + 1.1 * grit(j * 11 + f * 6 + c.id)); } b.threads.stop(); }
          } else web(b, ox, oy, light * wake * tone, close ? 74 : 14, c.id * 7 % 900, a => { const q = at(a); return max(.05, q - (cos(a) * (ox - s.x) + sin(a) * (oy - s.y))); });
          for (let j = 0; j < (close ? 34 : 5); j++) { const a = TAU * unitAt(key, j + c.id * 3, 1451) + .1 * wave(t * .2, j), q = lerp(r * 1.15, at(a) * .9, unitAt(key, j + c.id, 1452)); const e = TABLE[(j * 9 + c.id) & 2047]; b.grains.put(s.x + cos(a) * q, s.y + sin(a) * q, .3 * size * (e - .5), s.r * (.01 + .022 * e * e), 0, dim(skin, .55 * light * e), 0, .7, a + j); }
        } else if (s.twin < 0 || s.twin > i) division(b, c, light, () => s.r * .75);
      });
    },
  };
}
