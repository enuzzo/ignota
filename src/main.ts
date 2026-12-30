import { berth, comeBack, left, saveTank, tankURL, visit, type Place } from './aquarium/catalog';
import { built, draw, follow, prepared, reveal } from './ui/genesis';
import { specimenLabel } from './genome/names';
import { micro as surface, setDetail } from './creature/micro';
import { lots } from './ui/lot';
import { save } from './ui/panel';
import { oklch } from './creature/palette';
import { travel } from './ui/travel';
import { MathUtils, Quaternion, Spherical, TOUCH, Vector2, Vector3 } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCreature, type Creature, type Subject } from './creature/creature';
import type { Hold } from './creature/holdfast';
import { dress } from './creature/wardrobe';
import { category, crossing } from './genome/collection';
import { fromHash, label, toHash, type Genome } from './genome/genome';
import { Pupil } from './motion/pupil';
import { Behaviour } from './motion/behaviour';
import { setCurrent, sway } from './motion/sway';
import { applyLens, depthOfField, framingDistance, lens, lensUniforms } from './render/lens';
import { Pacer, TIERS, type Tier } from './render/pacer';
import { FOCUS_RANGE, frameHeight, moteField, post, renderFrame, setRatio, shapeAperture, widest } from './render/pipeline';
import { camera, fitShadow, initStage, isWebGPU, lightSubject, renderer, scene, setKeyTransmission, setStudio, stageLit } from './render/stage';
import { offstage, rehearse } from './render/rehearse';
import { charted, moor, settle, surface as rise } from './render/anchorage';
import { cutout, sheet } from './render/cutout';
import { pulseAt } from './motion/bell';
import { survey } from './render/survey';
import { etch } from './ui/etch';
import { layBed, plotOf } from './render/plot';
import { understudy, type Ready, type Understudy } from './render/understudy';
import { whole } from './slices';
import { LAND_TURN } from './render/terrain';
import { enterLand, holdCard, land, LAND_VIEW, leaveLand, refreshLand, setMossShare, updateLand } from './render/landStage';
import { gardenStage } from './flora/garden';
import { acts } from './ui/tries';
import { cover } from './ui/cover';
import { initUi, setSpecimen, showLens, showReticle, type Specimen } from './ui/ui';
import { underLens, underScope } from './ui/observation';
import { composePlate } from './ui/plate';
import { measureRoom, placeInRoom, room } from './ui/room';
import { gate } from './render/gate';
import { creaturePixels, floors, handheld, pace, phone, printPixels } from './render/pixels';
import { setFlesh } from './creature/flesh';

const query = new URLSearchParams(location.search);
const debug = query.has('debug');
const fpsOnly = query.has('fps');
/** ?terra=A|B|C puts any creature on land under that rig (to compare rigs on known seeds). */
const forceLand = query.has('terra');
/** Cut out of its picture (render/cutout.ts) an animal has no ground to stand on. */
/** Unless the page has asked to see it in its place, through a hole. */
const onLand = (genome: Genome) => (!cutout || sheet.porthole.value > 0) && (forceLand || genome.habitat.kind === 'terrestrial');

/** What each quality tier draws. Lower tiers thin out, shrink or shorten; none drops frames. */
const QUALITY: Record<Tier, { taps: number; blur: number; shadow: number; density: number; motes: number }> = {
  high: { taps: 48, blur: 44, shadow: 2048, density: 1, motes: 520 },
  medium: { taps: 32, blur: 32, shadow: 1024, density: 0.7, motes: 380 },
  low: { taps: 20, blur: 20, shadow: 512, density: 0.42, motes: 220 },
};

/** The microscope comes in a file of its own: a page that opens on an animal does not wait for it. */
let scope: typeof import('./micro/scope') | undefined, wanted: Genome;
const unpack = () => import('./micro/scope').then((m) => (scope = m));
let micro: import('./micro/scope').Microscope | null = null;
let current: Genome;
let specimen: Specimen;
/** How far the focus trails behind the travel of the lens, and the zoom it was last read at. */
let trail = 0;
let focusZoom = 1;
const crop = new Vector2();
/** Where the subject stands on the film, from the middle of the window: the middle of the room the controls leave. */
const stand = new Vector2();
/** A subject that asks to be focused above its middle, in the same units, framed on the whole window. */
let lift = 0;
/** Height of the ground under a land subject, from the middle of the subject; null in the water. */
let soil: number | null = null;
const anchor = new Vector2();
const tapCrop = new Vector2();
/** How far the hand has carried the picture, in windows, as it would be at the opening frame; and how far it may. */
const carried = new Vector2(), leash = new Vector2(), middleOfRoom = new Vector2();
const tapOffset = new Vector2();
let tapZoom = 1;
const feature = new Vector3();
let tracked: Vector3 | undefined;
let manualFocus = false;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let creature: Creature | null = null;
/** What an anchored animal holds on to (creature/holdfast.ts), and the place while it is being made. */
let hold: Hold | null = null;
let moored: Promise<void> = Promise.resolve();
let retired: Creature | null = null;
let pupil = new Pupil();
let behaviour: Behaviour | null = null;
let controls: OrbitControls;
let pacer: Pacer;
let tier: Tier = 'high';
let time = 0;
/** Field width as a multiple of the framed width. */
let zoom = 1;
/** The pose the animal was born in: close up it stays near it. */
const restPose = new Quaternion();
const moteVelocity = new Vector3();
const motePrevious = new Vector3();
let wantStill = false;
const lot = lots();
/** Species seen, most recent last: the cross button pairs the current one with the one before. */
const seen: number[] = [];

const baseRatio = () => Math.min(window.devicePixelRatio || 1, creaturePixels[tier]);
/** The microscope draws straight on the screen: its picture has no print of its own. */
function setPixels(scale = pacer?.state.scale ?? 1) {
  const ratio = baseRatio() * scale;
  setRatio(ratio, micro ? ratio : printPixels(tier));
}

// The WebGL2 path spends most of its budget shading a dense bed twice
// for the area lights and gathering defocused pixels. Keep the same glass,
// circle radius, tissue detail and full resolution with fewer samples.
const gardenGL = { ...QUALITY.high, shadow: 1536, taps: 32 };
function quality() {
  const dense = creature?.family === 'lantern' || creature?.family === 'tuft';
  return tier === 'high' && dense && !isWebGPU() ? gardenGL : QUALITY[tier];
}

function applyTier(next: Tier) {
  tier = next;
  post.diffusion.value = next === 'high' ? 1 : 0;
  const q = quality();
  setDetail(q.density);
  shapeAperture(q.taps, lens.blades, lensUniforms.roundness.value);
  if (!land.active) moteField.setCount(q.motes * (creature ? 0.4 + creature.genome.habitat.murk * 0.6 : 1));
  if (creature) {
    creature.setDensity(q.density);
    fitShadow(creature.reach, q.shadow);
    void moor(hold, next, creature);
    refreshLand();
  }
  setMossShare(Math.min(1, q.density * 0.85));
  setPixels();
}

