// Statistics of a moving school. Pure arithmetic on sampled trajectories:
// no renderer, no simulation. Used by aquarium-motion.mjs.
const { hypot, atan2, sin, cos, sqrt, abs, floor, max, min, PI } = Math;
const wrap = (a) => atan2(sin(a), cos(a));

export const quantile = (values, q) => {
  if (!values.length) return NaN;
  const sorted = Float64Array.from(values).sort();
  return sorted[min(sorted.length - 1, floor(sorted.length * q))];
};
const mean = (values) => values.reduce((a, b) => a + b, 0) / max(1, values.length);

function pearson(a, b) {
  const ma = mean(a), mb = mean(b);
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    ab += x * y; aa += x * x; bb += y * y;
  }
  return aa * bb > 1e-12 ? ab / sqrt(aa * bb) : 0;
}

// One recorder per pod. Samples arrive at a fixed rate (20 Hz).
export class Recorder {
  rate = 20;
  frames = [];
  constructor(members) {
    this.members = members;
  }

  sample() {
    this.frames.push(this.members.map((f) => {
      const p = f.group.position, v = f.velocity;
      return {
        x: p.x, y: p.y, z: p.z, speed: v.length() / f.length, yaw: f.yaw, rate: f.rate,
        phase: ['row', 'crawl', 'disc'].includes(f.manner?.mode) ? f.fin : f.clock.phase, amplitude: f.clock.amplitude, frequency: f.clock.frequency,
      };
    }));
  }

  // Turn onsets: the yaw rate rises through 1.6 rad/s after a quiet 0.2 s.
  onsets(i) {
    const list = [];
    let quiet = 0;
    this.frames.forEach((frame, t) => {
      const turning = abs(frame[i].rate) > 1.6;
      if (turning && quiet >= 4) list.push(t);
      quiet = turning ? 0 : quiet + 1;
    });
    return list;
  }

  report() {
    const { frames, members, rate } = this;
    const n = members.length, T = frames.length;
    const polarisation = [], spacing = [], unevenness = [], speeds = [], apart = [];
    const nearest = frames.map((frame) => {
      let hx = 0, hz = 0;
      const gaps = [], who = [];
      for (let i = 0; i < n; i++) {
        const a = frame[i];
        hx += cos(a.yaw); hz -= sin(a.yaw);
        let best = Infinity, index = -1;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const b = frame[j], d = hypot(a.x - b.x, a.y - b.y, a.z - b.z);
          if (d < best) { best = d; index = j; }
        }
        gaps.push(best / members[i].length);
        who.push(index);
        speeds.push(a.speed);
        if (index >= 0) apart.push(abs(wrap(a.yaw - frame[index].yaw)) * 180 / PI);
      }
      const m = mean(gaps);
      spacing.push(...gaps);
      unevenness.push(sqrt(mean(gaps.map((g) => (g - m) ** 2))) / m);
      polarisation.push(hypot(hx, hz) / n);
      return who;
    });

    // Longest runs above 0.8: how long do the parade moments last?
    const parades = [];
    let run = 0;
    for (const p of [...polarisation, 0]) {
      if (p > 0.8) run++;
      else { if (run >= rate * 0.5) parades.push(run / rate); run = 0; }
    }

    // Tail phase locking and speed correlation of a fish with the fish that
    // is its nearest neighbour at the start of each 4 s window.
    const span = 4 * rate, locks = [], follows = [];
    for (let t = 0; t + span < T; t += span) {
      for (let i = 0; i < n; i++) {
        const j = nearest[t][i];
        if (j < 0) continue;
        let c = 0, s = 0;
        const a = [], b = [];
        for (let k = t; k < t + span; k++) {
          const d = frames[k][i].phase - frames[k][j].phase;
          c += cos(d); s += sin(d);
          a.push(frames[k][i].speed); b.push(frames[k][j].speed);
        }
        locks.push(hypot(c, s) / span);
        follows.push(pearson(a, b));
      }
    }

    // Turn onsets within 0.2 s of another member's, relative to chance for
    // the same turn rate. 1 means independent, large means in unison.
    const onsets = members.map((_, i) => this.onsets(i));
    const total = onsets.reduce((sum, list) => sum + list.length, 0);
    const density = new Float64Array(T + 9);
    onsets.forEach((list) => list.forEach((t) => density[t]++));
    let together = 0;
    onsets.forEach((list) => list.forEach((t) => {
      for (let k = max(0, t - 4); k <= t + 4; k++) together += density[k];
      together--;
    }));
    const chance = total * (total / T) * 9 * (n - 1) / n;
    // Largest share of the pod that starts to turn inside one 0.4 s window.
    let crowd = 0;
    for (let t = 0; t + 8 < T; t++) {
      let sum = 0;
      for (let k = 0; k < 8; k++) sum += density[t + k];
      crowd = max(crowd, sum / n);
    }

