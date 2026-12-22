// Checks the stroke of the medusae against published ranges (docs/MOTION-MATH.md section 1):
// share of the cycle spent closing, pulse rate against size, how the speed surges and what part of
// the way is made after the bell has opened, uneven beats, turns led by the inner side, and the
// same motion for the same seed at any frame rate. `--table` prints every animal.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
globalThis.location ??= new URL('http://localhost/');
const within = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v.toFixed(3)} is outside ${a}..${b}`);
const median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
try {
  const load = (file) => vite.ssrLoadModule(`/src/${file}.ts`);
  const [{ fromSeed, planOf }, { buildPlan }, { creatureKey }, { Bell, pulseAt }] = await Promise.all(['genome/genome', 'creature/plans', 'creature/coat', 'motion/bell'].map(load));
  const forms = new Map(), rows = [];
  for (let seed = 1000000; rows.length < 60; seed++) {
    const g = fromSeed(seed);
    if (planOf(g) !== 'bell') continue;
    const plan = buildPlan(g, creatureKey(g)), spec = plan.motion.bell, form = plan.oddity;
    const seen = forms.get(form) ?? 0;
    if (seen >= 7) continue;
    forms.set(form, seen + 1);
    const b = new Bell(spec), D = 2 * spec.radius, fps = 120, starts = [], closed = [], v = [];
    let n = 0, way = 0, after = 0, top = 0, topAt = 0, startAt = 0;
    for (let i = 0; i < fps * 90; i++) {
      b.step(1 / fps, 1);
      const p = pulseAt(b.beat.x, b.gait.close, b.gait.open);
      if (b.pulses !== n) { if (n > 1) { starts.push(i / fps); closed.push((topAt - startAt) / fps); } n = b.pulses; top = 0; startAt = i; }
      if (p > top) { top = p; topAt = i; }
      if (i < fps * 10) continue;
      v.push(b.speed / D); way += b.speed; if (b.beat.x > b.gait.close + b.gait.open * 0.75) after += b.speed;
    }
    const gaps = starts.slice(1).map((t, i) => t - starts[i]), T = median(gaps), sd = Math.sqrt(mean(gaps.map((x) => (x - mean(gaps)) ** 2)));
    const r = { seed, form, cm: spec.cm, fineness: b.gait.fineness, jet: b.gait.jet, hz: 1 / T, share: median(closed) / T, uneven: sd / mean(gaps), mean: mean(v), low: Math.min(...v), high: Math.max(...v), after: after / way };
    rows.push(r);
    if (process.argv.includes('--table')) console.log(form.padEnd(8), seed, ...Object.entries(r).slice(2).map(([k, x]) => `${k} ${x.toFixed(2)}`));
    const name = `${form} ${seed}`, still = form === 'upside';
    within(r.uneven, 0.1, 0.6, `${name} unevenness of the beat`);
    if (still) { within(r.share, 0.3, 0.5, `${name} closing share`); within(r.hz, 0.5, 1.3, `${name} rate`); assert.equal(r.high, 0, 'an upside-down medusa stays where it lies'); continue; }
    // Aurelia of 3 cm about 0.2, Cyanea of 50 cm 0.37, cubomedusae 0.2 to 0.3.
    within(r.share, 0.18, 0.4, `${name} closing share`);
    // At its slowest 0.1 to 0.35 of its fastest (Gemmell 2013); a jetter may nearly stop.
    within(r.low / r.high, 0.05, 0.4, `${name} slowest over fastest`);
    // Rowers make about 0.3 of the way while the bell rests open.
    if (r.jet < 0.05) within(r.after, 0.2, 0.55, `${name} way made at rest`);
  }
  assert.equal(forms.size, 9, 'every form was seen');
  // Rate against size on the rowers: Hu et al. f = 1.1 D^-0.51.
  const rowers = rows.filter((r) => r.jet < 0.05 && r.form !== 'upside'), x = rowers.map((r) => Math.log(r.cm)), y = rowers.map((r) => Math.log(r.hz)), mx = mean(x), my = mean(y);
  const slope = x.reduce((s, a, i) => s + (a - mx) * (y[i] - my), 0) / x.reduce((s, a) => s + (a - mx) ** 2, 0);
  within(slope, -0.75, -0.3, 'slope of rate against size');
  within(Math.exp(mean(rowers.map((r) => Math.log(r.hz / (1.1 * r.cm ** -0.51))))), 0.75, 1.3, 'rate against the law');
  const jetters = rows.filter((r) => r.jet > 0.9);
  assert.ok(jetters.length > 2 && mean(jetters.map((r) => r.hz * r.cm ** 0.51)) > 1.5, 'jetters beat faster than rowers of their size');
  // A turn: the side it turns towards closes first and hardest, and the axis follows.
  const spec = { radius: 1, height: 0.4, cm: 12, seed: 7 }, t = new Bell(spec);
  let lead = 0; for (let i = 0; i < 60 * 12; i++) { t.step(1 / 60, 1, { x: 0.5, z: 0 }); if (i < 240) lead += t.beat.z / 240; }
  assert.ok(lead > 0.02, 'the inner side leads'); within(2 * Math.asin(-t.tilt.z), 0.3, 0.7, 'it leans where it was asked to');
  // Same seed, same swimming, at 60 and at 30 frames a second.
  const a = new Bell(spec), b = new Bell(spec);
  for (let i = 0; i < 600; i++) { a.step(1 / 60); if (i % 2) b.step(1 / 30); }
  within(Math.abs(a.beat.x - b.beat.x) + Math.abs(a.speed - b.speed), 0, 1e-6, 'difference between frame rates');
  console.log(`bell-motion: ok, ${rows.length} medusae of ${forms.size} forms, rate slope ${slope.toFixed(2)}, way made at rest ${mean(rowers.map((r) => r.after)).toFixed(2)}, closing share ${Math.min(...rows.map((r) => r.share)).toFixed(2)} to ${Math.max(...rows.map((r) => r.share)).toFixed(2)}`);
} finally { await vite.close(); }
