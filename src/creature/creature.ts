import { closeFish, fishPalette } from './pisces';
import { animateUmbra } from './umbra';
import { dressUmbra, dressVeiled, umbraMaterial } from './umbraSkin';
import { Box3, BufferAttribute, type BufferGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, type Material, Vector3 } from 'three/webgpu';
import { abyssal, planOf, planPlace, type Genome, type PlanKind } from '../genome/genome';
import { raiseGarden, FLORA_FAMILIES } from '../flora/garden';
import { stopwatch, whole, type Slices } from '../slices';
import { drawWaves, setWaves, type Wave } from '../motion/field';
import type { ArmsSpec } from '../motion/arms';
import type { BellSpec } from '../motion/bell';
import { carry, wearRig, type Rigging } from '../motion/rig';
import { setMotion, sway } from '../motion/sway';
import { creatureKey, growCoat } from './coat';
import { ELEMENTS, elementGeometry, type ElementKind } from './elements';
import type { Element } from './fit';
import { farSheetsFirst, frillGeometry } from './frill';
import { planLivery } from './livery';
import { curlerPattern, dressCurler, lightCurler } from './curlerCoat';
import { fishMaterial, bodyMaterial, clearFrost, coatMaterial, frillMaterial, setClear, setGlow, setLook, veilDepth } from './material';
import { setDetail, setMicroPattern } from './micro';
import { OcclusionField, type Capsule } from './occlusion';
import { buildPalette, type Palette } from './palette';
import { meshTissue, skyPast } from './anatomy';
import { meshBody, type Body, type Part } from './parts';
import { retire } from '../render/keep';
import { castSolid } from '../render/solid';
import { setTissue, tissueMaterial } from './tissue';
import { buildPlan, type MotionMode } from './plans';

/** The body of a walking animal, live, in `group` space. */
export interface Subject {
  /** Middle of the body and its legs, and the way the head points (a unit vector). */
  at: Vector3;
  ahead: Vector3;
  /** Its length from the flank, legs included and feelers not; its height from the ground to the top of what it carries. */
  wide: number;
  tall: number;
}

/**
 * A creature: a body mesh and a coat of several kinds of instanced elements, built from a
 * genome (creature/coat.ts). The coat is sown, sized and fitted at birth in a few tens of
 * milliseconds; only the occlusion is spread over the following frames.
 */
export interface Creature {
  genome: Genome;
  /** Moved and turned by the behaviour; holds `space`. */
  group: Group;
  /** Creature space (what the shaders see): offset inside `group` so the creature turns about its middle. */
  space: Group;
  plan: PlanKind;
  /** The real family a plan drew on (plans.ts Plan.family), for review tools. */
  family?: string;
  /** What it is made of, in the order of its vertices. A garden has none. */
  parts?: Part[];
  ribbonFins?: boolean;
  /** How it swims, on a medusa. */
  readonly bell?: BellSpec;
  readonly arms?: ArmsSpec;
  mode: MotionMode;
  /** Box of body and organs at rest, in `group` space (centred on its origin). */
  bounds: Box3;
  /** Longest side of `bounds`. */
  size: number;
  /** A few hundred points of the creature at rest (skin and organ tips), in `group` space: what framing measures. */
  outline: Vector3[];
  /** Rest-space focus candidates in centred group coordinates. */
  landmarks?: Vector3[];
  /** What a lens goes to on something without eyes, the heads of a colony, in centred group coordinates. */
  sights?: Vector3[];
  /** An animal that walks: where it is now and how much room it takes, for framing. */
  subject?: Subject;
  palette: Palette;
  waves: Wave[];
  /** Total time spent on birth work (carpet, occlusion), ms, once it is done. */
  readonly bakedMs: number | undefined;
  /** Advances the birth work (carpet, then occlusion) for about `budgetMs` of this frame. */
  pose?(seconds: number, yawRate?: number, sinceTouch?: number): void;
  work(budgetMs: number): void;
  /** Radius of the sphere that holds it, world units. */
  reach: number;
  /** Plants and what walks on land: the first moment on the screen, whenever it was built. */
  wake?(): void;
  /** Mean length of the coat's elements, world units (sets how the water moves them). */
  meanLength: number;
  /** Time spent building it on the main thread, ms, and per stage of the coat. */
  buildMs: number;
  timings: Record<string, number>;
  /** Coat elements at full quality, carpet included once grown. */
  readonly instances: number;
  /** On land: what stands between an animal and the lens at `eye` (world) makes way. */
  parting?(eye: Vector3): void;
  /** Shows a share (0..1) of the scattered coat, keeping the fitted organs. */
  setDensity(share: number): void;
  dispose(): void;
}

