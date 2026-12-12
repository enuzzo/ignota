// Replay display timestamps without sleeping or making assumptions about the host GPU.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { Pacer } = await vite.ssrLoadModule('/src/render/pacer.ts');
  const frame = 1000 / 60;
  function replay(locked = false, start = 'high') {
    let now = 0;
    const changes = [];
    const record = () => {
      assert.notEqual(changes.at(-1)?.now, now, 'more than one resize for the same frame');
      const { tier, scale } = pacer.state;
      assert.ok(scale >= .6 && scale <= 1);
      changes.push({ now, tier, scale });
    };
    const pacer = new Pacer({ setScale: record, setTier: record }, start);
    pacer.locked = locked;
    pacer.grace();
    const run = (seconds, interval) => {
      const until = now + seconds * 1000;
      for (let i = 0; now < until; i++) {
        const gap = typeof interval === 'function' ? interval(i, pacer.state) : interval;
        const dt = pacer.tick(now += gap);
        assert.ok(dt >= 0 && dt <= .05);
      }
    };
    return { run, changes, pacer };
  }
  for (const fps of [20, 30, 40, 50, 55, 58]) {
    const { run, changes, pacer } = replay();
    run(8, 1000 / fps);
    assert.ok(changes[0]?.now < 1200, 'slow start ignored at ' + fps + ' fps');
    assert.equal(pacer.state.tier, 'low');
    assert.ok(Math.abs(pacer.state.scale - .6) < 1e-6);
    for (let i = 1; i < changes.length; i++) assert.ok(changes[i].scale <= changes[i - 1].scale);
    console.log(fps + ' fps, first response at', Math.round(changes[0].now), 'ms, low at', Math.round(changes.at(-1).now), 'ms');
  }
  for (const fps of [60, 90, 120]) {
    const { run, changes } = replay();
    run(14, i => 1000 / fps + (i % 2 ? .25 : -.25));
    run(4, i => i % 6 ? 1000 / 120 : 25);
    run(3, i => i === 30 ? 190 : frame);
    run(.1, 3000);
    run(1, frame);
    assert.deepEqual(changes, []);
  }
  const locked = replay(true);
  locked.run(6, i => i % 2 ? 2 * frame : frame);
  assert.equal(locked.pacer.state.tier, 'high');
  assert.ok(Math.abs(locked.pacer.state.scale - .6) < 1e-6);
  const loaded = replay();
  loaded.run(6, (_, s) => s.scale > .85 ? 2 * frame : frame);
  assert.equal(loaded.pacer.state.tier, 'high');
  assert.ok(loaded.pacer.state.scale <= .85);
  loaded.pacer.grace(4000);
  const initial = loaded.changes.length;
  loaded.run(4, frame);
  assert.equal(loaded.changes.length, initial, 'warmup must never buy a resolution upgrade');
  loaded.run(15, frame);
  assert.equal(loaded.pacer.state.scale, 1);
  for (const start of ['medium', 'high']) {
    const { run, pacer } = replay(false, start);
    run(5, 2 * frame);
    assert.equal(pacer.state.tier, 'low');
    pacer.grace();
    run(65, frame);
    assert.equal(pacer.state.tier, start);
    assert.equal(pacer.state.scale, 1);
  }
  const busy = replay();
  busy.run(5, 2 * frame);
  busy.run(30, (_, s) => s.tier === 'low' ? frame : 2 * frame);
  assert.equal(busy.pacer.state.tier, 'low');
  assert.equal(busy.pacer.state.scale, 1);
  assert.equal(busy.changes.filter(x => x.tier === 'medium').length, 2, 'failed upgrade must back off');
  console.log('Fast displays, stalls, resume, tier lock, load feedback and recovery passed.');
} finally { await vite.close(); }
