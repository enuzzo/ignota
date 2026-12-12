import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { Pupil } = await vite.ssrLoadModule('/src/motion/pupil.ts');
  const results = [];
  for (const fps of [30, 60, 120]) {
    const iris = new Pupil();
    const run = (seconds, light) => {
      for (let i = 0; i < seconds * fps; i++) iris.update(1 / fps, light);
      return iris.value;
    };
    const closed = run(1, .96);
    assert.ok(closed > .92);
    assert.equal(iris.update(0, .05), closed);
    const opening = run(1, .05);
    assert.ok(opening > .3 && opening < .5);
    assert.ok(run(4, .05) < .07);
    run(2, .9);
    iris.touch();
    assert.ok(run(1, .9) < .7);
    assert.ok(run(5, .9) > .88);
    results.push(opening);
    for (const night of [false, true]) {
      for (let i=0; i<fps*20; i++) {
        const exposure = iris.light(i / fps, night, 2);
        assert.ok(exposure >= 0 && exposure <= 1);
      }
    }
  }
  assert.ok(Math.max(...results) - Math.min(...results) < 1e-6);
  console.log('Pupil response, hold, touch and recovery passed at 30, 60 and 120 Hz.');
} finally { await vite.close(); }