/** The waters a sea animal can be photographed in: the lit middle, the edge, and whether its night lamps are on. */
const waters = {
  pale: { backdrop: oklch(0.8, 0.05, 224), backdropEdge: oklch(0.56, 0.035, 234), night: false },
  blue: { backdrop: oklch(0.62, 0.12, 252), backdropEdge: oklch(0.42, 0.11, 260), night: false },
  green: { backdrop: oklch(0.4, 0.095, 200), backdropEdge: oklch(0.15, 0.05, 215), night: true },
  deep: { backdrop: oklch(0.3, 0.12, 263), backdropEdge: oklch(0.09, 0.05, 268), night: true },
  black: { backdrop: oklch(0.13, 0.012, 250), backdropEdge: oklch(0.05, 0.005, 250), night: true },
};
/** The one chosen in the panel. It stays while the creatures change. */
let water: keyof typeof waters | '' = '';
function light() {
  if (!creature) return;
  const sea = water && !onLand(creature.genome) ? { ...creature.palette, ...waters[water] } : creature.palette;
  setStudio(sea);
  moteField.tint(sea.backdrop);
}
/** The visitor's tank may have changed on another page. */
window.addEventListener('pageshow', event => { if (event.persisted && specimen) setSpecimen({ ...specimen, tank: berth(current) }); });

/** Puts a creature on the screen: one that was made ready behind the last, or built here and now. */
function show(genome: Genome, record = true, ready?: Ready) {
  wanted = genome;
  if (genome.habitat.kind === 'micro' && !scope && !ready) {
    void unpack().then(() => { if (wanted === genome) show(genome, record); });
    return;
  }
  if (creature) {
    scene.remove(creature.group);
    // Keep shared shader pipelines alive until the next subject has drawn.
    // A second change in the same frame never queues an extra generation.
    retired?.dispose();
    retired = creature;
  }
  creature = null;
  behaviour = null;
  micro?.dispose();
  micro = null;
  hold = null;
  current = genome;
  const microscopic = genome.habitat.kind === 'micro';
  controls.enabled = !microscopic;
  document.body.classList.toggle('sem', microscopic);
  if (microscopic) {
    void moor(null, tier, null);
    micro = ready?.micro ?? scope!.microscope(genome);
    micro.wake();
    specimen = { ...specimenLabel(genome, micro.plan), ...underScope(micro),
      seeds: genome.seeds, habitat: 'micro', id: category(genome), tank: null };
  } else {
    showMacro(genome, ready);
  }
  if (pacer) setPixels();
  setSpecimen(specimen);
  // The name is up: frame the subject in the room they leave.
  measureRoom();
  placeCamera();
  if (record) {
    history.replaceState(null, '', toHash(genome));
    if (genome.seeds.length === 1 && seen[seen.length - 1] !== genome.seeds[0]) seen.push(genome.seeds[0]);
  }
  pacer?.grace();
  // The page that tells how a creature is made asks for its next frame at once.
  if (running && !cutout) void make();
}

/** Who is made ready behind the creature on the screen, and whether somebody is waiting for it. */
let next: Understudy | null = null, awaited = false;
const company = {
  onLand,
  density: () => quality().density,
  tier: () => tier,
  microscope: async () => (scope ?? await unpack()).raiseMicroscope,
  calm: () => orbit.idle > .6,
  stumbled: () => pacer.grace(200),
};
/**
 * Another creature. The one on the screen lives on until it is ready, then they change places. The page hears of it
 * by two events of the window: `coming`, at once and then with the share that is done (0 to 1), and `arrived`.
 */
async function change(genome: Genome, record = true) {
  if (!running || cutout) return show(genome, record);
  if (!next || toHash(next.genome) !== toHash(genome)) {
    next?.leave();
    next = understudy(genome, company);
  }
  const mine = next, tell = (share: number) => dispatchEvent(new CustomEvent('coming', { detail: share }));
  awaited = true;
  tell(0);
  mine.hurry((share) => { if (mine === next) tell(share); });
  // One that cannot be made ready is built here and now, as the first one was.
  const ready = await mine.ready.catch((error) => { if (mine === next) console.warn('Not made ready', error); return undefined; });
  // Somebody else was asked for meanwhile, and will come instead.
  if (mine !== next) return;
  next = null;
  awaited = false;
  show(genome, record, ready);
  await making;
  if (awaited) return;
  dispatchEvent(new Event('arrived'));
}
const surprise = () => { if (!awaited) void change(lot.next(specimen.id)); };
function showMacro(genome: Genome, ready?: Ready) {
  if (ready?.worn) dress(ready.worn);
  creature = ready?.creature ?? buildCreature(genome);
  // The touch was given to the one before: this one has not been frightened by anybody.
  sway.tap.value.set(99, 0, 99, 0);
  hold = ready?.creature ? ready.hold ?? null : whole(settle(genome, creature, !!cutout || onLand(genome)));
  creature.wake?.();
  pupil = new Pupil();
  sway.foldedIris.value = creature.family === 'umbra' ? 1 : 0;
  behaviour = new Behaviour(genome, creature.waves, creature);
  if (hold) behaviour.quaternion.copy(hold.pose);
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = Math.PI;
  [controls.minAzimuthAngle, controls.maxAzimuthAngle] = hold?.arc ?? [-Infinity, Infinity];
  restPose.copy(behaviour.quaternion);
  scene.add(creature.group);
  // Cut out, a plant leaves the grass it stood in behind.
  if (cutout && !onLand(genome)) creature.group.traverse((o) => { if (o.name === 'bedding') o.visible = false; });
  light();
  setFlesh(creature.palette.skin, creature.palette.inner, creature.reach);
  sway.flex.value = 0.35 + genome.move.vigor * 0.35;
  setCurrent(genome.seeds[0], creature.reach * 2, 0.6 + genome.habitat.current * 0.8, creature.meanLength);
  const q = quality();
  setDetail(q.density);
  creature.setDensity(q.density);
  shapeAperture(q.taps, lens.blades, lensUniforms.roundness.value);
  fitShadow(creature.reach, q.shadow);
  const reach = creature.reach;
  moteField.uniforms.box.value.set(reach * 7.3, reach * 4.5, reach * 7.3);
  moteField.uniforms.reach.value = reach;
  moteField.uniforms.surge.value.set(0, 0, 0);
  moteField.uniforms.centre.value.set(0, 0, 0);
  motePrevious.copy(behaviour.position);
  moteField.uniforms.level.value = 0.55;
  moteField.uniforms.deep.value = creature.family === 'umbra' ? 1 : 0;
  moteField.setCount(q.motes * (0.4 + genome.habitat.murk * 0.6));
  post.focusPoint.value.set(0.5, 0.5);
  crop.set(0, 0);
  carried.set(0, 0);
  anchor.set(0, 0);
  tracked = undefined;
  lift = 0;
  soil = null;
  manualFocus = false;
  camera.clearViewOffset();
  zoom = focusZoom = 1;
  trail = 0;
  placeCamera();
  stageHabitat(genome, ready);
  moored = moor(hold, tier, creature, ready?.rock);
  specimen = { ...specimenLabel(genome, creature.plan, creature.family), ...underLens(creature),
    seeds: genome.seeds, habitat: genome.habitat.kind, id: category(genome), tank: berth(genome) };
}

