import { closes, copies, HEEDS, regard, SIGHT } from '../aquarium/nature/regard';
import { TAU, clamp } from './flat';

/**
 * A school seen from above, in lengths of water as in the tanks: each fish goes its own way, keeps
 * its distance, and follows the two neighbours it sees best (aquarium/nature/regard.ts). Nobody
 * leads. How many it follows is the visitor's to say.
 */
export interface Swimmer {
  x: number; z: number; vx: number; vz: number; hx: number; hz: number; length: number; phase: number;
  first: number; second: number; fright: number; from: [number, number]; late: number; pace: number; whim: number; turn: number; bend: number;
}

export function makeSchool(count: number, wide: number, deep: number, random = Math.random) {
  const fish: Swimmer[] = Array.from({ length: count }, () => {
    const a = random() * TAU;
    return {
      x: random() * wide, z: random() * deep, vx: Math.cos(a) * 0.3, vz: Math.sin(a) * 0.3, hx: Math.cos(a), hz: Math.sin(a), length: 0.36 + 0.1 * random(),
      phase: random() * TAU, first: -1, second: -1, fright: 0, from: [0, 0], late: 0.05 + 0.2 * random(), pace: 0.82 + 0.38 * random(), whim: random() * TAU, turn: (random() - 0.5) * 0.8, bend: 0,
    };
  });
  const school = {
    fish, wide, deep,
    /** How many neighbours each one follows: 0, 1 or 2. */
    follows: 2,
    /** What stands in the water, as left, near, right and far edges. */
    rocks: [] as number[][],
    /** A hand in the water: who is near flees, and who follows them flees a moment later. */
    scare(x: number, z: number) {
      for (const f of fish) { const d = Math.hypot(f.x - x, f.z - z); if (d < 1.15) { f.fright = 1; f.from = [x, z]; } }
    },
    step(dt: number) {
      for (const f of fish) {
        let best = 0, next = 0, px = 0, pz = 0;
        f.first = f.second = -1;
        for (let j = 0; j < fish.length; j++) {
          const o = fish[j];
          if (o === f) continue;
          const x = o.x - f.x, z = o.z - f.z, d = Math.hypot(x, z);
          if (d > f.length * SIGHT) continue;
          const score = regard(x, z, d, f.hx, f.hz, o, true);
          if (score > best) { next = best; f.second = f.first; best = score; f.first = j; } else if (score > next) { next = score; f.second = j; }
          // Closer along the flank than ahead: a school under way is open along its course.
          const axial = Math.abs(x * f.hx + z * f.hz) / (d + 1e-4), room = 0.5 * (f.length + o.length) * (0.75 + 0.5 * axial);
          if (d < room) { const push = 5.2 * (room - d) / (d + 0.01) * (d < f.length * 0.5 ? 2.4 : 1); px -= x * push; pz -= z * push; }
        }
        const heed = 0.62, order = 0.9, cruise = f.length * 1.5 * f.pace;
        // Its own mind: a course that wanders.
        f.whim += (f.turn + 0.5 * Math.sin(f.phase * 0.07 + f.late * 40)) * dt;
        const own = school.follows ? 0.22 : 1;
        let wx = f.hx * cruise * (1 - own) + Math.cos(f.whim) * cruise * own, wz = f.hz * cruise * (1 - own) + Math.sin(f.whim) * cruise * own;
        [f.first, f.second].slice(0, school.follows).forEach((j, k) => {
          if (j < 0) return;
          const o = fish[j], x = o.x - f.x, z = o.z - f.z, gap = Math.hypot(x, z) + 1e-3, ahead = (x * f.hx + z * f.hz) / gap;
          const align = copies(HEEDS[k], heed, order, ahead), pull = 6 * closes(HEEDS[k], heed, f.length, gap, f.length + o.length);
          wx += x / gap * pull + (o.vx - f.vx) * align * 1.6;
          wz += z / gap * pull + (o.vz - f.vz) * align * 1.6;
          // Whoever sees the neighbour it follows take fright takes it too, a little later and a little less.
          if (o.fright > 0.45 && f.fright < 0.02) { f.fright = 0.0201; f.from = [o.x - o.vx * 0.4, o.z - o.vz * 0.4]; }
        });
        if (f.fright > 0) {
          if (f.fright < 0.4) { f.fright += dt / f.late * 0.4; if (f.fright >= 0.4) f.fright = 0.94; } else {
            const x = f.x - f.from[0], z = f.z - f.from[1], d = Math.hypot(x, z) + 0.01, k = f.length * 7 * smoothFright(f.fright);
            wx = wx * 0.4 + x / d * k; wz = wz * 0.4 + z / d * k;
            f.fright -= dt * 0.85;
            if (f.fright < 0.4) f.fright = 0;
          }
        }
        // The glass, seen from afar.
        const edge = 0.8, m = cruise * 3.2;
        wx += m * (clamp(1 - f.x / edge) ** 2 - clamp(1 - (school.wide - f.x) / edge) ** 2);
        wz += m * (clamp(1 - f.z / edge) ** 2 - clamp(1 - (school.deep - f.z) / edge) ** 2);
        for (const [x0, z0, x1, z1] of school.rocks) {
          const x = f.x - clamp(f.x, x0, x1), z = f.z - clamp(f.z, z0, z1), d = Math.hypot(x, z);
          if (d === 0) { const up = f.z < (z0 + z1) / 2 ? -1 : 1; wz += up * cruise * 5; } else if (d < 0.55) { const k = cruise * 3.4 * (1 - d / 0.55) ** 1.5 / d; wx += x * k; wz += z * k; }
        }
        wx += px; wz += pz;
        const speed = Math.hypot(f.vx, f.vz), want = Math.hypot(wx, wz), quick = f.fright > 0.4;
        const aim = Math.atan2(f.hx * wz - f.hz * wx, f.hx * wx + f.hz * wz), rate = clamp(aim * (quick ? 11 : 4.2), quick ? -9 : -2.8, quick ? 9 : 2.8);
        f.bend += (rate - f.bend) * Math.min(1, dt * 9);
        const c = Math.cos(f.bend * dt), s = Math.sin(f.bend * dt), hx = f.hx * c - f.hz * s;
        f.hz = f.hx * s + f.hz * c; f.hx = hx;
        const go = speed + (clamp(want * Math.max(0.35, Math.cos(aim)), cruise * 0.45, quick ? f.length * 7 : cruise * 1.8) - speed) * Math.min(1, dt * (quick ? 12 : 2.4));
        f.vx = f.hx * go; f.vz = f.hz * go;
        f.x = clamp(f.x + f.vx * dt, 0.05, school.wide - 0.05); f.z = clamp(f.z + f.vz * dt, 0.05, school.deep - 0.05);
        f.phase += dt * TAU * (0.7 + 1.05 * go / f.length);
      }
    },
    /** 1 when all of them go the same way, near 0 when each goes its own. */
    order: () => Math.hypot(fish.reduce((s, f) => s + f.hx, 0), fish.reduce((s, f) => s + f.hz, 0)) / fish.length,
    /** The same, among neighbours only: a school may well turn round a corner. */
    accord: () => fish.reduce((s, f) => s + (f.first < 0 ? 0 : f.hx * fish[f.first].hx + f.hz * fish[f.first].hz), 0) / fish.length,
  };
  return school;
}
const smoothFright = (v: number) => clamp((v - 0.35) / 0.4);
