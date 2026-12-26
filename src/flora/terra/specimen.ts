import { type BufferGeometry, Box3, Color, Group, Mesh, Vector3 } from 'three/webgpu';
import type { Creature, Subject } from '../../creature/creature';
import type { Palette } from '../../creature/palette';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import type { LandFamily } from '../../genome/landFamilies';
import { drawWaves, setWaves } from '../../motion/field';
import { sway } from '../../motion/sway';
import { LAND_RIGS } from '../../render/land';
import { LAND_TURN, cushions } from '../../render/terrain';
import { layCarpet, type CarpetOptions, type Laid, type Root, type Tuft } from '../carpet';
import { cutout } from '../../render/cutout';
import { retire } from '../../render/keep';
import { slime } from '../../render/shelter';
import { castSolid } from '../../render/solid';
import { flora } from '../materials';
import { covered, layGround, treadOn } from './footing';
import type { Gauge } from './gauge';
import { clearLane, downOf, makeWay } from './lane';
import { boneRows, living, livingMaterial } from './living';
import { dress, lightOf, PLACES, type PlaceName } from './places';
import { scatterLitter } from './props';
import { Seed } from './seed';
import { furnish, plot, type Way } from './setting';
import { Weave } from './weave';
import { stopwatch, type Slices } from '../../slices';
import type { gardenStage as Stage } from '../garden';

/** What a family builder hands back. */
export interface Species {
  /** Draws the specimen at rest (0) or drawn in (1): the same calls in the same order. One that is long in the weaving does it in slices (Weave.due). */
  draw(w: Weave, pose: number): void | Slices<void>;
  /** Flesh colour and what lies under it: they set how light travels through the tissue. */
  skin: Color;
  inner: Color;
  place: PlaceName;
  roots?: Root[];
  carpet?: Partial<CarpetOptions>;
  /** Moss on what it grows on (bough.ts), asked once the floor is laid. */
  tufts?(): Tuft[];
  /** Plants that stand on the open floor, not on a log of their own: how far round the foot they lay it themselves. Their place is furnished too (setting.ts). */
  open?: number;
  /** Where the lens looks (weave space). Animals move it. */
  focus?: Vector3;
  /** Animals: the body the lens goes along with (creature.ts), in weave space. */
  subject?: Subject;
  /** The camera's offset direction. */
  view?: Vector3;
  /**
   * Animals: where the body and the feet pass, a line of places in weave space (or one place), and
   * how far to each side they need. What stands there can be stepped on; the rest is kept out of it.
   * `feel` is how far to each side the feelers reach: stems and blades stay out of that too.
   */
  way?: { points: Vector3[]; wide: number; feel?: number };
  /** Share of the place's dew it carries, 1 if not given: whoever walks shakes it off. */
  dew?: number;
  /** Animals: a foot that leaves a film of slime. */
  slime?: boolean;
  /** Animals: it has gnawed two green leaves beside its way. */
  meal?: boolean;
  /** Animals: writes the bones for time t. The ground they stand on is `groundAt` (footing.ts). */
  animate?(t: number, dt: number): void;
  /** Animals: the live state of the legs, for tools/gait-check.mjs. */
  gauge?: Gauge;
}
/** Which of its two sets of triangles a woven mesh draws (Weave.geometry). */
function thrift(g: BufferGeometry, on: boolean) {
  const range = on ? g.userData.thrifty : g.userData.full;
  g.setDrawRange(range[0], range[1]);
}
/** Reads where a body woven along x now lies from its first, middle and last ring; `lift` goes from its bones to its middle. */
export function placeBody(subject: Subject, rings: number, len: number, lift: number) {
  const on = (i: number, axis: number) => { const row = boneRows[i * 3 + axis]; return row.x * len * (0.5 - i / rings) + row.w; };
  const mid = rings >> 1, axis = (k: number) => 0.5 * on(mid, k) + 0.25 * (on(0, k) + on(rings, k));
  subject.at.set(axis(0), on(mid, 1) + lift, axis(2));
  subject.ahead.set(boneRows[0].x, 0, boneRows[2].x).normalize();
}
export type Builder = (seed: Seed) => Species;

