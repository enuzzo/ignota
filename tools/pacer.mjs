// Replay display timestamps without sleeping or making assumptions about the host GPU.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { Pacer } = await vite.ssrLoadModule('/src/render/pacer.ts');
  const frame = 1000 / 60;
  function replay(locked = false, start = 'high', handheld = false) {
    let now = 0;
    const changes = [];
    const record = () => {
      assert.notEqual(changes.at(-1)?.now, now, 'more than one resize for the same frame');
      const { tier, scale } = pacer.state;
      assert.ok(scale >= .6 && scale <= 1);
      changes.push({ now, tier, scale });
    };
    const pacer = new Pacer({ setScale: record, setTier: record }, start, undefined, handheld);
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
  // A phone saving its battery: thirty pictures a second whatever it draws. All that was taken is given back, once.
  const saving = replay(false, 'medium', true);
  saving.run(12, i => 2 * frame + (i % 2 ? .4 : -.4));
  assert.deepEqual([saving.pacer.state.tier, saving.pacer.state.scale], ['medium', 1]);
  const settled = saving.changes.length;
  saving.run(20, 2 * frame);
  assert.equal(saving.changes.length, settled, 'a capped phone must stay still');
  // Charging again: sixty, and the load counts as before.
  saving.run(3, (_, s) => s.scale > .85 ? 1.4 * frame : frame);
  assert.ok(saving.pacer.state.scale <= .85);
  // Not capped but busy: thirty at the bottom, less above it. It ends where thirty holds.
  const slow = replay(false, 'medium', true);
  slow.run(25, (_, s) => s.tier === 'low' ? 2 * frame : 3 * frame);
  assert.equal(slow.pacer.state.tier, 'low');
  // A phone opens on two of the three pixels its screen has to a point, and climbs where the frames stay on time.
  const share = 2 / 3, sharp = (holds) => {
    const changes = [], pacer = new Pacer({ setScale: (scale) => changes.push(scale), setTier: () => changes.push(pacer.state.tier) }, 'medium',
      { high: .8 * share, medium: .8 * share, low: .67 * share }, true, { opening: share, climb: .17 });
    pacer.grace();
    let now = 0;
    const run = (seconds, cost = holds) => { for (const until = now + seconds * 1000; now < until;) pacer.tick(now += pacer.state.scale > cost ? 2 * frame : frame); };
    return { run, changes, pacer };
  };
  const strong = sharp(1);
  assert.equal(strong.pacer.state.scale, share);
  strong.run(9);
  assert.deepEqual(strong.changes, [.84, 1], 'two steps to the whole screen');
  // One that holds two and a half: it tries three less and less often, and never loses its effects for it.
  const middling = sharp(.85);
  middling.run(60);
  assert.ok(Math.abs(middling.pacer.state.scale - .84) < 1e-6);
  assert.ok(middling.changes.filter((x) => x > .85).length <= 4, 'a step that fails is tried less and less often');
  assert.ok(!middling.changes.includes('low'));
  // One that already struggled at two is where it was: pixels down to 1.6, then the effects.
  const weak = sharp(.6);
  weak.run(20);
  assert.ok(weak.pacer.state.scale <= .6 && weak.pacer.state.scale * 3 >= 1.59 && weak.pacer.state.tier === 'medium');
  console.log('Fast displays, stalls, resume, tier lock, load feedback and recovery passed.');
} finally { await vite.close(); }
