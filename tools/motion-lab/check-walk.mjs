// node tools/motion-lab/check-walk.mjs
// Sample the kinematic model, not the rendered meshes.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
const { ground, walk, femur, tibia, pebble } = await server.ssrLoadModule('/tools/motion-lab/walk.ts')
  .finally(() => server.close());

const hz = 240, end = 20 * hz;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' != ' + b);
const tripods = [[0, 2, 4], [1, 3, 5]];
const feet = Array.from({ length: 6 }, () => ({ lifts: 0, peak: 0, height: 0, travel: 0 }));
let previous, minContacts = 6, minMargin = Infinity, minReach = Infinity;
let slip = 0, speed = 0, minSpeed = Infinity, maxSpeed = 0, maxLift = 0;
let minSwing = Infinity, minStance = Infinity, climbingSteps = 0;
let minKnee = Infinity, maxKnee = 0;

// These limits constrain this stylized rig, not measured insect anatomy.
// Reject an invalid path instead of clamping a joint and dragging its toe.
function joints(hip, knee, foot, yaw, pitch, i) {
  const dx = knee.x - hip.x, dy = knee.y - hip.y, dz = knee.z - hip.z;
  const forward = dx * Math.cos(yaw) + dz * Math.sin(yaw);
  const lateral = (dz * Math.cos(yaw) - dx * Math.sin(yaw)) * (i < 3 ? -1 : 1);
  const deg = 180 / Math.PI;
  const lift = deg * Math.asin((dy * Math.cos(pitch) - forward * Math.sin(pitch)) / femur);
  const turn = deg * Math.atan2(forward * Math.cos(pitch) + dy * Math.sin(pitch), lateral);
  const dot = dx * (knee.x - foot.x) + dy * (knee.y - foot.y) + dz * (knee.z - foot.z);
  const angle = deg * Math.acos(dot / (femur * tibia));
  assert.ok(angle >= 50 && angle <= 155, 'knee flexion');
  assert.ok(lift >= -45 && lift <= 70, 'hip elevation');
  assert.ok(Math.abs(turn - (1 - i % 3) * 55) < 30, 'hip crosses its sector');
  minKnee = Math.min(minKnee, angle);
  maxKnee = Math.max(maxKnee, angle);
}

close(ground(pebble.x, pebble.z), pebble.height);
close(walk(0).body.x, -3.32);
close(walk(20).body.x, 3.32);
assert.ok(walk(10).body.y - walk(0).body.y > .35);
for (const t of [0, 4, 10, 16, 19.72]) {
  assert.ok(walk(t).legs.every(leg => leg.stance));
  close(dist(walk(t).body, walk(t + .2).body), 0);
}

for (let frame = 0; frame <= end; frame++) {
  const t = frame / hz;
  const { body, legs, yaw, pitch } = walk(t);
  assert.equal(legs.length, 6);
  assert.ok(Math.abs(yaw) < .22 && Math.abs(pitch) < .4);
  if (previous) {
    speed = (body.x - previous.body.x) * hz;
    assert.ok(speed >= -1e-10 && speed < .75, 'body speed at ' + t);
    if (legs.some(leg => !leg.stance)) minSpeed = Math.min(minSpeed, speed);
    maxSpeed = Math.max(maxSpeed, speed);
  }
  // The projection of the thorax must lie inside a fully planted tripod.
  minContacts = Math.min(minContacts, legs.filter(leg => leg.stance).length);
  const ids = tripods.find(group => group.every(i => legs[i].stance));
  assert.ok(ids, 'missing support at ' + t);
  const tri = ids.map(i => legs[i].foot);
  const cross = (a, b, p) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
  const sign = Math.sign(cross(...tri));
  for (const [i, a] of tri.entries()) {
    const b = tri[(i + 1) % 3];
    const margin = sign * cross(a, b, body) / Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(margin > .1, 'unstable support at ' + t);
    minMargin = Math.min(minMargin, margin);
  }
  for (const [i, { hip, knee, foot, stance, anchor }] of legs.entries()) {
    const state = feet[i], prev = previous?.legs[i];
    close(dist(hip, knee), femur);
    close(dist(foot, knee), tibia);
    joints(hip, knee, foot, yaw, pitch, i);
    const reach = dist(hip, foot);
    minReach = Math.min(minReach, femur + tibia - reach, reach - Math.abs(femur - tibia));
    if (prev) {
      assert.ok(dist(prev.foot, foot) * hz < 6, 'foot jump at ' + t);
      assert.ok(dist(prev.knee, knee) * hz < 4, 'knee jump at ' + t);
    }
    // Sample both rigid links including their joints. Only the toe can touch.
    for (const [a, b] of [[foot, knee], [knee, hip]]) {
      for (let k = 1; k <= 32; k++) {
        const s = k / 32;
        const y = ground(a.x + s * (b.x - a.x), a.z + s * (b.z - a.z));
        assert.ok(a.y + s * (b.y - a.y) > y + .005, 'buried link at ' + t);
      }
    }
    const clearance = foot.y - ground(foot.x, foot.z);
    if (stance) {
      close(clearance, 0);
      if (!prev?.stance) {
        // Capture the observed footprint independently of the reported anchor.
        state.touchdown = { ...foot };
        state.touchBody = body.x;
        state.since = frame;
        if (prev) {
          assert.ok(state.peak > .12, 'low swing at ' + t);
          minSwing = Math.min(minSwing, frame - state.lift);
          if (foot.y > .01) climbingSteps++;
        }
      }
      slip = Math.max(slip, dist(foot, state.touchdown), dist(anchor, state.touchdown));
      state.height = Math.max(state.height, foot.y);
      if (foot.y > .1) state.travel = Math.max(state.travel, body.x - state.touchBody);
    } else {
      if (prev.stance) {
        minStance = Math.min(minStance, frame - state.since);
        state.lift = frame;
        state.peak = 0;
        state.lifts++;
      }
      assert.ok(clearance >= 0, 'foot below surface at ' + t);
      state.peak = Math.max(state.peak, clearance);
      maxLift = Math.max(maxLift, clearance);
    }
  }
  previous = { body, legs };
}
assert.equal(slip, 0);
assert.ok(minContacts >= 3 && minReach > .02);
assert.ok(maxSpeed > minSpeed * 1.5);
assert.ok(minSwing >= .2 * hz && minStance >= .25 * hz);
for (const state of feet) {
  assert.equal(state.lifts, 18);
  assert.ok(state.height > .1 && state.travel > .1, 'no sustained support on the rock');
}

// Arbitrary seek order must reproduce the same poses without warming up.
const times = [0, 2.14, 6.11, 8.59, 10, 11.13, 13.4, 17.6, 20];
const poses = times.map(walk);
for (let i = times.length - 1; i >= 0; i--) assert.deepEqual(walk(times[i]), poses[i]);
console.log({ samples: end + 1, minContacts, slip, climbingSteps, minMargin, minReach, minKnee, maxKnee,
  minSwing: minSwing / hz, minStance: minStance / hz, maxSpeed, maxLift });