/** One shared material per kind: creatures differ by uniforms and attributes only. */
let materials: { fish?: Material; curler?: Material; umbra?: Material; tissue?: Material; clearTissue?: Material; body: Material; coat: Material; cilia?: Material; frill: Material; crest?: Material; veilDepth?: Material } | null = null;

/**
 * One instanced mesh per element shape (kind and proportion), with a full and a light
 * geometry sharing the instance data: lower tiers draw the light one, and fewer instances.
 * Eyes and organs come first. Only the scattered coat thins by stable random rank.
 */
function coatMesh(kind: ElementKind, variant: number, list: Element[]): Mesh {
  const priority = (e: Element) => e.look[0] === 4 ? 2 : e.structural ? 1 : 0;
  const sorted = [...list].sort((a, b) => priority(b) - priority(a) || a.rank - b.rank);
  const required = list.filter(priority).length;
  const n = sorted.length;
  // One interleaved buffer for all the fixed instance data: WebGPU allows only eight vertex
  // buffers per draw, and each separate attribute would take one.
  const STRIDE = 20;
  const data = new Float32Array(n * STRIDE);
  sorted.forEach((e, i) => {
    const o = i * STRIDE;
    data.set(e.root, o);
    data.set(e.axis, o + 3);
    data.set([e.site.at.cx, e.site.at.cy, e.site.at.cz], o + 6);
    data.set([e.length, e.radius, e.site.at.g, e.rand], o + 9);
    data.set([e.site.at.g, e.site.around], o + 13);
    data.set(e.look, o + 15);
    data[o + 19] = e.motion;
  });
  const buffer = new InstancedInterleavedBuffer(data, STRIDE, 1);
  const instanced: Record<string, InterleavedBufferAttribute | InstancedBufferAttribute> = {
    iRoot: new InterleavedBufferAttribute(buffer, 3, 0),
    iAxis: new InterleavedBufferAttribute(buffer, 3, 3),
    iCentre: new InterleavedBufferAttribute(buffer, 3, 6),
    iParams: new InterleavedBufferAttribute(buffer, 4, 9),
    iAlong: new InterleavedBufferAttribute(buffer, 2, 13),
    iLook: new InterleavedBufferAttribute(buffer, 4, 15),
    iMotion: new InterleavedBufferAttribute(buffer, 1, 19),
    // Written later, when the occlusion is worked out.
    iShade: new InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3),
  };
  // The number of copies belongs to the geometry: a mesh that carries its own never shares its shaders in three.
  const [full, light] = (['full', 'light'] as const).map((detail) => {
    const shape = elementGeometry(kind, variant, detail, sorted[0].look[0] === 4), geometry = new InstancedBufferGeometry();
    geometry.setIndex(shape.index);
    for (const [name, attribute] of Object.entries({ ...shape.attributes, ...instanced })) geometry.setAttribute(name, attribute);
    geometry.instanceCount = n;
    return geometry;
  });
  const material = kind === 'cilia' ? (materials!.cilia ??= coatMaterial(true)) : materials!.coat;
  const mesh = new Mesh(full, material);
  // A large element's radius (the 90th percentile): what decides how big the kind looks on screen.
  const radii = sorted.map((e) => e.radius).sort((a, b) => a - b);
  // At these projected radii the rim error of the light sphere is about
  // 0.3 pixels (14 sides on grains, 18 on beads). Leave eyes untouched.
  const roundLimit = kind === 'grain' ? 12 : kind === 'bead' && sorted[0].look[0] !== 4 ? 16 : 0;
  mesh.userData = { elements: sorted, required, full: n, geometries: { full, light }, radius: radii[Math.floor((n - 1) * 0.9)], close: false, roundLimit };
  mesh.frustumCulled = false;
  if (ELEMENTS[kind].shadow) castSolid(mesh);
  mesh.receiveShadow = true;
  return mesh;
}