/** Water or land for this creature: on land it stands upright on the ground, a little turned to the lens. */
function stageHabitat(genome: Genome, ready?: Ready) {
  if (!creature || !behaviour) return;
  const shadow = quality().shadow;
  if (!onLand(genome)) {
    if (land.active) {
      leaveLand(creature.palette, creature.reach, shadow);
      light();
      controls.maxPolarAngle = Math.PI;
    }
    return;
  }
  behaviour.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), LAND_TURN);
  restPose.copy(behaviour.quaternion);
  const plot = ready?.plot ?? plotOf(creature, genome);
  soil = plot.lowest;
  if (creature.plan === 'flora' && gardenStage.surface === 'crust') {
    lift = innerWidth < innerHeight ? 0.33 * innerWidth / innerHeight : 0.3;
    anchor.x = -0.02;
  }
  enterLand(creature.palette, plot, ready?.bed ?? whole(layBed(plot)), shadow);
  // Air, not water: a few specks of dust and pollen, hardly moving.
  moteField.setCount(6 + 30 * genome.habitat.air);
  moteField.uniforms.level.value = 0.25;
  controls.maxPolarAngle = Math.PI / 2 - 0.08;
  // A garden may ask for its own camera height (the desert maw is shot from the ground).
  const view = plot.view ?? LAND_VIEW;
  camera.position.copy(controls.target).add(view);
  // Each land subject is framed afresh: a zoom the last one's nearest distance clamped (a small desert
  // plant) must not push the next one back until its ground ends in a disc.
  zoom = 1;
  placeCamera();
}

/**
 * Radius that framingDistance should frame so the creature's longest side as seen from the
 * camera, body and organs together, spans about 1.05 of the frame's short side. Measured on
 * points of the creature, not its box: a box seen at an angle is much wider than the animal.
 */
let frameReach = 1;
const corner = new Vector3(), right = new Vector3(), up = new Vector3();
/**
 * Half the width and half the height of the subject as it was first seen through this lens. It turns and walks: measured
 * again in another pose, it would change size whenever its name gets its typeface or the drawer moves.
 */
const firstSight = { of: null as typeof creature, focal: 0, soil: null as number | null, upright: false, wide: 0, tall: 0 };
/** Where the subject stands without the room before its gaze, and how much of that room there is (shares of the window). */
const home = new Vector2();
const lead = { most: 0, now: 0 };
/** Which way its head points at rest, in its own frame. Nothing for what has no front. */
const facing = new Vector3();
/** Where the lens usually stands, and how far from its flank it goes to find the face of an animal that has one. */
const STATION = new Vector3(.25, .12, 1), TOWARD_FACE = 17 * Math.PI / 180;
const WALKS = new Set(['walker', 'slug', 'crawler']);
const GLASS = /^(sea angel|veiled|velifer|siphonophore|radiolarian|medusa|umbra)/;

/** The body of an animal that walks over its ground (creature.ts `subject`). */
const walking = () => creature?.subject;
const aim = new Vector3();
/** The middle of a walking animal, in the world. */
const middleOf = (w: Subject) => aim.copy(w.at).applyQuaternion(creature!.group.quaternion).add(creature!.group.position);

/** How far a walking animal reaches to each side of its length: its legs, or the swing of its bend. */
const spreadOf = (w: Subject) => w.wide * (creature!.family === 'walker' ? .35 : .2);

/** Reads the front of a new subject and walks the camera to where a photographer would kneel for it. */
function takeStation(direction: Vector3) {
  if (!creature || !behaviour) return;
  facing.set(0, 0, 0);
  controls.target.set(0, 0, 0);
  if (!onLand(creature.genome) || WALKS.has(creature.family ?? '')) {
    for (const eye of creature.landmarks ?? []) facing.add(eye);
    if (facing.lengthSq() === 0 && !creature.arms && !creature.bell && (creature.mode === 'swim' || creature.family === 'sea angel')) facing.x = 1;
  }
  direction.copy(hold?.station ?? STATION);
  let turn = 0;
  if (facing.lengthSq() > 0) {
    corner.copy(facing).applyQuaternion(behaviour.quaternion).setY(0);
    // Its flank stays parallel to the film, or nearly: the head comes a little nearer than the tail.
    // On land the place itself has a front (stageHabitat): there it only keeps room before its gaze.
    if (!onLand(creature.genome) && corner.length() > .3 * facing.length()) {
      const usual = Math.atan2(STATION.x, STATION.z), head = Math.atan2(corner.x, corner.z);
      const from = [1, -1].map((side) => head + side * (Math.PI / 2 - TOWARD_FACE) - usual)
        .map((a) => Math.atan2(Math.sin(a), Math.cos(a)));
      turn = Math.abs(from[0]) < Math.abs(from[1]) ? from[0] : from[1];
      if (Math.abs(turn) < .12) turn = 0;
      direction.applyAxisAngle(corner.set(0, 1, 0), turn);
    }
    facing.normalize();
  }
  lightSubject(creature.bell || GLASS.test(creature.family ?? '') ? 'glass' : 'solid', turn);
}

/** How much of its gaze runs across the picture: -1 to the left, 1 to the right. */
function gazeAcross() {
  if (!creature || facing.lengthSq() === 0) return 0;
  return corner.copy(walking()?.ahead ?? facing).applyQuaternion(creature.group.quaternion).dot(right.setFromMatrixColumn(camera.matrixWorld, 0));
}
/** Half of what the subject covers across and up, seen from `direction` in the pose `turn`. */
function silhouette(direction: Vector3, turn: Quaternion) {
  let across = 0, high = 0;
  const afar = framingDistance(creature!.size * .6);
  for (const p of creature!.outline) {
    corner.copy(p).applyQuaternion(turn);
    // What is nearer the lens than the middle of the animal is drawn larger.
    const near = 1 / (1 - corner.dot(direction) / afar);
    across = Math.max(across, Math.abs(corner.dot(right)) * near);
    high = Math.max(high, Math.abs(corner.dot(up)) * near);
  }
  return { across, high };
}

/**
 * A long swimmer lies small in a tall window, with water over and under it. There it swims up across it, by the least
 * that makes it nearly as large as it can be, and only if that is worth a change of pose.
 */
const CLIMBS = [0, .3, .38, .46, .54, .62], slant = new Quaternion();
function climbFor(direction: Vector3) {
  if (!behaviour!.climbs || innerWidth >= innerHeight || soil !== null || cutout || facing.lengthSq() === 0) return 0;
  const size = CLIMBS.map((a) => { const { across, high } = silhouette(direction, behaviour!.poseAt(a, slant)); return Math.min(innerWidth / across, .66 * innerHeight / high); });
  const best = Math.max(...size);
  return best < 1.12 * size[0] ? 0 : CLIMBS[size.findIndex((s) => s > .97 * best)];
}

