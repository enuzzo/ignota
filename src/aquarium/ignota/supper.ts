import { InterleavedBufferAttribute, Vector3, type BufferAttribute } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import { FALLING, SINKING, SWALLOWED, type Flake, type Food } from '../feed';
import type { Cast } from './cast';
import type { Drifter, Living } from './drift';

// How the invented animals eat. Nobody hunts: they drift towards the scent, and what touches soft
// tissue sticks to it, then travels along the organ to where that organ grows from. A specimen
// says where that is by itself: every vertex carries the root of its own tentacle.
// Figures: docs/FEEDING.md.

const { ceil, exp, floor, max, min, hypot } = Math;
const ease = (x: number) => x * x * (3 - 2 * x);

/** Points of a species that can hold a flake, and the root each one leads to (six numbers a point, creature space). */
const nets = new WeakMap<Cast, Float32Array>();
const MESH = 520;
function net(cast: Cast): Float32Array {
  const known = nets.get(cast);
  if (known) return known;
  const g = cast.levels[1], index = g.index!, place = g.getAttribute('place') as InterleavedBufferAttribute, position = g.getAttribute('position'), centre = g.getAttribute('centre');
  const matter = g.getAttribute('matter') as BufferAttribute, rooted = cast.plan.mode === 'rooted', slug = cast.plan.family === 'swimmer slug', armed = !!cast.plan.motion?.arms || cast.plan.family?.startsWith('crinoid');
  const bottom = g.boundingBox!.min.y, tall = cast.height, picked = new Set<number>(), good: number[] = [];
  for (let k = 0; k < index.count; k++) picked.add(index.getX(k));
  for (const i of picked) {
    const h = (position.getY(i) - bottom) / tall;
    // A colony eats with its crown, a crinoid with its arms. A swimmer never with its shell, a bell never with its back.
    if (rooted ? h < 0.45 : place.getY(i) < 0.25 || (!armed && matter.getY(i) > 0.35) || (cast.plan.motion?.bell && h > 0.78)) continue;
    // A sea slug has a mouth, at the front.
    if (slug && position.getX(i) - cast.pivot.x < 0.22 * cast.size) continue;
    good.push(i);
  }
  const n = min(MESH, good.length), out = new Float32Array(n * 6);
  for (let k = 0; k < n; k++) {
    const i = good[floor(((k + 0.5) / n) * good.length)];
    out.set([position.getX(i), position.getY(i), position.getZ(i), centre.getX(i), centre.getY(i), centre.getZ(i)], k * 6);
  }
  nets.set(cast, out);
  return out;
}

interface Hold { flake: Flake; from: Vector3; to: Vector3; since: number; lasts: number }
interface Guest {
  body: Living;
  swimmer?: Drifter;
  key: number;
  holds: Hold[];
  /** Mouthfuls it still wants. */
  room: number;
  most: number;
  /** When the scent reaches it. */
  aware: number;
  target?: Flake;
  look: number;
  /** The flake its tissue leans to. */
  prey?: Flake;
  lean: number;
  /** 0 while it reaches, 1 once the crown closes over the catch. */
  grip: number;
  /** How fast those two change, when they move as if through honey. */
  leanBy: number;
  gripBy: number;
  /** Seconds since the last catch. */
  since: number;
}