/** The collision capsule of an element, for the occlusion field. */
function capsuleOf(e: Element): Capsule {
  const c = e.def.capsule, L = e.length;
  const r = e.radius * Math.max(c.shaft, c.head) * 0.85;
  return {
    ax: e.root[0] + e.axis[0] * L * c.from, ay: e.root[1] + e.axis[1] * L * c.from, az: e.root[2] + e.axis[2] * L * c.from,
    bx: e.root[0] + e.axis[0] * L * c.to, by: e.root[1] + e.axis[1] * L * c.to, bz: e.root[2] + e.axis[2] * L * c.to,
    r,
  };
}

export const buildCreature = (genome: Genome): Creature => whole(raiseCreature(genome));

/**
 * Builds a creature in slices, for the one that is made ready while another is on the screen. Building writes the
 * uniforms that all creatures share: whoever pauses here puts the other's back meanwhile (creature/wardrobe.ts).
 */
export function* raiseCreature(genome: Genome): Slices<Creature> {
  // Alien flora is a garden of plants, not a body with a coat (flora/garden.ts).
  if (planOf(genome) === 'flora') {
    // No bell, coil or organ beat of a marine plan may linger on the plants.
    setMotion();
    setGlow();
    const { grain, speck, warp } = genome.pattern;
    setMicroPattern(grain, speck, warp, false);
    return yield* raiseGarden(genome, FLORA_FAMILIES[Math.min(Math.floor(planPlace(genome.plan, genome.habitat) * FLORA_FAMILIES.length), FLORA_FAMILIES.length - 1)]);
  }
  const watch = stopwatch();
  materials ??= { body: bodyMaterial(), coat: coatMaterial(), frill: frillMaterial() };
  const key = creatureKey(genome);
  const plan = buildPlan(genome, key);
  yield* watch.pause();
  const palette = buildPalette(genome.palette, abyssal(genome) || plan.abyss === true, plan.livery === 'leopard');
  const fish = plan.family === 'pisces';
  if (fish) fishPalette(palette, genome);
  if (plan.family === 'umbra') dressUmbra(palette, genome);
  if (plan.family === 'veiled') dressVeiled(palette, genome);
  const curled = plan.family === 'curler';
  if (curled) dressCurler(palette, genome, key);
  plan.tissue?.dye?.(palette);
  // A plan may dress every animal of it in a livery of its own (clear pelagic animals in glass).
  planLivery(plan.livery);
  setLook(palette, plan.family === 'umbra' ? { ...genome.pattern, stars: .63 + .33 * genome.pattern.stars } : curled ? curlerPattern(genome.pattern) : genome.pattern);
  if (curled) lightCurler(genome);
  setGlow(plan.glow);
  setClear(plan.clear ?? 0, palette.backdrop);
  clearFrost(palette.night);
  if (plan.tissue) setTissue(plan.tissue);

  const space = new Group();
  const isUmbra = plan.family === 'umbra';
  const skin = plan.tissue ? (plan.tissue.clear ? (materials.clearTissue ??= tissueMaterial(true)) : (materials.tissue ??= tissueMaterial(false)))
    : fish ? (materials.fish ??= fishMaterial())
    : isUmbra ? (materials.umbra ??= umbraMaterial())
    : plan.family === 'curler' ? (materials.curler ??= bodyMaterial('curler'))
    : materials.body;
  const geometry = yield* watch.over(plan.tissue ? meshTissue(plan.body, !!plan.rig) : meshBody(plan.body));
  if (fish) closeFish(geometry, plan.body.parts[0]);
  yield* watch.pause();
  const body = new Mesh(geometry, skin);
  body.frustumCulled = false;
  castSolid(body);
  body.receiveShadow = true;
  space.add(body);

  const coat = yield* watch.over(growCoat(plan, genome, key));
  // The eyes of an animal with joints go where its bones take them, not with the stroke.
  if (plan.rig?.way === 1) for (const e of coat.elements) e.look[3] = 0;
  const shapes = new Map<string, Element[]>();
  for (const e of coat.elements) {
    // Eyes have a finer mesh of their own.
    const id = `${e.kind}:${e.variant}:${e.look[0] === 4}`;
    let list = shapes.get(id);
    if (!list) shapes.set(id, (list = []));
    list.push(e);
  }
  const meshes: Mesh[] = [];
  for (const list of shapes.values()) {
    const mesh = coatMesh(list[0].kind, list[0].variant, list);
    meshes.push(mesh);
    space.add(mesh);
    yield* watch.pause();
  }
  let frill: Mesh<BufferGeometry, Material> | null = null, frillDepth: Mesh | null = null;
  if (plan.frills.length > 0) {
    frill = new Mesh(frillGeometry(plan.frills), curled ? (materials.crest ??= frillMaterial('curler')) : materials.frill);
    frill.frustumCulled = false;
    castSolid(frill);
    frill.receiveShadow = true;
    frill.onBeforeRender = farSheetsFirst(frill) as typeof frill.onBeforeRender;
    space.add(frill);
    frillDepth = new Mesh(frill.geometry, (materials.veilDepth ??= veilDepth()));
    frillDepth.frustumCulled = false;
    frillDepth.renderOrder = 1;
    space.add(frillDepth);
    yield* watch.pause();
  }

  // The real volume at rest: body, organ tips, frills with their swing. The creature turns
  // about the middle of it.
  const bounds = new Box3();
  const point = new Vector3();
  const position = body.geometry.getAttribute('position');
  for (let i = 0; i < position.count; i += 3) bounds.expandByPoint(point.fromBufferAttribute(position, i));
  for (const e of coat.elements) {
    bounds.expandByPoint(point.set(e.root[0] + e.axis[0] * e.length, e.root[1] + e.axis[1] * e.length, e.root[2] + e.axis[2] * e.length));
  }
  for (const f of plan.frills) for (let i = 0; i < f.points.length; i += 4) {
    bounds.expandByPoint(point.copy(f.points[i]).addScaledVector(f.out[i], f.width[i] * (1 + f.swing * 0.5)));
  }
  const middle = bounds.getCenter(new Vector3());
  space.position.copy(middle).negate();
  bounds.translate(middle.clone().negate());
  const outline: Vector3[] = [];
  const skinStep = Math.max(1, Math.floor(position.count / 400)), tipStep = Math.max(1, Math.floor(coat.elements.length / 300));
  for (let i = 0; i < position.count; i += skinStep) outline.push(new Vector3().fromBufferAttribute(position, i).sub(middle));
  for (let i = 0; i < coat.elements.length; i += tipStep) {
    const e = coat.elements[i];
    outline.push(new Vector3(e.root[0] + e.axis[0] * e.length, e.root[1] + e.axis[1] * e.length, e.root[2] + e.axis[2] * e.length).sub(middle));
  }
  for (const f of plan.frills) for (let i = 0; i < f.points.length; i += 8) {
    outline.push(f.points[i].clone().addScaledVector(f.out[i], f.width[i]).sub(middle));
  }
  const extent = bounds.getSize(new Vector3());
  const size = Math.max(extent.x, extent.y, extent.z);
  const reach = 0.5 * extent.length();

  setMotion(plan.motion);
  // At rest until the first frame; no joint of the last animal may linger on this one.
  if (plan.rig) { const m = new Float32Array(plan.rig.rows * 4); plan.rig.pose({ time: 0, dt: 0, effort: 0, turn: 0, touched: 99 }, m); wearRig(plan.rig.way, plan.rig.rows, m); } else wearRig(0);
  const waves = drawWaves(genome.move.field, size * 0.85);
  setWaves(waves);
  sway.bodyLength.value = size * 0.85;
  const group = new Group();
  group.add(space);

  // Fully open until the occlusion is worked out (see bakeOcclusion).
  body.geometry.setAttribute('shade', new BufferAttribute(new Float32Array(body.geometry.getAttribute('position').count).fill(1), 1));
  let share = 1;
  /**
   * Round details switch at all tiers. Other shapes use the full mesh on
   * high and switch at 7 pixels on lower tiers. A two-pixel gap keeps the
   * mesh stable while zooming. Both meshes draw the same instances.
   */
  const fit = (mesh: Mesh) => {
    const { required, full, roundLimit } = mesh.userData;
    const g = mesh.userData.geometries as { full: InstancedBufferGeometry; light: InstancedBufferGeometry };
    g.full.instanceCount = g.light.instanceCount = Math.max(1, required + Math.round((full - required) * share));
    const px = (mesh.userData.radius as number) / Math.max(sway.pixel.value, 1e-9);
    const limit = roundLimit || (share >= 0.9 ? 0 : 7);
    mesh.userData.close = px > limit - (mesh.userData.close ? 2 : 0);
    mesh.geometry = mesh.userData.close ? g.full : g.light;
  };
  // Birth work spread over the first frames: the carpet of grains, then the occlusion.
  const birth = (function* (): Generator<void, void, void> {
    const grains = yield* coat.carpet;
    if (grains.length > 0) {
      const mesh = coatMesh('grain', 0, grains);
      fit(mesh);
      meshes.push(mesh);
      space.add(mesh);
    }
    yield* bakeOcclusion(body, meshes, coat.tallLength, plan.tissue ? { body: plan.body, reach: size * 0.16 } : undefined);
  })();
  const landmarks = coat.elements.filter(e => e.look[0] === 4).map(e =>
    new Vector3().fromArray(e.root).addScaledVector(new Vector3().fromArray(e.axis), e.length * 0.55).sub(middle));
  let bakedMs = 0;
  let done = false;
  const buildMs = watch.read();

  return {
    genome,
    group,
    space,
    plan: plan.kind,
    family: plan.family,
    parts: plan.body.parts,
    ribbonFins: plan.frills.some(f => f.ruling),
    pose: isUmbra ? animateUmbra(body.geometry, genome) : plan.rig ? animateJoints(plan.rig, genome, meshes, landmarks, middle) : undefined,
    landmarks,
    sights: plan.sights?.map((p) => p.clone().sub(middle)),
    mode: plan.mode,
    bell: plan.motion?.bell,
    arms: plan.motion?.arms,
    bounds,
    size,
    outline,
    palette,
    waves,
    reach,
    meanLength: coat.meanLength,
    buildMs,
    timings: coat.timings,
    get instances() { return meshes.reduce((sum, m) => sum + (m.userData.full as number), 0); },
    get bakedMs() { return done ? bakedMs : undefined; },
    work(budgetMs) {
      // Cheap (a division per kind): follows the zoom every frame.
      for (const mesh of meshes) if (share < 0.9 || mesh.userData.roundLimit) fit(mesh);
      if (done) return;
      const start = performance.now();
      while (performance.now() - start < budgetMs) {
        if (birth.next().done) { done = true; break; }
      }
      bakedMs += performance.now() - start;
    },
    setDensity(value) {
      share = value;
      setDetail(value);
      for (const mesh of meshes) fit(mesh);
    },
    dispose() {
      // The coarse and the fine shape of an organ stand in for each other: both go.
      for (const mesh of meshes) for (const shape of Object.values(mesh.userData.geometries as Record<string, BufferGeometry>)) shape.dispose();
      retire([body, frill, frillDepth, ...meshes].filter((o): o is Mesh => !!o), genome.habitat.kind);
    },
  };
}

