// Check body-length distributions and LOD invariance under the full school load.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { Vector3 } from 'three/webgpu';

// A full reversal goes from all eight swimming along X to all eight
// swimming the other way. Require four successive 10 Hz observations
// above the dead band. A brief slowdown cannot reset a confirmed turn.
function observeTurn(pod, frame, turns) {
  for (const member of pod.members) {
    const vx = member.fish.velocity.x;
    const sign = Math.abs(vx) > 0.08 ? Math.sign(vx) : 0;
    if (sign !== member.candidate) {
      member.candidate = sign;
      member.since = frame;
    }
    if (sign && frame - member.since >= 18 && member.heading !== sign) {
      member.heading = sign;
      member.turned = member.since;
    }
  }
  const dir = pod.members[0].candidate;
  if (!dir || pod.members.some((m) => m.candidate !== dir || frame - m.since < 18)) return;
  if (pod.heading && dir !== pod.heading) {
    const order = [...pod.members].sort((a, b) => a.turned - b.turned);
    turns.push({
      seconds: (order.at(-1).turned - order[0].turned) / 60,
      front: order[0].turned === order[1].turned ? null : order[0].ahead,
    });
  }
  // Freeze front/rear rank at the last unanimous observation before the turn.
  const rank = [...pod.members].sort((a, b) => dir * (b.fish.group.position.x - a.fish.group.position.x));
  rank.forEach((m, i) => {
    m.ahead = i < 4;
  });
  pod.heading = dir;
}

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  globalThis.location = new URL('http://localhost/?aquarium');
  const { makeSchool } = await vite.ssrLoadModule('/src/aquarium/school.ts');
  const { makeShoal } = await vite.ssrLoadModule('/src/aquarium/shoal.ts');
  const { rockHeight } = await vite.ssrLoadModule('/src/aquarium/rocks.ts');
  const { fishMotion } = await vite.ssrLoadModule('/src/aquarium/fishMotion.ts');
  const { fish, update, group } = makeSchool(4821);
  const other = makeSchool(4821);
  const shoal = makeShoal(4821);
  const N = 294;
  const intervals = [],
    spacing = [],
    speed = [],
    alignment = [],
    times = [],
    turns = [];
  const pods = Array.from({ length: 36 }, (_, s) => ({
    heading: 0,
    members: fish.filter((f) => f.swarm === s).map((f) => ({ fish: f, candidate: 0, since: 0, heading: 0 })),
  }));
  assert.ok(pods.every((pod) => pod.members.length === 8));
  let contacts = 0,
    rock = 0,
    samples = 0,
    minimum = 10,
    peakStep = 0;
  const last = Array(N).fill(0),
    vector = new Vector3();
  for (const f of shoal.fish) {
    const { beat, phase, motion } = fishMotion(f.genome.move);
    for (let i = 0; i < 2400; i++) {
      const previous=phase.x, strength=motion.x;
      beat(1/60, (i%240 < 100) ? .95 : .03, Math.sin(i/70), (i%240 < 100) ? 2 : .1);
      const delta=Math.atan2(Math.sin(phase.x-previous),Math.cos(phase.x-previous));
      assert(delta>0 && delta<.28 && Math.abs(motion.x-strength)<.1);
      assert(motion.x>=0 && motion.x<=1 && Math.abs(motion.y)<=1);
      peakStep=Math.max(peakStep,delta);
    }
  }
  for (let frame = 0; frame < 3600; frame++) {
    shoal.update(1 / 60);
    const t = performance.now();
    update(1 / 60, N, 'high', 1, undefined, shoal.fish);
    times.push(performance.now() - t);
    if (frame < 120) {
      other.update(1 / 60, N, 'low', 7, undefined, shoal.fish);
      fish.forEach((f, i) => assert.ok(f.group.position.equals(other.fish[i].group.position)));
    }
    if (frame % 6) continue;
    assert.equal(
      group.children.reduce((sum, mesh) => sum + mesh.count, 0),
      N
    );
    for (let i = 0; i < N; i++) {
      const f = fish[i],
        p = f.group.position;
      assert.ok(Math.abs(p.x) < 5.8 && Math.abs(p.z) < 2.32 && Math.abs(p.y) < 2.42);
      if (frame < 180) continue;
      if (p.y < rockHeight(p.x, p.z)) rock++;
      let nearest = Infinity;
      for (let j = 0; j < N; j++)
        if (i !== j) {
          const n = fish[j],
            gap = p.distanceToSquared(n.group.position);
          if (gap < nearest) nearest = gap;
        }
      const r = Math.sqrt(nearest) / f.length;
      minimum = Math.min(r, minimum);
      if (r < 0.5) contacts++;
      speed.push(f.cruise / f.length);
      spacing.push(r);
      if (Math.abs(f.velocity.x) > 0.08) {
        if (last[i] && Math.sign(f.velocity.x) !== last[i]) intervals.push(frame / 60);
        last[i] = Math.sign(f.velocity.x);
      }
      samples++;
    }
    for (const pod of pods) {
      if (frame >= 180) observeTurn(pod, frame, turns);
      vector.set(0, 0, 0);
      for (const { fish: f } of pod.members) {
        vector.addScaledVector(f.velocity, 1 / Math.max(0.0001, f.cruise));
      }
      alignment.push(vector.length() / 8);
    }
  }
  assert.ok(turns.length > 0, 'No sustained whole-pod reversal observed');
  const summary = (a) => {
    a.sort((x, y) => x - y);
    return [0.05, 0.5, 0.95].map((p) => +a[Math.floor(a.length * p)].toFixed(3));
  };
  console.log({
    samples,
    peakStep,
    contacts,
    minimum,
    rock,
    reversals: intervals.length,
    speedBL: summary(speed),
    fullPodReversals: turns.length,
    firstToLastSeconds: summary(turns.map((t) => t.seconds)),
    frontHalfFirst: turns.filter((t) => t.front).length,
    untiedStarts: turns.filter((t) => t.front !== null).length,
    nearestBL: summary(spacing),
    podPolarization: summary(alignment),
    cpuMs: summary(times),
  });
  assert.ok(contacts < 0.01 * samples && rock === 0);
  assert.ok(alignment[Math.floor(alignment.length / 2)] > 0.65);
  update(1 / 60, 0, 'low', 1);
  assert.ok(fish.every((f) => !f.group.visible));
} finally {
  await vite.close();
}