/** `soft`: everything starts and ends slowly, as in a sea with all the time in the world (Thalassa). */
export function table(food: Food, colonies: Living[], drifters: Drifter[], soft = false) {
  const guests: Guest[] = [...colonies, ...drifters].map((body, i) => {
    const size = body.group.scale.x, most = i < colonies.length ? ceil(3 + 7 * size) : ceil(2 + 3.5 * size);
    return { body, swimmer: i >= colonies.length ? (body as Drifter) : undefined, key: 8101 + i, holds: [], room: most, most, aware: Infinity, look: 0, lean: 0, grip: 0, leanBy: 0, gripBy: 0, since: 99 };
  });
  // Worked out while the tank is built, never at the first pinch.
  for (const a of guests) net(a.body.cast);
  const held = new Set<Flake>(), p = new Vector3(), q = new Vector3();
  let time = 0, tick = 0, scent = -Infinity;

  /** A step towards `want` in about `tau` seconds. Soft, it is a spring that never overshoots and never starts with a jerk. */
  function settle(a: Guest, what: 'lean' | 'grip', want: number, tau: number, dt: number) {
    if (!soft) return void (a[what] += (want - a[what]) * (1 - exp(-dt / tau)));
    const w = 1.6 / tau, by = what === 'lean' ? 'leanBy' : 'gripBy', h = min(dt, 0.05);
    a[by] += ((want - a[what]) * w * w - 2 * w * a[by]) * h;
    a[what] = max(0, a[what] + a[by] * h);
  }

  function near(a: Guest, f: Flake) {
    return hypot(f.position.x - a.body.group.position.x, f.position.y - a.body.group.position.y, f.position.z - a.body.group.position.z);
  }

  /** Does the flake touch soft tissue? */
  function touch(a: Guest, f: Flake) {
    const { mesh, cast } = a.body, points = net(cast), scale = a.body.group.scale.x / cast.size;
    mesh.worldToLocal(p.copy(f.position));
    // As wide as the gap between two tentacles, never less than the flake.
    const reach = min(0.13, 0.05 + 0.03 * a.body.group.scale.x) / scale;
    let best = reach * reach, at = -1;
    for (let k = 0; k < points.length; k += 6) {
      const x = points[k] - p.x, y = points[k + 1] - p.y, z = points[k + 2] - p.z, d = x * x + y * y + z * z;
      if (d < best) (best = d), (at = k);
    }
    if (at < 0) return false;
    const from = p.clone(), to = new Vector3().fromArray(points, at + 3);
    const way = from.distanceTo(to) * scale;
    a.holds.push({ flake: f, from, to, since: time, lasts: 1.6 + min(4.5, way * 4.2) + 1.2 * unitAt(a.key, f.id) });
    held.add(f);
    // Held, it no longer floats nor falls: from here on this file moves it.
    f.state = SINKING;
    a.room--;
    a.since = 0;
    if (a.target === f) a.target = undefined;
    return true;
  }

  function swim(a: Guest, dt: number) {
    const s = a.swimmer!;
    const hungry = a.room > 0 && time > a.aware && food.open;
    if (hungry && (time > a.look || !a.target || a.target.state === SWALLOWED || held.has(a.target))) {
      a.look = time + 1.6 + unitAt(a.key, 3);
      let best = Infinity, found: Flake | undefined;
      for (const f of food.flakes) {
        if (f.state === SWALLOWED || f.state === FALLING || held.has(f)) continue;
        // The film is out of reach of a large body, and it does not graze the bed.
        const y = f.position.y, cost = near(a, f) + 0.5 * unitAt(a.key, f.id) + (s.way === 'slug' ? max(0, y + 1.4) * 3 : y < -2 ? 1.5 : 0) + (f === a.target ? -0.5 : 0)
          // It leaves to the others what they are already after.
          + (guests.some((b) => b !== a && b.target === f) ? 1.2 : 0);
        if (cost < best) (best = cost), (found = f);
      }
      a.target = found;
    }
    const go = hungry && a.target ? 1 : 0;
    s.appetite += (go - s.appetite) * (1 - exp(-dt / 1.5));
    if (!go) return;
    q.copy(a.target!.position);
    // A bell and a crinoid eat below themselves, the others with the head.
    if (s.way === 'bell') q.y += 0.3 * s.group.scale.x;
    else if (s.way === 'shell' || s.way === 'oar' || s.way === 'slug') q.addScaledVector(s.heading, -0.4 * s.group.scale.x);
    if (s.appetite < 0.05) s.lure.copy(q);
    else s.lure.lerp(q, 1 - exp(-dt / 0.8));
  }

  function hand(a: Guest, dt: number) {
    const { pose, mesh, cast, group } = a.body, scale = group.scale.x / cast.size;
    // The tissue leans to what it holds, or to what is about to touch it. It lets one go before it takes another.
    let next: Flake | undefined = a.holds[0]?.flake;
    if (!next && a.room > 0 && food.open) {
      let best = 0.35 + 0.55 * group.scale.x;
      for (const f of food.flakes) {
        if (f.state === SWALLOWED || f.state === FALLING || held.has(f)) continue;
        const d = near(a, f);
        if (d < best) (best = d), (next = f);
      }
    }
    if (a.prey !== next && a.lean < 0.02) a.prey = next;
    const want = a.prey && a.prey === next && a.prey.state !== SWALLOWED ? (held.has(a.prey) ? 0.5 : 0.3) * (a.swimmer ? 1 : 1.4) : 0;
    settle(a, 'lean', want, want > a.lean ? 0.9 : 0.8, dt);
    if (a.prey && a.prey.state !== SWALLOWED && a.lean > 0.001) mesh.worldToLocal(p.copy(a.prey.position));
    else p.copy(pose.prey as unknown as Vector3);
    pose.prey.set(p.x, p.y, p.z, a.lean);
    settle(a, 'grip', a.prey && held.has(a.prey) ? 1 : 0, 1.1, dt);
    // One held by its foot cannot go to its food: more of it bends over.
    pose.grasp = (a.swimmer ? min(0.34, 0.1 + 0.13 * group.scale.x) : min(0.6, 0.14 + 0.24 * group.scale.x) * (1 + 0.9 * a.grip)) / scale;
  }

  return {
    guests,
    feed(x?: number, z?: number) {
      food.pinch(x, z, 34);
      scent = time;
      for (const a of guests) {
        a.room = max(a.room, ceil(a.most * 0.6));
        a.aware = Infinity;
      }
    },
    /** How much the last catch still shows in an animal, 0 to 1. `i` counts colonies first. */
    joy: (i: number) => min(1, guests[i].since * 2.5) * exp(-guests[i].since * 0.6),
    /** An anemone closes on its catch, slowly. Where, in its own space. */
    closing: (i: number) => guests[i].holds[0],
    update(dt: number) {
      time += dt;
      tick++;
      if (!food.open && !held.size && guests.every((a) => a.lean < 0.002 && (!a.swimmer || a.swimmer.appetite < 0.002))) {
        for (const a of guests) a.since += dt;
        return;
      }
      const wet = food.landed > -Infinity;
      for (const a of guests) {
        a.since += dt;
        if (!a.body.group.visible) {
          for (const h of a.holds) held.delete(h.flake);
          a.holds.length = 0;
          a.target = undefined;
          continue;
        }
        // The scent spreads: whoever is near knows first, each with a pause of its own.
        if (a.aware === Infinity && wet && food.open) {
          let d = Infinity;
          for (const f of food.flakes) if (f.state !== FALLING && f.state !== SWALLOWED) d = min(d, near(a, f));
          if (d < Infinity) a.aware = max(time, scent) + (0.8 * d + 2.5 * unitAt(a.key, 1)) * (soft ? 0.5 : 1);
        }
        if (a.swimmer) swim(a, dt);
        a.body.group.updateMatrixWorld(true);
        if (a.room > 0) for (const f of food.flakes) {
          if ((f.id + tick) % 4 || f.state === FALLING || f.state === SWALLOWED || held.has(f)) continue;
          if (near(a, f) < 0.75 * a.body.group.scale.x + 0.15 && a.room > 0) touch(a, f);
        }
        for (let k = a.holds.length - 1; k >= 0; k--) {
          const h = a.holds[k], t = (time - h.since) / h.lasts;
          if (h.flake.state === SWALLOWED) {
            held.delete(h.flake);
            a.holds.splice(k, 1);
            continue;
          }
          // It rests where it was caught, then travels in.
          a.body.mesh.localToWorld(p.lerpVectors(h.from, h.to, ease(max(0, min(1, (t - 0.22) / 0.78)))));
          h.flake.position.copy(p);
          h.flake.velocity.setScalar(0);
          h.flake.whole = 1 - 0.45 * max(0, min(1, t));
          if (t >= 1) food.take(h.flake, p);
        }
        hand(a, dt);
      }
    },
  };
}