function measureFraming(direction: Vector3) {
  if (!creature || !behaviour) return;
  right.crossVectors(camera.up, direction).normalize();
  up.crossVectors(direction, right).normalize();
  // Again on land, once it stands on its ground: before that it was measured as it lies in water.
  const upright = innerWidth < innerHeight, turned = firstSight.upright !== upright, fresh = firstSight.of !== creature;
  if (fresh || turned || firstSight.focal !== lens.focal || firstSight.soil !== soil) {
    let pose = behaviour.quaternion;
    if ((fresh || turned) && behaviour.climbs) {
      const climb = climbFor(direction);
      behaviour.climb(climb, fresh);
      pose = behaviour.poseAt(climb, slant);
    }
    const { across, high } = silhouette(direction, pose);
    Object.assign(firstSight, { of: creature, focal: lens.focal, soil, upright, wide: across, tall: high });
  }
  // Both sides of the optical axis alike: the animal turns, and so does the camera. One that walks fills the
  // frame itself, not the ground it may walk on: the camera goes along with it.
  const live = walking();
  // Seen from a little above, its near feet stand lower in the picture and its far ones higher.
  const wide = live ? live.wide : 2 * firstSight.wide;
  const tall = live ? live.tall + 2 * spreadOf(live) * direction.y : 2 * firstSight.tall;
  // Pixels of one unit of the frame. A portrait sensor is 36 mm high, a landscape one 24 mm.
  const portrait = innerWidth < innerHeight;
  const unit = portrait ? innerHeight / 1.5 : innerHeight;
  // The rest outline misses the moving fin crest, the swing of an arm and the tips of the leaves: leave room for them.
  const fish = creature.family === 'pisces', umbra = creature.family === 'umbra';
  const high = fish ? .76 : umbra ? .8 : creature.family === 'veiled' ? .77 : creature.bell ? .79 : creature.arms ? .77 : .86;
  const most = Math.min(1.23 * unit / wide, Math.min(1.21 * unit, high * innerHeight) / tall, unit / ((live ? live.wide : creature.size) * 0.5));
  const give = live ? 1.3 : creature.family === 'maw' || creature.family === 'walker' ? 1.45 : creature.plan === 'flora' ? 1.22 : creature.plan === 'bell' ? 1.22 : fish ? 1.18 : umbra ? 1.14 : 1.12;
  // Room before its gaze: asked for with the frame, so no control ever stands in it. A tall screen has little to give.
  const ahead = facing.lengthSq() > 0 ? portrait ? .05 : .26 : 0;
  const place = placeInRoom(wide * give * (1 + ahead), tall * 1.1, most, 8);
  if (soil !== null) {
    // A small subject on a tall window is shot from beyond the near edge of its ground (seven reaches
    // away, render/landStage.ts): it stands lower in its room, so the edge falls below the window.
    const far = framingDistance(unit / place.scale * lens.fill / 2);
    corner.set(0, soil, creature.reach * 7);
    const depth = far - corner.dot(direction);
    if (depth > 0) {
      const edge = place.y - corner.dot(up) * place.scale * far / depth;
      // An animal keeps a strip of its ground between its feet and the name.
      const low = place.low - (live ? .035 * innerHeight : 0);
      place.y = Math.min(Math.max(place.y, low), place.y + Math.max(0, innerHeight + 12 - edge));
    }
  }
  home.set(place.x / innerWidth - .5, place.y / innerHeight - .5);
  leash.set(wide * place.scale / 2 / innerWidth, tall * place.scale / 2 / innerHeight);
  lead.most = ahead * wide * give * place.scale / 2 / innerWidth;
  stand.set(home.x - lead.most * lead.now, home.y);
  if (lift) anchor.y = -lift * place.scale / Math.min(most, .89 * innerWidth / wide);
  frameReach = (unit / place.scale * lens.fill) / 2;
}

/** Puts the camera where the current lens frames the subject, keeping the viewing direction and zoom. */
function placeCamera() {
  if (!creature) return;
  const direction = camera.position.clone().sub(controls.target), fresh = firstSight.of !== creature, posed = fresh || firstSight.soil !== soil;
  // The eye level of an animal on the ground is the ground, near enough: from there it stands against the distance.
  if (posed && soil !== null && WALKS.has(creature.family ?? '')) direction.setY(Math.min(direction.y, .13 * Math.hypot(direction.x, direction.z)));
  if (fresh) takeStation(direction);
  const stood = stand.clone();
  measureFraming(direction.clone().normalize());
  if (manualFocus) {
    // The room changed under a picture a tap is holding: it moves with its room, point of focus and all.
    stood.sub(stand);
    tapCrop.add(stood);
    tapOffset.sub(stood);
  }
  const framing = framingDistance(frameReach);
  camera.position.copy(controls.target).addScaledVector(direction.normalize(), lens.focal / 10 + (framing - lens.focal / 10) * zoom);
  const closeLimit = creature.family === 'umbra' && camera.aspect < .8 ? .071 : .092;
  controls.minDistance = lens.focal / 10 + Math.max(lens.focal * 0.005, (framing - lens.focal / 10) * closeLimit);
  controls.maxDistance = framing * 2.4;
  if (posed) {
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();
    if (behaviour) creature.group.quaternion.copy(behaviour.quaternion);
    const live = walking();
    if (live) { corner.subVectors(middleOf(live), controls.target); controls.target.add(corner); camera.position.add(corner); }
    lead.now = gazeAcross();
    stand.x = home.x - lead.most * lead.now;
  }
}

const ray = new Vector3(), toCentre = new Vector3(), hit = new Vector3();

/** A tap on the picture: the focus point moves there, and the animal feels it if it was touched. */
function tap(x: number, y: number) {
  if (micro) { micro.focus(x, y); return; }
  const w = window.innerWidth, h = window.innerHeight;
  post.focusPoint.value.set(x / w, y / h);
  manualFocus = true;
  // Keep the tapped point under the finger even on a second approach.
  tapZoom = zoom;
  tapCrop.copy(crop);
  tapOffset.copy(post.focusPoint.value).subScalar(.5);
  showReticle(x, y);
  touchAt(x, y);
}

