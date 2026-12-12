// Run from the project root with node tools/motion-lab/check-wind.mjs.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const rate = 60;
const last = a => a.at(-1);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const bearing = (a, b) => Math.atan2(b.x - a.x, b.y - a.y);
const rms = a => Math.sqrt(a.reduce((total, x) => total + x * x, 0) / a.length);
const lengths = path => path.slice(1).map((p, i) => distance(p, path[i]));
const spans = p => [
  ...lengths(p.stem),
  ...p.branches.flatMap(b => [...lengths(b.path), distance(last(b.path), b.tip)]),
];
const coordinates = p => [
  ...p.stem, ...p.branches.flatMap(b => [...b.path, b.tip]),
].flatMap(v => [v.x, v.y, v.z]).concat(p.branches.map(b => b.roll));

// Measure local branch motion relative to the moving parent, in the XY bending plane.
function branchBend(p) {
  let angle = 0;
  for (const { stemIndex: k, path } of p.branches) {
    angle += bearing(path.at(-2), last(path)) - bearing(p.stem[k - 1], p.stem[k]);
  }
  return angle / p.branches.length;
}

function peaks(frames, from, to) {
  const peak = value => {
    let index = from * rate;
    for (let n = index + 1; n <= to * rate; n++) if (value(frames[n]) > value(frames[index])) index = n;
    return index / rate;
  };
  const front = peak(p => p.wind);
  const stem = peak(p => last(p.stem).x);
  const branch = peak(branchBend);
  assert.ok(stem - front > .2 && stem - front < .55, 'stem inertia missing or excessive');
  assert.ok(branch - stem > .08 && branch - stem < .25, 'lost petiole delay');
  return [front, stem, branch];
}

const vite = await createServer({ configFile: false, appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
try {
  const { plants, wind } = await vite.ssrLoadModule('/tools/motion-lab/wind.ts');
  const replay = Array.from({ length: 20 * rate + 1 }, (_, n) => plants(n / rate));
  // Scrubbing in reverse at 30 Hz must reproduce every common 60 Hz frame.
  for (let i = 600; i >= 0; i--) assert.deepEqual(plants(i / 30), replay[i * 2]);
  assert.equal(replay[0].length, 3);
  let maxDrift = 0, stretch = 0, seam = 0;
  const timings = [];
  for (const [i, x] of [-2.85, 0, 2.85].entries()) {
    const frames = replay.map(f => f[i]);
    const rest = spans(frames[0]);
    const calm = [], light = [], strong = [];
    const root = { x, y: 0, z: -1.35 };
    const end = coordinates(last(frames));
    coordinates(frames[0]).forEach((v, j) => { seam = Math.max(seam, Math.abs(v - end[j])); });
    for (const [n, p] of frames.entries()) {
      assert.equal(p.wind, wind(x, root.z, n / rate));
      assert.ok(p.wind >= 0 && p.wind <= 1);
      assert.ok(p.branches.length >= 4 && p.branches.length <= 7);
      assert.ok(Math.max(...p.branches.map(b => b.tip.y)) >= 2.2, 'crown too low');
      maxDrift = Math.max(maxDrift, distance(p.stem[0], root));
      spans(p).forEach((l, j) => { stretch = Math.max(stretch, Math.abs(l - rest[j])); });
      for (const [j, b] of p.branches.entries()) {
        maxDrift = Math.max(maxDrift, distance(p.stem[b.stemIndex], b.path[0]));
        assert.ok(Math.abs(b.roll) < 1.1 && b.width >= .25 && b.width <= .5);
        assert.ok(Math.abs(b.tip.x - x) < 1.08 && b.tip.y > .25 && b.tip.y <= 2.85);
        if (!n) continue;
        const base = last(b.path);
        const air = wind(base.x, base.z, n / rate);
        const speed = (b.roll - frames[n - 1].branches[j].roll) * rate;
        if (air < .1) calm.push(speed);
        if (air > .34 && air < .5) light.push(speed);
        if (air > .85) strong.push(speed);
      }
    }
    const roll = [calm, light, strong].map(rms);
    assert.ok(roll[0] < roll[2] && roll[1] > 2 * roll[2] && roll[1] > 3, 'missing leaf flutter or saturation');
    const gusts = [peaks(frames, 5, 12), peaks(frames, 13, 19)];
    timings.push(gusts);
    console.log('root', x, 'wind, stem, petiole peaks (s)', gusts.map(a => a.map(t => t.toFixed(3))),
      'leaf roll RMS in calm, breeze, gust (rad/s)', roll.map(v => v.toFixed(3)));
  }
  for (const [j, center] of [9, 16].entries()) {
    assert.ok(Math.abs(timings[1][j][0] - center) < .08);
    for (const i of [1, 2]) {
      const dt = timings[i][j][0] - timings[i - 1][j][0];
      assert.ok(Math.abs(dt - 2.85 / 2.2) < .02, 'gust front lost spatial coherence');
    }
  }
  assert.equal(maxDrift, 0);
  assert.ok(stretch < 1e-12 && seam < 1e-12);
  console.log({ poses: replay.length, maxDrift, stretch, seam });
} finally {
  await vite.close();
}
