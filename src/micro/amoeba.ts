import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { flowArms, pondKind } from '../genome/microKinds';
import { relief } from './lancea';
import { CLEAR, Pump, TAU, absorb, atan2, clamp, cos, ease, exp, floor, hypot, keyOf, lerp, max, min, outward, PI, sin, sqrt, walk, type Life, type Point } from './life';

interface Arm { x: number; y: number; r: number; a: number; grow: number; until: number; out: boolean }
const M = 200;

/**
 * An amoeba is a stream inside a skin it builds as it goes. Tips stay where they touch the glass while the body
 * is poured into them. The inner cytoplasm runs forward in a plug, sets at the tip, and rests until the tail
 * comes over it and melts it again: the fountain of a creeping cell.
 */
export function fluentia(g: Genome): Life {
  const p = g.plan, kind = pondKind(g, 'flow'), key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1000 + k), random = walk(key ^ 0x3a17);
  const cap = kind === 'cap', one = kind === 'stream', most = flowArms(g);
  const core = one ? .36 + .09 * p.flare : cap ? .33 : .3 + .08 * p.flare, thick = one ? .33 + .08 * p.flare : cap ? .065 + .025 * p.gap : .12 + .08 * p.gap;
  const reach = one ? .78 + .35 * p.tall : cap ? 1 + .2 * p.tall : .88 + .4 * p.tall, speed = one ? .062 : cap ? .03 : .042, thorn = kind === 'hands' && p.skirt > .55;
  let heading = TAU * at(1), t = 0, cx = 0, cy = 0;
  const arms: Arm[] = [];
  const v = { x: 0, y: 0 };
  function sprout(a: number) { arms.push({ x: cos(a) * core * .6, y: sin(a) * core * .6, r: thick * (.8 + .5 * random()), a, grow: 0, until: t + (one ? 9 : 5) + 6 * random(), out: true }); }

  /** Signed distance to the soft union of the body and its arms. All of them leave from the middle, so rays meet the edge once. */
  function shape(x: number, y: number) {
    const s = .07; let sum = exp(-(hypot(x, y) - core) / s);
    for (const q of arms) {
      const l = q.x * q.x + q.y * q.y || 1e-6, f = clamp((x * q.x + y * q.y) / l);
      sum += exp(-(hypot(x - q.x * f, y - q.y * f) - q.r * (thorn ? 1.25 - .85 * f : 1)) / s);
    }
    return -s * Math.log(sum);
  }
  const ox = new Float32Array(M + 1), oy = new Float32Array(M + 1), angle = new Float32Array(M + 1);
  const warp = (x: number, y: number, out: Point) => {
    // The slide is not a drawing board: arms bend a little, slowly.
    const k = .05, d = hypot(x, y);
    out.x = cx + x + k * d * sin(3.1 * y + t * .21 + key % 7); out.y = cy + y + k * d * sin(2.7 * x - t * .17 + key % 5);
  };
  function outline() {
    // Rays gather where the arms are.
    const dense = 256, sums = new Float32Array(dense + 1);
    for (let i = 0; i < dense; i++) {
      const a = TAU * i / dense; let k = 1;
      for (const q of arms) { const d = Math.abs(((a - atan2(q.y, q.x) + 5 * PI) % TAU) - PI), l = hypot(q.x, q.y); k += 7 * l * exp(-((d / .22) ** 2)); }
      sums[i + 1] = sums[i] + k;
    }
    for (let i = 0, j = 0; i < M; i++) {
      const goal = sums[dense] * i / M; while (sums[j + 1] < goal) j++;
      const a = TAU * (j + (goal - sums[j]) / (sums[j + 1] - sums[j])) / dense, c = cos(a), s = sin(a);
      let r = core * .7; for (let k = 0; k < 16; k++) { const d = shape(c * r, s * r); if (d > -.002) break; r -= d * .95; }
      r *= 1 + .012 * sin(9 * a + t * .8) + .008 * sin(17 * a - t);
      ox[i] = c * r; oy[i] = s * r; angle[i] = a;
    }
    ox[M] = ox[0]; oy[M] = oy[0];
  }
  const skin = (u: number, w: number, out: Point) => {
    const e = (atan2(w, u) + TAU) % TAU / TAU * M, i = min(M - 1, floor(e)), k = e - i, r = hypot(u, w);
    warp(lerp(ox[i], ox[i + 1], k) * r, lerp(oy[i], oy[i + 1], k) * r, out);
    return .2;
  };

  // Everything that rides the stream.
  const n = cap ? 130 : 330, px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n), pr = new Float32Array(n);
  const nuclei = one ? 1 : cap ? 2 : p.oddity > .6 ? 3 : 1, meals = 5;
  for (let i = 0; i < n; i++) {
    const a = TAU * at(i, 2), d = core * sqrt(at(i, 3)); px[i] = d * cos(a); py[i] = d * sin(a); pz[i] = .15 * (at(i, 4) - .5);
    pr[i] = i < nuclei ? core * (.27 + .06 * p.size) / sqrt(nuclei) : i === nuclei ? 0 : i <= nuclei + meals ? .035 + .03 * at(i, 5) : .006 + .021 * at(i, 5) ** 3;
  }
  const pump = new Pump(11, at(7));
  const prey = { x: 1.4 * cos(heading), y: 1.4 * sin(heading), a: 0, state: 'free' as 'free' | 'held', slot: nuclei + 1, age: 0, r: .055 };
  const flowAt = (x: number, y: number, out: Point) => {
    out.x = v.x * 1.15; out.y = v.y * 1.15;
    for (const q of arms) {
      const l = hypot(q.x, q.y) || 1e-4, f = (x * q.x + y * q.y) / (l * l); if (f < -.1 || f > 1.2) continue;
      const d = hypot(x - q.x * f, y - q.y * f) / q.r; if (d > 1.1) continue;
      const k = q.grow * 1.5 * (1 - d * d * .8) * ease(f * 4 + .4); out.x += q.x / l * k; out.y += q.y / l * k;
    }
  };
  const e = { x: 0, y: 0 }, o = { x: 0, y: 0 };
  function live(dt: number, shift: (x: number, y: number) => void) {
    t += dt;
    heading += (.12 * sin(t * .09 + key % 9) + .05 * sin(t * .31)) * dt;
    const hunting = prey.state === 'free' && hypot(prey.x, prey.y) < 1.5;
    const aim = hunting ? atan2(prey.y, prey.x) : heading;
    if (hunting) heading += sin(aim - heading) * dt * .16;
    // New arms leave from the front, some to either side.
    const active = arms.filter(q => q.out).length;
    if (active < (one ? 1 : cap ? 3 : 2) || (arms.length < most && random() < dt * .35)) if (arms.length < most) {
      let best = aim, room = -1; for (let i = 0; i < 6; i++) { const a = aim + (random() - .5) * (one ? .7 : cap ? 5.4 : 3.2); let d = 9; for (const q of arms) d = min(d, Math.abs(sin((a - atan2(q.y, q.x)) / 2))); if (d > room) { room = d; best = a; } }
      sprout(best);
    }
    let wx = 0, wy = 0;
    for (const q of arms) { const l = hypot(q.x, q.y); if (q.out) { wx += q.x / l * (cos(q.a - aim) + 1.2); wy += q.y / l * (cos(q.a - aim) + 1.2); } }
    const w = hypot(wx, wy) || 1, go = speed * (.75 + .35 * sin(t * .5)); v.x += (wx / w * go - v.x) * dt * .8; v.y += (wy / w * go - v.y) * dt * .8;
    for (let i = arms.length - 1; i >= 0; i--) {
      const q = arms[i], l = hypot(q.x, q.y) || 1e-4;
      if (q.out && (t > q.until || l > reach * 1.25 || cos(atan2(q.y, q.x) - heading) < -.75)) q.out = false;
      const rate = q.out ? speed * (l < reach ? 3.1 : 1) * (1 + .3 * sin(t * 1.3 + i)) : -speed * (cap ? 3.4 : 2.4); q.grow += (rate - q.grow) * dt * 1.8;
      // The tip holds on to the glass while the body moves.
      q.x += q.x / l * q.grow * dt - v.x * dt; q.y += q.y / l * q.grow * dt - v.y * dt;
      if (!q.out && hypot(q.x, q.y) < core * .7) arms.splice(i, 1);
    }
    cx += v.x * dt; cy += v.y * dt; const k = 1 - exp(-dt * .9), dx = cx * k, dy = cy * k; cx -= dx; cy -= dy; shift(-dx, -dy);
    pr[nuclei] = .02 + (one ? .13 : .085) * pump.at(t).size;
    for (let i = 0; i < n; i++) {
      const d = shape(px[i], py[i]), behind = -(px[i] * cos(heading) + py[i] * sin(heading)) / core, deep = max(ease((-d - .02) / (one ? .11 : .05)), ease((behind - .35) * 2.5)); flowAt(px[i], py[i], e);
      const jig = .05 * sqrt(dt) * (i < nuclei ? .1 : 1);
      // Set gel stays with the glass, so it slides back against the body.
      px[i] += (lerp(0, e.x, deep) - v.x) * dt + (random() - .5) * jig; py[i] += (lerp(0, e.y, deep) - v.y) * dt + (random() - .5) * jig;
      const lim = -.012 - pr[i] * .85, now = shape(px[i], py[i]);
      if (now > lim) { const h = .01, gx = shape(px[i] + h, py[i]) - shape(px[i] - h, py[i]), gy = shape(px[i], py[i] + h) - shape(px[i], py[i] - h), l = hypot(gx, gy) || 1, m = min(.03, now - lim); px[i] -= gx / l * m; py[i] -= gy / l * m; }
      const far = hypot(px[i], py[i]) / core; if (i <= nuclei && far > .8) { px[i] *= 1 - dt * .9; py[i] *= 1 - dt * .9; }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < min(i, nuclei + meals + 1); j++) {
      const q = (pr[i] + pr[j]) * .92, x = px[i] - px[j], y = py[i] - py[j]; if (x > q || x < -q || y > q || y < -q) continue;
      const d = hypot(x, y) || 1e-4; if (d >= q) continue; const m = (q - d) / d * .3; px[i] += x * m; py[i] += y * m; if (j !== nuclei && i <= nuclei + meals) { px[j] -= x * m; py[j] -= y * m; }
    }
    // Granules keep their distance, so the stream stays full from the tail to the tips.
    const gap = cap ? .06 : one ? .062 : .056; for (let i = nuclei + meals + 1; i < n; i++) for (let j = nuclei + meals + 1; j < i; j++) {
      const x = px[i] - px[j]; if (x > gap || x < -gap) continue; const y = py[i] - py[j]; if (y > gap || y < -gap) continue;
      const d = hypot(x, y) || 1e-4; if (d >= gap) continue; const m = (gap - d) / d * min(.25, dt * 1.6); px[i] += x * m; py[i] += y * m; px[j] -= x * m; py[j] -= y * m;
    }
    // A small ciliate wanders near, is touched, walled in, and goes quiet in its vacuole.
    prey.age += dt;
    if (prey.state === 'free') {
      prey.a += (random() - .5) * sqrt(dt) * 3; const s = .06 + .05 * sin(t * .7); prey.x += (cos(prey.a) * s - v.x - prey.x * .02) * dt; prey.y += (sin(prey.a) * s - v.y - prey.y * .02) * dt;
      if (shape(prey.x, prey.y) < -.01) { prey.state = 'held'; prey.age = 0; px[prey.slot] = prey.x; py[prey.slot] = prey.y; pr[prey.slot] = prey.r * 1.5; }
      if (hypot(prey.x, prey.y) > 2.6) { prey.x *= .9; prey.y *= .9; prey.a += PI; }
    } else if (prey.age > 24) {
      prey.state = 'free'; prey.age = 0; prey.slot = nuclei + 1 + (prey.slot - nuclei) % meals; const a = heading + (random() - .5) * 1.4; prey.x = 1.9 * cos(a); prey.y = 1.9 * sin(a); prey.a = a + PI;
    }
  }
  sprout(heading); if (!one) { sprout(heading + 1.2); sprout(heading - 1.4); }
  for (let i = 0; i < 260; i++) live(.06, () => {});
  outline();
  const hue = g.palette.hue, stain = absorb(.8, .09, hue, .13), food = [absorb(.6, .15, 130, .8), absorb(.55, .13, 60, .9), absorb(.6, .12, 25, .7)], brown = absorb(.62, .12, 45 + 45 * p.lean, .85), nucleus = absorb(.7, .1, hue + 190, .22);
  const rows = 5 + floor(3 * p.ribs), wide = .55 + .1 * p.size;
  return {
    light: relief(p.rise * .6 + .4 * g.palette.light, .24, .1), span: (one ? 260 : cap ? 110 : 420) * (.8 + .4 * p.size),
    motus: cap ? ['Creeps under its shell', 'Striscia sotto il guscio'] : ['Pours itself forward', 'Si versa in avanti'], spread: .15,
    company: { specks: 130, bacteria: 22, neighbours: 1, strength: .6 },
    centre(out) { warp(px[0], py[0], out); },
    step(dt, _b, drop) { live(dt, (x, y) => drop.shift(x, y)); outline(); },
    draw(b) {
      b.cilia.ink.value.set(.1, 0, 0, 0);
      b.skins.add(skin, { path: .95, rim: .1, edge: .05, ink: stain, rough: .1, grain: 14, sx: .8, seed: key % 91, flowX: cx }, 14, M);
      for (let i = 0; i < n; i++) {
        warp(px[i], py[i], o); const r = pr[i], z = pz[i];
        if (i < nuclei) { b.nuclei.put(o.x, o.y, z, r, .24, nucleus, 0, .88, i + t * .05, 1.2); b.grains.put(o.x, o.y, z, r, .05, CLEAR, 1, .88, i + t * .05); b.nuclei.put(o.x, o.y, z, r * .55, .14, CLEAR, 0, 1, 0, .8); }
        else if (i === nuclei) { b.grains.put(o.x, o.y, z, r, -.3, CLEAR); b.grains.put(o.x, o.y, z, r, .04, CLEAR, 1); for (let k = 0; k < 9; k++) b.grains.put(o.x + cos(k * .7) * (r + .02), o.y + sin(k * .7) * (r + .02), z, .009 + .01 * pump.at(t).canal, -.05, CLEAR); }
        else if (i <= nuclei + meals) {
          const held = prey.state === 'held' && prey.slot === i, old = held ? ease(prey.age / 20) : 1;
          b.grains.put(o.x, o.y, z, r, -.08, CLEAR, .6); const c = food[i % 3];
          b.nuclei.put(o.x, o.y, z, r * lerp(.78, .6, old), .13, c, 0, .9, i, 1.3, .6 + .4 * at(i, 8));
        } else if (i % 5 === 0) b.grains.put(o.x, o.y, z, r * .8 + .006, .24, CLEAR, 0, .5, i * 2.1 + t * .2 * sin(i)); // crystals
        else b.grains.put(o.x, o.y, z, r, i % 7 ? .05 + r * 2.6 : -.07, i % 11 ? CLEAR : food[1], 0, 1);
      }
      if (prey.state === 'free') {
        warp(prey.x, prey.y, o); const r = prey.r; b.grains.put(o.x, o.y, 0, r, .4, food[0], .1, .68, prey.a); b.grains.put(o.x - cos(prey.a) * r * .3, o.y - sin(prey.a) * r * .3, 0, r * .3, .16, CLEAR);
        for (let i = 0; i < 16; i++) { const a = TAU * i / 16, x = cos(a) * r, y = sin(a) * r * .68, c = cos(prey.a), s = sin(prey.a); b.cilia.put(o.x + x * c - y * s, o.y + x * s + y * c, 0, prey.a + atan2(y, x * .5), .03, t * 9 + i, .7, .8); }
      }
      // Folds of the skin at the tail.
      const tail = heading + PI; for (let i = -4; i <= 4; i++) {
        const a = tail + i * .16, edge = (q: number, out: Point) => { const f = q / TAU * M, j = ((floor(f) % M) + M) % M; warp(ox[j], oy[j], out); };
        let j = 0, near = 9; for (let k = 0; k < M; k++) { const d = Math.abs(sin((angle[k] - a) / 2)); if (d < near) { near = d; j = k; } }
        const m = outward(edge, j / M * TAU, o); warp(ox[j], oy[j], o); b.grains.put(o.x, o.y, 0, .022 + .012 * at(i + 9, 9), .16, CLEAR, 0, .7, m);
      }
      if (cap) {
        // The shell: a dome of chitin with a round mouth, pitted in rows.
        const lift = .012 * sin(t * .4); b.skins.add((u, w, out) => { out.x = cx + u * wide + lift; out.y = cy + w * wide; return .24; }, { path: 1.1, rim: .24, edge: .045, ink: brown, rimInk: brown, rough: .1, grain: 24, sx: wide, seed: 3 }, 12, 96);
        for (let i = 1; i <= rows; i++) { const m = floor(i * 6.2); for (let k = 0; k < m; k++) { const a = TAU * k / m + i * .5, r = wide * (.32 + .62 * i / rows); b.grains.put(cx + cos(a) * r, cy + sin(a) * r, .1, wide * .3 / rows, .1, brown, .85, lerp(1, .55, i / rows), a + PI / 2, 0, .3); } }
        b.grains.put(cx, cy, -.05, wide * .3, -.2, CLEAR, .3); b.grains.put(cx, cy, -.05, wide * .3, .25, brown, 1);
        if (p.oddity > .5) for (let k = 0; k < 7; k++) { const a = TAU * k / 7 + .4; b.threads.start(.3, brown); b.threads.to(cx + cos(a) * wide * .97, cy + sin(a) * wide * .97, 0, .035); b.threads.to(cx + cos(a) * wide * 1.24, cy + sin(a) * wide * 1.24, 0, .004); b.threads.stop(); }
      }
    },
  };
}
