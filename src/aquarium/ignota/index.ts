import { lie, soles, type Hold } from '../scapes/hold';
import { BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Quaternion, Raycaster, Vector2, Vector3, type Material, type PerspectiveCamera } from 'three/webgpu';
import { unitAt } from '../../genome/hash';
import type { Tier } from '../../render/pacer';
import { rockHeight } from '../rocks';
import { cast, type Cast } from './cast';
import { lamp } from '../light';
import { advance, drifter, living, resolve, type Current, type Drifter, type Living, type Way } from './drift';
import { flesh, wear } from './flesh';
import { ember, type Food } from '../feed';
import { table } from './supper';
import { passes, type Moment } from '../scapes/moment';
import { spores } from '../scapes/spores';
import { drawWaves, setWaves } from '../../motion/field';
import { lightingOf, type Realm } from './realm';
import { nursery, thicket } from './thicket';

/** seed, x, z, size, turn, how deep the foot sits in the rock, share of its own light */
type Colony = [seed: number, x: number, z: number, size: number, turn: number, sink: number, glow: number];
/** A rooted animal of a tank with ground of its own. Without `y` it stands on the highest rock at x, z. `up` turns it: hanging, or out of a wall. */
export interface Settler { seed: number; x: number; z: number; size: number; y?: number; turn?: number; sink?: number; glow?: number; up?: [number, number, number] }
/** seed, way, size, x, y, z, share of its own light */
export type Swimmer = [seed: number, way: Way, size: number, x: number, y: number, z: number, glow: number, rise?: number];

const reef: Colony[] = [
  // The left summit carries the eye: a hill of tubes in flower before a tower of glass.
  [1000275, -2.3, -0.92, 2.95, 0.4, 0.2, 0.9],
  [1006939, -4.05, -1.35, 3.1, 0.2, 0.12, 0.3],
  // The right one answers lower down, with a tree that leans into the open water.
  [1003097, 3.75, -0.85, 2.7, 0, 0.1, 0.45],
  [1000190, 2.3, -0.9, 1.75, 0.9, 0.12, 0.6],
  [1001890, 1.05, -1.05, 2.1, 0.6, 0.06, 0.6],
  [1000037, -0.45, -1.05, 1.6, 0.3, 0.08, 0.6],
  // At their feet the young of the same species, close together and small.
  [1002179, 0.95, 0.2, 1.05, 0.5, 0.06, 0.8],
  [1000343, -2.75, 0.5, 1.25, 0.2, 0.12, 0.9],
  [1000343, 1.6, 0.85, 0.85, 1.9, 0.1, 0.9],
  [1000343, 3.4, 0.35, 0.7, 4.1, 0.08, 0.9],
  [1005426, -4.2, 0.35, 1.5, 0.3, 0.05, 0.6],
  [1005426, -3.75, 0.72, 0.85, 2.3, 0.05, 0.6],
  [1005426, 4.55, 0.2, 1.05, 2.2, 0.05, 0.6],
  [1000275, 2.75, 0.45, 0.8, 1.4, 0.06, 0.9],
  [1000275, -1.3, 0.72, 0.66, 2.8, 0.05, 0.9],
  [1000275, -0.75, 0.98, 0.4, 0.8, 0.03, 0.9],
  [1000037, 0.35, 0.72, 0.6, 1.6, 0.04, 0.6],
  [1000190, -1.75, 0.15, 0.85, 2.0, 0.06, 0.6],
];
const reefSwimmers: Swimmer[] = [
  [1001482, 'feather', 1.6, 0.75, 1.35, 0.5, 0.7], [1000088, 'shell', 1.05, -0.5, 0.75, 1.2, 0.1], [1004440, 'feather', 1.05, 4.4, 1.3, 0.3, 0.7],
  [1002043, 'shell', 0.85, 2.7, 0.9, 1.0, 0.2], [1002944, 'oar', 1.1, 1.9, 1.75, -0.2, 0.7], [1001482, 'feather', 0.62, -1.1, 1.75, -0.8, 0.7],
  [1004440, 'feather', 0.55, 2.2, 0.35, 0.7, 0.7], [1000496, 'oar', 0.9, -3.2, 1.95, 0.9, 0.3], [1002944, 'oar', 0.6, -4.9, 0.9, 0.8, 0.7],
  // The warm ones, against all that blue: two sea slugs on the sand, two golden crinoids that go up and down.
  [1030535, 'slug', 1.15, -1.9, 0, 1.62, 0.25, 1.5], [1016884, 'slug', 0.8, 2.3, 0, 1.68, 0.25, 0.9],
  [1122998, 'feather', 1.15, 3.3, -0.35, 1.45, 0.5, 1.25], [1122998, 'feather', 0.6, -4.55, -0.6, 1.4, 0.5, 1.1],
];
const drum: Swimmer[] = [
  // One animal as large as the water allows, one long chain far behind it, and a cloud of small bells.
  [1000717, 'bell', 4.3, -1.05, 0.35, 0.3, 0.45],
  [1000122, 'chain', 3.1, 3.1, 0.3, -1.3, 0.9],
  [1000836, 'bell', 1.5, 4.1, 1.0, 1.0, 1.1],
  [1000972, 'bell', 1.15, 1.0, -1.15, 1.1, 0.7],
  ...Array.from({ length: 18 }, (_, i): Swimmer => {
    const r = (k: number) => unitAt(5519, i, k), a = 2.4 * i;
    return [1000224, 'bell', 0.2 + 0.72 * r(0) ** 2.2, 0.9 + (0.8 + 3.7 * r(1)) * Math.cos(a), 0.05 + 1.75 * Math.sin(a), -1.9 + 3.2 * r(2), 0.7];
  }),
  [1004440, 'feather', 0.95, -4.7, -1.35, 0.8, 0.9], [1001482, 'feather', 0.8, 0.7, 1.7, -0.9, 0.9],
  [1003216, 'chain', 1.25, -4.7, 1.3, -1.0, 1], [1000224, 'bell', 1.45, 2.0, 0.55, 0.7, 0.8],
];
/** Five builds of radiolarian: a star, a ball in a ring, a jointed tower, a shrub of spines, a ball in a ball. Two of them, repeated, looked like snow. */
const plankton = [1002213, 1001431, 1005511, 1004202, 1000819];
/** Who lives in a tank of the collection, and the solid ground they stand on. */
export interface Company { settlers: Settler[]; swimmers: Swimmer[]; height: (x: number, z: number) => number; bed?: (x: number, z: number) => number; moment?: Moment; hold?: Hold }