export function* raiseSpecimen(genome: Genome, family: LandFamily, builder: Builder, stage: typeof Stage): Slices<Creature> {
  const watch = stopwatch();
  const seed = new Seed(genome);
  const species = builder(seed);
  const place = PLACES[species.place];
  dress(place);
  // An animal is met at the height of its own eyes: the far world, not the floor, stands behind it.
  const view = species.animate ? (species.view ?? new Vector3(0.3, 0.2, 1)).clone().multiply(new Vector3(1, 0.62, 1)) : species.view;
  Object.assign(stage, {
    rig: place.rig, surface: place.surface, relief: place.relief, detail: place.detail, sink: place.surface === 'crust' ? 0.004 : 0.01, view,
    backdrop: place.backdrop, light: { ...lightOf(place, LAND_RIGS[place.rig].keyFrom, seed.range('sun', -0.55, 0.55)), ...(species.animate && place.beast) }, soil: place.soil, foliage: place.foliage,
  });

  const options: CarpetOptions = { shoots: 12000, reach: 1.9, height: 0.06, stones: 26, grit: 400, setae: 14, ...place.carpet, ...species.carpet };
  if (place.carpet.shoots !== undefined && species.carpet?.shoots === undefined) options.shoots = place.carpet.shoots * 2;
  // What grows under an animal is the place's to say, not the animal's: no moss on a dry pan.
  if (species.animate) {
    options.shoots = Math.min(5000, place.carpet.shoots ?? 5000);
    if (!options.shoots) options.setae = 0;
  }
  layGround(options, unitAt(seed.key, 0, 200) * 20);
  const open = species.open !== undefined && !cutout, rest = new Weave(), closed = new Weave();
  closed.twin = rest;
  for (const [w, pose] of [[rest, 0], [closed, 1]] as const) {
    const work = species.draw(w, pose);
    if (work) yield* watch.over(work);
    w.framed = false;
    if (species.animate && w === rest) treadOn(w, 0);
    // The place of an animal, or of a plant in the open, is furnished at its own scale (setting.ts): this litter is swept from there.
    if (place.litter && !species.animate && !cutout) scatterLitter(w, seed, place.litter.share, place.litter.colours, species.roots ?? [], open);
    yield* watch.pause();
  }
  // Sized against the specimen itself: a small sundew and a tall crozier carry the same fine down.
  const span = new Box3().setFromPoints(rest.outline).getSize(new Vector3()).length() / 2;
  rest.join(closed).dress(seed.u('dew'), (place.dew ?? 0) * (species.dew ?? 1), span / 1.2);
  if (open) rest.sweep();
  const geometry = rest.geometry(!!species.animate);
  const mesh = new Mesh(geometry, livingMaterial(species.animate ? 'animal' : 'plant'));
  // Only what walks presses the floor and leaves a track (shelter.ts).
  mesh.userData.tread = species.animate ? 1 : 0;
  slime.value = species.slime ? 1 : 0;
  mesh.frustumCulled = false;
  castSolid(mesh);
  mesh.receiveShadow = true;
  yield* watch.pause();

  const space = new Group();
  space.add(mesh);
  // The things round it: a mesh of their own, that never moves.
  let set: Mesh | null = null, laid: Laid | undefined, ridden = 0;
  clearLane();
  let way: Way | undefined = species.way;
  if (species.animate || open) {
    const w = new Weave();
    w.room(48000);
    if (open) way = plot(rest.outline, species.open!);
    const grown = yield* watch.over(furnish(w, seed, species.place, rest.outline, way, view ?? new Vector3(0.2, 0.25, 1), species.meal));
    yield* watch.pause();
    ridden = grown.ridden;
    w.dress(seed.u('e.dew'), (place.dew ?? 0) * 0.8, span / 1.2);
    yield* watch.pause();
    set = new Mesh(w.geometry(true), livingMaterial('set'));
    castSolid(set);
    set.receiveShadow = true;
    space.add(set);
    laid = { tufts: grown.tufts, covered };
    yield* watch.pause();
  } else if (species.tufts) laid = { tufts: species.tufts(), covered: () => false };
  flora.groundReach.value = 7;
  const carpet = yield* watch.over(layCarpet((i, slot = 0) => unitAt(seed.key, i, slot), options, species.roots ?? [], laid));
  yield* watch.pause();
  for (const part of carpet.parts) space.add(part.mesh);
  if (carpet.soil) space.add(carpet.soil);
  for (const o of [set, carpet.soil, ...carpet.parts.map((p) => p.mesh)]) if (o) o.name = 'bedding';
  const counts = carpet.parts.map((p) => p.mesh.count), riders = carpet.parts.find((p) => p.mesh.userData.rides)?.mesh, lens = new Vector3();

  const points = rest.outline.map((p) => new Vector3(p.x, Math.max(0, p.y), p.z));
  points.push(new Vector3());
  const bounds = new Box3().setFromPoints(points);
  const middle = bounds.getCenter(new Vector3());
  space.position.copy(middle).negate();
  cushions.x = middle.x;
  cushions.z = middle.z;
  cushions.turn = LAND_TURN;
  bounds.translate(middle.clone().negate());
  for (const p of points) p.sub(middle);
  const extent = bounds.getSize(new Vector3());
  const size = Math.max(extent.x, extent.y, extent.z), reach = 0.5 * extent.length();
  living.reach.value = reach;
  living.wind.value.set(seed.s('wind'), seed.s('wind', 1) * 0.5, place.wind * 0.8, seed.range('gust', 0.45, 0.8));
  living.sun.value.copy(stage.light!.keyFrom!).normalize();
  flora.mat.value = options.height;
  const waves = drawWaves(genome.move.field, size * 0.85);
  setWaves(waves);
  sway.bodyLength.value = size * 0.85;

  const group = new Group();
  group.add(space);
  let born = performance.now();
  const buildMs = watch.read();
  let last = 0;
  const focus = species.focus ? species.focus.clone().sub(middle) : null;
  species.animate?.(0, 0);
  const subject = species.subject && { ...species.subject, at: species.subject.at.clone().sub(middle) };
  // A plant stays where it is: what stands before its foot makes way all the same (lane.ts).
  const foot: Subject = { at: new Vector3(), ahead: new Vector3(1, 0, 0), wide: 2 * (way?.wide ?? 0.3), tall: way?.rooted ?? 1 };
  const palette: Palette = {
    skin: species.skin.clone(), mark: species.inner.clone(), tip: species.inner.clone(), pale: species.skin.clone().lerp(new Color(1, 1, 1), 0.4), inner: species.inner.clone(),
    backdrop: new Color(place.floor), backdropEdge: new Color(place.floor).multiplyScalar(0.4), night: place.dark,
  };
  return {
    genome, group, space, plan: 'flora', landmarks: focus ? [focus] : [], subject, family, mode: 'rooted', bounds, size, outline: points, palette, waves, reach,
    meanLength: size * 0.2, buildMs, timings: {}, instances: rest.count, bakedMs: 0,
    wake() { born = performance.now(); },
    work() {
      const t = (performance.now() - born) / 1000;
      flora.time.value = t;
      living.time.value = t;
      if (species.animate) {
        species.animate(t, Math.min(t - last, 0.1));
        if (focus && species.focus) focus.copy(species.focus).sub(middle);
        if (subject) subject.at.copy(species.subject!.at).sub(middle);
      }
      last = t;
    },
    parting: !species.subject && !open ? undefined : ((eye) => {
      const body = species.subject ?? foot;
      makeWay(body, space.worldToLocal(lens.copy(eye)), body.wide * (open ? 0.5 : family === 'walker' ? 0.35 : 0.2));
      if (riders) riders.userData.sunk = downOf(ridden);
    }),
    setDensity(share) {
      // Fewer shoots, stones and grit on lower tiers; the specimen stays whole, and what lies round it has fewer facets.
      if (set) {
        const few = share < 0.9;
        thrift(set.geometry, few);
        // The animal keeps every facet and hair in the picture, but no shadow map is large enough to hold them.
        for (const [m, thrifty] of [[mesh, false], [set, few]] as const) {
          if (!m.geometry.userData.thrifty) continue;
          m.onBeforeShadow = () => thrift(m.geometry, true);
          m.onAfterShadow = () => thrift(m.geometry, thrifty);
        }
      }
      carpet.parts.forEach((part, i) => {
        if (!part.thin) return;
        const rank = part.mesh.geometry.getAttribute('shootRank');
        if (!rank) { part.mesh.count = Math.max(1, Math.round(counts[i] * share)); return; }
        const limit = Math.round(part.mesh.userData.fullCount * share);
        let n = 0;
        while (n < counts[i] && rank.getX(n) < limit) n++;
        part.mesh.count = n;
      });
    },
    dispose() {
      // The renderer lets go of a mesh only when told: its arrays are megabytes.
      retire([mesh, set, carpet.soil, ...carpet.parts.map((p) => p.mesh)].filter((o): o is Mesh => !!o));
    },
  };
}