/** Drives the joints of an animal from its gait, and takes its eyes along (a few instances, on the CPU). */
export function animateJoints(rigging: Rigging, genome: Genome, meshes: Mesh[], landmarks: Vector3[], middle: Vector3): NonNullable<Creature['pose']> {
  const m = new Float32Array(rigging.rows * 4), drive = { time: 0, dt: 0, effort: 0, turn: 0, touched: 99 }, p = new Vector3();
  const eyes = rigging.eyeBone ? meshes.flatMap((mesh) => (mesh.userData.elements as Element[]).map((e, i) => ({
    e, i, bone: rigging.eyeBone!(e.root), from: mesh.geometry.getAttribute('iRoot') as InterleavedBufferAttribute,
    mark: landmarks.find((l) => p.fromArray(e.root).sub(middle).distanceTo(l) < e.length),
  }))) : [];
  const move = genome.move, waves = Math.max(move.waves, 0.1);
  // The reach behaviour.ts gives this gait at cruise: what the effort is measured against.
  const full = move.gait === 'jet' ? 0.015 * move.vigor : move.gait === 'drift' ? 0.025 * move.vigor : Math.min(Math.max(0.105 / waves, 0.05), 0.1) * (0.6 + 0.4 * move.vigor);
  let last = -1;
  return (time, turn = 0, touched = 99) => {
    drive.dt = last < 0 ? 0 : Math.min(Math.max(time - last, 0), 0.1);
    last = drive.time = time;
    drive.effort = Math.min(sway.stroke.value.y / Math.max(full * sway.bodyLength.value, 1e-6), 1.6);
    drive.turn = turn; drive.touched = touched;
    rigging.pose(drive, m);
    wearRig(rigging.way, rigging.rows, m);
    for (const { e, i, bone, from, mark } of eyes) {
      const data = from.data.array as Float32Array, o = i * from.data.stride;
      carry(m, bone, e.root[0], e.root[1], e.root[2], p).toArray(data, o);
      carry(m, bone, e.axis[0], e.axis[1], e.axis[2], p, true).toArray(data, o + 3);
      from.data.needsUpdate = true;
      mark?.fromArray(data, o).addScaledVector(p, e.length * 0.55).sub(middle);
    }
  };
}