/** The animal feels a touch that lands on it. */
function touchAt(x: number, y: number) {
  if (!creature || !behaviour) return;
  const w = window.innerWidth, h = window.innerHeight;
  notice(x, y);
  // Where the tap's ray passes closest to the animal's centre.
  ray.set((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
  toCentre.copy(creature.group.position).sub(camera.position);
  hit.copy(camera.position).addScaledVector(ray, toCentre.dot(ray));
  if (hit.distanceTo(creature.group.position) > creature.reach * 0.75) return;
  pupil.touch();
  behaviour.touch(creature.space.worldToLocal(hit.clone()));
}

/** A cephalopod watches the pointer: where it is, in reaches of the animal from its centre. */
function notice(x: number, y: number) {
  if (!creature || !behaviour || micro) return;
  toCentre.copy(creature.group.position).project(camera);
  const half = Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(creature.group.position) / creature.reach;
  behaviour.attend(((x / window.innerWidth) * 2 - 1 - toCentre.x) * half * camera.aspect, (1 - (y / window.innerHeight) * 2 - toCentre.y) * half);
}

function saveStill() {
  const genome = current;
  const name = label(genome).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  // Copied in the frame that drew it: the drawing buffer is not kept after it.
  const frame = document.createElement('canvas');
  frame.width = renderer.domElement.width;
  frame.height = renderer.domElement.height;
  frame.getContext('2d')?.drawImage(renderer.domElement, 0, 0);
  void composePlate(frame, specimen).then((blob) => {
    save(blob, `${name}.jpg`);
  });
}

/** The camera drifts slowly round the animal; a hand on it stops the drift, which comes back softly. */
const orbit = { idle: 99, speed: 0 };

/** Captures hold the scene still (time, animal, orbit) while focus and post keep running. */
let held = false;
/** The page that shows the animal cut out is scrolled elsewhere. */
let resting = false;

function step(frameDt: number) {
  gate.whole = wantStill;
  const dt = held ? 0 : frameDt;
  time += dt;
  if (micro) {
    const capture = wantStill;
    wantStill = false;
    return micro.render(dt, capture ? saveStill : undefined);
  }
  orbit.idle += dt;
  // Bounded, non-repeating operator drift. The two frequencies integrate to
  // a few degrees instead of continuously circling the specimen.
  const want = orbit.idle > 3 ? 0.21 * Math.cos(time * 0.31) + 0.082 * Math.sin(time * 0.73) : 0;
  orbit.speed += (want - orbit.speed) * Math.min(1, dt * 0.6);
  // Close up every motion is magnified on screen: the orbit, the swell and the turns calm down
  // with the zoom, so the animal stays gentle at macro framing.
  const calm = Math.min(Math.max(zoom, 0.2), 1);
  controls.autoRotateSpeed = reducedMotion.matches || manualFocus ? 0 : orbit.speed * calm * calm;
  controls.rotateSpeed = .6 * calm;
  controls.zoomSpeed = .42 * Math.max(.19, Math.min(1, zoom * 2.4));
  if (hold) [controls.minPolarAngle, controls.maxPolarAngle] = hold.tilt(controls.getAzimuthalAngle());
  controls.update(dt);
  rise(frameDt);
  if (creature && behaviour) {
    creature.work(4);
    behaviour.update(dt, time, calm);
    if (hold) behaviour.quaternion.copy(hold.pose);
    creature.pose?.(time, behaviour.turnRate, behaviour.sinceTouch);
    if (creature.plan !== 'flora' && creature.landmarks?.length) {
      const light = reducedMotion.matches ? .4 :
        pupil.light(time, creature.palette.night, creature.genome.pattern.grain * 6.28);
      setKeyTransmission(.88 + .24 * light);
      sway.pupil.value = pupil.update(dt, light);
    }
    if (land.active || hold) {
      creature.group.quaternion.copy(restPose);
      creature.group.position.set(0, 0, 0);
    } else {
      creature.group.quaternion.slerpQuaternions(restPose, behaviour.quaternion, calm);
      creature.group.position.copy(behaviour.position).multiplyScalar(calm);
    }
    sway.fieldAmp.value *= (0.4 + 0.6 * calm) * (hold?.give ?? 1);
    // The animal's travel sets the relative water velocity: each mote keeps its own drift. The water parts
    // round the animal where it is, and its surges push the nearest motes (velocity eased).
    moteField.uniforms.drift.value.copy(behaviour.waterDrift);
    // The surge is the animal's own motion (before the zoom calms it on screen), capped.
    if (dt > 0 && !land.active) {
      moteVelocity.subVectors(behaviour.position, motePrevious).divideScalar(dt).clampLength(0, creature.reach * 0.5);
      moteField.uniforms.surge.value.lerp(moteVelocity, Math.min(1, dt * 2));
    }
    motePrevious.copy(behaviour.position);
    moteField.uniforms.centre.value.copy(creature.group.position);
    const live = walking();
    if (live) {
      // The operator walks beside it: late, evenly, and never so late that it leaves the frame.
      corner.subVectors(middleOf(live), controls.target).multiplyScalar(1 - Math.exp(-dt / .9));
      controls.target.add(corner);
      camera.position.add(corner);
      if (creature.landmarks?.[0]) holdCard(corner.copy(creature.landmarks[0]).applyQuaternion(creature.group.quaternion).add(creature.group.position), camera.position, live.wide * .5);
    }
    if (land.active) creature.parting?.(camera.position);
    const distance = camera.position.distanceTo(controls.target);
    zoom = (distance - lens.focal / 10) / (framingDistance(frameReach) - lens.focal / 10);
    surface.close.value = Math.min(1, Math.max(0, (.54 - zoom) / .32));
    post.macro.value = surface.close.value;
    post.subjectDistance.value = distance;
    if (land.active) updateLand(distance, controls.getAzimuthalAngle(), controls.getPolarAngle());
    camera.near = Math.max(0.5, land.active || hold ? Math.min(distance * 0.4, distance - creature.reach * 5) : distance - creature.reach * 5);
    camera.far = distance + creature.reach * 14;
    // On its rock the whole animal is held sharp and the ground melts within its own length, before it and behind. Close up the lens is a macro lens again.
    const whole = Math.min(1, Math.max(0, (zoom - .35) / .35));
    applyLens(camera, distance, frameHeight(), { depth: walking() ? walking()!.wide * .6 : creature.reach * (hold ? MathUtils.lerp(1, .07, whole) : creature.family === 'umbra' ? 1.52 : 1), framing: framingDistance(frameReach) });
    // The animal turned, or the visitor walked round it: the frame is composed again, in its own time.
    post.trackedDepth.value = 0;
    let sharp = 0;
    // Not while a tap holds the picture: it would slide away under the finger's own point.
    if (!manualFocus && !reducedMotion.matches) {
      lead.now += (gazeAcross() - lead.now) * (1 - Math.exp(-dt / 1.8));
      stand.x = home.x - lead.most * lead.now;
    }
    // Select the near eye or lip once per approach. Project the feature before
    // applying a film shift, so previous shifts never feed back into tracking.
    const candidates = creature.landmarks?.length ? creature.landmarks : creature.sights;
    if (!manualFocus && candidates?.length) {
      if (!tracked || zoom >= 1) {
        let best = Infinity;
        for (const point of candidates) {
          const d = feature.copy(point).applyQuaternion(creature.group.quaternion)
            .add(creature.group.position).distanceToSquared(camera.position);
          if (d < best) { best = d; tracked = point; }
        }
      }
      if (tracked) {
        feature.copy(tracked).applyQuaternion(creature.group.quaternion)
          .add(creature.group.position).applyMatrix4(camera.matrixWorldInverse);
        // At the opening frame the plane of focus lies on the eye itself, whatever fin or leg passes before it.
        // Close up the surface is what counts, and the autofocus reads it under the same point.
        if (facing.lengthSq() > 0) post.trackedDepth.value = -feature.z + post.focusPull.value;
        post.trackedMix.value = Math.min(1, Math.max(0, (zoom - .35) / .35));
        // From behind, the eye is hidden by the head: the autofocus reads the surface that is seen instead. The
        // other flank (about -.3) still shows an eye. The whole body of one that walks is held in any case.
        if (!live && facing.lengthSq() > 0) {
          const toward = corner.copy(facing).applyQuaternion(creature.group.quaternion).dot(toCentre.subVectors(camera.position, creature.group.position).normalize());
          post.trackedMix.value *= MathUtils.smoothstep(toward, -.75, -.45);
        }
        if (live) {
          // One that walks turns under the lens, and an eye in focus leaves its tail or its near legs soft. The
          // plane lies through the middle of the body and the whole body is held, less and less towards the eye.
          // Half its length each way: a bent body, or a spread of legs, may point anywhere.
          // Close up it lies through the head, and holds the head. The autofocus has no part in it: beside a thin
          // neck it reads the moss behind, and the animal goes soft.
          const whole = post.trackedMix.value;
          post.trackedDepth.value = MathUtils.lerp(-feature.z, -middleOf(live).applyMatrix4(camera.matrixWorldInverse).z, whole) + post.focusPull.value;
          post.trackedMix.value = 1;
          sharp = MathUtils.lerp(live.tall * .3, live.wide * .5, whole);
        }
        const scale = -0.5 / (feature.z * Math.tan(camera.fov * Math.PI / 360));
        anchor.set(feature.x * scale / camera.aspect, -feature.y * scale).multiplyScalar(zoom);
      }
    }
    if (hold && !manualFocus) {
      toCentre.subVectors(camera.position, controls.target).normalize();
      post.trackedDepth.value = -corner.copy(creature.group.position).applyMatrix4(camera.matrixWorldInverse).z + post.focusPull.value;
      post.trackedMix.value = whole;
      sharp = .75 * whole * Math.hypot(toCentre.x * hold.size.x, toCentre.y * hold.size.y, toCentre.z * hold.size.z);
    }
    post.slab.value += (sharp - post.slab.value) * (1 - Math.exp(-frameDt / .25));
    // At distances beyond framing the film no longer follows the eye, which then lies at anchor / zoom.
    if (!manualFocus) post.focusPoint.value.copy(anchor).multiplyScalar(zoom < 1 ? zoom * zoom : 1 / zoom).add(stand).addScalar(.5);
    const shift = Math.max(0, 1 / zoom - zoom * zoom);
    if (manualFocus) {
      const ratio = tapZoom / zoom;
      if (ratio >= 1) {
        crop.copy(tapCrop).multiplyScalar(ratio).addScaledVector(tapOffset, ratio - 1);
        post.focusPoint.value.copy(tapOffset).addScalar(.5);
      } else {
        // Release the film shift continuously when returning to the wide view.
        crop.copy(tapCrop).add(stand).multiplyScalar(Math.max(0, (1 - zoom) / Math.max(.001, 1 - tapZoom))).sub(stand);
        post.focusPoint.value.copy(tapOffset).add(tapCrop).multiplyScalar(ratio).sub(crop).addScalar(.5);
      }
    } else crop.copy(anchor).multiplyScalar(shift).sub(stand);
    if (carried.lengthSq() > 0) {
      const x = carried.x / zoom, y = carried.y / zoom, led = MathUtils.smoothstep(Math.hypot(x, y), .12, .34);
      crop.x -= x;
      crop.y -= y;
      post.focusPoint.value.x += x;
      post.focusPoint.value.y += y;
      // Led away from the eye, the focus reads what stands where the picture is looked at.
      post.focusPoint.value.lerp(middleOfRoom.copy(home).addScalar(.5), led);
      post.trackedMix.value *= 1 - led;
    }
    // A plate has no controls round it: its subject stands in the middle.
    if (wantStill) { crop.add(home); post.focusPoint.value.sub(home); }
    if (crop.lengthSq() > 0 || camera.view?.enabled) {
      camera.setViewOffset(innerWidth, innerHeight, crop.x * innerWidth, crop.y * innerHeight, innerWidth, innerHeight);
    }
    // A hand pulls focus once. While the lens travels its plane of focus trails a little behind the
    // subject, and lands on it as the travel ends: no hunting back and forth, which is a motor's habit.
    trail = (trail + Math.log(focusZoom / zoom) * 2.2) * Math.exp(-frameDt / .3);
    focusZoom = zoom;
    post.focusPull.value = reducedMotion.matches ? 0 : Math.tanh(trail) * Math.min(creature.reach * .5, depthOfField(distance) * 2.4);
    post.focusStep.value = Math.max(0.002, Math.min(tracked || manualFocus ? 0.014 : 0.05, zoom * 0.03));
    showLens();
    // The autofocus ignores changes smaller than a fifth of the depth of field: never a
    // fixed distance, which close up was wider than the sharp zone itself.
    post.focusBand.value = (0.2 * depthOfField(distance)) / FOCUS_RANGE;
    sway.pixel.value = (2 * distance * Math.tan((camera.fov * Math.PI) / 360)) / frameHeight();
    // Full-resolution pixels. A macro look, not a smear: the widest disc is 3% of the frame.
    post.maxRadius.value = Math.min(widest(QUALITY[tier].blur), Math.max(8, frameHeight() * 0.03));
    moteField.uniforms.maxBlur.value = post.maxRadius.value;
  }
  moteField.uniforms.time.value = time;
  renderFrame(frameDt);
}

/** The next creature is rehearsed out of sight: its shaders are built aside, the last picture stands and the page stays alive. */
let making: Promise<void> | null = null, running = false;
const make = () => (making ??= offstage(() => step(0)).finally(() => { making = null; pacer.grace(); }));

function frame(now: number) {
  requestAnimationFrame(frame);
  if (cover.on) pacer.grace();
  if (resting || making || cover.on) return;
  const dt = pacer.tick(now);
  step(dt);
  if (retired) {
    retired.dispose();
    retired = null;
  }
  if (wantStill) {
    saveStill();
    wantStill = false;
    // Drawn again before the screen shows it, with the subject back in its room.
    step(0);
  }
  if (debug || fpsOnly) showDebug();
}

const debugBox = document.getElementById('debug')!;
let debugTick = 0;
function showDebug() {
  if (debugTick++ % 10) return;
  const s = pacer.state;
  const size = renderer.getDrawingBufferSize(new Vector2());
  debugBox.textContent = [
    `${s.fps.toFixed(0)} fps  ${s.frameMs.toFixed(1)} ms`,
    `${isWebGPU() ? 'webgpu' : 'webgl2'}  ${s.tier}  x${s.scale.toFixed(2)}`,
    `${size.x}x${size.y}  ${(baseRatio() * s.scale).toFixed(2)} px/pt of ${devicePixelRatio}  miss ${(s.missRate * 100).toFixed(0)}%`,
    `${lens.focal} mm  f/${lens.stop}  ${behaviour?.mood ?? ''}`,
  ].join('\n');
}

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  measureRoom();
  if (creature) placeCamera();
}

/** Where the animal stood when the loader measured it. */
let drawn: { x: number; y: number; reach: number } | null = null;

/** The loader draws the animal that is coming, as it will stand in the first picture. */
async function sketch() {
  drawn = { x: stand.x, y: stand.y, reach: frameReach };
  const { aspect } = camera, h = Math.round(Math.sqrt(480000 / aspect) / 2) * 2, w = Math.round(h * aspect / 16) * 16;
  // The plants around the scene are cut away by their own material, which the measure does not see.
  const depth = await survey(w, h, (o) => o.name !== 'understory' && o.name !== 'seabed'), at = post.subjectDistance.value, reach = creature!.reach;
  // On land the ground runs to the horizon, and would take all the lines from the animal.
  draw(etch({ depth, w, h, span: land.active ? [at - reach, at + reach] : undefined }));
}

/** Two fingers carry the picture; with a mouse the second button does, or the first with shift. */
function carry(canvas: HTMLElement) {
  const hands = new Map<number, [number, number]>();
  const middle = () => { const all = [...hands.values()]; return [0, 1].map((i) => all.reduce((sum, h) => sum + h[i], 0) / all.length); };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button === 2 || (!e.button && e.shiftKey)) hands.set(e.pointerId, [e.clientX, e.clientY]);
  });
  window.addEventListener('pointermove', (e) => {
    if (!hands.has(e.pointerId)) return;
    const [x, y] = middle();
    hands.set(e.pointerId, [e.clientX, e.clientY]);
    if (!creature || (hands.size !== 2 && e.pointerType !== 'mouse')) return;
    const now = middle(), free = .1 * zoom;
    // Never further than where something of the animal is still in the window.
    carried.x = MathUtils.clamp(carried.x + (now[0] - x) / innerWidth * zoom, -leash.x - free, leash.x + free);
    carried.y = MathUtils.clamp(carried.y + (now[1] - y) / innerHeight * zoom, -leash.y - free, leash.y + free);
  });
  for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, (e) => hands.delete((e as PointerEvent).pointerId));
}