    // Distance per tail beat, only where the tail does the work.
    const stride = [];
    for (const frame of frames) for (const f of frame) {
      if (f.amplitude > 0.45 && f.speed > 0.5) stride.push(f.speed / f.frequency);
    }
    return {
      polarisation: [0.1, 0.5, 0.9].map((q) => quantile(polarisation, q)),
      parade: polarisation.filter((p) => p > 0.8).length / T,
      paradeSeconds: quantile(parades, 0.5) || 0,
      heading: quantile(apart, 0.5),
      spacing: quantile(spacing, 0.5),
      uneven: quantile(unevenness, 0.5),
      speed: [0.05, 0.5, 0.95].map((q) => quantile(speeds, q)),
      still: speeds.filter((s) => s < 0.25).length / speeds.length,
      phaseLock: mean(locks),
      speedLink: mean(follows),
      turnsPerMinute: total / n / (T / rate / 60),
      turnUnison: chance > 0 ? together / chance : 0,
      turnCrowd: crowd,
      stride: quantile(stride, 0.5),
      beat: [0.05, 0.5, 0.95].map((q) => quantile(frames.flatMap((frame) => frame.map((f) => f.frequency)), q)),
    };
  }
}

// Where the fish are, seen from the front glass. One recorder per tank.
// Columns are thirds of the length, so a tank with an empty half shows up.
export class Places {
  moments = [];
  constructor(fish) {
    this.fish = fish;
  }

  sample() {
    this.moments.push(this.fish.map(({ group: { position: p }, yaw, pitch, droop }) => ({ x: p.x, y: p.y, z: p.z, yaw, pitch: pitch - droop })));
  }

  report() {
    const { fish, moments } = this;
    const kin = (i) => fish[i].specimen?.id ?? fish[i].kind;
    const thirds = [0, 0, 0], emptiest = [], rows = new Map();
    for (const fishes of moments) {
      const now = [0, 0, 0];
      fishes.forEach((p) => now[p.x < -1.75 ? 0 : p.x > 1.75 ? 2 : 1]++);
      now.forEach((k, i) => (thirds[i] += k / fishes.length / moments.length));
      emptiest.push(min(now[0], now[2]) / fishes.length);
      const byKind = Map.groupBy(fishes.map((p, i) => i), kin);
      for (const [id, list] of byKind) {
        if (!rows.has(id)) rows.set(id, { k: list.length, x: [], own: [], core: [], lift: [], pitch: [], side: [], groups: [] });
        const row = rows.get(id);
        const height = mean(list.map((i) => fishes[i].y));
        row.x.push(mean(list.map((i) => fishes[i].x)));
        row.lift.push(sqrt(mean(list.map((i) => (fishes[i].y - height) ** 2))));
        row.pitch.push(sqrt(mean(list.map((i) => fishes[i].pitch ** 2))) * 180 / PI);
        row.side.push(mean(list.map((i) => abs(cos(fishes[i].yaw)))));
        const gaps = list.map((i) => {
          let best = Infinity, who = -1, own = Infinity;
          for (let j = 0; j < fishes.length; j++) {
            if (i === j) continue;
            const d = hypot(fishes[i].x - fishes[j].x, fishes[i].y - fishes[j].y, fishes[i].z - fishes[j].z);
            if (d < best) { best = d; who = j; }
            if (kin(j) === id) own = min(own, d);
          }
          if (list.length > 1) row.own.push(kin(who) === id ? 1 : 0);
          return own;
        });
        // Stragglers against the core: the loosest tenth over the median.
        if (list.length > 7) row.core.push(quantile(gaps, 0.9) / quantile(gaps, 0.5));
        // Groups: chains of fish closer than 1.1 units to one another.
        const left = new Set(list);
        let count = 0;
        while (left.size) {
          count++;
          const open = [left.values().next().value];
          left.delete(open[0]);
          for (const i of open) for (const j of left) {
            if (hypot(fishes[i].x - fishes[j].x, fishes[i].y - fishes[j].y, fishes[i].z - fishes[j].z) < 1.1) { left.delete(j); open.push(j); }
          }
        }
        row.groups.push(count);
      }
    }
    return {
      thirds, emptiest: quantile(emptiest, 0.5), bare: emptiest.filter((e) => e < 0.06).length / moments.length,
      species: [...rows].map(([id, r]) => ({
        id, k: r.k, x: [0.1, 0.5, 0.9].map((q) => quantile(r.x, q)), own: mean(r.own), core: quantile(r.core, 0.5),
        lift: quantile(r.lift, 0.5), pitch: quantile(r.pitch, 0.5), side: mean(r.side), groups: quantile(r.groups, 0.5),
      })),
    };
  }
}
