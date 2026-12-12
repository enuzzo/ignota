// Replay one glide, a voluntary turn and a touch from either side at three display rates.
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  globalThis.location = new URL('http://localhost/');
  const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
  const { fromSeed } = await load('genome/genome');
  const { fishForm } = await load('genome/collection');
  const { Behaviour } = await load('motion/behaviour');
  const { buildCreature } = await load('creature/creature');
  const { sway, setMotion } = await load('motion/sway');

  let frames = 0;
  for (const seed of [2020000015, 2020000002, 2020000000, 2020000006]) {
    const genome = fromSeed(seed);
    const body = buildCreature(genome);
    assert.equal(body.family, 'pisces');
    assert.equal(body.landmarks.length, 2);
    const length = .85 * body.size;
    let peak = 0;
    for (const hz of [30, 60, 120]) {
      const afterTouch = [];
      for (const side of [-1, 1]) {
        setMotion();
        assert.equal(sway.lateral.value, 0);
        const motion = new Behaviour(genome, body.waves, body, () => .42);
        const orientation = motion.quaternion.clone();
        let near = 0, far = 0, turns = 0, cruise = 0, previous = 0, phase = 0;
        for (let frame = 1; frame <= 21 * hz; frame++) {
          const t = frame / hz;
          if (t === 19) motion.touch(new Vector3(0, 0, side));
          motion.update(1 / hz, t);
          frames++;
          const stroke = sway.stroke.value;
          assert.equal(sway.lateral.value, 1);
          assert.ok(stroke.z >= .68 - 1e-8 && stroke.z <= 1.04);
          assert.ok(stroke.x > phase && Math.abs((stroke.x - phase) * hz - stroke.w) < 1e-9);
          assert.ok(stroke.w < 5 && stroke.y < .17 * length);
          phase = stroke.x;
          if (t === 4) {
            cruise = stroke.y;
            assert.ok(cruise > .065 * length && cruise < .13 * length);
          }
          if (t === 9) assert.ok(stroke.y < .6 * cruise);
          const angularSpeed = orientation.angleTo(motion.quaternion) * hz;
          peak = Math.max(peak, angularSpeed);
          assert.ok(angularSpeed < .55);
          orientation.copy(motion.quaternion);
          if (t < 18) {
            near = Math.min(near, motion.yaw);
            far = Math.max(far, motion.yaw);
            if (previous * motion.yawRate < 0) {
              const eye = Math.atan2(-sway.gaze.value.y, sway.gaze.value.x);
              assert.ok(eye * Math.sign(motion.yawRate) > .08, 'gaze did not lead');
              turns++;
            }
            previous = motion.yawRate;
          }
          if (t === 20) afterTouch.push(motion.yaw);
          motion.update(0, t);
          assert.ok(orientation.equals(motion.quaternion) && stroke.x === phase, 'hold changed the pose');
        }
        assert.ok(turns >= 2 && near < -.32 && far > .23);
      }
      assert.ok(afterTouch[1] > afterTouch[0] + .18, 'did not bank away from the touched side');
    }
    console.log(seed, fishForm(genome), 'peak angular speed', peak.toFixed(3), 'rad/s');
    body.dispose();
  }
  new Behaviour(fromSeed(4821), []).update(1 / 60, 0);
  assert.equal(sway.lateral.value, 0);
  console.log(frames, 'poses, 30/60/120 Hz, both touch directions and motion reset passed');
} finally { await vite.close(); }
