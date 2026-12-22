// Checks animals that drift and swim with their arms (docs/MOTION-MATH.md section 6): sets that beat
// in turn, bouts and rests, a push that wins over the return, points that know
// their arm, and the same motion for the same seed at any frame rate.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
globalThis.location ??= new URL('http://localhost/');
const within = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v.toFixed(3)} is outside ${a}..${b}`);
try {
  const load = (file) => vite.ssrLoadModule(`/src/${file}.ts`);
  const [{ fromSeed, planOf }, { buildPlan }, { creatureKey }, { Arms, rowAt }] = await Promise.all(['genome/genome', 'creature/plans', 'creature/coat', 'motion/arms'].map(load));
  const seen = new Map();
  for (let seed = 1000000; seed < 1004000; seed++) {
    const g = fromSeed(seed);
    if (!['frond', 'tube'].includes(planOf(g))) continue;
    const plan = buildPlan(g, creatureKey(g)), spec = plan.motion?.arms;
    if (!spec) continue;
    const name = `${plan.family} ${seed}`;
    if ((seen.get(plan.family) ?? 0) >= 3) continue;
    seen.set(plan.family, (seen.get(plan.family) ?? 0) + 1);
    assert.equal(plan.mode, 'drift', `${name} is free`);
    // Every set is there, and every arm starts at its root.
    const sets = new Set(), s = plan.body.parts[0].sample(0.5, 0, {});
    for (const part of plan.body.parts) for (let i = 0; i <= 60; i++) { part.sample(i / 60, 1, s); const k = Math.floor(s.g); if (k) sets.add(k); within(s.g - k, 0, 0.981, `${name} place on the arm`); }
    assert.equal(sets.size, spec.sets, `${name} has ${spec.sets} sets of arms`);
    const a = new Arms(spec), fps = 60; let way = 0, swam = 0, high = 0, bouts = 0, was = false;
    for (let i = 0; i < fps * 180; i++) {
      a.step(1 / fps); assert.ok(Number.isFinite(a.speed + a.surge + a.beat.x), `${name} is finite`);
      if (a.swimming && !was) bouts++; was = a.swimming;
      if (a.swimming) { swam += 1 / fps; way += a.speed / fps; high = Math.max(high, a.speed); }
    }
    if (!spec.swims) { assert.equal(bouts, 0, `${name} never swims`); continue; }
    within(bouts, 3, 9, `${name} bouts in three minutes`); within(swam / bouts, 8, 20, `${name} length of a bout`);
    within(way / swam / spec.span, 0.06, 0.6, `${name} spans a second`);
  }
  assert.ok([...seen.keys()].filter((k) => k.startsWith('crinoid')).length === 5, 'the five crinoids are free');
  // Three sets, a third apart: some arm is always pushing, and never all of them.
  for (let x = 0; x < 1; x += 0.01) {
    const push = [0, 1, 2].filter((k) => rowAt(x - k / 3 + 1e-3, 1 / 3, 1 / 3) < rowAt(x - k / 3, 1 / 3, 1 / 3) - 1e-9).length;
    assert.ok(push <= 1 || x % (1 / 3) < 0.02 || 1 / 3 - (x % (1 / 3)) < 0.02, 'one set pushes at a time');
  }
  const spec = { axis: { x: 0, y: 1, z: 0 }, heart: { x: 0, y: 0, z: 0 }, span: 2, sets: 3, rate: 1 / 3, power: 1 / 3, back: 1 / 3, lag: 0.1, cancel: 0.35, speed: 0.3, swims: 1, seed: 7 };
  const a = new Arms(spec), b = new Arms(spec);
  for (let i = 0; i < 1200; i++) { a.step(1 / 60); if (i % 2) b.step(1 / 30); }
  within(Math.abs(a.beat.x - b.beat.x) + Math.abs(a.speed - b.speed), 0, 1e-6, 'difference between frame rates');
  console.log(`arms-motion: ok, ${[...seen].map(([k, n]) => `${k} ${n}`).join(', ')}`);
} finally { await vite.close(); }