/** On the reef the tubes call and the tree lets go of its eggs. In the drum a light goes from the great bell to all the others. */
const events: Record<Realm, Moment> = {
  thalassa: { from: [-2.3, -0.9], every: 84, first: 20, speed: 0.55 },
  galene: { from: [-1.05, 0.35], every: 64, first: 14, speed: 0.5 },
};

/** A turn of the event loop. A timer would wait a whole second each time in a page that is not in front. */
const pause = () =>
  new Promise<void>((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      done();
    };
    port2.postMessage(0);
  });

export async function inhabit(realm: Realm, seed: number, company?: Company) {
  const light = lightingOf(realm), solid = flesh(light, false), glassy = flesh(light, true), spicule = flesh(light, false, true);
  // One field of water for all: each animal crosses it at a time of its own.
  setWaves(drawWaves(seed, 4));
  const library = new Map<number, Cast>();
  const stock = company?.swimmers ?? (realm === 'galene' ? drum : reefSwimmers), height = company?.height ?? rockHeight;
  const seats: Settler[] = company?.settlers ?? (realm === 'galene' ? [] : reef.map(([seed, x, z, size, turn, sink, glow]) => ({ seed, x, z, size, turn, sink, glow })));
  const started = performance.now();
  for (const id of new Set([...seats.map((s) => s.seed), ...stock.map((s) => s[0]), ...plankton])) {
    library.set(id, cast(id));
    // The page stays alive between two births.
    await pause();
  }
  const birth = performance.now() - started;
  const skin = (c: Cast): Material => (c.clear > 0 ? glassy : solid);
  const garden = new Group(), water = new Group(), shade: BufferGeometry[] = [];
  const upright = new Vector3(0, 1, 0), up = new Vector3(), roll = new Quaternion();
  const colonies: Living[] = [];
  for (const [i, { seed: id, x, y, z, size, turn = 0, sink = 0.08, glow = 0.6, up: [ux, uy, uz] = [0, 1, 0] }] of seats.entries()) {
    await pause();
    const c = library.get(id)!, a = living(c, size, 700 + i, skin(c), glow);
    up.set(ux, uy, uz).normalize();
    a.group.quaternion.setFromUnitVectors(upright, up).multiply(roll.setFromAxisAngle(upright, turn));
    // The foot asks what it stands on. Hanging, it goes to the nearest stone that holds it. Standing where the stone falls away, to a better place within a hand.
    const scale = size / c.size, tall = c.height * scale, least = y === undefined ? Math.max(0.03, sink) : 0.03;
    const sole = soles(c.levels[2].getAttribute('position').array, c.plan.mode === 'rooted' ? c.pivot : c.pivot.clone().setY(c.pivot.y - c.height / 2), c.height).map((q) => q.multiplyScalar(scale).applyQuaternion(a.group.quaternion));
    const seat = y !== undefined ? company?.hold?.seat(new Vector3(x, y, z), up, Math.max(...sole.map((q) => q.length()))) : undefined, base = seat?.at ?? new Vector3(x, y ?? 0, z);
    let foot = seat && lie(sole, up, tall, seat.rise);
    if (y === undefined) {
      const hold = company?.hold, ground = hold && company?.bed ? (x: number, z: number, from: number) => Math.max(company.bed!(x, z), hold.top(x, z, from + 0.7) ?? -9) : height;
      const stand = (x: number, z: number) => { const at = new Vector3(x, ground(x, z, height(x, z)), z); return { at, ...lie(sole, up, tall, (q) => ground(x + q.x, z + q.z, at.y) - at.y - q.y + q.dot(up)) }; };
      let best = stand(x, z);
      if (best.deep > least + 0.05) for (let k = 0, first = best.deep; k < 16; k++) {
        const r = k < 8 ? 0.13 : 0.27, other = stand(x + r * Math.cos(k * 0.785), z + r * Math.sin(k * 0.785));
        if (other.deep + 0.2 * r < Math.min(first, best.deep)) best = other;
      }
      base.copy(best.at);
      foot = best;
    }
    if (foot) a.group.quaternion.premultiply(roll.setFromUnitVectors(up, foot.up)), up.copy(foot.up);
    const deep = Math.max(least, Math.min(0.4 * tall, (foot?.deep ?? 0) + 0.015));
    a.group.position.copy(base);
    a.group.position.addScaledVector(up, tall * 0.5 - deep);
    a.group.updateMatrixWorld(true);
    garden.add(a.group);
    // What stands on the rock keeps light and swimmers out of its own volume.
    const g = new BufferGeometry(), from = c.levels[2].getAttribute('position'), p = new Float32Array(from.count * 3), q = new Vector3();
    for (let k = 0; k < from.count; k++) q.fromBufferAttribute(from, k).applyMatrix4(a.mesh.matrixWorld).toArray(p, k * 3);
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setIndex(c.levels[2].index);
    shade.push(g);
    colonies.push(a);
  }
  const calm = realm === 'thalassa', moment = company ? company.moment : events[realm];
  /** What the front of the moment adds to an animal as it goes by. In the drum it climbs as it spreads. */
  const called = ({ x, y, z }: Vector3) => (moment ? passes(Math.hypot(x - moment.from[0], company || calm ? z - moment.from[1] : y - moment.from[1]), moment) : 0);
  if (!company && calm) {
    const tubes = (q: (k: number) => number): [number, number, number] => { const a = 6.283 * q(0), r = 0.75 * Math.sqrt(q(1)); return [-2.3 + r * Math.cos(a), 0.2 + 0.5 * q(2), -0.75 + 0.6 * r * Math.sin(a)]; };
    const tree = (q: (k: number) => number): [number, number, number] => { const a = 6.283 * q(0), r = 0.9 * Math.sqrt(q(1)); return [3.75 + r * Math.cos(a), 0.1 + 1.3 * q(2), -0.7 + 0.6 * r * Math.sin(a)]; };
    water.add(spores({ count: 420, from: (i, q) => (i % 3 ? tree(q) : tubes(q)), size: 0.0125, colour: [2.9, 1.5, 0.3], other: [2.4, 0.6, 1.2], rise: 0.075, stray: 0.5, life: 40, over: 16, after: (x) => (x > 0 ? 6 : 0), moment: events.thalassa, day: 0.5 }));
  }
  // The light of the great bell sinks to the floor of the drum, and the young that are ready let go.
  const cradle: Moment = { ...events.galene, from: [events.galene.from[0], 0], first: 19, gain: 2.2 }, young = !company && !calm ? nursery(light, cradle) : undefined;
  if (young) water.add(spores({ count: 260, from: (_, q) => { const x = 11.4 * (q(0) - 0.5), z = 4.4 * (q(1) - 0.5); return young.crowd(x, z) > 0.6 ? [x, -2.35 + 0.25 * q(2), z] : undefined; }, size: 0.017, colour: [0.35, 1.3, 2.3], other: [2.2, 0.6, 1.2], rise: 0.07, stray: 0.4, life: 38, over: 12, after: (x) => Math.abs(x + 1) / cradle.speed, moment: cradle, day: 0.7 }));
  const lawn = young ?? (company ? undefined : thicket(height, seats, light, events.thalassa));
  if (lawn) garden.add(lawn.group);
  const drifters: Drifter[] = stock.map(([id, way, size, x, y, z, glow, rise], i) => {
    const c = library.get(id)!, a = drifter(living(c, size, seed + i * 31, skin(c), glow, calm), way, seed + i * 31, new Vector3(x, y, z), realm === 'galene' && i > 3, way === 'slug' ? 2.1 : undefined, rise);
    water.add(a.group);
    return a;
  });

  // Skeletons of glass, a few millimetres wide, drifting everywhere: the plankton of the place.
  const dust = plankton.map((id, k) => {
    const c = library.get(id)!, n = company ? 5 : realm === 'galene' ? 9 : 10, m = new InstancedMesh(c.levels[2], spicule, n);
    m.frustumCulled = false;
    m.userData.sites = Float32Array.from({ length: n * 5 }, (_, i) => unitAt(6011 + k, i));
    const shell = living(c, 1, 9 + k, spicule, company ? 0.5 : realm === 'galene' ? 1.6 : 1.1);
    shell.pose.clear = 0;
    m.userData.pose = shell.pose;
    m.userData.size = c.size;
    m.userData.pivot = c.pivot;
    water.add(m);
    return m;
  });
  for (const m of dust) wear(m, m.userData.pose);

  const current: Current = realm === 'galene'
    // One slow wheel of water, as in the round tanks built for animals that must never touch a wall.
    ? (x, y, z, out) => out.set(0.03 * y + 0.012 * Math.sin(z * 2), -0.008 * x, 0.02 * Math.sin(x * 0.7 + y))
    : (x, y, z, out) => out.set(0.05 * Math.sin(y * 1.1 + 0.4) + 0.02 * Math.sin(z * 2), 0.018 * Math.sin(x * 0.9), 0.03 * Math.cos(x * 0.8 + y));

  const matrix = new Matrix4(), at = new Vector3(), q = new Quaternion(), scale = new Vector3(), spin = new Vector3();
  let time = 0, woken = 0, tempo = 0.6;
  const ray = new Raycaster(), finger = new Vector2(), felt = colonies.map(() => 99), closing = colonies.map(() => 0);
  /** A worm hides from whoever brushes past its crown, then trusts the water again for a good while. */
  const wary: number[] = colonies.map((a) => (a.cast.plan.family?.startsWith('serpulid') ? 20 : -1)), passer = new Vector3();
  let last: Group | undefined, supper: ReturnType<typeof table> | undefined;
  return {
    garden, water, shade, colonies, drifters, current, birth, casts: library,
    /** What a flake comes to rest on. It passes among the branches, which may catch it. */
    ground: realm === 'galene' ? () => -2.69 : height,
    serve(food: Food) {
      supper = table(food, colonies, drifters, calm);
      ember.value = realm === 'galene' ? 2.4 : 0.8;
    },
    feed: (x?: number, z?: number) => supper?.feed(x, z),
    get table() {
      return supper;
    },
    /** A finger on what grows on the rock, in clip space: it lights up, and an anemone draws in. */
    touch(x: number, y: number, camera: PerspectiveCamera) {
      ray.setFromCamera(finger.set(x, y), camera);
      const hit = ray.intersectObjects(colonies.map((a) => a.mesh), false)[0], i = colonies.findIndex((a) => a.mesh === hit?.object);
      if (i < 0) return;
      felt[i] = 0;
      colonies[i].mesh.worldToLocal(colonies[i].pose.tapPoint.copy(hit.point));
    },
    update(dt: number, count: number, tier: Tier, camera: PerspectiveCamera, close: number, gap?: (x: number, y: number, z: number, r: number) => number, touched?: Group) {
      // Thalassa lives on a slower clock than the lamp and the food, and slower still when the light goes down.
      const real = dt;
      if (calm) {
        const dark = Math.max(0, Math.min(1, (0.7 - lamp.value.y) / 0.49));
        tempo += (0.6 - 0.22 * dark - tempo) * (1 - Math.exp(-dt));
        dt *= tempo;
      }
      time += dt;
      drifters.forEach((a, i) => (a.group.visible = i < count && !a.absent));
      advance(drifters, dt, time, current, gap, height);
      supper?.update(dt);
      colonies.forEach((a, i) => {
        a.pose.time += dt;
        a.pose.wave = 1;
        if (wary[i] >= 0 && (wary[i] -= real) <= 0) {
          const near = 0.45 * a.group.scale.x;
          passer.set(0, 0.35, 0).applyMatrix4(a.group.matrixWorld);
          const who = drifters.find((d) => d.group.visible && d.group.position.distanceTo(passer) < near + 0.4 * d.group.scale.x);
          wary[i] = who ? 45 : 0.25;
          if (who) {
            felt[i] = 0;
            a.mesh.worldToLocal(a.pose.tapPoint.copy(who.group.position));
          }
        }
        const shy = (felt[i] += real) < 1.8;
        // Round a mouthful it closes by half, at leisure. At a finger it closes whole, in about a second.
        const meal = shy ? undefined : supper?.closing(i), shut = !a.pose.fold ? 0 : shy ? 1 : meal ? 0.5 : 0;
        if (meal && a.pose.retract < 0.08) a.pose.tapPoint.copy(meal.from);
        // A spring that never overshoots: it leaves slowly and arrives slowly. The far tentacles follow the near ones.
        const w = shy ? 4.5 : 0.75, h = Math.min(shy ? real : dt, 0.05);
        closing[i] += ((shut - a.pose.retract) * w * w - 2 * w * closing[i]) * h;
        a.pose.retract = Math.max(0, a.pose.retract + closing[i] * h);
        a.pose.late += (a.pose.retract - a.pose.late) * (1 - Math.exp(-h / (shy ? 0.3 : 1.4)));
        a.pose.glow.copy(a.cast.accent).multiplyScalar((seats[i].glow ?? 0.6) * (1 + 2.2 * Math.min(1, felt[i] * 6) * Math.exp(-felt[i] * 0.7) + 0.9 * (supper?.joy(i) ?? 0) + 1.8 * called(a.group.position)));
      });
      // An animal that is touched lights up, then forgets.
      if (touched !== last) {
        last = touched;
        woken = 1;
        const a = drifters.find((d) => d.group === touched);
        a?.bell?.startle(0.6);
        a?.arms?.startle();
      }
      woken *= Math.exp(-dt * 0.7);
      drifters.forEach((a, i) => {
        a.pose.wave = a.way === 'bell' ? 0.6 : 1;
        a.pose.glow.copy(a.cast.accent).multiplyScalar(stock[i][6] * ((a.group === touched ? 1 + 2.2 * woken : 1) + 0.9 * (supper?.joy(colonies.length + i) ?? 0) + (company ? 1.2 : 2.2) * called(a.group.position)));
      });
      lawn?.update(tier, close);
      resolve(colonies, camera, tier);
      resolve(drifters, camera, tier);
      for (const m of dust) {
        m.userData.pose.time += dt;
        const s = m.userData.sites as Float32Array;
        m.count = Math.round((m.instanceMatrix.count * (tier === 'high' ? 1 : tier === 'medium' ? 0.7 : 0.4)));
        for (let i = 0; i < m.count; i++) {
          const k = i * 5, f = 6.283 * s[k + 3];
          at.set((((s[k] + time * 0.0016 * (0.4 + s[k + 4])) % 1) - 0.5) * 11.2, -1.4 + 3.7 * s[k + 1] + 0.16 * Math.sin(time * 0.17 + f), (s[k + 2] - 0.5) * 4.5);
          const w = (0.038 + 0.125 * s[k + 4] ** 3.4) / m.userData.size;
          q.setFromAxisAngle(spin.set(Math.sin(f), Math.cos(f), 0.4).normalize(), f + time * 0.12);
          matrix.compose(at, q, scale.setScalar(w));
          m.setMatrixAt(i, matrix);
        }
        m.instanceMatrix.needsUpdate = true;
      }
    },
    dispose: () => void [solid, glassy, spicule].map((m) => m.dispose()),
  };
}
export type Inhabited = Awaited<ReturnType<typeof inhabit>>;