/**
 * Sky visibility for every coat element (at root, middle and tip) and every body vertex,
 * from the capsules of all coats. Elements also lose the half of the sky the body hides
 * from their roots, less as they rise above it.
 *
 * A generator: it yields every few hundred points so the work spreads over frames within a
 * time budget. Until it ends, everything reads as fully open (the attributes start at 1),
 * and the shade arrives in one step a few frames after birth.
 */
function* bakeOcclusion(body: Mesh, coats: Mesh[], cell: number, form?: { body: Body; reach: number }): Generator<void, void, void> {
  // Grains of the carpet are too small to shade anything: they are shaded, they do not shade.
  const casters = coats.filter((m) => (m.userData.elements as Element[])[0]?.kind !== 'grain');
  const all: Capsule[] = casters.flatMap((m) => (m.userData.elements as Element[]).map(capsuleOf));
  const field = new OcclusionField(all, Math.max(cell * 0.5, 0.05));
  let offset = 0;
  for (const mesh of coats) {
    const elements = mesh.userData.elements as Element[];
    const own = casters.includes(mesh);
    const attribute = mesh.geometry.getAttribute('iShade') as InstancedBufferAttribute;
    const shade = new Float32Array(elements.length * 3);
    for (let i = 0; i < elements.length; i++) {
      const e = elements[i], c = e.site.at;
      const bodyRadius = c.r;
      for (let k = 0; k < 3; k++) {
        const t = k / 2;
        const x = e.root[0] + e.axis[0] * e.length * t, y = e.root[1] + e.axis[1] * e.length * t, z = e.root[2] + e.axis[2] * e.length * t;
        const height = Math.max(0, (x - c.px) * c.nx + (y - c.py) * c.ny + (z - c.pz) * c.nz);
        const fromBody = 0.5 + 0.5 * (height / (height + bodyRadius * 0.4 + 1e-6));
        shade[i * 3 + k] = field.visibility(x, y, z, own ? offset + i : -1) * fromBody;
      }
      if (i % 200 === 199) yield;
    }
    (attribute.array as Float32Array).set(shade);
    attribute.needsUpdate = true;
    if (own) offset += elements.length;
  }
  const position = body.geometry.getAttribute('position');
  const normal = body.geometry.getAttribute('normal');
  const attribute = body.geometry.getAttribute('shade') as BufferAttribute;
  const shade = new Float32Array(position.count);
  const lift = cell * 0.04;
  // Parts that carry their own anatomy also shade one another (they lie in the mesh in order).
  let part = -1, end = 0, sky: ReturnType<typeof skyPast> | null = null;
  for (let v = 0; v < position.count; v++) {
    shade[v] = field.visibility(
      position.getX(v) + normal.getX(v) * lift,
      position.getY(v) + normal.getY(v) * lift,
      position.getZ(v) + normal.getZ(v) * lift,
    );
    if (form) {
      while (v >= end) {
        const p = form.body.parts[++part];
        end += (p.rows + 1) * (p.sides + 1);
        sky = skyPast(form.body, part, form.reach);
      }
      shade[v] *= sky!(position.getX(v), position.getY(v), position.getZ(v), normal.getX(v), normal.getY(v), normal.getZ(v));
    }
    if (v % 600 === 599) yield;
  }
  (attribute.array as Float32Array).set(shade);
  attribute.needsUpdate = true;
}