export async function start() {
  const opening = fromHash(location.hash) ?? lot.next();
  // Asked for while the graphics card wakes up.
  const unpacked = opening.habitat.kind === 'micro' && unpack();
  await Promise.all([initStage(document.getElementById('stage')!), charted]);
  document.getElementById('stage')!.addEventListener('pointermove', (e) => notice(e.clientX, e.clientY));
  built('renderer');
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.42;
  controls.autoRotate = true;
  controls.touches.TWO = TOUCH.DOLLY_PAN;
  carry(renderer.domElement);
  controls.addEventListener('start', () => ((orbit.idle = -1e9), (orbit.speed = 0)));
  controls.addEventListener('end', () => (orbit.idle = 0));

  // First guess of the tier: phones start in the middle. The pacer corrects it from there.
  const forced = query.get('tier') as Tier | null;
  const first: Tier = forced && TIERS.includes(forced) ? forced : phone ? 'medium' : 'high';
  pacer = new Pacer({
    setScale: setPixels,
    setTier: applyTier,
  }, first, floors, handheld, pace);
  pacer.locked = forced !== null && TIERS.includes(forced);
  tier = first;
  resize();
  applyLens(camera, 30, frameHeight());
  applyTier(first);
  window.addEventListener('resize', resize);
  // The drawer opens or closes: the subject moves with it.
  window.addEventListener('room', () => {
    measureRoom();
    placeCamera();
  });
  document.addEventListener('visibilitychange', () => pacer.grace());
  // The name takes its real width when its typeface arrives.
  document.fonts.addEventListener('loadingdone', () => {
    measureRoom();
    placeCamera();
    // The animal has made room for its name: its drawing goes with it.
    if (drawn && creature) follow(drawn, stand, drawn.reach / frameReach);
  });

  initUi({
    newSpecies: surprise,
    go: ({ id, tank }) => {
      if (tank) visit(tankURL(), tank.scape as Place, tank.alien);
      else void change(lot.of(id));
    },
    backdrop: (id) => {
      water = id in waters ? id as keyof typeof waters : '';
      light();
    },
    home: left(),
    back: () => comeBack(left()!),
    stock: () => {
      const home = left();
      if (home) return comeBack(home, current);
      const url = tankURL(current);
      saveTank(url);
      travel(url);
    },
    cross: () => {
      // With the species seen before this one; a stranger if there is none.
      void change(crossing(current.seeds[0], seen, micro ? 'micro' : 'both'));
    },
    lensChanged: () => {
      applyLens(camera, post.subjectDistance.value, frameHeight());
      shapeAperture(quality().taps, lens.blades, lensUniforms.roundness.value);
      placeCamera();
    },
    still: () => { wantStill = true; },
    copyLink: async () => {
      try { await navigator.clipboard.writeText(location.href); return true; } catch { return false; }
    },
    tap,
  }, { own: '', ...Object.fromEntries(Object.entries(waters).map(([id, w]) => [id, '#' + w.backdrop.getHexString()])) });
  window.addEventListener('hashchange', () => {
    const genome = fromHash(location.hash);
    if (genome && toHash(genome) !== toHash(current)) void change(genome);
  });

  teach();
  built('habitat');
  await unpacked;
  show(opening);
  built('bodies');
  if (debug || fpsOnly) debugBox.hidden = false;
  if (debug) void import('./ui/debug').then((m) => m.initDebug());
  built('camera');
  const picture = rehearse(() => step(0), prepared);
  // Nothing under the microscope has a depth to draw from, and it is ready in half a second.
  // Behind the splash nobody sees the drawing, and it takes time from the animal.
  if (creature && !cutout && !document.documentElement.classList.contains('splash')) void sketch().catch(() => {});
  await Promise.all([stageLit(), picture, moored]);
  rise(1);
  pacer.grace();
  running = true;
  frame(performance.now());
  document.getElementById('stage')!.classList.add('live');
  reveal();
  if (!scope && !cutout) setTimeout(unpack, 2000);

  // What `npm run bench` reads.
  (window as unknown as { __ignota: unknown }).__ignota = {
    pacer,
    backend: () => (isWebGPU() ? 'webgpu' : 'webgl2'),
    size: () => { const s = renderer.getDrawingBufferSize(new Vector2()); return `${s.x}x${s.y}`; },
    bakedMs: () => creature?.bakedMs,
    build: () => creature && { ms: creature.buildMs, stages: creature.timings, instances: creature.instances },
    plan: () => micro?.plan ?? creature?.plan,
    family: () => micro?.plan ?? creature?.family,
    retract: () => sway.retract.value,
    hold: (on: boolean) => { held = on; },
    /** Field width relative to framing (stills and A/B tools). */
    zoomTo: (z: number) => { if (micro) micro.camera.zoom = 1 / z; else { zoom = z; placeCamera(); } },
    /** Where the animal's outline falls on the screen, in CSS pixels (tools/specimen-framing.mjs). */
    outline: () => {
      if (!creature) return null;
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      const seen: [number, number][] = [];
      // One that walks is where its body is now, not anywhere on the ground it may walk over.
      const w = creature.subject, eye = creature.landmarks?.[0];
      // A bent body lies along the line from its middle to its head, not the way the head points.
      const along = w && (eye ? eye.clone().sub(w.at).setY(0) : w.ahead.clone());
      if (w && along!.length() < .1 * w.wide) along!.copy(w.ahead);
      along?.normalize();
      const points = !w ? creature.outline : Array.from({ length: 24 }, (_, i) => {
        const a = (i >> 1) * Math.PI / 6, u = Math.cos(a) * w.wide * .5, v = Math.sin(a) * spreadOf(w);
        return new Vector3(w.at.x + along!.x * u - along!.z * v, w.at.y + (i % 2 - .5) * w.tall, w.at.z + along!.z * u + along!.x * v);
      });
      for (const p of points) {
        const q = corner.copy(p).applyQuaternion(creature.group.quaternion).add(creature.group.position).project(camera);
        const x = (q.x + 1) / 2 * innerWidth, y = (1 - q.y) / 2 * innerHeight;
        left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
        if (w) seen.push([x, y]);
      }
      return { left, top, right, bottom, points: seen };
    },
    /** Any genome, for the page that shows how it is made. Resolves when it is on the screen. */
    show: (g: Genome) => change(g, false),
    genome: () => structuredClone(current),
    creature: () => creature,
    story: cutout ? await presenter() : undefined,
    /** The scene and camera, for inspection by tools. */
    scene: () => micro?.scene ?? scene,
    camera: () => micro?.camera ?? camera,
  };
}

