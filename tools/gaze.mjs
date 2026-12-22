// Run with node tools/gaze.mjs. Replay real steering, independent of the display clock.
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { createServer } from 'vite';

const deg = 180 / Math.PI;
const yaw = v => Math.atan2(v.x, v.z);
const delta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Invert the iris rotation at its pole (material.ts), using the actual rigid
// instance frames from elementPoint. Neither screen left nor sign(axis.z)
// identifies the direction of the turn, especially on the two Umbra sockets.
function eyeRays(plan) {
  const rays = [];
  for (const mesh of plan.space.children) {
    const { iLook, iAxis } = mesh.geometry.attributes;
    if (!iLook) continue;
    for (let i = 0; i < iLook.count; i++) {
      if (iLook.getX(i) !== 4) continue;
      const axis = new Vector3().fromBufferAttribute(iAxis, i).normalize();
      assert.ok(Math.abs(axis.y) < .95 && iLook.getZ(i) === 1);
      const right = axis.clone().cross(new Vector3(0, 1, 0)).normalize();
      const up = axis.clone().cross(right);
      rays.push(({ x, y, z, w }) => axis.clone().multiplyScalar(x * z)
        .addScaledVector(right, y * z).addScaledVector(up, w));
    }
  }
  return rays;
}

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  globalThis.location = new URL('http://localhost/');
  const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
  const { fromSeed } = await load('genome/genome');
  const { buildCreature } = await load('creature/creature');
  const { Behaviour } = await load('motion/behaviour');
  const { sway } = await load('motion/sway');
  const angles = () => Math.atan2(-sway.gaze.value.y, sway.gaze.value.x);

  // 1000785 is a comb jelly: it swims and has no eyes.
  for (const seed of [7978538, 2000001685, 1000785]) {
    const plan = buildCreature(fromSeed(seed));
    const eyes = eyeRays(plan);
    assert.equal(eyes.length, seed === 1000785 ? 0 : 2);
    const animal = () => new Behaviour(plan.genome, plan.waves, plan, () => .1);
    if (!eyes.length) {
      animal().update(1 / 60, 8);
      assert.deepEqual(sway.gaze.value.toArray(), [1, 0, 1, 0]);
      plan.dispose();
      continue;
    }

    for (const calm of [1, .2]) {
      const reference = [];
      let worst = 0;
      // Use ticks of 1/120 second, including a variable sequence up to 50 ms.
      for (const cadence of [[1], [2], [4], [1, 3, 6, 2, 5, 3]]) {
        const motion = animal(), rest = motion.quaternion.clone();
        const frames = [], turns = [];
        let last = 0, tick = 0;
        for (let i = 0; tick < 51 * 120; i++) {
          const ticks = cadence[i % cadence.length], dt = ticks / 120;
          tick += ticks;
          const oldRate = motion.yawRate;
          motion.update(dt, tick / 120, calm);
          if (oldRate * motion.yawRate < 0) turns.push(frames.length);
          const bearing = angles(), direction = sway.gaze.value.clone();
          assert.ok(Math.abs(bearing - last) < 1.2 * dt, 'abrupt gaze shift');
          last = bearing;
          if (cadence[0] === 1 && cadence.length === 1) reference[tick] = bearing;
          else worst = Math.max(worst, Math.abs(bearing - reference[tick]) * deg);
          frames.push({ time: tick / 120, rotation: rest.clone().slerp(motion.quaternion, calm),
            yaw: motion.yaw, sign: Math.sign(motion.yawRate), bearing, direction });
          motion.update(0, tick / 120, calm);
          assert.ok(direction.equals(sway.gaze.value), 'held gaze changed');
        }
        assert.equal(turns.length, 2);
        for (const index of turns) {
          const { time, sign } = frames[index];
          const at = offset => frames.find(f => f.time >= time + offset);
          const before = at(-1), set = at(-.15), held = at(2), recovered = at(4);
          assert.ok(sign * set.bearing > .05, 'missed anticipation');
          assert.ok(sign * (set.bearing - recovered.bearing) > .025, 'no release');
          const head = (held.yaw - set.yaw) * calm;
          assert.ok(Math.abs(head + held.bearing - set.bearing) < .3 * Math.abs(head), 'lost fixation');
          for (const ray of eyes) {
            const world = (frame, eye = frame.direction) => yaw(ray(eye).applyQuaternion(frame.rotation));
            assert.ok(sign * delta(world(set), world(before)) > .06, 'eye led the wrong way');
            const drift = delta(world(held), world(set));
            const fixed = delta(world(held, set.direction), world(set));
            // A stroke rocks the head and a jet pitches it (measured excess up to 0.4 degrees). The eyes do not
            // correct either, and where they fall in the hold depends on the phase: allow half a degree.
            assert.ok(Math.abs(drift) < Math.abs(fixed) + .5 / deg, 'world drift increased');
          }
        }
      }
      console.log(seed, 'pose blend', calm, 'maximum timing difference (degrees)', worst.toFixed(3));
      assert.ok(worst < .75);
    }

    for (const side of [-1, 1]) {
      const motion = animal();
      const point = new Vector3(0, 0, side);
      // Interrupt a voluntary shift, then hold the escape with repeated taps.
      const tap = seed === 7978538 ? 529 : 1170;
      for (let i = 1; i <= tap + 900; i++) {
        const age = i - tap, previous = angles();
        if (age === 0 || (age >= 240 && age < 540 && age % 15 === 0)) motion.touch(point);
        motion.update(1 / 60, i / 60);
        if (age >= 0 && age < 20) {
          assert.ok(Math.abs(angles() - previous) <= Math.abs(motion.yawRate) / 60 + 1e-8, 'tap led a turn');
        }
        if (age === 150) assert.ok(Math.abs(angles()) < .04, 'failed to settle after tap');
        assert.ok(Math.abs(angles()) < .25, 'unbounded compensation');
      }
    }
    plan.dispose();
  }
} finally { await vite.close(); }
