// Run node tools/motion-lab/check-swim.mjs from the project root.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
const { sampleAgent } = await server.ssrLoadModule('/tools/motion-lab/swim.ts').finally(() => server.close());
const hz = 120, frames = 20 * hz, trail = 4 * hz;
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const paths = [0, 1, 2, 3].map(i => Array.from({ length: frames + 1 }, (_, n) => sampleAgent(i, n / hz)));

// Estimate turns using only 100 ms chords between recorded centres. Measure
// straightness as chord length / distance travelled in each visible trail.
function measure(points) {
  const arc = [0];
  let heading, bending = false, turns = 0, straightness = 0;
  for (let n = 1; n <= frames; n++) {
    const p = points[n];
    arc.push(arc[n - 1] + distance(points[n - 1], p));
    if (n >= trail) straightness += distance(points[n - trail], p) / (arc[n] - arc[n - trail]);
    if (n % (hz / 10)) continue;
    const prev = points[n - hz / 10];
    const dir = Math.atan2(p.y - prev.y, p.x - prev.x);
    if (heading !== undefined) {
      const delta = dir - heading;
      const sharp = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) > .14;
      if (sharp && !bending) turns++;
      bending = sharp;
    }
    heading = dir;
  }
  return { turns, straightness: straightness / (frames - trail + 1) };
}

let bound = 0, separation = Infinity, trailGap = Infinity;
for (const [i, path] of paths.entries()) {
  const { turns, straightness } = measure(path);
  console.log(i, 'turns from positions', turns, 'mean 4 s straightness', straightness.toFixed(3));
  assert.ok(i === 0 ? turns === 4 && straightness > .74 : turns >= 12 && straightness < .65);
  assert.deepEqual(sampleAgent(i, -1), path[0]);
  assert.deepEqual(sampleAgent(i, 21), path[frames]);
  for (let n = frames; n >= 0; n--) {
    const p = path[n];
    assert.deepEqual(sampleAgent(i, n / hz), p, 'reverse seek');
    bound = Math.max(bound, Math.abs(p.x), Math.abs(p.y));
    if (n) {
      const prev = path[n - 1], mid = sampleAgent(i, (n - .5) / hz);
      assert.ok(Math.abs(mid.x - (prev.x + p.x) / 2) < 1e-12 && Math.abs(mid.y - (prev.y + p.y) / 2) < 1e-12);
      assert.ok(distance(prev, p) * hz < .31 && Math.abs(p.angle - prev.angle) * hz < 16);
      assert.ok(p.phaseA > prev.phaseA && p.phaseB > prev.phaseB);
    }
    for (const other of paths.slice(i + 1)) {
      separation = Math.min(separation, distance(p, other[n]));
      if (n % 6 === 0) {
        // Two samples can share the screen only when at most one trail duration apart.
        for (let m = Math.max(0, n - trail); m <= Math.min(frames, n + trail); m += 6)
          trailGap = Math.min(trailGap, distance(p, other[m]));
      }
    }
  }
}
assert.ok(bound <= .82 && separation > .45 && trailGap > .10);
console.log('max |coordinate|', bound.toFixed(3), 'min centre gap', separation.toFixed(3),
  'min 20 Hz trail gap', trailGap.toFixed(3));

let entry, pivots = 0;
for (const p of paths[0]) {
  if (p.turning) {
    entry ??= p;
  } else {
    assert.ok(Math.abs(Math.sin((p.phaseB - p.phaseA) / 2)) < 1e-10, 'pair out of sync on a run');
    if (entry) {
      const lead = (p.phaseB - entry.phaseB) - (p.phaseA - entry.phaseA);
      assert.ok(Math.abs(lead - Math.sign(p.angle - entry.angle) * 2 * Math.PI) < .001);
      pivots++;
      entry = undefined;
    }
  }
}
assert.equal(pivots, 4);
console.log('Reverse seeks, half steps and four signed beat mismatches passed.');