/** Goes round the animal, and over it. */
function turnBy(x: number, y: number) {
  const from = camera.position.clone().sub(controls.target), polar = new Spherical().setFromVector3(from);
  polar.theta -= x;
  polar.phi = MathUtils.clamp(polar.phi - y, Math.max(.35, controls.minPolarAngle), Math.min(2.6, controls.maxPolarAngle));
  camera.position.setFromSpherical(polar).add(controls.target);
  orbit.idle = 0;
  orbit.speed = 0;
}

/** What the tips of the guide do that no button does (ui/tries.ts). */
function teach() {
  const glide = (seconds: number, move: (share: number, before: number) => void) => {
    const start = performance.now();
    let before = 0;
    requestAnimationFrame(function go(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 1000 / seconds)), share = t * t * (3 - 2 * t);
      move(share, before);
      before = share;
      if (t < 1) requestAnimationFrame(go);
    });
  };
  const onScreen = (p: Vector3) => {
    const q = p.clone().applyQuaternion(creature!.group.quaternion).add(creature!.group.position).project(camera);
    return { x: (q.x + 1) / 2 * innerWidth, y: (1 - q.y) / 2 * innerHeight };
  };
  acts.turn = () => {
    // Before a wall there is no way round: out to the wider side, and back.
    const at = controls.getAzimuthalAngle(), [low, high] = hold?.arc ?? [0, 0], wide = high - at > at - low ? at - high : at - low;
    const way = (share: number) => (hold?.arc ? wide * .85 * Math.sin(Math.PI * share) ** 2 : share * Math.PI * 2);
    glide(3.4, (share, before) => turnBy(way(share) - way(before), 0));
  };
  acts.near = () => { const from = zoom; glide(2.2, (share) => { zoom = from * (.3 / from) ** share; placeCamera(); }); };
  acts.carry = () => { const x = carried.x, y = carried.y; glide(3, (share) => { carried.x = x + .2 * Math.sin(share * Math.PI * 2); carried.y = y + .05 * Math.sin(share * Math.PI * 4); placeCamera(); }); };
  acts.touch = () => {
    if (!creature) return;
    const { x, y } = onScreen(creature.landmarks?.[0] ?? new Vector3());
    tap(x, y);
  };
  // All the way open, long enough to see the background melt, and back as it was.
  acts.widest = () => {
    const dial = document.querySelector<HTMLInputElement>('#stop');
    if (!dial) return;
    const was = dial.valueAsNumber, set = (v: number) => { dial.value = String(v); dial.dispatchEvent(new Event('input')); };
    glide(1.1, (share) => set(was + (Number(dial.min) - was) * share));
    setTimeout(() => glide(1.1, (share) => set(Number(dial.min) + (was - Number(dial.min)) * share)), 3200);
  };
  acts.subject = () => (creature ? onScreen(new Vector3()) : null);
  acts.coat = () => {
    if (!creature) return null;
    const { skin, mark, tip, inner } = creature.palette;
    return { skin: '#' + skin.getHexString(), mark: '#' + mark.getHexString(), tip: '#' + tip.getHexString(), inner: '#' + inner.getHexString(), seed: current.seeds[0] };
  };
}

/**
 * What the page that tells how a creature is made (how/) asks of the animal it shows cut out. The page
 * takes the hand itself, so that it can still be scrolled, and passes on what it means.
 */
async function presenter() {
  const { cage, uncover, wire } = await import('./story/matter');
  let ink = '#fff', asked = 0;
  return {
    /** Where the animal stands in the frame: the middle and the radius of a circle, in CSS pixels. Without one it has the whole frame. */
    stand(circle?: { x: number; y: number; r: number }) { room.hole = circle; if (creature) placeCamera(); },
    /** Whether a number lives on land. Null if it is no animal for this page. */
    lands(seed: number) {
      const kind = fromHash('#' + seed)?.habitat.kind;
      return !kind || kind === 'micro' ? null : kind === 'terrestrial';
    },
    /**
     * Another animal: a number, or that number with its shell dialled by hand. A new one is held in the pose it is born in, which is
     * the one its still was taken in (tools/story-stills.mjs), until `go`. Resolves when nothing of it is missing, with null if there
     * is none or if another was asked for meanwhile.
     */
    async grow(seed: number, coil?: { W: number; D: number; T: number }) {
      const mine = ++asked, genome = fromHash('#' + seed);
      if (!genome || genome.habitat.kind === 'micro') return null;
      if (coil) genome.plan.coil = coil;
      const from = coil && creature ? camera.position.clone().sub(controls.target).normalize() : null;
      if (!from) { held = true; time = orbit.idle = orbit.speed = 0; }
      show(genome, false);
      const { skin, mark, tip, inner } = creature!.palette, hex = (c: typeof skin) => '#' + c.getHexString();
      const born = { name: specimen.name, land: genome.habitat.kind === 'terrestrial', coat: { skin: hex(skin), mark: hex(mark), tip: hex(tip), inner: hex(inner) } };
      // The hand is on the dial, not on the animal: it keeps the side it shows.
      if (from) camera.position.copy(from.multiplyScalar(camera.position.distanceTo(controls.target)).add(controls.target));
      await moored;
      rise(1);
      // One that was on its way may have been made ready before this one came.
      await making;
      await make();
      return mine === asked ? born : null;
    },
    /** It begins to move. */
    go() { held = false; },
    /** The graphics card took its memory back, as a tablet does when it runs short. */
    lost(tell: () => void) {
      const { onDeviceLost } = renderer;
      renderer.onDeviceLost = (info) => { onDeviceLost.call(renderer, info); tell(); };
    },
    /** The page behind it: soft edges and clear bells take its colour. */
    sheet(page: string, line: string) { sheet.colour.value.set(page); ink = line; },
    /** Opens the photograph in a circle, its radius in heights of the frame. */
    open(radius: number, x = 0.5, y = 0.5) { sheet.open.value = radius; sheet.at.value.set(x, y); },
    /** An animal of the land in its own place, seen through the circle only. */
    porthole(on: boolean) { sheet.porthole.value = on ? 1 : 0; },
    /** How far its body has come along the coil, and how far its skin (story/matter.ts). */
    uncover(clay: number, skin: number) { if (creature) uncover(creature, clay, skin, ink); },
    cage: (step?: number) => (creature ? cage(creature, step) : []),
    /** The rings of the shell this number would have with these dials, drawn without building it. */
    wire(seed: number, coil: { W: number; D: number; T: number }, count: number) {
      const genome = fromHash('#' + seed);
      if (!genome || !creature) return [];
      genome.plan.coil = coil;
      return wire(creature, genome, count);
    },
    /** The stroke of a medusa now: how closed its bell is, and pulses a second. */
    stroke() {
      const bell = behaviour?.bell;
      if (!bell) return null;
      const { x, y } = bell.beat;
      return { closed: y * pulseAt(x - Math.floor(x), bell.gait.close, bell.gait.open), speed: bell.speed / creature!.size, pulses: bell.pulses };
    },
    turn: turnBy,
    poke: (x: number, y: number) => touchAt(x, y),
    glance: (x: number, y: number) => notice(x, y),
    stop(f: number) {
      lens.stop = f;
      applyLens(camera, post.subjectDistance.value, frameHeight());
      shapeAperture(quality().taps, lens.blades, lensUniforms.roundness.value);
    },
    /** Scrolled out of sight it stops drawing. */
    rest(on: boolean) { if (resting && !on) pacer.grace(); resting = on; },
  };
}
export type Story = Awaited<ReturnType<typeof presenter>>;
